'use strict';
// BUSINESS BRAIN (Task 50): the AI studies every chat (clients, team, HR, the team AI) and, at the end of each month,
// tells the business:
//   - what customers are looking for (and what we don't offer yet), what they struggle with, what is rising
//   - our competitive edges right now, and when it changes its mind (with the reason)
//   - features that would boost the business (it can add new ones, drop old ones, and re-rank them)
//   - the team: joiners, leavers and why, who may leave soon, who is doing great, where we need to hire
//   - its own report card: every month it makes predictions, later checks them, and changes how it judges
//     (churn warning weights, trend method, how optimistic its feature estimates are, how fast it changes its mind)
// It also finds NEW things customers ask for that are not in its word lists (rising phrases across many clients).
// Free: plain JavaScript, no API key. The state is plain JSON (kept in the store), a few hundred KB at most.

const VERSION = 1;
const DAY = 86400000;

// ---------------- what it knows how to listen for ----------------
const RX = (s) => new RegExp(s, 'i');
const PROBLEMS = {
  materials: { label: 'Clients slow to send footage, photos or files', sev: 1, rx: [RX("\\b(footage|raw (files?|videos?|clips?)|pictures?|photos?|clips?|materials?|assets?|logo file|videos?|content|files?)\\b.{0,40}\\b(not (ready|complete|sent)|yet|later|still|forgot|haven'?t|gather|with my|send (them|it|am)|go send|compile|transfer)"), RX("\\b(haven'?t|have not|forgot to|yet to|still (trying|need) to|will) (send|upload|gather|get|compile)\\b.{0,30}\\b(footage|files?|photos?|pictures?|videos?|clips?|materials?|assets?)"), RX("\\bdon'?t have the .{0,20}(files?|logo|pictures?|photos?|videos?|footage)\\b.{0,15}with me")] },
  revisions: { label: 'Too many revisions / changing scope', sev: 1, rx: [RX('\\b(change it again|one more (small )?change|another revision|(fifth|sixth|4th|5th|6th) version|adjust .{0,20}again|redo .{0,20}again|tweak .{0,10}again|another pass|still not feeling|swap the)\\b'), RX('\\b(again)\\b.{0,30}\\b(change|adjust|tweak|redo)|\\b(change|adjust|tweak|redo)\\b.{0,30}\\bagain\\b')] },
  payment: { label: 'Late payments, discounts and instalments', sev: 1, rx: [RX('\\b(pay(ment)?|balance|transfer|invoice|funds?)\\b.{0,40}\\b(late|later|after|next month|failed|approve|released|bear with|tight|spread)'), RX('\\b((pay|send|clear) (the |my )?balance|discount|instal?ments?|half now|pay half|manage me|money is tight|spread the payment)\\b')] },
  brief: { label: 'Unclear briefs (client unsure what they want)', sev: 1, rx: [RX("\\b(don'?t (really )?know what (i|we) want|you know better|not sure what (style|to)|just make it (look )?(nice|professional|good)|know it when i see it|no direction|anything you feel|propose options|blow .{0,20}minds|do something creative)\\b")] },
  rush: { label: 'Rush jobs and very short deadlines', sev: 1, rx: [RX('\\b(urgent|asap|rush|in 2 hours|by tonight|deliver today|sharp sharp|express turnaround|behind schedule|launch forward|event is tomorrow|program dey tomorrow)\\b')] },
  engagement: { label: 'Low views and engagement on their pages', sev: 1, rx: [RX("\\b(not getting views|engagement|no likes|nobody is commenting|followers are not growing|page is dead|reach dropped|algorithm|not watching|people no dey respond|views are low)\\b")] },
  brandmix: { label: 'Wrong logo, colours or fonts used', sev: 1, rx: [RX("\\b(old logo|wrong (logo|colou?rs?)|brand (colou?r|font)|doesn'?t match our brand|look(s)? different from our|shade of|identity by mistake|inconsistent with)\\b")] },
  quality: { label: 'Quality complaints (audio, typos, blurry, rushed)', sev: 1, rx: [RX('\\b(audio is too low|typo|spelling|blurry|out of sync|lag behind|feels rushed|looks cheap|music is too loud|jumpy|grading is off|this one no good)\\b')] },
  slow: { label: 'Complaints that we are slow / late', sev: 1, rx: [RX("\\b(where is my|taking so long|too slow|still waiting for the draft|late again|overdue|turnaround time is not|since last week o|it'?s friday now|we were promised)\\b")] },
  comms: { label: 'Clients not getting replies or updates', sev: 1, rx: [RX("\\b(nobody repl\\w*|no one (repl\\w*|told)|trying to reach|give me an update|what'?s going on with|is anyone there|no response|talking to a wall|keep me posted|in the dark)\\b")] },
  price: { label: 'Price feels too high', sev: 1, rx: [RX('\\b(too expensive|reduce the price|rates? (are|is) too high|cheaper package|above our budget|price high|exceeds what we|more affordable)\\b')] },
  ads: { label: 'Ads not bringing sales', sev: 1, rx: [RX("\\b(ads? (are|is) not converting|no sales|cost per lead|ads wasted|boosted post|ad budget|phones are not ringing|no dey bring buyers|only likes)\\b")] },
  posting: { label: 'No time to post consistently', sev: 1, rx: [RX('\\b(post every day|forgetting to post|post consistently|content calendar|page has been quiet|without uploading|handling the uploads|scheduling the posts)\\b')] },
  files: { label: 'Trouble downloading or opening final files', sev: 1, rx: [RX("\\b(can'?t download|file is too big|quality dropped|link expired|drive link|won'?t open|compressed|download keeps failing|cannot play this file)\\b")] },
  approval: { label: 'Waiting for the client\'s boss or board to approve', sev: 1, rx: [RX('\\b(boss needs|show my partner|board will|for approval|manager to sign|pastor has to|md is travelling|several people need)\\b')] },
  power: { label: 'Power cuts and bad internet on the client\'s side', sev: 1, rx: [RX('\\b(nepa|took light|no power|data finished|network is bad|upload keeps failing|fuel finished|internet here is|light no dey|upload stuck)\\b')] },
  music: { label: 'Music copyright problems', sev: 1, rx: [RX('\\b(copyright|muted on|flagged the music|removed the video because|took down our reel|blocked the audio)\\b')] },
  access: { label: 'Lost passwords, page access, hacked accounts', sev: 1, rx: [RX("\\b(password|give you access|page admin left|access is with|was hacked|locked out|login details|hijacked)\\b")] },
  results: { label: 'Clients asking for proof of results', sev: 1, rx: [RX("\\b(know this is working|show us the results|what did we get|report of the growth|wants numbers|proof of return|kpis|show me data)\\b")] },
  language: { label: 'Requests for Yoruba, Igbo, Hausa or Pidgin versions', sev: 1, rx: [RX('\\b(yoruba|hausa|igbo|pidgin|broken english)\\b')] },
  trendreel: { label: 'Same-day trend videos', sev: 1, rx: [RX('\\b(trends?|viral|challenge|meme is hot|before the hype|this sound now)\\b')] },
};
const SERVICES = {
  video: { label: 'Video editing', rx: RX('\\b(edit (our |my )?(videos?|church|service)|video editor|edit a \\d+ minute)\\b') },
  reels: { label: 'Reels and shorts', rx: RX('\\b(reels?|shorts|tiktok and instagram)\\b') },
  design: { label: 'Graphic design (flyers, banners, menus)', rx: RX('\\b(design a flyer|graphics|design menus|banner for)\\b') },
  branding: { label: 'Logos and branding', rx: RX('\\b(new logo|rebrand|brand guidelines|brand identity)\\b') },
  motion: { label: 'Motion graphics and animation', rx: RX('\\b(logo animation|motion graphics|explainer video)\\b') },
  social: { label: 'Social media management', rx: RX('\\b(manage our (instagram|page)|social media management|handle posting)\\b') },
  website: { label: 'Websites', rx: RX('\\b(build websites|a website|redesign our website|website for our)\\b') },
  uiux: { label: 'UI/UX design', rx: RX('\\b(app screens|ui/ux|dashboard design)\\b') },
  ads: { label: 'Paid ads', rx: RX('\\b(run (facebook )?ads|google ads|paid ads)\\b') },
  analytics: { label: 'Analytics and insights', rx: RX('\\b(analy[sz]e our page|data analytics|monthly insights)\\b') },
  photo: { label: 'Photography', rx: RX('\\b(photography|photographer|shoot our products)\\b') },
  podcast: { label: 'Podcast production', rx: RX('\\b(podcasts?)\\b') },
  livestream: { label: 'Live streaming', rx: RX('\\b(live ?stream\\w*|live coverage)\\b') },
  seo: { label: 'SEO and Google Business', rx: RX('\\b(rank on google|seo|google maps|google business)\\b') },
  print: { label: 'Printing', rx: RX('\\b(print (the|our)|printing)\\b') },
  drone: { label: 'Drone shots', rx: RX('\\b(drone|aerial)\\b') },
  email: { label: 'Email marketing', rx: RX('\\b(newsletter|email marketing)\\b') },
  influencer: { label: 'Influencer marketing', rx: RX('\\b(influencers?)\\b') },
};
const OFFERED0 = ['video', 'reels', 'design', 'branding', 'motion', 'social', 'website', 'uiux', 'ads', 'analytics'];
const EDGES = {
  speed: { label: 'Speed (fast turnaround)', rx: RX("\\b(fast|faster|quick(ly)?|before the deadline|fastest|in no time|swift|turnaround|in (two|2|three|3) days)\\b"), from: { slow: 1 } },
  price: { label: 'Fair prices / value for money', rx: RX('\\b(prices are fair|affordable|value for money|worth every|cheaper than|charged double|reasonable price)\\b'), from: { price: 1 } },
  personal: { label: 'Personal attention (we listen and reply)', rx: RX("\\b(picking my calls|listen to us|like family|quick replies|attended to|never replied on time|you care)\\b"), from: { comms: 1 } },
  quality: { label: 'Quality of the work', rx: RX("\\b(top quality|came out beautiful|clean work|very professional|design is excellent|quality is better|this level)\\b"), from: { quality: 1, brandmix: 0.3 } },
  onestop: { label: 'One team for everything', rx: RX("\\b(handle everything|in one place|one team for everything|different vendors|three different people|juggling)\\b"), from: {} },
  transparency: { label: 'Transparency (portal, roadmap, reports)', rx: RX("\\b(roadmap|client portal|monthly report|track all my projects|showed us progress|no more guessing)\\b"), from: { comms: 0.4 } },
  creative: { label: 'Creative ideas', rx: RX("\\b((so|very|really|how|too|more) creative|creative (concept|idea|work|team)|fresh ideas|brilliant idea|just used templates|so original)\\b"), from: {} },
  results: { label: 'Real results (sales, followers, views)', rx: RX("\\b(sales went up|new customers|followers doubled|views are finally|brought sales|results like this)\\b"), from: { engagement: 0.6, ads: 0.6, results: 0.5 } },
  local: { label: 'We understand the local audience', rx: RX("\\b(understand our audience|pidgin captions hit|nigerian market|felt the message|our culture|our people better)\\b"), from: { language: 0.5 } },
  reliable: { label: 'Reliability (we deliver when we say)', rx: RX("\\b(deliver when you say|dependable|never missed|count on you|always disappointed us|more reliable)\\b"), from: { slow: 0.6 } },
};
const CMP = RX('\\b(than|unlike|used to take|could never|never showed|with (the |my )?(previous|former|old|last))\\b.{0,60}|\\b(another agency|former editor|freelancer|previous team|last agency|old designer|fiverr|agency in)\\b');
const CHURN = { budget: RX('\\b(budget was cut|money is tight|pause the retainer|business is slow|pause for now)\\b'), unhappy: RX("\\b(not satisfied|another team|not working for us|look for another)\\b"), cheaper: RX('\\b(someone cheaper|lower price|freelancer, it\'?s cheaper)\\b'), inhouse: RX('\\b(in-house|our own social media person)\\b'), done: RX("\\b(project is complete|all we needed|reach out for the next one)\\b"), closed: RX('\\b(closing the business|shutting down)\\b') };
const SIGNALS = {
  burnout: RX("\\b(so tired|till 2am|exhausted|workload is too much|can'?t keep up|haven'?t rested)\\b"),
  pay: RX("\\b(salary|raise|more money elsewhere|my pay|half my salary)\\b"),
  japa: RX('\\b(ielts|visa|relocat\\w*|abroad|japa|canada)\\b'),
  school: RX('\\b(masters|exams? coming|back to school|classes start)\\b'),
  business: RX('\\b(my own (studio|brand)|side business|my own|opening a small shop)\\b'),
  career: RX('\\b(something different|learning to code|product management|full-time content creator)\\b'),
  performance: RX("\\b(couldn'?t finish|missed the deadline|i'?m behind|late delivery|forgot about the)\\b"),
  conduct: RX("\\b(stupid|don'?t care what the client|won'?t redo|stop disturbing)\\b"),
  absent: RX("\\b(couldn'?t log in|was not around|didn'?t come online|phone was off)\\b"),
  warning: RX('\\b(warning)\\b'),
};
const SIG_REASON = { burnout: 'tired and overloaded', pay: 'unhappy with pay', japa: 'planning to move abroad', school: 'going back to school', business: 'starting their own business', career: 'wants a different career', performance: 'missing deadlines', conduct: 'rude about clients', absent: 'often not online', warning: 'has HR warnings' };
const REQ = RX("\\b(do you|can you|could you|we need|we want|looking for|how much|need someone|set up|help us|should we|interested|how do we|we opened)\\b");
const ROLE_FOR = { video: 'Video Editor', reels: 'Video Editor', design: 'Graphic Designer', branding: 'Graphic Designer', motion: 'Motion Designer', social: 'Social Media Manager', website: 'Web Developer', uiux: 'UI/UX Designer', ads: 'Ads Specialist', analytics: 'Data Analyst' };

// features it knows how to suggest, and its first guess of what each would fix (it corrects these guesses over time)
const FEATURES = {
  footage_checklist: { label: 'Brief and footage checklist with automatic reminders to the client', fix: { materials: 0.4, brief: 0.15 } },
  revision_rounds: { label: 'Show revision rounds in the roadmap (2 included, extra rounds priced)', fix: { revisions: 0.4 } },
  split_payment: { label: 'Split payments: deposit + balance, with automatic reminders', fix: { payment: 0.4, price: 0.1 } },
  brief_wizard: { label: 'Guided brief form with examples of styles', fix: { brief: 0.45, revisions: 0.1 } },
  rush_option: { label: 'Paid rush delivery option (same day / 24 h)', fix: { rush: 0.3, slow: 0.1 } },
  results_report: { label: 'Results report: views, followers, sales the work brought', fix: { results: 0.5, engagement: 0.15 } },
  brand_vault: { label: 'Brand kit vault for every client (logo, colours, fonts)', fix: { brandmix: 0.5 } },
  qc_checklist: { label: 'Quality checklist before anything goes to the client (audio, typos, captions)', fix: { quality: 0.4 } },
  status_updates: { label: 'Automatic progress updates to clients (portal + WhatsApp/email)', fix: { comms: 0.45, slow: 0.15 } },
  file_delivery: { label: 'Full-quality download links instead of WhatsApp files', fix: { files: 0.55 } },
  multi_approver: { label: 'Let the client invite their boss to approve in the portal', fix: { approval: 0.4 } },
  offline_upload: { label: 'Uploads that resume after a power cut / bad network', fix: { power: 0.4, materials: 0.05 } },
  music_library: { label: 'Licensed music library for client videos', fix: { music: 0.65 } },
  content_calendar: { label: 'Shared content calendar with posting reminders', fix: { posting: 0.45 } },
  ads_dashboard: { label: 'Ads results dashboard and a weekly ad check', fix: { ads: 0.4, results: 0.15 } },
  account_vault: { label: 'Safe page-access handover and account recovery help', fix: { access: 0.45 } },
  local_captions: { label: 'Yoruba, Igbo, Hausa and Pidgin captions as an option', fix: { language: 0.6 } },
  price_calculator: { label: 'Instant price estimate on the website', fix: { price: 0.25 } },
  trend_desk: { label: 'Same-day trend reel desk', fix: { trendreel: 0.45 } },
};

// ---------------- small helpers ----------------
const monthOf = (t) => new Date(t).toISOString().slice(0, 7);
const addMonth = (mk, n) => { const [y, m] = mk.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const monthEnd = (mk) => Date.parse(addMonth(mk, 1) + '-01T00:00:00Z');
const MONTH_NAME = (mk) => { const [y, m] = mk.split('-').map(Number); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1] + ' ' + y; };
const sig = (z) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
const r1 = (x) => Math.round(x * 10) / 10; const r2 = (x) => Math.round(x * 100) / 100; const pct = (x) => Math.round(x * 100);
const STOP = new Set('a an the and or but if to of in on at for with from by is are was were be been am i we you they he she it my our your their me us them this that these those do does did can could will would should shall may might must have has had not no yes so very just please pls thank thanks ok okay hi hello good morning evening afternoon o abeg sir ma what when where who why how which there here than then too also again more much some any all one two let get got make made want need like know see send sent go going come came take give us its it\'s i\'m don\'t can\'t won\'t we\'re you\'re what\'s'.split(' '));

// ---------------- state ----------------
function empty() {
  return { v: VERSION, month: null, cursor: 0, seenMsgs: 0, offered: OFFERED0.slice(), sev: {},
    cur: null, hist: [], clients: {}, workers: {}, ngram: {}, discovered: [],
    edges: { published: [], smooth: {}, streak: {}, margin: 0.12, alpha: 0.6, kW: 6, kC: 0.08 },
    features: {}, preds: [], judge: { churn: { n: 0, hit: 0, brier: 0 }, wexit: { n: 0, hit: 0, brier: 0 }, trend: { n: 0, hit: 0 }, impact: { n: 0, err: 0 }, edge: { n: 0, hit: 0 }, mom: 0.5, rev: 0.5, shrink: 1, notes: [] },
    wC: { b: -3.6, comp: 0.6, pay: 0.5, price: 0.5, praise: -0.5, silence: 1.2, drop: 0.6, talk: 2.5, tenure: -0.1, unres: 0.3 },
    wW: { b: -4.2, burnout: 0.7, pay: 0.6, japa: 1.2, school: 1.1, business: 0.9, career: 0.8, performance: 0.8, conduct: 1.0, absent: 0.8, warning: 1.3, complaints: 0.3, load: 0.2, tenure: 0 },
    reports: [] };
}
function newMonth(mk) { return { month: mk, msgs: 0, client: 0, team: 0, ai: 0, hr: 0, problems: {}, wants: {}, edgesP: {}, edgesC: {}, edgesI: {}, churnTalk: {}, signals: {}, newClients: [], joins: [], exits: [], ngram: {}, trendHits: {} }; }
const inc = (o, k, n) => { o[k] = (o[k] || 0) + (n === undefined ? 1 : n); };

function client(st, id) { return st.clients[id] || (st.clients[id] = { id, name: id, first: null, last: null, msgs: 0, m: {}, lost: null, talk: null }); }
function worker(st, id) { return st.workers[id] || (st.workers[id] = { id, name: id, role: '', joined: null, left: null, reason: '', detail: '', m: {}, clients: {} }); }
const cm = (o, mk) => o.m[mk] || (o.m[mk] = {});

// ---------------- reading one message ----------------
// msg: { t, ch: 'client'|'team'|'ai'|'hr', from: 'client'|'studio'|'worker'|'admin'|'hr', cid, wid, text }
function ingest(st, msg) {
  const mk = monthOf(msg.t); if (!st.cur) { st.cur = newMonth(mk); st.month = mk; }
  if (mk > st.cur.month) closeUntil(st, mk);
  const M = st.cur; M.msgs++; inc(M, msg.ch || 'client'); st.seenMsgs++;
  const t = String(msg.text || '').toLowerCase(); if (!t) return;
  if (msg.ch === 'client' && msg.from === 'client' && msg.cid) {
    const c = client(st, msg.cid); c.msgs++; c.last = msg.t; if (!c.first) c.first = msg.t; const x = cm(c, mk); inc(x, 'msgs');
    let hit = false; const got = [];
    for (const [k, P] of Object.entries(PROBLEMS)) if (P.rx.some((r) => r.test(t))) { inc(M.problems, k); inc(x, 'p:' + k); hit = true; got.push(k); for (const [d, E] of Object.entries(EDGES)) if (E.from[k]) inc(M.edgesC, d, E.from[k]); }
    const req = REQ.test(t);
    for (const [k, S] of Object.entries(SERVICES)) if (S.rx.test(t) && (req || !st.offered.includes(k))) { inc(M.wants, k); inc(x, 'w:' + k); hit = true; }
    const cmp = CMP.test(t);
    let liked = false;
    if (!got.length && !req) for (const [d, E] of Object.entries(EDGES)) if (E.rx.test(t)) { inc(M.edgesP, d); inc(x, 'e:' + d); if (cmp) { inc(M.edgesI, d); inc(x, 'praise'); } inc(x, 'praise'); hit = true; liked = true; }
    for (const [k, r] of Object.entries(CHURN)) if (r.test(t)) { inc(M.churnTalk, k); c.talk = { k, t: msg.t }; inc(x, 'talk'); }
    for (const d of st.discovered) if ((d.re || (d.re = new RegExp('\\b' + d.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'))).test(t)) { inc(M.trendHits, d.id); inc(x, 'w:' + d.id); }
    mine(st, M, t, msg.cid, req, String(msg.text || '').slice(0, 90), !hit);
    if (msg.wid) { const w = worker(st, msg.wid); const wx = cm(w, mk); if (got.some((k) => k === 'quality' || k === 'slow' || k === 'comms')) inc(wx, 'complaints'); if (liked) inc(wx, 'praised'); }
  } else if (msg.ch === 'client' && msg.cid && msg.wid) { const w = worker(st, msg.wid); w.clients[msg.cid] = mk; inc(cm(w, mk), 'replies'); }
  if ((msg.from === 'worker' || msg.from === 'hr') && msg.wid) {
    const w = worker(st, msg.wid); const wx = cm(w, mk); if (msg.from === 'worker') inc(wx, 'msgs');
    for (const [k, r] of Object.entries(SIGNALS)) if (r.test(t) && (k !== 'warning' || msg.from === 'hr')) { inc(wx, k); inc(M.signals, k); }
  }
}
// phrase mining: pairs of words that are not in its word lists
function mine(st, M, t, cid, req, raw, count) {
  const seen0 = st.seen || (st.seen = {}); const mk = M.month;
  const w = t.replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean); const seen = new Set();
  for (const a of w) { if (STOP.has(a) || a.length < 3 || /^\d/.test(a) || seen.has(a)) continue; seen.add(a); if (!seen0[a]) seen0[a] = mk; if (!count) continue; const g = M.ngram[a] || (M.ngram[a] = { n: 0, c: {}, r: 0, x: [] }); g.n++; if (Object.keys(g.c).length < 12) g.c[cid] = 1; if (req) g.r++; if (g.x.length < 3 && !g.x.includes(raw)) g.x.push(raw); }
  for (let i = 0; i < w.length - 1; i++) {
    const a = w[i]; const b = w[i + 1]; if (STOP.has(a) || STOP.has(b) || a.length < 2 || b.length < 3 || /^\d+$/.test(a + b)) continue;
    const k = a + ' ' + b; if (!seen0[k]) seen0[k] = mk; if (!count) continue; const g = M.ngram[k] || (M.ngram[k] = { n: 0, c: {}, r: 0, x: [] }); g.n++; if (Object.keys(g.c).length < 12) g.c[cid] = 1; if (req) g.r++; if (g.x.length < 3 && !g.x.includes(raw)) g.x.push(raw);
  }
}

// ---------------- events from the app (people joining and leaving, new clients, features built) ----------------
function event(st, e) {
  const mk = monthOf(e.t); if (!st.cur) { st.cur = newMonth(mk); st.month = mk; } if (mk > st.cur.month) closeUntil(st, mk);
  if (e.type === 'worker_join') { const w = worker(st, e.wid); w.name = e.name || w.name; w.role = e.role || w.role; w.joined = mk; st.cur.joins.push(e.wid); }
  if (e.type === 'worker_exit') { const w = worker(st, e.wid); w.left = mk; w.reason = e.reason || 'left'; w.detail = e.detail || ''; st.cur.exits.push({ wid: e.wid, reason: w.reason, detail: w.detail }); }
  if (e.type === 'client_join') { const c = client(st, e.cid); c.name = e.name || c.name; c.contact = e.contact || ''; c.industry = e.industry || ''; c.city = e.city || ''; c.joined = mk; st.cur.newClients.push(e.cid); }
  if (e.type === 'service_added' && e.svc && !st.offered.includes(e.svc)) st.offered.push(e.svc);
  if (e.type === 'feature_built') markBuilt(st, e.id, mk);
}
function markBuilt(st, id, mk) {
  const f = st.features[id] || (st.features[id] = { id, label: (FEATURES[id] || {}).label || id, status: 'proposed', first: mk });
  if (f.status === 'built') return; f.status = 'built'; f.builtAt = mk;
  const fix = fixOf(st, id); const before = {}; Object.keys(fix).forEach((p) => { before[p] = rateAvg(st, p, mk, 3); });
  f.before = before; f.control = controlAvg(st, Object.keys(fix), mk, 3); f.expect = {}; Object.entries(fix).forEach(([p, v]) => { f.expect[p] = r2(v * st.judge.shrink); });
  st.preds.push({ id: 'impact:' + id, type: 'impact', made: mk, due: addMonth(mk, 4), feature: id, expect: f.expect });
  if (id.startsWith('svc:')) { const s = id.slice(4); if (!st.offered.includes(s)) st.offered.push(s); }
  if (id.startsWith('new:')) { const d = st.discovered.find((x) => x.id === id.slice(4)); if (d) d.offered = mk; }
}
function fixOf(st, id) { if (FEATURES[id]) return FEATURES[id].fix; return {}; }

// ---------------- numbers over months ----------------
const H = (st, mk) => st.hist.find((h) => h.month === mk);
function rate(st, p, mk) { const h = H(st, mk); return h && h.active ? (h.problems[p] || 0) / h.active : null; }
function rateAvg(st, p, mk, n) { let s = 0, k = 0; for (let i = 1; i <= n; i++) { const r = rate(st, p, addMonth(mk, -i + 1)); if (r !== null) { s += r; k++; } } return k ? s / k : 0; }
function controlAvg(st, skip, mk, n) { const ps = Object.keys(PROBLEMS).filter((p) => !skip.includes(p)); return ps.reduce((a, p) => a + rateAvg(st, p, mk, n), 0) / ps.length; }

function closeUntil(st, mk) { while (st.cur && st.cur.month < mk) { closeMonth(st); st.cur = newMonth(addMonth(st.month, 1)); st.month = st.cur.month; } }

// ---------------- the end of a month: study, check old predictions, decide, report ----------------
function closeMonth(st) {
  const M = st.cur; const mk = M.month; const end = monthEnd(mk);
  // who is active
  const activeClients = Object.values(st.clients).filter((c) => c.last && end - c.last < 45 * DAY && !c.lost);
  // a client who went quiet for 45+ days (or said goodbye and went quiet for 20+) has left
  const lostNow = [];
  Object.values(st.clients).forEach((c) => {
    if (c.lost || !c.last) return; const quiet = end - c.last;
    if (quiet >= 45 * DAY || (c.talk && c.talk.t >= c.last - 7 * DAY && quiet >= 20 * DAY)) {
      c.lost = monthOf(c.last); c.lostWhy = c.talk && c.talk.t >= c.last - 30 * DAY ? c.talk.k : 'went quiet';
      // a short job that ended without complaints is a finished project, not a lost client
      if (c.lostWhy === 'went quiet') { const months = Object.keys(c.m).length; const lm = c.m[c.lost] || {}; const pm = c.m[addMonth(c.lost, -1)] || {}; const bad = ['p:quality', 'p:slow', 'p:comms', 'p:price', 'p:payment'].reduce((n, k) => n + (lm[k] || 0) + (pm[k] || 0), 0); if (months <= 4 && bad === 0) c.lostWhy = 'done'; }
      lostNow.push(c.id);
    }
  });
  const workersNow = Object.values(st.workers).filter((w) => w.joined && w.joined <= mk && !w.left);
  const h = { month: mk, msgs: M.msgs, active: activeClients.length, workers: workersNow.length, problems: M.problems, wants: M.wants, edgesP: M.edgesP, edgesC: M.edgesC, edgesI: M.edgesI, signals: M.signals, churnTalk: M.churnTalk, trendHits: M.trendHits, joins: M.joins.length, exits: M.exits, newClients: M.newClients.length, lost: lostNow };
  st.hist.push(h); if (st.hist.length > 40) st.hist.shift();

  const notes = [];
  // 1) check what it predicted before, and learn from it
  checkPredictions(st, mk, notes);
  // 2) new things customers ask for
  const found = discover(st, M, mk);
  // 3) severity: how strongly each problem goes with clients leaving (learnt from its own history)
  learnSeverity(st);
  // 4) competitive edges (and changes of mind)
  const edge = edges(st, mk, notes);
  // 5) features
  const feats = features(st, mk, found);
  // 6) risk lists, and the predictions it will check later
  const risk = predict(st, mk, activeClients, workersNow);
  // 7) the report
  const rep = report(st, mk, h, edge, feats, risk, found, notes, activeClients, workersNow);
  st.reports.push(rep); if (st.reports.length > 40) st.reports.shift();
  // tidy memory
  pruneNgrams(st, M);
  return rep;
}

function discover(st, M, mk) {
  // keep monthly counts for each phrase (last 8 months), when it was first heard, and a few example messages
  Object.entries(M.ngram).forEach(([k, g]) => { const e = st.ngram[k] || (st.ngram[k] = { h: {}, c: {}, r: 0, n: 0, first: mk, x: [] }); e.h[mk] = g.n; e.n += g.n; e.r += g.r; Object.keys(g.c).forEach((c) => { if (Object.keys(e.c).length < 30) e.c[c] = 1; }); (g.x || []).forEach((x) => { if ((e.x || (e.x = [])).length < 4 && !e.x.includes(x)) e.x.push(x); }); });
  const h = H(st, mk); const scale = Math.max(1, h.active / 10); const warm = (st.hist[3] || {}).month;
  if (!warm || st.hist.length < 5) return [];
  const cands = [];
  for (const [k, e] of Object.entries(st.ngram)) {
    if (st.discovered.some((d) => d.phrase === k || (d.also || []).includes(k) || (' ' + d.phrase + ' ').includes(' ' + k + ' '))) continue;
    // something customers never said in our first months, first heard in the last 14 months, now said by several clients, mostly as a request, and not fading
    const first = (st.seen || {})[k] || e.first; if (!(first > warm) || monthsBetween(first, mk) > 14 || !e.h[mk]) continue;
    let now = 0; for (let i = 0; i < 3; i++) now += e.h[addMonth(mk, -i)] || 0; let prev = 0; for (let i = 3; i < 6; i++) prev += e.h[addMonth(mk, -i)] || 0;
    const clients = Object.keys(e.c).length; const reqShare = e.r / Math.max(1, e.n);
    if (now >= Math.max(5, 1.2 * scale) && clients >= 4 && reqShare >= 0.3 && now >= prev) cands.push({ phrase: k, now, clients, reqShare, uni: !k.includes(' '), x: e.x || [] });
  }
  // words that come from the same messages are one new thing ("whatsapp channel", "channel", "create content")
  cands.sort((a, b) => b.now - a.now); const groups = [];
  for (const c of cands) { const g = groups.find((G) => G.some((y) => y.x.some((t) => c.x.includes(t)) || y.phrase.split(' ').some((w) => c.phrase.split(' ').includes(w)))); if (g) g.push(c); else groups.push([c]); }
  const out = [];
  for (const g of groups.slice()) {
    const reOf = (x) => x.re || (x.re = new RegExp('\\b' + x.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'));
    const d = st.discovered.find((x) => g.some((c) => c.x.some((t) => (x.examples || []).includes(t) || reOf(x).test(t.toLowerCase())) || (!c.uni && c.phrase.split(' ').includes(x.phrase))));
    if (!d) continue; groups.splice(groups.indexOf(g), 1);
    const two = g.find((c) => !c.uni && c.phrase.split(' ').includes(d.phrase));
    if (two && !d.phrase.includes(' ')) { d.also = [...(d.also || []), d.phrase]; d.phrase = two.phrase; d.label = two.phrase.replace(/\b\w/g, (c) => c.toUpperCase()); delete d.re; }
    else d.also = [...new Set([...(d.also || []), ...g.map((c) => c.phrase)])].slice(0, 6);
  }
  for (const g of groups.slice(0, 3)) {
    const max = g[0].now; const two = g.filter((c) => !c.uni && c.now >= 0.6 * max).sort((a, b) => b.now - a.now)[0];
    const best = two || g[0]; const ex = [...new Set(g.flatMap((c) => c.x))].slice(0, 3);
    const id = best.phrase.replace(/[^a-z0-9]+/g, '-'); const d = { id, phrase: best.phrase, label: best.phrase.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Ai|Ugc|Seo|Tv)\b/g, (w) => w.toUpperCase()), first: mk, kind: 'want', clients: best.clients, examples: ex, also: g.filter((c) => c !== best).map((c) => c.phrase).slice(0, 4) };
    st.discovered.push(d); out.push(d);
  }
  return out;
}

function learnSeverity(st) {
  // clients that mentioned a problem in their last 3 active months vs. all clients who left unhappy (not "done")
  const lost = Object.values(st.clients).filter((c) => c.lost && c.lostWhy !== 'done'); const all = Object.values(st.clients).filter((c) => c.msgs > 5);
  if (lost.length < 8) return;
  const base = lost.length / Math.max(1, all.length);
  Object.keys(PROBLEMS).forEach((p) => {
    const had = all.filter((c) => Object.keys(c.m).some((k) => c.m[k]['p:' + p]));
    if (had.length < 6) return; const r = had.filter((c) => c.lost && c.lostWhy !== 'done').length / had.length;
    st.sev[p] = r2(Math.max(0.5, Math.min(3, r / Math.max(0.01, base))));
  });
}

function edges(st, mk, notes) {
  const h = H(st, mk); const per = 100 / Math.max(5, h.active); const E = st.edges;
  const score = {};
  Object.keys(EDGES).forEach((d) => {
    const P = (h.edgesP[d] || 0) * per; const C = (h.edgesC[d] || 0) * per; const W = (h.edgesI[d] || 0) * per;
    score[d] = P + (E.kW || 6) * W - (E.kC === undefined ? 0.08 : E.kC) * C;
    const prev = E.smooth[d]; E.smooth[d] = prev === undefined ? score[d] : E.alpha * score[d] + (1 - E.alpha) * prev;
  });
  const ranked = Object.keys(EDGES).sort((a, b) => E.smooth[b] - E.smooth[a]);
  let pub = E.published.slice();
  if (!pub.length) pub = ranked.slice(0, 3);
  else {
    // change its mind only when a challenger is clearly ahead (margin), or ahead two months running
    for (const ch of ranked.slice(0, 3)) {
      if (pub.includes(ch)) continue;
      const weakest = pub.slice().sort((a, b) => E.smooth[a] - E.smooth[b])[0];
      const lead = E.smooth[ch] - E.smooth[weakest]; const rel = lead / Math.max(1, Math.abs(E.smooth[weakest]));
      E.streak[ch] = lead > 0 ? (E.streak[ch] || 0) + 1 : 0;
      if (rel > E.margin || E.streak[ch] >= 2) {
        pub = pub.map((x) => (x === weakest ? ch : x)); E.streak[ch] = 0;
        notes.push({ kind: 'edge', text: `I changed my mind: "${EDGES[ch].label}" is now one of our top edges, replacing "${EDGES[weakest].label}". ${why(st, ch, weakest, mk)}`, in: ch, out: weakest });
      }
    }
  }
  pub.sort((a, b) => E.smooth[b] - E.smooth[a]); E.published = pub;
  return { top: pub, ranked, score: Object.fromEntries(Object.entries(E.smooth).map(([k, v]) => [k, r1(v)])) };
}
function why(st, inn, out, mk) {
  const h = H(st, mk); const p = (d) => h.edgesP[d] || 0; const c = (d) => h.edgesC[d] || 0; const w = (d) => h.edgesI[d] || 0;
  const parts = [];
  if (w(inn)) parts.push(`clients compared us favourably with other providers on it ${w(inn)} time${w(inn) > 1 ? 's' : ''} this month`);
  if (p(inn)) parts.push(`${p(inn)} clients praised it`);
  if (c(out) > p(out)) parts.push(`complaints about ${EDGES[out].label.split(' (')[0].toLowerCase()} (${Math.round(c(out))}) now outnumber the praise (${p(out)})`);
  else parts.push(`praise for ${EDGES[out].label.split(' (')[0].toLowerCase()} has cooled`);
  return 'Why: ' + parts.join('; ') + '.';
}

function features(st, mk, found) {
  const h = H(st, mk); const per = 100 / Math.max(5, h.active);
  const pain = {}; Object.keys(PROBLEMS).forEach((p) => { pain[p] = rateAvg(st, p, mk, 3) * 100 * ((st.sev || {})[p] || 1); });
  const list = [];
  Object.entries(FEATURES).forEach(([id, F]) => {
    const f = st.features[id]; if (f && f.status === 'built') return; if (f && f.status === 'no' && f.noUntil && f.noUntil > mk) return;
    const k = (f && f.learnt) || st.judge.shrink; let v = 0; const parts = [];
    Object.entries(F.fix).forEach(([p, e]) => { v += pain[p] * e * k; if (pain[p] * e > 1) parts.push(PROBLEMS[p].label.toLowerCase()); });
    list.push({ id, label: F.label, value: r1(v), why: parts.length ? 'Would cut: ' + parts.join(', ') : '', kind: 'fix' });
  });
  // services customers ask for that we don't offer
  Object.entries(SERVICES).forEach(([s, S]) => {
    if (st.offered.includes(s)) return; const asks = [0, 1, 2].reduce((a, i) => { const hh = H(st, addMonth(mk, -i)); return a + ((hh && hh.wants[s]) || 0); }, 0);
    if (asks < 2) return; list.push({ id: 'svc:' + s, label: `Add a service: ${S.label}`, value: r1(asks * per * 1.6 / 3 * 3), why: `${asks} requests in the last 3 months that we had to turn down`, kind: 'service' });
  });
  // new things it discovered by itself
  st.discovered.filter((d) => !d.offered).forEach((d) => {
    const asks = [0, 1, 2].reduce((a, i) => { const hh = H(st, addMonth(mk, -i)); return a + ((hh && hh.trendHits[d.id]) || 0); }, 0);
    const rising = (h.trendHits[d.id] || 0) >= ((H(st, addMonth(mk, -1)) || { trendHits: {} }).trendHits[d.id] || 0);
    list.push({ id: 'new:' + d.id, label: `New: offer "${d.phrase}" (customers started asking in ${MONTH_NAME(d.first)})`, value: r1(asks * per * (rising ? 2.2 : 1.2)), why: `${asks} asks in 3 months${rising ? ', still rising' : ''}. Found by me in the chats, not in my starting word list.`, kind: 'new' });
  });
  list.sort((a, b) => b.value - a.value);
  const prev = (st.reports[st.reports.length - 1] || {}).features || [];
  const top = list.slice(0, 6); const prevIds = prev.map((x) => x.id);
  const added = top.filter((x) => !prevIds.includes(x.id)).map((x) => x.id); const dropped = prev.filter((x) => !top.some((y) => y.id === x.id) && !(st.features[x.id] && st.features[x.id].status === 'built')).map((x) => x.id);
  top.forEach((x) => { const f = st.features[x.id] || (st.features[x.id] = { id: x.id, label: x.label, status: 'proposed', first: mk }); if (f.status !== 'built') f.status = f.status === 'no' ? 'no' : 'proposed'; f.lastValue = x.value; });
  return { top, added, dropped, built: Object.values(st.features).filter((f) => f.status === 'built').map((f) => ({ id: f.id, label: f.label, builtAt: f.builtAt, expect: f.expect, measured: f.measured || null })) };
}

// ---------------- predictions and learning from them ----------------
function feat(st, c, mk) {
  const s = (k, n) => { let v = 0; for (let i = 0; i < n; i++) { const x = c.m[addMonth(mk, -i)]; if (x) v += x[k] || 0; } return v; };
  const sp = (pre, n) => { let v = 0; for (let i = 0; i < n; i++) { const x = c.m[addMonth(mk, -i)]; if (x) Object.keys(x).forEach((k) => { if (k.startsWith(pre)) v += x[k]; }); } return v; };
  const now = (c.m[mk] || {}).msgs || 0; const before = ((c.m[addMonth(mk, -1)] || {}).msgs || 0) + ((c.m[addMonth(mk, -2)] || {}).msgs || 0);
  const quiet = (monthEnd(mk) - (c.last || 0)) / (30 * DAY);
  const tenure = c.first ? Math.max(0, (monthEnd(mk) - c.first) / (30 * DAY)) : 0;
  return { comp: s('p:quality', 2) + s('p:slow', 2) + s('p:comms', 2), pay: s('p:payment', 2), price: s('p:price', 2), praise: Math.min(4, s('praise', 2)), silence: Math.min(2, quiet), drop: before > 0 ? Math.max(0, 1 - now / (before / 2)) : 0, talk: c.talk && monthEnd(mk) - c.talk.t < 60 * DAY ? 1 : 0, tenure: Math.log(1 + tenure), unres: Math.min(5, sp('p:', 2) / 2) };
}
function wfeat(st, w, mk) {
  const s = (k, n) => { let v = 0; for (let i = 0; i < n; i++) { const x = w.m[addMonth(mk, -i)]; if (x) v += x[k] || 0; } return v; };
  const o = {}; Object.keys(SIGNALS).forEach((k) => { o[k] = Math.min(3, s(k, 2)); }); o.complaints = Math.min(3, s('complaints', 2));
  o.load = Math.min(3, Object.values(w.clients).filter((m) => m >= addMonth(mk, -1)).length / 2); o.tenure = w.joined ? Math.min(3, monthsBetween(w.joined, mk) / 12) : 0; return o;
}
const monthsBetween = (a, b) => { const [y1, m1] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const dot = (w, x) => Object.keys(x).reduce((z, k) => z + (w[k] || 0) * x[k], w.b || 0);

function predict(st, mk, activeClients, workersNow) {
  const cr = activeClients.map((c) => { const x = feat(st, c, mk); const p = sig(dot(st.wC, x)); return { id: c.id, name: c.name, p, x }; }).sort((a, b) => b.p - a.p);
  cr.forEach((r) => st.preds.push({ type: 'churn', made: mk, due: addMonth(mk, 2), id: r.id, p: r.p, x: r.x }));
  const wr = workersNow.filter((w) => w.joined !== mk).map((w) => { const x = wfeat(st, w, mk); const p = sig(dot(st.wW, x)); return { id: w.id, name: w.name, role: w.role, p, x }; }).sort((a, b) => b.p - a.p);
  wr.forEach((r) => st.preds.push({ type: 'wexit', made: mk, due: addMonth(mk, 2), id: r.id, p: r.p, x: r.x }));
  // trend calls for the bigger problems: up or down next month
  const trendCalls = [];
  Object.keys(PROBLEMS).forEach((p) => {
    const r0 = rate(st, p, mk); if (r0 === null || (H(st, mk).problems[p] || 0) < 6) return;
    const r1v = rate(st, p, addMonth(mk, -1)); const avg = rateAvg(st, p, mk, 6);
    if (r1v === null) return; const mom = r0 > r1v ? 'up' : 'down'; const rev = r0 > avg ? 'down' : 'up';
    const call = st.judge.mom >= st.judge.rev ? mom : rev;
    st.preds.push({ type: 'trend', made: mk, due: addMonth(mk, 1), p, base: r0, call, mom, rev }); trendCalls.push({ p, call });
  });
  // edge calls: each top edge still in the top 3 in 3 months
  st.edges.published.forEach((d) => st.preds.push({ type: 'edge', made: mk, due: addMonth(mk, 3), d }));
  if (st.preds.length > 6000) st.preds.splice(0, st.preds.length - 6000);
  const why = (x, W) => Object.keys(x).filter((k) => k !== 'tenure' && (W[k] || 0) * x[k] > 0.6).sort((a, b) => W[b] * x[b] - W[a] * x[a]).slice(0, 2);
  return {
    // flag clients well above the usual risk (at least twice the average, and at least 15%)
    clients: cr.filter((r) => r.p >= Math.max(0.15, 2 * (cr.reduce((n, x) => n + x.p, 0) / Math.max(1, cr.length)))).slice(0, 8).map((r) => ({ id: r.id, name: r.name, p: pct(r.p), why: why(r.x, st.wC).map((k) => ({ comp: 'quality/speed/reply complaints', pay: 'payment trouble', price: 'says we are expensive', silence: 'gone quiet', drop: 'talking much less', talk: 'talked about stopping', unres: 'many open problems' })[k] || k) })),
    workers: wr.filter((r) => r.p >= 0.3).slice(0, 8).map((r) => ({ id: r.id, name: r.name, role: r.role, p: pct(r.p), why: why(r.x, st.wW).map((k) => SIG_REASON[k] || (k === 'complaints' ? 'client complaints on their work' : k === 'load' ? 'heavy workload' : k)) })),
    trendCalls,
  };
}

function checkPredictions(st, mk, notes) {
  const J = st.judge; const keep = []; const lr = 0.04; let learnedC = 0, learnedW = 0;
  const outcomes = { churn: [], wexit: [] };
  for (const pr of st.preds) {
    // a client only counts as gone after ~45 quiet days, so client predictions are marked 2 months after they come due
    if (pr.due > mk || (pr.type === 'churn' && addMonth(pr.due, 2) > mk)) { keep.push(pr); continue; }
    if (pr.type === 'churn') {
      const c = st.clients[pr.id]; const y = c && c.lost && c.lost >= pr.made && c.lost <= pr.due && c.lostWhy !== 'done' ? 1 : 0;
      if (c && c.lost && c.lostWhy === 'done') continue; // finishing a one-off project is not a warning sign
      J.churn.n++; J.churn.brier += (pr.p - y) ** 2; if ((pr.p >= 0.5) === !!y) J.churn.hit++; outcomes.churn.push([pr.p, y]);
      const g = y - sig(dot(st.wC, pr.x)); st.wC.b += lr * g; Object.keys(pr.x).forEach((k) => { st.wC[k] = (st.wC[k] || 0) + lr * g * pr.x[k] - lr * 0.01 * (st.wC[k] || 0); }); learnedC++;
    } else if (pr.type === 'wexit') {
      const w = st.workers[pr.id]; const y = w && w.left && w.left > pr.made && w.left <= pr.due ? 1 : 0;
      J.wexit.n++; J.wexit.brier += (pr.p - y) ** 2; if ((pr.p >= 0.5) === !!y) J.wexit.hit++; outcomes.wexit.push([pr.p, y]);
      const g = y - sig(dot(st.wW, pr.x)); st.wW.b += lr * g; Object.keys(pr.x).forEach((k) => { st.wW[k] = (st.wW[k] || 0) + lr * g * pr.x[k] - lr * 0.01 * (st.wW[k] || 0); }); learnedW++;
    } else if (pr.type === 'trend') {
      const r = rate(st, pr.p, pr.due); if (r === null) continue; const real = r > pr.base ? 'up' : 'down';
      J.trend.n++; if (pr.call === real) J.trend.hit++;
      J.mom = 0.9 * J.mom + 0.1 * (pr.mom === real ? 1 : 0); J.rev = 0.9 * J.rev + 0.1 * (pr.rev === real ? 1 : 0);
    } else if (pr.type === 'edge') {
      J.edge.n++; if (st.edges.published.includes(pr.d)) J.edge.hit++;
    } else if (pr.type === 'impact') {
      const f = st.features[pr.feature]; if (!f) continue; const ctrlNow = controlAvg(st, Object.keys(pr.expect), mk, 3); const ctrlK = f.control > 0 ? ctrlNow / f.control : 1;
      const measured = {}; let errSum = 0, ratioSum = 0, k = 0;
      Object.entries(pr.expect).forEach(([p, e]) => { const b = f.before[p]; if (!b) return; const a = rateAvg(st, p, mk, 3) / Math.max(0.2, ctrlK); const real = Math.max(-0.5, Math.min(0.95, 1 - a / b)); measured[p] = r2(real); errSum += Math.abs(real - e); if (e > 0.05) { ratioSum += Math.max(0, real) / e; k++; } });
      f.measured = measured; f.measuredAt = mk; J.impact.n++; J.impact.err += k ? errSum / Object.keys(measured).length : 0;
      if (k) { const ratio = ratioSum / k; f.learnt = r2(Math.max(0.2, Math.min(1.8, ratio))); J.shrink = r2(Math.max(0.4, Math.min(1.3, 0.75 * J.shrink + 0.25 * ratio)));
        const main = Object.keys(measured).sort((a, b) => (pr.expect[b] || 0) - (pr.expect[a] || 0))[0];
        if (main) notes.push({ kind: 'impact', text: `Checked "${f.label}": I expected it to cut ${PROBLEMS[main] ? PROBLEMS[main].label.toLowerCase() : main} by ${pct(pr.expect[main])}%; it really cut it by ${pct(measured[main])}%. ${ratio < 0.8 ? 'I was too hopeful, so I am making my estimates smaller.' : ratio > 1.2 ? 'It worked better than I thought, so I trust this kind of fix more now.' : 'My estimate was close.'}` }); }
    }
  }
  st.preds = keep;
  // how fast to change its mind about edges: if its edge calls keep failing it is too jumpy (more smoothing); if very sure, react faster
  if (J.edge.n >= 12) { const acc = J.edge.hit / J.edge.n; st.edges.alpha = acc < 0.6 ? Math.max(0.3, st.edges.alpha - 0.03) : Math.min(0.75, st.edges.alpha + 0.01); st.edges.margin = acc < 0.6 ? Math.min(0.35, st.edges.margin + 0.02) : Math.max(0.08, st.edges.margin - 0.005); }
  if (learnedC + learnedW) notes.push({ kind: 'learn', text: `Checked ${learnedC} client and ${learnedW} team predictions that came due, and adjusted how much I trust each warning sign.` });
  st.judge.lastAuc = { churn: auc(outcomes.churn), wexit: auc(outcomes.wexit) };
}
function auc(pairs) { const pos = pairs.filter((p) => p[1]).map((p) => p[0]); const neg = pairs.filter((p) => !p[1]).map((p) => p[0]); if (!pos.length || !neg.length) return null; let s = 0; for (const a of pos) for (const b of neg) s += a > b ? 1 : a === b ? 0.5 : 0; return r2(s / (pos.length * neg.length)); }

function pruneNgrams(st, M) {
  const ks = Object.keys(st.ngram);
  if (ks.length > 5000) { ks.sort((a, b) => st.ngram[a].n - st.ngram[b].n).slice(0, ks.length - 4000).forEach((k) => delete st.ngram[k]); }
  Object.values(st.ngram).forEach((e) => { const months = Object.keys(e.h).sort(); months.slice(0, Math.max(0, months.length - 8)).forEach((m) => delete e.h[m]); });
  if (st.seen) { const ks2 = Object.keys(st.seen); if (ks2.length > 40000) ks2.sort((a, b) => (st.seen[a] < st.seen[b] ? -1 : 1)).slice(0, ks2.length - 32000).forEach((k) => delete st.seen[k]); }
  M.ngram = {};
}

// ---------------- the monthly report ----------------
function report(st, mk, h, edge, feats, risk, found, notes, activeClients, workersNow) {
  const per = 100 / Math.max(5, h.active); const prevH = H(st, addMonth(mk, -1));
  const trend = (o, po, k) => { const a = (o[k] || 0); const b = po ? (po[k] || 0) : 0; return b ? Math.round(((a - b) / b) * 100) : null; };
  const problems = Object.keys(PROBLEMS).map((p) => ({ id: p, label: PROBLEMS[p].label, n: h.problems[p] || 0, per100: r1((h.problems[p] || 0) * per), change: trend(h.problems, prevH && prevH.problems, p), weight: r2((st.sev || {})[p] || 1) })).filter((x) => x.n).sort((a, b) => b.n * b.weight - a.n * a.weight);
  const wants = Object.keys(SERVICES).map((s) => ({ id: s, label: SERVICES[s].label, n: h.wants[s] || 0, offered: st.offered.includes(s), change: trend(h.wants, prevH && prevH.wants, s) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const newAsks = st.discovered.map((d) => ({ id: d.id, label: d.label, n: h.trendHits[d.id] || 0, since: d.first, offered: !!d.offered })).filter((x) => x.n || x.since === mk);
  const exitsAll = Object.values(st.workers).filter((w) => w.left);
  const reasons = {}; exitsAll.forEach((w) => inc(reasons, w.reason)); const details = {}; exitsAll.forEach((w) => inc(details, w.detail || w.reason));
  const tenure = exitsAll.length ? r1(exitsAll.reduce((a, w) => a + monthsBetween(w.joined || w.left, w.left), 0) / exitsAll.length) : 0;
  // people doing great: praise on their clients' work, few complaints, no warning signs
  const best = workersNow.map((w) => { const s = (k) => [0, 1, 2].reduce((a, i) => a + (((w.m[addMonth(mk, -i)] || {})[k]) || 0), 0); return { id: w.id, name: w.name, role: w.role, score: s('praised') * 2 + Math.min(3, s('replies') / 20) - s('complaints') * 2 - s('performance') * 2 - s('warning') * 3, praised: s('praised') }; })
    .filter((x) => x.praised >= 1).sort((a, b) => b.score - a.score).slice(0, 5);
  const roles = {}; workersNow.forEach((w) => inc(roles, w.role || 'Unknown'));
  const demandRole = {}; Object.entries(h.wants).forEach(([s, n]) => { if (ROLE_FOR[s]) inc(demandRole, ROLE_FOR[s], n); });
  const hire = Object.entries(demandRole).map(([r, n]) => ({ role: r, asks: n, have: roles[r] || 0, ratio: n / Math.max(1, roles[r] || 0) })).filter((x) => x.asks >= 3).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  const J = st.judge; const acc = (o) => (o.n ? pct(o.hit / o.n) : null);
  const lostClients = h.lost.map((id) => st.clients[id]).filter(Boolean); const lostWhy = {}; lostClients.forEach((c) => inc(lostWhy, c.lostWhy));
  const rep = {
    month: mk, title: `${MONTH_NAME(mk)} report`, at: new Date(monthEnd(mk)).toISOString(),
    numbers: { messages: h.msgs, activeClients: h.active, newClients: h.newClients, clientsLost: lostClients.length, lostWhy, workers: h.workers, joined: h.joins, left: h.exits.length },
    edges: edge.top.map((d, i) => ({ id: d, rank: i + 1, label: EDGES[d].label, score: edge.score[d] })), edgeScores: edge.score,
    changes: notes.filter((n) => n.kind === 'edge').map((n) => n.text),
    customersWant: wants.slice(0, 8), unmet: wants.filter((w) => !w.offered).slice(0, 5), newAsks, discoveredNow: found.map((d) => d.label),
    problems: problems.slice(0, 8),
    features: feats.top, featuresAdded: feats.added, featuresDropped: feats.dropped, built: feats.built,
    team: { active: h.workers, joined: h.joins, left: h.exits.map((e) => ({ name: (st.workers[e.wid] || {}).name, role: (st.workers[e.wid] || {}).role, reason: e.reason, detail: e.detail })), everWorked: Object.values(st.workers).filter((w) => w.joined).length, leftTotal: exitsAll.length, reasons, details, avgTenureOfLeavers: tenure, atRisk: risk.workers, best, roles, hire },
    clientsAtRisk: risk.clients,
    judgement: { churn: acc(J.churn), workers: acc(J.wexit), trends: acc(J.trend), edges: acc(J.edge), impactError: J.impact.n ? pct(J.impact.err / J.impact.n) : null, shrink: J.shrink, trendMethod: J.mom >= J.rev ? 'momentum' : 'reversal', auc: J.lastAuc || {}, notes: notes.filter((n) => n.kind !== 'edge').map((n) => n.text) },
  };
  rep.summary = summaryText(rep, prevH);
  return rep;
}
function summaryText(r, prevH) {
  const e = r.edges.map((x) => x.label.split(' (')[0].toLowerCase());
  const top = r.problems[0]; const want = r.customersWant[0]; const f = r.features[0];
  const s = [`${r.numbers.activeClients} active clients, ${r.numbers.workers} people on the team, ${r.numbers.messages.toLocaleString('en')} messages read.`];
  s.push(`Our competitive edge right now: ${e.slice(0, -1).join(', ')}${e.length > 1 ? ' and ' : ''}${e[e.length - 1]}.`);
  if (r.changes.length) s.push(r.changes[0]);
  if (want) s.push(`Customers asked most for ${want.label.toLowerCase()}${r.unmet.length ? `; we turned down requests for ${r.unmet.map((u) => u.label.toLowerCase()).slice(0, 2).join(' and ')}` : ''}.`);
  if (r.discoveredNow.length) s.push(`New this month: customers started asking for "${r.discoveredNow.join('", "')}".`);
  if (top) s.push(`Biggest problem: ${top.label.toLowerCase()} (${top.n} times).`);
  if (f) s.push(`Top idea to build: ${f.label}.`);
  if (r.team.left.length) s.push(`${r.team.left.length} ${r.team.left.length === 1 ? 'person' : 'people'} left the team, ${r.team.joined} joined.`);
  return s.join(' ');
}

// ---------------- a short summary for the team AI (so it can answer questions about the business) ----------------
function summary(st, opt) {
  const r = st.reports[st.reports.length - 1]; if (!r) return null;
  const first = st.reports[0]; const ws = Object.values(st.workers).filter((w) => w.joined);
  const edgeHistory = []; let last = '';
  st.reports.forEach((x) => { const k = x.edges.map((e) => e.id).join(','); if (k !== last) { edgeHistory.push({ month: x.month, edges: x.edges.map((e) => e.label) }); last = k; } });
  const out = { month: r.month, since: first.month, months: st.reports.length, report: r, edgeHistory, offered: st.offered.slice(), discovered: st.discovered.map((d) => ({ label: d.label, phrase: d.phrase, first: d.first, offered: d.offered || null })),
    totals: { messages: st.reports.reduce((a, x) => a + x.numbers.messages, 0), clientsEver: Object.values(st.clients).filter((c) => c.first).length, clientsLost: Object.values(st.clients).filter((c) => c.lost).length, workersEver: ws.length, workersLeft: ws.filter((w) => w.left).length, maxTeam: Math.max(...st.reports.map((x) => x.numbers.workers)), startTeam: first.numbers.workers },
    builtFeatures: Object.values(st.features).filter((f) => f.status === 'built').map((f) => ({ label: f.label, builtAt: f.builtAt, expect: f.expect, measured: f.measured || null })),
    judge: { churn: st.judge.churn, wexit: st.judge.wexit, trend: st.judge.trend, edge: st.judge.edge, shrink: st.judge.shrink, wC: st.wC, wW: st.wW } };
  if (opt && opt.people) out.people = ws.map((w) => ({ id: w.id, name: w.name, role: w.role, joined: w.joined, left: w.left || null, reason: w.reason || '', detail: w.detail || '', praised: Object.values(w.m).reduce((a, x) => a + (x.praised || 0), 0), complaints: Object.values(w.m).reduce((a, x) => a + (x.complaints || 0), 0), signals: Object.keys(SIGNALS).filter((k) => Object.values(w.m).some((x) => x[k])) }));
  return out;
}

// the business marks a suggested feature as built / not now
function decide(st, id, status, mk) {
  mk = mk || st.month; if (status === 'built') return markBuilt(st, id, mk);
  const f = st.features[id] || (st.features[id] = { id, label: (FEATURES[id] || {}).label || id, status: 'proposed', first: mk });
  if (status === 'no') { f.status = 'no'; f.noUntil = addMonth(mk, 6); } else f.status = 'proposed';
}

module.exports = { SIGNALS, VERSION, empty, ingest, event, closeUntil, closeMonth, summary, decide, monthOf, addMonth, MONTH_NAME, PROBLEMS, SERVICES, EDGES, FEATURES, SIG_REASON };
