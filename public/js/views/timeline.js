import { NAME, TI } from '../config.js';
import { state, getPosts, getPostById } from '../state.js';
import { $, ic, esc, padCode, shortLabel, formatBaiBody, diffTexts } from '../utils.js';

export function renderTime() {
  const ps = getPosts();
  const p = getPostById(state.curPostId) || ps[0];
  if (!p) {
    $('tp').innerHTML = '';
    if ($('tmeta')) $('tmeta').innerHTML = '';
    if ($('thead')) $('thead').innerHTML = '';
    $('tg').innerHTML = '';
    $('tx').className = 'vtx';
    $('tx').innerHTML = '<div class="empty">Chưa có bài đăng.</div>';
    if ($('timeReadBtn')) $('timeReadBtn').href = '#home';
    state.dirty.time = false;
    return;
  }

  state.curPostId = p.id;
  if ($('timeReadBtn')) $('timeReadBtn').href = '#bai/' + p.id;

  const tk = TI[p.t] ? p.t : 'vu-tru-hoc';
  $('tp').innerHTML = ps
    .map(
      (o) =>
        '<option value="' +
        esc(o.id) +
        '"' +
        (o.id === state.curPostId ? ' selected' : '') +
        '>' +
        esc(o.h) +
        ' · ' +
        esc(NAME[o.t] || 'Vũ trụ học') +
        '</option>'
    )
    .join('');

  const V = p.v;
  const n = V.length;
  const msCount = V.filter((item) => Boolean(item.ms)).length;
  if (state.timeVerIdx < 0 || state.timeVerIdx >= n) state.timeVerIdx = n - 1;
  if (state.cmpVerIdx >= n || state.cmpVerIdx === state.timeVerIdx) state.cmpVerIdx = -1;

  if ($('tmeta')) {
    $('tmeta').innerHTML =
      '<span class="t-chip">' +
      n +
      ' phiên bản</span>' +
      (msCount ? '<span class="t-chip ms">★ ' + msCount + ' bước ngoặt</span>' : '');
  }
  if ($('tboard')) $('tboard').className = 'time-board t-' + tk;
  if ($('thead')) {
    $('thead').innerHTML =
      '<span class="cm-s" aria-hidden="true"></span><span class="cm-s s2" aria-hidden="true"></span>' +
      '<div class="time-cosmo-l">' +
        '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
        '<div><span class="card-topic">' + esc(NAME[p.t] || 'Vũ trụ học') + '</span><div class="time-cosmo-title">' + esc(p.h) + '</div></div>' +
      '</div>' +
      '<div class="time-cosmo-r">' +
        '<span class="lane-pill">' + esc(padCode(p.id, 0)) + ' · v' + n + '.0</span>' +
        '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22" decoding="async"></span>' +
      '</div>';
  }

  // Bảo vệ chỉ số nhánh cha an toàn nếu dữ liệu có from ngoài biên
  const par = V.map((v, i) => {
    if (!i) return -1;
    const rawFrom = v.from == null ? i - 1 : +v.from;
    return Number.isInteger(rawFrom) && rawFrom >= 0 && rawFrom < i ? rawFrom : i - 1;
  });

  const lane = [];
  const kids = {};
  let mx = 0;
  V.forEach((v, i) => {
    if (!i) {
      lane[0] = 0;
      return;
    }
    const s = par[i];
    if (kids[s]) lane[i] = ++mx;
    else lane[i] = lane[s];
    kids[s] = 1;
  });

  const pt = V.map((v, i) => [115 + i * 215, 82 + lane[i] * 116]);
  const W = Math.max(780, 230 + (n - 1) * 215);
  const H = Math.max(205, 165 + mx * 116);

  let g =
    '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Các phiên bản">';
  g +=
    '<defs><linearGradient id="tl-grad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#c084fc"/><stop offset="100%" stop-color="#fde047"/></linearGradient></defs>';

  for (let lnIdx = 0; lnIdx <= mx; lnIdx++) {
    const gy = 82 + lnIdx * 116;
    g += '<line class="tl-guide" x1="24" y1="' + gy + '" x2="' + (W - 24) + '" y2="' + gy + '"/>';
  }
  const starCount = Math.max(18, Math.min(80, n * 6));
  for (let st = 0; st < starCount; st++) {
    const sx = ((st * 137 + 41) % (W - 40)) + 20;
    const sy = ((st * 89 + 19) % (H - 30)) + 15;
    const sr = st % 3 === 0 ? 1.6 : 1.1;
    const fill = st % 4 === 0 ? '#fde68a' : st % 3 === 0 ? '#7dd3fc' : '#ffffff';
    g += '<circle cx="' + sx + '" cy="' + sy + '" r="' + sr + '" fill="' + fill + '" opacity=".5"/>';
  }
  for (let i = 1; i < n; i++) {
    const x1 = pt[par[i]][0];
    const y1 = pt[par[i]][1];
    const x2 = pt[i][0];
    const y2 = pt[i][1];
    if (y1 === y2) {
      g += '<path class="tl-edge" d="M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2 + '"/>';
    } else {
      const cxm = (x1 + x2) / 2;
      g += '<path class="tl-edge" d="M' + x1 + ',' + y1 + ' C' + cxm + ',' + y1 + ' ' + cxm + ',' + y2 + ' ' + x2 + ',' + y2 + '"/>';
    }
  }
  pt.forEach((o, i) => {
    const x = o[0];
    const y = o[1];
    const lbl = shortLabel(V[i].l || 'Bản ' + (i + 1), 22);
    g +=
      '<g class="vn' +
      (V[i].ms ? ' ms' : '') +
      (i === state.timeVerIdx ? ' on' : '') +
      '" data-i="' + i + '" tabindex="0" role="button" aria-label="Phiên bản ' + (i + 1) + ': ' + esc(V[i].l) + (V[i].ms ? ' (bước ngoặt)' : '') + '">' +
        '<circle class="vn-halo" cx="' + x + '" cy="' + y + '" r="24"/>' +
        '<polygon points="' + x + ',' + (y - 16) + ' ' + (x + 16) + ',' + y + ' ' + x + ',' + (y + 16) + ' ' + (x - 16) + ',' + y + '"/>' +
        '<text class="vn-num" x="' + x + '" y="' + (y + 3.5) + '">v' + (i + 1) + '</text>' +
        '<text x="' + x + '" y="' + (y + 42) + '">Phiên bản ' + (i + 1) + (V[i].ms ? ' ★' : '') + '</text>' +
        '<text class="t2" x="' + x + '" y="' + (y + 58) + '">' + esc(lbl) + '</text>' +
        (V[i].at ? '<text class="t3" x="' + x + '" y="' + (y - 31) + '">' + esc(V[i].at) + '</text>' : '') +
      '</g>';
  });
  $('tg').innerHTML = g + '</svg>';

  // Tự căn vùng cuộn tới phiên bản đang chọn nếu biểu đồ rộng
  const scr = $('timeScr');
  if (scr && pt[state.timeVerIdx]) {
    const targetX = Math.max(0, pt[state.timeVerIdx][0] - scr.clientWidth / 2);
    scr.scrollLeft = targetX;
  }

  const v = V[state.timeVerIdx];
  $('tx').className = 'vtx bai-paper t-' + tk;
  let h =
    '<span class="lab"><span>Phiên bản ' +
    (state.timeVerIdx + 1) +
    ' · ' +
    esc(v.l) +
    (v.ms ? ' · ★ Bước ngoặt quan trọng' : '') +
    '</span><span>' +
    (v.at ? esc(v.at) : '✦') +
    '</span></span>';
  if (state.timeVerIdx > 0 && par[state.timeVerIdx] >= 0) {
    h += '<div class="hash" style="margin-bottom:.75rem">Phát triển từ phiên bản ' + (par[state.timeVerIdx] + 1) + '</div>';
  }
  h += '<div class="bai-body">' + formatBaiBody(v.x) + '</div>';
  if (v.why) {
    h += '<div class="t-why"><strong>✦ Lý do thay đổi</strong>' + esc(v.why) + '</div>';
  }
  if (n > 1) {
    h +=
      '<div class="fld" style="margin-top:1.2rem;max-width:420px"><label class="lab" for="cm" style="border:0;margin-bottom:.35rem;padding:0">So sánh với phiên bản khác</label><select id="cm"><option value="-1">Không so sánh</option>' +
      V.map((o, i) =>
        i === state.timeVerIdx
          ? ''
          : '<option value="' + i + '"' + (i === state.cmpVerIdx ? ' selected' : '') + '>Phiên bản ' + (i + 1) + ' · ' + esc(o.l) + '</option>'
      ).join('') +
      '</select></div>';
  }
  if (state.cmpVerIdx >= 0 && state.cmpVerIdx < n && state.cmpVerIdx !== state.timeVerIdx) {
    const a = Math.min(state.timeVerIdx, state.cmpVerIdx);
    const b = Math.max(state.timeVerIdx, state.cmpVerIdx);
    const d = diffTexts(V[a].x, V[b].x);
    h +=
      '<div class="diff-stats">' +
        '<span class="diff-add">+' + d.added + ' thêm</span>' +
        '<span class="diff-del">−' + d.removed + ' bỏ</span>' +
      '</div>' +
      '<div class="cmp"><div><span class="lab">Phiên bản ' + (a + 1) + ' (cũ hơn)</span><p>' + d.left + '</p></div>' +
      '<div><span class="lab">Phiên bản ' + (b + 1) + ' (mới hơn)</span><p>' + d.right + '</p></div></div>' +
      '<p class="note">Chữ gạch ngang là phần đã bị bỏ, chữ tô nền là phần mới thêm.</p>';
  }
  $('tx').innerHTML = h;
  state.dirty.time = false;
}

export function bindTimelineEvents({ ensureAdmin, openVersionModal }) {
  $('tp').addEventListener('change', () => {
    state.curPostId = +$('tp').value;
    state.timeVerIdx = -1;
    state.cmpVerIdx = -1;
    renderTime();
  });

  $('tx').addEventListener('change', (e) => {
    if (e.target.id === 'cm') {
      state.cmpVerIdx = +e.target.value;
      renderTime();
      const n = $('cm');
      if (n) n.focus();
    }
  });

  const pickV = (e) => {
    const g = e.target.closest('g[data-i]');
    if (!g) return;
    state.timeVerIdx = +g.dataset.i;
    renderTime();
    const n = document.querySelector('#tg g[data-i="' + state.timeVerIdx + '"]');
    if (n) n.focus();
  };
  $('tg').addEventListener('click', pickV);
  $('tg').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickV(e);
    }
  });

  const newVerBtn = $('timeNewVerBtn');
  if (newVerBtn) {
    newVerBtn.addEventListener('click', () => {
      ensureAdmin(openVersionModal);
    });
  }
}
