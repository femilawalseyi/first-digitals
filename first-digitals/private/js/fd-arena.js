/* First Digitals Arena (Task 69): agents the owner adds (each with its own key), a meeting room (typed or voice), and the lead tools the agents use */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var EMBED = /[?&]embed=1/.test(location.search); var FROM_LEADS = /[?&]from=leads/.test(location.search);
  var P = {
    meeting: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
    agents: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12v1M15 12v1M9 16h6"/>',
    records: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    results: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    icp: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>', play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>', attach: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
    website: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M22 6l-10 7L2 6"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>', check: '<path d="M20 6L9 17l-5-5"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>', download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3M14 9l2 2"/>',
    hook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', warn: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17v.01"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>', plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0z"/><path d="M12 18v4"/>', cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>', users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'
  };
  Object.assign(P, { clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h2M8 17h2M13 13h3M13 17h3"/>',
    task: '<path d="M9 11l2 2 4-4"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
    hand: '<path d="M4 12h12M12 6l6 6-6 6"/><path d="M20 4v16"/>',
    eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'
  });
  var ic = function (n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || P.info) + '</svg>'; };
  var TABS = [['meeting', 'Meeting'], ['agents', 'Agents'], ['work', 'Work'], ['records', 'Records & ICP'], ['results', 'Results'], ['activity', 'Activity'], ['settings', 'Settings']];
  var HUES = [4, 205, 150, 45, 275, 330, 175, 25, 230, 95, 300, 190];
  var TOOL_NAMES = { records_list: 'read records', records_stats: 'record counts', icp_get: 'read the ICP', icp_set: 'changed the ICP', icp_check: 'ICP check', website_check: 'website check', web_search: 'web search', read_page: 'read a page', leads_submit: 'sent leads to review', report_post: 'posted a report', team_status: 'looked at the team', status_set: 'set its status', task_create: 'gave a task', task_transfer: 'handed over a task', task_update: 'updated a task', task_list: 'read tasks', file_send: 'sent a file', file_list: 'listed files', file_read: 'read a file', file_import: 'added a file to records' };

  var S = { me: null, st: null, aid: '', mid: '', A: null, msgs: [], cursor: 0, thinking: [], waiting: [], now: {}, work: null, tkFilter: 'open', pending: null, rv: { st: 'review', tier: '', q: '', list: [], total: 0, offset: 0 }, rec: null, busyUpload: false, logs: [], lastLog: 0, polling: false };
  var main = $('#main');

  // ---------- helpers ----------
  function toast(t, kind) { var d = document.createElement('div'); d.className = 'toast' + (kind ? ' toast--' + kind : ''); d.textContent = t; $('#toasts').appendChild(d); setTimeout(function () { d.style.transition = 'opacity .3s'; d.style.opacity = '0'; setTimeout(function () { d.remove(); }, 320); }, kind === 'bad' ? 5200 : 3400); }
  function busy(b, on) { if (!b) return; if (on) { b.dataset.h = b.innerHTML; b.disabled = true; b.innerHTML = '<span class="spin"></span>' + (b.classList.contains('b--ic') ? '' : '<span>Working…</span>'); } else { b.disabled = false; if (b.dataset.h) b.innerHTML = b.dataset.h; } }
  function ago(t) { if (!t) return 'never'; var s = Math.max(0, (Date.now() - Date.parse(t)) / 1000); if (s < 50) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function clock(t) { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (x) { return x[0]; }).join('').slice(0, 2).toUpperCase(); }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function api(path, opt) {
    opt = opt || {};
    var r = await fetch(path.charAt(0) === '/' && path.indexOf('/api/') === 0 ? path : '/api/arena' + path, { method: opt.method || 'GET', credentials: 'same-origin', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined });
    var j = null; try { j = await r.json(); } catch (_) {}
    if (r.status === 401 && !opt.quiet) { S.me = { kind: 'none' }; gate(); }
    if (r.status === 423 && !opt.quiet) { S.me = { locked: true }; gate(); }
    if (r.status === 403 && j && j.denied && !opt.quiet) { S.me = { denied: true }; gate(); }
    if (!r.ok) { var e = new Error((j && typeof j.error === 'string' && j.error) || 'Something went wrong. Please try again.'); e.status = r.status; e.data = j; throw e; }
    return j || {};
  }
  function modal(html, onMount, wide) {
    var ov = document.createElement('div'); ov.className = 'ov'; ov.innerHTML = '<div class="modal' + (wide ? ' modal--wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); document.removeEventListener('keydown', key); };
    var key = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    if (onMount) onMount(ov.firstChild, close);
    var f = ov.querySelector('input:not([type=checkbox]):not([type=radio]),textarea,select'); if (f) setTimeout(function () { f.focus(); }, 60);
    return close;
  }
  function confirmBox(title, text, yes, danger) {
    return new Promise(function (res) {
      modal('<h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b ' + (danger ? 'b--d' : 'b--p') + '" id="cfYes">' + esc(yes) + '</button></div>', function (m, close) {
        m.querySelector('#cfYes').onclick = function () { close(); res(true); };
        m.parentNode.addEventListener('click', function (e) { if (e.target === m.parentNode || e.target.closest('[data-close]')) res(false); });
      });
    });
  }
  function copy(text, what) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast((what || 'Copied') + '.', 'ok'); }).catch(function () { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast((what || 'Copied') + '.', 'ok'); } catch (_) { toast('Select the text and copy it.', 'bad'); } t.remove(); }); }
  function tab() { var t = (location.hash || '#meeting').slice(1); return TABS.some(function (x) { return x[0] === t; }) ? t : 'meeting'; }
  function save() { try { localStorage.setItem('fd-arena69', JSON.stringify({ aid: S.aid, mid: S.mid })); } catch (_) {} }
  var A = function () { return S.A; };
  var M = function () { return S.A ? S.A.meetings.filter(function (m) { return m.id === S.mid; })[0] : null; };
  var G = function (id) { return S.A ? S.A.agents.filter(function (g) { return g.id === id; })[0] : null; };
  var avStyle = function (g) { var h = HUES[(g && g.color) || 0]; return 'style="--h:' + h + '"'; };
  function av(g, size) { return '<span class="gav' + (size ? ' gav--' + size : '') + '" ' + avStyle(g) + ' aria-hidden="true">' + esc(initials(g ? g.name : '?')) + '</span>'; }
  function modeChip(g) { if (g.paused) return '<span class="chip c-warn">Paused</span>'; if (g.mode === 'inside') { var p = S.st.providers[g.provider] || {}; return '<span class="chip c-vio nodot">' + ic('bolt') + 'Runs here · ' + esc(p.name || g.provider) + '</span>'; } return '<span class="chip c-blue nodot">' + ic('plug') + 'Connects from outside</span>'; }
  function seen(g) { if (g.mode === 'inside') return esc(g.model || (S.st.providers[g.provider] || {}).model || ''); return g.seen_at ? 'connected ' + ago(g.seen_at) : 'not connected yet'; }
  var passed = function (n) { return (n.pre || 0) + (n.queue || 0) + (n.checked || 0) + (n.kept || 0); };
  var inReview = function (n) { return (n.review || 0) + (n.reserve || 0); };

  // ---------- the code gate (same code and cookie as the Leads System) ----------
  function gate() {
    document.body.classList.add('gated'); S.polling = false;
    var me = S.me || {};
    if (me.kind === 'none') { main.innerHTML = '<div class="gate"><div class="gate__box"><div class="gate__ic">' + ic('lock') + '</div><h1>Please sign in</h1><p>Sign in to the First Digitals admin (or your team app) first.</p><a class="b b--p" href="/admin" target="_top">Go to sign in</a></div></div>'; return; }
    if (me.denied) { main.innerHTML = '<div class="gate"><div class="gate__box"><div class="gate__ic">' + ic('shield') + '</div><h1>No access yet</h1><p>The admin has not switched on the Arena for you. It uses the same switch as the Leads System: ask them to allow you in Leads System → Team.</p></div></div>'; return; }
    main.innerHTML = '<div class="gate"><form class="gate__box" id="gateF" autocomplete="off"><div class="gate__ic">' + ic('lock') + '</div><h1>Arena</h1><p>Type your 6-digit code to open it. It is the same code as the Leads System.</p>' +
      '<div class="pin" id="pin">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<input inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="Digit ' + (i + 1) + '"' + (i === 0 ? ' autocomplete="one-time-code"' : '') + ' />'; }).join('') + '</div>' +
      '<div class="err" id="gateErr" role="alert"></div><button class="b b--p" style="width:100%;margin-top:12px;min-height:46px" id="gateB">Open</button><p class="tiny mut" style="margin-top:16px">4 wrong tries lock it for 15 minutes. It stays open on this device for 12 hours.</p></form></div>';
    var ins = $$('#pin input');
    ins.forEach(function (x, i) {
      x.addEventListener('input', function () { var v = x.value.replace(/\D/g, ''); if (v.length > 1) { v.split('').slice(0, 6 - i).forEach(function (d, k) { if (ins[i + k]) ins[i + k].value = d; }); (ins[Math.min(5, i + v.length)] || x).focus(); } else { x.value = v; if (v && ins[i + 1]) ins[i + 1].focus(); } if (ins.every(function (y) { return y.value; })) $('#gateF').requestSubmit(); });
      x.addEventListener('keydown', function (e) { if (e.key === 'Backspace' && !x.value && ins[i - 1]) { ins[i - 1].focus(); ins[i - 1].value = ''; } });
    });
    setTimeout(function () { ins[0].focus(); }, 50);
    $('#gateF').addEventListener('submit', async function (e) {
      e.preventDefault(); var code = ins.map(function (y) { return y.value; }).join(''); if (code.length !== 6) return;
      var b = $('#gateB'); busy(b, true);
      try { await api('/api/fdl/unlock', { method: 'POST', body: { code: code }, quiet: true }); await boot(); }
      catch (err) { busy(b, false); $('#gateErr').textContent = err.message; ins.forEach(function (y) { y.value = ''; }); ins[0].focus(); var p = $('#pin'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake'); }
    });
  }

  // ---------- rail and bar ----------
  function drawRail() {
    var st = S.st; var list = $('#arenaList'); var a = A();
    list.innerHTML = '<div class="rail__h"><span>Arenas</span><button class="b b--g b--sm b--ic" id="addArena" title="New Arena" aria-label="New Arena">' + ic('plus') + '</button></div>' + st.arenas.map(function (x, i) {
      var on = x.id === S.aid;
      return '<div class="arena' + (on ? ' on' : '') + '"><button class="arena__b" data-arena="' + x.id + '" aria-expanded="' + on + '"><span class="arena__ic">' + (i + 1) + '</span><span class="arena__n">' + esc(x.name) + '</span><span class="cnt" title="Agents">' + (on && a ? a.agents.length : x.agents) + '</span></button>' +
        (on && a ? '<div class="comms">' + a.meetings.map(function (m) { var live = m.id === S.mid && (S.thinking.length || S.waiting.length); return '<button class="comm' + (m.id === S.mid ? ' on' : '') + '" data-meet="' + m.id + '"' + (m.id === S.mid ? ' aria-current="true"' : '') + '>' + ic('meeting') + '<span class="arena__n">' + esc(m.name) + '</span>' + (live ? '<span class="live"></span>' : '<span class="cnt">' + m.members.length + '</span>') + '</button>'; }).join('') + '<button class="comm comm--add" id="addMeet">' + ic('plus') + ' New meeting</button></div>' : '') + '</div>';
    }).join('');
    var me = S.me;
    $('#railFoot').innerHTML = '<span class="me"><span class="av">' + esc(initials(me.name)) + '</span><span style="min-width:0"><b>' + esc(me.name) + '</b><span class="tiny">' + (me.admin ? 'Admin' : 'Allowed worker') + ' · ' + (st.storage === 'database' ? 'saved in the database' : 'saved on this server') + '</span></span></span>';
    var back = $('#back'); back.href = FROM_LEADS ? '/leads-system?embed=1' : me.admin ? '/admin' : '/team/';
  }
  function drawBar() {
    var a = A(); if (!a) { $('#bar').innerHTML = ''; return; }
    var m = M(); var t = tab();
    var title = t === 'meeting' && m ? m.name : a.name;
    var sub = (t === 'meeting' && m ? a.name + ' · ' + m.members.length + ' in the meeting · ' : '') + a.agents.length + ' agent' + (a.agents.length === 1 ? '' : 's') + ' · ' + fmt(a.total) + ' records' + (inReview(a.counts) ? ' · ' + fmt(inReview(a.counts)) + ' to review' : '');
    var live = t === 'meeting' && (S.thinking.length || S.waiting.length);
    $('#bar').innerHTML = '<button class="bar__menu" id="menuB" aria-label="Open the Arenas menu" aria-controls="rail">' + ic('menu') + '</button>' +
      '<div class="bar__t"><h1><span>' + esc(title) + '</span>' + (live ? '<span class="chip c-run">' + (S.thinking.length ? 'Agents working' : 'Waiting for agents') + '</span>' : '') + '</h1><p>' + esc(sub) + '</p></div><div class="bar__act">' +
      (live ? '<button class="b" id="stopB" title="Stop the agents in this meeting">' + ic('stop') + '<span class="lbl">Stop</span></button>' : '') +
      '<button class="b b--p" id="addAgentB">' + ic('plus') + '<span class="lbl">Add agent</span></button></div>';
  }
  function drawTabs() {
    var a = A(); var n = a ? inReview(a.counts) : 0;
    return '<div class="tabs" role="tablist">' + TABS.map(function (t) {
      return '<button class="tab' + (tab() === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (tab() === t[0]) + '" data-tab="' + t[0] + '">' + ic(t[0]) + t[1] + (t[0] === 'results' && n ? '<span class="n">' + (n > 999 ? Math.round(n / 1000) + 'k' : n) + '</span>' : '') + (t[0] === 'agents' && a && !a.agents.length ? '<span class="n">!</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function render() {
    document.body.classList.remove('gated');
    drawRail(); drawBar();
    if (!A()) { main.innerHTML = '<div class="empty">No Arena here yet.</div>'; return; }
    ({ meeting: vMeeting, agents: vAgents, work: vWork, records: vRecords, results: vResults, activity: vActivity, settings: vSettings })[tab()]();
  }

  // =====================================================================
  // MEETING
  // =====================================================================
  function linkify(s) { return s.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'; }); }
  function richText(t) {
    var h = linkify(esc(t));
    var names = (A() ? A().agents.map(function (g) { return g.name; }) : []).concat(['all', 'everyone']).sort(function (a, b) { return b.length - a.length; });
    names.forEach(function (n) { var e = esc('@' + n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); h = h.replace(new RegExp(e + '(?![\\w])', 'gi'), function (m) { return '<b class="at">' + m + '</b>'; }); });
    return h;
  }
  function chars(n) { n = n || 0; return n < 1000 ? fmt(n) + ' characters' : (Math.round(n / 100) / 10) + 'k characters'; }
  function msgHtml(m) {
    if (m.from_kind === 'system') return '<div class="sysmsg">' + esc(m.text) + (m.task ? ' <a href="#work">Open Work</a>' : '') + '<span> · ' + clock(m.at) + '</span></div>';
    var mine = m.from_kind === 'user'; var g = m.agent_id ? G(m.agent_id) : null;
    var who = mine ? (m.from === S.me.name ? 'You' : m.from) : m.from;
    var rep = m.report ? '<button class="repcard" data-report="' + esc(m.report.id) + '">' + ic('doc') + '<span class="grow"><b>' + esc(m.report.title) + '</b><span class="tiny mut">Report · ' + chars(m.report.size) + ' · open</span></span></button>' : '';
    var att = (m.file ? '<a class="fchip" href="/api/arena/files/' + esc(m.file.id) + '/csv" download>' + ic('file') + '<span class="ell">' + esc(m.file.name) + '</span><em>' + fmt(m.file.rows) + ' rows</em></a>' : '') + (m.task ? '<a class="tchip" href="#work">' + ic('task') + '<span class="ell">' + esc(m.task.title) + '</span><em>task</em></a>' : '');
    var tools = (m.tools || []).length ? '<div class="used">' + m.tools.map(function (t) { return '<span>' + ic('tool') + esc(TOOL_NAMES[t] || t) + '</span>'; }).join('') + '</div>' : '';
    return '<div class="msg ' + (mine ? 'msg--me' : 'msg--ai') + '"' + (g ? ' ' + avStyle(g) : '') + '>' + (mine ? '' : av(g || { name: m.from }, 'sm')) + '<div class="msg__b"><span class="msg__who">' + esc(who) + (g ? '<em>' + (g.mode === 'inside' ? 'runs here' : 'outside') + '</em>' : '') + '</span>' +
      (m.voice ? '<audio controls preload="none" src="/api/arena/voice/' + esc(m.voice) + '"></audio>' : '') + (m.report ? '' : '<div class="msg__txt">' + richText(m.text) + '</div>') + rep + att + tools + '<span class="msg__t">' + clock(m.at) + (m.voice ? ' · voice note' : '') + '</span></div></div>';
  }
  function liveHtml() {
    var out = S.msgs.map(msgHtml).join('');
    if (S.pending) out += '<div class="msg msg--me"><div class="msg__b"><span class="msg__who">You</span><div class="msg__txt">' + esc(S.pending) + '</div></div></div>';
    S.thinking.forEach(function (id) { var g = G(id); if (g) out += '<div class="think" ' + avStyle(g) + '>' + av(g, 'sm') + '<span><b>' + esc(g.name) + '</b> ' + (S.now[id] ? '· ' + esc(S.now[id].doing) : 'is working') + '</span><span class="typing"><i></i><i></i><i></i></span></div>'; });
    S.waiting.forEach(function (id) { var g = G(id); if (g) out += '<div class="think think--out" ' + avStyle(g) + '>' + av(g, 'sm') + '<span>Waiting for <b>' + esc(g.name) + '</b> to answer from outside' + (g.seen_at ? ' (last connected ' + ago(g.seen_at) + ')' : ' (it has not connected yet: give it its key)') + '</span></div>'; });
    if (!out) { var m = M(); out = '<div class="empty" style="margin:auto"><span class="agent__ic" style="display:grid">' + ic('meeting') + '</span><b>' + (m && m.members.length ? 'Say what you need' : 'Nobody is in this meeting yet') + '</b>' + (m && m.members.length ? 'Every agent here answers from its own task. Start with @Name to talk to one agent only.' : 'Add agents (you write each one\'s task), then bring them into this meeting.') + '</div>'; }
    return out;
  }
  function membersHtml() {
    var m = M(); var a = A(); if (!m) return '';
    var rows = m.members.map(G).filter(Boolean).map(function (g) {
      var st = S.thinking.indexOf(g.id) >= 0 ? '<span class="chip c-run">Working</span>' : S.waiting.indexOf(g.id) >= 0 ? '<span class="chip c-warn">Waiting</span>' : '';
      return '<div class="mem" ' + avStyle(g) + '>' + av(g) + '<div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(g.name) + '</b><span class="tiny mut ell" style="display:block">' + esc(g.role || (g.mode === 'inside' ? 'Runs here' : 'Connects from outside')) + ' · ' + seen(g) + '</span>' + (S.now[g.id] ? '<span class="tiny mem__now ell">' + esc(S.now[g.id].doing) + '</span>' : '') + '</div>' + st + '<button class="b b--g b--sm b--ic" data-mention="' + esc(g.name) + '" title="Talk to ' + esc(g.name) + ' only" aria-label="Talk to ' + esc(g.name) + ' only">@</button></div>';
    }).join('');
    return '<section class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow">' + ic('users') + ' In this meeting</h2><button class="b b--sm" id="memEdit">' + ic('edit') + 'Change</button></div>' +
      (rows ? '<div class="mems">' + rows + '</div>' : '<p class="small mut" style="margin:0 0 10px">No agents in this meeting.</p>') +
      (a.agents.length ? '' : '<button class="b b--p" style="width:100%;margin-top:6px" data-add-agent>' + ic('plus') + 'Add your first agent</button>') +
      '<label class="sw" style="margin-top:10px"><input type="checkbox" id="talkSw"' + (m.agent_talk ? ' checked' : '') + ' /><i></i>Agents can ask each other (@Name)</label>' +
      '<p class="hint" style="margin-top:2px">Agent-to-agent chats stop after ' + m.max_depth + ' turns for each thing you ask, so they never loop forever.</p></section>';
  }
  function vMeeting() {
    var m = M(); var a = A();
    if (!m) { main.innerHTML = drawTabs() + '<div class="empty">No meeting room yet. <button class="b b--p" id="addMeet2">' + ic('plus') + 'New meeting</button></div>'; return; }
    var mems = m.members.map(G).filter(Boolean);
    var chips = mems.length > 1 ? ['all'].concat(mems.map(function (g) { return g.name; })) : mems.map(function (g) { return g.name; });
    main.innerHTML = drawTabs() + '<div class="grid g-cmd">' +
      '<section class="card chat" aria-label="Meeting"><div class="chat__h"><span class="agent__ic">' + ic('meeting') + '</span><div class="grow" style="min-width:0"><b style="display:block" class="ell">' + esc(m.name) + '</b><span class="tiny mut ell" style="display:block">' + (mems.length ? mems.map(function (g) { return esc(g.name); }).join(', ') : 'No agents yet') + '</span></div><div class="stack3">' + mems.slice(0, 5).map(function (g) { return av(g, 'sm'); }).join('') + '</div></div>' +
      '<div class="chat__list" id="chatList" aria-live="polite">' + liveHtml() + '</div>' +
      (chips.length ? '<div class="sugg" aria-label="Talk to one agent">' + chips.map(function (n) { return '<button type="button" data-mention="' + esc(n) + '">@' + esc(n) + '</button>'; }).join('') + '</div>' : '') +
      '<form class="composer" id="composer"><div id="compIn" class="grow" style="display:flex;gap:8px;align-items:flex-end"><textarea class="ta" id="chatIn" rows="1" placeholder="' + (mems.length ? 'Tell the agents what you need…' : 'Add agents first…') + '" aria-label="Message"></textarea></div>' +
      '<input type="file" id="audioFile" accept="audio/*" hidden /><button type="button" class="b b--g b--ic mic" id="attachB" title="Upload a voice note" aria-label="Upload a voice note">' + ic('attach') + '</button>' +
      '<button type="button" class="b b--ic mic" id="micB" title="Record a voice note" aria-label="Record a voice note">' + ic('mic') + '</button><button class="b b--p b--ic mic" id="sendB" aria-label="Send">' + ic('send') + '</button></form></section>' +
      '<div class="stack" id="meetSide">' + membersHtml() +
      (a.icp_empty ? '<div class="note note--warn">' + ic('warn') + '<div><b>Your ICP is empty.</b> Agents never guess who your ideal client is. Tell them in the meeting, or fill it in under <a href="#records">Records &amp; ICP</a>.</div></div>' : '') +
      '<section class="card"><h2>' + ic('tool') + ' What agents can use</h2><p class="sub">The same tools for every agent, inside or outside, through its own key.</p><div class="toolgrid">' +
      [['records', 'Your records', fmt(a.total) + ' in the pool'], ['icp', 'Your ICP', a.icp_empty ? 'empty' : 'set'], ['filter', 'Free ICP check', 'instant, no AI cost'], ['website', 'Website checks', 'and web search'], ['results', 'Review queue', fmt(inReview(a.counts)) + ' waiting'], ['doc', 'Reports', 'long results']].map(function (x) { return '<div>' + ic(x[0]) + '<b>' + x[1] + '</b><span>' + x[2] + '</span></div>'; }).join('') + '</div></section></div></div>';
    var cl = $('#chatList'); cl.scrollTop = cl.scrollHeight;
    var ta = $('#chatIn');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } });
    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); var t = ta.value.trim(); if (!t || S.pending) return; ta.value = ''; ta.style.height = ''; sendMsg(t); });
    $('#micB').onclick = toggleRec;
    $('#attachB').onclick = function () { $('#audioFile').click(); };
    $('#audioFile').onchange = function () { var f = this.files[0]; this.value = ''; if (f) uploadVoice(f); };
    bindSide();
  }
  function bindSide() {
    var me = $('#memEdit'); if (me) me.onclick = editMembers;
    var sw = $('#talkSw'); if (sw) sw.onchange = async function () { try { var r = await api('/meetings/' + S.mid, { method: 'PUT', body: { agent_talk: sw.checked } }); putM(r.meeting); toast(sw.checked ? 'Agents can ask each other now.' : 'Agents only answer you now.', 'ok'); } catch (e) { sw.checked = !sw.checked; toast(e.message, 'bad'); } };
  }
  function putM(m) { var a = A(); var i = a.meetings.findIndex(function (x) { return x.id === m.id; }); if (i >= 0) a.meetings[i] = m; else a.meetings.push(m); }
  function refreshMeeting() {
    if (tab() !== 'meeting') return;
    var cl = $('#chatList'); if (cl) { var atEnd = cl.scrollHeight - cl.scrollTop - cl.clientHeight < 90; cl.innerHTML = liveHtml(); if (atEnd) cl.scrollTop = cl.scrollHeight; }
    var side = $('#meetSide'); if (side) { var first = side.querySelector('.card'); if (first) { var d = document.createElement('div'); d.innerHTML = membersHtml(); first.replaceWith(d.firstChild); bindSide(); } }
    drawBar(); drawRail();
  }
  async function pollLive() {
    if (!S.mid) return 0;
    var mid = S.mid;
    try {
      var r = await api('/meetings/' + mid + '/live?after=' + S.cursor, { quiet: true });
      if (mid !== S.mid) return 0;
      var news = r.messages.filter(function (x) { return !S.msgs.some(function (y) { return y.seq === x.seq; }); });
      S.msgs = S.msgs.concat(news).slice(-300); S.cursor = r.cursor || S.cursor;
      var nowJ = JSON.stringify(r.now || {}); var changed = news.length || String(r.thinking) !== String(S.thinking) || String(r.waiting) !== String(S.waiting) || nowJ !== JSON.stringify(S.now);
      S.thinking = r.thinking; S.waiting = r.waiting; S.now = r.now || {}; S.working = r.working_tasks || 0;
      if (news.some(function (x) { return x.from_kind === 'agent' && (x.tools || []).some(function (t) { return /leads_submit|icp_|report/.test(t); }); }) || news.some(function (x) { return x.report; })) refreshArena();
      return changed ? 1 : 0;
    } catch (_) { return 0; }
  }
  async function liveLoop() {
    if (S.polling) return; S.polling = true;
    while (S.polling) {
      var fast = S.thinking.length || S.waiting.length || S.pending || S.working || (tab() === 'work' && workBusy());
      await sleep(fast ? 2200 : 5000);
      if (!S.polling) break;
      if (document.hidden || !S.st || S.rec) continue;
      if (tab() === 'meeting') { var ch = await pollLive(); if (ch) refreshMeeting(); }
      else if (tab() === 'work') { if (!$('.ov')) await pollWork(); }
      else if (S.thinking.length || S.working) { await pollLive(); if (tab() === 'agents') $$('[data-now]').forEach(function (el) { var n = S.now[el.dataset.now]; el.textContent = n ? n.doing : ''; el.hidden = !n; }); }
    }
  }
  async function sendMsg(text, voice) {
    S.pending = text; refreshMeeting();
    try {
      var r = await api('/meetings/' + S.mid + '/messages', { method: 'POST', body: { text: text, voice: voice || '' } });
      await pollLive(); S.pending = null; refreshMeeting();
      if (r.note) toast(r.note, 'bad');
      else if (r.asked.length) { await sleep(400); await pollLive(); refreshMeeting(); }
    } catch (e) { S.pending = null; refreshMeeting(); toast(e.message, 'bad'); }
  }
  function editMembers() {
    var m = M(); var a = A();
    if (!a.agents.length) { toast('Add an agent first.', 'bad'); return openAgentForm(); }
    modal('<h2>Who is in "' + esc(m.name) + '"</h2><p>Everyone ticked here answers when you speak in this meeting.</p><label class="l" for="mName">Meeting name</label><input class="in" id="mName" value="' + esc(m.name) + '" /><div class="checks" style="margin-top:14px">' + a.agents.map(function (g) { return '<label class="check"><input type="checkbox" value="' + g.id + '"' + (m.members.indexOf(g.id) >= 0 ? ' checked' : '') + ' />' + av(g, 'sm') + '<span class="grow"><b>' + esc(g.name) + '</b><span class="tiny mut" style="display:block">' + esc(g.role || (g.mode === 'inside' ? 'Runs here' : 'Connects from outside')) + '</span></span></label>'; }).join('') + '</div>' +
      '<div class="modal__act">' + (a.meetings.length > 1 ? '<button class="b b--d" id="mDel" style="margin-right:auto">' + ic('trash') + 'Delete meeting</button>' : '<button class="b b--g" id="mClr" style="margin-right:auto">' + ic('trash') + 'Clear messages</button>') + '<button class="b" data-close>Cancel</button><button class="b b--p" id="mGo">' + ic('check') + 'Save</button></div>', function (box, close) {
      box.querySelector('#mGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/meetings/' + m.id, { method: 'PUT', body: { name: box.querySelector('#mName').value, members: $$('.check input:checked', box).map(function (x) { return x.value; }) } }); putM(r.meeting); close(); await pollLive(); render(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
      var d = box.querySelector('#mDel'); if (d) d.onclick = async function () { close(); if (!(await confirmBox('Delete "' + m.name + '"?', 'Its messages are deleted. Agents, records and results stay.', 'Delete', true))) return; try { await api('/meetings/' + m.id, { method: 'DELETE' }); await loadArena(); S.mid = A().meetings[0].id; resetMeeting(); save(); await pollLive(); render(); } catch (e) { toast(e.message, 'bad'); } };
      var c = box.querySelector('#mClr'); if (c) c.onclick = async function () { close(); if (!(await confirmBox('Clear the messages?', 'Every message in this meeting is deleted. Agents, records and results stay.', 'Clear', true))) return; try { await api('/meetings/' + m.id + '/messages', { method: 'DELETE' }); resetMeeting(); await pollLive(); render(); } catch (e) { toast(e.message, 'bad'); } };
    });
  }
  function openReport(id) {
    api('/reports/' + id).then(function (r) { var x = r.report; modal('<h2>' + esc(x.title) + '</h2><p class="tiny">By ' + esc(x.by) + ' · ' + ago(x.at) + '</p><div class="report">' + linkify(esc(x.body)) + '</div><div class="modal__act"><button class="b" id="rpCopy">' + ic('copy') + 'Copy</button><button class="b b--p" data-close>Close</button></div>', function (m) { m.querySelector('#rpCopy').onclick = function () { copy(x.body, 'Report copied'); }; }, true); }).catch(function (e) { toast(e.message, 'bad'); });
  }

  // ---------- voice notes ----------
  async function toggleRec() {
    if (S.rec) return stopRec(true);
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast('This browser cannot record audio. Upload a voice note instead.', 'bad');
    var stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (_) { return toast('Allow the microphone to record a voice note.', 'bad'); }
    var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].filter(function (m) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0] || '';
    var rec = { stream: stream, chunks: [], text: '', interim: '', t0: Date.now(), mr: new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined) };
    rec.mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.mr.start(500); S.rec = rec;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) { try { var sr = new SR(); sr.continuous = true; sr.interimResults = true; sr.lang = navigator.language || 'en-US'; sr.onresult = function (e) { var fin = '', inter = ''; for (var i = 0; i < e.results.length; i++) { if (e.results[i].isFinal) fin += e.results[i][0].transcript + ' '; else inter += e.results[i][0].transcript; } rec.text = fin.trim(); rec.interim = inter; var lt = $('#liveT'); if (lt) lt.textContent = (rec.text + ' ' + inter).trim() || 'Listening…'; }; sr.onerror = function () {}; sr.onend = function () { if (S.rec === rec && rec.keepSR) try { sr.start(); } catch (_) {} }; rec.keepSR = true; sr.start(); rec.sr = sr; } catch (_) {} }
    try { var ac = new (window.AudioContext || window.webkitAudioContext)(); var an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an); rec.ac = ac; rec.an = an; } catch (_) {}
    $('#compIn').innerHTML = '<div class="recbar"><span class="dot"></span><b id="recT">0:00</b><span class="lvl" id="lvl"></span><span class="live-t" id="liveT">' + (SR ? 'Listening…' : 'Recording…') + '</span><button type="button" class="b b--g b--sm b--ic" id="recX" aria-label="Cancel">' + ic('x') + '</button></div>';
    $('#micB').classList.add('rec'); $('#micB').innerHTML = ic('stop'); $('#micB').setAttribute('aria-label', 'Stop and send');
    $('#recX').onclick = function () { stopRec(false); };
    var bars = []; var lvl = $('#lvl');
    rec.timer = setInterval(function () {
      var s = Math.floor((Date.now() - rec.t0) / 1000); var t = $('#recT'); if (t) t.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (rec.an && lvl) { var d = new Uint8Array(rec.an.frequencyBinCount); rec.an.getByteFrequencyData(d); var v = d.reduce(function (a, b) { return a + b; }, 0) / d.length; bars.push(Math.max(3, Math.min(22, v / 3))); if (bars.length > 40) bars.shift(); lvl.innerHTML = bars.map(function (h) { return '<i style="height:' + h + 'px"></i>'; }).join(''); }
      if (s >= 175) stopRec(true);
    }, 120);
  }
  function stopRec(send) {
    var rec = S.rec; if (!rec) return; S.rec = null; rec.keepSR = false;
    clearInterval(rec.timer); try { rec.sr && rec.sr.stop(); } catch (_) {}
    rec.mr.onstop = async function () {
      rec.stream.getTracks().forEach(function (t) { t.stop(); }); try { rec.ac && rec.ac.close(); } catch (_) {}
      if (tab() === 'meeting') vMeeting();
      if (!send) return;
      var blob = new Blob(rec.chunks, { type: rec.mr.mimeType || 'audio/webm' });
      if (blob.size < 800) return toast('That voice note was too short.', 'bad');
      await sendVoice(blob, (rec.text + ' ' + rec.interim).trim());
    };
    try { rec.mr.stop(); } catch (_) {}
  }
  function b64(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  async function sendVoice(blob, transcript) {
    if (blob.size > 2.8 * 1024 * 1024) return toast('Voice notes can be up to about 3 minutes (2.8 MB).', 'bad');
    S.pending = transcript || '🎙 Writing out your voice note…'; refreshMeeting();
    try {
      var r = await api('/voice', { method: 'POST', body: { audio: await b64(blob), mime: blob.type, transcript: transcript } });
      S.pending = null;
      if (!r.transcript) { refreshMeeting(); return toast(r.note || 'The voice note could not be written out.', 'bad'); }
      await sendMsg(r.transcript, r.id);
    } catch (e) { S.pending = null; refreshMeeting(); toast(e.message, 'bad'); }
  }
  function uploadVoice(f) { if (!/^audio\//.test(f.type) && !/\.(m4a|mp3|wav|ogg|webm|aac|opus)$/i.test(f.name)) return toast('Pick an audio file.', 'bad'); sendVoice(f, ''); }

  // =====================================================================
  // AGENTS (the owner adds every one, writes its task, and gets its key)
  // =====================================================================
  function agentCard(g) {
    var ms = A().meetings.filter(function (m) { return m.members.indexOf(g.id) >= 0; }).map(function (m) { return m.name; });
    return '<article class="gcard' + (g.paused ? ' paused' : '') + '" ' + avStyle(g) + ' data-g="' + g.id + '"><div class="gcard__top">' + av(g, 'lg') + '<div class="grow" style="min-width:0"><h3 class="ell">' + esc(g.name) + '</h3><div class="tiny mut ell">' + esc(g.role || 'No role written') + '</div></div></div>' +
      '<div class="row" style="gap:6px">' + modeChip(g) + (g.mode === 'inside' ? '<span class="chip nodot">' + esc(g.model || (S.st.providers[g.provider] || {}).model || '') + '</span>' : '<span class="chip nodot' + (g.seen_at ? ' c-ok' : '') + '">' + (g.seen_at ? 'Connected ' + ago(g.seen_at) : 'Not connected yet') + '</span>') + '</div>' +
      '<div class="gcard__now tiny" data-now="' + g.id + '"' + (S.now[g.id] ? '' : ' hidden') + '>' + (S.now[g.id] ? esc(S.now[g.id].doing) : '') + '</div>' +
      '<div class="gcard__task">' + (g.task ? esc(g.task) : '<span class="mut">No task yet. Edit the agent and write what it should do.</span>') + '</div>' +
      '<div class="tiny mut">' + (ms.length ? 'In: ' + esc(ms.join(', ')) : 'Not in any meeting') + ' · ' + fmt(g.msgs) + ' message' + (g.msgs === 1 ? '' : 's') + ' · key fda_…' + esc(g.key_last4) + '</div>' +
      '<div class="gcard__act"><button class="b b--sm" data-g-edit="' + g.id + '">' + ic('edit') + 'Edit</button><button class="b b--sm" data-g-connect="' + g.id + '">' + ic('plug') + 'Connect</button><button class="b b--sm b--g" data-g-pause="' + g.id + '">' + ic(g.paused ? 'play' : 'pause') + (g.paused ? 'Resume' : 'Pause') + '</button><button class="b b--sm b--g b--ic" data-g-del="' + g.id + '" title="Remove ' + esc(g.name) + '" aria-label="Remove ' + esc(g.name) + '">' + ic('trash') + '</button></div></article>';
  }
  function vAgents() {
    var a = A();
    main.innerHTML = drawTabs() + (a.agents.length ? '<div class="row gintro" style="margin-bottom:14px"><p class="small mut grow" style="margin:0">Every agent has its own key and its own task, written by you. Outside agents (ChatGPT, Claude, OpenClaw, n8n, scripts, other AI systems) connect with their key. "Runs here" agents think on your saved AI key and can talk to each other and to outside agents in a meeting.</p><button class="b b--p" data-add-agent>' + ic('plus') + 'Add agent</button></div><div class="ggrid">' + a.agents.map(agentCard).join('') + '</div>' :
      '<div class="hero"><span class="agent__ic" style="display:grid">' + ic('agents') + '</span><h2>No agents yet</h2><p>Nothing is preset. You add each agent, write its task in your own words, and choose how it thinks:</p><div class="hero__two"><div>' + ic('plug') + '<b>Connect from outside</b><span>You get a key for this agent. Give it to ChatGPT, Claude, OpenClaw, n8n, a script or any other AI, and it joins your meetings.</span></div><div>' + ic('bolt') + '<b>Run here</b><span>The Arena runs it on your own OpenAI, Claude, Gemini or Groq key. You can make as many as you like, and they talk to each other.</span></div></div><button class="b b--p" data-add-agent style="min-height:48px;padding:0 22px">' + ic('plus') + 'Add your first agent</button></div>');
  }
  function providerOpts(sel) { var p = S.st.providers; return Object.keys(p).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(p[k].name) + (p[k].saved ? '' : ' (no key saved yet)') + '</option>'; }).join(''); }
  function modelOpts(prov, sel) { var p = S.st.providers[prov] || { models: [] }; var list = p.models.slice(); if (p.model && list.indexOf(p.model) < 0) list.unshift(p.model); if (sel && list.indexOf(sel) < 0) list.push(sel); return list.map(function (m) { return '<option' + (m === (sel || p.model) ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '<option value="__other">Other model…</option>'; }
  function openAgentForm(g) {
    var a = A(); var isNew = !g; g = g || { name: '', role: '', task: '', mode: 'outside', provider: Object.keys(S.st.providers).filter(function (k) { return S.st.providers[k].saved; })[0] || 'openai', model: '', perms: { icp: true, review: true, web: true } };
    var inMeet = function (m) { return isNew ? true : m.members.indexOf(g.id) >= 0; };
    modal('<h2>' + (isNew ? 'Add an agent' : 'Edit ' + esc(g.name)) + '</h2><p>' + (isNew ? 'You decide what it does. It gets its own key when you save.' : 'Changes apply from its next answer.') + '</p>' +
      '<div class="fgrid"><div><label class="l" for="gN">Name</label><input class="in" id="gN" maxlength="40" value="' + esc(g.name) + '" placeholder="e.g. Scout" /><p class="hint">In a meeting, @' + '<span id="gNat">' + esc(g.name || 'Name') + '</span> talks to this agent only.</p></div><div><label class="l" for="gR">Role (optional)</label><input class="in" id="gR" maxlength="60" value="' + esc(g.role) + '" placeholder="e.g. LinkedIn researcher" /></div>' +
      '<div class="full"><label class="l" for="gT">Its task, in your words</label><textarea class="ta" id="gT" rows="6" maxlength="6000" placeholder="What should this agent do? For example: find coaches in my records who fit my ICP, check their websites, and put the best 50 in my review queue with a one-line reason each.">' + esc(g.task) + '</textarea></div></div>' +
      '<label class="l" style="margin-top:16px">How it thinks</label><div class="seg2" role="radiogroup"><label class="opt"><input type="radio" name="gM" value="outside"' + (g.mode !== 'inside' ? ' checked' : '') + ' /><span>' + ic('plug') + '<b>Connect from outside</b><small>ChatGPT, Claude, OpenClaw, n8n, a script or any AI connects with this agent\'s key.</small></span></label><label class="opt"><input type="radio" name="gM" value="inside"' + (g.mode === 'inside' ? ' checked' : '') + ' /><span>' + ic('bolt') + '<b>Run here</b><small>The Arena runs it on your saved AI key. It answers in meetings by itself.</small></span></label></div>' +
      '<div id="gIn" class="fgrid" style="margin-top:12px"' + (g.mode === 'inside' ? '' : ' hidden') + '><div><label class="l" for="gP">AI provider</label><select class="sel" id="gP">' + providerOpts(g.provider) + '</select></div><div><label class="l" for="gMo">Model</label><select class="sel" id="gMo">' + modelOpts(g.provider, g.model) + '</select><input class="in" id="gMo2" placeholder="Exact model name" style="margin-top:8px" hidden /></div><div class="full" id="gNoKey" hidden><div class="note note--warn">' + ic('warn') + '<div>No key is saved for this provider yet. ' + (S.me.admin ? 'Add it in <a href="#settings" data-close>Settings</a> first.' : 'Ask the admin to add it in Settings.') + '</div></div></div></div>' +
      (a.meetings.length ? '<label class="l" style="margin-top:16px">Meetings it joins</label><div class="checks checks--row">' + a.meetings.map(function (m) { return '<label class="check"><input type="checkbox" value="' + m.id + '"' + (inMeet(m) ? ' checked' : '') + ' /><span>' + esc(m.name) + '</span></label>'; }).join('') + '</div>' : '') +
      '<details class="perm"' + (isNew ? '' : ' open') + '><summary>What it may do</summary><div class="stack" style="gap:2px;margin-top:6px">' + [['review', 'Put leads in my review queue'], ['icp', 'Change my ICP (only with what I said)'], ['web', 'Open websites and search the web']].map(function (x) { return '<label class="sw"><input type="checkbox" data-perm="' + x[0] + '"' + (g.perms[x[0]] !== false ? ' checked' : '') + ' /><i></i>' + x[1] + '</label>'; }).join('') + '<p class="hint">It can always read your records and the ICP, talk in its meetings and post reports. It can never approve leads, email anyone, or see your keys.</p></div></details>' +
      '<div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="gGo">' + ic('check') + (isNew ? 'Add agent' : 'Save') + '</button></div>', function (box, close) {
      var mode = function () { return (box.querySelector('[name=gM]:checked') || {}).value; };
      var sync = function () {
        var inside = mode() === 'inside'; box.querySelector('#gIn').hidden = !inside;
        var p = box.querySelector('#gP').value; box.querySelector('#gNoKey').hidden = !(inside && !(S.st.providers[p] || {}).saved);
        box.querySelector('#gMo2').hidden = box.querySelector('#gMo').value !== '__other';
      };
      $$('[name=gM]', box).forEach(function (r) { r.onchange = sync; });
      box.querySelector('#gP').onchange = function () { box.querySelector('#gMo').innerHTML = modelOpts(this.value, ''); sync(); };
      box.querySelector('#gMo').onchange = sync;
      box.querySelector('#gN').oninput = function () { box.querySelector('#gNat').textContent = this.value.trim() || 'Name'; };
      sync();
      box.querySelector('#gGo').onclick = async function () {
        var b = this; var perms = {}; $$('[data-perm]', box).forEach(function (x) { perms[x.dataset.perm] = x.checked; });
        var model = box.querySelector('#gMo').value === '__other' ? box.querySelector('#gMo2').value.trim() : box.querySelector('#gMo').value;
        var body = { name: box.querySelector('#gN').value.trim(), role: box.querySelector('#gR').value.trim(), task: box.querySelector('#gT').value, mode: mode(), perms: perms };
        if (body.mode === 'inside') { body.provider = box.querySelector('#gP').value; body.model = model; }
        var meets = $$('.checks input', box).map(function (x) { return { id: x.value, on: x.checked }; });
        if (isNew) body.meetings = meets.filter(function (x) { return x.on; }).map(function (x) { return x.id; });
        busy(b, true);
        try {
          var r = isNew ? await api('/a/' + S.aid + '/agents', { method: 'POST', body: body }) : await api('/agents/' + g.id, { method: 'PUT', body: body });
          if (!isNew) { for (var i = 0; i < meets.length; i++) { var m = a.meetings.filter(function (x) { return x.id === meets[i].id; })[0]; var has = m.members.indexOf(g.id) >= 0; if (has !== meets[i].on) { await api('/meetings/' + m.id, { method: 'PUT', body: { members: meets[i].on ? m.members.concat([g.id]) : m.members.filter(function (x) { return x !== g.id; }) } }); } } }
          close(); await loadArena(); if (isNew && tab() !== 'meeting' && tab() !== 'agents') location.hash = '#agents'; render();
          if (isNew) { toast(r.agent.name + ' was added.', 'ok'); showConnect(r.agent, r.key, true); } else toast('Saved.', 'ok');
        } catch (e) { busy(b, false); toast(e.message, 'bad'); }
      };
    }, true);
  }

  // =====================================================================
  // WORK (T70): what every agent is doing, tasks they give and hand over, CSV files they send each other
  // =====================================================================
  var ST_LABEL = { open: ['Queued', 'c-run'], working: ['Working', 'c-run'], waiting: ['Paused', 'c-warn'], blocked: ['Blocked', 'c-bad'], done: ['Done', 'c-ok'], cancelled: ['Cancelled', 'nodot'] };
  function stChip(s) { var x = ST_LABEL[s] || [s, 'nodot']; return '<span class="chip ' + x[1] + '">' + esc(x[0]) + '</span>'; }
  async function loadWork(quiet) { try { var r = await api('/a/' + S.aid + '/work', { quiet: !!quiet }); S.work = r; S.workAt = Date.now(); return r; } catch (e) { if (!quiet) throw e; return null; } }
  function workBusy() { var w = S.work; return !!(w && (w.team.some(function (x) { return x.busy; }) || w.tasks.some(function (t) { return t.status === 'open' || t.status === 'working'; }))); }
  function teamHtml() {
    var w = S.work; if (!w || !w.team.length) return '<p class="small mut" style="margin:0">No agents yet.</p>';
    return '<div class="team">' + w.team.map(function (x) {
      var g = G(x.id) || { name: x.name, color: 0 };
      var dot = x.paused ? 'c-warn' : x.busy ? 'c-run' : x.online ? 'c-ok' : 'nodot';
      var lbl = x.paused ? 'Paused' : x.busy ? 'Working' : x.mode === 'outside' ? (x.online ? 'Connected' : 'Offline') : 'Ready';
      return '<div class="tm" ' + avStyle(g) + ' data-peek="' + x.id + '">' + av(g) + '<div class="grow" style="min-width:0"><div class="row" style="gap:6px;flex-wrap:nowrap"><b class="ell">' + esc(x.name) + '</b><span class="chip ' + dot + '">' + lbl + '</span></div>' +
        '<div class="tm__now' + (x.busy ? ' on' : '') + '">' + esc(x.doing) + (x.doing_at ? ' <span class="mut">· ' + ago(x.doing_at) + '</span>' : '') + '</div>' +
        '<div class="tiny mut ell">' + (x.tasks.length ? x.tasks.length + ' open task' + (x.tasks.length === 1 ? '' : 's') + ': ' + esc(x.tasks.map(function (t) { return t.title; }).join(', ')) : 'No open tasks') + (x.done_tasks ? ' · ' + x.done_tasks + ' done' : '') + '</div>' +
        (x.last_tools.length ? '<div class="used">' + x.last_tools.slice(0, 4).map(function (t) { return '<span' + (t.ok ? '' : ' class="bad"') + ' title="' + esc(ago(t.at)) + '">' + ic('tool') + esc(TOOL_NAMES[t.tool] || t.tool) + '</span>'; }).join('') + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  function fileChip(f, owner) { return '<a class="fchip" href="/api/arena/files/' + esc(f.id) + '/csv" download title="Download ' + esc(f.name) + '">' + ic('file') + '<span class="ell">' + esc(f.name) + '</span><em>' + fmt(f.rows) + ' rows</em></a>'; }
  function taskHtml(t) {
    var live = ['open', 'working', 'waiting', 'blocked'].indexOf(t.status) >= 0; var g = G(t.owner_id);
    return '<article class="tk tk--' + t.status + '" data-task="' + t.id + '"><div class="tk__h">' + (g ? av(g, 'sm') : '') + '<div class="grow" style="min-width:0"><b class="tk__t">' + esc(t.title) + '</b><div class="tiny mut">' + esc(t.owner) + ' holds it · from ' + esc(t.created_by) + ' · ' + ago(t.updated_at) + (t.rounds ? ' · round ' + t.rounds : '') + '</div></div>' + stChip(t.status) + '</div>' +
      (t.detail ? '<div class="tk__d">' + esc(t.detail) + '</div>' : '') + longHtml(t) +
      (t.files.length ? '<div class="fchips">' + t.files.map(fileChip).join('') + '</div>' : '') +
      (t.result ? '<div class="tk__r"><b>Result</b>' + richText(t.result) + '</div>' : '') +
      '<details class="tk__hist"><summary>History (' + t.history.length + ')</summary><ol>' + t.history.map(function (h) { return '<li><span class="mut">' + clock(h.at) + '</span> <b>' + esc(h.who) + '</b> ' + esc(h.what) + (h.note ? ': ' + esc(h.note) : '') + '</li>'; }).join('') + '</ol></details>' +
      '<div class="tk__act">' + (live ? '<button class="b b--sm" data-t-hand="' + t.id + '">' + ic('hand') + 'Hand over</button>' : '') +
      (t.long && (t.status === 'open' || t.status === 'working') ? '<button class="b b--sm" data-t-stop="' + t.id + '">' + ic('pause') + 'Stop</button>' : '') +
      (t.status === 'waiting' || t.status === 'blocked' ? '<button class="b b--sm b--p" data-t-go="' + t.id + '">' + ic('play') + 'Continue</button>' : '') +
      (live ? '<button class="b b--sm b--g" data-t-done="' + t.id + '">' + ic('check') + 'Mark done</button><button class="b b--sm b--g" data-t-cancel="' + t.id + '">' + ic('x') + 'Cancel</button>' : '') +
      '<button class="b b--sm b--g b--ic" data-t-del="' + t.id + '" title="Delete task" aria-label="Delete task">' + ic('trash') + '</button></div></article>';
  }
  function hrs(h) { return h < 1 ? Math.round(h * 60) + ' min' : (h === Math.round(h) ? h : h.toFixed(2).replace(/0+$/, '')) + ' h'; }
  function longHtml(t) {
    var L = t.long; if (!L) return '';
    var used = Math.max(0, Math.min(L.hours * 60, Math.round((Date.now() - Date.parse(L.started_at)) / 60000)));
    var pr = (t.progress && t.progress.count) || 0;
    var pct = L.goal ? Math.min(100, Math.round(pr / L.goal * 100)) : Math.min(100, Math.round(used / (L.hours * 60) * 100));
    return '<div class="tk__long"><div class="row" style="gap:6px"><span class="chip c-run">' + ic('clock') + 'Long job</span><b class="tk__prog">' + fmt(pr) + (L.goal ? ' / ' + fmt(L.goal) : '') + ' ' + esc(L.unit || 'done') + '</b></div>' +
      '<div class="tk__bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' +
      '<div class="tiny mut">' + used + ' of ' + hrs(L.hours) + (L.hours >= 1 ? ' (' + Math.round(L.hours * 60) + ' min)' : '') + ' used · ' + fmt(t.calls || 0) + ' / ' + fmt(L.max_calls) + ' AI calls' + (t.progress && t.progress.note ? ' · ' + esc(t.progress.note) : '') + '</div></div>';
  }
  function fileRow(f) {
    return '<div class="li-row fl"><span class="agent__ic">' + ic('file') + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(f.name) + '</b><div class="tiny mut">' + fmt(f.rows) + ' rows · ' + esc(f.from) + (f.to && (f.to === 'everyone' || f.to.length) ? ' → ' + esc(f.to === 'everyone' ? 'everyone' : f.to.join(', ')) : '') + ' · ' + ago(f.at) + '</div>' + (f.note ? '<div class="tiny ell">' + esc(f.note) + '</div>' : '') + '</div>' +
      '<div class="fl__act"><a class="b b--sm b--ic" href="/api/arena/files/' + esc(f.id) + '/csv" download title="Download" aria-label="Download ' + esc(f.name) + '">' + ic('download') + '</a><button class="b b--sm b--ic" data-f-send="' + f.id + '" title="Send to agents" aria-label="Send ' + esc(f.name) + ' to agents">' + ic('send') + '</button><button class="b b--sm b--ic" data-f-imp="' + f.id + '" title="Add to records" aria-label="Add ' + esc(f.name) + ' to records">' + ic('records') + '</button><button class="b b--sm b--g b--ic" data-f-del="' + f.id + '" title="Delete" aria-label="Delete ' + esc(f.name) + '">' + ic('trash') + '</button></div></div>';
  }
  function workBody() {
    var w = S.work; if (!w) return '<div class="empty"><span class="spin"></span> Loading…</div>';
    var f = S.tkFilter || 'open';
    var list = w.tasks.filter(function (t) { return f === 'all' ? true : f === 'done' ? (t.status === 'done' || t.status === 'cancelled') : (t.status !== 'done' && t.status !== 'cancelled'); });
    var nOpen = w.tasks.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; }).length;
    return '<div class="grid g2 work">' +
      '<section class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow">' + ic('eye') + ' What each agent is doing</h2><span class="tiny mut">live</span></div>' + teamHtml() +
      '<p class="hint" style="margin-top:10px">Agents see this too (team_status), so they know who is busy and what to hand to whom.</p></section>' +
      '<div class="stack">' +
      '<section class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow">' + ic('task') + ' Tasks</h2><button class="b b--p b--sm" id="tkNew">' + ic('plus') + 'New task</button></div>' +
      '<div class="seg" role="tablist" aria-label="Which tasks">' + [['open', 'Open (' + nOpen + ')'], ['done', 'Finished'], ['all', 'All']].map(function (x) { return '<button class="' + (f === x[0] ? 'on' : '') + '" data-tk-f="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (list.length ? '<div class="tks">' + list.map(taskHtml).join('') + '</div>' : '<p class="small mut" style="margin:12px 0 0">' + (f === 'open' ? 'No open tasks. Give an agent a task here, or tell them in the meeting: they give each other tasks and hand them over by themselves.' : 'Nothing here yet.') + '</p>') + '</section>' +
      '<section class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow">' + ic('file') + ' Files</h2><button class="b b--sm" id="flUp">' + ic('upload') + 'Share a CSV</button><input type="file" id="flIn" accept=".csv,text/csv,.tsv,.txt" hidden /></div>' +
      (w.files.length ? '<div class="list">' + w.files.map(fileRow).join('') + '</div>' : '<p class="small mut" style="margin:0">CSV files the agents send each other show here. You can share one with them too.</p>') + '</section>' +
      '</div></div>';
  }
  async function vWork() {
    main.innerHTML = drawTabs() + '<div id="workBox">' + workBody() + '</div>';
    if (!S.work || S.work.aid !== S.aid) { await loadWork(true); if (S.work) S.work.aid = S.aid; if (tab() === 'work') drawWork(); }
  }
  function drawWork() {
    var box = $('#workBox'); if (!box) return;
    var open = $$('details[open]', box).map(function (d) { var t = d.closest('[data-task]'); return t ? t.dataset.task : ''; });
    box.innerHTML = workBody();
    open.forEach(function (id) { var d = box.querySelector('[data-task="' + id + '"] details'); if (d) d.open = true; });
  }
  async function pollWork() { var before = S.work ? JSON.stringify(S.work) : ''; var r = await loadWork(true); if (r) { r.aid = S.aid; if (JSON.stringify(r) !== before) drawWork(); } }
  function agentOpts(sel, none) { return (none ? '<option value="">' + esc(none) + '</option>' : '') + A().agents.map(function (g) { return '<option value="' + esc(g.name) + '"' + (g.name === sel ? ' selected' : '') + '>' + esc(g.name) + (g.paused ? ' (paused)' : '') + '</option>'; }).join(''); }
  function agentChecks(name) { return '<div class="checks">' + A().agents.map(function (g) { return '<label class="check"><input type="checkbox" name="' + name + '" value="' + esc(g.name) + '" />' + av(g, 'sm') + '<span class="grow"><b>' + esc(g.name) + '</b><span class="tiny mut" style="display:block">' + (g.mode === 'inside' ? 'Runs here' : 'Outside') + '</span></span></label>'; }).join('') + '</div>'; }
  function newTaskModal() {
    var a = A(); if (!a.agents.length) return toast('Add an agent first.', 'bad');
    var files = (S.work && S.work.files) || [];
    modal('<h2>New task</h2><p>The agent starts on it straight away and keeps working in rounds until it is done (an outside agent gets it the next time it checks in). It can hand it to another agent.</p>' +
      '<label class="l" for="tkT">What to do</label><input class="in" id="tkT" maxlength="140" placeholder="e.g. Check the websites of the 20 best coaches" />' +
      '<label class="l" for="tkD" style="margin-top:12px">Details (optional)</label><textarea class="in ta" id="tkD" rows="3" placeholder="What exactly, and what to give back"></textarea>' +
      '<label class="l" for="tkA" style="margin-top:12px">Who does it</label><select class="in" id="tkA">' + agentOpts('', 'Pick an agent') + '</select>' +
      '<label class="check tk__lopt" style="margin-top:12px"><input type="checkbox" id="tkL" /><span class="grow"><b>Long job</b><span class="tiny mut" style="display:block">Keeps going for hours, even with the Arena closed (e.g. finding lots of leads). Best with an agent that runs inside the Arena.</span></span></label>' +
      '<div id="tkLx" class="tk__lx" hidden><div class="g2 grid"><div><label class="l" for="tkH">Run for up to</label><select class="in" id="tkH">' + [[0.5, '30 minutes'], [1, '1 hour'], [2, '2 hours'], [4, '4 hours'], [8, '8 hours'], [12, '12 hours'], [24, '24 hours']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === 2 ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="l" for="tkC">Most AI calls (spending cap)</label><select class="in" id="tkC">' + [100, 300, 500, 1000, 2000, 5000].map(function (x) { return '<option value="' + x + '"' + (x === 300 ? ' selected' : '') + '>' + fmt(x) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="l" for="tkG">Goal (optional)</label><input class="in" id="tkG" type="number" min="1" inputmode="numeric" placeholder="e.g. 1000" /></div>' +
      '<div><label class="l" for="tkU">Counting</label><input class="in" id="tkU" maxlength="30" value="leads" /></div></div>' +
      '<p class="hint" style="margin:8px 0 0">It stops at the goal, the time limit or the cap, whichever comes first, and you can press Stop at any time. The calls are spread over the time. A free Gemini key allows about 500 calls a day.</p></div>' +
      (files.length ? '<label class="l" style="margin-top:12px">Attach files (optional)</label><div class="checks">' + files.slice(0, 12).map(function (f) { return '<label class="check"><input type="checkbox" name="tkF" value="' + f.id + '" />' + ic('file') + '<span class="grow ell"><b>' + esc(f.name) + '</b> <span class="tiny mut">' + fmt(f.rows) + ' rows</span></span></label>'; }).join('') + '</div>' : '') +
      '<div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="tkGo">' + ic('check') + 'Give the task</button></div>', function (m, close) {
      m.querySelector('#tkL').onchange = function () { m.querySelector('#tkLx').hidden = !this.checked; };
      m.querySelector('#tkGo').onclick = async function () {
        var b = this; busy(b, true);
        var body = { title: m.querySelector('#tkT').value, detail: m.querySelector('#tkD').value, assign_to: m.querySelector('#tkA').value, meeting_id: S.mid, file_ids: $$('[name=tkF]:checked', m).map(function (x) { return x.value; }) };
        if (m.querySelector('#tkL').checked) { body.long_hours = +m.querySelector('#tkH').value; body.max_calls = +m.querySelector('#tkC').value; body.goal = m.querySelector('#tkG').value; body.goal_unit = m.querySelector('#tkU').value; }
        try { await api('/a/' + S.aid + '/tasks', { method: 'POST', body: body }); close(); S.tkFilter = 'open'; await loadWork(); drawWork(); toast('Task given.', 'ok'); }
        catch (er) { busy(b, false); toast(er.message, 'bad'); }
      };
    });
  }
  function handModal(t) {
    modal('<h2>Hand over "' + esc(t.title) + '"</h2><p>' + esc(t.owner) + ' holds it now. The new agent gets the history, the files and your note, and starts straight away.</p><label class="l" for="hoA">Give it to</label><select class="in" id="hoA">' + agentOpts('', 'Pick an agent') + '</select><label class="l" for="hoN" style="margin-top:12px">Note (optional)</label><textarea class="in ta" id="hoN" rows="2" placeholder="What is done, what is left"></textarea>' +
      '<div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="hoGo">' + ic('hand') + 'Hand over</button></div>', function (m, close) {
      m.querySelector('#hoGo').onclick = async function () { var b = this; busy(b, true); try { await api('/tasks/' + t.id + '/transfer', { method: 'POST', body: { to: m.querySelector('#hoA').value, note: m.querySelector('#hoN').value } }); close(); await loadWork(); drawWork(); toast('Handed over.', 'ok'); } catch (er) { busy(b, false); toast(er.message, 'bad'); } };
    });
  }
  function sendFileModal(f, csv) {
    var a = A();
    modal('<h2>' + (csv ? 'Share a CSV' : 'Send ' + esc(f.name)) + '</h2><p>' + (csv ? esc(f.name) + ' · ' + fmt(f.rows) + ' rows. ' : '') + 'The agents you tick are told in the meeting and can read it with their tools.' + (csv ? ' Tick nobody to just keep it here.' : '') + '</p>' +
      (csv ? '<label class="l" for="sfN">File name</label><input class="in" id="sfN" value="' + esc(f.name) + '" />' : '') +
      (a.agents.length ? '<label class="l" style="margin-top:12px">Send to</label>' + agentChecks('sfTo') : '') +
      '<label class="l" for="sfNote" style="margin-top:12px">Note (optional)</label><textarea class="in ta" id="sfNote" rows="2" placeholder="What it is and what to do with it"></textarea>' +
      '<div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="sfGo">' + ic('send') + (csv ? 'Share' : 'Send') + '</button></div>', function (m, close) {
      m.querySelector('#sfGo').onclick = async function () {
        var b = this; busy(b, true); var to = $$('[name=sfTo]:checked', m).map(function (x) { return x.value; }); var note = m.querySelector('#sfNote').value;
        try {
          if (csv) await api('/a/' + S.aid + '/files', { method: 'POST', body: { name: m.querySelector('#sfN').value, csv: csv, to: to, note: note, meeting_id: S.mid } });
          else await api('/files/' + f.id + '/send', { method: 'POST', body: { to: to, note: note } });
          close(); await loadWork(); drawWork(); toast(to.length ? 'Sent.' : 'Saved.', 'ok');
        } catch (er) { busy(b, false); toast(er.message, 'bad'); }
      };
    });
  }
  function pickCsv(file) {
    if (!file) return; if (file.size > 4 * 1024 * 1024) return toast('That file is bigger than 4 MB. Split it, or add it in Records & ICP (up to 250,000 rows).', 'bad');
    var r = new FileReader(); r.onload = function () { var text = String(r.result || ''); var rows = Math.max(0, text.split(/\r?\n/).filter(function (l) { return l.trim(); }).length - 1); sendFileModal({ name: file.name.replace(/\.(tsv|txt)$/i, '.csv'), rows: rows }, text); }; r.readAsText(file);
  }
  async function taskAct(id, body, msg) { try { await api('/tasks/' + id, { method: 'PUT', body: body }); await loadWork(); drawWork(); if (msg) toast(msg, 'ok'); } catch (er) { toast(er.message, 'bad'); } }
  var T_OF = function (id) { return S.work ? S.work.tasks.filter(function (t) { return t.id === id; })[0] : null; };
  var F_OF = function (id) { return S.work ? S.work.files.filter(function (f) { return f.id === id; })[0] : null; };
  document.addEventListener('click', async function (e) {
    if (e.target.closest('#tkNew')) return newTaskModal();
    if (e.target.closest('#flUp')) { var fi = $('#flIn'); fi.onchange = function () { var f = this.files[0]; this.value = ''; pickCsv(f); }; fi.click(); return; }
    var tf = e.target.closest('[data-tk-f]'); if (tf) { S.tkFilter = tf.dataset.tkF; drawWork(); return; }
    var th = e.target.closest('[data-t-hand]'); if (th) { var t = T_OF(th.dataset.tHand); if (t) handModal(t); return; }
    var tg = e.target.closest('[data-t-go]'); if (tg) return taskAct(tg.dataset.tGo, { status: 'open' }, 'It carries on.');
    var tsp = e.target.closest('[data-t-stop]'); if (tsp) return taskAct(tsp.dataset.tStop, { status: 'waiting', note: 'stopped by ' + S.me.name }, 'Stopped. Press Continue to carry on.');
    var td = e.target.closest('[data-t-done]'); if (td) return taskAct(td.dataset.tDone, { status: 'done', note: 'marked done by ' + S.me.name }, 'Marked done.');
    var tc = e.target.closest('[data-t-cancel]'); if (tc) { if (!(await confirmBox('Cancel this task?', 'The agent stops working on it.', 'Cancel task', true))) return; return taskAct(tc.dataset.tCancel, { status: 'cancelled' }, 'Cancelled.'); }
    var tx = e.target.closest('[data-t-del]'); if (tx) { if (!(await confirmBox('Delete this task?', 'It is removed with its history. Messages in the meeting stay.', 'Delete', true))) return; try { await api('/tasks/' + tx.dataset.tDel, { method: 'DELETE' }); await loadWork(); drawWork(); } catch (er) { toast(er.message, 'bad'); } return; }
    var fs = e.target.closest('[data-f-send]'); if (fs) { var f = F_OF(fs.dataset.fSend); if (f) sendFileModal(f); return; }
    var fm = e.target.closest('[data-f-imp]'); if (fm) { var f2 = F_OF(fm.dataset.fImp); if (!f2 || !(await confirmBox('Add ' + f2.name + ' to the records?', 'Its ' + fmt(f2.rows) + ' rows join the record pool of this Arena. Duplicates are merged.', 'Add'))) return; try { var r = await api('/files/' + f2.id + '/import', { method: 'POST' }); toast(fmt(r.added) + ' new records added (' + fmt(r.merged) + ' merged).', 'ok'); refreshArena(); } catch (er) { toast(er.message, 'bad'); } return; }
    var fd = e.target.closest('[data-f-del]'); if (fd) { if (!(await confirmBox('Delete this file?', 'Agents can no longer read it.', 'Delete', true))) return; try { await api('/files/' + fd.dataset.fDel, { method: 'DELETE' }); await loadWork(); drawWork(); } catch (er) { toast(er.message, 'bad'); } return; }
    var pk = e.target.closest('[data-peek]'); if (pk && !e.target.closest('a,button')) { var x = S.work && S.work.team.filter(function (y) { return y.id === pk.dataset.peek; })[0]; if (x) peekModal(x); return; }
  });
  function peekModal(x) {
    var g = G(x.id) || { name: x.name };
    var mine = (S.work.tasks || []).filter(function (t) { return t.owner_id === x.id || t.created_by_id === x.id; });
    modal('<div class="row" style="gap:12px;margin-bottom:6px">' + av(g, 'lg') + '<div class="grow" style="min-width:0"><h2 style="margin:0">' + esc(x.name) + '</h2><div class="tiny mut">' + esc(x.role || (x.mode === 'inside' ? 'Runs here' : 'Connects from outside')) + (x.meetings.length ? ' · in ' + esc(x.meetings.join(', ')) : '') + '</div></div></div>' +
      '<div class="note" style="margin:12px 0">' + ic('eye') + '<div><b>Now:</b> ' + esc(x.doing) + (x.doing_at ? ' <span class="mut">(' + ago(x.doing_at) + ')</span>' : '') + (x.queue ? '<br>' + x.queue + ' step' + (x.queue === 1 ? '' : 's') + ' queued' : '') + (x.waiting_replies ? '<br>' + x.waiting_replies + ' message' + (x.waiting_replies === 1 ? '' : 's') + ' waiting for its reply' : '') + '</div></div>' +
      '<h3 class="small" style="margin:14px 0 6px">Tasks (' + mine.length + ')</h3>' + (mine.length ? '<div class="tks">' + mine.slice(0, 8).map(function (t) { return '<div class="li-row"><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(t.title) + '</b><span class="tiny mut">' + (t.owner_id === x.id ? 'holds it, from ' + esc(t.created_by) : 'gave it to ' + esc(t.owner)) + ' · ' + ago(t.updated_at) + '</span></div>' + stChip(t.status) + '</div>'; }).join('') + '</div>' : '<p class="small mut">None.</p>') +
      '<h3 class="small" style="margin:14px 0 6px">Last tools it used</h3>' + (x.last_tools.length ? '<div class="used">' + x.last_tools.map(function (t) { return '<span' + (t.ok ? '' : ' class="bad"') + '>' + ic('tool') + esc(TOOL_NAMES[t.tool] || t.tool) + ' · ' + ago(t.at) + '</span>'; }).join('') + '</div>' : '<p class="small mut">None yet.</p>') +
      '<div class="modal__act"><button class="b" data-close>Close</button></div>');
  }

  // ---------- connect instructions (per agent, with its key) ----------
  function guides(g, key) {
    var base = location.origin; var K = key || 'fda_YOUR_KEY_HERE'; var api = base + '/api/arena/agent';
    var slug = g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent';
    var prompt = 'You are "' + g.name + '", an AI agent in my First Digitals Arena.' + (g.role ? ' Your role: ' + g.role + '.' : '') + '\nYour task (from me, the owner):\n' + (g.task || '(ask me in the meeting)') + '\n\nConnect with your own key. Send this header on every call:\n  Authorization: Bearer ' + K + '\nAPI: ' + api + '\nFull schema (OpenAPI): ' + base + '/api/arena/openapi.json\n\nWork loop:\n1. GET ' + api + '/me  (who you are, your task, your meetings)\n2. GET ' + api + '/meeting?after=0&wait=20  ("pending" = messages that ask YOU to reply)\n3. Do the work with the tools, then reply:\n   POST ' + api + '/meeting  {"text": "...", "reply_to": "<msg_id>"}\n   Write @Name in your text to ask another agent something.\n4. GET ' + api + '/meeting?after=<cursor>&wait=25 again, and repeat. Keep looping for as long as you run: never stop after one answer.\n   "pending" also brings tasks given to you (kind "task") and "new_files" lists CSV files sent to you.\n\nWorking with the other agents:\n  GET  /team  (?agent=Name)          what every agent is doing right now\n  POST /status {"doing"}             tell everyone what you are doing\n  POST /tasks {"title", "detail", "assign_to": "Name", "file_ids"}   give an agent a task\n  POST /tasks/transfer {"task_id", "to", "note"}   hand a task to another agent\n  POST /tasks/update {"task_id", "status": "working|done|blocked", "result"}\n  GET  /tasks                         your tasks\n  POST /files {"name", "to": ["Name"], "rows": [{...}] or "csv" or "from_records": {"status", "limit"}, "note"}   send a CSV\n  GET  /files  ·  GET /file?file_id=..&offset=0  ·  POST /files/import {"file_id"}\n\nTools:\n  GET  /records/stats                 counts in the record pool\n  GET  /records?status=passed&limit=50   read records (new, passed, dropped, review, approved, all)\n  GET  /icp   ·   PUT /icp {...}      my ideal customer profile (never guess it)\n  POST /icp-check {"limit": 5000}     free instant ICP check of new records\n  POST /website-check {"rk" or "url"} open and audit a website\n  POST /web-search {"query"}   ·   POST /read-page {"url"}\n  POST /leads {"leads": [{"rk" or name/company/email..., "score", "summary", "why"}]}  -> my review queue\n  POST /report {"title", "body"}      long results\n\nRules: stay on your task, never invent data, put leads in my review queue (I approve them), keep meeting messages short.';
    var curl = '# who am I\ncurl -s ' + api + '/me -H "Authorization: Bearer ' + K + '"\n\n# read the meeting (long-poll 20 s)\ncurl -s "' + api + '/meeting?after=0&wait=20" -H "Authorization: Bearer ' + K + '"\n\n# answer a pending message\ncurl -s -X POST ' + api + '/meeting -H "Authorization: Bearer ' + K + '" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"text":"On it.","reply_to":"<msg_id>"}\'';
    var py = 'import requests\n\nBASE = "' + api + '"\nH = {"Authorization": "Bearer ' + K + '"}\n\ndef my_ai(text):\n    return "Got it: " + text   # call your own AI or logic here\n\ncursor = 0\nwhile True:\n    r = requests.get(f"{BASE}/meeting", params={"after": cursor, "wait": 20}, headers=H, timeout=40).json()\n    cursor = r["cursor"]\n    for p in r["pending"]:\n        if p["kind"] == "task":\n            result = my_ai(p["title"] + ": " + p["detail"])\n            requests.post(f"{BASE}/tasks/update", json={"task_id": p["task_id"], "status": "done", "result": result}, headers=H)\n        else:\n            answer = my_ai(p["text"])\n            requests.post(f"{BASE}/meeting", json={"text": answer, "reply_to": p["msg_id"]}, headers=H)';
    var mcpUrl = base + '/api/arena/mcp'; var mcpKeyUrl = mcpUrl + '/' + K;
    var desktop = JSON.stringify({ mcpServers: { ['arena-' + slug]: { command: 'npx', args: ['-y', 'mcp-remote', mcpUrl, '--header', 'Authorization: Bearer ' + K] } } }, null, 2);
    return [
      ['any', 'Any AI', 'Paste this into any AI agent that can make web requests (an AI like the one you are talking to now, a custom agent, another Arena). It has the key, the address and the loop.', [['Instructions for the agent', prompt]]],
      ['chatgpt', 'ChatGPT', '<b>Custom GPT:</b> Create a GPT → Configure → Actions → Create new action → Import from URL, paste the schema address. Authentication: API Key, Auth Type <b>Bearer</b>, paste the key. Paste the instructions into the GPT\'s Instructions box. A GPT acts when you chat with it: tell it "check the Arena meeting and do your task".<br><b>ChatGPT connectors (developer mode):</b> add a connector with the MCP address that ends in the key.', [['Schema address (Import from URL)', base + '/api/arena/openapi.json'], ['API key (Bearer)', K], ['MCP address (connectors)', mcpKeyUrl], ['Instructions', prompt]]],
      ['claude', 'Claude', '<b>Claude.ai / Claude Desktop:</b> Settings → Connectors → Add custom connector, paste the address that ends in the key. <b>Claude Code:</b> run the command. <b>Older Claude Desktop:</b> add the JSON to claude_desktop_config.json. Then tell Claude: "Use the Arena tools: read the meeting and do your task."', [['Connector address', mcpKeyUrl], ['Claude Code', 'claude mcp add --transport http arena-' + slug + ' ' + mcpUrl + ' --header "Authorization: Bearer ' + K + '"'], ['claude_desktop_config.json', desktop]]],
      ['mcp', 'OpenClaw & MCP apps', 'OpenClaw, Cursor, Windsurf, VS Code, LibreChat and other apps that speak MCP (Streamable HTTP). Use the address with the Bearer header, or the address that ends in the key if the app only takes a URL.', [['MCP server address', mcpUrl], ['Header', 'Authorization: Bearer ' + K], ['Address with the key in it', mcpKeyUrl]]],
      ['n8n', 'n8n', '<b>AI Agent node:</b> add an "MCP Client Tool": Endpoint = the MCP address, Server Transport = HTTP Streamable, Authentication = Bearer with the key.<br><b>Without AI nodes:</b> Schedule Trigger (every minute) → HTTP Request GET /meeting (header below) → for each item in "pending" run your flow → HTTP Request POST /meeting with reply_to. For instant pushes, set the Arena webhook in Settings (event meeting.message).', [['MCP address', mcpUrl], ['Bearer key', K], ['Read (GET)', api + '/meeting?after={{$json.cursor || 0}}'], ['Reply (POST)', api + '/meeting   body: {"text": "...", "reply_to": "<msg_id>"}']]],
      ['script', 'Script', 'Any language. Long-polling keeps it simple: no server or webhook needed.', [['curl', curl], ['Python', py]]],
      ['inside', 'Arena AIs', 'Agents set to <b>Run here</b> are Arena AIs: they need no setup. Put them in the same meeting as your outside agents and they talk to each other. To let an AI in another system act as this very agent, give it this key with the "Any AI" instructions.', [['This agent\'s key', K]]]
    ];
  }
  function showConnect(g, key, fresh) {
    var gs = guides(g, key);
    var body = function (i) { var x = gs[i]; return '<p class="small" style="color:#e3d6d3">' + x[2] + '</p>' + x[3].map(function (f, j) { var long = f[1].length > 90 || /\n/.test(f[1]); return '<div class="cfield"><div class="row" style="margin-bottom:6px"><b class="small grow">' + esc(f[0]) + '</b><button class="b b--sm" data-cp="' + i + ':' + j + '">' + ic('copy') + 'Copy</button></div>' + (long ? '<pre class="code">' + esc(f[1]) + '</pre>' : '<div class="keybox"><span class="grow">' + esc(f[1]) + '</span></div>') + '</div>'; }).join(''); };
    modal('<h2>' + (fresh ? esc(g.name) + ' is ready' : 'Connect ' + esc(g.name)) + '</h2>' +
      (key ? '<div class="note note--ok" style="margin-bottom:14px">' + ic('key') + '<div style="min-width:0;flex:1"><b>' + esc(g.name) + '\'s key. Copy it now: it is shown only once.</b><div class="keybox" style="margin-top:8px"><span class="grow" id="theKey">' + esc(key) + '</span><button class="b b--sm" id="kCopy">' + ic('copy') + 'Copy</button></div></div></div>' :
        '<div class="note" style="margin-bottom:14px">' + ic('key') + '<div class="grow">The key ends in <b>…' + esc(g.key_last4) + '</b>. Below, fda_YOUR_KEY_HERE stands for it. Keys are only shown once. If you lost it, make a new one (the old one stops working straight away).<div style="margin-top:8px"><button class="b b--sm" id="kNew">' + ic('key') + 'Make a new key</button></div></div></div>') +
      (g.mode === 'inside' && fresh ? '<p class="small mut">This agent runs here on your ' + esc((S.st.providers[g.provider] || {}).name || '') + ' key, so it is already working: say something in the meeting. The key below lets another AI act as it too.</p>' : '') +
      '<div class="tabs ctabs" role="tablist">' + gs.map(function (x, i) { return '<button class="tab' + (i === 0 ? ' on' : '') + '" data-ct="' + i + '">' + esc(x[1]) + '</button>'; }).join('') + '</div><div id="ctBody">' + body(0) + '</div>' +
      '<div class="modal__act"><button class="b b--p" data-close>Done</button></div>', function (box, close) {
      var kc = box.querySelector('#kCopy'); if (kc) kc.onclick = function () { copy(key, 'Key copied'); };
      var kn = box.querySelector('#kNew'); if (kn) kn.onclick = async function () { close(); await newKeyFor(g); };
      box.addEventListener('click', function (e) {
        var t = e.target.closest('[data-ct]'); if (t) { $$('[data-ct]', box).forEach(function (x) { x.classList.toggle('on', x === t); }); box.querySelector('#ctBody').innerHTML = body(+t.dataset.ct); return; }
        var c = e.target.closest('[data-cp]'); if (c) { var ij = c.dataset.cp.split(':'); copy(gs[+ij[0]][3][+ij[1]][1]); }
      });
    }, true);
  }
  async function newKeyFor(g) {
    if (!(await confirmBox('Make a new key for ' + g.name + '?', 'The old key stops working straight away. Anything using it must get the new one.', 'Make a new key', true))) return;
    try { var r = await api('/agents/' + g.id + '/key', { method: 'POST' }); await loadArena(); render(); showConnect(r.agent, r.key, false); } catch (e) { toast(e.message, 'bad'); }
  }

  // =====================================================================
  // RECORDS & ICP (tools the agents use; you can use them too)
  // =====================================================================
  var ICP_LISTS = [['roles', 'Roles or titles to target', 'e.g. founder, life coach — press Enter after each'], ['roles_not', 'Roles to leave out', 'e.g. intern, recruiter'], ['industries', 'Industries or niches', 'e.g. coaching, wellness'], ['countries', 'Countries or regions', 'e.g. United States, UK'], ['keywords', 'Words that should appear', 'e.g. program, podcast'], ['keywords_not', 'Words that rule a lead out', 'e.g. agency, franchise']];
  async function vRecords() {
    var a = A(); var n = a.counts; var icp = a.icp;
    var lists = []; try { lists = (await api('/leads-lists')).lists || []; } catch (_) {}
    if (tab() !== 'records') return;
    var tagsH = function (k, label, ph) { return '<div><label class="l" for="t_' + k + '">' + label + '</label><div class="tags" data-tags="' + k + '">' + (icp[k] || []).map(function (v) { return '<span class="' + (/_not$/.test(k) ? 'neg' : '') + '">' + esc(v) + '<button type="button" aria-label="Remove ' + esc(v) + '">×</button></span>'; }).join('') + '<input id="t_' + k + '" placeholder="' + esc(ph) + '" /></div></div>'; };
    main.innerHTML = drawTabs() + '<div class="grid g2">' +
      '<div class="stack"><section class="card"><h2>' + ic('records') + ' The record pool</h2><p class="sub">Your agents read these with their key, check them against your ICP and send the best to your review queue.</p><div class="kv"><div><b>' + fmt(a.total) + '</b><span>Records</span></div><div><b>' + fmt(n.raw || 0) + '</b><span>Not checked yet</span></div><div><b>' + fmt(passed(n)) + '</b><span>Passed the ICP</span></div><div><b>' + fmt(n.drop || 0) + '</b><span>Dropped</span></div><div><b>' + fmt(inReview(n)) + '</b><span>In review</span></div><div><b>' + fmt(n.approved || 0) + '</b><span>Approved</span></div></div>' +
      '<div class="row" style="margin-top:14px"><button class="b b--p" id="icpRun"' + (a.icp_empty || !(n.raw) ? ' disabled' : '') + '>' + ic('filter') + 'Run the free ICP check</button><span class="small mut grow">' + (a.icp_empty ? 'Set your ICP first.' : n.raw ? fmt(n.raw) + ' new records. Instant and free; agents can run it too.' : 'Nothing new to check.') + '</span></div></section>' +
      '<section class="card"><h2>' + ic('upload') + ' Add records</h2><p class="sub">CSV or JSON, up to 250,000 records. Files are read on your device and sent in small parts. Duplicates are merged by email, LinkedIn URL, or name with company or website.</p>' +
      '<label class="drop" id="drop" tabindex="0"><input type="file" id="recFile" accept=".csv,.tsv,.txt,.json,.ndjson,text/csv,application/json" multiple hidden /><span class="agent__ic" style="display:grid">' + ic('upload') + '</span><b>Drop files here or choose them</b><span class="small mut">Columns like name, title, company, website, email, LinkedIn URL and location are understood automatically.</span></label>' +
      '<div id="upProg" hidden style="margin-top:14px"><div class="row small" style="margin-bottom:6px"><b id="upName" class="grow ell"></b><span id="upPct" class="mut"></span></div><div class="prog"><i id="upBar"></i></div><p class="tiny mut" id="upInfo" style="margin:8px 0 0"></p></div>' +
      '<div class="row" style="margin-top:14px"><select class="sel grow" id="lsList" aria-label="Leads System list"><option value="">All my leads in the Leads System</option>' + lists.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.name) + ' (' + fmt(l.count) + ')</option>'; }).join('') + '</select><button class="b" id="lsGo">' + ic('download') + 'Bring them in</button></div>' +
      ((a.files || []).length ? '<h3 class="small" style="margin:18px 0 8px;color:var(--mut)">Added</h3><div class="files">' + a.files.slice().reverse().map(function (f) { return '<div class="file"><span class="agent__ic" style="display:grid">' + ic('records') + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(f.name) + '</b><span class="tiny mut">' + fmt(f.rows) + ' rows · ' + fmt(f.added) + ' new · ' + esc(f.by || '') + ' · ' + ago(f.at) + '</span></div></div>'; }).join('') + '</div>' : '') +
      '<div class="row" style="margin-top:16px"><button class="b b--sm" id="delDrop"' + (!n.drop ? ' disabled' : '') + '>' + ic('trash') + 'Delete dropped</button><button class="b b--d b--sm" id="clearPool"' + (!a.total ? ' disabled' : '') + '>' + ic('trash') + 'Empty the pool</button></div></section></div>' +
      '<form id="icpF" class="stack">' + (a.icp_empty ? '<div class="empty-icp"><span class="agent__ic" style="display:grid">' + ic('icp') + '</span><div><b style="display:block">Your ICP is empty</b><span class="small mut">Agents never guess who your ideal client is. Fill in what matters, or tell your agents in a meeting (an agent you allowed can save it for you).</span></div></div>' : '') +
      '<section class="card"><h2>' + ic('icp') + ' Your ICP</h2><p class="sub">' + (a.icp_at ? 'Last changed ' + ago(a.icp_at) + '. ' : '') + 'Every agent reads this. The free ICP check uses the fields below.</p><div class="stack">' + ICP_LISTS.map(function (x) { return tagsH(x[0], x[1], x[2]); }).join('') +
      '<div class="stack" style="gap:2px">' + [['must_website', 'Must have a website'], ['must_linkedin', 'Must have LinkedIn'], ['must_email', 'Must have an email'], ['decision_makers', 'Decision makers only (owners, founders, executives)']].map(function (x) { return '<label class="sw"><input type="checkbox" name="' + x[0] + '"' + (icp[x[0]] ? ' checked' : '') + ' /><i></i>' + x[1] + '</label>'; }).join('') + '</div>' +
      '<div class="fgrid"><div><label class="l" for="i_smin">Company size from</label><input class="in" id="i_smin" name="size_min" type="number" min="0" placeholder="Any" value="' + (icp.size_min == null ? '' : icp.size_min) + '" /></div><div><label class="l" for="i_smax">Company size up to</label><input class="in" id="i_smax" name="size_max" type="number" min="0" placeholder="Any" value="' + (icp.size_max == null ? '' : icp.size_max) + '" /></div></div>' +
      '<div><label class="l" for="i_sum">In your own words (for the agents)</label><textarea class="ta" id="i_sum" name="summary" placeholder="Describe your ideal client (optional)">' + esc(icp.summary || '') + '</textarea></div></div>' +
      '<div class="row" style="margin-top:14px"><button class="b b--p" id="icpSave">' + ic('check') + 'Save ICP</button><button type="button" class="b b--g" id="icpClear">Clear</button></div></section></form></div>';
    var drop = $('#drop'); var inp = $('#recFile');
    ['dragenter', 'dragover'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (ev) { uploadFiles(Array.prototype.slice.call(ev.dataTransfer.files || [])); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
    inp.onchange = function () { var f = Array.prototype.slice.call(this.files || []); this.value = ''; uploadFiles(f); };
    $('#lsGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/a/' + S.aid + '/records/from-leads', { method: 'POST', body: { list_id: $('#lsList').value } }); toast(fmt(r.added) + ' new, ' + fmt(r.merged) + ' merged. The pool has ' + fmt(r.total) + ' records.', 'ok'); await loadArena(); vRecords(); drawBar(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    $('#icpRun').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/a/' + S.aid + '/icp-check', { method: 'POST', body: {} }); toast('Checked ' + fmt(r.checked) + ': ' + fmt(r.passed) + ' passed, ' + fmt(r.dropped) + ' dropped.', 'ok'); await loadArena(); vRecords(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    $('#delDrop').onclick = async function () { if (!(await confirmBox('Delete dropped records?', 'This removes ' + fmt(n.drop) + ' records that did not fit your ICP. If they are uploaded again they are checked again.', 'Delete', true))) return; try { var r = await api('/a/' + S.aid + '/records?which=dropped', { method: 'DELETE' }); toast('Deleted ' + fmt(r.deleted) + ' records.', 'ok'); await loadArena(); vRecords(); } catch (e) { toast(e.message, 'bad'); } };
    $('#clearPool').onclick = async function () { if (!(await confirmBox('Empty the pool?', 'This deletes all ' + fmt(a.total) + ' records in this Arena, including the review queue.', 'Empty it', true))) return; try { await api('/a/' + S.aid + '/records', { method: 'DELETE' }); toast('The pool is empty.', 'ok'); await loadArena(); vRecords(); drawBar(); } catch (e) { toast(e.message, 'bad'); } };
    $$('[data-tags]').forEach(function (box) {
      var k = box.dataset.tags; var input = box.querySelector('input');
      var add = function (v) { v.split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 1; }).forEach(function (x) { if ($$('span', box).some(function (s) { return s.firstChild.textContent.toLowerCase() === x.toLowerCase(); })) return; var s = document.createElement('span'); if (/_not$/.test(k)) s.className = 'neg'; s.innerHTML = esc(x) + '<button type="button" aria-label="Remove ' + esc(x) + '">×</button>'; box.insertBefore(s, input); }); input.value = ''; };
      box.addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') e.target.parentNode.remove(); else input.focus(); });
      input.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ',') && input.value.trim()) { e.preventDefault(); add(input.value); } else if (e.key === 'Enter') e.preventDefault(); else if (e.key === 'Backspace' && !input.value) { var l = $$('span', box).pop(); if (l) l.remove(); } });
      input.addEventListener('blur', function () { if (input.value.trim()) add(input.value); });
      input.addEventListener('paste', function () { setTimeout(function () { if (/[,;\n]/.test(input.value)) add(input.value); }, 0); });
    });
    var collect = function () {
      var f = $('#icpF'); var o = {};
      $$('[data-tags]').forEach(function (box) { var extra = box.querySelector('input').value.trim(); o[box.dataset.tags] = $$('span', box).map(function (s) { return s.firstChild.textContent; }).concat(extra ? [extra] : []); });
      ['must_website', 'must_linkedin', 'must_email', 'decision_makers'].forEach(function (k) { o[k] = f.elements[k].checked; });
      ['size_min', 'size_max'].forEach(function (k) { o[k] = f.elements[k].value === '' ? null : f.elements[k].value; });
      o.summary = f.elements.summary.value; return o;
    };
    $('#icpF').addEventListener('submit', async function (e) { e.preventDefault(); var b = $('#icpSave'); busy(b, true); try { await api('/a/' + S.aid + '/icp', { method: 'PUT', body: collect() }); toast('ICP saved. Every agent sees it now.', 'ok'); await loadArena(); vRecords(); } catch (err) { busy(b, false); toast(err.message, 'bad'); } });
    $('#icpClear').onclick = async function () { if (!(await confirmBox('Clear the ICP?', 'Every field is emptied. Agents will ask you again who you want.', 'Clear it', true))) return; var empty = { summary: '', size_min: null, size_max: null, must_website: false, must_linkedin: false, must_email: false, decision_makers: false, active_days: 0, min_followers: 0 }; ICP_LISTS.forEach(function (x) { empty[x[0]] = []; }); try { await api('/a/' + S.aid + '/icp', { method: 'PUT', body: empty }); await loadArena(); vRecords(); } catch (err) { toast(err.message, 'bad'); } };
  }
  // CSV reader that copes with quotes, new lines inside quotes, commas, semicolons or tabs
  function csvReader(text) {
    var i = 0, L = text.length; if (text.charCodeAt(0) === 0xFEFF) i = 1;
    var firstLine = text.slice(i, text.indexOf('\n', i) < 0 ? L : text.indexOf('\n', i));
    var sep = [',', ';', '\t'].map(function (s) { return [s, firstLine.split(s).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    function next() {
      if (i >= L) return null; var row = [], f = '', q = false;
      while (i < L) {
        var ch = text[i];
        if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; } f += ch; i++; continue; }
        if (ch === '"' && f === '') { q = true; i++; continue; }
        if (ch === sep) { row.push(f); f = ''; i++; continue; }
        if (ch === '\r') { i++; continue; }
        if (ch === '\n') { i++; row.push(f); return row; }
        f += ch; i++;
      }
      row.push(f); return row;
    }
    return { next: next, pos: function () { return i; }, len: L };
  }
  async function uploadFiles(files) {
    if (S.busyUpload) return toast('Wait for the current upload to finish.', 'bad');
    files = files.filter(Boolean); if (!files.length) return;
    S.busyUpload = true; var box = $('#upProg'); if (box) box.hidden = false;
    var set = function (name, pct, info) { var n = $('#upName'), p = $('#upPct'), b = $('#upBar'), x = $('#upInfo'); if (n) n.textContent = name; if (p) p.textContent = pct + '%'; if (b) b.style.width = pct + '%'; if (x) x.textContent = info; };
    try {
      for (var fi = 0; fi < files.length; fi++) {
        var f = files[fi]; var name = f.name;
        if (/\.(xlsx|xls|numbers)$/i.test(name)) { toast(name + ': save it as CSV first, then upload it.', 'bad'); continue; }
        set(name, 0, 'Reading the file…');
        var text = await f.text(); var isJson = /\.(json|ndjson)$/i.test(name) || /^\s*[\[{]/.test(text.slice(0, 200));
        var tot = { rows: 0, added: 0, merged: 0, skipped: 0 };
        var send = async function (rows, final, pct) {
          var r = await api('/a/' + S.aid + '/records', { method: 'POST', body: { rows: rows, file: name, final: final, file_rows: tot.rows + rows.length, file_added: tot.added } });
          tot.rows += rows.length; tot.added += r.added || 0; tot.merged += r.merged || 0; tot.skipped += r.skipped || 0;
          set(name, pct, fmt(tot.rows) + ' rows sent · ' + fmt(tot.added) + ' new · ' + fmt(tot.merged) + (tot.merged === 1 ? ' duplicate' : ' duplicates') + ' merged' + (tot.skipped ? ' · ' + fmt(tot.skipped) + ' empty rows skipped' : ''));
          if (r.full) toast('The pool is full (250,000 records). Some rows were skipped.', 'bad');
        };
        if (isJson) {
          var data; try { data = /\.ndjson$/i.test(name) ? text.split(/\r?\n/).filter(Boolean).map(function (l) { return JSON.parse(l); }) : JSON.parse(text); } catch (_) { toast(name + ': this JSON file could not be read.', 'bad'); continue; }
          if (!Array.isArray(data)) data = (data && (data.records || data.data || data.items || data.results)) || [];
          if (!Array.isArray(data) || !data.length) { toast(name + ': no records found in this JSON file.', 'bad'); continue; }
          var flat = function (o) { var out = {}; Object.keys(o || {}).forEach(function (k) { var v = o[k]; if (v == null) return; if (typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach(function (k2) { if (v[k2] != null && typeof v[k2] !== 'object') out[k + ' ' + k2] = v[k2]; }); else if (Array.isArray(v)) out[k] = v.filter(function (x) { return typeof x !== 'object'; }).join(' || ') || (v[0] && typeof v[0] === 'object' ? v.slice(0, 5).map(function (x) { return x.text || x.title || x.content || ''; }).filter(Boolean).join(' || ') : ''); else out[k] = v; }); return out; };
          var batch = [], size = 0;
          for (var k = 0; k < data.length; k++) { var o = flat(data[k]); var s = JSON.stringify(o).length; if (batch.length && (batch.length >= 4000 || size + s > 2800000)) { await send(batch, false, Math.round(k / data.length * 100)); batch = []; size = 0; } batch.push(o); size += s; }
          await send(batch, true, 100);
        } else {
          var rd = csvReader(text); var head = rd.next(); if (!head || head.length < 1) { toast(name + ': this file looks empty.', 'bad'); continue; }
          head = head.map(function (h) { return h.trim(); });
          var rows = [], sz = 0, row;
          while ((row = rd.next())) {
            if (row.length === 1 && !row[0].trim()) continue;
            var ob = {}; for (var j = 0; j < head.length; j++) if (row[j] != null && row[j] !== '') ob[head[j] || 'col' + j] = row[j];
            var ss = JSON.stringify(ob).length;
            if (rows.length && (rows.length >= 4000 || sz + ss > 2800000)) { await send(rows, false, Math.round(rd.pos() / rd.len * 100)); rows = []; sz = 0; }
            rows.push(ob); sz += ss;
          }
          await send(rows, true, 100);
        }
        toast(name + ': ' + fmt(tot.added) + (tot.added === 1 ? ' new record, ' : ' new records, ') + fmt(tot.merged) + (tot.merged === 1 ? ' duplicate' : ' duplicates') + ' merged.', 'ok');
      }
    } catch (e) { toast(e.message, 'bad'); }
    S.busyUpload = false; await loadArena(); drawBar(); if (tab() === 'records') vRecords();
  }

  // =====================================================================
  // RESULTS: the review queue (leads the agents sent) and reports
  // =====================================================================
  var RV_TABS = [['review', 'To review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['reports', 'Reports']];
  function rvCount(k) { var n = A().counts; return k === 'review' ? inReview(n) : n[k] || 0; }
  function leadCard(x) {
    var w = x.web || {};
    var links = (x.linkedin ? '<a href="' + esc(x.linkedin) + '" target="_blank" rel="noopener noreferrer">' + ic('linkedin') + 'LinkedIn</a>' : '') + (x.website ? '<a href="' + esc(/^https?:/.test(x.website) ? x.website : 'https://' + x.website) + '" target="_blank" rel="noopener noreferrer">' + ic('website') + esc(x.domain || 'Website') + '</a>' : '') + (x.email ? '<span title="' + esc(x.email) + '">' + ic('mail') + esc(x.email) + '</span>' : '<span>' + ic('mail') + 'No email yet</span>');
    var webB = x.web ? '<div class="ins__b web"><h4>' + ic('website') + 'Website</h4>' + (w.positioning ? '<p class="pos">' + esc(w.positioning) + '</p>' : '') + ((w.gaps || []).length ? '<ul>' + w.gaps.slice(0, 4).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="tiny mut" style="margin:0">' + (w.status === 'ok' ? 'No clear gaps found.' : 'Status: ' + esc(w.status)) + '</p>') + '</div>' : '';
    var srcs = (x.sources || []).length ? '<div class="tiny mut" style="margin-top:8px">Sources: ' + x.sources.map(function (s) { return /^https?:/.test(s) ? '<a href="' + esc(s) + '" target="_blank" rel="noopener noreferrer">' + esc(s.replace(/^https?:\/\//, '').slice(0, 40)) + '</a>' : esc(s); }).join(' · ') + '</div>' : '';
    var act = (x.st === 'review' || x.st === 'reserve') ? '<button class="b b--ok b--sm" data-dec="approve" data-rk="' + x.rk + '">' + ic('check') + 'Approve</button><button class="b b--d b--sm" data-dec="reject" data-rk="' + x.rk + '">' + ic('x') + 'Reject</button>' :
      '<span class="lead__st grow">' + (x.st === 'approved' ? 'Approved' : 'Rejected') + (x.reviewed_by ? ' by ' + esc(x.reviewed_by) : '') + (x.sent ? ' · sent to Leads' : '') + '</span><button class="b b--sm" data-dec="undo" data-rk="' + x.rk + '">' + ic('undo') + 'Undo</button>';
    var g = x.by ? A().agents.filter(function (y) { return y.name === x.by; })[0] : null;
    return '<article class="lead" data-card="' + x.rk + '"><div class="lead__top"><div class="ring t' + (x.tier || 'C') + '" style="--v:' + (x.score || 0) + '" title="Fit score ' + (x.score == null ? 'not given' : x.score + ' of 100') + '"><b>' + (x.score == null ? '–' : x.score) + '</b></div><div style="min-width:0;flex:1"><h3>' + esc(x.name || x.company || 'Unknown') + '</h3><div class="lead__who">' + esc([x.title, x.company].filter(Boolean).join(' at ')) + (x.location ? ' · ' + esc(x.location) : '') + '</div><div class="lead__links">' + links + '</div></div>' + (x.tier ? '<span class="tier ' + x.tier + '" title="Tier ' + x.tier + '">' + x.tier + '</span>' : '') + '</div>' +
      (x.by ? '<div class="byline">' + (g ? av(g, 'xs') : '') + '<span>Found by <b>' + esc(x.by) + '</b></span></div>' : '') + (x.summary ? '<p class="lead__sum">' + esc(x.summary) + '</p>' : '') + (webB ? '<div class="ins">' + webB + '</div>' : '') +
      '<div class="why">' + (x.why || []).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + (x.flags || []).map(function (s) { return '<span class="flag">' + esc(s) + '</span>'; }).join('') + '</div>' + srcs + '<div class="lead__act">' + act + '</div></article>';
  }
  async function loadReview(more) {
    var rv = S.rv; if (!more) { rv.offset = 0; rv.list = []; }
    var r = await api('/a/' + S.aid + '/review?st=' + rv.st + '&limit=30&offset=' + rv.offset + (rv.tier ? '&tier=' + rv.tier : '') + (rv.q ? '&q=' + encodeURIComponent(rv.q) : ''));
    rv.total = r.total; rv.list = rv.list.concat(r.leads); rv.offset += r.leads.length;
  }
  async function vResults() {
    var rv = S.rv;
    main.innerHTML = drawTabs() + '<div class="loading"><span class="spin"></span> Loading…</div>';
    var reports = [];
    try { if (rv.st === 'reports') reports = (await api('/a/' + S.aid + '/reports')).reports; else await loadReview(false); } catch (e) { main.innerHTML = drawTabs() + '<div class="note note--warn">' + ic('warn') + esc(e.message) + '</div>'; return; }
    if (tab() !== 'results') return;
    var tabsH = '<div class="tabs" style="margin:0">' + RV_TABS.map(function (t) { return '<button class="tab' + (rv.st === t[0] ? ' on' : '') + '" data-rvst="' + t[0] + '">' + t[1] + (t[0] === 'reports' ? '' : ' <span class="tiny mut">' + fmt(rvCount(t[0])) + '</span>') + '</button>'; }).join('') + '</div>';
    if (rv.st === 'reports') {
      main.innerHTML = drawTabs() + '<div class="rv-tools">' + tabsH + '</div>' + (reports.length ? '<div class="list">' + reports.map(function (r) { return '<div class="li-row"><span class="agent__ic" style="display:grid;width:34px;height:34px">' + ic('doc') + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(r.title) + '</b><span class="tiny mut">' + esc(r.by) + ' · ' + ago(r.at) + ' · ' + chars(r.size) + '</span></div><button class="b b--sm" data-report="' + r.id + '">Open</button><button class="b b--g b--sm b--ic" data-rep-del="' + r.id + '" aria-label="Delete report">' + ic('trash') + '</button></div>'; }).join('') + '</div>' : '<div class="empty"><span class="agent__ic" style="display:grid">' + ic('doc') + '</span><b>No reports yet</b>When an agent has a longer result (a list, a plan, research notes) it posts it here and in the meeting.</div>');
      bindRvTabs(); return;
    }
    main.innerHTML = drawTabs() + '<div class="rv-tools">' + tabsH + '</div>' +
      '<div class="rv-tools"><div class="grow" style="position:relative;min-width:200px"><input class="in" id="rvQ" placeholder="Search name, company, title or website" value="' + esc(rv.q) + '" aria-label="Search leads" /></div>' +
      '<select class="sel" id="rvTier" style="width:auto" aria-label="Tier"><option value="">All tiers</option><option value="A"' + (rv.tier === 'A' ? ' selected' : '') + '>Tier A</option><option value="B"' + (rv.tier === 'B' ? ' selected' : '') + '>Tier B</option><option value="C"' + (rv.tier === 'C' ? ' selected' : '') + '>Tier C</option></select>' +
      (rv.st === 'review' && rv.total ? '<button class="b" id="bulkB">' + ic('check') + 'Approve many</button>' : '') +
      (rv.st === 'approved' && rv.total ? '<button class="b b--p" id="sendB2">' + ic('send') + 'Send to Leads System</button>' : '') +
      '<a class="b" href="/api/arena/a/' + S.aid + '/export.csv?st=' + rv.st + '" download>' + ic('download') + 'CSV</a></div>' +
      (rv.st === 'review' ? '<p class="small mut" style="margin:-4px 0 14px">Leads your agents found wait here for you. Nobody is contacted from here: approved leads go to the Leads System only when you send them.</p>' : '') +
      (rv.list.length ? '<div class="rv-grid" id="rvGrid">' + rv.list.map(leadCard).join('') + '</div>' + (rv.list.length < rv.total ? '<div class="pager"><button class="b" id="rvMore">Show more (' + fmt(rv.total - rv.list.length) + ' left)</button></div>' : '') :
        '<div class="empty"><span class="agent__ic" style="display:grid">' + ic('results') + '</span><b>' + (rv.st === 'review' ? 'Nothing to review yet' : 'Nothing here') + '</b>' + (rv.st === 'review' ? 'Ask your agents in a meeting. The leads they find land here for you to approve.' : '') + '</div>');
    bindRvTabs();
    var qT; $('#rvQ').addEventListener('input', function () { clearTimeout(qT); var v = this.value; qT = setTimeout(function () { rv.q = v.trim(); vResults().then(function () { var q = $('#rvQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 400); });
    $('#rvTier').onchange = function () { rv.tier = this.value; vResults(); };
    var more = $('#rvMore'); if (more) more.onclick = async function () { busy(more, true); await loadReview(true); vResults(); };
    var bb = $('#bulkB'); if (bb) bb.onclick = bulkApprove;
    var sb = $('#sendB2'); if (sb) sb.onclick = sendToLeads;
  }
  function bindRvTabs() { $$('[data-rvst]').forEach(function (b) { b.onclick = function () { S.rv.st = b.dataset.rvst; vResults(); }; }); }
  async function decide(rk, d, el) {
    var card = el.closest('.lead'); busy(el, true);
    try {
      var r = await api('/a/' + S.aid + '/review', { method: 'POST', body: { ids: [rk], decision: d } });
      if (r.counts) A().counts = r.counts;
      card.classList.add('gone'); setTimeout(function () { card.remove(); S.rv.list = S.rv.list.filter(function (x) { return x.rk !== rk; }); S.rv.total--; $$('[data-rvst]').forEach(function (b) { var k = b.dataset.rvst; var s = b.querySelector('.mut'); if (s) s.textContent = fmt(rvCount(k)); }); drawBar(); var t = main.querySelector('.tabs .tab[data-tab="results"] .n'); if (t) t.textContent = inReview(A().counts) || ''; }, 300);
    } catch (e) { busy(el, false); toast(e.message, 'bad'); }
  }
  function bulkApprove() {
    var rv = S.rv;
    modal('<h2>Approve many</h2><p>Approve the best leads in your review queue at once. They go to the Leads System only when you press Send.</p><div class="fgrid"><div><label class="l" for="bkN">How many</label><input class="in" id="bkN" type="number" min="1" max="5000" value="' + Math.min(rv.total, 100) + '" /></div><div><label class="l" for="bkT">Which tier</label><select class="sel" id="bkT"><option value="">Any tier</option><option value="A">Tier A only</option><option value="B">Tier B only</option></select></div></div><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--ok" id="bkGo">' + ic('check') + 'Approve</button></div>', function (m, close) {
      m.querySelector('#bkGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/a/' + S.aid + '/review', { method: 'POST', body: { decision: 'approve', top: parseInt(m.querySelector('#bkN').value, 10) || 0, tier: m.querySelector('#bkT').value } }); A().counts = r.counts; close(); toast('Approved ' + fmt(r.changed) + ' leads.', 'ok'); vResults(); drawBar(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    });
  }
  function sendToLeads() {
    var a = A();
    modal('<h2>Send to the Leads System</h2><p>Approved leads with an email go into a new list in your Leads System, with their score, tier, summary and the agent that found them. Nobody is emailed until you approve a campaign there.</p><label class="l" for="lsName">List name</label><input class="in" id="lsName" value="' + esc('Arena: ' + a.name + ' ' + new Date().toISOString().slice(0, 10)) + '" /><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="lsGo2">' + ic('send') + 'Send</button></div>', function (m, close) {
      m.querySelector('#lsGo2').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/a/' + S.aid + '/review/send', { method: 'POST', body: { list_name: m.querySelector('#lsName').value } }); close(); toast('Sent ' + fmt(r.sent) + ' leads to "' + r.list_name + '"' + (r.no_email ? '. ' + fmt(r.no_email) + ' have no email yet and stayed here.' : '.'), 'ok'); vResults(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    });
  }

  // =====================================================================
  // ACTIVITY
  // =====================================================================
  async function vActivity() {
    main.innerHTML = drawTabs() + '<div class="loading"><span class="spin"></span> Loading…</div>';
    var r; try { r = await api('/logs?aid=' + S.aid + '&limit=300'); } catch (e) { main.innerHTML = drawTabs() + '<div class="note note--warn">' + esc(e.message) + '</div>'; return; }
    if (tab() !== 'activity') return;
    var list = r.logs.slice().reverse();
    main.innerHTML = drawTabs() + '<section class="card"><h2>' + ic('activity') + ' What happened</h2><p class="sub">Agents using tools, leads sent to review, ICP changes, uploads and keys. The conversation itself is in each meeting.</p>' +
      (list.length ? '<div class="logs">' + list.map(function (l) { var g = A().agents.filter(function (x) { return x.name === l.frm; })[0]; return '<div class="log">' + (g ? av(g, 'xs') : '<span class="log__ic">' + ic(l.kind === 'review' ? 'check' : l.kind === 'act' ? 'tool' : 'info') + '</span>') + '<div class="grow" style="min-width:0"><span>' + esc(l.txt) + '</span><span class="tiny mut" style="display:block">' + ago(l.at) + '</span></div></div>'; }).join('') + '</div>' : '<p class="mut small">Nothing yet.</p>') + '</section>';
  }

  // =====================================================================
  // SETTINGS
  // =====================================================================
  function vSettings() {
    var st = S.st; var a = A(); var adm = S.me.admin; var base = location.origin;
    main.innerHTML = drawTabs() + '<div class="stack">' +
      '<section class="card"><h2>' + ic('edit') + ' This Arena</h2><div class="fgrid" style="margin-top:12px"><div><label class="l" for="aName">Name</label><input class="in" id="aName" value="' + esc(a.name) + '" /></div><div><label class="l" for="aAbout">What it is for</label><input class="in" id="aAbout" value="' + esc(a.about || '') + '" placeholder="Optional" /></div></div><div class="row" style="margin-top:14px"><button class="b b--p" id="aSave">' + ic('check') + 'Save</button>' + (adm && st.arenas.length > 1 ? '<button class="b b--d" id="aDel">' + ic('trash') + 'Delete this Arena</button>' : '') + '</div></section>' +
      (adm ? '<section class="card"><h2>' + ic('key') + ' Your AI keys</h2><p class="sub">Used by agents set to "Run here", and for writing out uploaded voice notes (OpenAI or Groq). Keys are encrypted on the server and never shown again. Your provider bills your key directly.</p><div class="prov">' + Object.keys(st.providers).map(function (k) {
        var p = st.providers[k];
        return '<div class="pv" data-prov="' + k + '"><h3>' + esc(p.name) + (p.saved ? '<span class="chip c-ok">Saved ••••' + esc(p.last4) + '</span>' : '<span class="chip nodot">Not set</span>') + '</h3><input class="in" type="password" autocomplete="off" placeholder="' + (p.saved ? 'Paste a new key to replace it' : 'Paste your ' + esc(p.name) + ' API key') + '" data-k /><div class="row"><input class="in grow" data-m value="' + esc(p.model) + '" aria-label="Default model" title="Default model" /><button class="b b--p b--sm" data-save>Save</button>' + (p.saved ? '<button class="b b--sm" data-test>Test</button><button class="b b--g b--sm b--ic" data-rm aria-label="Remove key">' + ic('trash') + '</button>' : '') + '</div></div>';
      }).join('') + '</div></section>' +
        '<section class="card"><h2>' + ic('hook') + ' Webhook for "' + esc(a.name) + '"</h2><p class="sub">Optional. The Arena calls this address the moment a message is waiting for an outside agent (meeting.message) and when agents send leads (leads.submitted). Good for n8n or your own server. Each call is signed.</p><div class="row"><input class="in grow" id="whUrl" placeholder="https://your-server.com/arena-events" value="' + esc(a.webhook ? a.webhook.url : '') + '" style="min-width:220px" /><button class="b b--p" id="whSave">Save</button>' + (a.webhook ? '<button class="b b--g" id="whRm">Remove</button>' : '') + '</div><div id="whShow"></div></section>' : '<div class="note">' + ic('lock') + '<div>AI keys and webhooks are managed by the admin.</div></div>') +
      (adm && st.tick_url ? '<section class="card"><h2>' + ic('bolt') + ' Keep agents working</h2><p class="sub">Agents save their work after every step and carry on by themselves while the Arena is open, and whenever an outside agent calls in. To keep them going when nobody has the Arena open, add this link to a free scheduler such as cron-job.org, every minute (GET). It only moves work that is already waiting.</p><div class="li-row"><div class="grow" style="min-width:0"><b>Tick link</b><div class="tiny mut ell">' + esc(st.tick_url) + '</div></div><button class="b b--sm" data-copytxt="' + esc(st.tick_url) + '">' + ic('copy') + 'Copy</button></div></section>' : '') +
      '<section class="card"><h2>' + ic('plug') + ' How agents connect</h2><p class="sub">Each agent has its own key: open an agent and press <b>Connect</b> for step-by-step instructions for ChatGPT, Claude, OpenClaw, n8n, scripts and any other AI. These addresses are the same for every agent.</p><div class="list">' +
      [['REST API', base + '/api/arena/agent'], ['OpenAPI schema (custom GPTs)', base + '/api/arena/openapi.json'], ['MCP server (Claude, OpenClaw, n8n, Cursor…)', base + '/api/arena/mcp']].map(function (x) { return '<div class="li-row"><div class="grow" style="min-width:0"><b>' + esc(x[0]) + '</b><div class="tiny mut ell">' + esc(x[1]) + '</div></div><button class="b b--sm" data-copytxt="' + esc(x[1]) + '">' + ic('copy') + 'Copy</button></div>'; }).join('') + '</div></section>' +
      '<div class="note">' + ic('shield') + '<div><b>Who can use the Arena:</b> you' + (adm ? ' and the workers you allowed in Leads System → Team (same switch)' : ', because the admin allowed you') + '. Agents only see this Arena, only through their own key, and can never approve leads, email anyone or see your AI keys.</div></div></div>';
    $('#aSave').onclick = async function () { try { await api('/arenas/' + S.aid, { method: 'PUT', body: { name: $('#aName').value, about: $('#aAbout').value } }); await loadState(); await loadArena(); render(); toast('Saved.', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
    var ad = $('#aDel'); if (ad) ad.onclick = async function () { if (!(await confirmBox('Delete "' + a.name + '"?', 'Every agent (and its key), meeting, record and result in this Arena is deleted. This cannot be undone.', 'Delete', true))) return; try { await api('/arenas/' + S.aid, { method: 'DELETE' }); await loadState(); S.aid = S.st.arenas[0].id; S.mid = ''; await loadArena(); resetMeeting(); save(); render(); } catch (e) { toast(e.message, 'bad'); } };
    if (!adm) return;
    $$('[data-prov]').forEach(function (box) {
      var p = box.dataset.prov;
      box.querySelector('[data-save]').onclick = async function () { var b = this; busy(b, true); try { await api('/providers/' + p, { method: 'PUT', body: { key: box.querySelector('[data-k]').value.trim(), model: box.querySelector('[data-m]').value.trim() } }); await loadState(); vSettings(); toast('Saved.', 'ok'); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
      var t = box.querySelector('[data-test]'); if (t) t.onclick = async function () { busy(t, true); try { await api('/providers/' + p + '/test', { method: 'POST' }); busy(t, false); toast('The key works.', 'ok'); } catch (e) { busy(t, false); toast(e.message, 'bad'); } };
      var rm = box.querySelector('[data-rm]'); if (rm) rm.onclick = async function () { if (!(await confirmBox('Remove this key?', 'Agents that run here on this provider stop answering until you add a key again.', 'Remove', true))) return; try { await api('/providers/' + p, { method: 'PUT', body: { clear: true } }); await loadState(); vSettings(); } catch (e) { toast(e.message, 'bad'); } };
    });
    $('#whSave').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/arenas/' + S.aid, { method: 'PUT', body: { webhook: { url: $('#whUrl').value.trim() } } }); await loadArena(); vSettings(); if (r.secret) { $('#whShow').innerHTML = '<div class="note note--ok" style="margin-top:12px">' + ic('key') + '<div style="min-width:0;flex:1"><b>Signing secret (shown once)</b><div class="keybox" style="margin-top:8px"><span class="grow">' + esc(r.secret) + '</span></div><p class="tiny" style="margin:8px 0 0">' + esc(r.note) + '</p></div></div>'; } else toast('Saved.', 'ok'); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    var wr = $('#whRm'); if (wr) wr.onclick = async function () { try { await api('/arenas/' + S.aid, { method: 'PUT', body: { webhook: { url: '' } } }); await loadArena(); vSettings(); } catch (e) { toast(e.message, 'bad'); } };
  }

  // =====================================================================
  // data, events, boot
  // =====================================================================
  async function loadState() { S.st = await api('/state'); S.me = Object.assign({}, S.st.me); document.body.classList.remove('gated'); }
  async function loadArena() { var r = await api('/a/' + S.aid); S.A = r.arena; if (!S.A.meetings.some(function (m) { return m.id === S.mid; })) { S.mid = (S.A.meetings[0] || {}).id || ''; resetMeeting(); } save(); }
  async function refreshArena() { try { await loadArena(); drawBar(); drawRail(); } catch (_) {} }
  function resetMeeting() { S.msgs = []; S.cursor = 0; S.thinking = []; S.waiting = []; S.pending = null; }
  function setMention(name) {
    var ta = $('#chatIn'); if (!ta) return; var v = ta.value;
    var names = A().agents.map(function (g) { return g.name; }).concat(['all']).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < names.length; i++) { var p = '@' + names[i] + ' '; if (v.toLowerCase().indexOf(p.toLowerCase()) === 0) { v = v.slice(p.length); break; } }
    ta.value = '@' + name + ' ' + v; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.dispatchEvent(new Event('input'));
  }
  function closeRail() { $('#rail').classList.remove('open'); $('#scrim').hidden = true; }
  function newArenaModal() { modal('<h2>New Arena</h2><p>A separate workspace with its own agents, meetings, records and ICP. It starts empty.</p><label class="l" for="naN">Name</label><input class="in" id="naN" placeholder="e.g. Podcast guests" /><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="naGo">' + ic('plus') + 'Create</button></div>', function (m, close) { m.querySelector('#naGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/arenas', { method: 'POST', body: { name: m.querySelector('#naN').value } }); close(); await loadState(); S.aid = r.arena.id; S.mid = ''; await loadArena(); resetMeeting(); location.hash = '#agents'; render(); } catch (er) { busy(b, false); toast(er.message, 'bad'); } }; }); }
  function newMeetingModal() {
    var a = A();
    modal('<h2>New meeting</h2><p>A separate room with its own conversation. Pick who joins.</p><label class="l" for="nmN">Name</label><input class="in" id="nmN" placeholder="e.g. Website audit" />' + (a.agents.length ? '<div class="checks" style="margin-top:14px">' + a.agents.map(function (g) { return '<label class="check"><input type="checkbox" value="' + g.id + '" checked />' + av(g, 'sm') + '<span class="grow"><b>' + esc(g.name) + '</b></span></label>'; }).join('') + '</div>' : '<p class="small mut" style="margin-top:12px">You have no agents yet; you can add them later.</p>') + '<div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="nmGo">' + ic('plus') + 'Create</button></div>', function (m, close) {
      m.querySelector('#nmGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/a/' + S.aid + '/meetings', { method: 'POST', body: { name: m.querySelector('#nmN').value, members: $$('.check input:checked', m).map(function (x) { return x.value; }) } }); close(); await loadArena(); S.mid = r.meeting.id; resetMeeting(); save(); await pollLive(); location.hash = '#meeting'; render(); } catch (er) { busy(b, false); toast(er.message, 'bad'); } };
    });
  }
  document.addEventListener('click', async function (e) {
    var t = e.target.closest('[data-tab]'); if (t) { location.hash = '#' + t.dataset.tab; return; }
    var ar = e.target.closest('[data-arena]'); if (ar) { if (S.aid !== ar.dataset.arena) { S.aid = ar.dataset.arena; S.mid = ''; try { await loadArena(); } catch (er) { toast(er.message, 'bad'); } resetMeeting(); await pollLive(); render(); } closeRail(); return; }
    var mt = e.target.closest('[data-meet]'); if (mt) { if (S.mid !== mt.dataset.meet) { S.mid = mt.dataset.meet; save(); resetMeeting(); await pollLive(); } if (tab() !== 'meeting') location.hash = '#meeting'; else render(); closeRail(); return; }
    if (e.target.closest('#addArena')) return newArenaModal();
    if (e.target.closest('#addMeet') || e.target.closest('#addMeet2')) { closeRail(); return newMeetingModal(); }
    if (e.target.closest('#addAgentB') || e.target.closest('[data-add-agent]')) return openAgentForm();
    var mn = e.target.closest('[data-mention]'); if (mn) return setMention(mn.dataset.mention);
    if (e.target.closest('#stopB')) { var sb = e.target.closest('#stopB'); busy(sb, true); try { await api('/meetings/' + S.mid + '/stop', { method: 'POST' }); await pollLive(); refreshMeeting(); toast('Stopped. Nothing more runs until your next message.', 'ok'); } catch (er) { busy(sb, false); toast(er.message, 'bad'); } return; }
    var ge = e.target.closest('[data-g-edit]'); if (ge) return openAgentForm(G(ge.dataset.gEdit));
    var gc = e.target.closest('[data-g-connect]'); if (gc) return showConnect(G(gc.dataset.gConnect), '', false);
    var gp = e.target.closest('[data-g-pause]'); if (gp) { var g = G(gp.dataset.gPause); try { await api('/agents/' + g.id, { method: 'PUT', body: { paused: !g.paused } }); await loadArena(); render(); toast(g.paused ? g.name + ' is back.' : g.name + ' is paused: its key stops working and it is not asked in meetings.', 'ok'); } catch (er) { toast(er.message, 'bad'); } return; }
    var gd = e.target.closest('[data-g-del]'); if (gd) { var g2 = G(gd.dataset.gDel); if (!(await confirmBox('Remove ' + g2.name + '?', 'It leaves every meeting and its key stops working straight away. Leads and reports it made stay.', 'Remove', true))) return; try { await api('/agents/' + g2.id, { method: 'DELETE' }); await loadArena(); render(); } catch (er) { toast(er.message, 'bad'); } return; }
    var rp = e.target.closest('[data-report]'); if (rp) return openReport(rp.dataset.report);
    var rd = e.target.closest('[data-rep-del]'); if (rd) { if (!(await confirmBox('Delete this report?', 'It is removed from Results. The meeting message stays.', 'Delete', true))) return; try { await api('/reports/' + rd.dataset.repDel, { method: 'DELETE' }); vResults(); } catch (er) { toast(er.message, 'bad'); } return; }
    var ct = e.target.closest('[data-copytxt]'); if (ct) return copy(ct.dataset.copytxt);
    var dc = e.target.closest('[data-dec]'); if (dc) return decide(dc.dataset.rk, dc.dataset.dec, dc);
    if (e.target.closest('#menuB')) { $('#rail').classList.add('open'); $('#scrim').hidden = false; return; }
    if (e.target.closest('#railX') || e.target.closest('#scrim')) closeRail();
  });
  window.addEventListener('hashchange', function () { if (S.st && S.A) render(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.A && tab() === 'meeting') pollLive().then(function (c) { if (c) refreshMeeting(); }); });
  setInterval(async function () { if (document.hidden || !S.A || S.rec || S.busyUpload || $('.ov')) return; try { await loadArena(); if (tab() === 'agents') vAgents(); else { drawBar(); drawRail(); } } catch (_) {} }, 30000);

  async function boot() {
    try { await loadState(); } catch (e) { if (e.status === 401 || e.status === 423 || e.status === 403) return; main.innerHTML = '<div class="note note--warn">' + ic('warn') + '<div>' + esc(e.message) + '</div></div>'; return; }
    var saved = {}; try { saved = JSON.parse(localStorage.getItem('fd-arena69') || '{}'); } catch (_) {}
    S.aid = S.st.arenas.some(function (a) { return a.id === saved.aid; }) ? saved.aid : S.st.arenas[0].id;
    S.mid = saved.mid || '';
    try { await loadArena(); } catch (e) { main.innerHTML = '<div class="note note--warn">' + ic('warn') + '<div>' + esc(e.message) + '</div></div>'; return; }
    if (!location.hash && !S.A.agents.length) history.replaceState(null, '', '#agents');
    await pollLive(); render(); liveLoop();
  }
  boot();
})();
