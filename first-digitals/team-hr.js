// ============================================================
// FD TEAM, part 2 (server): group calls with live captions, meeting checks, blockers,
// warnings/penalties/termination drafts (admin approves; HR may approve warnings),
// the 3-day no-delivery rule, monthly skill review, bonus/raise/Dubai, celebrations,
// and the admin Test lab (dry runs on a copy, never saved).
// ============================================================
'use strict';
const R = require('./team-hr-ai.js');
const Sense = () => require('./team-sense.js').shared();
const A = require('./team-ai.js');

const { DAY, H } = R;
const CAPS = { calls: 40, signals: 400, lines: 4000, meetings: 400, cases: 1500, blockers: 1500, events: 3000, pay: 3000 };

function normHr(x) {
  const h = x && typeof x === 'object' ? x : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  return { calls: arr(h.calls), meetings: arr(h.meetings), blockers: arr(h.blockers), cases: arr(h.cases), holds: arr(h.holds), pay: arr(h.pay), events: arr(h.events),
    months: obj(h.months), celebrated: obj(h.celebrated), scanAt: String(h.scanAt || ''), sweptAt: Number(h.sweptAt || 0), day: String(h.day || ''), month: String(h.month || ''),
    seenDone: arr(h.seenDone).slice(-3000) };
}

module.exports = function mountTeamHr(app, d, I) {
  const { readStore, mutateStore, requireAuth, wrap, newId } = d;
  const X = () => { const a = d.api(); if (!a) throw new Error('Client spaces are not ready.'); return a; };
  const { T, plan, scores, isHr, publicWorker, awayOf, requireWorker, pushWorkers, addThread, doersOfRow, workerContext, liveProjects } = I;
  const HR = (s) => { const t = T(s); t.hr = normHr(t.hr); return t.hr; };
  const nowIso = () => new Date().toISOString();
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
  const wName = (team, id) => (id === 'admin' ? 'Admin' : ((team.workers.find((x) => x.id === id) || {}).name || 'Someone'));
  const roleOf = (team, id) => { if (id === 'admin') return 'admin'; const w = team.workers.find((x) => x.id === id); return w && isHr(w) ? 'hr' : 'worker'; };
  const trim = (list, n) => { if (list.length > n) list.splice(0, list.length - n); };

  // ---------- events (celebrations, notices) ----------
  function addEvent(hr, workerId, kind, title, line, extra) {
    hr.events.push({ id: newId(), workerId, kind, title, line, at: nowIso(), seenAt: null, ...(extra || {}) }); trim(hr.events, CAPS.events);
  }

  // ---------- blockers ----------
  function addBlocker(s, b) {
    const hr = HR(s); const team = T(s);
    if (hr.blockers.some((x) => x.status === 'open' && x.workerId === b.workerId && x.kind === b.kind)) return null;
    const x = { id: newId(), workerId: b.workerId, workerName: wName(team, b.workerId), kind: b.kind, owner: b.owner, label: b.label || (R.BLOCKERS.find((k) => k.kind === b.kind) || {}).label || 'Something else', text: clean(b.source === 'AI chat' && !b.keepText ? R.blockerSnippet(b.text, b.kind) : b.text, 600), at: b.at || nowIso(), source: b.source || 'worker', status: 'open', closedAt: null, closedBy: '', note: '' };
    hr.blockers.push(x); trim(hr.blockers, CAPS.blockers);
    return x;
  }
  function blockerView(b) { return { ...b, ownerName: R.OWNER_NAME[b.owner] || b.owner, hoursOpen: Math.round(((b.closedAt ? Date.parse(b.closedAt) : Date.now()) - Date.parse(b.at)) / H) }; }

  // ---------- cases: everything serious is a draft until approved ----------
  function priorApproved(hr, workerId, rule) { return hr.cases.filter((c) => c.workerId === workerId && c.rule === rule && c.status === 'approved' && Date.now() - Date.parse(c.at) < 120 * DAY && (c.kind === 'warning' || c.kind === 'penalty')).length; }
  function addCase(s, c) {
    const hr = HR(s); const team = T(s);
    const w = team.workers.find((x) => x.id === c.workerId); if (!w || w.status === 'gone') return null;
    if (c.key && hr.cases.some((x) => x.key === c.key)) return null;
    let kind = c.kind; let penalty = 0;
    if (kind === 'conduct') { const prev = priorApproved(hr, w.id, c.rule); kind = R.ladder(prev); penalty = kind === 'penalty' ? R.penaltyOf(prev) : 0; }
    const x = { id: newId(), key: c.key || '', kind, rule: c.rule || '', workerId: w.id, workerName: w.name, role: roleOf(team, w.id), title: c.title || (R.RULE_NAME[c.rule] || kind), reason: c.reason || '', evidence: c.evidence || [],
      letter: c.letter || (kind === 'warning' || kind === 'penalty' ? R.warningLetter(w, c.rule, c.reason, kind, penalty) : ''), penalty, amount: c.amount || 0, pct: c.pct || 0, skill: c.skill || '', keep: c.keep || '', month: c.month || '', year: c.year || '', rank: c.rank || 0,
      source: c.source || '', quote: c.quote || '', at: nowIso(), status: 'draft', decidedAt: null, decidedBy: '', note: '' };
    hr.cases.push(x); trim(hr.cases, CAPS.cases);
    return x;
  }
  // a worker's concern about HR (or a teammate), raised in the private AI chat: admin-only, never shown to the person it is about
  function fileConcern(s, o) {
    const hr = HR(s); const team = T(s);
    const subj = team.workers.find((x) => x.id === o.subjectId); const from = team.workers.find((x) => x.id === o.fromId);
    if (!subj || !from || subj.id === from.id) return null;
    const day = R.dayKey(Date.now()); const key = `concern:${from.id}:${subj.id}:${day}`;
    const quote = clean(o.quote, 900); const cueNames = { shout: 'shouting', rude: 'rudeness', embarrass: 'embarrassing them in front of others', threat: 'threats or harassment', meetings: 'too many or unnecessary meetings', override: 'overruling their work', interrupt: 'constant interruptions', withhold: 'holding things back', general: 'general treatment' };
    const what = (o.cues || []).map((k) => cueNames[k] || k).join(', ');
    const old = hr.cases.find((x) => x.key === key && x.status === 'draft');
    if (old) { old.evidence = (old.evidence || []).concat([{ at: nowIso(), text: quote }]).slice(-8); old.quote = quote; old.reason = old.reason.replace(/ \(\d+ messages?\)$/, '') + ` (${old.evidence.length} messages)`; return { case: old, updated: true }; }
    const ev = (o.evidence || []).filter(Boolean);
    const x = addCase(s, { key, kind: 'concern', rule: 'concern', workerId: subj.id, title: `Concern from ${from.name.split(' ')[0]} about ${subj.name.split(' ')[0]}${isHr(subj) ? ' (HR)' : ''}`,
      reason: `${from.name} raised this privately in the AI chat on ${R.niceDay(Date.now())}: ${what || 'how they are treated'}.${ev.length ? ' What the records show: ' + ev.join(' ') : ' Nothing in the records backs it up yet; it may be worth a private word with both.'}`,
      evidence: [{ at: nowIso(), text: quote }], quote, source: 'AI chat', letter: '' });
    if (!x) return null;
    x.fromId = from.id; x.fromName = from.name;
    return { case: x, updated: false };
  }
  const canHrApprove = (team, c, w) => !!(w && isHr(w) && c.kind === 'warning' && c.role !== 'hr' && c.workerId !== w.id);
  function unassignSkill(s, wid, skill) {
    const team = T(s);
    Object.values(team.projects || {}).forEach((p) => { Object.keys(p.skills || {}).forEach((k) => { if (!skill || k === skill) p.skills[k] = (p.skills[k] || []).filter((x) => x !== wid); }); });
    Object.values(team.items || {}).forEach((m) => { if (m && Array.isArray(m.assignees) && (!skill || m.skill === skill || !m.skill)) m.assignees = m.assignees.filter((x) => x !== wid); });
  }
  async function applyCase(s, c, by, letterText, req, after) {
    const team = T(s); const hr = HR(s); const w = team.workers.find((x) => x.id === c.workerId);
    if (!w) throw new Error('That person is no longer in the team.');
    if (letterText) c.letter = cleanText(letterText, 12000);
    c.status = 'approved'; c.decidedAt = nowIso(); c.decidedBy = by;
    if (c.kind === 'concern') {
      const from = team.workers.find((x) => x.id === c.fromId);
      if (from) { addThread(team, 'ai:' + from.id, 'ai', `The admin has looked into the concern you raised on ${R.niceDay(Date.parse(c.at))}. Thank you for speaking up${c.note ? `. Note from the admin: ${c.note}` : ''}.`); if (after) after.push(async () => { pushWorkers([from.id], { title: 'Your concern was looked into', body: 'Open FD AI for details.', url: '/team/' }).catch(() => {}); }); }
      return;
    }
    const mail = [];
    const letterMail = (subject, title) => mail.push({ to: w.email, subject, title, lines: String(c.letter || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) });
    if (c.kind === 'warning' || c.kind === 'penalty') {
      addEvent(hr, w.id, 'notice', c.kind === 'penalty' ? 'Penalty notice' : 'Warning', R.RULE_NAME[c.rule] || c.title, { caseId: c.id });
      letterMail(c.kind === 'penalty' ? 'Penalty notice from First Digitals' : 'A warning from First Digitals', c.kind === 'penalty' ? 'Penalty notice' : 'Warning');
    } else if (c.kind === 'termination') {
      w.status = 'gone'; w.goneAt = nowIso(); w.exit = { reason: c.reason, note: c.reason, letter: c.letter, at: nowIso() };
      unassignSkill(s, w.id, null);
      hr.blockers.forEach((b) => { if (b.workerId === w.id && b.status === 'open') { b.status = 'fixed'; b.closedAt = nowIso(); b.closedBy = 'system'; b.note = 'Account closed'; } });
      addThread(team, 'team', 'system', `${w.name} has left the team.`, { kind: 'leave' });
      letterMail('Letter from First Digitals', 'End of your work with First Digitals');
    } else if (c.kind === 'skill-pause') {
      w.skills = (w.skills || []).filter((k) => k !== c.skill);
      const until = Date.now() + 30 * DAY;
      hr.holds.push({ id: newId(), workerId: w.id, skill: c.skill, keep: c.keep, from: nowIso(), until: new Date(until).toISOString(), status: 'paused' });
      unassignSkill(s, w.id, c.skill);
      const note = R.skillPauseNote(w, c.skill, c.keep || (w.skills || [])[0], until);
      addThread(team, 'ai:' + w.id, 'ai', note); addEvent(hr, w.id, 'notice', `${A.skillName(c.skill)} paused for a month`, `Focus on ${A.skillName(c.keep || (w.skills || [])[0])}.`);
    } else if (c.kind === 'skill-return') {
      if (!(w.skills || []).includes(c.skill)) w.skills = [...(w.skills || []), c.skill];
      hr.holds.forEach((h) => { if (h.workerId === w.id && h.skill === c.skill && h.status === 'paused') { h.status = 'returned'; h.returnedAt = nowIso(); } });
      addThread(team, 'ai:' + w.id, 'ai', `Well done, ${w.name.split(' ')[0]}. ${A.skillName(c.skill)} is back on your profile from today.`);
      addEvent(hr, w.id, 'bonus', `${A.skillName(c.skill)} is back!`, 'Your focus month paid off.');
    } else if (c.kind === 'bonus') {
      hr.pay.push({ id: newId(), workerId: w.id, kind: 'bonus', month: c.month, pct: c.pct, amount: c.amount, currency: w.currency || 'NGN', at: nowIso(), by });
      addEvent(hr, w.id, 'bonus', `Your ${R.monthName(c.month)} bonus: ${c.pct}%`, R.bonusNote(w, c.pct, c.amount, c.month, w.currency));
    } else if (c.kind === 'raise') {
      const before = Number(w.salary) || 0; w.salary = Math.round(before * (1 + c.pct / 100));
      hr.pay.push({ id: newId(), workerId: w.id, kind: 'raise', month: c.month, pct: c.pct, amount: w.salary - before, salary: w.salary, currency: w.currency || 'NGN', at: nowIso(), by });
      addEvent(hr, w.id, 'bonus', `Salary up ${c.pct}%`, R.raiseNote(w, c.pct, w.salary, w.currency));
    } else if (c.kind === 'dubai') {
      hr.pay.push({ id: newId(), workerId: w.id, kind: 'dubai', year: c.year, rank: c.rank, at: nowIso(), by });
      addEvent(hr, w.id, 'dubai', 'You won the Dubai trip!', R.dubaiNote(w, c.rank, c.year));
    }
    // email + phone alert go out right AFTER the decision is saved (never while the save is held), exactly once
    const pushMsg = { title: c.kind === 'termination' ? 'A letter from First Digitals' : c.title, body: c.kind === 'termination' ? 'Please check your email.' : (c.reason || '').slice(0, 120), url: '/team/' };
    const send = async () => {
      let emailed = false; let emailError = '';
      for (const m of mail) {
        if (!m.to) continue;
        try { await X().mailTo(s, m.to, { subject: m.subject, kicker: 'FIRST DIGITALS TEAM', title: m.title, lines: m.lines }); emailed = true; } catch (e) { emailError = e.message; }
      }
      pushWorkers([w.id], pushMsg).catch(() => {});
      if (!after) { if (emailed) c.emailed = true; if (emailError) c.emailError = emailError; return; }
      if (emailed || emailError) await mutateStore((st) => { const cc = HR(st).cases.find((x) => x.id === c.id); if (cc) { if (emailed) cc.emailed = true; if (emailError) cc.emailError = emailError; } }).catch(() => {});
    };
    if (after) after.push(send); else await send();
  }

  // ---------- scoring windows (for the monthly review) ----------
  function windowScores(s, from, to) {
    const team = T(s); const rows = plan(s, to); const out = {};
    team.workers.filter((w) => w.status === 'active').forEach((w) => {
      const per = {}; const all = [];
      rows.forEach((r) => {
        const credited = r.submittedBy ? r.submittedBy === w.id : r.workers.includes(w.id);
        let row = null;
        if (r.submitAt && credited && r.submitAt >= from && r.submitAt < to) { const actual = r.startAt ? Math.max(0.5, (r.submitAt - r.startAt) / H) : r.allowedH; row = { stdH: r.stdH, allowedH: r.allowedH || A.allowedHours(r.stdH), actualH: actual, submitAt: r.submitAt, sent: !!(r.sentAt || r.delivered), approved: r.approved, changes: r.changes }; }
        else if (!r.submitAt && !r.delivered && r.dueAt && r.dueAt < to && r.dueAt >= from && r.workers.includes(w.id)) row = { stdH: r.stdH, allowedH: r.allowedH, overdue: true };
        if (row) { all.push(row); (per[r.skill] = per[r.skill] || []).push(row); }
      });
      const replies = team.routed.filter((x) => Date.parse(x.at) >= from && Date.parse(x.at) < to && (x.targets || []).includes(w.id) && x.doneBy && x.doneBy[w.id]).map((x) => (Date.parse(x.doneBy[w.id]) - Date.parse(x.at)) / H);
      const tone = { upset: 0, total: 0 }; team.routed.forEach((x) => { if (Date.parse(x.at) >= from && Date.parse(x.at) < to && (x.targets || []).includes(w.id)) { tone.total++; if (/upset|angry|unhappy|concerned/.test(x.mood || '')) tone.upset++; } });
      const skills = {}; Object.keys(per).forEach((k) => { skills[k] = A.scoreWorker(per[k], []); });
      out[w.id] = { overall: A.scoreWorker(all, replies), skills, tone };
    });
    return out;
  }
  function monthBounds(key) { const [y, m] = key.split('-').map(Number); const from = Date.UTC(y, m - 1, 1) - R.TZ_MIN * 60000; const to = Date.UTC(y, m, 1) - R.TZ_MIN * 60000; return { from, to }; }
  function prevMonthKey(ms) { const k = R.monthKey(ms); const [y, m] = k.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; }

  function runMonth(s, key, opt) {
    opt = opt || {}; const team = T(s); const hr = HR(s); const made = [];
    const mb = monthBounds(key); const from = mb.from; const to = Math.min(mb.to, Date.now()); const sc = windowScores(s, from, to);
    const snap = hr.months[key] = hr.months[key] || {};
    team.workers.filter((w) => w.status === 'active' && (w.skills || []).some((k) => k !== 'hr')).forEach((w) => {
      const r = sc[w.id] || { overall: { score: null }, skills: {}, tone: { upset: 0, total: 0 } };
      const history = Object.keys(hr.months).filter((k) => k < key).sort().map((k) => hr.months[k][w.id]).filter(Boolean);
      const rev = R.monthlyReview(w, r.skills, r.overall, r.tone, history);
      snap[w.id] = { score: r.overall.score, points: r.overall.points || 0, lagging: rev.lagging, skills: Object.fromEntries(Object.entries(r.skills).map(([k, v]) => [k, v.score])), tone: r.tone };
      if (rev.focus) { addThread(team, 'ai:' + w.id, 'ai', `Monthly review for ${R.monthName(key)}: ${rev.focus.text}`); made.push({ kind: 'focus', workerName: w.name, text: rev.focus.text }); }
      if (rev.remove) made.push(addCase(s, { key: `pause:${w.id}:${rev.remove.skill}:${key}`, kind: 'skill-pause', workerId: w.id, skill: rev.remove.skill, keep: rev.focus ? rev.focus.skill : '', title: `Pause ${A.skillName(rev.remove.skill)} for a month`, reason: rev.remove.text, month: key, source: 'monthly' }));
      if (rev.terminate) made.push(addCase(s, { key: `term-month:${w.id}:${key}`, kind: 'termination', workerId: w.id, title: 'Letter of termination (monthly review)', reason: rev.terminate.text, evidence: [rev.terminate.text, ...history.slice(-2).map((h, i) => `Earlier month score: ${h.score}`)], letter: R.terminationLetter(w, rev.terminate.text, [rev.terminate.text]), month: key, source: 'monthly' }));
      // pay: bonus (less any approved penalties this month) and raise
      const pen = hr.cases.filter((c) => c.workerId === w.id && c.kind === 'penalty' && c.status === 'approved' && R.monthKey(Date.parse(c.decidedAt || c.at)) === key).reduce((a, c) => a + (c.penalty || 0), 0);
      let pct = R.bonusPct(r.overall.score); if (pct && pen) pct = Math.max(0, pct - Math.round(pct * Math.min(100, pen) / 100));
      if (pct > 0 && (w.salary || 0) > 0) made.push(addCase(s, { key: `bonus:${w.id}:${key}`, kind: 'bonus', workerId: w.id, title: `Bonus for ${R.monthName(key)}: ${pct}%`, reason: `Score ${r.overall.score} for ${R.monthName(key)} (${r.overall.done} pieces, ${r.overall.onTime} on time)${pen ? `, less ${pen}% for penalties` : ''}.`, pct, amount: Math.round((w.salary || 0) * pct / 100), month: key, source: 'monthly' }));
      else if (pct > 0) made.push({ kind: 'note', workerName: w.name, text: `${w.name} earned a ${pct}% bonus, but no salary is set. Set it in People → Edit.` });
      const rp = R.raisePct(r.overall.score);
      if (rp > 0 && (w.salary || 0) > 0) made.push(addCase(s, { key: `raise:${w.id}:${key}`, kind: 'raise', workerId: w.id, title: `Raise: +${rp}% salary`, reason: `Score ${r.overall.score} for ${R.monthName(key)}. New salary ${R.money(Math.round((w.salary || 0) * (1 + rp / 100)), w.currency)}.`, pct: rp, month: key, source: 'monthly' }));
    });
    // paused skills that are due back
    hr.holds.filter((h) => h.status === 'paused' && Date.parse(h.until) <= to + 5 * DAY).forEach((h) => {
      const w = team.workers.find((x) => x.id === h.workerId); if (!w || w.status !== 'active') return;
      const sc0 = (snap[w.id] || {}).score;
      if (sc0 != null && sc0 >= 70) made.push(addCase(s, { key: `return:${h.id}`, kind: 'skill-return', workerId: w.id, skill: h.skill, title: `Bring back ${A.skillName(h.skill)}`, reason: `${w.name.split(' ')[0]} scored ${sc0} in the focus month.`, month: key, source: 'monthly' }));
      else made.push({ kind: 'note', workerName: w.name, text: `${A.skillName(h.skill)} stays paused: score ${sc0 == null ? 'not enough work' : sc0} (needs 70).` });
    });
    // December closes the year: the Dubai trip
    if (key.endsWith('-12')) {
      const year = key.slice(0, 4);
      const race = R.dubaiRace(team.workers.filter((w) => w.status === 'active').map((w) => ({ ...w, monthScores: Object.keys(hr.months).filter((k) => k.startsWith(year)).map((k) => ({ month: k, score: (hr.months[k][w.id] || {}).score })) })), year);
      race.filter((x) => x.eligible).slice(0, 2).forEach((x) => made.push(addCase(s, { key: `dubai:${x.id}:${year}`, kind: 'dubai', workerId: x.id, title: `Dubai trip + 1 guest (#${x.rank} for ${year})`, reason: `Average score ${x.avg} over ${x.months} months.`, year, rank: x.rank, source: 'monthly' })));
    }
    return made.filter(Boolean);
  }

  // ---------- the sweep: reads chats, checks the rules ----------
  function deliveriesOf(team, wid) { return team.reviews.filter((r) => r.by === wid).map((r) => Date.parse(r.at)).concat(team.reviews.filter((r) => r.sentBy === wid && r.sentAt).map((r) => Date.parse(r.sentAt))); }
  function questionsOf(team, wid) {
    const th = team.threads.filter((m) => m.thread === 'team');
    return th.filter((m) => m.from === wid && /\?\s*$/.test(String(m.text || '').trim())).slice(-40).map((q) => { const ans = th.find((m) => m.at > q.at && m.from !== wid && m.from !== 'system'); return { at: q.at, answeredAt: ans ? ans.at : null, text: q.text }; });
  }
  function leavesOf(team, wid) { return team.leaves.filter((l) => !l.cancelled && l.workerId === wid).map((l) => { const f = Date.parse(String(l.from).slice(0, 10) + 'T00:00:00Z'); return { from: f, to: f + (l.days || 1) * DAY }; }); }
  function threeDay(s, w, now, opt) {
    opt = opt || {}; const team = T(s); const hr = HR(s);
    const rows = plan(s, now).filter((r) => doersOfRow(team, s, r).includes(w.id) || r.workers.includes(w.id));
    return R.noDelivery({ now, rows, deliveries: opt.ignoreDeliveries ? [] : deliveriesOf(team, w.id), blockers: opt.ignoreBlockers ? [] : hr.blockers.filter((b) => b.workerId === w.id), leaves: leavesOf(team, w.id),
      questions: opt.ignoreBlockers ? [] : questionsOf(team, w.id), joinedAt: opt.ignoreJoin ? 0 : Date.parse(w.approvedAt || w.createdAt || 0), ignoreStart: !!opt.ignoreStart });
  }
  function scanChats(s) {
    const team = T(s); const hr = HR(s); const made = { cases: 0, blockers: 0 };
    const since = hr.scanAt || (team.createdAt || ''); let last = since;
    const fresh = team.threads.filter((m) => m.at > since && (m.thread === 'team' || /^ai:/.test(m.thread) || /^dm:/.test(m.thread)) && m.from && m.from !== 'system' && m.from !== 'ai' && !m.auto).slice(-400);
    fresh.forEach((m) => {
      const open = hr.blockers.filter((b) => b.status === 'open');
      if (m.at > last) last = m.at;
      const wid = m.from === 'admin' ? 'admin' : m.from; const role = roleOf(team, wid);
      const line = { who: wid, name: wName(team, wid), role, text: m.text, at: m.at };
      const an = R.analyzeConduct([line], { blockers: open.map((b) => ({ ...b })) });
      const isDm = /^dm:/.test(m.thread); const dmWith = isDm ? m.thread.slice(3).split(':').find((x) => x !== wid) : '';
      const where = isDm ? `In a private chat with ${dmWith === 'admin' ? 'the admin' : wName(team, dmWith).split(' ')[0]}` : 'In the team chat';
      if (m.thread === 'team' || isDm) an.flags.filter((f) => !isDm || f.rule !== 'status').forEach((f) => { if (wid !== 'admin' && addCase(s, { key: `chat:${m.id}:${f.rule}`, kind: 'conduct', rule: f.rule, workerId: wid, reason: `${where} on ${R.niceDay(Date.parse(m.at))}, ${line.name.split(' ')[0]} wrote: "${clean(m.text, 220)}"${f.blocker ? ` while ${f.blocker.workerName || 'the worker'} was held up by: ${f.blocker.kind}.` : ''}`, quote: m.text, source: isDm ? 'private chat' : 'team chat' })) made.cases++; });
      if (role === 'worker') an.blockers.filter((b) => !(isDm && b.kind === 'files')).forEach((b) => { if (addBlocker(s, { workerId: wid, kind: b.kind, owner: b.owner, label: b.label, text: m.text, at: m.at, source: m.thread === 'team' ? 'team chat' : /^dm:/.test(m.thread) ? 'private chat' : 'AI chat' })) made.blockers++; });
    });
    hr.scanAt = last; return made;
  }
  function closeStaleCalls(s, now) {
    const hr = HR(s); let n = 0;
    hr.calls.filter((c) => c.status === 'live').forEach((c) => { const alive = Object.values(c.peers || {}).filter((p) => !p.left && now - (p.seen || 0) < 75000); if (!alive.length && now - Date.parse(c.startedAt) > 60000) { endCall(s, c, 'system'); n++; } });
    trim(hr.calls, CAPS.calls); return n;
  }
  function sweep(s, opt) {
    opt = opt || {}; const now = opt.now || Date.now(); const team = T(s); const hr = HR(s); const out = { cases: 0, blockers: 0, celebrations: 0, monthly: [] };
    if (!team.createdAt) return out;
    // celebrations: work that reached the client (checked every time, it is cheap)
    const fresh = team.reviews.filter((r) => r.status === 'sent' && r.sentAt && !hr.seenDone.includes(r.id));
    if (fresh.length) {
      const ranks = scores(s);
      fresh.forEach((r) => {
        hr.seenDone.push(r.id); if (now - Date.parse(r.sentAt) > 3 * DAY) return;
        const rk = ranks[r.by] || {}; const t = R.celebrateText(r.title, rk.rank, rk.of);
        addEvent(hr, r.by, 'done', t.title, t.line, { rank: rk.rank || null, of: rk.of || null }); out.celebrations++;
      });
      trim(hr.seenDone, 3000);
    }
    if (!opt.force && now - hr.sweptAt < 10 * 60000) { closeStaleCalls(s, now); return out; }
    hr.sweptAt = now;
    const sc = scanChats(s); out.cases += sc.cases; out.blockers += sc.blockers;
    closeStaleCalls(s, now);
    const today = R.dayKey(now);
    if (hr.day !== today || opt.forceDaily) {
      hr.day = today;
      // the 3-day rule
      team.workers.filter((w) => w.status === 'active' && (w.skills || []).some((k) => k !== 'hr')).forEach((w) => {
        const r3 = threeDay(s, w, now);
        if (r3.trigger && !hr.cases.some((c) => c.workerId === w.id && c.kind === 'termination' && (c.status === 'draft' || now - Date.parse(c.at) < 7 * DAY))) {
          const reason = `No work delivered for ${r3.days.length} working days in a row (${r3.days.map((k) => R.niceDay(Date.parse(k + 'T12:00:00Z'))).join(', ')}), with nothing holding them back.`;
          if (addCase(s, { key: `term3:${w.id}:${r3.days.join(',')}`, kind: 'termination', workerId: w.id, title: 'Letter of termination (3 days, no delivery)', reason, evidence: r3.evidence, letter: R.terminationLetter(w, reason, r3.evidence, now), source: '3-day rule' })) out.cases++;
        }
      });
      // HR holding work up: an HR blocker open for over a day
      const hrs = team.workers.filter((w) => isHr(w));
      hr.blockers.filter((b) => b.status === 'open' && b.owner === 'hr' && now - Date.parse(b.at) > R.RULES.hrFixHours * H).forEach((b) => {
        hrs.forEach((h) => { if (addCase(s, { key: `holdup:${b.id}:${h.id}`, kind: 'conduct', rule: 'hr-holdup', workerId: h.id, reason: `${b.workerName} has been held up by "${b.label}" since ${R.niceDay(Date.parse(b.at))} (${Math.round((now - Date.parse(b.at)) / H)} hours). Clearing this is HR's job. Their words: "${clean(b.text, 160)}"`, source: 'blockers' })) out.cases++; });
      });
    }
    const month = R.monthKey(now);
    if (!hr.month) hr.month = month; // first run: start counting from this month
    else if (hr.month !== month) { const prev = prevMonthKey(now); hr.month = month; out.monthly = runMonth(s, prev); }
    return out;
  }
  function needsSweep(s, now) {
    const team = T(s); const hr = HR(s); if (!team.createdAt) return false;
    if (now - hr.sweptAt >= 10 * 60000) return true;
    if (team.reviews.some((r) => r.status === 'sent' && r.sentAt && !hr.seenDone.includes(r.id))) return true;
    return hr.calls.some((c) => c.status === 'live' && !Object.values(c.peers || {}).some((p) => !p.left && now - (p.seen || 0) < 75000) && now - Date.parse(c.startedAt) > 60000);
  }
  async function sweepNow(opt) {
    await require('./team-train.js').ready(1500);
    const s0 = await readStore();
    if (!(opt && opt.force) && !needsSweep(s0, Date.now())) return { skipped: true };
    try { const since = (HR(s0).scanAt || ''); await Sense().prime(T(s0).threads.filter((m) => m.at > since && m.from && m.from !== 'system' && m.from !== 'ai' && !m.auto).slice(-60).map((m) => m.text), 4000); } catch (_) {}
    let r = null; await mutateStore((s) => { r = sweep(s, opt); });
    if (I.dm) await I.dm.tick().catch((e) => console.error('private chat reminders:', e.message));
    return r;
  }
  if (!d.IS_VERCEL) { const t = setInterval(() => { sweepNow().catch((e) => console.error('team hr sweep:', e.message)); }, 15 * 60000); if (t.unref) t.unref(); }

  // ============================================================
  // GROUP CALLS (mesh WebRTC, signals through the server, captions from each person's own browser)
  // ============================================================
  const pidOf = (who) => (who === 'admin' ? 'admin' : 'w_' + who);
  const whoOf = (pid) => (pid === 'admin' ? 'admin' : String(pid).replace(/^w_/, ''));
  function invitedTo(c, who) { return who === 'admin' || c.organizerId === who || (c.invited || []).includes('all') || (c.invited || []).includes(who); }
  function callView(c, team, pid) {
    const now = Date.now();
    return { id: c.id, title: c.title, type: c.type, status: c.status, organizer: c.organizerName, organizerId: c.organizerId, startedAt: c.startedAt, endedAt: c.endedAt || null, urgentOk: !!c.urgentOk,
      peers: Object.entries(c.peers || {}).filter(([, p]) => !p.left && now - (p.seen || 0) < 30000).map(([id, p]) => ({ id, name: p.name, role: p.role, avatar: p.avatar || '' })),
      invited: (c.invited || []).includes('all') ? 'Everyone' : (c.invited || []).map((id) => wName(team, id)).join(', '), private: !!c.private, me: pid || null };
  }
  function endCall(s, c, by) {
    if (c.status !== 'live') return null;
    const team = T(s); const hr = HR(s);
    c.status = 'ended'; c.endedAt = nowIso(); c.endedBy = by; c.signals = [];
    const startedAt = c.firstJoin || c.startedAt;
    const weekStart = (() => { const t = Date.parse(startedAt); const dd = (R.dow(t) + 6) % 7; return Date.parse(R.dayKey(t) + 'T00:00:00Z') - R.TZ_MIN * 60000 - dd * DAY; })();
    const weekMin = hr.meetings.filter((m) => m.kind === 'strategy' && m.organizerRole !== 'admin' && Date.parse(m.startedAt) >= weekStart).reduce((a, m) => a + (m.minutes || 0), 0);
    const an = R.analyzeMeeting({ organizerRole: c.organizerRole, organizerId: c.organizerId, type: c.type, startedAt, endedAt: c.endedAt, lines: c.lines || [], urgentOk: c.urgentOk }, { blockers: hr.blockers.filter((b) => b.status === 'open'), weekMin });
    const people = [...new Set(Object.values(c.peers || {}).map((p) => p.name))];
    const m = { id: c.id, title: c.title, type: c.type, organizerId: c.organizerId, organizerName: c.organizerName, organizerRole: c.organizerRole, startedAt, endedAt: c.endedAt, minutes: an.minutes, people, kind: an.kind, day: an.day,
      summary: an.summary, flags: an.flags, lines: (c.lines || []).slice(-CAPS.lines), cases: [] };
    if (c.private && c.dmKey && an.minutes < 1 && !(c.lines || []).length) addThread(team, c.dmKey, 'system', '📹 Missed private work call.', { kind: 'meeting', auto: true });
    if (an.minutes >= 1 || (c.lines || []).length) {
      hr.meetings.push(m); trim(hr.meetings, CAPS.meetings);
      an.flags.forEach((f, i) => {
        const target = ['status-meeting', 'focus-day', 'strategy-over'].includes(f.rule) ? c.organizerId : f.who;
        if (!target || target === 'admin') return;
        const x = addCase(s, { key: `meet:${c.id}:${f.rule}:${target}:${i}`, kind: 'conduct', rule: f.rule, workerId: target, reason: `In the meeting "${c.title}" on ${R.niceDay(Date.parse(startedAt))} (${an.minutes} min): ${f.text}`, quote: f.quote || '', source: 'meeting' });
        if (x) m.cases.push(x.id);
      });
      an.blockers.forEach((b) => { if (b.who && b.who !== 'admin') addBlocker(s, { workerId: b.who, kind: b.kind, owner: b.owner, label: b.label, text: b.text, at: b.at, source: 'meeting' }); });
      if (c.private && c.dmKey) addThread(team, c.dmKey, 'system', `📹 Private work call ended after ${an.minutes} min.${an.summary.actions.length ? ' Actions: ' + an.summary.actions.slice(0, 3).join(' · ') : ''}${an.summary.decisions && an.summary.decisions.length ? ' Agreed: ' + an.summary.decisions.slice(0, 2).join(' · ') : ''}`, { kind: 'meeting', meetingId: c.id, auto: true });
      else addThread(team, 'team', 'system', `Meeting "${c.title}" ended after ${an.minutes} min.${an.summary.actions.length ? ' Actions: ' + an.summary.actions.slice(0, 3).join(' · ') : ''}`, { kind: 'meeting', meetingId: c.id });
      if (c.private) m.private = true;
    }
    return m;
  }
  function liveCallsFor(hr, who) { return hr.calls.filter((c) => c.status === 'live' && invitedTo(c, who)); }
  async function startCall(req, res, who) {
    const b = req.body || {}; let out = null; let err = '';
    await mutateStore((s) => {
      const team = T(s); const hr = HR(s);
      if (b.private) { // private work call: exactly one teammate, shown only in your private chat with them
        const to = String((Array.isArray(b.invite) ? b.invite[0] : b.invite) || b.with || '');
        const other = to === 'admin' ? { id: 'admin', name: 'Admin' } : team.workers.find((w) => w.id === to && w.status === 'active');
        if (!other || to === who) { err = 'Pick one teammate for a private work call.'; return; }
        const mine = hr.calls.filter((c) => c.status === 'live' && c.private && (c.organizerId === who || (c.invited || []).includes(who)));
        if (mine.length) { err = 'You already have a private call going. End it first.'; return; }
        if (hr.calls.filter((c) => c.status === 'live').length >= 12) { err = 'There are too many live calls right now. Try again in a few minutes.'; return; }
        const w = who === 'admin' ? null : team.workers.find((x) => x.id === who); const meName = w ? w.name : 'Admin';
        const dmKey = 'dm:' + [String(who), String(other.id)].sort().join(':');
        const c = { id: newId(), title: clean(b.title, 80) || `Work call: ${String(meName).split(' ')[0]} and ${String(other.name).split(' ')[0]}`, type: 'work', private: true, dmKey, organizerId: who, organizerName: meName, organizerRole: roleOf(team, who),
          invited: other.id === 'admin' ? [] : [other.id], withAdmin: other.id === 'admin', urgentOk: false, status: 'live', startedAt: nowIso(), firstJoin: null, peers: {}, signals: [], lines: [], seq: 0 };
        hr.calls.push(c); trim(hr.calls, CAPS.calls);
        addThread(team, dmKey, 'system', `📹 ${String(meName).split(' ')[0]} started a private work call${clean(b.title, 80) ? ': "' + clean(b.title, 80) + '"' : ''}. Tap Join to come in. Captions are on, and the AI keeps the notes.`, { kind: 'call', callId: c.id, auto: true });
        out = c; return;
      }
      const type = ['strategy', 'checkin', 'one2one', 'other'].includes(b.type) ? b.type : 'other';
      const invited = b.invite === 'all' || !Array.isArray(b.invite) || !b.invite.length ? ['all'] : b.invite.map(String).filter((id) => team.workers.some((w) => w.id === id && w.status === 'active'));
      if (hr.calls.filter((c) => c.status === 'live' && !c.private).length >= 4) { err = 'There are already 4 live meetings. Join one or end one first.'; return; }
      const w = who === 'admin' ? null : team.workers.find((x) => x.id === who);
      const c = { id: newId(), title: clean(b.title, 80) || (type === 'strategy' ? 'Strategy meeting' : type === 'one2one' ? 'One-to-one' : 'Team meeting'), type, organizerId: who, organizerName: w ? w.name : 'Admin', organizerRole: roleOf(team, who),
        invited, urgentOk: who === 'admin' ? !!b.urgent : false, status: 'live', startedAt: nowIso(), firstJoin: null, peers: {}, signals: [], lines: [], seq: 0 };
      hr.calls.push(c); trim(hr.calls, CAPS.calls);
      addThread(team, 'team', 'system', `${c.organizerName} started a meeting: "${c.title}". Tap Join at the top of Today or Chats.`, { kind: 'meeting', callId: c.id });
      out = c;
    });
    if (err) return res.status(400).json({ error: err });
    const s = await readStore(); const team = T(s);
    const ids = team.workers.filter((w) => w.status === 'active' && w.id !== who && invitedTo(out, w.id)).map((w) => w.id);
    if (out.private) { try { if (ids.length) pushWorkers(ids, { title: `${String(out.organizerName).split(' ')[0]} is calling you`, body: 'Private work call. Tap to join.', url: '/team/#chats' }).catch(() => {}); else if (out.withAdmin && X().pushAdmin) X().pushAdmin({ title: `${out.organizerName} is calling you`, body: 'Private work call from the team app.', url: '/admin/#team' }).catch(() => {}); } catch (_) {} }
    else pushWorkers(ids, { title: `${out.organizerName} started a meeting`, body: out.title, url: '/team/#chats' }).catch(() => {});
    return joinCall(req, res, who, out.id);
  }
  async function joinCall(req, res, who, id) {
    let out = null; let err = '';
    await mutateStore((s) => {
      const team = T(s); const hr = HR(s); const c = hr.calls.find((x) => x.id === id);
      if (!c || c.status !== 'live') { err = 'This meeting has ended.'; return; }
      if (!invitedTo(c, who)) { err = 'You are not invited to this meeting.'; return; }
      const pid = pidOf(who); const w = team.workers.find((x) => x.id === who);
      c.peers[pid] = { name: w ? w.name : 'Admin', role: roleOf(team, who), avatar: w ? w.avatar || '' : '', joinedAt: nowIso(), seen: Date.now(), left: false, gen: ((c.peers[pid] || {}).gen || 0) + 1 };
      if (!c.firstJoin && Object.keys(c.peers).length >= 2) c.firstJoin = nowIso();
      // drop old signals to or from this person: they start fresh
      c.signals = c.signals.filter((x) => x.to !== pid && x.from !== pid);
      out = { call: callView(c, team, pid), me: pid, gen: c.peers[pid].gen, seq: c.seq };
    });
    if (err) return res.status(400).json({ error: err });
    const s = await readStore();
    res.json({ ok: true, ...out, ice: X().iceServers ? X().iceServers(s) : [{ urls: ['stun:stun.l.google.com:19302'] }] });
  }
  async function pollCall(req, res, who, id) {
    res.setHeader('Cache-Control', 'no-store');
    const since = Number(req.query.since || 0); const lsince = String(req.query.lsince || '');
    let s = await readStore(); let c = HR(s).calls.find((x) => x.id === id);
    if (!c) return res.status(404).json({ error: 'Meeting not found.' });
    const pid = pidOf(who); const p = c.peers[pid];
    if (c.status === 'live' && p && Date.now() - (p.seen || 0) > 8000) {
      await mutateStore((st) => { const cc = HR(st).calls.find((x) => x.id === id); if (cc && cc.peers[pid]) { cc.peers[pid].seen = Date.now(); cc.peers[pid].left = false; } closeStaleCalls(st, Date.now()); });
      s = await readStore(); c = HR(s).calls.find((x) => x.id === id);
    }
    res.json({ call: callView(c, T(s), pid), signals: (c.signals || []).filter((x) => x.to === pid && x.seq > since), seq: c.seq, lines: (c.lines || []).filter((l) => l.at > lsince).slice(-60) });
  }
  async function signalCall(req, res, who, id) {
    const b = req.body || {}; const pid = pidOf(who); let ok = false;
    const sdp = String(b.sdp || ''); if (!/^v=0\r?\n/.test(sdp) && b.kind !== 'bye') return res.status(400).json({ error: 'Bad signal.' });
    await mutateStore((s) => {
      const c = HR(s).calls.find((x) => x.id === id); if (!c || c.status !== 'live' || !c.peers[pid]) return;
      c.seq = (c.seq || 0) + 1;
      c.signals.push({ id: newId(), seq: c.seq, from: pid, to: String(b.to || ''), kind: ['offer', 'answer', 'bye'].includes(b.kind) ? b.kind : 'offer', sdp: sdp.slice(0, 30000), gen: Number(b.gen || 0), at: Date.now() });
      trim(c.signals, CAPS.signals); c.peers[pid].seen = Date.now(); ok = true;
    });
    res.json({ ok });
  }
  async function linesCall(req, res, who, id) {
    const list = Array.isArray((req.body || {}).lines) ? req.body.lines.slice(0, 40) : [];
    const pid = pidOf(who); let n = 0;
    await Sense().prime(list.map((l) => clean(l && l.text, 500)).filter(Boolean), 1500);
    await mutateStore((s) => {
      const team = T(s); const c = HR(s).calls.find((x) => x.id === id); if (!c || c.status !== 'live' || !c.peers[pid]) return;
      list.forEach((l) => { const text = clean(l && l.text, 500); if (!text) return; c.lines.push({ who, name: c.peers[pid].name, role: roleOf(team, who), text, at: /^\d{4}-/.test(String(l.at)) ? String(l.at).slice(0, 30) : nowIso(), typed: !!(l && l.typed) }); n++; });
      trim(c.lines, CAPS.lines); c.peers[pid].seen = Date.now();
    });
    res.json({ ok: true, n });
  }
  async function leaveCall(req, res, who, id) {
    const pid = pidOf(who); let meeting = null;
    await mutateStore((s) => {
      const team = T(s); const c = HR(s).calls.find((x) => x.id === id); if (!c || c.status !== 'live') return;
      if (c.peers[pid]) { c.peers[pid].left = true; c.peers[pid].seen = 0; }
      c.seq = (c.seq || 0) + 1; Object.keys(c.peers).forEach((to) => { if (to !== pid) c.signals.push({ id: newId(), seq: c.seq, from: pid, to, kind: 'bye', sdp: '', at: Date.now() }); });
      const alive = Object.entries(c.peers).filter(([k, p]) => k !== pid && !p.left && Date.now() - (p.seen || 0) < 30000);
      const endAll = (req.body || {}).end && (who === 'admin' || c.organizerId === who);
      if (!alive.length || endAll) meeting = endCall(s, c, who);
      void team;
    });
    res.json({ ok: true, ended: !!meeting, meeting: meeting ? { id: meeting.id, minutes: meeting.minutes, summary: meeting.summary } : null });
  }

  // ============================================================
  // WORKER ROUTES
  // ============================================================
  function meetingPublic(m) { return { id: m.id, title: m.title, type: m.type, organizer: m.organizerName, startedAt: m.startedAt, minutes: m.minutes, people: m.people, summary: m.summary, kind: m.kind }; }
  function payView(s, w) {
    const hr = HR(s); const team = T(s); const year = R.monthKey(Date.now()).slice(0, 4);
    const race = R.dubaiRace(team.workers.filter((x) => x.status === 'active' && (x.skills || []).some((k) => k !== 'hr')).map((x) => ({ ...x, monthScores: Object.keys(hr.months).filter((k) => k.startsWith(year)).map((k) => ({ month: k, score: (hr.months[k][x.id] || {}).score })) })), year);
    const live = scores(s);
    return { salary: w ? w.salary || 0 : 0, currency: w ? w.currency || 'NGN' : 'NGN', history: hr.pay.filter((p) => !w || p.workerId === w.id).slice(-24).reverse(), year,
      race: race.slice(0, 10).map((x) => ({ name: x.name, avatar: x.avatar, avg: x.avg, months: x.months, rank: x.rank, me: !!w && x.id === w.id })), myRank: w ? (race.find((x) => x.id === w.id) || {}).rank || null : null,
      thisMonth: w && live[w.id] ? { score: live[w.id].score, bonusPct: R.bonusPct(live[w.id].score), raisePct: R.raisePct(live[w.id].score) } : null };
  }
  app.get('/api/team/hr/me', requireWorker(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await sweepNow().catch((e) => console.error('team hr sweep:', e.message));
    const s = await readStore(); const team = T(s); const hr = HR(s); const w = team.workers.find((x) => x.id === req.w.id) || req.w;
    const mine = (x) => x.workerId === w.id;
    const out = {
      events: hr.events.filter((e) => mine(e) && !e.seenAt).slice(-6),
      notices: hr.cases.filter((c) => mine(c) && c.status === 'approved' && ['warning', 'penalty', 'skill-pause', 'skill-return', 'bonus', 'raise', 'dubai'].includes(c.kind)).slice(-20).reverse().map((c) => ({ id: c.id, kind: c.kind, title: c.title, reason: c.reason, letter: ['warning', 'penalty'].includes(c.kind) ? c.letter : '', at: c.decidedAt })),
      blockers: hr.blockers.filter((b) => mine(b) && (b.status === 'open' || Date.now() - Date.parse(b.closedAt || b.at) < 3 * DAY)).slice(-12).reverse().map(blockerView),
      blockerKinds: R.BLOCKERS.map((b) => ({ kind: b.kind, label: b.label, owner: b.owner })),
      calls: liveCallsFor(hr, w.id).map((c) => callView(c, team)),
      meetings: hr.meetings.filter((m) => (m.people || []).includes(w.name) || m.organizerId === w.id).slice(-10).reverse().map(meetingPublic),
      pay: payView(s, w), holds: hr.holds.filter((h) => mine(h) && h.status === 'paused').map((h) => ({ skill: h.skill, skillName: A.skillName(h.skill), until: h.until })),
      rules: { strategyMin: R.RULES.strategyMin, focusDays: 'Monday to Wednesday' }
    };
    if (isHr(w)) {
      const ws = (() => { const t = Date.now(); const dd = (R.dow(t) + 6) % 7; return Date.parse(R.dayKey(t) + 'T00:00:00Z') - R.TZ_MIN * 60000 - dd * DAY; })();
      out.hrDesk = {
        blockers: hr.blockers.filter((b) => b.status === 'open').map(blockerView),
        warnings: hr.cases.filter((c) => c.status === 'draft' && canHrApprove(team, c, w)).map((c) => ({ id: c.id, workerName: c.workerName, title: c.title, reason: c.reason, letter: c.letter, at: c.at })),
        week: { strategyMin: hr.meetings.filter((m) => m.kind === 'strategy' && m.organizerRole !== 'admin' && Date.parse(m.startedAt) >= ws).reduce((a, m) => a + (m.minutes || 0), 0), limit: R.RULES.strategyMin, focusDay: R.RULES.focusDays.includes(R.dow(Date.now())) },
        myFlags: hr.cases.filter((c) => mine(c) && c.status === 'approved' && ['warning', 'penalty'].includes(c.kind)).length
      };
    }
    res.json(out);
  }));
  app.post('/api/team/hr/events/seen', requireWorker(async (req, res) => {
    const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.map(String) : [];
    await mutateStore((s) => { HR(s).events.forEach((e) => { if (e.workerId === req.w.id && ids.includes(e.id)) e.seenAt = nowIso(); }); });
    res.json({ ok: true });
  }));
  app.post('/api/team/hr/blockers', requireWorker(async (req, res) => {
    const b = req.body || {}; const kind = R.BLOCKERS.find((k) => k.kind === b.kind) ? b.kind : 'other';
    const def = R.BLOCKERS.find((k) => k.kind === kind) || { owner: ['hr', 'admin', 'client', 'other', 'self'].includes(b.owner) ? b.owner : 'admin', label: clean(b.label, 80) || 'Something else' };
    const text = clean(b.text, 600); if (!text && kind === 'other') return res.status(400).json({ error: 'Say what is holding you up.' });
    let x = null;
    await mutateStore((s) => { x = addBlocker(s, { workerId: req.w.id, kind, owner: ['hr', 'admin', 'client', 'other', 'self'].includes(b.owner) ? b.owner : def.owner, label: def.label, text: text || def.label, source: 'worker' }); if (x) addThread(T(s), 'team', 'system', `${req.w.name.split(' ')[0]} is held up: ${x.label}. ${x.owner === 'hr' ? 'HR, please help.' : x.owner === 'admin' ? 'Admin, please help.' : ''}`.trim(), { kind: 'blocker' }); });
    if (!x) return res.status(400).json({ error: 'You already reported this. It is still open.' });
    const s = await readStore(); const team = T(s);
    pushWorkers(team.workers.filter((w) => isHr(w) && x.owner === 'hr').map((w) => w.id), { title: `${req.w.name.split(' ')[0]} is held up`, body: x.label, url: '/team/' }).catch(() => {});
    if (x.owner !== 'hr') X().pushAdmin && X().pushAdmin(s, { title: `${req.w.name.split(' ')[0]} is held up`, body: x.label, url: '/admin?team=hr' }).catch(() => {});
    res.json({ ok: true, blocker: blockerView(x) });
  }));
  app.post('/api/team/hr/blockers/:id/fix', requireWorker(async (req, res) => {
    let err = '';
    await mutateStore((s) => { const b = HR(s).blockers.find((x) => x.id === req.params.id); if (!b || b.status !== 'open') { err = 'Already closed.'; return; }
      if (b.workerId !== req.w.id && !(isHr(req.w) && b.owner === 'hr')) { err = 'Only the person held up or HR can close this.'; return; }
      b.status = 'fixed'; b.closedAt = nowIso(); b.closedBy = req.w.name; b.note = clean((req.body || {}).note, 300);
      if (b.workerId !== req.w.id) addThread(T(s), 'team', 'system', `${req.w.name.split(' ')[0]} fixed "${b.label}" for ${b.workerName.split(' ')[0]}.`, { kind: 'blocker' }); });
    if (err) return res.status(400).json({ error: err });
    res.json({ ok: true });
  }));
  app.post('/api/team/hr/cases/:id/:act', requireWorker(async (req, res) => {
    if (!['approve', 'dismiss'].includes(req.params.act)) return res.status(404).json({ error: 'Not found.' });
    let err = ''; let c = null; const after = [];
    await mutateStore(async (s) => {
      after.length = 0;
      const team = T(s); c = HR(s).cases.find((x) => x.id === req.params.id);
      if (!c || c.status !== 'draft') { err = 'This was already decided.'; return; }
      if (!canHrApprove(team, c, req.w)) { err = 'HR can approve warnings only. The admin decides the rest.'; return; }
      if (req.params.act === 'dismiss') { c.status = 'dismissed'; c.decidedAt = nowIso(); c.decidedBy = req.w.name + ' (HR)'; c.note = clean((req.body || {}).note, 300); return; }
      await applyCase(s, c, req.w.name + ' (HR)', (req.body || {}).letter, req, after);
    });
    for (const f of after) await f();
    if (err) return res.status(400).json({ error: err });
    res.json({ ok: true });
  }));
  // calls (worker)
  app.get('/api/team/hr/calls', requireWorker(async (req, res) => { const s = await readStore(); res.json({ calls: liveCallsFor(HR(s), req.w.id).map((c) => callView(c, T(s))) }); }));
  app.post('/api/team/hr/calls', requireWorker(async (req, res) => startCall(req, res, req.w.id)));
  app.post('/api/team/hr/calls/:id/join', requireWorker(async (req, res) => joinCall(req, res, req.w.id, req.params.id)));
  app.get('/api/team/hr/calls/:id/poll', requireWorker(async (req, res) => pollCall(req, res, req.w.id, req.params.id)));
  app.post('/api/team/hr/calls/:id/signal', requireWorker(async (req, res) => signalCall(req, res, req.w.id, req.params.id)));
  app.post('/api/team/hr/calls/:id/lines', requireWorker(async (req, res) => linesCall(req, res, req.w.id, req.params.id)));
  app.post('/api/team/hr/calls/:id/leave', requireWorker(async (req, res) => leaveCall(req, res, req.w.id, req.params.id)));

  // ============================================================
  // ADMIN ROUTES
  // ============================================================
  function caseView(c) { return { ...c }; }
  function adminHr(s) {
    const team = T(s); const hr = HR(s);
    return {
      cases: hr.cases.filter((c) => c.status === 'draft').reverse().map(caseView).concat(hr.cases.filter((c) => c.status !== 'draft').slice(-60).reverse().map(caseView)),
      drafts: hr.cases.filter((c) => c.status === 'draft').length,
      blockers: hr.blockers.filter((b) => b.status === 'open' || Date.now() - Date.parse(b.closedAt || b.at) < 7 * DAY).slice(-80).reverse().map(blockerView),
      meetings: hr.meetings.slice(-40).reverse().map((m) => ({ ...m, lines: undefined, lineCount: (m.lines || []).length })),
      calls: hr.calls.filter((c) => c.status === 'live').map((c) => callView(c, team)),
      pay: { ...payView(s, null), workers: team.workers.filter((w) => w.status === 'active').map((w) => ({ id: w.id, name: w.name, avatar: w.avatar || '', salary: w.salary || 0, currency: w.currency || 'NGN', live: (scores(s)[w.id] || {}).score ?? null })) },
      holds: hr.holds.filter((h) => h.status === 'paused').map((h) => ({ ...h, workerName: wName(team, h.workerId), skillName: A.skillName(h.skill) })),
      months: Object.keys(hr.months).sort().slice(-12).map((k) => ({ month: k, name: R.monthName(k), people: Object.entries(hr.months[k]).map(([id, v]) => ({ name: wName(team, id), ...v })) })),
      rules: R.RULES, lastSweep: hr.sweptAt ? new Date(hr.sweptAt).toISOString() : null, monthStarted: hr.month
    };
  }
  app.get('/api/team-admin/hr', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await sweepNow().catch((e) => console.error('team hr sweep:', e.message));
    res.json(adminHr(await readStore()));
  }));
  app.get('/api/team-admin/hr/meetings/:id', requireAuth, wrap(async (req, res) => { const s = await readStore(); const m = HR(s).meetings.find((x) => x.id === req.params.id); if (!m) return res.status(404).json({ error: 'Not found.' }); res.json({ meeting: m }); }));
  app.post('/api/team-admin/hr/cases/:id/:act', requireAuth, wrap(async (req, res) => {
    if (!['approve', 'dismiss'].includes(req.params.act)) return res.status(404).json({ error: 'Not found.' });
    let err = ''; const after = [];
    await mutateStore(async (s) => {
      after.length = 0;
      const c = HR(s).cases.find((x) => x.id === req.params.id);
      if (!c || c.status !== 'draft') { err = 'This was already decided.'; return; }
      if (req.params.act === 'dismiss') { c.status = 'dismissed'; c.decidedAt = nowIso(); c.decidedBy = 'Admin'; c.note = clean((req.body || {}).note, 300); return; }
      await applyCase(s, c, 'Admin', (req.body || {}).letter, req, after);
    });
    for (const f of after) await f();
    if (err) return res.status(400).json({ error: err });
    res.json({ ok: true, ...adminHr(await readStore()) });
  }));
  app.post('/api/team-admin/hr/blockers/:id/fix', requireAuth, wrap(async (req, res) => {
    await mutateStore((s) => { const b = HR(s).blockers.find((x) => x.id === req.params.id); if (b && b.status === 'open') { b.status = 'fixed'; b.closedAt = nowIso(); b.closedBy = 'Admin'; b.note = clean((req.body || {}).note, 300); addThread(T(s), 'team', 'system', `Admin fixed "${b.label}" for ${b.workerName.split(' ')[0]}.`, { kind: 'blocker' }); } });
    res.json({ ok: true, ...adminHr(await readStore()) });
  }));
  app.post('/api/team-admin/hr/run', requireAuth, wrap(async (req, res) => {
    const what = (req.body || {}).what; let out = null;
    await mutateStore((s) => { out = what === 'month' ? { monthly: runMonth(s, String((req.body || {}).month || prevMonthKey(Date.now())).slice(0, 7)) } : sweep(s, { force: true, forceDaily: true }); });
    res.json({ ok: true, result: { cases: out.cases || 0, blockers: out.blockers || 0, monthly: (out.monthly || []).map((x) => ({ kind: x.kind, workerName: x.workerName, title: x.title || x.text })) }, ...adminHr(await readStore()) });
  }));
  // calls (admin)
  app.post('/api/team-admin/calls', requireAuth, wrap(async (req, res) => startCall(req, res, 'admin')));
  app.post('/api/team-admin/calls/:id/join', requireAuth, wrap(async (req, res) => joinCall(req, res, 'admin', req.params.id)));
  app.get('/api/team-admin/calls/:id/poll', requireAuth, wrap(async (req, res) => pollCall(req, res, 'admin', req.params.id)));
  app.post('/api/team-admin/calls/:id/signal', requireAuth, wrap(async (req, res) => signalCall(req, res, 'admin', req.params.id)));
  app.post('/api/team-admin/calls/:id/lines', requireAuth, wrap(async (req, res) => linesCall(req, res, 'admin', req.params.id)));
  app.post('/api/team-admin/calls/:id/leave', requireAuth, wrap(async (req, res) => leaveCall(req, res, 'admin', req.params.id)));

  // ============================================================
  // TEST LAB: everything runs on a copy of the data and is never saved
  // ============================================================
  const copy = async () => JSON.parse(JSON.stringify(await readStore()));
  function parseTranscript(text, team) {
    return String(text || '').split(/\n+/).map((ln) => ln.trim()).filter(Boolean).map((ln, i) => {
      const m = ln.match(/^([^:]{1,40}):\s*(.+)$/); const who = m ? m[1].trim() : 'Someone'; const said = m ? m[2] : ln;
      const role = /\(hr\)|\bhr\b/i.test(who) ? 'hr' : /\(admin\)|^admin$/i.test(who) ? 'admin' : (() => { const w = team.workers.find((x) => x.name.toLowerCase().startsWith(who.toLowerCase().replace(/\s*\(.*\)$/, ''))); return w && isHr(w) ? 'hr' : 'worker'; })();
      const name = who.replace(/\s*\((hr|admin|worker)\)\s*$/i, '');
      return { who: 'lab_' + name.toLowerCase().replace(/\W+/g, '_'), name, role, text: said, at: new Date(Date.now() - 60000 * (100 - i)).toISOString() };
    });
  }
  const LAB_HIST = new Map(); // admin test space: the last turns per worker, so follow-ups can be tried too
  const LAB_MEM = new Map(); // Task 44: and a separate long-chat test memory per worker
  app.post('/api/team-admin/lab/:tool', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; const s = await copy(); const team = T(s); const tool = req.params.tool;
    if (tool === 'read') {
      const text = cleanText(b.text, 4000); if (!text) return res.status(400).json({ error: 'Type a message.' });
      const sense = await Sense().read(text); await Sense().prime([text], 6000);
      const read = R.readMessage(text); read.sense = sense; read.reader = Sense().status();
      let route = null;
      const c = b.clientId ? X().P(s).clients.find((x) => x.id === b.clientId) : null;
      if (c) { const msg = { id: 'lab', clientId: c.id, from: 'client', text, at: nowIso() }; const ctx = I.routeCtx(s, c.id, msg.at); const r = A.routeMessage(msg, ctx);
        route = { mood: r.mood, urgent: r.urgent, unassigned: r.unassigned, deliveries: r.deliveries.map((x) => ({ skillName: A.skillName(x.skill), items: x.items.map((i) => i.title), need: x.need, deadline: x.deadline, targets: x.targets.map((id) => wName(team, id)), why: x.why })) }; }
      return res.json({ read, route });
    }
    if (tool === 'brief') { const texts = String(b.text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t, i) => ({ text: t, at: new Date(Date.now() - (10 - i) * 60000).toISOString() })); const r = A.briefCheck(A.SKILL[b.skill] ? b.skill : 'design', texts, ''); return res.json({ brief: r, ask: r.ready ? '' : A.askForBrief(b.skill, r.missing, '') }); }
    if (tool === 'ask') {
      const w = team.workers.find((x) => x.id === b.workerId && x.status === 'active'); if (!w) return res.status(400).json({ error: 'Pick a worker.' });
      const now = Date.now(); const rows = plan(s, now); const sc = scores(s); const ctx = workerContext(s, w, rows, sc, now);
      // same path as the worker's real AI chat (meaning reader + everyday talk), with a short test memory per worker
      const q = clean(b.q, 400) || 'what do I need to do now?'; const key = String(w.id); if (b.reset) LAB_HIST.delete(key);
      const hist = (LAB_HIST.get(key) || []).filter((h) => now - h.at < 2 * 3600000); ctx.hist = hist;
      const Mem = require('./team-ai-memory.js'); if (b.reset) LAB_MEM.delete(key); ctx.mem = LAB_MEM.get(key) || null; // a separate test memory: the worker's real one is never touched
      const on = process.env.SENSE_OFF !== '1'; if (on) await Sense().prime([q], 1500).catch(() => {});
      const a = await require('./team-ai-meaning.js').answer(A, q, ctx, now, on ? Sense() : null, 2500).catch(() => A.answerWorker(q, ctx, now));
      hist.push({ from: 'me', text: q, at: now }, { from: 'ai', text: String(a.text || '').slice(0, 1500), offer: a.offer || '', asked: a.asked || '', at: now }); LAB_HIST.set(key, hist.slice(-8)); if (LAB_HIST.size > 50) LAB_HIST.delete(LAB_HIST.keys().next().value); LAB_MEM.set(key, Mem.learn(ctx.mem, q, a, now)); if (LAB_MEM.size > 50) LAB_MEM.delete(LAB_MEM.keys().next().value);
      return res.json({ answer: a });
    }
    if (tool === 'meeting') {
      const lines = parseTranscript(b.transcript, team); if (!lines.length) return res.status(400).json({ error: 'Paste a transcript, one line per speaker, like "Grace (HR): what have you done this week?"' });
      const dayIdx = Math.max(0, ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(String(b.day || 'monday').toLowerCase()));
      const base = Date.now(); let t = base; while (R.dow(t) !== dayIdx) t -= DAY; const start = Date.parse(R.dayKey(t) + 'T10:00:00Z') - R.TZ_MIN * 60000;
      const minutes = Math.max(1, Math.min(600, Number(b.minutes) || 30));
      await Sense().prime(lines.map((l) => l.text), 6000);
      const an = R.analyzeMeeting({ organizerRole: ['hr', 'worker', 'admin'].includes(b.organizerRole) ? b.organizerRole : 'hr', organizerId: lines[0].who, type: b.type || 'other', startedAt: new Date(start).toISOString(), endedAt: new Date(start + minutes * 60000).toISOString(), lines }, { weekMin: Math.max(0, Number(b.weekMin) || 0) });
      const fake = { name: lines.find((l) => l.role === (b.organizerRole || 'hr'))?.name || lines[0].name };
      return res.json({ meeting: an, letters: an.flags.slice(0, 3).map((f) => ({ rule: f.rule, title: R.RULE_NAME[f.rule] || f.rule, warning: R.warningLetter({ name: f.name || fake.name }, f.rule, f.text, 'warning', 0), penalty: R.warningLetter({ name: f.name || fake.name }, f.rule, f.text, 'penalty', 10) })) });
    }
    if (tool === 'conduct') {
      const lines = parseTranscript(b.text, team); if (!lines.length) return res.status(400).json({ error: 'Paste some chat lines, like "Grace (HR): you are always late".' });
      await Sense().prime(lines.map((l) => l.text), 6000);
      const blockers = []; lines.forEach((l) => { if (l.role === 'worker') R.detectBlockers(l.text).forEach((k) => blockers.push({ workerId: l.who, workerName: l.name, owner: k.owner, kind: k.kind, at: new Date(Date.parse(l.at) - 1000).toISOString() })); });
      return res.json(R.analyzeConduct(lines, { blockers }));
    }
    if (tool === 'three-day') {
      const w = team.workers.find((x) => x.id === b.workerId && x.status === 'active'); if (!w) return res.status(400).json({ error: 'Pick a worker.' });
      const now = Date.now(); const real = threeDay(s, w, now);
      const pretend = b.pretend ? threeDay(s, w, now, { ignoreDeliveries: true, ignoreBlockers: !!b.ignoreBlockers, ignoreJoin: true, ignoreStart: true }) : null;
      const pick = pretend && pretend.trigger ? pretend : real;
      const reason = `No work delivered for ${pick.days.length} working days in a row (${pick.days.map((k) => R.niceDay(Date.parse(k + 'T12:00:00Z'))).join(', ')}), with nothing holding them back.`;
      return res.json({ real, pretend, letter: pick.trigger ? R.terminationLetter(w, reason, pick.evidence) : '', farewell: R.farewellText(w, reason) });
    }
    if (tool === 'month') {
      const key = b.month === 'this' ? R.monthKey(Date.now()) : /^\d{4}-\d{2}$/.test(String(b.month || '')) ? b.month : prevMonthKey(Date.now());
      const made = runMonth(s, key);
      const hr = HR(s);
      return res.json({ month: key, name: R.monthName(key), drafts: made.map((x) => (x.id ? { kind: x.kind, workerName: x.workerName, title: x.title, reason: x.reason, letter: x.letter || '' } : { kind: x.kind, workerName: x.workerName, title: x.text })), snapshot: Object.entries(hr.months[key] || {}).map(([id, v]) => ({ name: wName(team, id), ...v })) });
    }
    if (tool === 'sweep') {
      const out = sweep(s, { force: true, forceDaily: true }); const hr = HR(s);
      return res.json({ result: out, drafts: hr.cases.filter((c) => c.status === 'draft').map((c) => ({ kind: c.kind, workerName: c.workerName, title: c.title, reason: c.reason })), blockers: hr.blockers.filter((x) => x.status === 'open').map(blockerView) });
    }
    res.status(404).json({ error: 'Unknown tool.' });
  }));

  return { sweepNow, HR, adminHr, fileConcern, addBlocker: (s, b) => addBlocker(s, b) };
};
module.exports.normHr = normHr;
