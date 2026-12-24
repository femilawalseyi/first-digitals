'use strict';
// ============================================================
// Studio Assistant: the admin's in house helper in /admin.
// Understands everyday wording: typos, short forms, pidgin, polite wrappers,
// follow ups ("what about Ada", "send it", "make it say..."), and learns new
// phrases when the owner corrects it. Answers come only from the studio's own
// data. Actions (sending a message, editing a contract draft, starting a call)
// are prepared here and run only after the owner confirms in the browser.
// No network calls and no outside AI service.
// ============================================================
const insight = require('./portal-ai.js');

// ---------- small helpers ----------
const DAY = 86400000;
const TZ = 'Africa/Lagos';
const cap = (s) => { s = String(s || ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };
const pl = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;
const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'They';
const listAnd = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
function hash(s) { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
const pick = (arr, seed) => arr[hash(seed) % arr.length];
function lagosDay(t) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); }
function clock(t) { return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(t)).replace(/\s?([ap])m$/i, ' $1m').toLowerCase(); }
function dayMonth(t) { return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(t)); }
function whenText(iso, now) {
  if (!iso) return '';
  const t = Date.parse(iso); if (!isFinite(t)) return '';
  const d = lagosDay(t), today = lagosDay(now), yest = lagosDay(now - DAY);
  if (d === today) return 'today at ' + clock(t);
  if (d === yest) return 'yesterday at ' + clock(t);
  if (now - t < 6 * DAY) return 'on ' + new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long' }).format(new Date(t));
  return 'on ' + dayMonth(t);
}
function agoText(iso, now) {
  const ms = now - Date.parse(iso); const m = Math.round(ms / 60000);
  if (m < 60) return pl(Math.max(m, 1), 'minute');
  const h = Math.round(m / 60); if (h < 48) return pl(h, 'hour');
  return pl(Math.round(h / 24), 'day');
}
function snippet(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s.,;:!?]+$/, '') + '…' : t; }
const tidyP = (t) => String(t || '').replace(/([?!])\./g, '$1').replace(/\.\./g, '.');
function money(cur, n) { const sym = { NGN: '\u20a6', USD: '$', GBP: '\u00a3', EUR: '\u20ac' }[cur] || ''; return sym + Number(n || 0).toLocaleString('en-US'); }

// ---------- language: short forms, pidgin, phrases ----------
const SHORT = {
  pls: 'please', plz: 'please', pleas: 'please', abeg: 'please', biko: 'please', kindly: 'please',
  u: 'you', ya: 'you', ur: 'your', yur: 'your', r: 'are', y: 'why', una: 'you', yall: 'you',
  thx: 'thanks', thnx: 'thanks', tnx: 'thanks', tks: 'thanks', ty: 'thanks', tysm: 'thanks', thanx: 'thanks', tanx: 'thanks',
  msg: 'message', msgs: 'messages', mssg: 'message', mesage: 'message', dm: 'message', dms: 'messages', pm: 'message', sms: 'message', txt: 'text',
  vid: 'video', vids: 'videos', pic: 'picture', pics: 'pictures', info: 'information', abt: 'about', bout: 'about',
  bc: 'because', coz: 'because', cos: 'because', cuz: 'because', bcos: 'because',
  wanna: 'want to', gonna: 'going to', gimme: 'give me', lemme: 'let me', dunno: 'do not know', tryna: 'trying to',
  im: 'i am', ive: 'i have', dont: 'do not', cant: 'can not', wont: 'will not', didnt: 'did not', doesnt: 'does not', isnt: 'is not',
  hasnt: 'has not', havent: 'have not', wasnt: 'was not', arent: 'are not', whats: 'what is', whos: 'who is', hows: 'how is', thats: 'that is', wheres: 'where is',
  tmrw: 'tomorrow', tmr: 'tomorrow', tomoro: 'tomorrow', '2moro': 'tomorrow', '2mrw': 'tomorrow', '2day': 'today', tdy: 'today', 2: 'to', 4: 'for',
  yday: 'yesterday', ystd: 'yesterday', b4: 'before', wk: 'week', wks: 'weeks', hr: 'hour', hrs: 'hours', mins: 'minutes',
  asap: 'urgent', rn: 'now', atm: 'now', btw: '', fyi: '', tbh: '', lol: '', lmao: '', pls2: '',
  k: 'okay', kk: 'okay', ok: 'okay', okk: 'okay', oky: 'okay', alright: 'okay', aight: 'okay',
  yh: 'yes', yeah: 'yes', yea: 'yes', yep: 'yes', yup: 'yes', ye: 'yes', yass: 'yes', yesss: 'yes', ehen: 'yes', oya: 'yes',
  nah: 'no', nope: 'no', naa: 'no', mba: 'no',
  wat: 'what', wht: 'what', wot: 'what', wetin: 'what', wen: 'when', hw: 'how', hu: 'who', whr: 'where', wia: 'where',
  cud: 'could', shud: 'should', wud: 'would', gud: 'good', ppl: 'people', smth: 'something', sth: 'something', sum: 'some',
  nd: 'and', n: 'and', w: 'with', wit: 'with', wiv: 'with', d: 'the', da: 'the', dat: 'that', dis: 'this', dem: 'them', deir: 'their',
  dey: 'is', don: 'has', abi: '', sef: '', o: '', oh: '', ooo: '', oo: '', jare: '', sha: '', na: 'is', ehn: '', ehnn: '', abeg2: '',
  convo: 'conversation', convos: 'conversations', rec: 'recording', recs: 'recordings', pwd: 'password', pw: 'password', acct: 'account',
  stats: 'status', stat: 'status', sitrep: 'summary', tldr: 'summary', recap: 'summary', rundown: 'summary', lowdown: 'summary', breakdown: 'summary', gist: 'summary',
  updt: 'update', upd8: 'update', plsss: 'please', pleaseee: 'please', contrat: 'contract', contarct: 'contract', aproved: 'approved', appove: 'approve',
  clients: 'clients', clint: 'client', cliet: 'client', custmer: 'customer'
};
// whole phrases rewritten before anything else (order matters)
const PHRASES = [
  // the request form (checked before "who sent ..." becomes a chat question)
  [/\b(?:sent|filled|completed|submitted|returned|send|fill|complete|submit|return)(?: in| out)? (?:the |a |my |our |their )?(?:request |project )?form(?: back)?\b/g, 'requests form'],
  [/\b(?:any(?:body|one)|someone|somebody|who(?:'s| is)?) new\b(?! (?:message|messages|msg|chat|chats|text|reply|replies))/g, 'joined clients'],
  [/\bwho (?:never|no|didn'?t|did not|has not|hasn'?t) (?:login|log in|logged in|sign in|come back|visit(?:ed)?)\b/g, 'quiet'],
  [/\bcall (?:history|log|logs|list)\b|\bpast calls\b|\bprevious calls\b/g, 'recent recordings'],
  [/\b(?:contacted|reached out to|messaged|wrote to|reach) (?:us|me) (?:through|from|via|on|using) (?:the |my |our )?(?:website|site|contact form|web)\b|\b(?:contact|website|site) form\b/g, 'inquiry'],
  [/\b(?:latest|last word|any word|news|anything) from @client\b/g, 'recent messages from @client'],
  [/\bhow (?:do|can|will|should) i (?:reach|contact|get hold of|get in touch with|find)\b/g, 'contact'],
  [/\bgive @client (?:a )?heads ?up\b/g, 'tell @client'],
  [/\bwas+u+p+\b|\bwhat(?: is|'s) the (?:situation|state of things|story)\b|\bwhere do (?:things|we) stand\b|\brun me through(?: today| the day| everything)?\b|\bgive me the gist\b|\bwhat(?: is|'s) happening today\b/g, 'summary'],
  [/\b(?:any(?:one|body)|who(?:'s| is| dey)?|someone|somebody) (?:still )?(?:waiting|wait) (?:on|for) me\b|\bwho (?:is|dey) still waiting\b|\bwho dey wait\b|\bchats? (?:that )?i (?:have not|havent|haven't|never|did not|didn'?t) (?:answered|answer|replied|reply)\b/g, 'who unread message'],
  [/\b(?:how far|how body|how e dey go|how far na)\b/g, 'how is it going'],
  [/\bwetin dey (?:happen|sup)\b|\bwhat(?:'| i)?s (?:up|good|popping|poppin|new|the word|the latest)\b|\bwhat is going on\b|\bwhat'?s going on\b|\bwhat is happening\b/g, 'summary'],
  [/\b(?:catch|fill) me (?:up|in)\b|\bbring me up to (?:speed|date)\b|\bget me up to speed\b|\bbrief me\b|\bupdate me\b|\bkeep me posted\b|\bgive me (?:an |the |a )?(?:update|overview|summary|report|status)\b/g, 'summary'],
  [/\bwhat did i miss\b|\banything (?:i (?:missed|should know)|new|important|urgent)\b|\bany (?:news|updates?)\b/g, 'summary'],
  [/\bneeds? (?:my )?attention\b|\bon my plate\b|\bto ?do list\b|\btodos?\b|\bmy to do\b|\bwhat (?:should|do) i (?:do|focus on|work on|handle|look at)(?: (?:first|next|now|today))?\b|\bwhat(?: is|'s) next\b|\bprioriti(?:es|se|ze)\b|\bwhere do i start\b|\bmost (?:urgent|important)\b/g, 'summary'],
  [/\b(?:get back to|hit (?:him|her|them) back|write back to|respond to|reply back to)\b/g, 'reply to'],
  [/\b(?:reach out to|hit up|holla at|buzz)\b/g, 'message'],
  [/\b(?:drop|shoot|send) (him|her|them|@client) (?:a )?(?:quick |short )?(?:line|message|msg|note|text|dm)\b/g, 'message $1'],
  [/\bsign(?:ed)? off(?: on)?\b|\bgave (?:the )?(?:green light|go ahead|thumbs up)\b/g, 'approved'],
  [/\b(?:video call|video chat|facetime|hop on a call|jump on a call|get on a call|go live|start (?:a )?live)\b/g, 'call'],
  [/\b(?:have not|haven't|havent|did not|didn't|didnt) (?:heard|hear) (?:back )?from\b|\b(?:not|never) (?:logged|log) in\b|\bhave not (?:logged|been|visited|opened|come)\b|\bhaven'?t (?:logged|been|visited|opened|come)\b|\bgone (?:quiet|silent|missing)\b|\bnot active\b/g, 'quiet'],
  [/\bthank you\b|\bthanks a lot\b|\bmuch appreciated\b|\bnice one\b|\bwell done\b|\bgood job\b|\bthanks so much\b/g, 'thanks'],
  [/\bgood (?:morning|afternoon|evening|day)\b|\bhow are you(?: doing)?\b|\bhow you dey\b|\bhope you(?:'re| are) (?:good|well|fine)\b/g, 'hello'],
  [/\bwhat are you (?:able to do|capable of|good at|good for)\b|\bhow can you help\b/g, 'help'],
  [/\bwho are you\b|\bwhat are you\b(?!\s+(?:able|capable|good|doing))|\bwhat(?:'s| is) your name\b|\bare you (?:a )?(?:bot|robot|human|ai|real)\b/g, 'identity'],
  [/\bwhat (?:can|do) you (?:do|know|help with)\b|\bhow do (?:i|you) (?:use|work)(?: you| this| it)?\b|\bwhat can i (?:ask|say|tell you)\b|\bshow me what you can do\b|\bwhat are your (?:commands|features)\b/g, 'help'],
  [/\bhow many\b|\bnumber of\b|\bhow much of\b/g, 'count'],
  [/\bsign(?:ed)? up\b|\bsignups?\b|\bjust joined\b|\bnewly (?:joined|added)\b|\bnew (?:clients?|customers?|people|accounts?|signups?)\b/g, 'joined clients'],
  [/\bon (?:track|schedule|time)\b|\bbehind schedule\b|\brunning late\b|\bfalling behind\b/g, 'behind'],
  [/\btake me to\b|\bbring up\b|\bpull up\b|\bgo to\b|\bnavigate to\b|\bswitch to\b/g, 'open'],
  [/\blet ([@\w]+) know\b/g, 'tell $1 know'],
  [/\bwhat (?:i|should i|i go|i suppose|i fit|make i) (?:suppose |go |fit )?do\b|\bwetin i (?:suppose|go|fit) do\b/g, 'summary'],
  [/\b(?:newest|latest|most recent|recent) (?:clients?|customers?|coaches|accounts?)\b/g, 'joined clients'],
  [/\b(?:revisions?|changes|edits|corrections) (?:requested|asked(?: for)?)\b/g, 'changes'],
  [/\bhow (?:is|are) (?:everything|business|work|things|the business|the studio)(?: going| doing)?\b/g, 'summary'],
  [/\bwaiting (?:on|for) @client\b|\bwhat does @client (?:still )?need\b|\bleft for @client\b/g, 'work pending @client'],
  [/\b(?:not|never) heard from\b|\bhave i not heard\b|\bhaven'?t heard\b/g, 'quiet'],
  [/\bwho do i owe(?: a reply| replies)?\b|\bwho needs (?:a )?(?:reply|response|answer)\b|\bwho (?:is|are) waiting(?: on me| for me| for a reply| for (?:a )?response)?\b|\bwhose messages? (?:have i|did i) not (?:answered|replied)\b/g, 'who unread message'],
  [/\b(?:any(?:one|body)|someone|somebody|who) (?:messaged|texted|wrote|chatted|replied|sent)(?: me| a message)?\b/g, 'who unread message'],
  [/\bspots? left\b|\bslots? left\b|\bhow many spots\b|\bspots? (?:are )?(?:open|available|remaining|taken)\b/g, 'spot available'],
  [/\bchange requests?\b|\basked for changes\b|\brequested changes\b|\bwants? changes\b|\bneeds? changes\b/g, 'changes'],
  [/\bwaiting (?:for|on) (?:their |client |the client'?s? )?(?:approval|review|feedback)\b|\bnot (?:yet )?approved\b|\bto (?:be )?approve(?:d)?\b|\bpending approvals?\b/g, 'approve waiting'],
  [/\bin a (?:good|bad) mood\b|\bhappy with (?:us|me|the work)\b|\bfeel(?:ing)? about\b|\bpissed(?: off)?\b|\bnot happy\b/g, 'mood'],
  [/\bsigned the contract\b|\bsign(?:ed)? (?:it|the agreement)\b/g, 'contract sign'],
];

Object.assign(SHORT, {
  folowers: 'followers', followrs: 'followers', follwers: 'followers', flwrs: 'followers', folowing: 'following', subs: 'subscribers', subscibers: 'subscribers', subcribers: 'subscribers',
  insta: 'instagram', ig: 'instagram', yt: 'youtube', fb: 'facebook', tt: 'tiktok', socials: 'social', socialmedia: 'social',
  remnd: 'remind', remid: 'remind', rmd: 'remind', remindr: 'reminder', reminda: 'reminder',
  tnite: 'tonight', '2nite': 'tonight', tonite: 'tonight', mrng: 'morning', morn: 'morning', evng: 'evening', nxt: 'next', aftanoon: 'afternoon',
  wahala: 'problem', sabi: 'know', shey: 'is', sebi: 'is', ehen: 'okay', oya: 'okay', ngwa: 'okay', kpele: 'sorry', omo: '', chai: '', haba: '', oga: '',
  webiste: 'website', websit: 'website', webste: 'website', portfollio: 'portfolio', porfolio: 'portfolio',
  gmial: 'gmail', gmal: 'gmail', gmai: 'gmail', emial: 'email', emaill: 'email', reqest: 'request', requst: 'request', reqests: 'requests', rquest: 'request',
  enquries: 'enquiries', inquries: 'inquiries', acept: 'accept', accpet: 'accept', declne: 'decline', rejct: 'reject',
  delivred: 'delivered', deliverd: 'delivered', dilivered: 'delivered', finsh: 'finish', finshed: 'finished', complted: 'completed'
});
PHRASES.push(
  [/\bbest (?:time|times|day|days|hour|hours|period) (?:to|for) (?:post|posting|upload|uploading|publish|publishing|share|sharing)\b|\bwhen (?:should|do|to|can|must) (?:we |i |he |she |they |@client )?(?:post|upload|publish)\b|\bposting (?:time|times|schedule)\b|\bwhat time (?:should|do|to) (?:we |i |they |@client )?post\b|\bbest times?\b/g, 'growth besttime'],
  [/\bsocial media\b|\bsocial pages?\b/g, 'social'],
  [/\b(?:gained|lost|gaining|losing|got|get) (?:new )?(?:followers|subscribers|fans)\b/g, 'growth followers'],
  [/\bwhat(?: is|'s) on (?:my |the |our )?(?:website|site)\b|\bwebsite content\b/g, 'website count']
);

// concept words (all forms listed; matching uses a light stem)
const LEX = {
  greet: 'hi hello hey hiya howdy yo sup greetings hola morning evening afternoon',
  thanks: 'thanks thank appreciate appreciated cheers grateful',
  bye: 'bye goodbye later goodnight cya',
  okay: 'okay cool fine nice great good perfect awesome gotcha understood alright',
  affirm: 'yes sure confirm confirmed correct exactly absolutely definitely proceed',
  negate: 'no not nope cancel stop never nevermind abort skip wrong',
  help: 'help capabilities commands features options menu guide',
  identity: 'identity',
  msg: 'message messages messaged messaging chat chats chatted text texts texted wrote write written writing said say says saying send sends sent reply replied replies respond responded response answer answered talk talked conversation conversations thread inbox voice voicenote',
  unread: 'unread new unanswered unreplied pending waiting wait ignored owe backlog missed latest recent recently outstanding',
  client: 'client clients customer customers coach coaches people person user users account accounts everyone anyone anybody someone somebody folks',
  progress: 'progress status update updates done finish finished complete completed completion percent percentage stage doing going along far going',
  summary: 'summary summarize summarise summarised overview digest report brief happening news attention priority important',
  contract: 'contract contracts agreement agreements signature signatures paperwork document terms clause clauses',
  sign: 'sign signed signing unsigned',
  call: 'call calls calling called meeting meetings meet zoom ring ringing live',
  record: 'recording recordings record recorded transcript transcripts caption captions minutes',
  spot: 'spot spots slot slots seat seats claim claims claimed golden',
  avail: 'available left remaining open free taken full',
  mood: 'mood moods happy unhappy upset angry satisfied unsatisfied dissatisfied complain complaining complaint complaints feel feeling feels vibe vibes frustrated annoyed pleased concerned worried sad mad disappointed sentiment vex vexed vexing furious livid salty bitter',
  approve: 'approve approves approved approval approvals review reviews reviewed reviewing feedback',
  changes: 'changes revision revisions redo fixes edits tweak tweaks reject rejected correction corrections',
  work: 'deliver delivers delivered delivery deliveries item items work video videos design designs deliverable deliverables piece pieces content upload uploaded task tasks job jobs roadmap',
  inquiry: 'inquiry inquiries enquiry enquiries lead leads request requests brief briefs prospect prospects form forms',
  reqform: 'request requests requested form forms brief briefs order orders ordered',
  mailx: 'gmail mail mails mailbox',
  behind: 'behind late overdue slow delay delayed delays schedule lagging lag stuck',
  deadline: 'deadline deadlines due urgent emergency',
  count: 'count total number',
  list: 'list show all every each',
  joined: 'joined join registered register onboard onboarded',
  quiet: 'quiet inactive silent ghost ghosted disappeared absent',
  contact: 'email phone whatsapp contact address',
  access: 'password login code access',
  money: 'price total cost amount fee pay paid payment invoice money naira dollar',
  more: 'more detail details elaborate expand explain full else',
  date: 'date time day',
  project: 'project projects',
  growth: 'growth grow growing grew followers follower following subscribers subscriber audience fans reach engagement social instagram tiktok youtube facebook linkedin impressions analytics channel channels',
  post: 'post posts posting posted publish published',
  remind: 'remind reminds reminded reminder reminders',
  site: 'website websites site portfolio portfolios program programs logo logos homepage',
};
const COMMON = new Set(('the a an and or but so to of in on at for with from by is are was were be been being am i you he she it we they me him her us them my your his its our their this that these those there here what which who whom whose when where why how all any both each few more most other some such no nor not only own same than too very can will just do does did done have has had having would could should may might must shall into over under again then once about above below up down out off also yes okay oh like know think going get got want really well right now see thing things lot one two make sure let need please maybe still yet ever even much many way back first last next new old good great best better little long high low big small same able around after before because while until since though through during without within along across behind between beyond toward towards upon whether every something anything nothing everything someone anyone everyone nobody today tomorrow yesterday tonight week month year day time days hours minutes ago soon late early quickly please thanks hello hi hey said says say tell told ask asked give gave take took come came put keep kept look looks find found show shown seem feel felt try tried leave left call called work works send sent'
).split(' '));

const STEM_EXC = { please: 'please', pleased: 'pleased', even: 'even', evening: 'evening', news: 'news', status: 'status', business: 'business', focus: 'focus', process: 'process' };
function stem(w) {
  if (STEM_EXC[w]) return STEM_EXC[w];
  if (w.length <= 3) return w;
  let s = w;
  if (/ies$/.test(s)) s = s.slice(0, -3) + 'y';
  else if (/ied$/.test(s)) s = s.slice(0, -3) + 'y';
  else if (/ing$/.test(s) && s.length > 5) s = s.slice(0, -3);
  else if (/ed$/.test(s) && s.length > 4) s = s.slice(0, -2);
  else if (/s$/.test(s) && !/ss$/.test(s) && !/us$/.test(s)) s = s.slice(0, -1);
  if (/e$/.test(s) && s.length > 3) s = s.slice(0, -1);
  return s;
}
const STEM2C = {};
const VOCAB = new Set();
Object.keys(LEX).forEach((c) => LEX[c].split(/\s+/).forEach((w) => { VOCAB.add(w); const st = stem(w); (STEM2C[st] = STEM2C[st] || new Set()).add(c); }));
const VERBS = 'accept decline reject invite sync refresh tell inform notify send text message email remind ask reply respond answer write say wish open show view check display call ring phone start begin join draft suggest compose prepare add remove delete change set make rename move replace update put include drop increase reduce raise lower bump switch use extend shorten forget teach learn'.split(' ');
VERBS.forEach((w) => VOCAB.add(w));
['summary', 'quiet', 'joined', 'behind', 'changes', 'identity', 'help', 'hello', 'thanks', 'count', 'besttime'].forEach((w) => VOCAB.add(w));

function dl(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = [];
  for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
function fixTypo(w, extra) {
  if (w.length < 4 || VOCAB.has(w) || COMMON.has(w) || (extra && extra.has(w)) || /\d/.test(w)) return w;
  const max = w.length >= 7 ? 2 : 1;
  let best = w, bd = max + 1;
  const okStart = (v) => v[0] === w[0] || (v[0] === w[1] && v[1] === w[0]);
  const tryList = (list) => list.forEach((v) => { if (v.length < 4 || !okStart(v)) return; const x = dl(w, v, max); if (x < bd) { bd = x; best = v; } });
  tryList(Array.from(VOCAB));
  if (extra) tryList(Array.from(extra));
  return bd <= max ? best : w;
}

// ---------- client detection ----------
function namesOf(c) { return String(c.name || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((x) => x.length >= 2); }
function findClients(raw, clients) {
  const text = String(raw || '');
  const toks = [];
  const re = /[A-Za-z0-9@._]+/g; let m;
  while ((m = re.exec(text))) toks.push({ w: m[0].replace(/[._]+$/, ''), lw: m[0].toLowerCase().replace(/[._]+$/, '').replace(/'s$/, ''), i: m.index, end: m.index + m[0].length });
  const hits = [];
  clients.forEach((c) => {
    const parts = namesOf(c); if (!parts.length) return;
    let score = 0, start = -1, end = -1;
    const full = parts.join(' ');
    const fi = text.toLowerCase().indexOf(full);
    if (full.includes(' ') && fi >= 0) { score = 4; start = fi; end = fi + full.length; }
    if (!score && c.email && text.toLowerCase().includes(String(c.email).toLowerCase())) { const k = text.toLowerCase().indexOf(String(c.email).toLowerCase()); score = 4; start = k; end = k + c.email.length; }
    if (!score) {
      toks.forEach((t) => {
        parts.forEach((p, pi) => {
          let s = 0;
          const isCommon = COMMON.has(p) || VOCAB.has(p);
          if (t.lw === p) s = isCommon ? (/^[A-Z]/.test(t.w) && t.i > 0 ? 2 : 0) : (pi === 0 ? 2.2 : 1.9);
          else if (!isCommon && p.length === 3 && t.lw.length === 4 && t.lw.startsWith(p)) s = pi === 0 ? 1.4 : 1.2;
          else if (!isCommon && p.length >= 4 && t.lw.length >= 4 && !COMMON.has(t.lw) && !VOCAB.has(t.lw) && dl(t.lw, p, 1) <= 1) s = pi === 0 ? 1.4 : 1.2;
          if (s > score) { score = s; start = t.i; end = t.end; }
        });
      });
    }
    if (score) hits.push({ c, score, start, end });
  });
  hits.sort((a, b) => b.score - a.score);
  return hits;
}

// ---------- understanding ----------
const POLITE = /^(?:(?:hey|hi|hello|ok|okay|so|um|uh|well|please|pls|kindly|abeg|biko|assistant|bot|now|and|also|just|quickly|quick|then)\b[\s,]*|(?:can|could|would|will) you\s+(?:please\s+)?|(?:i want|i need|i would like|i'd like|i wanna) (?:you )?to\s+|(?:help me|go ahead and|remember to|i have to|i must|let me)\s+|(?:i want|i need|i wanna)\s+(?=(?:know|see|check|find)\b))+/i;
const PRONOUN = /\b(he|him|his|she|her|hers|they|them|their|theirs|this client|that client|this person|that person|the client|same client|this one|that one|this guy|that guy|this lady|that lady)\b/i;
const PLURAL = /\b(clients|customers|coaches|people|everyone|everybody|anyone|anybody|all of them|any of them|someone|somebody|users|accounts|nobody|who)\b/i;

function analyse(rawIn, clients, extraVocab) {
  const original = String(rawIn || '').trim();
  let base = original.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
  const stripped = base.replace(POLITE, '').trim() || base;
  const hits = findClients(stripped, clients);
  // mask the client names so typo fixing never touches them
  let masked = stripped;
  if (hits[0] && hits[0].start >= 0) masked = stripped.slice(0, hits[0].start) + ' @client ' + stripped.slice(hits[0].end).replace(/^'s\b/, '');
  let t = ' ' + masked.toLowerCase().replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ') + ' ';
  t = t.replace(/'s\b/g, '').replace(/[^a-z0-9@'?\s]/g, ' ');
  // short forms first, then phrases
  t = ' ' + t.split(/\s+/).map((w) => (Object.prototype.hasOwnProperty.call(SHORT, w) ? SHORT[w] : w)).join(' ') + ' ';
  if (/^\s*how far\s*\??\s*$/.test(t)) t = ' hello ';
  PHRASES.forEach(([rx, to]) => { t = t.replace(rx, to); });
  t = ' ' + t.split(/\s+/).map((w) => (w.startsWith('@') ? w : fixTypo(w.replace(/'/g, ''), extraVocab))).join(' ') + ' ';
  t = t.split(/\s+/).map((w) => (Object.prototype.hasOwnProperty.call(SHORT, w) ? SHORT[w] : w)).join(' ');
  PHRASES.forEach(([rx, to]) => { t = t.replace(rx, to); });
  const words = t.replace(/\?/g, ' ').split(/\s+/).filter(Boolean);
  const concepts = new Set();
  words.forEach((w) => { const st = stem(w); (STEM2C[st] || []).forEach((c) => concepts.add(c)); });
  if (/\bsummary\b/.test(t)) concepts.add('summary');
  if (/\bquiet\b/.test(t)) concepts.add('quiet');
  if (/\bjoined\b/.test(t)) concepts.add('joined');
  if (/\bbehind\b/.test(t)) concepts.add('behind');
  if (/\bchanges\b/.test(t)) concepts.add('changes');
  if (/\bidentity\b/.test(t)) concepts.add('identity');
  if (/\bhelp\b/.test(t)) concepts.add('help');
  if (/\bhello\b/.test(t)) concepts.add('greet');
  if (/\bthanks\b/.test(t)) concepts.add('thanks');
  if (/\bcount\b/.test(t)) concepts.add('count');
  const q = /\?\s*$/.test(original) || /^(who|what|when|where|which|why|how|is|are|was|were|did|does|do|has|have|had|any|can|could|will|should)\b/.test(words.join(' '));
  const firstW = words[0] || '';
  const lowBase = ' ' + base.toLowerCase().replace(/[^a-z0-9@'?\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const greetLead = /^\s*(hi|hey|hello|hiya|yo|good (morning|afternoon|evening)|howdy)\b/.test(lowBase);
  return { original, stripped, lowBase, greetLead, text: t.trim(), words, concepts, q, first: firstW, second: words[1] || '', hits, has: (c) => concepts.has(c) };
}

// ---------- the world: everything the assistant may talk about ----------
// built in portal.js from the store (admin only)

// ---------- intents ----------
const CATALOG = {
  overview: { label: 'What needs my attention', say: 'What needs my attention?' },
  unread: { label: 'Who is waiting for my reply', say: 'Who is waiting for my reply?' },
  list_clients: { label: 'List my clients', say: 'List my clients' },
  joined: { label: 'Newest clients', say: 'Who joined recently?' },
  quiet: { label: 'Clients who have gone quiet', say: 'Who has gone quiet?' },
  mood_all: { label: 'How clients are feeling', say: 'How are my clients feeling?' },
  approvals_all: { label: 'Work waiting for approval or changes', say: 'What is waiting for approval?' },
  behind_all: { label: 'Projects behind schedule', say: 'Is any project behind?' },
  contracts_all: { label: 'Contracts and signatures', say: 'Which contracts are not signed?' },
  calls_all: { label: 'Recent calls', say: 'Show recent calls' },
  spots: { label: 'Golden spots left', say: 'How many spots are left?' },
  inquiries: { label: 'New inquiries and requests', say: 'Any new inquiries?' },
  deadlines: { label: 'Deadlines clients mentioned', say: 'Any deadlines coming up?' },
  client_status: { label: 'How a client is doing', say: 'How is {c} doing?', client: true },
  client_messages: { label: 'What a client said', say: 'What did {c} say?', client: true },
  client_mood: { label: 'How a client feels', say: 'Is {c} happy?', client: true },
  client_work: { label: 'A client\'s deliverables', say: 'What is waiting on {c}?', client: true },
  client_calls: { label: 'A client\'s last call', say: 'Summary of the last call with {c}', client: true },
  client_contract: { label: 'A client\'s contract', say: 'Has {c} signed the contract?', client: true },
  client_contact: { label: 'A client\'s contact details', say: 'What is {c}\'s email?', client: true },
  client_access: { label: 'Send a client a login link', say: 'Send {c} a login link', client: true },
  draft_reply: { label: 'Help me reply to a client', say: 'Help me reply to {c}', client: true },
  send: { label: 'Send a message to a client', say: 'Tell {c} ...', client: true },
  open_client: { label: 'Open a client\'s space', say: 'Open {c}', client: true },
  call_start: { label: 'Start a video call', say: 'Call {c}', client: true },
  contract_edit: { label: 'Change a contract draft', say: 'In {c}\'s contract, add a clause about late payment', client: true },
  client_growth: { label: 'A client\'s growth and best posting times', say: 'How is {c}\'s growth?', client: true },
  growth_all: { label: 'Growth across all clients', say: 'Who is growing on social media?' },
  site_content: { label: 'What is on my website', say: 'What is on my website?' },
  reminders: { label: 'My reminders', say: 'Show my reminders' },
  reminder_add: { label: 'Set a reminder', say: 'Remind me to call {c} tomorrow at 10am' },
  search: { label: 'Search all chats', say: 'Find messages about the invoice' },
  item_status: { label: 'Update a roadmap piece', say: 'Mark {c}\'s logo as delivered' },
  requests_all: { label: 'Project requests waiting', say: 'Which requests are waiting?' },
  client_request: { label: 'What a client asked for', say: 'What did {c} ask for?', client: true },
  request_accept: { label: 'Accept a project request', say: 'Accept {c}\'s request', client: true },
  request_decline: { label: 'Decline a project request', say: 'Decline {c}\'s request', client: true },
  invite_send: { label: 'Send the request form to an enquiry', say: 'Send the request form to Bola' },
  email_replies: { label: 'Replies that came in by email', say: 'Who replied by email?' },
  mail_status: { label: 'Is Gmail connected', say: 'Is Gmail connected?' },
  help: { label: 'What you can ask me', say: 'What can you do?' },
};
// requests, the request form and Gmail: plain patterns on the owner's own words
const RX_REQ = /\b(?<!change |changes |revision |edit |call |access )(?:requests?|orders?|ordered)\b|\bbriefs\b|(?<!^\s*)\bbrief\b(?! me\b| us\b)|\b(?:request|project) form\b|\bthe form\b|\bform back\b/;
const RX_INQ = /\b(?:inquir\w*|enquir\w*|leads?|prospects?|contact form|website form)\b/;
const RX_ACCEPT = /\b(?:accept|approve|take on|go ahead with|greenlight|green light|kick ?off|onboard|say yes to)\b|^\s*(?:start|begin)\b/;
const RX_DECLINE = /\b(?:decline|reject|turn down|refuse|say no to|pass on)\b/;
const RX_INVITE = /\b(?:send|email|forward|share|resend|invite|mail|give)\b[\s\S]*\bform\b|^\s*invite\b/;
const RX_BYMAIL = /\b(?:by|via|through|thru|from|over|on|in) (?:e-?mail|gmail|mail)\b|\be-?mail (?:replies|reply|responses|answers)\b|\bgmail (?:replies|reply|messages)\b/;
const RX_GMAIL = /\bgmail\b|\b(?:e-?mail|mail|inbox) (?:sync\w*|connection|connected|set ?up|working)\b|\b(?:sync|refresh|reload|check) (?:my |the |our )?(?:e-?mail|gmail|mail|inbox)\b/;
const RX_MAILNOW = /\b(?:sync|refresh|reload|check|look at|pull)\b/;
const low = (x) => String(x || '').toLowerCase();
function openRequestFor(k, w) { return k ? (w.requests || []).filter((r) => r.status === 'new' && (r.clientId === k.id || (k.email && low(r.email) === low(k.email)))).pop() || null : null; }
function lastRequestFor(k, w) { return k ? (w.requests || []).filter((r) => r.clientId === k.id || (k.email && low(r.email) === low(k.email))).slice(-1)[0] || null : null; }
// a request from someone without a client space: match their name in the text
function requestByName(raw, w) {
  const open = (w.requests || []).filter((r) => r.status === 'new' && !(w.clients || []).some((k) => k.id === r.clientId));
  const h = findClients(raw, open.map((r) => ({ id: r.id, name: r.name, email: r.email })));
  return h.length ? open.find((r) => r.id === h[0].c.id) : null;
}
function inquiryByName(raw, w) {
  const h = findClients(raw, (w.inquiries || []).map((q) => ({ id: q.id, name: q.name, email: q.email })));
  return h.length && h[0].score >= 1.4 ? w.inquiries.find((q) => q.id === h[0].c.id) : null;
}

const SEND_V = new Set(['let', 'tell', 'inform', 'notify', 'send', 'text', 'message', 'email', 'remind', 'ask', 'reply', 'respond', 'answer', 'write', 'wish', 'say', 'ping', 'chat', 'update']);
const OPEN_V = new Set(['open', 'show', 'view', 'display', 'see', 'check']);
const CALL_V = new Set(['call', 'ring', 'phone']);
const EDIT_V = /\b(?:should|must|needs? to|has to|have to|ought to) (?:be|say|have|include|last|start|cost|run)\b|\b(add|remove|delete|change|set|make|rename|retitle|move|replace|update|put|include|drop|increase|reduce|raise|lower|bump|switch|use|extend|shorten|insert|edit|rewrite|swap|scrap|cut|append)\b/;
const CONTRACT_FIELD = /\b(clauses?|sections?|terms?|paragraphs?|deliverables?|total|price|cost|amount|fees?|currency|naira|dollars?|pounds?|euros?|start(?:ing)? date|duration|period|timeline|title|days|weeks|months)\b/;

function scoreIntents(f, ctx, w) {
  const S = {}; w = w || { requests: [], clients: [], inquiries: [] };
  const add = (k, v) => { S[k] = (S[k] || 0) + v; };
  const c = f.concepts; const has = (x) => c.has(x);
  const scoped = !!f.client; const global = f.plural && !f.explicit;
  const len = f.words.length;
  const firstSend = SEND_V.has(f.first) && !/^(me|us|myself|on|about)$/.test(f.second) && !(f.first === 'update' && !/\b(that|:)\b/.test(f.stripped));
  const content = (has('greet') ? 1 : 0) + (has('thanks') ? 1 : 0);

  if (has('greet') && len <= 5) add('greet', 5 - (len > 3 ? 1 : 0));
  if (f.greetLead && len <= 2 && !f.client) add('greet', 4);
  if (has('thanks') && len <= 6 && !firstSend) add('thanks', 5);
  if (has('bye') && len <= 4) add('bye', 5);
  if (has('okay') && len <= 2 && !ctx.pending) add('okay', 4);
  if (has('help') && !firstSend) add('help', len <= 6 ? 6 : 3);
  if (has('identity')) add('identity', 6);
  if (/\b(date|time|day)\b/.test(f.text) && /\bwhat\b/.test(f.text) && /\b(today|now|it)\b/.test(f.text) && !scoped) add('date', 5);

  // actions
  const accessAsk = /\b(login|log in|access|sign in|signin|password|passcode)\b/.test(f.lowBase) && /\b(link|code|password|access|reset|new)\b/.test(f.lowBase);
  if (accessAsk && (firstSend || /^(email|give|resend|reset|generate|create|make)\b/.test(f.text)) && (scoped || f.pronoun)) add('client_access', 8);
  if (firstSend && (scoped || f.pronoun)) add('send', 5);
  else if (firstSend && /^(send|text|message|email|write|reply)$/.test(f.first) && /\bto\b/.test(f.text) && scoped) add('send', 5);
  const dt = f.lowBase + ' ' + f.text;
  if (/\b(draft|suggest|compose|prepare)\b/.test(dt) || /\bwhat (?:should|do|can|shall) i (?:say|reply|tell|write|respond|answer)\b/.test(dt) || /\bhelp me (?:to )?(?:reply|respond|answer|write)\b/.test(dt) || /\bhow (?:should|do|can|will) i (?:reply|respond|answer)\b/.test(dt) || /\b(suggest|write) (?:a |me a )?(?:reply|response|answer)\b/.test(dt)) add('draft_reply', 7);
  if ((CALL_V.has(f.first) || /^(start|begin|make|join|open|set)\b/.test(f.text) && /\bcall\b/.test(f.text)) && !has('record') && !has('summary') && !f.q) add('call_start', scoped ? 6 : 3.5);
  if (OPEN_V.has(f.first) || f.first === 'open') add('open_client', scoped ? 3 : 0);
  if (/^open\b/.test(f.text) && scoped) add('open_client', 2);
  const editHit = EDIT_V.test(f.text);
  if (editHit && (has('contract') || CONTRACT_FIELD.test(f.text)) && (scoped || ctx.contractClientId) && !firstSend) add('contract_edit', has('contract') ? 7 : (ctx.lastIntent === 'contract_edit' || ctx.lastIntent === 'client_contract' ? 6 : 2.5));

  // client scoped questions
  if (scoped && !global) {
    add('client_status', f.explicit ? 2.5 : 1.5);
    if (has('progress')) add('client_status', 2);
    if (has('msg') || has('summary')) add('client_messages', 3.2 + (has('msg') ? 0.6 : 0));
    if (has('unread')) add('client_messages', 1);
    if (has('mood')) add('client_mood', 4.5);
    if (has('call') || has('record')) add('client_calls', 3.6);
    if (has('approve') || has('changes') || has('work') || has('behind') || has('deadline')) add('client_work', 3.6);
    if (has('contract') || has('sign')) add('client_contract', 4.2);
    if (has('contact') || has('access')) add('client_contact', 4.5);
    if (has('money') && !editHit) add('client_contract', 4);
    if (/\bwork pending\b/.test(f.text)) add('client_work', 2);
  }
  // studio wide questions
  if (!scoped || global) {
    if (has('msg') && (has('unread') || f.q || /\bwho\b/.test(f.text))) add('unread', 4);
    if (has('msg') && len <= 2) add('unread', 3);
    if (/\bwho unread message\b/.test(f.text)) add('unread', 5);
    if (has('unread') && !has('joined')) add('unread', 1.5);
    if (has('summary')) add('overview', 4);
    if (has('progress')) add('overview', 2.5);
    if (has('client') && (has('list') || has('count') || /^(who|show|list)\b/.test(f.text))) add('list_clients', 3.5);
    if (has('client') && len <= 2) add('list_clients', 2);
    if (has('mood')) add('mood_all', 4);
    if (has('approve') || has('changes')) add('approvals_all', 4);
    if (has('work') && !has('behind')) add('approvals_all', 2);
    if (has('behind')) add('behind_all', 4.5);
    if (has('contract') || has('sign')) add('contracts_all', 4);
    if (has('call') || has('record')) add('calls_all', 3.5);
    if (has('spot')) add('spots', 5.5);
    if (has('avail') && (has('spot') || has('client'))) add('spots', 1);
    if (has('inquiry')) add('inquiries', 4.2);
    if (has('deadline')) add('deadlines', 4.5);
    if (has('joined')) add('joined', 4.5);
    if (has('quiet')) add('quiet', 5);
  }
  // growth, website, reminders
  const timesAsk = /\bbesttime\b/.test(f.text) || (has('post') && /\b(best|when|time|times)\b/.test(f.text));
  if (has('growth') || timesAsk) {
    if (scoped && !global) add('client_growth', 4.7 + (timesAsk ? 1 : 0));
    else add('growth_all', 4.7 + (timesAsk ? 0.5 : 0));
  }
  if (has('site') && !scoped && !has('growth')) add('site_content', 4.4 + (has('count') || /\b(what|show)\b/.test(f.text) ? 0.6 : 0));
  if (has('remind') && !firstSend && !f.explicit && (/\b(my|list|show|what|any|all|pending|have)\b/.test(f.text) || len <= 2)) add('reminders', 5);
  // project requests, the request form and Gmail
  const lb = f.lowBase;
  const reqW = RX_REQ.test(lb) || f.has('reqform') && /\b(form|order)/.test(f.text);
  const inqW = RX_INQ.test(lb);
  const kReq = scoped ? openRequestFor(f.client, w) : null;
  const nameReq = !scoped ? requestByName(f.stripped, w) : null;
  const acc = RX_ACCEPT.test(lb) && !/\bcall\b/.test(lb) && !/\b(?:never|not|yet to|haven'?t|hasn'?t|didn'?t|un)\s*(?:been\s+|yet\s+)?accept/.test(lb);
  const notForm = /\b(?:never|not|yet to|haven'?t|hasn'?t|didn'?t|no)\b[\s\S]{0,25}\bform\b/.test(lb) && !/\bback\b/.test(lb);
  if (notForm && !scoped) add('inquiries', 9); const dec = RX_DECLINE.test(lb);
  if (notForm && !scoped) { /* handled above */ } else if (RX_INVITE.test(lb) && !/\b(contract|agreement)\b/.test(lb) && !/^\s*(?:who|which|did|has|have)\b/.test(lb)) add('invite_send', 8);
  else if (!firstSend || f.first === 'start') {
    if (acc && (reqW || kReq || nameReq) && !dec) add('request_accept', 8);
    if (dec && (reqW || kReq || nameReq)) add('request_decline', 8);
  }
  if (reqW && !acc && !dec && !S.invite_send && !notForm) {
    if (scoped && !global) add('client_request', 5.4);
    else if (!inqW) add('requests_all', 4.8);
  }
  if (!scoped && nameReq && !acc && !dec && /\b(?:ask(?:ed|ing)? for|want(?:s|ed)?|need(?:s|ed)?|order(?:ed)?|brief|looking for|requests?)\b/.test(lb)) add('client_request', 5.4);
  if (scoped && !global && (f.client.lead || lastRequestFor(f.client, w)) && !acc && !dec && /\b(?:ask(?:ed|ing)? for|want(?:s|ed)?|need(?:s|ed)?|order(?:ed)?|brief|looking for)\b/.test(lb) && !/\bchanges?\b/.test(lb)) add('client_request', 5.2);
  if (RX_BYMAIL.test(lb) && !firstSend) add('email_replies', 12);
  else if (RX_GMAIL.test(lb) && !firstSend) add('mail_status', 6.5);
  if (/\breply\b|\banswer\b|\brespond\b/.test(lb) && /\bfor me\b/.test(lb) && (scoped || f.pronoun)) add('draft_reply', 7.5);
  // "update me on Tunde" or "gist me about Ada" is the whole picture, not just the chat
  if (scoped && !global && f.has('summary') && !f.has('msg') && !f.has('call')) add('client_status', 3.5);
  if (content && Object.keys(S).some((k) => !['greet', 'thanks'].includes(k) && S[k] >= 3)) { S.greet = Math.min(S.greet || 0, 1); S.thanks = Math.min(S.thanks || 0, 1); }
  return S;
}

// ---------- message writing ----------
const VERB_FIX = { is: 'are', was: 'were', has: 'have', does: 'do', "doesn't": "don't", needs: 'need', wants: 'want', owes: 'owe', gets: 'get', sends: 'send', makes: 'make', likes: 'like', says: 'say', knows: 'know', thinks: 'think', loves: 'love', hasnt: "haven't", "hasn't": "haven't", isnt: "aren't", "isn't": "aren't" };
function toSecondPerson(s) {
  let t = ' ' + s + ' ';
  t = t.replace(/\b(he|she|they)'s\b/gi, "you're").replace(/\b(he|she)'ll\b/gi, "you'll").replace(/\b(he|she)'d\b/gi, "you'd");
  t = t.replace(/\b(he|she|they)\s+(\w+'?\w*)/gi, (m, p, v) => 'you ' + (VERB_FIX[v.toLowerCase()] || v));
  t = t.replace(/\b(his|their)\b/gi, 'your').replace(/\bhim\b/gi, 'you').replace(/\bthem\b/gi, 'you').replace(/\bhimself\b|\bherself\b|\bthemselves\b/gi, 'yourself');
  t = t.replace(/\bher\b(?=\s+(?:[a-z]+))(?!\s+(?:a|an|the|to|that|this|about|for|on|in|at|with|and|or|if|know|asap|now|today|tomorrow)\b)/gi, 'your').replace(/\bher\b/gi, 'you');
  return t.trim();
}
function tidyText(s) {
  s = String(s || '').trim().replace(/^["“'](.*)["”']$/s, '$1').trim();
  s = s.replace(/\bi\b/g, 'I').replace(/\bim\b/gi, "I'm").replace(/\bu\b/gi, 'you').replace(/\bur\b/gi, 'your').replace(/\bpls\b|\bplz\b/gi, 'please').replace(/\s{2,}/g, ' ');
  s = cap(s);
  if (s && !/[.!?)]$/.test(s)) s += '.';
  return s;
}
const GREET_START = /^(hi|hello|hey|good (morning|afternoon|evening)|dear|happy)\b/i;
let CUR_TONE = null;
function composeMessage(f, client, mode, body) {
  const out0 = composeRaw(f, client, mode, body);
  const t = CUR_TONE;
  if (!out0 || !t || t.n < 3) return out0;
  const name = first(client.name);
  let o = out0;
  if (t.opener && t.opener !== 'Hi') o = o.replace(new RegExp('^Hi ' + name + ','), `${t.opener} ${name},`);
  if (!t.opener) o = o.replace(new RegExp('^Hi ' + name + ', (\\w)'), (m, c) => `${name}, ${c}`);
  if (t.contractions) o = swapAll(o, CONTRACT);
  if (t.signoff && !o.toLowerCase().endsWith(t.signoff.toLowerCase())) o = `${o}\n${t.signoff}`;
  return o;
}
function composeRaw(f, client, mode, body) {
  const name = first(client.name);
  let b = toSecondPerson(String(body || '').trim());
  if (!b) return '';
  let out;
  if (mode === 'remind') {
    b = b.replace(/^(to|about|that|of)\s+/i, (m) => m.toLowerCase());
    out = /^to\s/i.test(b) ? `just a reminder ${b}` : /^about\s|^of\s/i.test(b) ? `just a reminder ${b.replace(/^of\s/i, 'about ')}` : `just a reminder that ${b.replace(/^that\s/i, '')}`;
    out = `Hi ${name}, ${tidyText(out).replace(/^J/, 'j')}`;
    return out;
  }
  if (mode === 'ask') {
    const m = b.match(/^(if|whether|to|for|about|when|what|how|why|where|who)\s+([\s\S]+)$/i);
    if (m) {
      const k = m[1].toLowerCase(), r = m[2].replace(/[.?!]+$/, '');
      if (k === 'to') out = `could you ${r}?`;
      else if (k === 'for') out = `could you send me ${r}?`;
      else if (k === 'about') out = `could you give me an update on ${r}?`;
      else out = `could you let me know ${k} ${r}?`;
    } else out = `${b.replace(/[.?!]+$/, '')}?`;
    return `Hi ${name}, ${out.replace(/\bI\b/g, 'I')}`;
  }
  if (mode === 'wish') return `Hi ${name}, wishing you ${tidyText(b.replace(/^(a|an)\s+/i, 'a ')).replace(/^A /, 'a ')}`.replace(/\.$/, '!');
  out = tidyText(b);
  if (GREET_START.test(out) && out.split(/\s+/).length <= 4 && !new RegExp('\\b' + name + '\\b', 'i').test(out)) return out.replace(/[.!]$/, '') + `, ${name}!`;
  if (!GREET_START.test(out)) out = `Hi ${name}, ${out.charAt(0).toLowerCase() + out.slice(1)}`.replace(/, I\b/, ', I').replace(/, i\b/, ', I');
  return out.replace(/\bi\b/g, 'I');
}
// pull out what should be said, from the owner's original words
function extractMessage(f, hit) {
  const s = f.stripped;
  const quoted = s.match(/["“']([^"”']{2,})["”']/);
  let mode = '';
  const fw = f.first;
  if (fw === 'remind') mode = 'remind'; else if (fw === 'ask') mode = 'ask'; else if (fw === 'wish') mode = 'wish';
  if (quoted) return { mode, body: quoted[1] };
  let after = '';
  if (hit && hit.start >= 0) after = s.slice(hit.end);
  else { const pm = s.match(PRONOUN); if (pm) after = s.slice(pm.index + pm[0].length); }
  // "say good morning to Jide"
  if ((fw === 'say' || fw === 'send') && hit && hit.start > 0) {
    const before = s.slice(0, hit.start).replace(/^\s*(say|send)\s+/i, '').replace(/\s+(to|for)\s*$/i, '').trim();
    if (before && !/^(a|an|the)?\s*(quick\s+|short\s+)?(message|text|note|msg|line|email|reply|dm)?\s*$/i.test(before) && !/^(a|an)\s+(quick\s+|short\s+)?(message|text|note|msg|reply)\s+(to)?$/i.test(before)) return { mode, body: before };
  }
  after = after.replace(/^'s\b/, '').replace(/^\s*[,:\-]?\s*/, '');
  after = after.replace(/^(?:a|an)\s+(?:quick\s+|short\s+|small\s+)?(?:message|text|note|msg|line|email|reply|dm|reminder)\b\s*/i, '');
  after = after.replace(/^(?:know\s+)?(?:saying|that says|which says|to say|and say|and tell (?:him|her|them)|telling (?:him|her|them)|with the message|with this|with|that|know|:|,)\s*/i, '');
  after = after.replace(/^(?:that)\s+/i, '');
  if (mode === 'remind' || mode === 'ask') return { mode, body: after.trim() };
  return { mode, body: after.trim() };
}

// a suggested reply built from what the client last asked, written the way the owner writes
const LEADS = {
  plain: ['thanks for your message.', 'thank you for getting back to me.', 'thanks for reaching out.'],
  upset: ['I am sorry about this, and thank you for being patient with me.', 'I am really sorry for the wait, and I understand.', 'I hear you, and I am sorry this has taken longer than it should.'],
  praise: ['thank you so much, I am really glad you like it.', 'that means a lot, thank you!', 'so glad you love it, thank you.'],
  approval: ['thank you for approving.', 'great, thank you for the go ahead.', 'thanks for signing off on it.'],
  thanks: ['you are welcome!', 'anytime, happy to help.', 'my pleasure.'],
  lead: ['thank you for sending your request.', 'thanks for filling in the request form.', 'thank you for your request.']
};
function suggestReply(client, w, o) {
  o = o || {};
  const v = o.v || 0; const tone = o.tone || toneOf(w);
  const name = first(client.name);
  const msgs = client.msgs.filter((m) => m.from !== 'system');
  const cm = msgs.filter((m) => m.from === 'client');
  const last = cm[cm.length - 1];
  const req = openRequestFor(client, w);
  if (!last) return { text: styleReply(name, 'just checking in.', ['How is everything going on your side?'], tone, o), why: `${name} has not written yet, so here is a friendly check in.` };
  // everything since your last reply counts
  let li = -1; msgs.forEach((m, i) => { if (m.from === 'admin') li = i; });
  const pending = msgs.slice(li + 1).filter((m) => m.from === 'client');
  const use = pending.length ? pending : [last];
  const all = use.map((m) => String(m.text || '')).join(' \n ');
  const an = use.map((m) => insight.analyzeMessage(m));
  const tags = new Set(); an.forEach((a) => a.tags.forEach((t) => tags.add(t)));
  const upset = an.some((a) => a.mood === 'upset' || a.mood === 'concerned') || tags.has('concern');
  const deadline = an.map((a) => a.deadline).filter(Boolean).pop() || '';
  const pickV = (arr) => arr[v % arr.length];
  const onlyHello = /^\s*(?:hi|hello|hey|hiya|good (?:morning|afternoon|evening)|morning|how are you|how far)[\s!.,?a-z]{0,12}$/i.test(all.trim()) && all.trim().split(/\s+/).length <= 4;
  const onlyThanks = /^\s*(?:ok(?:ay)?[, ]+)?(?:thanks|thank you|thank u|thanks a lot|thank you so much|much appreciated|appreciated|noted,? thanks?)[\s!.,a-z]{0,20}$/i.test(all.trim()) && all.trim().split(/\s+/).length <= 6;
  const why = tidyP(`${name} last wrote ${whenText(last.at, w.now)}${last.via === 'email' ? ' by email' : ''}: ${an[an.length - 1].rephrase}`);
  if (onlyHello) {
    const g = tone.opener ? `${/good (morning|afternoon|evening)/i.test(all) ? cap(all.match(/good (morning|afternoon|evening)/i)[0].toLowerCase()) : tone.opener} ${name}` : name;
    return { text: styleReply(name, `${g}! How can I help you today?`, [], tone, Object.assign({}, o, { noGreet: true })), why };
  }
  if (onlyThanks) return { text: styleReply(name, pickV(LEADS.thanks), ['Let me know if you need anything else.'], tone, o), why };
  let lead = pickV(LEADS.plain);
  if (upset) lead = pickV(LEADS.upset);
  else if (tags.has('praise')) lead = pickV(LEADS.praise);
  else if (tags.has('approval')) lead = pickV(LEADS.approval);
  else if (req && use.some((m) => m.kind === 'request')) lead = pickV(LEADS.lead);
  const lines = [];
  const p = client.project;
  const wantsUpdate = /\b(update|status|progress|where are we|any news|how far|when will|ready yet|still waiting)\b/i.test(all);
  const theySent = /\b(i('ve| have)? (just )?(sent|shared|uploaded|attached|dropped)|here (is|are) the|attached|sending you|check (the )?(drive|link|folder))\b/i.test(all) || use.some((m) => m.file);
  const voice = use.some((m) => m.voiceUrl && !m.text);
  const askLink = /\b(send|share|give)( me)? (the |a )?(raw |final )?(footage |file |files |video |link)/i.test(all);
  const askPrice = /\b(how much|price|pricing|cost|costs|quote|rate|rates|budget|charge|fee|fees|pay you|payment plan)\b/i.test(all);
  const askWhen = /\b(when (?:can|will|do|shall|would) (?:we|you|it|i) (?:start|begin|get|be ready|finish|deliver|see)|start (?:on|by|this|next)|can we start|start date|how long|how many days|timeline|when is it (?:ready|done))\b/i.test(all);
  const startDay = askWhen && (all.match(/\b(?:on |by |this |next )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)\b/i) || [])[1];
  // a new lead: the request is still waiting for you
  if (req) {
    const what = itemsText(req.items);
    if (askWhen) lines.push(startDay ? `${cap(startDay.toLowerCase())} is noted. I will confirm the start date as soon as I accept your request.` : 'I will confirm the start date as soon as I accept your request.');
    if (askPrice) lines.push(`I will send you the full price for ${what} shortly.`);
    if (!lines.length) lines.push(`I am going through your request for ${what} now, and I will confirm the plan here shortly.`);
  }
  if (!req && askPrice) {
    const ct = (client.contracts || []).find((c) => c.total && c.status !== 'void');
    lines.push(ct ? `The total in your contract is ${money(ct.currency, ct.total)}${ct.status === 'sent' ? ', and it is waiting for your signature in your space' : ''}.` : 'I will send you a quote shortly.');
  }
  if (!req && askWhen && p) {
    const nx = p.items.filter((i) => i.status === 'working' || i.status === 'planned').slice(0, 2).map((i) => i.title);
    lines.push(`We are on day ${p.stats.day} of ${p.stats.days}${nx.length ? `, and next up is ${listAnd(nx)}` : ''}.`);
  }
  if (wantsUpdate && p) {
    const ch = p.items.filter((i) => i.status === 'changes'); const dv = p.items.filter((i) => i.status === 'delivered'); const wk = p.items.filter((i) => i.status === 'working');
    if (ch.length) lines.push(`I am working on the changes to ${listAnd(ch.slice(0, 3).map((i) => i.title))} and I will share them here as soon as they are ready.`);
    if (dv.length) lines.push(`${listAnd(dv.slice(0, 3).map((i) => i.title))} ${dv.length === 1 ? 'is' : 'are'} ready for you to review in your space.`);
    if (!ch.length && wk.length) lines.push(`${listAnd(wk.slice(0, 3).map((i) => i.title))} ${wk.length === 1 ? 'is' : 'are'} in progress now.`);
  }
  if (theySent) lines.push('I have received what you sent and I am going through it now.');
  if (voice) lines.push('Thanks for the voice note, I will get back to you on it shortly.');
  if (askLink) lines.push('I will send the link over shortly.');
  if (tags.has('meeting')) lines.push('A call works for me. Tell me a time that suits you, or tap Join when I go live in your Messages.');
  if (tags.has('payment') && !askPrice) lines.push('About the payment, I will send you the details shortly.');
  if (tags.has('request') && !tags.has('approval') && !req && !lines.length) lines.push('I have noted your request and I am on it.');
  else if (tags.has('request') && !tags.has('approval') && !req && !askLink && !wantsUpdate && !askPrice && !askWhen) lines.push('I have noted your request and I am on it.');
  if (tags.has('request') && askLink && /\b(also|plus)\b|\band (make|change|fix|add|remove|cut|edit)/i.test(all)) lines.push('I am on the other changes too.');
  if (deadline && !startDay) lines.push(`I have noted that you need it ${(/^(by|before|on|today|tonight|tomorrow|this|next|end)/i.test(deadline) ? deadline : 'by ' + deadline).replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, (d) => cap(d.toLowerCase()))}.`);
  if (upset && !lines.length) lines.push('I am looking into it right now and I will update you here shortly.');
  if (tags.has('question') && !lines.length) lines.push('Let me check and I will get back to you shortly.');
  if (!lines.length) lines.push(tags.has('praise') || tags.has('approval') ? 'I will keep the next pieces coming.' : 'I will get back to you shortly.');
  return { text: styleReply(name, lead, Array.from(new Set(lines)), tone, Object.assign({}, o, { upset })), why };
}

// ---------- answers ----------
function clientLine(k, w) {
  const p = k.project; const bits = [];
  if (p) bits.push(`${p.stats.percent}% done`);
  if (k.digest.needsReply) bits.push(`waiting ${k.digest.waitingFor}`);
  return bits.join(', ');
}
function cardFor(k, line, tone) { return { clientId: k.id, title: k.name, sub: line, golden: !!k.golden, avatar: k.avatar || '', tone: tone || '' }; }

function overview(w, detail) {
  const lines = []; const cards = []; const seen = new Set();
  const waitCall = w.clients.filter((k) => k.callWaiting);
  waitCall.forEach((k) => { cards.push(cardFor(k, `Waiting on a live call since ${clock(Date.parse(k.callWaiting.at))}`, 'hot')); seen.add(k.id); });
  const waiting = w.clients.filter((k) => k.digest.needsReply).sort((a, b) => (a.digest.waitingSince < b.digest.waitingSince ? -1 : 1));
  waiting.forEach((k) => { if (seen.has(k.id)) return; const urgent = k.digest.flags.includes('urgent'); cards.push(cardFor(k, `Waiting for your reply (${k.digest.waitingFor})${urgent ? ', marked urgent' : ''}`, urgent ? 'hot' : 'warm')); seen.add(k.id); });
  const changes = []; const review = [];
  w.clients.forEach((k) => { if (!k.project) return; k.project.items.forEach((i) => { if (i.status === 'changes') changes.push({ k, i }); if (i.status === 'delivered') review.push({ k, i }); }); });
  const sent = []; w.clients.forEach((k) => k.contracts.filter((x) => x.status === 'sent').forEach((x) => sent.push({ k, x })));
  const drafts = []; w.clients.forEach((k) => k.contracts.filter((x) => x.status === 'draft').forEach((x) => drafts.push({ k, x })));
  const behind = w.clients.filter((k) => k.behind);
  const upset = w.clients.filter((k) => ['upset', 'concerned'].includes(k.digest.mood));
  const newReq = w.requests.filter((r) => r.status === 'new');
  const newInq = w.inquiries.filter((q) => w.now - Date.parse(q.createdAt) < 7 * DAY && !q.requested);

  const rems = w.reminders || [];
  const dueR = rems.filter((r) => r.at && Date.parse(r.at) <= w.now);
  const laterR = rems.filter((r) => r.at && Date.parse(r.at) > w.now && lagosDay(Date.parse(r.at)) === lagosDay(w.now));
  if (dueR.length) lines.push(dueR.length === 1 ? 'You have a reminder due.' : `You have ${dueR.length} reminders due.`);
  if (!cards.length) lines.push(w.clients.length ? 'Nobody is waiting on a reply from you.' : 'You have no client spaces yet.');
  else lines.push(cards.length === 1 ? 'One client needs you first:' : `${cards.length} clients need you first:`);
  const more = [];
  if (changes.length) more.push(`${pl(changes.length, 'piece')} with change requests (${listAnd(Array.from(new Set(changes.map((x) => first(x.k.name)))))})`);
  if (review.length) more.push(`${pl(review.length, 'piece')} delivered and waiting for client approval`);
  if (sent.length) more.push(`${pl(sent.length, 'contract')} waiting for a signature`);
  if (drafts.length && detail) more.push(`${pl(drafts.length, 'contract draft')} not sent yet`);
  if (behind.length) more.push(`${pl(behind.length, 'project')} behind schedule (${listAnd(behind.map((k) => first(k.name)))})`);
  if (upset.length) more.push(`${listAnd(upset.map((k) => first(k.name)))} ${upset.length === 1 ? 'sounds' : 'sound'} unhappy lately`);
  if (newReq.length) more.push(`${pl(newReq.length, 'new project request')}`);
  if (newInq.length) more.push(`${pl(newInq.length, 'inquiry', 'inquiries')} this week`);
  const sp = w.spots; if (sp) more.push(`${pl(sp.left, 'golden spot')} left of ${sp.total}`);
  if (laterR.length) more.push(`${pl(laterR.length, 'reminder')} later today`);
  const shrinking = w.clients.filter((k) => k.growth && k.growth.totals && k.growth.totals.days >= 7 && k.growth.totals.gain < 0);
  if (shrinking.length) more.push(`${listAnd(shrinking.map((k) => first(k.name)))} lost followers lately`);
  const text = lines.join(' ') + (more.length ? `\n\nAlso: ${more.join('; ')}.` : '');
  const chips = [];
  if (changes.length || review.length) chips.push('What is waiting for approval?');
  if (behind.length) chips.push('Which projects are behind?');
  if (upset.length) chips.push('How are my clients feeling?');
  if (newInq.length || newReq.length) chips.push('Show new inquiries');
  if (laterR.length && !dueR.length) chips.push('Show my reminders');
  const out = { text, cards, chips: chips.slice(0, 3) };
  if (dueR.length) out.reminders = remRows(dueR, w.now);
  return out;
}

function unreadAnswer(w, f) {
  const range = timeRange(f, w.now);
  let list = w.clients.filter((k) => k.digest.needsReply);
  if (range) list = w.clients.filter((k) => k.msgs.some((m) => m.from === 'client' && Date.parse(m.at) >= range.from && Date.parse(m.at) < range.to));
  list.sort((a, b) => (a.digest.waitingSince || a.lastMessageAt || '') < (b.digest.waitingSince || b.lastMessageAt || '') ? -1 : 1);
  if (!list.length) return { text: range ? `No client messages ${range.label}.` : pick(['You are all caught up. Nobody is waiting for a reply.', 'Inbox zero. Every client has a reply from you.', 'Nobody is waiting on you right now.'], f.original) };
  const cards = list.map((k) => {
    const ask = k.digest.openAsks[k.digest.openAsks.length - 1];
    const sub = tidyP(k.digest.needsReply ? `${pl(k.digest.pending, 'message')}, waiting ${k.digest.waitingFor}${ask ? '. ' + snippet(ask.text, 90) : ''}` : `Wrote ${whenText(k.lastClientAt, w.now)}`);
    return cardFor(k, sub, k.digest.flags.includes('urgent') ? 'hot' : 'warm');
  });
  const lead = range ? `${pl(list.length, 'client')} wrote to you ${range.label}:` : (list.length === 1 ? `${list[0].name} is waiting for your reply.` : `${list.length} clients are waiting for your reply, longest wait first:`);
  return { text: lead, cards, chips: list[0] ? [`Help me reply to ${first(list[0].name)}`, `What did ${first(list[0].name)} say?`] : [] };
}

function clientStatus(k, w, detail) {
  const n = first(k.name); const p = k.project; const out = [];
  out.push(`${k.name}${k.golden ? ', Golden client' : ''}.`);
  if (!p) out.push(`No project has started yet.`);
  else {
    const s = p.stats;
    out.push(`${p.title || 'Project'}: day ${s.day} of ${s.days}. ${s.done} of ${s.total} pieces done (${s.percent}%).`);
    const parts = [];
    if (s.approved) parts.push(`${s.approved} approved`);
    if (s.delivered) parts.push(`${s.delivered} waiting for ${n} to review`);
    if (s.changes) parts.push(`${s.changes} with change requests`);
    if (s.working) parts.push(`${s.working} in progress`);
    if (parts.length) out.push(cap(listAnd(parts)) + '.');
    if (k.behind) out.push(`This is behind schedule: by now about ${k.behind.expected} pieces should be done.`);
    if (p.confirmedAt) out.push(`${n} confirmed the project is complete.`);
  }
  out.push(k.digest.needsReply ? `${n} is waiting for your reply (${k.digest.waitingFor}).` : (k.msgs.length ? `You are up to date with the chat.` : `No messages yet.`));
  if (k.msgs.some((m) => m.from === 'client')) out.push(`Mood lately: ${moodWord(k.digest.mood)}${k.digest.trend !== 'steady' ? ', ' + k.digest.trend : ''}.`);
  if (detail) {
    const sentC = k.contracts.find((x) => x.status === 'sent'); const signedC = k.contracts.find((x) => x.status === 'signed');
    if (signedC) out.push(`Contract ${signedC.number} is signed.`); else if (sentC) out.push(`Contract ${sentC.number} is waiting for ${n}'s signature.`);
    if (k.lastSeenAt) out.push(`Last opened their space ${whenText(k.lastSeenAt, w.now)}.`);
  }
  return { text: out.join(' '), cards: [cardFor(k, clientLine(k, w))], chips: [`What did ${n} say?`, `Is ${n} happy?`, k.digest.needsReply ? `Help me reply to ${n}` : `Message ${n}`] };
}
const moodWord = (m) => ({ happy: 'happy', neutral: 'calm', concerned: 'a little concerned', upset: 'upset' }[m] || 'calm');

function clientMessages(k, w, f, detail) {
  const n = first(k.name);
  const cm = k.msgs.filter((m) => m.from === 'client');
  if (!cm.length) return { text: `${n} has not sent any messages yet.`, chips: [`Message ${n}`] };
  const range = timeRange(f, w.now);
  let pickList = k.digest.needsReply ? k.msgs.slice(-k.digest.pending).filter((m) => m.from === 'client') : cm.slice(-3);
  if (range) pickList = cm.filter((m) => Date.parse(m.at) >= range.from && Date.parse(m.at) < range.to);
  if (detail) pickList = cm.slice(-6);
  if (!pickList.length) return { text: `${n} did not write ${range ? range.label : 'recently'}. Their last message was ${whenText(cm[cm.length - 1].at, w.now)}.` };
  const lines = pickList.slice(-6).map((m) => { const a = insight.analyzeMessage(m); return tidyP(`${cap(whenText(m.at, w.now))}: ${a.rephrase}${m.file ? ' (sent a file: ' + m.file.name + ')' : ''}${a.urgent ? ' Marked urgent.' : ''}`); });
  const d = k.digest;
  const head = (d.needsReply ? `${n} has ${d.pending === 1 ? 'one message' : d.pending + ' messages'} waiting for your reply (${d.waitingFor}).` : `You are up to date with ${n}.`) + ` Mood lately: ${moodWord(d.mood)}${d.trend !== 'steady' ? ', ' + d.trend : ''}.`;
  const text = `${head}\n\n${lines.join('\n')}`;
  return { text, cards: [cardFor(k, 'Open the chat')], chips: [`Help me reply to ${n}`, `Is ${n} happy?`, `How is ${n}'s project going?`] };
}

function clientMood(k, w) {
  const n = first(k.name); const d = k.digest;
  if (!k.msgs.some((m) => m.from === 'client')) return { text: `${n} has not written yet, so I cannot tell how they feel.` };
  const lines = [`${n} sounds ${moodWord(d.mood)} lately${d.trend !== 'steady' ? ' and the mood is ' + d.trend : ''}.`];
  const concern = k.msgs.filter((m) => m.from === 'client').map((m) => ({ m, a: insight.analyzeMessage(m) })).filter((x) => x.a.tags.includes('concern')).slice(-2);
  if (concern.length) lines.push(tidyP(`What worried them: ${concern.map((x) => x.a.rephrase.replace(/\.$/, '')).join(' ')}`));
  if (k.reviews && k.reviews.length) { const avg = k.reviews.reduce((s, r) => s + r.stars, 0) / k.reviews.length; lines.push(`Their ratings average ${Math.round(avg * 10) / 10} out of 5.`); }
  if (d.needsReply) lines.push(`They are waiting for your reply (${d.waitingFor}), answering soon will help.`);
  return { text: lines.join(' '), cards: [cardFor(k, clientLine(k, w))], chips: [`Help me reply to ${n}`, `What did ${n} say?`] };
}

function clientWork(k, w) {
  const n = first(k.name); const p = k.project;
  if (!p) return { text: `${n} has no project yet.`, cards: [cardFor(k, 'Open to start one')] };
  const items = p.items; const by = (st) => items.filter((i) => i.status === st);
  const out = [];
  const ch = by('changes'); const dv = by('delivered'); const wk = by('working'); const pn = by('planned');
  if (ch.length) out.push(`Changes asked on ${pl(ch.length, 'piece')}: ${ch.slice(0, 4).map((i) => i.title + (i.changeRequest && i.changeRequest.text ? ` ("${snippet(i.changeRequest.text, 70)}")` : '')).join('; ')}.`);
  if (dv.length) out.push(`Waiting for ${n} to approve: ${listAnd(dv.slice(0, 6).map((i) => i.title))}${dv.length > 6 ? ' and ' + (dv.length - 6) + ' more' : ''}.`);
  if (wk.length) out.push(`In progress: ${listAnd(wk.slice(0, 6).map((i) => i.title))}.`);
  if (pn.length) { const nextWeek = Math.min(...pn.map((i) => i.week || 1)); const nx = pn.filter((i) => (i.week || 1) === nextWeek); out.push(`Next up (week ${nextWeek}): ${listAnd(nx.slice(0, 6).map((i) => i.title))}${nx.length > 6 ? ' and more' : ''}.`); }
  if (!out.length) out.push(p.stats.total ? `Everything is approved. ${p.confirmedAt ? n + ' confirmed the project is complete.' : ''}` : 'The roadmap has no pieces yet.');
  if (k.behind) out.push(`Behind schedule: about ${k.behind.expected} should be done by day ${p.stats.day}, only ${p.stats.done} ${p.stats.done === 1 ? 'is' : 'are'}.`);
  else if (p.stats.total && !p.confirmedAt) out.unshift(`On track: day ${p.stats.day} of ${p.stats.days}, ${p.stats.done} of ${p.stats.total} done.`);
  return { text: out.join('\n'), cards: [cardFor(k, `${p.stats.percent}% done`)], chips: ch.length ? [`Tell ${n} the changes are in progress`] : [`How is ${n} doing?`] };
}

function clientCalls(k, w, detail) {
  const n = first(k.name);
  if (k.callWaiting) return { text: `${n} is waiting on a live call right now (since ${clock(Date.parse(k.callWaiting.at))}).`, buttons: [{ label: `Join the call with ${n}`, act: { type: 'call', clientId: k.id } }] };
  const done = k.calls.filter((c) => c.startedAt);
  if (!done.length) return { text: `You have not had a call with ${n} yet.`, buttons: [{ label: `Start a call with ${n}`, act: { type: 'call', clientId: k.id } }] };
  const c = done[0]; const s = c.summary || {};
  const out = [`Last call with ${n}: ${whenText(c.startedAt, w.now)}, ${Math.max(1, Math.round((c.durationSec || 0) / 60))} min.`];
  if (s.overview) out.push(s.overview);
  if (s.needs && s.needs.length) out.push(`They asked for: ${s.needs.slice(0, detail ? 8 : 3).map((x) => x.text.replace(/\.$/, '')).join('; ')}.`);
  if (s.questions && s.questions.length) out.push(`Questions: ${s.questions.slice(0, detail ? 6 : 2).map((x) => x.text.replace(/\.$/, '')).join('; ')}.`);
  if (s.deadlines && s.deadlines.length) out.push(`Timing mentioned: ${s.deadlines.join(', ')}.`);
  if (!s.overview && !(s.needs || []).length) out.push(c.lines ? 'The captions did not catch any clear requests.' : 'No captions were captured on that call.');
  if (c.recordings && c.recordings.length) out.push(`There ${c.recordings.length === 1 ? 'is a recording' : 'are ' + c.recordings.length + ' recordings'} in their space.`);
  if (done.length > 1) out.push(`${pl(done.length, 'call')} in total.`);
  return { text: out.join(' '), cards: [cardFor(k, 'Open calls and recordings')] };
}

function clientContract(k, w) {
  const n = first(k.name); const list = k.contracts;
  if (!list.length) return { text: `There is no contract for ${n} yet. You can start one in their space.`, cards: [cardFor(k, 'Open to write a contract', '')], chips: [] };
  const lines = list.slice(0, 4).map((c) => {
    const st = c.status === 'signed' ? `signed by both ${whenText(c.signedAt, w.now)} and locked` : c.status === 'sent' ? `sent ${whenText(c.sentAt, w.now)}, waiting for ${n} to sign` : c.status === 'void' ? 'cancelled' : 'a draft, not sent yet';
    return `${c.number} "${c.title}"${c.total ? ' (' + money(c.currency, c.total) + ')' : ''}: ${st}.`;
  });
  const draft = list.find((c) => c.status === 'draft');
  return { text: lines.join('\n'), cards: [cardFor(k, 'Open the contract')], chips: draft ? [`In ${n}'s contract, set total to 500000`, `In ${n}'s contract, add a clause about late payment`] : [] };
}

function clientContact(k, f) {
  const n = first(k.name);
  const btn = [{ label: `Email ${n} a login link`, act: { type: 'access', clientId: k.id } }];
  if (/password|passcode/.test(f.text)) return { text: `Passwords are private, so I never show them. ${n} ${k.hasPassword ? 'has a password set' : 'has not set a password yet'}. If they are locked out, I can email them a fresh login link.`, buttons: btn };
  if (/\b(code|login|access|link)\b/.test(f.text)) return { text: `I can email ${n} a fresh login link, or you can open their space for a login code.`, buttons: btn, cards: [cardFor(k, 'Open their space')] };
  const out = [`${k.name}: ${k.email}`];
  if (k.whatsapp) out.push(`WhatsApp: ${k.whatsapp}`);
  out.push(`Joined ${whenText(k.createdAt, Date.now())}.`);
  return { text: out.join('\n'), cards: [cardFor(k, 'Open their space')] };
}

function listClients(w, f) {
  if (!w.clients.length) return { text: 'You have no client spaces yet. Coaches who claim a spot get one automatically, or you can add one in the Client portal tab.' };
  const count = f.has('count') || /^how many\b/.test(f.text);
  const golden = w.clients.filter((k) => k.golden).length;
  const active = w.clients.filter((k) => k.project && !k.project.confirmedAt).length;
  const head = `You have ${pl(w.clients.length, 'client')}${golden ? ` (${golden} golden)` : ''}, ${active} with an active project.`;
  if (count) return { text: head, chips: ['List my clients'] };
  const cards = w.clients.slice().sort((a, b) => ((b.lastMessageAt || b.createdAt || '') > (a.lastMessageAt || a.createdAt || '') ? 1 : -1)).slice(0, 12).map((k) => cardFor(k, clientLine(k, w) || 'No project yet'));
  return { text: head + (w.clients.length > 12 ? ' Here are the 12 most recent:' : ''), cards };
}

function moodAll(w) {
  const talked = w.clients.filter((k) => k.msgs.some((m) => m.from === 'client'));
  if (!talked.length) return { text: 'No client has written yet, so there is no mood to read.' };
  const order = { upset: 0, concerned: 1, neutral: 2, happy: 3 };
  const list = talked.slice().sort((a, b) => order[a.digest.mood] - order[b.digest.mood]);
  const bad = list.filter((k) => order[k.digest.mood] <= 1);
  const head = bad.length ? `${listAnd(bad.map((k) => first(k.name)))} ${bad.length === 1 ? 'needs' : 'need'} some care.` : 'Nobody sounds unhappy right now.';
  return { text: head, cards: list.slice(0, 10).map((k) => cardFor(k, `${cap(moodWord(k.digest.mood))}${k.digest.trend !== 'steady' ? ', ' + k.digest.trend : ''}`, order[k.digest.mood] <= 1 ? 'hot' : '')) };
}

function approvalsAll(w) {
  const rows = [];
  w.clients.forEach((k) => {
    if (!k.project) return;
    const ch = k.project.items.filter((i) => i.status === 'changes'); const dv = k.project.items.filter((i) => i.status === 'delivered');
    if (ch.length || dv.length) rows.push({ k, ch, dv });
  });
  if (!rows.length) return { text: 'Nothing is waiting. No open change requests and nothing waiting for approval.' };
  const tc = rows.reduce((s, r) => s + r.ch.length, 0), td = rows.reduce((s, r) => s + r.dv.length, 0);
  const head = [tc ? `${pl(tc, 'piece')} with change requests for you to do` : '', td ? `${pl(td, 'piece')} waiting for clients to approve` : ''].filter(Boolean).join(', and ') + '.';
  return { text: cap(head), cards: rows.map((r) => cardFor(r.k, [r.ch.length ? `Changes: ${listAnd(r.ch.slice(0, 3).map((i) => i.title))}` : '', r.dv.length ? `To approve: ${r.dv.length}` : ''].filter(Boolean).join('. '), r.ch.length ? 'warm' : '')) };
}

function behindAll(w) {
  const list = w.clients.filter((k) => k.behind);
  const active = w.clients.filter((k) => k.project && !k.project.confirmedAt);
  if (!active.length) return { text: 'No active projects right now.' };
  if (!list.length) return { text: `All ${pl(active.length, 'active project')} are on track.`, chips: ['What is waiting for approval?'] };
  return { text: `${pl(list.length, 'project')} behind schedule:`, cards: list.map((k) => cardFor(k, `Day ${k.project.stats.day} of ${k.project.stats.days}: ${k.project.stats.done} done, about ${k.behind.expected} expected`, 'warm')) };
}

function contractsAll(w, f) {
  const rows = []; w.clients.forEach((k) => k.contracts.forEach((c) => rows.push({ k, c })));
  if (!rows.length) return { text: 'No contracts yet. Open a client space to write one.' };
  const sent = rows.filter((r) => r.c.status === 'sent'), signed = rows.filter((r) => r.c.status === 'signed'), drafts = rows.filter((r) => r.c.status === 'draft');
  const head = `${pl(signed.length, 'signed contract')}, ${sent.length} waiting for a signature, ${pl(drafts.length, 'draft')}.`;
  const show = (/\b(not|unsigned|waiting|pending)\b/.test(f.text) ? sent.concat(drafts) : sent.concat(drafts, signed)).slice(0, 10);
  return { text: head, cards: show.map((r) => cardFor(r.k, `${r.c.number}: ${r.c.status === 'sent' ? 'waiting for signature' : r.c.status === 'draft' ? 'draft' : 'signed'}`, r.c.status === 'sent' ? 'warm' : '')) };
}

function callsAll(w) {
  const waiting = w.clients.filter((k) => k.callWaiting);
  const rows = []; w.clients.forEach((k) => k.calls.filter((c) => c.startedAt).forEach((c) => rows.push({ k, c })));
  rows.sort((a, b) => (a.c.startedAt < b.c.startedAt ? 1 : -1));
  if (!waiting.length && !rows.length) return { text: 'No calls yet. You can start one from any client\'s Messages.' };
  const head = waiting.length ? `${listAnd(waiting.map((k) => first(k.name)))} ${waiting.length === 1 ? 'is' : 'are'} waiting on a live call now.` : `Your last ${pl(Math.min(rows.length, 6), 'call')}:`;
  const cards = waiting.map((k) => cardFor(k, 'Waiting on a live call now', 'hot')).concat(rows.slice(0, 6).map((r) => cardFor(r.k, `${cap(whenText(r.c.startedAt, w.now))}, ${Math.max(1, Math.round((r.c.durationSec || 0) / 60))} min`)));
  return { text: head, cards };
}

function spotsAnswer(w) {
  const s = w.spots; if (!s) return { text: 'I could not read the spots right now.' };
  const out = [`${pl(s.left, 'golden spot')} available, ${s.claimed} claimed, out of ${s.total}.`];
  if (!s.open) out.push('Claiming is switched off on the site at the moment.');
  const names = Array.from(new Set(w.claims.map((c) => String(c.name || '').trim()).filter(Boolean)));
  if (names.length) out.push(`Claimed by ${listAnd(names.slice(0, 8))}.`);
  return { text: out.join(' ') };
}

function inquiriesAnswer(w, f) {
  const range = timeRange(f, w.now) || { from: w.now - 14 * DAY, to: w.now + DAY, label: 'in the last 2 weeks' };
  const inq = w.inquiries.filter((q) => Date.parse(q.createdAt) >= range.from && Date.parse(q.createdAt) < range.to);
  const req = w.requests.filter((r) => r.status === 'new');
  if (!inq.length && !req.length) return { text: `No new inquiries ${range.label} and no project requests waiting.` };
  const out = [];
  if (req.length) out.push(`${pl(req.length, 'project request')} waiting for you to accept or decline: ${listAnd(req.slice(0, 5).map((r) => r.name))}.`);
  if (inq.length) out.push(`${pl(inq.length, 'inquiry', 'inquiries')} ${range.label}: ${inq.slice(0, 6).map((q) => `${q.name} (${q.service || 'General'}, ${whenText(q.createdAt, w.now)})`).join('; ')}.`);
  return { text: out.join('\n'), buttons: [{ label: 'Open Inquiries', act: { type: 'tab', tab: 'inquiries' } }] };
}

function deadlinesAnswer(w) {
  const rows = [];
  w.clients.forEach((k) => {
    k.digest.flags.filter((x) => /^deadline/.test(x)).forEach((x) => rows.push(cardFor(k, `Mentioned: ${x.replace(/^deadline:\s*/, '')}`, 'warm')));
    if (k.project && !k.project.confirmedAt && k.project.stats.days - k.project.stats.day <= 5 && k.project.stats.percent < 100) rows.push(cardFor(k, `Project ends in ${pl(Math.max(0, k.project.stats.days - k.project.stats.day), 'day')}, ${k.project.stats.percent}% done`, 'warm'));
  });
  if (!rows.length) return { text: 'No deadlines in unanswered messages, and no project ends in the next 5 days.' };
  return { text: 'Here is what has a date on it:', cards: rows };
}

function joinedAnswer(w, f) {
  const range = timeRange(f, w.now) || { from: w.now - 14 * DAY, to: w.now + DAY, label: 'in the last 2 weeks' };
  const list = w.clients.filter((k) => Date.parse(k.createdAt) >= range.from && Date.parse(k.createdAt) < range.to).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  if (!list.length) return { text: `No new clients ${range.label}.` };
  return { text: `${pl(list.length, 'new client')} ${range.label}:`, cards: list.map((k) => cardFor(k, `Joined ${whenText(k.createdAt, w.now)}${k.claimId ? ', claimed a golden spot' : k.selfSignup ? ', registered themselves' : ''}`)) };
}

function quietAnswer(w) {
  const list = w.clients.filter((k) => !k.disabled).map((k) => ({ k, last: [k.lastSeenAt, k.lastClientAt].filter(Boolean).sort().pop() || null })).filter((x) => !x.last || w.now - Date.parse(x.last) > 5 * DAY);
  if (!list.length) return { text: 'Everyone has been active in the last 5 days.' };
  return { text: `${pl(list.length, 'client')} quiet for more than 5 days:`, cards: list.slice(0, 12).map((x) => cardFor(x.k, x.last ? `Last active ${whenText(x.last, w.now)}` : 'Never opened their space')), chips: list[0] ? [`Message ${first(list[0].k.name)}`] : [] };
}

// ---------- Task 18: growth, website, reminders, search, roadmap updates ----------
function compact(n) {
  n = Math.abs(Number(n) || 0);
  const f = (v, u) => `${v >= 100 ? Math.round(v) : Math.round(v * 10) / 10}${u}`;
  if (n >= 1e9) return f(n / 1e9, 'B'); if (n >= 1e6) return f(n / 1e6, 'M'); if (n >= 1e4) return f(n / 1e3, 'K');
  return n.toLocaleString('en-US');
}
// the growth report talks to the client ("your audience"); here we talk about the client
const aboutClient = (t, n) => String(t || '').replace(/\bYour\b/g, `${n}'s`).replace(/\byour\b/g, 'their').replace(/\bYou\b/g, n).replace(/\byou\b/g, 'they');
function growthLine(gr) {
  if (!gr) return '';
  const t = gr.totals;
  if (t && t.days > 0) return `${t.gain >= 0 ? '+' : '−'}${compact(t.gain)} in ${t.days} ${t.days === 1 ? 'day' : 'days'}${t.pct != null ? ` (${t.pct >= 0 ? '+' : '−'}${Math.abs(Math.round(t.pct * 10) / 10)}%)` : ''}, ${compact(t.audience)} in total`;
  if (t) return `${compact(t.audience)} followers, growth shows after the next daily check`;
  return gr.accounts.length ? `Tracking ${listAnd(gr.accounts)}` : '';
}
function bestTimesText(gr) {
  const b = (gr && gr.bestTimes) || [];
  if (!b.length) return '';
  return b.map((x) => `${x.label}: ${x.when}${x.range ? ` (${x.range})` : ''}${x.lift && x.lift > 1.05 ? `, about ${Math.round(x.lift * 10) / 10}× the views of other times` : ''}`).join('\n');
}
function clientGrowth(k, w, f, detail) {
  const n = first(k.name); const gr0 = k.growth;
  const gr = gr0 && Object.assign({}, gr0, { headline: aboutClient(gr0.headline, n), work: aboutClient(gr0.work, n), wins: gr0.wins.map((x) => ({ ...x, text: aboutClient(x.text, n) })), watch: gr0.watch.map((x) => ({ ...x, text: aboutClient(x.text, n) })), next: gr0.next.map((x) => ({ ...x, text: aboutClient(x.text, n) })) });
  if (!gr) return { text: `I am not tracking any profiles for ${n} yet. Open ${n}'s space, go to Report, and paste their profile links. I read them once a day after that.`, cards: [cardFor(k, 'Open to add profile links')] };
  const wantTimes = /\bbesttime\b/.test(f.text) || (f.has('post') && /\b(best|when|time|times|day|hour)\b/.test(f.text));
  const bt = bestTimesText(gr);
  const out = [];
  if (wantTimes) {
    out.push(bt ? `Best times to post for ${n} (${gr.tz || 'Lagos time'}):\n${bt}` : `I do not know ${n}'s best posting times yet. I need about 6 posts with their times. They fill in as I read the profiles, or you can log posts in the Report tab.`);
    if (gr.headline) out.push(gr.headline);
  } else {
    out.push(gr.headline || `Tracking ${listAnd(gr.accounts)} for ${n}. Numbers show after the first daily check.`);
    if (gr.work) out.push(gr.work);
    if (gr.wins.length) out.push(`Going well: ${gr.wins.slice(0, detail ? 3 : 1).map((x) => x.text.replace(/\.$/, '')).join('; ')}.`);
    if (gr.watch.length) out.push(`Watch: ${gr.watch.slice(0, detail ? 3 : 1).map((x) => x.text.replace(/\.$/, '')).join('; ')}.`);
    if (bt) out.push(`Best times to post:\n${bt}`);
    if (detail && gr.next.length) out.push(`Next steps: ${gr.next.map((x) => x.text.replace(/\.$/, '')).join('; ')}.`);
  }
  const chips = [];
  if (!wantTimes && bt) chips.push(`Best time to post for ${n}`);
  if (!detail && (gr.next.length || gr.wins.length > 1)) chips.push('Tell me more');
  if (wantTimes) chips.push(`How is ${n}'s growth?`);
  return { text: tidyP(out.join('\n\n')), cards: [cardFor(k, growthLine(gr) || 'Open the report')], chips: chips.slice(0, 3) };
}
function growthAll(w, f) {
  const withG = w.clients.filter((k) => k.growth);
  if (!withG.length) return { text: 'No client has profile links tracked yet. Open a client, go to Report, and paste their profile links. I read them once a day and tell you who is growing.' };
  const wantTimes = /\bbesttime\b/.test(f.text);
  const score = (k) => (k.growth.totals && k.growth.totals.pct != null ? k.growth.totals.pct : -Infinity);
  const list = withG.slice().sort((a, b) => score(b) - score(a));
  if (wantTimes) {
    const rows = list.filter((k) => k.growth.bestTimes.length);
    if (!rows.length) return { text: 'I do not have enough posts yet to know the best times. I need about 6 posts per account. Say a client name, for example "best time to post for ' + first(list[0].name) + '".' };
    return { text: 'Best times to post (' + (rows[0].growth.tz || 'Lagos time') + '):\n' + rows.map((k) => `${first(k.name)}: ${k.growth.bestTimes.map((x) => `${x.label} ${x.when}`).join('; ')}`).join('\n'), cards: rows.slice(0, 8).map((k) => cardFor(k, growthLine(k.growth))) };
  }
  const up = list.filter((k) => k.growth.totals && k.growth.totals.days > 0 && k.growth.totals.gain > 0);
  const down = list.filter((k) => k.growth.totals && k.growth.totals.days > 0 && k.growth.totals.gain < 0);
  const out = [`Tracking growth for ${pl(withG.length, 'client')}.`];
  if (up.length) out.push(`Growing: ${listAnd(up.slice(0, 5).map((k) => first(k.name)))}.`);
  if (down.length) out.push(`Going down: ${listAnd(down.map((k) => first(k.name)))}. Worth a look.`);
  const missing = w.clients.filter((k) => !k.growth && k.project).length;
  if (missing) out.push(`${pl(missing, 'client')} with a project ${missing === 1 ? 'has' : 'have'} no profile links yet.`);
  return { text: out.join(' '), cards: list.slice(0, 10).map((k) => cardFor(k, growthLine(k.growth), k.growth.totals && k.growth.totals.gain < 0 ? 'warm' : '')), chips: ['Best times to post', up[0] ? `How is ${first(up[0].name)}'s growth?` : ''].filter(Boolean) };
}
function siteContent(w) {
  const s = w.site || {};
  const out = [`Your website shows ${pl(s.portfolio || 0, 'portfolio project')}, ${pl(s.coachVideos || 0, 'coach video')}, ${pl(s.programs || 0, 'program')} and ${pl(s.logos || 0, 'client logo')}.`];
  const miss = [];
  if (!s.introVideo) miss.push('an intro video');
  if (!s.portfolio) miss.push('portfolio projects');
  if (!s.email && !s.whatsapp) miss.push('a contact email or WhatsApp');
  if (miss.length) out.push(`Still missing: ${listAnd(miss)}.`);
  else out.push('The intro video and contact details are set.');
  return { text: out.join(' '), buttons: [{ label: 'Open Website', act: { type: 'tab', major: 'website', tab: 'portfolio' } }] };
}

// "tomorrow at 3pm", "in 2 hours", "on Monday", "12 Dec" (Lagos time, UTC+1)
const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseWhen(text, now) {
  let s = ' ' + String(text || '') + ' ';
  const OFF = 3600000; // Lagos has no daylight saving
  const L = new Date(now + OFF);
  const y0 = L.getUTCFullYear(), m0 = L.getUTCMonth(), d0 = L.getUTCDate();
  const at = (y, m, d, h, mi) => Date.UTC(y, m, d, h, mi || 0) - OFF;
  let dayShift = null, date = null, hour = null, min = 0, rel = null, part = null;
  const cut = (rx) => { const m = s.match(rx); if (m) s = s.replace(m[0], ' '); return m; };
  let m;
  if ((m = cut(/\bin\s+(?:(an?|one|half an?|\d+(?:\.\d+)?)\s*)(minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i))) {
    const q = /half/i.test(m[1]) ? 0.5 : /^(an?|one)$/i.test(m[1]) ? 1 : parseFloat(m[1]);
    const u = m[2].toLowerCase(); const ms = /^min/.test(u) ? 60000 : /^h/.test(u) ? 3600000 : /^d/.test(u) ? DAY : 7 * DAY;
    rel = now + q * ms;
  }
  if ((m = cut(/\bin\s+half\s+an?\s+hour\b/i))) rel = now + 1800000;
  if ((m = cut(/\b(?:later )?tonight\b/i))) { dayShift = 0; part = 'night'; }
  if ((m = cut(/\btomorrow(?:\s+(morning|afternoon|evening|night))?\b/i))) { dayShift = 1; part = m[1] ? m[1].toLowerCase() : part; }
  if ((m = cut(/\b(?:later )?today\b/i))) dayShift = 0;
  if ((m = cut(/\bthis\s+(morning|afternoon|evening)\b/i))) { dayShift = 0; part = m[1].toLowerCase(); }
  if ((m = cut(/\bnext\s+week\b/i))) { const wd = L.getUTCDay(); dayShift = ((8 - wd) % 7) || 7; }
  if ((m = cut(/\b(?:(?:on|next|this|coming)\s+)?(sun|mon|tues|wednes|thurs|fri|satur)day\b(?:\s+(morning|afternoon|evening|night))?/i)) || (m = cut(/\b(?:on|next|this)\s+(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b(?:\s+(morning|afternoon|evening|night))?/i))) {
    const idx = WD.findIndex((d) => d.startsWith(m[1].toLowerCase().slice(0, 3)));
    let diff = (idx - L.getUTCDay() + 7) % 7; if (diff === 0) diff = 7; dayShift = diff; if (m[2]) part = m[2].toLowerCase();
  }
  if ((m = cut(/\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i)) || (m = cut(/\b(?:on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/i))) {
    const dd = /^\d/.test(m[1]) ? parseInt(m[1], 10) : parseInt(m[2], 10); const mm = MON.indexOf((/^\d/.test(m[1]) ? m[2] : m[1]).toLowerCase().slice(0, 3));
    let yy = y0; if (Date.UTC(yy, mm, dd) < Date.UTC(y0, m0, d0)) yy++;
    date = { y: yy, m: mm, d: dd };
  }
  if ((m = cut(/\b(?:at|by|around|for)?\s*(noon|midday|midnight)\b/i))) { hour = /midnight/i.test(m[1]) ? 0 : 12; }
  if ((m = cut(/\b(?:at|by|around|from)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?=\W)/i)) || (m = cut(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\W)/i)) || (m = cut(/\b(\d{1,2})[:](\d{2})\b/))) {
    let h = parseInt(m[1], 10); const ap = (m[3] || '').toLowerCase().replace(/\./g, '');
    if (h <= 24) {
      if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
      if (!ap && !m[2] && h >= 1 && h <= 7) h += 12;
      if (!ap && part && /afternoon|evening|night/.test(part) && h < 12) h += 12;
      hour = h % 24; min = m[2] ? parseInt(m[2], 10) : 0;
    }
  }
  if (!part && (m = cut(/\b(?:in the\s+)?(morning|afternoon|evening)\b/i))) part = m[1].toLowerCase();
  const rest = s.replace(/\s{2,}/g, ' ').trim();
  let t = null;
  if (rel != null && dayShift == null && !date && hour == null) t = rel;
  else if (dayShift != null || date || hour != null || part) {
    const base = date ? Date.UTC(date.y, date.m, date.d) : Date.UTC(y0, m0, d0) + (dayShift || 0) * DAY;
    const B = new Date(base);
    const hh = hour != null ? hour : part === 'morning' ? 9 : part === 'afternoon' ? 14 : part === 'evening' ? 18 : part === 'night' ? 20 : 9;
    t = at(B.getUTCFullYear(), B.getUTCMonth(), B.getUTCDate(), hh, hour != null ? min : 0);
    if (t <= now && dayShift == null && !date) t += DAY; // "at 3pm" when 3pm has passed means tomorrow
  }
  return { at: t, rest };
}
function dueText(at, now) {
  if (!at) return 'no set time';
  const d = lagosDay(at), today = lagosDay(now), tom = lagosDay(now + DAY);
  const c = clock(at);
  if (d === today) return `today at ${c}`;
  if (d === tom) return `tomorrow at ${c}`;
  if (at > now && at - now < 6 * DAY) return `${new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long' }).format(new Date(at))} at ${c}`;
  return `${dayMonth(at)} at ${c}`;
}
function remRows(list, now) {
  return list.map((r) => ({ id: r.id, text: r.text, when: dueText(r.at ? Date.parse(r.at) : null, now), due: !!(r.at && Date.parse(r.at) <= now), clientId: r.clientId || '' }));
}
function remindersAnswer(w) {
  const list = (w.reminders || []).slice().sort((a, b) => (a.at || '9') < (b.at || '9') ? -1 : 1);
  if (!list.length) return { text: 'You have no reminders. Say something like "remind me to call Ada tomorrow at 10am".', chips: ['Remind me to check messages in 1 hour'] };
  const due = list.filter((r) => r.at && Date.parse(r.at) <= w.now).length;
  return { text: `${pl(list.length, 'reminder')}${due ? `, ${due} due now` : ''}. Tap the tick when one is done.`, reminders: remRows(list, w.now) };
}
function makeReminder(body, w, ctx) {
  const pw = parseWhen(body, w.now);
  let text = pw.rest.replace(/^(?:to|about|that|for|of|:|,|-)\s+/i, '').replace(/^(?:make (?:i|me)|i go|i (?:should|need to|have to|must|will)|i'?ll)\s+/i, '').replace(/^(?:to)\s+/i, '').replace(/[\s,.;:-]+$/, '').trim();
  const hits = text ? findClients(text, w.clients) : [];
  const k = hits[0] && hits[0].score >= 1.9 ? hits[0].c : null;
  if (k) namesOf(k).forEach((p) => { text = text.replace(new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), cap(p)); });
  return { text: cap(text), at: pw.at, clientId: k ? k.id : (ctx && /\b(him|her|them|they)\b/i.test(text) ? ctx.clientId || '' : ''), k };
}
function reminderReply(rem, w) {
  if (!rem.text) return { text: 'What should I remind you about?', pending: { type: 'need_reminder', at: rem.at ? new Date(rem.at).toISOString() : null } };
  if (!rem.at) return { text: `When should I remind you to ${rem.text.charAt(0).toLowerCase() + rem.text.slice(1)}?`, chips: ['In 1 hour', 'This evening', 'Tomorrow morning', 'No set time'], pending: { type: 'need_when', text: rem.text, clientId: rem.clientId || '' } };
  return {
    text: `Okay. I will remind you ${dueText(rem.at, w.now)}: ${rem.text}.`.replace(/([.!?])\.$/, '$1'),
    remember: { text: rem.text, at: new Date(rem.at).toISOString(), clientId: rem.clientId || '' },
    chips: ['Show my reminders']
  };
}

// search every chat for words ("who mentioned invoice", "find messages about the logo")
const SEARCH_STOP = new Set(['the', 'a', 'an', 'any', 'anything', 'something', 'word', 'words', 'messages', 'message', 'chats', 'chat', 'where', 'about', 'for', 'of', 'in', 'my', 'that', 'mentions', 'mention', 'mentioned', 'said', 'say']);
function searchAnswer(term, w, k) {
  const words = String(term || '').toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter((x) => x && !SEARCH_STOP.has(x));
  if (!words.length) return { text: 'What should I look for? For example: "find messages about the invoice".' };
  const roots = words.map((x) => (x.length > 4 ? stem(x) : x));
  const scope = k ? [k] : w.clients;
  const found = [];
  scope.forEach((c) => c.msgs.forEach((m) => {
    const t = String(m.text || '').toLowerCase(); if (!t) return;
    if (roots.every((r) => t.includes(r))) found.push({ c, m });
  }));
  found.sort((a, b) => (a.m.at < b.m.at ? 1 : -1));
  const q = words.join(' ');
  if (!found.length) return { text: `I found nothing about "${q}" in ${k ? first(k.name) + "'s chat" : 'any chat'}.`, chips: k ? [`What did ${first(k.name)} say?`] : ['Who is waiting for my reply?'] };
  const byClient = new Map(); found.forEach((x) => { if (!byClient.has(x.c.id)) byClient.set(x.c.id, x); });
  const show = k ? found.slice(0, 6) : Array.from(byClient.values()).slice(0, 8);
  const cut = (t) => { const lw = t.toLowerCase(); const i = Math.max(0, lw.indexOf(roots[0]) - 40); return (i > 0 ? '…' : '') + snippet(t.slice(i), 110); };
  return {
    text: k ? `${pl(found.length, 'message')} in ${first(k.name)}'s chat ${found.length === 1 ? 'mentions' : 'mention'} "${q}":` : `"${q}" comes up in ${pl(byClient.size, 'chat')} (${pl(found.length, 'message')}):`,
    cards: show.map((x) => cardFor(x.c, `${x.m.from === 'admin' ? 'You' : first(x.c.name)}, ${whenText(x.m.at, w.now)}: "${cut(x.m.text)}"`))
  };
}

// roadmap: "mark Ada's logo as delivered", "set week 2 video to working"
const STATUS_WORD = [
  [/^(?:delivered|done|ready|finished|finish|complete|completed|sent|deliver)$/i, 'delivered'],
  [/^(?:working|in progress|progress|started|ongoing|in the works|work in progress|wip|doing)$/i, 'working'],
  [/^(?:approved|approve|accepted|signed off)$/i, 'approved'],
  [/^(?:planned|not started|to ?do|pending|back to planned)$/i, 'planned']
];
const STATUS_LABEL = { delivered: 'delivered', working: 'in progress', approved: 'approved', planned: 'planned', changes: 'changes asked' };
function statusOf(word) { const hit = STATUS_WORD.find(([rx]) => rx.test(String(word || '').trim())); return hit ? hit[1] : null; }
function parseItemCommand(raw) {
  const s = raw.replace(/[\u2018\u2019]/g, "'").replace(/^(?:please|pls|abeg|kindly|ok|okay|now)[\s,]+/i, '').trim().replace(/[.!]+$/, '');
  let m = s.match(/^(?:mark|set|move|change|update|switch|put|make)\s+(.+?)\s+(?:as|to|into|in|=)\s+(delivered|done|ready|finished|complete|completed|sent|working|in progress|progress|started|ongoing|approved|planned|not started|to ?do|wip)$/i);
  if (m) return { target: m[1], status: statusOf(m[2]), soft: false };
  m = s.match(/^(?:mark|set)\s+(.+?)\s+(delivered|done|ready|finished|complete|completed|working|in progress|approved|planned)$/i);
  if (m) return { target: m[1], status: statusOf(m[2]), soft: false };
  m = s.match(/^(?:i|we)(?: have|'ve)?(?: just)? (delivered|finished|completed|started working on|started on|started)\s+(.+)$/i);
  if (m) return { target: m[2], status: /start/i.test(m[1]) ? 'working' : 'delivered', soft: false };
  m = s.match(/^(.+?)\s+(?:is|are|don|has been|have been|has|have)\s+(?:now\s+|all\s+|just\s+)?(done|ready|finished|finish|delivered|deliver|completed|complete|approved|in progress)(?:\s+(?:o|oo|sha|now|already|finally))?$/i);
  if (m && !/^(?:tell|let|inform|message|text|email|remind|ask|send|say)\b/i.test(m[1])) return { target: m[1], status: statusOf(m[2]), soft: true };
  return null;
}
function findItems(target, k, w) {
  const t = ' ' + String(target || '').toLowerCase().replace(/[\u2018\u2019]/g, "'") + ' ';
  let rest = t;
  const scope = k ? [k] : w.clients;
  if (k) namesOf(k).forEach((p) => { rest = rest.replace(new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s)?\\b`, 'g'), ' '); });
  const wk = (rest.match(/\bweek\s*(\d+)\b/) || [])[1];
  rest = rest.replace(/\bweek\s*\d+\b/g, ' ');
  const typeW = (rest.match(/\b(videos?|designs?|graphics?|flyers?|data|reports?)\b/) || [])[1];
  const type = typeW ? (/^vid/.test(typeW) ? 'video' : /^(design|graphic|flyer)/.test(typeW) ? 'design' : /^(data|report)/.test(typeW) ? 'data' : '') : '';
  const words = rest.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((x) => x && (x.length > 1 || /^\d$/.test(x)) && !['the', 'a', 'an', 'his', 'her', 'their', 'its', 'for', 'of', 'item', 'piece', 'one', 'this', 'that', 'on', 'roadmap', 'deliverable', 'and'].includes(x));
  const out = [];
  scope.forEach((c) => {
    if (!c.project) return;
    c.project.items.forEach((i) => {
      if (wk && String(i.week) !== String(wk)) return;
      const tw = String(i.title || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
      let hit = 0;
      words.forEach((x) => { if (tw.some((y) => y === x || stem(y) === stem(x) || (x.length >= 5 && y.length >= 5 && dl(x, y, 1) <= 1))) hit++; });
      let score = words.length ? hit / words.length : 0;
      if (type && i.type === type) score += words.length ? 0.15 : 0.6;
      if (wk) score += words.length ? 0.1 : 0.6;
      if (score >= 0.5) out.push({ c, i, score });
    });
  });
  out.sort((a, b) => b.score - a.score);
  if (out.length > 1 && out[0].score - out[1].score >= 0.3) return [out[0]];
  return out.filter((x) => x.score >= out[0].score - 0.05);
}
// "mark all of week 2 done", "all Ada's videos are ready": many pieces at once
function batchReply(hits, status, client, w) {
  const lab = STATUS_LABEL[status] || status;
  const todo = hits.filter((h) => h.i.status !== status && !(status === 'delivered' && h.i.status === 'approved'));
  const people = Array.from(new Set(todo.map((h) => h.c)));
  if (!todo.length) return { text: `${hits.length === 1 ? 'That piece is' : 'Those pieces are'} already ${lab}.` };
  if (people.length > 1 && !client) return { text: `That matches pieces for ${listAnd(people.map((c) => first(c.name)))}. Whose should I update?`, chips: people.slice(0, 4).map((c) => `Mark ${first(c.name)}'s ${/week\s*\d+/.test(w._batchTarget || '') ? (w._batchTarget.match(/week\s*\d+/) || [''])[0] : 'pieces'} ${lab}`) };
  const c = people[0]; const n = first(c.name);
  const names = todo.slice(0, 8).map((h) => h.i.title);
  const list = todo.map((h) => ({ clientId: c.id, itemId: h.i.id, title: h.i.title }));
  const btn = (notify) => ({ label: notify ? `Mark all ${todo.length} ${lab} and tell ${n}` : `Just mark them`, ghost: !notify, act: { type: 'items', clientId: c.id, name: c.name, status, notify, items: list } });
  return {
    text: tidyP(`Mark ${pl(todo.length, 'piece')} in ${n}'s roadmap as ${lab}? ${listAnd(names)}${todo.length > 8 ? ` and ${todo.length - 8} more` : ''}.`),
    buttons: status === 'delivered' ? [btn(true), btn(false)] : [Object.assign(btn(false), { label: `Mark all ${todo.length} ${lab}`, ghost: false })],
    cards: [cardFor(c, 'Open the roadmap')]
  };
}
function itemReply(hit, status, soft) {
  const { c, i } = hit; const n = first(c.name);
  const lab = STATUS_LABEL[status] || status;
  const r = itemReplyBody(c, i, n, lab, status, soft); r.lastItem = { c: c.id, i: i.id }; return r;
}
function itemReplyBody(c, i, n, lab, status, soft) {
  if (i.status === status) return { text: `"${i.title}" for ${n} is already ${lab}.`, cards: [cardFor(c, `Week ${i.week}, ${lab}`)] };
  const now = `${n}'s "${i.title}" (week ${i.week}) is currently ${STATUS_LABEL[i.status] || i.status}.`;
  if (status === 'delivered') {
    return {
      text: `${now} Mark it delivered?${i.link ? '' : ` It has no link yet, so ${n} will see it as delivered with nothing to open. Add the link in the roadmap if you want them to view it.`}`,
      buttons: [{ label: `Mark delivered and tell ${n}`, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: true, title: i.title, name: c.name } }, { label: 'Just mark it', ghost: true, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: false, title: i.title, name: c.name } }],
      chips: soft ? [`Tell ${n} the ${i.title} is ready`] : []
    };
  }
  return { text: `${now} Change it to ${lab}?`, buttons: [{ label: `Mark ${lab}`, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: false, title: i.title, name: c.name } }] };
}

function helpAnswer(w) {
  const n = w.clients[0] ? first(w.clients[0].name) : 'Jide';
  return {
    text: 'Talk to me the way you would talk to an assistant. Short forms, typos and pidgin are fine. Some things to try:\n\n' +
      `Clients and chats\n"What needs my attention?"\n"Who is waiting for my reply?"\n"How far with ${n}?"\n"What did ${n} say yesterday?"\n"Find messages about the invoice"\n"Is anyone unhappy?"\n\n` +
      `Replies and actions\n"Tell ${n} the video will be ready tomorrow"\n"Help me reply to ${n}" (then \"warmer\", \"more formal\" or \"another version\")\n"Mark ${n}'s logo as delivered"\n"Mark ${n}'s week 2 as done"\n"Call ${n}"\n"Send ${n} a login link"\n\n` +
      `Requests and email\n"Which requests are waiting?"\n"What did ${n} ask for?"\n"Accept ${n}'s request"\n"Send the request form to Bola"\n"Who replied by email?"\n"Is Gmail connected?"\n\n` +
      `Contracts\n"Has ${n} signed the contract?"\n"In ${n}'s contract, add a clause about late payment"\n\n` +
      `Growth and website\n"How is ${n}'s growth?"\n"Best time to post for ${n}"\n"Who is growing?"\n"What is on my website?"\n\n` +
      `Reminders\n"Remind me to call ${n} tomorrow at 10am"\n"Show my reminders"\n\n` +
      'If I get something wrong, tap "Not what I meant" and pick the right answer. I remember it next time. You can also teach me: "When I say gist me, I mean what needs my attention".',
    chips: ['What needs my attention?', 'Show my reminders', 'Who is growing?']
  };
}

// ---------- project requests, the request form and Gmail ----------
function itemsText(items) { return listAnd((items || []).map((i) => `${i.qty > 1 ? i.qty + ' ' : ''}${i.qty > 1 && !/s$/i.test(i.title) ? i.title + 's' : i.title}`)); }
function itemsCount(items) { return (items || []).reduce((s, i) => s + (i.qty || 1), 0); }
function startText(d, now) { if (!d) return ''; const t = Date.parse(d + 'T12:00:00+01:00'); if (!isFinite(t)) return ''; return t < now - DAY ? `from ${dayMonth(t)} (that date has passed)` : `starting ${new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(t))}`; }
function requestLine(r, w) { return tidyP(`${itemsText(r.items)}, ${r.days} days${r.startDate ? ', ' + startText(r.startDate, w.now) : ''}. Sent ${whenText(r.createdAt, w.now)}`); }
function clientOf(r, w) { return (w.clients || []).find((k) => k.id === r.clientId || (k.email && low(k.email) === low(r.email))) || null; }
// the same roadmap the Leads screen would suggest: every piece spread across the weeks
function acceptBody(r, now) {
  const days = Math.min(Math.max(parseInt(r.days, 10) || 30, 1), 365);
  const weeks = Math.max(1, Math.round(days / 7));
  const items = [];
  (r.items || []).forEach((it) => { const q = Math.max(1, it.qty || 1); for (let k = 1; k <= q; k++) items.push({ type: it.type || 'other', title: q > 1 ? `${it.title} ${k}` : it.title, week: Math.min(weeks, Math.floor((k - 1) * weeks / q) + 1) }); });
  const today = lagosDay(now);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(r.startDate || '') && r.startDate >= today ? r.startDate : today;
  const title = (r.items || []).length === 1 && (r.items[0].qty || 1) === 1 ? r.items[0].title : `${days} day project`;
  return { title, weeks, days, startDate, items, emailLink: true };
}
function requestsAll(w) {
  const open = (w.requests || []).filter((r) => r.status === 'new').slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  if (!open.length) {
    const inv = (w.inquiries || []).filter((q) => q.invitedAt && !q.requested);
    return { text: `No project requests are waiting.${inv.length ? ` ${listAnd(inv.slice(0, 4).map((q) => first(q.name)))} ${inv.length === 1 ? 'has' : 'have'} the form but ${inv.length === 1 ? 'has' : 'have'} not sent it back yet.` : ''}`, chips: ['Any new inquiries?'] };
  }
  const cards = []; const lines = [];
  open.forEach((r) => { const k = clientOf(r, w); if (k) cards.push(cardFor(k, requestLine(r, w), 'warm')); else lines.push(`${r.name}: ${requestLine(r, w)}.`); });
  const top = open[0]; const tn = first(top.name);
  return {
    text: `${open.length === 1 ? 'One project request is' : open.length + ' project requests are'} waiting for you to accept or decline${open.length > 1 ? ', newest first' : ''}:${lines.length ? '\n' + lines.join('\n') : ''}`,
    cards,
    buttons: [{ label: `Accept ${tn}'s request`, act: { type: 'accept', requestId: top.id, name: top.name, body: acceptBody(top, w.now) } }, { label: 'Open Requests', ghost: true, act: { type: 'tab', major: 'leads', tab: 'requests' } }],
    chips: [`What did ${tn} ask for?`].concat(open[1] ? [`What did ${first(open[1].name)} ask for?`] : [`Help me reply to ${tn}`])
  };
}
function clientRequest(k, w) {
  const n = first(k.name); const r = lastRequestFor(k, w);
  if (!r) return { text: `${n} has not sent a project request.${k.project ? '' : ' You can send them the request form, or start a project in their space.'}`, chips: [`How is ${n} doing?`] };
  const out = [`${n} asked for ${itemsText(r.items)} (${pl(itemsCount(r.items), 'piece')}), over ${r.days} days${r.startDate ? ', ' + startText(r.startDate, w.now) : ''}.`];
  if (r.notes) out.push(`Their notes: "${snippet(r.notes, 220)}"`);
  const q = r.inquiryId && (w.inquiries || []).find((x) => x.id === r.inquiryId);
  if (q && q.message) out.push(`Their first enquiry (${q.service || 'website form'}): "${snippet(q.message, 160)}"`);
  out.push(r.status === 'new' ? `Sent ${whenText(r.createdAt, w.now)}, waiting for you to accept.` : r.status === 'accepted' ? 'You accepted it, so their roadmap is live.' : 'You declined it.');
  const res = { text: out.join('\n'), cards: [cardFor(k, 'Open their chat')] };
  if (r.status === 'new') {
    res.buttons = [{ label: `Accept and build ${n}'s roadmap`, act: { type: 'accept', requestId: r.id, name: k.name, clientId: k.id, body: acceptBody(r, w.now) } }, { label: 'Review it first', ghost: true, act: { type: 'tab', major: 'leads', tab: 'requests' } }];
    res.chips = (k.msgs && k.msgs.length ? [`Help me reply to ${n}`] : []).concat([`Decline ${n}'s request`]);
  }
  return res;
}
function requestAccept(r, k, w) {
  const n = first(r ? r.name : k.name);
  if (!r) {
    const last = lastRequestFor(k, w);
    if (last && last.status === 'accepted') return { text: `${n}'s request was already accepted. Their roadmap is live.`, cards: [cardFor(k, 'Open their roadmap')] };
    return { text: `${n} has no project request waiting.${k && !k.project ? ' You can still start a project in their space.' : ''}`, cards: k ? [cardFor(k, 'Open their space')] : [], chips: ['Which requests are waiting?'] };
  }
  const b = acceptBody(r, w.now);
  const kk = k || clientOf(r, w);
  return {
    text: tidyP(`Ready to accept ${n}'s request: ${b.items.length === 1 ? 'one piece' : pl(b.items.length, 'piece')} (${itemsText(r.items)}) over ${pl(b.weeks, 'week')}, starting ${dayMonth(Date.parse(b.startDate + 'T12:00:00+01:00'))}. ${kk ? 'Their roadmap appears in their space' : 'Their client space is created'} and they get an email with a login link.`),
    buttons: [{ label: `Accept and build the roadmap`, act: { type: 'accept', requestId: r.id, name: r.name, clientId: kk ? kk.id : '', body: b } }, { label: 'Review it first', ghost: true, act: { type: 'tab', major: 'leads', tab: 'requests' } }]
  };
}
function requestDecline(r, k) {
  const n = first(r ? r.name : k.name);
  if (!r) return { text: `${n} has no project request waiting.`, chips: ['Which requests are waiting?'] };
  return { text: `Decline ${n}'s request for ${itemsText(r.items)}? They are not emailed about it, so you may want to tell them yourself.`, buttons: [{ label: `Decline ${n}'s request`, act: { type: 'decline', requestId: r.id, name: r.name } }], chips: k ? [`Help me reply to ${n}`] : undefined };
}
function inviteSend(raw, w) {
  const q = inquiryByName(raw, w);
  const notYet = (w.inquiries || []).filter((x) => !x.invitedAt && !x.requested);
  if (!q) {
    if (!notYet.length) return { text: 'Everyone who wrote through your contact form already has the request form.', chips: ['Which requests are waiting?'] };
    return { text: `Who should get the request form? ${notYet.length === 1 ? 'This person has' : 'These people have'} not had it yet:`, chips: notYet.slice(0, 4).map((x) => `Send the request form to ${x.name}`) };
  }
  const n = first(q.name);
  if (q.requested) return { text: `${n} already sent the form back.`, chips: [`What did ${n} ask for?`] };
  if (!w.mail || !w.mail.ready) return { text: `Gmail is not set up yet, so I cannot email ${n} the form. Add your Gmail in Leads, Spots, then ask me again.`, buttons: [{ label: 'Set up Gmail', act: { type: 'tab', major: 'leads', tab: 'spots' } }] };
  return {
    text: tidyP(`${q.invitedAt ? `You already sent ${n} the form ${whenText(q.invitedAt, w.now)}. Send it again?` : `I will email ${n} (${q.email}) the "Tell us what you need" form.`} When they send it back, their chat opens in Chats.`),
    buttons: [{ label: q.invitedAt ? `Send ${n} the form again` : `Send ${n} the form`, act: { type: 'invite', inquiryId: q.id, name: q.name } }]
  };
}
function emailReplies(w, k, f) {
  const range = timeRange(f, w.now) || { from: w.now - 14 * DAY, to: w.now + DAY, label: 'in the last 2 weeks' };
  const rows = [];
  (k ? [k] : w.clients).forEach((c) => c.msgs.forEach((m) => { if (m.via === 'email' && Date.parse(m.at) >= range.from && Date.parse(m.at) < range.to) rows.push({ c, m }); }));
  const theirs = rows.filter((x) => x.m.from === 'client'); const mine = rows.filter((x) => x.m.from === 'admin');
  const sync = (w.mail && w.mail.sync) || {};
  const tail = !w.mail || !w.mail.ready ? ' Gmail is not set up yet, so email replies cannot come in.' : sync.on === false ? ' Copying email replies is switched off.' : '';
  if (!rows.length) return { text: `${k ? first(k.name) + ' has not replied' : 'No replies came in'} by email ${range.label}.${tail}`, chips: k ? [`What did ${first(k.name)} say?`] : ['Who is waiting for my reply?'] };
  const out = [];
  if (theirs.length) out.push(`${k ? `${first(k.name)} replied by email ${pl(theirs.length, 'time')}` : `${pl(theirs.length, 'reply', 'replies')} came in by email`} ${range.label}:`);
  theirs.slice(-6).reverse().forEach((x) => out.push(tidyP(`${k ? '' : first(x.c.name) + ', '}${whenText(x.m.at, w.now)}: "${snippet(x.m.text || 'an attachment', 110)}"${x.m.emailFiles ? ' (with ' + pl(x.m.emailFiles, 'attachment') + ' in Gmail)' : ''}`)));
  if (mine.length) out.push(`${theirs.length ? '' : 'No client replies, but '}${pl(mine.length, 'reply', 'replies')} you sent from Gmail ${mine.length === 1 ? 'is' : 'are'} in the chats too.`);
  const people = Array.from(new Set(theirs.map((x) => x.c))).slice(0, 6);
  return { text: out.join('\n') + tail, cards: people.map((c) => cardFor(c, c.digest.needsReply ? `Waiting for your reply (${c.digest.waitingFor})` : 'Open the chat', c.digest.needsReply ? 'warm' : '')), chips: people[0] && people[0].digest.needsReply ? [`Help me reply to ${first(people[0].name)}`] : [] };
}
function mailStatus(w, f) {
  const m = w.mail || {}; const sync = m.sync || {};
  if (!m.ready) return { text: 'Gmail is not set up yet. Add your Gmail address and App Password in Leads, Spots. After that, emails go out from your Gmail and client replies come into the chats.', buttons: [{ label: 'Set up Gmail', act: { type: 'tab', major: 'leads', tab: 'spots' } }] };
  if (sync.on === false) return { text: 'Gmail is connected for sending, but copying email replies into the chats is switched off in your hosting settings (MAIL_SYNC=0).' };
  if (RX_MAILNOW.test(f.lowBase) && !/\b(when|last|working|connected|set ?up)\b/.test(f.lowBase)) return { text: 'Checking Gmail now…', do: { type: 'mailsync' } };
  const out = [];
  if (!sync.lastAt) out.push('Gmail is connected. The first check for email replies has not run yet.');
  else if (sync.ok) out.push(`Gmail is connected and working. I last checked ${agoText(sync.lastAt, w.now)} ago${sync.imported ? ` and ${pl(sync.imported, 'email')} ${sync.imported === 1 ? 'has' : 'have'} been copied into the chats so far` : ''}.`);
  else out.push(`Gmail had a problem ${agoText(sync.lastAt, w.now)} ago: ${sync.error || 'it could not be reached'}`);
  out.push('Client replies to your emails, and replies you send from that Gmail, show up in the chats with a small "by email" mark.');
  return { text: tidyP(out.join(' ')), buttons: [{ label: 'Check Gmail now', act: { type: 'mailsync' } }] };
}

// ---------- your writing style, read from the messages you sent ----------
const EMOJI_RX = /\p{Extended_Pictographic}/gu;
const EMOJI_ONE = /\p{Extended_Pictographic}/u;
function toneOf(w) {
  const all = [];
  (w.clients || []).forEach((k) => k.msgs.forEach((m) => { if (m.from === 'admin' && m.text && m.text.trim().length > 1) all.push({ t: m.text.trim(), n: first(k.name).toLowerCase() }); }));
  const T = { opener: 'Hi', useName: true, contractions: false, emoji: '', exclaim: false, signoff: '', short: false, we: false, n: all.length };
  if (all.length < 3) return T;
  const greet = {}; let none = 0, named = 0, greeted = 0;
  all.forEach(({ t, n }) => {
    const g = t.match(/^(hi|hello|hey|hiya|good (?:morning|afternoon|evening)|dear|morning)\b/i);
    if (g) { const key = g[1].toLowerCase(); greet[key] = (greet[key] || 0) + 1; greeted++; if (t.toLowerCase().split(/[\s,!.]+/).slice(0, 4).includes(n)) named++; } else none++;
  });
  if (none / all.length > 0.6) { T.opener = ''; T.nameStart = all.filter(({ t, n }) => t.toLowerCase().startsWith(n)).length / all.length >= 0.5; }
  else { const top = Object.keys(greet).sort((a, b) => greet[b] - greet[a])[0]; T.opener = top === 'morning' ? 'Good morning' : cap(top); T.useName = greeted ? named / greeted >= 0.5 : true; }
  const txt = all.map((x) => x.t).join('\n');
  const con = (txt.match(/\b(?:I'm|I'll|I've|I'd|we're|we'll|we've|don't|it's|you're|that's|can't|won't)\b/gi) || []).length;
  const full = (txt.match(/\b(?:I am|I will|I have|we are|we will|do not|it is|you are|that is|can not|cannot|will not)\b/gi) || []).length;
  T.contractions = con > full;
  const em = {}; let withEm = 0;
  all.forEach(({ t }) => { const l = t.match(EMOJI_RX); if (l) { withEm++; l.forEach((e) => { em[e] = (em[e] || 0) + 1; }); } });
  if (withEm / all.length >= 0.25) T.emoji = Object.keys(em).sort((a, b) => em[b] - em[a])[0];
  T.exclaim = all.filter(({ t }) => t.includes('!')).length / all.length >= 0.35;
  const ends = {}; const orig = {};
  all.forEach(({ t }) => { const lastLine = t.split(/\n+/).pop().trim(); const parts = lastLine.split(/(?<=[.!?])\s+/); const e = parts[parts.length - 1].replace(EMOJI_RX, '').trim(); const key = e.toLowerCase().replace(/[^a-z\s-]/g, '').trim(); if (key && key.split(/\s+/).length <= 3 && parts.length > 1 || (t.includes('\n') && key.split(/\s+/).length <= 3)) { ends[key] = (ends[key] || 0) + 1; orig[key] = e; } });
  const topEnd = Object.keys(ends).sort((a, b) => ends[b] - ends[a])[0];
  if (topEnd && ends[topEnd] >= Math.max(3, all.length * 0.3)) T.signoff = orig[topEnd];
  T.short = all.reduce((s, x) => s + x.t.split(/\s+/).length, 0) / all.length < 14;
  const we = (txt.match(/\b(?:we|our|us)\b/gi) || []).length, me = (txt.match(/\b(?:I|my|me)\b/g) || []).length;
  T.we = we >= 3 && we > me * 1.2;
  return T;
}
function weVoice(s) {
  return s.replace(/\bI am\b/g, 'we are').replace(/\bI'm\b/g, "we're").replace(/\bI will\b/g, 'we will').replace(/\bI'll\b/g, "we'll").replace(/\bI have\b/g, 'we have').replace(/\bI've\b/g, "we've")
    .replace(/\bI\b/g, 'we').replace(/\bwith me\b/g, 'with us').replace(/\bfor me\b/g, 'for us').replace(/\bme\b/g, 'us').replace(/\bmy\b/g, 'our')
    .replace(/(^|[.!?]\s+)we\b/g, '$1We');
}
const CONTRACT = [[/\bI am\b/g, "I'm"], [/\bI will\b/g, "I'll"], [/\bI have (?=received|noted|sent|seen|got)/g, "I've "], [/\bwe are\b/g, "we're"], [/\bWe are\b/g, "We're"], [/\bwe will\b/g, "we'll"], [/\bWe will\b/g, "We'll"], [/\bdo not\b/g, "don't"], [/\bit is\b/g, "it's"], [/\bIt is\b/g, "It's"], [/\byou are\b/g, "you're"], [/\bthat is\b/g, "that's"], [/\bwe have (?=received|noted|sent|seen|got)/g, "we've "]];
const EXPAND = [[/\bI'm\b/g, 'I am'], [/\bI'll\b/g, 'I will'], [/\bI've\b/g, 'I have'], [/\bwe're\b/g, 'we are'], [/\bWe're\b/g, 'We are'], [/\bwe'll\b/g, 'we will'], [/\bWe'll\b/g, 'We will'], [/\bwe've\b/g, 'we have'], [/\bdon't\b/g, 'do not'], [/\bit's\b/g, 'it is'], [/\bIt's\b/g, 'It is'], [/\byou're\b/g, 'you are'], [/\bthat's\b/g, 'that is']];
const swapAll = (s, list) => list.reduce((t, [a, b]) => t.replace(a, b), s);
function greetingFor(name, tone, extra) {
  if (!tone.opener) return tone.nameStart ? name : '';
  return tone.useName || extra ? `${tone.opener} ${name}` : tone.opener;
}
// put a reply together in the owner's own way of writing
function styleReply(name, lead, lines, tone, o) {
  o = o || {};
  let sents = [cap(lead)].concat(lines.map(cap));
  if (tone.short && !o.full && sents.length > 2) sents = sents.filter((x) => !/^Let me know if you need anything else/.test(x));
  let body = sents.join(' ');
  if (tone.we) body = weVoice(body);
  if (tone.contractions) body = swapAll(body, CONTRACT);
  if (tone.exclaim && !o.upset) body = body.replace(/^((?:Thank|Thanks|You are welcome|You're welcome|Glad|Great|Wonderful|Lovely|So glad)[^.!?]*)\./, '$1!');
  const g = o.noGreet ? '' : greetingFor(name, tone);
  let out = g ? `${g}, ${body.charAt(0).toLowerCase() + body.slice(1)}` : body;
  out = out.replace(/\bi\b/g, 'I');
  if (tone.emoji && !o.upset && !EMOJI_ONE.test(out)) out = `${out} ${tone.emoji}`;
  if (tone.signoff && !new RegExp(tone.signoff.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\W*$', 'i').test(out)) out = `${out}\n${tone.signoff}`;
  return out;
}
// "warmer", "more formal", "add an emoji"... on a message that is waiting to be sent
function restyle(text, how, tone) {
  let t = String(text || '');
  if (how === 'warm') {
    if (!/hope you(?:'re| are) (?:doing )?well/i.test(t)) t = t.replace(/^((?:Hi|Hello|Hey|Good \w+|Dear)[^,\n]*),\s*/i, (m, g) => `${g}, I hope you are doing well! `);
    if (!/hope you/i.test(t)) t = `I hope you are doing well! ${t}`;
    t = t.replace(/(doing well! )([a-z])/, (m, a, b) => a + b.toUpperCase());
    t = t.replace(/\bthanks for\b/i, 'thank you so much for').replace(/\bThanks for\b/, 'Thank you so much for');
    if (!EMOJI_ONE.test(t)) t = t.replace(/\s*$/, ' 😊');
    return tone && tone.contractions ? swapAll(t, CONTRACT) : t;
  }
  if (how === 'formal') {
    t = swapAll(t, EXPAND).replace(/\bthanks\b/g, 'thank you').replace(/\bThanks\b/g, 'Thank you').replace(/\bthank you for filling in\b/g, 'thank you for completing').replace(/^(?:Hi|Hey|Hiya)\b/, 'Hello').replace(EMOJI_RX, '').replace(/!/g, '.').replace(/[ \t]+\n/g, '\n').replace(/\s{2,}/g, ' ').trim();
    if (!/(regards|sincerely|best wishes|thank you)\W*$/i.test(t)) t = `${t}\n\nKind regards`;
    return t;
  }
  if (how === 'casual') return swapAll(t.replace(/^Hello\b/, 'Hi').replace(/\n\nKind regards$/, ''), CONTRACT);
  if (how === 'emoji') { return EMOJI_ONE.test(t) ? t : `${t.replace(/\s+$/, '')} ${(tone && tone.emoji) || '😊'}`; }
  if (how === 'noemoji') return t.replace(EMOJI_RX, '').replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').trim();
  return t;
}

// ---------- time ranges ----------
function timeRange(f, now) {
  const t = f.text; const today0 = Date.parse(lagosDay(now) + 'T00:00:00+01:00');
  if (/\btoday\b|\bthis morning\b|\btonight\b/.test(t)) return { from: today0, to: now + DAY, label: 'today' };
  if (/\byesterday\b/.test(t)) return { from: today0 - DAY, to: today0, label: 'yesterday' };
  if (/\bthis week\b/.test(t)) { const wd = (new Date(today0 + 3600000).getUTCDay() + 6) % 7; return { from: today0 - wd * DAY, to: now + DAY, label: 'this week' }; }
  if (/\blast week\b|\bpast week\b|\blast 7 days\b/.test(t)) return { from: now - 7 * DAY, to: now + DAY, label: 'in the last 7 days' };
  if (/\bthis month\b|\blast 30 days\b|\bpast month\b/.test(t)) return { from: now - 30 * DAY, to: now + DAY, label: 'in the last 30 days' };
  const m = t.match(/\b(?:last|past) (\d+) days?\b/); if (m) return { from: now - parseInt(m[1], 10) * DAY, to: now + DAY, label: `in the last ${m[1]} days` };
  return null;
}

// ---------- learning ----------
function learnKey(f) {
  return f.text.replace(/@client/g, ' ').split(/\s+/).filter((w) => w && !['please', 'the', 'a', 'an', 'me', 'my', 'i', 'you', 'is', 'are', 'to', 'of', 'for', 'and', 'can', 'could', 'would'].includes(w)).map(stem).join(' ').trim();
}
function matchLearned(f, learned) {
  const key = learnKey(f); if (!key) return null;
  const a = new Set(key.split(' '));
  let best = null, bs = 0;
  (learned || []).forEach((L) => {
    if (L.key === key) { if (bs < 2) { best = L; bs = 2; } return; }
    const b = new Set(String(L.key).split(' ')); let inter = 0; a.forEach((x) => { if (b.has(x)) inter++; });
    const j = inter / (a.size + b.size - inter);
    if (j >= 0.75 && Math.min(a.size, b.size) >= 2 && j > bs) { best = L; bs = j; }
  });
  return best;
}

// ---------- main ----------
function respond(input, w, ctxIn, learned) {
  const ctx = Object.assign({}, ctxIn || {});
  CUR_TONE = toneOf(w);
  const extra = new Set(); w.clients.forEach((k) => namesOf(k).forEach((p) => extra.add(p)));
  const f = analyse(input, w.clients, extra);
  const byId = (id) => w.clients.find((k) => k.id === id) || null;
  const raw = f.original;
  const done = (reply, intent, client) => {
    const next = Object.assign({}, ctx, { lastIntent: intent || ctx.lastIntent, lastInput: raw });
    if (client) next.clientId = client.id;
    if (intent === 'client_contract' || intent === 'contract_edit') next.contractClientId = client ? client.id : ctx.contractClientId;
    if (!reply.keepPending) delete next.pending;
    if (reply.pending) next.pending = reply.pending;
    if (reply.lastItem) next.lastItem = reply.lastItem;
    const rb = (reply.buttons || []).find((b) => b.act && (b.act.type === 'accept' || b.act.type === 'decline'));
    if (rb) next.requestId = rb.act.requestId; else if (intent && !['send', 'cancel', 'okay'].includes(intent)) delete next.requestId;
    delete reply.keepPending; delete reply.pending; delete reply.lastItem;
    reply.intent = intent || '';
    return { reply, ctx: next };
  };
  if (!raw) return done({ text: 'Type or say anything. Try "What needs my attention?"' }, '');

  // client resolution
  const hits = f.hits;
  let client = null; let ambiguous = null;
  if (hits.length) {
    const top = hits[0];
    const tied = hits.filter((h) => h.score === top.score && h.c.id !== top.c.id);
    if (tied.length && top.score < 4) ambiguous = [top.c].concat(tied.map((h) => h.c));
    else client = top.c;
  }
  f.explicit = !!client;
  f.pronoun = !client && PRONOUN.test(f.stripped);
  f.plural = PLURAL.test(f.stripped);
  if (!client && f.pronoun && ctx.clientId) client = byId(ctx.clientId);
  f.client = client;

  // 1. something pending (a message to confirm, a missing piece)
  const P = ctx.pending;
  const yes = /^(yes|yeah|yep|yup|sure|ok|okay|okk|k|send|send it|send now|go|go ahead|do it|confirm|correct|perfect|great|good|fine|alright|please do|yes please|ehen|oya|sharp|done)\b[\s!.]*$/i.test(raw.trim()) || /^(yes|ok|okay)[,!. ]+(send|go|do)/i.test(raw.trim());
  const no = /^(no|nope|nah|cancel|stop|don'?t|never ?mind|forget it|leave it|abort|not now|wait)\b/i.test(raw.trim());
  if (P) {
    if (P.type === 'send') {
      const k = byId(P.clientId);
      if (yes && k) return done({ text: `Sending to ${first(k.name)}…`, do: { type: 'send', clientId: k.id, text: P.text } }, 'send', k);
      if (no) return done({ text: pick(['Okay, I did not send it.', 'Cancelled. Nothing was sent.'], raw) }, 'cancel', k);
      const m = raw.match(/^(?:change it to|make it say|say|replace it with|instead say|instead|actually say|actually|no,? say|rather say|write)\s*:?\s+([\s\S]+)$/i);
      const addM = raw.match(/^(?:add|also say|and say|plus)\s*:?\s+([\s\S]+)$/i);
      if (k && (m || addM)) {
        const text = m ? composeMessage(f, k, '', m[1]) : `${P.text} ${tidyText(toSecondPerson(addM[1]))}`;
        return done({ text: `Updated. Send this to ${first(k.name)}?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: { type: 'send', clientId: k.id, text } }, 'send', k);
      }
      const rs = raw.trim().toLowerCase().replace(/[.!?]+$/, '');
      const how = /^(?:make it |be |a bit |more |sound )*(?:warmer|warm|friendlier|friendly|nicer|kinder|softer|sweeter)$/.test(rs) ? 'warm'
        : /^(?:make it |be |a bit |more |sound )*(?:more )?(?:formal|professional|serious|official|polished)$/.test(rs) ? 'formal'
        : /^(?:make it |be |a bit |more |sound )*(?:more )?(?:casual|relaxed|chill|informal|less formal)$/.test(rs) ? 'casual'
        : /^(?:add|put|include|with)(?: an?| some)? (?:emoji|emojis|smiley|smile)s?$/.test(rs) ? 'emoji'
        : /^(?:no|remove|without|drop|take out)(?: the)? (?:emoji|emojis|smiley)s?$/.test(rs) ? 'noemoji' : '';
      if (k && how) { const text = restyle(P.text, how, toneOf(w)); return done({ text: { warm: 'Warmer:', formal: 'More formal:', casual: 'More relaxed:', emoji: 'Added an emoji:', noemoji: 'Emoji removed:' }[how], confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }), chips: ['Send it', 'Another version'] }, 'send', k); }
      if (k && P.draft && /^(?:another|another one|another version|try again|again|different one|something else|rewrite( it)?|new one|other one|give me another|redo( it)?|write it differently)$/.test(rs)) {
        const v = (P.v || 0) + 1; const sug = suggestReply(k, w, { v, tone: toneOf(w) });
        return done({ text: 'Here is another way to say it:', confirm: { kind: 'send', clientId: k.id, name: k.name, text: sug.text }, pending: Object.assign({}, P, { text: sug.text, v }), chips: ['Make it warmer', 'Shorter', 'Another version'] }, 'send', k);
      }
      if (k && /^(shorter|make it shorter|too long)/i.test(raw)) { const text = P.text.split(/(?<=[.!?])\s+/).slice(0, 2).join(' '); return done({ text: 'Shorter version:', confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: { type: 'send', clientId: k.id, text } }, 'send', k); }
    }
    if (P.type === 'need_text') {
      const k = byId(P.clientId);
      if (no) return done({ text: 'Okay, no message.' }, 'cancel', k);
      if (k && !(f.hits.length && f.hits[0].c.id !== k.id) && !/\?\s*$/.test(raw)) {
        const text = composeMessage(f, k, P.mode || '', raw);
        return done({ text: `Here is the message for ${first(k.name)}. Send it?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: { type: 'send', clientId: k.id, text } }, 'send', k);
      }
    }
    if (P.type === 'need_when') {
      if (no && !/^no (?:set )?time\b/i.test(raw.trim())) return done({ text: 'Okay, no reminder.' }, 'cancel');
      if (/^(?:no (?:set )?time|anytime|any time|whenever|no time|later|sometime)\b/i.test(raw.trim())) return done({ text: `Saved without a time: ${P.text}.`.replace(/([.!?])\.$/, '$1'), remember: { text: P.text, at: null, clientId: P.clientId || '' }, chips: ['Show my reminders'] }, 'reminder_add');
      const pw = parseWhen(raw, w.now);
      if (pw.at) return done(reminderReply({ text: P.text, at: pw.at, clientId: P.clientId }, w), 'reminder_add');
    }
    if (P.type === 'need_reminder') {
      if (no) return done({ text: 'Okay, no reminder.' }, 'cancel');
      if (!/\?\s*$/.test(raw)) { const rem = makeReminder(raw, w, ctx); if (!rem.at && P.at) rem.at = Date.parse(P.at); return done(reminderReply(rem, w), 'reminder_add'); }
    }
    if (P.type === 'choose_item' && Array.isArray(P.opts)) {
      const lw = raw.toLowerCase();
      const nth = (lw.match(/\b(first|1|second|2|third|3|fourth|4)\b/) || [])[1];
      const o = P.opts.find((x) => lw.includes(String(x.t).toLowerCase())) || (nth ? P.opts[{ first: 0, 1: 0, second: 1, 2: 1, third: 2, 3: 2, fourth: 3, 4: 3 }[nth]] : null);
      if (o) { const c = byId(o.c); const it = c && c.project && c.project.items.find((x) => x.id === o.i); if (it) return done(itemReply({ c, i: it }, P.status, false), 'item_status', c); }
      if (no) return done({ text: 'Okay, nothing changed.' }, 'cancel');
    }
    if (P.type === 'choose' && P.ids) {
      const opts = P.ids.map(byId).filter(Boolean);
      const lw = raw.toLowerCase();
      const n = (lw.match(/\b(first|1|second|2|third|3)\b/) || [])[1];
      const chosen = opts.find((k) => lw.includes(k.name.toLowerCase()) || namesOf(k).slice(1).some((p) => lw.split(/\W+/).includes(p))) || (n ? opts[{ first: 0, 1: 0, second: 1, 2: 1, third: 2, 3: 2 }[n]] : null);
      if (chosen) return respond(P.input.replace(new RegExp(first(chosen.name), 'i'), chosen.name), w, Object.assign({}, ctx, { pending: null, clientId: chosen.id }), learned);
    }
  }
  if (!P && yes) {
    if (ctx.lastIntent === 'greet') return answer('overview', false, null);
    return done({ text: pick(['Okay. What would you like next?', 'Alright. What next?'], raw), chips: ['What needs my attention?', 'Who is waiting for my reply?'] }, 'okay');
  }
  if (ambiguous) {
    return done({ text: `Which one do you mean?`, chips: ambiguous.slice(0, 4).map((k) => k.name), pending: { type: 'choose', ids: ambiguous.map((k) => k.id), input: raw } }, 'choose');
  }

  // 2. teaching: "when I say X, I mean Y" / "X means Y"
  const teach = raw.match(/^(?:when|if|anytime|whenever) i (?:say|type|write|ask)\s+["“']?(.+?)["”']?\s*,?\s*(?:i mean|it means|that means|show me|tell me|i want)\s+["“']?(.+?)["”']?\s*\.?$/i) || raw.match(/^["“'](.+?)["”']\s+means\s+["“']?(.+?)["”']?\.?$/i);
  if (teach) {
    const target = respond(teach[2], w, Object.assign({}, ctx, { pending: null }), learned);
    const it = target.reply.intent;
    if (!it || !CATALOG[it] && !['greet', 'thanks'].includes(it)) return done({ text: `I understood the first part, but I am not sure what "${teach[2]}" should do. Try one of the things I already know, like "what needs my attention".` }, 'teach');
    const tf = analyse(teach[1], w.clients, extra);
    return done({ text: `Got it. When you say "${teach[1]}" I will show: ${(CATALOG[it] || { label: it }).label.toLowerCase()}.`, learn: { phrase: teach[1], key: learnKey(tf), intent: it } }, 'teach');
  }
  if (/^(?:forget|unlearn)\s+["“']?(.+?)["”']?\.?$/i.test(raw)) {
    const ph = raw.match(/^(?:forget|unlearn)\s+["“']?(.+?)["”']?\.?$/i)[1];
    const tf = analyse(ph, w.clients, extra); const L = matchLearned(tf, learned);
    if (L) return done({ text: `Okay, I forgot "${L.phrase}".`, unlearn: L.id }, 'teach');
  }
  if (/\b(what|show)\b.*\b(you|have you) (learned|learnt)\b|\blearned phrases\b/i.test(raw)) {
    if (!learned || !learned.length) return done({ text: 'Nothing yet. When I get something wrong, tap "Not what I meant" and choose the right answer, and I will remember it.' }, 'teach');
    return done({ text: 'Phrases you taught me:\n' + learned.slice(-15).map((L) => `"${L.phrase}" means ${(CATALOG[L.intent] || { label: L.intent }).label.toLowerCase()}`).join('\n') + '\n\nSay "forget" and the phrase to remove one.' }, 'teach');
  }

  // 2b. reminders, search and roadmap updates: clear patterns, checked before guessing
  const remM = raw.match(/^(?:(?:please|pls|abeg|kindly|hey|ok|okay|oya|assistant|can you|could you)[\s,]+)*(?:remind me|set (?:a |me a )?reminder|add (?:a )?reminder|new reminder|make i no forget|make me no forget|don'?t let me forget|reminder)\b[\s,:]*([\s\S]*)$/i);
  if (remM && !/^(?:what|who|how|which|where|why|again)\b/i.test(remM[1].trim())) return done(reminderReply(makeReminder(remM[1], w, ctx), w), 'reminder_add');
  if (/^(?:clear|delete|remove|wipe|cancel)\s+(?:all\s+)?(?:of\s+)?(?:my\s+|the\s+)?reminders\b/i.test(raw)) {
    const n = (w.reminders || []).length;
    return done({ text: n ? `Cleared ${pl(n, 'reminder')}.` : 'You had no reminders.', clearReminders: n > 0 }, 'reminders');
  }
  const srchA = raw.match(/^(?:(?:please|pls|abeg|kindly|can you|could you)[\s,]+)*(?:find|search(?: for)?|look for|search (?:the |all |my )?(?:chats?|messages?) for)\s+(?:(?:all |any )?(?:messages?|chats?)\s+)?(?:about|for|mentioning|with|on|that say|that mention|where (?:someone|anyone|a client|they) (?:said|mentioned))?\s*([\s\S]+?)\??$/i);
  const srchB = raw.match(/^(?:who|which clients?|has anyone|did anyone|anyone|anybody|has anybody|did anybody)\s+(?:has\s+|ever\s+)?(?:mentioned|mention|talked about|talk about|asked about|ask about|said (?:something|anything) about|say (?:something|anything) about|brought up|bring up)\s+([\s\S]+?)\??$/i);
  const srchC = client ? raw.match(/^(?:did|has|have)\s+(.+?)\s+(?:ever\s+)?(?:mention(?:ed)?|talk(?:ed)? about|ask(?:ed)? about|say anything about|said anything about|bring up|brought up)\s+([\s\S]+?)\??$/i) : null;
  let term = srchC ? srchC[2] : srchA ? srchA[1] : srchB ? srchB[1] : '';
  if (term) {
    let scoped = srchC ? client : null;
    if (!scoped && client && f.hits[0]) { const nm = new RegExp(`\\b(?:${namesOf(client).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:'s)?\\b`, 'gi'); if (nm.test(term)) { term = term.replace(nm, ' ').replace(/\b(?:in|from|by)\s*(?:messages?|chats?)?\s*(?:for|about)?\s*$/i, ' ').replace(/^\s*(?:messages?|chats?)\s+(?:for|about)\s+/i, ' ').replace(/\s{2,}/g, ' ').trim(); scoped = client; } }
    const tf = analyse(term, [], extra);
    const looksLikeAsk = !term || (scoped && tf.words.length <= 3 && ['contact', 'access', 'contract', 'growth', 'call', 'mood'].some((c) => tf.concepts.has(c)));
    if (!looksLikeAsk) return done(searchAnswer(term, w, scoped), 'search', scoped);
    if (!term && scoped) return answer('client_status', false, scoped);
  }
  const ic = parseItemCommand(raw);
  if (ic && ic.status) {
    const tgt = ic.target.toLowerCase();
    const isBatch = /\b(?:all|every|everything|whole|each)\b/.test(tgt) || /\bweek\s*\d+\b/.test(tgt) && findItems(tgt.replace(/\bweek\s*\d+\b/, ''), client, w).length === 0 || /\b(?:videos|designs|graphics|flyers|reels|pieces|items)\b/.test(tgt);
    if (isBatch) {
      const clean = tgt.replace(/\b(?:all|every|everything|whole|each|of|the|pieces|items|in|for|from|thing)\b/g, ' ').replace(/\s{2,}/g, ' ').trim();
      let bh = findItems(clean, client, w);
      if (/\bweek\s*\d+\b/.test(clean)) { const wkN = clean.match(/\bweek\s*(\d+)\b/)[1]; const rest = clean.replace(/\bweek\s*\d+\b/, '').replace(/[^a-z0-9\s]/g, ' ').trim(); if (!rest || rest.split(/\s+/).every((x) => client && namesOf(client).includes(x.replace(/'s$/, '')))) bh = (client ? [client] : w.clients).flatMap((c) => (c.project ? c.project.items.filter((i) => String(i.week) === wkN).map((i) => ({ c, i })) : [])); }
      if (bh.length > 1) { w._batchTarget = clean; return done(batchReply(bh, ic.status, client, w), 'item_status', client); }
    }
    let hitsI = findItems(ic.target, client, w);
    if (/^(?:it|that|this|that one|this one|am|am all)$/i.test(ic.target.trim()) && ctx.lastItem) { const c0 = byId(ctx.lastItem.c); const i0 = c0 && c0.project && c0.project.items.find((x) => x.id === ctx.lastItem.i); hitsI = i0 ? [{ c: c0, i: i0 }] : []; }
    if (hitsI.length === 1) return done(itemReply(hitsI[0], ic.status, ic.soft), 'item_status', hitsI[0].c);
    if (hitsI.length > 1) return done({ text: 'Which one do you mean?', chips: hitsI.slice(0, 4).map((h) => (client ? h.i.title : `${h.i.title} (${first(h.c.name)})`)), pending: { type: 'choose_item', status: ic.status, opts: hitsI.slice(0, 6).map((h) => ({ c: h.c.id, i: h.i.id, t: h.i.title })) } }, 'item_status', client);
    if (!ic.soft) return done({ text: client ? `I could not find that piece in ${first(client.name)}'s roadmap. Say part of its name, for example "mark ${first(client.name)}'s intro video as delivered".` : 'I could not find that piece in any roadmap. Say the client too, for example "mark Ada\'s logo as delivered".', cards: client ? [cardFor(client, 'Open the roadmap')] : [] }, 'item_status', client);
  }

  // 3. follow ups
  const itReq = raw.trim().toLowerCase().replace(/[.!?]+$/, '').match(/^(?:(?:ok(?:ay)?|yes|oya|please|pls|then|go ahead and|let'?s)[\s,]+)*(accept|approve|start|take|decline|reject|turn down|cancel)(?: (?:it|that|this|the request|this one|that one|her request|his request|their request|the project|it then))?(?: please| pls| now| for me)?$/);
  if (itReq && ctx.requestId) {
    const rq = (w.requests || []).find((x) => x.id === ctx.requestId && x.status === 'new');
    if (rq) { const kk = clientOf(rq, w); const dec = /decline|reject|turn down|cancel/.test(itReq[1]); return done(dec ? requestDecline(rq, kk) : requestAccept(rq, kk, w), dec ? 'request_decline' : 'request_accept', kk); }
  }
  const followMore = /^(more|tell me more|more details?|details|go on|continue|and then|elaborate|explain|full (?:details|list|version)|everything|show (?:me )?more|what else|anything else|expand)\??$/i.test(raw.trim());
  if (followMore && ctx.lastIntent && CATALOG[ctx.lastIntent]) return answer(ctx.lastIntent, true, ctx.clientId ? byId(ctx.clientId) : null);
  const bareRest = raw.trim().toLowerCase().replace(/[?.!]+$/, '').replace(/^(?:and|what about|how about|then|ok and|okay and|now|same for|same thing for|and for)\s+/, '');
  if (ctx.lastIntent && CATALOG[ctx.lastIntent] && raw.trim().toLowerCase() !== bareRest) {
    if (/^(?:her|him|them|this client|that client|that one)$/.test(bareRest) && ctx.clientId && CATALOG[ctx.lastIntent].client) return answer(ctx.lastIntent, false, byId(ctx.clientId));
    if (/^(?:today|yesterday|this week|last week|this month|last month|the last \w+ days|past week|past month|last \d+ days|the weekend)$/.test(bareRest) && ['unread', 'email_replies', 'joined', 'inquiries', 'client_messages', 'calls_all', 'client_calls'].includes(ctx.lastIntent)) return answer(ctx.lastIntent, false, ctx.clientId ? byId(ctx.clientId) : null);
  }
  const what_about = raw.match(/^(?:and|what about|how about|wbu|then|ok and|okay and|now)\s+(.+?)\??$/i);
  const onlyName = f.explicit && f.words.filter((x) => !['@client', 'and', 'what', 'about', 'how', 'then', 'now', 'ok', 'okay'].includes(x)).length === 0;
  if ((what_about && f.explicit) || onlyName) {
    const it = ctx.lastIntent && CATALOG[ctx.lastIntent] && CATALOG[ctx.lastIntent].client && !['send', 'contract_edit', 'call_start'].includes(ctx.lastIntent) ? ctx.lastIntent : 'client_status';
    return answer(it, false, client);
  }

  // 4. learned phrases win over guessing
  const L = matchLearned(f, learned);
  if (L && CATALOG[L.intent]) {
    if (CATALOG[L.intent].client && !client) return done({ text: `Which client?`, chips: w.clients.slice(0, 4).map((k) => k.name) }, L.intent);
    return answer(L.intent, false, client, true);
  }

  // 5. score
  const S = scoreIntents(f, ctx, w);
  const ranked = Object.keys(S).filter((k) => S[k] > 0).sort((a, b) => S[b] - S[a]);
  const best = ranked[0];
  if (best && S[best] >= 3) return answer(best, false, client);
  if (client) return answer('client_status', false, client);
  // a pronoun with no one in mind
  if (f.pronoun && !ctx.clientId && best && CATALOG[best] && CATALOG[best].client) return done({ text: 'Who do you mean? Say their name.', chips: w.clients.slice(0, 4).map((k) => k.name) }, best);
  if (best && S[best] >= 2) return answer(best, false, client);
  // 6. not sure: be honest and offer the closest guesses, then learn from the pick
  const guesses = ranked.filter((k) => CATALOG[k]).slice(0, 3);
  const fallbacks = ['overview', 'unread', 'help'];
  const opts = Array.from(new Set(guesses.concat(fallbacks))).slice(0, 4);
  return done({
    text: pick(['I did not quite get that. Did you mean one of these?', 'I am not sure what you mean yet. Is it one of these?', 'Help me understand. Which of these did you mean?'], raw),
    teachOptions: opts.map((k) => ({ intent: k, label: CATALOG[k].say.replace('{c}', ctx.clientId && byId(ctx.clientId) ? first(byId(ctx.clientId).name) : (w.clients[0] ? first(w.clients[0].name) : 'a client')) })),
    teachPhrase: raw, teachKey: learnKey(f)
  }, 'unknown');

  function answer(intent, detail, k, fromLearned) {
    if (['client_request', 'request_accept', 'request_decline'].includes(intent) && (!k || !f.explicit)) {
      const rq = requestByName(f.stripped, w) || (!k && !f.explicit && !f.pronoun ? requestByName(raw, w) : null);
      if (rq && !(k && f.explicit)) {
        const r0 = intent === 'request_accept' ? requestAccept(rq, null, w) : intent === 'request_decline' ? requestDecline(rq, null) : clientRequest({ id: rq.clientId || '', name: rq.name, email: rq.email, msgs: [] }, Object.assign({}, w, { requests: [rq] }));
        if (intent === 'client_request') delete r0.cards;
        return done(r0, intent, k && !f.explicit ? k : null);
      }
      if (!k && !f.pronoun) {
        const open = (w.requests || []).filter((x) => x.status === 'new');
        if (open.length === 1) { const kk = clientOf(open[0], w); return done(intent === 'request_accept' ? requestAccept(open[0], kk, w) : intent === 'request_decline' ? requestDecline(open[0], kk) : kk ? clientRequest(kk, w) : clientRequest({ id: '', name: open[0].name, email: open[0].email, msgs: [] }, Object.assign({}, w, { requests: [open[0]] })), intent, kk); }
        if (open.length > 1) return done({ text: `Whose request? ${pl(open.length, 'request')} ${open.length === 1 ? 'is' : 'are'} waiting.`, chips: open.slice(0, 4).map((x) => `${intent === 'request_accept' ? 'Accept' : intent === 'request_decline' ? 'Decline' : 'What did'} ${first(x.name)}${intent === 'client_request' ? ' ask for?' : "'s request"}`) }, intent);
        if (intent !== 'client_request') return done({ text: 'No project requests are waiting right now.', chips: ['Any new inquiries?'] }, intent);
      }
    }
    const needClient = CATALOG[intent] && CATALOG[intent].client;
    if (needClient && !k && intent === 'contract_edit' && ctx.contractClientId) k = byId(ctx.contractClientId);
    if (needClient && !k && ctx.clientId && intent !== 'send') k = byId(ctx.clientId);
    if (needClient && !k) {
      if (intent === 'send') return done({ text: 'Who should I send it to?', chips: w.clients.slice(0, 4).map((x) => x.name) }, intent);
      if (w.clients.length === 1) k = w.clients[0];
      else return done({ text: 'Which client?', chips: w.clients.slice(0, 4).map((x) => x.name) }, intent);
    }
    let r;
    switch (intent) {
      case 'greet': {
        const o = overview(w); const waiting = w.clients.filter((x) => x.digest.needsReply).length;
        const dueN = (w.reminders || []).filter((x) => x.at && Date.parse(x.at) <= w.now).length;
        r = { text: `${pick(['Hi! ', 'Hello! ', 'Hey! '], raw)}${dueN ? `${dueN === 1 ? 'One reminder is' : dueN + ' reminders are'} due. ` : ''}${waiting ? `${pl(waiting, 'client')} ${waiting === 1 ? 'is' : 'are'} waiting for your reply. Want the rundown?` : 'Nobody is waiting on you right now. What would you like to know?'}`, chips: waiting ? ['Yes, catch me up', 'Who is waiting for my reply?'] : ['What needs my attention?', 'How many spots are left?'] };
        void o; break;
      }
      case 'thanks': r = { text: pick(['Anytime.', 'You are welcome.', 'Happy to help.'], raw) }; break;
      case 'bye': r = { text: pick(['See you later.', 'Bye for now.'], raw) }; break;
      case 'okay': r = { text: pick(['Okay.', 'Alright.', 'Noted.'], raw) }; break;
      case 'identity': r = { text: 'I am your studio assistant, built into First Digitals. I read your client spaces, chats, calls, contracts and spots, and I help you reply and keep track. I only work inside your admin, I never talk to clients by myself, and nothing you type leaves your site.' }; break;
      case 'date': r = { text: `Today is ${new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(w.now))}, ${clock(w.now)} in Lagos.` }; break;
      case 'help': r = helpAnswer(w); break;
      case 'overview': r = overview(w, detail); break;
      case 'unread': r = unreadAnswer(w, f); break;
      case 'list_clients': r = listClients(w, f); break;
      case 'mood_all': r = moodAll(w); break;
      case 'approvals_all': r = approvalsAll(w); break;
      case 'behind_all': r = behindAll(w); break;
      case 'contracts_all': r = contractsAll(w, f); break;
      case 'calls_all': r = callsAll(w); break;
      case 'spots': r = spotsAnswer(w); break;
      case 'inquiries': r = inquiriesAnswer(w, f); break;
      case 'deadlines': r = deadlinesAnswer(w); break;
      case 'joined': r = joinedAnswer(w, f); break;
      case 'quiet': r = quietAnswer(w); break;
      case 'client_status': r = clientStatus(k, w, detail); break;
      case 'client_messages': r = clientMessages(k, w, f, detail); break;
      case 'client_mood': r = clientMood(k, w); break;
      case 'client_work': r = clientWork(k, w); break;
      case 'client_calls': r = clientCalls(k, w, detail); break;
      case 'client_contract': r = clientContract(k, w); break;
      case 'client_contact': r = clientContact(k, f); break;
      case 'client_growth': r = clientGrowth(k, w, f, detail); break;
      case 'growth_all': r = growthAll(w, f); break;
      case 'site_content': r = siteContent(w); break;
      case 'reminders': r = remindersAnswer(w); break;
      case 'reminder_add': r = reminderReply({ text: '', at: null }, w); break;
      case 'search': r = { text: 'What should I look for? For example: "find messages about the invoice" or "did Ada mention the logo?"' }; break;
      case 'item_status': r = { text: 'Which piece, and what should it become? For example: "mark Ada\'s logo as delivered" or "set week 2 video to in progress".' }; break;
      case 'client_access': r = { text: `I can email ${first(k.name)} a fresh login link to ${k.email}. It logs them straight into their space.`, buttons: [{ label: `Email ${first(k.name)} a login link`, act: { type: 'access', clientId: k.id } }], cards: [cardFor(k, 'Or open their space for a login code')] }; break;
      case 'open_client': r = { text: `Opening ${first(k.name)}'s space.`, do: { type: 'open', clientId: k.id } }; break;
      case 'call_start':
        r = k.callWaiting ? { text: `${first(k.name)} is already waiting on a call. Join now?`, buttons: [{ label: `Join the call with ${first(k.name)}`, act: { type: 'call', clientId: k.id } }] }
          : { text: `Ready to start a video call with ${first(k.name)}. They get a ring in their space${k.email ? ' and an email with a join link' : ''}.`, buttons: [{ label: `Start the call`, act: { type: 'call', clientId: k.id } }] };
        break;
      case 'draft_reply': {
        const tone = toneOf(w);
        const sug = suggestReply(k, w, { tone });
        const st = tone.n >= 3 ? 'written the way you usually write' : 'that you can send or edit';
        r = { text: `${sug.why}\n\nHere is a reply ${st}. Check it, edit it, or ask me to make it warmer, shorter or more formal:`, confirm: { kind: 'send', clientId: k.id, name: k.name, text: sug.text }, pending: { type: 'send', clientId: k.id, text: sug.text, draft: 1, v: 0 }, chips: ['Make it warmer', 'Shorter', 'Another version'] };
        break;
      }
      case 'requests_all': r = requestsAll(w); break;
      case 'client_request': r = clientRequest(k, w); break;
      case 'request_accept': r = requestAccept(openRequestFor(k, w), k, w); break;
      case 'request_decline': r = requestDecline(openRequestFor(k, w), k); break;
      case 'invite_send': r = inviteSend(f.stripped, w); break;
      case 'email_replies': r = emailReplies(w, f.explicit || f.pronoun ? k : null, f); break;
      case 'mail_status': r = mailStatus(w, f); break;
      case 'send': {
        const hit = f.hits[0] && f.hits[0].c.id === k.id ? f.hits[0] : null;
        const ex = extractMessage(f, hit);
        const text = ex.body ? composeMessage(f, k, ex.mode, ex.body) : '';
        if (!text) r = { text: `What should I tell ${first(k.name)}?`, pending: { type: 'need_text', clientId: k.id, mode: ex.mode } };
        else r = { text: `Here is the message for ${first(k.name)}. Send it?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: { type: 'send', clientId: k.id, text } };
        break;
      }
      case 'contract_edit': {
        const draft = k.contracts.find((c) => c.status === 'draft');
        if (!draft) {
          const locked = k.contracts.find((c) => c.status === 'sent' || c.status === 'signed');
          r = locked ? { text: `${first(k.name)}'s contract ${locked.number} was already ${locked.status === 'signed' ? 'signed' : 'sent'}, so it is locked. Cancel it and make a new draft to change anything.`, cards: [cardFor(k, 'Open the contract')] }
            : { text: `${first(k.name)} has no contract draft yet. Open their space and press New contract, then tell me the changes.`, cards: [cardFor(k, 'Open to start a contract')] };
          break;
        }
        const cmd = contractCommand(f, k);
        if (!cmd) { r = { text: `What should I change in ${draft.number}? For example: add a clause about late payment, set the total to 450k, or make it 60 days.` }; break; }
        r = { text: `Changing ${first(k.name)}'s draft ${draft.number}…`, do: { type: 'contract', clientId: k.id, clientName: k.name, contractId: draft.id, command: cmd } };
        break;
      }
      default: r = helpAnswer(w);
    }
    if (fromLearned) r.learnedHit = true;
    return done(r, intent, k || client);
  }
}

// strip the client and the word "contract" so the contract editor gets just the change
function contractCommand(f, k) {
  let s = f.stripped;
  const names = namesOf(k).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (names.length) s = s.replace(new RegExp(`\\b(?:${names.join('|')})(?:'s)?\\b`, 'gi'), ' ');
  s = s.replace(/\b(?:in|on|for|to|into|inside|of)\s+(?:the\s+|his\s+|her\s+|their\s+)?(?:\s*)?(?:contract|agreement)(?:\s+draft)?\b/gi, ' ')
    .replace(/\b(?:the\s+|his\s+|her\s+|their\s+)?(?:contract|agreement)(?:\s+draft)?\b\s*[,:]?/gi, ' ')
    .replace(/\b(?:for|of)\s*$/i, ' ')
    .replace(/^\s*(?:in|on|for)\s*[,:]?\s*/i, '')
    .replace(/\s{2,}/g, ' ').replace(/^\s*[,:\-]\s*/, '').trim();
  return s;
}

module.exports = { respond, analyse, CATALOG, learnKey, _composeMessage: composeMessage, _toSecondPerson: toSecondPerson, contractCommand, _parseWhen: parseWhen, _parseItemCommand: parseItemCommand };
