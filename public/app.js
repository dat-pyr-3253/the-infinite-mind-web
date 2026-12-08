(function () {
  var $ = function (id) { return document.getElementById(id); };

  var TOPICS = [
    ['triet-hoc', 'Triết học'],
    ['vu-tru-hoc', 'Vũ trụ học'],
    ['khong-gian-thoi-gian', 'Không gian và thời gian'],
    ['vat-ly', 'Vật lý và vật chất'],
    ['y-thuc', 'Ý thức và nhận thức'],
    ['cau-hoi', 'Câu hỏi chưa có lời giải']
  ];
  var NAME = {};
  TOPICS.forEach(function (t) { NAME[t[0]] = t[1]; });
  var TI = {
    'triet-hoc': 'sun',
    'vu-tru-hoc': 'galaxy',
    'khong-gian-thoi-gian': 'time',
    'vat-ly': 'atom',
    'y-thuc': 'eye',
    'cau-hoi': 'ask'
  };
  var KL = { kc: 'Đã kiểm chứng', kh: 'Giả thuyết khoa học', cn: 'Suy luận cá nhân' };
  var BASE = {
    'khong-gian-thoi-gian': [270, 290],
    'vu-tru-hoc': [1090, 220],
    'triet-hoc': [1340, 480],
    'vat-ly': [780, 490],
    'y-thuc': [450, 745],
    'cau-hoi': [1065, 760]
  };
  var TOPIC_COLOR = {
    'triet-hoc': '#fbbf24',
    'vu-tru-hoc': '#a855f7',
    'khong-gian-thoi-gian': '#38bdf8',
    'vat-ly': '#34d399',
    'y-thuc': '#f472b6',
    'cau-hoi': '#f43f5e'
  };
  var JF = [
    ['i1', 'Ý tưởng ban đầu'],
    ['i2', 'Quá trình suy diễn'],
    ['i3', 'Những câu hỏi mới xuất hiện'],
    ['i4', 'Kết luận tạm thời'],
    ['i5', 'Những vấn đề chưa giải quyết']
  ];

  var D = { journal: [], posts: [] };
  var META = { mode: 'local', modeLabel: 'Đang tải...', driveConnected: false, hasAdminPassword: false, lastSyncedAt: null };
  var adminKey = sessionStorage.getItem('tim.adminKey') || '';
  var pendingAdminAction = null;

  var sel = {}, q = '', tagSel = '', cur = 1, vi = -1, baiVer = -1, cmp = -1, rsq = false, delConfirmId = null, mapOverview = false, mapZoom = 1;
  // Bản đồ chỉ dựng khi người dùng mở tab; dữ liệu thay đổi sẽ đánh dấu cần dựng lại.
  var mapDirty = true;
  var toastTimer = null;

  function ic(n) {
    return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }
  function posts() { return D.posts || []; }
  function byId(id) { return posts().filter(function (p) { return p.id === id; })[0]; }
  function nbrs(p) {
    return posts().filter(function (x) {
      return x.id !== p.id && ((p.links || []).indexOf(x.id) > -1 || (x.links || []).indexOf(p.id) > -1);
    });
  }
  function tagsHtml(p) {
    return (p.tags || []).length
      ? '<span class="hash">' + p.tags.map(function (t) { return '#' + esc(t); }).join(' ') + '</span>'
      : '';
  }
  function cardTagsHtml(p) {
    var ts = p.tags || [];
    if (!ts.length) return '';
    return '<div class="card-tags">' + ts.map(function (t) {
      return '<span class="card-tag">#' + esc(t) + '</span>';
    }).join('') + '</div>';
  }
  function padCode(id, idx) {
    var n = Number.isFinite(+id) && +id > 0 ? +id : (idx + 1);
    return 'NO. ' + String(n).padStart(3, '0');
  }
  function readMins(text) {
    var words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 180)) + ' PHÚT ĐỌC';
  }
  var CARD_CONSTELL = '<svg class="card-constell" viewBox="0 0 120 120" aria-hidden="true">' +
    '<circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 5"/>' +
    '<ellipse cx="60" cy="60" rx="54" ry="18" fill="none" stroke="currentColor" stroke-width="1.2" transform="rotate(-24 60 60)"/>' +
    '<polyline points="22,82 46,44 76,56 98,26" fill="none" stroke="currentColor" stroke-width="1"/>' +
    '<circle cx="22" cy="82" r="2.6" fill="currentColor"/><circle cx="46" cy="44" r="3" fill="currentColor"/>' +
    '<circle cx="76" cy="56" r="2.4" fill="currentColor"/><circle cx="98" cy="26" r="3.2" fill="currentColor"/>' +
    '</svg>';
  function formatBaiBody(rawText) {
    var blocks = String(rawText || '').split(/\n{2,}/).map(function (b) { return b.trim(); }).filter(Boolean);
    if (!blocks.length) return '<p></p>';
    var labels = ['Ý tưởng cốt lõi:', 'Diễn giải:', 'Cơ sở hình thành suy luận:', 'Những điểm chưa hợp lý:'];
    return blocks.map(function (blk, idx) {
      var hit = null;
      for (var i = 0; i < labels.length; i++) {
        if (blk.indexOf(labels[i]) === 0) { hit = labels[i]; break; }
      }
      if (hit) {
        var rest = blk.slice(hit.length).trim();
        return '<div class="bai-sec"><span class="bai-sec-k">✦ ' + esc(hit.replace(':', '')) + '</span><p' + (idx === 0 ? ' class="bai-drop"' : '') + '>' + esc(rest) + '</p></div>';
      }
      return '<p' + (idx === 0 ? ' class="bai-drop"' : '') + '>' + esc(blk) + '</p>';
    }).join('');
  }

  function showToast(msg, isErr) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function setSyncState(state, text) {
    var pill = $('syncPill');
    pill.className = 'sync-pill ' + state;
    $('syncText').textContent = text;
  }

  function updateMetaUI() {
    if (META.driveConnected) {
      setSyncState('live', META.modeLabel);
      $('homeNote').textContent = 'Đang đồng bộ trực tiếp với ' + META.modeLabel + '. Mọi người mở link đều thấy dữ liệu mới nhất.';
      $('footNote').textContent = 'The Infinite Mind — Dữ liệu đang kết nối trực tiếp với ' + META.modeLabel + (META.lastSyncedAt ? ' · Cập nhật lúc ' + new Date(META.lastSyncedAt).toLocaleTimeString('vi-VN') : '') + '.';
    } else {
      setSyncState('', META.modeLabel || 'Chế độ cục bộ');
      $('homeNote').textContent = 'Đang chạy ở chế độ dữ liệu cục bộ (data/the-infinite-mind-data.json). Cấu hình file .env để nối thẳng Google Drive.';
      $('footNote').textContent = 'The Infinite Mind — Chế độ thử nghiệm cục bộ. Xem README.md để kết nối Google Drive trong 2 phút.';
    }

    var ab = $('adminBtn');
    if (META.hasAdminPassword) {
      ab.style.display = 'inline-flex';
      if (adminKey) {
        ab.classList.add('unlocked');
        $('adminBtnText').textContent = 'Đã mở khóa';
      } else {
        ab.classList.remove('unlocked');
        $('adminBtnText').textContent = 'Quản trị';
      }
    } else {
      ab.style.display = 'none';
    }
  }

  function apiFetch(url, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (adminKey) headers['x-admin-key'] = adminKey;
    return fetch(url, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok || body.ok === false) {
          var err = new Error(body.error || ('Lỗi kết nối máy chủ (' + res.status + ')'));
          err.status = res.status;
          throw err;
        }
        return body;
      });
    });
  }

  function ensureAdmin(callback) {
    if (!META.hasAdminPassword || adminKey) {
      callback();
      return;
    }
    pendingAdminAction = callback;
    openAdminDialog();
  }

  function openAdminDialog() {
    $('ae').textContent = '';
    $('apw').value = '';
    $('alogout').style.display = adminKey ? 'inline-flex' : 'none';
    $('da').showModal();
    setTimeout(function () { $('apw').focus(); }, 50);
  }

  function loadFromServer(forceRefresh) {
    setSyncState('busy', forceRefresh ? 'Đang làm mới từ Drive...' : 'Đang tải dữ liệu...');
    $('loadErr').style.display = 'none';
    return apiFetch('/api/data' + (forceRefresh ? '?refresh=1' : ''))
      .then(function (res) {
        D = res.data || { journal: [], posts: [] };
        if (res.meta) META = res.meta;
        if (!byId(cur) && posts().length) cur = posts()[0].id;
        updateMetaUI();
        renderAll();
        route();
        if (forceRefresh) showToast('Đã tải dữ liệu mới nhất.');
      })
      .catch(function (err) {
        setSyncState('err', 'Lỗi kết nối');
        $('loadErr').style.display = 'block';
        $('loadErr').textContent = 'Không tải được dữ liệu: ' + err.message;
        showToast(err.message, true);
      });
  }

  function cards(l) {
    return l.map(function (p, idx) {
      var c = nbrs(p).length;
      var tk = TI[p.t] ? p.t : 'vu-tru-hoc';
      var latestV = (p.v && p.v.length) ? p.v[p.v.length - 1] : { x: p.s || '' };
      var code = padCode(p.id, idx);
      var rt = readMins(latestV.x);
      return '<a class="card t-' + esc(tk) + '" href="#bai/' + p.id + '" data-id="' + p.id + '" draggable="false">' +
        '<div class="card-cosmo">' +
          '<span class="cm-s" aria-hidden="true"></span><span class="cm-s s2" aria-hidden="true"></span>' +
          '<div class="card-cosmo-l">' +
            '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
            '<span class="card-topic">' + esc(NAME[p.t] || 'Vũ trụ học') + '</span>' +
          '</div>' +
          '<div class="card-cosmo-r">' +
            '<span class="card-code">' + esc(code) + '</span>' +
            '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22"></span>' +
          '</div>' +
        '</div>' +
        '<div class="card-inner">' +
          '<span class="card-aura" aria-hidden="true"></span>' +
          CARD_CONSTELL +
          '<div class="card-main">' +
            '<div class="card-meta-row">' +
              '<span class="kl">' + esc(KL[p.k || 'cn']) + '</span>' +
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
      '</a>';
    }).join('');
  }

  function vis() {
    var any = TOPICS.some(function (t) { return sel[t[0]]; });
    var s = q.trim().toLowerCase();
    return posts().filter(function (p) {
      if (any && !sel[p.t]) return false;
      if (tagSel && (p.tags || []).indexOf(tagSel) < 0) return false;
      return !s || (p.h + ' ' + p.s + ' ' + (p.tags || []).join(' ') + ' ' + p.v.map(function (v) { return v.x; }).join(' ')).toLowerCase().indexOf(s) > -1;
    });
  }

  function renderHome() {
    var all = posts();
    var p = TOPICS.filter(function (t) { return sel[t[0]]; });
    var a = !p.length;
    var b = '<button type="button" data-k="all" aria-pressed="' + a + '">' + ic('planet') + 'Tất cả<small>' + all.length + ' bài</small></button>';
    TOPICS.forEach(function (t) {
      b += '<button type="button" data-k="' + t[0] + '" aria-pressed="' + !!sel[t[0]] + '">' + ic(TI[t[0]]) + t[1] + '<small>' + all.filter(function (x) { return x.t === t[0]; }).length + ' bài</small></button>';
    });
    $('fb').innerHTML = b;
    var tg = {};
    all.forEach(function (x) { (x.tags || []).forEach(function (t) { tg[t] = 1; }); });
    $('tgs').innerHTML = Object.keys(tg).map(function (t) {
      return '<button type="button" data-g="' + esc(t) + '" aria-pressed="' + (tagSel === t) + '">#' + esc(t) + '</button>';
    }).join('');
    var l = vis();
    $('fc').textContent = 'Đang hiển thị ' + l.length + ' / ' + all.length + ' bài' + (a ? '' : ' từ ' + p.map(function (t) { return t[1]; }).join(', ')) + (q.trim() || tagSel ? ' (có tìm kiếm hoặc thẻ)' : '') + '.';
    $('feed').innerHTML = l.length ? cards(l) : '<div class="empty" style="grid-column:1/-1">Không có bài đăng nào khớp.</div>';
  }

  function renderMus() {
    var all = posts();
    $('mus').innerHTML = TOPICS.map(function (t) {
      var tk = t[0];
      var l = all.filter(function (p) { return p.t === tk; });
      return '<section class="lane t-' + esc(tk) + '">' +
        '<div class="lane-cosmo">' +
          '<span class="cm-s" aria-hidden="true"></span>' +
          '<div class="lane-cosmo-l">' +
            '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
            '<h3>' + esc(t[1]) + '</h3>' +
          '</div>' +
          '<div class="lane-cosmo-r">' +
            '<span class="lane-pill">' + l.length + ' bài' + (l.length > 1 ? ' · Kéo ngang →' : '') + '</span>' +
            '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22"></span>' +
          '</div>' +
        '</div>' +
        '<div class="lane-body"><div class="strip">' + (l.length ? cards(l) : '<div class="empty">Chưa có bài đăng.</div>') + '</div></div>' +
      '</section>';
    }).join('');
  }

  var mapStarsReady = false;
  function initMapStars() {
    if (mapStarsReady || !$('mapStars')) return;
    mapStarsReady = true;
    var s = '', seed = 42, cls = ['', 'c1', 'c2', 'c3'];
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var i = 0; i < 85; i++) {
      var x = (24 + rnd() * 1552).toFixed(1);
      var y = (24 + rnd() * 932).toFixed(1);
      var r = (0.9 + rnd() * 1.9).toFixed(1);
      var cl = cls[i % cls.length];
      s += '<circle class="m-star' + (cl ? ' ' + cl : '') + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
    }
    $('mapStars').innerHTML = s;
  }
  function shortLabel(str, max) {
    str = String(str || '').trim();
    return str.length > max ? str.slice(0, max - 1).trim() + '…' : str;
  }
  function applyMapZoom() {
    var svg = $('mapSvg');
    if (svg) svg.style.width = (mapZoom * 100).toFixed(0) + '%';
    var pct = $('mapZoomReset');
    if (pct) pct.textContent = Math.round(mapZoom * 100) + '%';
  }

  function renderMap() {
    initMapStars();
    var groups = {}, pos = {}, ln = '', br = '', c = '', all = posts();
    all.forEach(function (p) {
      var tk = BASE[p.t] ? p.t : 'vu-tru-hoc';
      if (!groups[tk]) groups[tk] = [];
      groups[tk].push(p);
    });
    var baseAngle = {
      'khong-gian-thoi-gian': -2.35,
      'vu-tru-hoc': -0.85,
      'triet-hoc': 0.12,
      'vat-ly': -1.57,
      'y-thuc': 2.25,
      'cau-hoi': 0.85
    };
    Object.keys(groups).forEach(function (tk) {
      var list = groups[tk];
      var b = BASE[tk];
      var col = TOPIC_COLOR[tk] || '#38bdf8';
      var startAng = baseAngle[tk] != null ? baseAngle[tk] : 0;
      list.forEach(function (p, k) {
        var ring = k < 6 ? 0 : (k < 16 ? 1 : 2);
        var ringStart = ring === 0 ? 0 : (ring === 1 ? 6 : 16);
        var ringCap = ring === 0 ? 6 : (ring === 1 ? 10 : 14);
        var ringTotal = Math.min(ringCap, list.length - ringStart);
        var idxInRing = k - ringStart;
        var r = ring === 0 ? 116 : (ring === 1 ? 186 : 248);
        var angle;
        if (ring === 0 && ringTotal <= 3) {
          var spread = ringTotal === 1 ? 0 : (ringTotal === 2 ? 1.55 : 2.35);
          angle = startAng + (ringTotal === 1 ? 0 : (-spread / 2 + (idxInRing / (ringTotal - 1)) * spread));
        } else {
          angle = startAng + ring * 0.42 + (idxInRing / Math.max(1, ringTotal)) * Math.PI * 2;
        }
        var x = Math.min(1515, Math.max(85, b[0] + r * Math.cos(angle)));
        var y = Math.min(915, Math.max(70, b[1] + r * Math.sin(angle)));
        pos[p.id] = [x, y];
        br += '<line class="br" style="--nc:' + col + '" x1="' + b[0] + '" y1="' + b[1] + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>';
      });
    });

    // Deduplicate cross-post links
    var seenPair = {}, uniqueLinks = [];
    all.forEach(function (p) {
      (p.links || []).forEach(function (id) {
        if (pos[id] && pos[p.id] && id !== p.id) {
          var a = Math.min(p.id, id), b = Math.max(p.id, id), key = a + '-' + b;
          if (!seenPair[key]) {
            seenPair[key] = 1;
            uniqueLinks.push([a, b]);
          }
        }
      });
    });

    // Cross-post links are ONLY displayed when Toàn Cảnh mode is enabled
    if (mapOverview) {
      uniqueLinks.forEach(function (pair, idx) {
        var p1 = pos[pair[0]], p2 = pos[pair[1]];
        var dx = p2[0] - p1[0], dy = p2[1] - p1[1];
        var dist = Math.hypot(dx, dy) || 1;
        var mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
        var sign = idx % 2 === 0 ? 1 : -1;
        var bend = Math.min(110, dist * 0.18) * sign;
        var cx = mx + (-dy / dist) * bend;
        var cy = my + (dx / dist) * bend;
        ln += '<path class="ln" data-a="' + pair[0] + '" data-b="' + pair[1] + '" d="M' + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + '"/>';
      });
    }

    all.forEach(function (p) {
      var o = pos[p.id];
      var tk = BASE[p.t] ? p.t : 'vu-tru-hoc';
      var col = TOPIC_COLOR[tk] || '#38bdf8';
      var nbCount = nbrs(p).length;
      c += '<a class="pnode" style="--nc:' + col + '" href="#bai/' + p.id + '" data-id="' + p.id + '" data-n="' + esc(p.h) + '" data-sub="' + esc((NAME[p.t] || 'Vũ trụ học') + (nbCount ? ' · ' + nbCount + ' liên kết' : '')) + '" aria-label="' + esc(p.h) + '" tabindex="0">' +
        '<circle class="bc-ring" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="17"/>' +
        '<circle class="bc" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="10"/>' +
        '<circle class="bc-core" cx="' + o[0].toFixed(1) + '" cy="' + o[1].toFixed(1) + '" r="3.6"/>' +
        '<text class="plab" x="' + o[0].toFixed(1) + '" y="' + (o[1] + 29).toFixed(1) + '">' + esc(shortLabel(p.h, 20)) + '</text>' +
      '</a>';
    });

    $('br').innerHTML = br + ln + c;
    mapDirty = false;
    if ($('mapSvg')) $('mapSvg').classList.remove('has-hi');
    if ($('mapShell')) $('mapShell').classList.toggle('is-overview', mapOverview);
    if ($('mapOverviewBtn')) $('mapOverviewBtn').setAttribute('aria-pressed', String(mapOverview));
    if ($('mapOverviewText')) $('mapOverviewText').textContent = mapOverview ? 'Thu gọn bản đồ' : 'Toàn Cảnh';
    if ($('mapLinkBadge')) $('mapLinkBadge').textContent = String(uniqueLinks.length);
    if ($('mapStat')) {
      $('mapStat').textContent = mapOverview
        ? 'Toàn Cảnh · Đang hiển thị toàn bộ ' + all.length + ' bài đăng & ' + uniqueLinks.length + ' liên kết chéo'
        : 'Chế độ gọn · Đang ẩn ' + uniqueLinks.length + ' liên kết chéo — Bấm Toàn Cảnh để xem toàn bộ';
    }
    applyMapZoom();
  }

  function renderBai() {
    var p = byId(cur) || posts()[0];
    if (!p) {
      $('bai').innerHTML = '<div class="empty">Chưa có bài đăng.</div>';
      return;
    }
    cur = p.id;
    if (baiVer < 0 || baiVer >= p.v.length) baiVer = p.v.length - 1;
    var v = p.v[baiVer];
    var nb = nbrs(p);
    var isConfirmDel = delConfirmId === p.id;
    var tk = TI[p.t] ? p.t : 'vu-tru-hoc';
    var code = padCode(p.id, 0);
    var rt = readMins(v.x);
    var vtabs = p.v.length > 1
      ? '<div class="bai-vtabs" role="tablist" aria-label="Chọn phiên bản">' +
          p.v.map(function (item, idx) {
            var latest = idx === p.v.length - 1;
            return '<button type="button" class="bai-vtab' + (idx === baiVer ? ' on' : '') + '" data-bver="' + idx + '">' +
              'v' + (idx + 1) + ' · ' + esc(item.l || (latest ? 'Mới nhất' : 'Bản thảo')) + (latest ? ' ★' : '') +
            '</button>';
          }).reverse().join('') +
        '</div>'
      : '';
    $('bai').innerHTML =
      '<div class="bai-banner t-' + esc(tk) + '">' +
        '<span class="cm-s" aria-hidden="true"></span><span class="cm-s s2" aria-hidden="true"></span>' +
        '<div class="bai-banner-top">' +
          '<div class="bai-banner-badges">' +
            '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic(TI[tk]) + '</span>' +
            '<span class="card-topic">' + esc(NAME[p.t] || 'Vũ trụ học') + '</span>' +
            '<span class="kl">' + esc(KL[p.k || 'cn']) + '</span>' +
            '<span class="card-code">' + esc(code) + ' · ' + esc(rt) + '</span>' +
          '</div>' +
          '<span class="bai-banner-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="40" height="40"></span>' +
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
        '<button class="btn danger" id="delPost" type="button">' + (isConfirmDel ? 'Bấm lần nữa để xóa' : 'Xóa bài') + '</button>' +
      '</div>' +
      vtabs +
      '<article class="vtx bai-paper t-' + esc(tk) + '">' +
        '<span class="lab"><span>Phiên bản ' + (baiVer + 1) + (baiVer === p.v.length - 1 ? ' (mới nhất)' : '') + ' · ' + esc(v.l) + '</span><span>' + (v.at ? esc(v.at) : '✦') + '</span></span>' +
        '<div class="bai-body">' + formatBaiBody(v.x) + '</div>' +
      '</article>' +
      '<span class="lab">Kết nối</span>' +
      (nb.length ? '<div class="grid" style="margin-top:.6rem">' + cards(nb) + '</div>' : '<div class="empty" style="margin-top:8px">Bài này chưa kết nối với bài nào.</div>');
  }

  function diff(a, b) {
    var x = a.split(/\s+/).filter(Boolean), y = b.split(/\s+/).filter(Boolean), m = x.length, n = y.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = []; for (j = 0; j <= n; j++) d[i][j] = 0; }
    for (i = m - 1; i >= 0; i--) {
      for (j = n - 1; j >= 0; j--) {
        d[i][j] = x[i] === y[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
      }
    }
    var l = '', r = ''; i = 0; j = 0;
    while (i < m && j < n) {
      if (x[i] === y[j]) { l += esc(x[i]) + ' '; r += esc(y[j]) + ' '; i++; j++; }
      else if (d[i + 1][j] >= d[i][j + 1]) { l += '<del>' + esc(x[i++]) + '</del> '; }
      else { r += '<ins>' + esc(y[j++]) + '</ins> '; }
    }
    while (i < m) l += '<del>' + esc(x[i++]) + '</del> ';
    while (j < n) r += '<ins>' + esc(y[j++]) + '</ins> ';
    return [l, r];
  }

  function renderTime() {
    var ps = posts(), p = byId(cur) || ps[0];
    if (!p) {
      $('tp').innerHTML = '';
      if ($('tmeta')) $('tmeta').innerHTML = '';
      if ($('thead')) $('thead').innerHTML = '';
      $('tg').innerHTML = '';
      $('tx').className = 'vtx';
      $('tx').innerHTML = '<div class="empty">Chưa có bài đăng.</div>';
      return;
    }
    cur = p.id;
    var tk = TI[p.t] ? p.t : 'vu-tru-hoc';
    $('tp').innerHTML = ps.map(function (o) {
      return '<option value="' + o.id + '"' + (o.id === cur ? ' selected' : '') + '>' + esc(o.h) + ' · ' + NAME[o.t] + '</option>';
    }).join('');
    var V = p.v, n = V.length;
    var msCount = V.filter(function (item) { return !!item.ms; }).length;
    if (vi < 0 || vi >= n) vi = n - 1;
    if (cmp >= n || cmp === vi) cmp = -1;

    if ($('tmeta')) {
      $('tmeta').innerHTML =
        '<span class="t-chip">' + n + ' phiên bản</span>' +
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
          '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22"></span>' +
        '</div>';
    }

    var par = V.map(function (v, i) { return i ? (v.from == null ? i - 1 : v.from) : -1; });
    var lane = [], kids = {}, mx = 0;
    V.forEach(function (v, i) {
      if (!i) { lane[0] = 0; return; }
      var s = par[i];
      if (kids[s]) lane[i] = ++mx; else lane[i] = lane[s];
      kids[s] = 1;
    });
    var pt = V.map(function (v, i) { return [115 + i * 215, 82 + lane[i] * 116]; });
    var W = Math.max(780, 230 + (n - 1) * 215), H = Math.max(205, 165 + mx * 116);
    var g = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Các phiên bản">';
    g += '<defs><linearGradient id="tl-grad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#c084fc"/><stop offset="100%" stop-color="#fde047"/></linearGradient></defs>';
    // Subtle orbital guide lines & background stars
    for (var lnIdx = 0; lnIdx <= mx; lnIdx++) {
      var gy = 82 + lnIdx * 116;
      g += '<line class="tl-guide" x1="24" y1="' + gy + '" x2="' + (W - 24) + '" y2="' + gy + '"/>';
    }
    for (var st = 0; st < Math.max(18, n * 6); st++) {
      var sx = ((st * 137 + 41) % (W - 40)) + 20;
      var sy = ((st * 89 + 19) % (H - 30)) + 15;
      var sr = (st % 3 === 0) ? 1.6 : 1.1;
      g += '<circle cx="' + sx + '" cy="' + sy + '" r="' + sr + '" fill="' + (st % 4 === 0 ? '#fde68a' : (st % 3 === 0 ? '#7dd3fc' : '#ffffff')) + '" opacity=".5"/>';
    }
    for (var i = 1; i < n; i++) {
      var x1 = pt[par[i]][0], y1 = pt[par[i]][1], x2 = pt[i][0], y2 = pt[i][1];
      if (y1 === y2) {
        g += '<path class="tl-edge" d="M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2 + '"/>';
      } else {
        var cxm = (x1 + x2) / 2;
        g += '<path class="tl-edge" d="M' + x1 + ',' + y1 + ' C' + cxm + ',' + y1 + ' ' + cxm + ',' + y2 + ' ' + x2 + ',' + y2 + '"/>';
      }
    }
    pt.forEach(function (o, i) {
      var x = o[0], y = o[1];
      var lbl = shortLabel(V[i].l || ('Bản ' + (i + 1)), 22);
      g += '<g class="vn' + (V[i].ms ? ' ms' : '') + (i === vi ? ' on' : '') + '" data-i="' + i + '" tabindex="0" role="button" aria-label="Phiên bản ' + (i + 1) + ': ' + esc(V[i].l) + (V[i].ms ? ' (bước ngoặt)' : '') + '">' +
        '<circle class="vn-halo" cx="' + x + '" cy="' + y + '" r="24"/>' +
        '<polygon points="' + x + ',' + (y - 16) + ' ' + (x + 16) + ',' + y + ' ' + x + ',' + (y + 16) + ' ' + (x - 16) + ',' + y + '"/>' +
        '<text class="vn-num" x="' + x + '" y="' + (y + 3.5) + '">v' + (i + 1) + '</text>' +
        '<text x="' + x + '" y="' + (y + 42) + '">Phiên bản ' + (i + 1) + (V[i].ms ? ' ★' : '') + '</text>' +
        '<text class="t2" x="' + x + '" y="' + (y + 58) + '">' + esc(lbl) + '</text>' +
        (V[i].at ? '<text class="t3" x="' + x + '" y="' + (y - 31) + '">' + esc(V[i].at) + '</text>' : '') +
      '</g>';
    });
    $('tg').innerHTML = g + '</svg>';

    var v = V[vi];
    $('tx').className = 'vtx bai-paper t-' + tk;
    var h = '<span class="lab"><span>Phiên bản ' + (vi + 1) + ' · ' + esc(v.l) + (v.ms ? ' · ★ Bước ngoặt quan trọng' : '') + '</span><span>' + (v.at ? esc(v.at) : '✦') + '</span></span>';
    if (vi > 0 && v.from != null) {
      h += '<div class="hash" style="margin-bottom:.75rem">Phát triển từ phiên bản ' + (v.from + 1) + '</div>';
    }
    h += '<div class="bai-body">' + formatBaiBody(v.x) + '</div>';
    if (v.why) {
      h += '<div class="t-why"><strong>✦ Lý do thay đổi</strong>' + esc(v.why) + '</div>';
    }
    h += '<div class="fld" style="margin-top:1.2rem;max-width:420px"><label class="lab" for="cm" style="border:0;margin-bottom:.35rem;padding:0">So sánh với phiên bản khác</label><select id="cm"><option value="-1">Không so sánh</option>' +
      V.map(function (o, i) {
        return i === vi ? '' : '<option value="' + i + '"' + (i === cmp ? ' selected' : '') + '>Phiên bản ' + (i + 1) + ' · ' + esc(o.l) + '</option>';
      }).join('') + '</select></div>';
    if (cmp >= 0) {
      var a = Math.min(vi, cmp), b = Math.max(vi, cmp), d = diff(V[a].x, V[b].x);
      h += '<div class="cmp"><div><span class="lab">Phiên bản ' + (a + 1) + ' (cũ hơn)</span><p>' + d[0] + '</p></div><div><span class="lab">Phiên bản ' + (b + 1) + ' (mới hơn)</span><p>' + d[1] + '</p></div></div><p class="note">Chữ gạch ngang là phần đã bị bỏ, chữ tô nền là phần mới thêm.</p>';
    }
    $('tx').innerHTML = h;
  }

  function renderJ() {
    var l = (D.journal || []).slice().sort(function (a, b) {
      return a.d < b.d ? 1 : a.d > b.d ? -1 : b.id - a.id;
    });
    $('jl').innerHTML = l.length
      ? l.map(function (e, idx) {
          var num = String(l.length - idx).padStart(2, '0');
          return '<article>' +
            '<div class="jl-cosmo">' +
              '<span class="cm-s" aria-hidden="true"></span>' +
              '<div class="jl-cosmo-l">' +
                '<span class="card-planet" aria-hidden="true"><span class="card-planet-ring"></span>' + ic('moon') + '</span>' +
                '<h3>' + esc(e.d.split('-').reverse().join('/')) + '</h3>' +
              '</div>' +
              '<div class="jl-cosmo-r">' +
                '<span class="lane-pill">NHẬT KÝ #' + num + '</span>' +
                '<span class="card-orb" aria-hidden="true"><img src="/logo-singularity.png" alt="" width="22" height="22"></span>' +
              '</div>' +
            '</div>' +
            '<div class="jl-body"><dl>' +
              JF.map(function (f) {
                return e[f[0]] ? '<div class="jl-item"><dt>✦ ' + f[1] + '</dt><dd>' + esc(e[f[0]]) + '</dd></div>' : '';
              }).join('') +
            '</dl></div>' +
          '</article>';
        }).join('')
      : '<div class="empty" style="margin-top:20px">Chưa có ghi chép nào. Ghi chép đầu tiên sẽ mở ra dòng thời gian.</div>';
  }

  function renderAll() {
    renderHome();
    renderMus();
    mapDirty = true;
    // Không tạo hàng trăm SVG node khi bản đồ đang nằm ở tab ẩn.
    if (document.querySelector('[data-v="ban-do"].on')) renderMap();
    renderBai();
    renderTime();
    renderJ();
  }

  // Event listeners
  $('refreshBtn').addEventListener('click', function () { loadFromServer(true); });
  $('adminBtn').addEventListener('click', function () { pendingAdminAction = null; openAdminDialog(); });

  $('fb').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var k = b.dataset.k;
    if (k === 'all') sel = {}; else sel[k] = !sel[k];
    renderHome();
    var n = document.querySelector('#fb [data-k="' + k + '"]');
    if (n) n.focus();
  });
  $('tgs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    tagSel = tagSel === b.dataset.g ? '' : b.dataset.g;
    renderHome();
  });
  $('q').addEventListener('input', function (e) { q = e.target.value; renderHome(); });

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var card = e.target.closest && e.target.closest('.card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
    card.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
  });

  document.addEventListener('click', function (e) {
    var vt = e.target.closest('[data-bver]');
    if (vt) { baiVer = +vt.dataset.bver; renderBai(); return; }
    var c = e.target.closest('[data-id]');
    if (c) { cur = +c.dataset.id; vi = -1; baiVer = -1; cmp = -1; delConfirmId = null; }
    if (e.target.closest('#nv')) {
      ensureAdmin(openV);
    }
    if (e.target.closest('#sharePost')) {
      var shareUrl = location.origin + location.pathname + '#bai/' + cur;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl).then(function () {
          showToast('Đã sao chép liên kết bài đăng!');
        }, function () {
          prompt('Sao chép liên kết bài đăng:', shareUrl);
        });
      } else {
        prompt('Sao chép liên kết bài đăng:', shareUrl);
      }
    }
    if (e.target.closest('#delPost')) {
      ensureAdmin(function () {
        if (delConfirmId !== cur) {
          delConfirmId = cur;
          renderBai();
          return;
        }
        var targetId = cur;
        setSyncState('busy', 'Đang xóa trên Drive...');
        apiFetch('/api/posts/' + targetId, { method: 'DELETE' })
          .then(function (res) {
            D = res.data;
            if (res.meta) META = res.meta;
            delConfirmId = null;
            cur = posts().length ? posts()[0].id : 0;
            updateMetaUI();
            renderAll();
            location.hash = '#home';
            showToast('Đã xóa bài đăng và cập nhật Google Drive.');
          })
          .catch(function (err) {
            updateMetaUI();
            if (err.status === 401) {
              adminKey = ''; sessionStorage.removeItem('tim.adminKey'); updateMetaUI(); openAdminDialog();
            }
            showToast(err.message, true);
          });
      });
    }
  });

  $('tp').addEventListener('change', function () { cur = +$('tp').value; vi = -1; cmp = -1; renderTime(); });
  $('tx').addEventListener('change', function (e) {
    if (e.target.id === 'cm') { cmp = +e.target.value; renderTime(); var n = $('cm'); if (n) n.focus(); }
  });
  function pickV(e) {
    var g = e.target.closest('g[data-i]'); if (!g) return;
    vi = +g.dataset.i; renderTime();
    var n = document.querySelector('#tg g[data-i="' + vi + '"]');
    if (n) n.focus();
  }
  $('tg').addEventListener('click', pickV);
  $('tg').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickV(e); } });

  function clearMapHi() {
    var svg = $('mapSvg');
    if (!svg) return;
    svg.classList.remove('has-hi');
    svg.querySelectorAll('.hi').forEach(function (el) { el.classList.remove('hi'); });
  }
  function hiMapNode(pid) {
    if (!mapOverview) return;
    var svg = $('mapSvg');
    if (!svg) return;
    clearMapHi();
    var connected = {};
    connected[pid] = 1;
    var anyEdge = false;
    svg.querySelectorAll('.ln').forEach(function (edge) {
      var a = +edge.dataset.a, b = +edge.dataset.b;
      if (a === pid || b === pid) {
        edge.classList.add('hi');
        connected[a] = 1;
        connected[b] = 1;
        anyEdge = true;
      }
    });
    if (!anyEdge) return;
    svg.classList.add('has-hi');
    svg.querySelectorAll('.pnode').forEach(function (node) {
      if (connected[+node.dataset.id]) node.classList.add('hi');
    });
  }
  function showTip(e) {
    var a = e.target.closest && e.target.closest('a[data-n]'); if (!a) return;
    var c = a.querySelector('.bc') || a.querySelector('circle');
    if (!c) return;
    var x = +c.getAttribute('cx'), y = +c.getAttribute('cy'), tp = $('tip');
    var sub = a.dataset.sub || '';
    tp.innerHTML = '<rect class="tr"></rect><text class="tt"></text>' + (sub ? '<text class="tt-sub"></text>' : '');
    var t = tp.querySelector('.tt'), s = tp.querySelector('.tt-sub'), r = tp.querySelector('.tr');
    t.textContent = a.dataset.n;
    if (s) s.textContent = sub;
    var bt = t.getBBox();
    var bs = s ? s.getBBox() : { width: 0, height: 0 };
    var w = Math.max(bt.width, bs.width) + 34;
    var h = sub ? (bt.height + bs.height + 26) : (bt.height + 20);
    var px = Math.min(Math.max(x, w / 2 + 12), 1588 - w / 2);
    var py = y - 28 - h < 12 ? y + 36 : y - 28 - h;
    r.setAttribute('x', px - w / 2); r.setAttribute('y', py);
    r.setAttribute('width', w); r.setAttribute('height', h);
    t.setAttribute('x', px); t.setAttribute('y', py + (sub ? 25 : h / 2 + 5));
    if (s) { s.setAttribute('x', px); s.setAttribute('y', py + 44); }
    hiMapNode(+a.dataset.id);
  }
  function hideTip() { $('tip').innerHTML = ''; clearMapHi(); }
  var lastTip = null;
  $('br').addEventListener('mouseover', showTip);
  $('br').addEventListener('focusin', showTip);
  $('br').addEventListener('mouseout', hideTip);
  $('br').addEventListener('focusout', hideTip);
  $('br').addEventListener('click', function (e) {
    var a = e.target.closest('a[data-n]');
    if (!a || matchMedia('(hover:hover)').matches) return;
    if (lastTip !== a) { e.preventDefault(); lastTip = a; showTip(e); } else lastTip = null;
  });

  // Toàn Cảnh toggle & Zoom controls for Mind Map
  if ($('mapOverviewBtn')) {
    $('mapOverviewBtn').addEventListener('click', function () {
      mapOverview = !mapOverview;
      if (mapOverview) mapZoom = 1;
      hideTip();
      renderMap();
      showToast(mapOverview ? 'Toàn Cảnh: Đã hiển thị toàn bộ liên kết giữa các bài đăng.' : 'Đã thu gọn bản đồ và ẩn các liên kết chéo.');
    });
  }
  if ($('mapZoomIn')) {
    $('mapZoomIn').addEventListener('click', function () {
      mapZoom = Math.min(2.0, +(mapZoom + 0.2).toFixed(2));
      applyMapZoom();
    });
  }
  if ($('mapZoomOut')) {
    $('mapZoomOut').addEventListener('click', function () {
      mapZoom = Math.max(0.8, +(mapZoom - 0.2).toFixed(2));
      applyMapZoom();
    });
  }
  if ($('mapZoomReset')) {
    $('mapZoomReset').addEventListener('click', function () {
      mapZoom = 1;
      applyMapZoom();
    });
  }

  // Smooth mouse drag-to-pan on Mind Map viewport
  var mdr = null, mmoved = false;
  if ($('mapViewport')) {
    $('mapViewport').addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      var vp = $('mapViewport');
      mdr = { vp: vp, x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop };
      mmoved = false;
    });
    addEventListener('pointermove', function (e) {
      if (!mdr) return;
      var dx = e.clientX - mdr.x, dy = e.clientY - mdr.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) mmoved = true;
      mdr.vp.scrollLeft = mdr.l - dx;
      mdr.vp.scrollTop = mdr.t - dy;
    });
    addEventListener('pointerup', function () { mdr = null; });
    $('mapViewport').addEventListener('click', function (e) {
      if (mmoved) { e.preventDefault(); e.stopPropagation(); mmoved = false; }
    }, true);
  }

  // Drag horizontal scroll for museum strips
  var dr = null, moved = false;
  $('mus').addEventListener('pointerdown', function (e) {
    var s = e.target.closest('.strip');
    if (!s || e.pointerType !== 'mouse') return;
    dr = { s: s, x: e.clientX, l: s.scrollLeft }; moved = false;
  });
  addEventListener('pointermove', function (e) {
    if (!dr) return;
    var d = e.clientX - dr.x;
    if (Math.abs(d) > 5) moved = true;
    dr.s.scrollLeft = dr.l - d;
  });
  addEventListener('pointerup', function () { dr = null; });
  $('mus').addEventListener('dragstart', function (e) { e.preventDefault(); });
  $('mus').addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);

  // Create new post
  $('newp').addEventListener('click', function () {
    ensureAdmin(function () {
      $('pt').innerHTML = '<option value="">Chọn thể loại</option>' + TOPICS.map(function (t) {
        return '<option value="' + t[0] + '">' + t[1] + '</option>';
      }).join('');
      $('pl').innerHTML = posts().map(function (p) {
        return '<label class="ck"><input type="checkbox" value="' + p.id + '"> ' + esc(p.h) + ' <small>' + NAME[p.t] + '</small></label>';
      }).join('');
      $('fe').textContent = '';
      $('dlg').showModal();
    });
  });
  $('cx').addEventListener('click', function () { $('dlg').close(); });
  $('f').addEventListener('submit', function (e) {
    e.preventDefault();
    var h = $('ph').value.trim(), t = $('pt').value;
    if (!h || !t) {
      $('fe').textContent = !h ? 'Nhập tiêu đề bài đăng.' : 'Chọn thể loại cho bài đăng.';
      return;
    }
    var parts = [['Ý tưởng cốt lõi', 'pc'], ['Diễn giải', 'pb'], ['Cơ sở hình thành suy luận', 'pk'], ['Những điểm chưa hợp lý', 'pf']]
      .map(function (f) { return [f[0], $(f[1]).value.trim()]; })
      .filter(function (a) { return a[1]; });
    var links = [].slice.call(document.querySelectorAll('#pl input:checked')).map(function (i) { return +i.value; });
    var tags = $('pg').value.split(',').map(function (s) { return s.trim().replace(/^#/, ''); }).filter(Boolean);
    var payload = {
      t: t,
      k: $('pm').value,
      tags: tags,
      h: h,
      s: $('pc').value.trim() || $('pb').value.trim(),
      links: links,
      x: parts.map(function (a) { return a[0] + ': ' + a[1]; }).join('\n\n') || h
    };

    var btn = $('subP');
    btn.disabled = true;
    btn.textContent = 'Đang lưu...';
    setSyncState('busy', 'Đang lưu lên Drive...');
    apiFetch('/api/posts', { method: 'POST', body: JSON.stringify(payload) })
      .then(function (res) {
        D = res.data;
        if (res.meta) META = res.meta;
        sel = {}; q = ''; tagSel = ''; $('q').value = '';
        cur = res.post.id; vi = -1; baiVer = -1; cmp = -1;
        updateMetaUI();
        renderAll();
        $('dlg').close();
        $('f').reset();
        location.hash = '#bai/' + cur;
        showToast('Đã đăng bài và đồng bộ lên ' + (META.driveConnected ? 'Google Drive' : 'máy chủ') + '!');
      })
      .catch(function (err) {
        $('fe').textContent = err.message;
        updateMetaUI();
        if (err.status === 401) {
          adminKey = ''; sessionStorage.removeItem('tim.adminKey'); updateMetaUI();
        }
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = 'Đăng bài lên Drive';
      });
  });

  // Add new version
  function openV() {
    var p = byId(cur); if (!p) return;
    $('vb').innerHTML = p.v.map(function (v, i) {
      return '<option value="' + i + '"' + (i === p.v.length - 1 ? ' selected' : '') + '>Phiên bản ' + (i + 1) + ' · ' + esc(v.l) + '</option>';
    }).join('');
    $('vx').value = p.v[p.v.length - 1].x;
    $('vl').value = ''; $('vw').value = ''; $('vm').checked = false; $('ve').textContent = '';
    $('dv').showModal();
  }
  $('vb').addEventListener('change', function () {
    var p = byId(cur);
    if (p) $('vx').value = p.v[+$('vb').value].x;
  });
  $('vc').addEventListener('click', function () { $('dv').close(); });
  $('fv').addEventListener('submit', function (e) {
    e.preventDefault();
    var p = byId(cur), x = $('vx').value.trim();
    if (!p || !x) { $('ve').textContent = 'Nhập nội dung phiên bản.'; return; }
    var btn = $('subV');
    btn.disabled = true; btn.textContent = 'Đang lưu...';
    setSyncState('busy', 'Đang lưu phiên bản...');
    apiFetch('/api/posts/' + p.id + '/versions', {
      method: 'POST',
      body: JSON.stringify({
        l: $('vl').value.trim(),
        x: x,
        from: +$('vb').value,
        why: $('vw').value.trim(),
        ms: $('vm').checked
      })
    })
      .then(function (res) {
        D = res.data;
        if (res.meta) META = res.meta;
        var updated = byId(p.id);
        vi = updated ? updated.v.length - 1 : -1;
        baiVer = vi;
        cmp = -1;
        updateMetaUI();
        renderAll();
        $('dv').close();
        showToast('Đã lưu phiên bản mới!');
      })
      .catch(function (err) {
        $('ve').textContent = err.message;
        updateMetaUI();
      })
      .finally(function () {
        btn.disabled = false; btn.textContent = 'Lưu phiên bản';
      });
  });

  // Backup / Restore JSON to Drive
  $('bak').addEventListener('click', function () {
    $('bk').value = JSON.stringify(D, null, 2);
    $('bs').textContent = '';
    rsq = false;
    $('brs').textContent = 'Ghi đè lên Drive';
    $('db').showModal();
  });
  $('bcl').addEventListener('click', function () { $('db').close(); });
  $('bk').addEventListener('input', function () { rsq = false; $('brs').textContent = 'Ghi đè lên Drive'; });
  $('bcp').addEventListener('click', function () {
    var t = $('bk'); t.select();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(t.value).then(
        function () { $('bs').textContent = 'Đã sao chép JSON.'; },
        function () { $('bs').textContent = 'Không sao chép tự động được. Hãy bấm Ctrl+C.'; }
      );
    } else {
      try { document.execCommand('copy'); $('bs').textContent = 'Đã sao chép JSON.'; } catch (e) {}
    }
  });
  $('brs').addEventListener('click', function () {
    ensureAdmin(function () {
      var o;
      try { o = JSON.parse($('bk').value); } catch (e) { o = null; }
      if (!o || !Array.isArray(o.posts) || !o.posts.length) {
        $('bs').textContent = 'Nội dung JSON không hợp lệ, dữ liệu hiện tại chưa bị thay đổi.';
        rsq = false;
        return;
      }
      if (!rsq) {
        rsq = true;
        $('brs').textContent = 'Bấm lần nữa để ghi đè dữ liệu hiện tại';
        return;
      }
      var btn = $('brs');
      btn.disabled = true; btn.textContent = 'Đang đồng bộ...';
      apiFetch('/api/restore', { method: 'POST', body: JSON.stringify(o) })
        .then(function (res) {
          D = res.data;
          if (res.meta) META = res.meta;
          cur = D.posts[0].id; vi = -1; baiVer = -1; cmp = -1; sel = {}; q = ''; tagSel = ''; $('q').value = '';
          updateMetaUI();
          renderAll();
          rsq = false;
          $('bs').textContent = 'Đã cập nhật ' + D.posts.length + ' bài đăng lên kho lưu trữ.';
          showToast('Đã ghi đè ' + D.posts.length + ' bài đăng!');
        })
        .catch(function (err) {
          $('bs').textContent = err.message;
        })
        .finally(function () {
          btn.disabled = false; btn.textContent = 'Ghi đè lên Drive';
        });
    });
  });

  // Journal
  $('newj').addEventListener('click', function () {
    ensureAdmin(function () {
      $('fj').reset();
      $('jd').value = new Date().toISOString().slice(0, 10);
      $('je').textContent = '';
      $('dj').showModal();
    });
  });
  $('jc').addEventListener('click', function () { $('dj').close(); });
  $('fj').addEventListener('submit', function (e) {
    e.preventDefault();
    var en = { d: $('jd').value || new Date().toISOString().slice(0, 10) };
    var any = false;
    JF.forEach(function (f, i) {
      var v = $('j' + (i + 1)).value.trim();
      if (v) { en[f[0]] = v; any = true; }
    });
    if (!any) { $('je').textContent = 'Hãy điền ít nhất một ô.'; return; }
    var btn = $('subJ');
    btn.disabled = true; btn.textContent = 'Đang lưu...';
    setSyncState('busy', 'Đang lưu nhật ký...');
    apiFetch('/api/journal', { method: 'POST', body: JSON.stringify(en) })
      .then(function (res) {
        D = res.data;
        if (res.meta) META = res.meta;
        updateMetaUI();
        renderJ();
        $('dj').close();
        showToast('Đã lưu ghi chép nhật ký!');
      })
      .catch(function (err) {
        $('je').textContent = err.message;
        updateMetaUI();
      })
      .finally(function () {
        btn.disabled = false; btn.textContent = 'Lưu ghi chép';
      });
  });

  // Admin auth modal
  $('acx').addEventListener('click', function () { pendingAdminAction = null; $('da').close(); });
  $('alogout').addEventListener('click', function () {
    adminKey = '';
    sessionStorage.removeItem('tim.adminKey');
    updateMetaUI();
    $('da').close();
    showToast('Đã khóa quyền quản trị.');
  });
  $('fa').addEventListener('submit', function (e) {
    e.preventDefault();
    var pw = $('apw').value.trim();
    if (!pw) { $('ae').textContent = 'Vui lòng nhập mật khẩu quản trị.'; return; }
    var btn = $('subA');
    btn.disabled = true; btn.textContent = 'Đang kiểm tra...';
    apiFetch('/api/auth/verify', { method: 'POST', body: JSON.stringify({ password: pw }) })
      .then(function () {
        adminKey = pw;
        sessionStorage.setItem('tim.adminKey', pw);
        updateMetaUI();
        $('da').close();
        showToast('Đã mở khóa quyền quản trị!');
        if (typeof pendingAdminAction === 'function') {
          var fn = pendingAdminAction;
          pendingAdminAction = null;
          fn();
        }
      })
      .catch(function (err) {
        $('ae').textContent = err.message;
      })
      .finally(function () {
        btn.disabled = false; btn.textContent = 'Mở khóa';
      });
  });

  // Routing (supports #bai/<id> for sharing specific posts)
  var views = document.querySelectorAll('[data-v]');
  var tabs = document.querySelectorAll('nav.tabs a');
  function route() {
    var raw = location.hash.slice(1) || 'home';
    var id = raw;
    if (raw.indexOf('bai/') === 0) {
      var num = Number(raw.slice(4));
      if (Number.isFinite(num) && byId(num)) {
        cur = num;
        vi = -1;
        baiVer = -1;
        cmp = -1;
      }
      id = 'bai';
    }
    var ok = false;
    views.forEach(function (v) { if (v.dataset.v === id) ok = true; });
    if (!ok) id = 'home';
    views.forEach(function (v) { v.classList.toggle('on', v.dataset.v === id); });
    tabs.forEach(function (a) {
      if (a.dataset.s === id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    if (id === 'thoi-gian') renderTime();
    if (id === 'bai') renderBai();
    if (id === 'ban-do' && mapDirty) renderMap();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  addEventListener('hashchange', route);
  loadFromServer(false);
})();
