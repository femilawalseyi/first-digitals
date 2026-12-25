'use strict';
// Errands: "tell Ada the logo is approved", "ask the HR to sort out Tunde's laptop", "remind everyone to submit by 5pm",
// "get Grace to work on this". Reads who it is for and turns it into a ready message (in second person) for a confirm card.
// Used by the workers' AI, HR's AI and the admin Assistant. Nothing is sent without a tap on Send.

const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const first = (n) => String(n || '').split(/\s+/)[0];
const LEAD = /^\s*(?:(?:please|pls|plz|abeg|kindly|oya|quickly|quick|just|now|also|and|then|ok|okay|so|hey|ai|fd ai|can you|could you|would you|will you|help me|i want you to|i need you to|go and|go|try and|try to)[\s,]+)*/i;
const VERB = '(tell|inform|notify|let|remind|ask|message|text|ping|dm|email|get|have|make|beg|warn|update|alert|send)';
const TEAMW = /^(everyone|everybody|all|the team|team|all of them|the whole team|everybody on the team|the guys|guys|all staff|the staff|staff|all workers|workers|the workers)$/i;
const ADMINW = /^(the admin|admin|the boss|boss|oga|my oga|the oga|the owner|management|the management|ceo|the ceo|madam|sir)$/i;
const HRW = /^(the hr|hr|human resources|the hr person|the hr team|hr team|the hrs|hrs|both hrs|both hr)$/i;

// pronouns about the person we are writing to become "you / your"
function toYou(s) {
  return String(s || '')
    .replace(/\b(he|she|they) (is|was|has|does|doesn't|isn't|wasn't|hasn't)\b/gi, (m, p, v) => 'you ' + ({ is: 'are', was: 'were', has: 'have', does: 'do', "doesn't": "don't", "isn't": "aren't", "wasn't": "weren't", "hasn't": "haven't" }[v.toLowerCase()] || v))
    .replace(/\b(he|she)'s\b/gi, "you're").replace(/\b(he|she)'ll\b/gi, "you'll").replace(/\b(he|she)'d\b/gi, "you'd")
    .replace(/\b(he|she|they)\b/gi, 'you').replace(/\b(him|them)\b/gi, 'you').replace(/\b(his|their)\b/gi, 'your').replace(/\bher\b(?= [a-z])/gi, 'your').replace(/\bher\b/gi, 'you')
    .replace(/\bhimself|herself|themselves\b/gi, 'yourself');
}
const endDot = (s) => (/[.!?]$/.test(s) ? s : s + '.');
const endQ = (s) => s.replace(/[.!]+$/, '') + '?';
function tidy(s) { return String(s || '').replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim(); }

// people: [{ id, name, hr, admin, roles:[...] }]; returns null when the message is not an errand
// a friendly opener or a long sentence in front of the errand: find the errand itself
function parse(q, people, opt) {
  q = require('./text-fix.js').fix(q, { keep: (people || []).map((p) => String(p.name || '')).join(' ').split(/\s+/).filter(Boolean) });
  const r = parse0(q, people, opt); if (r || (opt && opt.noPeel)) return r;
  const C = require('./team-clause.js'); const st = C.strip(q); let x = null;
  if (st.kind && st.rest !== String(q || '').trim()) { x = parse0(st.rest, people, opt); if (x) return x; }
  const tl = C.tail(st.rest);
  if (tl && C.isErrandStart(tl.rest)) {
    x = parse0(tl.rest, people, opt);
    if (x && x.needText) { const head = tl.head.replace(/[\s,;.]+(and|so|but)?$/i, '').trim(); const y = parse0(tl.rest.replace(/[.!\s]+$/, '') + ' that ' + head, people, opt); if (y && !y.needText) return y; }
    if (x) return x;
  }
  return null;
}
function parse0(q, people, opt) {
  opt = opt || {}; const raw = String(q || '').replace(/\s+/g, ' ').trim(); if (!raw || raw.length > 600) return null;
  const s = raw.replace(LEAD, '').replace(/^(send|drop|shoot|give)\s+([A-Za-z][\w'-]*(?:\s+and\s+[A-Za-z][\w'-]*)?|everyone|everybody|the team|the admin|the hr|hr)\s+a\s+(?:quick\s+)?(?:message|note|text|dm|reminder)\s+(?:that|saying|to say(?: that)?|about)\s+/i, (m0, v, who) => 'tell ' + who + ' that '); // "send Ngozi a message that I need the banner"
  const m = s.match(new RegExp('^' + VERB + "\\s+(.+)$", 'i')); if (!m) return null;
  const verb = m[1].toLowerCase(); let rest = m[2];
  if (/^(me|us|myself|you|yourself|it|that|this|them)\b/i.test(rest) && !/^them (all|both)\b/i.test(rest)) return null;
  if (verb === 'let' && !/\bknow\b/i.test(rest)) return null;
  if (verb === 'send' && !/^(a )?(message|note|text|dm|reminder)s? to\b/i.test(rest)) return null;
  if (verb === 'send') rest = rest.replace(/^(a )?(message|note|text|dm|reminder)s? to\s+/i, '');
  if (/^(get|have|make)$/.test(verb) && !/\s(to\s|work|look|sort|fix|handle|check|call|send|deal|follow|take|finish|submit|review|reply|attend|clear|confirm)/i.test(rest)) return null;
  // who: names joined by and / , / &
  const people2 = (people || []).filter((p) => p && p.name);
  const team = people2;
  const targets = []; let unknown = ''; let isTeam = false; let hrPick = false;
  const takeOne = (str) => {
    const w = str.trim().replace(/^(my|our)\s+/i, '');
    if (TEAMW.test(w)) { isTeam = true; return true; }
    if (ADMINW.test(w)) { targets.push({ id: 'admin', name: 'Admin', admin: true }); return true; }
    if (HRW.test(w)) { const hrs = team.filter((p) => p.hr); if (/^(both|the hrs|hrs)/i.test(w) && hrs.length) { hrs.forEach((h) => targets.push(h)); return true; } if (hrs.length === 1) targets.push(hrs[0]); else if (hrs.length > 1) { hrPick = true; targets.push(...hrs.map((h) => ({ ...h, maybe: true }))); } else unknown = 'HR'; return true; }
    const lw = w.toLowerCase().replace(/'s$/, '');
    let p = team.find((x) => x.name.toLowerCase() === lw) || team.find((x) => first(x.name).toLowerCase() === lw);
    if (!p) { const role = lw.replace(/^the\s+/, '').replace(/s$/, ''); if (role.length > 3) { const byRole = team.filter((x) => (x.roles || []).some((r) => String(r).toLowerCase().includes(role))); if (byRole.length === 1) p = byRole[0]; else if (byRole.length > 1 && /^(the )?(intern|interns)$/i.test(lw)) { byRole.forEach((b) => targets.push(b)); return true; } } }
    if (p) { targets.push(p); return true; }
    return false;
  };
  // try the longest who-phrase first: up to 6 words, split on and / , / &
  const words = rest.split(' '); let used = 0;
  for (let n = Math.min(8, words.length); n >= 1; n--) {
    const who = words.slice(0, n).join(' ').replace(/[,:]$/, '');
    const parts = who.split(/\s*(?:,|&|\band\b)\s*/i).filter(Boolean);
    const snap = targets.length; const ok = parts.length && parts.every((pt) => takeOne(pt));
    if (ok) { used = n; break; }
    targets.length = snap; isTeam = false; hrPick = false; unknown = unknown === 'HR' ? 'HR' : '';
  }
  if (!used) {
    const nm = (words[0] || '').replace(/[^\w'-]/g, '');
    if (/^(the|a|an|our|my)$/i.test(nm) && /^(client|customer)s?$/i.test((words[1] || '').replace(/[^\w]/g, ''))) return { client: true, verb };
    if (/^(client|customer)s?$/i.test(nm)) return { client: true, verb };
    if (nm && /^[A-Za-z][a-z'-]+$/.test(nm) && !/^(what|how|why|when|where|who|if|whether|about|for|to|the|a|an|my|our|your|is|are)$/i.test(nm)) return { unknown: cap1(nm.replace(/'s$/, '')), verb };
    return null;
  }
  let body = words.slice(used).join(' ').trim();
  if (verb === 'let') body = body.replace(/^know\b\s*/i, '');
  // shape the message
  let kind = 'tell'; let text = '';
  const topic = opt.topic ? String(opt.topic).replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  const fillThis = (b) => (topic && /\b(this|that|it|this one|this issue|this matter|this problem|the issue|the matter)\s*[.!?]*$/i.test(b) ? b.replace(/\b(this|that|it|this one|this issue|this matter|this problem|the issue|the matter)\s*[.!?]*$/i, (x) => `${x.replace(/[.!?]+$/, '')}: ${topic}`) : b);
  body = body.replace(/^[:,\-–]\s*/, '').replace(/^(?:that|say|sey|say that)\s+/i, (x) => (/^say/i.test(x) ? '' : ''));
  if (/^(to)\s+/i.test(body) || /^(get|have|make)$/.test(verb)) {
    const act = fillThis(body.replace(/^to\s+/i, ''));
    kind = verb === 'remind' ? 'remind' : (verb === 'ask' || verb === 'beg') ? 'ask' : 'do';
    const a = tidy(toYou(act)).replace(/[.!?]+$/, '');
    text = kind === 'remind' ? `just a reminder to ${a}.` : kind === 'ask' ? `could you please ${a}?` : `please ${a}.`;
  } else if (/^(if|whether)\s+/i.test(body)) {
    kind = 'ask'; const a = tidy(toYou(body.replace(/^(if|whether)\s+/i, ''))).replace(/[.!?]+$/, '');
    const flip = a.replace(/^you (are|were|have|had|will|would|can|could|did|do|should)\b\s*/i, (x, v) => `${v.toLowerCase()} you `);
    let q2 = flip;
    if (flip === a) { const mm = a.match(/^((?:my|our|the|your|his|her|their|this|that|these|those|[A-Z][\w'-]*)(?: [\w'-]+){0,4}?) (has|have|is|are|was|were|will|can|could|should|would|did|does|do)\b (.+)$/i); q2 = mm ? `${mm[2].toLowerCase()} ${mm[1]} ${mm[3]}` : `could you confirm whether ${a}`; }
    text = endQ(cap1(q2));
  } else if (/^for\s+/i.test(body) && verb === 'ask') {
    kind = 'ask'; text = `could you please send me ${tidy(toYou(body.replace(/^for\s+/i, ''))).replace(/[.!?]+$/, '')}?`;
  } else if (/^about\s+/i.test(body)) {
    const a = fillThis(tidy(toYou(body.replace(/^about\s+/i, '')))).replace(/[.!?]+$/, '');
    kind = verb === 'remind' ? 'remind' : verb === 'ask' ? 'ask' : 'tell';
    text = kind === 'remind' ? `just a reminder about ${a}.` : kind === 'ask' ? `any update on ${a}?` : `about ${a}: please take a look when you can.`;
  } else if (/^(what|when|where|why|how|who|which)\b/i.test(body) && verb === 'ask') {
    kind = 'ask'; const a = tidy(toYou(body)).replace(/^((?:what|when|where|why|how|who|which)(?: (?:time|day|long|much|many|soon))?) you (will|are|have|can|did|do|were|would|should|could|had)\b/i, '$1 $2 you').replace(/^((?:what|when|where|why|how)(?: (?:time|day|long|much|many|soon))?) you ([a-z]+?)(e?s)\b(?! you)/i, (x, w, v, e) => (/^(i|a|u|o)$/.test(v.slice(-1)) && e === 's' ? `${w} do you ${v}` : `${w} do you ${v}${e === 'es' && !/(sh|ch|x|ss|z|o)$/.test(v) ? 'e' : ''}`));
    const inv = a.replace(/^((?:what|when|where|why|how|who|which)(?: (?:time|day|long|much|many|soon))?) ((?:the|my|our|your|his|her|their|this|that|these|those|a|an)\b[^,?]{1,50}?|[A-Z][\w&'-]*(?: [A-Z][\w&'-]*){0,2}) (will|can|is|are|was|were|has|have|should|would|could) (?!you\b)(.+)$/, '$1 $3 $2 $4');
    const inv2 = inv.replace(/^((?:what|when|where|why|how|who|which)(?: (?:time|day|long|much|many|soon))?) ((?:the|my|our|your|his|her|their|this|that|these|those|a|an)\b[^,?]{1,50}?) (is|are|was|were)[.?!\s]*$/, '$1 $3 $2');
    text = endQ(cap1(inv2));
  } else {
    if (!body) return { targets, team: isTeam, needText: true, verb };
    const a = fillThis(tidy(toYou(body)));
    kind = verb === 'remind' ? 'remind' : verb === 'warn' ? 'warn' : verb === 'ask' ? 'ask' : 'tell';
    text = kind === 'remind' ? `just a reminder: ${endDot(a)}` : kind === 'ask' ? endQ(cap1(a)) : endDot(cap1(a));
  }
  text = text.replace(/\bi\b/g, 'I');
  const hello = (p) => (isTeam ? 'Hi team' : p.admin ? 'Hello' : `Hi ${first(p.name)}`);
  const COMMON = /^(your|you|you're|you'll|the|have|has|are|is|was|were|did|do|does|can|could|will|would|should|when|what|where|why|how|who|which|a|an|my|our|this|that|it|its|it's|there|we|please|just|any|about|thanks|thank|great|well|good|congratulations|sorry|kindly|all|everyone)\b/i;
  const body1 = COMMON.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
  const mk = (p) => `${hello(p)}, ${body1}`;
  return { verb, kind, team: isTeam, hrPick, targets: isTeam ? [] : targets, text, messages: isTeam ? [{ to: 'team', name: 'Team chat', text: mk({}) }] : targets.map((p) => ({ to: p.id, name: p.name, text: mk(p) })) };
}

module.exports = { parse, toYou };
