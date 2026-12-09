import { TOPICS, TI, KL, KL_ORDER } from '../config.js';
import { state, getPosts, getNeighborCount } from '../state.js';
import { $, ic, esc, debounce } from '../utils.js';
import { renderCardsHtml } from '../ui.js';

function getFilteredPosts() {
  const anyTopic = TOPICS.some((t) => state.selTopics[t[0]]);
  const q = state.searchQuery.trim().toLowerCase();

  const filtered = getPosts().filter((p) => {
    if (anyTopic && !state.selTopics[p.t]) return false;
    if (state.knowledgeFilter && p.k !== state.knowledgeFilter) return false;
    if (state.tagFilter && p.tags.indexOf(state.tagFilter) < 0) return false;
    if (q) {
      const hay = state.postSearchCache.get(p.id) || '';
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });

  const sorted = filtered.slice();
  switch (state.sortBy) {
    case 'oldest':
      sorted.sort((a, b) => a.id - b.id);
      break;
    case 'versions':
      sorted.sort((a, b) => b.v.length - a.v.length || b.id - a.id);
      break;
    case 'links':
      sorted.sort((a, b) => getNeighborCount(b) - getNeighborCount(a) || b.id - a.id);
      break;
    case 'title':
      sorted.sort((a, b) => a.h.localeCompare(b.h, 'vi'));
      break;
    case 'newest':
    default:
      sorted.sort((a, b) => b.id - a.id);
      break;
  }
  return sorted;
}

export function renderHome() {
  const all = getPosts();
  const pickedTopics = TOPICS.filter((t) => state.selTopics[t[0]]);
  const isAllTopics = pickedTopics.length === 0;

  // Đếm bài theo từng thể loại trong 1 lần duyệt O(N)
  const topicCounts = {};
  const klCounts = { kc: 0, kh: 0, cn: 0 };
  const tagCounts = {};
  for (const p of all) {
    topicCounts[p.t] = (topicCounts[p.t] || 0) + 1;
    if (klCounts[p.k] != null) klCounts[p.k]++;
    for (const tg of p.tags) {
      tagCounts[tg] = (tagCounts[tg] || 0) + 1;
    }
  }

  let fbHtml =
    '<button type="button" data-k="all" aria-pressed="' +
    isAllTopics +
    '">' +
    ic('planet') +
    'Tất cả<small>' +
    all.length +
    ' bài</small></button>';

  for (const t of TOPICS) {
    fbHtml +=
      '<button type="button" data-k="' +
      esc(t[0]) +
      '" aria-pressed="' +
      Boolean(state.selTopics[t[0]]) +
      '">' +
      ic(TI[t[0]]) +
      esc(t[1]) +
      '<small>' +
      (topicCounts[t[0]] || 0) +
      ' bài</small></button>';
  }
  $('fb').innerHTML = fbHtml;

  // Bộ lọc mức độ tri thức
  const kfEl = $('kf');
  if (kfEl) {
    kfEl.innerHTML = KL_ORDER.map((k) => {
      return (
        '<button type="button" data-kf="' +
        esc(k) +
        '" aria-pressed="' +
        (state.knowledgeFilter === k) +
        '">' +
        esc(KL[k]) +
        ' (' +
        (klCounts[k] || 0) +
        ')</button>'
      );
    }).join('');
  }

  // Danh sách thẻ sắp theo mức phổ biến
  const tagKeys = Object.keys(tagCounts).sort(
    (a, b) => tagCounts[b] - tagCounts[a] || a.localeCompare(b, 'vi')
  );
  $('tgs').innerHTML = tagKeys
    .map(
      (t) =>
        '<button type="button" data-g="' +
        esc(t) +
        '" aria-pressed="' +
        (state.tagFilter === t) +
        '">#' +
        esc(t) +
        '</button>'
    )
    .join('');

  const list = getFilteredPosts();
  const hasAnyFilter =
    !isAllTopics ||
    Boolean(state.knowledgeFilter) ||
    Boolean(state.tagFilter) ||
    Boolean(state.searchQuery.trim());

  const resetBtn = $('resetFilters');
  if (resetBtn) resetBtn.style.display = hasAnyFilter ? 'inline-flex' : 'none';

  const qClear = $('qClear');
  if (qClear) qClear.style.display = state.searchQuery ? 'grid' : 'none';

  const parts = [];
  if (!isAllTopics) parts.push('thể loại ' + pickedTopics.map((t) => t[1]).join(', '));
  if (state.knowledgeFilter) parts.push(KL[state.knowledgeFilter]);
  if (state.tagFilter) parts.push('#' + state.tagFilter);
  if (state.searchQuery.trim()) parts.push('từ khóa "' + state.searchQuery.trim() + '"');

  $('fc').textContent =
    'Đang hiển thị ' +
    list.length +
    ' / ' +
    all.length +
    ' bài' +
    (parts.length ? ' · lọc theo ' + parts.join(' · ') : '') +
    '.';

  $('feed').innerHTML = list.length
    ? renderCardsHtml(list)
    : '<div class="empty" style="grid-column:1/-1">' +
      (all.length
        ? 'Không có bài đăng nào khớp bộ lọc hiện tại.'
        : 'Chưa có bài đăng nào trong kho dữ liệu.') +
      '</div>';

  state.dirty.home = false;
}

export function bindHomeEvents() {
  $('fb').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'all') state.selTopics = {};
    else state.selTopics[k] = !state.selTopics[k];
    renderHome();
    const n = document.querySelector('#fb [data-k="' + k + '"]');
    if (n) n.focus();
  });

  const kfEl = $('kf');
  if (kfEl) {
    kfEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-kf]');
      if (!b) return;
      const k = b.dataset.kf;
      state.knowledgeFilter = state.knowledgeFilter === k ? '' : k;
      renderHome();
    });
  }

  $('tgs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-g]');
    if (!b) return;
    state.tagFilter = state.tagFilter === b.dataset.g ? '' : b.dataset.g;
    renderHome();
  });

  const debouncedRender = debounce(() => renderHome(), 140);
  $('q').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    const qClear = $('qClear');
    if (qClear) qClear.style.display = state.searchQuery ? 'grid' : 'none';
    debouncedRender();
  });

  const qClear = $('qClear');
  if (qClear) {
    qClear.addEventListener('click', () => {
      state.searchQuery = '';
      $('q').value = '';
      $('q').focus();
      renderHome();
    });
  }

  const sortSel = $('sortSel');
  if (sortSel) {
    sortSel.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderHome();
    });
  }

  const resetBtn = $('resetFilters');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.selTopics = {};
      state.knowledgeFilter = '';
      state.tagFilter = '';
      state.searchQuery = '';
      $('q').value = '';
      renderHome();
    });
  }
}
