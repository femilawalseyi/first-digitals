/* First Digitals Leads System (Task 59) — the app inside the admin tab (and the Leads tab of allowed workers) */
(function () {
  'use strict';
  var EMBED = /[?&]embed=1/.test(location.search);
  if (EMBED) document.body.classList.add('embed');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var main = $('#main');
  var S = { me: null, counts: { approvals: 0, unread: 0 }, lists: null, inboxes: null, campaigns: null, fields: null, leadsQ: { page: 1, per: 50, q: '', status: '', list: '', campaign: '', verify: '', segment: '', sort: 'new' }, sel: {}, repliesQ: { category: '', campaign: '', hide_auto: '1', page: 1 } };

  // ---------- icons ----------
  var P = {
    dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    reply: '<path d="M9 17l-5-5 5-5"/><path d="M4 12h11a5 5 0 0 1 5 5v2"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    check: '<path d="M20 6L9 17l-5-5"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M19 12l-7 7-7-7"/>', trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>', download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    play: '<path d="M6 4l14 8-14 8z"/>', pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M22 6l-10 7L2 6"/>', branch: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-10.5 6"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M17 6l3 3M15 8l2 2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>', eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>', back: '<path d="M15 18l-6-6 6-6"/>', sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'
  };
  function ic(n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; }

  // ---------- helpers ----------
  async function api(path, opt) {
    opt = opt || {};
    var hd = opt.body ? { 'Content-Type': 'application/json' } : {}; if (S.viewSpace) hd['X-FDL-Space'] = S.viewSpace;
    var r = await fetch('/api/fdl' + path, { method: opt.method || 'GET', credentials: 'same-origin', headers: hd, body: opt.body ? JSON.stringify(opt.body) : undefined });
    var j = {}; try { j = await r.json(); } catch (_) {}
    if (r.status === 423 && !opt.quiet) { S.me = Object.assign(S.me || {}, { locked: true }); renderGate(); }
    if (!r.ok) { var e = new Error(j.error || 'Something went wrong (' + r.status + ').'); e.status = r.status; e.data = j; throw e; }
    return j;
  }
  function toast(msg, kind) { var t = document.createElement('div'); t.className = 'toast' + (kind ? ' toast--' + kind : ''); t.textContent = msg; $('#toasts').appendChild(t); setTimeout(function () { t.remove(); }, kind === 'bad' ? 5200 : 3200); }
  function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + (label ? ' ' + esc(label) : ''); } else { btn.disabled = false; if (btn.dataset.html) btn.innerHTML = btn.dataset.html; } }
  function ago(t) { if (!t) return 'never'; var s = (Date.now() - Date.parse(t)) / 1000; if (s < 0) return 'in ' + inTime(-s); if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; if (s < 86400 * 7) return Math.round(s / 86400) + ' d ago'; return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  function inTime(s) { if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min'; if (s < 86400) return Math.round(s / 3600) + ' h'; return Math.round(s / 86400) + ' d'; }
  function dt(t) { return t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function n(v) { return Number(v || 0).toLocaleString(); }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function nameOf(l) { return [l.first_name, l.last_name].filter(Boolean).join(' ') || l.email || 'Lead'; }
  function initials(s) { var p = String(s || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); }
  function copy(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Copied'); }).catch(function () { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Copied'); } catch (_) {} t.remove(); }); }
  var LS = { new: ['New', 'c-mut'], enrolled: ['Enrolled', 'c-blue'], sent: ['Sent', 'c-pur'], replied: ['Replied', 'c-ok'], bounced: ['Bounced', 'c-bad'], unsubscribed: ['Unsubscribed', 'c-warn'], paused: ['Paused', 'c-mut'] };
  var CS = { draft: ['Draft', 'c-mut'], pending_approval: ['Waiting for approval', 'c-warn'], active: ['Sending', 'c-ok'], paused: ['Paused', 'c-warn'], completed: ['Finished', 'c-blue'] };
  var RC = { interested: ['Interested', 'c-ok'], not_interested: ['Not interested', 'c-bad'], question: ['Question', 'c-blue'], unsubscribe: ['Unsubscribe', 'c-warn'], auto_reply: ['Auto reply', 'c-mut'], other: ['Other', 'c-mut'] };
  var HS = { healthy: ['Healthy', 'c-ok'], warning: ['Warning', 'c-warn'], unhealthy: ['Not working', 'c-bad'], unknown: ['Not checked', 'c-mut'] };
  function chip(map, k, extra) { var x = map[k] || [k || '—', 'c-mut']; return '<span class="chip ' + x[1] + (extra ? ' ' + extra : '') + '">' + esc(x[0]) + '</span>'; }
  var VS = { safe: ['Safe', 'c-ok'], catch_all: ['Catch-all', 'c-blue'], risky: ['Risky', 'c-warn'], invalid: ['Invalid', 'c-bad'], dangerous: ['Dangerous', 'c-bad'], disposable: ['Disposable', 'c-bad'], unknown: ['Unknown', 'c-mut'], unchecked: ['Not checked', 'c-mut'] };
  var VORDER = ['safe', 'catch_all', 'risky', 'unknown', 'invalid', 'disposable', 'dangerous'];
  var VCOL = { safe: 'var(--ok)', catch_all: 'var(--blue)', risky: 'var(--warn)', unknown: '#8d7c78', invalid: 'var(--bad)', disposable: '#d9607a', dangerous: '#a01818', unchecked: 'rgba(255,255,255,.1)' };
  function vchip(v, full) { if (!v) return '<span class="chip c-mut nodot" title="Not checked yet">Not checked</span>'; var m = VS[v.status] || ['?', 'c-mut']; return '<span class="chip ' + m[1] + '" title="' + esc((v.reason || v.detail || '') + (v.score != null ? ' (score ' + v.score + ')' : '')) + '">' + m[0] + (full && v.score != null ? ' · ' + v.score : '') + '</span>'; }

  // ---------- sheets & modals ----------
  function overlay(html, o) {
    o = o || {};
    var ov = document.createElement('div'); ov.className = 'ov' + (o.side ? '' : ' ov--c');
    ov.innerHTML = o.side ? '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>' : '<div class="modal' + (o.wide ? ' modal--w' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { ov.classList.add('open'); });
    var last = document.activeElement;
    function close() { ov.classList.remove('open'); setTimeout(function () { ov.remove(); if (!$('.ov')) document.body.style.overflow = ''; if (last && last.focus) try { last.focus(); } catch (_) {} }, 180); document.removeEventListener('keydown', key); if (o.onClose) o.onClose(); }
    function key(e) { if (e.key === 'Escape' && ov === $$('.ov').pop()) close(); }
    document.addEventListener('keydown', key);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    ov.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
    setTimeout(function () { var f = ov.querySelector('[autofocus]') || ov.querySelector('input:not([type=hidden]),textarea,select'); if (f && !o.noFocus && window.innerWidth > 760) f.focus(); }, 60);
    return { el: ov, close: close };
  }
  function head(title, sub) { return '<div class="sh__h"><h2>' + esc(title) + '</h2>' + (sub || '') + '<button class="b b--g b--ic" data-close aria-label="Close">' + ic('x') + '</button></div>'; }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(function (res) {
      var m = overlay(head(title) + '<div class="sh__b"><p style="margin:0">' + text + '</p></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b ' + (danger ? 'b--d' : 'b--p') + '" id="okb">' + esc(okLabel || 'OK') + '</button></div>', { onClose: function () { res(false); } });
      $('#okb', m.el).onclick = function () { res(true); m.close(); };
    });
  }

  // ---------- shell ----------
  var NAV = [['dashboard', 'Dashboard', 'dash'], ['leads', 'Leads', 'users'], ['research', 'Research', 'search'], ['lists', 'Lists', 'list'], ['audience', 'Audience', 'target'], ['campaigns', 'Campaigns', 'send'], ['replies', 'Replies', 'reply'], ['inboxes', 'Inboxes', 'inbox'], ['approvals', 'Approvals', 'shield'], ['team', 'Team', 'eye'], ['settings', 'Settings', 'gear']];
  function route() { var h = (location.hash || '#dashboard').slice(1).split('/'); return { page: h[0] || 'dashboard', id: h[1] || '', sub: h[2] || '' }; }
  var NAV_GROUPS = [['Leads', ['dashboard', 'leads', 'lists', 'audience', 'research']], ['Outreach', ['campaigns', 'replies', 'inboxes', 'approvals']], ['Yours', ['team', 'settings']]];
  var PAGE_T = { campaign: 'Campaign', 'new-campaign': 'New campaign', list: 'List', segment: 'Saved audience' };
  function navTop(r) { return r.page === 'campaign' || r.page === 'new-campaign' ? 'campaigns' : r.page === 'list' ? 'lists' : r.page === 'segment' ? 'audience' : r.page; }
  function drawNav() {
    var r = route(); var top = navTop(r);
    document.body.classList.remove('gated');
    drawViewBar();
    var show = function (x) { if (x[0] === 'settings') return S.me && S.me.settings && !S.viewSpace; if (x[0] === 'team') return S.me && S.me.admin && !S.viewSpace; return true; };
    var byId = {}; NAV.forEach(function (x) { byId[x[0]] = x; });
    var total = 0;
    $('#nav').innerHTML = NAV_GROUPS.map(function (g) {
      var items = g[1].map(function (id) { return byId[id]; }).filter(function (x) { return x && show(x); });
      if (!items.length) return '';
      return '<div class="nav__h">' + esc(g[0] === 'Yours' && !(S.me && S.me.admin) ? 'You' : g[0] === 'Yours' ? 'Admin' : g[0]) + '</div>' + items.map(function (x) {
        var c = x[0] === 'approvals' ? S.counts.approvals : x[0] === 'replies' ? S.counts.unread : 0; total += c || 0;
        return '<a href="#' + x[0] + '" class="' + (top === x[0] ? 'on' : '') + '"' + (top === x[0] ? ' aria-current="page"' : '') + '>' + ic(x[2]) + '<span>' + x[1] + '</span>' + (c ? '<span class="n">' + (c > 99 ? '99+' : c) + '</span>' : '') + '</a>';
      }).join('');
    }).join('');
    if (!S.viewSpace) $('#nav').innerHTML += '<div class="nav__h">Agents</div><a href="/arena' + (/[?&]embed=1/.test(location.search) ? '?embed=1&from=leads' : '') + '"><svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="17" r="2.2"/><circle cx="19" cy="17" r="2.2"/><path d="M12 7.2v3.6M10.4 12.9 6.6 15.4M13.6 12.9l3.8 2.5"/><circle cx="12" cy="12.4" r="1.6"/></svg><span>Arena</span></a>'; // Task 68
    var cur = byId[top]; $('#mTitle').textContent = PAGE_T[r.page] || (cur ? cur[1] : 'Leads System');
    var mn = $('#menuN'); if (mn) { mn.hidden = !total; mn.textContent = total > 99 ? '99+' : total; }
    $('#right').innerHTML = S.me ? '<span class="me"><span class="av">' + esc(initials(S.me.name)) + '</span><span style="min-width:0"><b style="display:block">' + esc(S.me.name) + '</b><span class="tiny mut">' + (S.me.admin ? 'Admin' : 'Your own Leads System') + '</span></span></span>' + (S.me.kind === 'admin' || S.me.own_lock ? '<button class="b b--g b--ic" id="lockb" title="Lock now" aria-label="Lock the Leads System">' + ic('lock') + '</button>' : '') : '';
    var lb = $('#lockb'); if (lb) lb.onclick = async function () { await api('/lock', { method: 'POST' }).catch(function () {}); S.me.locked = true; renderGate(); };
  }
  function menu(open) { var sd = $('#side'); sd.classList.toggle('open', open); $('#scrim').hidden = !open; $('#menuB').setAttribute('aria-expanded', String(open)); document.body.style.overflow = open ? 'hidden' : ''; if (open) { var a = $('#nav a.on') || $('#nav a'); if (a) a.focus(); } }
  $('#menuB').onclick = function () { menu(true); }; $('#sideX').onclick = function () { menu(false); }; $('#scrim').onclick = function () { menu(false); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#side').classList.contains('open')) menu(false); });
  $('#nav').addEventListener('click', function (e) { if (e.target.closest('a')) menu(false); });
  async function loadCounts() { try { var d = await api('/dashboard', { quiet: true }); S.counts.approvals = d.approvals; S.counts.unread = d.replies.unread; drawNav(); return d; } catch (_) { return null; } }
  function render() {
    if (!S.me || S.me.locked || S.me.denied || S.me.kind === 'none') return renderGate();
    drawNav();
    var r = route();
    var f = { dashboard: pDash, leads: pLeads, lists: pLists, campaigns: pCampaigns, campaign: pCampaign, 'new-campaign': pWizard, replies: pReplies, inboxes: pInboxes, approvals: pApprovals, settings: pSettings, research: pResearch, team: pTeam, audience: pAudience, list: pList, segment: pSegment }[r.page] || pDash;
    if (r.page === 'settings' && (!S.me.settings || S.viewSpace)) return pDash(r);
    if (r.page === 'team' && (!S.me.admin || S.viewSpace)) return pDash(r);
    f(r);
  }
  window.addEventListener('hashchange', function () { $$('.ov').forEach(function (o) { o.remove(); }); document.body.style.overflow = ''; render(); window.scrollTo(0, 0); });
  function loading() { main.innerHTML = '<div class="loading" role="status"><span class="spin"></span> Loading…</div>'; }
  function fail(e) { main.innerHTML = '<div class="empty"><h3>Could not load this</h3><p>' + esc(e.message) + '</p><button class="b" onclick="location.reload()">Try again</button></div>'; }
  async function need(what) {
    var jobs = [];
    if (what.indexOf('lists') >= 0) jobs.push(api('/lists').then(function (j) { S.lists = j.lists; }));
    if (what.indexOf('inboxes') >= 0) jobs.push(api('/inboxes').then(function (j) { S.inboxes = j.inboxes; S.presets = j.presets; }));
    if (what.indexOf('campaigns') >= 0) jobs.push(api('/campaigns').then(function (j) { S.campaigns = j.campaigns; }));
    if (what.indexOf('fields') >= 0) jobs.push(api('/fields').then(function (j) { S.fields = j; }));
    if (what.indexOf('segments') >= 0) jobs.push(api('/audience').then(function (j) { S.aud = j; S.segments = j.segments; }));
    await Promise.all(jobs);
  }

  // ---------- the code gate ----------
  function renderGate() {
    $('#nav').innerHTML = ''; $('#right').innerHTML = ''; document.body.classList.add('gated');
    var me = S.me || {};
    if (me.kind === 'none' || !me.kind) { main.innerHTML = '<div class="gate"><div class="gate__box"><div class="gate__ic">' + ic('lock') + '</div><h1>Please sign in</h1><p>Sign in to the First Digitals admin (or your team app) first.</p><a class="b b--p" href="/admin" target="_top">Go to sign in</a></div></div>'; return; }
    if (me.denied) { main.innerHTML = '<div class="gate"><div class="gate__box"><div class="gate__ic">' + ic('shield') + '</div><h1>No access yet</h1><p>The admin has not given you access to the Leads System. Ask them to switch you on in Leads System → Settings.</p></div></div>'; return; }
    main.innerHTML = '<div class="gate"><form class="gate__box" id="gateF" autocomplete="off"><div class="gate__ic">' + ic('lock') + '</div><h1>Leads System</h1><p>Type your 6-digit code to open it.</p>' +
      '<div class="pin" id="pin">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<input inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="Digit ' + (i + 1) + '"' + (i === 0 ? ' autocomplete="one-time-code"' : '') + ' />'; }).join('') + '</div>' +
      '<div class="err" id="gateErr" role="alert">' + (me.lock_wait ? 'Too many wrong tries. Try again in ' + me.lock_wait + ' min.' : '') + '</div><button class="b b--p" style="width:100%;margin-top:12px;min-height:46px" id="gateB">Open</button><p class="tiny mut" style="margin-top:16px">4 wrong tries lock it for 15 minutes. It stays open on this device for 12 hours.</p></form></div>';
    var ins = $$('#pin input');
    ins.forEach(function (x, i) {
      x.addEventListener('input', function () { var v = x.value.replace(/\D/g, ''); if (v.length > 1) { v.split('').slice(0, 6 - i).forEach(function (d, k) { ins[i + k].value = d; }); (ins[Math.min(5, i + v.length)] || x).focus(); } else { x.value = v; if (v && ins[i + 1]) ins[i + 1].focus(); } if (ins.every(function (y) { return y.value; })) $('#gateF').requestSubmit(); });
      x.addEventListener('keydown', function (e) { if (e.key === 'Backspace' && !x.value && ins[i - 1]) { ins[i - 1].focus(); ins[i - 1].value = ''; } });
    });
    setTimeout(function () { ins[0].focus(); }, 50);
    $('#gateF').addEventListener('submit', async function (e) {
      e.preventDefault(); var code = ins.map(function (y) { return y.value; }).join(''); if (code.length !== 6) return;
      var b = $('#gateB'); busy(b, true);
      try { await api('/unlock', { method: 'POST', body: { code: code }, quiet: true }); S.me.locked = false; await boot(true); }
      catch (err) { busy(b, false); $('#gateErr').textContent = err.message; ins.forEach(function (y) { y.value = ''; }); ins[0].focus(); var p = $('#pin'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); }
    });
  }

  // ============================================================
  // DASHBOARD
  // ============================================================
  async function pDash() {
    loading();
    var d; try { d = await api('/dashboard'); } catch (e) { return fail(e); }
    S.counts.approvals = d.approvals; S.counts.unread = d.replies.unread; drawNav();
    var hr = new Date().getHours(); var hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var t = d.totals;
    var eng = d.engine.last_run_at ? 'Sending engine last ran ' + ago(d.engine.last_run_at) + '.' : 'The sending engine has not run yet.';
    var html = '<div class="hero"><div><h1>' + hi + ', ' + esc(String(S.me.name).split(' ')[0]) + '</h1><p>' + esc(eng) + (d.engine.last_send_at ? ' Last email went out ' + ago(d.engine.last_send_at) + '.' : '') + '</p></div><div class="hero__act"><a class="b" href="#leads">' + ic('upload') + 'Import leads</a><a class="b b--p" href="#new-campaign">' + ic('plus') + 'New campaign</a></div></div>';
    if (d.approvals) html += '<a class="callout" href="#approvals" style="text-decoration:none;color:inherit;margin-bottom:14px">' + ic('shield') + '<div class="grow"><b>' + d.approvals + ' request' + (d.approvals === 1 ? '' : 's') + ' waiting for approval</b><div class="small mut">Your AI asked to do something. Open Approvals to check it.</div></div></a>';
    if (d.engine.last_error) html += '<div class="callout callout--warn" style="margin-bottom:14px">' + ic('alert') + '<div><b>Last sending problem</b><div class="small mut">' + esc(d.engine.last_error) + '</div></div></div>';
    html += '<div class="stats">' +
      stat('Leads', t.leads, '', '#leads') + stat('In campaigns', t.enrolled, '') + stat('Emails sent', t.sent, '') + stat('Replied', t.replied, t.sent ? pct(t.replied, Math.max(1, d.totals.sent)) + '% of sends' : '', '#replies', true) + stat('Interested', t.interested, '', '#replies') + stat('Bounced', t.bounced, t.unsubscribed ? t.unsubscribed + ' unsubscribed' : '') + '</div>';
    html += '<div class="grid g2"><div class="stack">';
    html += '<div class="card"><div class="card__h"><h2>Sending now</h2><a class="b b--sm right" href="#campaigns">All campaigns</a></div>';
    if (!d.campaigns.length) html += '<div class="empty" style="padding:26px"><h3>No campaign is sending</h3><p>' + (d.campaign_count.all ? d.campaign_count.draft + ' draft, ' + d.campaign_count.paused + ' paused.' : 'Make your first campaign: pick inboxes, a list and write the emails.') + '</p><a class="b b--p" href="#new-campaign">' + ic('plus') + 'New campaign</a></div>';
    d.campaigns.forEach(function (c) {
      var s = c.stats;
      html += '<a class="ritem" href="#campaign/' + c.id + '" style="flex-direction:column;align-items:stretch;gap:10px;margin-top:8px"><div class="row"><b class="grow ell">' + esc(c.name) + '</b>' + (c.in_window ? '<span class="chip c-ok">In send window</span>' : '<span class="chip c-mut nodot">' + ic('clock') + (c.next_window_at ? 'Opens ' + dt(c.next_window_at) : 'Outside window') + '</span>') + '</div>' +
        '<div class="row small mut"><span>Today ' + s.sent_today + ' / ' + s.daily_cap + '</span><span class="right">' + n(s.sent) + ' sent · ' + n(s.replied) + ' replied</span></div><div class="bar"><i style="width:' + Math.min(100, pct(s.sent_today, s.daily_cap)) + '%"></i></div></a>';
    });
    html += '</div>';
    html += '<div class="card"><div class="card__h"><h2>Latest replies</h2><a class="b b--sm right" href="#replies">All replies</a></div>' + (d.recent_replies.length ? '<div class="rows">' + d.recent_replies.map(function (r) { return '<div class="ritem" data-thread="' + esc(r.thread_id || r.id) + '"><span class="av">' + esc(initials(r.lead_name)) + '</span><div class="ritem__b"><div class="ritem__t"><b>' + esc(r.lead_name) + '</b>' + chip(RC, r.category) + '<span class="tiny mut right">' + ago(r.received_at) + '</span></div><div class="ritem__s">' + esc(r.snippet) + '</div></div></div>'; }).join('') + '</div>' : '<p class="mut small" style="margin:0">No replies yet. They show up here as soon as a lead writes back.</p>') + '</div>';
    html += '</div><div class="stack">';
    var ib = d.inboxes;
    html += '<div class="card"><div class="card__h"><h2>Inboxes</h2><a class="b b--sm right" href="#inboxes">Manage</a></div>' + (ib.total ? '<div class="row" style="margin-bottom:10px"><span class="chip c-ok">' + ib.healthy + ' healthy</span>' + (ib.warning ? '<span class="chip c-warn">' + ib.warning + ' warning</span>' : '') + (ib.unhealthy ? '<span class="chip c-bad">' + ib.unhealthy + ' not working</span>' : '') + '</div>' + ib.list.slice(0, 6).map(function (x) { return '<div class="act"><span class="dot ' + (x.health_state === 'healthy' ? 'd-ok' : x.health_state === 'warning' ? 'd-warn' : x.health_state === 'unhealthy' ? 'd-bad' : 'd-mut') + '" style="margin-top:7px"></span><span class="ell grow">' + esc(x.email_address) + '</span><span class="tiny mut">' + x.sent_today + '/' + x.daily_limit + ' today</span></div>'; }).join('') : '<p class="mut small" style="margin:0 0 12px">Add the mailboxes you send from. Each one uses its own App Password.</p><a class="b b--p b--sm" href="#inboxes">' + ic('plus') + 'Add an inbox</a>') + '</div>';
    if (d.jobs.length) html += '<div class="card"><h3>Checking emails</h3>' + d.jobs.map(function (j) { return '<div class="small mut" style="margin:8px 0 6px">' + esc(j.label) + ': ' + j.done + ' / ' + j.total + '</div><div class="bar bar--ok"><i style="width:' + pct(j.done, j.total) + '%"></i></div>'; }).join('') + '</div>';
    html += '<div class="card"><h2 style="margin-bottom:6px">Recent activity</h2>' + (d.activity.length ? d.activity.map(function (a) { return '<div class="act"><span><b>' + esc(a.by) + '</b> ' + esc(a.text) + '</span><time>' + ago(a.at) + '</time></div>'; }).join('') : '<p class="mut small" style="margin:0">Nothing yet.</p>') + '</div>';
    html += '</div></div>';
    main.innerHTML = html;
    $$('[data-thread]', main).forEach(function (el) { el.onclick = function () { openThread(el.dataset.thread); }; });
  }
  function stat(label, v, sub, href, red) { var inner = '<b>' + n(v) + '</b><span>' + esc(label) + '</span>' + (sub ? '<br><i>' + esc(sub) + '</i>' : ''); return href ? '<a class="stat' + (red ? ' stat--red' : '') + '" href="' + href + '" style="text-decoration:none;color:inherit">' + inner + '</a>' : '<div class="stat' + (red ? ' stat--red' : '') + '">' + inner + '</div>'; }

  // ============================================================
  // LEADS
  // ============================================================
  async function pLeads() {
    if (!S.lists || !S.campaigns || !S.aud) { loading(); try { await need(['lists', 'campaigns', 'segments']); } catch (e) { return fail(e); } } else need(['segments']).then(drawVBar).catch(function () {});
    var q = S.leadsQ; var ctx = leadsCtx();
    if (!ctx && S.fromCtx) { q.list = ''; q.segment = ''; q.page = 1; S.fromCtx = false; }
    var heroL = ctx ? '<div class="hero"><div style="min-width:0"><a class="backb" href="' + ctx.back + '">' + ic('back') + ctx.backL + '</a><h1 class="ell">' + esc(ctx.name) + '</h1><p>' + esc(ctx.sub) + '</p></div><div class="hero__act">' + (ro() ? '' : '<button class="b" id="ctxEn">' + ic('send') + 'Enroll in a campaign</button>') + '<button class="b" id="expB">' + ic('download') + 'Export</button>' + (ro() || ctx.type !== 'list' ? '' : '<button class="b" id="ctxRen">' + ic('edit') + 'Rename</button>') + '</div></div>'
      : '<div class="hero"><div><h1>Leads</h1><p>Everyone you might email. Leads are saved in <a href="#lists">lists</a>; click a lead to see and edit everything about them.</p></div><div class="hero__act"><button class="b" id="expB">' + ic('download') + 'Export</button><button class="b" id="addB">' + ic('plus') + 'Add lead</button><button class="b b--p" id="impB">' + ic('upload') + 'Import CSV</button></div></div>';
    main.innerHTML = heroL +
      '<div id="vbar"></div><div class="toolbar"><label class="search"><span class="sr">Search leads</span>' + ic('search') + '<input class="in" id="lq" type="search" placeholder="Search name, email, company" value="' + esc(q.q) + '" /></label>' +
      sel('lst', 'Status', [['', 'Any status']].concat(Object.keys(LS).map(function (k) { return [k, LS[k][0]]; })), q.status) +
      (ctx && ctx.type === 'list' ? '' : sel('lli', 'List', [['', 'Any list'], ['none', 'In no list']].concat((S.lists || []).map(function (l) { return [l.id, l.name + ' (' + l.lead_count + ')']; })), q.list)) +
      sel('lca', 'Campaign', [['', 'Any campaign']].concat((S.campaigns || []).map(function (c) { return [c.id, c.name]; })), q.campaign) +
      sel('lve', 'Email check', [['', 'Any email check'], ['safe', 'Safe'], ['good', 'Safe + catch-all'], ['catch_all', 'Catch-all'], ['risky', 'Risky'], ['unknown', 'Unknown'], ['bad', 'Invalid / disposable / dangerous'], ['unchecked', 'Not checked']], q.verify) +
      ((S.segments || []).length && !(ctx && ctx.type === 'segment') ? sel('lsg', 'Audience', [['', 'Any audience']].concat(S.segments.map(function (x) { return [x.id, x.name + ' (' + x.count + ')']; })), q.segment) : '') +
      sel('lso', 'Sort', [['new', 'Newest'], ['name', 'Name'], ['company', 'Company'], ['score', 'Buying signal']], q.sort) + '</div>' +
      '<div class="bulk" id="bulk" hidden><b id="bulkN"></b><button class="b b--sm" data-bulk="list">' + ic('list') + 'Add to list</button><button class="b b--sm" data-bulk="enroll">' + ic('send') + 'Enroll in campaign</button><button class="b b--sm" data-bulk="verify">' + ic('check') + 'Check emails</button><button class="b b--sm" data-bulk="personalize">' + ic('sparkle') + 'Personalize</button><button class="b b--sm" data-bulk="export">' + ic('download') + 'Export</button><button class="b b--sm b--d" data-bulk="delete">' + ic('trash') + 'Delete</button><button class="b b--sm b--g right" data-bulk="clear">Clear</button></div>' +
      '<div id="ltable"><div class="loading"><span class="spin"></span></div></div>';
    var tmr;
    $('#lq').addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(function () { q.q = $('#lq').value.trim(); q.page = 1; loadLeads(); }, 250); });
    [['lst', 'status'], ['lli', 'list'], ['lca', 'campaign'], ['lve', 'verify'], ['lsg', 'segment'], ['lso', 'sort']].forEach(function (p) { if ($('#' + p[0])) $('#' + p[0]).onchange = function () { q[p[1]] = this.value; q.page = 1; loadLeads(); }; });
    if ($('#impB')) $('#impB').onclick = openImport; if ($('#addB')) $('#addB').onclick = function () { openLeadForm(); };
    var ce = $('#ctxEn'); if (ce) ce.onclick = async function () { busy(ce, true); try { var rr = await api('/leads?' + qs({ list: q.list, segment: q.segment, verify: q.verify, ids: 1, per: 1 })); busy(ce, false); if (!(rr.all_ids || []).length) return toast('No leads here yet'); pickCampaign(rr.all_ids); } catch (e) { busy(ce, false); toast(e.message, 'bad'); } };
    var cr = $('#ctxRen'); if (cr) cr.onclick = function () { listForm(ctx.obj); };
    $('#expB').onclick = function () { location.href = '/api/fdl/leads/export?' + qs({ q: q.q, status: q.status, list: q.list, campaign: q.campaign, verify: q.verify, segment: q.segment }); };
    $('#bulk').addEventListener('click', bulkAct);
    drawVBar(); resumeJobs();
    loadLeads();
  }
  function sel(id, label, opts, val) { return '<label><span class="sr">' + esc(label) + '</span><select class="in" id="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  function qs(o) { return Object.keys(o).filter(function (k) { return o[k] !== '' && o[k] != null; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
  async function loadLeads() {
    var q = S.leadsQ; var box = $('#ltable'); if (!box) return;
    var j; try { j = await api('/leads?' + qs({ q: q.q, status: q.status, list: q.list, campaign: q.campaign, verify: q.verify, segment: q.segment, sort: q.sort, page: q.page, per: q.per })); } catch (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; return; }
    S.leadPage = j;
    if (!j.total) { box.innerHTML = '<div class="empty"><h3>' + (q.q || q.status || q.list || q.campaign || q.verify ? 'No leads match' : 'No leads yet') + '</h3><p>' + (q.q || q.status || q.list || q.campaign || q.verify ? 'Try a different search or filter.' : 'Import a CSV file with at least an email column. Other columns become custom fields you can use in emails.') + '</p>' + (q.q || q.status || q.list || q.campaign || q.verify ? '' : '<button class="b b--p" id="impB2">' + ic('upload') + 'Import CSV</button>') + '</div>'; var b2 = $('#impB2'); if (b2) b2.onclick = openImport; drawBulk(); return; }
    var all = j.leads.every(function (l) { return S.sel[l.id]; });
    box.innerHTML = '<div class="tablewrap"><table class="t leads"><thead><tr><th class="ck"><input type="checkbox" id="ckAll" aria-label="Select all on this page"' + (all ? ' checked' : '') + ' /></th><th>Lead</th><th>Company</th><th>Status</th><th>Campaign</th><th>Inbox</th><th>Email</th></tr></thead><tbody>' +
      j.leads.map(function (l) { return '<tr data-id="' + l.id + '" class="' + (S.sel[l.id] ? 'sel' : '') + '"><td class="ck"><input type="checkbox" data-ck="' + l.id + '" aria-label="Select ' + esc(nameOf(l)) + '"' + (S.sel[l.id] ? ' checked' : '') + ' /></td><td class="nm"><b>' + esc(nameOf(l)) + '</b><span>' + esc(l.email) + '</span></td><td class="hide-m">' + esc(l.company || '—') + (l.title ? '<div class="tiny mut">' + esc(l.title) + '</div>' : '') + '</td><td class="st">' + chip(LS, l.status) + '<span class="m-only"></span></td><td class="hide-m small">' + esc(l.assigned_campaign || '—') + '</td><td class="hide-m small mut">' + esc(l.assigned_inbox || '—') + '</td><td class="hide-m">' + vchip(l.verification, true) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="pager"><span>' + n((j.page - 1) * j.per + 1) + '–' + n(Math.min(j.total, j.page * j.per)) + ' of ' + n(j.total) + '</span><button class="b b--sm" id="pPrev"' + (j.page <= 1 ? ' disabled' : '') + '>Previous</button><button class="b b--sm" id="pNext"' + (j.page * j.per >= j.total ? ' disabled' : '') + '>Next</button>' + (j.total > j.per ? '<button class="b b--sm b--g" id="selAll">Select all ' + n(j.total) + '</button>' : '') + '</div>';
    $$('tbody tr', box).forEach(function (tr) { tr.addEventListener('click', function (e) { if (e.target.closest('input')) return; openLead(tr.dataset.id); }); });
    $$('[data-ck]', box).forEach(function (c) { c.onchange = function () { if (c.checked) S.sel[c.dataset.ck] = 1; else delete S.sel[c.dataset.ck]; c.closest('tr').classList.toggle('sel', c.checked); drawBulk(); }; });
    $('#ckAll').onchange = function () { var on = this.checked; j.leads.forEach(function (l) { if (on) S.sel[l.id] = 1; else delete S.sel[l.id]; }); loadLeads(); };
    $('#pPrev').onclick = function () { S.leadsQ.page--; loadLeads(); window.scrollTo(0, 0); }; $('#pNext').onclick = function () { S.leadsQ.page++; loadLeads(); window.scrollTo(0, 0); };
    var sa = $('#selAll'); if (sa) sa.onclick = async function () { var r = await api('/leads?' + qs({ q: q.q, status: q.status, list: q.list, campaign: q.campaign, verify: q.verify, segment: q.segment, ids: 1, per: 1 })); (r.all_ids || []).forEach(function (id) { S.sel[id] = 1; }); loadLeads(); };
    drawBulk();
  }
  function selIds() { return Object.keys(S.sel); }
  function drawBulk() { var b = $('#bulk'); if (!b) return; var k = selIds().length; b.hidden = !k; $('#bulkN').textContent = k + ' selected'; }
  async function bulkAct(e) {
    var b = e.target.closest('[data-bulk]'); if (!b) return; var ids = selIds(); var a = b.dataset.bulk;
    if (a === 'clear') { S.sel = {}; loadLeads(); return; }
    if (a === 'export') { location.href = '/api/fdl/leads/export?ids=' + ids.join(','); return; }
    if (a === 'delete') { if (!(await confirmBox('Delete ' + ids.length + ' lead' + (ids.length === 1 ? '' : 's') + '?', 'They are removed from every list and campaign. Emails already sent stay in the log.', 'Delete', true))) return; busy(b, true); try { var r = await api('/leads/bulk-delete', { method: 'POST', body: { lead_ids: ids } }); toast(r.deleted + ' deleted', 'ok'); S.sel = {}; S.lists = null; pLeads(); } catch (err) { toast(err.message, 'bad'); busy(b, false); } return; }
    if (a === 'verify') { busy(b, true); await startCheck({ lead_ids: ids }, true); busy(b, false); return; }
    if (a === 'personalize') return openPersonalize({ lead_ids: ids });
    if (a === 'list') return pickList(ids);
    if (a === 'enroll') return pickCampaign(ids);
  }
  // ---------- email check (Task 62) ----------
  function countsText(c) { c = c || {}; return VORDER.filter(function (k) { return c[k]; }).map(function (k) { return c[k] + ' ' + VS[k][0].toLowerCase(); }).join(', ') || 'nothing new'; }
  var watching = {};
  async function startCheck(body, ask) {
    if (ask && !body.reverify) { /* leads checked in the last 30 days are skipped by the server */ }
    try { var v = await api('/leads/verify', { method: 'POST', body: body }); if (!v.job.total) { toast(v.job.skipped_recent ? 'All of them were checked in the last 30 days. Use "check again" to redo them.' : 'Nothing to check', 'ok'); return; } toast('Checking ' + n(v.job.total) + ' email' + (v.job.total === 1 ? '' : 's') + '…'); watchJob(v.job_id); }
    catch (err) { toast(err.message, 'bad'); }
  }
  async function resumeJobs() { try { var r = await api('/verifications', { quiet: true }); (r.jobs || []).filter(function (j) { return j.status === 'running'; }).forEach(function (j) { watchJob(j.id); }); } catch (_) {} }
  function drawJob(j) {
    var box = $('#vjob'); if (!box) return;
    if (!j || j.status !== 'running') { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="vjob"><span class="spin"></span><div class="grow"><div class="small"><b>Checking emails: ' + n(j.processed) + ' of ' + n(j.total) + '</b> <span class="mut">· ' + esc(countsText(j.counts)) + '</span></div><div class="prog"><i style="width:' + j.percent + '%"></i></div></div>' + (ro() ? '' : '<button class="b b--sm b--g" id="vStop">Stop</button>') + '</div>';
    var st = $('#vStop'); if (st) st.onclick = async function () { try { await api('/verifications/' + j.id + '/stop', { method: 'POST' }); } catch (_) {} };
  }
  async function watchJob(id, done) {
    if (watching[id]) return; watching[id] = 1;
    try {
      for (var i = 0; i < 2000; i++) {
        var j; try { j = (await api('/verifications/' + id, { quiet: true })).job; } catch (_) { return; }
        drawJob(j);
        if (j.status !== 'running') { toast((j.status === 'stopped' ? 'Email check stopped: ' : 'Email check done: ') + countsText(j.counts), 'ok'); if ($('#ltable')) { loadLeads(); need(['segments', 'lists']).then(drawVBar).catch(function () {}); } var rt = route(); if (rt.page === 'audience') pAudience(); if (rt.page === 'lists') { S.lists = null; pLists(); } if (rt.page === 'campaign' && rt.sub === 'leads') pCampaign(rt); if (done) done(j); return; }
        await new Promise(function (r) { setTimeout(r, i < 3 ? 1500 : 2500); });
      }
    } finally { delete watching[id]; }
  }
  async function vStatus() { if (S.vstat && Date.now() - S.vstat.at < 600000) return S.vstat; try { S.vstat = await api('/verify/status', { quiet: true }); S.vstat.at = Date.now(); } catch (_) { S.vstat = null; } return S.vstat; }
  function vbarHtml(a, cx) {
    var c = a.verification || {}; var total = a.total || 0; var grp = !!cx; var checked = total - (c.unchecked || 0);
    var bar = total ? VORDER.concat(['unchecked']).filter(function (k) { return c[k]; }).map(function (k) { return '<i style="width:' + (100 * c[k] / total) + '%;background:' + VCOL[k] + '" title="' + esc((VS[k] || ['Not checked'])[0]) + ': ' + c[k] + '"></i>'; }).join('') : '';
    var q = S.leadsQ;
    return '<div class="card vbar"><div class="vbar__top"><div class="grow" style="min-width:0"><b>Email check</b> <span class="small mut">' + n(checked) + ' of ' + n(total) + ' checked' + (c.safe ? ' · <b style="color:#8fe6b6">' + n(c.safe) + ' safe</b> to send' : '') + '</span><div class="tiny mut" id="vMode"></div></div>' +
      (ro() ? '' : '<div class="row">' + (grp ? '' : '<button class="b b--sm" id="vOne">' + ic('mail') + 'Check an address</button>') + '<button class="b b--sm' + (grp ? ' b--p' : '') + '" id="vAll">' + ic('check') + (grp ? 'Check these emails' : 'Check all emails') + '</button><button class="b b--sm' + (grp ? '' : ' b--p') + '" id="vPers">' + ic('sparkle') + 'Personalize verified</button></div>') + '</div>' +
      (total ? '<div class="vseg" aria-hidden="true">' + bar + '</div><div class="vchips">' + VORDER.concat(['unchecked']).map(function (k) { return '<button type="button" class="vck' + (q.verify === k ? ' on' : '') + '" data-v="' + k + '"><i style="background:' + VCOL[k] + '"></i>' + esc((VS[k] || ['Not checked'])[0]) + ' <b>' + n(c[k] || 0) + '</b></button>'; }).join('') + (q.verify ? '<button type="button" class="vck" data-v="">Show all</button>' : '') + '</div>' : '') +
      '<div id="vjob"></div></div>';
  }
  // the group the Leads page is showing: a list (#list/id) or a saved audience (#segment/id)
  function leadsCtx() {
    var r = route();
    if (r.page === 'list') { var l = (S.lists || []).find(function (x) { return x.id === r.id; }); return { type: 'list', id: r.id, obj: l, name: l ? l.name : 'List', back: '#lists', backL: 'All lists', sub: (l ? n(l.lead_count) + ' lead' + (l.lead_count === 1 ? '' : 's') + ' saved in this list' + (l.description ? ' · ' + l.description : '') : '') + '. Check their emails, write first lines, then enroll them in a campaign.', data: l ? { verification: l.verification, total: l.lead_count } : null }; }
    if (r.page === 'segment') { var g = (S.segments || []).find(function (x) { return x.id === r.id; }); return { type: 'segment', id: r.id, obj: g, name: g ? g.name : 'Saved audience', back: '#audience', backL: 'Audience', sub: g ? 'Saved audience: ' + filtText(g.filters) + '. It updates by itself.' : '', data: g ? { verification: g.verification, total: g.count } : null }; }
    return null;
  }
  async function pList(r) { S.leadsQ = Object.assign(S.leadsQ, { list: r.id, segment: '', page: 1, q: '', status: '', campaign: '', verify: '' }); S.fromCtx = true; S.sel = {}; loading(); try { await need(['lists', 'campaigns', 'segments']); } catch (e) { return fail(e); } if (!(S.lists || []).some(function (x) { return x.id === r.id; })) { location.hash = '#lists'; return; } pLeads(r); }
  async function pSegment(r) { S.leadsQ = Object.assign(S.leadsQ, { segment: r.id, list: '', page: 1, q: '', status: '', campaign: '', verify: '' }); S.fromCtx = true; S.sel = {}; loading(); try { await need(['lists', 'campaigns', 'segments']); } catch (e) { return fail(e); } if (!(S.segments || []).some(function (x) { return x.id === r.id; })) { location.hash = '#audience'; return; } pLeads(r); }
  function checkDialog(title, unchecked, go) {
    var m = overlay(head(title) + '<div class="sh__b"><p class="mut" style="margin-top:0">Each address is asked of its own mail server, without sending anything. About 5 at a time; it keeps going while this page is open.</p><label class="sw"><input type="checkbox" id="vRe" /><i></i>Also check again the ones checked in the last 30 days</label>' + (unchecked != null ? '<p class="hint">' + n(unchecked) + ' not checked yet.</p>' : '') + '</div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="vGo">' + ic('check') + 'Start checking</button></div>');
    $('#vGo', m.el).onclick = async function () { busy(this, true); await go($('#vRe', m.el).checked); m.close(); };
  }
  async function runCheck(url, body) { try { var v = await api(url, { method: 'POST', body: body }); if (!v.job.total) { toast(v.job.skipped_recent ? 'All of them were checked in the last 30 days. Tick "check again" to redo them.' : 'Nothing to check', 'ok'); return; } toast('Checking ' + n(v.job.total) + ' email' + (v.job.total === 1 ? '' : 's') + '…'); watchJob(v.job_id); } catch (e) { toast(e.message, 'bad'); } }
  function drawVBar() {
    var box = $('#vbar'); if (!box || !S.aud) return;
    var cx = leadsCtx(); var data = cx ? cx.data : S.aud; if (!data) { box.innerHTML = ''; return; }
    box.innerHTML = vbarHtml(data, cx);
    $$('.vck', box).forEach(function (b) { b.onclick = function () { S.leadsQ.verify = b.dataset.v; S.leadsQ.page = 1; var s2 = $('#lve'); if (s2) s2.value = b.dataset.v; drawVBar(); loadLeads(); }; });
    var o = $('#vOne'); if (o) o.onclick = openCheckOne;
    var al = $('#vAll'); if (al) al.onclick = function () {
      var c = data.verification || {};
      if (!cx) return checkDialog('Check every email', c.unchecked || 0, function (re) { return startCheck({ all: true, reverify: re }); });
      checkDialog('Check the emails in "' + cx.name + '"', c.unchecked || 0, function (re) { return cx.type === 'list' ? runCheck('/lists/' + cx.id + '/verify', { reverify: re }) : runCheck('/leads/verify', { segment_id: cx.id, reverify: re, label: cx.name }); });
    };
    var pp = $('#vPers'); if (pp) pp.onclick = function () { openPersonalize(cx ? (cx.type === 'list' ? { list_id: cx.id, label: cx.name } : { segment_id: cx.id, label: cx.name }) : {}); };
    vStatus().then(function (st) { var el = $('#vMode'); if (!el || !st) return; el.innerHTML = st.method === 'mailbox' ? ic('shield') + ' Full mailbox check' + (st.sender ? ' as ' + esc(st.sender) : '') : st.method === 'hunter' ? ic('info') + ' Mailbox check through your Hunter.io key' : '<span style="color:#ffd88a">' + ic('alert') + ' Domain-only check on this server: ' + esc(st.note) + '</span>'; });
  }
  function openCheckOne() {
    var m = overlay(head('Check email addresses') + '<div class="sh__b"><label class="f"><span>One address, or up to 20 (one per line)</span><textarea class="in" id="coIn" rows="4" placeholder="name@company.com"></textarea></label><div id="coOut" class="stack" style="gap:8px;margin-top:12px"></div><p class="hint">Scores: safe 95 · catch-all 55 · risky 40 · invalid 5 · disposable, dangerous, unknown 0. If the address is one of your leads, the result is saved on it.</p></div><div class="sh__f"><button class="b" data-close>Close</button><button class="b b--p" id="coGo">' + ic('check') + 'Check</button></div>');
    setTimeout(function () { $('#coIn', m.el).focus(); }, 50);
    $('#coGo', m.el).onclick = async function () {
      var b = this; var t = $('#coIn', m.el).value.trim(); if (!t) return; busy(b, true, 'Checking'); var out = $('#coOut', m.el); out.innerHTML = '<div class="loading"><span class="spin"></span> Asking the mail servers…</div>';
      try { var r = await api('/verify/emails', { method: 'POST', body: { text: t } }); out.innerHTML = r.results.map(function (x) { return '<div class="act"><span class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(x.email) + '</b><span class="tiny mut">' + esc(x.detail || '') + '</span></span>' + vchip({ status: x.verdict, score: x.score, reason: x.detail }, true) + '</div>'; }).join(''); if ($('#ltable')) { loadLeads(); need(['segments']).then(drawVBar).catch(function () {}); } }
      catch (e) { out.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; }
      busy(b, false);
    };
  }
  // ---------- personalize verified leads ----------
  function openPersonalize(pre) {
    pre = pre || {}; var segs = S.segments || []; var icp = (S.aud && S.aud.icp) || {};
    var m = overlay(head('Personalize verified leads', '<span class="chip c-ok">' + ic('sparkle') + ' first lines</span>') + '<div class="sh__b"><p class="mut" style="margin-top:0">Writes a personal first line for each lead whose email passed the check, from what research found (niche, place, followers, website) and who you target. Put <code>{{first_line}}</code> in your email' + (icp.offer ? ', and <code>{{offer_line}}</code> for your offer' : '') + '.</p>' +
      (!icp.niche && !icp.offer ? '<div class="callout callout--info small" style="margin-bottom:12px">' + ic('target') + '<span>Tip: fill in <a href="#audience">who you target</a> (your offer and tone) for better lines.</span></div>' : '') +
      '<div class="stack" style="gap:10px">' + (pre.label ? '<p class="small" style="margin:0">Leads in <b>' + esc(pre.label) + '</b> (only the verified ones are used)</p>' : pre.lead_ids ? '<p class="small" style="margin:0"><b>' + pre.lead_ids.length + ' selected lead' + (pre.lead_ids.length === 1 ? '' : 's') + '</b> (only the verified ones are used)</p>' : '') +
      '<label class="f"><span>Which leads</span><select class="in" id="peV"><option value="safe">Safe only</option><option value="safe,catch_all">Safe + catch-all</option><option value="safe,catch_all,risky">Safe, catch-all and risky</option></select></label>' +
      (segs.length && !pre.lead_ids && !pre.list_id && !pre.segment_id ? '<label class="f"><span>Saved audience <span class="hint">(optional)</span></span><select class="in" id="peS"><option value="">All of them</option>' + segs.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label>' : '') +
      '<label class="sw"><input type="checkbox" id="peO" /><i></i>Write again for leads that already have a first line</label></div><div id="peOut" style="margin-top:14px"></div></div>' +
      '<div class="sh__f"><button class="b" id="peAi">' + ic('key') + 'Ask my AI</button><span class="grow"></span><button class="b" data-close>Close</button><button class="b b--p" id="peGo">' + ic('sparkle') + 'Write them now</button></div>');
    function body(mode) { var o = { verdicts: $('#peV', m.el).value, overwrite: $('#peO', m.el).checked, mode: mode }; var sg = $('#peS', m.el); if (sg && sg.value) o.segment_id = sg.value; if (pre.lead_ids) o.lead_ids = pre.lead_ids; if (pre.list_id) o.list_id = pre.list_id; if (pre.segment_id) o.segment_id = pre.segment_id; return o; }
    $('#peGo', m.el).onclick = async function () {
      var b = this; busy(b, true, 'Writing');
      try { var r = await api('/personalize/verified', { method: 'POST', body: body('builtin') }); var out = $('#peOut', m.el);
        out.innerHTML = r.written ? '<div class="callout callout--ok small">' + ic('check') + '<span><b>' + n(r.written) + ' first line' + (r.written === 1 ? '' : 's') + ' written.</b> Use <code>{{first_line}}</code> in a campaign email. You can edit any of them on the lead.</span></div><div class="stack" style="gap:8px;margin-top:10px">' + r.samples.map(function (x) { return '<div class="pesample"><b class="small">' + esc(x.name || x.email) + '</b><p>' + esc(x.first_line) + (x.offer_line ? ' <span class="mut">' + esc(x.offer_line) + '</span>' : '') + '</p></div>'; }).join('') + '</div>' : '<div class="callout callout--warn small">' + ic('info') + '<span>' + esc(r.note || 'Nothing to write.') + '</span></div>';
        if ($('#ltable')) loadLeads();
      } catch (e) { toast(e.message, 'bad'); }
      busy(b, false);
    };
    $('#peAi', m.el).onclick = async function () {
      var b = this; busy(b, true);
      try { var r = await api('/personalize/verified', { method: 'POST', body: body('ai') }); $('#peOut', m.el).innerHTML = '<div class="callout callout--info small">' + ic('key') + '<span>Your AI (connected by MCP or your Leads key, see <a href="#settings">Settings</a>) can write them with more care. Paste this to it:</span></div><div class="code" style="white-space:pre-wrap;margin-top:10px" id="peP">' + esc(r.prompt) + '</div><button class="b b--sm" id="pePC" style="margin-top:8px">' + ic('copy') + 'Copy</button><p class="hint">' + n(r.count) + ' verified lead' + (r.count === 1 ? '' : 's') + ' waiting. Your AI also sees this request when it opens personalize_verified.</p>'; $('#pePC', m.el).onclick = function () { copy($('#peP', m.el).textContent); }; }
      catch (e) { toast(e.message, 'bad'); }
      busy(b, false);
    };
  }
  function pickList(ids) {
    var m = overlay(head('Add ' + ids.length + ' lead' + (ids.length === 1 ? '' : 's') + ' to a list') + '<div class="sh__b"><div class="stack">' + (S.lists || []).map(function (l) { return '<label class="pickrow"><input type="radio" name="pl" value="' + l.id + '" class="ckb" /><span class="grow"><b>' + esc(l.name) + '</b><div class="tiny mut">' + n(l.lead_count) + ' leads</div></span></label>'; }).join('') + '<label class="f"><span>Or a new list</span><input class="in" id="plNew" placeholder="List name" /></label></div><div class="err" id="plErr"></div></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="plGo">Add</button></div>');
    $('#plGo', m.el).onclick = async function () {
      var b = this; var id = (m.el.querySelector('input[name=pl]:checked') || {}).value; var nm = $('#plNew', m.el).value.trim();
      if (!id && !nm) { $('#plErr', m.el).textContent = 'Pick a list or type a new name.'; return; }
      busy(b, true);
      try { if (!id) id = (await api('/lists', { method: 'POST', body: { name: nm } })).list.id; var r = await api('/lists/' + id + '/leads', { method: 'POST', body: { lead_ids: ids } }); toast(r.added + ' added to the list', 'ok'); m.close(); S.lists = null; await need(['lists']); if ($('#ltable')) pLeads(); }
      catch (e) { busy(b, false); $('#plErr', m.el).textContent = e.message; }
    };
  }
  function pickCampaign(ids) {
    var cs = (S.campaigns || []).filter(function (c) { return c.status !== 'completed'; });
    var m = overlay(head('Enroll ' + ids.length + ' lead' + (ids.length === 1 ? '' : 's')) + '<div class="sh__b">' + (cs.length ? '<div class="stack">' + cs.map(function (c) { return '<label class="pickrow"><input type="radio" name="pc" value="' + c.id + '" class="ckb" /><span class="grow"><b>' + esc(c.name) + '</b><div class="tiny mut">' + n(c.stats.enrolled) + ' enrolled · ' + c.inboxes.length + ' inbox' + (c.inboxes.length === 1 ? '' : 'es') + '</div></span>' + chip(CS, c.status) + '</label>'; }).join('') + '</div><p class="hint" style="margin-top:12px">Each lead is given exactly one of the campaign\'s inboxes and gets every email from that inbox. Leads already in a running campaign, bounced or unsubscribed are skipped.</p>' : '<div class="empty"><h3>No campaign yet</h3><p>Make a campaign first.</p><a class="b b--p" href="#new-campaign">New campaign</a></div>') + '<div class="err" id="pcErr"></div></div>' + (cs.length ? '<div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="pcGo">Enroll</button></div>' : ''));
    var go = $('#pcGo', m.el); if (!go) return;
    go.onclick = async function () {
      var b = this; var id = (m.el.querySelector('input[name=pc]:checked') || {}).value; if (!id) { $('#pcErr', m.el).textContent = 'Pick a campaign.'; return; }
      busy(b, true);
      try { var r = await api('/campaigns/' + id + '/enroll', { method: 'POST', body: { lead_ids: ids } }); m.close(); toast(r.enrolled + ' enrolled' + skippedText(r.skipped), 'ok'); S.sel = {}; S.campaigns = null; await need(['campaigns']); if ($('#ltable')) pLeads(); }
      catch (e) { busy(b, false); $('#pcErr', m.el).textContent = e.message; }
    };
  }
  function skippedText(sk) { if (!sk) return ''; var lab = { already_in_campaign: 'already in it', active_in_other_campaign: 'busy in another campaign', bounced: 'bounced', unsubscribed: 'unsubscribed', failed_check: 'invalid email', not_verified: 'not verified enough for this campaign', not_found: 'not found', paused: 'paused' }; var p = Object.keys(sk).filter(function (k) { return sk[k]; }).map(function (k) { return sk[k] + ' ' + lab[k]; }); return p.length ? ' (skipped: ' + p.join(', ') + ')' : ''; }

  // ----- one lead -----
  var CUSTOM_ORDER = ['first_line', 'offer_line', 'subject_line', 'opener', 'follow_up_subject', 'follow_up_line', 'third_follow_up_subject', 'third_follow_up_line', 'coaching_type', 'niche', 'buying_signal_score', 'research_notes'];
  var CUSTOM_LABEL = { first_line: 'Personal first line', offer_line: 'Offer line', subject_line: 'Subject line (email 1)', opener: 'Opener (email 1)', follow_up_subject: 'Follow-up subject (email 2)', follow_up_line: 'Follow-up line (email 2)', third_follow_up_subject: 'Third subject (email 3)', third_follow_up_line: 'Third line (email 3)', coaching_type: 'Coaching type', niche: 'Niche', buying_signal_score: 'Buying signal (0–100)', research_notes: 'Research notes' };
  var LONG = { first_line: 1, offer_line: 1, opener: 1, follow_up_line: 1, third_follow_up_line: 1, research_notes: 1 };
  async function openLead(id) {
    var m = overlay(head('Lead') + '<div class="sh__b"><div class="loading"><span class="spin"></span></div></div>', { side: true, noFocus: true });
    var l; try { l = (await api('/leads/' + id)).lead; } catch (e) { $('.sh__b', m.el).innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; return; }
    drawLead(m, l);
  }
  function drawLead(m, l) {
    var cf = l.custom_fields || {}; var keys = CUSTOM_ORDER.concat(Object.keys(cf).filter(function (k) { return CUSTOM_ORDER.indexOf(k) < 0; }));
    var sheet = $('.sheet', m.el);
    sheet.innerHTML = head(nameOf(l), chip(LS, l.status)) + '<div class="sh__b"><form id="lf" class="stack">' +
      '<div class="row">' + vchip(l.verification, true) + (l.verification ? '<span class="tiny mut" style="flex:1;min-width:0">' + esc(l.verification.reason || '') + (l.verified_at ? ' · ' + ago(l.verified_at) : '') + '</span>' : '') + '<button type="button" class="b b--sm right" id="lvB">' + ic('check') + 'Check email</button></div>' +
      '<div class="fgrid"><label class="f"><span>First name</span><input class="in" name="first_name" value="' + esc(l.first_name) + '" /></label><label class="f"><span>Last name</span><input class="in" name="last_name" value="' + esc(l.last_name) + '" /></label><label class="f"><span>Email</span><input class="in" name="email" type="email" value="' + esc(l.email) + '" /></label><label class="f"><span>Company</span><input class="in" name="company" value="' + esc(l.company) + '" /></label><label class="f"><span>Title / role</span><input class="in" name="title" value="' + esc(l.title) + '" /></label><label class="f"><span>Status</span><select class="in" name="status">' + Object.keys(LS).map(function (k) { return '<option value="' + k + '"' + (l.status === k ? ' selected' : '') + '>' + LS[k][0] + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="sec" style="margin-top:6px"><h3>Personalization (custom fields)</h3><p class="hint" style="margin:-4px 0 10px">Use these in emails as {{custom:name}}. Saving always keeps every field together.</p><div class="stack" id="cfBox">' + keys.map(function (k) { return cfRow(k, cf[k]); }).join('') + '</div><button type="button" class="b b--sm" id="cfAdd" style="margin-top:10px">' + ic('plus') + 'Add a field</button></div>' +
      '<div class="sec"><h3>Lists</h3><div class="row">' + ((S.lists || []).length ? S.lists.map(function (x) { return '<label class="sw small" style="font-weight:600"><input type="checkbox" name="lists" value="' + x.id + '"' + (l.list_ids.indexOf(x.id) >= 0 ? ' checked' : '') + ' /><i></i>' + esc(x.name) + '</label>'; }).join('') : '<span class="mut small">No lists yet.</span>') + '</div></div>' +
      '<div class="err" id="lfErr"></div></form>' +
      '<hr class="sep"><div class="sec"><h3>Campaigns</h3>' + (l.enrollments.length ? l.enrollments.map(function (e) { return '<div class="act"><span class="grow"><b>' + esc(e.campaign) + '</b><div class="tiny mut">From ' + esc(e.inbox || '—') + ' · ' + e.current_step + ' email' + (e.current_step === 1 ? '' : 's') + ' sent' + (e.next_send_at && e.status === 'active' ? ' · next ' + dt(e.next_send_at) : '') + (e.stopped_reason ? ' · stopped: ' + esc(e.stopped_reason) : '') + '</div></span><span>' + chip({ active: ['Active', 'c-ok'], pending: ['Waiting to start', 'c-mut'], completed: ['Done', 'c-blue'], stopped: ['Stopped', 'c-warn'] }, e.status) + '</span></div>'; }).join('') : '<p class="mut small" style="margin:0">Not in any campaign.</p>') + '</div>' +
      '<div class="sec"><h3>Emails sent</h3>' + (l.sent.length ? l.sent.slice().reverse().map(function (x) { return '<details class="more" style="border-bottom:1px solid var(--line);padding:4px 0"><summary><b style="color:var(--tx)">' + esc(x.subject || '(no subject)') + '</b> <span class="tiny">· ' + (x.manual ? 'reply' : 'step ' + x.step_number) + ' · ' + dt(x.sent_at) + (x.status !== 'sent' ? ' · ' + esc(x.status) : '') + (x.opened_at ? ' · opened' : '') + '</span></summary><div class="msg msg--out" style="max-width:100%;margin:8px 0">' + esc(x.body || x.error || '') + '</div></details>'; }).join('') : '<p class="mut small" style="margin:0">Nothing sent yet.</p>') + '</div>' +
      '<div class="sec"><h3>Replies</h3>' + (l.replies.length ? l.replies.slice().reverse().map(function (r) { return '<div class="msg msg--in" style="max-width:100%;margin-bottom:8px"><div class="msg__m"><b>' + esc(r.subject || 'Reply') + '</b>' + chip(RC, r.category) + '<span>' + dt(r.received_at) + '</span></div>' + esc(r.body_text) + '</div>'; }).join('') + (l.replies[0] && l.replies[0].thread_id ? '<button class="b b--sm" id="lThread">' + ic('reply') + 'Open conversation</button>' : '') : '<p class="mut small" style="margin:0">No replies.</p>') + '</div>' +
      '</div><div class="sh__f">' + (S.me.kind !== 'ai' ? '<button class="b b--d" id="lDel">' + ic('trash') + 'Delete</button>' : '') + '<span class="grow"></span><button class="b" data-close>Close</button><button class="b b--p" id="lSave">Save</button></div>';
    $('#cfAdd', sheet).onclick = function () { var k = prompt('Field name (letters, numbers, _):'); if (!k) return; k = k.toLowerCase().replace(/^custom:/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); if (!k || $('[data-cf="' + k + '"]', sheet)) return; $('#cfBox', sheet).insertAdjacentHTML('beforeend', cfRow(k, '')); $('[data-cf="' + k + '"]', sheet).focus(); };
    $('#lvB', sheet).onclick = async function () { busy(this, true); try { await api('/leads/' + l.id + '/verify', { method: 'POST' }); l = (await api('/leads/' + l.id)).lead; drawLead(m, l); } catch (e) { toast(e.message, 'bad'); busy(this, false); } };
    var th = $('#lThread', sheet); if (th) th.onclick = function () { openThread(l.replies[0].thread_id); };
    var del = $('#lDel', sheet); if (del) del.onclick = async function () { if (!(await confirmBox('Delete this lead?', esc(l.email) + ' is removed from every list and campaign.', 'Delete', true))) return; try { await api('/leads/' + l.id, { method: 'DELETE' }); m.close(); toast('Deleted', 'ok'); if ($('#ltable')) loadLeads(); } catch (e) { toast(e.message, 'bad'); } };
    $('#lSave', sheet).onclick = async function () {
      var b = this; var f = $('#lf', sheet); var body = { custom_fields: {} };
      ['first_name', 'last_name', 'email', 'company', 'title', 'status'].forEach(function (k) { body[k] = f.elements[k].value; });
      $$('[data-cf]', sheet).forEach(function (x) { body.custom_fields[x.dataset.cf] = x.value; }); // the full set, every time
      body.list_ids = $$('input[name=lists]:checked', sheet).map(function (x) { return x.value; });
      busy(b, true);
      try { var r = await api('/leads/' + l.id, { method: 'PUT', body: body }); toast('Saved', 'ok'); drawLead(m, r.lead); if ($('#ltable')) loadLeads(); }
      catch (e) { busy(b, false); $('#lfErr', sheet).textContent = e.message; }
    };
  }
  function cfRow(k, v) { var lab = CUSTOM_LABEL[k] || k.replace(/_/g, ' '); var own = k === 'first_line' || k === 'offer_line' || ((S.aud && S.aud.fields) || []).some(function (f) { return f.key === k; }); var tag = '<code class="tiny mut" style="margin-left:auto;font-weight:500">{{' + (own ? '' : 'custom:') + esc(k) + '}}</code>'; return '<label class="f"><span>' + esc(lab) + tag + '</span>' + (LONG[k] || String(v || '').length > 90 ? '<textarea class="in" rows="3" style="min-height:76px" data-cf="' + esc(k) + '">' + esc(v || '') + '</textarea>' : '<input class="in" data-cf="' + esc(k) + '"' + (k === 'buying_signal_score' ? ' type="number" min="0" max="100"' : '') + ' value="' + esc(v == null ? '' : v) + '" />') + '</label>'; }
  function openLeadForm() {
    var m = overlay(head('Add a lead') + '<div class="sh__b"><form id="nl" class="stack"><div class="fgrid"><label class="f"><span>Email *</span><input class="in" name="email" type="email" required /></label><label class="f"><span>First name</span><input class="in" name="first_name" /></label><label class="f"><span>Last name</span><input class="in" name="last_name" /></label><label class="f"><span>Company</span><input class="in" name="company" /></label><label class="f"><span>Title / role</span><input class="in" name="title" /></label><label class="f"><span>List</span><select class="in" name="list_id"><option value="">No list</option>' + (S.lists || []).map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label></div><div class="err" id="nlErr"></div></form></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="nlGo">Add lead</button></div>');
    $('#nlGo', m.el).onclick = async function () {
      var f = $('#nl', m.el); var b = this; var body = {}; ['email', 'first_name', 'last_name', 'company', 'title', 'list_id'].forEach(function (k) { body[k] = f.elements[k].value; });
      busy(b, true); try { var r = await api('/leads', { method: 'POST', body: body }); m.close(); toast('Lead added', 'ok'); S.lists = null; await need(['lists']); pLeads(); openLead(r.lead.id); } catch (e) { busy(b, false); $('#nlErr', m.el).textContent = e.message; }
    };
  }
  // ----- import -----
  var FIELD_OPTS = [['email', 'Email'], ['first_name', 'First name'], ['last_name', 'Last name'], ['full_name', 'Full name (split)'], ['company', 'Company'], ['title', 'Title / role'], ['skip', 'Skip this column']];
  function openImport() {
    var csv = ''; var mapping = null;
    var m = overlay(head('Import leads from CSV') + '<div class="sh__b"><div class="stack" id="impBody">' +
      '<label class="pickrow" style="justify-content:center;flex-direction:column;padding:26px;border-style:dashed;text-align:center" id="drop"><input type="file" accept=".csv,text/csv,text/plain" id="impFile" class="sr" />' + ic('upload') + '<b>Choose a CSV file</b><span class="small mut">or drop it here. The first row must be the column names, with one column called email.</span></label>' +
      '<details class="more"><summary>Or paste the CSV text</summary><textarea class="in" id="impText" rows="5" placeholder="first_name,last_name,email,company,opener&#10;Ada,Lovelace,ada@example.com,Analytical Co,Loved your podcast…"></textarea></details>' +
      '<div class="fgrid"><label class="f"><span>Put them in a list</span><select class="in" id="impList"><option value="">No list</option><option value="__new">New list…</option>' + (S.lists || []).map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label><label class="f" id="impNewW" hidden><span>New list name</span><input class="in" id="impNew" placeholder="e.g. Coaches, March" /></label></div>' +
      '<label class="sw"><input type="checkbox" id="impUpd" checked /><i></i>Update leads that already exist (matched by email)</label>' +
      '<div id="impMap"></div><div class="err" id="impErr"></div></div></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b" id="impCheck">Check file</button><button class="b b--p" id="impGo" disabled>Import</button></div>', { wide: true });
    var el = m.el;
    $('#impList', el).onchange = function () { $('#impNewW', el).hidden = this.value !== '__new'; };
    function setCsv(t) { csv = t; mapping = null; $('#impGo', el).disabled = true; check(); }
    $('#impFile', el).onchange = function () { var f = this.files[0]; if (!f) return; if (f.size > 3.5 * 1024 * 1024) { $('#impErr', el).textContent = 'This file is over 3.5 MB. Split it into smaller files.'; return; } var rd = new FileReader(); rd.onload = function () { $('#drop b', el).textContent = f.name; setCsv(String(rd.result)); }; rd.readAsText(f); };
    var drop = $('#drop', el); ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('on'); }); }); drop.addEventListener('dragleave', function () { drop.classList.remove('on'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('on'); var f = e.dataTransfer.files[0]; if (f) { var dtf = new DataTransfer(); dtf.items.add(f); $('#impFile', el).files = dtf.files; $('#impFile', el).dispatchEvent(new Event('change')); } });
    $('#impCheck', el).onclick = function () { var t = $('#impText', el).value.trim(); if (t) csv = t; check(); };
    function body(dry) { var mp = {}; $$('[data-col]', el).forEach(function (s) { mp[s.dataset.col] = s.value; }); var lv = $('#impList', el).value; return { csv: csv, dry_run: dry, mapping: Object.keys(mp).length ? mp : undefined, update_existing: $('#impUpd', el).checked, list_id: lv && lv !== '__new' ? lv : undefined, new_list_name: lv === '__new' ? ($('#impNew', el).value.trim() || 'Imported ' + new Date().toLocaleDateString()) : undefined }; }
    async function check() {
      if (!csv.trim()) { $('#impErr', el).textContent = 'Choose a file or paste the CSV text first.'; return; }
      $('#impErr', el).textContent = ''; var b = $('#impCheck', el); busy(b, true);
      try {
        var r = await api('/leads/import', { method: 'POST', body: body(true) }); mapping = r.mapping;
        $('#impMap', el).innerHTML = '<div class="callout callout--ok">' + ic('check') + '<div><b>' + n(r.created) + ' new lead' + (r.created === 1 ? '' : 's') + ', ' + n(r.updated) + ' to update</b>' + (r.skipped.length ? '<div class="small mut">' + r.skipped.length + (r.skipped.length >= 50 ? '+' : '') + ' rows skipped (e.g. row ' + r.skipped[0].row + ': ' + esc(r.skipped[0].reason) + ')</div>' : '') + '</div></div>' +
          '<div class="sec" style="margin-top:14px"><h3>How each column is read</h3><div class="tablewrap"><table class="t"><thead><tr><th>Column in your file</th><th>Saved as</th></tr></thead><tbody>' + r.mapping.map(function (x) { var isC = x.field.indexOf('custom:') === 0; return '<tr style="cursor:default"><td><b>' + esc(x.column) + '</b></td><td><select class="in" data-col="' + esc(x.column) + '" style="min-height:36px;padding:6px 30px 6px 10px">' + FIELD_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (x.field === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '<option value="' + esc(isC ? x.field : 'custom:' + x.column.toLowerCase().replace(/[^a-z0-9]+/g, '_')) + '"' + (isC ? ' selected' : '') + '>Custom field: {{' + esc(isC ? x.field : 'custom:' + x.column.toLowerCase().replace(/[^a-z0-9]+/g, '_')) + '}}</option></select></td></tr>'; }).join('') + '</tbody></table></div></div>';
        $$('[data-col]', el).forEach(function (s) { s.onchange = function () { $('#impGo', el).disabled = true; check(); }; });
        $('#impGo', el).disabled = !(r.created + r.updated);
      } catch (e) { $('#impErr', el).textContent = e.message; $('#impGo', el).disabled = true; }
      busy(b, false);
    }
    $('#impGo', el).onclick = async function () {
      var b = this; busy(b, true, 'Importing');
      try { var r = await api('/leads/import', { method: 'POST', body: body(false) }); m.close(); toast(r.created + ' added, ' + r.updated + ' updated', 'ok'); S.lists = null; await need(['lists']); if (r.list_id) S.leadsQ.list = r.list_id; S.leadsQ.page = 1; location.hash = '#leads'; pLeads(); }
      catch (e) { busy(b, false); $('#impErr', el).textContent = e.message; }
    };
  }

  // ============================================================
  // LISTS
  // ============================================================
  function miniV(v, total) { v = v || {}; if (!total) return ''; var checked = total - (v.unchecked || 0); return '<div class="vseg vseg--sm" aria-hidden="true">' + VORDER.concat(['unchecked']).filter(function (k) { return v[k]; }).map(function (k) { return '<i style="width:' + (100 * v[k] / total) + '%;background:' + VCOL[k] + '"></i>'; }).join('') + '</div><div class="tiny mut">' + (checked ? n(checked) + ' checked: ' + VORDER.filter(function (k) { return v[k]; }).map(function (k) { return '<span style="color:' + VCOL[k] + '">' + n(v[k]) + ' ' + VS[k][0].toLowerCase() + '</span>'; }).join(' · ') : 'Emails not checked yet') + (v.unchecked && checked ? ' · ' + n(v.unchecked) + ' not checked' : '') + '</div>'; }
  async function pLists() {
    loading(); try { await need(['lists']); } catch (e) { return fail(e); }
    main.innerHTML = '<div class="hero"><div><h1>Lists</h1><p>Lists are where your leads are saved. Open one to see its leads, check their emails and write first lines. A campaign sends to the lists you pick.</p></div><div class="hero__act">' + (ro() ? '' : '<button class="b b--p" id="nlB">' + ic('plus') + 'New list</button>') + '</div></div>' +
      (S.lists.length ? '<div class="ccards">' + S.lists.map(function (l) { return '<div class="card ccard" data-list="' + l.id + '" role="link" tabindex="0" aria-label="Open list ' + esc(l.name) + '"><div class="row" style="flex-wrap:nowrap"><span class="ibx__ic">' + ic('list') + '</span><div class="grow" style="min-width:0"><h3 class="ell">' + esc(l.name) + '</h3><div class="small mut">' + n(l.lead_count) + ' lead' + (l.lead_count === 1 ? '' : 's') + (l.personalized ? ' · ' + n(l.personalized) + ' with a first line' : '') + ' · made ' + ago(l.created_at) + '</div></div><span class="mut">' + ic('down', 'rot') + '</span></div>' + (l.description ? '<p class="small mut" style="margin:0">' + esc(l.description) + '</p>' : '') + miniV(l.verification, l.lead_count) +
        '<div class="row"><button class="b b--sm" data-la="view">' + ic('users') + 'Open</button>' + (ro() ? '' : '<button class="b b--sm" data-la="verify">' + ic('check') + 'Check emails</button><button class="b b--sm" data-la="pers">' + ic('sparkle') + 'Personalize</button><button class="b b--sm b--g" data-la="edit" aria-label="Rename">' + ic('edit') + '</button><button class="b b--sm b--g" data-la="del" aria-label="Delete list">' + ic('trash') + '</button>') + '</div></div>'; }).join('') + '</div>' : '<div class="empty"><h3>No lists yet</h3><p>Make a list here, or make one while importing a CSV or adding research results.</p></div>') + '<div id="vjob"></div>';
    var nb = $('#nlB'); if (nb) nb.onclick = function () { listForm(); };
    resumeJobs();
    $$('[data-list]').forEach(function (c) {
      var id = c.dataset.list; var l = S.lists.find(function (x) { return x.id === id; });
      c.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); location.hash = '#list/' + id; } });
      c.addEventListener('click', async function (e) {
        var b = e.target.closest('[data-la]'); if (!b) { if (!e.target.closest('button,a,input')) location.hash = '#list/' + id; return; } var a = b.dataset.la;
        if (a === 'view') location.hash = '#list/' + id;
        if (a === 'edit') listForm(l);
        if (a === 'verify') checkDialog('Check the emails in "' + l.name + '"', (l.verification || {}).unchecked, function (re) { return runCheck('/lists/' + id + '/verify', { reverify: re }); });
        if (a === 'pers') openPersonalize({ list_id: id, label: l.name });
        if (a === 'del') { if (!(await confirmBox('Delete "' + l.name + '"?', 'Only the list is deleted. The ' + n(l.lead_count) + ' leads stay.', 'Delete list', true))) return; try { await api('/lists/' + id, { method: 'DELETE' }); toast('List deleted', 'ok'); S.lists = null; pLists(); } catch (err) { toast(err.message, 'bad'); } }
      });
    });
  }
  function listForm(l) {
    var m = overlay(head(l ? 'Rename list' : 'New list') + '<div class="sh__b"><div class="stack"><label class="f"><span>Name</span><input class="in" id="lnm" value="' + esc(l ? l.name : '') + '" /></label><label class="f"><span>Note (optional)</span><input class="in" id="lds" value="' + esc(l ? l.description || '' : '') + '" /></label><div class="err" id="lErr"></div></div></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="lGo">' + (l ? 'Save' : 'Make list') + '</button></div>');
    $('#lGo', m.el).onclick = async function () { var b = this; busy(b, true); try { await api(l ? '/lists/' + l.id : '/lists', { method: l ? 'PUT' : 'POST', body: { name: $('#lnm', m.el).value, description: $('#lds', m.el).value } }); m.close(); S.lists = null; if (route().page === 'list') { await need(['lists']); pLeads(route()); } else pLists(); } catch (e) { busy(b, false); $('#lErr', m.el).textContent = e.message; } };
  }

  // ============================================================
  // INBOXES
  // ============================================================
  async function pInboxes() {
    loading(); try { await need(['inboxes']); } catch (e) { return fail(e); }
    var human = S.me.kind !== 'ai';
    main.innerHTML = '<div class="hero"><div><h1>Inboxes</h1><p>The mailboxes your campaigns send from. Each lead always gets every email from the same inbox. Passwords are stored encrypted and are never shown again.</p></div><div class="hero__act">' + (human ? '<button class="b b--p" id="aiB">' + ic('plus') + 'Add inbox</button>' : '') + '</div></div>' +
      (S.inboxes.length ? '<div class="ccards">' + S.inboxes.map(function (x) {
        return '<div class="card ibx" data-ib="' + x.id + '"><div class="ibx__h"><span class="ibx__ic">' + esc(initials(x.display_name || x.email_address)) + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(x.email_address) + '</b><div class="small mut ell">' + esc(x.display_name || 'No sender name') + ' · ' + esc(x.provider) + '</div></div>' + chip(HS, x.health_state) + '</div>' +
          '<div class="ibx__meta">' + (x.can_send_campaigns ? '<span class="chip c-ok">Can send</span>' : '<span class="chip c-bad">Cannot send</span>') + (x.can_read_replies ? '<span class="chip c-ok">Reads replies</span>' : '<span class="chip c-warn">Replies not read</span>') + (x.status !== 'active' ? '<span class="chip c-warn">Paused</span>' : '') + '<span class="chip c-mut nodot">' + x.sent_today + ' / ' + x.daily_limit + ' today</span></div>' +
          (x.last_error ? '<div class="callout callout--warn small" style="padding:9px 12px">' + ic('alert') + '<span>' + esc(x.last_error) + '</span></div>' : '') +
          '<div class="tiny mut">Checked ' + ago(x.last_checked_at) + (x.reply_checked_at ? ' · replies read ' + ago(x.reply_checked_at) : '') + (x.campaigns.length ? ' · used by ' + x.campaigns.map(function (c) { return esc(c.name); }).join(', ') : '') + '</div>' +
          '<div class="row"><button class="b b--sm" data-ia="check">' + ic('refresh') + 'Check now</button>' + (human ? (x.health_state === 'unhealthy' ? '<button class="b b--sm b--p" data-ia="reconnect">' + ic('key') + 'Reconnect</button>' : '') + '<button class="b b--sm" data-ia="edit">' + ic('edit') + 'Edit</button><button class="b b--sm b--g" data-ia="toggle">' + (x.status === 'active' ? ic('pause') + 'Pause' : ic('play') + 'Resume') + '</button><button class="b b--sm b--g" data-ia="del" aria-label="Remove inbox">' + ic('trash') + '</button>' : '') + '</div></div>';
      }).join('') + '</div>' : '<div class="empty"><h3>No inboxes yet</h3><p>Add a Gmail (or other) mailbox with an App Password. You can add several and spread leads across them.</p>' + (human ? '<button class="b b--p" id="aiB2">' + ic('plus') + 'Add inbox</button>' : '') + '</div>') +
      '<div class="card" style="margin-top:16px"><h3>How to get a Gmail App Password</h3><ol class="small mut" style="margin:8px 0 0;padding-left:18px;line-height:1.8"><li>Turn on 2-Step Verification for that Google account.</li><li>Open <b style="color:var(--tx)">myaccount.google.com/apppasswords</b>, type a name like "Leads System" and press Create.</li><li>Copy the 16 letters and paste them here. IMAP must be on (Gmail → Settings → Forwarding and POP/IMAP) so replies can be read.</li></ol><p class="tiny mut" style="margin:10px 0 0">Gmail allows about 500 emails a day on a normal account (2,000 on Google Workspace). Keep each inbox well under that: 30–50 a day is safest for cold email.</p></div>';
    var a1 = $('#aiB'), a2 = $('#aiB2'); if (a1) a1.onclick = function () { inboxForm(); }; if (a2) a2.onclick = function () { inboxForm(); };
    $$('[data-ib]').forEach(function (c) {
      var x = S.inboxes.find(function (y) { return y.id === c.dataset.ib; });
      c.addEventListener('click', async function (e) {
        var b = e.target.closest('[data-ia]'); if (!b) return; var a = b.dataset.ia;
        if (a === 'check') { busy(b, true); try { var r = await api('/inboxes/' + x.id + '/health', { method: 'POST' }); toast(r.inbox.can_send_campaigns ? 'Working' : 'Problem: ' + (r.inbox.last_error || 'cannot send'), r.inbox.can_send_campaigns ? 'ok' : 'bad'); S.inboxes = null; pInboxes(); } catch (err) { toast(err.message, 'bad'); busy(b, false); } }
        if (a === 'edit') inboxForm(x);
        if (a === 'reconnect') reconnect(x);
        if (a === 'toggle') { busy(b, true); try { await api('/inboxes/' + x.id, { method: 'PUT', body: { status: x.status === 'active' ? 'paused' : 'active' } }); S.inboxes = null; pInboxes(); } catch (err) { toast(err.message, 'bad'); busy(b, false); } }
        if (a === 'del') { if (!(await confirmBox('Remove ' + x.email_address + '?', 'Leads waiting on this inbox are stopped. Sent emails stay in the log.', 'Remove', true))) return; try { await api('/inboxes/' + x.id, { method: 'DELETE' }); S.inboxes = null; pInboxes(); } catch (err) { if (err.status === 409 && (await confirmBox('Still sending', esc(err.message) + '<br><br>Remove it anyway?', 'Remove anyway', true))) { await api('/inboxes/' + x.id + '?force=1', { method: 'DELETE' }).catch(function (e2) { toast(e2.message, 'bad'); }); S.inboxes = null; pInboxes(); } else if (err.status !== 409) toast(err.message, 'bad'); } }
      });
    });
  }
  function reconnect(x) {
    var m = overlay(head('Reconnect ' + x.email_address) + '<div class="sh__b"><div class="stack"><p class="small mut" style="margin:0">Make a new App Password for this account and paste it here.</p><label class="f"><span>New App Password</span><input class="in" id="rpw" type="password" autocomplete="new-password" placeholder="16 letters" /></label><div class="err" id="rErr"></div></div></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="rGo">Reconnect</button></div>');
    $('#rGo', m.el).onclick = async function () { var b = this; busy(b, true, 'Testing'); try { var r = await api('/inboxes/' + x.id + '/reconnect', { method: 'POST', body: { app_password: $('#rpw', m.el).value } }); if (!r.inbox.can_send_campaigns) throw new Error(r.inbox.last_error || 'Still not working.'); m.close(); toast('Reconnected', 'ok'); S.inboxes = null; pInboxes(); } catch (e) { busy(b, false); $('#rErr', m.el).textContent = e.message; } };
  }
  function inboxForm(x) {
    var pre = S.presets || {}; var p = (x && x.provider) || 'gmail';
    var m = overlay(head(x ? 'Edit inbox' : 'Add an inbox') + '<div class="sh__b"><form class="stack" id="ibf" autocomplete="off">' +
      '<label class="f"><span>Provider</span><select class="in" name="provider">' + [['gmail', 'Gmail / Google Workspace'], ['outlook', 'Outlook / Microsoft 365'], ['zoho', 'Zoho Mail'], ['other', 'Other (I have SMTP settings)']].map(function (o) { return '<option value="' + o[0] + '"' + (p === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<div class="fgrid"><label class="f"><span>Email address</span><input class="in" name="email_address" type="email" value="' + esc(x ? x.email_address : '') + '" /></label><label class="f"><span>Sender name</span><input class="in" name="display_name" placeholder="e.g. Oluwaseyi" value="' + esc(x ? x.display_name : '') + '" /></label></div>' +
      '<label class="f"><span>App Password' + (x ? ' (leave empty to keep the saved one)' : '') + '</span><input class="in" name="app_password" type="password" autocomplete="new-password" placeholder="' + (x && x.has_password ? '•••••••• saved' : '16 letters from Google') + '" /></label>' +
      '<label class="f"><span>Most emails per day from this inbox</span><input class="in" name="daily_limit" type="number" min="1" max="2000" value="' + esc(x ? x.daily_limit : 40) + '" /><span class="hint">All campaigns together. 30–50 is safest for cold email.</span></label>' +
      '<details class="more"' + (p === 'other' ? ' open' : '') + '><summary>Server settings</summary><div class="fgrid" style="margin-top:10px"><label class="f"><span>SMTP server</span><input class="in" name="smtp_host" value="' + esc(x ? x.smtp_host : '') + '" placeholder="' + esc((pre[p] || {}).smtp_host || 'smtp.example.com') + '" /></label><label class="f"><span>SMTP port</span><input class="in" name="smtp_port" type="number" value="' + esc(x ? x.smtp_port : '') + '" placeholder="' + esc((pre[p] || {}).smtp_port || 465) + '" /></label><label class="f"><span>Security</span><select class="in" name="smtp_security"><option value="">Automatic</option><option value="ssl"' + (x && x.smtp_security === 'ssl' ? ' selected' : '') + '>SSL (port 465)</option><option value="starttls"' + (x && x.smtp_security === 'starttls' ? ' selected' : '') + '>STARTTLS (port 587)</option></select></label><label class="f"><span>IMAP server (for replies)</span><input class="in" name="imap_host" value="' + esc(x ? x.imap_host : '') + '" placeholder="' + esc((pre[p] || {}).imap_host || 'imap.example.com') + '" /></label><label class="f"><span>IMAP port</span><input class="in" name="imap_port" type="number" value="' + esc(x ? x.imap_port : '') + '" placeholder="993" /></label><label class="f"><span>Login name (if not the email)</span><input class="in" name="username" value="' + esc(x ? x.username : '') + '" /></label></div></details>' +
      '<div class="err" id="ibErr"></div></form></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="ibGo">' + (x ? 'Save and test' : 'Add and test') + '</button></div>');
    var f = $('#ibf', m.el);
    f.elements.provider.onchange = function () { var q = pre[this.value] || {}; ['smtp_host', 'smtp_port', 'imap_host'].forEach(function (k) { f.elements[k].placeholder = q[k] || ''; if (!x) f.elements[k].value = ''; }); if (this.value === 'other') $('details', f).open = true; };
    $('#ibGo', m.el).onclick = async function () {
      var b = this; var body = {}; ['provider', 'email_address', 'display_name', 'app_password', 'daily_limit', 'smtp_host', 'smtp_port', 'smtp_security', 'imap_host', 'imap_port', 'username'].forEach(function (k) { var v = f.elements[k].value.trim(); if (v !== '' || k === 'display_name' || k === 'username') body[k] = v; });
      if (x && !body.app_password) delete body.app_password;
      busy(b, true, 'Testing the login');
      try { var r = await api(x ? '/inboxes/' + x.id : '/inboxes', { method: x ? 'PUT' : 'POST', body: body }); m.close(); var ok = r.inbox && r.inbox.can_send_campaigns; toast(ok ? 'Inbox works' : 'Saved, but: ' + ((r.inbox && r.inbox.last_error) || 'it cannot send yet'), ok ? 'ok' : 'bad'); S.inboxes = null; pInboxes(); }
      catch (e) { busy(b, false); $('#ibErr', m.el).textContent = e.message; }
    };
  }

  // ============================================================
  // CAMPAIGNS
  // ============================================================
  async function pCampaigns() {
    loading(); try { await need(['campaigns']); } catch (e) { return fail(e); }
    var cs = S.campaigns;
    main.innerHTML = '<div class="hero"><div><h1>Campaigns</h1><p>Email sequences that send by themselves inside your send window, with a daily cap and natural gaps between emails.</p></div><div class="hero__act"><a class="b b--p" href="#new-campaign">' + ic('plus') + 'New campaign</a></div></div>' +
      (cs.length ? '<div class="ccards">' + cs.map(function (c) { var s = c.stats; return '<a class="card ccard" href="#campaign/' + c.id + '"><div class="row" style="flex-wrap:nowrap"><h3 class="grow">' + esc(c.name) + '</h3>' + chip(CS, c.status) + '</div><div class="small mut">' + c.steps.filter(function (x) { return x.type === 'email'; }).length + ' emails · ' + c.inboxes.length + ' inbox' + (c.inboxes.length === 1 ? '' : 'es') + ' · ' + esc(c.timezone) + '</div><div class="mini"><div><b>' + n(s.enrolled) + '</b><span>Leads</span></div><div><b>' + n(s.sent) + '</b><span>Sent</span></div><div><b>' + n(s.replied) + '</b><span>Replied</span></div><div><b>' + n(s.bounced) + '</b><span>Bounced</span></div></div>' + (c.status === 'active' ? '<div><div class="row tiny mut" style="margin-bottom:5px"><span>Today ' + s.sent_today + ' / ' + s.daily_cap + '</span><span class="right">' + (c.in_window ? 'In send window' : c.next_window_at ? 'Next window ' + dt(c.next_window_at) : '') + '</span></div><div class="bar"><i style="width:' + Math.min(100, pct(s.sent_today, s.daily_cap)) + '%"></i></div></div>' : '') + '</a>'; }).join('') + '</div>' :
        '<div class="empty"><h3>No campaigns yet</h3><p>A campaign needs: at least one inbox, a list of leads and the emails to send.</p><a class="b b--p" href="#new-campaign">' + ic('plus') + 'New campaign</a></div>');
  }
  var TZS = (function () { try { var z = Intl.supportedValuesOf('timeZone').slice(); if (z.indexOf('UTC') < 0) z.unshift('UTC'); return z; } catch (_) { return ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Africa/Lagos', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Australia/Sydney', 'UTC']; } })();
  var DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];
  function settingsForm(c) {
    return '<div class="stack"><label class="f"><span>Campaign name</span><input class="in" name="name" value="' + esc(c.name || '') + '" placeholder="e.g. Coaches — podcast clips, March" /></label>' +
      '<div class="fgrid"><label class="f"><span>Time zone of the send window</span><select class="in" name="timezone">' + (TZS.indexOf(c.timezone) < 0 && c.timezone ? [c.timezone] : []).concat(TZS).map(function (z) { return '<option' + (z === c.timezone ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('') + '</select><span class="hint">Use your leads\' time zone.</span></label><label class="f"><span>Most emails per day (this campaign)</span><input class="in" name="daily_cap" type="number" min="1" max="5000" value="' + esc(c.daily_cap) + '" /></label></div>' +
      '<div><div class="small" style="font-weight:650;color:var(--mut);margin-bottom:6px">Send on</div><div class="days">' + DAYS.map(function (d) { return '<label><input type="checkbox" name="send_days" value="' + d[0] + '"' + ((c.send_days || []).indexOf(d[0]) >= 0 ? ' checked' : '') + ' /><span>' + d[1] + '</span></label>'; }).join('') + '</div></div>' +
      '<div class="fgrid"><label class="f"><span>From</span><input class="in" name="send_start_time" type="time" value="' + esc(c.send_start_time) + '" /></label><label class="f"><span>Until</span><input class="in" name="send_end_time" type="time" value="' + esc(c.send_end_time) + '" /></label><label class="f"><span>Gap between emails, at least (seconds)</span><input class="in" name="min_delay_seconds" type="number" min="10" value="' + esc(c.min_delay_seconds) + '" /></label><label class="f"><span>At most (seconds)</span><input class="in" name="max_delay_seconds" type="number" min="10" value="' + esc(c.max_delay_seconds) + '" /></label></div>' +
      '<p class="hint" style="margin:-4px 0 0">Each inbox waits a random time in this range between two emails, so sending never comes in bursts.</p>' +
      '<div class="stack" style="gap:10px"><label class="sw"><input type="checkbox" name="stop_on_reply"' + (c.stop_on_reply ? ' checked' : '') + ' /><i></i>Stop emailing a lead as soon as they reply</label><label class="sw"><input type="checkbox" name="text_only"' + (c.text_only ? ' checked' : '') + ' /><i></i>Plain text only (best for landing in the inbox)</label><label class="f" style="max-width:360px"><span>Email look</span><select class="in" name="design"><option value=""' + (!c.design ? ' selected' : '') + '>My default look (Settings)</option><option value="none"' + (c.design === 'none' ? ' selected' : '') + '>None: an ordinary email</option>' + DNAMES.map(function (nm, i) { var id = String(i + 1); return '<option value="' + id + '"' + (c.design === id ? ' selected' : '') + '>Design ' + id + ': ' + esc(nm) + '</option>'; }).join('') + '</select><span class="hint">Not used when "Plain text only" is on.</span></label><label class="sw"><input type="checkbox" name="track_opens"' + (c.track_opens ? ' checked' : '') + ' /><i></i>Count opens (needs plain text off)</label><label class="sw"><input type="checkbox" name="track_clicks"' + (c.track_clicks ? ' checked' : '') + ' /><i></i>Count link clicks (needs plain text off)</label><label class="sw"><input type="checkbox" name="flow"' + (c.sequence_mode === 'flow' ? ' checked' : '') + ' /><i></i>Allow conditions (if / then) in the sequence</label></div>' + whoGets(c) + '</div>';
  }
  function ruleSel(id, val, named) { return '<select class="in"' + (named ? ' name="verify_rule"' : ' id="' + id + '"') + '>' + [['not_bad', 'Everyone except invalid, disposable and dangerous'], ['safe_catch', 'Only safe + catch-all emails'], ['safe', 'Only safe emails (best for your sender name)'], ['any', 'Everyone, checked or not']].map(function (o) { return '<option value="' + o[0] + '"' + ((val || 'not_bad') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; }
  function segSel(id, val, named) { return '<select class="in"' + (named ? ' name="segment_id"' : ' id="' + id + '"') + '><option value="">' + (named ? 'None: use the lists' : 'None') + '</option>' + (S.segments || []).map(function (x) { return '<option value="' + x.id + '"' + (val === x.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.count + ')</option>'; }).join('') + '</select>'; }
  function whoGets(c) { return '<div class="fgrid"><label class="f"><span>Who gets these emails</span>' + ruleSel('', c.verify_rule, true) + '<span class="hint">Uses the email check (Leads page). Applied when leads are enrolled.</span></label><label class="f"><span>Saved audience <span class="hint">(optional)</span></span>' + segSel('', c.segment_id || '', true) + '<span class="hint">Enrolling without picking a list takes everyone in it. <a href="#audience">Make one</a></span></label></div>'; }
  function readSettings(root) {
    var f = function (k) { return root.querySelector('[name="' + k + '"]'); };
    return { name: f('name').value.trim(), timezone: f('timezone').value, daily_cap: Number(f('daily_cap').value), send_days: $$('[name=send_days]:checked', root).map(function (x) { return x.value; }), send_start_time: f('send_start_time').value, send_end_time: f('send_end_time').value, min_delay_seconds: Number(f('min_delay_seconds').value), max_delay_seconds: Number(f('max_delay_seconds').value), stop_on_reply: f('stop_on_reply').checked, text_only: f('text_only').checked, design: f('design') ? f('design').value : undefined, track_opens: f('track_opens').checked, track_clicks: f('track_clicks').checked, sequence_mode: f('flow').checked ? 'flow' : 'linear', verify_rule: f('verify_rule') ? f('verify_rule').value : undefined, segment_id: f('segment_id') ? f('segment_id').value : undefined };
  }
  function inboxPick(selected) {
    if (!S.inboxes.length) return '<div class="empty" style="padding:24px"><h3>No inboxes yet</h3><p>Add at least one inbox first.</p><a class="b b--p" href="#inboxes">Add an inbox</a></div>';
    return '<div class="stack" style="gap:8px">' + S.inboxes.map(function (x) { var on = selected.indexOf(x.id) >= 0; return '<label class="pickrow' + (on ? ' on' : '') + '"><input type="checkbox" class="ckb" name="inbox" value="' + x.id + '"' + (on ? ' checked' : '') + ' /><span class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(x.email_address) + '</b><span class="tiny mut">' + esc(x.display_name || '') + ' · ' + x.sent_today + '/' + x.daily_limit + ' today</span></span>' + chip(HS, x.health_state) + '</label>'; }).join('') + '</div><p class="hint" style="margin-top:10px">Each lead is given ONE of these inboxes when enrolled and gets every email from it. An inbox is tested with a real login when the campaign is made.</p>';
  }
  function listPick(selected) {
    if (!S.lists.length) return '<div class="empty" style="padding:24px"><h3>No lists yet</h3><p>Import leads into a list first. You can also enroll leads from the Leads page later.</p><a class="b" href="#leads">Go to leads</a></div>';
    return '<div class="stack" style="gap:8px">' + S.lists.map(function (x) { var on = selected.indexOf(x.id) >= 0; return '<label class="pickrow' + (on ? ' on' : '') + '"><input type="checkbox" class="ckb" name="list" value="' + x.id + '"' + (on ? ' checked' : '') + ' /><span class="grow"><b>' + esc(x.name) + '</b><div class="tiny mut">' + n(x.lead_count) + ' leads</div></span></label>'; }).join('') + '</div>';
  }
  function bindPick(root) { $$('.pickrow input[type=checkbox]', root).forEach(function (c) { c.onchange = function () { c.closest('.pickrow').classList.toggle('on', c.checked); }; }); }
  var TEMPLATE = [{ type: 'email', subject: '{{custom:subject_line}}', body: 'Hi {{first_name|there}},\n\n{{custom:opener}}\n\n{{sender_first_name}}', if_missing: 'skip' }, { type: 'wait', wait_days: 3 }, { type: 'email', subject: '{{custom:follow_up_subject}}', body: 'Hi {{first_name|there}},\n\n{{custom:follow_up_line}}\n\n{{sender_first_name}}', if_missing: 'skip' }, { type: 'wait', wait_days: 4 }, { type: 'email', subject: '{{custom:third_follow_up_subject}}', body: 'Hi {{first_name|there}},\n\n{{custom:third_follow_up_line}}\n\n{{sender_first_name}}', if_missing: 'skip' }];

  // ----- wizard -----
  async function pWizard() {
    loading(); try { await need(['inboxes', 'lists', 'fields']); } catch (e) { return fail(e); }
    var W = { step: 0, c: { name: '', timezone: 'America/New_York', daily_cap: 30, send_days: ['mon', 'tue', 'wed', 'thu', 'fri'], send_start_time: '09:00', send_end_time: '17:00', min_delay_seconds: 30, max_delay_seconds: 120, text_only: true, stop_on_reply: true, track_opens: false, track_clicks: false, sequence_mode: 'linear', inbox_ids: S.inboxes.filter(function (x) { return x.can_send_campaigns; }).map(function (x) { return x.id; }), list_ids: [], steps: JSON.parse(JSON.stringify(TEMPLATE)) }, enroll: true };
    var NAMES = ['Basics', 'Inboxes', 'Leads', 'Emails', 'Review'];
    function draw() {
      main.innerHTML = '<div class="hero"><div><a class="backb" href="#campaigns">' + ic('back') + 'All campaigns</a><h1>New campaign</h1></div></div><div class="wiz">' + NAMES.map(function (nm, i) { return '<button type="button" data-w="' + i + '" class="' + (i === W.step ? 'on' : i < W.step ? 'done' : '') + '"><i>' + (i < W.step ? '✓' : i + 1) + '</i><span>' + nm + '</span></button>'; }).join('') + '</div><div id="wbody"></div><div class="err" id="wErr" style="margin-top:12px"></div><div class="foot">' + (W.step ? '<button class="b" id="wBack">Back</button>' : '<a class="b" href="#campaigns">Cancel</a>') + (W.step < 4 ? '<button class="b b--p" id="wNext">Next</button>' : '<button class="b b--p" id="wGo">' + ic('check') + 'Make campaign</button>') + '</div>';
      var body = $('#wbody');
      if (W.step === 0) body.innerHTML = '<div class="card">' + settingsForm(W.c) + '</div>';
      if (W.step === 1) { body.innerHTML = '<div class="card"><h2>Send from</h2><p class="mut">Pick one or more inboxes.</p>' + inboxPick(W.c.inbox_ids) + '</div>'; bindPick(body); }
      if (W.step === 2) { body.innerHTML = '<div class="card"><h2>Who gets it</h2><p class="mut">Pick the lists this campaign sends to.</p>' + listPick(W.c.list_ids) + '</div>'; bindPick(body); }
      if (W.step === 3) { body.innerHTML = ''; stepEditor(body, W.c, null, function (steps) { W.c.steps = steps; }); }
      if (W.step === 4) {
        var ibs = S.inboxes.filter(function (x) { return W.c.inbox_ids.indexOf(x.id) >= 0; }); var ls = S.lists.filter(function (x) { return W.c.list_ids.indexOf(x.id) >= 0; });
        var total = ls.reduce(function (a, x) { return a + x.lead_count; }, 0);
        var em = W.c.steps.filter(function (x) { return x.type === 'email'; }).length;
        body.innerHTML = '<div class="grid g2"><div class="card"><h2>Check it</h2><dl class="kv" style="margin-top:12px"><dt>Name</dt><dd><b>' + esc(W.c.name) + '</b></dd><dt>Send window</dt><dd>' + W.c.send_days.map(function (d) { return d[0].toUpperCase() + d.slice(1); }).join(', ') + ' · ' + esc(W.c.send_start_time) + '–' + esc(W.c.send_end_time) + ' (' + esc(W.c.timezone) + ')</dd><dt>Daily cap</dt><dd>' + W.c.daily_cap + ' emails, ' + W.c.min_delay_seconds + '–' + W.c.max_delay_seconds + ' s apart</dd><dt>Inboxes</dt><dd>' + (ibs.map(function (x) { return esc(x.email_address); }).join('<br>') || '<span class="err">None</span>') + '</dd><dt>Lists</dt><dd>' + (ls.map(function (x) { return esc(x.name) + ' (' + n(x.lead_count) + ')'; }).join('<br>') || 'None') + '</dd><dt>Sequence</dt><dd>' + em + ' email' + (em === 1 ? '' : 's') + ', ' + W.c.steps.length + ' steps</dd><dt>Options</dt><dd>' + [W.c.stop_on_reply ? 'stop on reply' : 'keep sending after replies', W.c.text_only ? 'plain text' : 'HTML', W.c.track_opens ? 'count opens' : '', W.c.track_clicks ? 'count clicks' : ''].filter(Boolean).join(', ') + '</dd></dl></div>' +
          '<div class="card"><h2>After it is made</h2><p class="mut">It starts as a draft. Nothing is sent until you press Start on the campaign page.</p>' + (ls.length ? '<label class="sw"><input type="checkbox" id="wEn"' + (W.enroll ? ' checked' : '') + ' /><i></i>Enroll the ' + n(total) + ' lead' + (total === 1 ? '' : 's') + ' from the lists now</label>' : '<p class="small mut">No list picked: enroll leads later from the Leads page.</p>') + '</div></div>';
        var we = $('#wEn'); if (we) we.onchange = function () { W.enroll = we.checked; };
      }
      $$('[data-w]').forEach(function (b) { b.onclick = function () { var to = Number(b.dataset.w); if (to > W.step && !save()) return; W.step = to; draw(); }; });
      var bk = $('#wBack'); if (bk) bk.onclick = function () { save(true); W.step--; draw(); };
      var nx = $('#wNext'); if (nx) nx.onclick = function () { if (!save()) return; W.step++; draw(); window.scrollTo(0, 0); };
      var go = $('#wGo'); if (go) go.onclick = create;
    }
    function save(soft) {
      var err = '';
      if (W.step === 0) { Object.assign(W.c, readSettings($('#wbody'))); if (!W.c.name) err = 'Give the campaign a name.'; else if (!W.c.send_days.length) err = 'Pick at least one day.'; else if (W.c.send_start_time >= W.c.send_end_time && W.c.send_end_time !== '00:00') err = '"Until" must be later than "From".'; }
      if (W.step === 1) { W.c.inbox_ids = $$('[name=inbox]:checked').map(function (x) { return x.value; }); if (!W.c.inbox_ids.length) err = 'Pick at least one inbox.'; }
      if (W.step === 2) W.c.list_ids = $$('[name=list]:checked').map(function (x) { return x.value; });
      if (W.step === 3) { if (!W.c.steps.some(function (x) { return x.type === 'email'; })) err = 'Add at least one email.'; else if (!String((W.c.steps.find(function (x) { return x.type === 'email'; }) || {}).subject || '').trim()) err = 'The first email needs a subject.'; }
      if (err && !soft) { $('#wErr').textContent = err; return false; }
      return true;
    }
    async function create() {
      var b = $('#wGo'); busy(b, true, 'Testing inboxes');
      try {
        var body = Object.assign({}, W.c); var r = await api('/campaigns', { method: 'POST', body: body });
        if (r.pending_approval) { toast('Sent for approval'); location.hash = '#approvals'; return; }
        var id = r.campaign.id; var msg = 'Campaign made';
        if (W.enroll && W.c.list_ids.length) { var e = await api('/campaigns/' + id + '/enroll', { method: 'POST', body: { list_ids: W.c.list_ids } }); msg += ', ' + e.enrolled + ' leads enrolled' + skippedText(e.skipped); }
        toast(msg, 'ok'); S.campaigns = null; location.hash = '#campaign/' + id;
      } catch (e) { busy(b, false); $('#wErr').textContent = e.message; }
    }
    draw();
  }

  // ----- step editor (with live preview) -----
  function stepEditor(root, c, campaignId, onChange) {
    var steps = JSON.parse(JSON.stringify(c.steps || [])); var focusField = null; var pvT = null; var leadId = '';
    var flow = c.sequence_mode === 'flow';
    root.innerHTML = '<div class="seq"><div><div class="steps" id="steps"></div><div class="addrow"><button class="b b--sm" data-add="email">' + ic('mail') + 'Add email</button><button class="b b--sm" data-add="wait">' + ic('clock') + 'Add wait</button>' + (flow ? '<button class="b b--sm" data-add="if">' + ic('branch') + 'Add condition</button>' : '') + '<button class="b b--sm" data-add="end">' + ic('stop') + 'Add end</button></div>' + (flow ? '' : '<p class="hint" style="margin-top:8px">Want "if they opened… then…" steps? Turn on "Allow conditions" in the campaign settings.</p>') + '</div>' +
      '<div class="preview"><div class="card"><div class="card__h"><h3>' + ic('eye') + ' Preview</h3><select class="in right" id="pvLead" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px"><option value="">Sample lead</option></select></div><div id="pv"><div class="loading" style="padding:20px"><span class="spin"></span></div></div></div></div></div>';
    var fieldChips = function () {
      var f = S.fields || { standard: [], custom: [], journey: [] };
      return '<div class="chips">' + ['first_name', 'last_name', 'company', 'title', 'sender_first_name'].map(function (k) { return '<button type="button" class="mf" data-mf="' + k + '">{{' + k + '}}</button>'; }).join('') + f.custom.filter(function (x) { return x.filled || ['subject_line', 'opener', 'follow_up_subject', 'follow_up_line', 'third_follow_up_subject', 'third_follow_up_line'].indexOf(x.key) >= 0; }).map(function (x) { return '<button type="button" class="mf" data-mf="custom:' + esc(x.key) + '">{{custom:' + esc(x.key) + '}}' + (f.total ? '<i>' + x.filled + '/' + f.total + '</i>' : '') + '</button>'; }).join('') + '<button type="button" class="mf" data-mf="unsubscribe_link">{{unsubscribe_link}}</button></div>';
    };
    function emailNo(i) { var k = 0; for (var j = 0; j <= i; j++) if (steps[j].type === 'email') k++; return k; }
    function draw() {
      $('#steps', root).innerHTML = steps.map(function (s, i) {
        var tools = '<div class="step__tools"><button type="button" class="b b--g b--sm b--ic" data-mv="-1" data-i="' + i + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button><button type="button" class="b b--g b--sm b--ic" data-mv="1" data-i="' + i + '" aria-label="Move down"' + (i === steps.length - 1 ? ' disabled' : '') + '>' + ic('down') + '</button><button type="button" class="b b--g b--sm b--ic" data-del="' + i + '" aria-label="Remove step">' + ic('trash') + '</button></div>';
        var h = '<div class="step step--' + s.type + '" data-step="' + i + '"><div class="step__h"><span class="step__n">' + (i + 1) + '</span>';
        if (s.type === 'email') {
          var en = emailNo(i); var ab = !!(s.subject_b || s.body_b || s.ab);
          h += '<b>Email ' + en + '</b>' + (en > 1 && !String(s.subject || '').trim() ? '<span class="chip c-blue nodot">Replies in thread</span>' : '') + tools + '</div>' +
            '<div class="stack" style="gap:10px"><label class="f"><span>Subject' + (en > 1 ? ' <span class="hint">(leave empty to reply in the same thread)</span>' : '') + '</span><input class="in" data-k="subject" data-i="' + i + '" value="' + esc(s.subject) + '" /></label>' +
            '<label class="f"><span>Email</span><textarea class="in" rows="7" data-k="body" data-i="' + i + '">' + esc(s.body) + '</textarea></label>' + fieldChips() +
            (ab ? '<div class="stack" style="gap:10px;padding:12px;border-radius:12px;background:rgba(106,168,255,.06);border:1px solid rgba(106,168,255,.2)"><b class="small">Version B (half the leads get this)</b><label class="f"><span>Subject B</span><input class="in" data-k="subject_b" data-i="' + i + '" value="' + esc(s.subject_b) + '" placeholder="Empty = same as A" /></label><label class="f"><span>Email B</span><textarea class="in" rows="5" data-k="body_b" data-i="' + i + '" placeholder="Empty = same as A">' + esc(s.body_b) + '</textarea></label></div>' : '') +
            '<div class="row"><label class="f" style="flex-direction:row;align-items:center;gap:8px"><span>If a field is empty for a lead</span><select class="in" data-k="if_missing" data-i="' + i + '" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px"><option value="skip"' + (s.if_missing === 'skip' || !s.if_missing ? ' selected' : '') + '>Skip this email</option><option value="send"' + (s.if_missing === 'send' ? ' selected' : '') + '>Send it anyway</option><option value="stop"' + (s.if_missing === 'stop' ? ' selected' : '') + '>Stop their sequence</option></select></label>' + (ab ? '' : '<button type="button" class="b b--sm b--g right" data-ab="' + i + '">A/B test</button>') + '</div></div>';
        } else if (s.type === 'wait') {
          h += '<b>Wait</b><input class="in" type="number" min="0" max="365" data-k="wait_days" data-i="' + i + '" value="' + esc(s.wait_days) + '" style="width:80px;min-height:34px;padding:5px 10px" aria-label="Days" /><span class="small mut">days</span>' + tools + '</div>';
        } else if (s.type === 'if') {
          var cd = s.condition || { type: 'replied' }; var acts = function (k, v) { return '<select class="in" data-k="' + k + '" data-i="' + i + '" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px"><option value="next"' + (v.action === 'next' ? ' selected' : '') + '>go on to the next step</option><option value="end"' + (v.action === 'end' ? ' selected' : '') + '>end their sequence</option>' + steps.map(function (x, j) { return j > i ? '<option value="goto:' + (j + 1) + '"' + (v.action === 'goto' && v.step === j + 1 ? ' selected' : '') + '>jump to step ' + (j + 1) + '</option>' : ''; }).join('') + '</select>'; };
          h += '<b>Condition</b>' + tools + '</div><div class="stack" style="gap:10px"><div class="row small"><span>If the lead</span><select class="in" data-k="cond_neg" data-i="' + i + '" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px"><option value="0"' + (!cd.negate ? ' selected' : '') + '>has</option><option value="1"' + (cd.negate ? ' selected' : '') + '>has not</option></select><select class="in" data-k="cond_type" data-i="' + i + '" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px">' + [['replied', 'replied'], ['opened', 'opened an email'], ['clicked', 'clicked a link'], ['field', 'a value in field…'], ['verified', 'a valid (checked) email']].map(function (o) { return '<option value="' + o[0] + '"' + (cd.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' + (cd.type === 'field' ? '<input class="in" data-k="cond_field" data-i="' + i + '" value="' + esc(cd.field || '') + '" placeholder="field name, e.g. follow_up_line" style="width:220px;min-height:34px;padding:5px 10px" />' : '') + '</div><div class="row small"><span>then</span>' + acts('then', s.then_steps || { action: 'end' }) + '</div><div class="row small"><span>otherwise</span>' + acts('else', s.else_steps || { action: 'next' }) + '</div></div>';
        } else h += '<b>End</b><span class="small mut">The sequence stops here.</span>' + tools + '</div>';
        return h + '</div>' + (i < steps.length - 1 ? '<div class="link"></div>' : '');
      }).join('') || '<div class="empty" style="padding:26px"><h3>No steps yet</h3><p>Add your first email.</p></div>';
      onChange(clean());
      preview();
    }
    function clean() { return steps.map(function (s) { var o = Object.assign({}, s); delete o.ab; return o; }); }
    function preview() {
      clearTimeout(pvT); pvT = setTimeout(async function () {
        var box = $('#pv', root); if (!box) return;
        try {
          var r = await api('/campaigns/' + (campaignId || 'new') + '/preview', { method: 'POST', body: { steps: clean(), lead_id: leadId || undefined, inbox_id: (c.inbox_ids || [])[0] } });
          var sl = $('#pvLead', root); if (sl && sl.options.length < 2 && r.lead && r.lead.id) { sl.innerHTML = '<option value="">' + esc(r.lead.name || r.lead.email) + '</option>'; loadPvLeads(sl); }
          S.pvHtml = r.emails.map(function (e) { return e.html || ''; });
          box.innerHTML = r.emails.length ? (r.emails[0] && r.emails[0].design && r.emails[0].design !== 'none' ? '<button type="button" class="b b--sm" data-look="0" style="margin-bottom:10px">' + ic('eye') + 'See it with the design</button>' : '') + '<p class="tiny mut" style="margin:0 0 10px">To ' + esc(r.lead.name ? r.lead.name + ' <' + r.lead.email + '>' : r.lead.email) + '</p>' + r.emails.map(function (e, i) { return '<div class="mail"><div class="mail__h">Email ' + (i + 1) + '<b>' + esc(e.subject || '(no subject)') + '</b></div><div class="mail__b">' + esc(e.body) + '</div>' + (e.unknown.length ? '<div class="mail__w">Not a field: ' + e.unknown.map(function (k) { return '{{' + esc(k) + '}}'; }).join(', ') + '. Custom fields need custom: in front.</div>' : '') + (e.missing.length ? '<div class="mail__w">This lead has no ' + e.missing.map(function (k) { return '{{' + esc(k) + '}}'; }).join(', ') + '. ' + ({ send: 'It would be sent with that part blank.', stop: 'Their sequence would stop here.' }[(steps.filter(function (x) { return x.type === 'email'; })[i] || {}).if_missing] || 'This email would be skipped for them.') + '</div>' : '') + (e.problem ? '<div class="mail__w">Blocked: ' + esc(e.problem) + '.</div>' : '') + '</div>'; }).join('') : '<p class="mut small">Add an email to see it here.</p>';
        } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
      }, 350);
    }
    async function loadPvLeads(sl) { try { var j = await api('/leads?per=40' + (campaignId ? '&campaign=' + campaignId : '')); sl.innerHTML = '<option value="">Sample lead</option>' + j.leads.map(function (l) { return '<option value="' + l.id + '"' + (l.id === leadId ? ' selected' : '') + '>' + esc(nameOf(l)) + '</option>'; }).join(''); } catch (_) {} }
    $('#pvLead', root).onchange = function () { leadId = this.value; preview(); };
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-look]'); if (!b) return; var m = overlay(head('As the lead sees it') + '<div class="sh__b"><iframe class="lookfull" sandbox="" title="Email preview"></iframe></div>', { wide: true }); $('iframe', m.el).srcdoc = (S.pvHtml || [])[0] || ''; });
    root.addEventListener('focusin', function (e) { var t = e.target; if (t.matches('[data-k=subject],[data-k=body],[data-k=subject_b],[data-k=body_b]')) { focusField = t; $$('.step', root).forEach(function (x) { x.classList.toggle('focus', x.contains(t)); }); } });
    root.addEventListener('input', function (e) {
      var t = e.target; if (!t.dataset.k) return; var s = steps[Number(t.dataset.i)]; var k = t.dataset.k;
      if (k === 'wait_days') s.wait_days = Number(t.value); else if (k === 'cond_field') s.condition = Object.assign({}, s.condition, { field: t.value }); else if (['subject', 'body', 'subject_b', 'body_b'].indexOf(k) >= 0) s[k] = t.value;
      onChange(clean()); preview();
    });
    root.addEventListener('change', function (e) {
      var t = e.target; if (!t.dataset.k) return; var s = steps[Number(t.dataset.i)]; var k = t.dataset.k;
      if (k === 'if_missing') s.if_missing = t.value;
      else if (k === 'cond_type') { s.condition = Object.assign({}, s.condition, { type: t.value }); draw(); return; }
      else if (k === 'cond_neg') s.condition = Object.assign({}, s.condition, { negate: t.value === '1' });
      else if (k === 'then' || k === 'else') { var v = t.value.indexOf('goto:') === 0 ? { action: 'goto', step: Number(t.value.slice(5)) } : { action: t.value }; s[k === 'then' ? 'then_steps' : 'else_steps'] = v; }
      else if (k === 'subject') { draw(); return; }
      onChange(clean()); preview();
    });
    root.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-mf]'))) { var fld = focusField && root.contains(focusField) ? focusField : b.closest('.step').querySelector('[data-k=body]'); var tag = '{{' + b.dataset.mf + '}}'; var a = fld.selectionStart != null ? fld.selectionStart : fld.value.length; var z = fld.selectionEnd != null ? fld.selectionEnd : a; fld.value = fld.value.slice(0, a) + tag + fld.value.slice(z); fld.focus(); fld.setSelectionRange(a + tag.length, a + tag.length); fld.dispatchEvent(new Event('input', { bubbles: true })); return; }
      if ((b = e.target.closest('[data-add]'))) { var t = b.dataset.add; steps.push(t === 'email' ? { type: 'email', subject: '', body: 'Hi {{first_name|there}},\n\n\n\n{{sender_first_name}}', if_missing: 'skip' } : t === 'wait' ? { type: 'wait', wait_days: 3 } : t === 'if' ? { type: 'if', condition: { type: 'replied', negate: false }, then_steps: { action: 'end' }, else_steps: { action: 'next' } } : { type: 'end' }); draw(); var last = $$('.step', root).pop(); if (last) { last.scrollIntoView({ block: 'center', behavior: 'smooth' }); var f = last.querySelector('[data-k=subject]'); if (f && window.innerWidth > 760) f.focus(); } return; }
      if ((b = e.target.closest('[data-mv]'))) { var i = Number(b.dataset.i), d = Number(b.dataset.mv); var x = steps[i]; steps[i] = steps[i + d]; steps[i + d] = x; draw(); return; }
      if ((b = e.target.closest('[data-del]'))) { steps.splice(Number(b.dataset.del), 1); draw(); return; }
      if ((b = e.target.closest('[data-ab]'))) { steps[Number(b.dataset.ab)].ab = true; draw(); return; }
    });
    draw();
    return { get: clean };
  }

  // ----- one campaign -----
  async function pCampaign(r) {
    loading();
    var c; try { await need(['inboxes', 'lists', 'fields']); c = (await api('/campaigns/' + r.id)).campaign; } catch (e) { return fail(e); }
    var tab = r.sub || 'overview'; var s = c.stats;
    var btns = '';
    if (c.status === 'draft' || c.status === 'paused') btns += '<button class="b" id="cEn">' + ic('users') + 'Enroll leads</button>';
    if (c.status === 'active') btns += '<button class="b" id="cEn">' + ic('users') + 'Enroll leads</button><button class="b" id="cPause">' + ic('pause') + 'Pause</button>';
    if (c.status === 'draft') btns += '<button class="b b--p" id="cStart">' + ic('play') + 'Start sending</button>';
    if (c.status === 'paused') btns += '<button class="b b--p" id="cResume">' + ic('play') + 'Resume</button>';
    main.innerHTML = '<div class="hero"><div style="min-width:0"><a class="backb" href="#campaigns">' + ic('back') + 'All campaigns</a><h1 class="ell">' + esc(c.name) + '</h1><p class="row" style="gap:8px">' + chip(CS, c.status) + (c.status === 'active' ? (c.in_window ? '<span class="chip c-ok">In send window now</span>' : '<span class="chip c-mut nodot">' + ic('clock') + (c.next_window_at ? 'Next window ' + dt(c.next_window_at) : 'Outside the send window') + '</span>') : '') + '<span class="small mut">' + esc(c.timezone) + ' · ' + c.send_days.map(function (d) { return d[0].toUpperCase() + d.slice(1, 3); }).join(' ') + ' · ' + esc(c.send_start_time) + '–' + esc(c.send_end_time) + '</span></p></div><div class="hero__act">' + btns + '</div></div>' +
      '<div class="tabs" role="tablist">' + [['overview', 'Overview'], ['sequence', 'Emails'], ['leads', 'Leads (' + n(s.enrolled) + ')'], ['replies', 'Replies (' + n(s.replied) + ')'], ['settings', 'Settings']].map(function (t) { return '<a class="tab' + (tab === t[0] ? ' on' : '') + '" href="#campaign/' + c.id + '/' + t[0] + '" role="tab" aria-selected="' + (tab === t[0]) + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div><div id="ctab"></div>';
    var box = $('#ctab');
    var en = $('#cEn'); if (en) en.onclick = function () { enrollFromCampaign(c); };
    var st = $('#cStart'); if (st) st.onclick = function () { startFlow(c, st); };
    var pa = $('#cPause'); if (pa) pa.onclick = async function () { busy(pa, true); try { await api('/campaigns/' + c.id + '/pause', { method: 'POST' }); toast('Paused. Nothing more is sent until you resume.', 'ok'); pCampaign(r); } catch (e) { toast(e.message, 'bad'); busy(pa, false); } };
    var re = $('#cResume'); if (re) re.onclick = async function () { busy(re, true); try { await api('/campaigns/' + c.id + '/resume', { method: 'POST' }); toast('Sending again', 'ok'); pCampaign(r); } catch (e) { toast(e.message, 'bad'); busy(re, false); } };

    if (tab === 'overview') {
      var warn = (c.warnings || []).filter(function (w) { return c.status !== 'active' || w.level !== 'info'; });
      var steps = c.steps.filter(function (x) { return x.type === 'email'; });
      box.innerHTML = (warn.length && c.status !== 'completed' ? '<div class="stack" style="gap:8px;margin-bottom:14px">' + warn.map(function (w) { return '<div class="callout ' + (w.level === 'error' ? '' : w.level === 'warn' ? 'callout--warn' : 'callout--info') + ' small">' + ic(w.level === 'info' ? 'info' : 'alert') + '<span>' + esc(w.text) + '</span></div>'; }).join('') + '</div>' : '') +
        '<div class="stats">' + stat('Leads enrolled', s.enrolled, s.active + ' active · ' + s.pending + ' waiting') + stat('Emails sent', s.sent, s.contacted + ' leads reached') + stat('Replied', s.replied, s.contacted ? pct(s.replied, s.contacted) + '% reply rate' : '', '', true) + stat('Interested', s.interested, '') + (c.track_opens ? stat('Opened', s.opened, s.contacted ? pct(s.opened, s.contacted) + '%' : '') : '') + (c.track_clicks ? stat('Clicked', s.clicked, '') : '') + stat('Bounced', s.bounced, s.unsubscribed + ' unsubscribed') + '</div>' +
        '<div class="grid g2"><div class="card"><h2>Each email</h2><div class="tablewrap" style="margin-top:12px"><table class="t"><thead><tr><th>Email</th><th>Subject</th><th>Sent</th>' + (c.track_opens ? '<th>Opened</th>' : '') + '</tr></thead><tbody>' + steps.map(function (x, i) { var b = s.by_step[x.step_number] || { sent: 0, opened: 0, A: 0, B: 0 }; return '<tr style="cursor:default"><td><b>' + (i + 1) + '</b></td><td class="small">' + esc(x.subject || 'Re: (same thread)') + (x.subject_b || x.body_b ? '<div class="tiny mut">A/B: ' + b.A + ' / ' + b.B + '</div>' : '') + '</td><td>' + n(b.sent) + '</td>' + (c.track_opens ? '<td>' + n(b.opened) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div></div>' +
        '<div class="card"><h2>Today</h2><div class="row small mut" style="margin:12px 0 6px"><span>' + s.sent_today + ' of ' + s.daily_cap + ' sent</span></div><div class="bar"><i style="width:' + Math.min(100, pct(s.sent_today, s.daily_cap)) + '%"></i></div><dl class="kv" style="margin-top:14px"><dt>Inboxes</dt><dd>' + (c.inboxes.map(function (x) { return '<span class="row" style="gap:6px"><span class="dot ' + (x.health_state === 'healthy' ? 'd-ok' : x.health_state === 'warning' ? 'd-warn' : x.health_state === 'unhealthy' ? 'd-bad' : 'd-mut') + '"></span>' + esc(x.email_address) + '</span>'; }).join('') || '—') + '</dd><dt>Lists</dt><dd>' + (c.lists.map(function (x) { return '<a href="#list/' + x.id + '">' + esc(x.name) + '</a>'; }).join(', ') || '—') + '</dd><dt>Gap</dt><dd>' + c.min_delay_seconds + '–' + c.max_delay_seconds + ' s per inbox</dd><dt>Started</dt><dd>' + (c.started_at ? dt(c.started_at) : 'Not yet') + '</dd><dt>Last email</dt><dd>' + (c.last_send_at ? ago(c.last_send_at) : '—') + '</dd>' + (s.failed ? '<dt>Failed sends</dt><dd>' + s.failed + '</dd>' : '') + '</dl>' + (S.me.kind !== 'ai' ? '<hr class="sep"><button class="b b--d b--sm" id="cDel">' + ic('trash') + 'Delete campaign</button>' : '') + '</div></div>';
      var cd = $('#cDel'); if (cd) cd.onclick = async function () { if (!(await confirmBox('Delete "' + c.name + '"?', 'Its enrollments are removed. Sent emails and replies stay in each lead\'s history.', 'Delete', true))) return; try { await api('/campaigns/' + c.id, { method: 'DELETE' }); S.campaigns = null; location.hash = '#campaigns'; } catch (e) { toast(e.message, 'bad'); } };
    }
    if (tab === 'sequence') {
      var cur = null;
      box.innerHTML = (c.status === 'active' ? '<div class="callout callout--info small" style="margin-bottom:12px">' + ic('info') + '<span>This campaign is sending. Changes apply to emails not sent yet.</span></div>' : '') + '<div id="seqEd"></div><div class="foot"><span class="err grow" id="seqErr" style="text-align:left"></span><button class="b b--p" id="seqSave">Save emails</button></div>';
      var ed = stepEditor($('#seqEd'), c, c.id, function (st) { cur = st; });
      $('#seqSave').onclick = async function () { var b = this; busy(b, true); try { await api('/campaigns/' + c.id, { method: 'PUT', body: { steps: ed.get() } }); toast('Saved', 'ok'); busy(b, false); } catch (e) { busy(b, false); $('#seqErr').textContent = e.message; } };
    }
    if (tab === 'leads') {
      box.innerHTML = '<div class="loading"><span class="spin"></span></div>';
      try {
        var j = await api('/campaigns/' + c.id + '/leads?per=500'); var vf = S.cvf || '';
        box.innerHTML = j.total ? '<div id="cvbar">' + vbarHtml({ verification: j.verification, total: j.lead_ids.length }, { type: 'campaign' }).replace(/class="vck( on)?" data-v="([a-z_]*)"/g, function (m0, on, v) { return 'class="vck' + (v === vf && vf ? ' on' : '') + '" data-v="' + v + '"'; }) + '</div><div class="tablewrap"><table class="t leads"><thead><tr><th>Lead</th><th>Inbox</th><th>Status</th><th>Email check</th><th>Emails sent</th><th>Next</th></tr></thead><tbody>' + j.enrollments.filter(function (e) { return !vf || e.verification_status === vf; }).map(function (e) { return '<tr data-lead="' + e.lead_id + '"><td class="nm"><b>' + esc(e.name || e.email) + '</b><span>' + esc(e.email) + (e.company ? ' · ' + esc(e.company) : '') + '</span></td><td class="small mut hide-m">' + esc(e.inbox) + '</td><td class="st">' + chip({ active: ['Active', 'c-ok'], pending: ['Waiting to start', 'c-mut'], completed: ['Done', 'c-blue'], stopped: ['Stopped' + (e.stopped_reason ? ': ' + e.stopped_reason : ''), e.stopped_reason === 'replied' ? 'c-ok' : 'c-warn'] }, e.status) + '</td><td class="hide-m">' + (e.verification_status === 'unchecked' ? vchip(null) : vchip({ status: e.verification_status, score: e.verification_score, reason: e.verification_detail }, true)) + '</td><td class="hide-m">' + e.current_step + '</td><td class="small mut hide-m">' + (e.status === 'active' ? (e.next_send_at ? dt(e.next_send_at) : 'Next round') : '—') + '</td></tr>'; }).join('') + '</tbody></table></div>' + (j.total > j.per ? '<p class="small mut">Showing the first ' + j.per + ' of ' + n(j.total) + '.</p>' : '') : '<div class="empty"><h3>No leads in this campaign</h3><p>Enroll leads from its lists, or pick leads on the Leads page.</p><button class="b b--p" id="enE">Enroll leads</button></div>';
        $$('[data-lead]', box).forEach(function (tr) { tr.onclick = function () { openLead(tr.dataset.lead); }; });
        var ee = $('#enE'); if (ee) ee.onclick = function () { enrollFromCampaign(c); };
        var cvb = $('#cvbar');
        if (cvb) {
          $$('.vck', cvb).forEach(function (b2) { b2.onclick = function () { S.cvf = b2.dataset.v; pCampaign(r); }; });
          var ca = $('#vAll', cvb); if (ca) ca.onclick = function () { checkDialog('Check the emails in "' + c.name + '"', (j.verification || {}).unchecked, function (re) { return runCheck('/campaigns/' + c.id + '/verify', { reverify: re }); }); };
          var cp = $('#vPers', cvb); if (cp) cp.onclick = function () { openPersonalize({ lead_ids: j.lead_ids, label: c.name }); };
          vStatus().then(function (st) { var el = $('#vMode', cvb); if (el && st) el.innerHTML = st.method === 'mailbox' ? ic('shield') + ' Full mailbox check' : '<span style="color:#ffd88a">' + ic('alert') + ' Domain-only check on this server</span>'; });
          resumeJobs();
        }
      } catch (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
    }
    if (tab === 'replies') repliesList(box, { campaign: c.id, hide_auto: '' });
    if (tab === 'settings') {
      box.innerHTML = '<div class="grid g2"><div class="card" id="cset">' + settingsForm(c) + '</div><div class="stack"><div class="card"><h3>Inboxes</h3><div id="cib" style="margin-top:10px">' + inboxPick(c.inbox_ids) + '</div></div><div class="card"><h3>Lists</h3><div id="cli" style="margin-top:10px">' + listPick(c.list_ids) + '</div></div></div></div><div class="foot"><span class="err grow" id="csErr" style="text-align:left"></span><button class="b b--p" id="csSave">Save settings</button></div>';
      bindPick(box);
      $('#csSave').onclick = async function () {
        var b = this; var body = readSettings($('#cset')); body.inbox_ids = $$('#cib [name=inbox]:checked').map(function (x) { return x.value; }); body.list_ids = $$('#cli [name=list]:checked').map(function (x) { return x.value; });
        if (!body.name) { $('#csErr').textContent = 'Give the campaign a name.'; return; }
        busy(b, true, 'Saving'); try { await api('/campaigns/' + c.id, { method: 'PUT', body: body }); toast('Saved', 'ok'); S.campaigns = null; location.hash = '#campaign/' + c.id + '/overview'; } catch (e) { busy(b, false); $('#csErr').textContent = e.message; }
      };
    }
  }
  function enrollFromCampaign(c) {
    var m = overlay(head('Enroll leads in "' + c.name + '"') + '<div class="sh__b"><p class="mut small" style="margin-top:0">Every lead in the lists you pick is added (once). Each one gets one inbox for the whole sequence.</p>' + listPick(c.list_ids) + '<div class="stack" style="margin-top:14px;gap:10px">' + ((S.segments || []).length ? '<label class="f"><span>Or everyone in a saved audience</span>' + segSel('enSeg', c.segment_id || '') + '</label>' : '') + '<label class="f"><span>Email check</span>' + ruleSel('enRule', c.verify_rule) + '</label><label class="f"><span>Share leads between inboxes</span><select class="in" id="enMode"><option value="round_robin">Evenly, in turn</option><option value="random">At random</option></select></label></div><div class="err" id="enErr"></div></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="enGo">Enroll</button></div>');
    bindPick(m.el);
    $('#enGo', m.el).onclick = async function () {
      var b = this; var ls = $$('[name=list]:checked', m.el).map(function (x) { return x.value; }); var sg = $('#enSeg', m.el) ? $('#enSeg', m.el).value : ''; if (!ls.length && !sg) { $('#enErr', m.el).textContent = 'Pick a list or a saved audience.'; return; }
      busy(b, true); try { var r = await api('/campaigns/' + c.id + '/enroll', { method: 'POST', body: { list_ids: ls, segment_id: sg || undefined, verify_rule: $('#enRule', m.el).value, inbox_assignment: $('#enMode', m.el).value } }); m.close(); if (r.pending_approval) { toast('Sent for approval'); return; } toast(r.enrolled + ' enrolled' + skippedText(r.skipped), 'ok'); render(); } catch (e) { busy(b, false); $('#enErr', m.el).textContent = e.message; }
    };
  }
  async function startFlow(c, btn, ack) {
    busy(btn, true, ack ? 'Starting' : 'Checking');
    try {
      var r = await api('/campaigns/' + c.id + '/start', { method: 'POST', body: { acknowledge_warnings: !!ack } });
      if (r.pending_approval) { toast('Sent for approval'); busy(btn, false); return; }
      toast('Started. Emails go out inside the send window.', 'ok'); S.campaigns = null; render();
    } catch (e) {
      busy(btn, false);
      var w = (e.data && e.data.warnings) || [];
      if (e.status === 409 && e.data && e.data.need_ack) {
        var m = overlay(head('Before you start') + '<div class="sh__b"><p class="mut" style="margin-top:0">Please read these. Starting means you accept them.</p><div class="stack" style="gap:8px">' + w.map(function (x) { return '<div class="callout ' + (x.level === 'warn' ? 'callout--warn' : 'callout--info') + ' small">' + ic(x.level === 'warn' ? 'alert' : 'info') + '<span>' + esc(x.text) + '</span></div>'; }).join('') + '</div></div><div class="sh__f"><button class="b" data-close>Not now</button><button class="b b--p" id="ackGo">' + ic('play') + 'I understand, start</button></div>');
        $('#ackGo', m.el).onclick = function () { m.close(); startFlow(c, btn, true); };
        return;
      }
      if (w.length) { overlay(head('Not ready to start') + '<div class="sh__b"><div class="stack" style="gap:8px">' + w.filter(function (x) { return x.level === 'error'; }).map(function (x) { return '<div class="callout small">' + ic('alert') + '<span>' + esc(x.text) + '</span></div>'; }).join('') + '</div></div><div class="sh__f"><button class="b b--p" data-close>OK</button></div>'); return; }
      toast(e.message, 'bad');
    }
  }

  // ============================================================
  // REPLIES
  // ============================================================
  async function pReplies() {
    loading(); try { await need(['campaigns', 'inboxes']); } catch (e) { return fail(e); }
    var q = S.repliesQ;
    main.innerHTML = '<div class="hero"><div><h1>Replies</h1><p>Everything leads wrote back, across all campaigns and inboxes. Replies are read from the inboxes every few minutes.</p></div><div class="hero__act"><button class="b" id="rSeen">' + ic('check') + 'Mark all read</button></div></div>' +
      '<div class="toolbar">' + sel('rcat', 'Type', [['', 'All types']].concat(Object.keys(RC).map(function (k) { return [k, RC[k][0]]; })), q.category) + sel('rcam', 'Campaign', [['', 'All campaigns']].concat(S.campaigns.map(function (c) { return [c.id, c.name]; })), q.campaign) + sel('rinb', 'Inbox', [['', 'All inboxes']].concat(S.inboxes.map(function (x) { return [x.id, x.email_address]; })), q.inbox || '') + '<label class="sw small"><input type="checkbox" id="rauto"' + (q.hide_auto === '1' ? ' checked' : '') + ' /><i></i>Hide auto replies</label></div><div id="rlist"></div>';
    $('#rcat').onchange = function () { q.category = this.value; go(); }; $('#rcam').onchange = function () { q.campaign = this.value; go(); }; $('#rinb').onchange = function () { q.inbox = this.value; go(); }; $('#rauto').onchange = function () { q.hide_auto = this.checked ? '1' : ''; go(); };
    $('#rSeen').onclick = async function () { await api('/replies/seen', { method: 'POST', body: { ids: ['all'] } }).catch(function () {}); S.counts.unread = 0; drawNav(); go(); };
    function go() { repliesList($('#rlist'), { category: q.category, campaign: q.campaign, inbox: q.inbox, hide_auto: q.hide_auto }); }
    go();
  }
  async function repliesList(box, f) {
    box.innerHTML = '<div class="loading"><span class="spin"></span></div>';
    try {
      var j = await api('/replies?' + qs(Object.assign({ per: 100 }, f)));
      box.innerHTML = j.total ? '<div class="rows">' + j.replies.map(function (r) { return '<div class="ritem' + (r.seen || r.is_auto_reply ? '' : ' unread') + '" data-t="' + esc(r.thread_id || r.id) + '" data-r="' + r.id + '"><span class="av">' + esc(initials(r.lead_name || r.from_email)) + '</span><div class="ritem__b"><div class="ritem__t"><b>' + esc(r.lead_name || r.from_email) + '</b>' + (r.company ? '<span class="tiny mut ell">' + esc(r.company) + '</span>' : '') + chip(RC, r.category) + '<span class="tiny mut right" style="white-space:nowrap">' + ago(r.received_at) + '</span></div><div class="ritem__s">' + esc(r.body_text) + '</div><div class="tiny mut ell" style="margin-top:3px">' + esc(r.campaign || '') + (r.inbox ? ' · ' + esc(r.inbox) : '') + '</div></div></div>'; }).join('') + '</div>' : '<div class="empty"><h3>No replies' + (f.category || f.campaign || f.inbox ? ' match' : ' yet') + '</h3><p>When a lead writes back, it shows up here and their sequence stops (if "stop on reply" is on).</p></div>';
      $$('[data-t]', box).forEach(function (el) { el.onclick = function () { el.classList.remove('unread'); openThread(el.dataset.t, el.dataset.r); }; });
    } catch (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  async function openThread(id, replyId) {
    var m = overlay(head('Conversation') + '<div class="sh__b"><div class="loading"><span class="spin"></span></div></div>', { side: true, noFocus: true });
    var t; try { t = (await api('/threads/' + id)).thread; } catch (e) { $('.sh__b', m.el).innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; return; }
    var unseen = t.items.filter(function (x) { return x.kind === 'reply' && !x.seen; }).map(function (x) { return x.id; });
    if (unseen.length) api('/replies/seen', { method: 'POST', body: { ids: unseen } }).then(function () { S.counts.unread = Math.max(0, S.counts.unread - unseen.length); drawNav(); }).catch(function () {});
    var lastReply = t.items.filter(function (x) { return x.kind === 'reply'; }).pop();
    var human = S.me.kind !== 'ai';
    $('.sheet', m.el).innerHTML = head(nameOf(t.lead), lastReply ? chip(RC, lastReply.category) : '') + '<div class="sh__b"><div class="row small mut" style="margin-bottom:14px"><span>' + esc(t.lead.email) + (t.lead.company ? ' · ' + esc(t.lead.company) : '') + '</span><span class="right">' + esc(t.campaign) + ' · ' + esc(t.inbox) + '</span></div>' +
      (lastReply && !lastReply.bounce ? '<div class="row" style="margin-bottom:14px"><span class="small mut">This reply is:</span><select class="in" id="tCat" style="width:auto;min-height:34px;padding:5px 30px 5px 10px;font-size:13px">' + Object.keys(RC).map(function (k) { return '<option value="' + k + '"' + (lastReply.category === k ? ' selected' : '') + '>' + RC[k][0] + '</option>'; }).join('') + '</select><button class="b b--sm b--g right" id="tLead">' + ic('users') + 'Open lead</button></div>' : '') +
      '<div class="thread">' + t.items.map(function (x) { return x.kind === 'sent' ? '<div class="msg msg--out"><div class="msg__m"><b>' + esc(x.subject || '') + '</b><span>' + (x.manual ? 'Your reply' : 'Email ' + x.step_number) + ' · ' + dt(x.sent_at) + (x.opened_at ? ' · opened' : '') + (x.status !== 'sent' ? ' · ' + esc(x.status) : '') + '</span></div>' + esc(x.body || x.error || '') + '</div>' : '<div class="msg msg--in"><div class="msg__m"><b>' + esc(x.from_name || x.from_email) + '</b><span>' + dt(x.received_at) + '</span>' + chip(RC, x.category) + '</div>' + esc(x.body_text) + '</div>'; }).join('') + '</div></div>' +
      (human && t.inbox_id ? '<div class="sh__f" style="flex-direction:column;align-items:stretch"><textarea class="in" id="tRe" rows="3" placeholder="Write back to ' + esc(t.lead.first_name || 'them') + ' (sent from ' + esc(t.inbox) + ', in the same thread)" style="min-height:80px"></textarea><div class="row"><span class="err grow" id="tErr"></span><button class="b" data-close>Close</button><button class="b b--p" id="tSend">' + ic('send') + 'Send reply</button></div></div>' : '<div class="sh__f"><button class="b" data-close>Close</button></div>');
    var sb = $('.sh__b', m.el); sb.scrollTop = sb.scrollHeight;
    var tc = $('#tCat', m.el); if (tc) tc.onchange = async function () { try { await api('/replies/' + lastReply.id + '/category', { method: 'PUT', body: { category: tc.value } }); toast('Saved', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
    var tl = $('#tLead', m.el); if (tl) tl.onclick = function () { openLead(t.lead.id); };
    var ts = $('#tSend', m.el); if (ts) ts.onclick = async function () { var txt = $('#tRe', m.el).value.trim(); if (!txt) return; busy(ts, true, 'Sending'); try { await api('/threads/' + t.id + '/reply', { method: 'POST', body: { body: txt } }); toast('Sent', 'ok'); m.close(); openThread(id); } catch (e) { busy(ts, false); $('#tErr', m.el).textContent = e.message; } };
  }

  // ============================================================
  // APPROVALS
  // ============================================================
  async function pApprovals() {
    loading(); var A; try { A = (await api('/actions')).actions; } catch (e) { return fail(e); }
    var pend = A.filter(function (a) { return a.status === 'pending_approval'; }); var past = A.filter(function (a) { return a.status !== 'pending_approval'; });
    S.counts.approvals = pend.length; drawNav();
    var AS = { pending_approval: ['Waiting', 'c-warn'], approved: ['Approved', 'c-blue'], executed: ['Done', 'c-ok'], rejected: ['Rejected', 'c-mut'], failed: ['Failed', 'c-bad'], expired: ['Expired', 'c-mut'] };
    var human = S.me.kind !== 'ai';
    main.innerHTML = '<div class="hero"><div><h1>Approvals</h1><p>When your AI wants to make a campaign, enroll leads or start sending, it waits here for you.</p></div></div>' +
      (pend.length ? '<div class="stack">' + pend.map(function (a) { return '<div class="card" data-a="' + a.id + '"><div class="card__h"><span class="ibx__ic">' + ic(a.action_type === 'start_campaign' ? 'play' : a.action_type === 'enroll_leads' ? 'users' : 'send') + '</span><div class="grow" style="min-width:0"><h3>' + esc(a.summary) + '</h3><div class="tiny mut">Asked by ' + esc(a.created_by || 'AI') + ' · ' + ago(a.created_at) + ' · expires ' + dt(a.expires_at) + '</div></div>' + chip(AS, a.status) + '</div>' + actionDetail(a) + (human ? '<div class="err" data-aerr></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="b b--d" data-rej>' + ic('x') + 'Reject</button><button class="b b--ok" data-ok>' + ic('check') + 'Approve</button></div>' : '') + '</div>'; }).join('') + '</div>' : '<div class="empty"><h3>Nothing waiting</h3><p>Requests from your AI show up here. Set up the AI key in Settings.</p></div>') +
      (past.length ? '<h2 style="margin:26px 0 10px;font-size:17px">Earlier</h2><div class="rows">' + past.slice(0, 40).map(function (a) { return '<div class="ritem" style="cursor:default"><div class="ritem__b"><div class="ritem__t"><b>' + esc(a.summary) + '</b>' + chip(AS, a.status) + '<span class="tiny mut right">' + ago(a.completed_at || a.created_at) + '</span></div>' + (a.error_message ? '<div class="ritem__s" style="color:#ffb3ab">' + esc(a.error_message) + '</div>' : '') + '</div></div>'; }).join('') + '</div>' : '');
    $$('[data-a]').forEach(function (card) {
      var id = card.dataset.a; var ok = $('[data-ok]', card), rej = $('[data-rej]', card); if (!ok) return;
      ok.onclick = async function () { busy(ok, true, 'Doing it'); try { await api('/actions/' + id + '/approve', { method: 'POST' }); toast('Approved and done', 'ok'); S.campaigns = null; pApprovals(); } catch (e) { busy(ok, false); $('[data-aerr]', card).textContent = e.message; } };
      rej.onclick = async function () { busy(rej, true); try { await api('/actions/' + id + '/reject', { method: 'POST' }); toast('Rejected'); pApprovals(); } catch (e) { busy(rej, false); toast(e.message, 'bad'); } };
    });
  }
  function actionDetail(a) {
    var p = a.payload || {}; var h = '<dl class="kv small">';
    if (a.action_type === 'create_campaign') {
      h += '<dt>Name</dt><dd>' + esc(p.name || '') + '</dd><dt>Window</dt><dd>' + esc((p.send_days || ['mon', 'tue', 'wed', 'thu', 'fri']).join(', ')) + ' · ' + esc(p.send_start_time || '09:00') + '–' + esc(p.send_end_time || '17:00') + ' ' + esc(p.timezone || 'America/New_York') + '</dd><dt>Daily cap</dt><dd>' + esc(p.daily_cap || 30) + '</dd><dt>Inboxes</dt><dd>' + esc(((p.inbox_ids || []).map(function (id) { var x = (S.inboxes || []).find(function (y) { return y.id === id; }); return x ? x.email_address : id; })).join(', ') || '—') + '</dd><dt>Steps</dt><dd>' + ((p.steps || []).length ? (p.steps || []).map(function (s, i) { return (i + 1) + '. ' + (s.type === 'email' ? 'Email: ' + esc(s.subject || '(reply in thread)') : s.type === 'wait' ? 'Wait ' + esc(s.wait_days) + ' days' : esc(s.type)); }).join('<br>') : '—') + '</dd>';
    } else if (a.action_type === 'enroll_leads') {
      h += '<dt>Leads</dt><dd>' + ((p.lead_ids || []).length ? n(p.lead_ids.length) + ' chosen leads' : 'Everyone in the campaign lists') + '</dd>';
    } else if (a.action_type === 'start_campaign') {
      h += '<dt>Warnings</dt><dd>' + ((a.warnings || []).length ? a.warnings.map(function (w) { return '• ' + esc(w.text); }).join('<br>') : 'None') + '</dd><dt>Note</dt><dd>Approving also accepts the warnings above.</dd>';
    }
    return h + '</dl>';
  }

  // ============================================================
  // SETTINGS (admin)
  // ============================================================
  // ============================================================
  // RESEARCH (Task 61): find leads, check website, email and LinkedIn
  // ============================================================
  var RS = { running: ['Searching', 'c-blue'], done: ['Done', 'c-ok'], stopped: ['Stopped', 'c-mut'] };
  var RQ = { only: '' };
  var mover = null; // the run this page is moving forward
  function ro() { return !!S.viewSpace; }
  async function pResearch(r) {
    if (r && r.id) return pRun(r.id);
    loading(); var d; try { d = await api('/scout/runs'); } catch (e) { return fail(e); }
    var runs = d.runs || [];
    var html = '<div class="hero"><div><h1>Research</h1><p>Find coaches and other businesses on Instagram or the web. It checks their website, finds an email and their LinkedIn, then you add the good ones to a list in one click.</p></div></div>';
    html += '<div class="grid g2 rgrid"><div class="stack">';
    if (!ro()) html += '<form class="card" id="rForm" autocomplete="off"><h2>New search</h2><p class="mut">Say who you want. It searches for free first; the results come in while you watch.</p><div class="stack">' +
      '<div class="fgrid"><label class="f"><span>Who are you looking for?</span><input class="in" name="keywords" required maxlength="200" placeholder="e.g. life coach, business coach" /></label><label class="f"><span>Where? <span class="hint">(optional)</span></span><input class="in" name="location" maxlength="120" placeholder="e.g. New York, London, Texas" /></label></div>' +
      '<div class="row"><span class="small" style="font-weight:650;color:var(--mut)">Look on</span><div class="seg" id="rSrc"><button type="button" class="on" data-v="instagram">Instagram</button><button type="button" data-v="websites">Websites</button></div></div>' +
      '<div class="fgrid"><label class="f"><span>How many good ones</span><input class="in" name="limit" type="number" min="1" max="100" value="25" /></label><label class="f rIg"><span>Followers, at least</span><input class="in" name="min_followers" type="number" min="0" value="100" /></label><label class="f rIg"><span>Posts, at least</span><input class="in" name="min_posts" type="number" min="0" value="10" /></label></div>' +
      '<div class="stack" style="gap:10px"><label class="sw"><input type="checkbox" name="require_website" checked /><i></i>Must have a website</label><label class="sw"><input type="checkbox" name="require_email" /><i></i>Must have an email</label><label class="sw"><input type="checkbox" name="verify_linkedin" checked /><i></i>Find their LinkedIn too</label><label class="sw"><input type="checkbox" name="skip_known" checked /><i></i>Skip people already in my leads</label></div>' +
      '<div class="row"><button class="b b--p" id="rGo">' + ic('search') + 'Start research</button><span class="hint">Takes about 10 to 30 seconds per 10 people.</span></div></div></form>';
    html += '<div class="card"><div class="card__h"><h2>Searches</h2><span class="right small mut">' + runs.length + ' of 15 kept</span></div>' + (runs.length ? '<div class="stack" style="gap:8px">' + runs.map(runItem).join('') + '</div>' : '<div class="empty" style="padding:26px"><h3>No searches yet</h3><p>' + (ro() ? 'Nothing researched here yet.' : 'Start your first one above.') + '</p></div>') + '</div>';
    html += '</div><div class="stack">';
    html += '<div class="card"><h2>Check one person</h2><p class="mut">Paste an Instagram name or a website. You get their details, email and LinkedIn.</p><form class="row" id="qForm" style="flex-wrap:nowrap"><input class="in grow" id="qIn" placeholder="@thenyclifecoach or coachjane.com" aria-label="Instagram name or website" /><button class="b" id="qGo">' + ic('search') + 'Check</button></form><div id="qOut"></div></div>';
    html += '<div class="card"><h2>How it works</h2><ol class="small mut" style="margin:6px 0 0;padding-left:18px;line-height:1.7"><li>Searches the web for matching profiles (free).</li><li>Keeps only those with enough followers and posts.</li><li>Opens their website and finds an email (contact pages too).</li><li>Looks for their LinkedIn with their name and city.</li><li>You pick who goes into a list, then email them with a campaign.</li></ol>' +
      '<p class="tiny mut" style="margin:12px 0 0">Your AI can do all of this too (Settings → Your AI). ' + (d.keys && (d.keys.apify || d.keys.hunter) ? 'Your own research keys are in use.' : 'Optional paid keys (Apify, Hunter) can be added in Settings for bigger searches.') + '</p></div>';
    html += '</div></div>';
    main.innerHTML = html;
    var src = 'instagram';
    var seg = $('#rSrc'); if (seg) seg.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; src = b.dataset.v; $$('button', seg).forEach(function (x) { x.classList.toggle('on', x === b); }); $$('.rIg').forEach(function (x) { x.hidden = src !== 'instagram'; }); };
    var f = $('#rForm');
    var icp0 = (S.aud && S.aud.icp) || {}; if (f && (icp0.niche || icp0.location)) { var kw = f.querySelector('[name=keywords]'), lo = f.querySelector('[name=location]'), mf = f.querySelector('[name=min_followers]'); if (icp0.niche && !kw.value) kw.value = icp0.niche; if (icp0.location && !lo.value) lo.value = icp0.location; if (icp0.min_followers) mf.value = icp0.min_followers; var hh = document.createElement('p'); hh.className = 'hint'; hh.style.margin = '-6px 0 0'; hh.innerHTML = 'Filled in from <a href="#audience">who you target</a>.'; kw.closest('.fgrid').after(hh); }
    if (f) f.addEventListener('submit', async function (e) {
      e.preventDefault(); var b = $('#rGo'); var g = function (k) { return f.querySelector('[name="' + k + '"]'); };
      var body = { keywords: g('keywords').value.trim(), location: g('location').value.trim(), source: src, limit: Number(g('limit').value), min_followers: Number(g('min_followers').value), min_posts: Number(g('min_posts').value), require_website: g('require_website').checked, require_email: g('require_email').checked, verify_linkedin: g('verify_linkedin').checked, skip_known: g('skip_known').checked, wait_seconds: 6 };
      if (!body.keywords) return g('keywords').focus();
      busy(b, true, 'Starting');
      try { var j = await api('/scout/runs', { method: 'POST', body: body }); location.hash = '#research/' + j.run.id; } catch (er) { busy(b, false); toast(er.message, 'bad'); }
    });
    $('#qForm').addEventListener('submit', async function (e) {
      e.preventDefault(); var v = $('#qIn').value.trim(); if (!v) return; var b = $('#qGo'); busy(b, true);
      var body = /\.[a-z]{2,}(\/|$)/i.test(v) && !/instagram\.com/i.test(v) ? { website: v } : { handle: v };
      $('#qOut').innerHTML = '<div class="loading" style="padding:16px"><span class="spin"></span> Checking… (up to 25 seconds)</div>';
      try { var j = await api('/scout/profile', { method: 'POST', body: body }); $('#qOut').innerHTML = resultCard(j.result, true); } catch (er) { $('#qOut').innerHTML = '<p class="err">' + esc(er.message) + '</p>'; }
      busy(b, false);
    });
    $$('[data-run]', main).forEach(function (a) { a.onclick = function () { location.hash = '#research/' + a.dataset.run; }; });
  }
  function runItem(x) {
    var s = x.stats;
    return '<a class="ritem" data-run="' + x.id + '" href="#research/' + x.id + '" style="flex-direction:column;align-items:stretch;gap:8px"><div class="row" style="flex-wrap:nowrap"><b class="grow ell">' + esc(x.name) + '</b>' + chip(RS, x.status) + '</div>' +
      '<div class="row small mut"><span>' + (x.params.source === 'websites' ? 'Websites' : 'Instagram') + ' · ' + ago(x.created_at) + (x.by ? ' · ' + esc(x.by) : '') + '</span><span class="right">' + n(s.qualified) + ' / ' + n(x.params.limit) + ' found · ' + n(s.with_email) + ' with email</span></div>' +
      (x.status === 'running' ? '<div class="bar"><i style="width:' + Math.max(4, x.progress) + '%"></i></div>' : '') + '</a>';
  }
  function fmtN(v) { v = Number(v); if (!isFinite(v)) return ''; return v >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1).replace('.0', '') + 'K' : String(v); }
  function extLink(u, label) { if (!u) return ''; var h = /^https?:/i.test(u) ? u : 'https://' + u; return '<a href="' + esc(h) + '" target="_blank" rel="noopener noreferrer" class="xl">' + esc(label || String(u).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')) + '</a>'; }
  function resultCard(r, solo) {
    if (!r) return '<p class="mut small">Nothing found.</p>';
    var good = r.status === 'qualified';
    return '<div class="rcard' + (solo ? ' rcard--solo' : '') + '"><div class="row" style="flex-wrap:nowrap;gap:10px"><span class="av">' + esc(initials(r.name || r.handle || '?')) + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(r.name || r.site_title || r.handle || r.website || '—') + '</b><span class="tiny mut">' + (r.handle ? '@' + esc(r.handle) : '') + (r.followers != null ? ' · ' + fmtN(r.followers) + ' followers' : '') + (r.posts != null ? ' · ' + fmtN(r.posts) + ' posts' : '') + '</span></div>' + (r.status ? '<span class="chip ' + (good ? 'c-ok' : 'c-mut') + '">' + (good ? 'Good fit' : 'Skipped') + '</span>' : '') + '</div>' +
      (r.bio ? '<p class="small" style="margin:8px 0 0;color:var(--mut)">' + esc(String(r.bio).slice(0, 220)) + '</p>' : '') +
      '<dl class="kv small" style="margin-top:10px">' + (r.email ? '<dt>Email</dt><dd><b>' + esc(r.email) + '</b>' + (r.email_from ? ' <span class="tiny mut">(' + esc(r.email_from) + ')</span>' : '') + '</dd>' : '<dt>Email</dt><dd class="mut">Not found</dd>') +
      (r.website ? '<dt>Website</dt><dd>' + extLink(r.website) + '</dd>' : '') + (r.linkedin ? '<dt>LinkedIn</dt><dd>' + extLink(r.linkedin, 'Profile') + (r.linkedin_match ? ' <span class="tiny mut">(' + esc(r.linkedin_match) + ')</span>' : '') + '</dd>' : '') +
      (r.ig_url ? '<dt>Instagram</dt><dd>' + extLink(r.ig_url, '@' + (r.handle || '')) + '</dd>' : '') + ((r.reasons || []).length ? '<dt>' + (good ? 'Notes' : 'Why skipped') + '</dt><dd class="mut">' + esc(r.reasons.join(' · ')) + '</dd>' : '') + '</dl></div>';
  }
  async function pRun(id) {
    loading(); var d; try { d = await api('/scout/runs/' + id); } catch (e) { return fail(e); }
    var picked = {};
    function draw(run) {
      var s = run.stats; var p = run.params;
      var all = run.results || [];
      var R = all.filter(function (r) { return RQ.only === 'qualified' ? r.status === 'qualified' : RQ.only === 'with_email' ? !!r.email : RQ.only === 'rejected' ? r.status === 'rejected' : true; });
      var html = '<a class="backb" href="#research">' + ic('back') + 'All searches</a><div class="hero"><div><h1>' + esc(run.name) + '</h1><p>' + (p.source === 'websites' ? 'Websites' : 'Instagram') + (p.location ? ' · ' + esc(p.location) : '') + ' · ' + n(p.limit) + ' wanted' + (p.source === 'instagram' ? ' · ' + n(p.min_followers) + '+ followers, ' + n(p.min_posts) + '+ posts' : '') + (p.require_website ? ' · must have a website' : '') + (p.require_email ? ' · must have an email' : '') + '</p></div><div class="hero__act">' +
        (ro() ? '' : (run.status === 'running' ? '<button class="b" id="rStop">' + ic('stop') + 'Stop</button>' : '') + '<button class="b" id="rCsv">' + ic('download') + 'CSV</button><button class="b b--d b--ic" id="rDel" title="Delete this search" aria-label="Delete this search">' + ic('trash') + '</button><button class="b b--p" id="rAdd"' + (s.qualified ? '' : ' disabled') + '>' + ic('plus') + 'Add to a list</button>') + '</div></div>';
      html += '<div class="stats">' + stat('Checked', s.checked, '') + stat('Good fit', s.qualified, run.status === 'running' ? 'still searching' : '') + stat('With email', s.with_email, '') + stat('With LinkedIn', s.with_linkedin, '') + stat('Added to leads', s.added, '') + '</div>';
      if (run.status === 'running') html += '<div class="callout callout--info" style="margin-bottom:14px"><span class="spin"></span><div class="grow"><b>Searching…</b><div class="small mut">' + n(s.qualified) + ' of ' + n(p.limit) + ' found. Keep this page open and it keeps going; it also continues by itself in the background.</div><div class="bar" style="margin-top:8px"><i style="width:' + Math.max(4, run.progress) + '%"></i></div></div></div>';
      if (run.note) html += '<div class="callout callout--warn" style="margin-bottom:14px">' + ic('info') + '<div class="small">' + esc(run.note) + '</div></div>';
      html += '<div class="toolbar"><div class="seg" id="rOnly">' + [['', 'All (' + all.length + ')'], ['qualified', 'Good fit (' + s.qualified + ')'], ['with_email', 'With email (' + s.with_email + ')'], ['rejected', 'Skipped (' + all.filter(function (r) { return r.status === 'rejected'; }).length + ')']].map(function (o) { return '<button class="' + (RQ.only === o[0] ? 'on' : '') + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
      if (!R.length) html += '<div class="empty"><h3>' + (run.status === 'running' ? 'Looking…' : 'Nothing here') + '</h3><p>' + (run.status === 'running' ? 'The first people show up in a few seconds.' : 'Try other words or a wider place.') + '</p></div>';
      else html += '<div class="tablewrap"><table class="t rtab"><thead><tr>' + (ro() ? '' : '<th class="ck"><input type="checkbox" id="rAll" aria-label="Pick all" /></th>') + '<th>Who</th><th>Followers</th><th>Email</th><th>Website</th><th>LinkedIn</th><th>Status</th></tr></thead><tbody>' + R.map(function (r) {
        var ok = r.status === 'qualified';
        return '<tr data-r="' + r.id + '" class="' + (picked[r.id] ? 'sel' : '') + '">' + (ro() ? '' : '<td class="ck"><input type="checkbox" data-pick="' + r.id + '"' + (picked[r.id] ? ' checked' : '') + (r.email ? '' : ' disabled title="No email, cannot be added"') + ' aria-label="Pick" /></td>') +
          '<td><b class="ell" style="display:block;max-width:240px">' + esc(r.name || r.site_title || r.handle || r.website) + '</b><span class="tiny mut">' + (r.handle ? '@' + esc(r.handle) : esc(String(r.website || '').replace(/^https?:\/\/(www\.)?/, ''))) + '</span></td>' +
          '<td>' + (r.followers != null ? fmtN(r.followers) + '<div class="tiny mut">' + fmtN(r.posts) + ' posts</div>' : '<span class="mut">—</span>') + '</td>' +
          '<td>' + (r.email ? '<span class="ell" style="display:block;max-width:220px">' + esc(r.email) + '</span>' : '<span class="mut">—</span>') + '</td>' +
          '<td>' + (r.website ? extLink(r.website, String(r.website).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '')) : '<span class="mut">—</span>') + '</td>' +
          '<td>' + (r.linkedin ? extLink(r.linkedin, 'Open') : '<span class="mut">—</span>') + '</td>' +
          '<td>' + (r.lead_id ? '<span class="chip c-blue">In leads</span>' : ok ? '<span class="chip c-ok">Good fit</span>' : '<span class="chip c-mut" title="' + esc((r.reasons || []).join(' · ')) + '">Skipped</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      main.innerHTML = html;
      $('#rOnly').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; RQ.only = b.dataset.v; draw(run); };
      $$('tr[data-r]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.closest('input,a')) return; var r = all.find(function (x) { return x.id === tr.dataset.r; }); overlay(head('Details') + '<div class="sh__b">' + resultCard(r, true) + '</div>', { side: true }); }; });
      $$('[data-pick]').forEach(function (c) { c.onchange = function () { if (c.checked) picked[c.dataset.pick] = 1; else delete picked[c.dataset.pick]; c.closest('tr').classList.toggle('sel', c.checked); upd(); }; });
      var ra = $('#rAll'); if (ra) ra.onchange = function () { $$('[data-pick]:not(:disabled)').forEach(function (c) { c.checked = ra.checked; if (ra.checked) picked[c.dataset.pick] = 1; else delete picked[c.dataset.pick]; c.closest('tr').classList.toggle('sel', ra.checked); }); upd(); };
      function upd() { var k = Object.keys(picked).length; var b = $('#rAdd'); if (b) { b.innerHTML = ic('plus') + (k ? 'Add ' + k + ' to a list' : 'Add to a list'); b.disabled = !k && !s.qualified; } }
      upd();
      var st = $('#rStop'); if (st) st.onclick = async function () { busy(st, true); try { var j = await api('/scout/runs/' + id + '/stop', { method: 'POST' }); mover = null; draw(j.run); toast('Stopped'); } catch (e) { busy(st, false); toast(e.message, 'bad'); } };
      var cv = $('#rCsv'); if (cv) cv.onclick = function () { location.href = '/api/fdl/scout/runs/' + id + '/export?format=csv'; };
      var dl = $('#rDel'); if (dl) dl.onclick = async function () { if (!(await confirmBox('Delete this search?', 'Its results are removed. Leads you already added stay.', 'Delete', true))) return; try { await api('/scout/runs/' + id, { method: 'DELETE' }); mover = null; location.hash = '#research'; } catch (e) { toast(e.message, 'bad'); } };
      var ad = $('#rAdd'); if (ad) ad.onclick = function () { addToList(run, Object.keys(picked), function (j) { picked = {}; api('/scout/runs/' + id).then(function (x) { draw(x.run); }); }); };
    }
    draw(d.run);
    // keep it going while the page is open
    if (d.run.status === 'running' && !ro()) {
      var me = mover = id;
      (async function loop() {
        while (mover === me && route().page === 'research' && route().id === id) {
          var j; try { j = await api('/scout/runs/' + id + '/continue', { method: 'POST', body: { seconds: 18 }, quiet: true }); } catch (_) { await new Promise(function (r) { setTimeout(r, 4000); }); continue; }
          if (mover !== me || route().id !== id || !j.run) break;
          if (!$('.ov')) draw(j.run);
          if (j.run.status !== 'running') { toast('Research finished: ' + j.run.stats.qualified + ' found', 'ok'); break; }
          if (j.busy) await new Promise(function (r) { setTimeout(r, 3000); });
        }
      })();
    }
  }
  async function addToList(run, ids, done) {
    if (!S.lists) { try { await need(['lists']); } catch (_) { S.lists = []; } }
    var noEmail = (run.results || []).filter(function (r) { return r.status === 'qualified' && !r.email; }).length;
    var m = overlay(head(ids.length ? 'Add ' + ids.length + ' to a list' : 'Add the good ones to a list') + '<div class="sh__b stack">' +
      '<p class="mut" style="margin:0">' + (ids.length ? 'The people you picked' : 'Everyone marked "Good fit" with an email') + ' become leads with their Instagram, website, LinkedIn and notes saved as fields you can use in emails.</p>' +
      '<label class="f"><span>List</span><select class="in" id="alSel"><option value="">A new list…</option>' + (S.lists || []).map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + ' (' + n(l.lead_count) + ')</option>'; }).join('') + '</select></label>' +
      '<label class="f" id="alNew"><span>New list name</span><input class="in" id="alName" value="' + esc(run.name) + '" maxlength="80" /></label>' +
      '<p class="tiny mut" style="margin:0">' + (noEmail ? noEmail + ' good fit' + (noEmail === 1 ? ' has' : 's have') + ' no email and cannot be emailed, so ' + (noEmail === 1 ? 'it is' : 'they are') + ' left out.' : 'People already in your leads are updated, not doubled.') + '</p>' +
      '</div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="alGo">' + ic('plus') + 'Add</button></div>');
    $('#alSel', m.el).onchange = function () { $('#alNew', m.el).hidden = !!this.value; };
    $('#alGo', m.el).onclick = async function () {
      var b = this; busy(b, true);
      try { var j = await api('/scout/runs/' + run.id + '/add', { method: 'POST', body: { result_ids: ids.length ? ids : undefined, list_id: $('#alSel', m.el).value || undefined, list_name: $('#alName', m.el).value.trim() } }); S.lists = null; m.close(); toast(j.added + ' added' + (j.updated ? ', ' + j.updated + ' updated' : '') + (j.skipped ? ', ' + j.skipped + ' skipped' : '') + ' to "' + j.list.name + '"', 'ok'); if (done) done(j); }
      catch (e) { busy(b, false); toast(e.message, 'bad'); }
    };
  }

  // ============================================================
  // TEAM (admin): each worker's own Leads System + the study
  // ============================================================
  async function pTeam() {
    loading(); var d, st; try { var a = await Promise.all([api('/spaces'), api('/study')]); d = a[0]; st = a[1]; } catch (e) { return fail(e); }
    var html = '<div class="hero"><div><h1>Team</h1><p>Every worker you switch on gets their own Leads System: their own leads, inboxes, campaigns and research. It never mixes with yours. Open one to look at it (read only).</p></div><div class="hero__act"><a class="b" href="#settings">' + ic('gear') + 'Who has access</a></div></div>';
    html += '<div class="grid g2"><div class="stack">';
    html += '<div class="card"><h2>Their Leads Systems</h2>' + (d.spaces.length ? '<div class="stack" style="gap:10px;margin-top:10px">' + d.spaces.map(function (x) {
      var s = x.stats;
      return '<div class="tcard"><div class="row" style="flex-wrap:nowrap"><span class="av">' + (x.avatar ? '<img src="' + esc(x.avatar) + '" alt="" />' : esc(initials(x.name))) + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(x.name) + '</b><span class="tiny mut">' + (x.allowed ? 'Has access' : 'Access off (kept)') + (s.last_activity ? ' · active ' + ago(s.last_activity) : '') + '</span></div><button class="b b--sm" data-view="' + x.worker_id + '" data-name="' + esc(x.name) + '">' + ic('eye') + 'Open</button></div>' +
        '<div class="mini" style="margin-top:10px"><div><b>' + n(s.leads) + '</b><span>leads</span></div><div><b>' + n(s.sent) + '</b><span>sent</span></div><div><b>' + n(s.replies) + '</b><span>replies</span></div><div><b>' + n(s.research_runs) + '</b><span>searches</span></div></div>' +
        (x.research.length ? '<div class="tiny mut" style="margin-top:8px">Researching: ' + x.research.slice(0, 3).map(function (r) { return '<b style="color:var(--tx)">' + esc(r.keywords || r.name) + '</b>' + (r.location ? ' in ' + esc(r.location) : '') + ' (' + r.found + ')'; }).join(', ') + '</div>' : '') + '</div>';
    }).join('') + '</div>' : '<div class="empty" style="padding:26px"><h3>Nobody yet</h3><p>Switch a worker on in Settings and they get their own Leads System.</p><a class="b b--p" href="#settings">Open Settings</a></div>') + '</div>';
    html += '</div><div class="stack">';
    html += '<div class="card"><h2>What the AI sees</h2><p class="mut">The study of everyone\'s research and results, yours included. Updated live.</p>' + (st.notes || []).map(function (t) { return '<div class="act"><span>' + ic('sparkle') + ' ' + esc(t) + '</span></div>'; }).join('') + '</div>';
    if ((st.top_keywords || []).length) html += '<div class="card"><h2>Most searched</h2><div class="stack" style="gap:6px;margin-top:8px">' + st.top_keywords.map(function (k) { return '<div class="row small"><b class="grow ell">' + esc(k.keywords) + '</b><span class="mut">' + k.runs + ' search' + (k.runs === 1 ? '' : 'es') + ' · ' + k.found + ' found · ' + esc(k.people.join(', ')) + '</span></div>'; }).join('') + '</div></div>';
    if ((st.people || []).length) html += '<div class="card"><h2>Results by person</h2><div class="tablewrap" style="margin-top:8px"><table class="t"><thead><tr><th>Who</th><th>Leads</th><th>Sent</th><th>Reply rate</th><th>Interested</th></tr></thead><tbody>' + st.people.map(function (p) { return '<tr style="cursor:default"><td><b>' + esc(p.name) + '</b>' + (p.top_niches.length ? '<div class="tiny mut">' + esc(p.top_niches.map(function (x) { return x.niche; }).join(', ')) + '</div>' : '') + '</td><td>' + n(p.stats.leads) + '</td><td>' + n(p.stats.sent) + '</td><td>' + (p.stats.sent ? p.reply_rate + '%' : '—') + '</td><td>' + n(p.stats.interested) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    html += '</div></div>';
    main.innerHTML = html;
    $$('[data-view]').forEach(function (b) { b.onclick = function () { viewSpace(b.dataset.view, b.dataset.name); }; });
  }
  function viewSpace(id, name) {
    S.viewSpace = id || ''; S.viewName = name || '';
    try { if (id) sessionStorage.setItem('fdlView', JSON.stringify({ id: id, name: name })); else sessionStorage.removeItem('fdlView'); } catch (_) {}
    S.lists = S.inboxes = S.campaigns = S.fields = null; S.counts = { approvals: 0, unread: 0 };
    location.hash = id ? '#dashboard' : '#team'; render(); loadCounts();
  }
  function drawViewBar() {
    var vb = $('#viewbar');
    if (!S.viewSpace) { if (vb) vb.remove(); return; }
    if (!vb) { vb = document.createElement('div'); vb.id = 'viewbar'; vb.className = 'viewbar'; main.parentNode.insertBefore(vb, main); }
    vb.innerHTML = ic('eye') + '<span class="grow">You are looking at <b>' + esc(S.viewName || 'a worker') + '\'s</b> own Leads System. Read only; nothing here is yours.</span><button class="b b--sm" id="vbBack">Back to mine</button>';
    $('#vbBack').onclick = function () { viewSpace(''); };
  }

  // ============================================================
  // SETTINGS (admin and workers; each for their own Leads System)
  // ============================================================
  var DNAMES = ['Clean letter', 'Accent line', 'Soft card', 'Bold header', 'Photo signature', 'Elegant serif', 'Pastel', 'Dark', 'Corporate', 'Creative studio', 'Personal note', 'Newsletter lite', 'Gradient top', 'Framed', 'Mono tech'];
  async function pSettings() {
    loading(); var d; try { d = await api('/settings'); } catch (e) { return fail(e); }
    var adm = d.kind === 'admin';
    var html = '<div class="hero"><div><h1>Settings</h1><p>' + (adm ? 'Who gets their own Leads System, your AI, how your emails look and the sending engine. Only you see this page.' : 'Your own Leads System: your AI, how your emails look and your research keys. Only you see this.') + '</p></div></div><div class="grid g2"><div class="stack">';
    var aiHtml = '<div class="card card--ai" id="aiCard"><div class="card__h"><h2>' + ic('key') + ' Your AI: key and MCP</h2>' + (d.ai.has_key ? '<span class="chip c-ok right">On</span>' : '<span class="chip c-warn right">No key yet</span>') + '</div><p class="mut">Connect your own AI (ChatGPT, Claude, Cursor…) by <b>MCP</b> or with the API key. It can research, import, personalize, write campaigns and read replies in ' + (adm ? 'your' : 'your own') + ' Leads System. Making a campaign, enrolling and starting wait in Approvals for you. It cannot delete anything or open Settings.</p><div id="aiBox">' +
      (d.ai.has_key ? '<div class="callout callout--ok small">' + ic('key') + '<span>Key ending in <b>…' + esc(d.ai.last4) + '</b>, made ' + ago(d.ai.created_at) + '.</span></div><div class="row" style="margin-top:12px"><button class="b b--sm" id="aiNew">' + ic('refresh') + 'Make a new key</button><button class="b b--sm b--d" id="aiOff">Switch off</button></div>' : '<button class="b b--p" id="aiNew">' + ic('key') + 'Make an AI key</button>') + '</div>' +
      '<h3 style="margin:16px 0 8px;font-size:14px">MCP server address</h3><div class="code">' + esc(d.mcp_url) + '</div><p class="hint" style="margin:6px 0 0">In your AI app add a "custom connector / MCP server" with this address and the header <b>Authorization: Bearer &lt;your key&gt;</b>. Apps that only take an address: use the one shown when you make a key.</p>' +
      '<h3 style="margin:16px 0 8px;font-size:14px">Instructions for your AI</h3><div class="code" style="white-space:pre-wrap;max-height:160px;overflow:auto" id="aiDoc">' + esc(aiDoc(d, '<your key>')) + '</div><button class="b b--sm" id="aiDocC" style="margin-top:10px">' + ic('copy') + 'Copy instructions</button></div>';
    html += aiHtml;
    if (adm) html += '<div class="card"><h2>Worker access</h2><p class="mut">A worker you switch on gets their <b>own</b> Leads System in their team app: their own leads, inboxes, research and AI key. Their work does not show up in yours; you can open it from Team. "Own look" lets them send with their own picture and name instead of anything First Digitals.</p><div class="wlist">' + (d.workers.length ? d.workers.map(function (w) {
      return '<div class="act wrow"><span class="av">' + (w.avatar ? '<img src="' + esc(w.avatar) + '" alt="" />' : esc(initials(w.name))) + '</span><span class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(w.name) + '</b><span class="tiny mut">' + (w.allowed ? n(w.stats.leads) + ' leads · ' + n(w.stats.sent) + ' sent · ' + n(w.stats.research_runs) + ' searches' : esc((w.skills || []).join(', ') || w.email)) + (w.status !== 'active' ? ' · ' + esc(w.status) : '') + '</span></span>' +
        '<label class="sw sw--sm" title="Own picture in emails"' + (w.allowed ? '' : ' hidden') + '><input type="checkbox" data-img="' + w.id + '"' + (w.own_image ? ' checked' : '') + ' /><i></i><span class="tiny">Own look</span></label>' +
        '<label class="sw"><input type="checkbox" data-w="' + w.id + '"' + (w.allowed ? ' checked' : '') + ' aria-label="Access for ' + esc(w.name) + '" /><i></i></label></div>';
    }).join('') : '<p class="mut small">No workers yet.</p>') + '</div></div>';
    html += lookCard(d);
    if (adm) html += '<div class="card"><h2>Sending engine</h2><p class="mut">Emails go out in small rounds, for you and for every worker with access. A round runs whenever someone uses the site (at most once a minute) and while this page is open. To keep sending when nobody is online, add the link below to a free cron service.</p><dl class="kv"><dt>Last round</dt><dd>' + (d.engine.last_run_at ? ago(d.engine.last_run_at) : 'Not yet') + '</dd><dt>Last email</dt><dd>' + (d.engine.last_send_at ? ago(d.engine.last_send_at) : '—') + '</dd>' + (d.engine.last_error ? '<dt>Last problem</dt><dd>' + esc(d.engine.last_error) + '</dd>' : '') + '</dl><h3 style="margin:16px 0 8px;font-size:14px">Cron link (keep it private)</h3><div class="code" id="cronU">' + esc(d.engine.cron_url) + '</div><div class="row" style="margin-top:10px"><button class="b b--sm" id="cronC">' + ic('copy') + 'Copy link</button><button class="b b--sm" id="tickB">' + ic('play') + 'Run a round now</button></div></div>';
    html += '</div><div class="stack">';

    html += '<div class="card"><h2>Research keys <span class="chip c-mut nodot">optional</span></h2><p class="mut">Research works for free. For bigger or faster searches you can add your own keys. They are stored encrypted and never shown again.</p><div class="stack" style="gap:10px"><label class="f"><span>Apify token ' + (d.research_keys.apify ? '<span class="chip c-ok">saved</span>' : '') + '</span><input class="in" id="kApify" type="password" autocomplete="off" placeholder="' + (d.research_keys.apify ? 'Saved. Type to replace' : 'apify_api_…') + '" /></label><label class="f"><span>Hunter.io key ' + (d.research_keys.hunter ? '<span class="chip c-ok">saved</span>' : '') + '</span><input class="in" id="kHunter" type="password" autocomplete="off" placeholder="' + (d.research_keys.hunter ? 'Saved. Type to replace' : 'For finding emails') + '" /></label><div class="row"><button class="b b--sm" id="kSave">Save keys</button>' + (d.research_keys.apify || d.research_keys.hunter ? '<button class="b b--sm b--g" id="kClear">Remove keys</button>' : '') + '</div></div></div>';
    if (adm) html += '<div class="card"><h2>Security</h2><p class="mut" style="margin-bottom:10px">The Leads System opens with your 6-digit code. After 4 wrong tries it locks for 15 minutes. Once opened, it stays open on that device for ' + d.unlock_hours + ' hours.</p><button class="b" id="lockNow">' + ic('lock') + 'Lock it now on this device</button></div>';
    else html += '<div class="card" id="myLock"><h2>' + ic('lock') + ' Your own code <span class="chip ' + (d.own_lock ? 'c-ok' : 'c-mut nodot') + '">' + (d.own_lock ? 'On' : 'Off') + '</span></h2><p class="mut">Optional. With a code, your Leads System asks for it on each device (it stays open for ' + d.unlock_hours + ' hours). Your AI key keeps working.</p><div class="row"><input class="in" id="mlCode" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="6 digits" style="max-width:140px;letter-spacing:.3em" autocomplete="new-password" /><button class="b b--p" id="mlSet">' + (d.own_lock ? 'Change code' : 'Set code') + '</button>' + (d.own_lock ? '<button class="b b--d" id="mlOff">Remove</button><button class="b b--g" id="mlLock">' + ic('lock') + 'Lock now</button>' : '') + '</div></div>';
    if (!adm) html += '<div class="card"><h2>Your space</h2><p class="mut" style="margin:0">Up to ' + n(d.limits.leads) + ' leads. Send from your own inbox (add it under Inboxes). The admin can look at your Leads System to help you, and the AI learns from what works across the team.</p></div>';
    html += '<div class="card" id="vsCard"><h2>' + ic('shield') + ' Email check</h2><p class="mut" style="margin:0">Checking how emails are tested from this server…</p></div>';
    html += '<div class="card"><h2>' + ic('target') + ' Your audience</h2><p class="mut">Who you target (niche, place, offer, tone), saved audiences for campaigns and your own email fields.</p><a class="b" href="#audience">Open Audience</a></div>';
    html += '</div></div>';
    main.innerHTML = html;
    bindLook(d);
    vStatus().then(function (st) { var c = $('#vsCard'); if (!c || !st) return; c.innerHTML = '<h2>' + ic('shield') + ' Email check</h2><div class="callout ' + (st.method === 'domain' ? 'callout--warn' : 'callout--ok') + ' small">' + ic(st.method === 'domain' ? 'alert' : 'check') + '<span>' + esc(st.note) + '</span></div><dl class="kv" style="margin-top:12px"><dt>Checks as</dt><dd>' + esc(st.sender || 'no inbox yet (uses a blank sender)') + '</dd><dt>Scores</dt><dd>safe 95 · catch-all 55 · risky 40 · invalid 5 · others 0</dd></dl>'; });
    var ms = $('#mlSet'); if (ms) ms.onclick = async function () { var v = $('#mlCode').value.trim(); if (!/^\d{6}$/.test(v)) return toast('Type 6 digits'); busy(ms, true); try { await api('/my-lock', { method: 'PUT', body: { code: v } }); S.me.own_lock = true; toast('Code saved. Other devices will ask for it.', 'ok'); pSettings(); drawNav(); } catch (e) { busy(ms, false); toast(e.message, 'bad'); } };
    var mo = $('#mlOff'); if (mo) mo.onclick = async function () { if (!(await confirmBox('Remove your code?', 'Your Leads System opens without a code again.', 'Remove', true))) return; await api('/my-lock', { method: 'DELETE' }); S.me.own_lock = false; pSettings(); drawNav(); };
    var mk = $('#mlLock'); if (mk) mk.onclick = async function () { await api('/lock', { method: 'POST' }); S.me.locked = true; renderGate(); };
    $$('[data-w]').forEach(function (c) { c.onchange = async function () { try { await api('/access', { method: 'PUT', body: { worker_id: c.dataset.w, allowed: c.checked } }); toast(c.checked ? 'Access given: they now have their own Leads System' : 'Access removed (their work is kept)', 'ok'); var im = c.closest('.wrow').querySelector('[data-img]'); if (im) im.closest('label').hidden = !c.checked; } catch (e) { c.checked = !c.checked; toast(e.message, 'bad'); } }; });
    $$('[data-img]').forEach(function (c) { c.onchange = async function () { try { await api('/access', { method: 'PUT', body: { worker_id: c.dataset.img, own_image: c.checked } }); toast(c.checked ? 'They can now send with their own picture and name' : 'Own picture switched off', 'ok'); } catch (e) { c.checked = !c.checked; toast(e.message, 'bad'); } }; });
    var cc = $('#cronC'); if (cc) cc.onclick = function () { copy(d.engine.cron_url); };
    var tb = $('#tickB'); if (tb) tb.onclick = async function () { var b = this; busy(b, true); try { var r = await api('/tick', { method: 'POST' }); toast(r.skipped ? ({ idle: 'Nothing to do right now', recent: 'A round just ran. Try again in half a minute.' }[r.skipped] || 'A round is already running') : 'Round done: ' + (r.sent || 0) + ' sent, ' + (r.replies || 0) + ' replies read', 'ok'); } catch (e) { toast(e.message, 'bad'); } busy(b, false); };
    $('#aiDocC').onclick = function () { copy($('#aiDoc').textContent); };
    var ln = $('#lockNow'); if (ln) ln.onclick = async function () { await api('/lock', { method: 'POST' }); S.me.locked = true; renderGate(); };
    $('#kSave').onclick = async function () { var b = this; var body = {}; if ($('#kApify').value.trim()) body.apify = $('#kApify').value.trim(); if ($('#kHunter').value.trim()) body.hunter = $('#kHunter').value.trim(); if (!Object.keys(body).length) return toast('Type a key first'); busy(b, true); try { await api('/scout/keys', { method: 'PUT', body: body }); toast('Keys saved', 'ok'); pSettings(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    var kc = $('#kClear'); if (kc) kc.onclick = async function () { if (!(await confirmBox('Remove research keys?', 'Research goes back to the free search only.', 'Remove', true))) return; await api('/scout/keys', { method: 'PUT', body: { apify: null, hunter: null } }); pSettings(); };
    $('#aiNew').onclick = async function () {
      if (d.ai.has_key && !(await confirmBox('Make a new key?', 'The old key stops working straight away.', 'Make new key'))) return;
      try {
        var r = await api('/ai-key', { method: 'POST', body: {} });
        var m = overlay(head('Your AI key') + '<div class="sh__b"><p class="mut" style="margin-top:0">Copy it now. For safety it is not shown again.</p><div class="code">' + esc(r.key) + '</div><h3 style="margin:16px 0 8px;font-size:14px">MCP address with the key in it</h3><p class="hint" style="margin:-4px 0 8px">For apps that only ask for an address. Keep it private, it works like a password.</p><div class="code">' + esc(d.mcp_url + '/' + r.key) + '</div><h3 style="margin:16px 0 8px;font-size:14px">Instructions with the key filled in</h3><div class="code" style="white-space:pre-wrap;max-height:200px;overflow:auto" id="kd">' + esc(aiDoc(d, r.key)) + '</div></div><div class="sh__f"><button class="b" id="kc">' + ic('copy') + 'Copy key</button><button class="b" id="kmc">' + ic('copy') + 'Copy MCP address</button><button class="b b--p" id="kdc">' + ic('copy') + 'Copy instructions</button></div>', { onClose: pSettings });
        $('#kc', m.el).onclick = function () { copy(r.key); }; $('#kmc', m.el).onclick = function () { copy(d.mcp_url + '/' + r.key); }; $('#kdc', m.el).onclick = function () { copy($('#kd', m.el).textContent); };
      } catch (e) { toast(e.message, 'bad'); }
    };
    var off = $('#aiOff'); if (off) off.onclick = async function () { if (!(await confirmBox('Switch off the AI key?', 'Your AI loses access straight away.', 'Switch off', true))) return; await api('/ai-key', { method: 'DELETE' }); pSettings(); };
  }
  // ----- how my emails look -----
  function lookCard(d) {
    var b = d.brand; var own = d.own_image;
    return '<div class="card" id="lookCard"><h2>How your emails look</h2><p class="mut">Pick one of 15 designs, or <b>none</b> so it goes as an ordinary email from you. Only your own details are used' + (d.kind === 'admin' ? '' : ', never First Digitals') + '.</p>' +
      '<div class="dgrid" id="dGrid" role="radiogroup" aria-label="Email design"><button type="button" class="dopt' + (b.design === 'none' ? ' on' : '') + '" data-d="none" role="radio" aria-checked="' + (b.design === 'none') + '"><span class="dthumb dthumb--none">Aa</span><b>None</b><i>Ordinary email</i></button>' +
      DNAMES.map(function (nm, i) { var id = String(i + 1); return '<button type="button" class="dopt' + (b.design === id ? ' on' : '') + '" data-d="' + id + '" role="radio" aria-checked="' + (b.design === id) + '"><span class="dthumb dthumb--' + id + '"><i></i><i></i><i></i></span><b>' + esc(nm) + '</b><i>Design ' + id + '</i></button>'; }).join('') + '</div>' +
      '<div class="lookgrid"><div class="stack" style="gap:10px">' +
      '<div class="fgrid"><label class="f"><span>Your name</span><input class="in" data-b="sender_name" value="' + esc(b.sender_name) + '" maxlength="120" placeholder="As people should see it" /></label><label class="f"><span>Business</span><input class="in" data-b="company" value="' + esc(b.company) + '" maxlength="120" /></label></div>' +
      '<div class="fgrid"><label class="f"><span>Role</span><input class="in" data-b="role" value="' + esc(b.role) + '" maxlength="120" placeholder="e.g. Video editor" /></label><label class="f"><span>Website</span><input class="in" data-b="website" value="' + esc(b.website) + '" maxlength="200" placeholder="yoursite.com" /></label></div>' +
      '<div class="fgrid"><label class="f"><span>Phone <span class="hint">(optional)</span></span><input class="in" data-b="phone" value="' + esc(b.phone) + '" maxlength="120" /></label><label class="f"><span>Colour</span><span class="row" style="flex-wrap:nowrap"><input type="color" class="cpick" data-b="accent" value="' + esc(b.accent || '#c81e1e') + '" aria-label="Accent colour" /><span class="tiny mut">Used by the design</span></span></label></div>' +
      '<label class="f"><span>Sign-off <span class="hint">(optional)</span></span><textarea class="in" rows="2" data-b="signature" maxlength="600" placeholder="e.g. Talk soon,&#10;Jane">' + esc(b.signature) + '</textarea></label>' +
      '<div class="card" style="padding:12px;background:rgba(0,0,0,.18)"><b class="small">Your picture</b>' + (own ? '<div class="row" style="margin-top:8px;flex-wrap:nowrap"><span class="bimg bimg--' + esc(b.image_shape) + '" id="bImg">' + (b.image ? '<img src="' + esc(b.image) + '" alt="" />' : esc(initials(b.sender_name || S.me.name))) + '</span><div class="stack grow" style="gap:6px"><div class="row"><label class="b b--sm">' + ic('upload') + 'Choose picture<input type="file" accept="image/*" id="bFile" hidden /></label>' + (b.image ? '<button type="button" class="b b--sm b--g" id="bRm">Remove</button>' : '') + '</div><select class="in" data-b="image_shape" style="min-height:34px;padding:5px 30px 5px 10px;font-size:13px"><option value="circle"' + (b.image_shape === 'circle' ? ' selected' : '') + '>Round photo</option><option value="square"' + (b.image_shape === 'square' ? ' selected' : '') + '>Square photo</option><option value="logo"' + (b.image_shape === 'logo' ? ' selected' : '') + '>Logo</option></select></div></div><p class="tiny mut" style="margin:8px 0 0">It travels inside the email, so it shows without outside links.</p>' : '<p class="tiny mut" style="margin:6px 0 0">The admin has not switched on your own picture yet. The designs show your initials.</p>') + '</div>' +
      '<div class="stack" style="gap:8px"><label class="sw"><input type="checkbox" data-b="signature_on_plain"' + (b.signature_on_plain ? ' checked' : '') + ' /><i></i>Add my sign-off and details to ordinary emails too</label><label class="sw"><input type="checkbox" data-b="no_site_links"' + (b.no_site_links ? ' checked' : '') + ' /><i></i>No tracking links (unsubscribe by reply; no open or click counts)</label></div>' +
      '<div class="row"><button class="b b--p" id="bSave">Save look</button><span class="hint" id="bState"></span></div>' +
      '</div><div class="lookpv"><div class="small mut" style="margin-bottom:6px">' + ic('eye') + ' What the lead sees</div><iframe id="bPv" title="Email preview" sandbox=""></iframe></div></div></div>';
  }
  function bindLook(d) {
    var card = $('#lookCard'); if (!card) return;
    var cur = { design: d.brand.design }; var img; // undefined = unchanged
    function body() { var o = { design: cur.design }; $$('[data-b]', card).forEach(function (x) { o[x.dataset.b] = x.type === 'checkbox' ? x.checked : x.value; }); if (img !== undefined) o.image = img; return o; }
    var t = null;
    function pv() { clearTimeout(t); t = setTimeout(async function () { try { var bb = body(); var r = await api('/designs/preview', { method: 'POST', body: { design: cur.design, brand: Object.assign({}, bb, { image: img === undefined ? undefined : img }) } }); $('#bPv').srcdoc = r.html; } catch (_) {} }, 300); }
    $('#dGrid').onclick = function (e) { var b = e.target.closest('[data-d]'); if (!b) return; cur.design = b.dataset.d; $$('[data-d]', card).forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); $('#bState').textContent = 'Not saved yet'; pv(); };
    card.addEventListener('input', function (e) { if (e.target.dataset.b) { $('#bState').textContent = 'Not saved yet'; pv(); } });
    card.addEventListener('change', function (e) { if (e.target.dataset.b === 'image_shape') { var s = $('#bImg'); if (s) s.className = 'bimg bimg--' + e.target.value; } });
    var f = $('#bFile'); if (f) f.onchange = async function () { var file = f.files[0]; if (!file) return; try { img = await shrinkImage(file, $('[data-b=image_shape]', card).value === 'logo'); $('#bImg').innerHTML = '<img src="' + img + '" alt="" />'; $('#bState').textContent = 'Not saved yet'; pv(); } catch (e) { toast(e.message, 'bad'); } };
    var rm = $('#bRm'); if (rm) rm.onclick = function () { img = ''; $('#bImg').textContent = initials(body().sender_name || S.me.name); rm.remove(); $('#bState').textContent = 'Not saved yet'; pv(); };
    $('#bSave').onclick = async function () { var b = this; busy(b, true); try { await api('/brand', { method: 'PUT', body: body() }); img = undefined; toast('Email look saved', 'ok'); $('#bState').textContent = 'Saved'; } catch (e) { toast(e.message, 'bad'); } busy(b, false); };
    pv();
  }
  // make a picture small enough to travel inside emails (< ~140 KB)
  function shrinkImage(file, logo) {
    return new Promise(function (res, rej) {
      if (!/^image\//.test(file.type)) return rej(new Error('Pick a picture (JPG or PNG).'));
      var fr = new FileReader(); fr.onerror = function () { rej(new Error('Could not read that file.')); };
      fr.onload = function () {
        var im = new Image(); im.onerror = function () { rej(new Error('That picture could not be opened.')); };
        im.onload = function () {
          var max = logo ? 360 : 240; var tries = [max, 200, 160, 120];
          for (var i = 0; i < tries.length; i++) {
            var sc = Math.min(1, tries[i] / Math.max(im.width, im.height)); var w = Math.max(1, Math.round(im.width * sc)); var h = Math.max(1, Math.round(im.height * sc));
            var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
            if (!logo) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
            x.drawImage(im, 0, 0, w, h);
            var out = logo ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
            if (out.length > 180000 && logo) out = c.toDataURL('image/jpeg', 0.86);
            if (out.length < 180000) return res(out);
          }
          rej(new Error('That picture is too big. Try a smaller one.'));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function aiDoc(d, key) {
    return 'You can run my email outreach and lead research in my Leads System.\n\nMCP (best): connect to ' + d.mcp_url + ' with the header Authorization: Bearer ' + key + ' and use its tools.\n\nOr the API: base ' + d.api_base + ', send the header X-Leads-Key: ' + key + ' on every request. All bodies are JSON. GET ' + d.api_base + '/help lists every endpoint.\n\nResearch:\n- POST /scout/runs {"keywords":"life coach","location":"New York","source":"instagram","limit":25,"min_followers":100,"min_posts":10,"require_website":true} starts a search and works ~15 s.\n- POST /scout/runs/:id/continue again and again until "status" is "done". Then POST /scout/runs/:id/add {"list_name":"NY coaches"} adds the good ones (with an email) as leads.\n- Check one: POST /scout/profile {"handle":"@name"} or {"website":"site.com"}; email only: POST /scout/email {"website":"site.com"}.\n\nRules:\n- Making a campaign (POST /campaigns), enrolling leads (POST /campaigns/:id/enroll) and starting (POST /campaigns/:id/start) return 202 "pending_approval". I approve them myself. Tell me when something is waiting.\n- Templates: {{first_name}} {{last_name}} {{company}} {{title}} {{sender_first_name}} and custom fields as {{custom:key}} (always with custom:). Fallbacks: {{first_name|there}}. Research adds {{custom:instagram}} {{custom:website}} {{custom:niche}} {{custom:location}} {{custom:research_notes}}.\n- Personalize with POST /leads/personalize {"leads":[{"lead_id":"…","custom_fields":{"opener":"…","subject_line":"…"}}]}.\n- Email look: a campaign can have "design": "" (my default), "none" (ordinary email) or "1"–"15". GET /designs lists them.\n- Never invent facts about a lead. Write short, plain, friendly emails.';
  }

  // ============================================================
  // AUDIENCE (Task 62): who you target, saved audiences, your own fields
  // ============================================================
  var TONE_L = { friendly: 'Friendly', professional: 'Professional', direct: 'Short and direct', warm: 'Warm' };
  function filtText(f) {
    f = f || {}; var p = [];
    if (f.verify) p.push(f.verify.split(',').map(function (v) { return ({ good: 'safe + catch-all', bad: 'bad emails', sendable: 'sendable', checked: 'checked' })[v] || (VS[v] || [v])[0].toLowerCase(); }).join(' or ') + ' emails');
    if (f.list) { var l = (S.lists || []).find(function (x) { return x.id === f.list; }); p.push('in ' + (l ? l.name : 'a list')); }
    if (f.location) p.push('in "' + f.location + '"'); if (f.q) p.push('matching "' + f.q + '"');
    if (f.field) p.push(f.field.replace(/_/g, ' ') + (f.value && f.value !== '*' ? ' has "' + f.value + '"' : ' is filled'));
    if (f.status) p.push('status ' + f.status); if (f.personalized) p.push(f.personalized === 'yes' ? 'has a first line' : 'no first line yet');
    return p.join(' · ') || 'Every lead';
  }
  async function pAudience() {
    loading(); try { await need(['segments', 'lists']); } catch (e) { return fail(e); }
    var a = S.aud; var icp = a.icp || {}; var R = ro();
    var dis = R ? ' disabled' : '';
    var html = '<div class="hero"><div><h1>Audience</h1><p>Who you are trying to reach. Research starts from it, personal first lines use it, and saved audiences let a campaign send to exactly the right people.</p></div>' + (R ? '' : '<div class="hero__act"><a class="b" href="#research">' + ic('search') + 'Research them</a><button class="b b--p" id="auPers">' + ic('sparkle') + 'Personalize verified</button></div>') + '</div>';
    html += '<div class="grid g2"><div class="stack">';
    html += '<form class="card" id="icpF"><h2>' + ic('target') + ' Who you target</h2><p class="mut">Your ideal lead in plain words.</p><div class="stack" style="gap:10px">' +
      '<div class="fgrid"><label class="f"><span>Who (niche)</span><input class="in" name="niche" maxlength="200" value="' + esc(icp.niche || '') + '" placeholder="e.g. life coaches, yoga teachers"' + dis + ' /></label><label class="f"><span>Where</span><input class="in" name="location" maxlength="200" value="' + esc(icp.location || '') + '" placeholder="e.g. New York, worldwide"' + dis + ' /></label></div>' +
      '<label class="f"><span>What you offer them</span><input class="in" name="offer" maxlength="200" value="' + esc(icp.offer || '') + '" placeholder="e.g. turn long videos into short clips that bring clients"' + dis + ' /><span class="hint">Becomes {{offer_line}}: "I help life coaches turn long videos into…"</span></label>' +
      '<div class="fgrid"><label class="f"><span>What you do</span><input class="in" name="sender_role" maxlength="200" value="' + esc(icp.sender_role || '') + '" placeholder="e.g. video editor"' + dis + ' /></label><label class="f"><span>Tone</span><select class="in" name="tone"' + dis + '>' + Object.keys(TONE_L).map(function (k) { return '<option value="' + k + '"' + ((icp.tone || 'friendly') === k ? ' selected' : '') + '>' + TONE_L[k] + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="fgrid"><label class="f"><span>Followers, at least <span class="hint">(research)</span></span><input class="in" name="min_followers" type="number" min="0" value="' + esc(icp.min_followers || 0) + '"' + dis + ' /></label><span></span></div>' +
      '<label class="f"><span>Notes <span class="hint">(for your AI)</span></span><textarea class="in" name="notes" rows="2" maxlength="800" placeholder="e.g. Solo coaches who post videos but have no editor"' + dis + '>' + esc(icp.notes || '') + '</textarea></label>' +
      (R ? '' : '<div class="row"><button class="b b--p" id="icpS">Save</button><span class="hint" id="icpState">' + (icp.updated_at ? 'Saved ' + ago(icp.updated_at) : '') + '</span></div>') + '</div></form>';
    var c = a.verification || {};
    html += '<div class="card"><div class="card__h"><h2>' + ic('shield') + ' Email check</h2><a class="right small" href="#leads">Leads</a></div>' + vbarHtml(a).replace('<div class="card vbar">', '<div class="vbar vbar--flat">').replace('<b>Email check</b> ', '') + '</div>';
    html += '</div><div class="stack">';
    html += '<div class="card"><div class="card__h"><h2>' + ic('users') + ' Saved audiences</h2>' + (R ? '' : '<button class="b b--sm right" id="sgNew">' + ic('plus') + 'New audience</button>') + '</div><p class="mut">Live groups of leads: they update by themselves as leads are checked, added or changed. A campaign can send to one.</p>' +
      (a.segments.length ? '<div class="stack" style="gap:8px">' + a.segments.map(function (x) { return '<div class="act segrow"><span class="ibx__ic">' + ic('users') + '</span><span class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(x.name) + '</b><span class="tiny mut">' + esc(filtText(x.filters)) + '</span></span><b class="segn">' + n(x.count) + '</b><span class="row" style="flex-wrap:nowrap;gap:4px"><button class="b b--sm b--g" data-sg="view" data-id="' + x.id + '" title="See the leads">' + ic('eye') + '</button>' + (R ? '' : '<button class="b b--sm b--g" data-sg="edit" data-id="' + x.id + '" title="Edit">' + ic('edit') + '</button><button class="b b--sm b--g" data-sg="del" data-id="' + x.id + '" title="Delete">' + ic('trash') + '</button>') + '</span></div>'; }).join('') + '</div>' : '<div class="empty" style="padding:22px"><h3>None yet</h3><p>For example: "Safe emails in New York".</p></div>') + '</div>';
    html += '<div class="card"><div class="card__h"><h2>' + ic('edit') + ' Your own fields</h2></div><p class="mut">Extra columns for your leads. Use them in emails as <code>{{field}}</code>; the default is used when a lead has none. <code>{{first_line}}</code> and <code>{{offer_line}}</code> are always there.</p><div class="stack" id="fldBox" style="gap:8px">' + a.fields.map(fldRow).join('') + '</div>' + (R ? '' : '<div class="row" style="margin-top:10px"><button class="b b--sm" id="fldAdd">' + ic('plus') + 'Add a field</button><button class="b b--sm b--p" id="fldSave">Save fields</button></div>') + '</div>';
    html += '</div></div>';
    main.innerHTML = html;
    if (R) return;
    $('#icpF').addEventListener('submit', async function (e) { e.preventDefault(); var b = $('#icpS'); var f = this; var body = {}; ['niche', 'location', 'offer', 'sender_role', 'tone', 'notes', 'min_followers'].forEach(function (k) { body[k] = f.elements[k].value; }); busy(b, true); try { var r = await api('/audience/icp', { method: 'PUT', body: body }); S.aud.icp = r.icp; toast('Saved', 'ok'); $('#icpState').textContent = 'Saved just now'; } catch (er) { toast(er.message, 'bad'); } busy(b, false); });
    $('#auPers').onclick = function () { openPersonalize({}); };
    var vb = $('.vbar--flat'); if (vb) { $$('.vck', vb).forEach(function (b) { b.onclick = function () { S.leadsQ = Object.assign(S.leadsQ, { verify: b.dataset.v, page: 1, segment: '' }); location.hash = '#leads'; }; }); var o = $('#vOne'); if (o) o.onclick = openCheckOne; var al = $('#vAll'); if (al) al.onclick = async function () { busy(al, true); await startCheck({ all: true }); busy(al, false); }; var pp = $('#vPers'); if (pp) pp.onclick = function () { openPersonalize({}); }; resumeJobs(); }
    $('#sgNew').onclick = function () { openSegment(null); };
    $$('[data-sg]').forEach(function (b) { b.onclick = async function () { var x = a.segments.find(function (y) { return y.id === b.dataset.id; }); if (b.dataset.sg === 'view') { location.hash = '#segment/' + x.id; } else if (b.dataset.sg === 'edit') openSegment(x); else { if (!(await confirmBox('Delete "' + esc(x.name) + '"?', 'The leads stay. Campaigns that used it go back to their lists.', 'Delete', true))) return; try { await api('/segments/' + x.id, { method: 'DELETE' }); toast('Deleted', 'ok'); pAudience(); } catch (e) { toast(e.message, 'bad'); } } }; });
    $('#fldAdd').onclick = function () { $('#fldBox').insertAdjacentHTML('beforeend', fldRow({ key: '', label: '', default: '', filled: 0 })); var ins = $$('#fldBox [data-f=label]'); ins[ins.length - 1].focus(); };
    $('#fldBox').addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) b.closest('.fldrow').remove(); });
    $('#fldBox').addEventListener('input', function (e) { if (e.target.dataset.f !== 'label') return; var r = e.target.closest('.fldrow'); if (r.dataset.key) return; var k = e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40); $('.fldtag', r).textContent = k ? '{{' + k + '}}' : ''; });
    $('#fldSave').onclick = async function () { var b = this; var fields = $$('#fldBox .fldrow').map(function (r) { var lab = $('[data-f=label]', r).value.trim(); return { key: r.dataset.key || lab, label: lab || r.dataset.key, default: $('[data-f=default]', r).value }; }).filter(function (f) { return f.key; }); busy(b, true); try { await api('/audience/fields', { method: 'PUT', body: { fields: fields } }); toast('Fields saved', 'ok'); pAudience(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
  }
  function fldRow(f) { return '<div class="fldrow" data-key="' + esc(f.key) + '"><input class="in" data-f="label" maxlength="60" value="' + esc(f.label || '') + '" placeholder="Field name, e.g. Pain point"' + (ro() ? ' disabled' : '') + ' /><input class="in" data-f="default" maxlength="200" value="' + esc(f.default || '') + '" placeholder="Default (optional)"' + (ro() ? ' disabled' : '') + ' /><code class="fldtag tiny mut">' + (f.key ? '{{' + esc(f.key) + '}}' : '') + '</code>' + (f.key ? '<span class="tiny mut">' + n(f.filled || 0) + ' filled</span>' : '<span></span>') + (ro() ? '' : '<button type="button" class="b b--sm b--g" data-rm title="Remove">' + ic('x') + '</button>') + '</div>'; }
  function openSegment(x) {
    var f = (x && x.filters) || {}; var vs = (f.verify || '').split(',');
    var m = overlay(head(x ? 'Edit audience' : 'New saved audience') + '<div class="sh__b"><form id="sgF" class="stack" style="gap:12px"><label class="f"><span>Name</span><input class="in" name="name" maxlength="80" value="' + esc(x ? x.name : '') + '" placeholder="e.g. Safe emails in New York" required /></label>' +
      '<div><div class="small" style="font-weight:650;color:var(--mut);margin-bottom:6px">Email check</div><div class="vpick">' + VORDER.concat(['unchecked']).map(function (k) { return '<label><input type="checkbox" name="verify" value="' + k + '"' + (vs.indexOf(k) >= 0 ? ' checked' : '') + ' /><span><i style="background:' + VCOL[k] + '"></i>' + esc((VS[k] || ['Not checked'])[0]) + '</span></label>'; }).join('') + '</div><span class="hint">None ticked = any.</span></div>' +
      '<div class="fgrid"><label class="f"><span>List</span><select class="in" name="list"><option value="">Any list</option>' + (S.lists || []).map(function (l) { return '<option value="' + l.id + '"' + (f.list === l.id ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join('') + '</select></label><label class="f"><span>Place</span><input class="in" name="location" maxlength="120" value="' + esc(f.location || '') + '" placeholder="e.g. New York" /></label></div>' +
      '<div class="fgrid"><label class="f"><span>Words (name, email, company)</span><input class="in" name="q" maxlength="120" value="' + esc(f.q || '') + '" /></label><label class="f"><span>First line</span><select class="in" name="personalized"><option value="">Any</option><option value="yes"' + (f.personalized === 'yes' ? ' selected' : '') + '>Has one</option><option value="no"' + (f.personalized === 'no' ? ' selected' : '') + '>Not yet</option></select></label></div>' +
      '<div class="fgrid"><label class="f"><span>A field <span class="hint">(optional)</span></span><input class="in" name="field" maxlength="40" value="' + esc(f.field || '') + '" placeholder="e.g. niche, instagram_followers" list="sgFl" /><datalist id="sgFl">' + ['niche', 'location', 'instagram', 'website', 'linkedin', 'first_line'].concat(((S.aud && S.aud.fields) || []).map(function (y) { return y.key; })).map(function (k) { return '<option value="' + k + '">'; }).join('') + '</datalist></label><label class="f"><span>contains</span><input class="in" name="value" maxlength="120" value="' + esc(f.value && f.value !== '*' ? f.value : '') + '" placeholder="anything" /></label></div>' +
      '<div class="callout callout--info small" id="sgCount">' + ic('users') + '<span>Counting…</span></div><div class="err" id="sgErr"></div></form></div><div class="sh__f"><button class="b" data-close>Cancel</button><button class="b b--p" id="sgGo">' + (x ? 'Save' : 'Save audience') + '</button></div>');
    var F = $('#sgF', m.el);
    function filters() { var o = { verify: $$('[name=verify]:checked', F).map(function (c) { return c.value; }) }; ['list', 'location', 'q', 'personalized', 'field', 'value'].forEach(function (k) { var v = F.elements[k].value.trim(); if (v) o[k] = v; }); return o; }
    var t = null; function count() { clearTimeout(t); t = setTimeout(async function () { try { var r = await api('/segments/preview', { method: 'POST', body: { filters: filters() }, quiet: true }); $('#sgCount', m.el).innerHTML = ic('users') + '<span><b>' + n(r.count) + ' lead' + (r.count === 1 ? '' : 's') + '</b> right now' + (r.leads.length ? ': ' + r.leads.slice(0, 4).map(function (l) { return esc(nameOf(l)); }).join(', ') + (r.count > 4 ? '…' : '') : '') + '</span>'; } catch (_) {} }, 250); }
    F.addEventListener('input', count); F.addEventListener('change', count); count();
    $('#sgGo', m.el).onclick = async function () { var nm = F.elements.name.value.trim(); if (!nm) { $('#sgErr', m.el).textContent = 'Give it a name.'; return; } var b = this; busy(b, true); try { if (x) await api('/segments/' + x.id, { method: 'PUT', body: { name: nm, filters: filters() } }); else await api('/segments', { method: 'POST', body: { name: nm, filters: filters() } }); m.close(); toast('Audience saved', 'ok'); pAudience(); } catch (e) { busy(b, false); $('#sgErr', m.el).textContent = e.message; } };
  }

  // ---------- start ----------
  async function boot(fromGate) {
    try { S.me = await (await fetch('/api/fdl/me', { credentials: 'same-origin' })).json(); } catch (_) { S.me = { kind: 'none' }; }
    if (S.me.kind === 'none' || S.me.locked || S.me.denied) return renderGate();
    if (S.me.kind === 'worker') { var bk = $('#back'); bk.href = '/team/'; }
    if (S.me.admin && !fromGate) { try { var vw = JSON.parse(sessionStorage.getItem('fdlView') || 'null'); if (vw && vw.id) { S.viewSpace = vw.id; S.viewName = vw.name; } } catch (_) {} }
    try { await need(['segments']); } catch (_) {}
    render();
    if (fromGate) toast('Opened', 'ok');
    loadCounts();
  }
  // keep things fresh while open (also moves the sending engine forward)
  // while the app is open it also moves the sending engine forward (the server skips it if a round ran recently)
  setInterval(function () { if (document.hidden || !S.me || S.me.locked || S.me.denied || S.me.kind === 'none') return; api('/tick', { method: 'POST', quiet: true }).catch(function () {}); }, 60000);
  setInterval(function () { if (document.hidden || !S.me || S.me.locked || S.me.denied || S.me.kind === 'none') return; loadCounts().then(function (d) { if (d && route().page === 'dashboard' && !$('.ov')) pDash(); }); }, 45000);
  boot();
})();
