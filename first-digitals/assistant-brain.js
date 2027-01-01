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
  remnd: 'remind', rmind: 'remind', remid: 'remind', remaind: 'remind', cal: 'call', tomorow: 'tomorrow', tommorow: 'tomorrow', tommorrow: 'tomorrow', tmrw: 'tomorrow', tmr: 'tomorrow', wich: 'which', whch: 'which', tel: 'tell', redy: 'ready', rdy: 'ready', whatsap: 'whatsapp', watsapp: 'whatsapp', wassap: 'whatsapp', helo: 'hello', hellow: 'hello', sey: 'say', sed: 'said', snd: 'send', repy: 'reply', rply: 'reply',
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
  [/\bnice one\b|\bwell done\b|\bgood job\b|\bgreat job\b|\bgood work\b|\bgreat work\b/g, 'thanks praise'],
  [/\bthank you\b|\bthanks a lot\b|\bmuch appreciated\b|\bthanks so much\b/g, 'thanks'],
  [/\bhow are you(?: doing)?\b|\bhow you dey\b|\bhope (?:you(?:'re| are)?|youre|your|ur|u) (?:doing )?(?:good|well|fine|great|okay)\b|\bhow (?:is|was) your day\b|\bhow have you been\b/g, 'hello howareyou'],
  [/\bgood ?night\b|\bnight night\b/g, 'goodnight'],
  [/\bgood (?:morning|afternoon|evening|day)\b/g, 'hello'],
  [/\bwhat are you (?:able to do|capable of|good at|good for)\b|\bhow can you help\b/g, 'help'],
  [/\bwho are you\b|\bwho am i (?:talking|speaking|chatting) (?:to|with)\b|\bwhat are you\b(?!\s+(?:able|capable|good|doing))|\bwhat(?:'s| is) your name\b|\bare you (?:a )?(?:bot|robot|human|ai|real)\b/g, 'identity'],
  [/\bwhat (?:else )?(?:can|do) you (?:do|know|help with)\b|\bhow do (?:i|you) (?:use|work)(?: you| this| it)?\b|\bwhat can i (?:ask|say|tell you)\b|\bshow me what you can do\b|\bwhat are your (?:commands|features)\b/g, 'help'],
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

const COMMON_LONG = Array.from(COMMON).filter((x) => x.length >= 5);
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
['summary', 'quiet', 'joined', 'behind', 'changes', 'identity', 'help', 'hello', 'thanks', 'count', 'besttime', 'praise', 'howareyou'].forEach((w) => VOCAB.add(w));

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
  if (bd > max) tryList(COMMON_LONG);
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
const POLITE = /^(?:(?:hey|hi|hello|ok|okay|so|um|uh|well|please|pls|kindly|abeg|biko|assistant|bot|now|and|also|just|quickly|quick|then|oya|anyway|anyways|actually|i meant|i mean|no i meant|by the way|btw)\b[\s,]*|(?:can|could|would|will) you\s+(?:please\s+)?|(?:i want|i need|i would like|i'd like|i wanna) (?:you )?to\s+|(?:help me|go ahead and|remember to|i have to|i must|let me)\s+|(?:i want|i need|i wanna)\s+(?=(?:know|see|check|find)\b))+/i;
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
  if (/\bnewest\b|\bwho is new\b|\blatest (?:client|one|person)\b/.test(t) || /\bclients?\b.{0,12}\b(?:are|is) (?:new|newest|recent)\b|\b(?:new|newest|recent|latest) clients?\b/.test(t)) concepts.add('joined');
  if (/\bbehind\b/.test(t)) concepts.add('behind');
  if (/\bchanges\b/.test(t)) concepts.add('changes');
  if (/\bidentity\b/.test(t)) concepts.add('identity');
  if (/\bhelp\b/.test(t)) concepts.add('help');
  if (/\bhello\b/.test(t)) concepts.add('greet');
  if (/\bthanks\b/.test(t)) concepts.add('thanks');
  if (/\bcount\b/.test(t)) concepts.add('count');
  const q = /\?\s*$/.test(original) || /^(who|what|when|where|which|why|how|is|are|was|were|did|does|do|has|have|had|any|can|could|will|should)\b/.test(words.join(' '));
  const firstW = words[0] || '';
  // the owner's own words, with obvious typos fixed (client names are never touched)
  const lowBase = ' ' + base.toLowerCase().replace(/[^a-z0-9@'?\s]/g, ' ').split(/\s+/).map((x) => (/^[a-z]{4,}$/.test(x) ? fixTypo(x, extraVocab) : x)).join(' ').replace(/\s+/g, ' ').trim() + ' ';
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
  improve: { label: 'Ideas to improve the business', say: 'How can we improve?' },
  market: { label: 'What similar businesses are doing', say: 'What are similar businesses doing?' },
  mail_status: { label: 'Is Gmail connected', say: 'Is Gmail connected?' },
  help: { label: 'What you can ask me', say: 'What can you do?' },
  brand_about: { label: 'About my brand', say: 'What is my brand about?' },
  brand_services: { label: 'Our services', say: 'What services do we offer?' },
  brand_contact: { label: 'Our contact details', say: 'What are our contact details?' },
  brand_pricing: { label: 'How we price work', say: 'How do we price projects?' },
  brand_process: { label: 'How we take on a project', say: 'How does our process work?' },
};
// requests, the request form and Gmail: plain patterns on the owner's own words
const RX_REQ = /\b(?<!change |changes |revision |edit |call |access )(?:requests?|orders?|ordered)\b|\bbriefs\b|(?<!^\s*)\bbrief\b(?! me\b| us\b)|\b(?:request|project) form\b|\bthe form\b|\bform back\b/;
const RX_INQ = /\b(?:inquir\w*|enquir\w*|leads?|prospects?|contact form|website form)\b/;
const RX_ACCEPT = /\b(?:accept|approve|take on|go ahead with|greenlight|green light|kick ?off|onboard|say yes to)\b|^\s*(?:start|begin)\b|^\s*take\b(?=.*\b(?:project|request|job|gig|order|brief)\b)/;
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

const SEND_V = new Set(['let', 'tell', 'inform', 'notify', 'send', 'text', 'message', 'email', 'remind', 'ask', 'reply', 'respond', 'answer', 'write', 'wish', 'say', 'ping', 'chat', 'update', 'thank', 'congratulate', 'congrats', 'apologise', 'apologize', 'welcome', 'nudge', 'chase', 'poke', 'dm', 'follow', 'check', 'whatsapp']);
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
  const firstSend = SEND_V.has(f.first) && !/^(me|us|myself|on|about)$/.test(f.second) && !(f.first === 'update' && !/\b(that|:)\b/.test(f.stripped)) && !(f.first === 'check' && !/^check (?:in|back)\b/.test(f.text)) && !(f.first === 'follow' && !/^follow up\b/.test(f.text)) && !(f.first === 'welcome' && f.q);
  const content = (has('greet') ? 1 : 0) + (has('thanks') ? 1 : 0);

  if (has('greet') && len <= 5) add('greet', 5 - (len > 3 ? 1 : 0));
  if (f.greetLead && len <= 2 && !f.client) add('greet', 4);
  if (has('thanks') && (len <= 6 || /^\s*thanks\b/.test(f.text)) && !firstSend && !/\bpraise\b/.test(f.text)) add('thanks', 5);
  if (has('bye') && len <= 4) add('bye', 5);
  if (has('okay') && len <= 2 && !ctx.pending) add('okay', 4);
  if (has('help') && !firstSend && !/^\s*thanks\b/.test(f.text)) add('help', len <= 6 ? 6 : 3);
  if (has('identity')) add('identity', 6);
  // the brand itself: clear words get a firm vote, the language model does the rest
  if (/^\s*what happens (?:after|when|once)\b/.test(f.lowBase) && !scoped) add('brand_process', 6.5);
  if (ctx.inquiryId && ctx.lastIntent === 'inquiries' && /^\s*send\b/.test(f.lowBase) && /\b(it|form|him|her|them)\b/.test(f.lowBase) && !scoped) add('invite_send', 9);
  const lbb = f.lowBase;
  if (/\b(?:tag ?line|slogan|motto)\b/.test(lbb) && !scoped) add('brand_about', 6);
  if (/\b(?:our|my|we|first digitals'?s?|agency'?s?|company'?s?) (?:services|disciplines|offerings?)\b|\bservices (?:do|does|can) (?:we|i|first digitals|my agency|our agency|our company)\b/.test(lbb) && !scoped) add('brand_services', 5.5);
  if (/\bhow much (?:do|should|would) (?:we|i) (?:charge|bill)\b|\b(?:our|my) (?:prices|pricing|rates|price list|fees)\b/.test(lbb) && !scoped) add('brand_pricing', 5.5);
  if (/\b(date|time|day)\b/.test(f.text) && /\bwhat\b/.test(f.text) && /\b(today|now|it)\b/.test(f.text) && !scoped && !/\b(match|game|movie|show|flight|concert|event|meeting|call)\b/.test(f.text)) add('date', 5);

  // actions
  const accessAsk = /\b(login|log in|access|sign in|signin|password|passcode)\b/.test(f.lowBase) && /\b(link|code|password|access|reset|new)\b/.test(f.lowBase);
  if (accessAsk && (firstSend || /^(email|give|resend|reset|generate|create|make)\b/.test(f.text)) && (scoped || f.pronoun)) add('client_access', 8);
  const rlow = String(f.original || '').toLowerCase();
  const accLink = /\b(?:login|log ?in|sign ?in|portal|access)\b|\b(?:his|her|their|a|new|fresh|the) (?:login |magic )?link\b/.test(rlow) && !/\blink (?:to|for) (?:the|this|that|her|his|their|our) (?!portal|space|account|login|dashboard)/.test(rlow) && !/\b(?:that|say)\b/.test(rlow);
  if (accLink && (scoped || f.pronoun) && (/^(?:send|email|resend|give|help|get|new|generate|text|dm|whatsapp|reset|share)\b/.test(rlow) || /\blost\b/.test(rlow) || /^new\b/.test(rlow))) add('client_access', 9);
  if ((scoped || f.pronoun) && (/^(?:phone|ring|facetime|face ?time|video ?call|buzz)\b(?! (?:number|no))/.test(rlow) || /\bgive (?:\S+) a (?:call|ring|buzz)\b/.test(rlow) || /^(?:start|begin|do|have|hop on|jump on|set up) (?:a |the )?(?:video|video call|call|facetime)\b/.test(rlow)) && !f.q) add('call_start', 8.5);
  if ((scoped || f.pronoun) && /\b(?:contract|agreement)\b/.test(rlow) && (/^(?:send|email|resend|forward|share|whatsapp|mail)\b/.test(rlow) && !/\b(?:that|say|message|note|text)\b/.test(rlow) || /^(?:open|show|pull up|bring up|view|see)\b/.test(rlow))) add('client_contract', /^(?:send|email|resend|forward|share|whatsapp|mail)\b/.test(rlow) ? 13 : 9);
  if (!scoped && /\b(?:wrote in|reached out|got in touch|contacted us|enquired|inquired)\b/.test(rlow) && /\b(?:website|site|web|form)\b/.test(rlow)) add('inquiries', 8);
  if (!scoped && (/\b(?:how|what|where) (?:can|could|should|do|shall|must) (?:we|i|first digitals|the studio|the business|my business|our business|the agency)\b[\s\S]{0,40}\b(?:improve|better|grow|do better|get more clients|increase|level up|scale|upgrade)\b/.test(rlow) || /\b(?:business|growth|improvement|marketing) (?:advice|tips|ideas|suggestions)\b|\bimprove (?:our|my|the) (?:service|services|business|studio|agency|quality|work|brand|sales|company)\b|\b(?:ideas|tips|advice|suggestions) (?:to|for|on how to) (?:improve|grow|get more clients)\b|\bwhat (?:are we|am i) doing wrong\b|\bhow (?:do|can) we get more clients\b/.test(rlow))) add('improve', 9);
  if (!scoped && (/\b(?:what|how)\b[\s\S]{0,30}\b(?:other|similar|competing|rival|top|successful|big|best)\b[\s\S]{0,25}\b(?:businesses|business|agencies|agency|studios|studio|companies|brands|editors|creators|designers)\b[\s\S]{0,30}\b(?:doing|do|posting|post|sharing|offer|offering|charge|charging|working|use|using)\b/.test(rlow) || /\bcompetitors?\b|\bcompetition\b|\bindustry trends?\b|\bmarket trends?\b|\bwhat(?:'s| is) (?:trending|working) (?:for|in|on)\b|\bsimilar (?:businesses|agencies|studios|companies)\b|\bother (?:agencies|studios|video editors|editing agencies)\b|\bwhat (?:are|is) (?:the )?(?:others|other people|everyone) (?:doing|posting)\b/.test(rlow))) add('market', 9.5);
  if (!scoped && /\bwho (?:don|has|have|e don|go) pa(?:y|id)\b|\bwho (?:paid|pay)\b|\bwho (?:never|neva|no) pay\b/.test(rlow)) add('contracts_all', 7);
  if (!scoped && /^(?:how (?:do|can|should|would) i|how to)\s+(?:send|message|reply|add|mark|accept|decline|invite|start|use|set|teach|call|open)\b/.test(rlow) && /\b(?:a client|clients|someone|a message|a reminder|you|the app|a call|a request)\b/.test(rlow)) add('help', 8);
  if (/\b(?:not|n'?t|never)\s+(?:written|wrote|messaged|replied|texted|talked|been in touch|been active|logged in|heard from us|said anything|sent anything)\b[\s\S]{0,25}\b(?:in a while|for a while|lately|in days|in weeks|for days|for weeks|long time|in ages|for ages|recently)\b|\bhaven'?t heard from\b|\bgone (?:quiet|silent|mia)\b/.test(rlow) && !scoped) add('quiet', 8.5);
  if (!scoped && /\bwaiting (?:the )?longest\b|\blongest wait|\bwaited (?:the )?longest\b/.test(rlow)) add('unread', 8);
  if (/\b(?:talk(?:ed)?|spoke|discuss(?:ed)?|chat(?:ted)?) about\b/.test(rlow) && (/\b(?:last time|last call|on the call|during the call|in the call|that call)\b/.test(rlow) || ['call_start', 'client_calls', 'calls_all'].includes(ctx.lastIntent)) && (scoped || f.pronoun || ctx.clientId || /\bwe\b/.test(rlow))) add('client_calls', 8);
  if (/\b(?:(?:not|never|yet to|haven'?t|hasn'?t|didn'?t) (?:yet )?paid|owe|owes|owing|unpaid|outstanding (?:payment|balance|invoice)s?|still (?:to )?pay|yet to pay)\b/.test(rlow) && !scoped) add('contracts_all', 7);
  // "respond to the client" / "answer Ada" with nothing to say yet = help me write the reply
  const bareReply = /^(reply|respond|answer)$/.test(f.first) && f.words.slice(1).every((x) => /^(to|the|this|that|my|our|client|customer|@client|him|her|them|please|now|for|me|back|quickly|asap|again|message|person|lady|guy|one|first|second|third|last|top|next|1st|2nd|3rd)$/.test(x));
  if (bareReply && (scoped || f.pronoun)) add('draft_reply', 7.5);
  if (/^(?:write|send|say|type) (?:something|anything|a reply|a response|an answer|something nice)? ?back to (?:@client|him|her|them|the client)\s*$/.test(f.text)) add('draft_reply', 8);
  if (scoped && /\b(?:can ?not|can'?t|cannot|unable to|could not|couldn'?t|having trouble|trouble|problem|issues?|locked out|forgot|lost|no fit|no dey fit)\b[\s\S]{0,30}\b(?:log ?in|sign ?in|login|signin|access|enter|get in|get into|password|account|space|portal|dashboard)\b|\blocked out\b/.test(f.lowBase)) add('client_access', 8);
  if (!scoped && /\b(?:contact(?:ed)?|reach(?:ed)?|wrote|written|messag(?:e|ed)|writ(?:e|ten)|fill(?:ed)?|sen[dt]|enquir\w*|inquir\w*)\b[\s\S]{0,25}\b(?:through|via|on|from|using|with) (?:the |our |my )?(?:website|site|web|contact form|form|homepage)\b/.test(f.lowBase) && !/\b(?:request|project) form\b/.test(f.lowBase)) add('inquiries', 7);
  if (firstSend && (scoped || f.pronoun) && !bareReply) add('send', /^(remind|tell|ask|let|inform|thank|congratulate|congrats|apologise|apologize|welcome|nudge|chase|wish|notify)$/.test(f.first) ? 6.5 : 5);
  if (/^(?:follow up|check back|check in|touch base|reach out|get in touch)\b/.test(f.stripped.toLowerCase()) && (scoped || f.pronoun)) add('send', 7);
  if (firstSend && !scoped && !f.pronoun && /^(?:send|write|text|message|email|dm)(?: (?:a|an|the))?(?: (?:quick|short|new))?(?: (?:message|text|note|email|dm|reply))?(?: to (?:a |the )?client)?$/.test(f.text)) add('send', 6);
  if (RX_MAILNOW.test(f.text.split(' ')[0] || '') && ['mail_status', 'email_replies'].includes(ctx.lastIntent) && len <= 4) add('mail_status', 7);
  if (!scoped && f.pronoun && !ctx.clientId && ctx.requestId && /\b(want|wants|wanted|ask(?:ed)? for|order(?:ed)?|need(?:s|ed)?|request)\b/.test(f.lowBase)) add('client_request', 6);
  if (!scoped && !RX_INVITE.test(f.lowBase) && inquiryByName(f.stripped, w) && /\b(want|wants|wanted|ask(?:ed)?|need(?:s|ed)?|say|said|write|wrote|message|get|got|form|who is|tell me about)\b/.test(f.lowBase)) add('inquiries', 6.5);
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
    if (/\b(?:left|remaining|outstanding|pending) (?:to do|for|on)\b|\bwhat(?: is|s)? next for\b|\bstill to do\b/.test(f.text)) add('client_work', 3);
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
    if (has('deadline')) add('deadlines', 4.5 + (/\bdue\b/.test(f.text) ? 4.5 : 0));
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
  else if (!firstSend || f.first === 'start' || /^\s*say (?:yes|no) to\b/.test(lb)) {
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
  s = s.replace(/\b(redy|rdy)\b/gi, 'ready').replace(/\b(tmrw|tmr|tmrrw|2moro|2morrow|tomoro|tommorow|tomorow)\b/gi, 'tomorrow').replace(/\b(thx|thnks|tnx|tanx)\b/gi, 'thanks').replace(/\bvidoe\b/gi, 'video').replace(/\bdesgin\b/gi, 'design').replace(/\bbcos\b|\bbcoz\b|\bcos\b/gi, 'because').replace(/\bwud\b/gi, 'would').replace(/\bcud\b/gi, 'could').replace(/\bdis\b/gi, 'this').replace(/\bd\b(?= \w)/g, 'the');
  s = s.replace(/^say\s+(?=\S)/i, '').replace(/^make (?:she|he|they|una|you|e) (?=\w)/i, 'please ').replace(/\bchristmas\b/g, 'Christmas').replace(/\beaster\b/g, 'Easter').replace(/\bsallah\b/g, 'Sallah').replace(/\b(we|i|they) go (?=deliver|send|call|finish|start|fix|do|upload|share|come|check)/gi, '$1 will ').replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, (d) => d[0].toUpperCase() + d.slice(1));
  s = s.replace(/\bi\b/g, 'I').replace(/\bim\b/gi, "I'm").replace(/\bu\b/gi, 'you').replace(/\bur\b/gi, 'your').replace(/\bpls\b|\bplz\b/gi, 'please').replace(/\s{2,}/g, ' ');
  s = cap(s);
  if (s && !/[.!?)]$/.test(s)) s += '.';
  return s;
}
const GREET_START = /^(hi|hello|hey|good (morning|afternoon|evening)|dear|happy)\b/i;
let BRAND_NAME_CUR = '';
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
  const bb = b === '-' ? '' : b.replace(/[.!]+$/, '');
  if (mode === 'thank') return `Hi ${name}, thank you ${bb ? bb.replace(/^(?:for\s+)?/i, 'for ') : 'so much'}!`.replace(/\bfor for\b/, 'for');
  if (mode === 'congrats') return `Hi ${name}, congratulations${bb ? ' ' + bb.replace(/^(?:on|for)?\s*/i, (m) => (m.trim() ? m : 'on ')) : ''}! 🎉`;
  if (mode === 'sorry') return `Hi ${name}, I am sorry${bb ? ' ' + bb.replace(/^(?:for|about)?\s*/i, (m) => (m.trim() ? m.toLowerCase() : 'for ')) : ' about that'}. Thank you for your patience.`;
  if (mode === 'welcome') return `Hi ${name}, welcome to ${BRAND_NAME_CUR || 'First Digitals'}! We are glad to have you, and we will keep you updated here every step of the way.`;
  if (mode === 'followup') return `Hi ${name}, just following up${bb ? ' ' + bb.replace(/^(?:about|on|regarding|with)?\s*/i, 'on ') : ''}. Let me know if you have any questions.`;
  if (mode === 'checkin') return `Hi ${name}, just checking in. How is everything going on your side?`;
  if (mode === 'chase') { const r = bb.replace(/^(?:for|about)\s+/i, ''); return /^to\s/i.test(bb) ? `Hi ${name}, just a reminder ${bb}.` : `Hi ${name}, could you send me ${r || 'an update'} when you can?`; }
  if (mode === 'wish' && /^(?:a\s+)?(?:very\s+)?(?:happy|merry)\b/i.test(b)) { const hb = b.replace(/^a\s+/i, '').replace(/[.!]+$/, ''); return `${hb.charAt(0).toUpperCase() + hb.slice(1)}, ${name}! 🎉`; }
  if (mode === 'wish') return `Hi ${name}, wishing you ${tidyText(b.replace(/^(a|an)\s+/i, 'a ')).replace(/^([A-Z])(?![A-Z])/, (c) => c.toLowerCase())}`.replace(/\.$/, '!');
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
  if (fw === 'remind' || fw === 'nudge' || fw === 'poke') mode = 'remind'; else if (fw === 'ask') mode = 'ask'; else if (fw === 'wish') mode = 'wish';
  else if (fw === 'thank') mode = 'thank'; else if (fw === 'congratulate' || fw === 'congrats') mode = 'congrats'; else if (fw === 'apologise' || fw === 'apologize' || /^say sorry\b/i.test(s)) mode = 'sorry';
  else if (fw === 'welcome') mode = 'welcome'; else if (fw === 'chase') mode = 'chase'; else if (/^(?:follow up|check back)\b/i.test(s)) mode = 'followup'; else if (/^check in\b/i.test(s)) mode = 'checkin';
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
  if (['thank', 'congrats', 'sorry', 'welcome', 'followup', 'checkin', 'chase'].includes(mode)) after = after.replace(/\b(?:for me|please|pls|abeg|now|asap)\s*$/i, '').replace(/^(?:to|for)\s*$/i, '').trim();
  if (['thank', 'congrats', 'sorry', 'welcome', 'followup', 'checkin'].includes(mode)) return { mode, body: after.trim() || '-' };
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
    if (p.others && p.others.length) out.push(`Also running: ${listAnd(p.others.map((x) => `${x.title || 'Project'} (${x.stats.done} of ${x.stats.total} done)`))}.`);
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
  [/^(?:delivered|done|ready|finished|finish|complete|completed|sent|deliver|review|for review|in review|ready for review)$/i, 'delivered'],
  [/^(?:working|in progress|progress|started|ongoing|in the works|work in progress|wip|doing)$/i, 'working'],
  [/^(?:approved|approve|accepted|signed off)$/i, 'approved'],
  [/^(?:planned|not started|to ?do|pending|back to planned)$/i, 'planned']
];
const STATUS_LABEL = { delivered: 'delivered', working: 'in progress', approved: 'approved', planned: 'planned', changes: 'changes asked' };
function statusOf(word) { const hit = STATUS_WORD.find(([rx]) => rx.test(String(word || '').trim())); return hit ? hit[1] : null; }
function parseItemCommand(raw) {
  const s = raw.replace(/[\u2018\u2019]/g, "'").replace(/^(?:please|pls|abeg|kindly|ok|okay|now)[\s,]+/i, '').trim().replace(/[.!]+$/, '');
  let m = s.match(/^(?:tick off|check off|cross off|tick)\s+(.+)$/i);
  if (m && !/\b(?:list|reminder|reminders)\b/i.test(m[1])) return { target: m[1], status: 'delivered', soft: false };
  m = s.match(/^(?:mark|set|move|change|update|switch|put|make)\s+(.+?)\s+(?:as|to|into|in|=|for)\s+(delivered|done|ready|finished|complete|completed|sent|working|in progress|progress|started|ongoing|approved|planned|not started|to ?do|wip|review|in review|ready for review)$/i);
  if (m) return { target: m[1], status: statusOf(m[2]), soft: false };
  m = s.match(/^(?:mark|set)\s+(.+?)\s+(delivered|done|ready|finished|complete|completed|working|in progress|approved|planned)$/i);
  if (m) return { target: m[1], status: statusOf(m[2]), soft: false };
  m = s.match(/^(?:i|we)(?: have|'ve)?(?: just)? (delivered|finished|completed|started working on|started on|started)\s+(.+)$/i);
  if (m) return { target: m[2], status: /start/i.test(m[1]) ? 'working' : 'delivered', soft: false };
  m = s.match(/^(.+?)\s+(?:is|are|don|has been|have been|has|have)\s+(?:now\s+|all\s+|just\s+)?(done|ready|finished|finish|delivered|deliver|completed|complete|approved|in progress)(?:\s+(?:o|oo|sha|now|already|finally))?$/i);
  if (m && !/^(?:(?:quickly|help me|please|pls|abeg|can you|could you|just|also|go and|kindly)\s+)*(?:tell|let|inform|message|text|email|remind|ask|send|say|ping|dm|notify|shoot|drop|whatsapp|buzz|update|reply|write)\b/i.test(m[1]) && !/\s(?:that|say)\s/i.test(' ' + m[1] + ' ')) return { target: m[1], status: statusOf(m[2]), soft: true };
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
  const now = `${n}'s "${i.title}" (week ${i.week}${i.projectTitle ? ', ' + i.projectTitle : ''}) is currently ${STATUS_LABEL[i.status] || i.status}.`;
  if (status === 'delivered') {
    return {
      text: `${now} Mark it delivered?${i.link ? '' : ` It has no link yet, so ${n} will see it as delivered with nothing to open. Add the link in the roadmap if you want them to view it.`}`,
      buttons: [{ label: `Mark delivered and tell ${n}`, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: true, title: i.title, name: c.name } }, { label: 'Just mark it', ghost: true, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: false, title: i.title, name: c.name } }],
      chips: soft ? [`Tell ${n} the ${i.title} is ready`] : []
    };
  }
  return { text: `${now} Change it to ${lab}?`, buttons: [{ label: `Mark ${lab}`, act: { type: 'item', clientId: c.id, itemId: i.id, status, notify: false, title: i.title, name: c.name } }] };
}


// ---------- the brand: what First Digitals is, offers and charges ----------
// portal.js passes the live settings as w.brand; these defaults mirror the public website
const BRAND_DEFAULT = {
  name: 'First Digitals', tagline: 'We go Above and Beyond',
  about: 'a creative and digital team focused on practical brand growth',
  pitch: 'From visual identity, video and websites to social media management, paid campaigns and performance tracking, First Digitals gives a business everything it needs to stand out and convert customers.',
  email: 'femilawalseyi@gmail.com', phone: '+2347026719003', whatsapp: '+2347026719003', address: '',
  services: [
    { name: 'Video Editing', words: 'video editing edit edits editor cut cuts reels reel clips youtube colour color grading', desc: 'story driven cuts, pacing, sound design and colour grading built to hold attention from the first frame' },
    { name: 'Graphic Design', words: 'graphic graphics flyer flyers poster posters pitch deck decks visuals collateral thumbnails thumbnail', desc: 'sharp key visuals, campaign creative, pitch decks and digital collateral' },
    { name: 'Branding', words: 'branding brand identity logo logos typography palette guidelines rebrand', desc: 'complete identity systems: positioning, marks, typography, colour palettes and guidelines' },
    { name: 'Motion Design', words: 'motion animation animations animate animated 2d 3d kinetic explainer explainers logo reveal motion graphics', desc: 'kinetic typography, 2D and 3D animation, logo reveals and product explainers' },
    { name: 'Social Media Management', words: 'social media management manage instagram tiktok facebook content calendar community smm posting', desc: 'consistent content direction, publishing calendars and bold social creative that grows loyal communities' },
    { name: 'Websites', words: 'website websites web site sites landing page pages webpage', desc: 'fast, responsive, custom built websites that turn visitors into clients' },
    { name: 'UI/UX Design', words: 'ui ux user interface experience app apps wireframe wireframes wireframing prototype prototypes', desc: 'user journeys, wireframes, design systems and interfaces for web and mobile products' },
    { name: 'Ads Expertise', words: 'ads ad advert adverts advertising paid campaigns campaign meta google ads marketing promotion promote', desc: 'high performing paid creative and targeted campaigns built for measurable reach and return' },
    { name: 'Data Analytics', words: 'data analytics analysis reporting reports insights funnel metrics numbers tracking performance', desc: 'clear reporting, funnel diagnostics and audience insights that turn raw numbers into smarter growth decisions' }
  ],
  offers: [
    { name: 'Data Analytics for business growth' },
    { name: 'Video editing and branded content for coaches', coaches: true }
  ],
  coaches: 'For coaches, educators and course creators: editing of spoken lessons and course videos (clean cuts, captions, steady pacing), brand and visual consistency (thumbnails, caption styles, lower thirds) and branded social content (carousels, quote cards, launch visuals).',
  pricing: 'The coaches offer is $1,500 per month. Every other project is priced by custom quote. After reviewing the brief and agreeing the formats and deliverables, we discuss scope options and share a clear quote that lists what is included before any work starts.',
  process: ['Send a project brief: what they create, links to their channel or site, and what they need help with.', 'Review and scope discussion: we read the brief and follow up to agree the right mix of deliverables.', 'Project quote and next steps: once deliverables are clear, we share a straightforward quote and outline what is included before work starts.']
};
function brandOf(w) {
  const b = Object.assign({}, BRAND_DEFAULT, (w && w.brand) || {});
  if (!b.services || !b.services.length) b.services = BRAND_DEFAULT.services;
  return b;
}
const NOT_OFFERED = { seo: 'SEO', photography: 'photography', photoshoot: 'photo shoots', photoshoots: 'photo shoots', printing: 'printing', print: 'printing', music: 'music production', podcast: 'podcast production', copywriting: 'copywriting', writing: 'writing', hosting: 'web hosting', voiceover: 'voice overs', translation: 'translation' };
function phoneNice(p) { const d = String(p || '').replace(/[^\d+]/g, ''); const m = d.match(/^\+234(\d{3})(\d{3})(\d{4})$/); return m ? `+234 ${m[1]} ${m[2]} ${m[3]}` : (p || ''); }
function servicesHit(text, b) {
  const t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9/\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const sc = (x) => { const nm = x.name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); if (t.includes(' ' + nm + ' ')) return 100; return String(x.words || '').split(/\s+/).filter((wd) => wd && t.includes(' ' + wd + ' ')).reduce((a, wd) => a + wd.length, 0); };
  return b.services.map((x) => ({ x, n: sc(x) })).filter((o) => o.n > 0).sort((a, c) => c.n - a.n).map((o) => o.x);
}
const poss = (n) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);
function brandAnswer(intent, w, f, detail) {
  const b = brandOf(w); const raw = f.lowBase || '';
  const sv = b.services.map((x) => x.name);
  const spots = w.spots && typeof w.spots.left === 'number' ? w.spots : null;
  if (intent === 'brand_about') {
    const wantLine = /\b(?:tagline|slogan|motto|catch ?phrase|brand line)\b/.test(raw);
    const wantName = /\b(?:name|called)\b/.test(raw) && !/\b(?:tell me about|describe|explain|what (?:does|do) (?:we|it|my|our|first digitals)|all about)\b/.test(raw);
    if (!detail && wantLine) return { text: b.tagline ? `Your tagline is "${b.tagline}".` : 'There is no tagline saved yet. Add one in Settings, under site details.', chips: ['Tell me about my brand', 'What services do we offer?'] };
    if (!detail && wantName) return { text: `Your brand is ${b.name}${b.tagline ? `, with the tagline "${b.tagline}"` : ''}. It is ${b.about}.`, chips: ['Tell me about my brand', 'What services do we offer?'] };
    const text = `Your brand is ${b.name}${b.tagline ? `, and the tagline is "${b.tagline}"` : ''}. ${cap(b.name)} is ${b.about}. ${b.pitch}\n\nThe ${pl(sv.length, 'service')}: ${listAnd(sv)}.\nDedicated offers on the site: ${listAnd(b.offers.map((o) => o.name))}.`;
    return { text, chips: ['What services do we offer?', 'How do we price projects?', 'How does our process work?'] };
  }
  if (intent === 'brand_services') {
    if (/\bcoach/.test(raw)) {
      return { text: `The coaches offer is video editing and branded content. ${b.coaches}${spots ? `\n\n${pl(spots.left, 'spot')} of ${spots.total || spots.left} ${spots.left === 1 ? 'is' : 'are'} still open.` : ''} It costs $1,500 per month; the exact deliverables are agreed after the brief.`, chips: ['How many spots are left?', 'How do we price projects?'] };
    }
    if (/\bhow many\b/.test(raw)) return { text: `${b.name} has ${pl(sv.length, 'service')}: ${listAnd(sv)}. Plus two dedicated offers: ${listAnd(b.offers.map((o) => o.name))}.`, chips: ['Tell me about the coaches offer', 'How do we price projects?'] };
    const hit = servicesHit(raw, b);
    const asksOne = /^\s*(?:do|does|can|could|is|are|will|would)\b/.test(raw) || /\b(?:one of our|something we|on our list|part of)\b/.test(raw);
    if (asksOne && hit.length) {
      const x = hit[0];
      return { text: `Yes. ${x.name} is one of our ${pl(sv.length, 'service')}: ${x.desc}.${hit[1] ? ` ${hit[1].name} is on the list too.` : ''} Every project is priced by custom quote.`, chips: ['What services do we offer?', 'How does our process work?'] };
    }
    const miss = Object.keys(NOT_OFFERED).find((k) => new RegExp(`\\b${k}\\b`).test(raw));
    if (asksOne && miss) return { text: `${cap(NOT_OFFERED[miss])} is not on the website's list of services. The ${sv.length} we offer are ${listAnd(sv)}. If you do take it on, add it to the website so clients know.`, chips: ['What services do we offer?'] };
    return { text: `${b.name} offers ${pl(sv.length, 'service')}:\n` + b.services.map((x) => `• ${x.name}: ${x.desc}`).join('\n') + `\n\nDedicated offers: ${listAnd(b.offers.map((o) => o.name))}.`, chips: ['Tell me about the coaches offer', 'How do we price projects?'] };
  }
  if (intent === 'brand_contact') {
    const rows = [];
    if (b.email) rows.push(`Email: ${b.email}`);
    if (b.phone) rows.push(`Phone: ${phoneNice(b.phone)}`);
    if (b.whatsapp) rows.push(`WhatsApp: ${phoneNice(b.whatsapp)}`);
    if (b.address) rows.push(`Studio: ${b.address}`);
    if (!rows.length) return { text: 'No contact details are saved yet. Add them in Settings, under site details.' };
    const noAddr = /\b(address|located|location|office|where)\b/.test(raw) && !b.address ? '\n\nThere is no studio address saved. You can add one in Settings, under site details.' : '';
    const lead = /\bwhats ?app\b/.test(raw) && b.whatsapp ? `Your WhatsApp number is ${phoneNice(b.whatsapp)}.` : /\b(?:e-?mail|mail)\b/.test(raw) && b.email ? `Your business email is ${b.email}.` : /\b(?:phone|number|call)\b/.test(raw) && b.phone ? `Your phone number is ${phoneNice(b.phone)}.` : '';
    return { text: `${lead ? lead + '\n\nAll of ' + poss(b.name) + ' contact details on the website:' : poss(b.name) + ' contact details, as shown on the website:'}\n${rows.join('\n')}\n\nClients can also send a brief through the website form.${noAddr}`, chips: ['How does our process work?'] };
  }
  if (intent === 'brand_pricing') {
    return { text: `${b.pricing}\n\nTo price a job here: accept the client's request, then put the amount in their contract. The contract shows the total and the client signs it in their space.`, chips: ['How does our process work?', 'Which contracts are not signed?'] };
  }
  if (intent === 'brand_process') {
    return { text: `How ${b.name} takes on a project:\n` + b.process.map((x, i) => `${i + 1}. ${x}`).join('\n') + '\n\nIn this app it looks like this: an inquiry or claimed spot arrives, you send the request form, the client sends it back with what they want, you accept it, and their roadmap, chat and contract open in their space.', chips: ['Any new inquiries?', 'Which requests are waiting?'] };
  }
  return null;
}
const JOKES = [
  'Why did the video editor break up with the timeline? Too many cuts, not enough commitment.',
  'A client asked for the logo "bigger, but also smaller". I am still rendering that one.',
  'I tried to make a pun about colour grading, but it came out a bit washed out.',
  'Why do designers love dark mode? Because the light attracts too many revision requests.',
  '"Final_final_v3_REAL.mp4" walks into a bar. The bartender says, "Back so soon?"'
];
// small talk about the owner's day: answer like a person, then stay out of the way
function chitchatReply(raw, w, nudge) {
  const t = String(raw || '').toLowerCase();
  if (/\b(lunch|breakfast|dinner|food|jollof|rice|suya|amala|eat|eating|ate|coffee|tea|snack)\b/.test(t)) return /\b(was|is) (sweet|nice|good|great|amazing)\b/.test(t) ? pick(['Nice, glad you enjoyed it!', 'Love that. A good meal fixes a lot.'], raw) : pick(['Enjoy it! I will be here when you are done.', 'Enjoy your meal. Nothing here that cannot wait a few minutes.'], raw);
  if (/\b(hot|sunny|heat)\b/.test(t)) return 'Stay cool and drink some water. I will keep an eye on things.';
  if (/\b(rain|rainy|cold)\b/.test(t)) return 'Stay dry and warm. I am here if you need anything.';
  if (/\b(nepa|light|power|network|internet|traffic|laptop|phone)\b/.test(t)) return pick(['That is annoying. I hope it sorts itself out soon.', 'Sorry about that. Everything is saved here, so nothing is lost.'], raw);
  if (/\b(woke up|wake up|just up)\b/.test(t)) return `Good morning! Take your time. ${nudge}`;
  if (/\b(going|go) (for|to)\b|\b(will be back|be right back|brb|heading out|on my way|stepping out)\b/.test(t)) return pick(['Alright. I will keep an eye on things while you are away.', 'Okay, see you when you are back.'], raw) + (/\bmeeting|presentation|shoot|appointment|client\b/.test(t) ? ' Good luck!' : '');
  if (/\b(meeting|shoot|presentation|appointment|event)\b/.test(t)) return /\bwent (well|great|fine)\b/.test(t) ? 'That is great to hear!' : /\bwent badly\b/.test(t) ? 'Sorry it did not go well. The next one will be better.' : 'Good luck with it! If it is a new client, I can tell you our services, pricing and process before you go.';
  if (/\b(fine|good|great|okay|well)\b/.test(t) && /^\s*i\b|\bmy day\b|\btoday\b/.test(t)) return pick(['Glad to hear that!', 'Good to hear.'], raw);
  if (/\b(friday|weekend|monday|new month)\b/.test(t)) return pick(['Happy to hear it! Let us make it a good one.', 'Here we go! I am ready when you are.'], raw);
  return pick(['I hear you.', 'Okay, noted.', 'Got it.'], raw) + ' ' + nudge;
}
// the owner tells me something about a client: take it in, add what I know, offer the next step in words
function clientNews(k, w, f, raw) {
  const n = first(k.name); const t = String(raw || '').toLowerCase();
  if (/\b(paid|payment|transferred|transfer|balance)\b/.test(t)) {
    const c = k.contracts && k.contracts[0];
    return { text: `Good news! ${c ? `${n}'s contract ${c.number} is for ${money(c.currency, c.total)} and it is ${c.status === 'signed' ? 'signed' : c.status === 'sent' ? 'sent but not signed yet' : 'still a draft'}. ` : ''}If you like, I can thank ${n} for the payment. Just say "thank ${n}".` };
  }
  if (/\b(love|loves|like|likes|liked|loved|happy|impressed|excited|approved)\b/.test(t)) return { text: `That is lovely to hear! I will keep that in mind for ${n}. Want me to send ${n} a thank you? Just say "thank ${n}".` };
  if (/\b(upset|angry|hate|hates|rejected|complain)\b/.test(t)) return { text: `Sorry to hear that. ${clientMood(k, w).text} I can help you write a calm reply: say "help me reply to ${n}".` };
  if (/\b(called|rang|texted|messaged|emailed|spoke|talked|met|saw)\b/.test(t)) return { text: `Okay, noted. ${k.digest && k.digest.needsReply ? `${n} also has messages waiting for your reply in the chat. ` : ''}If you need to follow up, tell me what to send ${n}, or say "remind me to call ${n} tomorrow".` };
  if (/\b(sent|uploaded)\b/.test(t)) return { text: `Great, thanks for letting me know. You can mark the next piece in ${n}'s roadmap as in progress, for example "mark ${n}'s video 4 as in progress".` };
  return { text: `Noted about ${n}. Tell me if you want me to message ${n} or set a reminder.` };
}
function socialAnswer(intent, w, f, raw, ctx) {
  const b = brandOf(w); const waiting = (w.clients || []).filter((x) => x.digest && x.digest.needsReply).length;
  const nudge = waiting ? `${pl(waiting, 'client')} ${waiting === 1 ? 'is' : 'are'} waiting for your reply.` : 'Nobody is waiting on you right now.';
  switch (intent) {
    case 'how_are_you': return { text: `${pick(['I am doing well, thanks for asking!', 'All good here, thank you!', 'Doing great, and ready to help.'], raw)} ${nudge} How can I help?`, chips: waiting ? ['Who is waiting for my reply?', 'What needs my attention?'] : ['What needs my attention?'] };
    case 'creator': return { text: `I was built into the ${b.name} website for you. I run on your own server, I do not use any outside AI service, and nothing you type leaves your site. I learn from the phrases you teach me.` };
    case 'compliment': return { text: pick(['Thank you! Happy to help.', 'That is kind of you. What next?', 'Glad that helped!'], raw) };
    case 'complaint': return { text: `Sorry about that. Tell me again in other words, or tap "Not what I meant" on my last answer and pick the right one. I will remember it next time.\n\nThings I am good at: "what needs my attention", "help me reply to ${(w.clients[0] && first(w.clients[0].name)) || 'Ada'}", "what services do we offer" or "which requests are waiting".`, chips: ['What can you do?', 'What needs my attention?'] };
    case 'joke': return { text: pick(JOKES, raw + (ctx.lastInput || '')) };
    case 'out_of_scope': return { text: `I cannot help with that one. I only know your studio: ${b.name}, your clients, chats, requests, contracts, spots, growth and website. For weather, news or general questions, a search engine is better.`, chips: ['What can you do?', 'What needs my attention?'] };
    case 'are_you_there': return { text: `Yes, I am here. ${nudge}`, chips: ['What needs my attention?'] };
    case 'okay': {
      if (/\b(sorry|my bad|oops)\b/.test(raw.toLowerCase())) return { text: pick(['No problem at all.', 'No worries.'], raw) };
      if (/\b(back to work|continue|move on|moving on|next)\b/i.test(raw)) return { text: pick(['Alright, what next?', 'Let us go. What do you need?'], raw) };
      if (/^\s*(nothing|not really|no thanks|nah|i am good|im good|all good|no worries|that is all|thats all)\b/i.test(raw)) return { text: pick(['Alright. I am here if you need me.', 'Okay. Just call me when you need something.'], raw) };
      return { text: pick(['Okay.', 'Alright.', 'Got it.', 'Noted.'], raw + (ctx.lastInput || '')) };
    }
    case 'laugh': return { text: pick(['😄', 'Glad that made you smile.', 'Haha 😄'], raw + (ctx.lastInput || '')) };
    case 'confused': {
      const L = ctx.lastIntent && CATALOG[ctx.lastIntent] ? CATALOG[ctx.lastIntent].label.toLowerCase() : '';
      const who = ctx.clientId && w.clients.find((x) => x.id === ctx.clientId);
      return { text: L ? `Sorry, let me say it simply. I was showing you ${L}${who && CATALOG[ctx.lastIntent].client ? ` for ${first(who.name)}` : ''}. Ask me again in your own words and I will try a different way, or say "what can you do" for examples.` : 'Sorry for the confusion. Tell me what you need in your own words, for example "who is waiting for my reply" or "tell Ada the video is ready".' };
    }
    case 'chitchat': return { text: chitchatReply(raw, w, nudge) };
    case 'feeling': return { text: `${pick(['That sounds like a lot. Take a breather when you can.', 'Sorry it has been a heavy day.', 'I hear you. Let us make it lighter.'], raw)} I can sort out what matters most, so you only handle the urgent things first. ${nudge}`, chips: ['What needs my attention?', 'Show my reminders'] };
  }
  return null;
}
const NLU_W = 4;
const SOFT_I = new Set(['greet', 'bye', 'okay', 'help', 'identity']);
const BRAND_GATE = /\b(?:we|our|us|ours|my (?:brand|business|company|agency|studio)|first digitals|brand|agency|company|business|studio|services?|offer\w*|tagline|slogan|motto|price\w*|pricing|charge|cost|quotes?|packages?|process|onboard\w*|steps|brief|website|site|number|email|whatsapp|phone|contact\w*|address|located)\b/;
const SOCIAL = new Set(['how_are_you', 'creator', 'compliment', 'complaint', 'joke', 'out_of_scope', 'are_you_there', 'feeling', 'okay', 'laugh', 'chitchat', 'confused']);
const BRAND_I = new Set(['brand_about', 'brand_services', 'brand_contact', 'brand_pricing', 'brand_process']);

// ---------- the built-in language model ----------
const CORPUS = require('./assistant-corpus.js');
const NLU = require('./assistant-nlu.js');
const FEAT_VERSION = 'f3';
const TRAIN_CLIENTS = CORPUS.NAMES.map((n, i) => ({ id: 'train' + i, name: n }));
['Ade', 'Okafor', 'Cole', 'Bello'].forEach((n, i) => { TRAIN_CLIENTS[i].name += ' ' + n; });
function featsOf(f) {
  const ws = f.words.map((x) => (x.startsWith('@') ? '@client' : stem(x.replace(/'/g, ''))));
  const out = [];
  ws.forEach((x, i) => { out.push('w:' + x); if (i) out.push('b:' + ws[i - 1] + '_' + x); });
  f.concepts.forEach((c) => out.push('c:' + c));
  out.push('F:' + (ws[0] || ''), 'F2:' + ws.slice(0, 2).join('_'), 'E:' + (ws[ws.length - 1] || ''));
  if (f.q) out.push('Q');
  if (f.hits && f.hits.length) out.push('K');
  const n = ws.length; out.push('N:' + (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 7 ? 7 : 9));
  return out;
}
let MODEL = null;
function model() {
  if (MODEL) return MODEL;
  const rows = CORPUS.build();
  // words from the training sentences are real words: never "fix" them into something else
  Object.values(CORPUS.PATTERNS).flat().join(' ').toLowerCase().replace(/\{c\}/g, ' ').replace(/[^a-z\s]/g, ' ').split(/\s+/).forEach((x) => { if (x.length >= 4 && !TRAIN_CLIENTS.some((k) => k.name.toLowerCase().split(' ').includes(x))) VOCAB.add(x); });
  const extra = new Set(); TRAIN_CLIENTS.forEach((k) => namesOf(k).forEach((p) => extra.add(p)));
  // the saved model is reused only while the sentences, the word rules and the features are unchanged
  const sig = FEAT_VERSION + JSON.stringify(SHORT) + PHRASES.map((x) => String(x[0]) + x[1]).join('|') + JSON.stringify(LEX) + featsOf.toString() + analyse.toString();
  MODEL = NLU.load(rows, (t) => featsOf(analyse(t, TRAIN_CLIENTS, extra)), sig);
  return MODEL;
}
function nluPredict(f) { return model().predict(featsOf(f)); }

// ---------- Task 25: what the learning feature adds ----------
// A second, separate small model trained on free AI-training datasets. It only knows small talk and
// off-topic questions (everything about the studio is one label, "studio"), so it can never start an action.
// It is asked only when the main brain is not sure, and nothing reaches it before the safety test passes.
const SAFE_LEARN = new Set(['greet', 'bye', 'thanks', 'identity', 'creator', 'joke', 'chitchat', 'out_of_scope', 'date', 'confused', 'how_are_you', 'okay', 'laugh', 'compliment', 'feeling']);
let LEARNED = { model: null, biz: [], market: [], at: null, bizBytes: 0 };
function learnFeaturizer() {
  model();
  const extra = new Set(); TRAIN_CLIENTS.forEach((k) => namesOf(k).forEach((p) => extra.add(p)));
  return (t) => featsOf(analyse(t, TRAIN_CLIENTS, extra));
}
function trainLearned(rows) {
  const own = CORPUS.build().map(([t, l]) => [t, SAFE_LEARN.has(l) ? l : 'studio']);
  const add = (rows || []).filter((r) => Array.isArray(r) && typeof r[0] === 'string' && SAFE_LEARN.has(r[1])).map((r) => [r[0], r[1]]);
  return NLU.train(own.concat(add), learnFeaturizer(), { epochs: 8 });
}
const BIZ_STOP = new Set('the a an and or of to in on for with is are was were be been it its this that these those as by at from can may will would should could their they them we our you your he she his her not no but if than then so such also which who whom what when where how more most other some any each into about over under very often many much'.split(' '));
function bizTokens(t) { return String(t || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((x) => x.length > 2 && !BIZ_STOP.has(x)).map((x) => stem(x)); }
function prepLearned(pack) {
  if (pack && pack.__prep) return pack;
  const biz = Array.isArray(pack && pack.biz) ? pack.biz.filter((b) => b && typeof b.s === 'string') : [];
  const df = new Map();
  const items = biz.map((b) => { const tk = new Set(bizTokens(b.s)); tk.forEach((x) => df.set(x, (df.get(x) || 0) + 1)); return { s: b.s, t: String(b.t || ''), tk }; });
  let m = null; try { m = pack && pack.model ? NLU.makeModel(pack.model) : null; } catch (e) { m = null; }
  const market = Array.isArray(pack && pack.market) ? pack.market.filter((x) => x && typeof x.t === 'string').slice(0, 4000) : [];
  return { __prep: true, model: m, biz: items, df, market, at: (pack && pack.at) || null, bizBytes: Number(pack && pack.bizBytes) || 0 };
}
function setLearned(pack) { LEARNED = prepLearned(pack); }
function withLearned(pack, fn) { const keep = LEARNED; try { LEARNED = prepLearned(pack); return fn(); } finally { LEARNED = keep; } }
function _dbgLearned(t) { const extra = new Set(); const f = analyse(t, TRAIN_CLIENTS, extra); const g = LEARNED.model ? LEARNED.model.predict(featsOf(f)) : null; return g && { i: g.intent, p: +g.p.toFixed(2), i2: g.second, p2: +(g.p2 || 0).toFixed(2), known: g.known, N: nluPredict(f).intent }; }
function learnedInfo() { return { model: !!LEARNED.model, biz: LEARNED.biz.length, at: LEARNED.at }; }
function bizFind(words, used) {
  if (!LEARNED.biz.length) return null;
  const q = Array.from(new Set(bizTokens(words.join(' '))));
  const N = LEARNED.biz.length; let best = null; let bs = 0;
  for (const it of LEARNED.biz) {
    if (used.has(it.s)) continue;
    let sc = 0; let hits = 0;
    for (const x of q) if (it.tk.has(x)) { sc += Math.log(1 + N / (LEARNED.df.get(x) || 1)); hits++; }
    if (hits >= 2 && sc > bs) { bs = sc; best = it; }
  }
  if (best) used.add(best.s);
  return best;
}
// what similar businesses publish, grouped into themes and weighted by views and reactions
const THEMES = [
  { key: 'results', label: 'client results and case studies', re: /\b(?:case stud|results?|grew|growth|from \d[\d,.]*k? to|went from|subscribers|followers|million views|\d+k views|revenue|roi|success stor|client win)/i, advice: 'Share client results: a short case study per client with before and after numbers (views, followers, leads). Put the best ones on your website and LinkedIn.' },
  { key: 'beforeafter', label: 'before-and-after edits', re: /\bbefore (?:and|&|vs\.?|\/) after\b|\bre-?edit|\btransformation|\bbreakdown\b|\braw (?:footage|clip)/i, advice: 'Post before-and-after clips of your edits. It shows your skill in seconds and is one of the most shared formats for editors.' },
  { key: 'process', label: 'behind the scenes and how they work', re: /\bbehind the scenes|\bworkflow|\bprocess\b|\bhow (?:we|i) (?:edit|run|work|built|build)|\bday in the life|\bstudio tour|\bsystems?\b|\bsops?\b/i, advice: 'Show how you work: a behind-the-scenes clip of an edit or your project steps. Clients trust a clear process.' },
  { key: 'onboarding', label: 'smooth onboarding and clear briefs', re: /\bonboard|\bbrief\b|\bkick-?off|\bdiscovery call|\bquestionnaire|\btrial (?:task|edit|reel)|\bstyle guide|\bbrand kit/i, advice: 'Make onboarding smooth: a short kickoff call, one simple brief form, a style guide per client, and a paid trial edit for new clients.' },
  { key: 'speed', label: 'fast turnaround', re: /\b(?:24|48|72)\s?(?:-|to)?\s?h(?:ou)?rs?\b|\bturnaround|\bsame[- ]day|\bfast delivery|\bdeadlines?\b/i, advice: 'Promise and keep a clear turnaround time (for example 48 hours per short video) and show it on your website.' },
  { key: 'revisions', label: 'feedback and revisions made easy', re: /\brevisions?\b|\bfeedback\b|\btimestamped comments|\breview (?:link|tool)|\bapprov/i, advice: 'Make feedback easy: one link where clients comment on the video, a clear number of revision rounds, and quick replies.' },
  { key: 'pricing', label: 'clear packages and pricing', re: /\bpric(?:e|es|ing)\b|\bpackages?\b|\bretainers?\b|\bper month\b|\b\/mo\b|\bmonthly plan|\boffer\b|\bhow much/i, advice: 'Show simple monthly packages (for example 8, 12 or 20 videos) so clients know what they get and can buy without a long back-and-forth.' },
  { key: 'hooks', label: 'hooks, retention and short-form', re: /\bhooks?\b|\bretention|\bwatch time|\bshorts\b|\breels?\b|\bshort[- ]form|\btiktok|\bviral/i, advice: 'Lead with strong hooks and short-form clips. Retention-focused editing is what most coaches want right now; say it clearly in your offer.' },
  { key: 'personal', label: 'personal brands and authority for coaches and founders', re: /\bpersonal brand|\bauthority|\bthought leader|\bcoach(?:es|ing)?\b|\bfounders?\b|\bexperts?\b/i, advice: 'Speak to coaches and founders about building authority, not only about editing. Package your service as "content that brings clients".' },
  { key: 'testimonials', label: 'testimonials and reviews', re: /\btestimonials?\b|\breviews?\b|\bclient (?:love|feedback|stories)|\bword of mouth|\breferrals?\b/i, advice: 'Collect a short video or written testimonial from every happy client and ask for one referral at the end of each project.' },
  { key: 'ai', label: 'AI tools and faster workflows', re: /\b(?:ai|a\.i\.|artificial intelligence|automation|automate|chatgpt|gpt)\b/i, advice: 'Use AI tools for the slow parts (captions, rough cuts, transcripts) and spend the saved time on creative quality and client care.' },
  { key: 'community', label: 'consistency and community', re: /\bconsisten|\bcommunity\b|\bevery (?:day|week)\b|\bdaily\b|\bweekly\b|\bnewsletter/i, advice: 'Post consistently (for example 3 times a week) and keep in touch with past clients through a short monthly update.' }
];
function fmtNum(n) { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }
function marketThemes() {
  const M = LEARNED.market || []; if (!M.length) return null;
  const score = {}; const ex = {}; const hits = {};
  M.forEach((it) => {
    const head = it.title || it.t.slice(0, 160); const wgt = 1 + Math.log10(1 + (Number(it.v) || 0));
    THEMES.forEach((th) => {
      const inHead = th.re.test(head); const inBody = !inHead && th.re.test(it.t);
      if (!inHead && !inBody) return;
      score[th.key] = (score[th.key] || 0) + wgt * (inHead ? 1 : 0.4); hits[th.key] = (hits[th.key] || 0) + 1;
      // the example must show the theme in its title (or the opening of the post)
      if (inHead && (!ex[th.key] || (Number(it.v) || 0) > (Number(ex[th.key].v) || 0))) ex[th.key] = it;
    });
  });
  const ranked = THEMES.filter((th) => score[th.key] && ex[th.key]).sort((a, b) => score[b.key] - score[a.key]);
  const yt = M.filter((x) => x.src === 'youtube').length; const li = M.filter((x) => x.src === 'linkedin').length; const ar = M.length - yt - li;
  return { ranked, ex, hits, yt, li, ar, total: M.length };
}
function exampleLine(it) {
  if (it.src !== 'youtube' && it.src !== 'linkedin') return `"${snippet(it.title || it.t, 100)}" (article${it.who ? ` by ${it.who}` : ''})`;
  const head = it.src === 'youtube' ? `"${snippet(it.title || it.t, 90)}" (${it.who || 'YouTube'}${it.v ? `, ${fmtNum(it.v)} views` : ''})` : `${it.who || 'A company'} on LinkedIn: "${snippet(it.t, 120)}"${it.v ? ` (${fmtNum(it.v)} reactions)` : ''}`;
  return head;
}
function marketAnswer() {
  const mt = marketThemes();
  if (!mt || !mt.ranked.length) return { text: 'I have not studied similar businesses yet. Switch on Assistant learning in Settings and I will read what other video and design studios share on YouTube and LinkedIn, then tell you what is working for them.' };
  const top = mt.ranked.slice(0, 4);
  const lines = top.map((th, i) => `${i + 1}. ${cap(th.label)} (${pl(mt.hits[th.key], 'post')})\nExample: ${exampleLine(mt.ex[th.key])}\nFor First Digitals: ${th.advice}`);
  const src = [mt.yt ? pl(mt.yt, 'YouTube video') : '', mt.li ? pl(mt.li, 'LinkedIn post') : '', mt.ar ? pl(mt.ar, 'article') : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return { text: `What similar businesses are doing, from ${src || pl(mt.total, 'post')} I studied:\n\n${lines.join('\n\n')}\n\nAsk "How can we improve?" to mix this with what is happening in your studio right now.` };
}
// "How can we improve?": read the studio's own numbers, then back each idea with what it read
function improveAnswer(w) {
  const ideas = [];
  const add = (why, what, q, weight) => ideas.push({ why, what, q, weight });
  const waiting = w.clients.filter((k) => k.digest && k.digest.needsReply);
  const slow = waiting.filter((k) => k.digest.waitingSince && w.now - Date.parse(k.digest.waitingSince) > 12 * 3600000);
  if (slow.length) add(`${pl(slow.length, 'client')} waited more than 12 hours for a reply (${listAnd(slow.slice(0, 3).map((k) => first(k.name)))}).`, 'Reply the same day, even if it is only to say you saw the message and when the full answer will come. Fast replies are the cheapest way to make clients feel looked after.', ['response', 'time', 'customer', 'service', 'reply', 'quick', 'satisfaction', 'expectations'], 9);
  else if (waiting.length) add(`${pl(waiting.length, 'client')} ${waiting.length === 1 ? 'is' : 'are'} waiting for a reply right now.`, 'Clear the waiting chats first. Short, quick answers keep trust high.', ['response', 'customer', 'service', 'communication', 'satisfaction'], 6);
  const unhappy = w.clients.filter((k) => k.digest && ['upset', 'concerned'].includes(k.digest.mood));
  if (unhappy.length) add(`${listAnd(unhappy.slice(0, 3).map((k) => first(k.name)))} ${unhappy.length === 1 ? 'sounds' : 'sound'} unhappy lately.`, 'Call or message them first. Own the problem, say exactly what you will fix and by when, then follow up when it is done. A well handled complaint often makes a client more loyal than before.', ['complaint', 'service', 'recovery', 'customer', 'loyalty', 'dissatisfied', 'satisfaction'], 10);
  const behind = w.clients.filter((k) => k.behind);
  if (behind.length) add(`${pl(behind.length, 'project')} ${behind.length === 1 ? 'is' : 'are'} behind schedule (${listAnd(behind.slice(0, 3).map((k) => first(k.name)))}).`, 'Tell those clients the new dates before they ask, finish the oldest pieces first, and plan new projects with a little buffer so you under-promise and over-deliver.', ['project', 'schedule', 'deadline', 'delay', 'planning', 'time', 'management', 'deliver'], 8);
  let changes = 0; let toApprove = 0;
  w.clients.forEach((k) => { if (k.project) { changes += k.project.items.filter((i) => i.status === 'changes').length; toApprove += k.project.items.filter((i) => i.status === 'delivered').length; } });
  if (changes >= 2) add(`${pl(changes, 'piece')} came back with change requests.`, 'Agree on a short written brief with examples (colours, music, length, references) before you start. Clear briefs cut revisions and make clients happier with the first draft.', ['brief', 'requirements', 'expectations', 'revision', 'quality', 'client', 'feedback', 'design'], 7);
  if (toApprove >= 3) add(`${pl(toApprove, 'finished piece')} ${toApprove === 1 ? 'is' : 'are'} waiting for clients to approve.`, 'Nudge clients to approve, and make it easy: one message with the pieces and a clear question. Approvals keep projects moving and make results visible sooner.', ['approval', 'feedback', 'client', 'communication', 'process'], 5);
  const leads = (w.inquiries || []).filter((q) => w.now - Date.parse(q.createdAt) < 14 * 86400000);
  const reqs = (w.requests || []).filter((r) => r.status === 'new');
  if (reqs.length) add(`${pl(reqs.length, 'project request')} ${reqs.length === 1 ? 'is' : 'are'} still waiting for your answer.`, 'Accept or decline requests within a day. People who wait often go to another studio.', ['sales', 'lead', 'conversion', 'customer', 'response', 'prospect'], 8);
  if (leads.length) add(`${pl(leads.length, 'website inquiry', 'website inquiries')} came in over the last 2 weeks.`, 'Answer every inquiry within a day and send the request form straight away. Follow up once after 2 to 3 days if they go quiet.', ['lead', 'sales', 'follow', 'prospect', 'conversion', 'marketing', 'inquiry'], 6);
  let unsigned = 0; w.clients.forEach((k) => (k.contracts || []).forEach((c) => { if (c.status === 'sent' || c.status === 'draft') unsigned++; }));
  if (unsigned) add(`${pl(unsigned, 'contract')} ${unsigned === 1 ? 'is' : 'are'} not signed yet.`, 'Get contracts signed and a deposit paid before work starts. It protects your time and shows clients you run a serious business.', ['contract', 'payment', 'deposit', 'cash', 'flow', 'invoice', 'terms'], 6);
  const quiet = w.clients.filter((k) => !k.disabled).filter((k) => { const last = [k.lastSeenAt, k.lastClientAt].filter(Boolean).sort().pop(); return !last || w.now - Date.parse(last) > 10 * 86400000; });
  if (quiet.length) add(`${pl(quiet.length, 'client')} ${quiet.length === 1 ? 'has' : 'have'} been quiet for more than 10 days.`, 'Check in with quiet clients and offer the next project before the current one ends. Keeping a client costs far less than finding a new one.', ['retention', 'customer', 'loyalty', 'repeat', 'relationship', 'churn'], 5);
  const site = w.site || {};
  if (site.portfolio === 0 || site.logos === 0) add(`Your website shows ${site.portfolio || 0} portfolio projects and ${site.logos || 0} client logos.`, 'Add your best work and client logos to the website. Proof of past results is what turns visitors into inquiries.', ['portfolio', 'trust', 'brand', 'marketing', 'website', 'credibility', 'testimonial'], 6);
  // always worth doing
  add('Happy clients are your best marketing.', 'Ask each happy client for a short testimonial and one referral when you deliver the final piece. Show the results (views, growth) on your website and social pages.', ['testimonial', 'referral', 'word', 'mouth', 'marketing', 'reputation', 'review'], 3);
  add('Clients judge the whole experience, not only the videos.', 'Send a short update at the start and end of each week of a project so clients always know what is happening.', ['customer', 'experience', 'communication', 'service', 'quality', 'expectations'], 2);
  const mt = marketThemes();
  if (mt && mt.ranked.length) { const th = mt.ranked[0]; ideas.push({ why: `Similar studios get the most attention with ${th.label}. Example: ${exampleLine(mt.ex[th.key])}.`, what: th.advice, q: [], weight: 4.5, market: true }); }
  ideas.sort((a, b) => b.weight - a.weight);
  const top = ideas.slice(0, 5);
  if (mt && mt.ranked.length && !top.some((x) => x.market)) top[top.length - 1] = ideas.find((x) => x.market); const used = new Set(); let backed = 0;
  const lines = top.map((it, i) => {
    const hit = it.market ? null : bizFind(it.q, used);
    if (hit) backed++;
    return `${i + 1}. ${it.why}\nWhat to do: ${it.what}${hit ? `\nFrom my reading (${hit.t}): "${snippet(hit.s, 260)}"` : ''}`;
  });
  const head = 'Here is what I would improve first, based on your studio right now:';
  const foot = !LEARNED.biz.length && (LEARNED.market || []).length ? '' : LEARNED.biz.length ? `\n\nI backed ${backed} of these with what I learned from ${pl(LEARNED.biz.length, 'business note')}.` : '\n\nTip: switch on Assistant learning in Settings and I will add ideas from business reading.';
  return { text: `${head}\n\n${lines.join('\n\n')}${foot}` };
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
      `Your brand\n"What services do we offer?"\n"How do we price projects?"\n"What is our WhatsApp number?"\n\n` +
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
function inquiryOne(q, w) {
  const n = first(q.name);
  return { text: `${q.name} wrote ${whenText(q.createdAt, w.now)}${q.service ? ` about ${q.service}` : ''}: "${snippet(q.message, 220)}"\n\n${q.requested ? `${n} already sent the request form back.` : q.invitedAt ? `You sent ${n} the request form ${whenText(q.invitedAt, w.now)}, and it has not come back yet.` : `${n} has not had the request form yet. Say "send ${n} the form" and I will email it.`}` };
}
function inviteSend(raw, w, lastInq) {
  const q = inquiryByName(raw, w) || (lastInq ? (w.inquiries || []).find((x) => x.id === lastInq) : null);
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
    buttons: [{ label: q.invitedAt ? `Send ${n} the form again` : `Send ${n} the form`, act: { type: 'invite', inquiryId: q.id, name: q.name } }], inquiryId: q.id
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
function shorten(text) {
  let t = String(text || '');
  t = t.replace(/\n\nKind regards$/, '').replace(/\s*I hope you(?:'re| are) (?:doing )?well[!.]?\s*/i, ' ').replace(/\s*Let me know if you need anything else\.?/i, '').replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/^((?:Hi|Hello|Hey|Dear)[^,\n]*,)\s*([a-z])/, (m, g, c) => g + ' ' + c);
  const parts = t.split(/(?<=[.!?])\s+/);
  if (parts.length > 2) t = parts.slice(0, 2).join(' ');
  return t;
}

function rephrase(text, v, k) {
  let t = String(text || '');
  const greets = ['Hi', 'Hello', 'Hey'];
  const g = greets[v % greets.length];
  t = t.replace(/^(?:Hi|Hello|Hey|Dear|Good \w+)\b/, g);
  const swaps = [[/\bis ready\b/, 'is done and ready for you'], [/\bis done and ready for you\b/, 'is now ready'], [/\bplease\b/i, 'kindly'], [/\bkindly\b/, 'please'], [/\bthank you\b/i, 'thanks a lot'], [/\bthanks a lot\b/, 'thank you so much']];
  let changed = false;
  for (let i = 0; i < swaps.length && !changed; i++) { const [rx, to] = swaps[(i + v) % swaps.length]; if (rx.test(t)) { t = t.replace(rx, to); changed = true; } }
  if (!changed) t = /let me know/i.test(t) ? t.replace(/\s*Let me know[^.!?]*[.!?]?/i, '') : `${t.replace(/\s+$/, '')} Let me know what you think.`;
  return t.trim();
}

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
// "which one?" buttons that can be told apart, even when two clients share a name
function chooseChips(list) {
  const L = list.slice(0, 4);
  const dupName = (k) => L.filter((x) => x.name.toLowerCase() === k.name.toLowerCase()).length > 1;
  return L.map((k, i) => {
    if (!dupName(k)) return k.name;
    const tag = k.lead ? 'new lead' : k.project ? (k.project.title || 'has a roadmap') : '';
    return `${i + 1}. ${k.name} (${k.email || tag || 'no email'})`;
  });
}
// "ok send it", "perfect, send", "oya send am", "yes please": a yes made only of yes-words
const YES_W = new Set('yes yeah yep yup yh ya yea sure ok okay okk k kk send snd sen it now go ahead do confirm confirmed correct perfect great good fine alright please pls abeg ehen oya sharp done am that is looks sounds lovely nice cool then thanks thank you right away sharply exactly'.split(' '));
const YES_CORE = /\b(yes|yeah|yep|yup|yh|ya|sure|ok|okay|okk|k|send|snd|go|do it|confirm|correct|perfect|great|good|fine|alright|ehen|oya|sharp|done|exactly)\b/;
function isYes(raw) {
  const t = String(raw || '').toLowerCase().replace(/[^a-z\s']/g, ' ').trim(); const ws = t.split(/\s+/).filter(Boolean);
  if (!ws.length || ws.length > 6) return /^\s*(?:👍|👌|✅|🙏)+\s*$/u.test(raw || '');
  return ws.every((x) => YES_W.has(x)) && YES_CORE.test(t);
}
function isNo(raw) {
  const t = String(raw || '').toLowerCase().replace(/[^a-z\s']/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 6 || /\b(say|tell|make it|change|instead|write)\b/.test(t)) return false;
  return /^(?:(?:hmm+|ok|okay|actually|oh|ah|um+|uh|no|wait|sorry)\s+)*(?:no|nope|nah|cancel|stop|don'?t(?: send(?: it)?)?|do not send|never ?mind|forget (?:it|that|about it)|leave it|abort|not now|wait|hold on|scrap (?:it|that)|not yet|dont send)\b/.test(t);
}
function respond(input, w, ctxIn, learned) {
  const ctx = Object.assign({}, ctxIn || {});
  input = String(input == null ? '' : input)
    .replace(/^((?:abeg |pls |please |oya )*)(tell|send|give|call|remind|ask|message|text|thank|show|help|reply|answer|ping|email) am\b(?=\s+(?!now\b|o\b|oo\b|sharp\b|quick\b|abeg\b|please\b|pls\b)\S)/i, '$1$2 them')
    .replace(/^\s*(?:nah|nope|naa|no o|no)[,!.\s]+(?=(?:just |then |please )?(?:decline|reject|turn down|accept|approve|delete|remove|mark|call|open|tell|ask|message|text|remind)\b)/i, '')
    .replace(/^((?:please |pls |abeg |kindly |can you |could you )*)request (.+?) from ([a-z][\w'-]*)(\s.*)?$/i, (m, pre, what, who, rest) => `${pre}ask ${who} for ${what}${rest || ''}`)
    .replace(/^((?:please |pls |abeg |kindly )*)beg ([a-z][\w'-]*) (to|for)\b/i, '$1ask $2 $3')
    .replace(/^((?:please |pls |abeg |kindly )*)greet ([a-z][\w'-]*)\s*$/i, '$1say hi to $2')
    .replace(/^((?:please |pls |abeg |kindly )*)(?:touch base with|reach out to|check up on|get in touch with) ([a-z][\w'-]*)\s*$/i, '$1check in with $2');
  CUR_TONE = toneOf(w); BRAND_NAME_CUR = (w.brand && w.brand.name) || 'First Digitals';
  const extra = new Set(); w.clients.forEach((k) => namesOf(k).forEach((p) => extra.add(p)));
  model(); // loads the language model and its word list before reading the message
  const f = analyse(input, w.clients, extra);
  const byId = (id) => w.clients.find((k) => k.id === id) || null;
  const raw = f.original;
  const done = (reply, intent, client) => {
    const next = Object.assign({}, ctx, { lastIntent: intent || ctx.lastIntent, lastInput: raw });
    if (client) next.clientId = client.id;
    if (next.listIds && intent !== 'unread') { next.listAge = (ctx.listAge || 0) + 1; if (next.listAge > 5) { delete next.listIds; delete next.listAge; } } else if (intent === 'unread') next.listAge = 0;
    if (intent === 'unread' && !client) { const wl = (w.clients || []).filter((k) => k.digest && k.digest.needsReply).sort((a, b) => (a.digest.waitingSince < b.digest.waitingSince ? -1 : 1)); if (wl[0]) { next.topClientId = wl[0].id; next.listIds = wl.slice(0, 6).map((k) => k.id); } else { delete next.topClientId; delete next.listIds; } } else if (intent && intent !== 'unread' && !['okay', 'laugh', 'chitchat'].includes(intent)) delete next.topClientId;
    if (intent === 'client_contract' || intent === 'contract_edit') next.contractClientId = client ? client.id : ctx.contractClientId;
    if (!reply.keepPending && !(ctx.pending && ctx.pending.type === 'send' && ['unknown', 'confused', 'out_of_scope', 'laugh', 'chitchat', 'compliment', 'joke', 'feeling', 'how_are_you'].includes(intent))) delete next.pending;
    if (reply.pending) next.pending = reply.pending;
    if (reply.lastItem) next.lastItem = reply.lastItem;
    const rb = (reply.buttons || []).find((b) => b.act && (b.act.type === 'accept' || b.act.type === 'decline'));
    if (rb) next.requestId = rb.act.requestId; else if (intent && !['send', 'cancel', 'okay'].includes(intent)) delete next.requestId;
    delete reply.keepPending; delete reply.pending; delete reply.lastItem;
    // buttons only when I need the owner to choose (which client, which piece, what time), never as decoration
    if (reply.chips && reply.chips.length) {
      const asks = reply.clarify || intent === 'choose' || /\b(?:which|who|whose|when)\b[^.!?\n]*\?/i.test(reply.text || '') || /\bTap the right one\b|\bWho do you mean\b|\bWhich of these\b/.test(reply.text || '');
      if (asks) reply.clarify = true; else delete reply.chips;
    }
    reply.intent = intent || '';
    return { reply, ctx: next };
  };
  if (!raw) return done({ text: 'Type or say anything. Try "What needs my attention?"' }, '');
  if (!ctx.pending && /^[\s\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]+$/u.test(raw)) {
    const e = raw; const kind = /😂|🤣|😅|😆|😹|😄|😁/u.test(e) ? 'laugh' : /😢|😭|😩|😫|😞|😔|🥲/u.test(e) ? 'feeling' : /❤|😍|🥰|🔥|💯|👏/u.test(e) ? 'compliment' : 'okay';
    return done(socialAnswer(kind, w, analyse('ok', w.clients, extra), raw, ctx), kind);
  }
  // "how are you? who is waiting for me" = a kind hello, then the real question
  const hiLead = !ctx.pending && raw.match(/^\s*(?:(?:hi|hello|hey|hiya|good (?:morning|afternoon|evening)|morning|evening)[\s,!.]*)?(?:how are (?:you|u)(?: doing)?(?: today)?|how (?:far|body|you dey|is it going)|hope (?:you are|you're|youre|ur|u are) (?:doing )?(?:good|well|fine|okay))\s*[,.!?]+\s*(.{6,})$/i);
  if (hiLead && /[a-z]{3,}/i.test(hiLead[1])) {
    const r2 = respond(hiLead[1], w, ctx, learned);
    if (r2.reply.intent && r2.reply.intent !== 'unknown') { r2.reply.text = pick(['Doing well, thanks! ', 'All good here, thanks! '], raw) + r2.reply.text; return r2; }
  }

  // client resolution
  const hits = f.hits;
  let client = null; let ambiguous = null;
  const forced = ctx.forceClientId ? byId(ctx.forceClientId) : null;
  delete ctx.forceClientId;
  if (forced) client = forced;
  else if (hits.length) {
    const top = hits[0];
    const tied = hits.filter((h) => h.score === top.score && h.c.id !== top.c.id);
    if (tied.length && top.score < 4) ambiguous = [top.c].concat(tied.map((h) => h.c));
    else client = top.c;
  }
  f.explicit = !!client;
  f.pronoun = !client && PRONOUN.test(f.stripped);
  f.plural = PLURAL.test(f.stripped);
  if (!client && f.pronoun && ctx.clientId) client = byId(ctx.clientId);
  if (!client && f.pronoun && !ctx.clientId && ctx.topClientId && ctx.lastIntent === 'unread') client = byId(ctx.topClientId);
  if (!client && Array.isArray(ctx.listIds) && ctx.listIds.length) {
    const om = raw.toLowerCase().match(/\b(?:the )?(first|1st|top|second|2nd|third|3rd|fourth|4th|last|next)(?: one| person| client| guy| lady)\b/);
    if (om) { const ix = { first: 0, '1st': 0, top: 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, last: ctx.listIds.length - 1, next: 1 }[om[1]]; const kk = byId(ctx.listIds[ix]); if (kk) { client = kk; f.explicit = true; f.pronoun = false; } }
  }
  f.client = client;

  // 1. something pending (a message to confirm, a missing piece)
  const P = ctx.pending;
  const yes = isYes(raw);
  const no = isNo(raw);
  if (P) {
    if (P.type === 'send') {
      const k = byId(P.clientId);
      if (yes && k) return done({ text: `Sending to ${first(k.name)}…`, do: { type: 'send', clientId: k.id, text: P.text } }, 'send', k);
      if (no) return done({ text: pick(['Okay, I did not send it.', 'Cancelled. Nothing was sent.'], raw) }, 'cancel', k);
      const rs = raw.trim().toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:(?:can you|could you|would you|pls|please|abeg|ok|okay|just|now|hmm|um|actually|try to|maybe)\s+)+/, '').replace(/\s+(?:please|pls|abeg|for me|a bit|a little|small|biko)$/g, '').trim();
      const MOD = '(?:make it |make the message |make the text |be |sound |go |(?:a )?(?:bit|little|lil|small|slightly|abit|tad|touch) |more |a bit more |abit more |little more )*';
      const how = new RegExp('^' + MOD + '(?:warmer|warm|friendlier|friendly|nicer|kinder|softer|sweeter|more personal|more human)$').test(rs) ? 'warm'
        : new RegExp('^' + MOD + '(?:formal|professional|serious|official|polished|corporate|proper|polite|politer|courteous|respectful)$').test(rs) ? 'formal'
        : new RegExp('^' + MOD + '(?:casual|relaxed|chill|informal|less formal|less stiff|cool|chilled)$').test(rs) ? 'casual'
        : /^(?:add|put|include|with|use|throw in|stick)(?: in)?(?: an?| some| one| small)? (?:emoji|emojis|smiley|smileys|smile|smiley face|emoticon)s?(?: (?:to it|in it|there|at the end))?$/.test(rs) ? 'emoji'
        : /^(?:no|remove|without|drop|take out|take away|delete|lose)(?: the| that)? (?:emoji|emojis|smiley|smiley face)s?$/.test(rs) ? 'noemoji' : '';
      if (k && how) { const text = restyle(P.text, how, toneOf(w)); return done({ text: { warm: 'Warmer:', formal: 'More formal:', casual: 'More relaxed:', emoji: 'Added an emoji:', noemoji: 'Emoji removed:' }[how], confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }) }, 'send', k); }
      if (k && /^(?:(?:make it |a bit |bit )*(?:shorter|short|brief|briefer|shorter please)|too long|cut it( down)?|shorten it|trim it|keep it short|less words)$/.test(rs)) {
        const text = shorten(P.text);
        return done({ text: text === P.text ? 'It is already short. Send it as it is?' : 'Shorter version:', confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }) }, 'send', k);
      }
      if (k && /^(?:(?:make it |a bit |bit )*(?:longer|more detailed|longer please)|add more( detail)?|too short|expand it)$/.test(rs)) {
        const text = /let me know if/i.test(P.text) ? P.text : `${P.text.replace(/\s+$/, '')} Let me know if you need anything else.`;
        return done({ text: 'A bit longer:', confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }) }, 'send', k);
      }
      if (k && /^(?:another|another one|another version|try again|again|different one|something else|rewrite( it)?|new one|other one|give me another|redo( it)?|write it differently|say it differently|say it another way|rephrase( it)?|reword( it)?|change the wording|different words|word it differently)$/.test(rs)) {
        const v = (P.v || 0) + 1;
        if (P.draft) {
          const sug = suggestReply(k, w, { v, tone: toneOf(w) });
          return done({ text: 'Here is another way to say it:', confirm: { kind: 'send', clientId: k.id, name: k.name, text: sug.text }, pending: Object.assign({}, P, { text: sug.text, v }), chips: ['Make it warmer', 'Shorter', 'Another version'] }, 'send', k);
        }
        const text = rephrase(P.text, v, k);
        return done({ text: 'Here is another way to say it:', confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text, v }) }, 'send', k);
      }
      const DAYW = '(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|this week|weekend|the weekend|next month|morning|afternoon|evening|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm))';
      const dm = raw.trim().replace(/[.!?]+$/, '').match(new RegExp('^(?:actually|no|sorry|wait|oh|ok)?[,\\s]*(?:make it|change it to|change the (?:day|date|time) to|let it be|move it to|say|i meant|i mean)\\s+(?:on\\s+|by\\s+)?(' + DAYW + '(?:\\s+(?:morning|afternoon|evening|night))?)$', 'i'));
      if (k && dm) {
        const to = dm[1].toLowerCase(); const day = to.replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, (x) => x[0].toUpperCase() + x.slice(1));
        const rx = new RegExp('\\b(?:on |by )?' + DAYW + '(?:\\s+(?:morning|afternoon|evening|night))?\\b', 'i');
        const onP = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i.test(day) ? 'on ' : '';
        const text = rx.test(P.text) ? P.text.replace(rx, (x) => (/^by /i.test(x) ? 'by ' : onP) + day) : `${P.text.replace(/\s+$/, '')} (${onP}${day})`;
        return done({ text: `Updated. Send this to ${first(k.name)}?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }) }, 'send', k);
      }
      const m = raw.match(/^(?:change it to|make it say|replace it with|instead say|instead|actually say|no,? say|rather say|write|say this|it should say|let it say)\s*:?\s+([\s\S]+)$/i) || (!/^say (?:it|that|sorry|hi|hello|thanks|thank you)\b/i.test(raw.trim()) && raw.match(/^say\s*:?\s+([\s\S]+)$/i));
      const addM = raw.match(/^(?:add|also add|also say|and say|plus|also tell (?:him|her|them)|tell (?:him|her|them) also|and tell (?:him|her|them)|add this|include)\s*:?\s+(?:that\s+)?([\s\S]+)$/i);
      if (k && (m || addM)) {
        const text = m ? composeMessage(f, k, '', m[1]) : `${P.text.replace(/\n\nKind regards$/, '').replace(/\s+$/, '')}${/[.!?😊🙏👍🎉]$/u.test(P.text.replace(/\n\nKind regards$/, '').trim()) ? '' : '.'} ${tidyText(toSecondPerson(addM[1]))}${/\n\nKind regards$/.test(P.text) ? '\n\nKind regards' : ''}`;
        return done({ text: `Updated. Send this to ${first(k.name)}?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: Object.assign({}, P, { text }) }, 'send', k);
      }
    }
    if (P.type === 'need_text') {
      const k = byId(P.clientId);
      if (no) return done({ text: 'Okay, no message.' }, 'cancel', k);
      const isCmd = /^(?:tell|let|say|send|message|text|email|ask|remind|inform|write|thank|wish)\b/i.test(f.stripped) && f.words.length > 2;
      if (k && isCmd && !/^say\b/i.test(f.stripped)) ctx.clientId = k.id;
      else if (k && !(f.hits.length && f.hits[0].c.id !== k.id) && !(f.client && f.client.id !== k.id) && !/\?\s*$/.test(raw) && !/^\s*(?:what about|how about|and what about|what of|wetin about|and the|the (?:first|second|third|last|next) one)\b/i.test(raw)) {
        const text = composeMessage(f, k, P.mode || '', raw.replace(/^\s*(?:say|tell (?:him|her|them)|that)\s+/i, ''));
        return done({ text: `Here is the message for ${first(k.name)}. Send it?`, confirm: { kind: 'send', clientId: k.id, name: k.name, text }, pending: { type: 'send', clientId: k.id, text } }, 'send', k);
      }
    }
    if (P.type === 'need_client' && P.intent) {
      if (no) return done({ text: 'Okay.' }, 'cancel');
      if (client && f.words.filter((x) => !['@client', 'to', 'for', 'and', 'the', 'please', 'client'].includes(x)).length <= 1) return answer(P.intent, false, client);
    }
    if (P.type === 'need_when') {
      if (no && !/^no (?:set )?time\b/i.test(raw.trim())) return done({ text: 'Okay, no reminder.' }, 'cancel');
      if (/^(?:no (?:set )?time|anytime|any time|whenever|no time|later|sometime)\b/i.test(raw.trim())) return done({ text: `Saved without a time: ${P.text}.`.replace(/([.!?])\.$/, '$1'), remember: { text: P.text, at: null, clientId: P.clientId || '' }, chips: ['Show my reminders'] }, 'reminder_add');
      const pw = parseWhen(raw, w.now);
      if (pw.at) return done(reminderReply({ text: P.text, at: pw.at, clientId: P.clientId }, w), 'reminder_add');
    }
    if (P.type === 'need_reminder') {
      if (no) return done({ text: 'Okay, no reminder.' }, 'cancel');
      if (!/\?\s*$/.test(raw) && !/^\s*(?:who|what|which|wich|wat|how|where|why|when|show|list|any|is|are|did|do|does|has|have)\b/i.test(raw)) { const rem = makeReminder(raw, w, ctx); if (!rem.at && P.at) rem.at = Date.parse(P.at); return done(reminderReply(rem, w), 'reminder_add'); }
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
      const n = (lw.match(/\b(first|1|one|second|2|two|third|3|three|fourth|4|four)\b/) || [])[1];
      const byNum = n ? opts[{ first: 0, 1: 0, one: 0, second: 1, 2: 1, two: 1, third: 2, 3: 2, three: 2, fourth: 3, 4: 3, four: 3 }[n]] : null;
      const byEmail = opts.find((k) => k.email && lw.includes(String(k.email).toLowerCase()));
      const toks = lw.split(/\W+/);
      const nameScore = (k) => (lw.includes(k.name.toLowerCase()) ? 100 : namesOf(k).filter((p) => toks.includes(p)).length);
      const topN = Math.max(0, ...opts.map(nameScore));
      const byName = topN ? opts.filter((k) => nameScore(k) === topN) : [];
      const chosen = byEmail || byNum || (byName.length === 1 ? byName[0] : null);
      // the pick is final: run the first question again for exactly this client, no second "which one?"
      if (chosen) return respond(P.input, w, Object.assign({}, ctx, { pending: null, clientId: chosen.id, forceClientId: chosen.id }), learned);
      if (byName.length > 1) return done({ text: 'They have the same name. Tap the right one:', chips: chooseChips(opts), pending: P, keepPending: true }, 'choose');
    }
  }
  if (!P && no && !client && !/^\s*say\b/i.test(raw) && f.words.length <= 5 && !/\b(decline|reject|accept|approve|delete|remove|send|mark|open|call|turn down)\b/i.test(raw) && !/\b(wrong|bad|useless|stupid|nonsense|rubbish|answers?|giving)\b/i.test(raw)) return done({ text: pick(['Okay, I will leave it.', 'Alright, no problem.'], raw) }, 'cancel');
  if (/^(?:so |ok |okay )?(?:where (?:were|was) we|what were we (?:talking about|doing|saying|on)|where did we stop|where did we leave off)\b/i.test(raw.trim())) return done({ text: ctx.lastInput ? `We were on "${ctx.lastInput}". Want me to pick up from there, or start with what needs your attention?` : 'We have not started anything yet. Want to see what needs your attention?' }, 'chitchat');
  if (/^(?:and |also |then )?(?:another one|another reminder|one more|one more reminder|and one more)\b/i.test(raw.trim()) && ctx.lastIntent === 'reminder_add') { const rest = raw.trim().replace(/^(?:and |also |then )?(?:another one|another reminder|one more reminder|one more|and one more)\b[\s,:]*(?:to |for )?/i, ''); if (rest) return done(reminderReply(makeReminder(rest, w, ctx), w), 'reminder_add'); }
  if (!P && yes) {
    if (ctx.lastIntent === 'greet') return answer('overview', false, null);
    return done({ text: pick(['Okay. What would you like next?', 'Alright. What next?'], raw), chips: ['What needs my attention?', 'Who is waiting for my reply?'] }, 'okay');
  }
  if (ambiguous && ambiguous.length >= 2 && new Set(ambiguous.map((k) => first(k.name).toLowerCase())).size === ambiguous.length && ambiguous.every((k) => new RegExp('\\b' + first(k.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(raw)) && /\b(and|&|plus|with)\b|,/.test(raw)) {
    const parts = ambiguous.slice(0, 4).map((k) => { try { return answer('client_status', false, k).reply.text.split('\n')[0]; } catch (e) { return ''; } }).filter(Boolean);
    if (parts.length) return done({ text: parts.join('\n\n') }, 'client_status');
  }
  if (ambiguous) {
    return done({ text: `Which one do you mean?`, chips: chooseChips(ambiguous), pending: { type: 'choose', ids: ambiguous.slice(0, 4).map((k) => k.id), input: raw } }, 'choose');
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
  const remM = raw.match(/^(?:(?:please|pls|abeg|kindly|hey|ok|okay|oya|assistant|can you|could you|also|and|then|now|so|oh|yes|and also)[\s,]+)*(?:remind me|set (?:a |me a )?reminder|add (?:a )?reminder|schedule (?:a |me a )?reminder|create (?:a )?reminder|put (?:a )?reminder|(?:ping|alert|notify|buzz|nudge) me(?=\b[^?]*\bto\b)|new reminder|make i no forget|make me no forget|don'?t let me forget|do not let me forget|reminder|remember to|note to self|don'?t forget to|dont forget to|do not forget to|i need to remember to|make sure i)\b[\s,:]*([\s\S]*)$/i);
  if (remM && !/^(?:what|who|how|which|where|why|again)\b/i.test(remM[1].trim()) && !/\b(?:tag ?line|slogan|motto)\b/i.test(remM[1]) && !/^(?:of |about )?(?:our|my|the) (?:company|brand|business|agency|studio|tag ?line|slogan|motto|services|prices|pricing|process|email|number|whatsapp|contact)\b/i.test(remM[1].trim())) return done(reminderReply(makeReminder(remM[1], w, ctx), w), 'reminder_add');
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
      if (/\bweek\s*\d+\b/.test(clean)) { const wkN = clean.match(/\bweek\s*(\d+)\b/)[1]; const rest = clean.replace(/\bweek\s*\d+\b/, '').replace(/[^a-z0-9\s]/g, ' ').trim(); if (!rest || rest.split(/\s+/).every((x) => client && namesOf(client).includes(x.replace(/'s$/, '')))) bh = (client ? [client] : w.clients).flatMap((c) => (c.project ? c.project.items.filter((i) => String(i.week) === wkN && (!i.projectId || !c.project.id || i.projectId === c.project.id)).map((i) => ({ c, i })) : [])); }
      if (bh.length > 1) { w._batchTarget = clean; return done(batchReply(bh, ic.status, client, w), 'item_status', client); }
    }
    let hitsI = findItems(ic.target, client, w);
    if (/^(?:it|that|this|that one|this one|am|am all)$/i.test(ic.target.trim()) && ctx.lastItem) { const c0 = byId(ctx.lastItem.c); const i0 = c0 && c0.project && c0.project.items.find((x) => x.id === ctx.lastItem.i); hitsI = i0 ? [{ c: c0, i: i0 }] : []; }
    if (hitsI.length === 1) return done(itemReply(hitsI[0], ic.status, ic.soft), 'item_status', hitsI[0].c);
    if (hitsI.length > 1) return done({ text: client ? `Which of ${first(client.name)}'s pieces do you mean?` : 'Which one do you mean?', clarify: true, chips: hitsI.slice(0, 4).map((h) => (client ? h.i.title : `${h.i.title} (${first(h.c.name)})`)), pending: { type: 'choose_item', status: ic.status, opts: hitsI.slice(0, 6).map((h) => ({ c: h.c.id, i: h.i.id, t: h.i.title })) } }, 'item_status', client);
    const pieceish = /\b(video|videos|design|designs|logo|reel|reels|flyer|flyers|piece|pieces|week|thumbnail|thumbnails|edit|draft|graphic|graphics|banner|post|carousel|intro|outro|clip|animation|deck)\b/i.test(ic.target);
    if ((!ic.soft || (client && pieceish)) && (client || pieceish)) return done({ text: client ? `I could not find that piece in ${first(client.name)}'s roadmap. Say part of its name, for example "mark ${first(client.name)}'s intro video as delivered".` : 'I could not find that piece in any roadmap. Say the client too, for example "mark Ada\'s logo as delivered".', cards: client ? [cardFor(client, 'Open the roadmap')] : [] }, 'item_status', client);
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
  const what_about = raw.match(/^(?:and|what about|how about|wbu|then|ok and|okay and|now|same for|same thing for|also)\s+(.+?)\??$/i);
  const onlyName = f.explicit && f.words.filter((x) => !['@client', 'and', 'what', 'about', 'how', 'then', 'now', 'ok', 'okay'].includes(x)).length === 0;
  if (what_about && !f.explicit && ['invite_send', 'inquiries'].includes(ctx.lastIntent) && inquiryByName(f.stripped, w)) return answer(ctx.lastIntent, false, null);
  const waRest = what_about ? f.words.filter((x) => !['@client', 'and', 'what', 'about', 'how', 'then', 'now', 'ok', 'okay', 'for', 's', 'too', 'also', 'as', 'well', 'please', 'same', 'thing', 'the', 'one', 'first', 'second', 'third', 'last', 'next', 'top', 'person', 'client', '1st', '2nd', '3rd'].includes(x)).length : 0;
  if ((what_about && f.explicit && waRest === 0) || onlyName) {
    const LIST2ONE = { contracts_all: 'client_contract', calls_all: 'client_calls', mood_all: 'client_mood', growth_all: 'client_growth', approvals_all: 'client_work', behind_all: 'client_work', requests_all: 'client_request', email_replies: 'email_replies' };
    const it = ctx.lastIntent && LIST2ONE[ctx.lastIntent] ? LIST2ONE[ctx.lastIntent] : ctx.lastIntent && CATALOG[ctx.lastIntent] && CATALOG[ctx.lastIntent].client && !['send', 'contract_edit', 'call_start'].includes(ctx.lastIntent) ? ctx.lastIntent : 'client_status';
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
  const N = nluPredict(f);
  const ruleTop = Object.keys(S).filter((k) => !SOFT_I.has(k)).sort((a, b) => S[b] - S[a])[0];
  const ruleBest = ruleTop ? S[ruleTop] : 0;
  // learned (Task 25): a clearly off-topic question gets an honest small-talk answer instead of a wrong studio list.
  // Only with no client named, a weak studio rule, and a very sure learned guess. It can only lead to small talk.
  if (LEARNED.model && !client && !f.explicit && !f.pronoun && ruleBest < 6 && !['greet', 'thanks', 'bye', 'improve', 'chitchat', 'joke', 'out_of_scope', 'feeling', 'compliment', 'laugh', 'okay', 'complaint', 'confused'].includes(N.intent)) {
    let g = null; try { g = LEARNED.model.predict(featsOf(f)); } catch (e) { g = null; }
    if (g && ['out_of_scope', 'chitchat', 'joke'].includes(g.intent) && g.p >= 0.85 && g.known >= 2 && !(N.intent === g.intent)) {
      const sa = socialAnswer(g.intent, w, f, raw, ctx); sa.learned = true; return done(sa, g.intent);
    }
  }
  // small talk and brand questions come from the language model; a strong action rule still wins
  const newsy = f.words.length >= 3 && /\b(joined|signed up|missed|forgot|delayed|late|launched|opened|closed|won|lost|called|call me|paid|pay|sent|said|says|told|signed|replied|approved|wants?|wanted|liked|loved|likes|loves|complained|travel\w*|sick|ill|back|will|did|got|just|is|was|has|had|went|came|coming|left|moved|changed|asked|booked|cancel\w*|happy|upset|angry|busy|delivered|received)\b/.test(f.lowBase);
  if (N.intent === 'client_news' && newsy && !SEND_V.has(f.first) && N.p >= 0.55 && (client || (f.pronoun && ctx.clientId)) && !f.q && ruleBest < 7.5) {
    const k = client || byId(ctx.clientId);
    if (k) return done(clientNews(k, w, f, raw), 'client_news', k);
  }
  const brandish = BRAND_GATE.test(f.lowBase) && !(f.explicit && !/\b(?:we|our|us|ours|first digitals|agency|company|brand)\b/.test(f.lowBase));
  const softBest = Math.max(0, ...['greet', 'thanks', 'bye', 'help', 'identity'].map((k) => S[k] || 0));
  if (['okay', 'laugh', 'chitchat', 'confused'].includes(N.intent) && softBest >= 4 && N.p < 0.95) { /* a greeting, thanks or bye wins */ } else
  if (['okay', 'laugh', 'chitchat', 'confused', 'compliment'].includes(N.intent) && f.words.length > 1 && /\b(decline|reject|accept|approve|delete|remove|send|mark|open|call|remind|tell)\b/i.test(raw) && ruleBest >= 4) { /* an action word wins over small talk */ } else
  if (N.intent === 'out_of_scope' && ruleBest >= 4.5 && ['joined', 'client', 'unread', 'contract', 'spot', 'request'].some((c) => f.concepts.has(c))) { /* a studio word wins */ } else
  if (N.intent === 'compliment' && (S.thanks || 0) >= 5 && /^\s*(?:cool|ok|okay|alright|fine|sure|right|yeah|yes|kk|k)[,!\s]+(thanks|thank you|thx|thank u)\s*[.!]*$/i.test(raw)) { /* ends with thanks */ } else
  if ((SOCIAL.has(N.intent) || (BRAND_I.has(N.intent) && brandish)) && N.p >= 0.5 && (ruleBest < 3.5 || (N.p >= 0.9 && ruleBest < 7) || (BRAND_I.has(N.intent) && /\b(?:we|our|us|ours|first digitals|services|tagline|slogan|motto|brand name|company name)\b/.test(f.lowBase) && N.p >= 0.7 && ruleBest < 5.5)) && !(client && f.explicit && !BRAND_I.has(N.intent) && N.p < 0.8)) {
    if (BRAND_I.has(N.intent)) return answer(N.intent, false, null);
    const sa = socialAnswer(N.intent, w, f, raw, ctx);
    // "that is wrong": offer the closest other meanings of the last question, so one tap teaches me
    if (N.intent === 'complaint' && ctx.lastInput && ctx.lastIntent && ctx.lastIntent !== 'complaint') {
      const lf = analyse(ctx.lastInput, w.clients, extra); const ln = nluPredict(lf);
      const opts = Object.keys(ln.dist).filter((k) => CATALOG[k] && k !== ctx.lastIntent).sort((a, b) => ln.dist[b] - ln.dist[a]).slice(0, 3);
      if (opts.length) {
        sa.text = `Sorry, I got "${snippet(ctx.lastInput, 60)}" wrong. Which of these did you mean? Tap one and I will remember it next time. Or say it again in other words.`;
        sa.teachOptions = opts.map((k) => ({ intent: k, label: CATALOG[k].say.replace('{c}', ctx.clientId && byId(ctx.clientId) ? first(byId(ctx.clientId).name) : (w.clients[0] ? first(w.clients[0].name) : 'a client')) }));
        sa.teachPhrase = ctx.lastInput; sa.teachKey = learnKey(lf); delete sa.chips;
      }
    }
    return done(sa, N.intent);
  }
  // otherwise the model adds its vote to the rules
  Object.keys(N.dist).forEach((k) => { if ((k === 'improve' || k === 'market') && f.explicit) return; if ((CATALOG[k] || ['greet', 'thanks', 'bye', 'identity', 'date'].includes(k)) && N.dist[k] > 0.05) S[k] = (S[k] || 0) + NLU_W * N.dist[k]; });
  const ranked = Object.keys(S).filter((k) => S[k] > 0).sort((a, b) => S[b] - S[a]);
  const best = ranked[0];
  if (best && S[best] >= 3) return answer(best, false, client);
  if (client) return answer('client_status', false, client);
  // a pronoun with no one in mind
  if (f.pronoun && !ctx.clientId && best && CATALOG[best] && CATALOG[best].client) return done({ text: 'Who do you mean? Say their name.', chips: w.clients.slice(0, 4).map((k) => k.name) }, best);
  if (best && S[best] >= 2) return answer(best, false, client);
  // learned small talk (Task 25): only for messages I would otherwise not understand, and never an action
  if (LEARNED.model && !f.pronoun) {
    let g = null; try { g = LEARNED.model.predict(featsOf(f)); } catch (e) { g = null; }
    if (g && g.intent !== 'studio' && SAFE_LEARN.has(g.intent) && g.p >= 0.75 && g.known >= 1) {
      if (SOCIAL.has(g.intent)) { const sa = socialAnswer(g.intent, w, f, raw, ctx); sa.learned = true; return done(sa, g.intent); }
      if (CATALOG[g.intent] || ['greet', 'thanks', 'bye', 'identity', 'date'].includes(g.intent)) return answer(g.intent, false, null);
    }
  }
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
      const rq = requestByName(f.stripped, w) || (!k && !f.explicit && !f.pronoun ? requestByName(raw, w) : null) || (!k && f.pronoun && ctx.requestId ? (w.requests || []).find((x) => x.id === ctx.requestId && !(w.clients || []).some((c) => c.id === x.clientId)) : null);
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
      if (intent === 'send') return done({ text: 'Who should I send it to?', chips: w.clients.slice(0, 4).map((x) => x.name), clarify: true, pending: { type: 'need_client', intent } }, intent);
      if (w.clients.length === 1) k = w.clients[0];
      else return done({ text: 'Which client?', chips: w.clients.slice(0, 4).map((x) => x.name), clarify: true, pending: { type: 'need_client', intent } }, intent);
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
      case 'brand_about': case 'brand_services': case 'brand_contact': case 'brand_pricing': case 'brand_process': r = brandAnswer(intent, w, f, detail); break;
      case 'overview': r = overview(w, detail); break;
      case 'unread': r = unreadAnswer(w, f); break;
      case 'list_clients': r = listClients(w, f); break;
      case 'mood_all': r = moodAll(w); break;
      case 'approvals_all': r = approvalsAll(w); break;
      case 'behind_all': r = behindAll(w); break;
      case 'contracts_all': r = contractsAll(w, f); break;
      case 'calls_all': r = callsAll(w); break;
      case 'spots': r = spotsAnswer(w); break;
      case 'inquiries': {
        const q1 = !f.explicit ? inquiryByName(f.stripped, w) : null;
        r = q1 ? inquiryOne(q1, w) : inquiriesAnswer(w, f);
        if (q1) ctx.inquiryId = q1.id;
        break;
      }
      case 'deadlines': r = deadlinesAnswer(w); break;
      case 'joined': r = joinedAnswer(w, f); break;
      case 'quiet': r = quietAnswer(w); break;
      case 'improve': r = improveAnswer(w); break;
      case 'market': r = marketAnswer(w); break;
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
      case 'reminder_add': { const mm = String(f.text || '').match(/\b(?:remind me|reminder|remember)\b(?: to| about| for| that)?\s+(.+)$/); const body = mm ? mm[1].replace(/@client/g, k ? first(k.name) : 'the client') : ''; r = body ? reminderReply(makeReminder(body, w, ctx), w) : reminderReply({ text: '', at: null }, w); break; }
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
      case 'invite_send': r = inviteSend(f.stripped, w, f.pronoun || /\b(?:it|the form)\b/i.test(f.stripped) ? ctx.inquiryId : null); if (r.inquiryId) ctx.inquiryId = r.inquiryId; delete r.inquiryId; break;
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

module.exports = { respond, analyse, CATALOG, learnKey, trainLearned, _dbgLearned, setLearned, prepLearned, withLearned, learnedInfo, SAFE_LEARN, _nlu: (f) => nluPredict(f), _brandAnswer: brandAnswer, _composeMessage: composeMessage, _toSecondPerson: toSecondPerson, contractCommand, _parseWhen: parseWhen, _parseItemCommand: parseItemCommand };
