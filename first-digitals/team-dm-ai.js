// ============================================================
// FD TEAM: private chats. Reads a conversation between two team members and works out
// what each person still needs to do, so the work keeps moving:
//   asks      "Can you send me the raw footage for Bisi's video?"   -> the other person needs to send it
//   promises  "I'll send the logo by 3pm"                           -> the sender owes it, by 3pm
//   questions "Which font did the client pick?"                     -> the other person owes an answer
//   stuck     "I can't, I don't have the login"                     -> the asker is told, so they can get help
// Pure functions: no storage, no network. Pidgin is read through the same translator as the sentence reader.
// ============================================================
'use strict';
const { normalize } = require('./team-sense.js');

const H = 3600000; const DAY = 24 * H; const TZ_MIN = 60; // Lagos, UTC+1
const VERB = 'send|share|forward|upload|give|drop|check|review|look at|look over|fix|update|confirm|tell|call|finish|complete|help|edit|resend|re-send|export|add|remove|change|approve|post|deliver|prepare|make|create|design|draft|write|record|render|submit|print|book|pay|transfer|sort out|handle|reply to|respond to|follow up on|get|do';
const SENDY = /^(?:send|share|forward|upload|give|drop|resend|re-send|export|deliver|submit|post|transfer)\b/;
const IMPERATIVE = 'send|share|forward|upload|drop|resend|re-send|check|review|fix|update|confirm|call|export|add|remove|change|approve|post|reply to|submit|look at|finish|edit';
const RX = {
  askCan: new RegExp(`\\b(?:can|could|would|will) you (?:please |kindly |pls |abeg )?(?:help me )?(${VERB})\\b(.*)`, 'i'),
  askMind: /\b(?:would|do) you mind (sending|sharing|checking|uploading|reviewing|fixing|updating|finishing|dropping|forwarding|doing|getting|making)\b(.*)/i,
  askPlease: new RegExp(`\\b(?:please|pls|plz|kindly)\\s*,?\\s*(?:can you |could you |help me )?(${VERB})\\b(.*)`, 'i'),
  askImp: new RegExp(`^(?:(?:hi|hello|hey|ok|okay|so|and|also|then|abeg|please|pls|plz|kindly)[ ,]+)*(?:[a-z]+[ ,]+)?(${IMPERATIVE})\\b(?! you\\b)(.+)`, 'i'),
  askNeed: new RegExp(`(?:^(?:i )?(?:need|want)(?= the| your| that| those| a )|\\bi (?:need|want|require)|(?:can|could|may) i (?:get|have|collect|receive)) (?:you to (${VERB})\\b(.*)|(.+?) from you\\b)`, 'i'),
  askWait: /\bi(?:'m| am)? (?:still )?waiting (?:for|on) (?:you|your)\b(.*)/i,
  askWhen: /\bwhen (?:will|are|can|would) you (?:be )?(send|share|finish|deliver|done|ready|upload|submit|fix|update|complete)\b(.*)/i,
  askUpdate: /\bany (?:update|news|progress|feedback)\b(?: (?:on|about|for) (.+))?/i,
  askStatus: /\b(?:have|did|has) you (?:already )?(sent|send|finish|finished|done|upload|uploaded|fix|fixed|check|checked|reviewed|review|updated|update|shared|share)\b(.*)\?/i,
  promise: new RegExp(`\\b(?:i(?:'ll| will| shall| am going to|'m going to| am about to|'m about to| would)|let me|will)\\s+(?:try to |quickly |just |definitely |surely )?(${VERB}|get back to you|be done|have it ready|finish up|start)\\b(.*)`, 'i'),
  ack: /^(?:ok(?:ay)?|okk+|sure|no (?:problem|wahala|p)|alright|noted|on it|will do|got it|copy|seen|yes|yeah|yep|i(?:'m| am) on it|doing it now|working on it|i dey (?:on )?(?:am|it)|e go (?:soon )?(?:be )?(?:ready|done)|sharp|fine)\b/i,
  done: /\b(?:sent|have sent|i'?ve sent|just sent|shared|uploaded|attached|here it is|here you go|here is|here are|done|fixed|updated|finished|completed|delivered|posted|forwarded|resent|re-sent|(?:it'?s|it is|is) ready|check (?:it )?now|check your (?:mail|email|inbox|drive|dm))\b/i,
  notDone: /\b(?:not|n't|never|yet to|still)\b[^.?!]{0,18}\b(?:sent|shared|uploaded|done|fixed|updated|finished|completed|delivered|ready|posted)\b|\b(?:almost|nearly|not yet)\b/i,
  cant: /\b(?:can'?t|cannot|can not|unable to|won'?t be able|not able to|don'?t have|do not have|no access|not possible|i no fit|i no get)\b/i,
  thanks: /\b(?:thanks|thank you|thank u|thx|tnx|got it|received|perfect|seen it|looks good|nice one|well done|great|that works)\b/i,
  pleasantry: /^(?:how far|how are you|how you dey|how was|how is (?:your|the) (?:day|weekend|family)|hope you(?:'re| are) (?:good|well|fine)|you good|are you (?:there|around|online)|good (?:morning|afternoon|evening)|wetin dey happen)\b/i,
  urgent: /\b(?:asap|urgent(?:ly)?|right now|immediately|quickly|as soon as possible|now now|sharp sharp)\b/i
};
const STOP = new Set('the a an and or but to of in on at for with from by is are was were be it this that these those i you we they he she me my our your their them us do did have has had will would can could should not no yes ok just please kindly send share check fix update the new final video design edit file files piece work one'.split(' '));
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const local = (ms) => new Date(ms + TZ_MIN * 60000); // read the UTC fields as Lagos time
const atLocal = (ms, h, m) => { const d = local(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m || 0) - TZ_MIN * 60000; };
function sentences(text) { return String(text || '').replace(/\s+/g, ' ').split(/(?<=[.?!])\s+|\n+/).map((s) => s.trim()).filter(Boolean); }
function ago(ms, now) { const m = Math.max(0, Math.round((now - ms) / 60000)); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago'); }
function when(ms, now) {
  const d = local(ms); const n = local(now); const hh = d.getUTCHours(); const mm = d.getUTCMinutes();
  const t = (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? 'am' : 'pm');
  const dd = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())) / DAY);
  if (dd === 0) return t; if (dd === 1) return 'tomorrow ' + t; if (dd === -1) return 'yesterday ' + t;
  if (dd > 1 && dd < 7) return DAYS[d.getUTCDay()].replace(/^./, (c) => c.toUpperCase()) + ' ' + t;
  return DAYS[d.getUTCDay()].slice(0, 3).replace(/^./, (c) => c.toUpperCase()) + ' ' + d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + t;
}

// "by 3pm", "before 5", "today", "tomorrow morning", "by Friday", "in 30 minutes", "asap"
function dueOf(s, at) {
  const t = ' ' + s.toLowerCase() + ' ';
  let m = t.match(/\bin (\d{1,3}) ?(min(?:ute)?s?|hours?|hrs?)\b/);
  if (m) return at + Number(m[1]) * (/^h/.test(m[2]) ? H : 60000);
  let day = at; let named = false;
  if (/\btomorrow\b|\btmr\b|\btmrw\b|\bnext tomorrow\b/.test(t)) day = at + DAY;
  const wd = DAYS.findIndex((d) => new RegExp(`\\b(?:by|on|before|this|next|latest) ${d}\\b`).test(t));
  if (wd >= 0) { named = true; const cur = local(at).getUTCDay(); let add = (wd - cur + 7) % 7; if (add === 0 && (/\bnext\b/.test(t) || local(at).getUTCHours() >= 16)) add = 7; day = at + add * DAY; }
  m = t.match(/\b(?:by|before|at|around|latest|until|till) (\d{1,2})(?:[:.](\d{2}))? ?(am|pm)?\b/) || t.match(/\b(\d{1,2})(?:[:.](\d{2}))? ?(am|pm)\b/);
  if (m) {
    let h = Number(m[1]); const mi = Number(m[2] || 0); if (h > 23) return null;
    if (m[3] === 'pm' && h < 12) h += 12; else if (m[3] === 'am' && h === 12) h = 0; else if (!m[3] && h >= 1 && h <= 7) h += 12;
    let ms = atLocal(day, h, mi); if (day === at && ms < at - 30 * 60000) ms += DAY; return ms;
  }
  if (/\b(?:end of (?:the )?day|eod|close of business|cob)\b/.test(t)) return atLocal(day, 18);
  if (/\btonight\b|\bthis night\b/.test(t)) return atLocal(day, 21);
  if (/\bthis morning\b|\bmorning\b/.test(t) && day !== at) return atLocal(day, 11);
  if (/\bthis (?:afternoon|evening)\b|\bafternoon\b/.test(t)) return atLocal(day, 16);
  if (day !== at || named) return atLocal(day, /\bmorning\b/.test(t) ? 11 : 17);
  if (/\btoday\b/.test(t)) return atLocal(at, 18);
  if (RX.urgent.test(t)) return at + H;
  return null;
}

// tidy "the raw footage for Bisi by 3pm please" -> "the raw footage for Bisi"
function tidy(rest) {
  let x = ' ' + String(rest || '') + ' ';
  x = x.split(/[.?!;]|,\s*(?:i|we|it|that|this|because|so|then|and i|na)\b| (?:by|before|latest|asap|abeg|please|pls|because|cos|since|so that|so i|so we|when you|once you|if you|thank)\b| (?:today|tomorrow|tonight|now|this (?:morning|afternoon|evening))\b/i)[0];
  x = x.replace(/\b(?:for me|to me|abeg|please|pls|kindly)\b/gi, ' ').replace(/\s+/g, ' ').replace(/[ ,:-]+$/, '').trim();
  return x.length > 70 ? x.slice(0, 67).replace(/\s+\S*$/, '') + '…' : x;
}
// The same words, seen from each side. Each swap runs once over the text, so "you" and "me" never collide.
function swap(what, map) { return String(what || '').replace(/\b(?:yourself|yours|your|you|mine|my|me|i)\b/gi, (w) => { const k = w.toLowerCase(); return map[k] != null ? map[k] : w; }); }
// Ada asked Tunde "send me my files": Tunde reads "send Ada Ada's files", Ada reads "send you your files"
const askToOwner = (what, A) => swap(what, { me: 'them', my: 'their', mine: 'theirs', i: A });
const askToWaiter = (what) => swap(what, { you: 'them', your: 'their', yours: 'theirs', yourself: 'themselves', me: 'you', my: 'your', mine: 'yours', i: 'you' });
// Tunde told Ada "I'll send you my edit": Tunde reads "send Ada your edit", Ada reads "send you their edit"
const promiseToOwner = (what, A) => swap(what, { you: 'them', your: 'their', yours: 'theirs', my: 'your', mine: 'yours', me: 'you' });
const promiseToWaiter = (what) => swap(what, { my: 'their', mine: 'theirs', me: 'them' });

function matchItem(text, items, people) {
  const t = ' ' + String(text || '').toLowerCase().replace(/[’']/g, "'") + ' '; let best = null; let bestScore = 0;
  (items || []).forEach((it) => {
    const title = String(it.title || '').toLowerCase(); if (!title) return;
    let sc = 0;
    if (title.length >= 5 && t.includes(title)) sc += 4;
    const words = title.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w));
    const hit = words.filter((w) => new RegExp(`\\b${w}s?\\b`).test(t)).length;
    if (words.length && hit) sc += hit >= Math.min(2, words.length) ? 2 + hit : 1;
    const cf = String(it.clientFirst || '').toLowerCase();
    if (cf.length >= 3 && new RegExp(`\\b${cf.replace(/[^a-z0-9]/g, '')}(?:'s)?\\b`).test(t)) sc += 1.5;
    if (sc && people && (it.people || []).some((p) => people.includes(p))) sc += 0.5;
    if (sc > bestScore) { bestScore = sc; best = it; }
  });
  return bestScore >= 2 ? best : null;
}

// One sentence: what kind of thing is it?
function readSentence(raw) {
  const s = normalize(raw).replace(/[’']/g, "'").trim(); const low = s.replace(/^./, (c) => c.toLowerCase());
  if (!s) return null;
  const q = /\?\s*$/.test(s);
  let m;
  if ((m = low.match(RX.askNeed))) return { kind: 'ask', verb: m[1] || 'send', what: tidy(m[1] ? m[1] + m[2] : 'send ' + m[3]), s };
  // in a one-to-one chat, "I need the brand fonts" / "I still need your logo" is asked of the other person
  if (!q && (m = low.match(/^(?:(?:hi|hello|hey|ok|okay|so|abeg|please|pls|biko)[ ,]+)*(?:[a-z]+[ ,]+)?i (?:still |really |urgently )?(?:need|want|dey need) (?:(access to|the login (?:for|to)|the password (?:for|to)) (.+)|((?:the|your|those|these|a copy of the|copies of the) .+))$/i))) {
    if (m[1]) return { kind: 'ask', verb: 'give', what: tidy('give them ' + m[1] + ' ' + m[2]), s };
    if (!/^(?:the |your )?(?:money|cash|rest|break|help|time|food|weekend|day|night|week|month|holiday|leave|sleep)\b/i.test(m[3])) return { kind: 'ask', verb: 'send', what: tidy('send ' + m[3].replace(/^(?:copies of the|a copy of the) /, 'the ').replace(/^your /i, 'the ')), s };
  }
  if ((m = low.match(RX.askWait))) return { kind: 'ask', verb: 'send', what: tidy('send ' + (m[1] ? 'the' + m[1] : 'your part')).replace(/^send the\s*$/, 'send your part'), waiting: true, s };
  if ((m = low.match(RX.askWhen))) { const obj = tidy(m[2].replace(/^\s*(?:with |on )?/, '')); return { kind: 'ask', verb: 'tell', what: 'give a time for ' + (obj && !/^(?:it|that|this)$/i.test(obj) ? obj : 'it'), s }; }
  if ((m = low.match(RX.askStatus))) { const past = { send: 'sent', share: 'shared', upload: 'uploaded', fix: 'fixed', check: 'checked', review: 'reviewed', update: 'updated', finish: 'finished' }[m[1]] || m[1]; const obj = tidy(m[2]); return { kind: 'ask', verb: 'tell', what: `confirm whether ${obj && !/^(?:it|that|this)$/i.test(obj) ? obj : 'it'} is ${past === 'done' ? 'done' : past}`, s }; }
  if ((m = low.match(RX.askCan))) return { kind: 'ask', verb: m[1], what: tidy(m[1] + m[2]), s };
  if ((m = low.match(RX.askMind))) { const v = { sending: 'send', sharing: 'share', checking: 'check', uploading: 'upload', reviewing: 'review', fixing: 'fix', updating: 'update', finishing: 'finish', dropping: 'drop', forwarding: 'forward', doing: 'do', getting: 'get', making: 'make' }[m[1]] || 'send'; return { kind: 'ask', verb: v, what: tidy(v + m[2]), s }; }
  if ((m = low.match(RX.askPlease))) return { kind: 'ask', verb: m[1], what: tidy(m[1] + m[2]), s };
  { const g = low.match(/^(?:(?:ok(?:ay)?|sure|alright|will do)[ ,]+)?(?:i(?:'m| am) )?(sending|sharing|uploading|forwarding|submitting|delivering|exporting|rendering)\s+((?:the|it|you|over)\b.*)$/); // "Sending the thumbnail by 5pm"
    if (!q && g) return { kind: 'promise', verb: g[1].replace(/ing$/, '').replace(/(shar|deliver|render|submit|export|upload|forward|send)$/, '$1').replace(/^shar$/, 'share'), what: tidy(g[1].replace(/ing$/, '').replace(/^shar$/, 'share') + ' ' + g[2]), s }; }
  if (!q && (m = low.match(/^(?:(?:ok(?:ay)?|sure|no problem|alright|i(?:'m| am) on it|on it|will do)[ ,]+)*you(?:'ll| will) (?:have|get|see|receive) (?:the |it|them|my )(.*)$/))) return { kind: 'promise', verb: 'send', what: tidy('send ' + (/^(?:it|them)\b/.test(m[1]) ? m[1] : 'the ' + m[1])), s };
  if (!q && (m = low.match(RX.promise)) && !/\b(?:you|he|she|they|we) will\b/.test(low.slice(0, low.indexOf(m[0]) + 6).slice(-12))) return { kind: 'promise', verb: m[1], what: tidy(m[1] + m[2]), s };
  if (!q && RX.done.test(low) && !RX.notDone.test(low)) return { kind: 'other', s }; // "Sent, check your mail" is a delivery, not a new ask
  if (!q && (m = low.match(RX.askImp)) && !/^\s*(?::|(?:is|are|was|were|has|have|had|dey)\b)/.test(m[2]) && !(/^check$/.test(m[1]) && /^\s*out (?:this|these|that|dis)\b/.test(m[2])) && m[2].trim().split(/\s+/).length >= 1 && !/^(?:it|that|this) (?:out|again)?\s*$/.test(m[2].trim())) return { kind: 'ask', verb: m[1], what: tidy(m[1] + m[2]), s };
  if ((m = low.match(RX.askUpdate))) return { kind: 'ask', verb: 'update', what: tidy('give an update' + (m[1] ? ' on ' + m[1] : '')), s };
  if (q && s.split(/\s+/).length >= 3 && !RX.pleasantry.test(low)) return { kind: 'question', what: s.length > 140 ? s.slice(0, 137) + '…' : s, s };
  return { kind: 'other', s };
}

// messages: [{ id, from, text, file, voiceUrl, at }] oldest first. ctx: { names: {id: name}, items: [{ itemId, title, client, clientFirst, people, dueAt, onClock }], now }
function analyze(messages, ctx) {
  ctx = ctx || {}; const now = ctx.now || Date.now(); const names = ctx.names || {};
  { const TF = require('./text-fix.js'); const keep = Object.values(names).join(' ').split(/\s+/).filter(Boolean); messages = (messages || []).map((m) => (m && m.text ? Object.assign({}, m, { text: TF.fix(m.text, { keep }) }) : m)); }
  const nm = (id) => String(names[id] || 'Your teammate').split(/\s+/)[0];
  const list = (messages || []).filter((m) => m && m.from && m.from !== 'system' && m.from !== 'ai');
  const people = [...new Set(list.map((m) => m.from).concat(ctx.people || []))];
  const open = []; // needs still running
  const closed = [];
  const otherOf = (id) => people.find((p) => p !== id) || '';
  list.forEach((m) => {
    const at = Date.parse(m.at) || now; const me = m.from; const other = otherOf(me);
    const text = String(m.text || ''); const low = normalize(text).toLowerCase();
    const parts = sentences(text).map(readSentence).filter(Boolean);
    // "Here is the new flyer, please review it" -> "review the new flyer"
    const named = (normalize(text).match(/\b(?:here(?:'s| is| are)|i(?:'ve| have) (?:attached|uploaded|shared|sent|done|finished|made)|attached is|find attached) (?:the |my |our |your |a )?([a-z0-9][^,.!?;]{2,40}?)(?=[,.!?;]| please| kindly| for you| can you| abeg|$)/i) || [])[1];
    if (named) parts.forEach((p) => { if (p.what && /^\w+(?: \w+)? it\b/.test(p.what)) p.what = p.what.replace(/\bit\b/, 'the ' + named.trim()); });
    const hasFile = !!(m.file || m.voiceUrl);
    // 1. this message may settle things the sender owed
    const delivered = (RX.done.test(low) && !RX.notDone.test(low) && !/\?\s*$/.test(text.trim())) || hasFile;
    const owed = open.filter((n) => n.owner === me);
    if (owed.length) {
      owed.filter((n) => n.kind === 'question').forEach((n) => { n.status = 'done'; n.doneAt = at; });
      let rest = owed.filter((n) => n.kind !== 'question');
      const isDone = (RX.done.test(low) && !RX.notDone.test(low) && !/\?\s*$/.test(text.trim())) || (hasFile && rest.some((n) => SENDY.test(n.verb || '')));
      const isCant = RX.cant.test(low) && !isDone;
      if (!isDone) rest = rest.filter((n) => n.status !== 'stuck'); // a stuck item can still be finished later
      if (rest.length && (isDone || isCant)) {
        const words = low.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w));
        const scored = rest.map((n) => ({ n, sc: words.filter((w) => n.what.toLowerCase().includes(w)).length })).sort((a, b) => b.sc - a.sc || b.n.at - a.n.at);
        const pick = scored[0].sc ? scored.filter((x) => x.sc === scored[0].sc).map((x) => x.n) : (hasFile && isDone ? [rest.filter((n) => SENDY.test(n.verb || '')).pop() || rest[rest.length - 1]] : [rest[rest.length - 1]]);
        pick.forEach((n) => { if (isDone) { n.status = 'done'; n.doneAt = at; } else { n.status = 'stuck'; n.stuckAt = at; n.stuckSays = text.slice(0, 160); } });
      } else if (rest.length && RX.ack.test(low.trim())) rest.filter((n) => n.kind === 'ask').forEach((n) => { n.acked = at; });
    }
    // 2. thanks / got it from the person waiting closes what they were waiting for
    if (RX.thanks.test(low) && !parts.some((p) => p.kind === 'ask' || p.kind === 'question')) open.filter((n) => n.waiter === me && n.kind !== 'question' && n.status === 'open' && (n.acked || n.kind === 'promise' || at - n.at > 60000)).forEach((n) => { const fresh = list.some((x) => x.from === n.owner && Date.parse(x.at) > n.at); if (fresh) { n.status = 'done'; n.doneAt = at; } });
    // 3. new asks, promises and questions in this message
    parts.forEach((p) => {
      if (p.kind === 'other' || !other) return;
      if (p.kind === 'promise') {
        // a promise that answers an open ask: the ask now has a time
        const ask = open.filter((n) => n.kind === 'ask' && n.owner === me && n.status === 'open').pop();
        const due = dueOf(p.s, at);
        if (ask && (!p.what || at - ask.at < 2 * DAY)) { ask.acked = at; if (due) ask.dueAt = due; ask.promised = p.what; return; }
        if (!p.what) return;
        open.push({ id: m.id + ':p' + open.length, kind: 'promise', owner: me, waiter: other, what: p.what, verb: p.verb, at, dueAt: due, msgId: m.id, says: p.s, status: 'open' });
        return;
      }
      if (p.kind === 'ask') {
        if (!p.what || p.what.length < 3) return;
        if (delivered && /^(?:check|look at|see|open) (?:your |the |my )?(?:mail|email|inbox|drive|dm|whatsapp|link|attachment|attached|folder|it now|it)\b/.test(p.what)) return;
        // don't repeat: a second "any update?" on the same thing just bumps the first one
        const same = open.find((n) => n.kind === 'ask' && n.owner === other && n.status === 'open' && (n.what === p.what || (p.verb === 'update' && n.verb !== 'tell')));
        if (same) { same.chased = (same.chased || 0) + 1; same.lastChase = at; const d2 = dueOf(p.s, at); if (d2) same.dueAt = d2; return; }
        open.push({ id: m.id + ':a' + open.length, kind: 'ask', owner: other, waiter: me, what: p.what, verb: p.verb, at, dueAt: dueOf(p.s, at), urgent: RX.urgent.test(p.s), msgId: m.id, says: p.s, status: 'open', waiting: !!p.waiting });
        return;
      }
      if (p.kind === 'question') open.push({ id: m.id + ':q' + open.length, kind: 'question', owner: other, waiter: me, what: p.what, at, msgId: m.id, says: p.s, status: 'open' });
    });
    // anything older that is done or stuck moves out of the running list
    for (let i = open.length - 1; i >= 0; i--) if (open[i].status === 'done') closed.push(open.splice(i, 1)[0]);
  });
  // ---- turn the running list into plain sentences for each person
  const out = [];
  open.forEach((n) => {
    const age = now - n.at;
    if (n.kind === 'question' && age > 2 * DAY) return; // old questions fade out
    if (n.kind !== 'question' && n.status === 'open' && age > 5 * DAY && !(n.dueAt && now - n.dueAt < 2 * DAY)) return;
    if (n.status === 'stuck' && now - n.stuckAt > DAY) return;
    const item = matchItem(n.says + ' ' + n.what, ctx.items, [n.owner, n.waiter]);
    const A = nm(n.waiter); const B = nm(n.owner);
    const due = n.dueAt || null; const late = !!(due && now > due + 10 * 60000);
    const wl = n.what.toLowerCase();
    const forItem = item && !wl.includes(String(item.title).toLowerCase()) && !(item.clientFirst && wl.includes(String(item.clientFirst).toLowerCase())) ? ` for ${item.clientFirst ? item.clientFirst + "'s " : ''}${item.title}` : '';
    let forOwner = ''; let forWaiter = ''; let tip = ''; let tipW = '';
    const hrIds = (ctx && ctx.hr) || [];
    if (n.kind === 'ask' && n.status === 'stuck') {
      forWaiter = `${B} can't ${askToWaiter(n.what).replace(/^let them know/, 'say')} right now${n.stuckSays ? ` ("${n.stuckSays.slice(0, 90)}")` : ''}.`;
      const fixer = n.waiter === 'admin' ? '' : hrIds.includes(n.waiter) ? 'the admin' : 'HR or the admin';
      tipW = !fixer ? `You can sort out what ${B} is missing, or hand it to someone else.` : item && item.onClock ? `It may hold up ${item.title}. Tell ${fixer} so someone can unblock it.` : `If it holds up your work, tell ${fixer}.`;
    } else if (n.kind === 'ask') {
      const what = askToOwner(n.what, A);
      forOwner = late ? `${A} needed you to ${what}${forItem} by ${when(due, now)}. That time has passed.` : `${A} needs you to ${what}${forItem}${due ? `, by ${when(due, now)}` : n.urgent ? ', urgently' : ''}.`;
      forWaiter = `Waiting on ${B} to ${askToWaiter(n.what)}${forItem}${due ? ` (${late ? 'was due' : 'by'} ${when(due, now)})` : ''}.`;
      if (n.promised && n.promised.split(/\s+/).length > 2) forWaiter += ` ${B} said they'd ${promiseToWaiter(n.promised)}.`; else if (n.acked) forWaiter += ` ${B} said ok.`;
      tipW = late ? `${B} hasn't sent it yet. A short reminder helps.` : !n.acked && age > 2 * 3600000 ? `${B} hasn't replied yet. You'll both get a reminder.` : '';
      tip = late ? `Send it now, or tell ${A} a new time.` : !n.acked ? `Reply to ${A} so they know you've seen it${due || n.verb === 'tell' ? '' : ', and give a time'}.` : '';
      if (item && item.onClock && (item.people || []).includes(n.waiter)) tip = (tip ? tip + ' ' : '') + `${A}'s ${item.title} is on the clock${item.dueAt ? ` (due ${when(item.dueAt, now)})` : ''}, so this is holding it up.`;
    } else if (n.kind === 'promise') {
      const what = promiseToOwner(n.what, A);
      forOwner = late ? `You told ${A} you'd ${what}${forItem} by ${when(due, now)}. That time has passed.` : `You told ${A} you'd ${what}${forItem}${due ? ` by ${when(due, now)}` : ''}.`;
      forWaiter = `${B} said they'd ${promiseToWaiter(n.what)}${forItem}${due ? ` (${late ? 'was due' : 'by'} ${when(due, now)})` : ''}.`;
      tip = late ? `Send it now, or give ${A} a new time.` : '';
      tipW = late ? `The time ${B} gave has passed. A short reminder helps.` : '';
    } else if (n.kind === 'question') {
      if (age < 15 * 60000) return; // give people time to answer before the AI mentions it
      forOwner = `${A} asked: "${n.what}"`; forWaiter = `${B} hasn't answered: "${n.what}"`; tip = '';
    }
    out.push({ id: n.id, kind: n.kind, status: n.status, owner: n.owner, waiter: n.waiter, what: n.what, at: new Date(n.at).toISOString(), ago: ago(n.at, now), dueAt: due ? new Date(due).toISOString() : null, late, urgent: !!n.urgent || late,
      acked: !!n.acked, chased: n.chased || 0, item: item ? { itemId: item.itemId, title: item.title, client: item.client } : null, msgId: n.msgId, forOwner, forWaiter, tip, tipW });
  });
  const rank = (x) => (x.status === 'stuck' ? 0 : x.late ? 1 : x.urgent ? 2 : x.dueAt ? 3 : x.kind === 'question' ? 5 : 4);
  out.sort((a, b) => rank(a) - rank(b) || String(a.dueAt || a.at).localeCompare(String(b.dueAt || b.at)));
  return { needs: out, closed: closed.length };
}

// what a person sees: things they must do (mine) and things they are waiting for (waiting)
function forPerson(needs, pid) {
  return {
    mine: needs.filter((n) => n.owner === pid && n.status === 'open').map((n) => ({ ...n, text: n.forOwner, tipW: undefined })),
    waiting: needs.filter((n) => n.waiter === pid && (n.status === 'open' || n.status === 'stuck') && n.forWaiter).map((n) => ({ ...n, text: n.forWaiter, tip: n.tipW || '', tipW: undefined }))
  };
}

// which gentle reminders are due now (each one at most once). sent: { [key]: iso }
function nudges(needs, now, sent, names) {
  sent = sent || {}; const out = []; const nm = (id) => String((names || {})[id] || 'A teammate').split(/\s+/)[0];
  const hour = local(now).getUTCHours(); const workHours = hour >= 8 && hour < 20;
  needs.forEach((n) => {
    const age = now - Date.parse(n.at);
    if (n.status === 'stuck' && !sent[n.id + ':stuck']) out.push({ key: n.id + ':stuck', to: n.waiter, title: `${nm(n.owner)} can't do it yet`, body: n.forWaiter.slice(0, 160) });
    if (n.status !== 'open') return;
    if (n.late && n.dueAt && !sent[n.id + ':late'] && now - Date.parse(n.dueAt) < DAY) out.push({ key: n.id + ':late', to: n.owner, title: n.kind === 'promise' ? `${nm(n.waiter)} is waiting` : `${nm(n.waiter)} still needs this`, body: n.forOwner.slice(0, 160) });
    else if (n.kind === 'ask' && !n.acked && !n.dueAt && !sent[n.id + ':wait'] && workHours && (age >= 2 * H || (n.urgent && age >= 30 * 60000)) && age < 2 * DAY) out.push({ key: n.id + ':wait', to: n.owner, title: `${nm(n.waiter)} is waiting on you`, body: n.forOwner.slice(0, 160) });
  });
  return out;
}

module.exports = { analyze, forPerson, nudges, readSentence, dueOf, matchItem, when, _test: { RX, tidy, swap, askToOwner, askToWaiter, promiseToOwner, promiseToWaiter } };
