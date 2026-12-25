'use strict';
// Finds the part of a long chat message that actually asks for something.
// strip(): takes off friendly openers ("Hi,", "Sorry to bother you,", "Quick one,", "Boss AI,").
// tail(): finds a question or an errand at the end of a long sentence
//   ("the client sent a voice note yesterday and I want to know when the reel is due").
const OPEN = /^\s*(?:(?:hi|hello|hey|hiya|morning|good ?(?:morning|afternoon|evening|day)|sorry(?: to (?:disturb|bother)(?: you)?)?|apologies|excuse me|pardon|quick one|quick question|one (?:quick )?question|abeg|pls|please|plz|kindly|oya|ehn|ehen|okay so|ok so|okay|ok|so|boss(?: ai)?|ai|fd ai|dear ai|my guy|bro|sis|thanks|thank you|help me(?=\s*[,!:]))(?: (?:there|all|boss|ai|o|sir|ma|fd|to you))?[\s,.!:;-]+)+/i;
const KIND = [['greet', /^\s*(hi|hello|hey|hiya|morning|good ?(morning|afternoon|evening|day))\b/i], ['sorry', /^\s*(sorry|apologies|excuse me|pardon)\b/i], ['thanks', /^\s*(thanks|thank you)\b/i]];
const VERB = '(?:(?:kindly|please|pls|abeg) )?(?:tell|inform|notify|let|remind|ask|message|text|ping|dm|email|warn|update|alert|help me ask|can you (?:tell|ask|remind|message|let)|could you (?:tell|ask|remind|message|let)|please (?:tell|ask|remind|let))';
const QW = '(?:what|when|where|who|whom|which|why|how|is|are|am|do|does|did|can|could|should|will|would|by when|remind me|tell me|give me|show me|arrange)';
const WANT = '(?:i (?:want|need|would like) to (?:know|ask|confirm|find out)(?: if| whether)?|i (?:am|\'m) (?:asking|wondering)(?: if| whether)?|(?:can|could) you tell me|please tell me|let me know)';

function strip(q) {
  const s = String(q || '').replace(/[’‘`]/g, "'").trim(); const m = s.match(OPEN);
  if (!m || !m[0].trim()) return { rest: s, kind: '' };
  let rest = s.slice(m[0].length).trim(); if (!rest) return { rest: s, kind: '' };
  // "please tell Ada" / "help me ask Ada": keep the verb, only the courtesy goes
  const k = KIND.find(([, re]) => re.test(s)); return { rest, kind: k ? k[0] : 'open' };
}
// the last clause that starts a question or an errand, after real words in front of it
function tail(q) {
  const s = String(q || '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
  const res = [
    new RegExp('\\b' + WANT + '\\s+(.{6,})$', 'i'),
    new RegExp('(?:,|;|\\.|\\band\\b,?|\\bso\\b,?|\\bbut\\b,?)\\s+(' + VERB + '\\b.{4,})$', 'i'),
    new RegExp('(?:,|;|\\.|\\?|\\band\\b,?|\\bso\\b,?|\\bbut\\b,?)\\s+(' + QW + '\\b.{6,})$', 'i'),
    new RegExp('\\s(' + VERB + '\\s+(?:[A-Z][a-z]+|the (?:team|admin|boss|hr)|hr|everyone|everybody|all)\\b.{3,})$', ''),
  ];
  for (const re of res) {
    const m = s.match(re); if (!m) continue;
    const rest = m[m.length - 1].trim(); const head = s.slice(0, s.length - m[0].length).trim();
    if (head.split(/\s+/).length < 2 || (head.split(/\s+/).length < 3 && !new RegExp('^' + VERB + '\\b', 'i').test(rest))) continue;
    if (/\b(i|we)\s*(need|have|want|got|am going|'m going|will|'ll|should|must|wanna|gotta|plan|forgot|tried)( to)?$/i.test(head)) continue; // "I need to tell Ada": the person will do it
    if (/\b(they|them|their|it|its|she|he|her|him|this|that)\b/i.test(rest) && rest.split(/\s+/).length <= 5 && !new RegExp('^' + VERB + '\\b', 'i').test(rest)) continue; // "Kuda Bites target market, who are they": the subject is in front // nothing real in front: the whole message is the ask
    if (/[?]/.test(head) || new RegExp('^' + QW + '\\b', 'i').test(head)) continue; // the head is itself a question
    return { rest: rest.replace(/^(and|so|but)\s+/i, ''), head };
  }
  return null;
}
const isErrandStart = (s) => new RegExp('^\\s*' + VERB + '\\b', 'i').test(String(s || ''));
module.exports = { strip, tail, isErrandStart, OPEN };
