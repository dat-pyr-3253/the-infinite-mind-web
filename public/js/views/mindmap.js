import { BASE, TOPIC_COLOR, NAME } from '../config.js';
import { state, getPosts, getPostById, getNeighborCount } from '../state.js';
import { $, esc, shortLabel, debounce } from '../utils.js';
import { showToast } from '../ui.js';

let mapStarsReady = false;
let activeTipNode = null;
let lastTouchNode = null;

function initMapStars() {
  if (mapStarsReady || !$('mapStars')) return;
  mapStarsReady = true;
  let s = '';
  let seed = 42;
  const cls = ['', 'c1', 'c2', 'c3'];
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }
  for (let i = 0; i < 85; i++) {
    const x = (24 + rnd() * 1552).toFixed(1);
    const y = (24 + rnd() * 932).toFixed(1);
    const r = (0.9 + rnd() * 1.9).toFixed(1);
    const cl = cls[i % cls.length];
    s += '<circle class="m-star' + (cl ? ' ' + cl : '') + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
  }
  $('mapStars').innerHTML = s;
}

export function applyMapZoom() {
  const svg = $('mapSvg');
  if (svg) svg.style.width = (state.mapZoom * 100).toFixed(0) + '%';
  const pct = $('mapZoomReset');
  if (pct) pct.textContent = Math.round(state.mapZoom * 100) + '%';
}

export function centerMapViewport() {
  const vp = $('mapViewport');
  if (!vp) return;
  vp.scrollLeft = Math.max(0, (vp.scrollWidth - vp.clientWidth) / 2);
  vp.scrollTop = Math.max(0, (vp.scrollHeight - vp.clientHeight) / 2);
}

// Đẩy nhẹ các nút quá gần nhau (collision repulsion) để bản đồ không bị chồng chữ khi nhiều bài
function relaxPositions(posMap, hubs) {
  const ids = Object.keys(posMap);
  const minDist = 66;
  const hubClear = 78;
  for (let iter = 0; iter < 6; iter++) {
    for (let i = 0; i < ids.length; i++) {
      const a = posMap[ids[i]];
      // Tránh đè lên các hub chủ đề
      for (const h of hubs) {
        const dx = a[0] - h[0];
        const dy = a[1] - h[1];
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist < hubClear) {
          const push = (hubClear - dist) * 0.55;
          a[0] += (dx / dist) * push;
          a[1] += (dy / dist) * push;
        }
      }
      // Tránh đè giữa 2 nút bài đăng
      for (let j = i + 1; j < ids.length; j++) {
        const b = posMap[ids[j]];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const ox = (dx / dist) * push;
          const oy = (dy / dist) * push;
          a[0] -= ox;
          a[1] -= oy;
          b[0] += ox;
          b[1] += oy;
        }
      }
      a[0] = Math.min(1515, Math.max(85, a[0]));
      a[1] = Math.min(915, Math.max(70, a[1]));
    }
  }
}

function updateInspector(postId) {
  const box = $('mapInspector');
  if (!box) return;
  const p = getPostById(postId);
  if (!p) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const nbCount = getNeighborCount(p);
  box.style.display = 'flex';
  box.innerHTML =
    '<div class="map-inspector-info">' +
      '<p class="map-inspector-title">' + esc(p.h) + '</p>' +
      '<div class="map-inspector-sub">' +
        esc(NAME[p.t] || 'Vũ trụ học') + ' · ' + p.v.length + ' phiên bản' +
        (nbCount ? ' · ' + nbCount + ' liên kết' : '') +
      '</div>' +
    '</div>' +
    '<div class="map-inspector-acts">' +
      '<a class="hdr-btn" href="#bai/' + esc(p.id) + '" data-id="' + esc(p.id) + '">Mở bài viết →</a>' +
      '<button type="button" class="hdr-btn" id="mapInspectorClose">Đóng</button>' +
    '</div>';
}

export function applyMapFilters() {
  const svg = $('mapSvg');
  if (!svg) return;
  const topic = state.mapTopicFilter;
  const q = state.mapSearchQuery.trim().toLowerCase();

  svg.querySelectorAll('.pnode').forEach((node) => {
    const pid = +node.dataset.id;
    const nTopic = node.dataset.topic || '';
    const hay = state.postSearchCache.get(pid) || '';
    const topicOk = !topic || nTopic === topic;
    const qOk = !q || hay.indexOf(q) > -1;
    node.classList.toggle('dimmed', !(topicOk && qOk));
    node.classList.toggle('match', Boolean(q) && topicOk && qOk);
  });

  svg.querySelectorAll('.br').forEach((line) => {
    const lt = line.dataset.topic || '';
    line.classList.toggle('dimmed', Boolean(topic && lt !== topic));
  });

  document.querySelectorAll('#mapLegend button[data-mtopic]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.mtopic === topic));
  });
}

export function renderMap() {
  initMapStars();
  const all = getPosts();
  const groups = {};
  const pos = {};
  let br = '';
  let ln = '';
  let nodes = '';

  all.forEach((p) => {
    const tk = BASE[p.t] ? p.t : 'vu-tru-hoc';
    if (!groups[tk]) groups[tk] = [];
    groups[tk].push(p);
  });

  const baseAngle = {
    'khong-gian-thoi-gian': -2.35,
    'vu-tru-hoc': -0.85,
    'triet-hoc': 0.12,
    'vat-ly': -1.57,
    'y-thuc': 2.25,
    'cau-hoi': 0.85
  };

  Object.keys(groups).forEach((tk) => {
    const list = groups[tk];
    const b = BASE[tk];
    const startAng = baseAngle[tk] != null ? baseAngle[tk] : 0;
    list.forEach((p, k) => {
      const ring = k < 6 ? 0 : k < 16 ? 1 : 2;
      const ringStart = ring === 0 ? 0 : ring === 1 ? 6 : 16;
      const ringCap = ring === 0 ? 6 : ring === 1 ? 10 : 14;
      const ringTotal = Math.min(ringCap, list.length - ringStart);
      const idxInRing = k - ringStart;
      const r = ring === 0 ? 116 : ring === 1 ? 182 : 242;
      let angle;
      if (ring === 0 && ringTotal <= 3) {
        const spread = ringTotal === 1 ? 0 : ringTotal === 2 ? 1.55 : 2.35;
        angle = startAng + (ringTotal === 1 ? 0 : -spread / 2 + (idxInRing / (ringTotal - 1)) * spread);
      } else {
        angle = startAng + ring * 0.42 + (idxInRing / Math.max(1, ringTotal)) * Math.PI * 2;
      }
      const x = Math.min(1515, Math.max(85, b[0] + r * Math.cos(angle)));
      const y = Math.min(915, Math.max(70, b[1] + r * Math.sin(angle)));
      pos[p.id] = [x, y];
    });
  });

  const hubs = Object.values(BASE).concat([[550, 150]]);
  relaxPositions(pos, hubs);

  all.forEach((p) => {
    const tk = BASE[p.t] ? p.t : 'vu-tru-hoc';
    const b = BASE[tk];
    const col = TOPIC_COLOR[tk] || '#38bdf8';
    const o = pos[p.id];
    br +=
      '<line class="br" data-topic="' + esc(tk) + '" style="--nc:' + col + '" x1="' + b[0] + '" y1="' + b[1] + '" x2="' + o[0].toFixed(1) + '" y2="' + o[1].toFixed(1) + '"/>';
  });

  // Lọc trùng liên kết chéo
  const seenPair = {};
  const uniqueLinks = [];
  all.forEach((p) => {
    p.links.forEach((id) => {
      if (pos[id] && pos[p.id] && id !== p.id) {
        const a = Math.min(p.id, id);
        const b = Math.max(p.id, id);
        const key = a + '-' + b;
        if (!seenPair[key]) {
          seenPair[key] = 1;
          uniqueLinks.push([a, b]);
        }
      }
    });
  });

  if (state.mapOverview) {
    uniqueLinks.forEach((pair, idx) => {
      const p1 = pos[pair[0]];
      const p2 = pos[pair[1]];
      const dx = p2[0] - p1[0];
      const dy = p2[1] - p1[1];
      const dist = Math.hypot(dx, dy) || 1;
      const mx = (p1[0] + p2[0]) / 2;
      const my = (p1[1] + p2[1]) / 2;
      const sign = idx % 2 === 0 ? 1 : -1;
      const bend = Math.min(110, dist * 0.18) * sign;
      const cx = mx + (-dy / dist) * bend;
      const cy = my + (dx / dist) * bend;
      ln +=
        '<path class="ln" data-a="' + pair[0] + '" data-b="' + pair[1] + '" d="M' +
        p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' +
        p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + '"/>';
    });
  }

  all.forEach((p) => {
    const o = pos[p.id];
    const tk = BASE[p.t] ? p.t : 'vu-tru-hoc';
    const col = TOPIC_COLOR[tk] || '#38bdf8';
    const nbCount = getNeighborCount(p);
    const sub = (NAME[p.t] || 'Vũ trụ học') + (nbCount ? ' · ' + nbCount + ' liên kết' : '');
    nodes +=
      '<a class="pnode" style="--nc:' + col + '" href="#bai/' + esc(p.id) + '" data-id="' + esc(p.id) + '" data-topic="' + esc(tk) + '" data-n="' + esc(p.h) + '" data-sub="' + esc(sub) + '" aria-label="' + esc(p.h) + '" tabindex="0">' +
        '<circle class="bc-ring" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="17"/>' +
        '<circle class="bc" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="10"/>' +
        '<circle class="bc-core" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="3.6"/>' +
        '<text class="plab" x="' + o[0].toFixed(1) + '" y="' + (o[1] + 29).toFixed(1) + '">' + esc(shortLabel(p.h, 20)) + '</text>' +
      '</a>';
  });

  $('br').innerHTML = br + ln + nodes;
  state.dirty.map = false;
  activeTipNode = null;

  if ($('mapSvg')) $('mapSvg').classList.remove('has-hi');
  if ($('mapShell')) $('mapShell').classList.toggle('is-overview', state.mapOverview);
  if ($('mapOverviewBtn')) $('mapOverviewBtn').setAttribute('aria-pressed', String(state.mapOverview));
  if ($('mapOverviewText')) $('mapOverviewText').textContent = state.mapOverview ? 'Thu gọn bản đồ' : 'Toàn Cảnh';
  if ($('mapLinkBadge')) $('mapLinkBadge').textContent = String(uniqueLinks.length);
  if ($('mapStat')) {
    $('mapStat').textContent = state.mapOverview
      ? 'Toàn Cảnh · Đang hiển thị toàn bộ ' + all.length + ' bài đăng & ' + uniqueLinks.length + ' liên kết chéo'
      : 'Chế độ gọn · Đang ẩn ' + uniqueLinks.length + ' liên kết chéo — Bấm Toàn Cảnh để xem toàn bộ';
  }

  applyMapZoom();
  applyMapFilters();
}

function clearMapHi() {
  const svg = $('mapSvg');
  if (!svg) return;
  svg.classList.remove('has-hi');
  svg.querySelectorAll('.hi').forEach((el) => el.classList.remove('hi'));
}

function hiMapNode(pid) {
  if (!state.mapOverview) return;
  const svg = $('mapSvg');
  if (!svg) return;
  clearMapHi();
  const connected = { [pid]: 1 };
  let anyEdge = false;
  svg.querySelectorAll('.ln').forEach((edge) => {
    const a = +edge.dataset.a;
    const b = +edge.dataset.b;
    if (a === pid || b === pid) {
      edge.classList.add('hi');
      connected[a] = 1;
      connected[b] = 1;
      anyEdge = true;
    }
  });
  if (!anyEdge) return;
  svg.classList.add('has-hi');
  svg.querySelectorAll('.pnode').forEach((node) => {
    if (connected[+node.dataset.id]) node.classList.add('hi');
  });
}

function showTip(a) {
  if (!a || a === activeTipNode) return;
  activeTipNode = a;
  const c = a.querySelector('.bc') || a.querySelector('circle');
  const tp = $('tip');
  if (!c || !tp) return;
  const x = +c.getAttribute('cx');
  const y = +c.getAttribute('cy');
  const sub = a.dataset.sub || '';
  tp.innerHTML = '<rect class="tr"></rect><text class="tt"></text>' + (sub ? '<text class="tt-sub"></text>' : '');
  const t = tp.querySelector('.tt');
  const s = tp.querySelector('.tt-sub');
  const r = tp.querySelector('.tr');
  t.textContent = a.dataset.n;
  if (s) s.textContent = sub;
  const bt = t.getBBox();
  const bs = s ? s.getBBox() : { width: 0, height: 0 };
  const w = Math.max(bt.width, bs.width) + 34;
  const h = sub ? bt.height + bs.height + 26 : bt.height + 20;
  const px = Math.min(Math.max(x, w / 2 + 12), 1588 - w / 2);
  const py = y - 28 - h < 12 ? y + 36 : y - 28 - h;
  r.setAttribute('x', px - w / 2);
  r.setAttribute('y', py);
  r.setAttribute('width', w);
  r.setAttribute('height', h);
  t.setAttribute('x', px);
  t.setAttribute('y', py + (sub ? 25 : h / 2 + 5));
  if (s) {
    s.setAttribute('x', px);
    s.setAttribute('y', py + 44);
  }
  hiMapNode(+a.dataset.id);
}

function hideTip() {
  activeTipNode = null;
  if ($('tip')) $('tip').innerHTML = '';
  clearMapHi();
}

export function bindMindMapEvents() {
  const br = $('br');
  if (br) {
    br.addEventListener('mouseover', (e) => {
      const a = e.target.closest && e.target.closest('a[data-n]');
      if (a) showTip(a);
    });
    br.addEventListener('focusin', (e) => {
      const a = e.target.closest && e.target.closest('a[data-n]');
      if (a) {
        showTip(a);
        updateInspector(+a.dataset.id);
      }
    });
    br.addEventListener('mouseout', (e) => {
      const a = e.target.closest && e.target.closest('a[data-n]');
      if (!a) return;
      if (e.relatedTarget && a.contains(e.relatedTarget)) return;
      hideTip();
    });
    br.addEventListener('focusout', (e) => {
      const a = e.target.closest && e.target.closest('a[data-n]');
      if (a && (!e.relatedTarget || !a.contains(e.relatedTarget))) hideTip();
    });
    br.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-n]');
      if (!a) return;
      if (matchMedia('(hover:hover)').matches) return;
      if (lastTouchNode !== a) {
        e.preventDefault();
        lastTouchNode = a;
        showTip(a);
        updateInspector(+a.dataset.id);
      } else {
        lastTouchNode = null;
      }
    });
  }

  const inspector = $('mapInspector');
  if (inspector) {
    inspector.addEventListener('click', (e) => {
      if (e.target.closest('#mapInspectorClose')) {
        lastTouchNode = null;
        hideTip();
        updateInspector(null);
      }
    });
  }

  if ($('mapOverviewBtn')) {
    $('mapOverviewBtn').addEventListener('click', () => {
      state.mapOverview = !state.mapOverview;
      if (state.mapOverview) state.mapZoom = 1;
      hideTip();
      renderMap();
      showToast(
        state.mapOverview
          ? 'Toàn Cảnh: Đã hiển thị toàn bộ liên kết giữa các bài đăng.'
          : 'Đã thu gọn bản đồ và ẩn các liên kết chéo.'
      );
    });
  }

  if ($('mapZoomIn')) {
    $('mapZoomIn').addEventListener('click', () => {
      state.mapZoom = Math.min(2.2, +(state.mapZoom + 0.2).toFixed(2));
      applyMapZoom();
    });
  }
  if ($('mapZoomOut')) {
    $('mapZoomOut').addEventListener('click', () => {
      state.mapZoom = Math.max(0.7, +(state.mapZoom - 0.2).toFixed(2));
      applyMapZoom();
    });
  }
  if ($('mapZoomReset')) {
    $('mapZoomReset').addEventListener('click', () => {
      state.mapZoom = 1;
      applyMapZoom();
    });
  }
  if ($('mapFitBtn')) {
    $('mapFitBtn').addEventListener('click', () => {
      state.mapZoom = 1;
      applyMapZoom();
      centerMapViewport();
    });
  }

  const mapSearch = $('mapSearch');
  if (mapSearch) {
    const debouncedFilter = debounce(() => applyMapFilters(), 140);
    mapSearch.addEventListener('input', (e) => {
      state.mapSearchQuery = e.target.value;
      debouncedFilter();
    });
  }

  const legend = $('mapLegend');
  if (legend) {
    legend.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-mtopic]');
      if (!btn) return;
      const tk = btn.dataset.mtopic;
      state.mapTopicFilter = state.mapTopicFilter === tk ? '' : tk;
      applyMapFilters();
    });
  }

  // Kéo chuột để di chuyển + Ctrl/Cmd + cuộn để thu phóng mượt
  const vp = $('mapViewport');
  if (vp) {
    let mdr = null;
    let mmoved = false;
    vp.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      mdr = { x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop };
      mmoved = false;
    });
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!mdr) return;
        const dx = e.clientX - mdr.x;
        const dy = e.clientY - mdr.y;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) mmoved = true;
        vp.scrollLeft = mdr.l - dx;
        vp.scrollTop = mdr.t - dy;
      },
      { passive: true }
    );
    window.addEventListener('pointerup', () => { mdr = null; });
    window.addEventListener('pointercancel', () => { mdr = null; });
    vp.addEventListener(
      'click',
      (e) => {
        if (mmoved) {
          e.preventDefault();
          e.stopPropagation();
          mmoved = false;
        }
      },
      true
    );
    vp.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        state.mapZoom = Math.min(2.2, Math.max(0.7, +(state.mapZoom + delta).toFixed(2)));
        applyMapZoom();
      },
      { passive: false }
    );
  }
}
