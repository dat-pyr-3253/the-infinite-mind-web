import { JF } from '../config.js';
import { state } from '../state.js';
import { $, ic, esc, formatDateVN, debounce } from '../utils.js';

export function renderJ() {
  const raw = (state.data.journal || []).slice().sort((a, b) => {
    if (a.d < b.d) return 1;
    if (a.d > b.d) return -1;
    return (b.id || 0) - (a.id || 0);
  });

  const q = state.journalQuery.trim().toLowerCase();
  const filtered = raw.filter((e) => {
    if (state.journalOpenOnly && !String(e.i5 || '').trim()) return false;
    if (!q) return true;
    const text = [e.d, e.i1, e.i2, e.i3, e.i4, e.i5].filter(Boolean).join(' ').toLowerCase();
    return text.indexOf(q) > -1;
  });

  const metaEl = $('jMeta');
  if (metaEl) {
    metaEl.textContent = raw.length
      ? 'Đang hiển thị ' + filtered.length + ' / ' + raw.length + ' ghi chép suy luận.'
      : '';
  }

  $('jl').innerHTML = filtered.length
    ? filtered
        .map((e) => {
          const origIdx = raw.indexOf(e);
          const num = String(raw.length - origIdx).padStart(2, '0');
          return (
            '<article>' +
              '<div class="jl-cosmo">' +
                '<span class="cm-s" aria-hidden="true"></span>' +
                '<div class="jl-cosmo-l">' +
                  '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic('moon') + '</span>' +
                  '<h3>' + esc(formatDateVN(e.d)) + '</h3>' +
                '</div>' +
                '<div class="jl-cosmo-r">' +
                  '<span class="lane-pill">NHẬT KÝ #' + num + '</span>' +
                  '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22" loading="lazy" decoding="async"></span>' +
                '</div>' +
              '</div>' +
              '<div class="jl-body"><dl>' +
                JF.map((f) =>
                  e[f[0]]
                    ? '<div class="jl-item"><dt>✦ ' + esc(f[1]) + '</dt><dd>' + esc(e[f[0]]) + '</dd></div>'
                    : ''
                ).join('') +
              '</dl></div>' +
            '</article>'
          );
        })
        .join('')
    : '<div class="empty" style="margin-top:20px">' +
      (raw.length
        ? 'Không tìm thấy ghi chép nào khớp điều kiện lọc.'
        : 'Chưa có ghi chép nào. Ghi chép đầu tiên sẽ mở ra dòng thời gian.') +
      '</div>';

  state.dirty.journal = false;
}

export function bindJournalEvents() {
  const jq = $('jq');
  if (jq) {
    const debouncedRender = debounce(() => renderJ(), 150);
    jq.addEventListener('input', (e) => {
      state.journalQuery = e.target.value;
      debouncedRender();
    });
  }
  const jOpen = $('jOpenOnly');
  if (jOpen) {
    jOpen.addEventListener('change', () => {
      state.journalOpenOnly = jOpen.checked;
      renderJ();
    });
  }
}
