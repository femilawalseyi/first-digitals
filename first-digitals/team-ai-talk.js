'use strict';
// Workers' AI: everyday conversation. Free and built in, no outside AI.
// The work answers (plan, due times, clients, policy...) live in team-ai.js. This file makes the AI talk like a person
// around them: greetings, how are you, tired / stressed / happy, "I'm done", "brb", jokes, the date and time, and it
// remembers the last few turns so "explain that again", "yes", "no, I mean the wedding video" and "what did I ask?" work.
// Each kind has example sentences; the meaning reader (team-ai-meaning.js) learns them as "talk_<kind>", and training
// packs can add more examples for any talk kind without a code change.

const TZ = 'Africa/Lagos';

// ---------- example sentences per kind (the meaning reader compares new messages with these) ----------
const KINDS = {
  greet: ['hi', 'hello', 'hey there', 'good morning', 'good afternoon', 'good evening', 'morning all', 'hello FD', 'hi there, good day', 'hey, morning to you', 'top of the morning', 'greetings', 'good day sir', 'hey hey', 'hi boss'],
  howareyou: ['how are you', 'how are you doing', 'how is your day going', 'what is up', 'how far', 'how is it going', 'are you doing okay', 'how have you been', 'how is life', 'how are things on your side', 'hope you are fine', 'how is your morning'],
  fine: ['I am fine', 'I am good, thanks', 'doing well', 'I am okay', 'all good here', 'not bad', 'I am great', 'I dey fine', 'fine thank you', 'I am alright'],
  tired: ['I am tired', 'I am so tired today', 'I did not sleep well', 'I am exhausted', 'I need to sleep', 'I am feeling sleepy', 'I am worn out', 'I am drained', 'I have no energy today', 'I stayed up all night', 'I am weak today'],
  stressed: ['I am stressed', 'I am overwhelmed', 'I have too much work', 'this client is stressing me', 'I am under pressure', 'this job is too much for me', 'everything is piling up', 'I am frustrated', 'this is too much', 'I am losing my mind with this project', 'my head is hot'],
  sad: ['I feel like quitting', 'I am not happy', 'I am feeling down', 'I do not feel like working today', 'I want to resign', 'I am discouraged', 'nobody values my work', 'I feel sad today', 'I am not motivated', 'I am bored of this job', 'I feel useless'],
  happy: ['I am happy today', 'we got a new client', 'the client loved my work', 'good news', 'I am excited', 'today is a good day', 'I got paid', 'my work was approved', 'I am in a great mood', 'we won the pitch'],
  done: ['I just finished the edit', 'I am done with the video', 'I have completed the design', 'finally finished', 'the flyer is ready', 'I have finished my work for today', 'I wrapped up the project', 'I just completed the task'],
  busy: ['I am busy right now', 'I am in a meeting', 'please do not disturb me', 'I am on a call', 'I am tied up at the moment', 'I am not available now', 'I am occupied with something', 'I will be in a meeting for an hour'],
  away: ['I am going for lunch', 'brb', 'be right back', 'I will be back in 30 minutes', 'let me step out', 'I am going out for a bit', 'give me a few minutes', 'I am going to eat', 'stepping away for a moment', 'I will check back later'],
  back: ['I am back', 'back now', 'I have returned', 'back from lunch', 'I am here again', 'okay I am back online'],
  sorry: ['sorry for the late reply', 'sorry I was busy', 'apologies for the delay', 'sorry about earlier', 'my bad', 'forgive me for not replying', 'sorry I missed your message'],
  newhere: ['I am new here', 'please be patient with me, I am new', 'it is my first day', 'I just joined the team', 'I am still learning how things work', 'this is my first week'],
  thanks: ['thank you', 'thanks a lot', 'thanks, that helps', 'I appreciate it', 'thank you so much', 'nice one, thanks', 'much appreciated'],
  praise: ['you are helpful', 'you are smart', 'good job', 'well done', 'you are the best', 'that was very useful', 'I like you', 'you are doing great'],
  confused: ['you do not understand what I am saying', 'that is not what I asked', 'that is wrong', 'you are not getting me', 'that makes no sense', 'you are useless', 'wrong answer', 'that is not it', 'you misunderstood me'],
  repeat: ['can you explain that again', 'what do you mean', 'say that again', 'I do not understand', 'explain it more simply', 'come again', 'repeat that please', 'please clarify', 'I did not get that'],
  memory: ['do you remember what I said earlier', 'what did I ask you before', 'what were we talking about', 'do you remember me', 'what was my last question'],
  datetime: ['what is the date today', 'what time is it', 'what day is it', 'what is today', 'do you know the time', 'what is the date'],
  joke: ['tell me a joke', 'tell me something interesting', 'make me laugh', 'I am bored', 'say something funny', 'entertain me'],
  laugh: ['lol', 'haha', 'that is funny', 'lmao', 'hahaha', 'you are funny', 'hehe'],
  chat: ['can we talk for a bit', 'are you busy', 'can I ask you something', 'just checking in', 'nothing much', 'what are you up to', 'I just wanted to say hi', 'are you there', 'what are you doing'],
  bye: ['bye', 'good night', 'talk to you later', 'see you tomorrow', 'I am logging off', 'have a nice day', 'catch you later', 'I am done for today, bye', 'later'],
  ok: ['ok', 'okay', 'alright', 'noted', 'cool', 'got it', 'sure', 'fine', 'okay then', 'alright noted'],
  yes: ['yes', 'yes please', 'yeah', 'sure, go ahead', 'yep', 'ok show me', 'please do', 'go on'],
  no: ['no', 'no thanks', 'not now', 'nope', 'no need', 'leave it'],
  maybe: ['maybe later', 'maybe', 'I will think about it', 'not sure yet', 'perhaps later'],
  food: ['I am hungry', 'what should I eat', 'I have not eaten today', 'lunch time'],
  weather: ['it is raining here', 'the weather is hot today', 'it is so cold', 'there is a storm'],
  personal: ['how old are you', 'do you have feelings', 'are you married', 'where do you live', 'do you sleep', 'are you a boy or a girl'],
  app: ['how do I use this app', 'where do I find my work', 'how does this app work', 'show me around the app', 'where do I see my tasks'],
};

// ---------- fast patterns (whole message, or a short opener) ----------
const W = (s) => new RegExp('^\\s*(?:' + s + ')[\\s!.?,😊🙂😀😄😂🤣🙏👍🏽🏾🏿❤️]*$', 'i');
const RX = {
  greet: W("(hi|hello|hey|hiya|howdy|yo|hello hello|hey hey|hi hi)( there| all| everyone| team| boss| fd| fd ai| sir| ma)?|good ?(morning|afternoon|evening|day)( to you| all| everyone| boss| sir| ma| fd| fd ai| team)?|(hi|hello|hey),? good ?(morning|afternoon|evening|day)( to you)?|(hi|hello|hey|hiya),? (morning|afternoon|evening)|morning( all| everyone| boss)?|greetings"),
  howareyou: /^\s*(hi|hello|hey)?[\s,!]*(how (are|r) (you|u)( doing| today| doing today)?|how('s| is) (your|ur) (day|morning|afternoon|evening|week)( going)?|how('s| is) (everything|it going|life|things)( with you| on your side)?|how (you|u) dey|how far(?! (?:am i|are we|is (?:the|my|it)|with|on|from|have you|did|do i|left))|what'?s up|wassup|sup|how have you been|hope (you're|you are|u are|ur) (good|fine|well|okay|doing (well|good|great|fine))( today)?|hope (your|ur) (day|morning|afternoon|evening|week|weekend) (is going|went|has been|is|was) (well|good|great|fine|nice)|are you (doing )?(ok|okay|well|good))[\s!.?😊🙂]*$/i,
  fine: W("(i'?m|i am|am) (fine|good|great|okay|ok|alright|well|doing (well|good|great|fine))( too| also| as well)?(,? thanks?( you)?)?|(fine|good|great|okay),? thanks?( you)?|doing (well|good|great|fine)( too)?|all good( here)?|not bad|i dey (fine|kampe)|fine too|same here"),
  tired: /\b(i'?m|i am|am|feeling|feel|so|very|really)\b[^.?!]{0,20}\b(tired|exhausted|sleepy|drained|worn out|weak|knackered|fatigued)\b|\b(didn'?t|did not|couldn'?t|could not|barely|hardly) (sleep|slept)\b|\b(need|want) (to )?sleep\b|\bmy eyes are heavy\b|\bno energy\b|\bstayed up all night\b|\b(?:today|this week|the day|this day) (?:was|has been|is|is being) (?:so |very |really |quite |too )?(?:long|hectic|tough|exhausting|stressful|crazy|rough)\b|\b(?:such a|what a|a very|a really) long (?:day|week)\b/i,
  stressed: /\b(stress(ed|ing|ful)?|overwhelm(ed|ing)?|under (so much |a lot of |too much )?pressure|too much (work|on my plate)|so much on my plate|piling up|frustrat(ed|ing)|giving me (a )?headache|losing my mind|my head is hot|this is too much|i can'?t cope)\b/i,
  sad: /\b(quit(ting)?|resign(ing)?|not (in a good mood|happy|motivated|feeling (good|great|it))|feel(ing)? (down|sad|low|useless|discouraged|unappreciated)|nobody (appreciates|values|cares about) (me|my work)|(don'?t|do not) feel like working|discouraged|demotivated|bored of (this|my) job|i'?m sad|i am sad)\b|\b(i'?m|i am|am|feeling|feel) (really |just |honestly )?not (ok|okay|fine|good|great|alright|well|feeling (good|great|well|okay))\b|\b(don'?t|do not) feel (happy|good|okay|great)\b|\bnot in (a )?good (mood|spirits)\b/i,
  happy: /\b(i'?m|i am|feeling|so) (so |very |really )?(happy|excited|glad|thrilled)\b|\b(good|great) news\b|\bguess what\b|\b(client|customer|they) (loved|liked|approved|is happy with|was happy with)\b|\bgood mood\b|\bwe (just |finally |have |'ve )?(got|won|closed|landed|signed|bagged)\b|\bi (just )?got (paid|my (salary|pay|money))\b|\b(good|great) day( today)?\b|^\s*(yay|yaay+|woo+hoo|hurray)\b/i,
  done: /^\s*(i'?ve|i have|i|just|finally|i'?m|i am)?\s*(just |finally |now )?(finished|completed|done with|wrapped up|done|through with|rounded up)( with)?\b(?!.*\?)/i,
  away: /\b(brb|be right back|grab(bing)? (something|lunch|food|a bite)|(going|go|off|heading) (for|to) (lunch|eat|church|mosque|the market|a meeting|pick)|stepping (out|away)|step out|back in \d+|be back (later|soon|in)|give me (a few|some|\d+) (minutes|mins|min)|i'?ll check back|let me (go and )?eat)\b/i,
  back: W("(i'?m|i am|am) back( now| online)?|back( now| online)?|back from (lunch|church|the meeting|break|my break)|i have returned|i'?m here again"),
  sorry: /^\s*(so sorry|sorry|apologies|my apologies|pardon|my bad|forgive me)\b(?!.{0,40}\b(when|what|how|where|who|which|can|could|is|are|do|does)\b.*\?)/i,
  newhere: /\b(i'?m|i am) (new|still new|still learning)\b|\b(my )?first (day|week|month) here\b|\b(it'?s|it is) my first (day|week)\b|\bjust joined\b|\bbe patient with me\b/i,
  thanks: W("(thanks|thank you|thank u|thanku|thx|tnx|tanks|ty|nice one|much appreciated|appreciate it|i appreciate (it|that|you))( (so|very) much| a lot| again| for (that|this|the help|helping|your help))?(,? (bro|boss|fd|sir|ma|that helps|that helped|that'?s helpful))?|(okay|ok|alright),? thanks?( you)?(,? that helps)?"),
  praise: /^\s*(you'?re|you are|u are|ur) (really |so |very |actually )?(smart|helpful|amazing|great|the best|brilliant|good|awesome|a genius)\b|^\s*(good|great|nice) (job|work)\b|^\s*well done\b|^\s*that was (really |very )?(useful|helpful)\b|^\s*i like you\b/i,
  confused: /\b(you (don'?t|do not|did not|didn'?t) (understand|get) (me|what i|it)|(you'?re|you are) not (getting|understanding) me|that'?s not what i (asked|meant|said)|that is not what i (asked|meant|said)|that'?s (wrong|incorrect)|that is (wrong|incorrect)|wrong answer|makes no sense|doesn'?t make sense|does not make sense|you'?re useless|you are useless|you misunderstood|not what i asked)\b/i,
  repeat: /^\s*(?:(?:sorry|ok(?:ay)?|hmm+|wait|eh|abeg|please)[\s,!.]+)?(can you |could you |please )?(explain (that|it|this)( again| more| better| more simply)?|say (that|it) (again|one more time)|repeat (that|it)( please)?|come again|what do you mean|what did you mean|i (don'?t|do not|didn'?t|did not) (understand|get (it|that|you))( well)?|(please )?clarify|explain more( simply)?|i (don'?t|do not) understand,? explain[a-z ]*)[\s,]*(please|again|simply|more simply)*[\s?!.]*$/i,
  memory: /\b(do you |you )remember\b|\bwhat (did|was) (i|my) (ask|say|said|asked|last question|question)\b|\bwhat were we (talking|discussing)\b/i,
  datetime: /\bwhat('?s| is)? (the )?(date|time|day)( (today|now|is it))?\b|\bwhat day is (it|today)\b|\b(do you know|tell me) the (time|date)\b|\btoday'?s date\b|\bwhat time is it\b/i,
  joke: /\b(tell me (a )?(joke|something (interesting|funny))|make me laugh|say something funny|entertain me|i'?m bored|i am bored)\b/i,
  laugh: W("(lol|lool+|lmao|lmfao|rofl|ha(ha)+h?|he(he)+|hihi|😂+|🤣+|that'?s (so )?funny|you'?re funny|you are funny|haha that'?s funny)"),
  chat: /^\s*(can we (talk|chat)( for a bit| a little)?|are you busy|can i ask (you )?(something|a question)|just (checking in|wanted to say hi|saying hi)|i just wanted to say hi|nothing much(,? just checking in)?|what are you (up to|doing)|are you there|you there|anyone there|are you (awake|online|around)|(do|have) you (got |have )?(a )?(minute|moment|second|sec|few minutes)( for me)?|got a (minute|moment|sec))[\s?!.]*$/i,
  bye: W("(bye|bye bye|goodbye|good ?night|nite|see you( later| tomorrow| soon)?|later|talk (to you )?later|catch you later|have a (nice|good|great|lovely) (day|evening|night|weekend)|i'?m (logging off|signing off|off)( for (today|the day|now))?|i am (logging off|signing off)( for (today|the day|now))?|alright( then)?,? (talk to you later|bye|see you)|ok(ay)?,? bye)"),
  ok: W("(ok|okay|okk+|k|kk|alright|alright then|cool( cool)?|great|nice|noted|noted with thanks|alright noted|ok noted|okay noted|sure|fine|got it|understood|i see|oh okay|oh ok|ah okay|makes sense)"),
  yes: W("(yes|yeah|yea|yep|yup|yes please|sure,? go ahead|go ahead|please do|ok(ay)? show me|show me|go on|sure please|ofc|of course)"),
  no: W("(no|nope|nah|no thanks|no thank you|not now|no need|leave it|no,? it'?s fine)"),
  maybe: W("(maybe|maybe later|not sure( yet)?|i'?ll think about it|i will think about it|perhaps)"),
  food: /\b(i'?m|i am) (so |very )?hungry\b|\bwhat should i eat\b|\bhaven'?t eaten\b|\bhave not eaten\b|^\s*lunch time\b/i,
  weather: /\b(it'?s|it is) (raining|so hot|very hot|cold|so cold|sunny)\b|\b(heavy )?rain(ing)? (heavily|here|a lot)\b|\bthe weather\b|\bthere is a storm\b/i,
  personal: /\bhow old are you\b|\b(do|can) you (have )?(feel|feelings|sleep|eat)\b|\bare you (married|single|a (boy|girl|man|woman))\b|\bwhere do you live\b/i,
  app: /\bhow (do i|to) use (this|the) app\b|\bhow does (this|the) app work\b|\b(show me around|guide me through) the app\b|\bwhere (do i|can i) (find|see) (my )?(work|tasks|pieces)\b/i,
};
// talk that can open a real question: "good morning, what should I do today" / "sorry to disturb, when is the deadline"
const LEAD = [
  ['greet', /^\s*((hi|hello|hey|hiya)( there| all| boss| fd)?|good ?(morning|afternoon|evening|day)( to you| boss| sir| ma| fd)?|morning)[\s,.!-]+/i],
  ['sorry', /^\s*(sorry( to (disturb|bother)( you)?)?|apologies|excuse me|pardon)[\s,.!-]+/i],
  ['tired', /^\s*(i'?m|i am) (so |very |really )?(tired|exhausted|sleepy)( today)?[\s,.!-]+/i],
  ['stressed', /^\s*(i'?m|i am) (so |very |really )?(stressed|overwhelmed)( today)?[\s,.!-]+/i],
  ['back', /^\s*(i'?m|i am) back( now)?[\s,.!-]+/i],
  ['thanks', /^\s*(thanks|thank you)( so much| a lot)?[\s,.!-]+/i],
];
// a real work question or request is in here: never answer it with chit-chat only
const WORK = /\b(due|deadline|brief|client|customer|score|rating|pay|paid|salary|bonus|leave|holiday|day off|days off|polic(y|ies)|rule|review|submit|send it|deliver|task|piece|project|plan|work on|assign|teammate|coworker|hr\b|admin|boss|meeting|footage|files?|logo|flyer|video|design|edit|reel|laptop|computer|light|data|network|internet|software|premiere|capcut|skill|role|time allowed|hours?)\b/i;
const ASK = /\?|\b(what|when|where|who|how|which|why|can i|could i|should i|do i|is there|are there|tell me|show me|give me|help me)\b/i;

function norm(q) { return ' ' + String(q || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim() + ' '; }
// sad / stressed / tired come before happy, so "not in a good mood" is never read as good news
const ORDER = ['repeat', 'confused', 'memory', 'datetime', 'thanks', 'greet', 'howareyou', 'sad', 'fine', 'bye', 'ok', 'yes', 'no', 'maybe', 'laugh', 'chat', 'back', 'praise', 'joke', 'personal', 'app', 'food', 'weather', 'away', 'newhere', 'stressed', 'tired', 'happy', 'done', 'sorry'];
const NEGATED = /\b(not|n't|never|no longer|hardly)\b[^.!?]{0,20}\b(happy|good|great|glad|excited|fine|okay|ok|well|alright)\b/i;
const SHORT_ONLY = new Set(['done', 'sorry', 'praise', 'happy', 'tired', 'stressed', 'sad', 'away', 'newhere', 'food', 'weather']);
// -> kind or null, from the fast patterns only
function detect(q) {
  const t = norm(q).trim(); if (!t) return null;
  const words = t.split(' ').length; const work = WORK.test(t); const ask = ASK.test(t.replace(/\bguess what\b/g, ''));
  for (const k of ORDER) {
    if (!RX[k].test(t)) continue;
    if ((k === 'happy' || k === 'fine') && NEGATED.test(t)) continue;
    if (k === 'datetime' && /\b(due|deadline|meeting|start|submit|deliver)\b/.test(t)) continue;
    if (k === 'memory' && work && ask && !/\b(what (did|was) (i|my)|what were we)\b/.test(t)) continue;
    if (k === 'done' && (ask || words > 14)) continue;
    if (k === 'confused' && words > 16) continue;
    // feelings and news: fine with work words around them ("the client loved my edit"), but not when a work question is asked
    if (SHORT_ONLY.has(k) && work && ask) continue;
    if (SHORT_ONLY.has(k) && words > 22) continue;
    return k;
  }
  return null;
}
// "good morning, what should I do today" -> { kind: 'greet', rest: 'what should I do today' }
function lead(q) {
  const s = String(q || '').replace(/[’‘`]/g, "'");
  for (const [kind, re] of LEAD) { const m = s.match(re); if (m) { const rest = s.slice(m[0].length).trim(); if (rest.split(/\s+/).length >= 2 && (WORK.test(rest) || ASK.test(rest))) return { kind, rest }; } }
  return null;
}

// ---------- replies ----------
function lagos(now) {
  const d = new Date(now || Date.now());
  const f = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...o }).format(d);
  return { hour: Number(f({ hour: 'numeric', hour12: false })), day: f({ weekday: 'long' }), date: f({ day: 'numeric', month: 'long', year: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?(am|pm)/i, (x) => ' ' + x.trim().toLowerCase()) };
}
const partOfDay = (h) => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening');
function pick(list, seed) { let h = 0; const s = String(seed || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return list[h % list.length]; }
function hoursLeft(t, now) { return t && t.dueAt ? Math.round((t.dueAt - now) / 3600000) : null; }
function workLine(ctx, now) {
  const open = (ctx.tasks || []).filter((x) => !x.submitted); const inbox = ctx.inbox || [];
  if (!open.length && !inbox.length) return { text: 'Your list is clear right now.', any: false };
  const next = open.filter((x) => x.dueAt).sort((a, b) => a.dueAt - b.dueAt)[0] || open[0];
  const h = next ? hoursLeft(next, now) : null;
  const bits = [];
  if (inbox.length) bits.push(`${inbox.length === 1 ? 'a client message is' : inbox.length + ' client messages are'} waiting for you`);
  if (next) bits.push(`next up is ${next.title}${next.client ? ' for ' + next.client : ''}${h != null ? (h < 0 ? ' (overdue)' : ' (due in ' + (h < 1 ? 'under an hour' : h + ' h') + ')') : ''}`);
  return { text: bits.join(', and ').replace(/^./, (c) => c.toUpperCase()) + '.', any: true, soon: h != null && h <= 3, next, h };
}
const JOKES = [
  'Why did the video editor break up with the timeline? Too many cuts in the relationship. 😄',
  'A designer walks into a bar. The bar is not centred. They leave. 😄',
  'My computer beat me at chess, but it was no match for me at kickboxing. 😄',
  'Why don\'t editors ever get lost? They always know where to cut. 😄',
  'Client: "Can you make the logo bigger?" Designer: *makes logo bigger* Client: "Now smaller." Classic. 😄',
  'Rendering at 99% is the longest 1% in the universe. 😄',
];
const OFFER_PLAN = 'what do I need to do now';

function reply(kind, q, ctx, now, hist) {
  now = now || Date.now(); const first = String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there';
  const L = lagos(now); const wl = workLine(ctx || {}, now); const seed = q + '|' + Math.floor(now / 60000);
  const t = norm(q); const say = (text, extra) => ({ text, talk: kind, ...(extra || {}) });
  switch (kind) {
    case 'greet': {
      const said = (t.match(/good ?(morning|afternoon|evening)/) || [])[1]; const g = said ? 'Good ' + said : pick(['Hi', 'Hello', 'Hey'], seed);
      return say(`${g}, ${first}! 👋 ${wl.any ? wl.text + ' Want your plan for today?' : 'How can I help today?'}`, wl.any ? { offer: OFFER_PLAN } : {});
    }
    case 'howareyou': return say(pick([`I'm doing well, thanks for asking, ${first}! How about you?`, `All good on my side, ${first} 😊 How are you doing?`, `I'm great, thank you! How's your day going?`], seed));
    case 'fine': return say(pick([`Glad to hear that, ${first} 😊`, `Good to hear! 🙌`, `Nice, happy to hear it.`], seed) + (wl.any ? ' ' + wl.text + ' Want me to show your plan?' : ' What can I do for you?'), wl.any ? { offer: OFFER_PLAN } : {});
    case 'tired': return say(`Sorry you're tired, ${first}. 😔 Take a short break, drink some water, and stretch a bit if you can.` + (wl.any ? (wl.soon ? ` Just so you know, ${wl.next.title} is due ${wl.h < 1 ? 'within the hour' : 'in ' + wl.h + ' h'}, so it may be worth finishing that first, then resting.` : ` ${wl.text}`) + ' Want me to show the quickest thing to start with?' : ' Your list is clear, so it\'s a good time to rest.'), wl.any ? { offer: OFFER_PLAN } : {});
    case 'stressed': return say(`I hear you, ${first}. That's a lot. Let's take it one step at a time. 🙏` + (wl.any ? ` ${wl.text}` : '') + ' If something is blocking you (files, laptop, light, data, the client), tell me and I\'ll flag it so the team can clear it.' + (wl.any ? ' Want me to lay out your plan in order?' : ''), wl.any ? { offer: OFFER_PLAN } : {});
    case 'sad':
      if (/\b(quit|quitting|resign|resigning)\b/.test(t)) return say(`I'm sorry you feel that way, ${first}. That sounds hard. 💛 It might help to talk to HR or the admin about it privately in Chats; they'd want to know. If something specific is wrong (pay, workload, a teammate, a client), tell me and I'll make sure it's heard.`);
      return say(`Sorry you're feeling like this, ${first}. 💛 Some days are heavy. Be kind to yourself, and take a short break if you need one. If something at work is causing it, tell me, or talk to HR privately in Chats.`);
    case 'happy': return say(/\b(client|customer|they)\b.*\b(loved|liked|approved|happy)\b/.test(t) ? `That's great news, ${first}! 🎉 Well done, you earned that.` : /\bwe (just |finally |have |'ve )?(got|won|closed|landed|signed|bagged)\b/.test(t) ? `Wow, congratulations to the team! 🎉 That's big.` : pick([`Love to hear it, ${first}! 😄`, `That's great, ${first}! 🎉 Keep that energy going.`], seed));
    case 'done': return say(`Nice one, ${first}! 🎉 If it's ready, open it in Work and tap "Send for review" so a teammate checks it before the client sees it.` + (wl.any && wl.next ? ` After that, ${wl.text.charAt(0).toLowerCase() + wl.text.slice(1)}` : ''));
    case 'away': return say((/\b(lunch|eat|food|bite)\b/.test(t) ? `Okay, enjoy your meal, ${first}! 🍽️` : /\bchurch|mosque\b/.test(t) ? `Okay, see you later, ${first}. 🙏` : `Okay, no problem, ${first}.`) + (wl.soon ? ` Just a heads-up: ${wl.next.title} is due ${wl.h < 1 ? 'within the hour' : 'in ' + wl.h + ' h'}.` : '') + " I'll be here when you're back.");
    case 'back': return say(`Welcome back, ${first}! 👋` + (wl.any ? ` ${wl.text} Want to pick up where you left off?` : ' What would you like to do?'), wl.any ? { offer: OFFER_PLAN } : {});
    case 'sorry': return say(pick([`No worries at all, ${first} 🙂 What can I do for you?`, `It's fine, ${first}, no problem. How can I help?`], seed));
    case 'newhere': return say(`Welcome to the team, ${first}! 🎉 Take your time, there are no silly questions here. A good start:\n\n• ask me "what do I need to do now?"\n• ask "what are the rules?" to read the policy\n• say hi in the Team chat (Chats tab)\n\nWant me to show what's on your list?`, { offer: OFFER_PLAN });
    case 'thanks': return say(pick([`You're welcome, ${first}! 😊`, 'Any time! 🙌', `My pleasure, ${first}.`], seed) + ' Shout if anything is holding you back.');
    case 'praise': return say(pick([`Thank you, ${first}, that's kind of you! 😊 Happy to help any time.`, `Aw, thanks! 🙌 I'm here whenever you need me.`], seed));
    case 'confused': {
      const lastQ = lastOf(hist, 'me', 1);
      return say(`Sorry, ${first}, I got that wrong. 🙏 ${lastQ ? `You asked "${clip(lastQ, 60)}". ` : ''}Could you say it another way? For example: "when is my video due?", "what did the client say?", or "how does leave work?"`);
    }
    case 'memory': {
      const qs = (hist || []).filter((h) => h.from === 'me').map((h) => h.text).slice(-3);
      if (!qs.length) return say(`This is the start of our chat, ${first}, so there's nothing yet. What would you like to ask?`);
      // offer the last REAL question it answered (not "explain that again" or "lol")
      const real = (hist || []).filter((h) => h.from === 'ai' && h.asked).map((h) => h.asked); const lastReal = real[real.length - 1];
      return say(`Yes! You recently said:\n\n${qs.map((x) => '• ' + clip(x, 80)).join('\n')}` + (lastReal ? `\n\nWant me to answer "${clip(lastReal, 60)}" again?` : ''), lastReal ? { offer: lastReal } : {});
    }
    case 'datetime': return say(`It's ${L.day}, ${L.date}, and the time is ${L.time} here in Lagos.`);
    case 'joke': return say((/\bbored\b/.test(t) ? `Bored? Here's one: ` : '') + pick(JOKES, seed) + (wl.any && /\bbored\b/.test(t) ? `\n\nAnd if you want something to do: ${wl.text.charAt(0).toLowerCase() + wl.text.slice(1)}` : ''));
    case 'laugh': return say(pick(['😄 Glad that made you smile!', '😂', 'Haha 😄', '😄 Happy to lighten the day.'], seed));
    case 'chat':
      if (/\bbusy\b/.test(t)) return say(`Never too busy for you, ${first} 🙂 What's up?`);
      if (/\bask\b/.test(t)) return say('Of course, ask away. 🙂');
      if (/\b(there|awake|online|around)\b/.test(t)) return say(`Yes, I'm here, ${first}. What do you need?`);
      if (/\bup to|doing\b/.test(t)) return say(`Just here keeping an eye on the team's work 🙂 What can I do for you, ${first}?`);
      return say(pick([`Hi ${first}! 👋 Good to hear from you. What's on your mind?`, `Of course, I'm here. 🙂 What would you like to talk about?`], seed));
    case 'bye': {
      const night = /night|logging off|signing off|off for/.test(t) || L.hour >= 18;
      return say((night ? `Have a good rest, ${first}! 🌙 See you tomorrow.` : pick([`Bye for now, ${first}! Have a good one. 👋`, `Talk later, ${first}! 👋`], seed)) + (wl.soon ? ` (Remember ${wl.next.title} is due ${wl.h < 1 ? 'within the hour' : 'in ' + wl.h + ' h'}.)` : ''));
    }
    case 'ok': return say(pick(['👍', `👍 I'm here if you need anything else.`, 'Alright 👍'], seed));
    case 'yes': return say(`Okay 👍 What would you like to do next, ${first}? You can ask me about your plan, a client, or anything in the policy.`);
    case 'no': return say(pick([`No problem, ${first}. I'm here if you need anything.`, 'Alright, no problem. 👍'], seed));
    case 'maybe': return say('Okay, whenever you\'re ready. 🙂');
    case 'repeat': return say(`I haven't said anything to explain yet, ${first} 🙂 What would you like to know? For example "what should I do now?" or "when is my video due?"`);
    case 'food': return say(`Go and eat something, ${first}! 🍲 A fed editor is a happy editor. I'll be here when you're back.`);
    case 'weather': return say(/rain|storm/.test(t) ? `Stay dry, ${first}! ☔ If the rain cuts your light or network, tell me, so the team knows you're held up.` : `Stay comfortable, ${first}, and keep some water close. 🙂`);
    case 'personal': return say(/feel/.test(t) ? `I'm an AI, so I don't have feelings, but I'm always glad to help you, ${first}. 🙂` : `I'm an AI built into the First Digitals team app, so no age, home or sleep for me 😄 Just here to help.`);
    case 'app': return say(`Here's the app in short, ${first}:\n\n• Today: what needs you now\n• Work: your pieces, briefs and due times; tap "Send for review" when one is ready\n• Chats: the Team chat and private chats with teammates\n• Reviews: teammates' work for you to check\n• AI: this chat; ask me anything about your work, clients, pay, leave or the policy`);
    default: return null;
  }
}
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
function lastOf(hist, from, back) { const l = (hist || []).filter((h) => h.from === from); const x = l[l.length - (back || 1)]; return x ? x.text : ''; }
// a short warm opener to put in front of a work answer
function prefix(kind, ctx, now) {
  const first = String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there';
  if (kind === 'greet') { const L = lagos(now); return `Good ${partOfDay(L.hour)}, ${first}! `; }
  if (kind === 'sorry') return 'No problem at all. ';
  if (kind === 'tired') return `Sorry you're tired, ${first}. Here's what matters most, so you can pace yourself:\n\n`;
  if (kind === 'stressed') return `Let's take it one step at a time, ${first}.\n\n`;
  if (kind === 'back') return `Welcome back, ${first}! `;
  if (kind === 'thanks') return 'You\'re welcome! ';
  return '';
}

// ---------- follow-ups that need the last turns ----------
const CLARIFY = /^\s*(?:no+|nope|nah)?[\s,.!]*(?:i mean|i meant|i'?m talking about|i am talking about|i was asking about|i was talking about|not that,?|rather)\s+(.{3,})$/;
// hist: [{ from: 'me'|'ai', text, offer?, asked? }] oldest first, NOT including the current message
// answerQ(question) -> the AI's normal answer for a question (used to re-answer)
function followUp(q, ctx, now, hist, answerQ) {
  hist = hist || []; const t = norm(q).trim(); const lastAi = [...hist].reverse().find((h) => h.from === 'ai');
  const first = String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there';
  // "no, I mean the wedding video" works even as the first message
  const cm = t.match(CLARIFY);
  if (!lastAi) { if (cm) { const ex = cm[1].replace(/[?.!]+$/, ''); const b = answerQ(ex); if (b && !b.unsure) return { ...b, talk: 'clarify' }; return { text: `Got it, ${clip(ex, 60)}. What would you like to know about it, ${first}? For example "when is it due?" or "what did the client say?"`, talk: 'clarify' }; } return null; }
  // "yes" / "sure" after the AI offered something
  if (RX.yes.test(t) || /^\s*(ok(ay)?|sure|alright)[\s,]*(please|show me|go ahead|do it)?[\s!.]*$/.test(t) && lastAi.offer) {
    if (lastAi.offer) { const b = answerQ(lastAi.offer); if (b && !b.unsure) return { ...b, talk: 'yes', asked: lastAi.offer }; }
    return null;
  }
  if (RX.no.test(t) && lastAi.offer) return { text: pick([`No problem, ${first}. I'm here if you need anything.`, 'Alright, no problem. 👍'], q + now), talk: 'no' };
  // "explain that again" / "what do you mean" -> say the last answer again
  if (RX.repeat.test(t)) {
    if (!lastAi.text) return null;
    if (lastAi.asked) { const b = answerQ(lastAi.asked); if (b && !b.unsure) return { ...b, text: 'Sure, here it is again:\n\n' + b.text, talk: 'repeat', asked: lastAi.asked }; }
    return { text: 'Sure, here it is again:\n\n' + lastAi.text, talk: 'repeat', asked: lastAi.asked || '' };
  }
  // "no, I mean the wedding video" / "I meant holidays" / "not that, the flyer"
  const m = cm;
  if (m) {
    const lastQ = lastAi.asked || lastOf(hist, 'me', 1); const extra = m[1].replace(/[?.!]+$/, '');
    const tries = [extra, lastQ ? lastQ + ' ' + extra : '', lastQ ? extra + ' ' + lastQ : ''].filter(Boolean);
    for (const x of tries) { const b = answerQ(x); if (b && !b.unsure) return { ...b, talk: 'clarify', asked: x }; }
    return { text: `Got it, you mean ${clip(extra, 60)}. Could you ask the full question? For example "when is ${clip(extra, 40)} due?"`, talk: 'clarify' };
  }
  return null;
}

// ---------- busy / away: auto-reply to anyone who messages this person directly ----------
// "I'm busy right now", "in a meeting till 3pm", "going for lunch", "brb", "logging off for today" -> turn auto-reply on
// "I'm back", "I'm free now", "turn off auto reply" -> turn it off
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'a few': 3, few: 3, couple: 2, 'a couple of': 2 };
const ST_BUSY = /\b(?:i'?m|i am|am) (?:stepping|heading|going|walking|jumping|hopping) (?:into|in to|to|on|onto) (?:a |an |my |the )?(?:client |team |quick |short )?(?:meeting|call|zoom|shoot|session|interview)\b(?! (?:with|about) (?:you|the ai))|\b(i'?m|i am|am|i'?ll be|i will be)\s+in (back[- ]to[- ]back|several|many|a lot of|endless|lots of) (meetings|calls)\b|^\s*(still |currently |a bit |very |so |quite |really )?(busy|occupied|swamped|tied up|in (a |an |my )?(client |team |quick |short )?(meeting|call|zoom|class|session|shoot|interview|lecture|exam)|on (a )?(call|shoot|zoom))(?=\s*$|\s*[,.!;]|\s+(till|until|for|from|now|right now|at the moment|atm|so|and|but|with|all|this|today|pls|please))|^\s*(meeting|call|class|shoot|lecture|exam)s? (till|until|from now|for the next|now|right now)\b|\b(i'?m|i am|am|i'?ll be|i will be|will be|currently|presently)\s+(very |really |a bit |a little |so |quite |super |kinda )?(busy|occupied|unavailable|tied up|swamped|not available|engaged|in the middle of something)\b|\b(i'?m|i am|am|i'?ll be|i will be|will be|currently|i'?m going|i am going|heading|going|joining|about to (join|start|enter)|entering|starting)\s+(in(to)?|on|for)?\s*(a |an |the |my )?(meeting|call|zoom|class|session|shoot|interview|lecture|exam)\b|\b(please |pls |kindly )?(don'?t|do not) disturb( me)?\b|\bdnd\b|\b(turn|switch|put) on (the )?(auto ?-?reply|away( mode)?|busy( mode)?)\b|\bset me (as|to) (busy|away)\b/i;
const ST_NOT = /\b(not|n't|no longer|never)\s+(very |that |really )?(busy|occupied|in a meeting)\b|\bare you busy\b|\bif you'?re busy\b|\bwhen i'?m busy\b|\bhow (do|can) i\b/i;
const ST_AWAY = /\b(brb|be right back|grab(bing)? (something|lunch|food|a bite)|(going|go|off|heading|stepping out) (for|to) (lunch|eat|church|mosque|the market|the bank|pray|prayers|the hospital|the clinic|school|an errand|pick)|stepping (out|away)|step out|back in \d+|back in (a few|an?|one|two|ten|twenty|thirty) (min|mins|minutes|hour|hours|hr)|be back (later|soon|in)|give me (a few|some|\d+|ten|twenty|thirty) (minutes|mins|min)|let me (go and )?eat|going offline|i'?m offline|heading out)\b/i;
const ST_OFF = /\b(i'?m|i am) (logging|signing|clocking) (off|out)\b|\b(logging|signing|clocking) off for (today|the day|the night)\b|\b((i'?m|i am) )?(done|off|leaving|heading home|going home) for (today|the day|the night)\b|^\s*(logging|signing|clocking) (off|out)( now)?\s*[.!]*\s*$|\b(close|closing) for (today|the day)\b|\bgoing to (bed|sleep)\b|\bcall(ing)? it a day\b/i;
const ST_CLEAR = /^\s*(ok(ay)?[\s,]*)?((i'?m|i am|am) (back|free|available|done with (the|my) (meeting|call|class|errand))( now| again| online)?|back( now| online)?|i have returned|(turn|switch) off (the )?(auto ?-?reply|away( mode)?|busy( mode)?)|stop (the )?auto ?-?reply|(i'?m|i am) (free|available) (now|to talk)|meeting (is )?(over|done|finished))[\s!.,]*(now)?[\s!.]*$/i;
function lagosParts(ms) { const d = new Date(ms + 3600000); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() }; } // Lagos is UTC+1 all year
const lagosAt = (p, h, min) => Date.UTC(p.y, p.m, p.d, h, min || 0) - 3600000;
function untilOf(t, now, dflt) {
  const n = (w) => (/^\d+$/.test(w) ? Number(w) : NUM[w] || null);
  let m = t.match(/\b(?:for|in|back in|give me|about|around)\s+(\d+|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty|a few|few|a couple of|couple)\s*(hours?|hrs?|h|minutes?|mins?|min|m)\b/);
  if (m) { const k = n(m[1]) || 1; const unit = /^h/.test(m[2]) ? 3600000 : 60000; return Math.min(now + k * unit, now + 24 * 3600000); }
  if (/\b(half an hour|30 ?mins?)\b/.test(t)) return now + 30 * 60000;
  m = t.match(/\b(?:until|till|til|up to|by)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
  if (m) {
    let h = Number(m[1]); const mi = Number(m[2] || 0); const ap = (m[3] || '').replace(/\./g, ''); if (h > 23) return now + dflt;
    const p = lagosParts(now);
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    if (!ap && h < 12 && h <= p.h) h += 12; // "till 3" in the afternoon means 3 pm
    let at = lagosAt(p, h, mi); if (at <= now) at += 24 * 3600000; return Math.min(at, now + 24 * 3600000);
  }
  if (/\b(rest of the day|for today|all day|today)\b/.test(t)) { const p = lagosParts(now); const at = lagosAt(p, 20, 0); return at > now + 30 * 60000 ? at : now + 2 * 3600000; }
  if (/\btomorrow\b/.test(t)) return nextMorning(now);
  return now + dflt;
}
function nextMorning(now) { const p = lagosParts(now); let at = lagosAt(p, 8, 0); if (at <= now + 3600000) at += 24 * 3600000; return at; }
// -> { kind: 'busy'|'away'|'off'|'clear', until, label } or null
function statusOf(q, now) {
  now = now || Date.now(); const t = norm(q).trim(); if (!t || t.length > 300) return null;
  if (ST_CLEAR.test(t) || /^\s*(ok(ay)?[\s,]*)?(free|available|done) now[\s!.]*$/.test(t)) return { kind: 'clear' };
  if (ST_NOT.test(t) || /^[^,.!;]*\?\s*$/.test(t) || /\b(yesterday|last (week|time|night)|we agreed|agreed|said|was|were|did)\b/.test(t)) return null;
  if (ST_OFF.test(t)) return { kind: 'off', until: /\b(for )?(an?|\d+) (hour|hours|hr|minutes?|mins?)\b/.test(t) ? untilOf(t, now, 3600000) : nextMorning(now), label: 'logged off' };
  if (ST_BUSY.test(t)) {
    const meet = (t.match(/\b(meeting|call|zoom|class|session|shoot|interview|lecture|exam)\b/) || [])[1];
    return { kind: 'busy', until: untilOf(t, now, meet ? 3600000 : 2 * 3600000), label: meet ? (meet === 'zoom' ? 'in a call' : (/^[aeiou]/.test(meet) ? 'in an ' : 'in a ') + meet) : 'busy' };
  }
  if (ST_AWAY.test(t)) {
    const what = (t.match(/\b(lunch|eat|food|bite|church|mosque|pray|prayers|market|bank|hospital|clinic|school|errand)\b/) || [])[1] || '';
    const dflt = /church|mosque/.test(what) ? 3 * 3600000 : /lunch|eat|food|bite/.test(what) ? 3600000 : /\bbrb|be right back|few (minutes|mins)\b/.test(t) ? 20 * 60000 : 3600000;
    const label = /lunch|eat|food|bite/.test(what) ? 'on a lunch break' : /church|mosque|pray/.test(what) ? 'away for a while' : /hospital|clinic/.test(what) ? 'away (at the clinic)' : 'away from the desk';
    return { kind: 'away', until: untilOf(t, now, dflt), label };
  }
  return null;
}
function timeLabel(at, now) {
  const p = lagosParts(at); const q = lagosParts(now || Date.now()); const h12 = ((p.h + 11) % 12) + 1; const tm = h12 + ':' + String(p.min).padStart(2, '0') + ' ' + (p.h < 12 ? 'am' : 'pm');
  return p.d === q.d && p.m === q.m ? tm : 'tomorrow at ' + tm;
}
// what the auto-reply says to someone who messages this person
function autoText(st, name, now) {
  const f = String(name || '').split(/\s+/)[0] || 'They';
  if (st.kind === 'off') return `🤖 Auto-reply: ${f} has logged off and will attend to your message ${timeLabel(st.until, now).startsWith('tomorrow') ? 'tomorrow morning' : 'from around ' + timeLabel(st.until, now)}.`;
  return `🤖 Auto-reply: ${f} is ${st.label || 'busy'} right now and will attend to your message later (around ${timeLabel(st.until, now)}).`;
}
// what the AI tells the worker
function statusReply(st, q, ctx, now) {
  const first = String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there'; const t = norm(q); const wl = workLine(ctx || {}, now);
  if (st.kind === 'clear') {
    const cur = ctx && ctx.busy;
    if (!cur) return { text: `Welcome back, ${first}! 👋` + (wl.any ? ` ${wl.text} Want to pick up where you left off?` : ' What would you like to do?'), talk: 'back', ...(wl.any ? { offer: OFFER_PLAN } : {}), actions: [{ type: 'status', kind: 'clear' }] };
    const missed = (cur.missed || []);
    return { text: `Welcome back, ${first}! 👋 I've turned auto-reply off.` + (missed.length ? ` While you were away, ${missed.length === 1 ? missed[0] : missed.slice(0, -1).join(', ') + ' and ' + missed[missed.length - 1]} messaged you. Open Chats to reply.` : ' Nobody messaged you directly while you were away.') + (wl.any ? ` ${wl.text}` : ''), talk: 'back', actions: [{ type: 'status', kind: 'clear' }] };
  }
  const when = timeLabel(st.until, now);
  const open = st.kind === 'off' ? `Have a good rest, ${first}! 🌙` : /lunch|eat|food|bite/.test(t) ? `Enjoy your meal, ${first}! 🍽️` : /church|mosque|pray/.test(t) ? `Okay, see you later, ${first}. 🙏` : st.kind === 'away' ? `Okay, ${first}.` : `Got it, ${first}.`;
  const what = st.kind === 'off' ? "they'll know you'll reply " + (when.startsWith('tomorrow') ? 'tomorrow morning' : 'later') : `they'll be told you're ${st.label} and will attend to them later`;
  return { text: `${open} I've turned on auto-reply until ${when}: if anyone messages you directly, ${what}. Say "I'm back" when you're free and I'll turn it off.` + (wl.soon && st.kind !== 'off' ? ` Heads-up: ${wl.next.title} is due ${wl.h < 1 ? 'within the hour' : 'in ' + wl.h + ' h'}.` : ''),
    talk: 'status', actions: [{ type: 'status', kind: st.kind, until: st.until, label: st.label }] };
}

// kinds for the meaning reader
function meaningIntents() { const out = {}; for (const [k, ex] of Object.entries(KINDS)) out['talk_' + k] = { ask: '', talk: k, ex }; return out; }

module.exports = { KINDS, detect, lead, reply, prefix, followUp, meaningIntents, lagos, WORK, ASK, norm, statusOf, statusReply, autoText, timeLabel };
