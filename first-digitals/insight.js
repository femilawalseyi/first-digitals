'use strict';
// Task 50: the monthly business study, live. The business brain (business-brain.js) reads every client message,
// team chat, HR case, new client, joiner and leaver since its last run, closes each finished month, and keeps:
//   store.insight = { state, cursor, lastRun, reports: [last 24 monthly reports], summary (no people), people }
// Months close lazily (when the admin opens Insight), on the "Run now" button, or from GET /api/cron/insight.
// Admin routes: GET /api/admin/insight[?m=YYYY-MM], POST /api/admin/insight/run, POST /api/admin/insight/decide.
const B = require('./business-brain.js');

const ms = (x) => { const n = Date.parse(x || ''); return Number.isFinite(n) ? n : 0; };
const monthStartMs = (mk) => Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7) - 1, 1);

function normalizeInsight(raw) {
  const x = raw && typeof raw === 'object' ? raw : {};
  return { state: x.state && typeof x.state === 'object' ? x.state : null, cursor: Number(x.cursor) || 0, lastRun: x.lastRun || '', reports: Array.isArray(x.reports) ? x.reports.slice(-40).map((r) => ({ month: r.month, title: r.title })) : [], summary: x.summary && typeof x.summary === 'object' ? x.summary : null, people: Array.isArray(x.people) ? x.people : [], decisions: Array.isArray(x.decisions) ? x.decisions.slice(-200) : [] };
}

const ROLE = { video: 'Video Editor', design: 'Graphic Designer', motion: 'Motion Designer', social: 'Social Media Manager', web: 'Web Developer', uiux: 'UI/UX Designer', ads: 'Ads Specialist', analytics: 'Data Analyst', brand: 'Brand Designer', hr: 'HR' };
const EXIT_DETAIL = [[/\b(absent|absence|no[- ]show|did not (come|show)|3 days)\b/i, 'absent'], [/\b(conduct|rude|insult|harass|steal|fraud|lie|lied)\b/i, 'conduct'], [/\b(late|deadline|quality|performance|no delivery|did not deliver|score)\b/i, 'performance']];

// everything that happened between `from` (exclusive) and `to` (exclusive), oldest first
function collect(s, from, to) {
  const out = []; const inWin = (t) => t > from && t < to;
  const portal = s.portal || {}; const team = s.team || {};
  (portal.clients || []).forEach((c) => { const t = ms(c.createdAt); if (inWin(t)) out.push({ t, ev: { type: 'client_join', cid: c.id, name: c.name || '' } }); });
  (team.workers || []).forEach((w) => {
    const t0 = ms(w.approvedAt || w.createdAt); if (w.status !== 'pending' && inWin(t0)) out.push({ t: t0, ev: { type: 'worker_join', wid: w.id, name: w.name || '', role: ROLE[(w.skills || []).find((k) => k !== 'hr')] || 'Team member' } });
    const t1 = ms(w.goneAt); if (w.status === 'gone' && inWin(t1)) { const why = String((w.exit && (w.exit.reason || w.exit.note)) || ''); const d = (EXIT_DETAIL.find(([r]) => r.test(why)) || [0, w.exit && w.exit.kind === 'quit' ? 'other' : 'performance'])[1]; out.push({ t: t1, ev: { type: 'worker_exit', wid: w.id, reason: w.exit && w.exit.kind === 'quit' ? 'quit' : 'fired', detail: d } }); }
  });
  (portal.messages || []).forEach((m) => { const t = ms(m.at); if (!inWin(t) || !m.text) return; out.push({ t, msg: { t, ch: 'client', from: m.from === 'client' ? 'client' : 'studio', cid: m.clientId || null, wid: m.workerId || null, text: String(m.text).slice(0, 1500) } }); });
  (team.threads || []).forEach((m) => {
    const t = ms(m.at); if (!inWin(t) || !m.text || m.auto || m.from === 'system' || m.from === 'ai' || m.kind === 'join') return;
    const ch = /^ai:/.test(m.thread || '') ? 'ai' : 'team';
    out.push({ t, msg: { t, ch, from: 'worker', cid: null, wid: m.from, text: String(m.text).slice(0, 1500) } });
  });
  ((team.hr && team.hr.cases) || []).forEach((c) => { const t = ms(c.at); if (!inWin(t) || !c.workerId || c.kind === 'concern') return; out.push({ t, msg: { t, ch: 'hr', from: 'hr', cid: null, wid: c.workerId, text: `${c.kind === 'warning' ? 'Warning' : c.kind}: ${c.reason || c.title || ''}`.slice(0, 600) } }); });
  return out.sort((a, b) => a.t - b.t);
}

// read everything new up to the start of the current month and close every finished month
function run(s, now) {
  now = now || Date.now();
  const I = normalizeInsight(s.insight); const curMk = B.monthOf(now); const to = monthStartMs(curMk);
  if (I.cursor >= to) return { ran: false, month: I.summary && I.summary.month };
  const st = I.state || B.empty();
  let from = I.cursor;
  if (!from) { // first run: start at the month of the oldest record we have
    const first = collect(s, 0, to)[0]; if (!first) { s.insight = { ...I, cursor: to, lastRun: new Date(now).toISOString() }; return { ran: false, empty: true }; }
    from = first.t - 1;
  }
  const items = collect(s, from, to);
  items.forEach((x) => { if (x.ev) B.event(st, { ...x.ev, t: x.t }); else B.ingest(st, x.msg); });
  const before = (st.reports || []).length;
  B.closeUntil(st, curMk);
  const sum = B.summary(st, { people: true }); const { people, ...pub } = sum;
  // the reports live inside the brain (it keeps the last 40 months); a short index is kept beside it
  s.insight = { ...I, state: st, cursor: to, lastRun: new Date(now).toISOString(), reports: (st.reports || []).map((r) => ({ month: r.month, title: r.title })).slice(-40), summary: pub, people: people || [] };
  return { ran: true, read: items.length, closed: (sum.months || 0), month: pub.month, newReports: Math.max(0, (st.reports || []).length - before) };
}

// what the team AI may use: the summary for everyone, people only for the admin
function forAI(s, admin) {
  const I = s && s.insight; if (!I || !I.summary) return null;
  return admin ? { ...I.summary, people: I.people || [] } : I.summary;
}

module.exports = function mountInsight(app, d) {
  const { readStore, mutateStore, wrap, isAdmin } = d;
  const admin = (fn) => wrap(async (req, res) => { if (!isAdmin(req)) return res.status(401).json({ error: 'Please log in again.' }); return fn(req, res); });
  const view = (s, m) => {
    const I = normalizeInsight(s.insight); const all = (I.state && I.state.reports) || [];
    const rep = m ? all.find((r) => r.month === m) : all[all.length - 1];
    return { lastRun: I.lastRun, months: I.reports.map((r) => ({ month: r.month, title: r.title })), report: rep || null, summary: I.summary ? { month: I.summary.month, since: I.summary.since, totals: I.summary.totals, edgeHistory: (I.summary.edgeHistory || []).slice(-12), discovered: I.summary.discovered || [], builtFeatures: I.summary.builtFeatures || [], judgement: rep && rep.judgement } : null };
  };
  app.get('/api/admin/insight', admin(async (req, res) => {
    let s = await readStore(); const I = normalizeInsight(s.insight);
    if (I.cursor < monthStartMs(B.monthOf(Date.now()))) { await mutateStore((x) => { run(x); }); s = await readStore(); }
    res.json(view(s, String(req.query.m || '').slice(0, 7)));
  }));
  app.post('/api/admin/insight/run', admin(async (req, res) => {
    let out = null; await mutateStore((x) => { if (req.body && req.body.rebuild) x.insight = normalizeInsight({ decisions: (x.insight || {}).decisions }); out = run(x); });
    const s = await readStore(); res.json({ ...out, ...view(s) });
  }));
  // the admin's answer to a suggestion: built / no (not for 6 months) / later
  app.post('/api/admin/insight/decide', admin(async (req, res) => {
    const id = String((req.body && req.body.id) || '').slice(0, 80); const status = ['built', 'no', 'later'].includes(req.body && req.body.status) ? req.body.status : '';
    if (!id || !status) return res.status(400).json({ error: 'Pick a suggestion and an answer.' });
    await mutateStore((x) => { const I = normalizeInsight(x.insight); if (!I.state) return; B.decide(I.state, id, status === 'later' ? 'proposed' : status, B.monthOf(Date.now())); I.decisions.push({ id, status, at: new Date().toISOString() }); x.insight = I; });
    res.json({ ok: true });
  }));
  // the admin interviews the study: "what is our competitive edge?", "why do workers leave?", "tell me about Ada"
  app.post('/api/admin/insight/ask', admin(async (req, res) => {
    const q = String((req.body && req.body.q) || '').trim().slice(0, 300); if (!q) return res.status(400).json({ error: 'Type a question.' });
    const s = await readStore(); const st = s.settings || {}; const sp = d.spots ? d.spots(s) : { total: 5, claimed: 0 };
    const ctx = { isAdmin: true, brain: forAI(s, true), company: { ...require('./brand-profile.js').companyFacts(st), coachSpots: sp.total, coachClaimed: sp.claimed } };
    const F = require('./fd-facts.js'); const qq = /\?\s*$/.test(q) || /^(what|how|why|who|when|where|which|do|does|is|are|can|tell|explain|list|give|show)\b/i.test(q) ? q : q + '?';
    const a = F.answer(qq, ctx);
    res.json(a ? { text: a.text, topic: a.fd } : { text: ctx.brain ? 'I can answer: our competitive edge, what customers want, client problems, new trends, the monthly report, team size, why people leave, who might leave, one person by name, how accurate my calls are, plus anything about First Digitals (prices, how clients start, the coaches offer, contact, approvals, the portal).' : 'The study has no finished month yet. You can still ask about First Digitals itself: prices, how clients start, the coaches offer, contact, approvals, the portal.', topic: 'help' });
  }));
  app.get('/api/cron/insight', wrap(async (req, res) => {
    const secret = (process.env.CRON_SECRET || '').trim();
    if (secret ? String(req.headers.authorization || '') !== `Bearer ${secret}` : !(req.headers['x-vercel-cron'] || /vercel-cron/i.test(req.headers['user-agent'] || ''))) return res.status(401).json({ error: 'no' });
    let out = null; await mutateStore((x) => { out = run(x); }); res.json(out || {});
  }));
};
module.exports.run = run; module.exports.collect = collect; module.exports.forAI = forAI; module.exports.normalizeInsight = normalizeInsight;
