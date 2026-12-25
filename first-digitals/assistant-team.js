'use strict';
// The admin Assistant's team side (free, built in). Runs before the client brain.
//  • "I'm busy / in a meeting till 4"       -> auto-reply for workers who message the admin
//  • "tell the HR to work on this"           -> ready messages to staff (cards with Send); "this" = what we just talked about
//  • "what is going on", "who is doing well", "how is HR doing", "any blockers", "how is Tunde doing" -> answers from the team records
// Long messages are split into parts ("I'm busy, tell HR to handle this, what is going on") and each part is handled.
const Talk = require('./team-ai-talk.js');
const Errand = require('./team-errand.js');

const first = (n) => String(n || '').split(/\s+/)[0];
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const ago = (h) => (h < 1 ? 'under an hour' : h < 24 ? plural(Math.round(h), 'hour') : plural(Math.round(h / 24), 'day'));
const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

const RX = {
  overview: /\b(what('?s| is| are)? (going on|happening|up|new|the (situation|update|gist|latest))|whats? (going on|happening|up)|any (update|updates|news|gist)|update me|brief me|catch me up|fill me in|status report|where are we|how (is|are) (things|everything|the team|we|work|business) (doing|going)?|what did i miss|what have i missed|give me (an? )?(update|summary|rundown|overview)|team (update|summary|report|overview|status))\b/,
  best: /\b(who('?s| is| are)? (doing (well|best|great|good|amazing|excellent)|the best|top|winning|leading|the star|performing (well|best))|best (worker|performer|employee|staff|person)|top (worker|performer|employee|staff|people|3|three|5|five)|star (worker|employee)|employee of the (month|week)|who (deserves|should get|qualifies for) (a )?(bonus|raise|reward|promotion)|most productive|who is winning)\b/,
  worst: /\b(who('?s| is| are)? (behind|struggling|falling behind|lagging|slacking|failing|not (doing well|performing|delivering)|underperforming|the worst|doing badly|doing poorly|lowest)|worst (worker|performer)|lowest score|who (is|are) (late|always late)|late (work|pieces|tasks|items)|overdue|who (should|might|may) (be )?(sacked|fired|let go|terminated|warned)|who is (faltering|failing))\b/,
  hr: /\b(how (is|are) (the )?(hr|hrs|human resources)( people| team)?( doing| performing)?|hr (performance|report|update|people)|which hr|are the hrs? doing|is (the )?hr doing|compare (the )?hrs?|hr (doing well|doing badly|failing|slow))\b/,
  blockers: /\b(block(er|ers|ed|ing|age)|held up|holding (up|back)|stuck|what is stopping|what('?s| is) in the way|problems? (on|in) the team|issues? (on|in) the team)\b/,
  cases: /\b((letters?|drafts?|cases?) (to|for me to|waiting for me to|i need to|i should) (approve|sign|check|review)|any (letters?|hr drafts?|drafts?)( waiting| pending)?|warnings?|penalt(y|ies)|terminat(e|ion|ions)|sack(ing)?( letter)?|fire|firing|dismiss(al)?|hr (cases|drafts|letters)|cases? (waiting|to approve|pending)|drafts? (waiting|to approve)|what needs my (approval|sign[- ]?off) (on|in|from) (the )?team|team approvals?)\b/,
  busy: /\b(who('?s| is| are)? (busy|away|on leave|off( today)?|offline|in a (call|meeting)|available|free|online))\b/,
  calls: /\b((team|live|private|work|video) (calls?|meetings?)|(anyone|anybody|who('?s| is)?|people) (in|on) (a |the )?(call|video call|meeting)|calls? (going on|right now|now|live)|any (calls?|meetings?) (going on|now|live|today)|meetings? (today|going on|happening))\b/,
  msgs: /\b(team messages?|messages? from (the )?(team|staff|workers|hr)|who (messaged|texted|dm'?d|wrote to) me|private (messages?|chats?)|unread (team|staff) messages?)\b/,
};
const TEAMISH = /\b(team|staff|workers?|employees?|hrs?|human resources|designers?|editors?|interns?|blockers?|warnings?|penalt(y|ies)|terminat\w*|sack\w*|bonus|raise|payroll|leave|score|leaderboard)\b/;

function splitParts(text) {
  const t = String(text || '').trim(); if (!t) return [];
  return t.split(/(?:[.;!?]+\s+|,\s*(?=(?:and |then |also |so |pls |please |abeg )?(?:tell|ask|remind|let|get|have|make|message|ping|what|whats|what's|how|who|show|give|i am|i'm|im|i will|i'll|any|is|are|catch|update|brief|fill)\b)|\s+(?:and then|then|and also)\s+(?=(?:tell|ask|remind|let|get|have|make|message|ping|what|how|who|show|give)\b)|(?<=\b(?:busy|swamped|tied up|occupied|in a meeting|on a call|driving|travelling|traveling|out)(?:\s+(?:right now|now|today|at the moment|this morning|this afternoon|o))?)\s+(?=(?:pls |please |abeg |so )?(?:tell|ask|remind|let|get|have|message|ping|what|whats|how|who|show|give|update|brief)\b)|\s+and\s+(?=(?:give|tell|show|update|brief) me\b|(?:what|whats|what's|how) (?:is|are|has|have)\b))/i).map((x) => x.trim()).filter(Boolean);
}

// ---------- answers ----------
function summary(W, opt) {
  opt = opt || {}; const L = [];
  const act = W.workers.filter((w) => w.active); const busy = act.filter((w) => w.busy); const away = act.filter((w) => w.away);
  L.push(`Team: ${plural(act.length, 'person', 'people')}${busy.length ? `, ${busy.length} busy` : ''}${away.length ? `, ${away.length} on leave` : ''}${W.liveCalls ? `, ${plural(W.liveCalls, 'call')} live now` : ''}.`);
  const late = act.filter((w) => w.late > 0).sort((a, b) => b.late - a.late);
  if (late.length) L.push(`• Late: ${plural(late.reduce((n, w) => n + w.late, 0), 'piece')} (${late.slice(0, 4).map((w) => `${first(w.name)} ${w.late}`).join(', ')}${late.length > 4 ? '…' : ''}).`);
  else L.push('• Nothing is late.');
  const ob = W.blockers; if (ob.length) { const old = ob.slice().sort((a, b) => b.hoursOpen - a.hoursOpen)[0]; L.push(`• Blockers: ${ob.length} open${ob.filter((b) => b.owner === 'hr').length ? ` (${ob.filter((b) => b.owner === 'hr').length} for HR, ${ob.filter((b) => b.owner === 'admin').length} for you)` : ''}. Oldest: ${first(old.workerName)}, ${old.label.toLowerCase()} (${ago(old.hoursOpen)}).`); }
  const wait = []; if (W.drafts.length) wait.push(plural(W.drafts.length, 'HR draft')); if (W.dmWaiting) wait.push(plural(W.dmWaiting, 'private message')); if (W.reviewsOpen) wait.push(plural(W.reviewsOpen, 'review'));
  if (wait.length) L.push(`• Waiting for you: ${wait.join(', ')}.`);
  const ranked = act.filter((w) => w.score != null).sort((a, b) => b.score - a.score);
  if (ranked.length) { L.push(`• Doing well: ${ranked.slice(0, 2).map((w) => `${first(w.name)} (${w.score})`).join(', ')}.`); const low = ranked.slice(-1)[0]; if (low && low.score < 60) L.push(`• Needs attention: ${first(low.name)} (score ${low.score}${low.late ? `, ${low.late} late` : ''}).`); }
  if (W.hr.length) L.push('• HR: ' + W.hr.map((h) => `${first(h.name)} cleared ${h.fixed7} blocker${h.fixed7 === 1 ? '' : 's'} this week${h.flagged ? `, ${plural(h.flagged, 'flagged meeting')}` : ''}`).join('; ') + '.');
  return L.join('\n');
}
function bestAns(W) {
  const r = W.workers.filter((w) => w.active && w.score != null).sort((a, b) => b.score - a.score || b.done - a.done);
  if (!r.length) return 'There is not enough finished work yet to rank anyone.';
  return `Doing best this month:\n` + r.slice(0, 3).map((w, i) => `${i + 1}. ${w.name}: score ${w.score}, ${plural(w.done, 'piece')} done, ${w.onTime}/${w.done} on time${w.late ? `, ${w.late} late` : ''}.`).join('\n') + `\n\n${first(r[0].name)} is leading. A bonus or raise draft comes up in HR at the monthly review, and you approve it.`;
}
function worstAns(W) {
  const r = W.workers.filter((w) => w.active && (w.score != null || w.late)).sort((a, b) => (a.score == null ? 999 : a.score) - (b.score == null ? 999 : b.score) || b.late - a.late);
  const bad = r.filter((w) => (w.score != null && w.score < 70) || w.late >= 2);
  if (!bad.length) return 'Nobody is falling behind right now. Everyone with work is above 70 and nobody has more than one late piece.';
  return 'Falling behind:\n' + bad.slice(0, 4).map((w) => `• ${w.name}: score ${w.score == null ? 'n/a' : w.score}, ${plural(w.late, 'late piece')}${w.blocked ? ` (but held up: ${w.blocked})` : ''}${w.cases ? `, ${plural(w.cases, 'HR case')} this month` : ''}.`).join('\n') +
    (bad.some((w) => w.blocked) ? '\n\nSomeone who is held up is not marked down for the wait. Clear the blocker first.' : '') + '\n\nWarnings and penalties are drafted with evidence in HR. Nothing goes out until you approve it.';
}
function hrAns(W) {
  if (!W.hr.length) return 'There is no HR person on the team yet. Add one in Team (tick "HR" on their profile).';
  const rows = W.hr.map((h) => ({ ...h, rate: h.fixed7 - h.waiting * 0.5 - h.flagged }));
  const lines = rows.map((h) => `• ${h.name}: cleared ${plural(h.fixed7, 'blocker')} in 7 days${h.avgFixH != null ? ` (about ${ago(h.avgFixH)} each)` : ''}; ${plural(h.meetings, 'meeting')}${h.flagged ? `, ${h.flagged} flagged` : ''}${h.cases ? `; ${plural(h.cases, 'conduct case')} against them` : ''}.`);
  const sorted = rows.slice().sort((a, b) => b.rate - a.rate);
  let verdict = '';
  if (rows.length > 1 && sorted[0].rate - sorted[sorted.length - 1].rate >= 2) verdict = `\n\n${first(sorted[0].name)} is doing better. ${first(sorted[sorted.length - 1].name)} ${sorted[sorted.length - 1].flagged ? 'has flagged meetings and ' : ''}is slower to clear blockers.`;
  const hrOpen = W.blockers.filter((b) => b.owner === 'hr');
  return `HR this week:\n${lines.join('\n')}${hrOpen.length ? `\n• Waiting on HR now: ${plural(hrOpen.length, 'blocker')}, oldest ${ago(Math.max(...hrOpen.map((b) => b.hoursOpen)))}.` : ''}${verdict}`;
}
function blockersAns(W) {
  if (!W.blockers.length) return 'No open blockers. Nobody is held up right now.';
  const bs = W.blockers.slice().sort((a, b) => b.hoursOpen - a.hoursOpen);
  return `${plural(bs.length, 'open blocker')}:\n` + bs.slice(0, 8).map((b) => `• ${first(b.workerName)}: ${b.label.toLowerCase()} (for ${b.owner === 'hr' ? 'HR' : b.owner === 'admin' ? 'you' : b.owner === 'client' ? 'the client' : b.owner}, ${ago(b.hoursOpen)})${b.text ? `: "${String(b.text).slice(0, 90)}"` : ''}`).join('\n') + (bs.length > 8 ? `\n…and ${bs.length - 8} more in HR.` : '') + '\n\nThe clock is paused for anyone held up. Say "tell the HR to clear these" and I\'ll write it.';
}
function casesAns(W) {
  if (!W.drafts.length) return 'No HR drafts are waiting for you.';
  return `${plural(W.drafts.length, 'HR draft')} waiting for your approval:\n` + W.drafts.slice(0, 8).map((c) => `• ${c.kind === 'termination' ? 'Termination' : c.kind.charAt(0).toUpperCase() + c.kind.slice(1)}: ${c.workerName}${c.title ? ` (${c.title})` : ''}${c.evidence ? `, ${plural(c.evidence, 'piece')} of evidence` : ''}.`).join('\n') + '\n\nOpen Team, then HR, to read the evidence and approve or dismiss. Nothing is sent until you approve.';
}
function busyAns(W) {
  const b = W.workers.filter((w) => w.active && (w.busy || w.away));
  if (!b.length) return 'Everyone is available. Nobody has set busy or leave.';
  return b.map((w) => `• ${w.name}: ${w.away ? 'on leave' : `${w.busy.label} until ${w.busy.text}`}`).join('\n');
}
function callsAns(W) { return W.calls.length ? 'Live now:\n' + W.calls.map((c) => `• ${c.title}${c.private ? ' (private work call)' : ''}, ${plural(c.people, 'person', 'people')} in`).join('\n') + '\n\nYou can join any of them from Team.' : 'No team calls are live right now.'; }
function msgsAns(W) { return W.dmWaiting ? `${plural(W.dmWaiting, 'person', 'people')} on the team ${W.dmWaiting === 1 ? 'is' : 'are'} waiting on you in private chats: ${W.dmWho.slice(0, 5).join(', ')}. Open Team, then Chats.` : 'Nobody on the team is waiting on you in private chats.'; }
function workerAns(w, W) {
  const L = [`${w.name} (${(w.roles || []).join(', ') || 'no skill yet'}):`];
  L.push(`• Score: ${w.score == null ? 'not enough finished work yet' : w.score}${w.done ? `, ${plural(w.done, 'piece')} done, ${w.onTime} on time` : ''}.`);
  L.push(`• Now: ${plural(w.open, 'open piece')}${w.late ? `, ${w.late} late` : ''}${w.busy ? `; ${w.busy.label} until ${w.busy.text}` : ''}${w.away ? '; on leave' : ''}.`);
  if (w.blocked) L.push(`• Held up: ${w.blocked}.`);
  if (w.cases) L.push(`• HR: ${plural(w.cases, 'case')} this month.`);
  if (w.hr) { const h = W.hr.find((x) => x.id === w.id); if (h) L.push(`• As HR: cleared ${plural(h.fixed7, 'blocker')} in 7 days, ${plural(h.meetings, 'meeting')}${h.flagged ? ` (${h.flagged} flagged)` : ''}.`); }
  return L.join('\n');
}

// ---------- main ----------
// W: team world from team.js; ctx: the assistant context; clientNames: names the client brain knows (to avoid clashes)
function respond(text, W, ctx, clientNames) {
  text = require('./text-fix.js').fix(text, { keep: [].concat(((W && (W.workers || W.team || W.mates)) || []).map((p) => String(p.name || '')).join(' ').split(/\s+/), (clientNames || []).join(' ').split(/\s+/)).filter(Boolean) });
  ctx = ctx || {}; const raw = String(text || '').trim(); if (!raw || !W) return null;
  const people = W.workers.filter((w) => w.active).map((w) => ({ id: w.id, name: w.name, roles: w.roles || [], hr: !!w.hr }));
  const clientSet = new Set((clientNames || []).map((n) => norm(first(n))));
  const parts = splitParts(raw); const out = []; const rest = []; const actions = []; let cards = []; let topic = ctx.lastTopic || '';
  let intent = '';
  for (const p of parts) {
    const t = norm(p);
    // 1. my status
    const st = Talk.statusOf(p);
    if (st && !/\b(he|she|they|tunde|ada)\b/.test(t)) {
      actions.push({ type: 'admin_status', kind: st.kind, until: st.until, label: st.label });
      out.push(st.kind === 'clear' ? `Welcome back. Auto-reply is off.${W.adminMissed && W.adminMissed.length ? ` While you were away, ${W.adminMissed.join(', ')} messaged you.` : ''}` : `Okay. Until ${Talk.timeLabel(st.until)}, anyone on the team who messages you gets an automatic reply that you're ${st.label === 'busy' ? 'busy' : st.label} and will attend to them later.`);
      intent = intent || 'team_status'; continue;
    }
    // 2. an errand for staff
    const er = Errand.parse(p, people, { topic });
    if (er && !er.client && !er.unknown) {
      const named = er.targets.map((x) => norm(first(x.name)));
      if (named.some((n) => clientSet.has(n)) && !/\b(hr|team|staff|everyone|everybody)\b/.test(t)) { // "tell Ada ..." when Ada is also a client
        const n = er.targets.find((x) => clientSet.has(norm(first(x.name))));
        out.push(`Do you mean ${n.name} on the team, or the client ${first(n.name)}?`); cards = cards.concat((er.messages || []).map((m) => ({ ...m, maybe: true })));
        intent = intent || 'team_send'; continue;
      }
      if (er.needText) { out.push(`What should I tell ${er.team ? 'the team' : er.targets.map((x) => first(x.name)).join(' and ')}?`); intent = intent || 'team_send'; continue; }
      if (er.hrPick && er.messages.length > 1) {
        const hrs = W.hr.slice().sort((a, b) => (b.fixed7 - b.flagged - b.waiting * 0.5) - (a.fixed7 - a.flagged - a.waiting * 0.5));
        const pick = hrs[0] && W.workers.find((w) => w.id === hrs[0].id); const busyOne = er.targets.find((x) => (W.workers.find((w) => w.id === x.id) || {}).busy);
        out.push(`There are ${er.messages.length} HR people.${pick ? ` I'd send it to ${first(pick.name)}${busyOne && busyOne.id !== pick.id ? ` (${first(busyOne.name)} is busy)` : ` (clearing blockers faster this week)`}.` : ''} Send it to whoever you want:`);
        cards = cards.concat(er.messages.sort((a, b) => (pick && a.to === pick.id ? -1 : pick && b.to === pick.id ? 1 : 0)));
      } else { out.push(`Here's the message for ${er.team ? 'the team chat' : er.messages.map((m) => first(m.name)).join(' and ')}. Check it, then tap Send:`); cards = cards.concat(er.messages); }
      intent = intent || 'team_send'; continue;
    }
    if (er && er.unknown && !clientSet.has(norm(er.unknown)) && /^(hr|staff)$/i.test(er.unknown)) { out.push('There is no HR person on the team yet.'); continue; }
    // 3. team questions
    const w = W.workers.find((x) => x.active && (new RegExp('\\b' + norm(first(x.name)) + "('s)?\\b").test(t) || t.includes(norm(x.name))));
    const nameClash = w && clientSet.has(norm(first(w.name)));
    const teamy = TEAMISH.test(t) || (w && !nameClash);
    const hrNamed = people.filter((x) => x.hr && new RegExp('\\b' + norm(first(x.name)) + '\\b').test(t));
    if (RX.hr.test(t) || (hrNamed.length >= 2 && hrNamed.length === people.filter((x) => x.hr).length && /\b(how|doing|performing|compare|better)\b/.test(t))) { out.push(hrAns(W)); intent = intent || 'team_hr'; topic = 'the HR follow-up on open blockers'; continue; }
    if (RX.best.test(t) && (teamy || !/\bclient/.test(t))) { out.push(bestAns(W)); intent = intent || 'team_best'; continue; }
    if (RX.worst.test(t) && (teamy || !/\bclient|project|roadmap|deadline/.test(t))) { out.push(worstAns(W)); intent = intent || 'team_worst'; continue; }
    if (RX.blockers.test(t) && (teamy || /\b(blocker|held up)\b/.test(t) || /^\s*(who|anyone|anybody)\b/.test(t))) { out.push(blockersAns(W)); intent = intent || 'team_blockers'; topic = W.blockers.slice(0, 3).map((b) => `${first(b.workerName)}: ${b.label.toLowerCase()}`).join('; '); continue; }
    if (RX.cases.test(t) && !/\bclient/.test(t)) { out.push(casesAns(W)); intent = intent || 'team_cases'; continue; }
    if (RX.busy.test(t) && !/\b(am i|i am|i'm)\b/.test(t)) { out.push(busyAns(W)); intent = intent || 'team_busy'; continue; }
    if (RX.calls.test(t) && (teamy || /\b(anyone|anybody|people|video|private|work)\b/.test(t))) { out.push(callsAns(W)); intent = intent || 'team_calls'; continue; }
    if (RX.msgs.test(t)) { out.push(msgsAns(W)); intent = intent || 'team_msgs'; continue; }
    if (w && /\b(how|doing|score|update|working on|late|status|performance|progress|about|what is|what's|check)\b/.test(t) && !(nameClash && /\b(client|project|roadmap|invoice|payment|brief|request|proposal|contract)\b/.test(t))) {
      // a name that is both a worker and a client: answer for the worker, and say how to get the client instead
      const cl = nameClash ? (clientNames || []).find((n) => norm(first(n)) === norm(first(w.name))) : '';
      out.push(workerAns(w, W) + (cl ? `\n\n(That's ${first(w.name)} on the team. For the client ${cl}, say "client ${first(cl)}".)` : '')); intent = intent || 'team_worker'; topic = `${w.name}'s work`; continue; }
    if (RX.overview.test(t)) { if (TEAMISH.test(t)) { out.push(summary(W)); intent = intent || 'team_overview'; } else rest.push({ text: p, overview: true }); continue; }
    rest.push({ text: p });
  }
  if (!out.length) return null; // nothing for the team side: the client brain answers
  // "tell the HR to work on this": HR must know what "this" is. Fill it in from what the admin was looking at, or the most pressing hold-up.
  { const vague = /\b(?:on|with|into|about|handle|sort(?: out)?|fix|check|clear|do|attend to|look at|deal with|take care of)\s+(?:this|that|it)(?: one| issue| matter)?[.!]?$|^Hi \w+, (?:please )?(?:handle|sort|fix|check) (?:this|that|it)[.!]?$/i;
    const hrIds = new Set(people.filter((x) => x.hr).map((x) => x.id));
    const bs = (W.blockers || []).slice().sort((a, b) => (b.owner === 'hr') - (a.owner === 'hr') || b.hoursOpen - a.hoursOpen);
    const what = ctx.lastTopic ? ctx.lastTopic : bs[0] ? `${bs[0].workerName} is held up (${String(bs[0].label || bs[0].kind).toLowerCase()}) for ${bs[0].hoursOpen} hours${bs.length > 1 ? `, and ${bs.length - 1} more hold-up${bs.length > 2 ? 's are' : ' is'} open` : ''}. Please clear it today and tell me when it's done` : '';
    const nm1 = people.map((x) => first(x.name)).filter((n) => n && n.length > 2);
    cards = cards.map((c) => ({ ...c, text: nm1.reduce((tx, n) => tx.replace(new RegExp('\\b' + n.toLowerCase() + '\\b', 'g'), n), String(c.text)) })); // "check on chidi" -> "Chidi"
    if (what) cards = cards.map((c) => (hrIds.has(c.to) && vague.test(String(c.text).trim()) ? { ...c, text: String(c.text).trim().replace(/[.!]?$/, '') + ': ' + what + '.' } : c)); }
  return { text: out.join('\n\n'), intent, cards, actions, rest, topic };
}

module.exports = { respond, splitParts, summary };
