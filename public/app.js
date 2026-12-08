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
    'khong-gian-thoi-gian': [90, 150],
    'vu-tru-hoc': [640, 90],
    'triet-hoc': [810, 170],
    'vat-ly': [450, 190],
    'y-thuc': [360, 250],
    'cau-hoi': [560, 260]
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

  var sel = {}, q = '', tagSel = '', cur = 1, vi = -1, baiVer = -1, cmp = -1, rsq = false, delConfirmId = null;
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
      var l = all.filter(function (p) { return p.t === t[0]; });
      return '<section class="lane"><div class="lh"><h3>' + t[1] + '</h3><span class="lab">' + l.length + ' bài</span></div><div class="strip">' + (l.length ? cards(l) : '<div class="empty">Chưa có bài đăng.</div>') + '</div></section>';
    }).join('');
  }

  function renderMap() {
    var cnt = {}, pos = {}, ln = '', br = '', c = '', all = posts();
    all.forEach(function (p) {
      var b = BASE[p.t], k = cnt[p.t] || 0;
      cnt[p.t] = k + 1;
      var s = b[1] < 170 ? 1 : -1;
      var a = ((k % 5) - 2) * .66;
      var r = 56 + Math.floor(k / 5) * 34;
      var x = b[0] + r * Math.sin(a);
      var y = b[1] + s * r * Math.cos(a);
      pos[p.id] = [x, y];
      br += '<line class="br" x1="' + b[0] + '" y1="' + b[1] + '" x2="' + x + '" y2="' + y + '"/>';
    });
    all.forEach(function (p) {
      (p.links || []).forEach(function (id) {
        if (pos[id] && pos[p.id]) {
          ln += '<line class="ln" x1="' + pos[p.id][0] + '" y1="' + pos[p.id][1] + '" x2="' + pos[id][0] + '" y2="' + pos[id][1] + '"/>';
        }
      });
    });
    all.forEach(function (p) {
      var o = pos[p.id];
      c += '<a href="#bai/' + p.id + '" data-id="' + p.id + '" data-n="' + esc(p.h) + '" aria-label="' + esc(p.h) + '" tabindex="0"><circle class="bc" cx="' + o[0] + '" cy="' + o[1] + '" r="7"/></a>';
    });
    $('br').innerHTML = br + ln + c;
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
      $('tg').innerHTML = '';
      $('tx').innerHTML = '<div class="empty">Chưa có bài đăng.</div>';
      return;
    }
    cur = p.id;
    $('tp').innerHTML = ps.map(function (o) {
      return '<option value="' + o.id + '"' + (o.id === cur ? ' selected' : '') + '>' + esc(o.h) + ' · ' + NAME[o.t] + '</option>';
    }).join('');
    var V = p.v, n = V.length;
    if (vi < 0 || vi >= n) vi = n - 1;
    if (cmp >= n || cmp === vi) cmp = -1;
    var par = V.map(function (v, i) { return i ? (v.from == null ? i - 1 : v.from) : -1; });
    var lane = [], kids = {}, mx = 0;
    V.forEach(function (v, i) {
      if (!i) { lane[0] = 0; return; }
      var s = par[i];
      if (kids[s]) lane[i] = ++mx; else lane[i] = lane[s];
      kids[s] = 1;
    });
    var pt = V.map(function (v, i) { return [80 + i * 170, 60 + lane[i] * 100]; });
    var W = Math.max(720, 160 + (n - 1) * 170), H = 130 + mx * 100;
    var g = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Các phiên bản">';
    for (var i = 1; i < n; i++) {
      g += '<line x1="' + pt[par[i]][0] + '" y1="' + pt[par[i]][1] + '" x2="' + pt[i][0] + '" y2="' + pt[i][1] + '"/>';
    }
    pt.forEach(function (o, i) {
      var x = o[0], y = o[1];
      g += '<g class="vn' + (V[i].ms ? ' ms' : '') + (i === vi ? ' on' : '') + '" data-i="' + i + '" tabindex="0" role="button" aria-label="Phiên bản ' + (i + 1) + ': ' + esc(V[i].l) + (V[i].ms ? ' (bước ngoặt)' : '') + '"><polygon points="' + x + ',' + (y - 11) + ' ' + (x + 11) + ',' + y + ' ' + x + ',' + (y + 11) + ' ' + (x - 11) + ',' + y + '"/><text x="' + x + '" y="' + (y + 32) + '">Phiên bản ' + (i + 1) + '</text><text class="t2" x="' + x + '" y="' + (y + 47) + '">' + esc(V[i].l) + '</text></g>';
    });
    $('tg').innerHTML = g + '</svg>';
    var v = V[vi];
    var h = '<span class="lab">Phiên bản ' + (vi + 1) + ' · ' + esc(v.l) + (v.ms ? ' · Bước ngoặt quan trọng' : '') + '</span>';
    if (v.at || vi > 0) {
      h += '<div class="hash">' + (v.at ? esc(v.at) : '') + (vi > 0 && v.from != null ? ' · phát triển từ phiên bản ' + (v.from + 1) : '') + '</div>';
    }
    h += '<p>' + esc(v.x) + '</p>' + (v.why ? '<div class="hash" style="margin-top:8px">Lý do thay đổi: ' + esc(v.why) + '</div>' : '');
    h += '<div class="fld" style="margin-top:18px;max-width:420px"><label class="lab" for="cm">So sánh với</label><select id="cm"><option value="-1">Không so sánh</option>' +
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
      ? l.map(function (e) {
          return '<article><h3>' + e.d.split('-').reverse().join('/') + '</h3><dl>' +
            JF.map(function (f) { return e[f[0]] ? '<dt>' + f[1] + '</dt><dd>' + esc(e[f[0]]) + '</dd>' : ''; }).join('') +
            '</dl></article>';
        }).join('')
      : '<div class="empty" style="margin-top:20px">Chưa có ghi chép nào. Ghi chép đầu tiên sẽ mở ra dòng thời gian.</div>';
  }

  function renderAll() {
    renderHome();
    renderMus();
    renderMap();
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

  function showTip(e) {
    var a = e.target.closest && e.target.closest('a[data-n]'); if (!a) return;
    var c = a.querySelector('circle'), x = +c.getAttribute('cx'), y = +c.getAttribute('cy'), tp = $('tip');
    tp.innerHTML = '<rect class="tr"></rect><text class="tt"></text>';
    var t = tp.querySelector('text'), r = tp.querySelector('rect');
    t.textContent = a.dataset.n;
    var b = t.getBBox(), w = b.width + 28, h = b.height + 16;
    var px = Math.min(Math.max(x, w / 2 + 4), 896 - w / 2);
    var py = y - 20 - h < 0 ? y + 20 : y - 20 - h;
    r.setAttribute('x', px - w / 2); r.setAttribute('y', py);
    r.setAttribute('width', w); r.setAttribute('height', h);
    t.setAttribute('x', px); t.setAttribute('y', py + h / 2 + 5);
  }
  function hideTip() { $('tip').innerHTML = ''; }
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
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  addEventListener('hashchange', route);
  loadFromServer(false);
})();
