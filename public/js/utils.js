export const $ = (id) => document.getElementById(id);

export function ic(name) {
  return '<svg class="ic" aria-hidden="true"><use href="#i-' + esc(name) + '"/></svg>';
}

// Escape đầy đủ cả 5 ký tự nguy hiểm chống XSS ở nội dung lẫn thuộc tính HTML
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function debounce(fn, wait = 160) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

export function padCode(id, idx = 0) {
  const n = Number.isFinite(+id) && +id > 0 ? +id : idx + 1;
  return 'NO. ' + String(n).padStart(3, '0');
}

export function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function readMins(text) {
  return Math.max(1, Math.round(countWords(text) / 180)) + ' PHÚT ĐỌC';
}

export function shortLabel(str, max) {
  const s = String(str || '').trim();
  return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
}

export function formatDateVN(isoDate) {
  const s = String(isoDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return s || 'Chưa rõ ngày';
  return s.slice(0, 10).split('-').reverse().join('/');
}

export function formatBaiBody(rawText) {
  const blocks = String(rawText || '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (!blocks.length) return '<p></p>';
  const labels = [
    'Ý tưởng cốt lõi:',
    'Diễn giải:',
    'Cơ sở hình thành suy luận:',
    'Những điểm chưa hợp lý:'
  ];
  return blocks
    .map((blk, idx) => {
      let hit = null;
      for (let i = 0; i < labels.length; i++) {
        if (blk.indexOf(labels[i]) === 0) {
          hit = labels[i];
          break;
        }
      }
      if (hit) {
        const rest = blk.slice(hit.length).trim();
        return (
          '<div class="bai-sec"><span class="bai-sec-k">✦ ' +
          esc(hit.replace(':', '')) +
          '</span><p' +
          (idx === 0 ? ' class="bai-drop"' : '') +
          '>' +
          esc(rest) +
          '</p></div>'
        );
      }
      return '<p' + (idx === 0 ? ' class="bai-drop"' : '') + '>' + esc(blk) + '</p>';
    })
    .join('');
}

/**
 * Thuật toán Diff tối ưu:
 * - Cắt bỏ tiền tố & hậu tố giống nhau trước khi tính LCS.
 * - Dùng mảng phẳng Int32Array giúp giảm mạnh bộ nhớ và tránh giật/treo tab.
 * - Fallback sang so sánh theo đoạn nếu văn bản cực lớn.
 */
export function diffTexts(oldText, newText) {
  const tok = (s, byLine) =>
    byLine
      ? String(s || '')
          .split(/\n+/)
          .map((x) => x.trim())
          .filter(Boolean)
      : String(s || '')
          .split(/\s+/)
          .filter(Boolean);

  const a = tok(oldText, false);
  const b = tok(newText, false);

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;

  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  if (midA.length * midB.length > 1440000) {
    return diffTokenArrays(tok(oldText, true), tok(newText, true), '\n\n');
  }

  const prefix = a.slice(0, start).map(esc).join(' ');
  const suffix = a.slice(endA + 1).map(esc).join(' ');
  const mid = diffTokenArrays(midA, midB, ' ');

  return {
    left: [prefix, mid.left, suffix].filter(Boolean).join(' '),
    right: [prefix, mid.right, suffix].filter(Boolean).join(' '),
    added: mid.added,
    removed: mid.removed
  };
}

function diffTokenArrays(x, y, sep) {
  const m = x.length;
  const n = y.length;
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);

  for (let i = m - 1; i >= 0; i--) {
    const row = i * cols;
    const nextRow = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j--) {
      dp[row + j] =
        x[i] === y[j]
          ? dp[nextRow + j + 1] + 1
          : Math.max(dp[nextRow + j], dp[row + j + 1]);
    }
  }

  const left = [];
  const right = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;

  while (i < m && j < n) {
    if (x[i] === y[j]) {
      const safe = esc(x[i]);
      left.push(safe);
      right.push(safe);
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      left.push('<del>' + esc(x[i++]) + '</del>');
      removed++;
    } else {
      right.push('<ins>' + esc(y[j++]) + '</ins>');
      added++;
    }
  }
  while (i < m) {
    left.push('<del>' + esc(x[i++]) + '</del>');
    removed++;
  }
  while (j < n) {
    right.push('<ins>' + esc(y[j++]) + '</ins>');
    added++;
  }

  return {
    left: left.join(sep),
    right: right.join(sep),
    added,
    removed
  };
}

export function validateBackupData(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'JSON phải là một đối tượng chứa danh sách posts và journal.' };
  }
  if (!Array.isArray(obj.posts) || obj.posts.length === 0) {
    return { ok: false, error: 'Thiếu mảng "posts" hoặc danh sách bài đăng đang rỗng.' };
  }
  let versions = 0;
  for (let i = 0; i < obj.posts.length; i++) {
    const p = obj.posts[i];
    if (!p || typeof p !== 'object' || !p.h || !Array.isArray(p.v) || p.v.length === 0) {
      return {
        ok: false,
        error: 'Bài đăng vị trí #' + (i + 1) + ' thiếu tiêu đề (h) hoặc danh sách phiên bản (v).'
      };
    }
    versions += p.v.length;
  }
  const journal = Array.isArray(obj.journal) ? obj.journal.length : 0;
  return { ok: true, posts: obj.posts.length, versions, journal };
}

export const draftStore = {
  get(key) {
    try {
      return JSON.parse(localStorage.getItem('tim.draft.' + key) || 'null');
    } catch {
      return null;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem('tim.draft.' + key, JSON.stringify(val));
    } catch {}
  },
  clear(key) {
    try {
      localStorage.removeItem('tim.draft.' + key);
    } catch {}
  }
};

export function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugifyFilename(title, fallback = 'bai-dang') {
  const base = String(title || fallback)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || fallback;
}
