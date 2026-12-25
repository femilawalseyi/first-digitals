'use strict';
// ============================================================
// Chat Insight: a small in house helper for the admin.
// It only ever receives one client's chat messages (text, sender, time).
// It has no access to settings, other clients, credentials or anything else,
// it makes no network calls, and clients can never talk to it or see its output.
// What it does: rephrases each client message into a short plain line for the admin,
// tags it (request, question, urgent, deadline...), reads the mood, and writes a
// short digest of the thread (who is waiting, what is still open).
// ============================================================

// ---------- word lists ----------
const SHORTHAND = {
  pls: 'please', plz: 'please', pleasee: 'please', abeg: 'please', u: 'you', ur: 'your', urs: 'yours', r: 'are', y: 'why',
  thx: 'thanks', thnx: 'thanks', tnx: 'thanks', tks: 'thanks', ty: 'thank you', tysm: 'thank you so much',
  asap: 'as soon as possible', abt: 'about', bc: 'because', bcos: 'because', bcoz: 'because', coz: 'because', cos: 'because', cuz: 'because',
  wanna: 'want to', gonna: 'going to', gotta: 'have to', lemme: 'let me', gimme: 'give me', dunno: "don't know",
  im: "I'm", ive: "I've", dont: "don't", cant: "can't", wont: "won't", didnt: "didn't", doesnt: "doesn't", isnt: "isn't", wasnt: "wasn't", havent: "haven't", hasnt: "hasn't", shouldnt: "shouldn't", couldnt: "couldn't", wouldnt: "wouldn't", thats: "that's", whats: "what's", lets: "let's",
  nd: 'and', n: 'and', b4: 'before', '2moro': 'tomorrow', '2mrw': 'tomorrow', tmrw: 'tomorrow', tmr: 'tomorrow', '2day': 'today', tdy: 'today', tonite: 'tonight',
  msg: 'message', msgs: 'messages', vid: 'video', vids: 'videos', pic: 'picture', pics: 'pictures', pix: 'pictures', info: 'information', approx: 'about',
  k: 'okay', kk: 'okay', ok: 'okay', okk: 'okay', okay: 'okay', ya: 'yes', yh: 'yes', yeah: 'yes', yep: 'yes', yup: 'yes', nah: 'no', nope: 'no',
  rn: 'right now', atm: 'at the moment', fyi: 'for your information', btw: 'by the way', imo: 'in my opinion', tbh: 'to be honest', idk: "I don't know", np: 'no problem',
  wk: 'week', wks: 'weeks', hr: 'hour', hrs: 'hours', min: 'minute', mins: 'minutes', sec: 'second', secs: 'seconds', yr: 'year',
  wat: 'what', wht: 'what', wen: 'when', hw: 'how', cud: 'could', shud: 'should', wud: 'would', gud: 'good', grt: 'great', luv: 'love', ppl: 'people', bro: '', sis: ''
};
const FILLER = /\b(lol|lmao|haha+|hehe+|hmm+|umm*|uhh*|erm|you know|kinda|sorta|literally|basically|actually|just)\b/gi;
const URGENT = /\b(as soon as possible|urgent(ly)?|right now|immediately|asap|quickly|quick(?! (?:call|chat|question|meeting|look|update|one|word|catch|check[- ]in|zoom|sync))|today|tonight|this morning|this evening|now please|rush|emergency|time sensitive|(?:this|it) (?:cannot|can't|can not) wait(?! to)|(?:we|i) can'?t wait any longer)\b/i;
const DEADLINE = /\b((?:the )?deadline is|no later than|not later than|on or before|by the \d{1,2}(?:st|nd|rd|th)\b|(?:this|next|coming) (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|today|tonight|tomorrow|this (week|weekend|morning|afternoon|evening)|next (week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|end of (the )?(day|week|month)|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|noon|morning|evening|\d{1,2}(st|nd|rd|th)?( of)?( \w+)?|\d{1,2}(:\d{2})? ?(am|pm))|before (monday|tuesday|wednesday|thursday|friday|saturday|sunday|the weekend|(the )?\d{1,2}(st|nd|rd|th)?)|(latest|by|before) (monday|tuesday|wednesday|thursday|friday|saturday|sunday) (morning|afternoon|evening|night|noon)|by (end|close) of (day|business|the day)|latest (monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight)|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?|(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(st|nd|rd|th)?)\b/i;
const PAYMENT = /\b(pay|paid|paying|payment|invoice|receipt|transfer|bank|refund|price|pricing|cost|fee|fees|quote|deposit|balance|budget|naira|dollars?|usd|ngn)\b/i;
const MEETING = /\b(call|meet|meeting|zoom|google meet|gmeet|whatsapp me|phone me|ring me|chat live|hop on|catch up)\b/i;
const FILES = /\b(link|drive|dropbox|wetransfer|attached|attachment|upload(ed)?|file|files|folder|footage|raw|assets|logo file|brand kit|i sent|i have sent|i've sent|sending you)\b/i;
const APPROVAL = /\b(approved?|(we|i) accept (this|it|the)|finali[sz]e it|(you can|go ahead and|please) (post|publish|print|upload) it|(post|publish) it|no changes (needed|required)|looks? (good|great|perfect)|good to go|go ahead|all good|happy with (it|this|that|them)|perfect as is|no changes|no more changes|(?:you can|please|go ahead and) go live|this is (?:the )?final(?: one| version)?|(?:we are|we're|i am|i'm) (?:okay|ok|fine|good) with (?:this|it|that|the (?:new |final |last )?(?:version|design|draft|video|edit))|signed off|sign off on (?:this|it))\b/i;
const THANKS = /\b(thank(s| you)?|appreciate(d)?|grateful|cheers)\b/i;
const QUESTION_START = /^(what|when|where|why|who|whom|which|how|is|are|am|was|were|do|does|did|can|could|will|would|should|shall|may|might|have|has|any)\b/i;
const IMPERATIVE = /^(add|change|remove|make|use|put|cut|trim|replace|fix|update|send|move|shorten|lengthen|increase|reduce|lower|raise|swap|include|delete|drop|try|edit|redo|reshoot|recolor|recolour|resize|crop|speed|slow|brighten|darken|boost|mute|insert|keep|switch|tweak|adjust|bring|show|hide|blur|zoom|center|centre|align|rename|export|share|resend|check|let me know|tell me|confirm)\b/i;

const POS = { beautifully: 2, wonderfully: 2, nicely: 1, liked: 1, enjoyed: 2, weldone: 2, love: 2, loved: 2, loving: 2, lovely: 2, great: 2, amazing: 3, awesome: 3, perfect: 3, excellent: 3, beautiful: 2, nice: 1, good: 1, happy: 2, glad: 2, impressed: 2, fantastic: 3, brilliant: 3, wonderful: 3, clean: 1, fire: 2, superb: 3, thanks: 1, thank: 1, exactly: 1, cool: 1, best: 2, excited: 2, stunning: 3, solid: 1, smooth: 1, sharp: 1, crisp: 1, wow: 2, incredible: 3, outstanding: 3, satisfied: 2, pleased: 2, helpful: 1, quick: 1, fast: 1, neat: 1, dope: 2, sweet: 1, like: 1, liked: 1, likes: 1, enjoy: 1, enjoyed: 2 };
const NEG = { bad: -2, poor: -2, wrong: -2, hate: -3, hated: -3, disappointed: -3, disappointing: -3, unhappy: -3, annoyed: -2, annoying: -2, frustrated: -3, frustrating: -3, late: -2, delay: -2, delayed: -2, slow: -1, ugly: -2, terrible: -3, awful: -3, worse: -2, worst: -3, confusing: -1, confused: -1, mistake: -1, mistakes: -1, error: -1, errors: -1, problem: -1, problems: -1, issue: -1, issues: -1, unacceptable: -3, waiting: -1, never: -1, nobody: -2, refund: -2, cancel: -2, angry: -3, upset: -3, sad: -2, worried: -2, concerned: -2, missing: -1, blurry: -1, boring: -2, off: 0, meh: -1, sloppy: -2, rushed: -2, unprofessional: -3, ignored: -3, ghosted: -3 };
const NEG_PHRASES = [[/\b(?:second|third|fourth|fifth|sixth|\w+th) time (?:i am|i'm|we are|we're|i have|we have) (?:asking|telling|sending|reminding|repeating|correcting|saying|complaining)\b|\bsame (?:correction|complaint|issue|problem) (?:again|over)?\b/i, -3], [/\b(?:been )?chasing (?:this|you|it|them|the team) for\b|\bfor over a (?:week|month)\b(?!.*\b(?:thank|great|love)\b)/i, -3], [/\btop[ -]?notch\b|\bfirst[ -]class\b|\bspot on\b|\bnailed it\b|\bon point\b/i, 3], [/\b(keep|keeps|kept) ignoring\b|\bignoring (my|our) (messages?|calls?|emails?)\b/i, -3], [/\btired of (reminding|asking|chasing|waiting|following up)\b/i, -3], [/\bunacceptable\b/i, -3], [/\bnot what (we|i) agreed\b/i, -3], [/\b(third|fourth|fifth|second) time (i am|i'm|we are|we're) (asking|telling)\b/i, -3], [/\b(nobody|no one|no body) (has )?(replied|responded|answered|is responding|is replying)\b/i, -3], [/\bwhy is (nobody|no one) (responding|replying|answering)\b/i, -3], [/\b(been|still) waiting (for|since) \w+/i, -1], [/\bwaiting for (three|two|four|five|\d+) days\b/i, -3], [/\blosing (money|customers|clients)\b/i, -3], [/\bnot happy with\b/i, -1], [/\bwell done\b|\bweldone\b|\bgreat job\b|\bgood job\b|\bnice work\b|\bexcellent work\b/i, 2], [/\byou (people|guys) are the best\b/i, 3], [/\bexactly what (we|i) wanted\b/i, 3], [/\bstill waiting\b/i, -3], [/\bno (reply|response|update)s?\b/i, -3], [/\bnot (what i|what we) (asked|wanted)\b/i, -3], [/\b(too|very) (long|slow|late)\b/i, -2], [/\bnot happy\b/i, -3], [/\bwhat'?s going on\b/i, -2], [/\bany update\b/i, -1]];
const NEGATORS = /^(not|no|never|don't|dont|isn't|isnt|wasn't|wasnt|didn't|didnt|doesn't|doesnt|hardly|barely|without|aren't|arent)$/i;
const BOOST = /^(very|really|so|super|extremely|totally|absolutely|truly|too)$/i;

// ---------- text helpers ----------
function stripEmoji(s) { return s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' '); }
function expandShorthand(s) {
  return s.replace(/[A-Za-z0-9']+/g, (w) => {
    const k = w.toLowerCase().replace(/'/g, '');
    if (!Object.prototype.hasOwnProperty.call(SHORTHAND, k)) return w;
    if (/^[A-Z]{2,}$/.test(w) && !['ASAP', 'PLS', 'PLZ', 'THX', 'FYI', 'BTW', 'IDK', 'TBH', 'OK', 'OKK', 'KK'].includes(w)) return w; // keep names like UR or IM in capitals
    return SHORTHAND[k];
  });
}
function tidy(s) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/([!?.,])\1+/g, '$1')
    .replace(/(\w)\1{2,}/g, '$1$1')             // sooooo -> soo
    .replace(/\bsoo\b/gi, 'so').replace(/\bpleasee\b/gi, 'please')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/\bi\b/g, 'I')
    .trim();
}
function cap(s) { s = String(s || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : s; }
function endDot(s) { s = String(s || '').trim().replace(/[\s,;:]+$/, ''); return /[.!?]$/.test(s) ? s.replace(/[!]+$/, '.') : s + '.'; }
function sentences(s) {
  return sentences0(s).flatMap((x) => { // "After showing it to my staff can you make the colours brighter": the lead-in and the request are two parts
    const m = x.match(/^(.{12,}?)\s+(?:so\s+|then\s+)?((?:can|could|would|will) you\b.+|I(?:'d| would) like\b.+|we(?:'d| would) like\b.+|I (?:need|want) you to\b.+|(?:I|we)(?:'d| would) like you to\b.+|(?:kindly|please)\s+[a-z]+\b.+|we (?:want|need)\s+(?!it\b|this\b|that\b|them\b).+)$/i);
    const lead = x.match(/^((?:ahead of|after|before|because|since|following|now that|seeing as|seeing that|given that|once|when|while|as|for|with|just so you know)\b.{6,}?)\s+((?:i (?:want|need) you to|we (?:want|need) you to|kindly|please|add|change|remove|make|use|put|send|update|fix|swap|replace|include|resize|move|shorten|create|design|edit|post|bring|reduce|increase|lower|crop|delete)\b.+)$/i);
    if (!m && lead && lead[2].trim().split(/\s+/).length >= 2 && !/^as soon as possible\b/i.test(lead[1])) return [lead[1], lead[2]];
    return m && m[1].split(/\s+/).length >= 3 && !/\b(and|or|if|when|that|whether|asked|asking|wondering|can you|could you|would you|will you|can we|could we|you)$/i.test(m[1]) ? [m[1], m[2]] : [x];
  });
}
function sentences0(s) {
  return s.split(/(?<=[.!?])\s+|\n+|,?\s+and\s+(?=(?:which|who|what|when|where|why|how|is|are|do|does|did|has|have|can|could)\b[^.!?]*\?)|,?\s+and\s+(?=(?:which|who|what|when|where|why|how)\s+(?:is|are|will|would|do|does|did|can|could|has|have|of|many|much|long)\b[^.!?]*$)|[,;]\s*(?=(?:can|could|would|will|please|kindly|also)\s)|\s+(?:and|but|so)\s+(?=(?:can|could|would)\s+(?:you|we|u)\b)|,?\s+(?:and|but|so)\s+(?=(?:add|change|remove|make|use|put|send|update|fix|swap|replace|include|resize|shorten|reduce|increase|lower|crop|delete)\s+(?:the|our|my|a|an|it|this|that|some|more|their)\b)|,?\s+(?:and|but|so)\s+(?=(?:please|kindly|we need|we want|i need|i want|i would like|i'd like|we would like|we'd like|can you|could you|help us|what|when|where|how|is|are|did|do|does|have|has|who|why)\b)|,\s+(?=(?:we need|we want|i need|help us|what|when|where|how|did|who|why)\b)/i)
    .map((x) => (x || '').trim()).filter((x) => x && /[a-z0-9]/i.test(x) && !/^(can|could|would|will|please|kindly|also|and|but|so)$/i.test(x));
}
// first person (client) -> third person, so the admin reads "their logo"
function swapPronouns(s) {
  const map = [
    [/\bI am\b/g, 'they are'], [/\bI'm\b/gi, "they're"], [/\bI was\b/g, 'they were'], [/\bI've\b/gi, "they've"], [/\bI'd\b/gi, "they'd"], [/\bI'll\b/gi, "they'll"],
    [/\bI\b/g, 'they'], [/\bme\b/gi, 'them'], [/\bmy\b/gi, 'their'], [/\bmine\b/gi, 'theirs'], [/\bmyself\b/gi, 'themselves'],
    [/\bwe're\b/gi, "they're"], [/\bwe've\b/gi, "they've"], [/\bwe'd\b/gi, "they'd"], [/\bwe'll\b/gi, "they'll"], [/\bwe\b/gi, 'they'], [/\bour\b/gi, 'their'], [/\bours\b/gi, 'theirs'], [/\bus\b/gi, 'them'], [/\bourselves\b/gi, 'themselves']
  ];
  let out = s;
  map.forEach(([re, rep]) => { out = out.replace(re, rep); });
  return out.replace(/\bthey has\b/g, 'they have').replace(/\bthey does\b/g, 'they do').replace(/\bthey doesn't\b/g, "they don't").replace(/\bthey is\b/g, 'they are').replace(/\bthey wasn't\b/g, "they weren't");
}
function stripUrgencyWords(s) {
  return s.replace(/\b(as soon as possible|asap|urgently|urgent|right now|immediately|quickly|now please)\b/gi, '').replace(/\bplease\b/gi, '').replace(/\bkindly\b/gi, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,]+|[\s,]+$/g, '');
}
function mentions(s) {
  const out = []; const re = /\b(video|design|week|reel|thumbnail|poster|flyer|banner|logo|post|story|carousel)\s*#?\s*(\d{1,3})\b/gi; let m;
  while ((m = re.exec(s))) out.push(cap(m[1].toLowerCase()) + ' ' + m[2]);
  return Array.from(new Set(out)).slice(0, 6);
}

// ---------- mood ----------
function moodScore(text) {
  const t = text.toLowerCase();
  let score = 0;
  const words = t.replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  words.forEach((w, i) => {
    let v = POS[w] || NEG[w] || 0; if (!v) return;
    const prev = words.slice(Math.max(0, i - 3), i);
    if (prev.some((p) => NEGATORS.test(p))) v = -v * 0.8;
    if (prev.length && BOOST.test(prev[prev.length - 1])) v *= 1.5;
    score += v;
  });
  NEG_PHRASES.forEach(([re, v]) => { if (re.test(t)) score += v; });
  if (/!/.test(text) && score) score *= 1.2;
  return Math.round(score * 10) / 10;
}
function moodLabel(score) {
  if (score >= 1.5) return 'happy';
  if (score <= -3) return 'upset';
  if (score < -0.5) return 'concerned';
  return 'neutral';
}

// ---------- one sentence -> one short line ----------
function rewriteSentence(raw) {
  let s = raw.replace(/^[\s,;:-]+/, '').trim();
  s = s.replace(/^(and|also|plus|oh|so|well|ok(ay)?|alright|right)[,\s]+/i, '').trim();
  if (!s) return null;
  if (!/\?\s*$/.test(s) && /^(?:once|when|whenever|while|as soon as)\s+(?:you|u|we|they|the team|your team)\b/i.test(s) && s.split(/\s+/).length <= 10) return null; // "when you are free" / "once you get a moment": timing, not a question
  const isQ = /\?$/.test(s) || QUESTION_START.test(s);
  let m;
  if (/^(?:(?:right\s+)?now|asap|as soon as possible|urgently|immediately|today if possible)(?:\s+(?:please|pls|o|oo|abeg))*[.!]*$/i.test(s)) return { kind: 'info', line: 'Says it is urgent.' };
  if (/^(?:there|team|guys|all|everyone|o|oo|sir|ma|madam|boss)[.!]*$/i.test(s)) return null; // what is left of "hi there" / "hello team"
  // "please treat this as urgent / it is very urgent" -> the urgency itself, not a job to do
  if (/^(?:(?:please|pls|kindly)\s+)?(?:treat|handle|take)\s+(?:this|it|the job|the work)\s+(?:as|like)\s+(?:an?\s+)?(?:very\s+)?(?:urgent|a priority|priority|top priority|an emergency|emergency)(?:\s+(?:o|oo|please|pls|matter|one))*[.!]*$/i.test(s) || /^(?:it|this)\s+is\s+(?:very\s+|really\s+|extremely\s+)?(?:urgent|a priority|an emergency)(?:\s+(?:o|oo|please|pls))*[.!]*$/i.test(s)) return { kind: 'info', line: /priority/i.test(s) ? 'Says it is a priority.' : 'Says it is urgent.' };

  // polite requests: "can you / could you / would you / can we ..."
  if ((m = s.match(/^(?:please\s+)?(?:can|could|would|will)\s+(?:you|y'?all|your team|the team|we|i)\s+(?:please\s+|kindly\s+)?(?:help\s+(?:me|us)\s+)?(.+?)\??$/i)) && !/^(be|get it|have it|it be)\b/i.test(m[1]) && !/^(see|know|check if|tell if)\b/i.test(m[1])) {
    return { kind: 'request', line: 'Asks you to ' + swapPronouns(stripUrgencyWords(m[1])) };
  }
  if ((m = s.match(/^(?:please|kindly)\s+(.+)$/i))) return { kind: 'request', line: 'Asks you to ' + swapPronouns(stripUrgencyWords(m[1])) };
  if ((m = s.match(/^I(?:'d| would)\s+(?:really\s+)?(?:like|love|prefer)\s+(?:it\s+if\s+you\s+(?:could\s+|would\s+|can\s+)?|you\s+to\s+|if\s+you\s+(?:could\s+|would\s+|can\s+)?|to\s+)?(.+)$/i))) {
    const rest = swapPronouns(stripUrgencyWords(m[1]));
    return { kind: 'request', line: /you\s+to|if\s+you/i.test(s) ? 'Asks you to ' + rest : 'Would like ' + rest };
  }
  if ((m = s.match(/^help\s+(?:me|us)\s+(?:to\s+)?(.+)$/i))) return { kind: 'request', line: 'Asks you to ' + swapPronouns(stripUrgencyWords(m[1])) };
  if ((m = s.match(/^we(?:'d| would)\s+(?:really\s+)?(?:like|love|prefer)\s+(?:you\s+to\s+|it\s+if\s+you\s+(?:could\s+)?|to\s+)?(.+)$/i))) return { kind: 'request', line: 'Would like ' + swapPronouns(stripUrgencyWords(m[1])) };
  if ((m = s.match(/^we\s+(?:really\s+|also\s+|still\s+)?(want|need)\s+(?:you\s+to\s+)?(?!to\b)(.+)$/i)) && !/^(it|this|that|them)\s+(by|before|latest|on|for)\b/i.test(m[2])) {
    const rest = swapPronouns(stripUrgencyWords(m[2]));
    return { kind: 'request', line: /you\s+to/i.test(s) ? 'Asks you to ' + rest : (m[1].toLowerCase() === 'need' ? 'Needs ' : 'Wants ') + rest };
  }
  if ((m = s.match(/^I\s+(?:really\s+)?(want|need)\s+(?:you\s+to\s+)?(.+)$/i))) {
    const rest = swapPronouns(stripUrgencyWords(m[2]));
    return { kind: 'request', line: /you\s+to/i.test(s) ? 'Asks you to ' + rest : (m[1].toLowerCase() === 'need' ? 'Needs ' : 'Wants ') + rest };
  }
  if ((m = s.match(/^(?:is it possible|would it be possible|any chance)\s+(?:to|that|you could|we could)?\s*(.+?)\??$/i))) {
    return { kind: 'request', also: /\?\s*$/.test(s) || /^(?:is|would) it be possible|^is it possible/i.test(s) ? 'question' : undefined, line: 'Asks if you can ' + swapPronouns(stripUrgencyWords(m[1])) };
  }
  if ((m = s.match(/^let'?s\s+(.+)$/i))) return { kind: 'request', line: 'Suggests you ' + swapPronouns(stripUrgencyWords(m[1])) };
  if (IMPERATIVE.test(s) && !isQ) return { kind: 'request', line: 'Asks you to ' + swapPronouns(stripUrgencyWords(s.charAt(0).toLowerCase() + s.slice(1))) };

  if (isQ) {
    let q = swapPronouns(stripUrgencyWords(s)).replace(/\?*$/, '?');
    q = q.charAt(0).toLowerCase() + q.slice(1);
    return { kind: 'question', line: 'Asks: ' + q };
  }

  const score = moodScore(s);
  if (APPROVAL.test(s) && score >= 0) return { kind: 'approval', line: 'Says ' + swapPronouns(s.charAt(0).toLowerCase() + s.slice(1)) };
  if (/^(thank(s| you)?( so much| a lot| very much)?|appreciate (it|this|you)|cheers|much appreciated)[.!]*$/i.test(s)) return { kind: 'thanks', line: 'Says thank you' };
  if (/^(okay|ok|alright|noted|sure|got it|cool|fine|great|perfect|yes|no problem|understood|will do)[.!]*$/i.test(s)) return { kind: 'ack', line: 'Acknowledges (' + s.replace(/[.!]+$/, '').toLowerCase() + ')' };
  if (/^(hi|hello|hey|good (morning|afternoon|evening)|greetings)\b[\s\w,!.]*$/i.test(s) && s.split(/\s+/).length <= 4) return null;

  // statements: report them in the third person
  let st = swapPronouns(s);
  st = st.charAt(0).toLowerCase() + st.slice(1);
  if (/^(seeing|given|considering|following|regarding|concerning)\b/.test(st)) return { kind: 'info', line: 'Says: ' + st };
  if (/^(still |just |really |now )?[a-z]+ing\b/.test(st) && !/^(nothing|something|everything|anything|morning|evening|thing)\b/.test(st)) return { kind: score < -0.5 ? 'concern' : score >= 1.5 ? 'praise' : 'info', line: 'Says they are ' + st };
  if (/^they\b/.test(st)) return { kind: score < -0.5 ? 'concern' : score >= 1.5 ? 'praise' : 'info', line: 'Says ' + st };
  return { kind: score < -0.5 ? 'concern' : score >= 1.5 ? 'praise' : 'info', line: 'Says: ' + st };
}

// ---------- public: analyse one client message ----------
function analyzeMessage(msg) {
  if (msg && msg.text) msg = Object.assign({}, msg, { text: require('./text-fix.js').fix(msg.text) });
  const voice = !!(msg && msg.voiceUrl);
  const original = String((msg && msg.text) || '');
  const out = { rephrase: '', tags: [], mood: 'neutral', score: 0, urgent: false, deadline: '', mentions: [] };
  if (!original.trim()) {
    if (voice) {
      const sec = Math.round(msg.voiceSec || 0);
      out.rephrase = `Sent a voice note${sec ? ` (${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')})` : ''}. Listen to it in the thread.`;
      out.tags = ['voice'];
    }
    return out;
  }
  let text = tidy(expandShorthand(stripEmoji(original)));
  text = text.replace(FILLER, '').replace(/\s{2,}/g, ' ').trim();
  // greetings and sign offs
  text = text.replace(/^(hi|hello|hey|hiya|yo|greetings|morning|good (morning|afternoon|evening|day)|evening|afternoon|dear)\b(\s+[A-Za-z]+){0,3}\s*[,!.]+\s*/i, '').replace(/^(?:hi|hello|hey|hiya|yo|greetings|morning|evening|afternoon|good (?:morning|afternoon|evening|day)|dear)(?:\s+(?:o|oo|team|guys|all|everyone|there|sir|ma|madam|boss|first digitals|fd|people))*[\s,!.]+(?=(?:can|could|would|will|please|pls|kindly|have|has|is|are|did|do|does|when|what|where|why|how|who|we|i|my|our|the|this|it|so|just|make|add|change|send|swap|fix|use|remove|resize|ahead|following|now that|after|before|since|as|because|for|with|thanks|thank|great|excellent|well done)\b)/i, '').replace(/^(hi|hello|hey|hiya|yo|good (morning|afternoon|evening))\b[\s,!.]*/i, '');
  // pleasantries carry no action
  text = text.replace(/(^|[.!?]\s*)(i )?(hope|trust) (you are|you're|you guys are|all is|everything is) (well|good|fine|okay|doing (well|good|great))[^.!?]*[.!?]?/gi, '$1').replace(/(^|[.!?]\s*)how are you( doing| all)?( today)?\?/gi, '$1').trim();
  const thanked = THANKS.test(text);
  text = text.replace(/[,.!\s]*(thanks|thank you|cheers|regards|best regards|kind regards)( so much| a lot)?[.!]*\s*$/i, '').trim() || (thanked ? 'thank you' : '');

  const moodText = original.replace(/^\s*(?:good (?:morning|afternoon|evening|day)|good day)\b[\s,!.]*/i, '');
  out.score = moodScore(moodText);
  out.mood = moodLabel(out.score);
  // "today" / "this morning" only make it urgent when they are about the work, not a past event ("we had a board meeting today")
  const SOFT = /\b(today|tonight|this morning|this evening|quick|quickly)\b/i; const PAST = /\b(had|was|were|did|went|came|saw|looked|showed|told|said|called|met|watched|visited)\b/i;
  out.urgent = (URGENT.test(original) && (sentences(original).some((x) => URGENT.test(x) && (!SOFT.test(x) || x.replace(SOFT, '').match(URGENT) || !PAST.test(x))))) || (/!{3,}/.test(original) && out.score <= 0);
  const dl = original.match(DEADLINE); if (dl) out.deadline = dl[0].replace(/\s+/g, ' ').trim();
  out.mentions = mentions(original);

  const parts = sentences(text).map(rewriteSentence).filter(Boolean);
  const kinds = new Set(parts.map((p) => p.kind)); parts.forEach((p) => { if (p.also) kinds.add(p.also); });
  // most useful lines first: asks, questions, concerns, then the rest
  const order = { request: 0, question: 1, concern: 2, approval: 3, praise: 4, info: 5, thanks: 6, ack: 7 };
  const picked = parts.slice().sort((a, b) => order[a.kind] - order[b.kind]).slice(0, 3);
  let lines = picked.map((p) => endDot(cap(p.line.replace(/\s{2,}/g, ' '))));
  if (parts.length > 3) lines.push(`Plus ${parts.length - 3} more point${parts.length - 3 > 1 ? 's' : ''} in the full message.`);
  if (thanked && !kinds.has('thanks') && lines.length) lines.push('Says thank you.');
  if (!lines.length) lines = [thanked ? 'Says thank you.' : 'Short message, nothing to action.'];
  if (voice) lines.push('Also sent a voice note.');
  out.rephrase = lines.join(' ').replace(/\s+\./g, '.').replace(/\.\./g, '.');

  const tags = [];
  if (kinds.has('request')) tags.push('request');
  if (kinds.has('question')) tags.push('question');
  if (out.urgent) tags.push('urgent');
  if (out.deadline) tags.push('deadline');
  if (kinds.has('approval') || APPROVAL.test(original)) tags.push('approval');
  const sentScores = sentences(moodText).map((x) => moodScore(x)); // one strong line counts, even in a long mixed message
  if (kinds.has('concern') || out.mood === 'upset' || out.mood === 'concerned' || sentScores.some((v) => v <= -2.5)) tags.push('concern');
  if (kinds.has('praise') || out.mood === 'happy' || (!['upset'].includes(out.mood) && sentScores.some((v) => v >= 2))) tags.push('praise');
  if (PAYMENT.test(original)) tags.push('payment');
  if (MEETING.test(original)) tags.push('meeting');
  if (FILES.test(original) || /https?:\/\//i.test(original)) tags.push('files');
  if (voice) tags.push('voice');
  out.tags = Array.from(new Set(tags));
  return out;
}

// ---------- public: digest of one client's thread ----------
function ago(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) { const mm = Math.max(m, 1); return `${mm} minute${mm === 1 ? '' : 's'}`; }
  const h = Math.round(m / 60); if (h < 48) return `${h} hour${h === 1 ? '' : 's'}`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'}`;
}
const MOOD_WORDS = { happy: 'happy', neutral: 'calm', concerned: 'a little concerned', upset: 'upset' };

function digestThread(messages, firstName, now = Date.now()) {
  const name = firstName || 'The client';
  const all = (messages || []).filter((m) => m && (m.text || m.voiceUrl || m.from === 'system'));
  const client = all.filter((m) => m.from === 'client');
  const out = { summary: '', needsReply: false, pending: 0, waitingSince: null, waitingFor: '', mood: 'neutral', trend: 'steady', openAsks: [], flags: [], topics: {}, counts: { client: client.length, admin: all.filter((m) => m.from === 'admin').length, voice: client.filter((m) => m.voiceUrl).length } };
  if (!client.length) { out.summary = `No messages from ${name} yet.`; return out; }

  let lastAdmin = -1;
  all.forEach((m, i) => { if (m.from === 'admin') lastAdmin = i; });
  // system notes only need a reply when the client asked to keep working together
  const pending = all.slice(lastAdmin + 1).filter((m) => m.from === 'client' || (m.from === 'system' && m.kind === 'continue'));
  const pendingClient = pending.filter((m) => m.from === 'client');
  out.pending = pending.length;
  out.needsReply = pending.length > 0;
  if (pending.length) { out.waitingSince = pending[0].at; out.waitingFor = ago(now - new Date(pending[0].at).getTime()); }

  const analysed = client.map((m) => ({ m, a: analyzeMessage(m) }));
  analysed.forEach(({ a }) => a.tags.forEach((t) => { out.topics[t] = (out.topics[t] || 0) + 1; }));

  // mood: recent messages weigh more
  const recent = analysed.slice(-8), earlier = analysed.slice(-16, -8);
  const avg = (list) => list.length ? list.reduce((n, x) => n + x.a.score, 0) / list.length : 0;
  const rAvg = avg(recent);
  out.mood = moodLabel(rAvg * 1.2);
  if (earlier.length >= 2) { const d = rAvg - avg(earlier); out.trend = d > 0.8 ? 'improving' : d < -0.8 ? 'dropping' : 'steady'; }

  // open asks = requests and questions since your last reply
  const pendingIds = new Set(pendingClient.map((m) => m.id));
  analysed.filter(({ m }) => pendingIds.has(m.id)).forEach(({ m, a }) => {
    if (a.tags.includes('request') || a.tags.includes('question') || a.tags.includes('voice') || a.tags.includes('concern')) out.openAsks.push({ id: m.id, at: m.at, text: a.rephrase, urgent: a.urgent, deadline: a.deadline });
  });
  pending.filter((m) => m.from === 'system').forEach((m) => out.openAsks.push({ id: m.id, at: m.at, text: m.text, urgent: false, deadline: '' }));

  const pendAn = analysed.filter(({ m }) => pendingIds.has(m.id)).map((x) => x.a);
  if (pendAn.some((a) => a.urgent)) out.flags.push('urgent');
  const dls = pendAn.map((a) => a.deadline).filter(Boolean); if (dls.length) out.flags.push('deadline: ' + dls[dls.length - 1]);
  if (pendAn.some((a) => a.tags.includes('payment'))) out.flags.push('payment');
  if (pendAn.some((a) => a.tags.includes('meeting'))) out.flags.push('wants a call');
  if (pendAn.some((a) => a.tags.includes('voice'))) out.flags.push('voice note to listen to');

  // summary in plain words
  const bits = [];
  if (out.needsReply) {
    bits.push(`${name} has ${pending.length === 1 ? 'one message' : pending.length + ' messages'} waiting for your reply (${out.waitingFor}).`);
    if (out.openAsks.length) {
      const main = out.openAsks.find((a) => a.urgent) || out.openAsks.find((a) => /^Asks/.test(a.text)) || out.openAsks[out.openAsks.length - 1];
      const t = main.text.replace(/\.$/, '');
      bits.push(`Main point: ${t.charAt(0).toLowerCase() + t.slice(1)}${main.urgent ? ' (marked urgent)' : ''}.`);
      if (out.openAsks.length > 1) bits.push(`${out.openAsks.length - 1} more open point${out.openAsks.length > 2 ? 's' : ''} below.`);
    }
  } else {
    bits.push(`You are up to date with ${name}.`);
    const last = analysed[analysed.length - 1];
    if (last) { const t = last.a.rephrase.replace(/\.$/, ''); bits.push(`Their last message: ${t.charAt(0).toLowerCase() + t.slice(1)}.`); }
  }
  bits.push(`Mood lately: ${MOOD_WORDS[out.mood]}${out.trend !== 'steady' ? ', ' + out.trend : ''}.`);
  const praise = out.topics.praise || 0, concern = out.topics.concern || 0;
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (client.length >= 4) bits.push(`Across ${client.length} messages: ${pl(out.topics.request || 0, 'request', 'requests')}, ${pl(out.topics.question || 0, 'question', 'questions')}, ${praise} positive, ${pl(concern, 'with a concern', 'with concerns')}.`);
  out.summary = bits.join(' ');
  return out;
}


// ---------- public: what the chats say about one project (for the report) ----------
// Reads only this project's messages and the titles of its deliverables.
function snippet(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; }
function projectChat(messages, items, forAdmin) {
  const all = (messages || []).filter((m) => m && m.from !== 'system');
  const client = all.filter((m) => m.from === 'client');
  const out = { messages: all.length, fromClient: client.length, fromStudio: all.length - client.length, voiceNotes: client.filter((m) => m.voiceUrl).length,
    requests: 0, questions: 0, praise: 0, concerns: 0, filesShared: 0, answered: 0, open: 0, discussed: [], asks: [], highlights: [], summary: '' };
  if (!all.length) { out.summary = 'No messages were exchanged on this project.'; return out; }
  const titles = (items || []).map((i) => ({ id: i.id, title: String(i.title || ''), low: String(i.title || '').toLowerCase() })).filter((x) => x.low);
  const talk = {};
  const bump = (title) => { talk[title] = (talk[title] || 0) + 1; };
  const replyTimes = [];
  all.forEach((m, idx) => {
    const t = String(m.text || '').toLowerCase();
    const named = new Set();
    if (m.ref && m.ref.itemTitle) named.add(m.ref.itemTitle);
    titles.forEach((x) => { if (t && new RegExp('\\b' + x.low.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t)) named.add(x.title); });
    named.forEach(bump);
    if (m.from !== 'client') return;
    const a = analyzeMessage(m);
    const reply = all.slice(idx + 1).find((x) => x.from === 'admin');
    if (reply) replyTimes.push(Date.parse(reply.at) - Date.parse(m.at));
    if (a.tags.includes('request')) out.requests++;
    if (a.tags.includes('question')) out.questions++;
    if (a.tags.includes('files')) out.filesShared++;
    if (a.tags.includes('praise')) out.praise++;
    if (a.tags.includes('concern')) out.concerns++;
    const isAsk = a.tags.includes('request') || a.tags.includes('question') || a.tags.includes('concern');
    if (isAsk) {
      if (reply) out.answered++; else out.open++;
      const about = (m.ref && m.ref.itemTitle) || Array.from(named)[0] || '';
      const ask = { at: m.at, text: m.text ? snippet(m.text, 170) : 'Voice note', about, answered: !!reply };
      if (forAdmin) { ask.short = a.rephrase; ask.urgent = a.urgent; }
      out.asks.push(ask);
    }
    if (m.text && a.score >= 1.5 && !a.tags.includes('concern')) out.highlights.push({ at: m.at, text: snippet(m.text, 170), score: a.score, about: (m.ref && m.ref.itemTitle) || Array.from(named)[0] || '' });
  });
  out.asks = out.asks.slice(-8);
  out.highlights = out.highlights.sort((x, y) => y.score - x.score).slice(0, 3).map((h) => ({ at: h.at, text: h.text, about: h.about }));
  out.discussed = Object.keys(talk).map((k) => ({ title: k, count: talk[k] })).sort((x, y) => y.count - x.count).slice(0, 5);
  const asked = out.requests + out.questions + out.concerns;
  const bits = [`${all.length} message${all.length === 1 ? '' : 's'} on this project${out.voiceNotes ? `, including ${out.voiceNotes} voice note${out.voiceNotes === 1 ? '' : 's'}` : ''}.`];
  if (asked) bits.push(`${forAdmin ? 'They' : 'You'} raised ${asked} point${asked === 1 ? '' : 's'} in the chat (${[out.requests ? `${out.requests} request${out.requests === 1 ? '' : 's'}` : '', out.questions ? `${out.questions} question${out.questions === 1 ? '' : 's'}` : '', out.concerns ? `${out.concerns} concern${out.concerns === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}), and ${out.open ? `${out.answered} ${out.answered === 1 ? 'has' : 'have'} a reply so far` : 'every one got a reply'}.`);
  if (out.discussed.length) bits.push(`Most talked about: ${out.discussed.slice(0, 3).map((d) => d.title).join(', ')}.`);
  if (out.praise) bits.push(`${out.praise} message${out.praise === 1 ? '' : 's'} with positive feedback.`);
  out.summary = bits.join(' ');
  if (forAdmin) {
    const d = digestThread(all, 'They');
    out.mood = d.mood; out.trend = d.trend;
    out.avgReplyHours = replyTimes.length ? Math.round((replyTimes.reduce((x, y) => x + y, 0) / replyTimes.length / 3600000) * 10) / 10 : null;
  }
  return out;
}


// ---------- public: summary of a live call from its captions ----------
// Gets only the caption lines of one call (who spoke, the words, the time).
const STOP = new Set('the a an and or but so to of in on at for with from by is are was were be been being am i you he she it we they me him her us them my your his its our their this that these those there here what which who whom whose when where why how all any both each few more most other some such no nor not only own same than too very can will just do does did done have has had having would could should may might must shall into over under again further then once about above below up down out off also yeah yes okay ok oh um uh like know think going get got gonna want wanna really well right now see thing things lot one two make sure let us let\'s that\'s it\'s don\'t i\'m you\'re we\'re they\'re i\'ll we\'ll can\'t need needs want wants please could would maybe'.split(' '));
function callSummary(lines, firstName, durationSec) {
  const name = firstName || 'The client';
  const all = (lines || []).filter((l) => l && l.text);
  const out = { needs: [], questions: [], deadlines: [], concerns: [], mentions: [], keywords: [], mood: 'neutral', talkShare: null, lines: all.length, clientLines: 0, summary: '' };
  if (!all.length) { out.summary = 'No captions were captured on this call.'; return out; }
  // join short caption pieces from the same person into turns
  const turns = [];
  all.forEach((l) => {
    const last = turns[turns.length - 1];
    if (last && last.who === l.who && Date.parse(l.at) - Date.parse(last.end) < 25000 && last.text.length < 600) { last.text += (/[.!?]$/.test(last.text) ? ' ' : '. ') + l.text; last.end = l.at; }
    else turns.push({ who: l.who, text: l.text, at: l.at, end: l.at });
  });
  const words = (t) => (String(t).toLowerCase().match(/[a-z][a-z']+/g) || []);
  const cw = all.filter((l) => l.who === 'client').reduce((n, l) => n + words(l.text).length, 0);
  const aw = all.filter((l) => l.who !== 'client').reduce((n, l) => n + words(l.text).length, 0);
  out.clientLines = all.filter((l) => l.who === 'client').length;
  if (cw + aw) out.talkShare = Math.round((cw / (cw + aw)) * 100);
  // every caption line from the client is read on its own, so each ask stays separate
  const client = all.filter((l) => l.who === 'client').map((l) => ({ who: l.who, text: l.text, at: l.at }));
  const seen = new Set(); const scores = [];
  const freq = {};
  client.forEach((t) => {
    const a = analyzeMessage({ text: t.text });
    scores.push(a.score);
    a.mentions.forEach((m) => { if (!out.mentions.includes(m)) out.mentions.push(m); });
    if (a.deadline && !out.deadlines.includes(a.deadline)) out.deadlines.push(a.deadline);
    const line = a.rephrase.replace(/\s*Plus \d+ more points? in the full message\.?/, '').trim();
    const key = line.toLowerCase();
    if (a.urgent) out.urgent = true;
    if (a.tags.includes('request') && !seen.has(key)) { seen.add(key); out.needs.push({ text: line, at: t.at, urgent: a.urgent }); }
    else if (a.tags.includes('question') && !seen.has(key)) { seen.add(key); out.questions.push({ text: line, at: t.at }); }
    if (a.tags.includes('concern') && !seen.has('c' + key)) { seen.add('c' + key); out.concerns.push({ text: line, at: t.at }); }
    words(t.text).forEach((w) => { if (w.length > 3 && !STOP.has(w)) freq[w] = (freq[w] || 0) + 1; });
  });
  out.needs = out.needs.slice(0, 10); out.questions = out.questions.slice(0, 8); out.concerns = out.concerns.slice(0, 5); out.mentions = out.mentions.slice(0, 8); out.deadlines = out.deadlines.slice(0, 5);
  out.keywords = Object.keys(freq).filter((w) => freq[w] >= 2).sort((a, b) => freq[b] - freq[a]).slice(0, 8);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  out.mood = moodLabel(avg * 1.2);
  const bits = [];
  const m = Math.round((durationSec || 0) / 60);
  bits.push(!durationSec ? 'Call notes.' : m < 1 ? 'Short call, under a minute.' : `${m} minute call.`);
  if (!client.length) bits.push(`No captions came from ${name}'s side, so this only covers what you said.`);
  const plain = (t) => { const x = t.replace(/^(Asks you to|Needs|Wants|Would like)\s+/i, '').replace(/\.$/, ''); return x.charAt(0).toLowerCase() + x.slice(1); };
  if (out.needs.length) bits.push(`What ${name} needs: ${out.needs.slice(0, 4).map((n) => plain(n.text)).join('; ')}.`);
  if (out.urgent) bits.push('Something was called urgent.');
  if (out.questions.length) bits.push(`${out.questions.length} question${out.questions.length === 1 ? '' : 's'} to follow up.`);
  if (out.deadlines.length) bits.push(`Timing mentioned: ${out.deadlines.join(', ')}.`);
  if (out.mentions.length) bits.push(`Talked about ${out.mentions.join(', ')}.`);
  if (client.length) bits.push(`Mood: ${MOOD_WORDS[out.mood]}.`);
  if (out.talkShare != null) bits.push(`${name} spoke ${out.talkShare}% of the time.`);
  out.summary = bits.join(' ');
  return out;
}

module.exports = { analyzeMessage, digestThread, projectChat, callSummary, _moodScore: moodScore };
