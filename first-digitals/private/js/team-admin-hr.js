// Admin → Team: HR and pay, Meetings (group calls), and the Test lab (try the AI on a copy, nothing is saved).
// Plugged into team-admin.js: FDTeamAdminHR.render(view, el, ctx)
(function () {
  'use strict';
  if (window.FDTeamAdminHR) return;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function av(name, url, cls) { return '<span class="ta-av ' + (cls || '') + '">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" />' : esc(initials(name))) + '</span>'; }
  function ago(iso) { var t = Date.parse(iso); if (!t) return '—'; var s = Math.round((Date.now() - t) / 1000); if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function money(n, cur) { return (cur || 'NGN') + ' ' + Number(n || 0).toLocaleString(); }
  var KIND = { warning: ['Warning', 'ta-chip--w'], penalty: ['Penalty', 'ta-chip--b'], termination: ['Termination', 'ta-chip--b'], 'skill-pause': ['Pause a skill', 'ta-chip--w'], 'skill-return': ['Give a skill back', 'ta-chip--ok'], bonus: ['Bonus', 'ta-chip--ok'], raise: ['Raise', 'ta-chip--ok'], dubai: ['Dubai trip', 'ta-chip--ok'], concern: ['Private concern', 'ta-chip--w'] };
  var hr = null, loadedAt = 0, busyLoad = false, ctx = null, host = null, curView = '', sub = { hr: 'drafts', lab: 'read' }, labOut = {};

  function styles() {
    if (document.getElementById('tahStyles')) return;
    var s = document.createElement('style'); s.id = 'tahStyles';
    s.textContent = [
      '.tah-case{border:1px solid var(--ta-l);border-radius:16px;padding:16px;margin-bottom:12px;background:var(--ta-p)}',
      '.tah-case.is-big{border-color:rgba(255,110,95,.4);background:linear-gradient(180deg,rgba(255,110,95,.07),var(--ta-p))}',
      '.tah-case__h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.tah-case__t{font-weight:800;font-size:15.5px}',
      '.tah-case p{margin:8px 0 0;font-size:14px;line-height:1.55;color:#e6dcd8}',
      '.tah-ev{margin:8px 0 0;padding-left:18px;font-size:13px;color:var(--ta-m);line-height:1.5}',
      '.tah-letter{width:100%;min-height:180px;margin-top:10px;padding:12px;border-radius:12px;border:1px solid var(--ta-l);background:rgba(0,0,0,.25);color:#f1e9e6;font:13.5px/1.55 var(--font);resize:vertical}',
      '.tah-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}',
      '.tah-sub{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}',
      '.tah-sub button{border:1px solid var(--ta-l);background:var(--ta-p);color:var(--ta-m);font:700 13px var(--font);padding:7px 12px;border-radius:999px;cursor:pointer}',
      '.tah-sub button.is-on{color:#fff;border-color:rgba(255,77,61,.55);background:rgba(200,16,46,.22)}',
      '.tah-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--ta-l)}',
      '.tah-row:first-child{border-top:0}',
      '.tah-live{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:16px;border:1px solid rgba(255,77,61,.4);background:linear-gradient(135deg,rgba(200,16,46,.22),rgba(200,16,46,.06));margin-bottom:12px}',
      '.tah-dot{width:11px;height:11px;border-radius:50%;background:#ff4d3d;flex:none;animation:tahP 1.6s infinite}',
      '@keyframes tahP{0%{box-shadow:0 0 0 0 rgba(255,77,61,.6)}70%{box-shadow:0 0 0 10px rgba(255,77,61,0)}}',
      '.tah-tr{max-height:360px;overflow:auto;padding:10px 12px;border-radius:12px;background:rgba(0,0,0,.22);font-size:13.5px;line-height:1.55}',
      '.tah-tr div{margin:2px 0}.tah-tr b{color:#ff9d8f}',
      '.tah-lab textarea,.tah-lab input:not([type=checkbox]),.tah-lab select{width:100%}',
      '.tah-lab textarea{min-height:110px;padding:12px;border-radius:12px;border:1px solid var(--ta-l);background:rgba(0,0,0,.25);color:#f1e9e6;font:14px/1.5 var(--font);resize:vertical}',
      '.tah-out{margin-top:14px}',
      '.tah-kv{display:grid;grid-template-columns:140px 1fr;gap:6px 12px;font-size:13.5px;line-height:1.5}',
      '.tah-kv>span{color:var(--ta-m)}',
      '.tah-pre{white-space:pre-wrap;font-size:13.5px;line-height:1.55;padding:12px;border-radius:12px;background:rgba(0,0,0,.25);border:1px solid var(--ta-l)}',
      '.tah-part{padding:10px 12px;border-radius:12px;border:1px solid var(--ta-l);margin-top:8px}',
      '.tah-part summary{cursor:pointer}',
      '.tah-safe{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--ta-ok);background:rgba(95,216,150,.12);padding:4px 10px;border-radius:999px}',
      '@media (max-width:640px){.tah-kv{grid-template-columns:1fr}.tah-kv>span{margin-top:6px}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  async function load(force) {
    if (busyLoad) return; if (!force && hr && Date.now() - loadedAt < 15000) return paint();
    busyLoad = true;
    try { hr = await ctx.api('/api/team-admin/hr'); loadedAt = Date.now(); } catch (e) { if (host) host.innerHTML = '<div class="ta-card"><p class="ta-m">' + esc(e.message) + '</p></div>'; busyLoad = false; return; }
    busyLoad = false; paint();
  }
  function render(view, el, c) {
    ctx = c; host = el; curView = view; styles();
    if (view === 'lab') return paint();
    if (!hr) el.innerHTML = '<div class="ta-card"><p class="ta-m">Loading…</p></div>';
    load(false);
  }
  function paint() {
    if (!host || !document.body.contains(host)) return;
    host.innerHTML = curView === 'hr' ? vHr() : curView === 'meet' ? vMeet() : vLab();
    bind();
  }

  // ---------- HR and pay ----------
  function caseCard(c) {
    var k = KIND[c.kind] || [c.kind, ''];
    var big = c.kind === 'termination' || c.kind === 'penalty';
    var draft = c.status === 'draft';
    return '<div class="tah-case' + (big && draft ? ' is-big' : '') + '" data-case="' + c.id + '"><div class="tah-case__h"><span class="ta-chip ' + k[1] + '">' + esc(k[0]) + (c.penalty ? ' · ' + c.penalty + '% of pay' : '') + (c.pct && c.kind !== 'penalty' ? ' · ' + c.pct + '%' : '') + '</span><span class="tah-case__t">' + esc(c.workerName) + '</span><span class="ta-m">' + esc(c.title) + '</span><span class="ta-grow"></span><span class="ta-m">' + ago(c.at) + '</span></div>' +
      '<p>' + esc(c.reason) + '</p>' + (c.amount && c.kind === 'bonus' ? '<p><b>' + money(c.amount) + '</b> this month</p>' : '') +
      (c.evidence && c.evidence.length ? '<ul class="tah-ev">' + c.evidence.slice(0, 8).map(function (e) { return '<li>' + esc(typeof e === 'string' ? e : e.text || JSON.stringify(e)) + '</li>'; }).join('') + '</ul>' : '') +
      (draft ? (c.letter ? '<textarea class="tah-letter" data-letter>' + esc(c.letter) + '</textarea>' : '') +
        '<div class="tah-acts"><button class="btn btn--primary btn--sm" data-hract="approve" data-id="' + c.id + '">' + (c.kind === 'termination' ? 'Approve: send letter and close account' : c.kind === 'concern' ? 'Mark as handled (tells ' + esc(String(c.fromName || 'them').split(' ')[0]) + ')' : c.letter ? 'Approve and send' : 'Approve') + '</button><button class="btn btn--ghost btn--sm" data-hract="dismiss" data-id="' + c.id + '">Dismiss</button>' + (c.kind === 'warning' ? '<span class="ta-m">HR can also approve warnings.</span>' : c.kind === 'concern' ? '<span class="ta-m">Only you can see this. ' + esc(String(c.workerName || '').split(' ')[0]) + ' is not told.</span>' : '') + '</div>'
        : '<div class="ta-m" style="margin-top:8px">' + (c.status === 'approved' ? 'Approved' : 'Dismissed') + ' by ' + esc(c.decidedBy || '—') + ' · ' + ago(c.decidedAt) + '</div>') + '</div>';
  }
  function vHr() {
    if (!hr) return '<div class="ta-card"><p class="ta-m">Loading…</p></div>';
    var drafts = hr.cases.filter(function (c) { return c.status === 'draft'; });
    var done = hr.cases.filter(function (c) { return c.status !== 'draft'; });
    var openB = hr.blockers.filter(function (b) { return b.status === 'open'; });
    var s = sub.hr;
    var tabs = [['drafts', 'To approve', drafts.length], ['blockers', 'Held up', openB.length], ['pay', 'Pay and Dubai', 0], ['months', 'Monthly reviews', 0], ['history', 'Decided', 0]];
    var out = '<div class="ta-grid"><div class="ta-stat"><b' + (drafts.length ? ' style="color:var(--ta-w)"' : '') + '>' + drafts.length + '</b><span>Drafts waiting for you</span></div><div class="ta-stat"><b' + (openB.length ? ' style="color:var(--ta-b)"' : '') + '>' + openB.length + '</b><span>People held up</span></div><div class="ta-stat"><b>' + hr.holds.length + '</b><span>Skills paused</span></div><div class="ta-stat"><b>' + hr.calls.length + '</b><span>Live meetings</span></div></div>' +
      '<div class="ta-card"><div class="ta-row" style="flex-wrap:wrap;gap:8px"><div class="ta-grow" style="min-width:220px"><h3>HR checks</h3><p class="ta-sub">The AI reads every team chat, meeting caption and blocker, and drafts letters with evidence. Nothing is sent until you approve. Last check ' + ago(hr.lastSweep) + '.</p></div><button class="btn btn--ghost btn--sm" data-hrrun="daily">Run checks now</button><button class="btn btn--ghost btn--sm" data-hrrun="month">Run last month\'s review</button></div></div>' +
      '<div class="tah-sub">' + tabs.map(function (t) { return '<button type="button" data-hrsub="' + t[0] + '" class="' + (s === t[0] ? 'is-on' : '') + '">' + t[1] + (t[2] ? ' · ' + t[2] : '') + '</button>'; }).join('') + '</div>';
    if (s === 'drafts') out += drafts.length ? drafts.map(caseCard).join('') : '<div class="ta-card ta-empty">Nothing to approve. Drafts show up here when the AI finds something: a warning, a 3-day termination, a skill to pause, a bonus or a raise.</div>';
    if (s === 'history') out += done.length ? done.map(caseCard).join('') : '<div class="ta-card ta-empty">No decisions yet.</div>';
    if (s === 'blockers') out += '<div class="ta-card">' + (hr.blockers.length ? hr.blockers.map(function (b) { return '<div class="tah-row"><span class="ta-chip ' + (b.status === 'open' ? (b.hoursOpen >= 24 ? 'ta-chip--b' : 'ta-chip--w') : 'ta-chip--ok') + '">' + (b.status === 'open' ? b.hoursOpen + ' h' : 'Fixed') + '</span><div class="ta-grow" style="min-width:0"><b>' + esc(b.workerName) + ': ' + esc(b.label) + '</b><div class="ta-m">' + esc(b.text) + ' · ' + esc(b.ownerName) + ' to fix · from ' + esc(b.source) + (b.closedBy ? ' · fixed by ' + esc(b.closedBy) : '') + '</div></div>' + (b.status === 'open' ? '<button class="btn btn--ghost btn--sm" data-bfix="' + b.id + '">Mark fixed</button>' : '') + '</div>'; }).join('') : '<p class="ta-m">Nobody is held up.</p>') + '</div><p class="ta-m">While something is open, the 3-day rule does not count against that person. If HR leaves a payment, data or device problem open for more than 24 hours, you get a draft about it.</p>';
    if (s === 'pay') {
      var p = hr.pay;
      out += '<div class="ta-card"><h3>Salaries and this month</h3><p class="ta-sub">Set salaries in People → Edit. Bonus: 10% to 60% of salary for a score of 60 to 100. Raise: up to 5% a month.</p>' + p.workers.map(function (w) { var sc = w.live; var bp = sc == null || sc < 60 ? 0 : Math.round(10 + (Math.min(100, sc) - 60) * 50 / 40); return '<div class="tah-row">' + av(w.name, w.avatar) + '<div class="ta-grow"><b>' + esc(w.name) + '</b><div class="ta-m">' + (w.salary ? money(w.salary, w.currency) + ' a month' : 'No salary set') + ' · score now ' + (sc == null ? '—' : sc) + '</div></div><div style="text-align:right"><b style="color:var(--ta-ok)">' + bp + '%</b><div class="ta-m">' + (w.salary ? money(Math.round(w.salary * bp / 100), w.currency) : '') + '</div></div></div>'; }).join('') + '</div>' +
        '<div class="ta-card"><h3>Dubai ' + esc(p.year) + '</h3><p class="ta-sub">Average monthly score this year. The best 2 get a trip for themselves and 1 guest. You get a draft in December.</p>' + (p.race.length ? p.race.map(function (r) { return '<div class="tah-row"><span class="ta-chip ' + (r.rank <= 2 ? 'ta-chip--ok' : '') + '">#' + r.rank + '</span>' + av(r.name, r.avatar) + '<div class="ta-grow"><b>' + esc(r.name) + '</b><div class="ta-m">' + r.months + ' month' + (r.months === 1 ? '' : 's') + ' reviewed</div></div><b>' + (r.avg == null ? '—' : r.avg) + '</b></div>'; }).join('') : '<p class="ta-m">The race starts after the first monthly review.</p>') + '</div>' +
        (p.history.length ? '<div class="ta-card"><h3>Paid out</h3>' + p.history.map(function (h) { return '<div class="tah-row"><span class="ta-chip ta-chip--ok">' + esc(h.kind) + '</span><div class="ta-grow">' + esc(h.month || h.year || '') + (h.pct ? ' · ' + h.pct + '%' : '') + '</div><b>' + (h.amount ? money(h.amount, h.currency) : '') + '</b></div>'; }).join('') + '</div>' : '');
    }
    if (s === 'months') {
      out += (hr.holds.length ? '<div class="ta-card"><h3>Skills paused</h3>' + hr.holds.map(function (h) { return '<div class="tah-row"><span class="ta-chip ta-chip--w">' + esc(h.skillName) + '</span><div class="ta-grow"><b>' + esc(h.workerName) + '</b><div class="ta-m">until ' + esc(h.until) + '. Comes back next month if their work is strong.</div></div></div>'; }).join('') + '</div>' : '') +
        (hr.months.length ? hr.months.slice().reverse().map(function (m) { return '<div class="ta-card"><h3>' + esc(m.name) + '</h3>' + m.people.map(function (p) { return '<div class="tah-row"><div class="ta-grow"><b>' + esc(p.name) + '</b><div class="ta-m">' + (p.lagging ? 'Lagging' : 'On track') + (p.tone && p.tone.total ? ' · client tone: ' + p.tone.upset + ' upset of ' + p.tone.total : '') + (p.focus ? ' · focus: ' + esc(p.focus) : '') + '</div></div><b>' + (p.score == null ? '—' : p.score) + '</b></div>'; }).join('') + '</div>'; }).join('') : '<div class="ta-card ta-empty">The first monthly review runs on the 1st of next month. You can also run it now with the button above, or try it safely in the Test lab.</div>');
    }
    return out;
  }

  // ---------- meetings ----------
  function vMeet() {
    if (!hr) return '<div class="ta-card"><p class="ta-m">Loading…</p></div>';
    return (hr.calls.length ? hr.calls.map(function (c) { return '<div class="tah-live"><span class="tah-dot"></span><div class="ta-grow"><b>' + esc(c.title) + '</b><div class="ta-m">' + esc(c.organizer) + ' · started ' + ago(c.startedAt) + ' · ' + (c.peers.length ? c.peers.map(function (p) { return esc(p.name); }).join(', ') : 'nobody in yet') + '</div></div><button class="btn btn--primary btn--sm" data-joincall="' + c.id + '">Join</button></div>'; }).join('') : '') +
      '<div class="ta-card"><h3>Start a team meeting</h3><p class="ta-sub">Video for everyone with live captions (Chrome works best; iPhone users can type). The AI reads the captions, writes the summary and checks the meeting rules.</p>' +
      '<div class="ta-two" style="gap:8px"><div><span class="ta-lab">Title</span><input class="ta-in" id="tahCt" placeholder="Team meeting" maxlength="80" /></div><div><span class="ta-lab">Kind</span><select class="ta-in" id="tahCy"><option value="other">Work talk</option><option value="strategy">Strategy</option><option value="one2one">One-to-one</option></select></div></div>' +
      '<label class="ta-m" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="tahCu" /> Urgent (allowed even on Monday to Wednesday focus days)</label>' +
      '<div class="ta-row" style="margin-top:12px"><button class="btn btn--primary" data-startcall>Start the meeting</button></div></div>' +
      '<div class="ta-card"><h3>Past meetings</h3><p class="ta-sub">HR strategy meetings are limited to 1 hour a week. Status meetings ("what have you done this week") are flagged, especially Monday to Wednesday.</p>' +
      (hr.meetings.length ? hr.meetings.map(function (m) { var fl = m.flags || []; return '<div class="tah-row" style="align-items:flex-start"><span class="ta-chip ' + (fl.length ? 'ta-chip--w' : 'ta-chip--ok') + '">' + esc(m.kind || m.type) + '</span><div class="ta-grow" style="min-width:0"><b>' + esc(m.title) + '</b><div class="ta-m">' + esc(day(m.startedAt)) + ' · ' + m.minutes + ' min · ' + esc(m.organizerName) + ' · ' + m.lineCount + ' caption lines</div>' + (fl.length ? '<div class="ta-m" style="color:var(--ta-w)">' + fl.map(function (f) { return esc(f.title || f.rule); }).join(' · ') + '</div>' : '') + '</div><button class="btn btn--ghost btn--sm" data-meet="' + m.id + '">Open</button></div>'; }).join('') : '<p class="ta-m">No meetings yet.</p>') + '</div>';
  }
  async function openMeeting(id) {
    try {
      var r = await ctx.api('/api/team-admin/hr/meetings/' + id); var m = r.meeting; var s = m.summary || {};
      ctx.modal('<h3>' + esc(m.title) + '</h3><p class="ta-m">' + esc(day(m.startedAt)) + ' · ' + m.minutes + ' min · ' + esc(m.organizerName) + ' · ' + esc((m.people || []).join(', ')) + '</p>' +
        ((m.flags || []).length ? '<div class="tah-part" style="border-color:rgba(255,207,92,.35)"><b>Flags</b>' + m.flags.map(function (f) { return '<div class="ta-m">' + esc(f.title || f.rule) + (f.text ? ': "' + esc(f.text) + '"' : '') + '</div>'; }).join('') + '</div>' : '') +
        (s.actions && s.actions.length ? '<span class="ta-lab">Actions</span><ul class="tah-ev">' + s.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') +
        (s.decisions && s.decisions.length ? '<span class="ta-lab">Decisions</span><ul class="tah-ev">' + s.decisions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') +
        '<span class="ta-lab">Captions</span><div class="tah-tr">' + ((m.lines || []).length ? m.lines.map(function (l) { return '<div><b>' + esc(l.name) + ':</b> ' + esc(l.text) + '</div>'; }).join('') : '<span class="ta-m">No captions were caught.</span>') + '</div>');
    } catch (e) { ctx.toast(e.message, true); }
  }
  function callOpen(o) {
    if (!window.FDTeamCall) return ctx.toast('Calls are not loaded.', true);
    FDTeamCall.open(Object.assign({ base: '/api/team-admin/calls', myId: 'admin', canEnd: true, onEnd: function () { load(true); } }, o));
  }

  // ---------- test lab ----------
  var LAB = [
    ['read', 'Read a message', 'Paste any client or team message. See how the AI splits the sentences, what it drops as small talk, the skills, the mood, blockers and conduct, and who it would send it to.'],
    ['brief', 'Brief check', 'Paste what a client sent for one service. See if the brief is complete, and the question the AI would ask if not.'],
    ['ask', 'Ask as a worker', 'Ask the worker AI a question as if you were one of your workers.'],
    ['meeting', 'Meeting rules', 'Paste a meeting transcript. See the summary, the actions and any rule flags, plus the warning and penalty letters it would draft.'],
    ['conduct', 'Chat conduct', 'Paste some team chat lines. See which ones would get a warning, and the blockers it would log.'],
    ['three', '3-day rule', 'Check a worker against the 3-day no-delivery rule, or pretend they delivered nothing to see the letter and the farewell screen.'],
    ['month', 'Monthly review', 'Run a month review on a copy: skill pauses, skills given back, bonuses, raises and terminations it would draft.'],
    ['sweep', 'Full check', 'Run every HR check on a copy of today\'s data and see what would be drafted.'],
    ['fx', 'Animations', 'Preview the celebration and farewell screens your workers see.']
  ];
  function workerOpts() { return (ctx.data.workers || []).filter(function (w) { return w.status === 'active'; }).map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + ' · ' + esc((w.roles || []).join(', ')) + '</option>'; }).join(''); }
  function clientOpts() { var seen = {}; var list = []; (ctx.data.projects || []).forEach(function (p) { if (p.clientId && !seen[p.clientId]) { seen[p.clientId] = 1; list.push({ id: p.clientId, name: p.client || p.clientName || p.title }); } }); return '<option value="">No client (just read it)</option>' + list.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join(''); }
  function vLab() {
    var t = sub.lab; var def = LAB.find(function (x) { return x[0] === t; }) || LAB[0];
    var form = '';
    if (t === 'read') form = '<span class="ta-lab">Message</span><textarea id="labT" placeholder="Good morning! The flyer looks great but the date is wrong, and when do you start video 3?"></textarea><span class="ta-lab">Route it for a client (optional)</span><select class="ta-in" id="labC">' + clientOpts() + '</select>';
    if (t === 'brief') form = '<span class="ta-lab">Service</span><select class="ta-in" id="labS">' + (ctx.data.skills || []).filter(function (k) { return k.id !== 'hr'; }).map(function (k) { return '<option value="' + k.id + '">' + esc(k.name) + '</option>'; }).join('') + '</select><span class="ta-lab">What the client sent (one message per line)</span><textarea id="labT" placeholder="I need a flyer for my event"></textarea>';
    if (t === 'ask') form = '<span class="ta-lab">Worker</span><select class="ta-in" id="labW">' + workerOpts() + '</select><span class="ta-lab">Question</span><input class="ta-in" id="labT" placeholder="What do I need to do now?" />';
    if (t === 'meeting') form = '<span class="ta-lab">Transcript (Name (HR): what they said)</span><textarea id="labT" style="min-height:160px" placeholder="Grace (HR): Good morning everyone. What have you done this week?&#10;Tunde: I finished video 2 but my data finished on Monday.&#10;Grace (HR): Why are you always late?&#10;Ada: I will send the flyer by Friday."></textarea>' +
      '<div class="ta-two" style="gap:8px"><div><span class="ta-lab">Day</span><select class="ta-in" id="labD"><option>Monday</option><option selected>Tuesday</option><option>Wednesday</option><option>Thursday</option><option>Friday</option></select></div><div><span class="ta-lab">Minutes</span><input class="ta-in" id="labM" type="number" value="45" min="1" /></div></div>' +
      '<div class="ta-two" style="gap:8px"><div><span class="ta-lab">Who called it</span><select class="ta-in" id="labO"><option value="hr">HR</option><option value="worker">A worker</option><option value="admin">Admin</option></select></div><div><span class="ta-lab">Kind</span><select class="ta-in" id="labK"><option value="checkin">Check-in</option><option value="strategy">Strategy</option><option value="other">Other</option></select></div></div><span class="ta-lab">Strategy minutes HR already used this week</span><input class="ta-in" id="labWk" type="number" value="30" min="0" />';
    if (t === 'conduct') form = '<span class="ta-lab">Chat lines (Name (HR): what they said)</span><textarea id="labT" placeholder="Tunde: My data finished, HR has not paid the allowance&#10;Grace (HR): Tunde you are always late, it is your fault"></textarea>';
    if (t === 'three') form = '<span class="ta-lab">Worker</span><select class="ta-in" id="labW">' + workerOpts() + '</select><label class="ta-m" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="labP" checked /> Pretend they delivered nothing for 3 working days</label><label class="ta-m" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="labB" /> Ignore anything holding them up</label>';
    if (t === 'month') form = '<span class="ta-lab">Month</span><select class="ta-in" id="labMo"><option value="">Last month</option><option value="this">This month so far</option></select>';
    if (t === 'sweep') form = '<p class="ta-m">Uses a copy of today\'s data. Nothing is saved, and nobody is emailed.</p>';
    if (t === 'fx') form = '<div class="ta-row" style="gap:8px;flex-wrap:wrap"><button class="btn btn--ghost" data-fx="done">Work delivered</button><button class="btn btn--ghost" data-fx="bonus">Bonus</button><button class="btn btn--ghost" data-fx="dubai">Dubai</button><button class="btn btn--ghost" data-fx="gone">Farewell</button></div>';
    return '<div class="ta-card"><div class="ta-row" style="flex-wrap:wrap;gap:8px"><div class="ta-grow"><h3>Test lab</h3><p class="ta-sub">Try the team AI on real data without changing anything. Every test runs on a copy. Nothing is saved, sent or blocked.</p></div><span class="tah-safe">● Safe: dry run only</span></div></div>' +
      '<div class="tah-sub">' + LAB.map(function (x) { return '<button type="button" data-labt="' + x[0] + '" class="' + (t === x[0] ? 'is-on' : '') + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="ta-card tah-lab"><h3>' + esc(def[1]) + '</h3><p class="ta-sub">' + esc(def[2]) + '</p>' + form + (t !== 'fx' ? '<div class="ta-row" style="margin-top:12px"><button class="btn btn--primary" data-labrun>Run test</button></div>' : '') + '<div class="tah-out" id="labOut">' + (labOut[t] || '') + '</div></div>';
  }
  function ul(arr) { return arr && arr.length ? '<ul class="tah-ev">' + arr.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '<span class="ta-m">None</span>'; }
  function chipFor(kind) { var k = KIND[kind] || [kind, '']; return '<span class="ta-chip ' + k[1] + '">' + esc(k[0]) + '</span>'; }
  function senseBlock(se, st) {
    if (!se) return '';
    var col = { upset: 'ta-chip--b', worried: 'ta-chip--w', happy: 'ta-chip--ok', neutral: '' }[se.tone] || '';
    var h = '<span class="ta-lab">How it sounds</span><div class="tah-kv"><span>Feeling</span><div><span class="ta-chip ' + col + '">' + esc(se.tone) + '</span> ' + Math.round((se.p || 0) * 100) + '% sure</div>' +
      '<span>Rude</span><div>' + (se.rude ? '<b style="color:var(--ta-b)">Yes</b>' : 'No') + '</div>' +
      (se.normalized ? '<span>Read as</span><div>' + esc(se.normalized) + '</div>' : '') +
      '<span>Why</span><div class="ta-m">' + esc((se.why || []).join(' · ')) + '</div></div>';
    if (!se.models) h += '<div class="ta-m" style="margin-top:6px">' + esc(st && st.error ? 'Rules only for now: ' + st.error : 'Rules only for now: the reader is still loading. Try again in a moment.') + '</div>';
    return h;
  }
  function showRead(r) {
    var rd = r.read;
    var h = '<div class="tah-kv"><span>Sentences</span><div>' + rd.sentences.length + '</div><span>Dropped as small talk</span><div>' + (rd.dropped.length ? esc(rd.dropped.join(' · ')) : 'Nothing') + '</div></div>' +
      rd.parts.map(function (p) { return '<div class="tah-part"><span class="ta-chip ' + (p.kind === 'concern' ? 'ta-chip--b' : p.kind === 'request' ? 'ta-chip--w' : p.kind === 'question' ? 'ta-chip--bl' : '') + '">' + esc(p.kind) + '</span> ' + (p.skills.length ? '<span class="ta-m">' + esc(p.skills.join(', ')) + '</span>' : '') + '<div style="margin-top:6px">' + esc(p.says) + '</div></div>'; }).join('') +
      (rd.blockers.length ? '<div class="tah-part" style="border-color:rgba(255,207,92,.35)"><b>Held up:</b> ' + rd.blockers.map(function (b) { return esc((b.label || b.kind) + (b.ownerName ? ' (' + b.ownerName + ' to fix)' : '')); }).join(', ') + '</div>' : '') +
      (rd.conduct.length ? '<div class="tah-part" style="border-color:rgba(255,110,95,.4)"><b>Conduct:</b> ' + rd.conduct.map(function (c) { return esc(c.title || c.rule); }).join(', ') + '</div>' : '') +
      senseBlock(rd.sense, rd.reader);
    if (r.route) {
      h += '<span class="ta-lab">How it would be sent</span><div class="tah-kv"><span>Mood</span><div>' + esc(r.route.mood) + (r.route.urgent ? ' · urgent' : '') + '</div></div>' +
        r.route.deliveries.map(function (d) { return '<div class="tah-part"><b>' + esc(d.targets.join(', ') || 'Nobody yet') + '</b> <span class="ta-m">' + esc(d.skillName) + (d.items.length ? ' · ' + esc(d.items.join(', ')) : '') + (d.deadline ? ' · ' + esc(d.deadline) : '') + '</span><div style="margin-top:6px">' + esc(d.need) + '</div><div class="ta-m">' + esc(d.why || '') + '</div></div>'; }).join('') +
        (r.route.unassigned.length ? '<div class="tah-part" style="border-color:rgba(255,207,92,.35)"><b>No one assigned for:</b> ' + r.route.unassigned.map(function (u) { return esc(u.skillName); }).join(', ') + '</div>' : '');
    }
    return h;
  }
  function letterBlock(title, text) { return text ? '<details class="tah-part"><summary><b>' + esc(title) + '</b></summary><div class="tah-pre" style="margin-top:8px">' + esc(text) + '</div></details>' : ''; }
  async function runLab(btn) {
    var t = sub.lab; var v = function (id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };
    var ph = function () { var e = document.getElementById('labT'); return e ? (e.value.trim() || e.placeholder.replace(/&#10;/g, '\n')) : ''; };
    var tool = t === 'three' ? 'three-day' : t; var body = {};
    if (t === 'read') body = { text: ph(), clientId: v('labC') };
    if (t === 'brief') body = { skill: v('labS'), text: ph() };
    if (t === 'ask') body = { workerId: v('labW'), q: v('labT') };
    if (t === 'meeting') body = { transcript: ph(), day: v('labD'), minutes: v('labM'), organizerRole: v('labO'), type: v('labK'), weekMin: v('labWk') };
    if (t === 'conduct') body = { text: ph() };
    if (t === 'three') body = { workerId: v('labW'), pretend: v('labP'), ignoreBlockers: v('labB') };
    if (t === 'month') body = { month: v('labMo') };
    btn.disabled = true; var out = document.getElementById('labOut'); out.innerHTML = '<p class="ta-m">Running…</p>';
    try {
      var r = await ctx.api('/api/team-admin/lab/' + tool, { method: 'POST', body: body }); var h = '';
      if (t === 'read') h = showRead(r);
      if (t === 'brief') h = '<div class="tah-kv"><span>Complete</span><div>' + (r.brief.ready ? '<b style="color:var(--ta-ok)">Yes, the clock can start</b>' : '<b style="color:var(--ta-w)">Not yet</b>') + '</div><span>Has</span><div>' + esc((r.brief.have || []).join(', ') || '—') + '</div><span>Missing</span><div>' + esc((r.brief.missing || []).join(', ') || 'Nothing') + '</div></div>' + (r.ask ? '<span class="ta-lab">The AI would ask the client</span><div class="tah-pre">' + esc(r.ask) + '</div>' : '');
      if (t === 'ask') h = '<div class="tah-pre">' + esc(r.answer.text) + '</div>';
      if (t === 'meeting') { var m = r.meeting; h = '<div class="tah-kv"><span>Kind</span><div>' + esc(m.kind) + '</div><span>Minutes</span><div>' + m.minutes + '</div><span>Status questions</span><div>' + m.statusQs + '</div><span>Flags</span><div>' + (m.flags.length ? m.flags.map(function (f) { return '<span class="ta-chip ta-chip--w">' + esc(f.title || f.rule) + '</span>'; }).join(' ') : '<b style="color:var(--ta-ok)">None, a fair meeting</b>') + '</div><span>Held up</span><div>' + (m.blockers.length ? esc(m.blockers.map(function (b) { return (b.name || '') + ': ' + (b.label || b.kind); }).join(' · ')) : 'Nobody') + '</div></div><span class="ta-lab">Actions</span>' + ul(m.summary.actions) + '<span class="ta-lab">Decisions</span>' + ul(m.summary.decisions) + (r.letters || []).map(function (l) { return letterBlock('Warning letter: ' + l.title, l.warning) + letterBlock('Penalty letter (2nd time): ' + l.title, l.penalty); }).join(''); }
      if (t === 'conduct') { var fl = r.flags || []; h = (fl.length ? fl.map(function (f) { return '<div class="tah-part" style="border-color:rgba(255,110,95,.4)"><span class="ta-chip ta-chip--b">' + esc(f.title || f.rule) + '</span> <b>' + esc(f.name || '') + '</b><div style="margin-top:6px">"' + esc(f.text) + '"</div></div>'; }).join('') : '<div class="tah-part"><b style="color:var(--ta-ok)">Nothing rude or unfair found.</b></div>'); }
      if (t === 'three') { h = '<div class="tah-kv"><span>Real data</span><div>' + (r.real.trigger ? '<b style="color:var(--ta-b)">Rule broken</b>' : '<b style="color:var(--ta-ok)">OK</b>') + ' · ' + esc((r.real.reasons || []).join('; ')) + '</div>' + (r.pretend ? '<span>Pretend</span><div>' + (r.pretend.trigger ? '<b style="color:var(--ta-b)">Would draft a termination</b>' : '<b>Would not trigger</b>') + ' · ' + esc((r.pretend.reasons || []).join('; ')) + '</div>' : '') + '</div>' + letterBlock('Termination letter it would draft', r.letter) + (r.letter ? '<div class="ta-row" style="margin-top:10px"><button class="btn btn--ghost btn--sm" data-fxgone>Preview the farewell screen</button></div>' : ''); labOut._farewell = r; }
      if (t === 'month') h = '<p class="ta-m">' + esc(r.name) + '</p>' + (r.snapshot.length ? '<div class="ta-card" style="padding:12px">' + r.snapshot.map(function (p) { return '<div class="tah-row"><div class="ta-grow"><b>' + esc(p.name) + '</b><div class="ta-m">' + (p.lagging ? 'Lagging' : 'On track') + '</div></div><b>' + (p.score == null ? 'no work yet' : p.score) + '</b></div>'; }).join('') + '</div>' : '') + (r.drafts.length ? r.drafts.map(function (d) { return '<div class="tah-part">' + chipFor(d.kind) + ' <b>' + esc(d.workerName || '') + '</b><div style="margin-top:6px">' + esc(d.reason || d.title || '') + '</div></div>' + letterBlock('Letter', d.letter); }).join('') : '<div class="tah-part">Nothing would be drafted. Scores need finished work in that month.</div>');
      if (t === 'sweep') h = '<div class="tah-kv"><span>New drafts</span><div>' + r.result.cases + '</div><span>New blockers</span><div>' + r.result.blockers + '</div><span>Celebrations</span><div>' + r.result.celebrations + '</div></div>' + (r.drafts.length ? '<span class="ta-lab">All drafts on the copy</span>' + r.drafts.map(function (d) { return '<div class="tah-part">' + chipFor(d.kind) + ' <b>' + esc(d.workerName) + '</b> · ' + esc(d.title) + '<div class="ta-m">' + esc(d.reason) + '</div></div>'; }).join('') : '') + (r.blockers.length ? '<span class="ta-lab">Open blockers</span>' + r.blockers.map(function (b) { return '<div class="tah-part">' + esc(b.workerName + ': ' + b.label + ' (' + b.ownerName + ')') + '</div>'; }).join('') : '');
      labOut[t] = h; out.innerHTML = h;
    } catch (e) { out.innerHTML = '<div class="tah-part" style="border-color:rgba(255,110,95,.4)">' + esc(e.message) + '</div>'; }
    btn.disabled = false;
  }
  function fx(kind) {
    if (!window.FDTeamFX) return ctx.toast('Animations are not loaded.', true);
    if (kind === 'done') FDTeamFX.celebrate({ kind: 'done', title: 'Sent to the client!', line: '"Event flyer" is with the client. Great work.', rank: 2, of: 5 });
    if (kind === 'bonus') FDTeamFX.celebrate({ kind: 'bonus', title: 'You earned a 35% bonus', line: 'Your score for November was 80. The bonus is added to this month\'s pay.' });
    if (kind === 'dubai') FDTeamFX.celebrate({ kind: 'dubai', title: 'You are going to Dubai!', line: 'You are one of the 2 best this year. Bring 1 guest.', button: 'Pack your bags' });
    if (kind === 'gone') { var r = labOut._farewell; var f = r && r.farewell; FDTeamFX.farewell({ title: (f && f.title) || 'We have to say goodbye', line: (f && (f.line || (typeof f === 'string' ? f : ''))) || 'No work was delivered for 3 working days in a row, with nothing holding you back.', letter: r && r.letter ? r.letter : '' }); }
  }

  function bind() {
    host.onclick = async function (e) {
      var b;
      if ((b = e.target.closest('[data-hrsub]'))) { sub.hr = b.dataset.hrsub; paint(); return; }
      if ((b = e.target.closest('[data-labt]'))) { sub.lab = b.dataset.labt; paint(); return; }
      if ((b = e.target.closest('[data-labrun]'))) return runLab(b);
      if ((b = e.target.closest('[data-fx]'))) return fx(b.dataset.fx);
      if (e.target.closest('[data-fxgone]')) return fx('gone');
      if ((b = e.target.closest('[data-hrrun]'))) {
        if (b.dataset.hrrun === 'month' && !confirm('Run last month\'s review now? It only drafts. Nothing is sent until you approve.')) return;
        b.disabled = true;
        try { var r = await ctx.api('/api/team-admin/hr/run', { method: 'POST', body: { what: b.dataset.hrrun } }); hr = r; loadedAt = Date.now(); ctx.toast(b.dataset.hrrun === 'month' ? (r.result.monthly.length + ' item' + (r.result.monthly.length === 1 ? '' : 's') + ' from the review') : ('Checked. ' + r.result.cases + ' new draft' + (r.result.cases === 1 ? '' : 's') + ', ' + r.result.blockers + ' new blocker' + (r.result.blockers === 1 ? '' : 's'))); paint(); }
        catch (x) { ctx.toast(x.message, true); b.disabled = false; }
        return;
      }
      if ((b = e.target.closest('[data-hract]'))) {
        var id = b.dataset.id; var card = b.closest('[data-case]'); var c = hr.cases.find(function (x) { return x.id === id; });
        var a = b.dataset.hract;
        if (a === 'approve' && c && c.kind === 'termination' && !confirm('Approve the termination of ' + c.workerName + '? The letter is emailed and they can no longer log in.')) return;
        var ta = card && card.querySelector('[data-letter]');
        b.disabled = true;
        try { var r2 = await ctx.api('/api/team-admin/hr/cases/' + id + '/' + a, { method: 'POST', body: { letter: ta ? ta.value : undefined } }); hr = Object.assign(hr, r2); loadedAt = Date.now(); ctx.toast(a === 'approve' ? 'Approved' : 'Dismissed'); paint(); if (ctx.reload) ctx.reload(); }
        catch (x) { ctx.toast(x.message, true); b.disabled = false; }
        return;
      }
      if ((b = e.target.closest('[data-bfix]'))) { var note = prompt('What was done? (optional)'); if (note === null) return; try { await ctx.api('/api/team-admin/hr/blockers/' + b.dataset.bfix + '/fix', { method: 'POST', body: { note: note } }); ctx.toast('Marked fixed'); load(true); } catch (x) { ctx.toast(x.message, true); } return; }
      if ((b = e.target.closest('[data-meet]'))) return openMeeting(b.dataset.meet);
      if ((b = e.target.closest('[data-joincall]'))) return callOpen({ callId: b.dataset.joincall });
      if (e.target.closest('[data-startcall]')) return callOpen({ start: { title: document.getElementById('tahCt').value, type: document.getElementById('tahCy').value, urgent: document.getElementById('tahCu').checked, invite: 'all' } });
    };
  }
  window.FDTeamAdminHR = { render: render, reload: function () { return load(true); }, count: function () { return hr ? hr.drafts : 0; } };
})();
