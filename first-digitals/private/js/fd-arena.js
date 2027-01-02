/* First Digitals Arena (Task 68): command chat (typed or voice), live agents, pipeline, review queue, records, ICP, team, logs, settings */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  var EMBED = /[?&]embed=1/.test(location.search); var FROM_LEADS = /[?&]from=leads/.test(location.search);
  var P = {
    command: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    review: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    records: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    icp: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    team: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    logs: '<path d="M4 17l6-6-6-6M12 19h8"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>', attach: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    lead: '<path d="M12 3l2.4 5 5.6.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.6-.8z"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
    website: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', enrich: '<path d="M12 2l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 17l9 5 9-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M22 6l-10 7L2 6"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>', check: '<path d="M20 6L9 17l-5-5"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>', download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3M14 9l2 2"/>',
    hook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
    clone: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    warn: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17v.01"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    system: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>', wave: '<path d="M2 12h2M6 8v8M10 5v14M14 8v8M18 10v4M22 12h0"/>'
  };
  var ic = function (n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || P.info) + '</svg>'; };
  var ROLE_IC = { lead: 'lead', linkedin: 'linkedin', website: 'website', icp: 'filter', enrich: 'enrich' };
  var ROLE_NAME = { lead: 'Leading AI', linkedin: 'LinkedIn Researchers', website: 'Website Auditors', icp: 'ICP Filters', enrich: 'Data Enrichers' };
  var ROLE_ONE = { lead: 'Leading AI', linkedin: 'LinkedIn Researcher', website: 'Website Auditor', icp: 'ICP Filter', enrich: 'Data Enricher' };
  var ROLE_DESC = {
    lead: 'The supervisor. Gives out the work, cross-checks every finding against your ICP, settles conflicts, removes duplicates and ranks the best leads.',
    linkedin: 'Reads roles, seniority, recent posts and activity. Uses your uploaded data first, then free public search for the shortlist only. Never signs in to LinkedIn.',
    website: 'Opens each shortlisted website and audits the offer, positioning, booking, video, tracking and gaps.',
    icp: 'Checks every record against your ICP with free rules, so big pools cost nothing to filter.',
    enrich: 'Fills in missing details found during research: emails on the website, company names and countries.'
  };
  var KIND_IC = { finding: 'website', decision: 'lead', task: 'bolt', work: 'system', chat: 'command', error: 'warn', system: 'info', review: 'check', bus: 'link' };
  var TABS = [['command', 'Command'], ['review', 'Review'], ['records', 'Records'], ['icp', 'ICP'], ['team', 'Team'], ['logs', 'Logs'], ['settings', 'Settings']];

  var S = { me: null, st: null, aid: '', cid: '', chat: [], logs: [], lastChat: 0, lastLog: 0, pending: null, rv: { st: 'review', tier: '', q: '', list: [], total: 0, offset: 0 }, ticking: false, busyUpload: false, rec: null, logF: { kind: '', agent: '', q: '' }, olderLogs: [] };
  var main = $('#main');

  // ---------- helpers ----------
  function toast(t, kind) { var d = document.createElement('div'); d.className = 'toast' + (kind ? ' toast--' + kind : ''); d.textContent = t; $('#toasts').appendChild(d); setTimeout(function () { d.style.transition = 'opacity .3s'; d.style.opacity = '0'; setTimeout(function () { d.remove(); }, 320); }, kind === 'bad' ? 5200 : 3400); }
  function busy(b, on) { if (!b) return; if (on) { b.dataset.h = b.innerHTML; b.disabled = true; b.innerHTML = '<span class="spin"></span>' + (b.classList.contains('b--ic') ? '' : '<span>Working…</span>'); } else { b.disabled = false; if (b.dataset.h) b.innerHTML = b.dataset.h; } }
  function ago(t) { var s = Math.max(0, (Date.now() - Date.parse(t)) / 1000); if (s < 50) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function clock(t) { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (x) { return x[0]; }).join('').slice(0, 2).toUpperCase(); }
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
  function modal(html, onMount) {
    var ov = document.createElement('div'); ov.className = 'ov'; ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); document.removeEventListener('keydown', key); };
    var key = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    if (onMount) onMount(ov.firstChild, close);
    var f = ov.querySelector('input,textarea,select,button.b--p'); if (f) setTimeout(function () { f.focus(); }, 60);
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
  var C = function () { return S.st ? S.st.communities.filter(function (c) { return c.id === S.cid; })[0] : null; };
  var A = function () { return S.st ? S.st.arenas.filter(function (a) { return a.id === S.aid; })[0] : null; };
  function putC(v) { var i = S.st.communities.findIndex(function (c) { return c.id === v.id; }); if (i >= 0) S.st.communities[i] = Object.assign({}, S.st.communities[i], v); else S.st.communities.push(v); }
  function tab() { var t = (location.hash || '#command').slice(1); return TABS.some(function (x) { return x[0] === t; }) ? t : 'command'; }
  function save() { try { localStorage.setItem('fd-arena', JSON.stringify({ aid: S.aid, cid: S.cid })); } catch (_) {} }
  function qualified(n) { return (n.kept || 0) + (n.review || 0) + (n.reserve || 0) + (n.approved || 0) + (n.rejected || 0); }
  function passed(n) { return (n.pre || 0) + (n.queue || 0) + (n.checked || 0) + qualified(n); }

  // ---------- the code gate (same code and cookie as the Leads System) ----------
  function gate() {
    document.body.classList.add('gated'); S.ticking = false;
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
    var st = S.st; var list = $('#arenaList');
    list.innerHTML = '<div class="rail__h"><span>Arenas</span><button class="b b--g b--sm b--ic" id="addArena" title="New Arena" aria-label="New Arena">' + ic('plus') + '</button></div>' + st.arenas.map(function (a, i) {
      var cs = st.communities.filter(function (c) { return c.aid === a.id; });
      var on = a.id === S.aid; var live = cs.some(function (c) { return c.run && c.run.status === 'running'; });
      return '<div class="arena' + (on ? ' on' : '') + '"><button class="arena__b" data-arena="' + a.id + '" aria-expanded="' + on + '"><span class="arena__ic">' + (i + 1) + '</span><span class="arena__n">' + esc(a.name) + '</span>' + (live ? '<span class="live" title="Running"></span>' : '') + '</button>' +
        (on ? '<div class="comms">' + cs.map(function (c) { return '<button class="comm' + (c.id === S.cid ? ' on' : '') + '" data-comm="' + c.id + '"' + (c.id === S.cid ? ' aria-current="true"' : '') + '><span class="arena__n">' + esc(c.name) + '</span>' + (c.run && c.run.status === 'running' ? '<span class="live"></span>' : '<span class="cnt">' + c.agents.length + '</span>') + '</button>'; }).join('') + '<button class="comm comm--add" id="addComm">' + ic('plus') + ' New community</button></div>' : '') + '</div>';
    }).join('');
    var me = S.me;
    $('#railFoot').innerHTML = '<span class="me"><span class="av">' + esc(initials(me.name)) + '</span><span style="min-width:0"><b>' + esc(me.name) + '</b><span class="tiny">' + (me.admin ? 'Admin' : 'Allowed worker') + ' · ' + (st.storage === 'database' ? 'saved in the database' : 'saved on this server') + '</span></span></span>';
    var back = $('#back'); back.href = FROM_LEADS ? '/leads-system?embed=1' : me.admin ? '/admin' : '/team/';
  }
  function runChip(c) {
    var r = (c && c.run) || {}; var s = r.status || 'idle';
    if (s === 'running') return '<span class="chip c-run">' + (r.waiting === 'outside' ? 'Waiting for outside agents' : 'Running') + '</span>';
    if (s === 'paused') return '<span class="chip c-warn">Paused</span>';
    if (s === 'done') return '<span class="chip c-ok">Done</span>';
    return '<span class="chip nodot">Ready</span>';
  }
  function drawBar() {
    var c = C(); var a = A(); if (!c) { $('#bar').innerHTML = ''; return; }
    var s = c.run.status;
    var act = s === 'running' ? '<button class="b" data-run="pause">' + ic('pause') + '<span class="lbl">Pause</span></button>' :
      s === 'paused' ? '<button class="b b--g b--ic" data-run="stop" title="Stop the run" aria-label="Stop the run">' + ic('stop') + '</button><button class="b b--p" data-run="resume">' + ic('play') + '<span class="lbl">Resume</span></button>' :
        '<button class="b b--p" data-run="start">' + ic('play') + '<span class="lbl">' + (s === 'done' ? 'Run again' : 'Start run') + '</span></button>';
    $('#bar').innerHTML = '<button class="bar__menu" id="menuB" aria-label="Open the Arenas menu" aria-controls="rail">' + ic('menu') + '</button>' +
      '<div class="bar__t"><h1><span>' + esc(c.name) + '</span>' + runChip(c) + '</h1><p>' + esc(a ? a.name : '') + (c.project ? ' · ' + esc(c.project) : '') + ' · ' + c.agents.length + ' agents · ' + fmt(c.total) + ' records</p></div><div class="bar__act">' + act + '</div>';
  }
  function drawTabs() {
    var c = C(); var n = c ? c.counts.review || 0 : 0;
    return '<div class="tabs" role="tablist">' + TABS.map(function (t) {
      return '<button class="tab' + (tab() === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (tab() === t[0]) + '" data-tab="' + t[0] + '">' + ic(t[0]) + t[1] + (t[0] === 'review' && n ? '<span class="n">' + (n > 999 ? Math.round(n / 1000) + 'k' : n) + '</span>' : '') + (t[0] === 'icp' && c && c.icp_empty ? '<span class="n">!</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function render() {
    document.body.classList.remove('gated');
    drawRail(); drawBar();
    var t = tab(); var c = C();
    if (!c) { main.innerHTML = '<div class="empty">No community here yet.</div>'; return; }
    var v = { command: vCommand, review: vReview, records: vRecords, icp: vIcp, team: vTeam, logs: vLogs, settings: vSettings }[t];
    v();
  }

  // ---------- COMMAND ----------
  function funnelHtml(c) {
    var n = c.counts; var tot = c.total || 0; var r = c.run || {};
    var steps = [['Records', tot, !!tot, ''], ['Passed ICP', passed(n), (n.raw || 0) === 0 && tot > 0, n.raw ? 'hot' : ''], ['Deep-checked', r.checks || 0, false, (n.queue || n.checked) ? 'hot' : ''], ['Qualified', qualified(n), false, ''], ['Review queue', (n.review || 0), false, 'end']];
    return '<div class="funnel">' + steps.map(function (s, i) {
      var pct = i === 0 ? 100 : tot ? Math.min(100, Math.round(s[1] / Math.max(1, i === 4 ? c.target : tot) * 100)) : 0;
      return '<div class="fstep ' + s[3] + (s[2] ? ' done' : '') + '"><span>' + s[0] + '</span><b>' + fmt(s[1]) + '</b>' + (i === 4 ? '<span>' + fmt(n.approved || 0) + ' approved · target ' + fmt(c.target) + '</span>' : i === 1 && n.raw ? '<span>' + fmt(n.raw) + ' still to check</span>' : i === 1 ? '<span>' + fmt(n.drop || 0) + ' discarded</span>' : i === 2 ? '<span>' + fmt((n.queue || 0) + (n.checked || 0)) + ' in progress</span>' : i === 3 ? '<span>' + fmt(n.reserve || 0) + ' in reserve</span>' : '<span>in the pool</span>') + '<i class="bar2" style="width:' + pct + '%"></i></div>';
    }).join('') + '</div>';
  }
  function agentsHtml(c) {
    var running = c.run.status === 'running'; var n = c.counts;
    var busyRole = { icp: !!n.raw, linkedin: !!n.queue, website: !!n.queue, enrich: !!n.queue, lead: running };
    var eng = function (r) { var e = (c.engines || {})[r] || {}; return e.engine === 'model' ? ((S.st.providers[e.provider] || {}).name || 'AI') : e.engine === 'external' ? 'Outside agents' : 'Free rules'; };
    return '<div class="net">' + c.agents.map(function (a) {
      var lead = a.role === 'lead';
      return '<div class="agent r-' + a.role + (lead ? ' agent--lead' : '') + (running && busyRole[a.role] ? ' busy' : '') + '"><span class="agent__ic" style="position:relative">' + ic(ROLE_IC[a.role]) + '</span><span style="min-width:0"><b>' + esc(a.name) + '</b><small>' + (lead ? eng('lead') + ' · supervises ' + (c.agents.length - 1) + ' agents' : fmt(a.done) + ' done · ' + eng(a.role)) + '</small></span></div>';
    }).join('') + '</div>';
  }
  function logHtml(l) {
    var data = l.data && typeof l.data === 'object' && Object.keys(l.data).filter(function (k) { return k !== 'who' && k !== 'uid'; }).length ? l.data : null;
    return '<div class="log k-' + esc(l.kind) + '"><span class="log__k">' + ic(KIND_IC[l.kind] || 'info') + '</span><div style="min-width:0"><b>' + esc(l.frm || 'Arena') + '</b><span class="tm">' + clock(l.at) + '</span><p>' + esc(l.txt) + '</p>' + (data ? '<details><summary>' + ic('logs') + ' JSON</summary><pre>' + esc(JSON.stringify(data, null, 2)) + '</pre></details>' : '') + '</div></div>';
  }
  function chatHtml() {
    var me = S.me;
    var list = S.chat.map(function (m) {
      var mine = m.data && m.data.who === 'user';
      return '<div class="msg ' + (mine ? 'msg--me' : 'msg--ai') + '"><span class="msg__who">' + esc(mine ? (m.frm === me.name ? 'You' : m.frm) : m.frm) + '</span>' + (m.data && m.data.voice ? '<audio controls preload="none" src="/api/arena/voice/' + esc(m.data.voice) + '"></audio>' : '') + esc(m.txt) + '<span class="msg__t">' + clock(m.at) + (m.data && m.data.voice ? ' · voice note' : '') + '</span></div>';
    }).join('');
    if (S.pending) list += '<div class="msg msg--me"><span class="msg__who">You</span>' + esc(S.pending) + '</div><div class="typing" aria-label="The Leading AI is answering"><i></i><i></i><i></i></div>';
    if (!list) list = '<div class="empty" style="margin:auto"><span class="agent__ic" style="display:grid">' + ic('lead') + '</span><b>Talk to the Leading AI</b>Type or record a voice note. It sets the ICP, changes the team, starts runs and gives the agents their tasks.</div>';
    return list;
  }
  function vCommand() {
    var c = C();
    var sugg = ['Status', 'Help', 'Must have a website', 'Add 2 website agents', 'Target 2,000 leads', 'Start the run', 'Show the top 10', 'Clone this community as Team B'];
    var warn = c.icp_empty ? '<div class="note note--warn">' + ic('warn') + '<div><b>Your ICP is empty.</b> The Arena never guesses who your ideal client is. Set it in the <a href="#icp">ICP tab</a> or tell the Leading AI, for example "only founders and coaches in the US and UK".</div></div>' : !c.total ? '<div class="note">' + ic('info') + '<div><b>No records yet.</b> Add a CSV or JSON file, or bring in leads from the Leads System, in the <a href="#records">Records tab</a>.</div></div>' : '';
    main.innerHTML = drawTabs() + '<div class="grid g-cmd">' +
      '<section class="card chat" aria-label="Chat with the Leading AI"><div class="chat__h"><span class="agent__ic">' + ic('lead') + '</span><div class="grow"><b style="display:block">Leading AI</b><span class="tiny mut">' + esc(c.name) + ' · it passes your instructions to ' + (c.agents.length - 1) + ' agents</span></div></div>' +
      '<div class="chat__list" id="chatList" aria-live="polite">' + chatHtml() + '</div>' +
      '<div class="sugg" aria-label="Examples">' + sugg.map(function (s) { return '<button type="button" data-sugg="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' +
      '<form class="composer" id="composer"><div id="compIn" class="grow" style="display:flex;gap:8px;align-items:flex-end"><textarea class="ta" id="chatIn" rows="1" placeholder="Tell the Leading AI…" aria-label="Message"></textarea></div>' +
      '<input type="file" id="audioFile" accept="audio/*" hidden /><button type="button" class="b b--g b--ic mic" id="attachB" title="Upload a voice note" aria-label="Upload a voice note">' + ic('attach') + '</button>' +
      '<button type="button" class="b b--ic mic" id="micB" title="Record a voice note" aria-label="Record a voice note">' + ic('mic') + '</button><button class="b b--p b--ic mic" id="sendB" aria-label="Send">' + ic('send') + '</button></form></section>' +
      '<div class="stack">' + warn +
      '<section class="card"><div class="row" style="margin-bottom:12px"><h2 class="grow">' + ic('records') + ' Pipeline</h2>' + runChip(c) + '</div>' + funnelHtml(c) + (c.run.note ? '<div class="note note--warn" style="margin-top:12px">' + ic('warn') + '<div>' + esc(c.run.note) + '</div></div>' : '') + (c.cost ? costHtml(c) : '') + '</section>' +
      '<section class="card"><div class="row" style="margin-bottom:12px"><h2 class="grow">' + ic('team') + ' Agents</h2><a class="b b--sm" href="#team">' + ic('edit') + 'Change team</a></div>' + agentsHtml(c) + '</section>' +
      '<section class="card"><div class="row" style="margin-bottom:8px"><h2 class="grow">' + ic('logs') + ' Live agent log</h2><a class="b b--sm" href="#logs">Open all</a></div><div class="logs" id="liveLogs">' + (S.logs.length ? S.logs.slice(-40).reverse().map(logHtml).join('') : '<p class="mut small">The agents talk here when a run starts.</p>') + '</div></section>' +
      '</div></div>';
    var cl = $('#chatList'); cl.scrollTop = cl.scrollHeight;
    var ta = $('#chatIn');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } });
    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); var t = ta.value.trim(); if (!t || S.pending) return; ta.value = ''; ta.style.height = ''; sendChat(t); });
    $$('[data-sugg]').forEach(function (b) { b.onclick = function () { ta.value = b.dataset.sugg; ta.focus(); ta.dispatchEvent(new Event('input')); }; });
    $('#micB').onclick = toggleRec;
    $('#attachB').onclick = function () { $('#audioFile').click(); };
    $('#audioFile').onchange = function () { var f = this.files[0]; this.value = ''; if (f) uploadVoice(f); };
  }
  function costHtml(c) {
    var x = c.cost; var names = x.roles.map(function (r) { return ROLE_ONE[r]; }).join(', ');
    return '<div class="cost" style="margin-top:12px">' + ic('warn') + '<div><b>Paid AI is on</b> for the ' + esc(names) + '. A run like this is roughly ' + fmt(x.calls) + ' AI calls (about ' + fmt(Math.round(x.tokens / 1000)) + 'k tokens). Your provider bills your own key for these, so check their prices. The free ICP filter still does the bulk for nothing.</div></div>';
  }
  function refreshCommand() {
    if (tab() !== 'command') return; var c = C(); if (!c) return;
    var cl = $('#chatList'); if (cl) { var atEnd = cl.scrollHeight - cl.scrollTop - cl.clientHeight < 80; cl.innerHTML = chatHtml(); if (atEnd) cl.scrollTop = cl.scrollHeight; }
    var ll = $('#liveLogs'); if (ll && S.logs.length) ll.innerHTML = S.logs.slice(-40).reverse().map(logHtml).join('');
    var cards = $$('.stack > .card'); if (cards[0]) { var f = cards[0].querySelector('.funnel'); if (f) f.outerHTML = funnelHtml(c); }
    if (cards[1]) { var nt = cards[1].querySelector('.net'); if (nt) nt.outerHTML = agentsHtml(c); }
  }
  async function sendChat(text, voice) {
    S.pending = text; refreshCommand();
    try {
      var r = await api('/chat', { method: 'POST', body: { aid: S.aid, cid: S.cid, text: text, voice: voice || '' } });
      if (r.community) putC(r.community);
      if (r.actions && r.actions.some(function (a) { return /clone|create/.test(a.type); })) await loadState();
      S.pending = null; await pollLogs(); drawRail(); drawBar();
      if (r.actions && r.actions.some(function (a) { return a.type === 'start_run' || a.type === 'resume_run'; })) startTicking();
      if (tab() === 'command') vCommand(); else render();
    } catch (e) { S.pending = null; refreshCommand(); toast(e.message, 'bad'); }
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
      if (tab() === 'command') vCommand();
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
    S.pending = transcript || '🎙 Writing out your voice note…'; refreshCommand();
    try {
      var r = await api('/voice', { method: 'POST', body: { audio: await b64(blob), mime: blob.type, transcript: transcript } });
      S.pending = null;
      if (!r.transcript) { refreshCommand(); return toast(r.note || 'The voice note could not be written out.', 'bad'); }
      await sendChat(r.transcript, r.id);
    } catch (e) { S.pending = null; refreshCommand(); toast(e.message, 'bad'); }
  }
  function uploadVoice(f) { if (!/^audio\//.test(f.type) && !/\.(m4a|mp3|wav|ogg|webm|aac|opus)$/i.test(f.name)) return toast('Pick an audio file.', 'bad'); sendVoice(f, ''); }

  // ---------- REVIEW ----------
  var RV_TABS = [['review', 'To review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['reserve', 'Reserve'], ['dropped', 'Discarded']];
  function rvCount(c, k) { var n = c.counts; return k === 'dropped' ? n.drop || 0 : n[k] || 0; }
  function leadCard(x) {
    var li = x.li || {}; var w = x.web || {};
    var links = (x.linkedin ? '<a href="' + esc(x.linkedin) + '" target="_blank" rel="noopener noreferrer">' + ic('linkedin') + 'LinkedIn</a>' : '') + (x.website ? '<a href="' + esc(x.website) + '" target="_blank" rel="noopener noreferrer">' + ic('website') + esc(x.domain || 'Website') + '</a>' : '') + (x.email ? '<span title="' + esc(x.email) + '">' + ic('mail') + esc(x.email) + '</span>' : '<span>' + ic('mail') + 'No email yet</span>');
    var liB = x.li ? '<div class="ins__b li"><h4>' + ic('linkedin') + 'LinkedIn</h4>' + (li.headline ? '<p class="pos">' + esc(li.headline) + '</p>' : '') + ((li.signals || []).length ? '<ul>' + li.signals.slice(0, 4).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="tiny mut" style="margin:0">No LinkedIn data found.</p>') + ((li.red_flags || []).length ? '<p class="tiny" style="margin:6px 0 0;color:#ffb0a8">' + esc(li.red_flags.join('; ')) + '</p>' : '') + '</div>' : '';
    var webB = x.web ? '<div class="ins__b web"><h4>' + ic('website') + 'Website audit</h4>' + (w.positioning ? '<p class="pos">' + esc(w.positioning) + '</p>' : '') + ((w.offers || []).length ? '<p class="tiny mut" style="margin:0 0 5px">Sells: ' + esc(w.offers.join(', ')) + '</p>' : '') + ((w.gaps || []).length ? '<ul>' + w.gaps.slice(0, 4).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="tiny mut" style="margin:0">' + (w.status === 'ok' ? 'No clear gaps found.' : 'Status: ' + esc(w.status)) + '</p>') + '</div>' : '';
    var act = x.st === 'review' ? '<button class="b b--ok b--sm" data-dec="approve" data-rk="' + x.rk + '">' + ic('check') + 'Approve</button><button class="b b--d b--sm" data-dec="reject" data-rk="' + x.rk + '">' + ic('x') + 'Reject</button>' :
      (x.st === 'approved' || x.st === 'rejected') ? '<span class="lead__st grow">' + (x.st === 'approved' ? 'Approved' : 'Rejected') + (x.reviewed_by ? ' by ' + esc(x.reviewed_by) : '') + '</span><button class="b b--sm" data-dec="undo" data-rk="' + x.rk + '">' + ic('undo') + 'Undo</button>' :
        x.st === 'reserve' ? '<button class="b b--sm" data-dec="undo" data-rk="' + x.rk + '">' + ic('review') + 'Move to review</button>' : '';
    if (x.st === 'drop') return '<article class="lead"><div class="lead__top"><div style="min-width:0"><h3>' + esc(x.name || x.company || 'Unknown') + '</h3><div class="lead__who">' + esc([x.title, x.company, x.location].filter(Boolean).join(' · ')) + '</div></div></div><div class="why"><span class="flag">Discarded: ' + esc(x.drop) + '</span></div></article>';
    return '<article class="lead" data-card="' + x.rk + '"><div class="lead__top"><div class="ring t' + (x.tier || 'C') + '" style="--v:' + (x.score || 0) + '" title="Fit score ' + (x.score || 0) + ' of 100"><b>' + (x.score == null ? '–' : x.score) + '</b></div><div style="min-width:0;flex:1"><h3>' + esc(x.name || 'Unknown') + '</h3><div class="lead__who">' + esc([x.title, x.company].filter(Boolean).join(' at ')) + (x.location ? ' · ' + esc(x.location) : '') + '</div><div class="lead__links">' + links + '</div></div>' + (x.tier ? '<span class="tier ' + x.tier + '" title="Tier ' + x.tier + '">' + x.tier + '</span>' : '') + '</div>' +
      (x.summary ? '<p class="lead__sum">' + esc(x.summary) + '</p>' : '') + ((liB || webB) ? '<div class="ins">' + liB + webB + '</div>' : '') +
      '<div class="why">' + (x.why || []).map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + (x.flags || []).map(function (s) { return '<span class="flag">' + esc(s) + '</span>'; }).join('') + '</div>' + (act ? '<div class="lead__act">' + act + '</div>' : '') + '</article>';
  }
  async function loadReview(more) {
    var rv = S.rv; if (!more) { rv.offset = 0; rv.list = []; }
    var q = '?st=' + rv.st + '&limit=30&offset=' + rv.offset + (rv.tier ? '&tier=' + rv.tier : '') + (rv.q ? '&q=' + encodeURIComponent(rv.q) : '');
    var r = await api('/c/' + S.cid + '/review' + q); rv.total = r.total; rv.list = rv.list.concat(r.leads); rv.offset += r.leads.length;
  }
  async function vReview() {
    var c = C(); var rv = S.rv;
    main.innerHTML = drawTabs() + '<div class="loading"><span class="spin"></span> Loading leads…</div>';
    try { await loadReview(false); } catch (e) { main.innerHTML = drawTabs() + '<div class="note note--warn">' + ic('warn') + esc(e.message) + '</div>'; return; }
    if (tab() !== 'review') return;
    var tabsH = '<div class="tabs" style="margin:0">' + RV_TABS.map(function (t) { return '<button class="tab' + (rv.st === t[0] ? ' on' : '') + '" data-rvst="' + t[0] + '">' + t[1] + ' <span class="tiny mut">' + fmt(rvCount(c, t[0])) + '</span></button>'; }).join('') + '</div>';
    main.innerHTML = drawTabs() + '<div class="rv-tools">' + tabsH + '</div>' +
      '<div class="rv-tools"><div class="grow" style="position:relative;min-width:200px"><input class="in" id="rvQ" placeholder="Search name, company, title or website" value="' + esc(rv.q) + '" aria-label="Search leads" /></div>' +
      '<select class="sel" id="rvTier" style="width:auto" aria-label="Tier"><option value="">All tiers</option><option value="A"' + (rv.tier === 'A' ? ' selected' : '') + '>Tier A (75+)</option><option value="B"' + (rv.tier === 'B' ? ' selected' : '') + '>Tier B (60–74)</option><option value="C"' + (rv.tier === 'C' ? ' selected' : '') + '>Tier C</option></select>' +
      (rv.st === 'review' && rv.total ? '<button class="b" id="bulkB">' + ic('check') + 'Approve many</button>' : '') +
      (rv.st === 'approved' && rv.total ? '<button class="b b--p" id="sendB2">' + ic('send') + 'Send to Leads System</button>' : '') +
      '<a class="b" href="/api/arena/c/' + S.cid + '/export.csv?st=' + rv.st + '" download>' + ic('download') + 'CSV</a></div>' +
      (rv.st === 'review' ? '<p class="small mut" style="margin:-4px 0 14px">Nothing is contacted from here. Approved leads go to the Leads System only when you send them, and campaigns there still need your approval.</p>' : '') +
      (rv.list.length ? '<div class="rv-grid" id="rvGrid">' + rv.list.map(leadCard).join('') + '</div>' + (rv.list.length < rv.total ? '<div class="pager"><button class="b" id="rvMore">Show more (' + fmt(rv.total - rv.list.length) + ' left)</button></div>' : '') :
        '<div class="empty"><span class="agent__ic" style="display:grid">' + ic('review') + '</span><b>' + (rv.st === 'review' ? 'Nothing to review yet' : 'Nothing here') + '</b>' + (rv.st === 'review' ? 'When a run finishes, the Leading AI puts the best leads here as summary cards.' : '') + '</div>');
    $$('[data-rvst]').forEach(function (b) { b.onclick = function () { rv.st = b.dataset.rvst; vReview(); }; });
    var qT; $('#rvQ').addEventListener('input', function () { clearTimeout(qT); var v = this.value; qT = setTimeout(function () { rv.q = v.trim(); vReview().then(function () { var q = $('#rvQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 400); });
    $('#rvTier').onchange = function () { rv.tier = this.value; vReview(); };
    var more = $('#rvMore'); if (more) more.onclick = async function () { busy(more, true); await loadReview(true); vReviewGridOnly(); };
    var bb = $('#bulkB'); if (bb) bb.onclick = bulkApprove;
    var sb = $('#sendB2'); if (sb) sb.onclick = sendToLeads;
  }
  function vReviewGridOnly() { var rv = S.rv; var g = $('#rvGrid'); if (!g) return vReview(); g.innerHTML = rv.list.map(leadCard).join(''); var p = $('.pager'); if (p) { if (rv.list.length < rv.total) p.innerHTML = '<button class="b" id="rvMore">Show more (' + fmt(rv.total - rv.list.length) + ' left)</button>'; else p.remove(); var m = $('#rvMore'); if (m) m.onclick = async function () { busy(m, true); await loadReview(true); vReviewGridOnly(); }; } }
  async function decide(rk, d, el) {
    var card = el.closest('.lead'); busy(el, true);
    try {
      var r = await api('/c/' + S.cid + '/review', { method: 'POST', body: { ids: [rk], decision: d } });
      var c = C(); if (c && r.counts) c.counts = r.counts;
      card.classList.add('gone'); setTimeout(function () { card.remove(); S.rv.list = S.rv.list.filter(function (x) { return x.rk !== rk; }); S.rv.total--; $$('[data-rvst]').forEach(function (b) { var k = b.dataset.rvst; b.querySelector('.mut').textContent = fmt(rvCount(C(), k)); }); drawBar(); }, 300);
      var t = main.querySelector('.tabs .tab[data-tab="review"] .n'); if (t && C()) t.textContent = C().counts.review || '';
    } catch (e) { busy(el, false); toast(e.message, 'bad'); }
  }
  function bulkApprove() {
    var rv = S.rv;
    modal('<h2>Approve many</h2><p>Approve the best leads in your review queue at once. They are only sent to the Leads System when you press Send.</p><div class="fgrid"><div><label class="l" for="bkN">How many</label><input class="in" id="bkN" type="number" min="1" max="5000" value="' + Math.min(rv.total, 100) + '" /></div><div><label class="l" for="bkT">Which tier</label><select class="sel" id="bkT"><option value="">Any tier</option><option value="A">Tier A only</option><option value="B">Tier B only</option></select></div></div><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--ok" id="bkGo">' + ic('check') + 'Approve</button></div>', function (m, close) {
      m.querySelector('#bkGo').onclick = async function () {
        var b = this; busy(b, true);
        try { var r = await api('/c/' + S.cid + '/review', { method: 'POST', body: { decision: 'approve', top: parseInt(m.querySelector('#bkN').value, 10) || 0, tier: m.querySelector('#bkT').value } }); C().counts = r.counts; close(); toast('Approved ' + fmt(r.changed) + ' leads.', 'ok'); vReview(); drawBar(); }
        catch (e) { busy(b, false); toast(e.message, 'bad'); }
      };
    });
  }
  function sendToLeads() {
    var c = C();
    modal('<h2>Send to the Leads System</h2><p>Approved leads with an email go into a new list in your Leads System, with their fit score, tier, summary and website gaps as custom fields. Nobody is emailed until you approve a campaign there.</p><label class="l" for="lsName">List name</label><input class="in" id="lsName" value="' + esc('Arena: ' + c.name + ' ' + new Date().toISOString().slice(0, 10)) + '" /><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="lsGo">' + ic('send') + 'Send</button></div>', function (m, close) {
      m.querySelector('#lsGo').onclick = async function () {
        var b = this; busy(b, true);
        try { var r = await api('/c/' + S.cid + '/review/send', { method: 'POST', body: { list_name: m.querySelector('#lsName').value } }); close(); toast('Sent ' + fmt(r.sent) + ' leads to "' + r.list_name + '"' + (r.no_email ? '. ' + fmt(r.no_email) + ' have no email yet and stayed here.' : '.'), 'ok'); await pollLogs(); }
        catch (e) { busy(b, false); toast(e.message, 'bad'); }
      };
    });
  }

  // ---------- RECORDS ----------
  async function vRecords() {
    var c = C(); var n = c.counts;
    var lists = []; try { lists = (await api('/leads-lists')).lists || []; } catch (_) {}
    if (tab() !== 'records') return;
    var running = c.run.status === 'running';
    main.innerHTML = drawTabs() + '<div class="grid g2">' +
      '<div class="stack"><section class="card"><h2>' + ic('upload') + ' Add records</h2><p class="sub">CSV or JSON, as big as you like (147,000 rows is fine). Files are read on your device and sent in small parts. Duplicates are merged by email, LinkedIn URL, or name with company or website.</p>' +
      (running ? '<div class="note note--warn" style="margin-bottom:12px">' + ic('pause') + '<div>Pause the run before adding records.</div></div>' : '') +
      '<label class="drop" id="drop" tabindex="0"><input type="file" id="recFile" accept=".csv,.tsv,.txt,.json,.ndjson,text/csv,application/json" multiple hidden ' + (running ? 'disabled' : '') + ' /><span class="agent__ic" style="display:grid">' + ic('upload') + '</span><b>Drop files here or choose them</b><span class="small mut">Columns like name, title, company, website, email, LinkedIn URL, location, followers, last post and recent posts are understood automatically.</span></label>' +
      '<div id="upProg" hidden style="margin-top:14px"><div class="row small" style="margin-bottom:6px"><b id="upName" class="grow ell"></b><span id="upPct" class="mut"></span></div><div class="prog"><i id="upBar"></i></div><p class="tiny mut" id="upInfo" style="margin:8px 0 0"></p></div></section>' +
      '<section class="card"><h2>' + ic('send') + ' From the Leads System</h2><p class="sub">Bring in leads you already have. They are merged with the records here, never doubled.</p><div class="row"><select class="sel grow" id="lsList" aria-label="Leads System list"><option value="">All my leads</option>' + lists.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.name) + ' (' + fmt(l.count) + ')</option>'; }).join('') + '</select><button class="b b--p" id="lsGo" ' + (running ? 'disabled' : '') + '>Bring them in</button></div></section></div>' +
      '<div class="stack"><section class="card"><h2>' + ic('records') + ' The record pool</h2><p class="sub">Everything the agents work from in this community.</p><div class="kv"><div><b>' + fmt(c.total) + '</b><span>Records</span></div><div><b>' + fmt(n.raw || 0) + '</b><span>Not checked yet</span></div><div><b>' + fmt(passed(n)) + '</b><span>Passed the ICP</span></div><div><b>' + fmt(n.drop || 0) + '</b><span>Discarded</span></div></div>' +
      ((c.files || []).length ? '<h3 class="small" style="margin:18px 0 8px;color:var(--mut)">Added</h3><div class="files">' + c.files.slice().reverse().map(function (f) { return '<div class="file"><span class="agent__ic" style="display:grid">' + ic('records') + '</span><div class="grow" style="min-width:0"><b class="ell" style="display:block">' + esc(f.name) + '</b><span class="tiny mut">' + fmt(f.rows) + ' rows · ' + fmt(f.added) + ' new · ' + esc(f.by || '') + ' · ' + ago(f.at) + '</span></div></div>'; }).join('') + '</div>' : '') +
      '<div class="row" style="margin-top:16px"><button class="b b--sm" id="delDrop" ' + (running || !n.drop ? 'disabled' : '') + '>' + ic('trash') + 'Delete discarded records</button><button class="b b--d b--sm" id="clearPool" ' + (running || !c.total ? 'disabled' : '') + '>' + ic('trash') + 'Empty the pool</button></div><p class="hint">Deleting discarded records frees space. If the same people are uploaded again, they are simply checked again.</p></section></div></div>';
    var drop = $('#drop'); var inp = $('#recFile');
    ['dragenter', 'dragover'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (ev) { if (running) return toast('Pause the run first.', 'bad'); uploadFiles(Array.prototype.slice.call(ev.dataTransfer.files || [])); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
    inp.onchange = function () { var f = Array.prototype.slice.call(this.files || []); this.value = ''; uploadFiles(f); };
    $('#lsGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/c/' + S.cid + '/records/from-leads', { method: 'POST', body: { list_id: $('#lsList').value } }); toast(fmt(r.added) + ' new, ' + fmt(r.merged) + ' merged. The pool has ' + fmt(r.total) + ' records.', 'ok'); await refreshC(); vRecords(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    $('#delDrop').onclick = async function () { if (!(await confirmBox('Delete discarded records?', 'This removes ' + fmt(n.drop) + ' records that did not fit your ICP.', 'Delete', true))) return; try { var r = await api('/c/' + S.cid + '/discarded', { method: 'DELETE' }); toast('Deleted ' + fmt(r.deleted) + ' records.', 'ok'); await refreshC(); vRecords(); } catch (e) { toast(e.message, 'bad'); } };
    $('#clearPool').onclick = async function () { if (!(await confirmBox('Empty the pool?', 'This deletes all ' + fmt(c.total) + ' records in this community, including the review queue.', 'Empty it', true))) return; try { await api('/c/' + S.cid + '/records', { method: 'DELETE' }); toast('The pool is empty.', 'ok'); await refreshC(); vRecords(); } catch (e) { toast(e.message, 'bad'); } };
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
          var r = await api('/c/' + S.cid + '/records', { method: 'POST', body: { rows: rows, file: name, final: final, file_rows: tot.rows + rows.length, file_added: tot.added } });
          tot.rows += rows.length; tot.added += r.added || 0; tot.merged += r.merged || 0; tot.skipped += r.skipped || 0;
          if (final && r.total != null) tot.pool = r.total;
          set(name, pct, fmt(tot.rows) + ' rows sent · ' + fmt(tot.added) + ' new · ' + fmt(tot.merged) + (tot.merged === 1 ? ' duplicate' : ' duplicates') + ' merged' + (tot.skipped ? ' · ' + fmt(tot.skipped) + ' empty rows skipped' : ''));
          if (r.full) toast('The pool is full (250,000 records). Some rows were skipped.', 'bad');
        };
        if (isJson) {
          var data; try { data = JSON.parse(text); } catch (_) { data = text.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); }
          if (!Array.isArray(data)) data = data && (data.rows || data.records || data.data || data.leads || data.items || data.results) || [];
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
    S.busyUpload = false; await refreshC(); await pollLogs(); if (tab() === 'records') vRecords();
  }

  // ---------- ICP ----------
  var ICP_LISTS = [['roles', 'Roles or titles to target', 'e.g. founder, life coach — press Enter after each'], ['roles_not', 'Roles to leave out', 'e.g. intern, recruiter'], ['industries', 'Industries or niches', 'e.g. coaching, wellness'], ['countries', 'Countries or regions', 'e.g. United States, UK'], ['keywords', 'Words that should appear', 'e.g. program, podcast'], ['keywords_not', 'Words that rule a lead out', 'e.g. agency, franchise']];
  async function vIcp() {
    var full; try { full = (await api('/c/' + S.cid)).community; putC(full); } catch (e) { main.innerHTML = drawTabs() + '<div class="note note--warn">' + esc(e.message) + '</div>'; return; }
    if (tab() !== 'icp') return;
    var icp = full.icp;
    var tagsH = function (k, label, ph) { return '<div class="' + (k === 'roles' || k === 'countries' ? '' : '') + '"><label class="l" for="t_' + k + '">' + label + '</label><div class="tags" data-tags="' + k + '">' + (icp[k] || []).map(function (v) { return '<span class="' + (/_not$/.test(k) ? 'neg' : '') + '">' + esc(v) + '<button type="button" aria-label="Remove ' + esc(v) + '">×</button></span>'; }).join('') + '<input id="t_' + k + '" placeholder="' + esc(ph) + '" /></div></div>'; };
    main.innerHTML = drawTabs() + (full.icp_empty ? '<div class="empty-icp"><span class="agent__ic" style="display:grid">' + ic('icp') + '</span><div><b style="display:block">Your ICP is empty</b><span class="small mut">The Arena never guesses who your ideal client is. Fill in what matters to you; anything left empty is not used as a filter. You can also tell the Leading AI in the chat.</span></div></div>' : '') +
      '<form id="icpF" class="grid g2"><section class="card"><h2>' + ic('icp') + ' Who fits</h2><p class="sub">The ICP Filters check every record against these with free rules. The Leading AI uses them again for the final check.</p><div class="stack">' + ICP_LISTS.map(function (x) { return tagsH(x[0], x[1], x[2]); }).join('') + '</div></section>' +
      '<div class="stack"><section class="card"><h2>' + ic('filter') + ' Must-haves</h2><p class="sub">Switch on only what you really need.</p><div class="stack" style="gap:4px">' +
      [['must_website', 'Must have a working website'], ['must_linkedin', 'Must have a LinkedIn profile'], ['must_email', 'Must have an email'], ['decision_makers', 'Decision makers only (owners, founders, executives)']].map(function (x) { return '<label class="sw"><input type="checkbox" name="' + x[0] + '"' + (icp[x[0]] ? ' checked' : '') + ' /><i></i>' + x[1] + '</label>'; }).join('') + '</div>' +
      '<div class="fgrid" style="margin-top:14px"><div><label class="l" for="i_smin">Company size from</label><input class="in" id="i_smin" name="size_min" type="number" min="0" placeholder="Any" value="' + (icp.size_min == null ? '' : icp.size_min) + '" /></div><div><label class="l" for="i_smax">Company size up to</label><input class="in" id="i_smax" name="size_max" type="number" min="0" placeholder="Any" value="' + (icp.size_max == null ? '' : icp.size_max) + '" /></div>' +
      '<div><label class="l" for="i_act">Posted on LinkedIn within (days)</label><input class="in" id="i_act" name="active_days" type="number" min="0" placeholder="Any" value="' + (icp.active_days || '') + '" /></div><div><label class="l" for="i_fol">At least this many followers</label><input class="in" id="i_fol" name="min_followers" type="number" min="0" placeholder="Any" value="' + (icp.min_followers || '') + '" /></div></div></section>' +
      '<section class="card"><h2>' + ic('edit') + ' Notes for the AI</h2><p class="sub">In your own words. Used when an agent runs on your AI key or an outside agent. The free rules use the fields above.</p><textarea class="ta" name="summary" placeholder="Describe your ideal client in your own words (optional)">' + esc(icp.summary || '') + '</textarea></section>' +
      '<div class="row"><button class="b b--p" id="icpSave">' + ic('check') + 'Save ICP</button><button type="button" class="b b--g" id="icpClear">Clear everything</button><span class="small mut" id="icpMsg"></span></div></div></form>';
    $$('[data-tags]').forEach(function (box) {
      var k = box.dataset.tags; var input = box.querySelector('input');
      var add = function (v) { v.split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 1; }).forEach(function (x) { if ($$('span', box).some(function (s) { return s.firstChild.textContent.toLowerCase() === x.toLowerCase(); })) return; var s = document.createElement('span'); if (/_not$/.test(k)) s.className = 'neg'; s.innerHTML = esc(x) + '<button type="button" aria-label="Remove ' + esc(x) + '">×</button>'; box.insertBefore(s, input); }); input.value = ''; };
      box.addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') { e.target.parentNode.remove(); } else input.focus(); });
      input.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ',') && input.value.trim()) { e.preventDefault(); add(input.value); } else if (e.key === 'Enter') e.preventDefault(); else if (e.key === 'Backspace' && !input.value) { var l = $$('span', box).pop(); if (l) l.remove(); } });
      input.addEventListener('blur', function () { if (input.value.trim()) add(input.value); });
      input.addEventListener('paste', function () { setTimeout(function () { if (/[,;\n]/.test(input.value)) add(input.value); }, 0); });
    });
    var collect = function () {
      var f = $('#icpF'); var o = {};
      $$('[data-tags]').forEach(function (box) { var inp = box.querySelector('input'); var extra = inp.value.trim(); o[box.dataset.tags] = $$('span', box).map(function (s) { return s.firstChild.textContent; }).concat(extra ? [extra] : []); });
      ['must_website', 'must_linkedin', 'must_email', 'decision_makers'].forEach(function (k) { o[k] = f.elements[k].checked; });
      ['size_min', 'size_max'].forEach(function (k) { o[k] = f.elements[k].value === '' ? null : f.elements[k].value; });
      o.active_days = f.elements.active_days.value || 0; o.min_followers = f.elements.min_followers.value || 0; o.summary = f.elements.summary.value;
      return o;
    };
    $('#icpF').addEventListener('submit', async function (e) { e.preventDefault(); var b = $('#icpSave'); busy(b, true); try { var r = await api('/c/' + S.cid, { method: 'PUT', body: { icp: collect() } }); putC(r.community); busy(b, false); toast('ICP saved.', 'ok'); vIcp(); drawBar(); } catch (err) { busy(b, false); toast(err.message, 'bad'); } });
    $('#icpClear').onclick = async function () { if (!(await confirmBox('Clear the ICP?', 'Every field is emptied. A run cannot start until you set it again.', 'Clear it', true))) return; var empty = { summary: '', size_min: null, size_max: null, active_days: 0, min_followers: 0, must_website: false, must_linkedin: false, must_email: false, decision_makers: false }; ICP_LISTS.forEach(function (x) { empty[x[0]] = []; }); try { var r = await api('/c/' + S.cid, { method: 'PUT', body: { icp: empty } }); putC(r.community); vIcp(); } catch (err) { toast(err.message, 'bad'); } };
  }

  // ---------- TEAM ----------
  function presetOf(c) {
    var e = function (r) { return ((c.engines || {})[r] || {}).engine || 'builtin'; };
    if (e('lead') === 'builtin' && e('linkedin') === 'builtin' && e('website') === 'builtin') return 'free';
    if (e('lead') === 'model' && e('linkedin') === 'builtin' && e('website') === 'builtin') return 'hybrid';
    if (e('lead') === 'model' && e('linkedin') === 'model' && e('website') === 'model') return 'full';
    if (e('linkedin') === 'external' && e('website') === 'external') return 'outside';
    return '';
  }
  function engineVal(e) { e = e || {}; return e.engine === 'model' ? 'model:' + (e.provider || 'openai') : e.engine || 'builtin'; }
  function savedProvider() { var p = S.st.providers; return Object.keys(p).filter(function (k) { return p[k].saved; })[0] || 'openai'; }
  async function vTeam() {
    var c = C(); var t = c.team; var provs = S.st.providers; var pre = presetOf(c);
    var engSel = function (role) {
      if (role === 'icp' || role === 'enrich') return '<span class="chip nodot" title="Runs on every record, so it stays free">Free rules</span>';
      var v = engineVal(c.engines[role]);
      return '<select class="sel" data-eng="' + role + '" aria-label="How the ' + ROLE_ONE[role] + ' thinks"><option value="builtin"' + (v === 'builtin' ? ' selected' : '') + '>Free rules</option>' + Object.keys(provs).map(function (k) { return '<option value="model:' + k + '"' + (v === 'model:' + k ? ' selected' : '') + '>' + esc(provs[k].name) + (provs[k].saved ? '' : ' (no key yet)') + '</option>'; }).join('') + '<option value="external"' + (v === 'external' ? ' selected' : '') + '>Outside agents (Arena key)</option></select>';
    };
    var roleRow = function (r) {
      var n = t[r]; var min = r === 'lead' ? 1 : r === 'icp' ? 1 : 0; var max = r === 'lead' ? 1 : 30;
      return '<div class="role r-' + r + '"><span class="agent__ic" style="display:grid">' + ic(ROLE_IC[r]) + '</span><div style="min-width:0"><h3>' + (r === 'lead' ? 'Leading AI' : ROLE_NAME[r]) + '</h3><p>' + ROLE_DESC[r] + '</p></div><div class="role__ctl">' + (r === 'lead' ? '<span class="chip nodot">Always 1</span>' : '<div class="step"><button type="button" data-st="' + r + '" data-d="-1" aria-label="One fewer"' + (n <= min ? ' disabled' : '') + '>−</button><b>' + n + '</b><button type="button" data-st="' + r + '" data-d="1" aria-label="One more"' + (n >= max || c.agents.length >= 60 ? ' disabled' : '') + '>+</button></div>') + engSel(r) + '</div></div>';
    };
    var PRE = [['free', 'Free', 'Rules only. Costs nothing. Good for big pools.'], ['hybrid', 'Hybrid', 'Free rules for the bulk, your AI key for the Leading AI on the shortlist.'], ['full', 'Full AI', 'Your AI key for the Leading AI, LinkedIn and website agents.'], ['outside', 'Outside agents', 'Your own AI agents do the research with an Arena key.']];
    main.innerHTML = drawTabs() + '<div class="stack">' +
      '<section class="card"><h2>' + ic('bolt') + ' How the agents think</h2><p class="sub">Pick a starting point, then fine-tune each role below.</p><div class="presets">' + PRE.map(function (p) { return '<button type="button" class="preset' + (pre === p[0] ? ' on' : '') + '" data-pre="' + p[0] + '"><b>' + p[1] + '</b><span>' + p[2] + '</span></button>'; }).join('') + '</div>' + (c.cost ? costHtml(c) : '') +
      (Object.keys(provs).some(function (k) { return provs[k].saved; }) ? '' : '<div class="note" style="margin-top:12px">' + ic('key') + '<div>No AI keys saved yet. ' + (S.me.admin ? 'Add your OpenAI, Claude, Gemini or Groq key in <a href="#settings">Settings</a> to use Hybrid or Full AI.' : 'The admin can add an AI key in Settings.') + '</div></div>') + '</section>' +
      '<section class="card"><div class="row" style="margin-bottom:12px"><h2 class="grow">' + ic('team') + ' The team</h2><span class="chip nodot">' + c.agents.length + ' agents (2–60)</span></div><div class="roles">' + ['lead', 'linkedin', 'website', 'icp', 'enrich'].map(roleRow).join('') + '</div></section>' +
      '<div class="grid g2"><section class="card"><h2>' + ic('icp') + ' Run settings</h2><div class="fgrid" style="margin-top:12px"><div><label class="l" for="tTarget">Qualified leads to find</label><input class="in" id="tTarget" type="number" min="1" max="100000" value="' + c.target + '" /><p class="hint">The top ones go to your review queue.</p></div><div><label class="l" for="tMax">Most records to deep-check</label><input class="in" id="tMax" type="number" min="10" value="' + c.max_checks + '" /><p class="hint">A safety limit for time and AI costs.</p></div></div>' +
      '<label class="sw" style="margin-top:10px"><input type="checkbox" id="tPub"' + (c.public_li ? ' checked' : '') + ' /><i></i>Free public LinkedIn search for the shortlist</label><div class="row" style="margin-top:6px"><label class="l" for="tCap" style="margin:0">Up to</label><input class="in" id="tCap" type="number" min="0" max="300" value="' + c.lookups_cap + '" style="width:110px" /><span class="small mut">people a run, only those with no LinkedIn data in your file</span></div><div class="row" style="margin-top:14px"><button class="b b--p" id="tSave">' + ic('check') + 'Save settings</button></div></section>' +
      '<section class="card"><h2>' + ic('clone') + ' Community</h2><div class="fgrid" style="margin-top:12px"><div><label class="l" for="cName">Name</label><input class="in" id="cName" value="' + esc(c.name) + '" /></div><div><label class="l" for="cProj">Project</label><input class="in" id="cProj" value="' + esc(c.project || '') + '" placeholder="What is this team for?" /></div></div><div class="row" style="margin-top:14px"><button class="b" id="cSave">' + ic('check') + 'Save</button><button class="b" id="cClone">' + ic('clone') + 'Clone</button><button class="b b--d" id="cDel">' + ic('trash') + 'Delete</button></div><p class="hint">A clone copies the team, the ICP and (if you want) the records, so two teams can run side by side. Communities in the same Arena share website findings, so a site is never audited twice.</p></section></div></div>';
    var put = async function (body, msg) { try { var r = await api('/c/' + S.cid, { method: 'PUT', body: body }); putC(r.community); if (msg) toast(msg, 'ok'); vTeam(); drawBar(); drawRail(); } catch (e) { toast(e.message, 'bad'); } };
    $$('[data-st]').forEach(function (b) { b.onclick = function () { var r = b.dataset.st; var o = {}; o[r] = C().team[r] + Number(b.dataset.d); put({ team: o }); }; });
    $$('[data-eng]').forEach(function (s) { s.onchange = function () { var v = s.value; var o = {}; o[s.dataset.eng] = v.indexOf('model:') === 0 ? { engine: 'model', provider: v.slice(6) } : { engine: v }; put({ engines: o }, 'Saved.'); }; });
    $$('[data-pre]').forEach(function (b) { b.onclick = function () { var p = b.dataset.pre; var sp = savedProvider(); var m = { engine: 'model', provider: sp }; var f = { engine: 'builtin' }; var x = { engine: 'external' }; var eng = p === 'free' ? { lead: f, linkedin: f, website: f } : p === 'hybrid' ? { lead: m, linkedin: f, website: f } : p === 'full' ? { lead: m, linkedin: m, website: m } : { lead: f, linkedin: x, website: x }; put({ engines: eng }, 'Saved.'); }; });
    $('#tSave').onclick = function () { put({ target: $('#tTarget').value, max_checks: $('#tMax').value, public_li: $('#tPub').checked, lookups_cap: $('#tCap').value }, 'Saved.'); };
    $('#cSave').onclick = function () { put({ name: $('#cName').value, project: $('#cProj').value }, 'Saved.'); };
    $('#cClone').onclick = function () {
      modal('<h2>Clone this community</h2><p>Same agents, engines and ICP. Run both in parallel, for example with a different ICP or project.</p><label class="l" for="clN">Name</label><input class="in" id="clN" value="' + esc(c.name + ' B') + '" /><label class="sw" style="margin-top:10px"><input type="checkbox" id="clR" checked /><i></i>Copy the records too</label><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="clGo">' + ic('clone') + 'Clone</button></div>', function (m, close) {
        m.querySelector('#clGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/c/' + S.cid + '/clone', { method: 'POST', body: { name: m.querySelector('#clN').value, records: m.querySelector('#clR').checked } }); close(); await loadState(); S.cid = r.community.id; save(); S.chat = []; S.logs = []; S.lastChat = 0; S.lastLog = 0; await pollLogs(); toast('Cloned.', 'ok'); render(); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
      });
    };
    $('#cDel').onclick = async function () { if (!(await confirmBox('Delete "' + c.name + '"?', 'Its records, review queue and agents are deleted. This cannot be undone.', 'Delete', true))) return; try { await api('/c/' + S.cid, { method: 'DELETE' }); await loadState(); pickComm(S.aid); render(); toast('Deleted.', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
  }

  // ---------- LOGS ----------
  function vLogs() {
    var f = S.logF; var all = S.olderLogs.concat(S.logs.concat(S.chat).sort(function (a, b) { return a.id - b.id; }));
    var seen = {}; all = all.filter(function (l) { if (seen[l.id]) return false; seen[l.id] = 1; return true; });
    var agents = []; all.forEach(function (l) { if (l.frm && agents.indexOf(l.frm) < 0) agents.push(l.frm); });
    var list = all.filter(function (l) { return (!f.kind || l.kind === f.kind) && (!f.agent || l.frm === f.agent) && (!f.q || (l.txt + ' ' + l.frm).toLowerCase().indexOf(f.q.toLowerCase()) >= 0); }).reverse();
    var KINDS = [['', 'All'], ['finding', 'Findings'], ['decision', 'Decisions'], ['task', 'Tasks'], ['work', 'Work'], ['chat', 'Chat'], ['review', 'Review'], ['error', 'Problems'], ['system', 'Changes'], ['bus', 'Outside agents']];
    main.innerHTML = drawTabs() + '<section class="card"><div class="row" style="margin-bottom:12px"><h2 class="grow">' + ic('logs') + ' Inter-agent log</h2><span class="tiny mut">Every message on this Arena\'s shared bus, newest first. Findings carry their JSON.</span></div>' +
      '<div class="rv-tools"><select class="sel" id="lgK" style="width:auto" aria-label="Kind">' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (f.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select><select class="sel" id="lgA" style="width:auto" aria-label="Agent"><option value="">Every agent</option>' + agents.map(function (a) { return '<option' + (f.agent === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select><input class="in grow" id="lgQ" placeholder="Search the log" value="' + esc(f.q) + '" style="min-width:180px" /></div>' +
      '<div class="logs logs--full">' + (list.length ? list.map(logHtml).join('') : '<p class="mut small">Nothing here yet.</p>') + '</div>' + (all.length ? '<div class="pager"><button class="b" id="lgOld">Load older</button></div>' : '') + '</section>';
    $('#lgK').onchange = function () { f.kind = this.value; vLogs(); };
    $('#lgA').onchange = function () { f.agent = this.value; vLogs(); };
    var qT; $('#lgQ').oninput = function () { var v = this.value; clearTimeout(qT); qT = setTimeout(function () { f.q = v; vLogs(); var q = $('#lgQ'); q.focus(); q.setSelectionRange(v.length, v.length); }, 300); };
    var old = $('#lgOld'); if (old) old.onclick = async function () { busy(old, true); var first = all.length ? all[0].id : 0; try { var r = await api('/logs?aid=' + S.aid + '&cid=' + S.cid + '&before=' + first + '&limit=200'); if (!r.logs.length) { toast('That is everything.'); busy(old, false); old.remove(); return; } S.olderLogs = r.logs.concat(S.olderLogs); vLogs(); } catch (e) { busy(old, false); toast(e.message, 'bad'); } };
  }

  // ---------- SETTINGS ----------
  function vSettings() {
    var st = S.st; var a = A(); var adm = S.me.admin;
    var origin = location.origin;
    var apiDoc = '# Your outside agent, with an Arena key\nAuthorization: Bearer fda_…\n\nGET  ' + origin + '/api/arena/agent/state\nGET  ' + origin + '/api/arena/agent/tasks?cid=<community>&role=website&n=25\nPOST ' + origin + '/api/arena/agent/findings\n     { "cid": "…", "role": "website",\n       "items": [{ "rk": "…", "findings": { "status": "ok", "positioning": "…",\n                   "offers": ["…"], "gaps": ["…"], "score": 80 } }] }\nPOST ' + origin + '/api/arena/agent/message  { "cid": "…", "text": "…" }\nPOST ' + origin + '/api/arena/agent/command  { "cid": "…", "text": "start the run" }\n\n# roles: linkedin, website, lead (set that role to "Outside agents" in Team)';
    main.innerHTML = drawTabs() + '<div class="stack">' +
      '<section class="card"><h2>' + ic('edit') + ' This Arena</h2><div class="fgrid" style="margin-top:12px"><div><label class="l" for="aName">Name</label><input class="in" id="aName" value="' + esc(a.name) + '" /></div><div><label class="l" for="aAbout">What it is for</label><input class="in" id="aAbout" value="' + esc(a.about || '') + '" placeholder="Optional" /></div></div><div class="row" style="margin-top:14px"><button class="b b--p" id="aSave">' + ic('check') + 'Save</button>' + (adm && st.arenas.length > 1 ? '<button class="b b--d" id="aDel">' + ic('trash') + 'Delete this Arena</button>' : '') + '</div></section>' +
      (adm ? '<section class="card"><h2>' + ic('key') + ' Your AI keys</h2><p class="sub">Used only when you pick an AI engine in Team, and for writing out uploaded voice notes (OpenAI or Groq). Keys are encrypted on the server and never shown again. Your provider bills your key directly.</p><div class="prov">' + Object.keys(st.providers).map(function (k) {
        var p = st.providers[k];
        return '<div class="pv" data-prov="' + k + '"><h3>' + esc(p.name) + (p.saved ? '<span class="chip c-ok">Saved ••••' + esc(p.last4) + '</span>' : '<span class="chip nodot">Not set</span>') + '</h3><input class="in" type="password" autocomplete="off" placeholder="' + (p.saved ? 'Paste a new key to replace it' : 'Paste your ' + esc(p.name) + ' API key') + '" data-k /><div class="row"><input class="in grow" data-m value="' + esc(p.model) + '" aria-label="Model" title="Model name" /><button class="b b--p b--sm" data-save>Save</button>' + (p.saved ? '<button class="b b--sm" data-test>Test</button><button class="b b--g b--sm b--ic" data-rm aria-label="Remove key">' + ic('trash') + '</button>' : '') + '</div></div>';
      }).join('') + '</div></section>' +
        '<section class="card"><h2>' + ic('bolt') + ' Arena keys for outside agents</h2><p class="sub">Give your own AI agents (for example a GPT, Claude or n8n agent) a key so they can pick up tasks, send findings and talk on the bus. Set a role to "Outside agents" in Team.</p><div class="row"><input class="in grow" id="kName" placeholder="Name, e.g. My research GPT" style="min-width:180px" /><select class="sel" id="kScope" style="width:auto"><option value="">All Arenas</option>' + st.arenas.map(function (x) { return '<option value="' + x.id + '">Only ' + esc(x.name) + '</option>'; }).join('') + '</select><button class="b b--p" id="kNew">' + ic('plus') + 'Create key</button></div><div id="kShow"></div>' +
        '<div class="list" style="margin-top:14px">' + (st.keys || []).map(function (k) { var sc = k.aid ? (st.arenas.filter(function (x) { return x.id === k.aid; })[0] || {}).name : 'All Arenas'; return '<div class="li-row"><span class="agent__ic" style="display:grid;width:34px;height:34px">' + ic('key') + '</span><div class="grow" style="min-width:0"><b>' + esc(k.name) + '</b><div class="tiny mut">fda_…' + esc(k.last4) + ' · ' + esc(sc || '') + ' · ' + (k.used_at ? 'used ' + ago(k.used_at) : 'not used yet') + '</div></div><button class="b b--d b--sm" data-revoke="' + k.id + '">Revoke</button></div>'; }).join('') + '</div>' +
        '<details style="margin-top:14px"><summary class="b b--sm" style="display:inline-flex">' + ic('logs') + 'How outside agents connect</summary><pre class="code" style="margin-top:10px">' + esc(apiDoc) + '</pre></details></section>' +
        '<section class="card"><h2>' + ic('hook') + ' Webhook for "' + esc(a.name) + '"</h2><p class="sub">The Arena calls this address when a run starts and when leads are ready to review. Each call is signed so you can check it came from here.</p><div class="row"><input class="in grow" id="whUrl" placeholder="https://your-server.com/arena-events" value="' + esc(a.webhook ? a.webhook.url : '') + '" style="min-width:220px" /><button class="b b--p" id="whSave">Save</button>' + (a.webhook ? '<button class="b b--g" id="whRm">Remove</button>' : '') + '</div><div id="whShow"></div></section>' : '<div class="note">' + ic('lock') + '<div>AI keys, Arena keys and webhooks are managed by the admin.</div></div>') +
      '<div class="note">' + ic('shield') + '<div><b>Who can use the Arena:</b> you' + (adm ? ' and the workers you allowed in Leads System → Team (same switch, no code needed for them)' : ', because the admin allowed you') + '. LinkedIn is never signed in to: the agents use your uploaded data and free public search only.</div></div></div>';
    $('#aSave').onclick = async function () { try { await api('/arenas/' + S.aid, { method: 'PUT', body: { name: $('#aName').value, about: $('#aAbout').value } }); await loadState(); render(); toast('Saved.', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
    var ad = $('#aDel'); if (ad) ad.onclick = async function () { if (!(await confirmBox('Delete "' + a.name + '"?', 'Every community, record and log in this Arena is deleted. This cannot be undone.', 'Delete', true))) return; try { await api('/arenas/' + S.aid, { method: 'DELETE' }); await loadState(); S.aid = S.st.arenas[0].id; pickComm(S.aid); render(); } catch (e) { toast(e.message, 'bad'); } };
    if (!adm) return;
    $$('[data-prov]').forEach(function (box) {
      var p = box.dataset.prov;
      box.querySelector('[data-save]').onclick = async function () { var b = this; busy(b, true); try { await api('/providers/' + p, { method: 'PUT', body: { key: box.querySelector('[data-k]').value.trim(), model: box.querySelector('[data-m]').value.trim() } }); await loadState(); vSettings(); toast('Saved.', 'ok'); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
      var t = box.querySelector('[data-test]'); if (t) t.onclick = async function () { busy(t, true); try { await api('/providers/' + p + '/test', { method: 'POST' }); busy(t, false); toast('The key works.', 'ok'); } catch (e) { busy(t, false); toast(e.message, 'bad'); } };
      var rm = box.querySelector('[data-rm]'); if (rm) rm.onclick = async function () { if (!(await confirmBox('Remove this key?', 'Agents set to this provider will stop until you add a key or switch them to free rules.', 'Remove', true))) return; try { await api('/providers/' + p, { method: 'PUT', body: { clear: true } }); await loadState(); vSettings(); } catch (e) { toast(e.message, 'bad'); } };
    });
    $('#kNew').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/keys', { method: 'POST', body: { name: $('#kName').value, aid: $('#kScope').value } }); await loadState(); vSettings(); $('#kShow').innerHTML = '<div class="note note--ok" style="margin-top:12px">' + ic('key') + '<div style="min-width:0;flex:1"><b>Copy your key now. It is shown only once.</b><div class="keybox" style="margin-top:8px"><span class="grow">' + esc(r.key) + '</span><button class="b b--sm" id="kCopy">' + ic('copy') + 'Copy</button></div></div></div>'; $('#kCopy').onclick = function () { navigator.clipboard.writeText(r.key).then(function () { toast('Copied.', 'ok'); }); }; } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    $$('[data-revoke]').forEach(function (b) { b.onclick = async function () { if (!(await confirmBox('Revoke this key?', 'Agents using it stop working straight away.', 'Revoke', true))) return; try { await api('/keys/' + b.dataset.revoke, { method: 'DELETE' }); await loadState(); vSettings(); } catch (e) { toast(e.message, 'bad'); } }; });
    $('#whSave').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/arenas/' + S.aid, { method: 'PUT', body: { webhook: { url: $('#whUrl').value.trim() } } }); await loadState(); vSettings(); if (r.secret) { $('#whShow').innerHTML = '<div class="note note--ok" style="margin-top:12px">' + ic('key') + '<div style="min-width:0;flex:1"><b>Signing secret (shown once)</b><div class="keybox" style="margin-top:8px"><span class="grow">' + esc(r.secret) + '</span></div><p class="tiny" style="margin:8px 0 0">' + esc(r.note) + '</p></div></div>'; } else toast('Saved.', 'ok'); } catch (e) { busy(b, false); toast(e.message, 'bad'); } };
    var wr = $('#whRm'); if (wr) wr.onclick = async function () { try { await api('/arenas/' + S.aid, { method: 'PUT', body: { webhook: { url: '' } } }); await loadState(); vSettings(); } catch (e) { toast(e.message, 'bad'); } };
  }

  // ---------- data, polling and the run loop ----------
  async function loadState() { S.st = await api('/state'); S.me = Object.assign({}, S.st.me); document.body.classList.remove('gated'); }
  async function refreshC() { try { var r = await api('/c/' + S.cid); putC(r.community); drawBar(); } catch (_) {} }
  function pickComm(aid) { var cs = S.st.communities.filter(function (c) { return c.aid === aid; }); S.cid = cs.length ? cs[0].id : ''; save(); }
  async function pollLogs() {
    if (!S.aid) return;
    try {
      var a = await api('/logs?aid=' + S.aid + '&cid=' + S.cid + '&kinds=chat&after=' + S.lastChat + '&limit=80', { quiet: true });
      if (a.logs.length) { S.chat = S.chat.concat(a.logs.filter(function (l) { return !l.cid || l.cid === S.cid; })).slice(-120); S.lastChat = a.logs[a.logs.length - 1].id; }
      var b = await api('/logs?aid=' + S.aid + '&cid=' + S.cid + '&kinds=finding,decision,task,work,error,system,review,bus&after=' + S.lastLog + '&limit=120', { quiet: true });
      if (b.logs.length) { S.logs = S.logs.concat(b.logs).slice(-300); S.lastLog = b.logs[b.logs.length - 1].id; }
      return a.logs.length + b.logs.length;
    } catch (_) { return 0; }
  }
  async function startTicking() {
    if (S.ticking) return; S.ticking = true;
    while (S.ticking) {
      var c = C(); if (!c || c.run.status !== 'running') break;
      if (document.hidden) { await sleep(4000); continue; }
      var cid = S.cid;
      try {
        var r = await api('/c/' + cid + '/tick', { method: 'POST', body: { budget: 15000 }, quiet: true });
        if (cid !== S.cid) continue;
        putC(r.community); await pollLogs(); drawBar(); drawRail();
        if (tab() === 'command') refreshCommand();
        if (r.step && (r.step.busy || r.step.waiting)) await sleep(3500);
        if (r.community.run.status !== 'running') { if (r.community.run.status === 'done') toast('Run finished: ' + fmt(r.community.counts.review || 0) + ' leads are waiting in your review queue.', 'ok'); if (tab() === 'command') vCommand(); break; }
      } catch (e) { if (e.status === 401 || e.status === 423 || e.status === 403) break; await sleep(5000); }
    }
    S.ticking = false;
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function runAction(a, btn) {
    var c = C();
    if (a === 'start') {
      if (c.icp_empty) { toast('Set your ICP first. The Arena never guesses who your ideal client is.', 'bad'); location.hash = '#icp'; return; }
      if (!c.total) { toast('Add records first.', 'bad'); location.hash = '#records'; return; }
      var txt = 'The ' + c.agents.length + ' agents will check ' + fmt(c.total) + ' records against your ICP, research the best ones and put the top ' + fmt(c.target) + ' in your review queue.' + (c.run.status === 'done' ? ' Leads you have not approved or rejected yet are checked again.' : '') + (c.cost ? ' Paid AI is on: roughly ' + fmt(c.cost.calls) + ' AI calls on your own key.' : '') + ' Keep this page open to let it work fastest.';
      if (!(await confirmBox('Start the run?', txt, 'Start'))) return;
    }
    if (a === 'stop' && !(await confirmBox('Stop the run?', 'The run ends here. Leads already qualified stay where they are. Starting again checks everything from the beginning.', 'Stop', true))) return;
    busy(btn, true);
    try { var r = await api('/c/' + S.cid + '/run', { method: 'POST', body: { action: a } }); putC(r.community); await pollLogs(); render(); if (r.community.run.status === 'running') startTicking(); }
    catch (e) { busy(btn, false); toast(e.message, 'bad'); }
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab]'); if (t) { location.hash = '#' + t.dataset.tab; return; }
    var ar = e.target.closest('[data-arena]'); if (ar) { if (S.aid !== ar.dataset.arena) { S.aid = ar.dataset.arena; pickComm(S.aid); resetFeeds(); pollLogs().then(render); render(); } closeRail(); return; }
    var cm = e.target.closest('[data-comm]'); if (cm) { if (S.cid !== cm.dataset.comm) { S.cid = cm.dataset.comm; save(); resetFeeds(); S.rv.offset = 0; pollLogs().then(function () { render(); var c = C(); if (c && c.run.status === 'running') startTicking(); }); render(); } closeRail(); return; }
    if (e.target.closest('#addArena')) { modal('<h2>New Arena</h2><p>A new workspace with its own communities, agents and message bus.</p><label class="l" for="naN">Name</label><input class="in" id="naN" placeholder="e.g. Market research" /><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="naGo">' + ic('plus') + 'Create</button></div>', function (m, close) { m.querySelector('#naGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/arenas', { method: 'POST', body: { name: m.querySelector('#naN').value } }); close(); await loadState(); S.aid = r.arena.id; S.cid = r.community.id; save(); resetFeeds(); location.hash = '#icp'; render(); } catch (er) { busy(b, false); toast(er.message, 'bad'); } }; }); return; }
    if (e.target.closest('#addComm')) { modal('<h2>New community</h2><p>A new team of 7 agents with its own records and an empty ICP.</p><label class="l" for="ncN">Name</label><input class="in" id="ncN" placeholder="e.g. Podcast hosts" /><label class="l" for="ncP" style="margin-top:12px">Project</label><input class="in" id="ncP" placeholder="Optional" /><div class="modal__act"><button class="b" data-close>Cancel</button><button class="b b--p" id="ncGo">' + ic('plus') + 'Create</button></div>', function (m, close) { m.querySelector('#ncGo').onclick = async function () { var b = this; busy(b, true); try { var r = await api('/arenas/' + S.aid + '/communities', { method: 'POST', body: { name: m.querySelector('#ncN').value, project: m.querySelector('#ncP').value } }); close(); await loadState(); S.cid = r.community.id; save(); resetFeeds(); location.hash = '#icp'; render(); } catch (er) { busy(b, false); toast(er.message, 'bad'); } }; }); closeRail(); return; }
    var ru = e.target.closest('[data-run]'); if (ru) { runAction(ru.dataset.run, ru); return; }
    var dc = e.target.closest('[data-dec]'); if (dc) { decide(dc.dataset.rk, dc.dataset.dec, dc); return; }
    if (e.target.closest('#menuB')) { $('#rail').classList.add('open'); $('#scrim').hidden = false; return; }
    if (e.target.closest('#railX') || e.target.closest('#scrim')) closeRail();
  });
  function closeRail() { $('#rail').classList.remove('open'); $('#scrim').hidden = true; }
  function resetFeeds() { S.chat = []; S.logs = []; S.olderLogs = []; S.lastChat = 0; S.lastLog = 0; S.pending = null; S.ticking = false; }
  window.addEventListener('hashchange', function () { if (S.st && S.me && !S.me.locked) render(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.st) { pollLogs().then(function (n) { if (n && tab() === 'command') refreshCommand(); }); var c = C(); if (c && c.run.status === 'running') startTicking(); } });
  setInterval(async function () {
    if (document.hidden || !S.st || S.ticking || S.rec) return;
    var n = await pollLogs(); if (n && tab() === 'command') refreshCommand();
  }, 6000);
  setInterval(async function () { if (document.hidden || !S.st || S.ticking || S.rec || S.busyUpload || $('.ov')) return; try { await loadState(); drawRail(); drawBar(); var c = C(); if (c && c.run.status === 'running') startTicking(); else if (tab() === 'command') refreshCommand(); } catch (_) {} }, 30000);

  async function boot() {
    try { await loadState(); } catch (e) { if (e.status === 401 || e.status === 423 || e.status === 403) return; main.innerHTML = '<div class="note note--warn">' + ic('warn') + '<div>' + esc(e.message) + '</div></div>'; return; }
    var saved = {}; try { saved = JSON.parse(localStorage.getItem('fd-arena') || '{}'); } catch (_) {}
    S.aid = S.st.arenas.some(function (a) { return a.id === saved.aid; }) ? saved.aid : S.st.arenas[0].id;
    var cs = S.st.communities.filter(function (c) { return c.aid === S.aid; });
    S.cid = cs.some(function (c) { return c.id === saved.cid; }) ? saved.cid : (cs[0] || {}).id; save();
    await pollLogs(); render();
    var c = C(); if (c && c.run.status === 'running') startTicking();
  }
  boot();
})();
