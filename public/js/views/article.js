import { NAME, TI, KL } from '../config.js';
import { state, getPosts, getPostById, getNeighbors, rebuildIndexes } from '../state.js';
import {
  $,
  ic,
  esc,
  padCode,
  readMins,
  countWords,
  formatBaiBody,
  downloadTextFile,
  slugifyFilename
} from '../utils.js';
import { apiFetch, handleAuthFailure, saveOfflineSnapshot } from '../api.js';
import { cardTagsHtml, renderCardsHtml, showToast, setSyncState, updateMetaUI } from '../ui.js';

export function resetDeleteConfirm() {
  state.delConfirmId = null;
  clearTimeout(state.delConfirmTimer);
  state.delConfirmTimer = null;
}

export function renderBai() {
  const el = $('bai');
  if (!el) return;

  if (state.missingPostId != null) {
    el.innerHTML =
      '<div class="bai-nav"><a class="hdr-btn" href="#home">' +
      ic('back') +
      'Về trang chủ</a></div>' +
      '<div class="bai-missing">' +
        '<span class="lab">Không tìm thấy · #' + esc(state.missingPostId) + '</span>' +
        '<h2>Bài đăng không tồn tại</h2>' +
        '<p class="d">Liên kết này có thể trỏ tới bài viết đã bị xóa hoặc chưa được đồng bộ từ Google Drive.</p>' +
        '<a class="btn pr" href="#home">' + ic('back') + 'Quay lại danh sách bài đăng</a>' +
      '</div>';
    state.dirty.bai = false;
    return;
  }

  const p = getPostById(state.curPostId) || getPosts()[0];
  if (!p) {
    el.innerHTML = '<div class="empty">Chưa có bài đăng.</div>';
    state.dirty.bai = false;
    return;
  }

  state.curPostId = p.id;
  if (state.baiVerIdx < 0 || state.baiVerIdx >= p.v.length) {
    state.baiVerIdx = p.v.length - 1;
  }

  const v = p.v[state.baiVerIdx];
  const nb = getNeighbors(p);
  const isConfirmDel = state.delConfirmId === p.id;
  const tk = TI[p.t] ? p.t : 'vu-tru-hoc';
  const code = padCode(p.id, 0);
  const rt = readMins(v.x);
  const wc = countWords(v.x);

  const vtabs =
    p.v.length > 1
      ? '<div class="bai-vtabs" role="tablist" aria-label="Chọn phiên bản">' +
        p.v
          .map((item, idx) => {
            const latest = idx === p.v.length - 1;
            return (
              '<button type="button" class="bai-vtab' +
              (idx === state.baiVerIdx ? ' on' : '') +
              '" role="tab" aria-selected="' +
              (idx === state.baiVerIdx) +
              '" data-bver="' +
              idx +
              '">v' +
              (idx + 1) +
              ' · ' +
              esc(item.l || (latest ? 'Mới nhất' : 'Bản thảo')) +
              (latest ? ' ★' : '') +
              '</button>'
            );
          })
          .reverse()
          .join('') +
        '</div>'
      : '';

  el.innerHTML =
    '<div class="bai-nav">' +
      '<a class="hdr-btn" href="#home">' + ic('back') + 'Tất cả bài đăng</a>' +
      '<span class="card-rtime">' + wc + ' từ · ' + esc(rt) + '</span>' +
    '</div>' +
    '<div class="bai-banner t-' + esc(tk) + '">' +
      '<span class="cm-s" aria-hidden="true"></span><span class="cm-s s2" aria-hidden="true"></span>' +
      '<div class="bai-banner-top">' +
        '<div class="bai-banner-badges">' +
          '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
          '<span class="card-topic">' + esc(NAME[p.t] || 'Vũ trụ học') + '</span>' +
          '<span class="kl">' + esc(KL[p.k || 'cn'] || KL.cn) + '</span>' +
          '<span class="card-code">' + esc(code) + ' · ' + esc(rt) + '</span>' +
        '</div>' +
        '<span class="bai-banner-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="40" height="40" decoding="async"></span>' +
      '</div>' +
      '<h2>' + esc(p.h) + '</h2>' +
      cardTagsHtml(p) +
    '</div>' +
    '<div class="row2">' +
      '<button class="btn pr" id="nv" type="button">' + ic('comet') + 'Viết phiên bản mới</button>' +
      '<a class="btn cosmo" href="#thoi-gian" aria-label="Xem các phiên bản (' + p.v.length + ' phiên bản)">' +
        '<span class="cosmo-meteor" aria-hidden="true"></span><span class="cosmo-meteor m2" aria-hidden="true"></span>' +
        '<span class="cosmo-core" aria-hidden="true"><span class="cosmo-orbit"></span>' + ic('time') + '</span>' +
        '<span class="cosmo-t">Xem các phiên bản</span>' +
        '<span class="cosmo-n" aria-hidden="true">' + p.v.length + '</span>' +
      '</a>' +
      '<button class="btn" id="sharePost" type="button">' + ic('share') + 'Sao chép liên kết</button>' +
      '<button class="btn" id="exportMd" type="button">' + ic('download') + 'Xuất Markdown</button>' +
      '<button class="btn danger" id="delPost" type="button">' + (isConfirmDel ? 'Bấm lần nữa để xóa' : 'Xóa bài') + '</button>' +
    '</div>' +
    vtabs +
    '<article class="vtx bai-paper t-' + esc(tk) + '">' +
      '<span class="lab"><span>Phiên bản ' + (state.baiVerIdx + 1) + (state.baiVerIdx === p.v.length - 1 ? ' (mới nhất)' : '') + ' · ' + esc(v.l) + '</span><span>' + (v.at ? esc(v.at) : '✦') + '</span></span>' +
      '<div class="bai-body">' + formatBaiBody(v.x) + '</div>' +
    '</article>' +
    '<span class="lab">Kết nối</span>' +
    (nb.length
      ? '<div class="grid" style="margin-top:.6rem">' + renderCardsHtml(nb) + '</div>'
      : '<div class="empty" style="margin-top:8px">Bài này chưa kết nối với bài nào.</div>');

  state.dirty.bai = false;
  updateReadProgress();
}

export function updateReadProgress() {
  const bar = $('readProgress');
  if (!bar) return;
  const baiView = $('bai');
  if (!baiView || !baiView.classList.contains('on')) {
    bar.style.width = '0%';
    return;
  }
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (max <= 20) {
    bar.style.width = '0%';
    return;
  }
  const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
  bar.style.width = pct.toFixed(1) + '%';
}

export function bindArticleEvents({ ensureAdmin, openVersionModal, openAdminDialog, onDataMutated }) {
  window.addEventListener('scroll', updateReadProgress, { passive: true });
  window.addEventListener('resize', updateReadProgress, { passive: true });

  $('bai').addEventListener('click', (e) => {
    const vt = e.target.closest('[data-bver]');
    if (vt) {
      state.baiVerIdx = +vt.dataset.bver;
      renderBai();
      return;
    }

    if (e.target.closest('#nv')) {
      ensureAdmin(openVersionModal);
      return;
    }

    if (e.target.closest('#sharePost')) {
      const shareUrl = location.origin + location.pathname + '#bai/' + state.curPostId;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl).then(
          () => showToast('Đã sao chép liên kết bài đăng!'),
          () => prompt('Sao chép liên kết bài đăng:', shareUrl)
        );
      } else {
        prompt('Sao chép liên kết bài đăng:', shareUrl);
      }
      return;
    }

    if (e.target.closest('#exportMd')) {
      const p = getPostById(state.curPostId);
      if (!p) return;
      const verIdx = state.baiVerIdx >= 0 && state.baiVerIdx < p.v.length ? state.baiVerIdx : p.v.length - 1;
      const v = p.v[verIdx];
      const md = [
        '# ' + p.h,
        '',
        '- **Thể loại:** ' + (NAME[p.t] || p.t),
        '- **Mức độ tri thức:** ' + (KL[p.k] || KL.cn),
        p.tags.length ? '- **Thẻ:** ' + p.tags.map((t) => '#' + t).join(', ') : '',
        '- **Phiên bản:** v' + (verIdx + 1) + ' — ' + v.l + (v.at ? ' (' + v.at + ')' : ''),
        '',
        v.x,
        v.why ? '\n---\n**Lý do thay đổi:** ' + v.why : ''
      ]
        .filter((line) => line !== '')
        .join('\n');
      downloadTextFile(slugifyFilename(p.h) + '-v' + (verIdx + 1) + '.md', md, 'text/markdown;charset=utf-8');
      showToast('Đã tải xuống bản Markdown (.md).');
      return;
    }

    if (e.target.closest('#delPost')) {
      ensureAdmin(() => {
        if (state.delConfirmId !== state.curPostId) {
          state.delConfirmId = state.curPostId;
          clearTimeout(state.delConfirmTimer);
          state.delConfirmTimer = setTimeout(() => {
            state.delConfirmId = null;
            if ($('bai').classList.contains('on')) renderBai();
          }, 6000);
          renderBai();
          return;
        }

        const targetId = state.curPostId;
        const delBtn = $('delPost');
        if (delBtn) {
          delBtn.disabled = true;
          delBtn.textContent = 'Đang xóa...';
        }
        setSyncState('busy', 'Đang xóa trên Drive...');
        apiFetch('/api/posts/' + targetId, { method: 'DELETE' })
          .then((res) => {
            resetDeleteConfirm();
            if (res.meta) state.meta = res.meta;
            state.offlineCached = false;
            rebuildIndexes(res.data || { posts: [], journal: [] });
            saveOfflineSnapshot(state.data, state.meta);
            state.curPostId = getPosts().length ? getPosts()[0].id : null;
            state.missingPostId = null;
            updateMetaUI();
            onDataMutated();
            location.hash = '#home';
            showToast('Đã xóa bài đăng và cập nhật dữ liệu.');
          })
          .catch((err) => {
            resetDeleteConfirm();
            updateMetaUI();
            if (handleAuthFailure(err, () => { updateMetaUI(); openAdminDialog(); })) {
              showToast('Phiên quản trị không hợp lệ. Vui lòng đăng nhập lại.', true);
            } else {
              showToast(err.message, true);
            }
            if ($('bai').classList.contains('on')) renderBai();
          });
      });
    }
  });
}
