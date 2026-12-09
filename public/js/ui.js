import { NAME, TI, KL, CARD_CONSTELL } from './config.js';
import { state, getNeighborCount } from './state.js';
import { $, ic, esc, padCode, readMins } from './utils.js';

let toastTimer = null;

export function showToast(msg, isErr = false) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

export function setSyncState(statusClass, text) {
  const pill = $('syncPill');
  const txt = $('syncText');
  if (pill) pill.className = 'sync-pill ' + statusClass;
  if (txt) txt.textContent = text;
}

export function updateMetaUI() {
  const meta = state.meta;
  const homeNote = $('homeNote');
  const footNote = $('footNote');

  if (state.offlineCached) {
    setSyncState('err', 'Bản đệm ngoại tuyến');
    if (homeNote) {
      homeNote.textContent =
        'Đang hiển thị bản sao lưu gần nhất lưu trên trình duyệt do mất kết nối máy chủ. Hãy bấm Làm mới khi có mạng.';
    }
    if (footNote) {
      footNote.textContent = 'The Infinite Mind — Đang xem bản đệm ngoại tuyến (chỉ đọc).';
    }
  } else if (meta.driveConnected) {
    setSyncState('live', meta.modeLabel);
    if (homeNote) {
      homeNote.textContent =
        'Đang đồng bộ trực tiếp với ' +
        meta.modeLabel +
        '. Mọi người mở link đều thấy dữ liệu mới nhất.';
    }
    if (footNote) {
      footNote.textContent =
        'The Infinite Mind — Dữ liệu đang kết nối trực tiếp với ' +
        meta.modeLabel +
        (meta.lastSyncedAt
          ? ' · Cập nhật lúc ' + new Date(meta.lastSyncedAt).toLocaleTimeString('vi-VN')
          : '') +
        '.';
    }
  } else {
    setSyncState('', meta.modeLabel || 'Chế độ cục bộ');
    if (homeNote) {
      homeNote.textContent =
        'Đang chạy ở chế độ dữ liệu cục bộ (data/the-infinite-mind-data.json). Cấu hình file .env để nối thẳng Google Drive.';
    }
    if (footNote) {
      footNote.textContent =
        'The Infinite Mind — Chế độ thử nghiệm cục bộ. Xem README.md để kết nối Google Drive trong 2 phút.';
    }
  }

  const ab = $('adminBtn');
  if (ab) {
    if (meta.hasAdminPassword) {
      ab.style.display = 'inline-flex';
      if (state.adminKey) {
        ab.classList.add('unlocked');
        if ($('adminBtnText')) $('adminBtnText').textContent = 'Đã mở khóa';
      } else {
        ab.classList.remove('unlocked');
        if ($('adminBtnText')) $('adminBtnText').textContent = 'Quản trị';
      }
    } else {
      ab.style.display = 'none';
    }
  }
}

export function cardTagsHtml(p) {
  const ts = p.tags || [];
  if (!ts.length) return '';
  return (
    '<div class="card-tags">' +
    ts.map((t) => '<span class="card-tag">#' + esc(t) + '</span>').join('') +
    '</div>'
  );
}

export function renderCardsHtml(list) {
  return list
    .map((p, idx) => {
      const c = getNeighborCount(p);
      const tk = TI[p.t] ? p.t : 'vu-tru-hoc';
      const latestV = p.v && p.v.length ? p.v[p.v.length - 1] : { x: p.s || '' };
      const code = padCode(p.id, idx);
      const rt = readMins(latestV.x);
      return (
        '<a class="card t-' + esc(tk) + '" href="#bai/' + esc(p.id) + '" data-id="' + esc(p.id) + '" draggable="false">' +
          '<div class="card-cosmo">' +
            '<span class="cm-s" aria-hidden="true"></span><span class="cm-s s2" aria-hidden="true"></span>' +
            '<div class="card-cosmo-l">' +
              '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
              '<span class="card-topic">' + esc(NAME[p.t] || 'Vũ trụ học') + '</span>' +
            '</div>' +
            '<div class="card-cosmo-r">' +
              '<span class="card-code">' + esc(code) + '</span>' +
              '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22" loading="lazy" decoding="async"></span>' +
            '</div>' +
          '</div>' +
          '<div class="card-inner">' +
            '<span class="card-aura" aria-hidden="true"></span>' +
            CARD_CONSTELL +
            '<div class="card-main">' +
              '<div class="card-meta-row">' +
                '<span class="kl">' + esc(KL[p.k || 'cn'] || KL.cn) + '</span>' +
                '<span class="card-rtime">✦ ' + esc(rt) + '</span>' +
              '</div>' +
              '<h3>' + esc(p.h) + '</h3>' +
              '<span class="s">' + esc(p.s) + '</span>' +
              cardTagsHtml(p) +
            '</div>' +
            '<div class="card-foot">' +
              '<div class="card-stat">' +
                '<span class="card-ver">v' + p.v.length + '.0</span>' +
                '<span>' + p.v.length + ' phiên bản' + (c ? ' · <strong>' + c + ' kết nối</strong>' : '') + '</span>' +
              '</div>' +
              '<span class="card-go">Đọc tiếp →</span>' +
            '</div>' +
          '</div>' +
        '</a>'
      );
    })
    .join('');
}

// Điều khiển giao diện Sáng / Tối / Tự động
const THEME_CYCLE = ['auto', 'light', 'dark'];
const THEME_LABEL = { auto: 'Tự động', light: 'Sáng', dark: 'Tối' };

export function initThemeAndMotionControls() {
  const applyThemeUI = (mode) => {
    if (mode === 'light' || mode === 'dark') {
      document.documentElement.setAttribute('data-theme', mode);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const label = $('themeBtnText');
    if (label) label.textContent = THEME_LABEL[mode] || 'Tự động';
  };

  let curTheme = 'auto';
  try {
    const saved = localStorage.getItem('tim.theme');
    if (saved === 'light' || saved === 'dark') curTheme = saved;
  } catch {}
  applyThemeUI(curTheme);

  const themeBtn = $('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = THEME_CYCLE[(THEME_CYCLE.indexOf(curTheme) + 1) % THEME_CYCLE.length];
      curTheme = next;
      try {
        if (next === 'auto') localStorage.removeItem('tim.theme');
        else localStorage.setItem('tim.theme', next);
      } catch {}
      applyThemeUI(next);
      showToast('Giao diện: ' + THEME_LABEL[next]);
    });
  }

  // Chế độ hiệu ứng: Mượt (perf-mode mặc định) <-> Sống động (bật lại hoạt ảnh vũ trụ)
  const applyMotionUI = (isRich) => {
    if (isRich) {
      document.documentElement.setAttribute('data-motion', 'rich');
    } else {
      document.documentElement.removeAttribute('data-motion');
    }
    const btn = $('motionBtn');
    const lbl = $('motionBtnText');
    if (btn) btn.setAttribute('aria-pressed', String(isRich));
    if (lbl) lbl.textContent = isRich ? 'Sống động' : 'Mượt';
  };

  let richMotion = false;
  try {
    richMotion = localStorage.getItem('tim.motion') === 'rich';
  } catch {}
  applyMotionUI(richMotion);

  const motionBtn = $('motionBtn');
  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      richMotion = !richMotion;
      try {
        localStorage.setItem('tim.motion', richMotion ? 'rich' : 'perf');
      } catch {}
      applyMotionUI(richMotion);
      showToast(
        richMotion
          ? 'Đã bật hiệu ứng chuyển động vũ trụ sống động.'
          : 'Đã bật chế độ Mượt (tối ưu CPU/GPU).'
      );
    });
  }
}

// Vệt sáng tinh vân trên thẻ bài tối ưu bằng requestAnimationFrame (tránh forced reflow mỗi pixel)
export function initCardAuraEffect() {
  let pendingCard = null;
  let pointerX = 0;
  let pointerY = 0;
  let rafId = 0;

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const card = e.target && e.target.closest ? e.target.closest('.card') : null;
      if (!card) return;
      pendingCard = card;
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!pendingCard) return;
          const rect = pendingCard.getBoundingClientRect();
          pendingCard.style.setProperty('--mx', (pointerX - rect.left).toFixed(1) + 'px');
          pendingCard.style.setProperty('--my', (pointerY - rect.top).toFixed(1) + 'px');
          pendingCard = null;
        });
      }
    },
    { passive: true }
  );
}
