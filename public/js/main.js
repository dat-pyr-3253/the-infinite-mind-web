import { state, getPosts, getPostById, rebuildIndexes } from './state.js';
import { $, esc } from './utils.js';
import { apiFetch, saveOfflineSnapshot, readOfflineSnapshot } from './api.js';
import {
  showToast,
  setSyncState,
  updateMetaUI,
  initThemeAndMotionControls,
  initCardAuraEffect
} from './ui.js';
import { renderHome, bindHomeEvents } from './views/home.js';
import { renderBai, resetDeleteConfirm, updateReadProgress, bindArticleEvents } from './views/article.js';
import { renderMus, bindMuseumEvents } from './views/museum.js';
import { renderTime, bindTimelineEvents } from './views/timeline.js';
import { renderMap, bindMindMapEvents } from './views/mindmap.js';
import { renderJ, bindJournalEvents } from './views/journal.js';
import { ensureAdmin, openAdminDialog, openVersionModal, bindModals } from './modals.js';

const views = document.querySelectorAll('[data-v]');
const tabs = document.querySelectorAll('nav.tabs a');
let activeViewId = 'home';

function renderActiveView(id = activeViewId) {
  if (id === 'home' && state.dirty.home) renderHome();
  else if (id === 'bao-tang' && state.dirty.mus) renderMus();
  else if (id === 'thoi-gian' && state.dirty.time) renderTime();
  else if (id === 'nhat-ky' && state.dirty.journal) renderJ();
  else if (id === 'ban-do' && state.dirty.map) renderMap();
  else if (id === 'bai' && state.dirty.bai) renderBai();
}

function updateDocumentTitle(id) {
  const names = {
    home: 'The Infinite Mind — Không gian tư duy',
    'bao-tang': 'Bảo tàng giả thuyết · The Infinite Mind',
    'thoi-gian': 'Dòng thời gian phiên bản · The Infinite Mind',
    'nhat-ky': 'Nhật ký suy luận · The Infinite Mind',
    'ban-do': 'Bản đồ tư duy · The Infinite Mind'
  };
  if (id === 'bai') {
    const p = state.missingPostId == null ? getPostById(state.curPostId) : null;
    document.title = p ? p.h + ' · The Infinite Mind' : 'Bài đăng · The Infinite Mind';
  } else {
    document.title = names[id] || 'The Infinite Mind';
  }
}

function route() {
  const raw = location.hash.slice(1) || 'home';
  let id = raw;
  state.missingPostId = null;

  if (raw.indexOf('bai/') === 0) {
    const num = Number(raw.slice(4));
    if (Number.isFinite(num) && getPostById(num)) {
      if (state.curPostId !== num) {
        state.curPostId = num;
        state.timeVerIdx = -1;
        state.baiVerIdx = -1;
        state.cmpVerIdx = -1;
        resetDeleteConfirm();
      }
      state.dirty.bai = true;
    } else if (getPosts().length > 0 || state.meta.lastSyncedAt || state.offlineCached) {
      state.missingPostId = raw.slice(4) || '?';
      state.dirty.bai = true;
    }
    id = 'bai';
  }

  let matched = false;
  views.forEach((v) => {
    if (v.dataset.v === id) matched = true;
  });
  if (!matched) id = 'home';

  activeViewId = id;
  views.forEach((v) => v.classList.toggle('on', v.dataset.v === id));
  tabs.forEach((a) => {
    if (a.dataset.s === id) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });

  if (id === 'thoi-gian') renderTime();
  else if (id === 'bai') renderBai();
  else renderActiveView(id);

  updateDocumentTitle(id);
  updateReadProgress();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderLoadError(message, hasSnapshot) {
  const box = $('loadErr');
  if (!box) return;
  box.style.display = 'flex';
  box.innerHTML =
    '<span>Không tải được dữ liệu: ' + esc(message) + '</span>' +
    '<div class="err-box-acts">' +
      '<button type="button" class="hdr-btn" id="retryLoadBtn">Thử lại</button>' +
      (hasSnapshot && !state.offlineCached
        ? '<button type="button" class="hdr-btn" id="useCacheBtn">Xem bản đệm gần nhất</button>'
        : '') +
    '</div>';
}

function loadFromServer(forceRefresh = false) {
  setSyncState('busy', forceRefresh ? 'Đang làm mới từ Drive...' : 'Đang tải dữ liệu...');
  const errBox = $('loadErr');
  if (errBox) errBox.style.display = 'none';

  return apiFetch('/api/data' + (forceRefresh ? '?refresh=1' : ''))
    .then((res) => {
      if (res.meta) state.meta = res.meta;
      state.offlineCached = false;
      rebuildIndexes(res.data || { journal: [], posts: [] });
      saveOfflineSnapshot(state.data, state.meta);
      updateMetaUI();
      route();
      if (forceRefresh) showToast('Đã tải dữ liệu mới nhất.');
    })
    .catch((err) => {
      setSyncState('err', 'Lỗi kết nối');
      const snap = readOfflineSnapshot();
      renderLoadError(err.message, Boolean(snap && snap.data));
      if (!getPosts().length && $('feed')) {
        $('feed').innerHTML =
          '<div class="empty" style="grid-column:1/-1">Không thể kết nối máy chủ dữ liệu. Hãy bấm <strong>Thử lại</strong>' +
          (snap && snap.data ? ' hoặc <strong>Xem bản đệm gần nhất</strong>.' : '.') +
          '</div>';
      }
      showToast(err.message, true);
    });
}

// Khởi tạo giao diện & sự kiện toàn cục
initThemeAndMotionControls();
initCardAuraEffect();
bindHomeEvents();
bindMuseumEvents();
bindTimelineEvents({ ensureAdmin, openVersionModal });
bindMindMapEvents();
bindJournalEvents();
bindArticleEvents({
  ensureAdmin,
  openVersionModal,
  openAdminDialog,
  onDataMutated: () => renderActiveView()
});
bindModals({
  onDataMutated: () => renderActiveView(),
  renderJournalNow: () => renderJ()
});

// Nút làm mới & các nút xử lý lỗi tải dữ liệu
$('refreshBtn').addEventListener('click', () => loadFromServer(true));

$('loadErr').addEventListener('click', (e) => {
  if (e.target.closest('#retryLoadBtn')) {
    loadFromServer(true);
    return;
  }
  if (e.target.closest('#useCacheBtn')) {
    const snap = readOfflineSnapshot();
    if (!snap || !snap.data) return;
    state.offlineCached = true;
    if (snap.meta) state.meta = snap.meta;
    rebuildIndexes(snap.data);
    updateMetaUI();
    $('loadErr').style.display = 'none';
    route();
    showToast('Đang hiển thị bản đệm ngoại tuyến gần nhất.');
  }
});

// Đồng bộ curPostId khi click vào bất kỳ thẻ bài hoặc nút sao nào có data-id
document.addEventListener('click', (e) => {
  const c = e.target.closest && e.target.closest('[data-id]');
  if (c) {
    const id = +c.dataset.id;
    if (Number.isFinite(id)) {
      state.curPostId = id;
      state.missingPostId = null;
      state.timeVerIdx = -1;
      state.baiVerIdx = -1;
      state.cmpVerIdx = -1;
      resetDeleteConfirm();
      state.dirty.bai = true;
      state.dirty.time = true;
    }
  }
  // Khi bấm vào hub chủ đề trên Bản đồ, cuộn mượt tới dòng chủ đề tương ứng trong Bảo tàng
  const hub = e.target.closest && e.target.closest('a[data-hub]');
  if (hub) {
    const targetTopic = hub.dataset.hub;
    setTimeout(() => {
      const lane = document.querySelector('.lane[data-lane="' + targetTopic + '"]');
      if (lane) lane.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }
});

// Phím tắt hữu ích: nhấn "/" để nhảy nhanh vào ô tìm kiếm của màn hình hiện tại
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (document.querySelector('dialog[open]')) return;

  const targetInput =
    activeViewId === 'home'
      ? $('q')
      : activeViewId === 'nhat-ky'
      ? $('jq')
      : activeViewId === 'ban-do'
      ? $('mapSearch')
      : null;

  if (targetInput) {
    e.preventDefault();
    targetInput.focus();
  }
});

window.addEventListener('hashchange', route);
loadFromServer(false);
