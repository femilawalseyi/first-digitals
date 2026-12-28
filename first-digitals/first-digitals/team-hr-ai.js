// ============================================================
// FD TEAM, part 2: the free, built-in HR brain.
// Reads meetings (live captions), team chats and worker messages; finds what is holding work up;
// checks HR conduct against the Employee Policy; runs the 3-day no-delivery rule, the monthly skill
// review and pay (bonus, raise, Dubai). It only ever DRAFTS: the admin approves (HR may approve warnings).
// No paid AI, no API keys.
// ============================================================
'use strict';
const A = require('./team-ai.js');

const H = 3600000; const DAY = 24 * H;
const TZ_MIN = Number(process.env.TEAM_TZ_OFFSET_MIN || 60); // Lagos is UTC+1
const local = (ms) => new Date(ms + TZ_MIN * 60000);
const dow = (ms) => local(ms).getUTCDay(); // 0 Sun .. 6 Sat
const hourOf = (ms) => local(ms).getUTCHours();
const dayKey = (ms) => local(ms).toISOString().slice(0, 10);
const monthKey = (ms) => local(ms).toISOString().slice(0, 7);
const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDay = (ms) => { const d = local(ms); return `${DAYN[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const longDate = (ms) => { const d = local(ms); return `${d.getUTCDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const monthName = (key) => { const [y, m] = String(key).split('-').map(Number); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`; };
const first = (n) => String(n || '').split(/\s+/)[0] || 'there';
const cap = (t) => { t = String(t || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
const RULES = { strategyMin: 60, focusDays: [1, 2, 3], workStart: 9, workEnd: 17, noDeliveryDays: 3, answerHours: 4, hrFixHours: 24 };

// optional learned helper (team-learn.js plugs in a tone/rudeness model; rules stay first)
let learned = null;
function setLearned(m) { learned = m && typeof m.predict === 'function' ? m : null; }
function learnedSays(kind, text) { try { return learned ? learned.predict(kind, text) : null; } catch (_) { return null; } }

// ---------- what is holding work up ----------
const BLOCKERS = [
  { kind: 'payment', owner: 'hr', label: 'Payment or allowance not paid', re: /\b(?:haven'?t|have not|hasn'?t|has not|not been|didn'?t|did not|yet to|still not|never)\b[^.?!]{0,30}\b(?:paid|pay(?:ed)?|sen[dt] (?:the |my )?(?:money|allowance|stipend|data money|transport))\b|\b(?:salary|allowance|stipend|payment|data money|transport money)\b[^.?!]{0,25}\b(?:late|delayed|owed|not paid|unpaid|outstanding|has not come|hasn'?t come|not come)\b/i },
  { kind: 'data', owner: 'hr', label: 'No data or internet', re: /\b(?:no|out of|finished|exhausted|need|buy|subscribe|recharge|without)\b[^.?!]{0,15}\b(?:data|internet|wi-?fi|mb|gb|bundle)\b|\b(?:data|bundle)\b[^.?!]{0,10}\b(?:finished|exhausted|done|out|expired|has run out|ran out)\b|\bno (?:network|connection|signal)\b/i },
  { kind: 'device', owner: 'hr', label: 'Laptop or phone problem', re: /\b(?:laptop|computer|pc|system|phone|charger|hard ?drive|ssd|mouse|screen)\b[^.?!]{0,30}\b(?:broke|broken|spoil(?:t|ed)|bad|crash(?:ed|ing)?|not working|dead|stolen|faulty|died|keeps? (?:hanging|freezing)|hanging)\b/i },
  { kind: 'software', owner: 'hr', label: 'Software or access missing', re: /\b(?:software|app|premiere|premiere pro|capcut|after effects|davinci|photoshop|illustrator|figma|canva|editing (?:app|software|tool))\b[^.?!]{0,30}\b(?:crash(?:es|ed|ing)?|keeps? (?:hanging|freezing|closing|crashing)|won'?t (?:open|start|load)|not (?:opening|loading|responding))\b|\b(?:no access|can'?t access|cannot access|locked out|need (?:the )?(?:password|login|access)|don'?t have (?:the )?(?:password|login|access))\b|\b(?:subscription|licen[cs]e|adobe|premiere|after effects|canva pro|figma|capcut pro|stock (?:footage|music))\b[^.?!]{0,25}\b(?:expired|ended|needed|renew|not paid|unpaid|blocked)\b/i },
  { kind: 'power', owner: 'other', label: 'No electricity', re: /\b(?:no (?:light|power|electricity)|nepa|phcn|power (?:outage|cut|failure)|generator (?:is )?(?:bad|spoilt)|no fuel)\b/i },
  { kind: 'client', owner: 'client', label: 'Waiting for the client', re: /\b(?:waiting (?:for|on) (?:the )?(?:client|customer)|(?:client|customer) (?:has (?:still |yet )?not|hasn'?t (?:yet |still )?|still (?:has not|hasn'?t|has'?nt|not|never|didn'?t|did not)|didn'?t|did not|never|is (?:still )?yet to|has yet to) (?:sent|replied|responded|answered|approved|shared|provided|given|delivered|uploaded))\b/i },
  { kind: 'files', owner: 'admin', label: 'Files or details missing', re: /\b(?:no|missing|haven'?t (?:got|received)|didn'?t (?:get|receive)|need)\b[^.?!]{0,15}\b(?:files?|footage|assets|logo files?|brief|fonts?|brand kit|login details)\b(?![^.?!]{0,20}\bfrom (?:the )?client\b)/i },
  { kind: 'health', owner: 'self', label: 'Sick or emergency', re: /\b(?:i(?:'m| am) (?:so |really )?(?:sick|ill|unwell)(?! (?:of|and tired)\b)|in (?:the )?hospital|malaria|typhoid|fever|emergency|bereave\w*|funeral|lost (?:my|a) (?:mum|dad|mother|father|brother|sister|relative))\b/i }
];
const OWNER_NAME = { hr: 'HR', admin: 'the admin', client: 'the client', other: 'nobody (outside problem)', self: 'the worker (leave may be needed)' };
// only the part of a message that is about the hold-up (so a private complaint in the same message is never copied into a record HR can see)
function blockerSnippet(text, kind) {
  const b = BLOCKERS.find((x) => x.kind === kind); const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!b) return '';
  const bits = t.split(/(?<=[.?!;])\s+|,\s+|\s+(?:and|but|so|because|which means that|on top of that|plus)\s+/i).map((x) => x.trim()).filter(Boolean);
  const hit = bits.filter((x) => b.re.test(x) || packSays(kind, x));
  const out = hit.join('; ').slice(0, 240);
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : b.label + '.';
}
let TRmod = null; const TR = () => { if (TRmod === null) { try { TRmod = require('./team-train.js'); } catch (_) { TRmod = false; } } return TRmod || null; };
const packSays = (kind, t) => { const T = TR(); return !!(T && T.blocker(kind, T.applySyn(String(t || '').toLowerCase()))); };
function detectBlockers(text) {
  const t = String(text || ''); const out = [];
  BLOCKERS.forEach((b) => { if (b.re.test(t) || packSays(b.kind, t)) out.push({ kind: b.kind, owner: b.owner, label: b.label }); });
  // the meaning head (training pack) may add a hold-up said in new words, only when it is clearly sure
  const T = TR(); if (T && T.headSays) T.headSays('block', t).forEach((k) => { const b = BLOCKERS.find((x) => x.kind === k); if (b && !out.some((o) => o.kind === k)) out.push({ kind: b.kind, owner: b.owner, label: b.label, meaning: true }); });
  // "HR said they will pay for data" style mentions make HR the owner
  if (out.length && /\bhr\b|\bhuman resources?\b/i.test(t)) out.forEach((b) => { if (b.owner === 'admin' || b.owner === 'other') b.owner = b.kind === 'power' ? 'other' : 'hr'; });
  return out.filter((b, i, l) => l.findIndex((x) => x.kind === b.kind) === i);
}

// ---------- conduct (HR and everyone) ----------
const BLAME = /\b(?:your fault|because of you|you caused (?:this|the|that|all)|you are the reason|you'?re the reason|you made us (?:lose|miss)|you (?:always|never) deliver (?:late|on time)|you (?:are|r|'re) (?:always|never|so) (?:late|slow|lazy|careless|behind)|you (?:are|r|'re) (?:lazy|slow|useless|careless|unserious|not serious)|you (?:always|never) (?:deliver|do|finish|listen)|you (?:failed|didn'?t do (?:anything|your job))|blame (?:you|him|her|them)|it'?s on you|you (?:are|'re|r) (?:always )?the one (?:delaying|holding|slowing|messing) (?:us|everything|the team|this)|(?:this|the) (?:mess|delay|problem|issue) is (?:all )?(?:your|ur) (?:fault|doing))\b/i;
const OVERRIDE = /\b(?:do it (?:my way|the way i (?:said|want))|i (?:have )?decided (?:that )?(?:the )?(?:design|edit|video|colou?rs?|fonts?|style|layout|music|cut)|change it to what i (?:want|said)|i don'?t care what you think|just do (?:as|what) i (?:say|said)|i(?:'m| am) in charge of (?:the )?(?:design|edit|video)|send it the way i want|don'?t send it until i (?:approve|say)|you can'?t send (?:it|this) without me|don'?t (?:argue|question me)\b[^.?!]{0,30}\b(?:just )?(?:change|do|send|redo|use) it|no arguments?|i (?:am|'m) the (?:boss|hr|one in charge) here)\b/i;
const RUDE = /\b(?:stupid|idiot\w*|useless|nonsense|rubbish|foolish|fool|fools|shut up|close your (?:mouth|big mouth)|keep quiet|nobody asked you|are you (?:deaf|blind|stupid|dumb|daft)|what is wrong with you|imbecile|moron|bastard|ewu|werey|oloriburuku|are you (?:mad|crazy|okay)\b(?! with)|dumb|incompetent|mumu|olodo|ode|goat|shameless|nincompoop|get lost|clown|shut (?:your|ur) (?:mouth|trap|face)|(?:this is|it is|it's|what|such|pure|total) (?:a )?(?:trash|garbage|crap)\b|are you a (?:learner|beginner|child|baby|small boy|small girl)|use your (?:head|brain)|brainless|senseless|nonsensical|dullard|idiotic|silly (?:girl|boy|man|woman|person)|you (?:are|'re|r) (?:a )?(?:joke|disgrace))\b/i;
const STATUSQ = /\b(?:what (?:have|did) (?:you|u|each of you|everyone|y'?all) (?:done|do|achieved|accomplish\w*|work(?:ed)? on)|what you'?ve (?:done|achieved)|give (?:me |us )?(?:an? |your )?(?:update|report|progress)|status update|progress report|where are you (?:on|with)|how far (?:with|on)|update (?:me|us) on|what are you (?:working on|doing)|walk (?:me|us) through what you did|account for your (?:time|week|day)|what did you do (?:this|last) week|tell me what (?:you|u|each of you|everyone) (?:did|have done|has done|worked on|achieved)|(?:tell|show) me (?:everything )?(?:you|u) (?:did|have done) (?:today|yesterday|this week)|what (?:you|u) did (?:today|yesterday|this week)|(?:send|give|show|share) (?:me|us) (?:your|ur|all your|everyone'?s) (?:progress|updates?|work|report|status)|(?:everyone|everybody|all of you)[, ]+(?:send|give|share|post) (?:me |us )?(?:your|ur) (?:progress|updates?|reports?|status))\b/i;
const STRATEGY = /\b(?:strateg\w*|plan(?:ning)?|roadmap|goals?|quarter|next month|campaign|priorit\w*|approach|launch|process|workflow|improv\w*|new service|pricing|target|kpi|growth|vision|idea)\b/i;
const ACTION = /\b(?:i(?:'ll| will)|we(?:'ll| will)|let'?s|need to|should|going to|will send|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|end of (?:day|week)))\b/i;
const ACTION3 = /\b(?:[Hh]e|[Ss]he|[Tt]hey|[A-Z][a-z]+) (?:will|'ll|is going to|are going to|should|must|has to|have to) (?:send|share|deliver|finish|fix|upload|call|draft|prepare|review|update|check|post|edit|design|book|follow up|submit|get|create|redo|handle)\b/; // "Tunde will share the raw footage tomorrow"
const DECISION = /\b(?:we (?:agreed|decided)|agreed|decided|let'?s go with|final(?:ly)? (?:decision|choice)|approved|go ahead with)\b/i;
const STOP = new Set('the a an and or but if so to of in on at for with from by is are was were be been it this that these those i you we they he she me my our your their them us do did does done have has had will would can could should not no yes ok okay just like get got go going make made also then than there here what when where why how who which about into out up down over very really all any some more most one two three thing things lets let us im youre its dont cant wont um uh yeah hmm right well know think want need see say said time today week'.split(' '));

function lineFlags(l) {
  if (l && l.text) l = Object.assign({}, l, { text: require('./text-fix.js').fix(l.text) });
  const t = String(l.text || ''); const f = [];
  if (BLAME.test(t)) f.push('blame');
  if (OVERRIDE.test(t)) f.push('override');
  let rude = RUDE.test(t);
  if (!rude) { const p = learnedSays('rude', t); if (p && p.label === 'rude' && p.p >= 0.92 && t.split(/\s+/).length >= 4) rude = true; }
  if (rude) f.push('rude');
  if (STATUSQ.test(t)) f.push('status');
  return f;
}

// lines: [{ who, name, role ('hr'|'worker'|'admin'), text, at }]; ctx.blockers: open blockers [{ workerId, owner, kind, at }]
function analyzeConduct(lines, ctx) {
  ctx = ctx || {}; const flags = []; const found = [];
  (lines || []).forEach((l) => {
    const at = Date.parse(l.at) || Date.now();
    const fl = lineFlags(l);
    if (l.role !== 'admin') {
      if (fl.includes('rude')) flags.push({ rule: 'rude', who: l.who, name: l.name, role: l.role, text: l.text, at: l.at, severity: 2 });
      if (fl.includes('override') && l.role === 'hr') flags.push({ rule: 'override', who: l.who, name: l.name, role: l.role, text: l.text, at: l.at, severity: 2 });
      if (fl.includes('blame')) {
        // blaming someone who is held up by something the blamer owns is the worst case
        const held = (ctx.blockers || []).filter((b) => b.workerId !== l.who && (b.owner === l.role || (b.owner === 'hr' && l.role === 'hr')) && Date.parse(b.at) <= at && (!b.closedAt || Date.parse(b.closedAt) >= at));
        flags.push({ rule: held.length ? 'blame-while-blocked' : 'blame', who: l.who, name: l.name, role: l.role, text: l.text, at: l.at, severity: held.length ? 3 : 1, blocker: held[0] ? { kind: held[0].kind, workerName: held[0].workerName || '' } : null });
      }
    }
    if (l.role !== 'admin' && l.role !== 'hr') detectBlockers(l.text).forEach((b) => found.push({ ...b, who: l.who, name: l.name, text: l.text, at: l.at }));
  });
  return { flags, blockers: found };
}

// ---------- meetings ----------
function keywords(lines, n) {
  const c = new Map();
  lines.forEach((l) => String(l.text || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).forEach((w) => { w = w.replace(/'s$/, '').replace(/'/g, ''); if (w.length < 4 || STOP.has(w) || /^\d+$/.test(w)) return; c.set(w, (c.get(w) || 0) + 1); }));
  return [...c.entries()].filter((e) => e[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, n || 6).map((e) => e[0]);
}
function meetingSummary(lines) {
  const sen = []; (lines || []).forEach((l) => A.sentencesOf(l.text).forEach((s) => sen.push({ name: l.name, text: s })));
  const pick = (re, max) => sen.filter((s) => re.test(s.text)).slice(0, max).map((s) => `${first(s.name)}: ${cap(s.text)}`);
  const speakers = {}; (lines || []).forEach((l) => { speakers[l.name] = (speakers[l.name] || 0) + String(l.text || '').split(/\s+/).length; });
  const total = Object.values(speakers).reduce((a, b) => a + b, 0) || 1;
  return { topics: keywords(lines, 6), decisions: pick(DECISION, 6), actions: pick({ test: (x) => ACTION.test(x) || ACTION3.test(x) }, 8), questions: sen.filter((s) => /\?\s*$/.test(s.text)).slice(0, 6).map((s) => `${first(s.name)}: ${cap(s.text)}`),
    talk: Object.entries(speakers).sort((a, b) => b[1] - a[1]).map(([name, w]) => ({ name, share: Math.round((w / total) * 100) })), words: total };
}
// m: { organizerRole, organizerName, type, startedAt, endedAt, lines, urgentOk }; weekMin: strategy minutes this week before this meeting
function analyzeMeeting(m, ctx) {
  ctx = ctx || {}; const start = Date.parse(m.startedAt) || Date.now(); const end = Date.parse(m.endedAt) || start;
  const minutes = Math.max(0, Math.round((end - start) / 60000));
  const lines = m.lines || []; const sum = meetingSummary(lines);
  const flaggedText = lines.filter((l) => lineFlags(l).some((f) => f !== 'status')).map((l) => l.text);
  sum.decisions = sum.decisions.filter((d) => !flaggedText.some((t) => t.includes(d.split(': ').slice(1).join(': ').slice(0, 30))));
  const hrLines = lines.filter((l) => l.role === 'hr' || (m.organizerRole === 'hr' && l.who === m.organizerId));
  const statusQs = []; lines.filter((l) => l.role !== 'admin').forEach((l) => A.sentencesOf(l.text).forEach((sn) => { if (STATUSQ.test(sn)) statusQs.push({ ...l, text: sn }); }));
  const stratHits = lines.filter((l) => STRATEGY.test(l.text)).length;
  const kind = statusQs.length >= 2 || (statusQs.length >= 1 && stratHits < 2) ? 'status-check' : (m.type === 'strategy' || stratHits >= 3 ? 'strategy' : (m.type || 'other'));
  const flags = []; const conduct = analyzeConduct(lines, ctx);
  const byStaff = m.organizerRole !== 'admin';
  const d = dow(start); const h = hourOf(start);
  if (byStaff && m.type !== 'one2one' && m.type !== 'work') {
    if (kind === 'status-check') flags.push({ rule: 'status-meeting', severity: RULES.focusDays.includes(d) ? 3 : 2, text: `A "what have you done" meeting${RULES.focusDays.includes(d) ? ' on a focus day (' + DAYN[d] + ')' : ''}. ${statusQs.length} status question${statusQs.length === 1 ? ' was' : 's were'} asked, e.g. "${cap(statusQs[0] ? statusQs[0].text : '').slice(0, 140)}". Progress is already in the app.` });
    if (RULES.focusDays.includes(d) && h >= RULES.workStart && h < RULES.workEnd && !m.urgentOk && minutes >= 5 && kind !== 'status-check') flags.push({ rule: 'focus-day', severity: 1, text: `A team meeting during working hours on ${DAYN[d]}, a focus day, without the admin approving it as urgent.` });
    const weekMin = (ctx.weekMin || 0) + (kind === 'strategy' ? minutes : 0);
    if (kind === 'strategy' && weekMin > RULES.strategyMin) flags.push({ rule: 'strategy-over', severity: 1, text: `Strategy meetings this week now total ${weekMin} minutes. The limit is ${RULES.strategyMin} minutes a week.` });
  }
  conduct.flags.forEach((f) => flags.push({ rule: f.rule, severity: f.severity, who: f.who, name: f.name, text: `${first(f.name)} said: "${String(f.text).slice(0, 180)}"`, quote: f.text, at: f.at }));
  return { minutes, kind, statusQs: statusQs.length, summary: sum, flags, blockers: conduct.blockers, day: DAYN[d] };
}

// ---------- warning ladder ----------
const RULE_NAME = { 'status-meeting': 'Calling a "what have you done" meeting', 'focus-day': 'A meeting on a focus day (Monday to Wednesday)', 'strategy-over': 'Strategy meetings over 1 hour a week',
  rude: 'Rude language to a teammate', override: 'Overruling an expert\'s work', blame: 'Blaming a teammate in public', 'blame-while-blocked': 'Blaming a worker for a delay that you were holding up',
  'hr-holdup': 'Not clearing a blocker you are responsible for', 'unanswered': 'Leaving a teammate\'s question unanswered' };
function ladder(prevCount) { return prevCount <= 0 ? 'warning' : 'penalty'; }
function penaltyOf(prevCount) { return Math.min(30, 10 * Math.max(1, prevCount)); } // % off this month's bonus: 10, 20, then 30

// ---------- the 3-day rule ----------
// working days before `now` (not counting today), newest first
function workDaysBefore(now, n, workDays) {
  const wd = workDays || [1, 2, 3, 4, 5]; const out = []; let t = Date.parse(dayKey(now) + 'T00:00:00Z') - TZ_MIN * 60000;
  for (let i = 0; i < 30 && out.length < n; i++) { t -= DAY; if (wd.includes(dow(t + 12 * H))) out.push({ start: t, end: t + DAY, key: dayKey(t + 12 * H) }); }
  return out;
}
// ctx: { worker, rows (plan rows that this worker does), deliveries [ms], blockers [{at, closedAt, owner, kind, label}], leaves [{from ms, to ms}],
//        questions [{at, answeredAt, text}], joinedAt ms, now, workDays }
function noDelivery(ctx) {
  const now = ctx.now || Date.now(); const n = ctx.days || RULES.noDeliveryDays;
  const days = workDaysBefore(now, n, ctx.workDays);
  const res = { trigger: false, days: days.map((d) => d.key).reverse(), reasons: [], evidence: [], items: [] };
  if (days.length < n) return res;
  const from = days[days.length - 1].start; const to = days[0].end;
  if (ctx.joinedAt && ctx.joinedAt > from) { res.reasons.push('joined less than 3 working days ago'); return res; }
  const delivered = (ctx.deliveries || []).filter((t) => t >= from && t < to);
  if (delivered.length) { res.reasons.push('sent work in that time'); return res; }
  const onLeave = (ctx.leaves || []).some((l) => l.from < to && l.to > from);
  if (onLeave) { res.reasons.push('was on leave'); return res; }
  const blocked = (ctx.blockers || []).filter((b) => (Date.parse(b.at) || 0) < to && (!b.closedAt || Date.parse(b.closedAt) > from) && b.owner !== 'self');
  if (blocked.length) { res.reasons.push(`was held up: ${blocked.map((b) => b.label || b.kind).join(', ')}`); return res; }
  const sick = (ctx.blockers || []).filter((b) => b.owner === 'self' && (Date.parse(b.at) || 0) < to && (!b.closedAt || Date.parse(b.closedAt) > from));
  if (sick.length) { res.reasons.push('reported being sick or an emergency (needs leave, not a letter)'); return res; }
  const unanswered = (ctx.questions || []).filter((q) => { const at = Date.parse(q.at); const ans = q.answeredAt ? Date.parse(q.answeredAt) : null; return at < to && at > from - 2 * DAY && (!ans || ans - at > RULES.answerHours * H); });
  if (unanswered.length) { res.reasons.push(`asked questions that were not answered fast: "${String(unanswered[0].text).slice(0, 90)}"`); return res; }
  // there must have been work they could do on every one of those days
  const ready = (ctx.rows || []).filter((r) => r.briefReady && r.startAt && (ctx.ignoreStart || r.startAt < days[days.length - 1].end) && (!r.submitAt || r.submitAt > to || ctx.ignoreStart) && !r.delivered);
  if (!ready.length) { res.reasons.push('had no work with a complete brief'); return res; }
  res.trigger = true; res.items = ready.slice(0, 8).map((r) => ({ title: r.title, client: r.client, dueAt: r.dueAt, late: r.dueAt && r.dueAt < now }));
  const last = (ctx.deliveries || []).filter((t) => t < from).sort((a, b) => b - a)[0];
  res.evidence = [
    `No work was sent for review or to a client on ${days.slice().reverse().map((d) => niceDay(d.start + 12 * H)).join(', ')} (${n} working days in a row).`,
    `${ready.length} piece${ready.length === 1 ? '' : 's'} had a complete brief and ${ready.length === 1 ? 'was' : 'were'} waiting: ${res.items.slice(0, 5).map((i) => i.title + (i.client ? ' for ' + i.client : '') + (i.dueAt ? ` (due ${niceDay(i.dueAt)})` : '')).join('; ')}.`,
    'No blocker was reported or found in chats or meetings (no data, tools, payment, files or client delays).',
    'No unanswered questions from them in that time. Not on leave or sick.',
    last ? `Last work sent: ${niceDay(last)}.` : 'No work has been sent yet.'
  ];
  return res;
}

// ---------- monthly skill review ----------
// stats: { [skill]: score object from A.scoreWorker for last month }; overall: score; tone: { upset, total } of client messages routed to them
function monthlyReview(w, stats, overall, tone, history) {
  const out = { focus: null, remove: null, terminate: null, notes: [] };
  const work = (w.skills || []).filter((k) => k !== 'hr');
  const scored = work.map((k) => ({ skill: k, s: stats[k] })).filter((x) => x.s && x.s.score != null && (x.s.done + (x.s.overdue || 0)) >= 2);
  if (scored.length >= 2) {
    scored.sort((a, b) => a.s.score - b.s.score);
    const weak = scored[0]; const strong = scored[scored.length - 1];
    if (strong.s.score - weak.s.score >= 15) out.focus = { skill: strong.skill, weak: weak.skill, text: `Focus on ${A.skillName(strong.skill)} this month (score ${strong.s.score}). ${A.skillName(weak.skill)} is behind (score ${weak.s.score}).` };
    if (weak.s.score < 55 && work.length >= 2) out.remove = { skill: weak.skill, score: weak.s.score, text: `${A.skillName(weak.skill)} scored ${weak.s.score} last month (${weak.s.late} late of ${weak.s.done + (weak.s.overdue || 0)}). Pause it for one month so ${first(w.name)} can focus on ${A.skillName(strong.skill)}.` };
  }
  const upsetShare = tone && tone.total >= 3 ? tone.upset / tone.total : 0;
  const lagging = overall && overall.score != null && overall.score < 50;
  const laggedBefore = (history || []).slice(-1).some((h) => h.lagging);
  out.lagging = !!lagging;
  if (lagging && laggedBefore && upsetShare >= 0.3) out.terminate = { score: overall.score, upsetShare: Math.round(upsetShare * 100), text: `Still far behind after a month of focus (score ${overall.score}, below 50 two months in a row), and ${Math.round(upsetShare * 100)}% of client messages about their work were unhappy.` };
  else if (lagging) out.notes.push(`Score ${overall.score} is low. Next month decides: if it stays below 50 and clients are unhappy, a letter will be drafted.`);
  return out;
}

// ---------- pay ----------
function bonusPct(score) { if (score == null || score < 60) return 0; return Math.min(60, Math.max(10, Math.round((10 + ((score - 60) / 40) * 50) / 5) * 5)); }
function raisePct(score) { if (score == null || score < 80) return 0; return score >= 92 ? 5 : score >= 86 ? 4 : 3; }
function money(n, cur) { const sym = { NGN: '₦', USD: '$', GBP: '£', EUR: '€' }[cur || 'NGN'] || ''; return sym + Math.round(n || 0).toLocaleString('en-US'); }
// months: [{ month, score }] for the year
function dubaiRace(workers, year) {
  return workers.map((w) => { const m = (w.monthScores || []).filter((x) => String(x.month).startsWith(String(year)) && x.score != null);
    return { id: w.id, name: w.name, avatar: w.avatar || '', months: m.length, avg: m.length ? Math.round(m.reduce((a, b) => a + b.score, 0) / m.length) : null }; })
    .filter((x) => x.avg != null).sort((a, b) => b.avg - a.avg || b.months - a.months).map((x, i) => ({ ...x, rank: i + 1, eligible: x.months >= 3 }));
}

// ---------- letters ----------
const CO = 'First Digitals';
function letterHead(w, now) { return `${longDate(now || Date.now())}\n\nDear ${w.name},\n\n`; }
function terminationLetter(w, reason, evidence, now) {
  return letterHead(w, now) + `Re: End of your work with ${CO}\n\nAfter reviewing your work records, we have decided to end your engagement with ${CO}, effective today.\n\nReason: ${reason}\n\nWhat the records show:\n${(evidence || []).map((e) => '• ' + e).join('\n')}\n\nThis was checked against our Employee Policy ("Warnings and letting someone go"). Before deciding, we confirmed that nothing was holding you back: no unanswered questions, no missing tools, data, payment or files, and no leave.\n\nYour access to the ${CO} team app is closed from today. Please return or delete any client files you hold. Any payment owed to you for finished work will be settled as agreed.\n\nIf you believe something in this report is wrong, reply to this email with the facts within 7 days and the admin will look at it again.\n\nWe thank you for the work you did with us and wish you well.\n\nYours sincerely,\nThe Admin\n${CO}`;
}
function warningLetter(w, rule, details, level, penalty, now) {
  const name = RULE_NAME[rule] || rule;
  const body = level === 'penalty'
    ? `This is a penalty notice. You were warned before about this, and it has happened again.\n\nWhat happened: ${name}.\n${details}\n\nPenalty: ${penalty}% will be taken off your bonus for this month. If it happens again, the penalty goes up.`
    : `This is a formal warning. It is the first time, so there is no penalty.\n\nWhat happened: ${name}.\n${details}\n\nIf this happens again, it will lead to a penalty taken off your monthly bonus.`;
  return letterHead(w, now) + `Re: ${level === 'penalty' ? 'Penalty notice' : 'Warning'}\n\n${body}\n\nPlease read the Employee Policy in your app (Profile → Employee policy). If you think this is unfair, message the admin with the facts.\n\nThe Admin\n${CO}`;
}
function skillPauseNote(w, skill, keep, until) { return `Hi ${first(w.name)}, from today ${A.skillName(skill)} is paused for one month so you can focus on ${A.skillName(keep)}. Do well this month and it comes back on ${niceDay(until)}. Your current ${A.skillName(skill)} pieces have been given to a teammate.`; }
function bonusNote(w, pct, amount, month, cur) { return `Well done, ${first(w.name)}! Your bonus for ${monthName(month)} is ${pct}% of your salary: ${money(amount, cur)}.`; }
function raiseNote(w, pct, salary, cur) { return `Great news, ${first(w.name)}! Your salary goes up by ${pct}% to ${money(salary, cur)} a month, for your performance last month.`; }
function dubaiNote(w, rank, year) { return `${first(w.name)}, you finished #${rank} for ${year}! You have won the trip to Dubai, and you can bring one person with you. The admin will be in touch with the details.`; }
function celebrateText(title, rank, of) { return { title: `${title} is with the client!`, line: rank ? `You are #${rank} of ${of} this month.` : 'Great work. Keep it up.' }; }
function farewellText(w, reason) { return { title: `Goodbye, ${first(w.name)}`, line: reason || 'Your access to the team app has been closed.' }; }

// ---------- reading lab: shows how a long message is understood ----------
function readMessage(text) {
  const sentences = A.sentencesOf(text);
  const kept = A.stripPleasantries(text);
  const parts = A.sentencesOf(kept).map((s) => { const p = A.phraseOf(s); return { text: s, kind: p.kind, says: p.text, skills: (A.skillHits(s) || []).map((h) => A.skillName(h.skill)) }; });
  return { sentences, dropped: sentences.filter((s) => !A.stripPleasantries(s)), parts, blockers: detectBlockers(text), conduct: lineFlags({ text }), learned: learned ? { tone: learnedSays('tone', text), rude: learnedSays('rude', text) } : null };
}

module.exports = { blockerSnippet, RULES, RULE_NAME, BLOCKERS, OWNER_NAME, detectBlockers, lineFlags, analyzeConduct, meetingSummary, analyzeMeeting, ladder, penaltyOf, workDaysBefore, noDelivery,
  monthlyReview, bonusPct, raisePct, money, dubaiRace, terminationLetter, warningLetter, skillPauseNote, bonusNote, raiseNote, dubaiNote, celebrateText, farewellText,
  readMessage, setLearned, learnedSays, dayKey, monthKey, monthName, niceDay, dow, hourOf, DAY, H, TZ_MIN };
