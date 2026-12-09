import { TOPICS, TI } from '../config.js';
import { state, getPosts } from '../state.js';
import { $, ic, esc } from '../utils.js';
import { renderCardsHtml } from '../ui.js';

export function renderMus() {
  const all = getPosts();
  const byTopic = {};
  for (const p of all) {
    if (!byTopic[p.t]) byTopic[p.t] = [];
    byTopic[p.t].push(p);
  }

  const sections = TOPICS.map((t) => {
    const tk = t[0];
    const list = byTopic[tk] || [];
    if (state.musHideEmpty && !list.length) return '';
    return (
      '<section class="lane t-' + esc(tk) + '" data-lane="' + esc(tk) + '">' +
        '<div class="lane-cosmo">' +
          '<span class="cm-s" aria-hidden="true"></span>' +
          '<div class="lane-cosmo-l">' +
            '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
            '<h3>' + esc(t[1]) + '</h3>' +
          '</div>' +
          '<div class="lane-cosmo-r">' +
            '<span class="lane-pill">' + list.length + ' bài' + (list.length > 1 ? ' · Kéo ngang →' : '') + '</span>' +
            (list.length > 1
              ? '<div class="lane-arrows">' +
                  '<button type="button" class="lane-arr" data-scroll="-1" aria-label="Cuộn trái">‹</button>' +
                  '<button type="button" class="lane-arr" data-scroll="1" aria-label="Cuộn phải">›</button>' +
                '</div>'
              : '') +
            '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22" loading="lazy" decoding="async"></span>' +
          '</div>' +
        '</div>' +
        '<div class="lane-body"><div class="strip">' +
          (list.length ? renderCardsHtml(list) : '<div class="empty">Chưa có bài đăng.</div>') +
        '</div></div>' +
      '</section>'
    );
  }).filter(Boolean);

  $('mus').innerHTML = sections.length
    ? sections.join('')
    : '<div class="empty">Chưa có bài đăng nào trong bảo tàng.</div>';
  state.dirty.mus = false;
}

export function bindMuseumEvents() {
  const hideCb = $('musHideEmpty');
  if (hideCb) {
    hideCb.addEventListener('change', () => {
      state.musHideEmpty = hideCb.checked;
      renderMus();
    });
  }

  // Nút cuộn trái/phải cho từng dòng bảo tàng
  $('mus').addEventListener('click', (e) => {
    const arr = e.target.closest('button.lane-arr');
    if (!arr) return;
    const lane = arr.closest('.lane');
    const strip = lane && lane.querySelector('.strip');
    if (!strip) return;
    const dir = +arr.dataset.scroll || 1;
    strip.scrollBy({ left: dir * Math.max(280, strip.clientWidth * 0.72), behavior: 'smooth' });
  });

  // Giữ nguyên thao tác kéo chuột ngang mượt mà của bản gốc
  let dr = null;
  let moved = false;
  $('mus').addEventListener('pointerdown', (e) => {
    const s = e.target.closest('.strip');
    if (!s || e.pointerType !== 'mouse' || e.button !== 0) return;
    dr = { s, x: e.clientX, l: s.scrollLeft };
    moved = false;
  });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!dr) return;
      const d = e.clientX - dr.x;
      if (Math.abs(d) > 5) moved = true;
      dr.s.scrollLeft = dr.l - d;
    },
    { passive: true }
  );
  window.addEventListener('pointerup', () => { dr = null; });
  window.addEventListener('pointercancel', () => { dr = null; });
  $('mus').addEventListener('dragstart', (e) => e.preventDefault());
  $('mus').addEventListener(
    'click',
    (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    },
    true
  );
}
