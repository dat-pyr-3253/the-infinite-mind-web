require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const storage = require('./services/driveStorage');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function getAdminPassword() {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function requireAdmin(req, res, next) {
  const expected = getAdminPassword();
  if (!expected) return next();
  const provided = String(req.headers['x-admin-key'] || '').trim();
  if (!provided || provided !== expected) {
    return res.status(401).json({
      ok: false,
      error: 'Cần đăng nhập quản trị để thực hiện thao tác ghi dữ liệu.'
    });
  }
  return next();
}

app.get('/api/health', async (req, res) => {
  try {
    const data = await storage.loadData();
    res.json({
      ok: true,
      ...storage.getMeta(),
      postCount: data.posts.length,
      journalCount: data.journal.length
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      ...storage.getMeta(),
      error: err.message || 'Không thể kết nối kho dữ liệu.'
    });
  }
});

app.get('/api/data', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await storage.loadData({ forceRefresh });
    res.json({
      ok: true,
      data,
      meta: storage.getMeta()
    });
  } catch (err) {
    console.error('[GET /api/data]', err);
    res.status(500).json({
      ok: false,
      error: err.message || 'Không tải được dữ liệu từ Google Drive.',
      meta: storage.getMeta()
    });
  }
});

app.post('/api/auth/verify', (req, res) => {
  const expected = getAdminPassword();
  if (!expected) {
    return res.json({ ok: true, required: false });
  }
  const provided = String(req.headers['x-admin-key'] || (req.body && req.body.password) || '').trim();
  if (provided === expected) {
    return res.json({ ok: true, required: true });
  }
  return res.status(401).json({ ok: false, error: 'Mật khẩu quản trị không đúng.' });
});

app.post('/api/posts', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const h = String(body.h || '').trim();
    const t = String(body.t || '').trim();
    const k = storage.VALID_KNOWLEDGE.has(body.k) ? body.k : 'cn';
    if (!h) return res.status(400).json({ ok: false, error: 'Nhập tiêu đề bài đăng.' });
    if (!storage.VALID_TOPICS.has(t)) return res.status(400).json({ ok: false, error: 'Chọn thể loại hợp lệ cho bài đăng.' });

    const tags = Array.isArray(body.tags)
      ? body.tags.map((s) => String(s).trim().replace(/^#/, '')).filter(Boolean)
      : [];
    const links = Array.isArray(body.links)
      ? body.links.map(Number).filter(Number.isFinite)
      : [];
    const s = String(body.s || '').trim();
    const text = String(body.x || '').trim() || h;

    const { data, result: post } = await storage.mutateData((current) => {
      const nextId = Date.now();
      const newPost = {
        id: nextId,
        t,
        k,
        tags,
        h,
        s,
        links,
        v: [
          {
            l: 'Ý tưởng ban đầu',
            x: text,
            from: null,
            at: new Date().toLocaleString('vi-VN')
          }
        ]
      };
      current.posts.push(newPost);
      return newPost;
    });

    res.status(201).json({ ok: true, post, data, meta: storage.getMeta() });
  } catch (err) {
    console.error('[POST /api/posts]', err);
    res.status(500).json({ ok: false, error: err.message || 'Không lưu được bài đăng lên Google Drive.' });
  }
});

app.post('/api/posts/:id/versions', requireAdmin, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const body = req.body || {};
    const x = String(body.x || '').trim();
    if (!x) return res.status(400).json({ ok: false, error: 'Nhập nội dung phiên bản.' });

    const { data, result: post } = await storage.mutateData((current) => {
      const target = current.posts.find((p) => p.id === postId);
      if (!target) {
        const notFound = new Error('Không tìm thấy bài đăng cần cập nhật.');
        notFound.status = 404;
        throw notFound;
      }
      const fromIndex = body.from == null ? target.v.length - 1 : Number(body.from);
      target.v.push({
        l: String(body.l || '').trim() || `Phiên bản ${target.v.length + 1}`,
        x,
        from: Number.isFinite(fromIndex) ? fromIndex : target.v.length - 1,
        why: String(body.why || '').trim(),
        ms: Boolean(body.ms),
        at: new Date().toLocaleString('vi-VN')
      });
      return target;
    });

    res.status(201).json({ ok: true, post, data, meta: storage.getMeta() });
  } catch (err) {
    console.error('[POST /api/posts/:id/versions]', err);
    res.status(err.status || 500).json({ ok: false, error: err.message || 'Không lưu được phiên bản mới.' });
  }
});

app.delete('/api/posts/:id', requireAdmin, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const { data } = await storage.mutateData((current) => {
      const idx = current.posts.findIndex((p) => p.id === postId);
      if (idx === -1) {
        const notFound = new Error('Không tìm thấy bài đăng cần xóa.');
        notFound.status = 404;
        throw notFound;
      }
      current.posts.splice(idx, 1);
      current.posts.forEach((p) => {
        if (Array.isArray(p.links)) {
          p.links = p.links.filter((id) => id !== postId);
        }
      });
      return true;
    });

    res.json({ ok: true, data, meta: storage.getMeta() });
  } catch (err) {
    console.error('[DELETE /api/posts/:id]', err);
    res.status(err.status || 500).json({ ok: false, error: err.message || 'Không xóa được bài đăng.' });
  }
});

app.post('/api/journal', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const entry = {
      id: Date.now(),
      d: String(body.d || new Date().toISOString().slice(0, 10)),
      i1: String(body.i1 || '').trim(),
      i2: String(body.i2 || '').trim(),
      i3: String(body.i3 || '').trim(),
      i4: String(body.i4 || '').trim(),
      i5: String(body.i5 || '').trim()
    };
    if (!entry.i1 && !entry.i2 && !entry.i3 && !entry.i4 && !entry.i5) {
      return res.status(400).json({ ok: false, error: 'Hãy điền ít nhất một ô ghi chép.' });
    }

    const { data } = await storage.mutateData((current) => {
      current.journal.push(entry);
      return entry;
    });

    res.status(201).json({ ok: true, entry, data, meta: storage.getMeta() });
  } catch (err) {
    console.error('[POST /api/journal]', err);
    res.status(500).json({ ok: false, error: err.message || 'Không lưu được ghi chép nhật ký.' });
  }
});

app.post('/api/restore', requireAdmin, async (req, res) => {
  try {
    const incoming = req.body;
    const ok =
      incoming &&
      Array.isArray(incoming.posts) &&
      incoming.posts.length > 0 &&
      incoming.posts.every(
        (p) =>
          p &&
          typeof p.id === 'number' &&
          storage.VALID_TOPICS.has(p.t) &&
          typeof p.h === 'string' &&
          Array.isArray(p.v) &&
          p.v.length > 0
      );
    if (!ok) {
      return res.status(400).json({ ok: false, error: 'Nội dung JSON không hợp lệ, dữ liệu hiện tại chưa bị thay đổi.' });
    }
    const saved = await storage.saveData(incoming);
    res.json({ ok: true, data: saved, meta: storage.getMeta() });
  } catch (err) {
    console.error('[POST /api/restore]', err);
    res.status(500).json({ ok: false, error: err.message || 'Không khôi phục được dữ liệu lên Google Drive.' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  const meta = storage.getMeta();
  console.log('====================================================');
  console.log(` The Infinite Mind đang chạy tại: http://localhost:${PORT}`);
  console.log(` Kho dữ liệu : ${meta.modeLabel}`);
  console.log(` Bảo vệ ghi  : ${meta.hasAdminPassword ? 'ĐÃ BẬT (cần mật khẩu quản trị)' : 'CHƯA BẬT (chế độ mở cho thử nghiệm cục bộ)'}`);
  console.log('====================================================');
});
