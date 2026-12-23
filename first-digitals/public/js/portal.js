// First Digitals client space: login, roadmap tracker, approvals, messages with voice notes, reviews.
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var main = $('#ptMain');
  var topRight = $('#ptTopRight');
  var state = { data: null, tab: 'roadmap', poll: null, rec: null, reportOf: null };
  var TABS = ['roadmap', 'messages', 'reviews', 'report'];

  // ---------- small helpers ----------
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  async function api(url, opts) {
    opts = opts || {};
    var res = await fetch(url, {
      method: opts.method || 'GET',
      headers: opts.form ? undefined : { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: opts.form || (opts.body ? JSON.stringify(opts.body) : undefined)
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) { var e = new Error((data && data.error) || ('Something went wrong (' + res.status + ')')); e.status = res.status; throw e; }
    return data;
  }
  function toast(text) {
    var t = document.createElement('div');
    t.className = 'pt-toast'; t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/);
    return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase();
  }
  function avatarHtml(c) {
    return '<span class="pt-av">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.name))) + '</span>';
  }
  function d(iso) { return new Date(iso); }
  function fmtDate(dt) { return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function fmtTime(iso) { return d(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function fmtDay(iso) {
    var x = d(iso), t = new Date();
    var y = new Date(); y.setDate(t.getDate() - 1);
    if (x.toDateString() === t.toDateString()) return 'Today';
    if (x.toDateString() === y.toDateString()) return 'Yesterday';
    return x.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function addDays(dateStr, n) { var x = new Date(dateStr + 'T00:00:00'); x.setDate(x.getDate() + n); return x; }
  var STAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
  var IC = {
    video: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>',
    design: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/></svg>',
    other: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12h8M12 8v8"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/></svg>',
    mail: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg>',
    flag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22V3M5 4h11l-2 4 2 4H5"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a4 4 0 0 1-4 4M7 5H4v2a4 4 0 0 0 4 4"/></svg>',
    print: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 4.6 2.4 7.4 8 8-5.6.6-7.4 3.4-8 8-.6-4.6-2.4-7.4-8-8 5.6-.6 7.4-3.4 8-8z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>'
  };
  var STATUS_LABEL = { planned: 'Planned', working: 'In progress', delivered: 'Ready for you', changes: 'Changes asked', approved: 'Approved' };

  // ============================================================
  // LOGIN
  // ============================================================
  function renderLogin(msg) {
    document.body.classList.remove('is-golden');
    topRight.innerHTML = '<a class="pt-btn pt-btn--ghost" href="/" style="padding:9px 14px;font-size:13.5px">Back to website</a>';
    main.innerHTML =
      '<section class="pt-login"><div class="pt-card pt-login__card">' +
      '<div class="pt-login__icon">' + IC.mail + '</div>' +
      '<h1>Your project space</h1>' +
      '<p>Track your project, approve work and talk to our team. Enter the email you used with us and we will send you a login link.</p>' +
      '<form id="ptLinkForm"><input class="pt-input" type="email" name="email" placeholder="Your email" autocomplete="email" required />' +
      '<div id="ptCodeWrap" hidden><input class="pt-input" type="text" name="code" placeholder="Access code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" /></div>' +
      '<button class="pt-btn pt-btn--accent" type="submit" id="ptLoginBtn">Email me a login link</button>' +
      '<div class="pt-note" id="ptLoginNote">' + esc(msg || '') + '</div></form>' +
      '<button class="pt-login__switch" type="button" id="ptSwitch">I have an access code</button>' +
      '</div></section>';
    var form = $('#ptLinkForm'), codeMode = false;
    $('#ptSwitch').addEventListener('click', function () {
      codeMode = !codeMode;
      $('#ptCodeWrap').hidden = !codeMode;
      $('#ptLoginBtn').textContent = codeMode ? 'Log in' : 'Email me a login link';
      this.textContent = codeMode ? 'Email me a link instead' : 'I have an access code';
      $('#ptLoginNote').textContent = '';
      if (codeMode) form.code.focus();
    });
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptLoginNote'), btn = $('#ptLoginBtn');
      note.className = 'pt-note'; note.textContent = '';
      btn.disabled = true;
      try {
        if (codeMode) {
          await api('/api/portal/login', { method: 'POST', body: { email: form.email.value, code: form.code.value } });
          await boot();
        } else {
          await api('/api/portal/request-link', { method: 'POST', body: { email: form.email.value } });
          note.className = 'pt-note is-ok';
          note.textContent = 'If this email has a project space with us, a login link is on its way. Check your inbox and spam folder.';
        }
      } catch (err) { note.textContent = err.message; }
      btn.disabled = false;
    });
  }

  // ============================================================
  // TOP BAR
  // ============================================================
  function renderTop(c) {
    topRight.innerHTML =
      '<button class="pt-me' + (c.avatar ? '' : ' pt-me--nopic') + '" type="button" id="ptMe" aria-haspopup="true" aria-expanded="false">' +
      '<span class="pt-me__av">' + avatarHtml(c) + (c.avatar ? '' : '<span class="pt-me__cam" aria-hidden="true">' + CAM + '</span>') + '</span>' +
      '<span class="pt-me__name">' + esc(c.name) + '</span></button>' +
      '<div class="pt-menu" id="ptMenu" hidden>' +
      '<button type="button" data-act="picture">' + (c.avatar ? 'Change my picture' : 'Add a picture') + '</button>' +
      '<a href="/my-project/request">Start a new project</a>' +
      '<a href="/">Back to website</a>' +
      '<button type="button" data-act="logout">Log out</button></div>';
    var me = $('#ptMe'), menu = $('#ptMenu');
    me.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; me.setAttribute('aria-expanded', String(!menu.hidden)); });
    document.addEventListener('click', function () { menu.hidden = true; });
    menu.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'logout') { await api('/api/portal/logout', { method: 'POST' }).catch(function () {}); location.href = '/'; }
      if (act === 'picture') { menu.hidden = true; openPicture(); }
    });
  }

  // ---------- profile picture: own photo or an avatar from the studio ----------
  var CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  function setClient(c) {
    state.data.client = c; renderTop(c);
  }
  function openPicture() {
    var c = state.data.client, list = state.data.avatars || [];
    var canUpload = state.data.uploads !== 'none';
    var h = '<h2 id="ptSheetTitle">Your picture</h2>' +
      '<p class="pt-muted" style="margin:0 0 16px">This shows at the top of your space and on our website when you visit.</p>' +
      '<div class="pt-pic"><span class="pt-pic__now">' + avatarHtml(c) + '</span>' +
      '<div class="pt-pic__acts">' +
      (canUpload ? '<button class="pt-btn pt-btn--accent" type="button" data-pic="upload">' + CAM + ' Upload my photo</button>' : '') +
      (c.avatar ? '<button class="pt-btn pt-btn--ghost" type="button" data-pic="remove">Remove picture</button>' : '') +
      '</div></div>' +
      (list.length ? '<p class="pt-pic__label">Or choose an avatar</p><div class="pt-avgrid">' + list.map(function (a) {
        return '<button type="button" class="pt-avopt' + (c.avatar === a.url ? ' is-on' : '') + '" data-avatar="' + esc(a.id) + '" aria-label="Use this avatar"><img src="' + esc(a.url) + '" alt="" loading="lazy" /></button>';
      }).join('') + '</div>' : '') +
      (!canUpload && !list.length ? '<p class="pt-muted">Pictures are not switched on yet.</p>' : '') +
      '<div class="pt-note" id="ptSheetNote"></div>';
    openSheet(h);
    var body = $('#ptSheetBody');
    body.onclick = async function (e) {
      var up = e.target.closest('[data-pic="upload"]'), rm = e.target.closest('[data-pic="remove"]'), av = e.target.closest('[data-avatar]');
      try {
        if (up) { $('#ptPhotoInput').click(); return; }
        if (rm) {
          var r = await api('/api/portal/profile', { method: 'PUT', body: { avatar: '' } });
          setClient(r.client); closeSheet(); toast('Picture removed');
        }
        if (av) {
          body.querySelectorAll('.pt-avopt').forEach(function (b) { b.classList.toggle('is-on', b === av); });
          var r2 = await api('/api/portal/profile', { method: 'PUT', body: { avatarId: av.getAttribute('data-avatar') } });
          setClient(r2.client); closeSheet(); toast('Picture updated');
        }
      } catch (err) { var n = $('#ptSheetNote'); if (n) n.textContent = err.message; }
    };
  }
  $('#ptPhotoInput').addEventListener('change', async function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    try {
      toast('Uploading your photo…');
      var blob = await shrinkImage(f, 400);
      var url = await uploadFile(blob, 'photo.jpg', 'image');
      var r = await api('/api/portal/profile', { method: 'PUT', body: { avatar: url } });
      setClient(r.client); closeSheet();
      toast('Photo updated');
    } catch (err) { toast(err.message); }
  });
  function shrinkImage(file, max) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, max / Math.max(img.width, img.height));
        var side = Math.min(img.width, img.height);
        var c = document.createElement('canvas'); c.width = c.height = Math.round(Math.min(max, side));
        var ctx = c.getContext('2d');
        var sx = (img.width - side) / 2, sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('Could not read that photo.')); }, 'image/jpeg', 0.86);
        URL.revokeObjectURL(img.src);
        void s;
      };
      img.onerror = function () { reject(new Error('Could not read that photo.')); };
      img.src = URL.createObjectURL(file);
    });
  }
  async function uploadFile(blob, name, kind) {
    var sign = await api('/api/portal/upload-sign', { method: 'POST' });
    var fd = new FormData();
    fd.append('file', blob, name);
    if (sign.mode === 'cloudinary') {
      fd.append('api_key', sign.apiKey); fd.append('timestamp', sign.timestamp); fd.append('folder', sign.folder); fd.append('signature', sign.signature);
      var type = kind === 'image' ? 'image' : 'video';
      var res = await fetch('https://api.cloudinary.com/v1_1/' + sign.cloudName + '/' + type + '/upload', { method: 'POST', body: fd });
      var j = await res.json().catch(function () { return {}; });
      if (!res.ok || !j.secure_url) throw new Error((j.error && j.error.message) || 'Upload failed.');
      return j.secure_url;
    }
    var r = await api('/api/portal/upload', { method: 'POST', form: fd });
    return r.url;
  }

  // ============================================================
  // DASHBOARD
  // ============================================================
  function stats() { return (state.data.project && state.data.project.stats) || null; }
  function unreadCount() { return (state.data.messages || []).filter(function (m) { return m.from === 'admin' && !m.seenByClient; }).length; }

  function renderDashboard() {
    var data = state.data, c = data.client, p = data.project;
    document.body.classList.toggle('is-golden', !!c.golden);
    renderTop(c);
    var st = stats();
    var hero = '<section class="pt-hero">' +
      '<div class="pt-card pt-hero__main">' +
      (c.golden ? '<div class="pt-badge"><span class="pt-badge__dot">' + IC.check + '</span>Golden Client <span class="pt-stars">' + STAR + STAR + STAR + STAR + STAR + '</span></div>'
        : (c.rating ? '<div class="pt-badge"><span class="pt-stars">' + new Array(c.rating + 1).join(STAR) + '</span></div>' : '')) +
      '<h1 class="pt-hello">Welcome back, ' + esc(c.firstName || c.name) + '</h1>' +
      '<p class="pt-sub">' + (p ? esc(p.title) + (p.startDate ? ' started ' + fmtDate(addDays(p.startDate, 0)) : '') : 'Your project space is ready.') + '</p>' +
      (p ? '<div class="pt-hero__meta">' + (p.confirmedAt
        ? '<span class="pt-pill pt-pill--win">' + IC.trophy + ' Complete</span><span class="pt-pill">Finished ' + fmtDate(d(p.confirmedAt)) + '</span>'
        : '<span class="pt-pill">Day <b>' + st.day + '</b> of ' + st.days + '</span>' +
          (st.delivered ? '<span class="pt-pill"><b>' + st.delivered + '</b> waiting for your approval</span>' : '') +
          (p.allApproved ? '<span class="pt-pill pt-pill--win">Ready to confirm</span>' : '')) + '</div>' : '') +
      '</div>' +
      (p ? '<div class="pt-card pt-hero__progress">' + ringHtml(st.percent) + '<div class="pt-tiles">' +
        tile('Videos', st.videos) + tile('Designs', st.designs) +
        '<div class="pt-tile"><small>Approved</small><strong>' + st.approved + ' <em>of ' + st.total + '</em></strong></div>' +
        '<div class="pt-tile"><small>In progress</small><strong>' + (st.working + st.changes) + '</strong></div>' +
        '</div></div>' : '') +
      '</section>';
    var unread = unreadCount();
    var tabs = '<nav class="pt-tabs" role="tablist">' +
      tabBtn('roadmap', 'Roadmap') + tabBtn('messages', 'Messages', unread) + tabBtn('reviews', 'Reviews') + tabBtn('report', 'Report') + '</nav>';
    var banner = (p && p.confirmedAt && p.continueAnswer !== 'yes')
      ? '<div class="pt-card pt-next"><div><strong>Ready for what comes next?</strong><span>Tell us if you would like to keep working together.</span></div><button class="pt-btn pt-btn--accent" type="button" id="ptNextBtn">Let\'s keep going</button></div>' : '';
    main.innerHTML = hero + banner + tabs + '<section id="ptPanel"></section>';
    var nb = $('#ptNextBtn'); if (nb) nb.addEventListener('click', openContinue);
    main.querySelectorAll('.pt-tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    renderPanel();
  }
  function tile(label, t) {
    if (!t || !t.total) return '<div class="pt-tile"><small>' + label + '</small><strong>0</strong></div>';
    return '<div class="pt-tile"><small>' + label + '</small><strong>' + t.done + ' <em>of ' + t.total + '</em></strong></div>';
  }
  function ringHtml(pct) {
    var r = 50, cf = 2 * Math.PI * r, off = cf * (1 - pct / 100);
    return '<div class="pt-ring"><svg viewBox="0 0 120 120"><defs><linearGradient id="ptRingG" x1="0" y1="0" x2="1" y2="1">' +
      (document.body.classList.contains('is-golden') ? '<stop offset="0" stop-color="#fff2b0"/><stop offset=".5" stop-color="#ffbf00"/><stop offset="1" stop-color="#f2a900"/>' : '<stop offset="0" stop-color="#ff2d1e"/><stop offset="1" stop-color="#7e1410"/>') +
      '</linearGradient></defs><circle cx="60" cy="60" r="' + r + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10"/>' +
      '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="url(#ptRingG)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + cf.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
      '<div class="pt-ring__val"><div><strong>' + pct + '%</strong><span>done</span></div></div></div>';
  }
  function tabBtn(id, label, dot) {
    return '<button class="pt-tab' + (state.tab === id ? ' is-on' : '') + '" type="button" role="tab" data-tab="' + id + '">' + label +
      (dot ? '<span class="pt-tab__dot">' + dot + '</span>' : '') + '</button>';
  }
  function setTab(id) {
    state.tab = id;
    history.replaceState(null, '', '#' + id);
    main.querySelectorAll('.pt-tab').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-tab') === id); });
    renderPanel();
  }
  function renderPanel() {
    var panel = $('#ptPanel'); if (!panel) return;
    if (state.tab === 'messages') return renderChat(panel);
    if (state.tab === 'reviews') return renderReviews(panel);
    if (state.tab === 'report') return renderReport(panel);
    return renderRoad(panel);
  }

  // ---------- roadmap ----------
  function weekInfo(p) {
    var weeks = p.weeks || 4, items = p.items || [], out = [];
    var firstOpen = -1;
    for (var w = 1; w <= weeks; w++) {
      var its = items.filter(function (i) { return i.week === w; });
      var done = its.length > 0 && its.every(function (i) { return i.status === 'approved' || i.status === 'delivered'; });
      out.push({ n: w, items: its, done: done });
      if (!done && firstOpen < 0) firstOpen = w;
    }
    out.forEach(function (wk) { wk.now = wk.n === firstOpen; });
    return out;
  }
  function goalText(its) {
    var v = its.filter(function (i) { return i.type === 'video'; }).length;
    var g = its.filter(function (i) { return i.type === 'design'; }).length;
    var o = its.length - v - g, parts = [];
    if (v) parts.push(v + (v === 1 ? ' video' : ' videos'));
    if (g) parts.push(g + (g === 1 ? ' design' : ' designs'));
    if (o) parts.push(o + (o === 1 ? ' other item' : ' other items'));
    return parts.join(' and ') || 'Nothing planned yet';
  }
  function renderRoad(panel) {
    var p = state.data.project;
    if (!p) { panel.innerHTML = '<div class="pt-card" style="padding:24px"><p class="pt-muted" style="margin:0">Your roadmap will show here once we set up your project.</p></div>'; return; }
    var weeks = weekInfo(p), st = p.stats;
    var started = st.day > 0;
    var allDone = weeks.every(function (w) { return w.done; });
    var html = '<div class="pt-road"><div class="pt-road__line"><div class="pt-road__fill" id="ptFill" style="height:0"></div></div>';
    html += stop({ cls: started ? 'is-done' : 'is-now', node: IC.flag, title: 'Kickoff', when: p.startDate ? fmtDate(addDays(p.startDate, 0)) : '', state: started ? ['done', 'Started'] : ['now', 'Starting soon'], body: '<p class="pt-stop__goal">We plan your content and get to work.</p>' });
    weeks.forEach(function (w) {
      var from = p.startDate ? addDays(p.startDate, (w.n - 1) * 7) : null;
      var to = p.startDate ? addDays(p.startDate, Math.min(w.n * 7, p.days) - 1) : null;
      var note = (p.weekNotes || {})[w.n];
      html += stop({
        cls: w.done ? 'is-done' : (w.now ? 'is-now' : ''),
        node: w.done ? IC.check : String(w.n),
        title: 'Week ' + w.n,
        when: from ? fmtDate(from) + ' to ' + fmtDate(to) : '',
        state: w.done ? ['done', 'Done'] : (w.now ? ['now', 'In progress'] : ['', 'Up next']),
        body: '<p class="pt-stop__goal">' + esc(goalText(w.items)) + '</p>' + (note ? '<p class="pt-stop__note">' + esc(note) + '</p>' : '') +
          '<div class="pt-items">' + w.items.map(itemBtn).join('') + '</div>'
      });
    });
    var end = p.startDate ? addDays(p.startDate, p.days - 1) : null;
    var finalBody, finalState, finalCls;
    if (p.confirmedAt) {
      finalCls = 'is-done'; finalState = ['done', 'Complete'];
      finalBody = '<p class="pt-stop__goal">Every ' + esc(goalText(p.items)) + ' delivered and approved. You confirmed on ' + fmtDate(d(p.confirmedAt)) + '.</p>' +
        '<div class="pt-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="pt-btn pt-btn--accent" type="button" data-go="report">See your report</button><button class="pt-btn pt-btn--ghost" type="button" data-go="celebrate">' + IC.spark + ' Celebrate again</button></div>';
    } else if (p.allApproved) {
      finalCls = 'is-now'; finalState = ['now', 'Ready to confirm'];
      finalBody = '<p class="pt-stop__goal">Everything is approved. Please confirm you have received all your files.</p>' +
        '<button class="pt-btn pt-btn--accent" type="button" id="ptConfirm" style="margin-top:12px;width:100%">' + IC.check + ' Yes, I have everything</button>';
    } else {
      finalCls = allDone ? 'is-now' : ''; finalState = ['', 'The finish line'];
      finalBody = '<p class="pt-stop__goal">Every ' + esc(goalText(p.items)) + ' delivered and approved.</p>';
    }
    html += stop({ cls: 'pt-stop--end ' + finalCls, node: p.confirmedAt ? IC.check : IC.trophy, title: 'Final submission', when: end ? 'Day ' + p.days + ', ' + fmtDate(end) : 'Day ' + p.days, state: finalState, body: finalBody });
    html += '</div>';
    panel.innerHTML = html;
    panel.querySelectorAll('.pt-item').forEach(function (b) { b.addEventListener('click', function () { openItem(b.getAttribute('data-id')); }); });
    panel.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { var g = b.getAttribute('data-go'); if (g === 'report') { setTab('report'); window.scrollTo({ top: 0, behavior: 'smooth' }); } else showVictory(false); }); });
    var cf = $('#ptConfirm'); if (cf) cf.addEventListener('click', confirmFinal);
    requestAnimationFrame(function () { setTimeout(placeFill, 60); });
  }
  function stop(o) {
    var stCls = o.state[0] === 'done' ? ' pt-state--done' : (o.state[0] === 'now' ? ' pt-state--now' : '');
    return '<div class="pt-stop ' + (o.cls || '') + '"><div class="pt-stop__node">' + o.node + '</div>' +
      '<div class="pt-card pt-stop__card"><div class="pt-stop__head"><h3>' + esc(o.title) + '</h3><span class="pt-state' + stCls + '">' + esc(o.state[1]) + '</span></div>' +
      (o.when ? '<p class="pt-stop__goal" style="margin-bottom:8px">' + esc(o.when) + '</p>' : '') + o.body + '</div></div>';
  }
  function itemBtn(i) {
    return '<button class="pt-item pt-item--' + i.status + '" type="button" data-id="' + esc(i.id) + '">' +
      '<span class="pt-item__ic">' + (i.status === 'approved' ? IC.check : (IC[i.type] || IC.other)) + '</span>' +
      '<span class="pt-item__t">' + esc(i.title) + '</span>' +
      '<span class="pt-st pt-st--' + i.status + '">' + STATUS_LABEL[i.status] + '</span></button>';
  }
  function placeFill() {
    var road = $('.pt-road'), fill = $('#ptFill'); if (!road || !fill) return;
    var line = fill.parentNode;
    var nodes = road.querySelectorAll('.pt-stop');
    var target = null;
    nodes.forEach(function (n) { if (n.classList.contains('is-done') || n.classList.contains('is-now')) target = n; });
    if (!target) { fill.style.height = '0px'; return; }
    var node = target.querySelector('.pt-stop__node');
    var lr = line.getBoundingClientRect(), nr = node.getBoundingClientRect();
    fill.style.height = Math.max(0, Math.min(lr.height, nr.top + nr.height / 2 - lr.top)) + 'px';
  }
  window.addEventListener('resize', function () { if (state.tab === 'roadmap') placeFill(); });

  function findItem(id) { return ((state.data.project || {}).items || []).filter(function (i) { return i.id === id; })[0]; }
  function openItem(id) {
    var i = findItem(id); if (!i) return;
    var canAct = i.status === 'delivered' || i.status === 'changes';
    var h = '<h2 id="ptSheetTitle">' + esc(i.title) + '</h2>' +
      '<div class="pt-row"><span class="pt-st pt-st--' + i.status + '">' + STATUS_LABEL[i.status] + '</span><span class="pt-muted" style="font-size:13px">Week ' + i.week + ' · ' + (i.type === 'video' ? 'Video' : i.type === 'design' ? 'Design' : 'Deliverable') + '</span></div>';
    if (i.link) h += '<a class="pt-btn pt-btn--accent" href="' + esc(i.link) + '" target="_blank" rel="noopener" style="width:100%">' + IC.play + ' Open ' + (i.type === 'video' ? 'video' : i.type === 'design' ? 'design' : 'file') + '</a>';
    if (i.note) h += '<div class="pt-box"><small>Note from our team</small>' + esc(i.note) + '</div>';
    if (i.status === 'planned') h += '<div class="pt-box">This is planned for week ' + i.week + '. You will see it here once it is ready.</div>';
    if (i.status === 'working') h += '<div class="pt-box">We are working on this right now.</div>';
    if (i.approvedAt && i.status === 'approved') h += '<div class="pt-box">You approved this on ' + fmtDate(d(i.approvedAt)) + '. Thank you.</div>';
    if (i.changeRequest && i.status === 'changes') h += '<div class="pt-box"><small>Your change request, ' + fmtDate(d(i.changeRequest.at)) + '</small>' + esc(i.changeRequest.text) + '</div>';
    if (canAct || i.status === 'approved') {
      h += '<div class="pt-row" style="margin-top:18px">' + (canAct ? '<button class="pt-btn pt-btn--accent" type="button" id="ptApprove" style="flex:1">' + IC.check + ' Approve</button>' : '') +
        '<button class="pt-btn pt-btn--ghost" type="button" id="ptAskChanges" style="flex:1">Ask for changes</button></div>' +
        '<form id="ptChangesForm" hidden style="display:grid;gap:10px"><textarea class="pt-ta" name="text" placeholder="Tell us what you would like changed" required></textarea>' +
        '<button class="pt-btn pt-btn--accent" type="submit">Send request</button></form>';
    }
    h += '<div class="pt-note" id="ptSheetNote"></div>';
    openSheet(h);
    var ap = $('#ptApprove'), ask = $('#ptAskChanges'), form = $('#ptChangesForm');
    if (ap) ap.addEventListener('click', async function () {
      ap.disabled = true;
      try {
        var r = await api('/api/portal/items/' + encodeURIComponent(id) + '/approve', { method: 'POST' });
        state.data.project = r.project; closeSheet(); renderDashboard(); toast('Approved. Thank you!');
      } catch (err) { $('#ptSheetNote').textContent = err.message; ap.disabled = false; }
    });
    if (ask) ask.addEventListener('click', function () { form.hidden = false; form.style.display = 'grid'; ask.hidden = true; form.text.focus(); });
    if (form) form.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var r = await api('/api/portal/items/' + encodeURIComponent(id) + '/changes', { method: 'POST', body: { text: form.text.value } });
        state.data.project = r.project; closeSheet(); renderDashboard(); toast('Request sent. We are on it.');
      } catch (err) { $('#ptSheetNote').textContent = err.message; }
    });
  }
  function openSheet(html) {
    $('#ptSheetBody').onclick = null;
    $('#ptSheetBody').innerHTML = html;
    $('#ptSheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('#ptSheet').hidden = true; document.body.style.overflow = ''; }
  $('#ptSheet').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  // ---------- messages ----------
  function renderChat(panel) {
    panel.innerHTML = '<div class="pt-card pt-chat"><div class="pt-chat__list" id="ptList"></div>' +
      '<form class="pt-compose" id="ptCompose"></form></div>';
    drawMessages(true);
    drawComposer();
    markSeen();
  }
  function drawMessages(scroll) {
    var list = $('#ptList'); if (!list) return;
    var msgs = state.data.messages || [];
    if (!msgs.length) {
      list.innerHTML = '<div class="pt-chat__empty">Say hello, share an idea or drop a voice note. Our team replies here and by email.</div>';
      return;
    }
    var h = '', lastDay = '';
    msgs.forEach(function (m) {
      var day = fmtDay(m.at);
      if (day !== lastDay) { h += '<div class="pt-day">' + esc(day) + '</div>'; lastDay = day; }
      if (m.from === 'system') {
        var sys = m.kind === 'continue' ? 'You told us you would like to keep working together. We will reply here soon.' : m.kind === 'confirmed' ? 'You confirmed you received everything. Project complete.' : m.text;
        h += '<div class="pt-sys">' + esc(sys) + '</div>';
        return;
      }
      var me = m.from === 'client';
      h += '<div class="pt-msg ' + (me ? 'pt-msg--me' : 'pt-msg--them') + '">' +
        (m.voiceUrl ? '<div class="pt-msg__b"><audio controls preload="metadata" src="' + esc(m.voiceUrl) + '"></audio></div>' : '') +
        (m.text ? '<div class="pt-msg__b">' + esc(m.text) + '</div>' : '') +
        '<span class="pt-msg__meta">' + (me ? 'You' : 'First Digitals') + ' · ' + fmtTime(m.at) + '</span></div>';
    });
    var nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    list.innerHTML = h;
    if (scroll || nearBottom) list.scrollTop = list.scrollHeight;
  }
  function drawComposer() {
    var f = $('#ptCompose'); if (!f) return;
    var r = state.rec;
    if (r && r.recording) {
      f.innerHTML = '<button class="pt-ib" type="button" id="ptRecCancel" aria-label="Discard">' + IC.trash + '</button>' +
        '<div class="pt-recbar"><i></i><span id="ptRecTime">0:00</span><span class="pt-muted" style="font-weight:500">Recording</span></div>' +
        '<button class="pt-ib pt-ib--rec" type="button" id="ptRecStop" aria-label="Stop">' + IC.stop + '</button>';
      $('#ptRecCancel').onclick = function () { stopRec(true); };
      $('#ptRecStop').onclick = function () { stopRec(false); };
      return;
    }
    if (r && r.blob) {
      f.innerHTML = '<button class="pt-ib" type="button" id="ptRecCancel" aria-label="Discard">' + IC.trash + '</button>' +
        '<div class="pt-recbar" style="background:var(--panel2);border-color:var(--line)"><audio controls src="' + r.url + '"></audio></div>' +
        '<button class="pt-ib pt-ib--accent" type="submit" id="ptSend" aria-label="Send voice note">' + IC.send + '</button>';
      $('#ptRecCancel').onclick = function () { discardRec(); };
      f.onsubmit = function (e) { e.preventDefault(); sendVoice(); };
      return;
    }
    f.innerHTML = '<textarea name="text" rows="1" placeholder="Write a message"></textarea>' +
      '<button class="pt-ib" type="button" id="ptMic" aria-label="Record a voice note">' + IC.mic + '</button>' +
      '<button class="pt-ib pt-ib--accent" type="submit" aria-label="Send">' + IC.send + '</button>';
    var ta = f.querySelector('textarea');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 641px)').matches) { e.preventDefault(); f.requestSubmit(); } });
    $('#ptMic').onclick = startRec;
    f.onsubmit = async function (e) {
      e.preventDefault();
      var text = ta.value.trim(); if (!text) return;
      ta.disabled = true;
      try {
        var res = await api('/api/portal/messages', { method: 'POST', body: { text: text } });
        state.data.messages.push(res.message);
        ta.value = ''; ta.style.height = 'auto';
        drawMessages(true);
      } catch (err) { toast(err.message); }
      ta.disabled = false; ta.focus();
    };
  }
  async function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Voice notes are not supported in this browser.'); return; }
    if (state.data.uploads === 'none') { toast('Voice notes are not switched on yet.'); return; }
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      var mime = types.filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0] || '';
      var mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      var r = state.rec = { recording: true, chunks: [], stream: stream, mr: mr, start: Date.now(), mime: mr.mimeType || mime || 'audio/webm' };
      mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        clearInterval(r.timer);
        if (r.cancelled) { state.rec = null; drawComposer(); return; }
        r.recording = false;
        r.blob = new Blob(r.chunks, { type: r.mime.split(';')[0] });
        r.url = URL.createObjectURL(r.blob);
        drawComposer();
      };
      mr.start(250);
      r.timer = setInterval(function () {
        var s = Math.floor((Date.now() - r.start) / 1000);
        r.sec = s;
        var el = $('#ptRecTime'); if (el) el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        if (s >= 180) stopRec(false);
      }, 250);
      drawComposer();
    } catch (err) { toast('Please allow microphone access to record a voice note.'); }
  }
  function stopRec(cancel) { var r = state.rec; if (!r || !r.mr) return; r.cancelled = !!cancel; if (r.mr.state !== 'inactive') r.mr.stop(); }
  function discardRec() { if (state.rec && state.rec.url) URL.revokeObjectURL(state.rec.url); state.rec = null; drawComposer(); }
  async function sendVoice() {
    var r = state.rec; if (!r || !r.blob) return;
    var btn = $('#ptSend'); if (btn) btn.disabled = true;
    try {
      var ext = /mp4/.test(r.mime) ? 'm4a' : /ogg/.test(r.mime) ? 'ogg' : 'webm';
      var url = await uploadFile(r.blob, 'voice-note.' + ext, 'audio');
      var res = await api('/api/portal/messages', { method: 'POST', body: { voiceUrl: url, voiceSec: r.sec || 0 } });
      state.data.messages.push(res.message);
      discardRec();
      drawMessages(true);
      toast('Voice note sent');
    } catch (err) { toast(err.message); if (btn) btn.disabled = false; }
  }
  async function markSeen() {
    if (!unreadCount()) return;
    try {
      await api('/api/portal/messages/seen', { method: 'POST' });
      state.data.messages.forEach(function (m) { if (m.from === 'admin') m.seenByClient = true; });
      var dot = main.querySelector('.pt-tab[data-tab="messages"] .pt-tab__dot'); if (dot) dot.remove();
    } catch (_) {}
  }

  // ---------- reviews ----------
  function renderReviews(panel) {
    var p = state.data.project, weeks = p ? p.weeks : 0;
    var opts = '<option value="0">The whole project</option>';
    for (var w = 1; w <= weeks; w++) opts += '<option value="' + w + '">Week ' + w + '</option>';
    var list = (state.data.reviews || []).slice().reverse();
    panel.innerHTML = '<div class="pt-reviews">' +
      '<form class="pt-card pt-review-form" id="ptReview"><h3>How are we doing?</h3>' +
      '<p class="pt-muted" style="margin:0;font-size:14px">Your honest review helps us go above and beyond for you.</p>' +
      '<div class="pt-starpick" id="ptStars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-n="' + n + '" aria-label="' + n + ' star' + (n > 1 ? 's' : '') + '">' + STAR + '</button>'; }).join('') + '</div>' +
      '<select class="pt-select" name="week">' + opts + '</select>' +
      '<textarea class="pt-ta" name="text" placeholder="Tell us what you loved and what we can do better"></textarea>' +
      '<button class="pt-btn pt-btn--accent" type="submit">Send review</button><div class="pt-note" id="ptReviewNote"></div></form>' +
      '<div class="pt-card pt-review-list"><h3>Your reviews</h3>' +
      (list.length ? list.map(function (r) {
        return '<div class="pt-rv"><span class="pt-stars">' + new Array(r.stars + 1).join(STAR) + '</span> <small>' + (r.week ? 'Week ' + r.week : 'Whole project') + ' · ' + fmtDate(d(r.at)) + '</small>' + (r.text ? '<p>' + esc(r.text) + '</p>' : '') + '</div>';
      }).join('') : '<p class="pt-muted" style="margin:0;font-size:14px">No reviews yet.</p>') + '</div></div>';
    var stars = 0, picker = $('#ptStars');
    picker.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      stars = Number(b.getAttribute('data-n'));
      picker.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', Number(x.getAttribute('data-n')) <= stars); });
    });
    $('#ptReview').addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptReviewNote');
      if (!stars) { note.textContent = 'Please pick a star rating.'; return; }
      try {
        var r = await api('/api/portal/reviews', { method: 'POST', body: { stars: stars, week: this.week.value, text: this.text.value } });
        state.data.reviews.push(r.review);
        renderReviews(panel); toast('Thank you for your review!');
      } catch (err) { note.textContent = err.message; }
    });
  }

  // ============================================================
  // THE FINISH LINE
  // ============================================================
  async function confirmFinal() {
    var b = $('#ptConfirm'); if (b) b.disabled = true;
    try {
      var r = await api('/api/portal/project/confirm', { method: 'POST' });
      state.data.project = r.project; state.data.report = r.report;
      var fresh = await api('/api/portal/dashboard').catch(function () { return null; });
      if (fresh) state.data.messages = fresh.messages;
      renderDashboard();
      showVictory(true);
    } catch (err) { toast(err.message); if (b) b.disabled = false; }
  }
  function chime() {
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      var ctx = new A(), t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + i * 0.12);
        g.gain.linearRampToValueAtTime(0.07, t + i * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + (i === 3 ? 1.4 : 0.5));
        o.connect(g); g.connect(ctx.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 1.5);
      });
      setTimeout(function () { ctx.close(); }, 2500);
    } catch (_) {}
  }
  function confetti(canvas, golden) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var ctx = canvas.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
    size(); window.addEventListener('resize', size);
    var cols = golden ? ['#fff2b0', '#ffd84a', '#ffbf00', '#f2a900', '#ffffff', '#ff2d1e'] : ['#ff2d1e', '#c81e1e', '#ff8a7a', '#ffffff', '#ffd84a'];
    var parts = [], W = function () { return canvas.width; }, H = function () { return canvas.height; };
    function burst(x, n) {
      for (var i = 0; i < n; i++) parts.push({ x: x * W(), y: H() * 0.62, vx: (Math.random() - 0.5) * 16 * dpr, vy: (-Math.random() * 17 - 7) * dpr, r: (Math.random() * 5 + 4) * dpr, c: cols[i % cols.length], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.35, life: 0, shape: Math.random() < 0.3 ? 1 : 0 });
    }
    burst(0.2, 90); burst(0.8, 90);
    setTimeout(function () { burst(0.5, 120); }, 450);
    var start = performance.now();
    (function frame(now) {
      ctx.clearRect(0, 0, W(), H());
      parts.forEach(function (p) {
        p.vy += 0.38 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life++;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - p.life / 190);
        if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.r * 0.55, 0, 6.3); ctx.fill(); } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore();
      });
      if (now - start < 4200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W(), H());
    })(start);
  }
  function showVictory(first) {
    var p = state.data.project, c = state.data.client, r = state.data.report || {};
    if (!p) return;
    var golden = p.kind === 'golden';
    var bt = (r.byType || {});
    var chips = [];
    if (bt.video && bt.video.total) chips.push('<span><b>' + bt.video.approved + '</b> ' + (bt.video.approved === 1 ? 'video' : 'videos') + '</span>');
    if (bt.design && bt.design.total) chips.push('<span><b>' + bt.design.approved + '</b> ' + (bt.design.approved === 1 ? 'design' : 'designs') + '</span>');
    if (bt.other && bt.other.total) chips.push('<span><b>' + bt.other.approved + '</b> more</span>');
    if (r.firstTime) chips.push('<span><b>' + r.firstTime + '</b> approved first time</span>');
    if (r.daysTaken) chips.push('<span><b>' + r.daysTaken + '</b> days</span>');
    var el = document.createElement('div');
    el.className = 'pt-win' + (c.golden ? ' pt-win--gold' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ptWinTitle');
    el.innerHTML = '<canvas class="pt-win__fx"></canvas><div class="pt-win__card">' +
      '<div class="pt-win__medal">' + IC.trophy + '</div>' +
      '<p class="pt-win__kicker">' + (c.golden ? 'Golden Client' : 'Project complete') + '</p>' +
      '<h2 id="ptWinTitle">' + (golden ? 'We finished the ' + esc(p.days) + ' day sprint!' : 'We finished your project!') + '</h2>' +
      '<p class="pt-win__text">' + esc(c.firstName || c.name) + ', every delivery is done and approved. Thank you for building this with us.</p>' +
      (chips.length ? '<div class="pt-win__chips">' + chips.join('') + '</div>' : '') +
      '<button class="pt-btn pt-btn--accent pt-win__go" type="button">Continue</button></div>';
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { el.classList.add('is-in'); });
    confetti(el.querySelector('canvas'), !!c.golden);
    chime();
    var go = el.querySelector('.pt-win__go'); go.focus();
    go.addEventListener('click', function () {
      el.classList.remove('is-in');
      setTimeout(function () { el.remove(); document.body.style.overflow = ''; if (state.data.project.continueAnswer !== 'yes') openContinue(); }, 260);
    });
    void first;
  }
  function openContinue() {
    sessionStorage.setItem('fdAsked', '1');
    openSheet('<div class="pt-cont"><div class="pt-cont__ic">' + IC.spark + '</div>' +
      '<h2 id="ptSheetTitle">Would you like to keep working with us?</h2>' +
      '<p class="pt-muted" style="margin:0 0 14px">We loved building this with you and we would be glad to keep going.</p>' +
      '<div class="pt-cont__note">Before we plan what comes next, we will review your initial quote together so we can put together something even better for you.</div>' +
      '<div class="pt-row" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="pt-btn pt-btn--accent" type="button" id="ptContYes" style="flex:1">Yes, let\'s talk</button>' +
      '<button class="pt-btn pt-btn--ghost" type="button" id="ptContLater" style="flex:1">Maybe later</button></div><div class="pt-note" id="ptSheetNote"></div></div>');
    $('#ptContYes').addEventListener('click', async function () {
      this.disabled = true;
      try {
        var r = await api('/api/portal/project/continue', { method: 'POST', body: { answer: 'yes' } });
        state.data.project.continueAnswer = 'yes';
        if (r.message) state.data.messages.push(r.message);
        closeSheet();
        state.tab = 'messages'; history.replaceState(null, '', '#messages');
        renderDashboard();
        var ta = $('#ptCompose textarea'); if (ta) ta.focus();
        toast('Wonderful! We will reply here soon.');
      } catch (err) { $('#ptSheetNote').textContent = err.message; this.disabled = false; }
    });
    $('#ptContLater').addEventListener('click', async function () {
      closeSheet();
      if (state.data.project.continueAnswer !== 'later') {
        state.data.project.continueAnswer = 'later';
        api('/api/portal/project/continue', { method: 'POST', body: { answer: 'later' } }).catch(function () {});
      }
    });
  }

  // ============================================================
  // REPORT (collected automatically from the work)
  // ============================================================
  function hoursText(h) {
    if (h == null) return 'Not yet';
    if (h < 1) return 'Under an hour';
    if (h < 24) return 'About ' + Math.round(h) + (Math.round(h) === 1 ? ' hour' : ' hours');
    var dd = Math.round(h / 24 * 10) / 10; return 'About ' + dd + (dd === 1 ? ' day' : ' days');
  }
  function bar(n, total) { var pc = total ? Math.round(n / total * 100) : 0; return '<span class="pt-bar"><i style="width:' + pc + '%"></i></span>'; }
  function renderReport(panel) {
    var c = state.data.client;
    var past = state.data.pastProjects || [];
    var cur = state.data.project, r = state.data.report;
    var viewing = state.reportOf ? past.filter(function (x) { return x.id === state.reportOf; })[0] : null;
    var proj = viewing || cur; if (viewing) r = viewing.report;
    if (!proj || !r) { panel.innerHTML = '<div class="pt-card" style="padding:24px"><p class="pt-muted" style="margin:0">Your report will build itself as the work comes in.</p></div>'; return; }
    var done = !!(viewing ? viewing.confirmedAt : proj.confirmedAt);
    var st = proj.stats || {};
    var range = r.startDate ? fmtDate(addDays(r.startDate, 0)) + ' to ' + fmtDate(r.confirmedAt ? d(r.confirmedAt) : addDays(r.plannedEnd, 0)) : '';
    var firstPct = r.approved ? Math.round(r.firstTime / r.approved * 100) : 0;
    var h = '<div class="pt-report" id="ptReport">' +
      '<div class="pt-print-head"><img src="/assets/logo.png?v=33" alt="First Digitals" /><span>Project report</span></div>' +
      '<div class="pt-card pt-rep__head"><div><p class="pt-rep__kicker">' + (done ? 'Project report' : 'Project report so far') + '</p>' +
      '<h2>' + esc(proj.title) + '</h2><p class="pt-muted" style="margin:4px 0 0">' + esc(c.name) + (range ? ' · ' + esc(range) : '') + '</p></div>' +
      '<div class="pt-rep__acts">' + (viewing ? '<button class="pt-btn pt-btn--ghost" type="button" data-rep="current">Back to current project</button>' : '') +
      '<button class="pt-btn pt-btn--accent" type="button" data-rep="print">' + IC.print + ' Save as PDF</button></div></div>' +
      '<div class="pt-kpis">' +
      kpi('Delivered', r.delivered + ' <em>of ' + r.total + '</em>') +
      kpi('Approved', r.approved + ' <em>of ' + r.total + '</em>') +
      kpi('Approved first time', r.firstTime + (r.approved ? ' <em>' + firstPct + '%</em>' : '')) +
      kpi('Revision rounds', r.revisions) +
      kpi('Average time to approve', hoursText(r.avgApprovalHours), true) +
      kpi(done ? 'Days taken' : 'Day', done ? (r.daysTaken || '') : (st.day + ' <em>of ' + st.days + '</em>')) +
      '</div>';
    // by type
    var bt = r.byType || {}, rows = '';
    [['video', 'Videos'], ['design', 'Designs'], ['other', 'Other']].forEach(function (t) {
      var x = bt[t[0]]; if (!x || !x.total) return;
      rows += '<div class="pt-rrow"><span class="pt-rrow__l">' + t[1] + '</span>' + bar(x.approved, x.total) + '<span class="pt-rrow__v">' + x.approved + ' of ' + x.total + ' approved</span></div>';
    });
    h += '<div class="pt-rep__grid"><div class="pt-card pt-rep__sec"><h3>What we made</h3>' + rows + '</div>';
    h += '<div class="pt-card pt-rep__sec"><h3>Talking together</h3>' +
      '<div class="pt-rstat"><span>Messages</span><b>' + r.conversation.messages + '</b></div>' +
      '<div class="pt-rstat"><span>Voice notes</span><b>' + r.conversation.voiceNotes + '</b></div>' +
      '<div class="pt-rstat"><span>Your reviews</span><b>' + (r.reviews.count ? r.reviews.count + ' · ' + r.reviews.average + ' <span class="pt-stars pt-stars--sm">' + STAR + '</span>' : 'None yet') + '</b></div>' +
      '<div class="pt-rstat"><span>Items you asked to change</span><b>' + r.itemsRevised + '</b></div></div></div>';
    // weeks
    h += '<div class="pt-card pt-rep__sec"><h3>Week by week</h3>' + (r.weeks || []).map(function (w) {
      return '<div class="pt-rweek"><div class="pt-rweek__t"><strong>Week ' + w.week + '</strong>' + (w.from ? '<span>' + fmtDate(addDays(w.from, 0)) + ' to ' + fmtDate(addDays(w.to, 0)) + '</span>' : '') + '</div>' +
        bar(w.approved, w.total) +
        '<div class="pt-rweek__v">' + w.delivered + ' of ' + w.total + ' delivered · ' + w.approved + ' approved' + (w.revisions ? ' · ' + w.revisions + (w.revisions === 1 ? ' revision' : ' revisions') : '') + (w.lastDeliveredAt ? ' · last delivery ' + fmtDate(d(w.lastDeliveredAt)) : '') + '</div></div>';
    }).join('') + '</div>';
    // library
    var lib = r.library || [];
    h += '<div class="pt-card pt-rep__sec"><h3>Your files</h3>' + (lib.length ? [['video', 'Videos'], ['design', 'Designs'], ['other', 'Other']].map(function (t) {
      var l = lib.filter(function (x) { return x.type === t[0]; }); if (!l.length) return '';
      return '<p class="pt-rlib__h">' + t[1] + '</p><div class="pt-rlib">' + l.map(function (x) {
        return '<a class="pt-rfile" href="' + esc(x.link) + '" target="_blank" rel="noopener"><span class="pt-rfile__ic">' + (IC[x.type] || IC.other) + '</span><span class="pt-rfile__t">' + esc(x.title) + '<small>Week ' + x.week + ' · ' + esc(STATUS_LABEL[x.status] || '') + '</small></span><span class="pt-rfile__url">' + esc(x.link) + '</span></a>';
      }).join('') + '</div>';
    }).join('') : '<p class="pt-muted" style="margin:0">Links to your files will collect here as we deliver them.</p>') + '</div>';
    // past projects
    var others = past.filter(function (x) { return !viewing || x.id !== viewing.id; });
    if (others.length || viewing) {
      h += '<div class="pt-card pt-rep__sec pt-noprint"><h3>Your projects</h3>' +
        (viewing && cur ? '<button class="pt-rpast" type="button" data-rep="current"><strong>' + esc(cur.title) + '</strong><span>Current project</span></button>' : '') +
        others.map(function (x) { return '<button class="pt-rpast" type="button" data-rep="' + esc(x.id) + '"><strong>' + esc(x.title) + '</strong><span>' + (x.confirmedAt ? 'Finished ' + fmtDate(d(x.confirmedAt)) : 'Earlier project') + '</span></button>'; }).join('') + '</div>';
    }
    h += '<p class="pt-rep__foot">Collected automatically from your project on ' + d(r.generatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + '.</p>' +
      '<div class="pt-noprint" style="text-align:center;margin:6px 0 10px"><a class="pt-btn pt-btn--ghost" href="/my-project/request">Start a new project</a></div></div>';
    panel.innerHTML = h;
    panel.querySelectorAll('[data-rep]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-rep');
        if (v === 'print') { document.title = (proj.title || 'Project') + ' report · First Digitals'; window.print(); document.title = 'My project | First Digitals'; return; }
        state.reportOf = v === 'current' ? null : v; renderReport(panel); window.scrollTo({ top: panel.offsetTop - 80, behavior: 'smooth' });
      });
    });
  }
  function kpi(label, val, small) { return '<div class="pt-card pt-kpi"><small>' + label + '</small><strong' + (small ? ' class="is-text"' : '') + '>' + val + '</strong></div>'; }

  // ---------- live updates ----------
  function startPolling() {
    clearInterval(state.poll);
    state.poll = setInterval(async function () {
      if (document.hidden || (state.rec && (state.rec.recording || state.rec.blob))) return;
      try {
        var fresh = await api('/api/portal/dashboard');
        var changedMsgs = fresh.messages.length !== state.data.messages.length;
        var changedProject = JSON.stringify(fresh.project) !== JSON.stringify(state.data.project);
        state.data.messages = fresh.messages;
        if (fresh.avatars) state.data.avatars = fresh.avatars;
        state.data.reviews = fresh.reviews;
        state.data.client = fresh.client;
        state.data.report = fresh.report; state.data.pastProjects = fresh.pastProjects;
        if (changedProject) { state.data.project = fresh.project; if (state.tab === 'roadmap' && $('#ptSheet').hidden) renderDashboard(); }
        if (changedMsgs) {
          if (state.tab === 'messages') { drawMessages(false); markSeen(); }
          else if (!changedProject) {
            var n = unreadCount(), b = main.querySelector('.pt-tab[data-tab="messages"]');
            if (b) { var dot = b.querySelector('.pt-tab__dot'); if (n) { if (!dot) { dot = document.createElement('span'); dot.className = 'pt-tab__dot'; b.appendChild(dot); } dot.textContent = n; } else if (dot) dot.remove(); }
          }
        }
      } catch (err) { if (err.status === 401) { clearInterval(state.poll); renderLogin('Your session ended. Please log in again.'); } }
    }, 15000);
  }

  // ============================================================
  // BOOT
  // ============================================================
  async function boot() {
    try {
      state.data = await api('/api/portal/dashboard');
      var h = (location.hash || '').replace('#', '');
      if (TABS.indexOf(h) >= 0) state.tab = h;
      renderDashboard();
      startPolling();
      // finished but never answered: ask once per visit
      var pj = state.data.project;
      if (pj && pj.confirmedAt && !pj.continueAnswer && !sessionStorage.getItem('fdAsked')) setTimeout(openContinue, 900);
    } catch (err) {
      if (err.status === 401) renderLogin();
      else main.innerHTML = '<div class="pt-card" style="padding:24px;margin-top:40px"><p style="margin:0">Could not load your project. Please refresh the page.</p></div>';
    }
  }
  async function start() {
    var params = new URLSearchParams(location.search);
    var t = params.get('t');
    if (t) {
      history.replaceState(null, '', location.pathname + location.hash);
      try { await api('/api/portal/magic', { method: 'POST', body: { token: t } }); }
      catch (err) { return renderLogin(err.message); }
    }
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (state.data && TABS.indexOf(h) >= 0 && h !== state.tab) setTab(h);
    });
    boot();
  }
  start();
})();
