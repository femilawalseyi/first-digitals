// ============================================================
// FD TEAM: private chats between any two people on the team (workers, HR and the admin).
// Each person sees only their own conversations. The team AI reads them to help the work move
// (team-dm-ai.js tells each person what is needed) and to keep things respectful
// (team-hr.js runs the same conduct and blocker checks as the team chat; anything serious is a draft the admin approves).
// ============================================================
'use strict';
const DA = require('./team-dm-ai.js');
const Sense = () => require('./team-sense.js').shared();

const DAY = 24 * 3600000;
const PER_THREAD = 600; // messages kept per private chat
const TICK_MS = 10 * 60000;

module.exports = function mountDm(app, d, I) {
  const { readStore, mutateStore, requireAuth, wrap } = d;
  const { T, isHr, requireWorker, pushWorkers, addThread, doersOfRow } = I;
  const X = () => d.api();
  const nowIso = () => new Date().toISOString();
  const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
  const keyOf = (a, b) => 'dm:' + [String(a), String(b)].sort().join(':');
  const isDm = (k) => /^dm:/.test(String(k || ''));
  const partsOf = (k) => String(k).slice(3).split(':');
  function meta(team) {
    const m = team.dmMeta && typeof team.dmMeta === 'object' ? team.dmMeta : {};
    m.seen = m.seen && typeof m.seen === 'object' ? m.seen : {}; m.nudged = m.nudged && typeof m.nudged === 'object' ? m.nudged : {}; m.tickAt = Number(m.tickAt) || 0;
    team.dmMeta = m; return m;
  }
  const first = (n) => String(n || '').split(/\s+/)[0];
  // busy / away (set through the AI: "I'm busy", "going for lunch"...): the auto-reply status of one person, if still on
  function busyNow(team, pid, at) { const st = ((team.dmMeta || {}).status || {})[pid]; return st && Date.parse(st.until) > (at || Date.now()) ? st : null; }
  const busyView = (st) => (st ? { kind: st.kind, label: st.label, until: Date.parse(st.until), text: require('./team-ai-talk.js').timeLabel(Date.parse(st.until)) } : null);
  const roleLine = (w) => [...new Set((w.skills || []).map((k) => (k === 'hr' ? 'HR' : null) || k))].slice(0, 3);

  // everyone you can talk to: the admin and every active team member
  function directory(team) {
    const out = { admin: { id: 'admin', name: 'Admin', avatar: '', hr: false, admin: true, active: true, roles: ['Admin'] } };
    team.workers.forEach((w) => { if (w.status === 'pending') return; out[w.id] = { id: w.id, name: w.name, avatar: w.avatar || '', hr: isHr(w), admin: false, active: w.status === 'active', roles: roleLine(w), skills: w.skills || [] }; });
    return out;
  }
  const namesOf = (dir) => Object.fromEntries(Object.values(dir).map((p) => [p.id, p.name]));
  function msgView(dir, m, me) {
    const p = dir[m.from] || {};
    return { id: m.id, from: m.from, who: m.from === me ? 'You' : (p.name || 'Former member'), avatar: p.avatar || '', mine: m.from === me, admin: m.from === 'admin', hr: !!p.hr,
      text: m.text || '', file: m.file || null, voiceUrl: m.voiceUrl || '', voiceSec: m.voiceSec || 0, at: m.at, auto: !!m.auto, chatCall: m.chatCallId ? { id: m.chatCallId, link: m.link || '' } : null, callId: m.kind === 'call' ? m.callId || null : null };
  }
  // open work on either person's plate, so the AI can say which piece a chat is about
  function itemsFor(s, rows) {
    const team = T(s);
    return (rows || I.plan(s, Date.now())).filter((r) => !r.delivered || r.status === 'changes').map((r) => ({ itemId: r.itemId, title: r.title, client: r.client, clientFirst: r.clientFirst || first(r.client),
      people: doersOfRow(team, s, r), dueAt: r.dueAt || null, onClock: !!(r.briefReady && !r.submitAt) }));
  }
  function threadsOf(team, pid) {
    const by = {};
    team.threads.forEach((m) => { if (isDm(m.thread) && partsOf(m.thread).includes(pid)) (by[m.thread] = by[m.thread] || []).push(m); });
    return by;
  }
  function analyzeKey(team, key, msgs, dir, items, now) {
    msgs = msgs.filter((m) => !m.auto); // automatic "I'm busy" notes are not something anyone said or promised
    return DA.analyze(msgs.slice(-150), { names: namesOf(dir), items, now, people: partsOf(key), hr: Object.values(dir).filter((p) => p.hr).map((p) => p.id) });
  }

  // everything one person needs for the chat list, the Today page and the AI
  function summary(s, pid, now, rows) {
    now = now || Date.now(); const team = T(s); const dir = directory(team); const M = meta(team);
    const seen = M.seen[pid] || {}; const by = threadsOf(team, pid); let items = null;
    const mine = []; const waiting = []; const people = [];
    Object.values(dir).forEach((p) => {
      if (p.id === pid) return;
      const key = keyOf(pid, p.id); const msgs = by[key] || [];
      if (!p.active && !msgs.length) return;
      let nMine = 0;
      if (msgs.length && now - Date.parse(msgs[msgs.length - 1].at) < 6 * DAY) {
        items = items || itemsFor(s, rows);
        const r = DA.forPerson(analyzeKey(team, key, msgs, dir, items, now).needs, pid);
        r.mine.forEach((n) => mine.push({ ...n, with: p.id, withName: p.name })); r.waiting.forEach((n) => waiting.push({ ...n, with: p.id, withName: p.name })); nMine = r.mine.length;
      }
      const last = msgs[msgs.length - 1];
      people.push({ id: p.id, name: p.name, avatar: p.avatar, hr: p.hr, admin: p.admin, active: p.active, roles: p.roles, lastAt: last ? last.at : null, busy: busyView(busyNow(team, p.id, now)),
        last: last ? { mine: last.from === pid, text: String(last.text || (last.voiceUrl ? 'Voice note' : last.file ? 'File' : '')).slice(0, 110) } : null,
        unread: msgs.filter((m) => m.from !== pid && m.at > (seen[key] || '')).length, needs: nMine });
    });
    people.sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')) || (b.admin - a.admin) || (b.hr - a.hr) || a.name.localeCompare(b.name));
    const rank = (x) => (x.status === 'stuck' ? 0 : x.late ? 1 : x.urgent ? 2 : x.dueAt ? 3 : x.kind === 'question' ? 5 : 4);
    mine.sort((a, b) => rank(a) - rank(b)); waiting.sort((a, b) => rank(a) - rank(b));
    return { people, mine, waiting, unread: people.reduce((n, p) => n + p.unread, 0) };
  }

  async function openThread(req, res, me) {
    res.setHeader('Cache-Control', 'no-store');
    const pid = String(req.params.pid || ''); const s = req.s || await readStore(); const team = T(s); const dir = directory(team);
    if (!dir[pid] || pid === me) return res.status(404).json({ error: 'That person is not on the team.' });
    const key = keyOf(me, pid); const msgs = team.threads.filter((m) => m.thread === key);
    const now = Date.now(); const an = analyzeKey(team, key, msgs, dir, itemsFor(s), now);
    // only save "seen" when there is something new to mark (a chat left open checks every few seconds, and every save is a GitHub request)
    const lastAt = msgs.reduce((mx, m) => Math.max(mx, Date.parse(m.at) || 0), 0);
    const seenAt = Date.parse(((meta(team).seen || {})[me] || {})[key] || 0) || 0;
    if (lastAt > seenAt) await mutateStore((st) => { const M = meta(T(st)); M.seen[me] = M.seen[me] || {}; M.seen[me][key] = nowIso(); }).catch(() => {});
    const p = dir[pid];
    const lc = (((team.hr || {}).calls) || []).find((c) => c.status === 'live' && c.private && c.dmKey === key);
    res.json({ call: lc ? { id: lc.id, by: lc.organizerId, byName: String(lc.organizerName || '').split(' ')[0], startedAt: lc.startedAt } : null, person: { id: p.id, name: p.name, avatar: p.avatar, hr: p.hr, admin: p.admin, active: p.active, roles: p.roles, busy: busyView(busyNow(team, p.id, now)) }, messages: msgs.slice(-200).map((m) => msgView(dir, m, me)), needs: DA.forPerson(an.needs, me) });
  }
  async function sendDm(req, res, me, meName) {
    const pid = String(req.params.pid || ''); const b = req.body || {};
    const text = cleanText(b.text, 3000); const file = X().cleanFile(b.file); const voiceUrl = X().okMediaUrl(b.voiceUrl);
    if (X().limited('tdm:' + me, 60, 10 * 60000)) return res.status(429).json({ error: 'Please slow down a little.' });
    if (!text && !file && !voiceUrl) return res.status(400).json({ error: 'Write a message first.' });
    let m = null; let err = ''; let stuck = []; let dir = null; let needs = null; let auto = null;
    await mutateStore((s) => {
      const team = T(s); dir = directory(team);
      if (!dir[pid] || pid === me) { err = 'That person is not on the team.'; return; }
      if (!dir[pid].active) { err = `${first(dir[pid].name)} is no longer on the team.`; return; }
      const key = keyOf(me, pid);
      m = addThread(team, key, me, text, { ...(file ? { file } : {}), ...(voiceUrl ? { voiceUrl, voiceSec: Math.min(600, Math.round(Number(b.voiceSec) || 0)), voiceText: cleanText(b.voiceText, 2000) } : {}) });
      // they said they are busy / away: tell this sender once (per busy period) that they will be attended to later
      const st = busyNow(team, pid); const M0 = meta(team);
      if (st && !(st.told && st.told[me])) { st.told = st.told || {}; st.told[me] = nowIso(); auto = addThread(team, key, pid, require('./team-ai-talk.js').autoText({ ...st, until: Date.parse(st.until) }, dir[pid].name), { auto: true }); }
      void M0;
      const mine = team.threads.filter((x) => x.thread === key);
      if (mine.length > PER_THREAD) { const cut = new Set(mine.slice(0, mine.length - PER_THREAD).map((x) => x.id)); team.threads = team.threads.filter((x) => !cut.has(x.id)); }
      // "I can't, I don't have access": tell the person waiting straight away
      const an = analyzeKey(team, key, team.threads.filter((x) => x.thread === key), dir, itemsFor(s), Date.now()); const M = meta(team);
      stuck = DA.nudges(an.needs, Date.now(), M.nudged, namesOf(dir)).filter((n) => /:stuck$/.test(n.key)); stuck.forEach((n) => { M.nudged[n.key] = nowIso(); });
      needs = DA.forPerson(an.needs, me);
    });
    if (err) return res.status(400).json({ error: err });
    Sense().prime([text], 1500).catch(() => {});
    const body = text ? text.slice(0, 140) : file ? 'Sent a file' : 'Sent a voice note';
    if (pid === 'admin') X().pushAdmin({ title: `${first(meName)} · Private chat`, body, url: '/admin?team=chat', tag: 'fd-dm-' + me }).catch(() => {});
    else pushWorkers([pid], { title: `${me === 'admin' ? 'Admin' : first(meName)} · Private chat`, body, url: '/team/#chats', tag: 'fd-dm-' + me }).catch(() => {});
    for (const n of stuck) await sendNudge(n);
    res.json({ ok: true, message: msgView(dir, m, me), needs, ...(auto ? { auto: msgView(dir, auto, me) } : {}) });
  }
  async function sendNudge(n) {
    const payload = { title: n.title, body: n.body, url: n.to === 'admin' ? '/admin?team=chat' : '/team/#chats', tag: 'fd-dm-ai-' + n.key.slice(0, 24) };
    if (n.to === 'admin') return X().pushAdmin(payload).catch(() => 0);
    return pushWorkers([n.to], payload).catch(() => 0);
  }

  // gentle reminders: an ask nobody answered for 2 working hours, a promised time that passed (each at most once)
  async function tick(opt) {
    const now = Date.now(); const s0 = await readStore(); const team0 = T(s0);
    if (!(opt && opt.force) && now - meta(team0).tickAt < TICK_MS) return { skipped: true };
    const dir = directory(team0); const keys = new Set();
    team0.threads.forEach((m) => { if (isDm(m.thread) && now - Date.parse(m.at) < 3 * DAY) keys.add(m.thread); });
    const items = keys.size ? itemsFor(s0) : []; const M0 = meta(team0); const due = [];
    keys.forEach((key) => {
      const an = analyzeKey(team0, key, team0.threads.filter((m) => m.thread === key), dir, items, now);
      DA.nudges(an.needs, now, M0.nudged, namesOf(dir)).forEach((n) => { if (dir[n.to] && dir[n.to].active) due.push(n); });
    });
    await mutateStore((s) => {
      const M = meta(T(s)); M.tickAt = now; due.forEach((n) => { M.nudged[n.key] = nowIso(); });
      Object.keys(M.nudged).forEach((k) => { if (now - Date.parse(M.nudged[k]) > 8 * DAY) delete M.nudged[k]; });
    });
    for (const n of due) await sendNudge(n);
    return { sent: due.length };
  }

  // ---------- routes: team members ----------
  app.get('/api/team/dm', requireWorker(async (req, res) => { res.setHeader('Cache-Control', 'no-store'); tick().catch(() => {}); res.json(summary(req.s, req.w.id)); }));
  app.get('/api/team/dm/:pid', requireWorker(async (req, res) => openThread(req, res, req.w.id)));
  app.post('/api/team/dm/:pid', requireWorker(async (req, res) => sendDm(req, res, req.w.id, req.w.name)));
  // ---------- routes: the admin ----------
  app.get('/api/team-admin/dm', requireAuth, wrap(async (req, res) => { res.setHeader('Cache-Control', 'no-store'); tick().catch(() => {}); res.json(summary(await readStore(), 'admin')); }));
  app.get('/api/team-admin/dm/:pid', requireAuth, wrap(async (req, res) => openThread(req, res, 'admin')));
  app.post('/api/team-admin/dm/:pid', requireAuth, wrap(async (req, res) => sendDm(req, res, 'admin', 'Admin')));

  return { summary, tick, keyOf, isDm, partsOf, directory };
};
