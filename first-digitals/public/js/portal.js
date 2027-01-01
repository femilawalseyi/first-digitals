// First Digitals client space: login, roadmap tracker, approvals, messages with voice notes, reviews.
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var main = $('#ptMain');
  var topRight = $('#ptTopRight');
  var state = { data: null, tab: 'roadmap', poll: null, rec: null, reportOf: null, about: '' };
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
    data: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    chat: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/></svg>',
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
  var TYPE_LABEL = { video: 'Video', design: 'Design', data: 'Data Analytics', other: 'Deliverable' };
  var STATUS_LABEL = { planned: 'Planned', working: 'In progress', delivered: 'Ready for you', changes: 'Changes asked', approved: 'Approved' };

  // ============================================================
  // LOGIN
  // ============================================================
  var LOCK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10.5" rx="2.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
  var EYE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function pwField(name, ph, auto) {
    return '<div class="pt-pw"><input class="pt-input" type="password" name="' + name + '" placeholder="' + ph + '" autocomplete="' + auto + '" />' +
      '<button class="pt-pw__eye" type="button" data-eye aria-label="Show password">' + EYE + '</button></div>';
  }
  function bindEyes(root) {
    root.querySelectorAll('[data-eye]').forEach(function (b) {
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); });
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        var i = b.parentNode.querySelector('input'); var show = i.type === 'password';
        i.type = show ? 'text' : 'password'; b.classList.toggle('is-on', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
    });
  }
  // ---------- installable app bits (fd-app.js) ----------
  function appNotice() { return window.FDApp && FDApp.isApp ? '<div style="margin-top:16px">' + FDApp.noticeHtml() + '</div>' : ''; }
  function renderLogin(msg) {
    document.body.classList.remove('is-golden');
    topRight.innerHTML = '<a class="pt-btn pt-btn--ghost" href="/" data-site-link style="padding:9px 14px;font-size:13.5px">Back to website</a>';
    main.innerHTML =
      '<section class="pt-login"><div class="pt-card pt-login__card">' +
      '<div class="pt-login__icon" id="ptLoginIcon">' + LOCK + '</div>' +
      '<h1>Your project space</h1>' +
      '<p id="ptLoginLead"></p>' +
      '<form id="ptLinkForm"><input class="pt-input" type="email" name="email" placeholder="Your email" autocomplete="email" required />' +
      '<div id="ptPwWrap">' + pwField('password', 'Password', 'current-password') + '</div>' +
      '<div id="ptCodeWrap" hidden><input class="pt-input" type="text" name="code" placeholder="Access code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" /></div>' +
      '<button class="pt-btn pt-btn--accent" type="submit" id="ptLoginBtn">Log in</button>' +
      '<div class="pt-note" id="ptLoginNote">' + esc(msg || '') + '</div></form>' +
      '<div class="pt-login__alts"><button class="pt-login__switch" type="button" data-mode="link"></button><button class="pt-login__switch" type="button" data-mode="code"></button></div>' +
      '<div class="pt-login__reg"><span>New here?</span><button class="pt-btn pt-btn--ghost" type="button" id="ptToReg">Create an account</button></div>' +
      appNotice() +
      '</div></section>';
    var form = $('#ptLinkForm'), mode = 'password';
    var LEAD = {
      password: 'Track your project, approve work and talk to our team. Log in with your email and password.',
      link: 'Enter the email you used with us and we will send you a login link. Use this if you have no password yet or forgot it.',
      code: 'Log in with your email and the access code we gave you.'
    };
    var ALT = { password: 'Log in with my password', link: 'No password yet, or forgot it? Email me a login link', code: 'I have an access code' };
    function setMode(m) {
      mode = m;
      $('#ptPwWrap').hidden = m !== 'password';
      $('#ptCodeWrap').hidden = m !== 'code';
      $('#ptLoginBtn').textContent = m === 'link' ? 'Email me a login link' : 'Log in';
      $('#ptLoginIcon').innerHTML = m === 'link' ? IC.mail : LOCK;
      $('#ptLoginLead').textContent = LEAD[m];
      var others = ['password', 'link', 'code'].filter(function (x) { return x !== m; });
      main.querySelectorAll('.pt-login__alts [data-mode]').forEach(function (b, i) { b.setAttribute('data-mode', others[i]); b.textContent = ALT[others[i]]; });
      if (msg) msg = ''; else $('#ptLoginNote').textContent = '';
    }
    main.querySelectorAll('.pt-login__alts [data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        setMode(b.getAttribute('data-mode'));
        var f = mode === 'password' ? form.password : mode === 'code' ? form.code : form.email;
        if (form.email.value && f) f.focus(); else form.email.focus();
      });
    });
    bindEyes(main);
    $('#ptToReg').addEventListener('click', function () { renderRegister(form.email.value); });
    setMode(/[?&]t=/.test(location.search) && msg ? 'link' : 'password');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptLoginNote'), btn = $('#ptLoginBtn');
      note.className = 'pt-note'; note.textContent = '';
      btn.disabled = true;
      try {
        if (mode === 'password') {
          if (!form.password.value) throw new Error('Please enter your password.');
          await api('/api/portal/login', { method: 'POST', body: { email: form.email.value, password: form.password.value } });
          await boot();
        } else if (mode === 'code') {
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

  // ---------- register: make an account (empty space until we start a project) ----------
  var USER_PLUS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.5" cy="8" r="3.8"/><path d="M2.8 20.5c.7-3.6 3.4-5.6 6.7-5.6s6 2 6.7 5.6M19 8v6M16 11h6"/></svg>';
  function renderRegister(email) {
    document.body.classList.remove('is-golden');
    topRight.innerHTML = '<a class="pt-btn pt-btn--ghost" href="/" data-site-link style="padding:9px 14px;font-size:13.5px">Back to website</a>';
    main.innerHTML =
      '<section class="pt-login"><div class="pt-card pt-login__card">' +
      '<div class="pt-login__icon">' + USER_PLUS + '</div>' +
      '<h1>Create your account</h1>' +
      '<p>Get your own space to talk to our team, send voice notes and request a project. Your roadmap shows here once we start working together.</p>' +
      '<form id="ptRegForm" novalidate>' +
      '<input class="pt-input" type="text" name="name" placeholder="Full name" autocomplete="name" required />' +
      '<input class="pt-input" type="email" name="email" placeholder="Email" autocomplete="email" required />' +
      '<input class="pt-input" type="tel" name="whatsapp" placeholder="WhatsApp number (optional)" autocomplete="tel" />' +
      pwField('password', 'Create a password (8 or more characters)', 'new-password') +
      '<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0" />' +
      '<button class="pt-btn pt-btn--accent" type="submit" id="ptRegBtn">Create my account</button>' +
      '<div class="pt-note" id="ptRegNote"></div></form>' +
      '<div class="pt-login__reg"><span>Already have an account?</span><button class="pt-btn pt-btn--ghost" type="button" id="ptToLogin">Log in</button></div>' +
      '</div></section>';
    var f = $('#ptRegForm');
    if (email) f.email.value = email;
    bindEyes(main);
    $('#ptToLogin').addEventListener('click', function () { renderLogin(); var e = $('#ptLinkForm'); if (e && f.email.value) e.email.value = f.email.value; });
    setTimeout(function () { (f.name.value ? f.password : f.name).focus(); }, 60);
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptRegNote'), btn = $('#ptRegBtn');
      note.className = 'pt-note'; note.textContent = '';
      if (f.name.value.trim().length < 2) { note.textContent = 'Please add your full name.'; f.name.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { note.textContent = 'Please add a valid email.'; f.email.focus(); return; }
      if (f.password.value.length < 8) { note.textContent = 'Use at least 8 characters for your password.'; f.password.focus(); return; }
      btn.disabled = true; btn.textContent = 'Creating your account…';
      try {
        var reg = await api('/api/portal/register', { method: 'POST', body: { name: f.name.value, email: f.email.value, whatsapp: f.whatsapp.value, password: f.password.value, website: f.website.value } });
        if (reg && reg.client && reg.client.id) sessionStorage.setItem('fdNew:' + reg.client.id, '1');
        if (location.hash === '#register') history.replaceState(null, '', location.pathname);
        await boot();
        toast('Welcome to First Digitals');
      } catch (err) { note.textContent = err.message; btn.disabled = false; btn.textContent = 'Create my account'; }
    });
  }

  // ---------- password: add or change ----------
  function openPassword() {
    var c = state.data.client, needCurrent = c.hasPassword && !c.pwResetOk;
    var h = '<h2 id="ptSheetTitle">' + (c.hasPassword ? 'Change your password' : 'Add a password') + '</h2>' +
      '<p class="pt-muted" style="margin:0 0 16px">' + (c.hasPassword
        ? 'You will stay logged in here. Other phones and computers will need the new password.'
        : 'With a password you can log in on any phone or computer with your email, no login link needed.') + '</p>' +
      '<form id="ptPwForm" class="pt-pwform">' +
      (needCurrent ? '<label>' + (c.pwTemp ? 'Password from your email' : 'Current password') + pwField('current', c.pwTemp ? 'The password we emailed you' : 'Current password', 'current-password') + '</label>' : '') +
      '<label>' + (c.hasPassword ? 'New password' : 'Password') + pwField('password', 'At least 8 characters', 'new-password') + '</label>' +
      '<label>Type it again' + pwField('again', 'Same password again', 'new-password') + '</label>' +
      '<button class="pt-btn pt-btn--accent" type="submit" style="width:100%;margin-top:4px">' + (c.hasPassword ? 'Save new password' : 'Save password') + '</button>' +
      '<div class="pt-note" id="ptSheetNote"></div>' +
      (needCurrent ? '<p class="pt-muted" style="margin:10px 0 0;font-size:12.5px">Forgot your current password? Log out, choose "Email me a login link", and you can set a new one right after.</p>' : '') +
      '</form>';
    openSheet(h);
    var f = $('#ptPwForm'); bindEyes(f);
    setTimeout(function () { var first = f.querySelector('input'); if (first) first.focus(); }, 60);
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptSheetNote'); note.textContent = '';
      if (f.password.value.length < 8) { note.textContent = 'Use at least 8 characters.'; return; }
      if (f.password.value !== f.again.value) { note.textContent = 'The two passwords do not match.'; return; }
      var btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
      try {
        var r = await api('/api/portal/password', { method: 'POST', body: { current: f.current ? f.current.value : '', password: f.password.value } });
        var had = c.hasPassword;
        setClient(r.client); closeSheet(); toast(had ? 'Password changed' : 'Password saved');
        var pb = $('#ptPwBanner'); if (pb) pb.remove();
      } catch (err) { note.textContent = err.message; }
      btn.disabled = false;
    });
  }

  // ============================================================
  // TOP BAR
  // ============================================================
  function renderTop(c) {
    if (window.FDLook && c) FDLook.fromAccount(c.look);
    topRight.innerHTML =
      '<button class="pt-bell" type="button" id="ptBell" aria-label="Notifications">' + BELL + '<span class="pt-bell__n" id="ptBellN" hidden></span></button>' +
      '<button class="pt-me' + (c.avatar ? '' : ' pt-me--nopic') + '" type="button" id="ptMe" aria-haspopup="true" aria-expanded="false">' +
      '<span class="pt-me__av">' + avatarHtml(c) + (c.avatar ? '' : '<span class="pt-me__cam" aria-hidden="true">' + CAM + '</span>') + '</span>' +
      '<span class="pt-me__name">' + esc(c.name) + '</span></button>' +
      '<div class="pt-menu" id="ptMenu" hidden>' +
      '<button type="button" data-act="picture">' + (c.avatar ? 'Change my picture' : 'Add a picture') + '</button>' +
      '<button type="button" data-act="password">' + (c.hasPassword ? 'Change password' : 'Add a password') + '</button>' +
      (window.FDLook ? '<button type="button" data-act="look">Appearance</button>' : '') +
      (window.FDApp ? '<button type="button" data-act="app">App and notifications</button>' : '') +
      '<a href="/my-project/request">Start a new project</a>' +
      '<a href="/" data-site-link>Back to website</a>' +
      '<button type="button" data-act="logout">Log out</button></div>';
    $('#ptBell').addEventListener('click', function (e) { e.stopPropagation(); openNotifs(); });
    var me = $('#ptMe'), menu = $('#ptMenu');
    me.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; me.setAttribute('aria-expanded', String(!menu.hidden)); });
    document.addEventListener('click', function () { menu.hidden = true; });
    menu.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'logout') { await api('/api/portal/logout', { method: 'POST' }).catch(function () {}); location.href = window.FDApp && FDApp.isApp ? '/my-project/' : '/'; }
      if (act === 'app') { menu.hidden = true; FDApp.openSettings(); }
      if (act === 'picture') { menu.hidden = true; openPicture(); }
      if (act === 'password') { menu.hidden = true; openPassword(); }
      if (act === 'look') { menu.hidden = true; if (window.FDLook) FDLook.open(); }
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
      '<div class="pt-id"><button class="pt-bigav" type="button" id="ptBigAv" aria-label="' + (c.avatar ? 'Change my picture' : 'Add a picture') + '">' +
        '<span class="pt-av pt-av--xl">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.name))) + '</span><span class="pt-bigav__cam" aria-hidden="true">' + CAM + '</span></button>' +
      '<div class="pt-id__t">' +
      (c.golden ? '<div class="pt-badge pt-badge--gold"><span class="pt-stars" aria-hidden="true">' + STAR + STAR + STAR + STAR + STAR + '</span><span class="pt-badge__t">Golden Client</span></div>'
        : (c.rating ? '<div class="pt-badge" aria-label="' + c.rating + ' star client"><span class="pt-stars" aria-hidden="true">' + new Array(c.rating + 1).join(STAR) + '</span></div>' : '')) +
      '<h1 class="pt-hello">' + (sessionStorage.getItem('fdNew:' + c.id) ? 'Welcome, ' : 'Welcome back, ') + esc(c.firstName || c.name) + '</h1>' +
      '<p class="pt-sub">' + (p ? esc(p.title) + (p.startDate ? ' started ' + fmtDate(addDays(p.startDate, 0)) : '') : 'Your space is ready. Your project shows here once we start working together.') + '</p>' +
      '</div></div>' +
      '<div id="ptNotifHero"></div>' +
      '<div class="pt-live" id="ptLive"></div>' +
      (p ? '<div class="pt-hero__meta">' + (p.confirmedAt
        ? '<span class="pt-pill pt-pill--win">' + IC.trophy + ' Complete</span><span class="pt-pill">Finished ' + fmtDate(d(p.confirmedAt)) + '</span>'
        : '<span class="pt-pill">Day <b>' + st.day + '</b> of ' + st.days + '</span>' +
          (st.delivered ? '<span class="pt-pill"><b>' + st.delivered + '</b> waiting for your approval</span>' : '') +
          (p.allApproved ? '<span class="pt-pill pt-pill--win">Ready to confirm</span>' : '')) + '</div>' : '') +
      '</div>' +
      (p ? '<div class="pt-card pt-hero__progress">' + ringHtml(st.percent) + '<div class="pt-tiles">' +
        tile('Videos', st.videos) + tile('Designs', st.designs) + (st.data && st.data.total ? tile('Data Analytics', st.data) : '') +
        '<div class="pt-tile"><small>Approved</small><strong>' + st.approved + ' <em>of ' + st.total + '</em></strong></div>' +
        (st.data && st.data.total ? '' : '<div class="pt-tile"><small>In progress</small><strong>' + (st.working + st.changes) + '</strong></div>') +
        '</div></div>' : '') +
      '</section>';
    var unread = unreadCount();
    var tabs = '<nav class="pt-tabs" role="tablist">' +
      tabBtn('roadmap', 'Roadmap') + tabBtn('messages', 'Messages', unread) + tabBtn('reviews', 'Reviews') + tabBtn('report', 'Report') + '</nav>';
    var banner = (p && p.confirmedAt && p.continueAnswer !== 'yes')
      ? '<div class="pt-card pt-next"><div><strong>Ready for what comes next?</strong><span>Tell us if you would like to keep working together.</span></div><button class="pt-btn pt-btn--accent" type="button" id="ptNextBtn">Let\'s keep going</button></div>' : '';
    var pwKey = 'fdPwLater:' + c.id;
    var pwLaterAt = 0; try { pwLaterAt = +(localStorage.getItem(pwKey) || 0); } catch (_) {}
    var pwSnoozed = !!sessionStorage.getItem(pwKey) || (Date.now() - pwLaterAt < 3 * 86400000);
    var pwBanner = ((!c.hasPassword || c.pwTemp) && !pwSnoozed)
      ? '<div class="pt-card pt-pwnote" id="ptPwBanner"><span class="pt-pwnote__ic">' + LOCK + '</span>' +
        (c.pwTemp
          ? '<div><strong>Make the password yours</strong><span>You are using the password we sent to your email. Change it to one you will remember.</span></div>'
          : '<div><strong>Add a password</strong><span>So you can log in on any phone or computer, without waiting for a login link.</span></div>') +
        '<div class="pt-pwnote__acts"><button class="pt-btn pt-btn--accent" type="button" id="ptPwAdd">' + (c.pwTemp ? 'Change password' : 'Add password') + '</button><button class="pt-btn pt-btn--ghost" type="button" id="ptPwLater">Later</button></div></div>' : '';
    main.innerHTML = hero + '<div id="ptCtBanner"></div>' + pwBanner + banner + tabs + '<section id="ptPanel"></section>';
    tabClass(state.tab);
    var nb = $('#ptNextBtn'); if (nb) nb.addEventListener('click', openContinue);
    var bav = $('#ptBigAv'); if (bav) bav.addEventListener('click', openPicture);
    var pa = $('#ptPwAdd'); if (pa) pa.addEventListener('click', openPassword);
    var pl = $('#ptPwLater'); if (pl) pl.addEventListener('click', function () { sessionStorage.setItem(pwKey, '1'); try { localStorage.setItem(pwKey, String(Date.now())); } catch (_) {} var pb = $('#ptPwBanner'); if (pb) pb.remove(); });
    main.querySelectorAll('.pt-tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    renderPanel();
    drawLive();
    drawNotifs();
    drawContractBanner();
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
  var TAB_IC = {
    roadmap: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>',
    messages: '<path d="M4 5.5h16v10.5H9.5L4 20z"/><path d="M8.5 10.5h7"/>',
    reviews: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
  };
  function tabBtn(id, label, dot) {
    return '<button class="pt-tab' + (state.tab === id ? ' is-on' : '') + '" type="button" role="tab" data-tab="' + id + '"><span class="pt-tab__ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (TAB_IC[id] || '') + '</svg></span><span class="pt-tab__l">' + label + '</span>' +
      (dot ? '<span class="pt-tab__dot">' + dot + '</span>' : '') + '</button>';
  }
  function tabClass(id) {
    ['roadmap', 'messages', 'reviews', 'report'].forEach(function (t) { document.body.classList.toggle('pt-on-' + t, t === id); });
    document.body.classList.add('pt-has-bar');
  }
  function setTab(id) {
    var was = state.tab;
    state.tab = id;
    history.replaceState(null, '', '#' + id);
    main.querySelectorAll('.pt-tab').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-tab') === id); });
    tabClass(id);
    renderPanel();
    // phones: each tab opens at its top, like pages in an app
    if (was !== id && window.matchMedia('(max-width: 640px)').matches) window.scrollTo(0, 0);
  }
  // Swipe left or right on the panel to move between Roadmap, Messages, Reviews and Report (touch screens).
  (function initTabSwipe() {
    var sx = 0, sy = 0, t0 = 0, lock = '', on = false, pnl = null;
    function blocked(t) {
      if (!t.closest || !t.closest('#ptPanel')) return true;
      if (document.body.style.overflow === 'hidden') return true;
      if (document.querySelector('#ptSheet:not([hidden]), #ptBuilder:not([hidden]), .pt-sheet.is-open')) return true;
      if (t.closest('input, textarea, select, audio, video, iframe, canvas, [contenteditable="true"], [data-noswipe]')) return true;
      for (var el = t; el && el.id !== 'ptPanel'; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 4) { var ox = getComputedStyle(el).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
      }
      return false;
    }
    document.addEventListener('touchstart', function (e) {
      on = false; if (e.touches.length !== 1 || blocked(e.target)) return;
      on = true; lock = ''; sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now(); pnl = $('#ptPanel');
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!on) return;
      var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (!lock) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) lock = 'h'; else if (Math.abs(dy) > 10) { on = false; return; } }
      if (lock === 'h' && pnl) {
        var i = TABS.indexOf(state.tab), edge = (dx > 0 && i <= 0) || (dx < 0 && i >= TABS.length - 1);
        pnl.style.transition = 'none'; pnl.style.transform = 'translateX(' + (dx * (edge ? 0.12 : 0.35)) + 'px)';
      }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!on) return; on = false;
      var ch = e.changedTouches[0] || {}, dx = ch.clientX - sx, dy = ch.clientY - sy, dt = Date.now() - t0;
      if (pnl) { var pp = pnl; pp.style.transition = 'transform .22s ease'; pp.style.transform = ''; setTimeout(function () { pp.style.transition = ''; }, 240); }
      if (lock !== 'h') return;
      if (!(Math.abs(dx) > 70 || (Math.abs(dx) > 40 && dt < 250)) || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var i = TABS.indexOf(state.tab) + (dx < 0 ? 1 : -1);
      if (i < 0 || i >= TABS.length) return;
      setTab(TABS[i]);
      var nb = main.querySelector('.pt-tab.is-on'); if (nb && nb.scrollIntoView) nb.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      var np = $('#ptPanel'); if (np && np.animate) np.animate([{ opacity: 0, transform: 'translateX(' + (dx < 0 ? 28 : -28) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }, { passive: true });
    document.addEventListener('touchcancel', function () { on = false; if (pnl) pnl.style.transform = ''; }, { passive: true });
  })();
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
    var a = its.filter(function (i) { return i.type === 'data'; }).length;
    var o = its.length - v - g - a, parts = [];
    if (v) parts.push(v + (v === 1 ? ' video' : ' videos'));
    if (g) parts.push(g + (g === 1 ? ' design' : ' designs'));
    if (a) parts.push(a + ' data analytics');
    if (o) parts.push(o + (o === 1 ? ' other item' : ' other items'));
    return parts.join(' and ') || 'Nothing planned yet';
  }
  function addBar(empty) {
    return '<div class="pt-addbar"><div class="pt-addbar__t"><strong>' + (empty ? 'Start your first project' : 'Need something new?') + '</strong><span>Videos, designs, data or anything else. It takes a minute.</span></div>' +
      '<button class="pt-btn pt-btn--accent pt-addbar__b" type="button" data-add-project><span class="pt-addbar__plus" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>Add a project</button></div>';
  }
  function openBuilder() {
    if (!window.FDBuilder) { location.href = '/my-project/request'; return; }
    var c = state.data && state.data.client;
    openSheet('<div id="ptBuilder"></div>');
    FDBuilder.mount($('#ptBuilder'), { client: c, onClose: closeSheet, onSent: function () { setTimeout(function () { refreshNow(); }, 400); } });
  }
  // every "start a new project" link inside the portal opens the simple builder
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add-project], a[href="/my-project/request"]');
    if (!b || !state.data || !state.data.client) return;
    e.preventDefault(); var m = $('#ptMenu'); if (m) m.hidden = true; openBuilder();
  });
  // ---------- several projects at once: a small switcher on top of the roadmap ----------
  function projKey() { return 'ptProj'; }
  function dashUrl() {
    var id = state.projectId; if (!id) { try { id = localStorage.getItem(projKey()) || ''; } catch (_) { id = ''; } }
    return '/api/portal/dashboard' + (id ? '?project=' + encodeURIComponent(id) : '');
  }
  function projectSwitch() {
    var ps = state.data.projects || [], cur = state.data.project;
    if (ps.length < 2 || !cur) return '';
    return '<div class="pt-projs" role="tablist" aria-label="Your projects">' + ps.map(function (x) {
      var on = x.id === cur.id;
      return '<button class="pt-proj' + (on ? ' is-on' : '') + '" type="button" role="tab" aria-selected="' + on + '" data-proj="' + esc(x.id) + '">' +
        '<strong>' + esc(x.title) + '</strong><span>' + (x.confirmedAt ? 'Finished' : x.percent + '% done') + '</span>' +
        (x.ready && !on ? '<em class="pt-proj__n" title="Ready for you">' + x.ready + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }
  async function switchProject(id, then) {
    state.projectId = id; try { localStorage.setItem(projKey(), id); } catch (_) {}
    state.reportOf = null;
    try {
      var fresh = await api(dashUrl());
      state.data.project = fresh.project; state.data.report = fresh.report; state.data.projects = fresh.projects; state.data.pastProjects = fresh.pastProjects;
      renderDashboard(); if (then) then();
    } catch (err) { toast(err.message); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-proj]'); if (!b || !state.data) return;
    var id = b.getAttribute('data-proj'); if (state.data.project && id === state.data.project.id) return;
    switchProject(id);
  });
  function renderRoad(panel) {
    var p = state.data.project;
    if (!p && state.data.client.lead) {
      panel.innerHTML = '<div class="pt-card pt-empty"><strong>We are reviewing your request</strong><p class="pt-muted">Your roadmap will show here as soon as we accept your project. Until then, chat with us in Messages. You can also reply to our emails, they show up there too.</p>' +
        '<div class="pt-empty__acts"><button class="pt-btn pt-btn--accent" type="button" data-empty-chat>Open messages</button></div></div>';
      var lc = panel.querySelector('[data-empty-chat]'); if (lc) lc.addEventListener('click', function () { setTab('messages'); });
      return;
    }
    if (!p) {
      panel.innerHTML = addBar(true) + '<div class="pt-card pt-empty"><strong>No project yet</strong><p class="pt-muted">Your roadmap will show here once we set up your project. Tell us what you need, or say hello in Messages.</p>' +
        '<div class="pt-empty__acts"><button class="pt-btn pt-btn--accent" type="button" data-add-project>Tell us what you need</button><button class="pt-btn pt-btn--ghost" type="button" data-empty-chat>Open messages</button></div></div>';
      var ec = panel.querySelector('[data-empty-chat]'); if (ec) ec.addEventListener('click', function () { setTab('messages'); });
      return;
    }
    var weeks = weekInfo(p), st = p.stats;
    var started = st.day > 0;
    var allDone = weeks.every(function (w) { return w.done; });
    var ready = (p.items || []).filter(function (i) { return i.status === 'delivered'; });
    var head = ready.length ? '<div class="pt-card pt-ready"><span class="pt-ready__n">' + ready.length + '</span><div><strong>' + (ready.length === 1 ? '1 piece is' : ready.length + ' pieces are') + ' ready for you</strong><span>' + esc(ready.slice(0, 4).map(function (i) { return i.title; }).join(', ') + (ready.length > 4 ? ' and ' + (ready.length - 4) + ' more' : '')) + '</span></div>' +
      '<button class="pt-btn pt-btn--accent" type="button" data-approve-all="">' + IC.check + (ready.length === 1 ? ' Approve it' : ' Approve all') + '</button></div>' : '';
    var html = projectSwitch() + addBar(false) + head + '<div class="pt-road"><div class="pt-road__line"><div class="pt-road__fill" id="ptFill" style="height:0"></div></div>';
    html += stop({ cls: started ? 'is-done' : 'is-now', node: IC.flag, title: 'Kickoff', when: p.startDate ? fmtDate(addDays(p.startDate, 0)) : '', mark: started ? mark('done', 'Underway') : mark('now', st.day === 0 && p.startDate ? startsIn(p.startDate) : 'Starting soon'), body: '<p class="pt-stop__goal">We plan your content and get to work.</p>' });
    weeks.forEach(function (w) {
      var from = p.startDate ? addDays(p.startDate, (w.n - 1) * 7) : null;
      var to = p.startDate ? addDays(p.startDate, Math.min(w.n * 7, p.days) - 1) : null;
      var note = (p.weekNotes || {})[w.n];
      html += stop({
        cls: w.done ? 'is-done' : (w.now ? 'is-now' : ''),
        node: w.done ? IC.check : String(w.n),
        title: 'Week ' + w.n,
        when: from ? fmtDate(from) + ' to ' + fmtDate(to) : '',
        mark: weekMark(w, from),
        body: meter(w.items) + '<p class="pt-stop__goal">' + esc(goalText(w.items)) + '</p>' + (note ? '<p class="pt-stop__note">' + esc(note) + '</p>' : '') +
          '<div class="pt-items">' + w.items.map(itemBtn).join('') + '</div>' + weekApprove(w)
      });
    });
    var end = p.startDate ? addDays(p.startDate, p.days - 1) : null;
    var finalBody, finalState, finalCls;
    if (p.confirmedAt) {
      finalCls = 'is-done'; finalState = mark('done', 'Complete');
      finalBody = '<p class="pt-stop__goal">Every ' + esc(goalText(p.items)) + ' delivered and approved. You confirmed on ' + fmtDate(d(p.confirmedAt)) + '.</p>' +
        '<div class="pt-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="pt-btn pt-btn--accent" type="button" data-go="report">See your report</button><button class="pt-btn pt-btn--ghost" type="button" data-go="celebrate">' + IC.spark + ' Celebrate again</button></div>';
    } else if (p.allApproved) {
      finalCls = 'is-now'; finalState = mark('now', 'Your turn');
      finalBody = '<p class="pt-stop__goal">Everything is approved. Please confirm you have received all your files.</p>' +
        '<button class="pt-btn pt-btn--accent" type="button" id="ptConfirm" style="margin-top:12px;width:100%">' + IC.check + ' Yes, I have everything</button>';
    } else {
      finalCls = allDone ? 'is-now' : ''; finalState = mark('', 'Finish line');
      finalBody = '<p class="pt-stop__goal">Every ' + esc(goalText(p.items)) + ' delivered and approved.</p>';
    }
    html += stop({ cls: 'pt-stop--end ' + finalCls, node: p.confirmedAt ? IC.check : IC.trophy, title: 'Final submission', when: end ? 'Day ' + p.days + ', ' + fmtDate(end) : 'Day ' + p.days, mark: finalState, body: finalBody });
    html += '</div>';
    panel.innerHTML = html;
    panel.querySelectorAll('.pt-item').forEach(function (b) { b.addEventListener('click', function () { openItem(b.getAttribute('data-id')); }); });
    panel.querySelectorAll('.pt-qa').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); approveIds([b.getAttribute('data-id')], b); }); });
    panel.querySelectorAll('[data-approve-all]').forEach(function (b) { b.addEventListener('click', function () { openApproveAll(b.getAttribute('data-approve-all')); }); });
    panel.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { var g = b.getAttribute('data-go'); if (g === 'report') { setTab('report'); window.scrollTo({ top: 0, behavior: 'smooth' }); } else showVictory(false); }); });
    var cf = $('#ptConfirm'); if (cf) cf.addEventListener('click', confirmFinal);
    requestAnimationFrame(function () { setTimeout(placeFill, 60); });
  }
  // stage markers: typographic, no pills. done = small check, now = live count, later = plain date
  var TICK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function mark(kind, text) {
    if (kind === 'done') return '<span class="pt-mark pt-mark--done">' + TICK + esc(text) + '</span>';
    if (kind === 'now') return '<span class="pt-mark pt-mark--now"><i class="pt-mark__tick" aria-hidden="true"></i>' + esc(text) + '</span>';
    return '<span class="pt-mark">' + esc(text) + '</span>';
  }
  function weekMark(w, from) {
    var ok = w.items.filter(function (i) { return i.status === 'approved'; }).length;
    if (w.done) return mark('done', ok === w.items.length ? 'Complete' : 'Delivered');
    if (w.now) return '<span class="pt-mark pt-mark--count" title="' + ok + ' of ' + w.items.length + ' approved"><b>' + ok + '</b><em>/' + w.items.length + '</em><small>this week</small></span>';
    return mark('', from ? 'Starts ' + fmtDate(from) : 'Later');
  }
  function startsIn(startDate) {
    var days = Math.round((new Date(startDate + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
    return days <= 0 ? 'Starts today' : days === 1 ? 'Starts tomorrow' : 'Starts in ' + days + ' days';
  }
  function meter(items) {
    if (!items.length) return '';
    return '<div class="pt-meter" aria-hidden="true">' + items.map(function (i) { return '<i class="pt-meter__s pt-meter__s--' + i.status + '"></i>'; }).join('') + '</div>';
  }
  function stop(o) {
    return '<div class="pt-stop ' + (o.cls || '') + '"><div class="pt-stop__node">' + o.node + '</div>' +
      '<div class="pt-card pt-stop__card"><div class="pt-stop__head"><h3>' + esc(o.title) + '</h3>' + (o.mark || '') + '</div>' +
      (o.when ? '<p class="pt-stop__goal" style="margin-bottom:8px">' + esc(o.when) + '</p>' : '') + o.body + '</div></div>';
  }
  function talkCount(id) { return (state.data.messages || []).filter(function (m) { return m.ref && m.ref.itemId === id && m.from !== 'system'; }).length; }
  function itemBtn(i) {
    var n = talkCount(i.id), ready = i.status === 'delivered';
    return '<div class="pt-irow' + (ready ? ' has-qa' : '') + '"><button class="pt-item pt-item--' + i.status + '" type="button" data-id="' + esc(i.id) + '">' +
      '<span class="pt-item__ic">' + (i.status === 'approved' ? IC.check : (IC[i.type] || IC.other)) + '</span>' +
      '<span class="pt-item__t">' + esc(i.title) + '</span>' +
      (n ? '<span class="pt-item__talk" title="Messages about this">' + IC.chat + n + '</span>' : '') +
      (ready ? '' : '<span class="pt-st pt-st--' + i.status + '">' + STATUS_LABEL[i.status] + '</span>') + '</button>' +
      (ready ? '<button class="pt-qa" type="button" data-id="' + esc(i.id) + '" aria-label="Approve ' + esc(i.title) + '">' + IC.check + 'Approve</button>' : '') + '</div>';
  }
  function weekApprove(w) {
    var r = w.items.filter(function (i) { return i.status === 'delivered'; });
    if (r.length < 2) return '';
    return '<button class="pt-wka" type="button" data-approve-all="' + w.n + '">' + IC.check + 'Approve all ' + r.length + ' in week ' + w.n + '</button>';
  }
  async function approveIds(ids, btn) {
    if (btn) btn.disabled = true;
    try {
      var r = await api('/api/portal/items/approve-many', { method: 'POST', body: { ids: ids } });
      state.data.project = r.project; closeSheet(); renderDashboard();
      toast(r.approved === 1 ? 'Approved. Thank you!' : r.approved + ' pieces approved. Thank you!');
      refreshReport();
    } catch (err) { toast(err.message); if (btn) btn.disabled = false; }
  }
  // pick what to approve: everything waiting, or one week; untick anything you want to look at first
  function openApproveAll(week) {
    var list = ((state.data.project || {}).items || []).filter(function (i) { return i.status === 'delivered' && (!week || String(i.week) === String(week)); });
    if (!list.length) return;
    var h = '<h2 id="ptSheetTitle">' + (week ? 'Approve week ' + week : 'Approve everything ready') + '</h2>' +
      '<p class="pt-muted" style="margin:0 0 12px;font-size:14px">Untick anything you still want to look at or change.</p>' +
      '<div class="pt-checks">' + list.map(function (i) {
        return '<label class="pt-check"><input type="checkbox" value="' + esc(i.id) + '" checked /><span class="pt-check__box">' + IC.check + '</span><span class="pt-item__ic">' + (IC[i.type] || IC.other) + '</span><span class="pt-check__t">' + esc(i.title) + '<small>Week ' + i.week + '</small></span>' +
          (i.link ? '<a href="' + esc(i.link) + '" target="_blank" rel="noopener" class="pt-check__open">Open' + IC.play.replace('width="18" height="18"', 'width="13" height="13"') + '</a>' : '') + '</label>';
      }).join('') + '</div>' +
      '<button class="pt-btn pt-btn--accent" type="button" id="ptApproveSel" style="width:100%;margin-top:14px">' + IC.check + ' Approve ' + list.length + '</button><div class="pt-note" id="ptSheetNote"></div>';
    openSheet(h);
    var body = $('#ptSheetBody'), go = $('#ptApproveSel');
    var picked = function () { return Array.prototype.map.call(body.querySelectorAll('.pt-check input:checked'), function (x) { return x.value; }); };
    body.querySelectorAll('.pt-check input').forEach(function (x) { x.addEventListener('change', function () { var n = picked().length; go.disabled = !n; go.innerHTML = IC.check + (n ? ' Approve ' + n : ' Pick at least one'); }); });
    go.addEventListener('click', function () { var ids = picked(); if (ids.length) approveIds(ids, go); });
  }
  async function refreshReport() {
    try { var f = await api(dashUrl()); state.data.report = f.report; state.data.messages = f.messages; } catch (_) {}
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
    var i = findItem(id);
    if (!i) {
      var other = (state.data.projects || []).filter(function (x) { return (x.itemIds || []).indexOf(id) >= 0; })[0];
      if (other && (!state.data.project || other.id !== state.data.project.id)) return switchProject(other.id, function () { openItem(id); });
      return;
    }
    var canAct = i.status === 'delivered' || i.status === 'changes';
    var h = '<h2 id="ptSheetTitle">' + esc(i.title) + '</h2>' +
      '<div class="pt-row"><span class="pt-st pt-st--' + i.status + '">' + STATUS_LABEL[i.status] + '</span>' + '<span class="pt-muted" style="font-size:13px">Week ' + i.week + ' · ' + TYPE_LABEL[i.type || 'other'] + '</span></div>';
    if (i.link) h += '<a class="pt-btn pt-btn--accent" href="' + esc(i.link) + '" target="_blank" rel="noopener" style="width:100%">' + IC.play + ' Open ' + (i.type === 'video' ? 'video' : i.type === 'design' ? 'design' : i.type === 'data' ? 'report' : 'file') + '</a>';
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
    // conversation about this piece (also shows in Messages, tagged with it)
    h += '<div class="pt-ithread"><p class="pt-ithread__h">' + IC.chat + ' Talk about ' + esc(i.title) + '</p><div class="pt-ithread__list" id="ptIList">' + itemThread(i.id) + '</div>' +
      '<form class="pt-ithread__f" id="ptIForm"><textarea name="text" rows="1" placeholder="Write about ' + esc(i.title) + '"></textarea><button class="pt-ib pt-ib--accent" type="submit" aria-label="Send">' + IC.send + '</button></form></div>';
    openSheet(h);
    var iform = $('#ptIForm');
    iform.addEventListener('submit', async function (e) {
      e.preventDefault();
      var ta = iform.text, text = ta.value.trim(); if (!text) return;
      ta.disabled = true;
      try {
        var res = await api('/api/portal/messages', { method: 'POST', body: { text: text, ref: { itemId: id } } });
        state.data.messages.push(res.message); ta.value = '';
        $('#ptIList').innerHTML = itemThread(id); var il = $('#ptIList'); il.scrollTop = il.scrollHeight;
        toast('Sent. It is in Messages too.');
      } catch (err) { toast(err.message); }
      ta.disabled = false; ta.focus();
    });
    iform.text.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && (window.matchMedia('(min-width: 641px)').matches || (window.FDLook && FDLook.enterSends()))) { e.preventDefault(); iform.requestSubmit(); } });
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
  function itemThread(id) {
    var l = (state.data.messages || []).filter(function (m) { return m.ref && m.ref.itemId === id && m.from !== 'system'; });
    if (!l.length) return '<p class="pt-muted" style="margin:0;font-size:13px">No messages about this yet. Ask a question or share a thought, our team replies here.</p>';
    return l.slice(-6).map(function (m) {
      var me = m.from === 'client';
      return '<div class="pt-msg ' + (me ? 'pt-msg--me' : 'pt-msg--them') + '">' + (m.voiceUrl ? '<div class="pt-msg__b pt-msg__b--voice">' + (window.FDVoice ? FDVoice.bubble(m.voiceUrl, m.voiceSec) : '<audio controls preload="metadata" src="' + esc(m.voiceUrl) + '"></audio>') + '</div>' : '') +
        (m.text ? '<div class="pt-msg__b">' + esc(m.text) + '</div>' : '') + '<span class="pt-msg__meta">' + (me ? 'You' : 'First Digitals') + ' · ' + fmtDay(m.at) + ', ' + fmtTime(m.at) + '</span></div>';
    }).join('');
  }
  function openSheet(html) {
    $('#ptSheet').classList.remove('pt-sheet--wide');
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
    panel.innerHTML = '<div class="pt-card pt-chat"><div class="pt-chat__bar"><span>Chat with First Digitals</span><div class="pt-chat__tools">' + (window.FDCall ? FDCall.buttons({ type: 'client' }) : '') + (window.FDLook ? '<button type="button" class="pt-lookbtn" id="ptLookBtn" title="Chat colour and pattern" aria-label="Chat colour and pattern"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7.2" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg></button>' : '') + '<div class="pt-live" id="ptLiveChat"></div></div></div><div class="pt-chat__list" id="ptList"></div>' + aboutBar() +
      '<div class="pt-files" id="ptFiles"></div><form class="pt-compose" id="ptCompose"></form></div>';
    var lkb = $('#ptLookBtn'); if (lkb) lkb.addEventListener('click', function () { FDLook.open(); });
    var sel = $('#ptAboutSel');
    if (sel) { sel.value = state.about; if (sel.value !== state.about) { state.about = ''; sel.value = ''; } sel.addEventListener('change', function () { state.about = sel.value; sel.parentNode.classList.toggle('is-set', !!sel.value); }); sel.parentNode.classList.toggle('is-set', !!sel.value); }
    $('#ptList').addEventListener('click', function (e) {
      var r = e.target.closest('[data-open-item]'); if (r) return openItem(r.getAttribute('data-open-item'));
      if (e.target.closest('[data-go-road]')) { setTab('roadmap'); var rb = $('.pt-ready'); if (rb) rb.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    });
    drawMessages(true);
    drawComposer();
    drawPending();
    bindDrop(panel.querySelector('.pt-chat'));
    markSeen();
    drawLive();
  }
  // ---------- files waiting to be sent ----------
  state.files = [];
  function addFiles(list) {
    if (state.data.uploads === 'none') { toast('Sending files is not switched on yet.'); return; }
    Array.prototype.slice.call(list || []).forEach(function (f) {
      var err = FDFiles.check(f); if (err) { toast(err); return; }
      if (state.files.length >= 10) { toast('Up to 10 files at a time.'); return; }
      state.files.push(f);
    });
    drawPending();
  }
  function drawPending(upIndex, pct) {
    var box = $('#ptFiles'); if (!box) return;
    box.innerHTML = state.files.map(function (f, i) { return '<div data-i="' + i + '">' + FDFiles.chip(f, i === upIndex ? pct : (upIndex != null && i < upIndex ? 1 : null)) + '</div>'; }).join('');
    box.hidden = !state.files.length;
  }
  function bindDrop(card) {
    if (!card || card._drop) return; card._drop = true;
    card.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); card.classList.add('is-drop'); } });
    card.addEventListener('dragleave', function (e) { if (!card.contains(e.relatedTarget)) card.classList.remove('is-drop'); });
    card.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); card.classList.remove('is-drop'); addFiles(e.dataTransfer.files); });
    card.addEventListener('paste', function (e) { var fs = e.clipboardData && e.clipboardData.files; if (fs && fs.length) { e.preventDefault(); addFiles(fs); } });
    $('#ptFiles').addEventListener('click', function (e) {
      var x = e.target.closest('[data-fdf-remove]'); if (!x || state.sending) return;
      state.files.splice(Number(x.closest('[data-i]').getAttribute('data-i')), 1); drawPending();
    });
  }
  function aboutBar() {
    var p = state.data.project; if (!p) return '';
    var h = '<option value="">General</option><option value="project">The whole project: ' + esc(p.title) + '</option>';
    for (var w = 1; w <= (p.weeks || 0); w++) {
      var its = (p.items || []).filter(function (i) { return i.week === w; }); if (!its.length) continue;
      h += '<optgroup label="Week ' + w + '">' + its.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.title) + '</option>'; }).join('') + '</optgroup>';
    }
    return '<div class="pt-about"><span>About</span><label class="pt-about__pick">' + IC.chat + '<select id="ptAboutSel" aria-label="What is this message about">' + h + '</select></label></div>';
  }
  function aboutRef() { return state.about === 'project' ? { project: true } : state.about ? { itemId: state.about } : null; }
  function refTag(r) {
    if (!r) return '';
    return r.itemId ? '<button class="pt-ref" type="button" data-open-item="' + esc(r.itemId) + '">' + (IC[r.itemType] || IC.other) + esc(r.itemTitle) + '<em>' + esc(r.projectTitle) + '</em></button>'
      : '<span class="pt-ref">' + IC.flag.replace('width="20" height="20"', 'width="13" height="13"') + esc(r.projectTitle) + '<em>Whole project</em></span>';
  }
  function drawMessages(scroll) {
    var list = $('#ptList'); if (!list) return;
    var msgs = state.data.messages || [];
    if (!msgs.length) {
      list.innerHTML = '<div class="pt-chat__empty">Say hello, share an idea or drop a voice note. Our team replies here and by email.</div>';
      return;
    }
    var h = '', lastDay = '';
    // several pieces sent in a row become one line
    var grouped = [];
    msgs.forEach(function (m) {
      var prev = grouped[grouped.length - 1];
      if (m.from === 'system' && m.kind === 'sent' && m.ref && prev && prev.from === 'system' && prev.kind === 'sent' && fmtDay(prev.at) === fmtDay(m.at)) { prev.batch = (prev.batch || [prev.ref]).concat([m.ref]); return; }
      grouped.push(m.kind === 'sent' ? Object.assign({}, m) : m);
    });
    msgs = grouped;
    msgs.forEach(function (m) {
      var day = fmtDay(m.at);
      if (day !== lastDay) { h += '<div class="pt-day">' + esc(day) + '</div>'; lastDay = day; }
      if (m.chatCall && window.FDCall) { h += FDCall.note(m, { type: 'client' }); return; }
      if (m.from === 'system') {
        var sys = m.kind === 'continue' ? 'You told us you would like to keep working together. We will reply here soon.' : m.kind === 'confirmed' ? 'You confirmed you received everything. Project complete.' : m.kind === 'sent' && m.ref ? m.ref.itemTitle + ' is ready for you' : m.text;
        if (m.kind === 'contract' && m.ref) { h += contractCard(m); return; }
        if (m.batch) {
          var names = m.batch.map(function (r) { return r.itemTitle; });
          h += '<button class="pt-sys pt-sys--sent" type="button" data-go-road="">' + esc((names.length > 3 ? names.slice(0, 2).join(', ') + ' and ' + (names.length - 2) + ' more' : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]) + ' are ready for you') + '<b>See them</b></button>';
          return;
        }
        if (m.kind === 'callreq') sys = 'You asked to go live';
        if (m.kind === 'recording' && m.link) { h += '<a class="pt-sys pt-sys--sent pt-sys--call" href="' + esc(m.link) + '" target="_blank" rel="noopener">' + IC_LIVE + esc(sys) + '<b>Watch</b></a>'; return; }
        if (m.kind === 'call' || m.kind === 'callreq') { h += '<div class="pt-sys pt-sys--call">' + IC_LIVE + esc(sys) + ' · ' + fmtTime(m.at) + '</div>'; return; }
        h += m.kind === 'sent' && m.ref ? '<button class="pt-sys pt-sys--sent" type="button" data-open-item="' + esc(m.ref.itemId) + '">' + esc(sys) + '<b>Open</b></button>' : '<div class="pt-sys">' + esc(sys) + '</div>';
        return;
      }
      var me = m.from === 'client';
      h += '<div class="pt-msg ' + (me ? 'pt-msg--me' : 'pt-msg--them') + '">' + refTag(m.ref) +
        (m.voiceUrl ? '<div class="pt-msg__b pt-msg__b--voice">' + (window.FDVoice ? FDVoice.bubble(m.voiceUrl, m.voiceSec) : '<audio controls preload="metadata" src="' + esc(m.voiceUrl) + '"></audio>') + '</div>' : '') +
        (m.file ? '<div class="pt-msg__b pt-msg__b--file">' + FDFiles.bubble(m.file) + '</div>' : '') +
        (m.kind === 'enquiry' ? '<span class="pt-msg__tag">From the website contact form</span>' : '') +
        (m.text ? '<div class="pt-msg__b' + (m.kind === 'request' ? ' pt-msg__b--req' : '') + '">' + esc(m.text) + '</div>' : '') +
        (m.emailFiles ? '<div class="pt-msg__att">' + (m.emailFiles === 1 ? '1 attachment' : m.emailFiles + ' attachments') + ' in the email</div>' : '') +
        '<span class="pt-msg__meta">' + (me ? 'You' : 'First Digitals') + ' · ' + fmtTime(m.at) + (m.via === 'email' ? ' · <span class="pt-msg__via">by email</span>' : '') + '</span></div>';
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
    f.classList.toggle('pt-compose--voice', !!(r && r.blob));
    if (r && r.blob) {
      f.innerHTML = '<button class="pt-ib" type="button" id="ptRecCancel" aria-label="Discard">' + IC.trash + '</button>' +
        '<div class="pt-recbar" style="background:var(--panel2);border-color:var(--line)"><audio controls src="' + r.url + '"></audio></div>' +
        '<button class="pt-ib pt-ib--accent" type="submit" id="ptSend" aria-label="Send voice note">' + IC.send + '<span class="pt-ib__t">Send voice note</span></button>';
      $('#ptRecCancel').onclick = function () { discardRec(); };
      f.onsubmit = function (e) { e.preventDefault(); sendVoice(); };
      return;
    }
    f.innerHTML = '<button class="pt-ib pt-ib--clip" type="button" id="ptAttach" aria-label="Attach a file">' + FDFiles.icon('clip', 20) + '</button>' +
      '<input type="file" id="ptFileIn" multiple hidden accept="' + FDFiles.ACCEPT + '" />' +
      '<textarea name="text" rows="1" placeholder="Write a message"></textarea>' +
      '<button class="pt-ib" type="button" id="ptMic" aria-label="Record a voice note">' + IC.mic + '</button>' +
      '<button class="pt-ib pt-ib--accent" type="submit" aria-label="Send">' + IC.send + '</button>';
    var ta = f.querySelector('textarea');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && (window.matchMedia('(min-width: 641px)').matches || (window.FDLook && FDLook.enterSends()))) { e.preventDefault(); f.requestSubmit(); } });
    $('#ptMic').onclick = startRec;
    var fin = $('#ptFileIn');
    $('#ptAttach').onclick = function () { fin.click(); };
    fin.onchange = function () { addFiles(fin.files); fin.value = ''; };
    f.onsubmit = async function (e) {
      e.preventDefault();
      var text = ta.value.trim(); if ((!text && !state.files.length) || state.sending) return;
      ta.disabled = true; state.sending = true; f.classList.add('is-busy');
      try {
        if (!state.files.length) {
          var res = await api('/api/portal/messages', { method: 'POST', body: { text: text, ref: aboutRef() } });
          state.data.messages.push(res.message);
        } else {
          // one message per file; the text rides with the first one
          for (var i = 0; i < state.files.length; i++) {
            var meta = await FDFiles.upload(state.files[i], { signUrl: '/api/portal/upload-sign', localUrl: '/api/portal/files', onProgress: (function (k) { return function (p) { drawPending(k, p); }; })(i) });
            var r2 = await api('/api/portal/messages', { method: 'POST', body: { text: i === 0 ? text : '', file: meta, ref: aboutRef() } });
            state.data.messages.push(r2.message);
            drawMessages(true);
          }
          state.files = []; drawPending();
        }
        ta.value = ''; ta.style.height = 'auto';
        drawMessages(true);
      } catch (err) {
        toast(err.message);
        // drop the ones already sent, keep the rest to try again
        state.files = state.files.filter(function (x) { return !(state.data.messages || []).some(function (m) { return m.file && m.file.name === x.name && m.from === 'client' && Date.now() - Date.parse(m.at) < 600000; }); });
        drawPending();
      }
      state.sending = false; f.classList.remove('is-busy');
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
      var res = await api('/api/portal/messages', { method: 'POST', body: { voiceUrl: url, voiceSec: r.sec || 0, ref: aboutRef() } });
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
      drawNotifs();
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
        var r = await api('/api/portal/reviews', { method: 'POST', body: { stars: stars, week: this.week.value, text: this.text.value, projectId: state.data.project && state.data.project.id } });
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
      var r = await api('/api/portal/project/confirm', { method: 'POST', body: { projectId: state.data.project && state.data.project.id } });
      state.data.project = r.project; state.data.report = r.report;
      var fresh = await api(dashUrl()).catch(function () { return null; });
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
        var r = await api('/api/portal/project/continue', { method: 'POST', body: { answer: 'yes', projectId: state.data.project && state.data.project.id } });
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
        api('/api/portal/project/continue', { method: 'POST', body: { answer: 'later', projectId: state.data.project && state.data.project.id } }).catch(function () {});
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
  // growth report (social, YouTube, ads and website numbers), shown when the team tracks any
  function growthHtml() { return state.growth && window.FDGrowth ? window.FDGrowth.render(state.growth) : ''; }
  function loadGrowth(panel) {
    if (state.growthAt && Date.now() - state.growthAt < 120000) return;
    state.growthAt = Date.now();
    api('/api/portal/growth').then(function (d) {
      state.growth = d.growth;
      var el = document.getElementById('ptGrowth');
      if (el && state.tab === 'report') el.innerHTML = growthHtml();
    }).catch(function () { state.growthAt = 0; });
  }
  function renderReport(panel) {
    var c = state.data.client;
    var past = state.data.pastProjects || [];
    var cur = state.data.project, r = state.data.report;
    var viewing = state.reportOf ? past.filter(function (x) { return x.id === state.reportOf; })[0] : null;
    var proj = viewing || cur; if (viewing) r = viewing.report;
    var sw = viewing ? '' : projectSwitch();
    if (!proj || !r) { panel.innerHTML = '<div id="ptGrowth">' + growthHtml() + '</div><div class="pt-card" style="padding:24px"><p class="pt-muted" style="margin:0">Your report will build itself as the work comes in.</p></div>'; loadGrowth(panel); return; }
    var done = !!(viewing ? viewing.confirmedAt : proj.confirmedAt);
    var st = proj.stats || {};
    var range = r.startDate ? fmtDate(addDays(r.startDate, 0)) + ' to ' + fmtDate(r.confirmedAt ? d(r.confirmedAt) : addDays(r.plannedEnd, 0)) : '';
    var firstPct = r.approved ? Math.round(r.firstTime / r.approved * 100) : 0;
    var h = sw + '<div class="pt-report" id="ptReport">' +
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
      '</div>' + (viewing ? '' : '<div id="ptGrowth">' + growthHtml() + '</div>');
    // by type
    var bt = r.byType || {}, rows = '';
    [['video', 'Videos'], ['design', 'Designs'], ['data', 'Data Analytics'], ['other', 'Other']].forEach(function (t) {
      var x = bt[t[0]]; if (!x || !x.total) return;
      rows += '<div class="pt-rrow"><span class="pt-rrow__l">' + t[1] + '</span>' + bar(x.approved, x.total) + '<span class="pt-rrow__v">' + x.approved + ' of ' + x.total + ' approved</span></div>';
    });
    h += '<div class="pt-rep__grid"><div class="pt-card pt-rep__sec"><h3>What we made</h3>' + rows + '</div>';
    h += '<div class="pt-card pt-rep__sec"><h3>Talking together</h3>' +
      '<div class="pt-rstat"><span>Messages</span><b>' + r.conversation.messages + '</b></div>' +
      '<div class="pt-rstat"><span>Voice notes</span><b>' + r.conversation.voiceNotes + '</b></div>' +
      '<div class="pt-rstat"><span>Your reviews</span><b>' + (r.reviews.count ? r.reviews.count + ' · ' + r.reviews.average + ' <span class="pt-stars pt-stars--sm">' + STAR + '</span>' : 'None yet') + '</b></div>' +
      '<div class="pt-rstat"><span>Items you asked to change</span><b>' + r.itemsRevised + '</b></div></div></div>' + chatSection(r.chat);
    // weeks
    h += '<div class="pt-card pt-rep__sec"><h3>Week by week</h3>' + (r.weeks || []).map(function (w) {
      return '<div class="pt-rweek"><div class="pt-rweek__t"><strong>Week ' + w.week + '</strong>' + (w.from ? '<span>' + fmtDate(addDays(w.from, 0)) + ' to ' + fmtDate(addDays(w.to, 0)) + '</span>' : '') + '</div>' +
        bar(w.approved, w.total) +
        '<div class="pt-rweek__v">' + w.delivered + ' of ' + w.total + ' delivered · ' + w.approved + ' approved' + (w.revisions ? ' · ' + w.revisions + (w.revisions === 1 ? ' revision' : ' revisions') : '') + (w.lastDeliveredAt ? ' · last delivery ' + fmtDate(d(w.lastDeliveredAt)) : '') + '</div></div>';
    }).join('') + '</div>';
    // library
    var lib = r.library || [];
    h += '<div class="pt-card pt-rep__sec"><h3>Your files</h3>' + (lib.length ? [['video', 'Videos'], ['design', 'Designs'], ['data', 'Data Analytics'], ['other', 'Other']].map(function (t) {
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
    if (!viewing) loadGrowth(panel);
    panel.querySelectorAll('[data-rep]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-rep');
        if (v === 'print') { document.title = (proj.title || 'Project') + ' report · First Digitals'; window.print(); document.title = 'My project | First Digitals'; return; }
        state.reportOf = v === 'current' ? null : v; renderReport(panel); window.scrollTo({ top: panel.offsetTop - 80, behavior: 'smooth' });
      });
    });
  }
  // what our chat helper drew out of this project's messages
  function chatSection(ch) {
    if (!ch || !ch.messages) return '';
    var h = '<div class="pt-card pt-rep__sec pt-rchat"><h3>From our conversations</h3><p class="pt-rchat__sum">' + esc(ch.summary) + '</p>';
    if (ch.discussed && ch.discussed.length) h += '<div class="pt-rchat__tags">' + ch.discussed.map(function (x) { return '<span>' + esc(x.title) + '<b>' + x.count + '</b></span>'; }).join('') + '</div>';
    if (ch.asks && ch.asks.length) h += '<p class="pt-rlib__h">What you asked for</p><ul class="pt-rchat__list">' + ch.asks.slice().reverse().map(function (a) {
      return '<li><span>' + esc(a.text) + '</span><small>' + fmtDate(d(a.at)) + (a.about ? ' · ' + esc(a.about) : '') + ' · ' + (a.answered ? 'answered' : 'reply on the way') + '</small></li>';
    }).join('') + '</ul>';
    if (ch.highlights && ch.highlights.length) h += '<p class="pt-rlib__h">Your kind words</p><ul class="pt-rchat__list pt-rchat__list--q">' + ch.highlights.map(function (x) {
      return '<li><span>“' + esc(x.text) + '”</span><small>' + fmtDate(d(x.at)) + (x.about ? ' · ' + esc(x.about) : '') + '</small></li>';
    }).join('') + '</ul>';
    return h + '</div>';
  }
  function kpi(label, val, small) { return '<div class="pt-card pt-kpi"><small>' + label + '</small><strong' + (small ? ' class="is-text"' : '') + '>' + val + '</strong></div>'; }

  // ============================================================
  // NOTIFICATIONS (golden bell): what changed recently, each with Click to view
  // ============================================================
  var BELL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19a2.2 2.2 0 0 0 4 0"/></svg>';
  var NIC = {
    video: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/></svg>',
    design: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z"/><circle cx="11" cy="11" r="2"/></svg>',
    data: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    other: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    message: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/></svg>',
    voice: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    live: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>',
    project: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    contract: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'
  };
  var TYPE_WORD = { video: 'video', design: 'design', data: 'Data Analytics piece' };
  function clip(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function agoText(iso) {
    var s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return 'Just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 172800) return 'Yesterday';
    return fmtDate(d(iso));
  }
  function buildNotifs() {
    var data = state.data || {}, msgs = data.messages || [], p = data.project, nf = data.notif || { seenAt: '', seen: [] };
    var out = [], sentFor = {};
    msgs.forEach(function (m) {
      if (m.from === 'admin') {
        var voice = m.voiceUrl && !m.text, fl = m.file && !m.text ? m.file : null;
        out.push({ id: m.id, at: m.at, icon: voice ? 'voice' : fl ? 'other' : 'message', title: voice ? 'New voice note from First Digitals' : fl ? 'New ' + FDFiles.label(fl).toLowerCase() + ' from First Digitals' : 'New message from First Digitals', sub: voice ? '' : fl ? fl.name : '“' + clip(m.text, 90) + '”', view: { tab: 'messages' }, readByChat: !!m.seenByClient });
      } else if (m.from === 'system' && m.kind === 'sent' && m.ref) {
        var again = /sent again/.test(m.text || ''), w = TYPE_WORD[m.ref.itemType];
        sentFor[m.ref.itemId] = Math.max(sentFor[m.ref.itemId] || 0, Date.parse(m.at));
        out.push({ id: m.id, at: m.at, icon: NIC[m.ref.itemType] ? m.ref.itemType : 'other', title: again ? m.ref.itemTitle + ' was sent again' : (w ? 'A new ' + w + ' has been sent' : m.ref.itemTitle + ' has been sent to you'), sub: (again || !w ? 'Week ' + m.ref.week : m.ref.itemTitle + ' · week ' + m.ref.week) + ' · approve it or ask for changes', view: { item: m.ref.itemId } });
      } else if (m.from === 'system' && m.kind === 'contract' && m.ref) {
        var ct = /signed by both/.test(m.text || '') ? 'Your contract is signed by both of you' : /cancelled/.test(m.text || '') ? 'A contract was cancelled' : 'Your contract is ready to sign';
        out.push({ id: m.id, at: m.at, icon: 'contract', title: ct, sub: m.ref.number + ' · ' + m.ref.title, view: { contract: m.ref.contractId }, readByChat: !!m.seenByClient && !/ready for you to sign/.test(m.text || '') });
      } else if (m.from === 'system' && m.kind === 'recording' && m.link) {
        out.push({ id: m.id, at: m.at, icon: 'live', title: 'Your live call recording is ready', sub: m.text || '', view: { link: m.link } });
      } else if (m.from === 'system' && m.kind === 'call') {
        out.push({ id: m.id, at: m.at, icon: 'live', title: 'Live call finished', sub: String(m.text || '').replace(/^Live call · /, ''), view: { tab: 'messages' } });
      }
    });
    // pieces marked delivered from the roadmap without a chat note
    ((p && p.items) || []).forEach(function (i) {
      if (i.status !== 'delivered' || !i.deliveredAt) return;
      if (sentFor[i.id] && sentFor[i.id] >= Date.parse(i.deliveredAt) - 60000) return;
      var w = TYPE_WORD[i.type];
      out.push({ id: 'd:' + i.id + ':' + i.deliveredAt, at: i.deliveredAt, icon: NIC[i.type] ? i.type : 'other', title: w ? 'A new ' + w + ' has been sent' : i.title + ' is ready', sub: (w ? i.title + ' · ' : '') + 'week ' + i.week + ' · approve it or ask for changes', view: { item: i.id } });
    });
    if (p && p.createdAt) out.push({ id: 'p:' + p.id, at: p.createdAt, icon: 'project', title: 'Your project has started', sub: p.title, view: { tab: 'roadmap' } });
    var seenAt = Date.parse(nf.seenAt || 0) || 0, seen = nf.seen || [];
    out.forEach(function (n) { n.unread = Date.parse(n.at) > seenAt && seen.indexOf(n.id) < 0 && !n.readByChat; });
    out.sort(function (a, b) { return Date.parse(b.at) - Date.parse(a.at); });
    return out.slice(0, 40);
  }
  function drawNotifs() {
    if (!state.data) return;
    var list = buildNotifs(), unread = list.filter(function (n) { return n.unread; });
    var bn = $('#ptBellN'), bell = $('#ptBell');
    if (bn) { bn.hidden = !unread.length; bn.textContent = unread.length > 9 ? '9+' : unread.length; }
    if (bell) { bell.classList.toggle('has-new', unread.length > 0); bell.setAttribute('aria-label', unread.length ? unread.length + ' new notifications' : 'Notifications'); }
    var box = $('#ptNotifHero'); if (!box) return;
    var n = unread[0];
    if (!n) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="pt-notif"><span class="pt-notif__bell">' + BELL + '</span>' +
      '<div class="pt-notif__t"><strong>' + esc(n.title) + '</strong><small>' + (n.sub ? esc(n.sub) + ' · ' : '') + esc(agoText(n.at)) +
      (unread.length > 1 ? ' · <button type="button" class="pt-notif__more" data-nall>' + (unread.length - 1) + ' more</button>' : '') + '</small></div>' +
      '<button class="pt-gold" type="button" data-nview="' + esc(n.id) + '">Click to view</button></div>';
  }
  function notifById(id) { return buildNotifs().filter(function (n) { return n.id === id; })[0]; }
  function markNotifs(ids, all) {
    var nf = state.data.notif = state.data.notif || { seenAt: '', seen: [] };
    nf.seen = nf.seen || [];
    if (all) { nf.seenAt = new Date().toISOString(); nf.seen = []; }
    else ids.forEach(function (i) { if (nf.seen.indexOf(i) < 0) nf.seen.push(i); });
    drawNotifs();
    api('/api/portal/notifications/seen', { method: 'POST', body: all ? { all: true } : { ids: ids } }).catch(function () {});
  }
  function viewNotif(id) {
    var n = notifById(id); if (!n) return;
    markNotifs([n.id]);
    closeSheet();
    var v = n.view || {};
    if (v.contract) { openContract(v.contract); return; }
    if (v.link) { window.open(v.link, '_blank', 'noopener'); return; }
    if (v.item) { if (state.tab !== 'roadmap') setTab('roadmap'); setTimeout(function () { openItem(v.item); }, 60); return; }
    if (v.tab) { setTab(v.tab); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  function openNotifs() {
    var list = buildNotifs(), unread = list.filter(function (n) { return n.unread; }).length;
    var h = '<div class="pt-nhead"><span class="pt-notif__bell">' + BELL + '</span><div><h2 id="ptSheetTitle" style="margin:0">Notifications</h2><p class="pt-muted" style="margin:2px 0 0;font-size:13px">' + (unread ? unread + ' new' : 'You are all caught up') + '</p></div></div>' +
      (list.length ? '<div class="pt-nlist">' + list.map(function (n) {
        return '<div class="pt-nrow' + (n.unread ? ' is-new' : '') + '"><span class="pt-nrow__ic">' + (NIC[n.icon] || NIC.other) + '</span>' +
          '<div class="pt-nrow__t"><strong>' + esc(n.title) + '</strong><small>' + (n.sub ? esc(n.sub) + ' · ' : '') + esc(agoText(n.at)) + '</small></div>' +
          '<button class="pt-gold pt-gold--sm" type="button" data-nview="' + esc(n.id) + '">Click to view</button></div>';
      }).join('') + '</div>' : '<p class="pt-muted" style="margin:16px 0 0">Nothing yet. When we send you work or a message, it shows here.</p>');
    openSheet(h);
    if (unread) setTimeout(function () { markNotifs([], true); }, 400);
  }
  document.addEventListener('click', function (e) {
    var v = e.target.closest('[data-nview]'); if (v) { e.preventDefault(); viewNotif(v.getAttribute('data-nview')); return; }
    if (e.target.closest('[data-nall]')) openNotifs();
  });


  // ============================================================
  // CONTRACT: read and sign right in the portal (contract-kit.js draws the document and the pad)
  // ============================================================
  var IC_DOC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
  var IC_PEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  function contractById(id) { return (state.data.contracts || []).filter(function (c) { return c.id === id; })[0]; }
  function ctMoney(c) { return window.FDContract ? FDContract.money(c.currency, c.total) : String(c.total); }
  function contractCard(m) {
    var c = contractById(m.ref.contractId) || { status: '' };
    var signable = c.status === 'sent';
    return '<div class="pt-ctcard' + (signable ? ' is-open' : '') + '"><span class="pt-ctcard__ic">' + IC_DOC + '</span>' +
      '<div class="pt-ctcard__t"><strong>Contract ' + esc(m.ref.number) + ' · ' + esc(m.ref.title) + '</strong><small>' + esc(m.text) + ' · ' + fmtTime(m.at) + '</small></div>' +
      '<button class="pt-gold pt-gold--sm" type="button" data-contract="' + esc(m.ref.contractId) + '">' + (signable ? IC_PEN + 'Review and sign' : 'View contract') + '</button></div>';
  }
  function drawContractBanner() {
    var box = $('#ptCtBanner'); if (!box) return;
    var c = (state.data.contracts || []).filter(function (x) { return x.status === 'sent'; })[0];
    if (!c) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="pt-card pt-ctban"><span class="pt-ctban__ic">' + IC_DOC + '</span><div class="pt-ctban__t"><strong>Your contract is ready to sign</strong>' +
      '<span>' + esc(c.number) + ' · ' + esc(c.title) + ' · ' + esc(ctMoney(c)) + ' for ' + esc(c.days) + ' days</span></div>' +
      '<button class="pt-gold" type="button" data-contract="' + esc(c.id) + '">' + IC_PEN + 'Review and sign</button></div>';
  }
  async function openContract(id) {
    openSheet('<p class="pt-muted" style="margin:8px 0">Loading the contract…</p>');
    $('#ptSheet').classList.add('pt-sheet--wide');
    var r;
    try { r = await api('/api/portal/contracts'); } catch (err) { $('#ptSheetBody').innerHTML = '<p>' + esc(err.message) + '</p>'; return; }
    var c = r.contracts.filter(function (x) { return x.id === id; })[0];
    if (!c) { $('#ptSheetBody').innerHTML = '<h2 id="ptSheetTitle">Contract</h2><p class="pt-muted">This contract could not be found.</p>'; return; }
    var signable = c.status === 'sent';
    // opening it counts as seeing its notifications
    var seenIds = buildNotifs().filter(function (n) { return n.unread && n.view && n.view.contract === c.id; }).map(function (n) { return n.id; });
    if (seenIds.length) markNotifs(seenIds);
    var h = '<h2 id="ptSheetTitle">' + (signable ? 'Read and sign your contract' : c.status === 'signed' ? 'Your signed contract' : 'Contract ' + esc(c.number)) + '</h2>' +
      '<p class="pt-muted" style="margin:0 0 16px">' + (signable ? 'Read it through. When you are happy with it, sign at the bottom. First Digitals has already signed.' : c.status === 'signed' ? 'Signed by both of you and locked. The original was emailed to you.' : 'This contract was cancelled and can no longer be signed.') + '</p>' +
      FDContract.docHtml(c);
    if (signable) {
      h += '<form class="pt-ctsign" id="ptCtSign" novalidate><h3>Your signature</h3><p class="pt-muted" style="margin:0 0 12px;font-size:13px">Sign with your finger or mouse, or type your name.</p><div id="ptCtPad"></div>' +
        '<label class="pt-ctagree"><input type="checkbox" name="agree" /> <span>I have read this contract, I agree to it, and I am signing it electronically.</span></label>' +
        '<div class="pt-note" id="ptCtNote"></div><button class="pt-gold pt-ctsign__go" type="submit">' + IC_PEN + 'Sign contract</button></form>';
    } else if (c.status === 'signed') {
      h += '<div class="pt-row" style="margin-top:16px"><a class="pt-gold" href="' + esc(c.viewPath) + '" target="_blank" rel="noopener">Open printable original</a></div>';
    }
    $('#ptSheetBody').innerHTML = h;
    if (!signable) return;
    var pad = FDContract.signPad($('#ptCtPad'), { name: state.data.client.name, nameLabel: 'Your full name' });
    $('#ptCtSign').addEventListener('submit', async function (e) {
      e.preventDefault();
      var note = $('#ptCtNote'); note.textContent = '';
      var sig = pad.value(); if (sig.error) { note.textContent = sig.error; return; }
      if (!this.agree.checked) { note.textContent = 'Please tick the box to confirm you agree.'; return; }
      var btn = this.querySelector('.pt-ctsign__go'); btn.disabled = true; btn.lastChild.textContent = 'Signing…';
      try {
        var res = await api('/api/portal/contracts/' + c.id + '/sign', { method: 'POST', body: { signature: sig, agree: true, hash: c.hash } });
        var mine = contractById(c.id); if (mine) { mine.status = 'signed'; mine.signedAt = res.contract.signedAt; }
        drawContractBanner();
        $('#ptSheetBody').innerHTML = '<div class="pt-ctdone">' + FDContract.stampSvg({ word: 'SIGNED', date: FDContract.niceDate(res.contract.signedAt), number: res.contract.number, size: 150 }) +
          '<h2 id="ptSheetTitle">Signed. Thank you!</h2><p class="pt-muted">Your contract is signed by both of you and locked. ' + (res.emailed ? 'The signed original is on its way to your email.' : 'You can open the signed original any time from Messages.') + '</p>' +
          '<div class="pt-row" style="justify-content:center"><button class="pt-gold" type="button" data-contract="' + esc(c.id) + '">View signed contract</button></div></div>';
        setTimeout(function () { refreshNow(); }, 400);
      } catch (err) { note.textContent = err.message; btn.disabled = false; btn.lastChild.textContent = 'Sign contract'; }
    });
  }
  async function refreshNow() {
    try {
      var fresh = await api(dashUrl());
      state.data.messages = fresh.messages; state.data.contracts = fresh.contracts || []; if (fresh.notif) state.data.notif = fresh.notif;
      if (state.tab === 'messages') drawMessages(true);
      drawContractBanner(); drawNotifs();
    } catch (_) {}
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-contract]'); if (!b || !window.FDContract) return;
    e.preventDefault(); openContract(b.getAttribute('data-contract'));
  });

  // ============================================================
  // LIVE CALL (video straight to First Digitals, see /js/live-call.js)
  // ============================================================
  var IC_LIVE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>';
  var live = { call: null, ice: null, open: null, timer: null, rangFor: '', busy: false };
  function callNow() { return live.call || (state.data && state.data.call) || null; }
  function drawLive() {
    var k = callNow(), st = k && k.status;
    var full = '', chat = '';
    var go = function (label) { return '<button class="pt-btn pt-btn--ghost pt-live__go" type="button" data-live="request">' + IC_LIVE + label + '</button>'; };
    if (live.open) full = chat = '<span class="pt-live__note"><i class="pt-live__dot"></i>You are on a live call</span>';
    else if (st === 'waiting') {
      full = '<span class="pt-live__note"><i class="pt-live__dot"></i>We got your request. Stay on this page, a Join button appears here when we go live.</span><button class="pt-btn pt-btn--ghost pt-live__x" type="button" data-live="cancel">Cancel</button>';
      chat = '<span class="pt-live__note"><i class="pt-live__dot"></i>Waiting for us to join</span><button class="pt-btn pt-btn--ghost pt-live__x" type="button" data-live="cancel">Cancel</button>';
    } else if (st === 'ringing') full = chat = '<button class="pt-btn pt-btn--accent pt-live__join" type="button" data-live="join">' + IC_LIVE + 'Join live call</button>';
    else { full = go('Go live with us'); chat = go('Go live'); }
    var a = $('#ptLive'); if (a) a.innerHTML = full;
    var b = $('#ptLiveChat'); if (b) b.innerHTML = chat;
    drawRing();
  }
  function drawRing() {
    var k = callNow(), el = $('#ptRing');
    if (!k || k.status !== 'ringing' || live.open) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'ptRing'; el.className = 'pt-callring'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', 'Live call');
      el.innerHTML = '<span class="pt-callring__ic">' + IC_LIVE + '</span><div class="pt-callring__t"><strong>First Digitals is live</strong><span>Join the video call now</span></div>' +
        '<button class="pt-btn pt-btn--ghost" type="button" data-live="decline">Not now</button><button class="pt-btn pt-btn--accent" type="button" data-live="join">' + IC_LIVE + 'Join live call</button>';
      document.body.appendChild(el);
    }
    if (live.rangFor !== k.id) { live.rangFor = k.id; try { chime(); } catch (_) {} if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
  }
  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-live]'); if (!b || live.busy) return;
    var act = b.getAttribute('data-live'), k = callNow();
    if ((act === 'request' || act === 'join') && (!window.FDLive || !FDLive.supported())) {
      toast(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'Live calls need the secure https address of this page.' : 'This browser cannot do video calls. Please open this page in Chrome, Safari or Edge.');
      return;
    }
    live.busy = true; b.disabled = true;
    try {
      if (act === 'request') {
        if (!confirm('Ask First Digitals to go live with you now? We get an alert and join as soon as we can.')) return;
        var r = await api('/api/portal/call/request', { method: 'POST' });
        live.call = r.call; toast('Request sent. Keep this page open.'); loadMessagesSoon();
      } else if (act === 'cancel' && k) {
        await api('/api/portal/call/' + encodeURIComponent(k.id) + '/decline', { method: 'POST' }); live.call = null; if (state.data) state.data.call = null;
      } else if (act === 'decline' && k) {
        await api('/api/portal/call/' + encodeURIComponent(k.id) + '/decline', { method: 'POST' }); live.call = null; if (state.data) state.data.call = null;
        toast('No problem. Ask to go live any time.');
      } else if (act === 'join' && k) joinCall(k);
    } catch (err) { toast(err.message); }
    finally { live.busy = false; b.disabled = false; drawLive(); }
  });
  function joinCall(k) {
    if (live.open || !k.offer) return;
    var c = state.data.client, golden = !!c.golden;
    live.open = FDLive.open({
      role: 'client', mode: 'answer', offer: k.offer, callId: k.id, ice: live.ice || (state.data && state.data.ice) || [],
      selfName: c.name, peerName: 'First Digitals',
      accent: golden ? '#f2c94c' : '#ff4a3a', accentGrad: golden ? 'linear-gradient(135deg,#fff6c4,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900)' : 'linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e)', accentInk: golden ? '#3b2600' : '#fff',
      sendAnswer: function (sdp) { return api('/api/portal/call/' + encodeURIComponent(k.id) + '/answer', { method: 'POST', body: { sdp: sdp } }); },
      beacon: function (id) { return '/api/portal/call/' + encodeURIComponent(id) + '/end'; },
      onEnd: function (x) { live.call = null; if (state.data) state.data.call = null; return api('/api/portal/call/' + encodeURIComponent(k.id) + '/end', { method: 'POST', body: { lines: x.lines.filter(function (l) { return l.who === 'client'; }) } }).catch(function () {}); },
      onClose: function () { live.open = null; drawLive(); loadMessagesSoon(); }
    });
    drawLive();
  }
  function loadMessagesSoon() {
    setTimeout(async function () {
      try { var f = await api(dashUrl()); state.data.messages = f.messages; if (state.tab === 'messages') drawMessages(true); } catch (_) {}
    }, 1200);
  }
  async function pollCall() {
    if (!state.data || live.open) return;
    try {
      var r = await api('/api/portal/call');
      live.ice = r.ice; var before = JSON.stringify(callNow() && { s: callNow().status, i: callNow().id });
      live.call = r.call; state.data.call = r.call;
      if (JSON.stringify(r.call && { s: r.call.status, i: r.call.id }) !== before) drawLive();
    } catch (err) { if (err.status === 401) clearInterval(live.timer); }
  }
  function startCallPolling() {
    clearTimeout(live.timer);
    (function loop() { live.timer = setTimeout(async function () { await pollCall(); loop(); }, document.hidden ? 12000 : 4000); })();
  }

  // ---------- live updates ----------
  function startPolling() {
    clearInterval(state.poll);
    state.poll = setInterval(async function () {
      if (document.hidden || (state.rec && (state.rec.recording || state.rec.blob))) return;
      try {
        var fresh = await api(dashUrl());
        var changedMsgs = fresh.messages.length !== state.data.messages.length;
        var changedProject = JSON.stringify(fresh.project) !== JSON.stringify(state.data.project);
        state.data.messages = fresh.messages;
        if (fresh.avatars) state.data.avatars = fresh.avatars;
        state.data.reviews = fresh.reviews;
        state.data.client = fresh.client;
        state.data.report = fresh.report; state.data.pastProjects = fresh.pastProjects;
        var changedProjs = JSON.stringify(fresh.projects || []) !== JSON.stringify(state.data.projects || []);
        state.data.projects = fresh.projects || [];
        if (changedProjs && !changedProject && state.tab === 'roadmap' && $('#ptSheet').hidden) renderDashboard();
        if (fresh.notif) state.data.notif = fresh.notif;
        var changedContracts = JSON.stringify(fresh.contracts || []) !== JSON.stringify(state.data.contracts || []);
        state.data.contracts = fresh.contracts || [];
        if (changedContracts) { drawContractBanner(); if (state.tab === 'messages' && !changedMsgs) drawMessages(false); }
        if (changedProject) { state.data.project = fresh.project; if (state.tab === 'roadmap' && $('#ptSheet').hidden) renderDashboard(); }
        if (changedMsgs) {
          if (state.tab === 'messages') { drawMessages(false); markSeen(); }
          else if (!changedProject) {
            var n = unreadCount(), b = main.querySelector('.pt-tab[data-tab="messages"]');
            if (b) { var dot = b.querySelector('.pt-tab__dot'); if (n) { if (!dot) { dot = document.createElement('span'); dot.className = 'pt-tab__dot'; b.appendChild(dot); } dot.textContent = n; } else if (dot) dot.remove(); }
          }
        }
        drawNotifs();
      } catch (err) { if (err.status === 401) { clearInterval(state.poll); renderLogin('Your session ended. Please log in again.'); } }
    }, 15000);
  }

  // ============================================================
  // BOOT
  // ============================================================
  async function boot() {
    try {
      state.data = await api(dashUrl());
      var h = (location.hash || '').replace('#', '');
      if (TABS.indexOf(h) >= 0) state.tab = h;
      // a new space opened by a project request: the talk is the main thing until the roadmap exists
      else if (!state.data.project && state.data.client && state.data.client.lead) state.tab = 'messages';
      renderDashboard();
      startPolling();
      startCallPolling();
      if (window.FDCall) {
        FDCall.init({ as: 'client', avatar: (state.data.client && state.data.client.avatar) || '' });
        if (!window.__fdcPortal) { window.__fdcPortal = 1; window.addEventListener('fd-call-ended', function () { setTimeout(function () { try { startPolling(); api(dashUrl()).then(function (f) { state.data.messages = f.messages; if (state.tab === 'messages' && typeof drawMessages === 'function') drawMessages(); }).catch(function () {}); } catch (_) {} }, 1800); }); }
      }
      if (state.openContract) { var oc = state.openContract; state.openContract = null; setTimeout(function () { openContract(oc); }, 300); }
      // finished but never answered: ask once per visit
      var pj = state.data.project;
      if (pj && pj.confirmedAt && !pj.continueAnswer && !sessionStorage.getItem('fdAsked')) setTimeout(openContinue, 900);
      else if (window.FDApp) setTimeout(function () { if ($('#ptSheet').hidden) FDApp.offer(); }, 2500);
    } catch (err) {
      if (err.status === 401) { if (location.hash === '#register') renderRegister(); else renderLogin(); }
      else main.innerHTML = '<div class="pt-card" style="padding:24px;margin-top:40px"><p style="margin:0">Could not load your project. Please refresh the page.</p></div>';
    }
  }
  async function start() {
    var params = new URLSearchParams(location.search);
    var t = params.get('t');
    if (params.get('contract')) state.openContract = params.get('contract');
    if (state.openContract && !t) history.replaceState(null, '', location.pathname + location.hash);
    if (t) {
      history.replaceState(null, '', location.pathname + location.hash);
      try { await api('/api/portal/magic', { method: 'POST', body: { token: t } }); }
      catch (err) { return renderLogin(err.message); }
    }
    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (state.data && TABS.indexOf(h) >= 0 && h !== state.tab) setTab(h);
    });
    if (window.FDApp) {
      // the app shows only the project space: the logo stays inside it
      if (FDApp.isApp) { var br = document.querySelector('.pt-top__brand'); if (br) { br.removeAttribute('href'); br.setAttribute('role', 'img'); } }
      // a tapped notification while the app is open
      FDApp.onOpen = function (url) {
        var u = new URL(url, location.href);
        var cid = u.searchParams.get('contract');
        if (state.data && cid) { openContract(cid); return; }
        var tb = u.hash.replace('#', '');
        if (state.data && u.pathname === location.pathname && TABS.indexOf(tb) >= 0) { setTab(tb); return; }
        location.href = url;
      };
    }
    boot();
  }
  start();
})();
