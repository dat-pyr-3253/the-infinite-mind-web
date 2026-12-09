import { TOPICS, NAME, JF } from './config.js';
import { state, getPosts, getPostById, rebuildIndexes } from './state.js';
import {
  $,
  esc,
  countWords,
  debounce,
  draftStore,
  validateBackupData,
  downloadTextFile
} from './utils.js';
import { apiFetch, clearAdminSession, handleAuthFailure, saveOfflineSnapshot } from './api.js';
import { showToast, setSyncState, updateMetaUI } from './ui.js';

let rsq = false;
let versionDirty = false;
let prevBaseIdx = 0;

function updateWordCount(inputId, outId) {
  const inp = $(inputId);
  const out = $(outId);
  if (!inp || !out) return;
  out.textContent = countWords(inp.value) + ' từ';
}

export function openAdminDialog() {
  $('ae').textContent = '';
  $('apw').value = '';
  $('alogout').style.display = state.adminKey ? 'inline-flex' : 'none';
  $('da').showModal();
  setTimeout(() => $('apw').focus(), 50);
}

export function ensureAdmin(callback) {
  if (!state.meta.hasAdminPassword || state.adminKey) {
    callback();
    return;
  }
  state.pendingAdminAction = callback;
  openAdminDialog();
}

function renderLinkCheckboxes(filterText = '', checkedSet = new Set()) {
  const q = filterText.trim().toLowerCase();
  const list = getPosts().filter((p) => {
    if (!q) return true;
    return (p.h + ' ' + (NAME[p.t] || '')).toLowerCase().indexOf(q) > -1;
  });
  $('pl').innerHTML = list.length
    ? list
        .map(
          (p) =>
            '<label class="ck"><input type="checkbox" value="' +
            esc(p.id) +
            '"' +
            (checkedSet.has(p.id) ? ' checked' : '') +
            '> ' +
            esc(p.h) +
            ' <small>' +
            esc(NAME[p.t] || 'Vũ trụ học') +
            '</small></label>'
        )
        .join('')
    : '<div class="note" style="margin:0">Không có bài đăng phù hợp để kết nối.</div>';
}

function collectCheckedLinkIds() {
  const set = new Set();
  document.querySelectorAll('#pl input:checked').forEach((inp) => {
    const n = +inp.value;
    if (Number.isFinite(n)) set.add(n);
  });
  return set;
}

export function openVersionModal() {
  const p = getPostById(state.curPostId);
  if (!p) {
    showToast('Chưa có bài đăng để tạo phiên bản mới.', true);
    return;
  }
  $('vb').innerHTML = p.v
    .map(
      (v, i) =>
        '<option value="' +
        i +
        '"' +
        (i === p.v.length - 1 ? ' selected' : '') +
        '>Phiên bản ' +
        (i + 1) +
        ' · ' +
        esc(v.l) +
        '</option>'
    )
    .join('');

  prevBaseIdx = p.v.length - 1;
  versionDirty = false;
  $('ve').textContent = '';

  const draftKey = 'ver.' + p.id;
  const saved = draftStore.get(draftKey);
  if (saved && (saved.x || saved.l || saved.why)) {
    const baseIdx =
      Number.isInteger(+saved.from) && +saved.from >= 0 && +saved.from < p.v.length
        ? +saved.from
        : p.v.length - 1;
    $('vb').value = String(baseIdx);
    prevBaseIdx = baseIdx;
    $('vl').value = saved.l || '';
    $('vx').value = saved.x || p.v[baseIdx].x;
    $('vw').value = saved.why || '';
    $('vm').checked = Boolean(saved.ms);
    versionDirty = true;
    if ($('vDraftBar')) $('vDraftBar').style.display = 'inline-flex';
  } else {
    $('vx').value = p.v[p.v.length - 1].x;
    $('vl').value = '';
    $('vw').value = '';
    $('vm').checked = false;
    if ($('vDraftBar')) $('vDraftBar').style.display = 'none';
  }

  updateWordCount('vx', 'vWordCount');
  $('dv').showModal();
}

function updateBackupPreview() {
  const preview = $('bPreview');
  if (!preview) return;
  try {
    const obj = JSON.parse($('bk').value);
    const check = validateBackupData(obj);
    if (check.ok) {
      preview.style.color = 'var(--ok)';
      preview.textContent =
        'Hợp lệ: ' +
        check.posts +
        ' bài đăng · ' +
        check.versions +
        ' phiên bản · ' +
        check.journal +
        ' ghi chép nhật ký.';
    } else {
      preview.style.color = 'var(--err)';
      preview.textContent = check.error;
    }
  } catch {
    preview.style.color = 'var(--err)';
    preview.textContent = 'Cú pháp JSON chưa hợp lệ.';
  }
}

export function bindModals({ onDataMutated, renderJournalNow }) {
  // ===== 1. ĐĂNG BÀI MỚI (#dlg) =====
  let selectedLinkIds = new Set();

  const savePostDraft = debounce(() => {
    const draft = {
      t: $('pt').value,
      h: $('ph').value,
      k: $('pm').value,
      tags: $('ptags').value,
      pc: $('pc').value,
      pb: $('pb').value,
      pk: $('pk').value,
      pf: $('pf').value,
      links: Array.from(selectedLinkIds)
    };
    const hasContent = draft.h || draft.pc || draft.pb || draft.pk || draft.pf || draft.tags;
    if (hasContent) {
      draftStore.set('post', draft);
      if ($('pDraftBar')) $('pDraftBar').style.display = 'inline-flex';
    }
  }, 300);

  $('newp').addEventListener('click', () => {
    ensureAdmin(() => {
      $('pt').innerHTML =
        '<option value="">Chọn thể loại</option>' +
        TOPICS.map((t) => '<option value="' + esc(t[0]) + '">' + esc(t[1]) + '</option>').join('');
      $('fe').textContent = '';
      if ($('plSearch')) $('plSearch').value = '';

      const saved = draftStore.get('post');
      if (saved) {
        $('pt').value = saved.t || '';
        $('ph').value = saved.h || '';
        $('pm').value = saved.k || 'cn';
        $('ptags').value = saved.tags || '';
        $('pc').value = saved.pc || '';
        $('pb').value = saved.pb || '';
        $('pk').value = saved.pk || '';
        $('pf').value = saved.pf || '';
        selectedLinkIds = new Set(Array.isArray(saved.links) ? saved.links : []);
        if ($('pDraftBar')) $('pDraftBar').style.display = 'inline-flex';
      } else {
        $('f').reset();
        selectedLinkIds = new Set();
        if ($('pDraftBar')) $('pDraftBar').style.display = 'none';
      }
      renderLinkCheckboxes('', selectedLinkIds);
      updateWordCount('pb', 'pWordCount');
      $('dlg').showModal();
    });
  });

  if ($('plSearch')) {
    const filterLinks = debounce(() => {
      renderLinkCheckboxes($('plSearch').value, selectedLinkIds);
    }, 120);
    $('plSearch').addEventListener('input', filterLinks);
  }

  $('pl').addEventListener('change', (e) => {
    if (e.target && e.target.type === 'checkbox') {
      const id = +e.target.value;
      if (e.target.checked) selectedLinkIds.add(id);
      else selectedLinkIds.delete(id);
      savePostDraft();
    }
  });

  $('f').addEventListener('input', () => {
    updateWordCount('pb', 'pWordCount');
    savePostDraft();
  });

  if ($('pClearDraft')) {
    $('pClearDraft').addEventListener('click', () => {
      draftStore.clear('post');
      $('f').reset();
      selectedLinkIds = new Set();
      renderLinkCheckboxes($('plSearch') ? $('plSearch').value : '', selectedLinkIds);
      updateWordCount('pb', 'pWordCount');
      if ($('pDraftBar')) $('pDraftBar').style.display = 'none';
      showToast('Đã xóa bản nháp bài đăng.');
    });
  }

  $('cx').addEventListener('click', () => $('dlg').close());

  $('f').addEventListener('submit', (e) => {
    e.preventDefault();
    const h = $('ph').value.trim();
    const t = $('pt').value;
    if (!h || !t) {
      $('fe').textContent = !h ? 'Nhập tiêu đề bài đăng.' : 'Chọn thể loại cho bài đăng.';
      return;
    }

    const parts = [
      ['Ý tưởng cốt lõi', 'pc'],
      ['Diễn giải', 'pb'],
      ['Cơ sở hình thành suy luận', 'pk'],
      ['Những điểm chưa hợp lý', 'pf']
    ]
      .map((f) => [f[0], $(f[1]).value.trim()])
      .filter((a) => a[1]);

    // Hợp nhất các liên kết đã chọn (kể cả khi đang lọc #plSearch)
    collectCheckedLinkIds().forEach((id) => selectedLinkIds.add(id));
    const links = Array.from(selectedLinkIds);

    // SỬA LỖI NGHIÊM TRỌNG V1: dùng #ptags thay vì #pg (vốn trùng với SVG radialGradient)
    const tags = $('ptags').value
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);

    const payload = {
      t,
      k: $('pm').value,
      tags,
      h,
      s: $('pc').value.trim() || $('pb').value.trim() || h,
      links,
      x: parts.map((a) => a[0] + ': ' + a[1]).join('\n\n') || h
    };

    const btn = $('subP');
    btn.disabled = true;
    btn.textContent = 'Đang lưu...';
    $('fe').textContent = '';
    setSyncState('busy', 'Đang lưu lên Drive...');

    apiFetch('/api/posts', { method: 'POST', body: JSON.stringify(payload) })
      .then((res) => {
        if (res.meta) state.meta = res.meta;
        state.offlineCached = false;
        rebuildIndexes(res.data || { posts: [], journal: [] });
        saveOfflineSnapshot(state.data, state.meta);

        state.selTopics = {};
        state.knowledgeFilter = '';
        state.searchQuery = '';
        state.tagFilter = '';
        if ($('q')) $('q').value = '';

        const createdId = res.post && res.post.id != null ? +res.post.id : getPosts()[0]?.id;
        state.curPostId = createdId;
        state.missingPostId = null;
        state.timeVerIdx = -1;
        state.baiVerIdx = -1;
        state.cmpVerIdx = -1;

        draftStore.clear('post');
        selectedLinkIds = new Set();
        if ($('pDraftBar')) $('pDraftBar').style.display = 'none';

        updateMetaUI();
        onDataMutated();
        $('dlg').close();
        $('f').reset();
        location.hash = '#bai/' + state.curPostId;
        showToast('Đã đăng bài và đồng bộ lên ' + (state.meta.driveConnected ? 'Google Drive' : 'máy chủ') + '!');
      })
      .catch((err) => {
        $('fe').textContent = err.message;
        updateMetaUI();
        if (handleAuthFailure(err, () => { updateMetaUI(); openAdminDialog(); })) {
          $('fe').textContent = 'Phiên quản trị không hợp lệ. Vui lòng mở khóa lại rồi bấm đăng.';
        }
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = 'Đăng bài lên Drive';
      });
  });

  // ===== 2. PHIÊN BẢN MỚI (#dv) =====
  const saveVerDraft = debounce(() => {
    const p = getPostById(state.curPostId);
    if (!p) return;
    draftStore.set('ver.' + p.id, {
      from: +$('vb').value,
      l: $('vl').value,
      x: $('vx').value,
      why: $('vw').value,
      ms: $('vm').checked
    });
    if ($('vDraftBar')) $('vDraftBar').style.display = 'inline-flex';
  }, 300);

  $('vb').addEventListener('change', () => {
    const p = getPostById(state.curPostId);
    if (!p) return;
    const nextIdx = +$('vb').value;
    const target = p.v[nextIdx];
    if (!target) return;
    if (
      versionDirty &&
      $('vx').value.trim() !== (p.v[prevBaseIdx]?.x || '').trim() &&
      !window.confirm('Đổi phiên bản gốc sẽ ghi đè nội dung bạn đang chỉnh sửa. Tiếp tục?')
    ) {
      $('vb').value = String(prevBaseIdx);
      return;
    }
    prevBaseIdx = nextIdx;
    $('vx').value = target.x;
    versionDirty = false;
    updateWordCount('vx', 'vWordCount');
    saveVerDraft();
  });

  $('fv').addEventListener('input', (e) => {
    if (e.target && e.target.id === 'vx') versionDirty = true;
    updateWordCount('vx', 'vWordCount');
    saveVerDraft();
  });

  if ($('vClearDraft')) {
    $('vClearDraft').addEventListener('click', () => {
      const p = getPostById(state.curPostId);
      if (!p) return;
      draftStore.clear('ver.' + p.id);
      prevBaseIdx = p.v.length - 1;
      $('vb').value = String(prevBaseIdx);
      $('vl').value = '';
      $('vx').value = p.v[prevBaseIdx].x;
      $('vw').value = '';
      $('vm').checked = false;
      versionDirty = false;
      updateWordCount('vx', 'vWordCount');
      if ($('vDraftBar')) $('vDraftBar').style.display = 'none';
      showToast('Đã xóa bản nháp phiên bản.');
    });
  }

  $('vc').addEventListener('click', () => $('dv').close());

  $('fv').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = getPostById(state.curPostId);
    const x = $('vx').value.trim();
    if (!p || !x) {
      $('ve').textContent = 'Nhập nội dung phiên bản.';
      return;
    }

    const btn = $('subV');
    btn.disabled = true;
    btn.textContent = 'Đang lưu...';
    $('ve').textContent = '';
    setSyncState('busy', 'Đang lưu phiên bản...');

    apiFetch('/api/posts/' + p.id + '/versions', {
      method: 'POST',
      body: JSON.stringify({
        l: $('vl').value.trim(),
        x,
        from: +$('vb').value,
        why: $('vw').value.trim(),
        ms: $('vm').checked
      })
    })
      .then((res) => {
        if (res.meta) state.meta = res.meta;
        state.offlineCached = false;
        rebuildIndexes(res.data || { posts: [], journal: [] });
        saveOfflineSnapshot(state.data, state.meta);

        const updated = getPostById(p.id);
        state.timeVerIdx = updated ? updated.v.length - 1 : -1;
        state.baiVerIdx = state.timeVerIdx;
        state.cmpVerIdx = -1;

        draftStore.clear('ver.' + p.id);
        versionDirty = false;
        if ($('vDraftBar')) $('vDraftBar').style.display = 'none';

        updateMetaUI();
        onDataMutated();
        $('dv').close();
        showToast('Đã lưu phiên bản mới!');
      })
      .catch((err) => {
        $('ve').textContent = err.message;
        updateMetaUI();
        if (handleAuthFailure(err, () => { updateMetaUI(); openAdminDialog(); })) {
          $('ve').textContent = 'Phiên quản trị không hợp lệ. Vui lòng mở khóa lại.';
        }
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = 'Lưu phiên bản';
      });
  });

  // ===== 3. NHẬP / XUẤT JSON (#db) =====
  $('bak').addEventListener('click', () => {
    $('bk').value = JSON.stringify(state.data, null, 2);
    $('bs').textContent = '';
    rsq = false;
    $('brs').textContent = 'Ghi đè lên Drive';
    updateBackupPreview();
    $('db').showModal();
  });

  $('bcl').addEventListener('click', () => $('db').close());
  $('bk').addEventListener('input', () => {
    rsq = false;
    $('brs').textContent = 'Ghi đè lên Drive';
    updateBackupPreview();
  });

  if ($('bdl')) {
    $('bdl').addEventListener('click', () => {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        'the-infinite-mind-' + stamp + '.json',
        $('bk').value || JSON.stringify(state.data, null, 2),
        'application/json;charset=utf-8'
      );
      $('bs').textContent = 'Đã tải file sao lưu JSON về máy.';
    });
  }

  if ($('bup') && $('bfile')) {
    $('bup').addEventListener('click', () => $('bfile').click());
    $('bfile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $('bk').value = String(reader.result || '');
        rsq = false;
        $('brs').textContent = 'Ghi đè lên Drive';
        updateBackupPreview();
        $('bs').textContent = 'Đã nạp file "' + file.name + '". Kiểm tra thông tin bên trên rồi bấm Ghi đè.';
      };
      reader.onerror = () => {
        $('bs').textContent = 'Không thể đọc tệp đã chọn.';
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });
  }

  $('bcp').addEventListener('click', () => {
    const t = $('bk');
    t.select();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(t.value).then(
        () => { $('bs').textContent = 'Đã sao chép JSON.'; },
        () => { $('bs').textContent = 'Không sao chép tự động được. Hãy bấm Ctrl+C.'; }
      );
    } else {
      try {
        document.execCommand('copy');
        $('bs').textContent = 'Đã sao chép JSON.';
      } catch {}
    }
  });

  $('brs').addEventListener('click', () => {
    ensureAdmin(() => {
      let o = null;
      try {
        o = JSON.parse($('bk').value);
      } catch {
        o = null;
      }
      const check = validateBackupData(o);
      if (!check.ok) {
        $('bs').textContent = check.error + ' Dữ liệu hiện tại chưa bị thay đổi.';
        rsq = false;
        return;
      }
      if (!rsq) {
        rsq = true;
        $('brs').textContent = 'Bấm lần nữa để ghi đè (' + check.posts + ' bài)';
        return;
      }

      const btn = $('brs');
      btn.disabled = true;
      btn.textContent = 'Đang đồng bộ...';
      setSyncState('busy', 'Đang ghi đè lên Drive...');

      apiFetch('/api/restore', { method: 'POST', body: JSON.stringify(o) })
        .then((res) => {
          if (res.meta) state.meta = res.meta;
          state.offlineCached = false;
          rebuildIndexes(res.data || { posts: [], journal: [] });
          saveOfflineSnapshot(state.data, state.meta);

          state.curPostId = getPosts()[0]?.id ?? null;
          state.missingPostId = null;
          state.timeVerIdx = -1;
          state.baiVerIdx = -1;
          state.cmpVerIdx = -1;
          state.selTopics = {};
          state.knowledgeFilter = '';
          state.searchQuery = '';
          state.tagFilter = '';
          if ($('q')) $('q').value = '';

          updateMetaUI();
          onDataMutated();
          rsq = false;
          $('bs').textContent = 'Đã cập nhật ' + getPosts().length + ' bài đăng lên kho lưu trữ.';
          showToast('Đã ghi đè ' + getPosts().length + ' bài đăng!');
        })
        .catch((err) => {
          $('bs').textContent = err.message;
          updateMetaUI();
          if (handleAuthFailure(err, () => { updateMetaUI(); openAdminDialog(); })) {
            $('bs').textContent = 'Phiên quản trị không hợp lệ. Vui lòng mở khóa lại.';
          }
        })
        .finally(() => {
          btn.disabled = false;
          btn.textContent = 'Ghi đè lên Drive';
        });
    });
  });

  // ===== 4. NHẬT KÝ SUY LUẬN (#dj) =====
  const saveJournalDraft = debounce(() => {
    const draft = { d: $('jd').value };
    let any = false;
    JF.forEach((f, i) => {
      const v = $('j' + (i + 1)).value;
      if (v.trim()) any = true;
      draft[f[0]] = v;
    });
    if (any) {
      draftStore.set('journal', draft);
      if ($('jDraftBar')) $('jDraftBar').style.display = 'inline-flex';
    }
  }, 300);

  $('newj').addEventListener('click', () => {
    ensureAdmin(() => {
      $('je').textContent = '';
      const saved = draftStore.get('journal');
      if (saved) {
        $('jd').value = saved.d || new Date().toISOString().slice(0, 10);
        JF.forEach((f, i) => {
          $('j' + (i + 1)).value = saved[f[0]] || '';
        });
        if ($('jDraftBar')) $('jDraftBar').style.display = 'inline-flex';
      } else {
        $('fj').reset();
        $('jd').value = new Date().toISOString().slice(0, 10);
        if ($('jDraftBar')) $('jDraftBar').style.display = 'none';
      }
      $('dj').showModal();
    });
  });

  $('fj').addEventListener('input', saveJournalDraft);

  if ($('jClearDraft')) {
    $('jClearDraft').addEventListener('click', () => {
      draftStore.clear('journal');
      $('fj').reset();
      $('jd').value = new Date().toISOString().slice(0, 10);
      if ($('jDraftBar')) $('jDraftBar').style.display = 'none';
      showToast('Đã xóa bản nháp nhật ký.');
    });
  }

  $('jc').addEventListener('click', () => $('dj').close());

  $('fj').addEventListener('submit', (e) => {
    e.preventDefault();
    const en = { d: $('jd').value || new Date().toISOString().slice(0, 10) };
    let any = false;
    JF.forEach((f, i) => {
      const v = $('j' + (i + 1)).value.trim();
      if (v) {
        en[f[0]] = v;
        any = true;
      }
    });
    if (!any) {
      $('je').textContent = 'Hãy điền ít nhất một ô.';
      return;
    }

    const btn = $('subJ');
    btn.disabled = true;
    btn.textContent = 'Đang lưu...';
    $('je').textContent = '';
    setSyncState('busy', 'Đang lưu nhật ký...');

    apiFetch('/api/journal', { method: 'POST', body: JSON.stringify(en) })
      .then((res) => {
        if (res.meta) state.meta = res.meta;
        state.offlineCached = false;
        rebuildIndexes(res.data || { posts: [], journal: [] });
        saveOfflineSnapshot(state.data, state.meta);
        draftStore.clear('journal');
        if ($('jDraftBar')) $('jDraftBar').style.display = 'none';
        updateMetaUI();
        renderJournalNow();
        $('dj').close();
        showToast('Đã lưu ghi chép nhật ký!');
      })
      .catch((err) => {
        $('je').textContent = err.message;
        updateMetaUI();
        if (handleAuthFailure(err, () => { updateMetaUI(); openAdminDialog(); })) {
          $('je').textContent = 'Phiên quản trị không hợp lệ. Vui lòng mở khóa lại.';
        }
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = 'Lưu ghi chép';
      });
  });

  // ===== 5. ĐĂNG NHẬP QUẢN TRỊ (#da) =====
  $('adminBtn').addEventListener('click', () => {
    state.pendingAdminAction = null;
    openAdminDialog();
  });

  $('acx').addEventListener('click', () => {
    state.pendingAdminAction = null;
    $('da').close();
  });

  $('da').addEventListener('close', () => {
    if (!state.adminKey) state.pendingAdminAction = null;
  });

  $('alogout').addEventListener('click', () => {
    clearAdminSession();
    state.pendingAdminAction = null;
    updateMetaUI();
    $('da').close();
    showToast('Đã khóa quyền quản trị.');
  });

  $('fa').addEventListener('submit', (e) => {
    e.preventDefault();
    const pw = $('apw').value.trim();
    if (!pw) {
      $('ae').textContent = 'Vui lòng nhập mật khẩu quản trị.';
      return;
    }
    const btn = $('subA');
    btn.disabled = true;
    btn.textContent = 'Đang kiểm tra...';
    $('ae').textContent = '';

    apiFetch('/api/auth/verify', { method: 'POST', body: JSON.stringify({ password: pw }) })
      .then(() => {
        state.adminKey = pw;
        try {
          sessionStorage.setItem('tim.adminKey', pw);
        } catch {}
        updateMetaUI();
        $('da').close();
        showToast('Đã mở khóa quyền quản trị!');
        if (typeof state.pendingAdminAction === 'function') {
          const fn = state.pendingAdminAction;
          state.pendingAdminAction = null;
          fn();
        }
      })
      .catch((err) => {
        $('ae').textContent = err.message;
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = 'Mở khóa';
      });
  });
}
