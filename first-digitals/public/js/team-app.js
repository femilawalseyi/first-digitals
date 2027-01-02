/* FD Team · the workers app: Today, Work, Chats, Reviews and the AI */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var main = $('#tmMain');
  var BASE_TABS = ['today', 'work', 'chats', 'reviews', 'ai'];
  var TABS = BASE_TABS.slice(); // + 'leads' when the admin gave this worker the Leads System (Task 59)
  var Q = new URLSearchParams(location.search);
  var state = { me: null, data: null, tab: 'today', chat: null, ai: null, team: null, policy: null, workFilter: 'mine', rvFilter: 'todo', pending: null };
  var timers = { home: 0, chat: 0 };

  // ---------- helpers ----------
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function av(name, url, cls) { return '<span class="tm-av ' + (cls || '') + '">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" />' : esc(initials(name))) + '</span>'; }
  function first(n) { return String(n || '').split(/\s+/)[0]; }
  function ago(iso) {
    var t = Date.parse(iso); if (!t) return '';
    var s = Math.round((Date.now() - t) / 1000);
    if (s < 50) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 7 * 86400) return Math.round(s / 86400) + ' d ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function clock(iso) { var d = new Date(iso); return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(iso) {
    var d = new Date(iso), n = new Date(); var y = new Date(); y.setDate(n.getDate() - 1);
    if (d.toDateString() === n.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function fmtH(h) { if (h == null) return '—'; if (h < 1) return Math.round(h * 60) + ' min'; if (h < 36) return (Math.round(h * 10) / 10) + ' h'; var d = h / 24; return (Math.round(d * 10) / 10) + ' days'; }
  function dueInfo(it) {
    if (!it.dueAt) return { txt: it.briefReady === false ? 'Waiting for brief' : 'No due time', cls: '', pct: 0 };
    var left = (it.dueAt - Date.now()) / 3600000;
    var total = it.startAt ? (it.dueAt - it.startAt) / 3600000 : it.allowedH || 24;
    var pct = Math.max(0, Math.min(100, 100 * left / Math.max(total, 0.5)));
    if (left < 0) return { txt: fmtH(-left) + ' late', cls: 'is-late', pct: 100, big: 'Late' };
    if (left < Math.max(3, total * 0.25)) return { txt: 'due in ' + fmtH(left), cls: 'is-soon', pct: pct, big: fmtH(left) };
    return { txt: 'due in ' + fmtH(left), cls: 'is-ok', pct: pct, big: fmtH(left) };
  }
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  async function api(url, opt) {
    opt = opt || {};
    var r = await fetch(url, { method: opt.method || 'GET', credentials: 'same-origin', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' });
    var j = await r.json().catch(function () { return {}; });
    if (r.status === 401 && !opt.quiet) { stopPolls(); renderLogin(); throw new Error(j.error || 'Please log in.'); }
    if (r.status === 403 && (j.pending || j.gone || j.off) && !opt.quiet) { stopPolls(); if (j.gone) renderGone(j.exit); else if (j.off) renderOff(); else renderPending(); throw new Error(j.error); }
    if (!r.ok) { var er = new Error(j.error || 'Something went wrong. Please try again.'); er.data = j; er.status = r.status; throw er; }
    return j;
  }
  var toastT = 0;
  function toast(msg, bad) { var t = $('#tmToast'); t.textContent = msg; t.className = 'tm-toast' + (bad ? ' is-bad' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
  function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.l = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="tm-spin tm-spin--sm"></span>' + (label ? ' ' + esc(label) : ''); } else { btn.disabled = false; if (btn.dataset.l) btn.innerHTML = btn.dataset.l; } }
  function stopPolls() { clearInterval(timers.home); clearInterval(timers.chat); clearInterval(timers.leads); timers.home = timers.chat = timers.leads = 0; }

  var I = {
    video: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    chats: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    reviews: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    arena: '<circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="17" r="2.2"/><circle cx="19" cy="17" r="2.2"/><path d="M12 7.2v3.6M10.4 12.9 6.6 15.4M13.6 12.9l3.8 2.5"/><circle cx="12" cy="12.4" r="1.6"/>',
    leads: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M22 6l-10 7L2 6"/>',
    clip: '<path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', back: '<path d="M15 18l-6-6 6-6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>', flag: '<path d="M4 21V4M4 4h13l-2 4 2 4H4"/>', team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>', out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    play: '<path d="M7 4v16l13-8z"/>', inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>', star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>'
  };
  function ic(k, s, extra) { return '<svg viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + I[k] + '</svg>'; }

  // ---------- sheet ----------
  function openSheet(html, wide) {
    var sh = $('#tmSheet'); $('#tmSheetBody').innerHTML = html; sh.classList.toggle('tm-sheet--wide', !!wide); sh.hidden = false; document.body.style.overflow = 'hidden';
    return $('#tmSheetBody');
  }
  function closeSheet() { $('#tmSheet').hidden = true; document.body.style.overflow = ''; $('#tmSheetBody').innerHTML = ''; }
  $('#tmSheet').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#tmSheet').hidden) closeSheet(); });

  // ============================================================
  // SIGN IN · JOIN · WAITING
  // ============================================================
  function authShell(inner) {
    $('#tmRail').hidden = true; $('#tmBar').hidden = true; $('#tmTopRight').innerHTML = '';
    main.innerHTML = '<div class="tm-card tm-auth tm-panel"><div class="tm-auth__mark"><img src="/app/team-192.png" alt="" /></div>' + inner + '</div>' + (window.FDApp && FDApp.isApp ? '<div style="max-width:460px;margin:14px auto 0">' + FDApp.noticeHtml() + '</div>' : '');
  }
  function pwField(id, ph, auto) { return '<div class="tm-pw"><input class="tm-input" id="' + id + '" type="password" placeholder="' + ph + '" autocomplete="' + auto + '" /><button type="button" data-eye="' + id + '" aria-label="Show password">' + ic('eye', 18) + '</button></div>'; }
  main.addEventListener('click', function (e) { var b = e.target.closest('[data-eye]'); if (!b) return; var i = $('#' + b.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; });

  function renderLogin(msg) {
    authShell('<h1 class="tm-h1">FD Team</h1><p class="tm-sub">Log in to see your work, client messages and reviews.</p>' +
      '<form id="lf"><label class="tm-label">Email</label><input class="tm-input" id="le" type="email" autocomplete="email" required />' +
      '<label class="tm-label">Password</label>' + pwField('lp', 'Your password', 'current-password') +
      '<div class="tm-err" id="lerr">' + esc(msg || '') + '</div><button class="tm-btn tm-btn--red tm-btn--block" type="submit">Log in</button></form>' +
      '<div class="tm-switch"><button type="button" id="lforgot">Forgot password?</button></div>' +
      '<p class="tm-sub" style="margin-top:16px;font-size:13px;text-align:center">New here? Ask the admin for the team link.</p>');
    $('#lf').addEventListener('submit', async function (e) {
      e.preventDefault(); var b = e.submitter || $('#lf button[type=submit]'); busy(b, true);
      try { await api('/api/team/login', { method: 'POST', body: { email: $('#le').value, password: $('#lp').value }, quiet: true }); start(); }
      catch (err) { if (err.data && err.data.gone) return renderGone(err.data.exit); $('#lerr').textContent = err.message; busy(b, false); }
    });
    $('#lforgot').addEventListener('click', function () {
      authShell('<h1 class="tm-h1">Reset password</h1><p class="tm-sub">We will email you a link to set a new password.</p><form id="ff"><label class="tm-label">Email</label><input class="tm-input" id="fe" type="email" required /><div class="tm-err" id="ferr"></div><button class="tm-btn tm-btn--red tm-btn--block" type="submit">Send link</button></form><div class="tm-switch"><button type="button" id="fback">Back to log in</button></div>');
      $('#fback').onclick = function () { renderLogin(); };
      $('#ff').addEventListener('submit', async function (e) { e.preventDefault(); try { await api('/api/team/forgot', { method: 'POST', body: { email: $('#fe').value }, quiet: true }); $('#ferr').style.color = 'var(--ok)'; $('#ferr').textContent = 'If that email has an account, a link is on its way.'; } catch (err) { $('#ferr').textContent = err.message; } });
    });
  }
  function renderReset(token) {
    authShell('<h1 class="tm-h1">Set a new password</h1><form id="rf"><label class="tm-label">New password</label>' + pwField('rp', 'At least 8 characters', 'new-password') + '<div class="tm-err" id="rerr"></div><button class="tm-btn tm-btn--red tm-btn--block" type="submit">Save and log in</button></form>');
    $('#rf').addEventListener('submit', async function (e) {
      e.preventDefault();
      try { await api('/api/team/reset', { method: 'POST', body: { token: token, password: $('#rp').value }, quiet: true }); history.replaceState(null, '', '/team/'); start(); }
      catch (err) { $('#rerr').textContent = err.message; }
    });
  }
  async function renderJoin() {
    var qs = Q.get('invite') ? 'invite=' + encodeURIComponent(Q.get('invite')) : 'join=' + encodeURIComponent(Q.get('join'));
    var info;
    try { info = await api('/api/team/join-info?' + qs, { quiet: true }); }
    catch (err) { authShell('<h1 class="tm-h1">Link not valid</h1><p class="tm-sub">' + esc(err.message) + '</p><div class="tm-switch"><button type="button" id="tolog">I already have an account</button></div>'); $('#tolog').onclick = function () { renderLogin(); }; return; }
    var sel = (info.skills || []).slice(), avatar = '';
    authShell('<h1 class="tm-h1">' + (info.kind === 'invite' ? 'Welcome, ' + esc(first(info.name)) : 'Join the First Digitals team') + '</h1>' +
      '<p class="tm-sub">' + (info.kind === 'invite' ? 'Set your password and pick an avatar. You can start right after.' : 'Tell us who you are and what you do. The admin will approve your account.') + '</p>' +
      '<form id="jf"><label class="tm-label">Full name</label><input class="tm-input" id="jn" value="' + esc(info.name || '') + '" autocomplete="name" required />' +
      '<label class="tm-label">Email</label><input class="tm-input" id="je" type="email" value="' + esc(info.email || '') + '" autocomplete="email" required />' +
      '<label class="tm-label">Phone or WhatsApp <span class="tm-muted" style="font-weight:500">(optional)</span></label><input class="tm-input" id="jp" type="tel" autocomplete="tel" />' +
      '<label class="tm-label">What do you do? Pick all that apply</label><div class="tm-skills" id="jsk">' + info.skillsList.map(function (k) {
        return '<button type="button" class="tm-skill' + (sel.indexOf(k.id) >= 0 ? ' is-on' : '') + '" data-sk="' + k.id + '">' + ic('check', 14) + esc(k.role) + '</button>';
      }).join('') + '</div>' +
      (info.avatars && info.avatars.length ? '<label class="tm-label">Your avatar</label><div class="tm-avpick" id="jav"><button type="button" class="tm-avopt is-on" data-av="">' + esc(initials(info.name || 'You')) + '</button>' + info.avatars.map(function (a) { return '<button type="button" class="tm-avopt" data-av="' + esc(a.url) + '"><img src="' + esc(a.url) + '" alt="" loading="lazy" /></button>'; }).join('') + '</div>' : '') +
      '<label class="tm-label">Password</label>' + pwField('jw', 'At least 8 characters', 'new-password') +
      '<label class="tm-row" style="margin-top:16px;font-size:13.5px;color:var(--muted);align-items:flex-start;gap:10px"><input type="checkbox" id="jok" style="margin-top:3px" /> <span>I will keep client work and this app private, and I agree to the First Digitals employee policy (you can read it in the app any time).</span></label>' +
      '<div class="tm-err" id="jerr"></div><button class="tm-btn tm-btn--red tm-btn--block" type="submit">' + (info.kind === 'invite' ? 'Join the team' : 'Send my request') + '</button></form>' +
      '<div class="tm-switch"><button type="button" id="tolog">I already have an account</button></div>');
    $('#tolog').onclick = function () { renderLogin(); };
    $('#jsk').addEventListener('click', function (e) { var b = e.target.closest('[data-sk]'); if (!b) return; var k = b.dataset.sk, i = sel.indexOf(k); if (i >= 0) sel.splice(i, 1); else sel.push(k); b.classList.toggle('is-on', i < 0); });
    var jav = $('#jav'); if (jav) jav.addEventListener('click', function (e) { var b = e.target.closest('[data-av]'); if (!b) return; avatar = b.dataset.av; $$('.tm-avopt', jav).forEach(function (x) { x.classList.toggle('is-on', x === b); }); });
    $('#jn').addEventListener('input', function () { var b = jav && jav.querySelector('[data-av=""]'); if (b) b.textContent = initials(this.value || 'You'); });
    $('#jf').addEventListener('submit', async function (e) {
      e.preventDefault(); var err = $('#jerr');
      if (!sel.length) { err.textContent = 'Pick at least one skill.'; return; }
      if (!$('#jok').checked) { err.textContent = 'Please tick the box to agree.'; return; }
      var b = $('#jf button[type=submit]'); busy(b, true);
      try {
        await api('/api/team/register', { method: 'POST', quiet: true, body: { invite: Q.get('invite') || '', join: Q.get('join') || '', name: $('#jn').value, email: $('#je').value, phone: $('#jp').value, password: $('#jw').value, skills: sel, avatar: avatar } });
        history.replaceState(null, '', '/team/'); start();
      } catch (x) { err.textContent = x.message; busy(b, false); }
    });
  }
  function renderPending() {
    stopPolls();
    var me = state.me || {};
    authShell('<div class="tm-wait">' + av(me.name, me.avatar, 'tm-av--xl') + '<h1 class="tm-h1">Almost there, ' + esc(first(me.name) || 'friend') + '</h1>' +
      '<p class="tm-sub"><span class="tm-pulse"></span>&nbsp; Your request is with the admin. This page opens by itself once you are approved.</p>' +
      '<div class="tm-row" style="justify-content:center;gap:8px;margin-top:18px;flex-wrap:wrap"><button class="tm-btn tm-btn--ghost" id="wpol">' + ic('book', 18) + 'Read the employee policy</button><button class="tm-btn tm-btn--ghost" id="wout">' + ic('out', 18) + 'Log out</button></div></div>');
    $('#wpol').onclick = openPolicy; $('#wout').onclick = logout;
    timers.home = setInterval(async function () { try { var r = await api('/api/team/me', { quiet: true }); if (r.status === 'active') { stopPolls(); start(); } } catch (_) {} }, 15000);
  }
  function renderOff() { authShell('<h1 class="tm-h1">Account paused</h1><p class="tm-sub">Your account is paused for now. Please contact the admin.</p><div class="tm-switch"><button type="button" id="oout">Log out</button></div>'); $('#oout').onclick = logout; }
  function renderGone(exit) {
    if (window.FDTeamFX && exit && (exit.reason || exit.letter) && !sessionStorage.getItem('fdGoneSeen')) { sessionStorage.setItem('fdGoneSeen', '1'); FDTeamFX.farewell({ title: 'We have to say goodbye', line: exit.reason || exit.note || '', letter: exit.letter || '' }); }
    authShell('<h1 class="tm-h1">This account is closed</h1><p class="tm-sub">' + esc((exit && exit.note) || 'Your time with the First Digitals team has ended. Thank you for your work.') + '</p>' + (exit && exit.letter ? '<details class="tm-in__full" style="text-align:left;margin-top:14px"><summary>Read the letter</summary><div style="white-space:pre-wrap">' + esc(exit.letter) + '</div></details>' : '') + '<div class="tm-switch"><button type="button" id="gout">Log out</button></div>');
    $('#gout').onclick = logout;
  }
  async function logout() { stopPolls(); if (window.FDCall) FDCall.stop(); await api('/api/team/logout', { method: 'POST', quiet: true }).catch(function () {}); state = Object.assign(state, { me: null, data: null, chat: null, ai: null, team: null }); renderLogin(); }

  // ============================================================
  // SHELL
  // ============================================================
  var TAB_LABEL = { today: 'Today', work: 'Work', chats: 'Chats', reviews: 'Reviews', ai: 'AI', leads: 'Leads', arena: 'Arena' };
  // Task 59: the Leads System tab, only for workers the admin switched on (no code needed)
  async function checkLeads() {
    var on = false;
    try { var r = await fetch('/api/fdl/me', { credentials: 'same-origin' }); var j = await r.json(); on = j.kind === 'worker' && !j.denied; } catch (_) { return; }
    var had = TABS.indexOf('leads') >= 0;
    if (on === had) return;
    TABS = on ? BASE_TABS.concat('leads', 'arena') : BASE_TABS.slice(); // Task 68: the Arena uses the same switch
    if (!on && (state.tab === 'leads' || state.tab === 'arena')) setTab('today'); else if (state.data) renderNav();
  }
  function renderLeadsSys() {
    if ($('#tmLeadsFrame')) return;
    main.innerHTML = '<div class="tm-leadsys"><iframe id="tmLeadsFrame" title="Leads System" src="/leads-system?embed=1" allow="clipboard-write"></iframe></div>';
  }
  function renderArena() {
    if ($('#tmArenaFrame')) return;
    main.innerHTML = '<div class="tm-leadsys"><iframe id="tmArenaFrame" title="Arena" src="/arena?embed=1" allow="clipboard-write; microphone; autoplay"></iframe></div>';
  }
  function badges() {
    var d = state.data || {}; var b = {};
    b.today = (d.inbox || []).length;
    b.chats = (d.clients || []).reduce(function (n, c) { return n + (c.unread || 0); }, 0) + (d.teamUnread || 0) + ((d.dm && d.dm.unread) || 0);
    b.today = (d.inbox || []).length + ((d.dm && d.dm.mine) || []).filter(function (n) { return n.late || n.status === 'stuck'; }).length;
    b.reviews = (d.reviews || []).filter(function (r) { return r.status === 'open' && !r.mine && !r.comments.some(function (c) { return c.by === state.me.id; }); }).length + (d.reviews || []).filter(function (r) { return r.status === 'open' && r.mine && r.comments.length; }).length;
    return b;
  }
  function renderNav() {
    var b = badges();
    var html = TABS.map(function (t) { return '<button type="button" data-tab="' + t + '" class="' + (state.tab === t ? 'is-on' : '') + '"><span class="tm-bar__ic">' + ic(t, 21) + '</span><span>' + TAB_LABEL[t] + '</span>' + (b[t] ? '<span class="tm-badge">' + (b[t] > 99 ? '99+' : b[t]) + '</span>' : '') + '</button>'; }).join('');
    $('#tmBar').innerHTML = html; $('#tmBar').hidden = false;
    $('#tmRail').innerHTML = html + '<div class="tm-rail__foot">' + ic('star', 16) + ' Your score counts how fast and how well you deliver, fairly across skills. Ask the AI how to raise it.</div>';
    $('#tmRail').hidden = false;
    var n = b.today + b.chats + b.reviews;
    document.title = (n ? '(' + n + ') ' : '') + 'FD Team';
    if (navigator.setAppBadge) { try { n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (_) {} }
  }
  ['#tmBar', '#tmRail'].forEach(function (s) { $(s).addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); }); });
  var PALETTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7.2" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/></svg>';
  function renderTop() {
    var me = state.me;
    if (window.FDLook) FDLook.fromAccount(me.look);
    $('#tmTopRight').innerHTML = '<button class="tm-me" type="button" id="meBtn">' + av(me.name, me.avatar, 'tm-av--sm') + '<span class="tm-me__name">' + esc(first(me.name)) + '</span></button>' +
      '<div class="tm-menu" id="meMenu" hidden><button data-m="profile">' + ic('user', 18) + 'My profile</button><button data-m="pay">' + ic('star', 18) + 'Pay and rewards</button><button data-m="meetings">' + ic('team', 18) + 'Meetings</button><button data-m="policy">' + ic('book', 18) + 'Employee policy</button>' +
      (state.me.hr ? '<button data-m="leave">' + ic('cal', 18) + 'Set leave or holiday</button>' : '') +
      (window.FDLook ? '<button data-m="look">' + PALETTE + 'Appearance</button>' : '') +
      (window.FDApp ? '<button data-m="app">' + ic('bell', 18) + 'App and notifications</button>' : '') + '<hr /><button data-m="logout">' + ic('out', 18) + 'Log out</button></div>';
    var menu = $('#meMenu');
    $('#meBtn').onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; };
    menu.onclick = function (e) {
      var b = e.target.closest('[data-m]'); if (!b) return; menu.hidden = true;
      var m = b.dataset.m;
      if (m === 'profile') openProfile(); if (m === 'pay') openPay(); if (m === 'meetings') openMeetings(); if (m === 'policy') openPolicy(); if (m === 'leave') openLeave(); if (m === 'app') FDApp.openSettings(); if (m === 'look' && window.FDLook) FDLook.open(); if (m === 'logout') logout();
    };
  }
  document.addEventListener('click', function (e) { var m = $('#meMenu'); if (m && !m.hidden && !e.target.closest('#meMenu')) m.hidden = true; });

  function setTab(t, opt) {
    if (TABS.indexOf(t) < 0) t = 'today';
    var changed = state.tab !== t; state.tab = t;
    if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
    if (t !== 'chats') { clearInterval(timers.chat); timers.chat = 0; }
    document.body.classList.toggle('tm-on-leads', t === 'leads' || t === 'arena');
    renderNav(); renderPanel(opt);
    if (changed) window.scrollTo(0, 0);
  }
  function renderPanel(opt) {
    if (!state.data) return;
    var t = state.tab;
    if (t === 'today') renderToday();
    else if (t === 'work') renderWork();
    else if (t === 'chats') renderChats(opt);
    else if (t === 'reviews') renderReviews();
    else if (t === 'ai') renderAI(opt);
    else if (t === 'leads') renderLeadsSys();
    else if (t === 'arena') renderArena();
  }
  async function refresh(silent) {
    try {
      var d = await api('/api/team/home');
      state.data = d; state.me = d.me;
      await loadHr();
      renderNav();
      // keep typing and open chats undisturbed
      var typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && main.contains(document.activeElement);
      if (!silent || (!typing && (state.tab === 'today' || state.tab === 'work' || state.tab === 'reviews') && $('#tmSheet').hidden)) renderPanel({ keep: true });
      if (state.tab === 'chats' && !state.chat) renderChats({ keep: true });
    } catch (_) {}
  }

  // ============================================================
  // TODAY
  // ============================================================
  function needHtml(t) { var m = String(t || '').match(/^([^:]{3,60}:)\s*([\s\S]*)$/); return m ? '<b>' + esc(m[1]) + '</b> ' + linkify(m[2]) : linkify(t); }
  function inboxCard(r) {
    var mood = /^Client is unhappy/.test(r.need) || r.mood === 'upset' ? 'upset' : /^(Client is pleased|Good news)/.test(r.need) ? 'happy' : /^Client sent details/.test(r.need) ? 'info' : '';
    var c = (state.data.clients || []).find(function (k) { return k.id === r.clientId; }) || {};
    return '<div class="tm-card tm-in' + (mood ? ' tm-in--' + mood : '') + '" data-in="' + r.id + '">' +
      '<div class="tm-in__head">' + av(r.client, c.avatar, 'tm-av--c' + (c.golden ? ' tm-av--gold' : '')) + '<div class="tm-grow"><div class="tm-in__who tm-ell">' + esc(r.client) + '</div><div class="tm-in__meta">' + esc([r.projectTitle, r.skillName].filter(Boolean).join(' · ')) + ' · ' + ago(r.at) + '</div></div>' +
      (r.urgent ? '<span class="tm-chip tm-chip--bad">' + ic('flag', 13) + 'Urgent</span>' : '') + (r.deadline ? '<span class="tm-chip tm-chip--warn">' + ic('clock', 13) + esc(r.deadline) + '</span>' : '') + '</div>' +
      '<div class="tm-in__need">' + needHtml(r.need) + '</div>' +
      (r.work && r.work.length ? '<div class="tm-in__work">' + r.work.map(function (w) { return w.link ? '<a class="tm-wk" href="' + esc(w.link) + '" target="_blank" rel="noopener">' + ic('play', 14) + esc(w.title) + '</a>' : '<button type="button" class="tm-wk" data-item="' + w.id + '">' + ic('work', 14) + esc(w.title) + '</button>'; }).join('') + '</div>' : '') +
      (r.file ? '<div>' + FDFiles.bubble(r.file) + '</div>' : '') + (r.voiceUrl ? '<audio controls preload="none" src="' + esc(r.voiceUrl) + '" style="width:100%;max-width:320px;height:36px"></audio>' : '') +
      (r.full && r.full !== r.part ? '<details class="tm-in__full"><summary>What the client wrote</summary>' + linkify(r.full) + '</details>' : '') +
      '<div class="tm-in__acts"><button class="tm-btn tm-btn--red tm-btn--sm" data-reply="' + r.clientId + '">' + ic('chats', 16) + 'Reply</button><button class="tm-btn tm-btn--ghost tm-btn--sm" data-draft="' + r.clientId + '">' + ic('ai', 16) + 'Help me reply</button><button class="tm-btn tm-btn--ghost tm-btn--sm" data-done="' + r.id + '">' + ic('check', 16) + 'Done</button></div></div>';
  }
  function taskRow(t) {
    var d = dueInfo(t);
    return '<div class="tm-task" data-item="' + t.itemId + '" style="cursor:pointer"><span class="tm-task__dot ' + (t.change ? 'is-late' : d.cls) + '">' + ic(t.change ? 'flag' : 'clock', 18) + '</span>' +
      '<div style="min-width:0"><div class="tm-task__t tm-ell">' + esc(t.title) + (t.change ? ' <span class="tm-chip tm-chip--bad">Changes</span>' : '') + '</div><div class="tm-task__m tm-ell">' + esc(t.client) + ' · ' + fmtH(t.allowedH) + ' allowed</div></div>' +
      '<div class="tm-time ' + d.cls + '"><b>' + esc(d.big || '—') + '</b>' + esc(d.cls === 'is-late' ? 'past due' : 'left') + '<div class="tm-bar2 ' + d.cls + '"><i style="width:' + (100 - d.pct) + '%"></i></div></div></div>';
  }
  function renderToday() {
    var d = state.data, me = state.me, s = d.score || {};
    var clock = (d.tasks || []).filter(function (t) { return t.briefReady && !t.submitted; }).sort(function (a, b) { return (b.change ? 1 : 0) - (a.change ? 1 : 0) || (a.dueAt || 9e15) - (b.dueAt || 9e15); });
    var waiting = (d.tasks || []).filter(function (t) { return !t.briefReady; });
    var dueToday = clock.filter(function (t) { return t.dueAt && t.dueAt - Date.now() < 24 * 3600000; }).length;
    var sc = s.score != null ? s.score : null;
    var ringC = sc == null ? 'var(--panel3)' : sc >= 85 ? 'var(--ok)' : sc >= 65 ? 'var(--warn)' : 'var(--bad)';
    main.innerHTML = '<div class="tm-panel">' +
      '<div class="tm-hero"><div style="position:relative;z-index:1"><div class="tm-hero__hi">' + greet() + '</div><div class="tm-hero__name">' + esc(first(me.name)) + '</div><div class="tm-hero__roles">' + me.roles.map(function (r) { return '<span class="tm-chip">' + esc(r) + '</span>'; }).join('') + '</div>' +
      (sc != null && s.rank ? '<p class="tm-sub" style="margin-top:10px">Number <b style="color:var(--text)">' + s.rank + '</b> of ' + s.of + ' this month</p>' : '<p class="tm-sub" style="margin-top:10px">' + esc((d.tips || [])[0] || '') + '</p>') + '</div>' +
      '<div class="tm-ring" style="--p:' + (sc || 0) + ';--c:' + ringC + '"><b>' + (sc == null ? '—' : sc) + '<small>Score</small></b></div></div>' +
      '<div class="tm-stats"><div class="tm-stat"><b>' + clock.length + '</b><span>On the clock</span></div><div class="tm-stat"><b' + (dueToday ? ' style="color:var(--warn)"' : '') + '>' + dueToday + '</b><span>Due in 24 h</span></div><div class="tm-stat"><b>' + (s.points || 0) + '</b><span>Work points</span></div><div class="tm-stat"><b>' + (s.done ? Math.round(100 * s.onTime / s.done) + '%' : '—') + '</b><span>On time</span></div></div>' +
      (d.away ? '<div class="tm-away">' + ic('cal', 20) + '<span>You are on ' + esc(d.away.kind) + ' until <b>' + esc(d.away.until) + '</b>. ' + (d.away.cover ? esc(d.away.cover) + ' is covering your work. ' : '') + 'Your clock and score are paused.</span></div>' : '') +
      (d.busy ? '<div class="tm-away tm-busy">' + ic('clock', 20) + '<span class="tm-grow">Auto-reply is on until <b>' + esc(d.busy.text || busyTime(d.busy.until)) + '</b>. Anyone who messages you directly is told you\'ll attend to them later.</span><button type="button" class="tm-btn tm-btn--ghost tm-btn--sm" data-busy-off>Turn off</button></div>' : '') +
      hrStrip() +
      '<form class="tm-ask" id="askF"><span style="color:var(--blue)">' + ic('ai', 20) + '</span><input id="askI" placeholder="Ask the AI: what do I need to do now?" autocomplete="off" /><button class="tm-ib tm-ib--send" type="submit" aria-label="Ask">' + ic('send', 18) + '</button></form>' +
      '<div class="tm-sec"><h3>For you <i>' + d.inbox.length + '</i></h3>' + (d.inbox.length ? '<span class="tm-muted" style="font-size:12.5px">The AI sorted these from client messages</span>' : '') + '</div>' +
      (d.inbox.length ? d.inbox.map(inboxCard).join('') : '<div class="tm-card tm-empty">' + ic('inbox', 34) + 'Nothing waiting. When a client writes about your work, the AI puts it here and tells you exactly what is needed.</div>') +
      dmTodayHtml() +
      '<div id="tmWs">' + wsHtml() + '</div>' +
      '<div class="tm-sec"><h3>On the clock <i>' + clock.length + '</i></h3>' + (clock.length > 6 ? '<button class="tm-btn tm-btn--ghost tm-btn--sm" data-tab-go="work">See all</button>' : '') + '</div>' +
      (clock.length ? '<div class="tm-card">' + clock.slice(0, 6).map(taskRow).join('') + '</div>' : '<div class="tm-card tm-empty">' + (waiting.length ? 'No piece is on the clock yet. ' + waiting.length + ' piece' + (waiting.length > 1 ? 's are' : ' is') + ' waiting for the client\'s brief.' : 'No open pieces right now.') + '</div>') +
      (waiting.length ? '<div class="tm-sec"><h3>Waiting for brief <i>' + waiting.length + '</i></h3></div><div class="tm-card">' + waiting.slice(0, 4).map(function (t) { return '<div class="tm-task" data-item="' + t.itemId + '" style="cursor:pointer"><span class="tm-task__dot">' + ic('inbox', 18) + '</span><div style="min-width:0"><div class="tm-task__t tm-ell">' + esc(t.title) + '</div><div class="tm-task__m tm-ell">' + esc(t.client) + ' · needs ' + esc((t.missing || []).join(', ') || 'the brief') + '</div></div><span class="tm-chip tm-chip--warn">Ask</span></div>'; }).join('') + '</div>' : '') +
      (d.leaderboard && d.leaderboard.length ? '<div class="tm-sec"><h3>Team this month</h3></div><div class="tm-lb">' + d.leaderboard.slice(0, 5).map(function (r) { return '<div class="tm-lb__r' + (r.id === me.id ? ' is-me' : '') + '"><span class="tm-lb__n">' + r.rank + '</span>' + av(r.name, r.avatar, 'tm-av--sm') + '<span class="tm-ell" style="font-weight:600">' + esc(r.id === me.id ? 'You' : r.name) + '</span><span class="tm-lb__s">' + r.score + '</span></div>'; }).join('') + '</div>' : '') +
      (me.hr ? hrDeskBlock() + hrLeaveBlock() : '') +
      '</div>';
    $('#askF').addEventListener('submit', function (e) { e.preventDefault(); var q = $('#askI').value.trim() || 'What do I need to do now?'; setTab('ai', { ask: q }); });
    loadWs();
  }
  // workspaces the admin shared with me (Task 45)
  function wsHtml() {
    var l = state.ws || []; if (!l.length) return '';
    return '<div class="tm-sec"><h3>Shared with you <i>' + l.length + '</i></h3></div><div class="tm-card">' + l.map(function (p) {
      return '<a class="tm-task" href="/workspaces/#' + esc(p.id) + '" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:12px"><span style="width:52px;height:34px;border-radius:8px;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:.9;font-size:9.5px;font-weight:900;flex:none" aria-hidden="true">' + (p.template === 'same-script' ? '<b>SAME</b><b style="color:#ff2d1e">SCRIPT</b>' : '<b style="color:#ff9a90">FILES</b>') + '</span><span style="flex:1;min-width:0"><b>' + esc(p.name) + '</b><br><span class="tm-muted" style="font-size:12.5px">Workspace · ' + p.files + ' files · ' + (p.level === 'edit' ? 'you can add files' : 'view only') + '</span></span>' + ic('play', 16) + '</a>';
    }).join('') + '</div>';
  }
  function loadWs() {
    if (state.wsAt && Date.now() - state.wsAt < 60000) return;
    state.wsAt = Date.now();
    fetch('/api/team/workspaces', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
      state.ws = j.projects || []; var box = $('#tmWs'); if (box) box.innerHTML = wsHtml();
    }).catch(function () {});
  }
  function busyTime(ms) { var d = new Date(ms), now = new Date(); var t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === now.toDateString() ? t : 'tomorrow, ' + t; }
  document.addEventListener('click', function (e) { var j = e.target.closest('[data-join-call]'); if (j) joinCall(j.dataset.joinCall); });
  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-busy-off]'); if (!b) return; busy(b, true);
    try { await api('/api/team/status', { method: 'POST', body: { off: true } }); state.data.busy = null; toast('Auto-reply is off'); renderPanel({ keep: true }); }
    catch (err) { toast(err.message, true); busy(b, false); }
  });
  function dmTodayHtml() {
    var dm = state.data.dm || {}; var mine = dm.mine || []; var stuck = (dm.waiting || []).filter(function (n) { return n.status === 'stuck'; });
    var all = mine.concat(stuck); if (!all.length) return '';
    return '<div class="tm-sec"><h3>From your private chats <i>' + all.length + '</i></h3><span class="tm-muted" style="font-size:12.5px">The AI read your chats so nothing gets missed</span></div><div class="tm-card">' +
      all.slice(0, 5).map(function (n) {
        var p = ((dm.people || []).find(function (x) { return x.id === n.with; })) || { name: n.withName };
        return '<div class="tm-task tm-dmn' + (n.late ? ' is-late' : '') + (n.status === 'stuck' ? ' is-stuck' : '') + '">' + personAv(p, 'tm-av--sm') + '<div style="min-width:0" class="tm-grow"><div class="tm-task__t" style="white-space:normal">' + esc(n.text) + '</div><div class="tm-task__m">' + esc(first(n.withName)) + ' · ' + esc(n.ago) + (n.item ? ' · ' + esc(n.item.title) : '') + '</div>' + (n.tip ? '<div class="tm-dmn__tip">' + ic('ai', 12) + esc(n.tip) + '</div>' : '') + '</div><button class="tm-btn tm-btn--ghost tm-btn--sm" data-reply="p:' + esc(n.with) + '">' + ic('chats', 15) + 'Open</button></div>';
      }).join('') + '</div>';
  }
  function hrLeaveBlock() {
    var l = state.data.leaves || [];
    return '<div class="tm-sec"><h3>Leave and holidays</h3><button class="tm-btn tm-btn--ghost tm-btn--sm" data-act="leave">' + ic('cal', 16) + 'Set leave</button></div>' +
      (l.length ? '<div class="tm-card">' + l.map(function (x) { return '<div class="tm-task"><span class="tm-task__dot">' + ic('cal', 18) + '</span><div><div class="tm-task__t">' + esc(x.name) + ' · ' + esc(x.kind) + '</div><div class="tm-task__m">' + esc(x.from) + ' to ' + esc(x.until) + ' · cover: ' + esc(x.cover.map(function (c) { return c.name + ' (' + c.skillName + ')'; }).join(', ') || 'none') + '</div></div><button class="tm-btn tm-btn--ghost tm-btn--sm" data-unleave="' + x.id + '">Cancel</button></div>'; }).join('') + '</div>' : '<div class="tm-card tm-empty">No one is away.</div>');
  }

  // global clicks inside the panel
  main.addEventListener('click', async function (e) {
    var t = e.target;
    var b;
    if ((b = t.closest('[data-tab-go]'))) return setTab(b.dataset.tabGo);
    if ((b = t.closest('[data-item]')) && !t.closest('a')) return openItem(b.dataset.item);
    if ((b = t.closest('[data-reply]'))) return openChat(b.dataset.reply);
    if ((b = t.closest('[data-draft]'))) return draftReply(b.dataset.draft, b);
    if ((b = t.closest('[data-done]'))) {
      var card = b.closest('.tm-in'); if (card) card.classList.add('is-gone');
      try { await api('/api/team/routed/' + b.dataset.done + '/done', { method: 'POST' }); state.data.inbox = state.data.inbox.filter(function (r) { return r.id !== b.dataset.done; }); setTimeout(function () { renderNav(); renderPanel(); }, 260); }
      catch (err) { toast(err.message, true); if (card) card.classList.remove('is-gone'); }
      return;
    }
    if ((b = t.closest('[data-act="leave"]'))) return openLeave();
    if ((b = t.closest('[data-hr]'))) { var a = b.dataset.hr; if (a === 'block') return openBlocker(); if (a === 'call') return openStartCall(); if (a === 'pay') return openPay(); if (a === 'meetings') return openMeetings(); }
    if ((b = t.closest('[data-join]'))) return joinCall(b.dataset.join);
    if ((b = t.closest('[data-notice]'))) return openNotice(b.dataset.notice);
    if ((b = t.closest('[data-fixb]'))) { var note = b.dataset.mine ? '' : (prompt('What did you do to fix it? (optional)') || ''); busy(b, true); try { await api('/api/team/hr/blockers/' + b.dataset.fixb + '/fix', { method: 'POST', body: { note: note } }); toast('Marked as fixed'); await loadHr(); renderPanel(); } catch (err) { busy(b, false); toast(err.message, true); } return; }
    if ((b = t.closest('[data-hrcase]'))) return openHrCase(b.dataset.hrcase);
    if ((b = t.closest('[data-unleave]'))) { if (!confirm('Cancel this leave?')) return; try { await api('/api/team/leave/' + b.dataset.unleave, { method: 'DELETE' }); toast('Leave cancelled'); refresh(); } catch (err) { toast(err.message, true); } }
  });
  async function draftReply(clientId, btn) {
    busy(btn, true);
    try {
      var r = await api('/api/team/ai', { method: 'POST', body: { q: 'help me reply' } });
      busy(btn, false);
      state.ai = null;
      if (r.answer && r.answer.draft) openChat(r.answer.clientId || clientId, r.answer.draft); else toast(r.answer ? r.answer.text : 'No draft right now.');
    } catch (err) { busy(btn, false); toast(err.message, true); }
  }

  // ============================================================
  // WORK
  // ============================================================
  function statusChip(it) {
    var m = { planned: ['Planned', ''], working: ['In progress', 'tm-chip--blue'], delivered: ['With client', 'tm-chip--warn'], approved: ['Approved', 'tm-chip--ok'], changes: ['Changes asked', 'tm-chip--bad'] }[it.status] || [it.status, ''];
    if (it.review && it.review.status === 'open' && it.status !== 'delivered' && it.status !== 'approved') m = ['In team review', 'tm-chip--red'];
    return '<span class="tm-chip ' + m[1] + '">' + esc(m[0]) + '</span>';
  }
  function allItems() {
    var out = [];
    (state.data.clients || []).forEach(function (c) { c.projects.forEach(function (p) { p.items.forEach(function (it) { out.push({ c: c, p: p, it: it }); }); }); });
    return out;
  }
  function renderWork() {
    var test = function (f, it) {
      if (f === 'mine') return it.mine && it.status !== 'approved';
      if (f === 'brief') return it.mine && !it.briefReady;
      if (f === 'changes') return it.status === 'changes';
      if (f === 'done') return it.status === 'approved' || it.status === 'delivered';
      return true;
    };
    var pass = function (x) { return test(state.workFilter, x.it); };
    var counts = { mine: 0, brief: 0, changes: 0, done: 0, all: 0 };
    allItems().forEach(function (x) { Object.keys(counts).forEach(function (k) { if (test(k, x.it)) counts[k]++; }); });
    var body = (state.data.clients || []).map(function (c) {
      var projs = c.projects.map(function (p) {
        var items = p.items.filter(function (it) { return pass({ c: c, p: p, it: it }); });
        if (!items.length) return '';
        return '<div class="tm-proj"><div class="tm-proj__t"><span>' + esc(p.title) + '</span><span>' + p.items.filter(function (i) { return i.status === 'approved'; }).length + '/' + p.items.length + ' done</span></div>' +
          items.map(function (it) {
            var d = dueInfo(it);
            return '<div class="tm-item' + (it.mine ? '' : ' is-other') + '" data-item="' + it.id + '"><div style="min-width:0"><div class="tm-item__t">' + esc(it.title) + ' ' + statusChip(it) + (it.mine ? '' : ' <span class="tm-chip">' + esc(it.workers.join(', ') || 'Not assigned') + '</span>') + '</div>' +
              '<div class="tm-item__m">' + esc(it.skillName) + ' · week ' + it.week + ' · ' + (it.briefReady ? fmtH(it.allowedH) + ' allowed' : 'waiting for brief') + '</div></div>' +
              (it.status === 'approved' ? '<span class="tm-chip tm-chip--ok">' + ic('check', 13) + '</span>' : it.briefReady && it.mine && it.status !== 'delivered' ? '<div class="tm-time ' + d.cls + '"><b>' + esc(d.big || '—') + '</b>' + (d.cls === 'is-late' ? 'past due' : 'left') + '</div>' : '') + '</div>';
          }).join('') + '</div>';
      }).join('');
      if (!projs) return '';
      return '<div class="tm-card tm-client"><div class="tm-client__head">' + av(c.name, c.avatar, 'tm-av--c' + (c.golden ? ' tm-av--gold' : '')) + '<div class="tm-grow"><div class="tm-client__name">' + esc(c.name) + '</div><div class="tm-in__meta">' + (c.golden ? 'Golden client · ' : '') + c.projects.length + ' project' + (c.projects.length > 1 ? 's' : '') + '</div></div><button class="tm-btn tm-btn--ghost tm-btn--sm" data-reply="' + c.id + '">' + ic('chats', 16) + 'Chat</button></div>' + projs + '</div>';
    }).join('');
    var L = { mine: 'My work', brief: 'Waiting for brief', changes: 'Changes', done: 'With client / done', all: 'Everything' };
    main.innerHTML = '<div class="tm-panel"><h1 class="tm-h1">Work</h1><p class="tm-sub" style="margin-bottom:14px">Every piece on your clients\' roadmaps. Tap one to see the brief, your time and send it for review.</p>' +
      '<div class="tm-filter" id="wf">' + Object.keys(L).map(function (k) { return '<button type="button" data-wf="' + k + '" class="' + (state.workFilter === k ? 'is-on' : '') + '">' + L[k] + ' · ' + counts[k] + '</button>'; }).join('') + '</div>' +
      (body || '<div class="tm-card tm-empty">' + ic('work', 34) + (state.workFilter === 'mine' ? 'No open work for you right now. The admin adds you to client projects.' : 'Nothing here.') + '</div>') + '</div>';
    $('#wf').addEventListener('click', function (e) { var b = e.target.closest('[data-wf]'); if (!b) return; state.workFilter = b.dataset.wf; renderWork(); });
  }
  function findItem(id) { return allItems().find(function (x) { return x.it.id === id; }); }
  function openItem(id) {
    var x = findItem(id);
    if (!x) { var t = (state.data.tasks || []).find(function (k) { return k.itemId === id; }); if (!t) return toast('This piece is not on your list.', true); }
    var c = x.c, p = x.p, it = x.it, d = dueInfo(it);
    var canSend = it.mine && it.status !== 'approved';
    var body = openSheet('<div class="tm-row" style="padding-right:40px">' + av(c.name, c.avatar, 'tm-av--c' + (c.golden ? ' tm-av--gold' : '')) + '<div class="tm-grow"><div class="tm-in__meta">' + esc(c.name) + ' · ' + esc(p.title) + ' · week ' + it.week + '</div><h2 class="tm-h2" style="font-size:20px;margin-top:2px">' + esc(it.title) + '</h2></div></div>' +
      '<div class="tm-row" style="margin-top:10px;flex-wrap:wrap;gap:6px">' + statusChip(it) + '<span class="tm-chip">' + esc(it.skillName) + '</span>' + (it.workers.length ? '<span class="tm-chip">' + ic('team', 13) + esc(it.workers.join(', ')) + '</span>' : '') + '</div>' +
      (it.change ? '<div class="tm-change"><b>The client asked for changes:</b><br />' + linkify(it.change) + '</div>' : '') +
      (it.briefReady ? '<div class="tm-brief tm-brief--ok">' + ic('check', 16) + ' <b>Brief complete.</b> ' + (it.startAt ? 'Your time started ' + ago(new Date(it.startAt).toISOString()) + '.' : '') + '</div>'
        : '<div class="tm-brief tm-brief--wait"><b>Waiting for the client.</b> The clock starts once they send:<ul>' + (it.missing || []).map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' + (it.ask ? '<div class="tm-ask2" id="askTxt">' + esc(it.ask) + '</div><div class="tm-row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button class="tm-btn tm-btn--red tm-btn--sm" id="askSend">' + ic('send', 15) + 'Send to client</button><button class="tm-btn tm-btn--ghost tm-btn--sm" id="askEdit">Edit first</button></div>' : '') + '</div>') +
      '<div class="tm-kv"><div><b>' + fmtH(it.allowedH) + '</b><span>Time allowed</span></div><div><b' + (d.cls === 'is-late' ? ' style="color:var(--bad)"' : d.cls === 'is-soon' ? ' style="color:var(--warn)"' : '') + '>' + (it.dueAt ? esc(d.big) : '—') + '</b><span>' + (d.cls === 'is-late' ? 'Past due' : 'Time left') + '</span></div><div><b>' + fmtH(it.stdH) + '</b><span>Usual effort</span></div></div>' +
      (it.link ? '<a class="tm-wk" href="' + esc(it.link) + '" target="_blank" rel="noopener">' + ic('link', 14) + 'Last version sent</a>' : '') +
      (it.review ? '<p class="tm-sub" style="margin-top:10px">Team review: ' + esc(it.review.status) + ' · ' + it.review.comments + ' comment' + (it.review.comments === 1 ? '' : 's') + ' · <button class="tm-btn tm-btn--ghost tm-btn--sm" data-gorv>Open</button></p>' : '') +
      (canSend ? '<h3 class="tm-h2" style="margin-top:20px">' + (it.status === 'changes' ? 'Send the new version for review' : 'Send for team review') + '</h3><p class="tm-sub" style="font-size:13px;margin-top:4px">Your teammates can comment. You decide when it goes to the client.</p>' +
        '<div class="tm-drop" id="drop" style="margin-top:10px">' + ic('up', 26) + '<span><b>Tap to attach the file</b> or drop it here</span><small>Videos up to 100 MB, other files up to 10 MB. Bigger? Paste a Drive link below.</small></div><div id="fchip" style="margin-top:8px"></div>' +
        '<label class="tm-label">Or a link (Google Drive, Frame.io, Figma…)</label><input class="tm-input" id="rvLink" placeholder="https://" />' +
        '<label class="tm-label">Note for the team <span class="tm-muted" style="font-weight:500">(optional)</span></label><textarea class="tm-ta" id="rvNote" placeholder="What changed, what you want feedback on"></textarea>' +
        '<div class="tm-err" id="rvErr"></div><div class="tm-row" style="gap:8px;flex-wrap:wrap">' + (it.status === 'planned' ? '<button class="tm-btn tm-btn--ghost" id="startW">' + ic('play', 16) + 'I started</button>' : '') + '<button class="tm-btn tm-btn--red tm-grow" id="rvSend">' + ic('reviews', 18) + 'Send for review</button></div>' : ''), true);
    var gr = body.querySelector('[data-gorv]'); if (gr) gr.onclick = function () { closeSheet(); state.rvFilter = 'mine'; setTab('reviews'); };
    var as = $('#askSend', body); if (as) {
      as.onclick = async function () { busy(as, true); try { await api('/api/team/chat/' + c.id, { method: 'POST', body: { text: it.ask } }); toast('Sent to ' + first(c.name)); closeSheet(); } catch (err) { busy(as, false); toast(err.message, true); } };
      $('#askEdit', body).onclick = function () { closeSheet(); openChat(c.id, it.ask); };
    }
    if (!canSend) return;
    var file = null;
    var st = $('#startW', body); if (st) st.onclick = async function () { try { await api('/api/team/items/' + it.id + '/start', { method: 'POST' }); toast('Marked as in progress'); st.remove(); refresh(true); } catch (err) { toast(err.message, true); } };
    var drop = $('#drop', body), fin = $('#tmFile');
    function setFile(f) { var e = FDFiles.check(f); if (e) { $('#rvErr', body).textContent = e; return; } file = f; $('#rvErr', body).textContent = ''; $('#fchip', body).innerHTML = FDFiles.chip(f); }
    drop.onclick = function () { fin.accept = FDFiles.ACCEPT; fin.value = ''; fin.onchange = function () { if (fin.files[0]) setFile(fin.files[0]); }; fin.click(); };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('is-over'); };
    drop.ondragleave = function () { drop.classList.remove('is-over'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('is-over'); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); };
    $('#fchip', body).onclick = function (e) { if (e.target.closest('[data-fdf-remove]')) { file = null; $('#fchip', body).innerHTML = ''; } };
    $('#rvSend', body).onclick = async function () {
      var btn = this, link = $('#rvLink', body).value.trim(), note = $('#rvNote', body).value.trim(), err = $('#rvErr', body);
      if (!file && !link) { err.textContent = 'Attach the file or paste a link.'; return; }
      busy(btn, true, 'Sending');
      try {
        var up = null;
        if (file) up = await FDFiles.upload(file, { signUrl: '/api/team/upload-sign', localUrl: '/api/team/files', onProgress: function (p) { $('#fchip', body).innerHTML = FDFiles.chip(file, p); } });
        await api('/api/team/reviews', { method: 'POST', body: { itemId: it.id, link: link, note: note, file: up } });
        closeSheet(); toast('Sent for team review'); state.rvFilter = 'mine'; await refresh(); setTab('reviews');
      } catch (x) { err.textContent = x.message; busy(btn, false); }
    };
  }

  // ============================================================
  // CHATS
  // ============================================================
  // Task 54: the admin can set a group picture for the team chat
  function groupAvHtml(cls) { var g = state.data && state.data.groupAvatar; return g ? '<span class="tm-av ' + cls + '" style="background:var(--red-grad)"><img src="' + esc(g) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'" /></span>' : '<span class="tm-av ' + cls + '" style="background:var(--red-grad)">' + ic('team', 18) + '</span>'; }
  function renderChats(opt) {
    opt = opt || {};
    var d = state.data;
    var key = state.chat ? state.chat.key : null;
    var list = '<button class="tm-citem' + (key === 'team' ? ' is-on' : '') + '" data-chat="team">' + groupAvHtml('tm-av--ai') + '<div class="tm-grow"><div class="tm-citem__n"><span>Team chat</span></div><div class="tm-citem__p tm-ell">Everyone on the team and the admin</div></div>' + (d.teamUnread ? '<span class="tm-citem__u">' + d.teamUnread + '</span>' : '') + '</button>' +
      dmListHtml(key) + ((d.clients || []).length ? '<div class="tm-clabel">Clients</div>' : '') +
      (d.clients || []).map(function (c) {
        var last = c.last;
        return '<button class="tm-citem' + (key === c.id ? ' is-on' : '') + '" data-chat="' + c.id + '">' + av(c.name, c.avatar, 'tm-av--c' + (c.golden ? ' tm-av--gold' : '')) + '<div class="tm-grow" style="min-width:0"><div class="tm-citem__n"><span class="tm-ell">' + esc(c.name) + '</span><small>' + (c.lastAt ? ago(c.lastAt) : '') + '</small></div><div class="tm-citem__p tm-ell">' + (last ? esc(last.who) + ': ' + esc(last.text) : 'No messages yet') + '</div></div>' + (c.unread ? '<span class="tm-citem__u">' + c.unread + '</span>' : '') + '</button>';
      }).join('');
    if (opt.keep && $('#clist')) { $('#clist').innerHTML = list; return; }
    main.innerHTML = '<div class="tm-panel">' + liveBanner() + '<div class="tm-chats' + (key ? ' is-open' : '') + '" id="chats"><div class="tm-card tm-clist" id="clist">' + list + '</div><div class="tm-card tm-thread" id="thread">' + (key ? '' : '<div class="tm-empty" style="margin:auto">' + ic('chats', 34) + 'Pick a chat. Client chats are shared with the studio: the client sees every reply as First Digitals.</div>') + '</div></div></div>';
    $('#clist').addEventListener('click', function (e) { var b = e.target.closest('[data-chat]'); if (!b) return; openChat(b.dataset.chat); });
    if (key) loadThread(opt.draft);
  }
  // ---------- private chats ----------
  function personAv(p, cls) { return p.admin ? '<span class="tm-av ' + (cls || '') + '" style="background:var(--red-grad)">FD</span>' : av(p.name, p.avatar, cls); }
  function dmListHtml(key) {
    var dm = state.data.dm || { people: [] }; var ppl = dm.people || [];
    if (!ppl.length) return '';
    return '<div class="tm-clabel">Private chats</div>' + ppl.map(function (p) {
      var k = 'p:' + p.id;
      var sub = p.last ? (p.last.mine ? 'You: ' : '') + p.last.text : (p.admin ? 'First Digitals admin' : (p.hr ? 'HR · ' : '') + (p.roles || []).filter(function (r) { return r !== 'HR'; }).map(function (r) { var k2 = (state.data.skillsList || []).find(function (x) { return x.id === r; }); return k2 ? k2.role : r; }).join(', '));
      return '<button class="tm-citem' + (key === k ? ' is-on' : '') + '" data-chat="' + k + '">' + personAv(p) + '<div class="tm-grow" style="min-width:0"><div class="tm-citem__n"><span class="tm-ell" style="flex:1;min-width:0">' + esc(p.name) + (p.hr ? ' <span class="tm-chip" style="padding:1px 6px;font-size:10px">HR</span>' : '') + '</span>' + (p.busy ? '<span class="tm-chip tm-chip--busy" style="flex:none" title="Auto-reply is on until ' + esc(p.busy.text) + '">Busy</span>' : '') + '<small>' + (p.lastAt ? ago(p.lastAt) : '') + '</small></div><div class="tm-citem__p tm-ell">' + esc(sub || '') + '</div></div>' +
        (p.needs ? '<span class="tm-citem__ai" title="The AI found something you need to do">' + ic('ai', 13) + p.needs + '</span>' : '') + (p.unread ? '<span class="tm-citem__u">' + p.unread + '</span>' : '') + '</button>';
    }).join('');
  }
  function dmPerson(key) { var id = String(key).slice(2); return ((state.data.dm && state.data.dm.people) || []).find(function (p) { return p.id === id; }) || null; }
  function needsHtml(nd, name) {
    nd = nd || { mine: [], waiting: [] };
    if (!nd.mine.length && !nd.waiting.length) return '';
    var count = Math.min(nd.mine.length, 4) + Math.min(nd.waiting.length, 3);
    if (state.needOpen == null) state.needOpen = window.innerWidth >= 900; // phones start folded so the chat keeps its room
    var open = state.needOpen || count === 1;
    return '<div class="tm-need' + (open ? '' : ' is-folded') + '"><button type="button" class="tm-need__h" data-needtoggle' + (count === 1 ? ' disabled' : '') + '>' + ic('ai', 14) + '<span class="tm-grow">What is needed</span>' + (count > 1 ? '<i class="tm-need__n">' + count + '</i><span class="tm-need__more">' + (open ? 'Hide' : 'Show all') + '</span>' : '') + '</button>' +
      nd.mine.slice(0, 4).map(function (n) { return '<div class="tm-need__r' + (n.late ? ' is-late' : '') + '"><b>For you</b><span class="tm-grow">' + esc(n.text) + (n.tip ? '<small>' + esc(n.tip) + '</small>' : '') + '</span></div>'; }).join('') +
      nd.waiting.slice(0, 3).map(function (n) { return '<div class="tm-need__r is-wait' + (n.status === 'stuck' ? ' is-stuck' : '') + '"><b>' + (n.status === 'stuck' ? 'Stuck' : 'Waiting') + '</b><span class="tm-grow">' + esc(n.text) + (n.tip ? '<small>' + esc(n.tip) + '</small>' : '') + '</span></div>'; }).join('') + '</div>';
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-needtoggle]'); if (!b || b.disabled) return; state.needOpen = !state.needOpen; drawNeeds(); });
  function drawNeeds() { var box = $('#needBox'); if (box && state.chat && state.chat.data) box.innerHTML = needsHtml(state.chat.data.needs); }
  function openChat(key, draft) {
    state.chat = { key: key, data: null };
    if (state.tab !== 'chats') { state.tab = 'chats'; history.replaceState(null, '', '#chats'); renderNav(); window.scrollTo(0, 0); }
    renderChats({ draft: draft });
  }
  async function loadThread(draft) {
    var key = state.chat.key, th = $('#thread');
    th.innerHTML = '<div class="tm-loading" style="min-height:200px"><span class="tm-spin"></span></div>';
    try {
      var data = key === 'team' ? await api('/api/team/thread/team') : /^p:/.test(key) ? await api('/api/team/dm/' + key.slice(2)) : await api('/api/team/chat/' + key);
      if (!state.chat || state.chat.key !== key) return;
      state.chat.data = data;
      drawThread(draft);
      if (/^p:/.test(key)) { var pp = dmPerson(key); if (pp && pp.unread) { state.data.dm.unread = Math.max(0, (state.data.dm.unread || 0) - pp.unread); pp.unread = 0; renderNav(); renderChats({ keep: true }); } }
      if (key === 'team') api('/api/team/seen', { method: 'POST', body: { key: 'team' } }).then(function () { state.data.teamUnread = 0; renderNav(); renderChats({ keep: true }); }).catch(function () {});
      else { var c = state.data.clients.find(function (k) { return k.id === key; }); if (c) { c.unread = 0; renderNav(); renderChats({ keep: true }); } }
      clearInterval(timers.chat); timers.chat = setInterval(pollThread, 6000);
    } catch (err) { th.innerHTML = '<div class="tm-empty">' + esc(err.message) + '</div>'; }
  }
  async function pollThread() {
    if (!state.chat || document.hidden) return;
    var key = state.chat.key;
    try {
      var data = key === 'team' ? await api('/api/team/thread/team') : /^p:/.test(key) ? await api('/api/team/dm/' + key.slice(2)) : await api('/api/team/chat/' + key);
      if (!state.chat || state.chat.key !== key) return;
      var old = state.chat.data.messages, nw = data.messages;
      var needsChanged = JSON.stringify(data.needs || null) !== JSON.stringify(state.chat.data.needs || null);
      if (nw.length !== old.length || (nw.length && nw[nw.length - 1].id !== old[old.length - 1].id) || JSON.stringify(data.inbox || []) !== JSON.stringify(state.chat.data.inbox || []) || needsChanged) { state.chat.data = data; drawMessages(true); drawFor(); drawNeeds(); }
    } catch (_) {}
  }
  // the chat that is open, as the call buttons need it (Task 56)
  function callThread() {
    var k = state.chat && state.chat.key; if (!k) return null;
    return k === 'team' ? { type: 'team' } : /^p:/.test(k) ? { type: 'dm', with: k.slice(2) } : { type: 'client', clientId: k };
  }
  function msgHtml(m, prev, isTeam, client) {
    var day = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString() ? '<div class="tm-day">' + dayLabel(m.at) + '</div>' : '';
    if (m.chatCall && window.FDCall) return day + FDCall.note(m, callThread());
    if (m.from === 'system' || m.auto || m.kind === 'sent' && !isTeam) return day + '<div class="tm-msg tm-msg--sys"><div class="tm-msg__b">' + esc(m.text) + (m.callId && Date.now() - Date.parse(m.at) < 3 * 3600000 ? ' <button type="button" class="tm-btn tm-btn--red tm-btn--sm" style="margin-left:6px" data-join-call="' + esc(m.callId) + '">Join</button>' : '') + '</div></div>';
    var body = (m.text ? '<div class="tm-msg__b">' + linkify(m.text) + '</div>' : '') + (m.file ? FDFiles.bubble(m.file) : '') + (m.voiceUrl ? (window.FDVoice ? '<div class="tm-msg__b tm-msg__b--voice">' + FDVoice.bubble(m.voiceUrl, m.voiceSec) + '</div>' : '<audio controls preload="none" src="' + esc(m.voiceUrl) + '" style="width:240px;max-width:100%;height:36px"></audio>') : '');
    if (isTeam) {
      if (m.mine) return day + '<div class="tm-msg tm-msg--me">' + body + '<div class="tm-msg__m">' + clock(m.at) + '</div></div>';
      var adm = m.from === 'admin';
      return day + '<div class="tm-msg tm-msg--them"><div class="tm-msg__row">' + (adm ? '<span class="tm-av tm-av--sm">FD</span>' : av(m.who, m.avatar, 'tm-av--sm')) + '<div style="display:flex;flex-direction:column;gap:3px;min-width:0">' + body + '</div></div><div class="tm-msg__m" style="padding-left:40px"><b>' + esc(m.who) + '</b>' + (m.hr ? '<span class="tm-chip" style="padding:1px 6px;font-size:10px">HR</span>' : '') + clock(m.at) + '</div></div>';
    }
    if (m.from === 'client') return day + '<div class="tm-msg tm-msg--them"><div class="tm-msg__row">' + av(client.name, client.avatar, 'tm-av--sm tm-av--c') + '<div style="display:flex;flex-direction:column;gap:3px;min-width:0">' + body + '</div></div><div class="tm-msg__m" style="padding-left:40px">' + clock(m.at) + (m.via === 'email' ? ' · by email' : '') + '</div></div>';
    var who = m.mine ? 'You' : m.byAdmin ? 'Admin' : m.who + (m.bySkill ? ' · ' + m.bySkill : '');
    return day + '<div class="tm-msg ' + (m.mine ? 'tm-msg--me' : 'tm-msg--studio') + '">' + body + '<div class="tm-msg__m"><b>' + esc(who) + '</b>' + clock(m.at) + (m.mine || m.byAdmin || m.who ? (m.seen ? ' · Seen' : '') : '') + '</div></div>';
  }
  function drawThread(draft) {
    var key = state.chat.key, data = state.chat.data, th = $('#thread');
    var isDm = /^p:/.test(key); var isTeam = key === 'team' || isDm;
    var c = data.client; var P = data.person;
    th.innerHTML = '<div class="tm-thread__bar"><button class="tm-thread__back" id="thBack" aria-label="Back">' + ic('back', 22) + '</button>' +
      (isDm ? personAv(P) + '<div class="tm-grow" style="min-width:0"><div class="tm-h2 tm-ell">' + esc(P.name) + (P.hr ? ' <span class="tm-chip" style="padding:1px 6px;font-size:10px">HR</span>' : '') + '</div><div class="tm-in__meta tm-ell">' + ic('lock', 12) + ' Private chat</div></div>'
        : isTeam ? groupAvHtml('') + '<div class="tm-grow" style="min-width:0"><div class="tm-h2 tm-ell">Team chat</div><div class="tm-in__meta tm-ell">' + (state.data.team || []).length + ' people</div></div><div class="tm-stack">' + (state.data.team || []).slice(0, 5).map(function (w) { return av(w.name, w.avatar); }).join('') + '</div>'
        : av(c.name, c.avatar, 'tm-av--c' + (c.golden ? ' tm-av--gold' : '')) + '<div class="tm-grow" style="min-width:0"><div class="tm-h2 tm-ell">' + esc(c.name) + '</div><div class="tm-in__meta tm-ell">' + esc(data.projects.map(function (p) { return p.title; }).join(' · ')) + '</div></div>') + (window.FDCall && (!isDm || P.active) ? FDCall.buttons(callThread()) : '') + (isDm && P.active && window.FDTeamCall ? '<button type="button" class="tm-lookbtn" id="pCall" title="Private work meeting (the AI keeps notes)" aria-label="Private work meeting with ' + esc(first(P.name)) + '">' + ic('cal', 19) + '</button>' : '') + (window.FDLook ? '<button type="button" class="tm-lookbtn" data-fd-look title="Chat colour and pattern" aria-label="Chat colour and pattern">' + PALETTE + '</button>' : '') + '</div>' +
      (isDm && data.call ? '<div class="tm-thread__note tm-thread__note--call">' + ic('video', 16) + '<span class="tm-grow">' + (data.call.by === state.me.id ? 'Your private work call is waiting for ' + esc(first(P.name)) + '.' : esc(data.call.byName) + ' is calling you on a private work call.') + '</span><button type="button" class="tm-btn tm-btn--red tm-btn--sm" id="pJoin" data-id="' + esc(data.call.id) + '">' + (data.call.by === state.me.id ? 'Rejoin' : 'Join') + '</button></div>' : '') +
      (isDm && P.busy ? '<div class="tm-thread__note tm-thread__note--busy">' + ic('clock', 14) + '<span>' + esc(first(P.name)) + ' is ' + esc(P.busy.label || 'busy') + ' right now (until about ' + esc(P.busy.text) + '). Your message will still get to them, and they\'ll reply later.</span></div>' : '') +
      (isDm ? '<div class="tm-thread__note tm-thread__note--dm">' + ic('lock', 14) + '<span>Only you and ' + esc(first(P.name)) + ' see this chat. The FD AI reads it to help the work along and keep things respectful.</span></div><div id="needBox" class="tm-needwrap"></div>'
        : isTeam ? '' : '<div class="tm-thread__note">' + ic('eye', 14) + '<span>The client sees every reply as <b>First Digitals</b>. Your name stays inside the team.</span></div><div id="forBox"></div>') +
      '<div class="tm-list" id="mlist"></div>' +
      (isTeam ? '' : '<div class="tm-sugg"><button type="button" id="sgDraft">' + ic('ai', 13) + ' Draft a reply</button></div>') +
      '<div class="tm-chipbox" id="chipbox"></div>' +
      '<form class="tm-compose" id="cmp"><button type="button" class="tm-ib" id="cAttach" aria-label="Send a document, photo or video" title="Send a document, photo or video">' + ic('clip', 19) + '</button><textarea id="cText" rows="1" placeholder="' + (isDm ? (P.active ? 'Message ' + esc(first(P.name)) : esc(first(P.name)) + ' is no longer on the team') : isTeam ? 'Message the team' : 'Reply to ' + esc(first(c.name))) + '"' + (isDm && !P.active ? ' disabled' : '') + '></textarea><button class="tm-ib tm-ib--send" type="submit" aria-label="Send">' + ic('send', 18) + '</button></form>';
    $('#thBack').onclick = function () { state.chat = null; clearInterval(timers.chat); renderChats(); };
    if ($('#pCall')) $('#pCall').onclick = function () { openWorkCall(P); };
    if (window.FDCall) FDCall.refresh();
    if ($('#pJoin')) $('#pJoin').onclick = function () { joinCall(this.dataset.id); };
    drawMessages(); drawFor(); drawNeeds();
    var ta = $('#cText'), file = null;
    if (draft) { ta.value = draft; setTimeout(function () { ta.focus(); }, 50); }
    var grow = function () { ta.style.height = 'auto'; ta.style.height = Math.min(150, ta.scrollHeight) + 'px'; }; ta.addEventListener('input', grow); grow();
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && (window.matchMedia('(min-width: 960px)').matches || (window.FDLook && FDLook.enterSends()))) { e.preventDefault(); $('#cmp').requestSubmit(); } });
    $('#cAttach').onclick = function () { var b = this; FDFiles.pick(b, function (f) { file = f; $('#chipbox').innerHTML = FDFiles.chip(f); ta.focus(); }, { input: $('#tmFile'), onError: function (m) { toast(m, true); } }); };
    $('#chipbox').onclick = function (e) { if (e.target.closest('[data-fdf-remove]')) { file = null; $('#chipbox').innerHTML = ''; } };
    var sg = $('#sgDraft'); if (sg) sg.onclick = async function () {
      busy(sg, true);
      try { var r = await api('/api/team/ai', { method: 'POST', body: { q: 'help me reply to ' + first(c.name) } }); state.ai = null; if (r.answer.draft) { ta.value = r.answer.draft; grow(); ta.focus(); } else toast(r.answer.text.slice(0, 140)); }
      catch (err) { toast(err.message, true); }
      busy(sg, false);
    };
    $('#cmp').addEventListener('submit', async function (e) {
      e.preventDefault();
      var text = ta.value.trim(); if (!text && !file) return;
      var btn = $('#cmp button[type=submit]'); busy(btn, true);
      try {
        var up = null;
        if (file) up = await FDFiles.upload(file, { signUrl: '/api/team/upload-sign', localUrl: '/api/team/files', onProgress: function (p) { $('#chipbox').innerHTML = FDFiles.chip(file, p); } });
        var r = await api(isDm ? '/api/team/dm/' + key.slice(2) : isTeam ? '/api/team/thread/team' : '/api/team/chat/' + key, { method: 'POST', body: { text: text, file: up } });
        ta.value = ''; grow(); file = null; $('#chipbox').innerHTML = '';
        state.chat.data.messages.push(r.message); if (r.auto) state.chat.data.messages.push(r.auto);
        if (isDm && r.needs) { state.chat.data.needs = r.needs; drawNeeds(); var pp = dmPerson(key); if (pp) { pp.last = { mine: true, text: (text || 'File').slice(0, 110) }; pp.lastAt = r.message.at; pp.needs = r.needs.mine.length; } }
        if (!isTeam) { state.chat.data.inbox = []; state.data.inbox = (state.data.inbox || []).filter(function (x) { return x.clientId !== key; }); renderNav(); drawFor(); }
        drawMessages(true);
      } catch (err) { toast(err.message, true); }
      busy(btn, false); ta.focus();
    });
    // voice notes (Task 57)
    if (window.FDVoice && !(isDm && !P.active)) FDVoice.attach($('#cmp'), {
      toast: function (m) { toast(m, true); },
      upload: async function (f) { return (await FDFiles.upload(f, { signUrl: '/api/team/upload-sign', localUrl: '/api/team/files' })).url; },
      send: async function (url, sec) {
        var r = await api(isDm ? '/api/team/dm/' + key.slice(2) : isTeam ? '/api/team/thread/team' : '/api/team/chat/' + key, { method: 'POST', body: { voiceUrl: url, voiceSec: sec } });
        if (!state.chat || state.chat.key !== key) return;
        state.chat.data.messages.push(r.message); if (r.auto) state.chat.data.messages.push(r.auto);
        if (isDm) { var pp = dmPerson(key); if (pp) { pp.last = { mine: true, text: 'Voice note' }; pp.lastAt = r.message.at; } }
        drawMessages('force'); toast('Voice note sent');
      }
    });
  }
  function drawMessages(stick) {
    var l = $('#mlist'); if (!l) return;
    var near = l.scrollHeight - l.scrollTop - l.clientHeight < 120;
    var data = state.chat.data, isTeam = state.chat.key === 'team' || /^p:/.test(state.chat.key);
    var ms = data.messages;
    l.innerHTML = ms.length ? ms.map(function (m, i) { return msgHtml(m, ms[i - 1], isTeam, data.client || {}); }).join('') : '<div class="tm-empty" style="margin:auto">No messages yet. Say hello.</div>';
    if (!stick || near || stick === 'force') l.scrollTop = l.scrollHeight;
  }
  function drawFor() {
    var box = $('#forBox'); if (!box) return;
    var inbox = state.chat.data.inbox || [];
    box.innerHTML = inbox.length ? '<div class="tm-for">' + inbox.slice(0, 3).map(function (r) { return '<div class="tm-for__r"><b>For you</b><span class="tm-grow">' + needHtml(r.need) + '</span><button class="tm-btn tm-btn--ghost tm-btn--sm" data-fdone="' + r.id + '">' + ic('check', 14) + '</button></div>'; }).join('') + '</div>' : '';
    box.onclick = async function (e) {
      var b = e.target.closest('[data-fdone]'); if (!b) return;
      try { await api('/api/team/routed/' + b.dataset.fdone + '/done', { method: 'POST' }); state.chat.data.inbox = inbox.filter(function (r) { return r.id !== b.dataset.fdone; }); state.data.inbox = state.data.inbox.filter(function (r) { return r.id !== b.dataset.fdone; }); drawFor(); renderNav(); } catch (err) { toast(err.message, true); }
    };
  }

  // ============================================================
  // REVIEWS
  // ============================================================
  function rvCard(r) {
    var me = state.me;
    var work = (r.file ? FDFiles.bubble(r.file) : '') + (r.link ? '<a class="tm-wk" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + ic('link', 14) + 'Open the work</a>' : '');
    var who = r.mine ? 'You' : r.byName;
    var author = (state.data.team || []).find(function (w) { return w.id === r.by; }) || {};
    return '<div class="tm-card tm-rv' + (r.status === 'sent' ? ' is-sent' : '') + '" data-rv="' + r.id + '"><div class="tm-rv__head">' + av(r.byName, r.mine ? me.avatar : author.avatar) + '<div class="tm-grow" style="min-width:0"><div class="tm-rv__t tm-ell">' + esc(r.title) + (r.version > 1 ? ' <span class="tm-chip">v' + r.version + '</span>' : '') + '</div><div class="tm-in__meta">' + esc(who) + ' · ' + esc(r.client) + ' · ' + esc(r.skillName) + ' · ' + ago(r.at) + '</div></div>' +
      (r.status === 'sent' ? '<span class="tm-chip tm-chip--ok">' + ic('check', 13) + 'Sent</span>' : '<span class="tm-chip tm-chip--red">In review</span>') + '</div>' +
      (r.note ? '<div class="tm-rv__note" style="margin-top:12px">' + linkify(r.note) + '</div>' : '') + '<div class="tm-rv__work">' + work + '</div>' +
      (r.comments.length ? '<div>' + r.comments.map(function (c) { var w = (state.data.team || []).find(function (x) { return x.id === c.by; }) || {}; return '<div class="tm-cm">' + (c.admin ? '<span class="tm-av tm-av--sm">FD</span>' : av(c.byName, c.by === me.id ? me.avatar : w.avatar, 'tm-av--sm')) + '<div class="tm-cm__b"><b>' + esc(c.by === me.id ? 'You' : c.admin ? 'Admin' : c.byName) + '</b>' + (c.hr ? '<span class="tm-chip" style="padding:1px 6px;font-size:10px">HR · suggestion</span> ' : '') + (c.ok ? '<span class="tm-cm__ok">' + ic('check', 13) + ' </span>' : '') + linkify(c.text) + '<small>' + ago(c.at) + '</small></div></div>'; }).join('') + '</div>' : '') +
      (r.status === 'open' ? '<form class="tm-rv__add" data-cform="' + r.id + '"><input class="tm-input" placeholder="' + (r.mine ? 'Reply to the team' : 'Suggest an improvement') + '" style="padding:10px 12px" /><button class="tm-ib" type="submit" aria-label="Send">' + ic('send', 17) + '</button></form>' +
        '<div class="tm-rv__acts">' + (r.mine ? '<button class="tm-btn tm-btn--red" data-rvsend="' + r.id + '">' + ic('send', 16) + 'Send to client</button><button class="tm-btn tm-btn--ghost tm-btn--sm" data-rvback="' + r.id + '">Take back</button><span class="tm-muted" style="font-size:12.5px">You decide the final version.</span>'
          : '<button class="tm-btn tm-btn--ok tm-btn--sm" data-rvok="' + r.id + '">' + ic('check', 15) + 'Looks good</button>') + '</div>' : (r.sentByName ? '<p class="tm-sub" style="font-size:12.5px;margin-top:8px">Sent to the client by ' + esc(r.sentByName) + ' · ' + ago(r.sentAt) + '</p>' : ''));
  }
  function renderReviews() {
    var all = state.data.reviews || [], me = state.me;
    var F = { todo: function (r) { return r.status === 'open' && !r.mine; }, mine: function (r) { return r.mine && r.status === 'open'; }, sent: function (r) { return r.status === 'sent'; } };
    var L = { todo: 'For you to look at', mine: 'My work in review', sent: 'Sent' };
    var list = all.filter(F[state.rvFilter]);
    main.innerHTML = '<div class="tm-panel"><h1 class="tm-h1">Reviews</h1><p class="tm-sub" style="margin-bottom:14px">Work is checked by the team before the client sees it. Suggest, don\'t overrule: the person who made it presses "Send to client".</p>' +
      '<div class="tm-filter" id="rf">' + Object.keys(L).map(function (k) { return '<button type="button" data-rf="' + k + '" class="' + (state.rvFilter === k ? 'is-on' : '') + '">' + L[k] + ' · ' + all.filter(F[k]).length + '</button>'; }).join('') + '</div>' +
      (list.length ? list.map(rvCard).join('') : '<div class="tm-card tm-empty">' + ic('reviews', 34) + (state.rvFilter === 'mine' ? 'Nothing of yours in review. Open a piece in Work and send it for review.' : state.rvFilter === 'todo' ? 'No teammate work to look at right now.' : 'Nothing sent this week yet.') + '</div>') + '</div>';
    $('#rf').addEventListener('click', function (e) { var b = e.target.closest('[data-rf]'); if (!b) return; state.rvFilter = b.dataset.rf; renderReviews(); });
    $$('[data-cform]').forEach(function (f) {
      f.addEventListener('submit', async function (e) { e.preventDefault(); var inp = f.querySelector('input'), v = inp.value.trim(); if (!v) return; try { var r = await api('/api/team/reviews/' + f.dataset.cform + '/comment', { method: 'POST', body: { text: v } }); replaceRv(r.review); } catch (err) { toast(err.message, true); } });
    });
  }
  function replaceRv(rv) { var i = state.data.reviews.findIndex(function (x) { return x.id === rv.id; }); if (i >= 0) state.data.reviews[i] = rv; renderNav(); renderReviews(); }
  main.addEventListener('click', async function (e) {
    var b;
    if ((b = e.target.closest('[data-rvok]'))) { try { var r = await api('/api/team/reviews/' + b.dataset.rvok + '/comment', { method: 'POST', body: { ok: true, text: '' } }); replaceRv(r.review); toast('Thanks for the review'); } catch (err) { toast(err.message, true); } }
    if ((b = e.target.closest('[data-rvsend]'))) {
      if (!confirm('Send this to the client now? They will be notified.')) return;
      busy(b, true);
      try { var r2 = await api('/api/team/reviews/' + b.dataset.rvsend + '/send', { method: 'POST' }); confetti(); toast('Sent to the client'); replaceRv(r2.review); refresh(true); } catch (err) { busy(b, false); toast(err.message, true); }
    }
    if ((b = e.target.closest('[data-rvback]'))) { if (!confirm('Take this back from review?')) return; try { await api('/api/team/reviews/' + b.dataset.rvback + '/withdraw', { method: 'POST' }); state.data.reviews = state.data.reviews.filter(function (x) { return x.id !== b.dataset.rvback; }); renderNav(); renderReviews(); } catch (err) { toast(err.message, true); } }
  });
  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box = document.createElement('div'); box.className = 'tm-confetti';
    var cols = ['#ff2d1e', '#f2c94c', '#ffffff', '#5fd896', '#c81e1e'];
    for (var i = 0; i < 70; i++) { var p = document.createElement('i'); p.style.left = Math.random() * 100 + '%'; p.style.background = cols[i % cols.length]; p.style.animationDelay = (Math.random() * 0.5) + 's'; p.style.animationDuration = (1.2 + Math.random() * 0.9) + 's'; p.style.transform = 'rotate(' + Math.random() * 360 + 'deg)'; box.appendChild(p); }
    document.body.appendChild(box); setTimeout(function () { box.remove(); }, 2600);
  }

  // ============================================================
  // AI
  // ============================================================
  var SUGG = ['What do I need to do now?', 'How much time do I have?', 'What did the client say?', 'What is the brief missing?', 'Help me reply', 'What is my score?', 'Can HR override my work?', 'How does leave work?'];
  async function renderAI(opt) {
    opt = opt || {};
    main.innerHTML = '<div class="tm-panel"><div class="tm-card tm-ai"><div class="tm-ai__head"><span class="tm-av tm-av--ai tm-av--lg">' + ic('ai', 22, ' style="color:#fff"') + '</span><div class="tm-grow"><div class="tm-h2">FD AI</div><div class="tm-in__meta">Knows your work, your time, your clients\' messages and the policy. Only you see this chat.</div></div></div>' +
      '<div class="tm-list" id="alist"><div class="tm-loading" style="min-height:120px"><span class="tm-spin"></span></div></div>' +
      '<div class="tm-sugg" id="asugg">' + SUGG.map(function (s) { return '<button type="button">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<form class="tm-compose" id="aform"><textarea id="aText" rows="1" placeholder="Ask anything about your work"></textarea><button class="tm-ib tm-ib--send" type="submit" aria-label="Ask">' + ic('send', 18) + '</button></form></div></div>';
    $('#asugg').onclick = function (e) { var b = e.target.closest('button'); if (b) ask(b.textContent); };
    var ta = $('#aText');
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#aform').requestSubmit(); } });
    $('#aform').addEventListener('submit', function (e) { e.preventDefault(); var q = ta.value.trim(); if (q) { ta.value = ''; ask(q); } });
    if (!state.ai) { try { state.ai = (await api('/api/team/thread/ai')).messages; } catch (_) { state.ai = []; } }
    drawAI();
    if (opt.ask) ask(opt.ask);
  }
  function relayHtml(m) {
    if (!m.relay || !m.relay.messages) return '';
    var sent = m.relaySent || {};
    return '<div class="tm-relay">' + m.relay.messages.map(function (x, i) {
      var st = sent[x.to] || sent.all;
      return '<div class="tm-relay__c" data-rid="' + esc(m.id) + '" data-to="' + esc(x.to) + '"><div class="tm-relay__to">' + ic(x.to === 'team' ? 'team' : 'chats', 14) + ' To ' + esc(x.to === 'team' ? 'Team chat' : x.name) + '</div>' +
        (st ? '<div class="tm-relay__t">' + esc(x.text) + '</div><div class="tm-relay__st">' + (st === 'cancelled' ? 'Not sent.' : 'Sent ✓') + '</div>'
          : '<textarea class="tm-input tm-relay__in" rows="3">' + esc(x.text) + '</textarea><div class="tm-relay__b"><button type="button" class="tm-btn tm-btn--red tm-btn--sm" data-relay-send>' + ic('send', 14) + 'Send' + (m.relay.messages.length > 1 ? ' to ' + esc(first(x.name)) : '') + '</button>' + (i === m.relay.messages.length - 1 ? '<button type="button" class="tm-btn tm-btn--ghost tm-btn--sm" data-relay-cancel>Cancel</button>' : '') + '</div>') + '</div>';
    }).join('') + '</div>';
  }
  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-relay-send],[data-relay-cancel]'); if (!b) return;
    var card = b.closest('.tm-relay__c'); var id = card.dataset.rid; var m = (state.ai || []).find(function (x) { return x.id === id; }); if (!m) return;
    if (b.hasAttribute('data-relay-cancel')) { m.relaySent = m.relaySent || {}; m.relay.messages.forEach(function (x) { if (!m.relaySent[x.to]) m.relaySent[x.to] = 'cancelled'; }); api('/api/team/ai/relay/' + encodeURIComponent(id), { method: 'POST', body: { to: 'all', cancel: true } }).catch(function () {}); drawAI(); return; }
    var to = card.dataset.to; var text = (card.querySelector('textarea').value || '').trim(); if (!text) return;
    busy(b, true);
    try {
      if (to === 'team') await api('/api/team/thread/team', { method: 'POST', body: { text: text } });
      else { var r = await api('/api/team/dm/' + encodeURIComponent(to), { method: 'POST', body: { text: text } }); if (r && r.auto) toast(r.auto.text.replace(/^🤖\s*/, '')); }
      m.relaySent = m.relaySent || {}; m.relaySent[to] = new Date().toISOString(); var x = m.relay.messages.find(function (k) { return k.to === to; }); if (x) x.text = text;
      api('/api/team/ai/relay/' + encodeURIComponent(id), { method: 'POST', body: { to: to } }).catch(function () {});
      drawAI(); if (!(r && r.auto)) toast('Sent');
    } catch (err) { busy(b, false); toast(err.message, true); }
  });
  function aiMsg(m) {
    if (m.mine) return '<div class="tm-msg tm-msg--me"><div class="tm-msg__b">' + esc(m.text) + '</div></div>';
    return '<div class="tm-msg tm-msg--ai"><div class="tm-msg__b">' + linkify(m.text) + '</div>' + relayHtml(m) + (m.draft && m.clientId ? '<button class="tm-btn tm-btn--ghost tm-btn--sm tm-ai__use" data-use="' + esc(m.clientId) + '" data-text="' + esc(m.draft) + '">' + ic('chats', 15) + 'Use in chat</button>' : '') + '<div class="tm-msg__m">FD AI · ' + clock(m.at) + '</div></div>';
  }
  function drawAI() {
    var l = $('#alist'); if (!l) return;
    l.innerHTML = state.ai.length ? state.ai.map(aiMsg).join('') : '<div class="tm-msg tm-msg--ai"><div class="tm-msg__b">Hi ' + esc(first(state.me.name)) + '. I keep track of your pieces, the time allowed for each, what clients asked for and what a brief is missing. Ask me "what do I need to do now?" to start.</div></div>';
    l.scrollTop = l.scrollHeight;
    l.onclick = function (e) { var b = e.target.closest('[data-use]'); if (b) openChat(b.dataset.use, b.dataset.text); };
  }
  async function ask(q) {
    state.ai = state.ai || [];
    state.ai.push({ id: 'tmp', mine: true, text: q, at: new Date().toISOString() });
    drawAI();
    var l = $('#alist'); l.insertAdjacentHTML('beforeend', '<div class="tm-msg tm-msg--ai" id="aiTyping"><div class="tm-msg__b"><span class="tm-spin tm-spin--sm"></span></div></div>'); l.scrollTop = l.scrollHeight;
    try { var r = await api('/api/team/ai', { method: 'POST', body: { q: q } }); state.ai.push(r.answer); if (/auto-reply/i.test(r.answer.text || '')) refresh(true); }
    catch (err) { state.ai.push({ text: err.message, at: new Date().toISOString() }); }
    drawAI();
  }

  // ============================================================
  // HR · MEETINGS · BLOCKERS · PAY (part 2)
  // ============================================================
  async function loadHr() {
    try { state.hr = await api('/api/team/hr/me', { quiet: true }); } catch (_) { return; }
    playEvents();
  }
  var played = {};
  function playEvents() {
    var ev = ((state.hr || {}).events || []).filter(function (e) { return !played[e.id]; });
    if (!ev.length || !window.FDTeamFX || document.querySelector('.fx')) return;
    var e = ev[0]; played[e.id] = 1;
    api('/api/team/hr/events/seen', { method: 'POST', body: { ids: [e.id] }, quiet: true }).catch(function () {});
    if (e.kind === 'notice') { toast(e.title + ': ' + e.line); return setTimeout(playEvents, 400); }
    FDTeamFX.celebrate({ kind: e.kind, title: e.title, line: e.line, rank: e.rank, of: e.of, button: e.kind === 'dubai' ? 'Pack your bags' : 'Keep going', onClose: function () { setTimeout(playEvents, 300); } });
  }
  function hrS() { return state.hr || { calls: [], notices: [], blockers: [], blockerKinds: [], meetings: [], holds: [] }; }
  function liveBanner() {
    var c = hrS().calls || [];
    return c.map(function (k) { var inIt = k.peers.length; return '<div class="tm-live"><span class="tm-live__dot"></span><div class="tm-grow" style="min-width:0"><div class="tm-live__t tm-ell">' + esc(k.title) + '</div><div class="tm-live__m tm-ell">' + esc(k.organizer) + ' · ' + (inIt ? inIt + ' in the meeting' : 'waiting for people') + '</div></div><button class="tm-btn tm-btn--red tm-btn--sm" data-join="' + k.id + '">' + ic('team', 16) + 'Join</button></div>'; }).join('');
  }
  function hrStrip() {
    var h = hrS(); var out = liveBanner();
    var fresh = (h.notices || []).filter(function (n) { return n.at && Date.now() - Date.parse(n.at) < 7 * 864e5; });
    fresh.slice(0, 2).forEach(function (n) {
      var good = /bonus|raise|dubai|skill-return/.test(n.kind);
      out += '<button type="button" class="tm-notice tm-notice--' + (good ? 'good' : 'warn') + '" data-notice="' + n.id + '"><span class="tm-notice__ic">' + ic(good ? 'star' : 'flag', 18) + '</span><span class="tm-grow" style="min-width:0;text-align:left"><b class="tm-ell" style="display:block">' + esc(n.title) + '</b><small class="tm-ell" style="display:block">' + esc(n.kind === 'warning' ? 'Warning from HR' : n.kind === 'penalty' ? 'Penalty' : n.kind === 'skill-pause' ? 'Skill paused for a month' : 'Good news') + ' · tap to read</small></span></button>';
    });
    (h.holds || []).forEach(function (x) { out += '<div class="tm-away">' + ic('pause', 20) + '<span><b>' + esc(x.skillName) + '</b> is paused until ' + esc(x.until) + '. Focus on your other skills. It comes back next month when your work is strong.</span></div>'; });
    var open = (h.blockers || []).filter(function (b) { return b.status === 'open'; });
    if (open.length) out += '<div class="tm-card tm-blk">' + open.map(function (b) { return '<div class="tm-blk__r"><span class="tm-blk__ic">' + ic('flag', 16) + '</span><div class="tm-grow" style="min-width:0"><div class="tm-blk__t">' + esc(b.label) + '</div><div class="tm-blk__m">' + esc(b.ownerName) + ' to fix · ' + (b.hoursOpen < 1 ? 'just now' : b.hoursOpen + ' h') + ' · your clock is paused for this</div></div><button class="tm-btn tm-btn--ghost tm-btn--sm" data-fixb="' + b.id + '" data-mine="1">' + ic('check', 15) + 'Fixed</button></div>'; }).join('') + '</div>';
    out += '<div class="tm-quick"><button type="button" data-hr="block">' + ic('flag', 18) + '<span>I\'m held up</span></button><button type="button" data-hr="call">' + ic('team', 18) + '<span>Start a meeting</span></button><button type="button" data-hr="pay">' + ic('star', 18) + '<span>Pay and rewards</span></button><button type="button" data-hr="meetings">' + ic('cal', 18) + '<span>Meetings</span></button></div>';
    return out;
  }
  function hrDeskBlock() {
    var d = hrS().hrDesk; if (!d) return '';
    var wk = d.week || {};
    return '<div class="tm-sec"><h3>HR desk</h3><span class="tm-muted" style="font-size:12.5px">Strategy meetings this week: ' + (wk.strategyMin || 0) + ' of ' + (wk.limit || 60) + ' min</span></div>' +
      (wk.focusDay ? '<div class="tm-away">' + ic('clock', 20) + '<span>Monday to Wednesday are focus days. Please do not hold status meetings ("what have you done this week"). Read the Work tab instead, it is always up to date.</span></div>' : '') +
      '<div class="tm-card"><div class="tm-in__meta" style="margin-bottom:8px">PEOPLE HELD UP BY HR <b>' + d.blockers.filter(function (b) { return b.owner === 'hr'; }).length + '</b></div>' +
      (d.blockers.length ? d.blockers.map(function (b) { return '<div class="tm-blk__r"><span class="tm-blk__ic' + (b.hoursOpen >= 24 ? ' is-late' : '') + '">' + ic('flag', 16) + '</span><div class="tm-grow" style="min-width:0"><div class="tm-blk__t">' + esc(b.workerName) + ': ' + esc(b.label) + '</div><div class="tm-blk__m tm-ell">' + esc(b.text) + ' · ' + esc(b.ownerName) + ' · ' + (b.hoursOpen < 1 ? 'just now' : b.hoursOpen + ' h open') + (b.hoursOpen >= 24 && b.owner === 'hr' ? ' · over 24 h' : '') + '</div></div>' + (b.owner === 'hr' ? '<button class="tm-btn tm-btn--red tm-btn--sm" data-fixb="' + b.id + '">' + ic('check', 15) + 'Fixed</button>' : '') + '</div>'; }).join('') : '<div class="tm-muted" style="font-size:13.5px">Nobody is held up. Fix payment, data and device problems within 24 hours, or the admin is told.</div>') + '</div>' +
      (d.warnings.length ? '<div class="tm-sec"><h3>Warnings to check <i>' + d.warnings.length + '</i></h3><span class="tm-muted" style="font-size:12.5px">You can approve warnings. The admin decides penalties.</span></div><div class="tm-card">' + d.warnings.map(function (c) { return '<button type="button" class="tm-task" data-hrcase="' + c.id + '" style="width:100%;text-align:left;background:none;border:0;color:inherit;cursor:pointer"><span class="tm-task__dot is-late">' + ic('flag', 18) + '</span><div style="min-width:0"><div class="tm-task__t tm-ell">' + esc(c.workerName) + ' · ' + esc(c.title) + '</div><div class="tm-task__m tm-ell">' + esc(c.reason) + '</div></div></button>'; }).join('') + '</div>' : '');
  }
  function openHrCase(id) {
    var c = ((hrS().hrDesk || {}).warnings || []).find(function (x) { return x.id === id; }); if (!c) return;
    var body = openSheet('<h2 class="tm-h1" style="padding-right:40px">' + esc(c.title) + '</h2><p class="tm-sub">' + esc(c.workerName) + '. The AI drafted this from what was written. Nothing is sent until you approve.</p>' +
      '<label class="tm-label">Why</label><div class="tm-card" style="font-size:14px;line-height:1.55">' + esc(c.reason) + '</div>' +
      '<label class="tm-label">Letter (you can edit it)</label><textarea class="tm-input" id="hcl" rows="10" style="height:auto;padding:12px;line-height:1.5">' + esc(c.letter) + '</textarea>' +
      '<div class="tm-err" id="hce"></div><div class="tm-row" style="gap:10px"><button class="tm-btn tm-btn--ghost tm-grow" id="hcd">Dismiss</button><button class="tm-btn tm-btn--red tm-grow" id="hca">Approve and send</button></div>');
    async function act(a, b) { busy(b, true); try { await api('/api/team/hr/cases/' + id + '/' + a, { method: 'POST', body: { letter: $('#hcl', body).value } }); closeSheet(); toast(a === 'approve' ? 'Warning sent' : 'Dismissed'); await loadHr(); renderPanel(); } catch (err) { busy(b, false); $('#hce', body).textContent = err.message; } }
    $('#hca', body).onclick = function () { act('approve', this); }; $('#hcd', body).onclick = function () { act('dismiss', this); };
  }
  function openNotice(id) {
    var n = (hrS().notices || []).find(function (x) { return x.id === id; }); if (!n) return;
    openSheet('<span class="tm-pill">' + esc(n.at ? new Date(n.at).toLocaleDateString() : '') + '</span><h2 class="tm-h1" style="margin-top:10px;padding-right:40px">' + esc(n.title) + '</h2><p class="tm-sub" style="white-space:pre-wrap">' + esc(n.reason) + '</p>' +
      (n.letter ? '<div class="tm-card" style="white-space:pre-wrap;font-size:14px;line-height:1.6;margin-top:14px">' + esc(n.letter) + '</div>' : '') +
      '<p class="tm-muted" style="font-size:13px;margin-top:14px">Something wrong? Reply in the team chat or ask the admin. HR can only warn; the admin has the final say.</p>');
  }
  function openBlocker() {
    var kinds = hrS().blockerKinds || [];
    var body = openSheet('<h2 class="tm-h1" style="padding-right:40px">What is holding you up?</h2><p class="tm-sub">Tell us early. While it is open, the 3-day rule does not count against you, and the person who must fix it is told.</p>' +
      '<div class="tm-kinds" id="bk">' + kinds.map(function (k, i) { return '<button type="button" data-k="' + k.kind + '" class="' + (i === 0 ? 'is-on' : '') + '">' + esc(k.label) + '<small>' + esc(k.owner === 'hr' ? 'HR fixes' : k.owner === 'admin' ? 'Admin fixes' : k.owner === 'client' ? 'Waiting on client' : k.owner === 'self' ? 'Your side' : 'Outside') + '</small></button>'; }).join('') + '<button type="button" data-k="other">Something else<small>Admin fixes</small></button></div>' +
      '<label class="tm-label">Say a bit more</label><textarea class="tm-input" id="bt" rows="3" style="height:auto;padding:12px" placeholder="For example: my data finished on Monday and the allowance has not been paid"></textarea>' +
      '<div class="tm-err" id="be"></div><button class="tm-btn tm-btn--red tm-btn--block" id="bs">Report it</button>');
    var kind = kinds[0] ? kinds[0].kind : 'other';
    $('#bk', body).onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; $$('#bk button', body).forEach(function (x) { x.classList.toggle('is-on', x === b); }); };
    $('#bs', body).onclick = async function () { var b = this; busy(b, true); try { await api('/api/team/hr/blockers', { method: 'POST', body: { kind: kind, text: $('#bt', body).value } }); closeSheet(); toast('Reported. They have been told.'); await loadHr(); renderPanel(); } catch (err) { busy(b, false); $('#be', body).textContent = err.message; } };
  }
  function openStartCall() {
    var team = (state.data.team || []).filter(function (w) { return w.status === 'active' && w.id !== state.me.id; });
    var dow = new Date().getDay(); var focus = dow >= 1 && dow <= 3;
    var body = openSheet('<h2 class="tm-h1" style="padding-right:40px">Start a meeting</h2><p class="tm-sub">Video with live captions. The AI reads the captions to keep notes and spot anything holding work up.</p>' +
      '<label class="tm-label">Title</label><input class="tm-input" id="ct" placeholder="For example: Plan for the December campaign" maxlength="80" />' +
      '<label class="tm-label">Kind</label><select class="tm-select" id="cy"><option value="other">Work talk</option><option value="strategy">Strategy (max 1 hour a week)</option><option value="one2one">One-to-one</option></select>' +
      '<label class="tm-label">Who</label><div class="tm-kinds" id="cw"><button type="button" data-w="all" class="is-on">Everyone</button>' + team.map(function (w) { return '<button type="button" data-w="' + w.id + '">' + esc(w.name) + '<small>' + esc((w.roles || []).join(', ')) + '</small></button>'; }).join('') + '</div>' +
      (state.me.hr && focus ? '<div class="tm-away" style="margin-top:12px">' + ic('clock', 20) + '<span>Today is a focus day. Status meetings are not allowed Monday to Wednesday. Keep it to strategy or a real problem.</span></div>' : '') +
      (!window.FDTeamCall || !FDTeamCall.captions ? '<p class="tm-muted" style="font-size:13px;margin-top:10px">Your browser cannot make live captions. You can type notes during the meeting instead. Chrome on Android or a computer works best.</p>' : '') +
      '<div class="tm-err" id="ce"></div><button class="tm-btn tm-btn--red tm-btn--block" id="cs">' + ic('team', 18) + 'Start now</button>');
    var who = ['all'];
    $('#cw', body).onclick = function (e) { var b = e.target.closest('[data-w]'); if (!b) return; if (b.dataset.w === 'all') who = ['all']; else { who = who.filter(function (x) { return x !== 'all'; }); var i = who.indexOf(b.dataset.w); if (i >= 0) who.splice(i, 1); else who.push(b.dataset.w); if (!who.length) who = ['all']; } $$('#cw button', body).forEach(function (x) { x.classList.toggle('is-on', who.indexOf(x.dataset.w) >= 0); }); };
    $('#cs', body).onclick = function () { var st = { title: $('#ct', body).value, type: $('#cy', body).value, invite: who[0] === 'all' ? 'all' : who }; closeSheet(); callOpen({ start: st }); };
  }
  function callOpen(o) {
    if (!window.FDTeamCall) return toast('Calls are not available here.', true);
    clearInterval(timers.home);
    FDTeamCall.open(Object.assign({ base: '/api/team/hr/calls', myId: state.me.id, avatar: state.me.avatar, onEnd: function () { refresh(); timers.home = setInterval(function () { if (!document.hidden) refresh(true); }, 25000); } }, o));
  }
  function joinCall(id) { callOpen({ callId: id }); }
  // private work call with one teammate (for example a lead designer showing an intern how a file is set up)
  function openWorkCall(P) {
    var body = openSheet('<h2 class="tm-h1" style="padding-right:40px">Private work call</h2><p class="tm-sub">Just you and ' + esc(first(P.name)) + '. Use it to go through the work together: show a file, share your screen, explain a brief. Captions are on and the AI keeps the notes and actions in your private chat.</p>' +
      '<label class="tm-label">What will you go through? (optional)</label><input class="tm-input" id="wct" maxlength="80" placeholder="For example: how I set up the logo grid" />' +
      (!FDTeamCall.captions ? '<p class="tm-muted" style="font-size:13px;margin-top:10px">Your browser cannot make live captions. You can type notes in the call instead.</p>' : '') +
      '<div class="tm-err" id="wce"></div><button class="tm-btn tm-btn--red tm-btn--block" id="wcs">' + ic('video', 18) + 'Call ' + esc(first(P.name)) + '</button>');
    $('#wcs', body).onclick = function () { var t = $('#wct', body).value; closeSheet(); callOpen({ start: { private: true, invite: [P.id], title: t } }); };
  }
  function openPay() {
    var p = hrS().pay || {}; var tm = p.thisMonth;
    var cur = p.currency || 'NGN'; var money = function (n) { return cur + ' ' + Number(n || 0).toLocaleString(); };
    var hist = (p.history || []);
    openSheet('<h2 class="tm-h1" style="padding-right:40px">Pay and rewards</h2><p class="tm-sub">Bonuses and raises follow your score. The admin approves every payment.</p>' +
      '<div class="tm-stats" style="margin-top:14px"><div class="tm-stat"><b>' + (p.salary ? money(p.salary) : '—') + '</b><span>Monthly salary</span></div><div class="tm-stat"><b>' + (tm && tm.score != null ? tm.score : '—') + '</b><span>Score now</span></div><div class="tm-stat"><b style="color:var(--ok)">' + (tm ? tm.bonusPct : 0) + '%</b><span>Bonus if the month ended now</span></div><div class="tm-stat"><b>' + (tm ? tm.raisePct : 0) + '%</b><span>Raise if the month ended now</span></div></div>' +
      '<div class="tm-card" style="margin-top:12px;padding:14px 16px;font-size:13.5px;line-height:1.6"><b>How it works</b><br>Score 60 or more gives a bonus of 10% to 60% of your salary (100 gives 60%). A strong month can add up to 5% to your salary. The best 2 of the year win a trip to Dubai, and each can bring 1 guest.</div>' +
      '<div class="tm-sec"><h3>Dubai ' + esc(p.year || '') + '</h3>' + (p.myRank ? '<span class="tm-chip">You are #' + p.myRank + '</span>' : '') + '</div>' +
      '<div class="tm-lb">' + ((p.race || []).length ? p.race.map(function (r) { return '<div class="tm-lb__r' + (r.me ? ' is-me' : '') + '"><span class="tm-lb__n">' + (r.rank <= 2 ? '✈' : r.rank) + '</span>' + av(r.name, r.avatar, 'tm-av--sm') + '<span class="tm-grow tm-ell">' + esc(r.me ? 'You' : r.name) + '</span><b>' + (r.avg == null ? '—' : r.avg) + '</b><small class="tm-muted" style="margin-left:6px">' + r.months + ' mo</small></div>'; }).join('') : '<div class="tm-muted" style="padding:12px">The race starts after the first monthly review.</div>') + '</div>' +
      '<div class="tm-sec"><h3>History</h3></div>' + (hist.length ? '<div class="tm-card">' + hist.map(function (h) { return '<div class="tm-task"><span class="tm-task__dot">' + ic('star', 18) + '</span><div style="min-width:0"><div class="tm-task__t">' + esc(h.kind === 'bonus' ? 'Bonus' : h.kind === 'raise' ? 'Raise' : h.kind === 'dubai' ? 'Dubai trip, place ' + (h.rank || '') : h.kind) + '</div><div class="tm-task__m">' + esc(h.month || '') + (h.pct ? ' · ' + h.pct + '%' : '') + '</div></div><div class="tm-time"><b>' + (h.amount ? money(h.amount) : '') + '</b></div></div>'; }).join('') + '</div>' : '<div class="tm-card tm-empty">No bonuses or raises yet. Deliver fast and well, and they will come.</div>'));
  }
  function openMeetings() {
    var m = hrS().meetings || [];
    openSheet('<h2 class="tm-h1" style="padding-right:40px">Meetings</h2><p class="tm-sub">Strategy meetings are at most 1 hour a week. No status meetings Monday to Wednesday; the Work tab shows progress.</p>' + liveBanner() +
      '<button class="tm-btn tm-btn--red tm-btn--block" data-hr="call" style="margin:10px 0 6px">' + ic('team', 18) + 'Start a meeting</button>' +
      (m.length ? m.map(function (x) { var s = x.summary || {}; return '<details class="tm-card tm-meet"><summary><b>' + esc(x.title) + '</b><small>' + esc(new Date(x.startedAt).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + ' · ' + x.minutes + ' min · ' + esc(x.organizer) + '</small></summary>' +
        (s.actions && s.actions.length ? '<h4>Actions</h4><ul>' + s.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') + (s.decisions && s.decisions.length ? '<h4>Decisions</h4><ul>' + s.decisions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') + (s.topics && s.topics.length ? '<h4>Topics</h4><p>' + esc(s.topics.join(', ')) + '</p>' : '') + ((x.people || []).length ? '<p class="tm-muted">With ' + esc(x.people.join(', ')) + '</p>' : '') + '</details>'; }).join('') : '<div class="tm-card tm-empty">' + ic('team', 34) + 'No meetings yet.</div>'));
    var sh = $('#tmSheet'); sh.querySelector('[data-hr="call"]').onclick = function () { closeSheet(); setTimeout(openStartCall, 250); };
    $$('[data-join]', sh).forEach(function (b) { b.onclick = function () { closeSheet(); joinCall(b.dataset.join); }; });
  }

  // ============================================================
  // PROFILE · POLICY · LEAVE
  // ============================================================
  function openProfile() {
    var me = state.me, d = state.data, avatar = me.avatar || '';
    var body = openSheet('<div style="text-align:center">' + av(me.name, me.avatar, 'tm-av--xl') + '<h2 class="tm-h2" style="font-size:20px;margin-top:12px">' + esc(me.name) + '</h2><p class="tm-sub">' + esc(me.roles.join(' · ')) + '</p></div>' +
      '<label class="tm-label">Avatar</label><div class="tm-avpick" id="pav"><button type="button" class="tm-avopt' + (!avatar ? ' is-on' : '') + '" data-av="">' + esc(initials(me.name)) + '</button><button type="button" class="tm-avopt" data-up title="Upload a photo">' + ic('up', 18) + '</button>' +
      (d.avatars || []).map(function (a) { return '<button type="button" class="tm-avopt' + (avatar === a.url ? ' is-on' : '') + '" data-av="' + esc(a.url) + '"><img src="' + esc(a.url) + '" alt="" loading="lazy" /></button>'; }).join('') + '</div>' +
      '<label class="tm-label">Phone or WhatsApp</label><input class="tm-input" id="pph" value="' + esc(me.phone || '') + '" />' +
      '<div class="tm-err" id="perr"></div><button class="tm-btn tm-btn--red tm-btn--block" id="psave">Save</button>' +
      '<h3 class="tm-h2" style="margin-top:24px">Change password</h3><label class="tm-label">Current password</label>' + pwField('pold', '', 'current-password') + '<label class="tm-label">New password</label>' + pwField('pnew', 'At least 8 characters', 'new-password') +
      '<div class="tm-err" id="pwerr"></div><button class="tm-btn tm-btn--ghost tm-btn--block" id="pwsave">Change password</button>');
    body.addEventListener('click', function (e) { var b = e.target.closest('[data-eye]'); if (b) { var i = $('#' + b.dataset.eye); i.type = i.type === 'password' ? 'text' : 'password'; } });
    $('#pav', body).onclick = function (e) {
      var b = e.target.closest('.tm-avopt'); if (!b) return;
      if (b.hasAttribute('data-up')) {
        var fin = $('#tmPhoto'); fin.value = ''; fin.onchange = async function () {
          var f = fin.files[0]; if (!f) return; b.innerHTML = '<span class="tm-spin tm-spin--sm"></span>';
          try { var up = await FDFiles.upload(f, { signUrl: '/api/team/upload-sign', localUrl: '/api/team/files' }); avatar = up.url; b.innerHTML = '<img src="' + esc(up.url) + '" alt="" />'; $$('.tm-avopt', $('#pav', body)).forEach(function (x) { x.classList.toggle('is-on', x === b); }); }
          catch (err) { b.innerHTML = ic('up', 18); $('#perr', body).textContent = err.message; }
        }; fin.click(); return;
      }
      avatar = b.dataset.av; $$('.tm-avopt', $('#pav', body)).forEach(function (x) { x.classList.toggle('is-on', x === b); });
    };
    $('#psave', body).onclick = async function () { try { await api('/api/team/profile', { method: 'PUT', body: { avatar: avatar, phone: $('#pph', body).value } }); toast('Saved'); closeSheet(); await refresh(); renderTop(); } catch (err) { $('#perr', body).textContent = err.message; } };
    $('#pwsave', body).onclick = async function () { try { await api('/api/team/password', { method: 'POST', body: { old: $('#pold', body).value, password: $('#pnew', body).value } }); toast('Password changed'); closeSheet(); } catch (err) { $('#pwerr', body).textContent = err.message; } };
  }
  async function openPolicy() {
    var body = openSheet('<div class="tm-loading" style="min-height:160px"><span class="tm-spin"></span></div>', true);
    try {
      var p = state.policy || (state.policy = await api('/api/team/policy', { quiet: true }));
      body.innerHTML = '<div style="padding-right:40px"><span class="tm-pill">Version ' + esc(p.version) + '</span><h2 class="tm-h1" style="margin-top:10px">Employee policy</h2><p class="tm-sub" style="margin-bottom:16px">How we work at First Digitals. Ask the AI about any part of it.</p></div>' +
        '<div class="tm-pol">' + p.sections.map(function (s, i) { return '<details' + (i === 0 ? ' open' : '') + '><summary><i>' + (i + 1) + '</i>' + esc(s.title) + '</summary><div class="tm-pol__b">' + s.body.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></details>'; }).join('') + '</div>';
    } catch (err) { body.innerHTML = '<div class="tm-empty">' + esc(err.message) + '</div>'; }
  }
  function openLeave() {
    var team = (state.data.team || []).filter(function (w) { return w.status === 'active'; });
    var today = new Date().toISOString().slice(0, 10);
    var body = openSheet('<h2 class="tm-h1" style="padding-right:40px">Set leave or holiday</h2><p class="tm-sub">The system picks a teammate with the same skill to cover their work. Their clock and score pause.</p>' +
      '<label class="tm-label">Who</label><select class="tm-select" id="lw">' + team.map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + ' · ' + esc(w.roles.join(', ')) + '</option>'; }).join('') + '</select>' +
      '<div class="tm-row" style="gap:10px"><div class="tm-grow"><label class="tm-label">From</label><input class="tm-input" type="date" id="lf2" value="' + today + '" /></div><div style="width:110px"><label class="tm-label">Days</label><input class="tm-input" type="number" id="ld" min="1" max="120" value="1" /></div></div>' +
      '<label class="tm-label">Type</label><select class="tm-select" id="lk"><option value="leave">Leave</option><option value="holiday">Holiday</option><option value="sick">Sick leave</option></select>' +
      '<label class="tm-label">Note <span class="tm-muted" style="font-weight:500">(optional)</span></label><input class="tm-input" id="ln" />' +
      '<div class="tm-err" id="lerr2"></div><button class="tm-btn tm-btn--red tm-btn--block" id="lsave">Save and assign cover</button>');
    $('#lsave', body).onclick = async function () {
      var b = this; busy(b, true);
      try { var r = await api('/api/team/leave', { method: 'POST', body: { workerId: $('#lw', body).value, from: $('#lf2', body).value, days: $('#ld', body).value, kind: $('#lk', body).value, note: $('#ln', body).value } }); closeSheet(); toast(r.leave.name + ' is away until ' + r.leave.until + (r.leave.cover.length ? '. Cover: ' + r.leave.cover.map(function (c) { return c.name; }).join(', ') : '')); refresh(); }
      catch (err) { busy(b, false); $('#lerr2', body).textContent = err.message; }
    };
  }

  // ---------- swipe between tabs on phones ----------
  (function swipe() {
    var sx = 0, sy = 0, t0 = 0, lock = '', on = false;
    function blocked(t) {
      if (!state.data || !t.closest || !t.closest('#tmMain')) return true;
      if (!$('#tmSheet').hidden) return true;
      if (t.closest('input, textarea, select, audio, video, iframe, .tm-filter, .tm-sugg, .tm-avpick, .tm-list, [data-noswipe]')) return true;
      if (state.tab === 'chats' && state.chat) return true;
      return false;
    }
    document.addEventListener('touchstart', function (e) { on = false; if (e.touches.length !== 1 || blocked(e.target)) return; on = true; lock = ''; sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!on) return; var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (!lock) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) lock = 'h'; else if (Math.abs(dy) > 10) { on = false; return; } }
      if (lock === 'h') { var p = main.firstElementChild; if (p) { p.style.transition = 'none'; p.style.transform = 'translateX(' + dx * 0.3 + 'px)'; } }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!on) return; on = false;
      var p = main.firstElementChild; if (p) { p.style.transition = 'transform .2s'; p.style.transform = ''; }
      if (lock !== 'h') return;
      var ch = e.changedTouches[0], dx = ch.clientX - sx, dy = ch.clientY - sy, dt = Date.now() - t0;
      if (!(Math.abs(dx) > 70 || (Math.abs(dx) > 40 && dt < 250)) || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var i = TABS.indexOf(state.tab) + (dx < 0 ? 1 : -1); if (i < 0 || i >= TABS.length) return;
      setTab(TABS[i]);
      var np = main.firstElementChild; if (np && np.animate) np.animate([{ opacity: 0, transform: 'translateX(' + (dx < 0 ? 28 : -28) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }, { passive: true });
  })();

  // ============================================================
  // START
  // ============================================================
  async function start() {
    stopPolls();
    main.innerHTML = '<div class="tm-loading"><span class="tm-spin"></span></div>';
    if (Q.get('reset')) return renderReset(Q.get('reset'));
    var me;
    try { me = await api('/api/team/me', { quiet: true }); } catch (_) { return renderLogin('Could not reach the server. Check your connection.'); }
    if (!me.worker) { if (Q.get('join') || Q.get('invite')) return renderJoin(); return renderLogin(); }
    state.me = me.worker;
    if (me.status === 'pending') return renderPending();
    if (me.status === 'gone') return renderGone(me.exit);
    if (me.status === 'off') return renderOff();
    if (Q.get('join') || Q.get('invite')) history.replaceState(null, '', '/team/' + location.hash);
    renderTop();
    await checkLeads();
    var h = (location.hash || '').replace('#', '');
    state.tab = TABS.indexOf(h) >= 0 ? h : 'today';
    try { state.data = await api('/api/team/home'); state.me = state.data.me; await loadHr(); } catch (err) { if (!state.data) main.innerHTML = '<div class="tm-empty">' + esc(err.message) + '</div>'; return; }
    renderTop(); setTab(state.tab);
    timers.home = setInterval(function () { if (!document.hidden) refresh(true); }, 25000);
    timers.leads = setInterval(function () { if (!document.hidden) checkLeads(); }, 60000);
    if (window.FDCall && state.me && state.me.status !== 'pending') FDCall.init({ as: 'worker', avatar: state.me.avatar || '' });
    if (!window.__fdcTeam) { window.__fdcTeam = 1; window.addEventListener('fd-call-ended', function () { setTimeout(function () { if (state.chat) pollThread(); }, 1800); }); }
    if (window.FDApp) {
      if (!FDApp.isApp) setTimeout(function () { if ($('#tmSheet').hidden) FDApp.offer(); }, 4000);
      FDApp.onOpen = function (url) { var u = new URL(url, location.href); var tb = u.hash.replace('#', ''); if (TABS.indexOf(tb) >= 0) { refresh().then(function () { setTab(tb); }); } else location.href = url; };
    }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && state.data) refresh(true); });
  window.addEventListener('hashchange', function () { var h = (location.hash || '').replace('#', ''); if (state.data && TABS.indexOf(h) >= 0 && h !== state.tab) setTab(h); });
  start();
})();
