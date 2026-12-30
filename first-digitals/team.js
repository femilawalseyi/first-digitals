// ============================================================
// FD TEAM: the workers app (/team) and the Team tab in admin.
// Workers register (shared link or personal invite), pick skills, get work on client roadmaps,
// talk to clients (who only ever see "First Digitals"), send work for team review, then to the client.
// The built-in AI (team-ai.js) passes each client message to the right worker, checks briefs,
// times each piece fairly and keeps scores.
// ============================================================
'use strict';
const crypto = require('crypto');
const Sense = () => require('./team-sense.js').shared();
const path = require('path');
const A = require('./team-ai.js');
const POLICY = require('./team-policy.js');

const H = 3600000; const DAY = 24 * H;
const TEAM_TTL = 400 * DAY; // Task 60: stays logged in until they log out (renewed while used)
const INVITE_TTL = 14 * DAY;
const RESET_TTL = 2 * H;
const CAP = { threads: 9000, routed: 3000, routedIds: 4000, reviews: 1500 };

function emptyTeam() { return { workers: [], invites: [], joinKey: '', leaves: [], items: {}, projects: {}, threads: [], reviews: [], routed: [], routedIds: [], routeFrom: '', createdAt: '' }; }
function normTeam(t) {
  const x = t && typeof t === 'object' ? t : {};
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  return {
    workers: Array.isArray(x.workers) ? x.workers : [], invites: Array.isArray(x.invites) ? x.invites : [], joinKey: String(x.joinKey || ''),
    leaves: Array.isArray(x.leaves) ? x.leaves : [], items: obj(x.items), projects: obj(x.projects), threads: Array.isArray(x.threads) ? x.threads : [],
    reviews: Array.isArray(x.reviews) ? x.reviews : [], routed: Array.isArray(x.routed) ? x.routed : [], routedIds: Array.isArray(x.routedIds) ? x.routedIds : [],
    routeFrom: String(x.routeFrom || ''), createdAt: String(x.createdAt || ''), hr: obj(x.hr), dmMeta: obj(x.dmMeta),
    groupAvatar: String(x.groupAvatar || ''), groupAvatarAt: String(x.groupAvatarAt || ''), // Task 54: team chat picture
    aiMem: obj(x.aiMem) // Task 44: each worker's long AI-chat memory (team-ai-memory.js), a few KB each
  };
}
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (d) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');

module.exports = function mountTeam(app, d) {
  const { push, readStore, mutateStore, requireAuth, wrap, newId, isEmail, escHtml, SESSION_SECRET, HAS_CLOUDINARY, IS_VERCEL, PUBLIC } = d;
  const X = () => { const a = d.api(); if (!a) throw new Error('Client spaces are not ready.'); return a; };
  const T = (s) => { s.team = normTeam(s.team); return s.team; };
  const nowIso = () => new Date().toISOString();
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
  const okSkills = (l, allowHr) => [...new Set((Array.isArray(l) ? l : []).map(String).filter((k) => A.SKILL[k] && (allowHr || k !== 'hr')))];
  function ensure(s) {
    const t = T(s);
    if (!t.createdAt) { t.createdAt = nowIso(); t.routeFrom = t.createdAt; }
    if (!t.joinKey) t.joinKey = crypto.randomBytes(9).toString('base64url');
    return t;
  }

  // ---------- sessions ----------
  const hm = (x) => crypto.createHmac('sha256', SESSION_SECRET + '::fd-team-v1').update(x).digest('hex');
  const tokHash = (x) => crypto.createHash('sha256').update('fd-team-inv::' + SESSION_SECRET + '::' + x).digest('hex');
  function setSession(res, w) {
    const exp = Date.now() + TEAM_TTL; const b = `${w.id}.${w.loginVersion || 1}.${exp}`;
    const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `fd_team=${b}.${hm('s.' + b)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(TEAM_TTL / 1000)}${secure}`);
  }
  function readSession(req) {
    const t = X().cookies(req).fd_team; if (!t) return null;
    const p = t.split('.'); if (p.length !== 4) return null;
    if (!X().safeEq(p[3], hm('s.' + p.slice(0, 3).join('.')))) return null;
    if (!Number(p[2]) || Date.now() > Number(p[2])) return null;
    return { id: p[0], ver: Number(p[1]), issued: Number(p[2]) - TEAM_TTL };
  }
  async function currentWorker(req) {
    const ss = readSession(req); if (!ss) return { s: null, w: null };
    const s = await readStore();
    const w = T(s).workers.find((x) => x.id === ss.id);
    if (!w || (w.loginVersion || 1) !== ss.ver) return { s, w: null };
    return { s, w };
  }
  app.locals.fdCurrentWorker = currentWorker; // shared with workspaces.js
  app.locals.fdPushWorkers = (ids, payload) => pushWorkers(ids, payload);
  function requireWorker(handler, opt) {
    return wrap(async (req, res) => {
      const { s, w } = await currentWorker(req);
      if (!w) return res.status(401).json({ error: 'Please log in.' });
      if (w.status === 'gone') return res.status(403).json({ error: 'This account is closed.', gone: true, exit: w.exit || null });
      if (w.status === 'off') return res.status(403).json({ error: 'This account is paused. Please contact the admin.', off: true });
      if (w.status === 'pending' && !(opt && opt.pending)) return res.status(403).json({ error: 'Your account is waiting for approval.', pending: true });
      req.w = w; req.s = s;
      return handler(req, res);
    });
  }
  const isHr = (w) => !!(w && w.status === 'active' && (w.skills || []).includes('hr'));
  // appearance choices (chat colour and pattern, chart colour and style, text size...). Only known values are kept.
  const LOOK_OPTS = { chat: ['brand', 'ocean', 'violet', 'emerald', 'rose', 'sunset', 'teal', 'graphite', 'pink', 'gold'], pattern: ['none', 'dots', 'grid', 'diagonal', 'waves', 'bubbles', 'confetti', 'doodle', 'hearts'], shape: ['round', 'soft', 'square'], chart: ['brand', 'ocean', 'violet', 'emerald', 'rose', 'sunset', 'teal', 'graphite', 'pink', 'gold'], cstyle: ['smooth', 'solid', 'striped', 'glow'], text: ['sm', 'md', 'lg', 'xl'] };
  const cleanLook = (v) => { const o = {}; const x = v && typeof v === 'object' ? v : {}; Object.keys(LOOK_OPTS).forEach((k) => { if (LOOK_OPTS[k].includes(x[k])) o[k] = x[k]; }); ['calm', 'enter'].forEach((k) => { if (typeof x[k] === 'boolean') o[k] = x[k]; }); return o; };
  const publicWorker = (w, full) => {
    const o = { id: w.id, name: w.name, first: String(w.name || '').split(/\s+/)[0], avatar: w.avatar || '', skills: w.skills || [], roles: (w.skills || []).map(A.roleName), hr: isHr(w), status: w.status };
    if (full) Object.assign(o, { email: w.email, phone: w.phone || '', createdAt: w.createdAt, approvedAt: w.approvedAt || null, push: (w.push || []).length, look: w.look || null });
    return o;
  };

  // ---------- leave and cover ----------
  function awayOf(team, wid, at) {
    const day = dayMs(dayStr(at || Date.now()));
    return team.leaves.find((l) => !l.cancelled && l.workerId === wid && day >= dayMs(l.from) && day < dayMs(l.from) + l.days * DAY) || null;
  }
  const leaveUntil = (l) => dayStr(dayMs(l.from) + l.days * DAY - DAY);
  function leaveHours(team, wid, a, b, skill) {
    if (!a || !b || b <= a) return 0; let hrs = 0;
    team.leaves.forEach((l) => { if (l.cancelled || l.workerId !== wid) return; if (skill && l.cover && l.cover[skill]) return; /* someone covers it, so the clock keeps running */ const s0 = dayMs(l.from); const e0 = s0 + l.days * DAY; const o = Math.min(b, e0) - Math.max(a, s0); if (o > 0) hrs += o / H; });
    return hrs;
  }

  // ---------- who works on what ----------
  const liveProjects = (portal) => portal.projects.filter((p) => p.status !== 'closed');
  const itemMeta = (team, id) => team.items[id] || {};
  function assigned(team, project, skill, itemId) {
    const im = itemId ? itemMeta(team, itemId) : {};
    if (itemId && Array.isArray(im.assignees) && im.assignees.length) return im.assignees.slice();
    const ps = ((team.projects[project.id] || {}).skills) || {};
    if (skill) return (ps[skill] || []).slice();
    const all = new Set(); Object.values(ps).forEach((l) => (l || []).forEach((w) => all.add(w)));
    (project.items || []).forEach((it) => (itemMeta(team, it.id).assignees || []).forEach((w) => all.add(w)));
    return [...all];
  }
  // the people actually doing it today (someone away is replaced by their cover)
  function doers(team, project, skill, itemId, at) {
    const list = assigned(team, project, skill, itemId);
    const out = [];
    list.forEach((wid) => {
      const w = team.workers.find((x) => x.id === wid); if (!w || w.status !== 'active') return;
      const l = awayOf(team, wid, at);
      if (l) { const cv = l.cover && (l.cover[skill] || Object.values(l.cover)[0]); if (cv && !out.includes(cv)) out.push(cv); return; }
      if (!out.includes(wid)) out.push(wid);
    });
    return out;
  }
  function loadOf(team, portal, wid) {
    let n = 0;
    liveProjects(portal).forEach((p) => (p.items || []).forEach((it) => { if (it.status === 'approved' || it.status === 'delivered') return; if (assigned(team, p, A.skillOfItem(it, itemMeta(team, it.id)), it.id).includes(wid)) n++; }));
    return n;
  }
  function pickCover(team, portal, w, skill, from, days) {
    const a = dayMs(from); const b = a + days * DAY;
    const free = (x) => !team.leaves.some((l) => !l.cancelled && l.workerId === x.id && dayMs(l.from) < b && dayMs(l.from) + l.days * DAY > a);
    const c = team.workers.filter((x) => x.id !== w.id && x.status === 'active' && (x.skills || []).includes(skill) && free(x));
    c.sort((p, q) => loadOf(team, portal, p.id) - loadOf(team, portal, q.id));
    return c[0] ? c[0].id : null;
  }

  // ---------- brief, timing, scores ----------
  function briefOf(s, project, skill, cache, skipId) {
    const key = project.id + ':' + skill; if (cache && cache.has(key)) return cache.get(key);
    const portal = X().P(s); const team = T(s);
    const since = Date.parse(project.createdAt || 0) - 30 * DAY;
    const msgs = portal.messages.filter((m) => m.clientId === project.clientId && m.from === 'client' && m.id !== skipId && Date.parse(m.at) >= since);
    const reqText = (portal.requests || []).filter((r) => r.clientId === project.clientId).map((r) => [r.notes || '', (r.items || []).map((i) => (i && (i.title || i.name)) || '').join(', ')].join(' ')).join(' ');
    const manual = ((team.projects[project.id] || {}).briefs || {})[skill] || null;
    const b = A.briefCheck(skill, msgs, reqText, manual);
    if (cache) cache.set(key, b);
    return b;
  }
  // every piece on a live roadmap with its skill, effort, start, time allowed and due time
  function plan(s, now) {
    now = now || Date.now();
    const portal = X().P(s); const team = T(s); const cache = new Map();
    const rows = []; const groups = new Map();
    liveProjects(portal).forEach((p) => {
      const c = portal.clients.find((k) => k.id === p.clientId); if (!c) return;
      const pstart = p.startDate ? dayMs(p.startDate) : Date.parse(p.createdAt || nowIso());
      (p.items || []).forEach((it, idx) => {
        const meta = itemMeta(team, it.id); const skill = A.skillOfItem(it, meta);
        const stdH = A.effortOf(it, meta);
        const workers = assigned(team, p, skill, it.id);
        const brief = briefOf(s, p, skill, cache);
        const assignedAt = Date.parse(meta.assignedAt || (((team.projects[p.id] || {}).assignedAt || {})[skill]) || p.createdAt || nowIso());
        const weekStart = pstart + Math.max(0, (it.week || 1) - 1) * 7 * DAY;
        const readyAt = brief.ready ? (brief.readyAt ? Date.parse(brief.readyAt) : Date.parse(p.createdAt || nowIso())) : null;
        const startAt = readyAt == null ? null : Math.max(readyAt, weekStart, assignedAt);
        const r = { itemId: it.id, title: it.title, type: it.type, week: it.week || 1, idx, status: it.status, link: it.link || '', projectId: p.id, projectTitle: p.title || 'Project', clientId: c.id, client: c.name, clientFirst: String(c.name || '').split(/\s+/)[0],
          skill, stdH, workers, briefReady: brief.ready, missing: brief.missing, startAt, allowedH: null, dueAt: null, submitAt: meta.firstReviewAt ? Date.parse(meta.firstReviewAt) : null,
          submittedBy: meta.firstReviewBy || null, sentAt: meta.sentAt || null, changes: it.changeCount || 0, change: it.status === 'changes' && it.changeRequest ? it.changeRequest.text : '', changeAt: it.status === 'changes' && it.changeRequest ? it.changeRequest.at : null,
          approved: it.status === 'approved', delivered: it.status === 'delivered' || it.status === 'approved', allowSet: !!(meta.allowH || meta.dueAt) };
        rows.push(r);
        if (startAt != null) { const k = (workers[0] || 'none') + '|' + dayStr(startAt); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
      });
    });
    groups.forEach((list) => {
      list.sort((a, b) => a.week - b.week || a.idx - b.idx); let cum = 0;
      list.forEach((r) => {
        const meta = itemMeta(team, r.itemId); cum += r.stdH;
        r.allowedH = meta.allowH > 0 ? meta.allowH : A.allowedHours(cum);
        let due = meta.dueAt ? Date.parse(meta.dueAt) : r.startAt + r.allowedH * H;
        if (!meta.dueAt && r.workers[0]) due += leaveHours(team, r.workers[0], r.startAt, due, r.skill) * H;
        r.dueAt = due;
      });
    });
    rows.forEach((r) => { if (r.startAt == null) { const meta = itemMeta(team, r.itemId); r.allowedH = meta.allowH > 0 ? meta.allowH : A.allowedHours(r.stdH); if (meta.dueAt) r.dueAt = Date.parse(meta.dueAt); } });
    return rows;
  }
  function scores(s, rows, now) {
    now = now || Date.now();
    const team = T(s); const since = now - 30 * DAY; const out = {};
    team.workers.filter((w) => w.status === 'active' && (w.skills || []).some((k) => k !== 'hr')).forEach((w) => {
      const mine = [];
      rows.forEach((r) => {
        const credited = r.submittedBy ? r.submittedBy === w.id : r.workers.includes(w.id);
        if (r.submitAt && credited && r.submitAt >= since) {
          const actual = r.startAt ? Math.max(0.5, (r.submitAt - r.startAt) / H - leaveHours(team, w.id, r.startAt, r.submitAt)) : r.allowedH;
          mine.push({ stdH: r.stdH, allowedH: r.allowedH || A.allowedHours(r.stdH), actualH: actual, submitAt: r.submitAt, sent: !!(r.sentAt || r.delivered), approved: r.approved, changes: r.changes });
        } else if (!r.submitAt && !r.delivered && r.dueAt && now > r.dueAt && r.workers.includes(w.id) && !awayOf(team, w.id, now)) mine.push({ stdH: r.stdH, allowedH: r.allowedH, overdue: true });
      });
      const replies = team.routed.filter((x) => Date.parse(x.at) >= since && (x.targets || []).includes(w.id) && x.doneBy && x.doneBy[w.id]).map((x) => (Date.parse(x.doneBy[w.id]) - Date.parse(x.at)) / H);
      out[w.id] = A.scoreWorker(mine, replies);
    });
    const ranked = Object.keys(out).filter((k) => out[k].score != null).sort((a, b) => out[b].score - out[a].score || out[b].points - out[a].points);
    ranked.forEach((k, i) => { out[k].rank = i + 1; });
    Object.keys(out).forEach((k) => { out[k].of = ranked.length; });
    return out;
  }

  // ---------- notifications ----------
  // Vercel freezes the server once it has answered; this asks it to stay awake until the push has gone (no-op elsewhere)
  const keepAlive = (p) => { try { const c = globalThis[Symbol.for('@vercel/request-context')]; const ctx = c && c.get && c.get(); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve(p).catch(() => 0)); } catch (_) {} return p; };
  function pushWorkers(ids, payload) { return keepAlive(pushWorkersNow(ids, payload)); }
  async function pushWorkersNow(ids, payload) {
    if (!push || !ids || !ids.length) return 0;
    try {
      const s = await readStore(); let sent = 0; const dead = {};
      for (const id of [...new Set(ids)]) {
        const w = T(s).workers.find((x) => x.id === id); if (!w || !Array.isArray(w.push) || !w.push.length) continue;
        const r = await push.sendMany(w.push, payload, s); sent += r.sent; if (r.dead.length) dead[id] = r.dead;
      }
      if (Object.keys(dead).length) await mutateStore((st) => { T(st).workers.forEach((w) => { if (dead[w.id]) w.push = (w.push || []).filter((p) => !dead[w.id].includes(p.endpoint)); }); }).catch(() => {});
      return sent;
    } catch (_) { return 0; }
  }
  function addThread(team, thread, from, text, extra) {
    const m = { id: newId(), thread, from, text: String(text || ''), at: nowIso(), ...(extra || {}) };
    team.threads.push(m); if (team.threads.length > CAP.threads) team.threads.splice(0, team.threads.length - CAP.threads);
    return m;
  }
  async function mailWorker(s, req, to, o) { try { return await X().mailTo(s, to, o); } catch (e) { return { ok: false, error: e.message }; } }

  // ---------- routing client messages ----------
  function routeCtx(s, clientId, at) {
    const portal = X().P(s); const team = T(s);
    const projects = liveProjects(portal).filter((p) => p.clientId === clientId);
    const workers = {};
    team.workers.forEach((w) => { const l = awayOf(team, w.id, at); workers[w.id] = { name: w.name, skills: w.skills || [], away: !!l, cover: l ? l.cover || {} : null, gone: w.status !== 'active' }; });
    const recent = portal.messages.filter((m) => m.clientId === clientId && m.from === 'admin' && m.at < at).slice(-12);
    return { projects: projects.map((p) => ({ id: p.id, title: p.title || 'Project', items: p.items || [] })), meta: (id) => itemMeta(team, id),
      assignees: (pid, skill, itemId) => { const p = projects.find((x) => x.id === pid); return p ? assigned(team, p, skill, itemId).filter((w) => workers[w] && !workers[w].gone) : []; }, workers, recent };
  }
  function routeOne(s, msg, c) {
    const team = T(s); const notes = [];
    if (team.routedIds.includes(msg.id)) return notes;
    team.routedIds.push(msg.id); if (team.routedIds.length > CAP.routedIds) team.routedIds.splice(0, team.routedIds.length - CAP.routedIds);
    if (msg.kind === 'enquiry' || msg.kind === 'request') return notes;
    const ctx = routeCtx(s, c.id, msg.at);
    if (!ctx.projects.length) return notes;
    const r = A.routeMessage(msg, ctx);
    r.deliveries.forEach((dv) => {
      const row = { id: newId(), msgId: msg.id, clientId: c.id, client: c.name, clientFirst: String(c.name || '').split(/\s+/)[0], at: msg.at, ...dv, full: String(msg.text || '').slice(0, 1200),
        file: msg.file || null, voiceUrl: msg.voiceUrl || '', via: msg.via || '', doneBy: {} };
      team.routed.push(row);
      dv.targets.forEach((wid) => notes.push({ wid, title: `${c.name}${dv.items.length ? ' · ' + dv.items[0].title : ''}`, body: dv.need, tag: 'fd-team-' + row.id, urgent: dv.urgent || dv.mood === 'upset' }));
    });
    if (team.routed.length > CAP.routed) team.routed.splice(0, team.routed.length - CAP.routed);
    // did this message complete a brief? then the clock starts and the team is told
    const portal = X().P(s); const before = s.__briefBefore || null;
    if (before) {
      ctx.projects.forEach((p0) => {
        const p = portal.projects.find((x) => x.id === p0.id);
        const skills = [...new Set((p.items || []).map((it) => A.skillOfItem(it, itemMeta(team, it.id))))];
        skills.forEach((sk) => {
          const was = before.get(p.id + ':' + sk); const now = briefOf(s, p, sk);
          if (was && !was.ready && now.ready) {
            doers(team, p, sk, null).forEach((wid) => {
              addThread(team, 'ai:' + wid, 'ai', `${c.name} has sent everything needed for ${A.skillName(sk).toLowerCase()} on ${p.title || 'the project'}. Your time starts now. Ask me "what do I need to do now?" to see the plan.`, { kind: 'brief' });
              notes.push({ wid, title: `Brief complete · ${c.name}`, body: `You can start ${A.skillName(sk).toLowerCase()} now. Your time has started.`, tag: 'fd-team-brief-' + p.id + sk });
            });
          }
        });
      });
    }
    return notes;
  }
  function briefsBefore(s, clientId, exceptId) {
    const portal = X().P(s); const team = T(s); const m = new Map();
    liveProjects(portal).filter((p) => p.clientId === clientId).forEach((p) => {
      [...new Set((p.items || []).map((it) => A.skillOfItem(it, itemMeta(team, it.id))))].forEach((sk) => m.set(p.id + ':' + sk, briefOf(s, p, sk, null, exceptId)));
    });
    return m;
  }
  function unrouted(s) {
    const team = T(s); if (!team.routeFrom) return [];
    const seen = new Set(team.routedIds);
    return X().P(s).messages.filter((m) => m.from === 'client' && m.at >= team.routeFrom && !seen.has(m.id)).slice(-40);
  }
  async function syncRouting() {
    await require('./team-train.js').ready(1500);
    const s0 = await readStore(); if (!unrouted(s0).length) return;
    await Sense().prime(unrouted(s0).map((m) => m.text), 3000);
    let notes = [];
    await mutateStore((s) => {
      unrouted(s).forEach((m) => { const c = X().P(s).clients.find((k) => k.id === m.clientId); if (c) notes = notes.concat(routeOne(s, m, c)); });
    });
    await sendNotes(notes);
  }
  async function sendNotes(notes) {
    for (const n of notes) await pushWorkers([n.wid], { title: n.title, body: n.body, url: '/team/#today', tag: n.tag, urgent: !!n.urgent });
  }
  d.hooks.clientMessage = async (msg, c) => {
    let notes = [];
    await Sense().prime([msg.text], 3000); // read how it sounds first (models), so routing can use it
    await mutateStore((s) => {
      const team = T(s); if (!team.createdAt) return;
      s.__briefBefore = briefsBefore(s, c.id, msg.id);
      try { const m = X().P(s).messages.find((x) => x.id === msg.id) || msg; notes = routeOne(s, m, c); } finally { delete s.__briefBefore; }
    });
    await sendNotes(notes);
  };

  // ---------- what a worker sees ----------
  function canSeeClient(team, portal, w, clientId) {
    if (isHr(w)) return true;
    return liveProjects(portal).some((p) => p.clientId === clientId && (doers(team, p, null, null).includes(w.id) || assigned(team, p, null, null).includes(w.id) || (p.items || []).some((it) => doers(team, p, A.skillOfItem(it, itemMeta(team, it.id)), it.id).includes(w.id))));
  }
  function skillOn(team, portal, w, clientId) {
    for (const p of liveProjects(portal).filter((x) => x.clientId === clientId)) {
      const ps = (team.projects[p.id] || {}).skills || {};
      const k = Object.keys(ps).find((sk) => (ps[sk] || []).includes(w.id)); if (k) return k;
      const it = (p.items || []).find((i) => (itemMeta(team, i.id).assignees || []).includes(w.id)); if (it) return A.skillOfItem(it, itemMeta(team, it.id));
    }
    return (w.skills || []).find((k) => k !== 'hr') || null;
  }
  const inboxOf = (team, wid, now) => team.routed.filter((r) => (r.targets || []).includes(wid) && !(r.doneBy && r.doneBy[wid]) && (now || Date.now()) - Date.parse(r.at) < 14 * DAY).reverse();
  function markDone(team, wid, fn, how) {
    const at = nowIso(); let n = 0;
    team.routed.forEach((r) => { if ((r.targets || []).includes(wid) && !(r.doneBy || {})[wid] && fn(r)) { r.doneBy = r.doneBy || {}; r.doneBy[wid] = at; r.how = r.how || {}; r.how[wid] = how; n++; } });
    return n;
  }
  function reviewView(team, r, wid) {
    return { id: r.id, itemId: r.itemId, projectId: r.projectId, clientId: r.clientId, client: r.client, title: r.title, skill: r.skill, skillName: A.skillName(r.skill), by: r.by, byName: r.byName, mine: r.by === wid,
      at: r.at, note: r.note || '', link: r.link || '', file: r.file || null, status: r.status, version: r.version || 1, sentAt: r.sentAt || null, sentByName: r.sentByName || '',
      comments: (r.comments || []).map((c) => ({ id: c.id, by: c.by, byName: c.byName, hr: !!c.hr, admin: c.by === 'admin', text: c.text, at: c.at, ok: !!c.ok })) };
  }
  // busy / away auto-reply (set by telling the AI "I'm busy", "going for lunch"...; kept with the private chat data)
  function busyOf(team, id, at) {
    const st = ((team.dmMeta || {}).status || {})[id]; at = at || Date.now();
    if (!st || !(Date.parse(st.until) > at)) return null;
    const dir = Object.fromEntries(team.workers.map((x) => [x.id, x.name])); dir.admin = 'Admin';
    const missed = [...new Set(team.threads.filter((m) => /^dm:/.test(m.thread) && m.thread.slice(3).split(':').includes(id) && m.from !== id && !m.auto && m.at > st.from).map((m) => String(dir[m.from] || '').split(/\s+/)[0]).filter(Boolean))];
    return { kind: st.kind, label: st.label, until: Date.parse(st.until), from: st.from, missed };
  }
  function setBusy(team, id, x) {
    const M = team.dmMeta; M.status = M.status && typeof M.status === 'object' ? M.status : {};
    if (x.kind === 'clear') { delete M.status[id]; return; }
    const until = Math.min(Number(x.until) || Date.now() + 2 * H, Date.now() + 26 * H);
    M.status[id] = { kind: ['busy', 'away', 'off'].includes(x.kind) ? x.kind : 'busy', label: String(x.label || 'busy').slice(0, 40), from: nowIso(), until: new Date(until).toISOString(), told: {} };
  }
  // a client's brand as they described it (request notes + their messages), with anything the admin typed in on top
  function brandOf(portal, c) {
    const BP = require('./brand-profile.js');
    const auto = BP.fromThread((portal.messages || []).filter((m) => m.clientId === c.id).slice(-300));
    const man = c.brand && typeof c.brand === 'object' ? c.brand : {};
    const out = { ...auto }; ['name', 'mission', 'about', 'audience', 'colours', 'tone'].forEach((k) => { if (man[k]) out[k] = man[k]; });
    return out;
  }
  // everything the admin Assistant needs to talk about the team (workers, HR, blockers, drafts, calls, private chats)
  function teamWorld(s) {
    const team = T(s); const now = Date.now(); const rows = plan(s, now); const sc = scores(s, rows, now); const hr = team.hr && typeof team.hr === 'object' ? team.hr : {};
    const Talk = require('./team-ai-talk.js'); const all = hr.blockers || [];
    const open = all.filter((b) => b.status === 'open').map((b) => ({ ...b, hoursOpen: Math.max(0, Math.round((now - Date.parse(b.at)) / H)) }));
    const caseN = (id) => (hr.cases || []).filter((c) => c.workerId === id && c.kind !== 'concern' && !['dismissed', 'draft'].includes(c.status) && now - Date.parse(c.at || 0) < 30 * DAY).length;
    const workers = team.workers.filter((w) => w.status !== 'gone').map((w) => {
      const s0 = sc[w.id] || {}; const bo = open.find((b) => b.workerId === w.id); const bz = busyOf(team, w.id, now);
      return { id: w.id, name: w.name, roles: (w.skills || []).map(A.roleName), hr: isHr(w), active: w.status === 'active', score: s0.score == null ? null : s0.score, done: s0.done || 0, onTime: s0.onTime || 0,
        open: rows.filter((r) => r.workers.includes(w.id) && !r.delivered).length, late: rows.filter((r) => r.workers.includes(w.id) && !r.submitAt && !r.delivered && r.dueAt && now > r.dueAt).length,
        busy: bz ? { label: bz.label, until: bz.until, text: Talk.timeLabel(bz.until, now) } : null, away: !!awayOf(team, w.id, now), blocked: bo ? String(bo.label || '').toLowerCase() : '', cases: caseN(w.id) };
    });
    const hrP = workers.filter((w) => w.hr && w.active).map((h) => {
      const fixed = all.filter((b) => b.status === 'fixed' && b.closedBy === h.name && now - Date.parse(b.closedAt || 0) < 7 * DAY);
      const ms = (hr.meetings || []).filter((m) => m.organizerId === h.id && now - Date.parse(m.startedAt || 0) < 7 * DAY);
      return { id: h.id, name: h.name, fixed7: fixed.length, avgFixH: fixed.length ? Math.round(fixed.reduce((a, b) => a + (Date.parse(b.closedAt) - Date.parse(b.at)), 0) / fixed.length / H) : null,
        meetings: ms.length, flagged: ms.filter((m) => (m.flags || []).length).length, cases: caseN(h.id), waiting: open.filter((b) => b.owner === 'hr').length };
    });
    const nm = (id) => (team.workers.find((x) => x.id === id) || {}).name || 'someone';
    const dm = internals.dm ? internals.dm.summary(s, 'admin', now, rows) : null; const waitP = dm ? (dm.people || []).filter((p) => p.unread > 0) : [];
    const ab = busyOf(team, 'admin', now);
    return { workers, hr: hrP, blockers: open, drafts: (hr.cases || []).filter((c) => c.status === 'draft').map((c) => ({ id: c.id, kind: c.kind, workerName: nm(c.workerId), title: c.title || '', evidence: (c.evidence || []).length })),
      calls: (hr.calls || []).filter((c) => c.status === 'live').map((c) => ({ title: c.title, private: !!c.private, people: Object.values(c.peers || {}).filter((p) => !p.left).length })),
      liveCalls: (hr.calls || []).filter((c) => c.status === 'live').length, dmWaiting: waitP.length, dmWho: waitP.map((p) => String(p.name).split(' ')[0]),
      reviewsOpen: team.reviews.filter((r) => r.status === 'open').length, adminBusy: ab, adminMissed: ab ? ab.missed : [] };
  }
  d.hooks.teamAssist = async (text, s, ctx, clientNames) => {
    const r = require('./assistant-team.js').respond(text, teamWorld(s), ctx, clientNames); if (!r) return null;
    const st = r.actions.find((x) => x.type === 'admin_status');
    if (st) await mutateStore((st2) => { setBusy(T(st2), 'admin', st); });
    return r;
  };
  d.hooks.teamSummary = (s) => { try { return require('./assistant-team.js').summary(teamWorld(s)); } catch (e) { return ''; } };
  function workerContext(s, w, rows, sc, now) {
    const team = T(s); const mineRows = rows.filter((r) => doersOfRow(team, s, r).includes(w.id));
    const l = awayOf(team, w.id, now);
    const tasks = mineRows.filter((r) => !r.delivered || r.status === 'changes').map((r) => ({ itemId: r.itemId, title: r.title, client: r.client, skill: r.skill, stdH: r.stdH, allowedH: r.allowedH, dueAt: r.dueAt, startAt: r.startAt,
      briefReady: r.briefReady, missing: r.missing, change: r.change, submitted: !!r.submitAt && r.status !== 'changes', clientId: r.clientId }));
    const inbox = inboxOf(team, w.id, now).map((r) => ({ client: r.client, clientFirst: r.clientFirst, clientId: r.clientId, items: r.items, need: r.need, deadline: r.deadline }));
    const reviewsForMe = team.reviews.filter((r) => r.status === 'open' && r.by !== w.id && !(r.comments || []).some((c) => c.by === w.id) && (isHr(w) || canSeeClient(team, X().P(s), w, r.clientId))).map((r) => ({ title: r.title, by: r.byName }));
    const myReviews = team.reviews.filter((r) => r.by === w.id).map((r) => ({ title: r.title, status: r.status, comments: (r.comments || []).length }));
    const cover = l && l.cover ? Object.values(l.cover).map((id) => (team.workers.find((x) => x.id === id) || {}).name).filter(Boolean).join(', ') : '';
    const dm = internals.dm ? internals.dm.summary(s, w.id, now, rows) : { people: [], mine: [], waiting: [], unread: 0 };
    // what the AI may tell this worker about the company, their clients and teammates
    const st = s.settings || {}; const portal = X().P(s);
    const company = { ...require('./brand-profile.js').companyFacts(st), offers: [1, 2].map((n) => ({ title: st['offer' + n + 'Title'] || '', caption: st['offer' + n + 'Caption'] || '' })) };
    const clients = (portal.clients || []).filter((c) => canSeeClient(team, portal, w, c.id)).map((c) => ({ id: c.id, name: c.name, brand: brandOf(portal, c), projects: liveProjects(portal).filter((p) => p.clientId === c.id).length, open: tasks.filter((x) => !x.submitted && x.client === c.name).length }));
    const mates = team.workers.filter((x) => x.id !== w.id && x.status === 'active').map((x) => ({ id: x.id, name: x.name, first: String(x.name || '').split(/\s+/)[0], roles: (x.skills || []).map(A.roleName) }));
    // HR people and what the records show about them (only used when this worker raises a concern; never shown as a list)
    const hrRec = (team.hr && typeof team.hr === 'object') ? team.hr : {};
    const hrPeople = team.workers.filter((x) => x.id !== w.id && x.status === 'active' && isHr(x)).map((x) => {
      const ms = (hrRec.meetings || []).filter((m) => m.organizerId === x.id && Math.abs(now - Date.parse(m.startedAt || m.at || 0)) < 7 * 86400000);
      return { id: x.id, name: x.name, first: String(x.name || '').split(/\s+/)[0], meetings: ms.length, minutes: ms.reduce((a, m) => a + (m.minutes || 0), 0),
        flagged: ms.filter((m) => (m.flags || []).length).length, cases: (hrRec.cases || []).filter((c) => c.workerId === x.id && c.kind !== 'concern' && c.status !== 'dismissed' && Math.abs(now - Date.parse(c.at || 0)) < 30 * 86400000).length };
    });
    return { dm, name: w.name, skills: w.skills || [], away: l ? { kind: l.kind, until: leaveUntil(l), cover } : null, tasks, inbox, reviewsForMe, myReviews, score: sc[w.id] || null, rank: sc[w.id] && sc[w.id].rank, of: sc[w.id] && sc[w.id].of,
      policy: POLICY.ALL, sections: POLICY.SECTIONS, company: { ...company, coachSpots: (() => { const n = Number(st.spotsTotal); return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.round(n)) : 5; })(), coachClaimed: (s.spotClaims || []).length }, clients, team: mates, hrPeople, workerId: w.id,
      // Task 50: what the monthly business study learnt (no individual people for workers)
      brain: (() => { try { return require('./insight.js').forAI(s, false); } catch (_) { return null; } })(),
      recent: team.threads.filter((x) => x.thread === 'ai:' + w.id && x.from === 'ai').slice(-6).map((x) => ({ text: String(x.text || ''), at: x.at })),
      // the last turns of this AI chat (oldest first), so "yes", "explain that again" and "I mean..." make sense
      busy: busyOf(team, w.id),
      mem: (team.aiMem && team.aiMem[w.id]) || null,
      hist: team.threads.filter((x) => x.thread === 'ai:' + w.id).slice(-8).filter((x) => Date.now() - Date.parse(x.at || 0) < 6 * 3600000).map((x) => ({ from: x.from === 'ai' ? 'ai' : 'me', text: String(x.text || '').slice(0, 1500), offer: x.offer || '', asked: x.asked || '' })) };
  }
  function doersOfRow(team, s, r) {
    const p = X().P(s).projects.find((x) => x.id === r.projectId); return p ? doers(team, p, r.skill, r.itemId) : [];
  }
  function homeFor(s, w) {
    const now = Date.now(); const team = T(s); const portal = X().P(s);
    const rows = plan(s, now); const sc = scores(s, rows, now);
    const clients = {};
    rows.forEach((r) => {
      const mine = doersOfRow(team, s, r).includes(w.id);
      if (!mine && !isHr(w) && !canSeeClient(team, portal, w, r.clientId)) return;
      const c = portal.clients.find((k) => k.id === r.clientId);
      if (!clients[r.clientId]) clients[r.clientId] = { id: c.id, name: c.name, first: String(c.name || '').split(/\s+/)[0], avatar: c.avatar || '', golden: !!c.golden, projects: {} };
      const cp = clients[r.clientId].projects;
      if (!cp[r.projectId]) { const p = portal.projects.find((x) => x.id === r.projectId); cp[r.projectId] = { id: p.id, title: p.title || 'Project', startDate: p.startDate, days: p.days, items: [] }; }
      const rv = team.reviews.filter((x) => x.itemId === r.itemId).pop();
      cp[r.projectId].items.push({ id: r.itemId, title: r.title, type: r.type, week: r.week, status: r.status, link: r.link, skill: r.skill, skillName: A.skillName(r.skill), mine, stdH: r.stdH, allowedH: r.allowedH, dueAt: r.dueAt, startAt: r.startAt,
        briefReady: r.briefReady, missing: r.missing, ask: r.briefReady ? '' : A.askForBrief(r.skill, r.missing, r.clientFirst), change: r.change, submitted: !!r.submitAt,
        workers: r.workers.map((id) => (team.workers.find((x) => x.id === id) || {}).name).filter(Boolean), review: rv ? { id: rv.id, status: rv.status, comments: (rv.comments || []).length, at: rv.at } : null });
    });
    const clientList = Object.values(clients).map((c) => {
      const msgs = portal.messages.filter((m) => m.clientId === c.id && m.from !== 'system');
      const seen = (w.seen || {})['c:' + c.id] || '';
      const last = msgs[msgs.length - 1];
      return { ...c, projects: Object.values(c.projects), unread: msgs.filter((m) => m.from === 'client' && m.at > seen).length, lastAt: last ? last.at : null,
        last: last ? { from: last.from, mine: last.by === w.id, who: last.from === 'client' ? c.first : last.by ? (last.by === w.id ? 'You' : String(last.byName || '').split(' ')[0]) : 'Admin', text: String(last.text || (last.voiceUrl ? 'Voice note' : last.file ? 'File' : '')).slice(0, 120) } : null };
    }).sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));
    const teamSeen = (w.seen || {}).team || '';
    const ctx = workerContext(s, w, rows, sc, now);
    const leaderboard = team.workers.filter((x) => sc[x.id] && sc[x.id].score != null).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar || '', skills: x.skills, score: sc[x.id].score, points: sc[x.id].points, rank: sc[x.id].rank })).sort((a, b) => a.rank - b.rank);
    return {
      me: publicWorker(w, true), score: sc[w.id] || null, tips: A.scoreTips(sc[w.id]), leaderboard, groupAvatar: team.groupAvatar || '',
      away: ctx.away, busy: ctx.busy ? { kind: ctx.busy.kind, label: ctx.busy.label, until: ctx.busy.until, text: require('./team-ai-talk.js').timeLabel(ctx.busy.until) } : null, tasks: ctx.tasks, inbox: inboxOf(team, w.id, now).slice(0, 30).map((r) => ({ id: r.id, at: r.at, clientId: r.clientId, client: r.client, skillName: r.skillName, projectTitle: r.projectTitle, items: r.items, need: r.need, part: r.part, full: r.full, why: r.why, mood: r.mood, urgent: r.urgent, deadline: r.deadline, file: r.file, voiceUrl: r.voiceUrl,
        work: r.items.map((i) => { const rv = team.reviews.filter((x) => x.itemId === i.id).pop(); const it = (portal.projects.find((p) => p.id === i.projectId) || { items: [] }).items.find((z) => z.id === i.id) || {}; return { id: i.id, title: i.title, link: it.link || (rv && (rv.link || (rv.file && rv.file.url))) || '', file: rv && rv.file ? rv.file : null, status: it.status || i.status }; }) })),
      clients: clientList,
      reviews: team.reviews.filter((r) => r.status === 'open' || (r.status === 'sent' && Date.now() - Date.parse(r.sentAt || r.at) < 7 * DAY)).filter((r) => r.by === w.id || isHr(w) || canSeeClient(team, portal, w, r.clientId)).slice(-60).reverse().map((r) => reviewView(team, r, w.id)),
      team: team.workers.filter((x) => x.status === 'active').map((x) => ({ ...publicWorker(x), away: !!awayOf(team, x.id, now) })),
      leaves: team.leaves.filter((l) => !l.cancelled && dayMs(l.from) + l.days * DAY > now && (isHr(w) || l.workerId === w.id)).map((l) => leaveView(team, l)),
      teamUnread: team.threads.filter((m) => m.thread === 'team' && m.at > teamSeen && m.from !== w.id && m.kind !== 'join').length,
      dm: ctx.dm,
      skillsList: A.SKILLS.map((k) => ({ id: k.id, name: k.name, role: k.role })), avatars: X().publicAvatars(portal), policyVersion: POLICY.VERSION, uploads: HAS_CLOUDINARY ? 'cloudinary' : (IS_VERCEL ? 'none' : 'local')
    };
  }
  function leaveView(team, l) {
    const w = team.workers.find((x) => x.id === l.workerId) || {};
    return { id: l.id, workerId: l.workerId, name: w.name || '', from: l.from, days: l.days, until: leaveUntil(l), kind: l.kind, note: l.note || '', by: l.byName || 'Admin',
      cover: Object.entries(l.cover || {}).map(([sk, id]) => ({ skill: sk, skillName: A.skillName(sk), id, name: (team.workers.find((x) => x.id === id) || {}).name || 'No one free' })) };
  }

  // ============================================================
  // WORKER ROUTES
  // ============================================================
  const limited = (k, n, ms) => X().limited(k, n, ms);
  app.get('/api/team/join-info', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore(); const team = T(s);
    const skills = A.SKILLS.map((k) => ({ id: k.id, name: k.name, role: k.role }));
    const avatars = X().publicAvatars(X().P(s));
    const inv = String(req.query.invite || ''); const join = String(req.query.join || '');
    if (inv) {
      const i = team.invites.find((x) => x.tokenHash === tokHash(inv));
      if (!i || i.usedAt || Date.now() > Date.parse(i.expiresAt)) return res.status(404).json({ error: 'This invite link has expired or was already used. Ask the admin for a new one.' });
      return res.json({ kind: 'invite', name: i.name, email: i.email, skills: i.skills, skillsList: skills, avatars });
    }
    if (join && team.joinKey && X().safeEq(join, team.joinKey)) return res.json({ kind: 'join', skillsList: skills, avatars });
    res.status(404).json({ error: 'This link is not valid any more. Ask the admin for the current link.' });
  }));
  app.post('/api/team/register', wrap(async (req, res) => {
    const b = req.body || {};
    if (limited('treg:' + X().ipOf(req), 8, H)) return res.status(429).json({ error: 'Too many tries. Please wait a while.' });
    const name = clean(b.name, 80); const email = clean(b.email, 160).toLowerCase(); const phone = clean(b.phone, 32); const pw = String(b.password || '');
    if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (pw.length < 8) return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
    let skills = okSkills(b.skills, true);
    if (!skills.length) return res.status(400).json({ error: 'Pick at least one skill.' });
    const avatar = X().okAdminImageUrl(b.avatar) || X().okMediaUrl(b.avatar) || '';
    let err = ''; let w = null; let status = 'pending';
    await mutateStore((s) => {
      const team = ensure(s);
      let inv = null;
      if (b.invite) { inv = team.invites.find((x) => x.tokenHash === tokHash(String(b.invite))); if (!inv || inv.usedAt || Date.now() > Date.parse(inv.expiresAt)) { err = 'This invite link has expired. Ask the admin for a new one.'; return; } }
      else if (!b.join || !X().safeEq(String(b.join), team.joinKey)) { err = 'This link is not valid any more. Ask the admin for the current link.'; return; }
      if (team.workers.some((x) => X().emailKey(x.email) === X().emailKey(email) && x.status !== 'gone')) { err = 'An account with this email already exists. Log in instead.'; return; }
      if (inv) { status = 'active'; inv.usedAt = nowIso(); if (!inv.hr) skills = skills.filter((k) => k !== 'hr'); if (inv.hr && !skills.includes('hr')) skills.push('hr'); }
      w = { id: newId(), name, email, phone, skills, status, avatar, pwHash: X().hashPw(pw), loginVersion: 1, createdAt: nowIso(), joinedVia: inv ? 'invite' : 'link', approvedAt: inv ? nowIso() : null, salary: 0, seen: {}, push: [] };
      team.workers.push(w);
      addThread(team, 'team', 'system', inv ? `${name} joined the team as ${skills.map(A.roleName).join(', ')}.` : `${name} asked to join as ${skills.map(A.roleName).join(', ')}. Waiting for the admin.`, { kind: 'join' });
    });
    if (err) return res.status(400).json({ error: err });
    setSession(res, w);
    if (status === 'pending' && X().pushAdmin) X().pushAdmin({ title: 'New team signup', body: `${name} wants to join as ${skills.map(A.roleName).join(', ')}. Approve in Team.`, url: '/admin?team=people', tag: 'fd-team-join' }, null, { always: true }).catch(() => {});
    res.json({ ok: true, status });
  }));
  app.post('/api/team/login', wrap(async (req, res) => {
    const email = clean((req.body || {}).email, 160).toLowerCase(); const pw = String((req.body || {}).password || '');
    if (limited('tlog:' + X().ipOf(req), 12, 15 * 60000) || limited('tloge:' + email, 8, 15 * 60000)) return res.status(429).json({ error: 'Too many tries. Please wait 15 minutes.' });
    // Task 60: wrong tries are also counted across every server
    const lim = app.locals.fdLimiter;
    if (lim) { const wait = await lim.blocked('team-email', email).catch(() => 0); if (wait) return res.status(429).json({ error: `Too many tries. Please wait ${wait} minute${wait === 1 ? '' : 's'}, or reset your password.` }); }
    const s = await readStore();
    const w = T(s).workers.filter((x) => X().emailKey(x.email) === X().emailKey(email)).sort((a, b) => (a.status === 'gone') - (b.status === 'gone'))[0];
    if (!w || !X().checkPw(w, pw)) {
      const r = lim ? await lim.fail('team-email', email).catch(() => null) : null;
      if (r && r.wait) return res.status(429).json({ error: `Too many tries. Please wait ${r.wait} minutes, or reset your password.` });
      return res.status(400).json({ error: 'Wrong email or password.' });
    }
    if (w.status === 'gone') return res.status(403).json({ error: 'This account is closed.', gone: true, exit: w.exit || null });
    if (lim) await lim.clear('team-email', email).catch(() => {});
    setSession(res, w); res.json({ ok: true, status: w.status });
  }));
  app.post('/api/team/look', requireWorker(async (req, res) => {
    const look = cleanLook((req.body || {}).look);
    await mutateStore((st) => { const x = T(st).workers.find((k) => k.id === req.w.id); if (x) x.look = look; });
    res.json({ ok: true, look });
  }, { pending: true }));
  app.post('/api/team/logout', (req, res) => { res.setHeader('Set-Cookie', 'fd_team=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'); res.json({ ok: true }); });
  app.post('/api/team/forgot', wrap(async (req, res) => {
    const email = clean((req.body || {}).email, 160).toLowerCase();
    if (limited('tfg:' + X().ipOf(req), 5, H)) return res.status(429).json({ error: 'Please wait a while before trying again.' });
    let w = null; let store = null;
    await mutateStore((s) => { w = T(s).workers.find((x) => X().emailKey(x.email) === X().emailKey(email) && x.status !== 'gone'); if (w) { w.resetNonce = crypto.randomBytes(8).toString('hex'); w = { ...w }; store = s; } });
    if (w) {
      const exp = Date.now() + RESET_TTL; const b = `${w.id}.${w.resetNonce}.${exp}`;
      const url = `${X().originOf(req)}/team/?reset=${encodeURIComponent(b + '.' + hm('r.' + b))}`;
      await mailWorker(store, req, w.email, { subject: 'Reset your FD Team password', kicker: 'FD Team', title: 'Set a new password', lines: [`Hi ${escHtml(w.name.split(' ')[0])}, tap the button to set a new password. The link works for 2 hours.`], button: 'Set new password', buttonUrl: url });
    }
    res.json({ ok: true });
  }));
  app.post('/api/team/reset', wrap(async (req, res) => {
    const t = String((req.body || {}).token || ''); const pw = String((req.body || {}).password || '');
    const p = t.split('.'); if (p.length !== 4 || !X().safeEq(p[3], hm('r.' + p.slice(0, 3).join('.'))) || Date.now() > Number(p[2])) return res.status(400).json({ error: 'This link has expired. Ask for a new one.' });
    if (pw.length < 8) return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
    let w = null;
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === p[0] && k.resetNonce === p[1] && k.status !== 'gone'); if (!x) return; x.pwHash = X().hashPw(pw); x.resetNonce = ''; x.loginVersion = (x.loginVersion || 1) + 1; w = { ...x }; });
    if (!w) return res.status(400).json({ error: 'This link has expired. Ask for a new one.' });
    setSession(res, w); res.json({ ok: true, status: w.status });
  }));
  app.get('/api/team/me', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { s, w } = await currentWorker(req);
    if (!w) return res.json({ worker: null });
    // Task 60: stay logged in while the app is used: renew the login once a day
    const ss = readSession(req); if (ss && ss.issued && Date.now() - ss.issued > DAY) setSession(res, w);
    res.json({ worker: publicWorker(w, true), status: w.status, exit: w.status === 'gone' ? (w.exit || null) : null, skillsList: A.SKILLS.map((k) => ({ id: k.id, name: k.name, role: k.role })), avatars: X().publicAvatars(X().P(s)) });
  }));
  app.get('/api/team/home', requireWorker(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await syncRouting().catch((e) => console.error('team sync:', e.message));
    const s = await readStore(); const w = T(s).workers.find((x) => x.id === req.w.id);
    if (w && Date.now() - (Date.parse(w.lastSeenAt || 0) || 0) > 15 * 60000) await mutateStore((st) => { const x = T(st).workers.find((k) => k.id === w.id); if (x) x.lastSeenAt = nowIso(); }).catch(() => {}); // at most every 15 min
    res.json(homeFor(s, w));
  }));
  app.get('/api/team/policy', requireWorker(async (req, res) => res.json({ version: POLICY.VERSION, sections: POLICY.SECTIONS }), { pending: true }));
  app.post('/api/team/seen', requireWorker(async (req, res) => {
    const key = String((req.body || {}).key || '').slice(0, 40);
    if (!/^(team|c:[a-z0-9-]+|ai)$/i.test(key)) return res.status(400).json({ error: 'Bad key.' });
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); if (x) { x.seen = x.seen || {}; x.seen[key] = nowIso(); } });
    res.json({ ok: true });
  }));
  app.put('/api/team/profile', requireWorker(async (req, res) => {
    const b = req.body || {}; const avatar = b.avatar === '' ? '' : (X().okAdminImageUrl(b.avatar) || X().okMediaUrl(b.avatar) || null);
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); if (!x) return; if (avatar !== null) x.avatar = avatar; if (b.phone != null) x.phone = clean(b.phone, 32); if (b.name && clean(b.name, 80).length >= 2) x.name = clean(b.name, 80); });
    res.json({ ok: true });
  }, { pending: true }));
  app.post('/api/team/password', requireWorker(async (req, res) => {
    const { old, password } = req.body || {};
    if (!X().checkPw(req.w, old)) return res.status(400).json({ error: 'Your current password is not right.' });
    if (String(password || '').length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
    let w = null;
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); x.pwHash = X().hashPw(password); x.loginVersion = (x.loginVersion || 1) + 1; w = { ...x }; });
    setSession(res, w); res.json({ ok: true });
  }, { pending: true }));
  // uploads (work files, voice notes, photos)
  app.post('/api/team/upload-sign', requireWorker(async (req, res) => {
    if (HAS_CLOUDINARY) return res.json(X().signFor('first-digitals/team'));
    if (IS_VERCEL) return res.status(400).json({ error: 'Uploads are not switched on yet. Ask the admin to connect Cloudinary.' });
    res.json({ mode: 'local' });
  }, { pending: true }));
  app.post('/api/team/files', requireWorker(async (req, res) => {
    X().chatUpload.single('file')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 10 MB. Videos can be up to 100 MB.' : (err.message || 'Upload failed.') });
      X().chatFileDone(req, res);
    });
  }, { pending: true }));

  // ----- client chats (the client sees every reply as "First Digitals") -----
  function chatView(m, c, team, wid) {
    const who = m.from === 'client' ? c.name : m.from === 'system' ? 'First Digitals' : m.by ? (m.by === wid ? 'You' : (m.byName || 'Teammate')) : 'Admin';
    return { id: m.id, from: m.from, kind: m.kind || '', who, mine: m.from === 'admin' && m.by === wid, byAdmin: m.from === 'admin' && !m.by, bySkill: m.bySkill ? A.roleName(m.bySkill) : '',
      text: m.text || '', voiceUrl: m.voiceUrl || '', voiceSec: m.voiceSec || 0, file: m.file || null, at: m.at, ref: m.ref || null, via: m.via || '', chatCall: m.chatCallId ? { id: m.chatCallId, link: m.link || '' } : null, seen: m.from === 'admin' ? !!m.seenByClient : true };
  }
  app.get('/api/team/chat/:clientId', requireWorker(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = req.s; const team = T(s); const portal = X().P(s);
    const c = portal.clients.find((k) => k.id === req.params.clientId);
    if (!c || !canSeeClient(team, portal, req.w, c.id)) return res.status(404).json({ error: 'You are not on this client\'s work.' });
    const list = portal.messages.filter((m) => m.clientId === c.id).slice(-300).map((m) => chatView(m, c, team, req.w.id));
    const lastAt = portal.messages.reduce((mx, m) => (m.clientId === c.id ? Math.max(mx, Date.parse(m.at) || 0) : mx), 0);
    const meNow = team.workers.find((k) => k.id === req.w.id) || {};
    if (lastAt > (Date.parse((meNow.seen || {})['c:' + c.id] || 0) || 0)) await mutateStore((st) => { const x = T(st).workers.find((k) => k.id === req.w.id); if (x) { x.seen = x.seen || {}; x.seen['c:' + c.id] = nowIso(); } }).catch(() => {}); // only when there is something new
    const inbox = inboxOf(team, req.w.id).filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, need: r.need, at: r.at }));
    res.json({ client: { id: c.id, name: c.name, first: String(c.name || '').split(/\s+/)[0], avatar: c.avatar || '', golden: !!c.golden }, messages: list, inbox,
      projects: liveProjects(portal).filter((p) => p.clientId === c.id).map((p) => ({ id: p.id, title: p.title || 'Project', items: (p.items || []).map((i) => ({ id: i.id, title: i.title })) })) });
  }));
  app.post('/api/team/chat/:clientId', requireWorker(async (req, res) => {
    const b = req.body || {}; const text = cleanText(b.text, 4000);
    if (limited('tchat:' + req.w.id, 40, 10 * 60000)) return res.status(429).json({ error: 'You are sending very fast. Please wait a moment.' });
    const file = X().cleanFile(b.file); const voiceUrl = X().okMediaUrl(b.voiceUrl); const voiceSec = Math.min(Math.max(Math.round(Number(b.voiceSec) || 0), 0), 600);
    if (b.file && !file) return res.status(400).json({ error: 'That file could not be attached. Please upload it again.' });
    if (!text && !file && !voiceUrl) return res.status(400).json({ error: 'Write a message first.' });
    let msg = null; let c = null; let store = null; let err = '';
    await mutateStore((s) => {
      const team = T(s); const portal = X().P(s);
      c = portal.clients.find((k) => k.id === req.params.clientId);
      const w = team.workers.find((k) => k.id === req.w.id);
      if (!c || !canSeeClient(team, portal, w, c.id)) { err = 'You are not on this client\'s work.'; return; }
      msg = { id: newId(), clientId: c.id, from: 'admin', by: w.id, byName: w.name, bySkill: skillOn(team, portal, w, c.id), text, voiceUrl, voiceSec, voiceText: clean(b.voiceText, 2000), at: nowIso(), seenByAdmin: true, seenByClient: false, ref: X().makeRef(portal, c.id, b.ref), ...(file ? { file } : {}) };
      portal.messages.push(msg);
      markDone(team, w.id, (r) => r.clientId === c.id && Date.parse(r.at) <= Date.now(), 'replied');
      c = { ...c }; store = s;
    });
    if (err) return res.status(404).json({ error: err });
    const r = await X().notifyChat(store, req, c, msg).catch(() => ({ emailed: false }));
    res.json({ ok: true, message: chatView(msg, c, T(store), req.w.id), emailed: r.emailed });
  }));
  app.post('/api/team/routed/:id/done', requireWorker(async (req, res) => {
    let n = 0; await mutateStore((s) => { n = markDone(T(s), req.w.id, (r) => r.id === req.params.id, 'done'); });
    res.json({ ok: true, done: n });
  }));

  // ----- team chat and the AI -----
  function threadView(team, m, wid) {
    const w = team.workers.find((x) => x.id === m.from);
    return { id: m.id, from: m.from, who: m.from === 'admin' ? 'Admin' : m.from === 'ai' ? 'FD AI' : m.from === 'system' ? '' : (m.from === wid ? 'You' : (w ? w.name : 'Former member')), avatar: w ? w.avatar || '' : '', mine: m.from === wid,
      text: m.text, file: m.file || null, voiceUrl: m.voiceUrl || '', voiceSec: m.voiceSec || 0, at: m.at, kind: m.kind || '', chatCall: m.chatCallId ? { id: m.chatCallId, link: m.link || '' } : null, hr: !!(w && isHr(w)), draft: m.draft || '', clientId: m.clientId || '', relay: m.relay || null, relaySent: m.relaySent || null };
  }
  app.get('/api/team/thread/:key', requireWorker(async (req, res) => {
    if (req.params.key === 'ai' && process.env.SENSE_OFF !== '1') require('./team-ai-meaning.js').build(Sense()).catch(() => {}); // get the meaning reader ready while they type
    res.setHeader('Cache-Control', 'no-store');
    const key = req.params.key === 'ai' ? 'ai:' + req.w.id : req.params.key === 'team' ? 'team' : null;
    if (!key) return res.status(404).json({ error: 'Not found.' });
    const team = T(req.s);
    res.json({ messages: team.threads.filter((m) => m.thread === key).slice(-200).map((m) => threadView(team, m, req.w.id)) });
  }));
  // the worker tapped Send (or Cancel) on an errand card: remember it, so the card shows as done after a reload
  app.post('/api/team/ai/relay/:id', requireWorker(async (req, res) => {
    const b = req.body || {}; let ok = false;
    await mutateStore((st) => { const m = T(st).threads.find((x) => x.id === req.params.id && x.thread === 'ai:' + req.w.id && x.relay); if (!m) return; m.relaySent = { ...(m.relaySent || {}), [String(b.to || 'all').slice(0, 40)]: b.cancel ? 'cancelled' : nowIso() }; ok = true; });
    res.json({ ok });
  }));
  app.post('/api/team/thread/team', requireWorker(async (req, res) => {
    const b = req.body || {}; const text = cleanText(b.text, 3000); const file = X().cleanFile(b.file); const voiceUrl = X().okMediaUrl(b.voiceUrl);
    if (limited('tteam:' + req.w.id, 40, 10 * 60000)) return res.status(429).json({ error: 'Please slow down a little.' });
    if (!text && !file && !voiceUrl) return res.status(400).json({ error: 'Write a message first.' });
    let m = null; let others = [];
    await mutateStore((s) => { const team = T(s); m = addThread(team, 'team', req.w.id, text, { ...(file ? { file } : {}), ...(voiceUrl ? { voiceUrl, voiceSec: Math.min(600, Math.round(Number(b.voiceSec) || 0)), voiceText: clean(b.voiceText, 2000) } : {}) }); others = team.workers.filter((x) => x.status === 'active' && x.id !== req.w.id).map((x) => x.id); m = threadView(team, m, req.w.id); });
    pushWorkers(others, { title: `${req.w.name.split(' ')[0]} · Team chat`, body: text ? text.slice(0, 120) : file ? 'Sent a file' : 'Sent a voice note', url: '/team/#chats', tag: 'fd-team-chat' }).catch(() => {});
    res.json({ ok: true, message: m });
  }));
  // turn the auto-reply off (or on) from the app
  app.post('/api/team/status', requireWorker(async (req, res) => {
    const b = req.body || {}; const off = !!b.off || b.kind === 'clear';
    const mins = Math.max(10, Math.min(24 * 60, Math.round(Number(b.minutes) || 120)));
    await mutateStore((st) => { setBusy(T(st), req.w.id, off ? { kind: 'clear' } : { kind: 'busy', label: 'busy', until: Date.now() + mins * 60000 }); });
    const s = await readStore(); res.json({ ok: true, busy: busyOf(T(s), req.w.id) });
  }));
  app.post('/api/team/ai', requireWorker(async (req, res) => {
    const q = clean((req.body || {}).q, 2000); if (!q) return res.status(400).json({ error: 'Ask me something.' });
    if (limited('tai:' + req.w.id, 60, 10 * 60000)) return res.status(429).json({ error: 'Please wait a moment.' });
    await require('./team-train.js').ready(1500);
    await syncRouting().catch(() => {});
    const s = await readStore(); const w = T(s).workers.find((x) => x.id === req.w.id);
    const now = Date.now(); const rows = plan(s, now); const sc = scores(s, rows, now);
    // word rules first; when they are unsure, the built-in meaning reader works out what kind of question it is
    if (process.env.SENSE_OFF !== '1') await Sense().prime([q], 1500).catch(() => {}); // meaning fingerprint first, so skill / hold-up / files readers can use it
    const a = await require('./team-ai-meaning.js').answer(A, q, workerContext(s, w, rows, sc, now), now, process.env.SENSE_OFF === '1' ? null : Sense(), 2500).catch(() => A.answerWorker(q, workerContext(s, w, rows, sc, now), now));
    let out = null; const did = { concern: null, blockers: [] };
    // the answer is what matters: if saving the history fails (GitHub busy), still give the answer
    await mutateStore((st) => { const team = T(st); addThread(team, 'ai:' + w.id, w.id, q);
      // what the AI decided to do: a private concern for the admin, and "held up" notes (never sent to HR or the client by itself)
      const H = app.locals.teamHr;
      (a.actions || []).forEach((x) => {
        try {
          if (x.type === 'concern' && H && H.fileConcern) { const r = H.fileConcern(st, { fromId: w.id, subjectId: x.subjectId, cues: x.cues, quote: x.quote, evidence: x.evidence }); if (r) did.concern = { id: r.case.id, updated: r.updated, about: r.case.workerName, title: r.case.title }; }
          if (x.type === 'status') { setBusy(team, w.id, x); return; }
          if (x.type === 'blocker' && H && H.addBlocker) { const b = H.addBlocker(st, { workerId: w.id, workerName: w.name, kind: x.kind, owner: x.owner, label: x.label, text: x.text, keepText: !!x.keepText, source: 'AI chat' }); if (b) did.blockers.push({ kind: x.kind, owner: x.owner, label: x.label }); }
        } catch (e) { console.error('team ai action:', e.message); }
      });
      // Task 44: remember the long chat (facts they told, nickname, jokes and replies used, topics, questions)
      try { const Mem = require('./team-ai-memory.js'); team.aiMem = team.aiMem && typeof team.aiMem === 'object' ? team.aiMem : {}; team.aiMem[w.id] = Mem.learn(team.aiMem[w.id], q, a, now); } catch (e) { console.error('team ai memory:', e.message); }
      const m = addThread(team, 'ai:' + w.id, 'ai', a.text, { ...(a.draft ? { draft: a.draft, clientId: a.clientId || '' } : {}), ...(a.offer ? { offer: String(a.offer).slice(0, 200) } : {}), ...(a.asked ? { asked: String(a.asked).slice(0, 300) } : {}), ...(a.relay ? { relay: a.relay } : {}) }); out = threadView(team, m, w.id);
      const mine = team.threads.filter((x) => x.thread === 'ai:' + w.id); if (mine.length > 200) { const cut = new Set(mine.slice(0, mine.length - 200).map((x) => x.id)); team.threads = team.threads.filter((x) => !cut.has(x.id)); } }).catch((e) => {
      console.error('team ai: history not saved:', e.message);
      out = threadView(T(s), { id: 'tmp' + Date.now().toString(36), thread: 'ai:' + w.id, from: 'ai', text: a.text, at: nowIso(), ...(a.draft ? { draft: a.draft, clientId: a.clientId || '' } : {}) }, w.id);
    });
    // tell the admin (only the admin) about a new concern or something only they can clear
    try {
      const first = String(w.name || '').split(/\s+/)[0];
      if (did.concern && !did.concern.updated) await X().pushAdmin(s, { title: 'Private concern from ' + first, body: did.concern.title + '. Open Team, then HR, to read it. Only you can see this.', url: '/admin?team=hr' }).catch(() => {});
      const adminB = did.blockers.filter((b) => b.owner === 'admin');
      if (adminB.length) await X().pushAdmin(s, { title: first + ' is held up', body: adminB.map((b) => b.label).join(', '), url: '/admin?team=hr' }).catch(() => {});
    } catch (_) {}
    res.json({ ok: true, answer: out, did });
  }));

  // ----- roadmap work -----
  function findItem(portal, itemId) {
    for (const p of portal.projects) { const it = (p.items || []).find((i) => i.id === itemId); if (it) return { p, it }; }
    return {};
  }
  app.post('/api/team/items/:itemId/start', requireWorker(async (req, res) => {
    let err = '';
    await mutateStore((s) => {
      const team = T(s); const { p, it } = findItem(X().P(s), req.params.itemId);
      if (!it || !doers(team, p, A.skillOfItem(it, itemMeta(team, it.id)), it.id).includes(req.w.id)) { err = 'This piece is not yours.'; return; }
      if (it.status === 'planned') it.status = 'working';
      team.items[it.id] = { ...itemMeta(team, it.id), startedAt: itemMeta(team, it.id).startedAt || nowIso() };
    });
    if (err) return res.status(400).json({ error: err });
    res.json({ ok: true });
  }));
  app.post('/api/team/reviews', requireWorker(async (req, res) => {
    const b = req.body || {}; const note = cleanText(b.note, 2000); const file = X().cleanFile(b.file);
    const link = /^https?:\/\/[^\s]{4,400}$/i.test(String(b.link || '').trim()) ? String(b.link).trim() : '';
    if (!file && !link) return res.status(400).json({ error: 'Attach the work or paste a link to it.' });
    let err = ''; let rv = null; let notify = [];
    await mutateStore((s) => {
      const team = T(s); const portal = X().P(s); const { p, it } = findItem(portal, String(b.itemId || ''));
      if (!it) { err = 'That piece was not found.'; return; }
      const skill = A.skillOfItem(it, itemMeta(team, it.id));
      if (!doers(team, p, skill, it.id).includes(req.w.id) && !assigned(team, p, skill, it.id).includes(req.w.id)) { err = 'Only the people on this piece can send it for review.'; return; }
      const c = portal.clients.find((k) => k.id === p.clientId);
      const prev = team.reviews.filter((x) => x.itemId === it.id);
      prev.forEach((x) => { if (x.status === 'open') x.status = 'replaced'; });
      rv = { id: newId(), itemId: it.id, projectId: p.id, clientId: p.clientId, client: c ? c.name : '', title: it.title, skill, by: req.w.id, byName: req.w.name, at: nowIso(), note, link, file, status: 'open', version: prev.length + 1, comments: [] };
      team.reviews.push(rv); if (team.reviews.length > CAP.reviews) team.reviews.splice(0, team.reviews.length - CAP.reviews);
      const meta = itemMeta(team, it.id);
      team.items[it.id] = { ...meta, firstReviewAt: it.status === 'changes' ? (meta.firstReviewAt || rv.at) : (meta.firstReviewAt || rv.at), firstReviewBy: meta.firstReviewBy || req.w.id, lastReviewAt: rv.at };
      if (it.status === 'planned') it.status = 'working';
      markDone(team, req.w.id, (r) => (r.items || []).some((x) => x.id === it.id), 'sent for review');
      addThread(team, 'team', 'system', `${req.w.name} sent ${it.title}${c ? ' (' + c.name + ')' : ''} for review${rv.version > 1 ? ' (version ' + rv.version + ')' : ''}.`, { kind: 'review', reviewId: rv.id });
      notify = team.workers.filter((x) => x.status === 'active' && x.id !== req.w.id && (isHr(x) || canSeeClient(team, portal, x, p.clientId) || (x.skills || []).includes(skill))).map((x) => x.id);
      rv = reviewView(team, rv, req.w.id);
    });
    if (err) return res.status(400).json({ error: err });
    pushWorkers(notify, { title: 'New work to review', body: `${req.w.name.split(' ')[0]} sent ${rv.title} for review.`, url: '/team/#reviews', tag: 'fd-team-rv-' + rv.id }).catch(() => {});
    res.json({ ok: true, review: rv });
  }));
  app.post('/api/team/reviews/:id/comment', requireWorker(async (req, res) => {
    const text = cleanText((req.body || {}).text, 2000); const ok = !!(req.body || {}).ok;
    if (!text && !ok) return res.status(400).json({ error: 'Write a suggestion first.' });
    let rv = null; let author = null; let err = '';
    await mutateStore((s) => {
      const team = T(s); const r = team.reviews.find((x) => x.id === req.params.id);
      if (!r || (!isHr(req.w) && r.by !== req.w.id && !canSeeClient(team, X().P(s), req.w, r.clientId) && !(req.w.skills || []).includes(r.skill))) { err = 'Review not found.'; return; }
      r.comments = r.comments || []; r.comments.push({ id: newId(), by: req.w.id, byName: req.w.name, hr: isHr(req.w), text: text || 'Looks good to me.', ok, at: nowIso() });
      author = r.by; rv = reviewView(team, r, req.w.id);
    });
    if (err) return res.status(404).json({ error: err });
    if (author && author !== req.w.id) pushWorkers([author], { title: `${req.w.name.split(' ')[0]} on ${rv.title}`, body: text || 'Looks good to me.', url: '/team/#reviews', tag: 'fd-team-rv-' + rv.id }).catch(() => {});
    res.json({ ok: true, review: rv });
  }));
  // the expert who made it decides: only they (or someone else on the piece, or the admin) can send it to the client
  async function sendReview(req, res, actor) {
    let err = ''; let c = null; let it0 = null; let store = null; let rv = null;
    await mutateStore((s) => {
      const team = T(s); const portal = X().P(s); const r = team.reviews.find((x) => x.id === req.params.id);
      if (!r || r.status !== 'open') { err = 'This review is not open.'; return; }
      const { p, it } = findItem(portal, r.itemId); if (!it) { err = 'That piece was removed from the roadmap.'; return; }
      if (actor !== 'admin' && r.by !== actor.id && !assigned(team, p, r.skill, it.id).includes(actor.id) && !doers(team, p, r.skill, it.id).includes(actor.id)) { err = 'Only the person who made this piece decides when it goes to the client.'; return; }
      c = portal.clients.find((k) => k.id === p.clientId); if (!c) { err = 'Client not found.'; return; }
      const at = nowIso();
      it.link = r.link || (r.file && r.file.url) || it.link || ''; it.status = 'delivered'; it.deliveredAt = at; if (!it.firstDeliveredAt) it.firstDeliveredAt = at; it.approvedAt = null; it.changeRequest = null;
      it.sentAt = at; it.sendCount = (it.sendCount || 0) + 1;
      portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'sent', text: `${it.title} is ready. Open it from your roadmap to approve it or ask for changes.`, voiceUrl: '', voiceSec: 0, at, seenByAdmin: true, seenByClient: false, ref: { projectId: p.id, projectTitle: p.title || 'Project', itemId: it.id, itemTitle: it.title, itemType: it.type, week: it.week }, names: [it.title] });
      r.status = 'sent'; r.sentAt = at; r.sentBy = actor === 'admin' ? 'admin' : actor.id; r.sentByName = actor === 'admin' ? 'Admin' : actor.name;
      team.items[it.id] = { ...itemMeta(team, it.id), sentAt: itemMeta(team, it.id).sentAt || at, lastSentAt: at };
      addThread(team, 'team', 'system', `${r.sentByName} sent ${it.title} to ${c.name}.`, { kind: 'sent' });
      c = { ...c }; it0 = { ...it }; store = s; rv = reviewView(team, r, actor === 'admin' ? '' : actor.id);
    });
    if (err) return res.status(400).json({ error: err });
    const n = await X().notifyDelivered(store, req, c, it0).catch(() => ({}));
    res.json({ ok: true, review: rv, ...n });
  }
  app.post('/api/team/reviews/:id/send', requireWorker(async (req, res) => sendReview(req, res, req.w)));
  app.post('/api/team/reviews/:id/withdraw', requireWorker(async (req, res) => {
    let err = ''; await mutateStore((s) => { const r = T(s).reviews.find((x) => x.id === req.params.id); if (!r || r.by !== req.w.id || r.status !== 'open') { err = 'You can only take back your own open review.'; return; } r.status = 'withdrawn'; });
    if (err) return res.status(400).json({ error: err }); res.json({ ok: true });
  }));

  // ----- HR: leave -----
  function addLeave(s, b, byName, byId) {
    const team = T(s); const portal = X().P(s);
    const w = team.workers.find((x) => x.id === String(b.workerId || '')); if (!w || w.status !== 'active') return { error: 'Team member not found.' };
    const from = /^\d{4}-\d{2}-\d{2}$/.test(String(b.from || '')) ? String(b.from) : dayStr(Date.now());
    const days = Math.min(Math.max(parseInt(b.days, 10) || 0, 1), 120);
    const kind = ['leave', 'holiday', 'sick'].includes(b.kind) ? b.kind : 'leave';
    const cover = {};
    (w.skills || []).filter((k) => k !== 'hr').forEach((sk) => { const c = b.cover && b.cover[sk] && team.workers.some((x) => x.id === b.cover[sk] && x.status === 'active' && x.id !== w.id) ? b.cover[sk] : pickCover(team, portal, w, sk, from, days); if (c) cover[sk] = c; });
    const l = { id: newId(), workerId: w.id, from, days, kind, note: clean(b.note, 300), by: byId || 'admin', byName: byName || 'Admin', createdAt: nowIso(), cover };
    team.leaves.push(l);
    const until = leaveUntil(l);
    addThread(team, 'ai:' + w.id, 'ai', `You are on ${kind} from ${from} to ${until} (${days} day${days > 1 ? 's' : ''}). ${Object.keys(cover).length ? 'Your work is covered by ' + [...new Set(Object.values(cover))].map((id) => team.workers.find((x) => x.id === id).name).join(', ') + '.' : ''} Your time and score are paused.`, { kind: 'leave' });
    [...new Set(Object.values(cover))].forEach((id) => addThread(team, 'ai:' + id, 'ai', `You are covering ${w.name}'s ${Object.keys(cover).filter((k) => cover[k] === id).map(A.skillName).join(' and ').toLowerCase()} from ${from} to ${until}. Client messages for that work will come to you. Ask me "what do I need to do now?".`, { kind: 'cover' }));
    addThread(team, 'team', 'system', `${w.name} is on ${kind} until ${until}.`, { kind: 'leave' });
    return { leave: leaveView(team, l), notify: [w.id, ...Object.values(cover)] };
  }
  app.post('/api/team/leave', requireWorker(async (req, res) => {
    if (!isHr(req.w)) return res.status(403).json({ error: 'Only HR or the admin can set leave.' });
    let out = null; await mutateStore((s) => { out = addLeave(s, req.body || {}, req.w.name, req.w.id); });
    if (out.error) return res.status(400).json({ error: out.error });
    pushWorkers(out.notify, { title: 'Leave updated', body: `${out.leave.name} is on ${out.leave.kind} until ${out.leave.until}.`, url: '/team/#today', tag: 'fd-team-leave' }).catch(() => {});
    res.json({ ok: true, leave: out.leave });
  }));
  app.delete('/api/team/leave/:id', requireWorker(async (req, res) => {
    if (!isHr(req.w)) return res.status(403).json({ error: 'Only HR or the admin can change leave.' });
    await mutateStore((s) => { const l = T(s).leaves.find((x) => x.id === req.params.id); if (l) l.cancelled = nowIso(); }); res.json({ ok: true });
  }));

  // ----- notifications on this device -----
  app.post('/api/team/push', requireWorker(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    const old = String((req.body || {}).old || ''); let n = 0;
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); if (!x) return; x.push = (x.push || []).filter((p) => p.endpoint !== sub.endpoint && p.endpoint !== old); x.push.push(sub); x.push = x.push.slice(-6); n = x.push.length; });
    res.json({ ok: true, devices: n });
  }, { pending: true }));
  app.post('/api/team/push/test', requireWorker(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); if (x) { x.push = (x.push || []).filter((p) => p.endpoint !== sub.endpoint); x.push.push(sub); } });
    const s = await readStore(); const r = await push.sendMany([sub], { title: 'FD Team', body: 'Notifications work on this device. Client messages for you and reviews will show up like this.', url: '/team/', tag: 'fd-test', ttl: 600 }, s);
    res.json({ ok: r.sent === 1, code: (r.codes || [])[0] || 0 });
  }, { pending: true }));
  app.post('/api/team/push/off', requireWorker(async (req, res) => {
    const ep = String((req.body || {}).endpoint || '');
    await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.w.id); if (x) x.push = (x.push || []).filter((p) => p.endpoint !== ep); });
    res.json({ ok: true });
  }, { pending: true }));

  // ============================================================
  // ADMIN ROUTES (Team tab)
  // ============================================================
  function adminPayload(s, req) {
    const team = T(s); const portal = X().P(s); const now = Date.now();
    const rows = plan(s, now); const sc = scores(s, rows, now); const cache = new Map();
    const origin = X().originOf(req);
    const projects = liveProjects(portal).map((p) => {
      const c = portal.clients.find((k) => k.id === p.clientId); if (!c) return null;
      const pr = rows.filter((r) => r.projectId === p.id);
      const skills = [...new Set(pr.map((r) => r.skill))];
      const tp = team.projects[p.id] || {};
      return { id: p.id, title: p.title || 'Project', clientId: c.id, client: c.name, avatar: c.avatar || '', golden: !!c.golden, status: p.status, startDate: p.startDate, days: p.days,
        skills: skills.map((sk) => { const b = briefOf(s, p, sk, cache); return { skill: sk, name: A.skillName(sk), workers: (tp.skills || {})[sk] || [], count: pr.filter((r) => r.skill === sk).length, brief: { ready: b.ready, readyAt: b.readyAt, missing: b.missing, nice: b.nice, manual: b.manual, evidence: b.evidence } }; }),
        items: pr.map((r) => { const meta = itemMeta(team, r.itemId); return { id: r.itemId, title: r.title, type: r.type, week: r.week, status: r.status, skill: r.skill, skillName: A.skillName(r.skill), assignees: meta.assignees || [], skillSet: meta.skill || null, workers: r.workers, doers: doersOfRow(team, s, r),
          stdH: r.stdH, allowedH: r.allowedH, allowH: meta.allowH || null, size: meta.size || null, stdSet: meta.stdH || null, dueAt: r.dueAt, dueSet: meta.dueAt || null, startAt: r.startAt, submitAt: r.submitAt, briefReady: r.briefReady, late: !r.submitAt && !r.delivered && r.dueAt && now > r.dueAt }; }) };
    }).filter(Boolean);
    return {
      skills: A.SKILLS.map((k) => ({ id: k.id, name: k.name, role: k.role, stdH: k.stdH })), dayHours: A.DAY_HOURS,
      hrDrafts: ((team.hr || {}).cases || []).filter((c) => c.status === 'draft').length, liveCalls: ((team.hr || {}).calls || []).filter((c) => c.status === 'live').length,
      joinUrl: team.joinKey ? `${origin}/team/?join=${encodeURIComponent(team.joinKey)}` : '', appUrl: `${origin}/team/`,
      workers: team.workers.filter((w) => w.status !== 'gone' || Date.now() - Date.parse(w.goneAt || w.createdAt) < 60 * DAY).map((w) => ({ ...publicWorker(w, true), salary: w.salary || 0, currency: w.currency || 'NGN', lastSeenAt: w.lastSeenAt || null, joinedVia: w.joinedVia,
        score: sc[w.id] || null, away: (() => { const l = awayOf(team, w.id, now); return l ? leaveView(team, l) : null; })(), load: loadOf(team, portal, w.id),
        open: rows.filter((r) => r.workers.includes(w.id) && !r.delivered).length, late: rows.filter((r) => r.workers.includes(w.id) && !r.submitAt && !r.delivered && r.dueAt && now > r.dueAt).length })),
      invites: team.invites.filter((i) => !i.usedAt && Date.parse(i.expiresAt) > now).map((i) => ({ id: i.id, name: i.name, email: i.email, skills: i.skills, hr: !!i.hr, createdAt: i.createdAt, expiresAt: i.expiresAt })),
      leaves: team.leaves.filter((l) => !l.cancelled && dayMs(l.from) + l.days * DAY > now - DAY).map((l) => leaveView(team, l)),
      projects, reviews: team.reviews.filter((r) => r.status === 'open' || Date.now() - Date.parse(r.sentAt || r.at) < 14 * DAY).slice(-80).reverse().map((r) => reviewView(team, r, '')),
      routed: team.routed.slice(-80).reverse().map((r) => ({ id: r.id, at: r.at, client: r.client, clientId: r.clientId, skillName: r.skillName, items: r.items, need: r.need, part: r.part, why: r.why, mood: r.mood, urgent: r.urgent,
        targets: (r.targets || []).map((id) => ({ id, name: (team.workers.find((x) => x.id === id) || {}).name || '?', done: !!(r.doneBy || {})[id], how: (r.how || {})[id] || '' })) })),
      unassigned: team.routed.filter((r) => !(r.targets || []).length && now - Date.parse(r.at) < 7 * DAY).length,
      teamChat: team.threads.filter((m) => m.thread === 'team').slice(-80).map((m) => threadView(team, m, 'admin')), groupAvatar: team.groupAvatar || '',
      dm: internals.dm ? internals.dm.summary(s, 'admin', now, rows) : null,
      policy: { version: POLICY.VERSION, sections: POLICY.SECTIONS }
    };
  }
  app.get('/api/team-admin', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s0 = await readStore(); if (!T(s0).createdAt || !T(s0).joinKey) await mutateStore((s) => { ensure(s); });
    await syncRouting().catch((e) => console.error('team sync:', e.message));
    res.json(adminPayload(await readStore(), req));
  }));
  const adminDone = async (req, res) => res.json({ ok: true, ...adminPayload(await readStore(), req) });
  app.post('/api/team-admin/invite', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; const name = clean(b.name, 80); const email = clean(b.email, 160).toLowerCase();
    if (name.length < 2) return res.status(400).json({ error: 'Enter their name.' });
    if (email && !isEmail(email)) return res.status(400).json({ error: 'That email does not look right.' });
    const skills = okSkills(b.skills, true);
    const token = crypto.randomBytes(18).toString('base64url'); let store = null;
    await mutateStore((s) => { const team = ensure(s); team.invites.push({ id: newId(), tokenHash: tokHash(token), name, email, skills, hr: skills.includes('hr'), createdAt: nowIso(), expiresAt: new Date(Date.now() + INVITE_TTL).toISOString() }); store = s; });
    const url = `${X().originOf(req)}/team/?invite=${encodeURIComponent(token)}`;
    let emailed = false;
    if (b.send && email) { const r = await mailWorker(store, req, email, { subject: 'Join the First Digitals team', kicker: 'FD Team', title: `Hi ${escHtml(name.split(' ')[0])}, you are invited`, lines: ['First Digitals has invited you to the team app. Tap the button, set your password and pick your avatar. The link works for 14 days.', skills.length ? `<strong>Your role:</strong> ${escHtml(skills.map(A.roleName).join(', '))}` : ''].filter(Boolean), button: 'Join the team', buttonUrl: url }); emailed = !!r.ok; }
    res.json({ ok: true, url, emailed, ...adminPayload(await readStore(), req) });
  }));
  app.delete('/api/team-admin/invites/:id', requireAuth, wrap(async (req, res) => { await mutateStore((s) => { T(s).invites = T(s).invites.filter((i) => i.id !== req.params.id); }); return adminDone(req, res); }));
  app.post('/api/team-admin/join-key', requireAuth, wrap(async (req, res) => { await mutateStore((s) => { ensure(s).joinKey = crypto.randomBytes(9).toString('base64url'); }); return adminDone(req, res); }));
  app.post('/api/team-admin/workers/:id/approve', requireAuth, wrap(async (req, res) => {
    let w = null; let store = null;
    await mutateStore((s) => { const team = T(s); const x = team.workers.find((k) => k.id === req.params.id); if (!x || x.status !== 'pending') return; x.status = 'active'; x.approvedAt = nowIso(); if (Array.isArray((req.body || {}).skills)) x.skills = okSkills(req.body.skills, true); addThread(team, 'team', 'system', `${x.name} joined the team as ${x.skills.map(A.roleName).join(', ')}.`, { kind: 'join' }); w = { ...x }; store = s; });
    if (!w) return res.status(400).json({ error: 'That signup was not found.' });
    pushWorkers([w.id], { title: 'Welcome to FD Team', body: 'Your account is approved. Open the app to see your work.', url: '/team/', tag: 'fd-team-ok' }).catch(() => {});
    mailWorker(store, req, w.email, { subject: 'You are in: FD Team', kicker: 'FD Team', title: `Welcome, ${escHtml(w.name.split(' ')[0])}`, lines: ['Your account is approved. Open the team app to see your work and read the employee policy.'], button: 'Open FD Team', buttonUrl: `${X().originOf(req)}/team/` }).catch(() => {});
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/workers/:id/decline', requireAuth, wrap(async (req, res) => { await mutateStore((s) => { const t = T(s); t.workers = t.workers.filter((k) => !(k.id === req.params.id && k.status === 'pending')); }); return adminDone(req, res); }));
  app.put('/api/team-admin/workers/:id', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; let err = '';
    await mutateStore((s) => {
      const team = T(s); const x = team.workers.find((k) => k.id === req.params.id); if (!x) { err = 'Not found.'; return; }
      if (Array.isArray(b.skills)) { const sk = okSkills(b.skills, true); if (!sk.length) { err = 'Keep at least one skill.'; return; } x.skills = sk; }
      if (b.salary != null) x.salary = Math.max(0, Math.min(1e10, Math.round(Number(b.salary) || 0)));
      if (b.currency && /^[A-Z]{3}$/.test(b.currency)) x.currency = b.currency;
      if (b.name && clean(b.name, 80).length >= 2) x.name = clean(b.name, 80);
      if (b.status === 'off' || b.status === 'active') { if (x.status !== 'pending' && x.status !== 'gone') { if (b.status === 'off') x.loginVersion = (x.loginVersion || 1) + 1; x.status = b.status; } }
    });
    if (err) return res.status(400).json({ error: err });
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/workers/:id/reset-link', requireAuth, wrap(async (req, res) => {
    let w = null; await mutateStore((s) => { const x = T(s).workers.find((k) => k.id === req.params.id && k.status !== 'gone'); if (x) { x.resetNonce = crypto.randomBytes(8).toString('hex'); w = { ...x }; } });
    if (!w) return res.status(404).json({ error: 'Not found.' });
    const exp = Date.now() + 24 * H; const b = `${w.id}.${w.resetNonce}.${exp}`;
    res.json({ ok: true, url: `${X().originOf(req)}/team/?reset=${encodeURIComponent(b + '.' + hm('r.' + b))}` });
  }));
  app.put('/api/team-admin/projects/:pid/assign', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; const skill = String(b.skill || ''); if (!A.SKILL[skill]) return res.status(400).json({ error: 'Pick a skill.' });
    let err = ''; let fresh = [];
    await mutateStore((s) => {
      const team = ensure(s); const p = X().P(s).projects.find((x) => x.id === req.params.pid); if (!p) { err = 'Project not found.'; return; }
      const ids = [...new Set((Array.isArray(b.workers) ? b.workers : []).map(String).filter((id) => team.workers.some((w) => w.id === id && w.status === 'active')))];
      const tp = team.projects[p.id] = team.projects[p.id] || { skills: {}, briefs: {}, assignedAt: {} };
      tp.skills = tp.skills || {}; tp.assignedAt = tp.assignedAt || {};
      fresh = ids.filter((id) => !(tp.skills[skill] || []).includes(id));
      tp.skills[skill] = ids; if (!tp.assignedAt[skill] && ids.length) tp.assignedAt[skill] = nowIso();
      const c = X().P(s).clients.find((k) => k.id === p.clientId);
      fresh.forEach((id) => addThread(team, 'ai:' + id, 'ai', `You are now on ${c ? c.name + "'s " : ''}${p.title || 'project'} for ${A.skillName(skill).toLowerCase()}. Ask me "what do I need to do now?" to see the pieces and the time allowed.`, { kind: 'assign' }));
    });
    if (err) return res.status(400).json({ error: err });
    pushWorkers(fresh, { title: 'New work for you', body: `You were added to a project (${A.skillName(skill)}).`, url: '/team/#work', tag: 'fd-team-assign' }).catch(() => {});
    return adminDone(req, res);
  }));
  app.put('/api/team-admin/items/:itemId', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; let err = '';
    await mutateStore((s) => {
      const team = ensure(s); const { it } = findItem(X().P(s), req.params.itemId); if (!it) { err = 'Piece not found.'; return; }
      const m = { ...itemMeta(team, it.id) };
      if (Array.isArray(b.assignees)) { m.assignees = [...new Set(b.assignees.map(String).filter((id) => team.workers.some((w) => w.id === id && w.status === 'active')))]; if (m.assignees.length && !m.assignedAt) m.assignedAt = nowIso(); }
      if (b.skill !== undefined) { if (b.skill && A.SKILL[b.skill]) m.skill = b.skill; else delete m.skill; }
      if (b.allowH !== undefined) { const v = Number(b.allowH); if (v > 0) m.allowH = Math.min(24 * 90, v); else delete m.allowH; }
      if (b.stdH !== undefined) { const v = Number(b.stdH); if (v > 0) m.stdH = Math.min(400, v); else delete m.stdH; }
      if (b.size !== undefined) { const v = Number(b.size); if (v > 0) m.size = Math.min(1000, v); else delete m.size; }
      if (b.dueAt !== undefined) { const v = Date.parse(b.dueAt); if (v) m.dueAt = new Date(v).toISOString(); else delete m.dueAt; }
      team.items[it.id] = m;
    });
    if (err) return res.status(400).json({ error: err });
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/projects/:pid/brief', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; const skill = String(b.skill || ''); if (!A.SKILL[skill]) return res.status(400).json({ error: 'Pick a skill.' });
    await mutateStore((s) => {
      const team = ensure(s); const tp = team.projects[req.params.pid] = team.projects[req.params.pid] || { skills: {}, briefs: {}, assignedAt: {} }; tp.briefs = tp.briefs || {};
      if (b.ready) { tp.briefs[skill] = { at: nowIso(), by: 'admin' }; const p = X().P(s).projects.find((x) => x.id === req.params.pid); if (p) doers(team, p, skill, null).forEach((id) => addThread(team, 'ai:' + id, 'ai', `The admin marked the ${A.skillName(skill).toLowerCase()} brief for ${p.title || 'the project'} as complete. Your time starts now.`, { kind: 'brief' })); }
      else delete tp.briefs[skill];
    });
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/leave', requireAuth, wrap(async (req, res) => {
    let out = null; await mutateStore((s) => { ensure(s); out = addLeave(s, req.body || {}, 'Admin', 'admin'); });
    if (out.error) return res.status(400).json({ error: out.error });
    pushWorkers(out.notify, { title: 'Leave updated', body: `${out.leave.name} is on ${out.leave.kind} until ${out.leave.until}.`, url: '/team/#today', tag: 'fd-team-leave' }).catch(() => {});
    return adminDone(req, res);
  }));
  app.delete('/api/team-admin/leave/:id', requireAuth, wrap(async (req, res) => { await mutateStore((s) => { const l = T(s).leaves.find((x) => x.id === req.params.id); if (l) l.cancelled = nowIso(); }); return adminDone(req, res); }));
  app.post('/api/team-admin/routed/:id/reroute', requireAuth, wrap(async (req, res) => {
    const ids = Array.isArray((req.body || {}).workers) ? req.body.workers.map(String) : []; let row = null;
    await mutateStore((s) => { const team = T(s); const r = team.routed.find((x) => x.id === req.params.id); if (!r) return; const add = ids.filter((id) => team.workers.some((w) => w.id === id && w.status === 'active') && !(r.targets || []).includes(id)); r.targets = [...new Set((r.targets || []).concat(add))]; r.rerouted = nowIso(); row = { ...r, add }; });
    if (!row) return res.status(404).json({ error: 'Not found.' });
    pushWorkers(row.add, { title: `${row.client}${row.items.length ? ' · ' + row.items[0].title : ''}`, body: row.need, url: '/team/#today', tag: 'fd-team-' + row.id }).catch(() => {});
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/reviews/:id/comment', requireAuth, wrap(async (req, res) => {
    const text = cleanText((req.body || {}).text, 2000); if (!text) return res.status(400).json({ error: 'Write a comment.' });
    let author = null; let title = '';
    await mutateStore((s) => { const r = T(s).reviews.find((x) => x.id === req.params.id); if (!r) return; r.comments = r.comments || []; r.comments.push({ id: newId(), by: 'admin', byName: 'Admin', text, at: nowIso() }); author = r.by; title = r.title; });
    if (author) pushWorkers([author], { title: `Admin on ${title}`, body: text.slice(0, 140), url: '/team/#reviews', tag: 'fd-team-rv' }).catch(() => {});
    return adminDone(req, res);
  }));
  app.post('/api/team-admin/reviews/:id/send', requireAuth, wrap(async (req, res) => sendReview(req, res, 'admin')));
  app.post('/api/team-admin/thread/team', requireAuth, wrap(async (req, res) => {
    const text = cleanText((req.body || {}).text, 3000); const file = X().cleanFile((req.body || {}).file); // Task 54: the admin can send documents and photos too
    const voiceUrl = X().okMediaUrl((req.body || {}).voiceUrl); const voiceSec = Math.min(600, Math.max(0, Math.round(Number((req.body || {}).voiceSec) || 0))); // Task 57: and voice notes
    if (!text && !file && !voiceUrl) return res.status(400).json({ error: 'Write a message.' });
    let ids = []; await mutateStore((s) => { const team = ensure(s); addThread(team, 'team', 'admin', text, { ...(file ? { file } : {}), ...(voiceUrl ? { voiceUrl, voiceSec } : {}) }); ids = team.workers.filter((w) => w.status === 'active').map((w) => w.id); });
    pushWorkers(ids, { title: 'Admin · Team chat', body: text ? text.slice(0, 140) : voiceUrl && !file ? 'Sent a voice note' : 'Sent ' + (file.kind === 'image' ? 'a photo' : file.kind === 'video' ? 'a video' : 'a document: ' + file.name), url: '/team/#chats', tag: 'fd-team-chat' }).catch(() => {});
    return adminDone(req, res);
  }));

  // Task 54: the team chat's group picture (admin only; '' puts the default back)
  app.post('/api/team-admin/group-avatar', requireAuth, wrap(async (req, res) => {
    const raw = (req.body || {}).avatar;
    const url = raw === '' || raw == null ? '' : (X().okAdminImageUrl(raw) || X().okMediaUrl(raw) || null);
    if (url === null || (url && !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(url) && !/\/image\/upload\//.test(url))) return res.status(400).json({ error: 'Use a JPG, PNG or WEBP picture that you uploaded here.' });
    await mutateStore((s) => { const t = ensure(s); t.groupAvatar = url; t.groupAvatarAt = nowIso(); if (url !== undefined) addThread(t, 'team', 'system', url ? 'The admin changed the group picture' : 'The admin removed the group picture'); });
    return adminDone(req, res);
  }));

  // ---------- the app page ----------
  app.get(['/team', '/team/'], (req, res) => {
    if (req.path === '/team') return res.redirect(301, '/team/' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''));
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(PUBLIC, 'team', 'index.html'));
  });

  // for tests
  const internals = { plan: (s, now) => plan(s, now), scores: (s) => scores(s, plan(s)), routeOne, routeCtx, T, isHr, publicWorker, awayOf, requireWorker, pushWorkers, addThread, doersOfRow, workerContext, liveProjects, canSeeClient };
  app.locals.teamInternals = internals;
  internals.dm = require('./team-dm.js')(app, d, internals); // private chats (before HR, which checks them)
  app.locals.teamDm = internals.dm;
  app.locals.teamHr = require('./team-hr.js')(app, d, internals);
};
module.exports.normTeam = normTeam;
module.exports.emptyTeam = emptyTeam;
