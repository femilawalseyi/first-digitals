// ============================================================
// FD TEAM: the built-in AI for the workers app (free, no API key).
// Pure functions only (no storage), so every rule here can be tested.
//  - skills and fair effort: one 30 minute video is not one flyer
//  - brief check: work starts when the client has sent what is needed
//  - routing: which worker a client message is for (even when no one is named)
//  - scores: speed against the time each piece deserves, quality, replies, on time
//  - answers to workers: "what do I need to do now?"
// ============================================================
'use strict';
const insight = require('./portal-ai.js');

const H = 3600000; const DAY = 24 * H;
// productive hours in one working day (used to turn effort into days)
const DAY_HOURS = 6;

const SKILLS = [
  { id: 'video', name: 'Video Editing', role: 'Video Editor', types: ['video'], stdH: 6,
    words: /\b(videos?|edit(?:s|ed|ing)?|editor|cuts?|music|sound|audio|voice|subtitles?|captions? on the video|transitions?|footage|clips?|reels?|shorts?|tiktoks?|b-?roll|colou?r grad\w*|intro|outro|zoom|frames?|seconds?|timeline|render|export|aspect|volume|louder|quieter|mute|voiceover)\b/ },
  { id: 'design', name: 'Graphic Design', role: 'Graphic Designer', types: ['design'], stdH: 2.5,
    words: /\b(designs?|graphics?|flyers?|posters?|banners?|carousels?|slides?|thumbnails?|fonts?|typography|colou?rs?|layout|image|picture|photo|mock-?ups?|business cards?|cover|infographic|print|png|jpe?g|text on the (?:flyer|poster|design|image))\b/ },
  { id: 'brand', name: 'Branding', role: 'Brand Designer', types: [], stdH: 16,
    words: /\b(logos?|brand(?:ing)?|identity|brand ?kit|guidelines?|palette|wordmark|icon mark|style guide)\b/ },
  { id: 'motion', name: 'Motion Design', role: 'Motion Designer', types: [], stdH: 10,
    words: /\b(motion|animations?|animated|animate|2d|3d|kinetic|lower thirds?|logo reveal|explainer)\b/ },
  { id: 'social', name: 'Social Media Management', role: 'Social Media Manager', types: [], stdH: 3,
    words: /\b(social media|instagram|ig|tiktok page|facebook|linkedin page|twitter|x account|followers|engagement|schedule(?:d)?|posting|posted|post (?:it|this|today|tomorrow)|hashtags?|page|comments|dms?|story|stories|content calendar|caption for)\b/ },
  { id: 'web', name: 'Websites', role: 'Web Developer', types: [], stdH: 30,
    words: /\b(websites?|web ?site|site|landing page|web ?page|domain|hosting|homepage|home page|link (?:is )?broken|button|menu|checkout|wordpress|wix|shopify|seo|loading|load(?:s|ing)? slow)\b/ },
  { id: 'uiux', name: 'UI/UX Design', role: 'UI/UX Designer', types: [], stdH: 16,
    words: /\b(ui|ux|user interface|user experience|app design|wireframes?|prototype|figma|screens?|user flow|onboarding screen)\b/ },
  { id: 'ads', name: 'Ads Expertise', role: 'Ads Specialist', types: [], stdH: 6,
    words: /\b(ads?|adverts?|advertising|campaigns?|boost(?:ed)?|budget|cpc|cpm|ctr|leads|conversions?|targeting|retarget\w*|meta ads|google ads|spend|ad set)\b/ },
  { id: 'data', name: 'Data Analytics', role: 'Data Analyst', types: ['data'], stdH: 6,
    words: /\b((?<!my |mobile |no |of |buy |internet )data(?! (?:has |is )?(?:finished|exhausted|bundle|subscription|plan|allowance|money|ran out|run out|expired|done))|analytics|reports?|dashboards?|insights?|numbers|metrics?|kpis?|spreadsheet|excel|charts?|graphs?|statistics|stats)\b/ },
  { id: 'hr', name: 'HR & Supervision', role: 'HR', types: [], stdH: 0, words: /\b(hr|human resources)\b/ }
];
const SKILL = {}; SKILLS.forEach((s) => { SKILL[s.id] = s; });
const WORK_SKILLS = SKILLS.filter((s) => s.id !== 'hr');
const skillName = (id) => (SKILL[id] ? SKILL[id].name : 'General');
const roleName = (id) => (SKILL[id] ? SKILL[id].role : 'Team member');

// ---------- what skill a roadmap piece needs ----------
function skillOfItem(it, meta) {
  if (meta && meta.skill && SKILL[meta.skill]) return meta.skill;
  const t = String((it && it.title) || '').toLowerCase();
  if (/\b(logo|brand|identity|guideline)/.test(t)) return 'brand';
  if (/\b(motion|animat|explainer|lower third)/.test(t)) return 'motion';
  if (/\b(website|landing page|web ?page|site\b)/.test(t)) return 'web';
  if (/\b(ui|ux|wireframe|prototype|app screen)/.test(t)) return 'uiux';
  if (/\b(ad|ads|campaign|boost)\b/.test(t)) return 'ads';
  if (/\b(social|posting|content calendar|schedule)/.test(t)) return 'social';
  if (/\b(report|analytics|dashboard|data)\b/.test(t)) return 'data';
  const ty = (it && it.type) || 'other';
  const byType = SKILLS.find((s) => s.types.includes(ty));
  if (byType) return byType.id;
  if (/\b(video|reel|edit|short)/.test(t)) return 'video';
  if (/\b(design|flyer|poster|carousel|thumbnail|banner)/.test(t)) return 'design';
  return 'design';
}

// ---------- fair effort ("standard hours") ----------
// The same number of hours means the same amount of work in every department.
function minutesIn(t) {
  const m = String(t || '').match(/(\d+(?:\.\d+)?)\s*(?:-|\s)?\s*(min|mins|minute|minutes|hr|hour|hours|sec|secs|seconds?)\b/i);
  if (!m) return null;
  const n = parseFloat(m[1]); const u = m[2].toLowerCase();
  return u.startsWith('h') ? n * 60 : u.startsWith('s') ? n / 60 : n;
}
function effortOf(it, meta) {
  meta = meta || {};
  if (meta.stdH > 0) return Math.min(400, meta.stdH);
  const sk = skillOfItem(it, meta); const t = String((it && it.title) || '');
  if (sk === 'video') {
    const mins = meta.size > 0 ? meta.size : minutesIn(t);
    if (mins != null) return Math.round(Math.max(2, 1.5 + mins * 1.2) * 10) / 10; // 30 min edit ≈ 37.5 h, 1 min reel ≈ 2.7 h
    if (/\b(reel|short|tiktok|story)\b/i.test(t)) return 3;
    return SKILL.video.stdH;
  }
  if (sk === 'design') {
    const n = meta.size > 0 ? meta.size : ((t.match(/(\d+)\s*(slides?|pages?|frames?)/i) || [])[1] | 0);
    if (n > 1) return Math.round((1 + n * 0.8) * 10) / 10;
    if (/\b(carousel)\b/i.test(t)) return 5;
    return SKILL.design.stdH;
  }
  if (sk === 'motion') { const mins = meta.size > 0 ? meta.size : minutesIn(t); if (mins != null) return Math.round(Math.max(4, mins * 16) * 10) / 10; }
  return (SKILL[sk] && SKILL[sk].stdH) || 6;
}
// time allowed for a queue of pieces that start together (the 20th flyer is due later than the 1st)
function allowedHours(cumStdH) { return Math.max(1, Math.ceil(cumStdH / DAY_HOURS)) * 24; }

// ---------- brief: has the client sent what is needed? ----------
const LINKS = /(https?:\/\/|drive\.google|dropbox|wetransfer|we\.tl|icloud\.com|onedrive|mega\.nz)/i;
const STYLE = /\b(style|like this|reference|example|vibe|feel|similar to|inspired|tone|look like|mood ?board|aesthetic)\b/i;
// a strong complaint is urgent even with no date in it
const STRONG = /\b(?:unacceptable|very (?:disappointed|upset|angry|unhappy)|so (?:disappointed|annoyed)|fed up|(?:second|third|fourth) time|again and again|not happy at all|ridiculous|terrible|worst|i am (?:tired|done) (?:of|with)|losing patience)\b|!!/i;
// optional learned tone (team-learn.js); the rules decide first, learning only fills a "neutral"
let learned = null;
function setLearned(m) { learned = m && typeof m.predict === 'function' ? m : null; }
function moodOf(text, ruleMood) {
  if (ruleMood && ruleMood !== 'neutral') return ruleMood;
  const t = String(text || ''); if (!learned || t.split(/\s+/).length < 5) return ruleMood || 'neutral';
  try {
    const p = learned.predict('tone', t); if (!p) return ruleMood || 'neutral';
    if (p.sure) { if (p.label === 'upset' || p.label === 'happy') return p.label; return ruleMood || 'neutral'; } // the merged reader already decided it is sure
    if (p.label === 'upset' && p.p >= 0.85) return 'upset'; if (p.label === 'happy' && p.p >= 0.9) return 'happy';
  } catch (_) {}
  return ruleMood || 'neutral';
}
// "before Friday" / "by Thursday" when that day is today or tomorrow (Lagos time)
function soonDeadline(text, atIso) {
  const m = String(text || '').match(/\b(?:before|by|on or before|latest|not later than)\s+(?:this\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i); if (!m) return false;
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const t = (Date.parse(atIso || '') || Date.now()) + 60 * 60000; const d = new Date(t).getUTCDay();
  const want = days.indexOf(m[1].toLowerCase()); return want === d || want === (d + 1) % 7;
}
const URGENT = /\b(asap|urgent(?:ly)?|right away|right now|immediately|(?:by|before|for) (?:tomorrow|tonight|today|this evening|end of (?:the )?day|eod|close of business)|today please|need it today)\b/i;
const BRIEF = {
  video: [
    { key: 'footage', label: 'the footage or raw clips', need: true, files: ['video', 'zip'], re: /\b(footage|raw (?:video|clips?|files?)|clips?|recordings?|recorded|uploaded (?:the )?(?:video|files?)|sent (?:you )?the (?:video|videos|files?|clips?))\b/i, link: true },
    { key: 'format', label: 'where it will be posted or how long it should be', need: true, re: /\b(reels?|tiktok|shorts?|youtube|instagram|linkedin|9:16|16:9|1:1|vertical|landscape|portrait|square|\d+\s*(?:-\s*)?(?:sec|secs|seconds?|min|mins|minutes?)\b|length|long|duration)/i },
    { key: 'style', label: 'the style or a reference video', need: false, re: STYLE },
    { key: 'extras', label: 'music, captions or branding notes', need: false, re: /\b(music|song|soundtrack|captions?|subtitles?|logo|brand colou?rs?|font|cta|call to action)\b/i }
  ],
  design: [
    { key: 'what', label: 'what the design is for and its size', need: true, re: /\b(flyers?|posters?|banners?|carousels?|posts?|story|stories|thumbnails?|cards?|covers?|size|dimensions?|\d{3,4}\s*[x×]\s*\d{3,4}|a[3-5]\b|instagram|facebook|linkedin|print|billboard|roll ?up)\b/i },
    { key: 'content', label: 'the text and details to put on it', need: true, re: /\b(text|copy|headline|wording|quote|dates?|venue|price|phone(?: number)?|address|it should say|should read|write|tagline|slogan|(?:the )?details (?:are|is)|title (?:is|should|reads)|event (?:name|date|is|on|at|title)|offer|discount|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}(?:st|nd|rd|th)\s+\w+)\b|["\u201c][^"\u201d]{4,}["\u201d]|(?:^|\s)'[^']{4,}'/i },
    { key: 'brand', label: 'the logo or brand colours', need: false, files: ['image', 'pdf', 'design', 'zip'], re: /\b(logo|brand|colou?rs?|palette|fonts?|hex|#[0-9a-f]{6})\b/i },
    { key: 'style', label: 'a style or reference', need: false, re: STYLE }
  ],
  brand: [
    { key: 'business', label: 'the business name and what it does', need: true, re: /\b((?:business|company|brand) (?:name|is|called)|we (?:are|do|sell|help|offer)|i (?:sell|run|own|help|offer)|my (?:business|company|brand) (?:is|does|sells|helps))\b/i },
    { key: 'audience', label: 'who the customers are', need: false, re: /\b(audience|customers?|target|clients are|for (?:women|men|kids|coaches|students|families|businesses))\b/i },
    { key: 'style', label: 'the look they like (colours, style, references)', need: true, re: /\b(style|colou?rs?|modern|minimal\w*|classic|bold|luxur\w*|playful|fun|elegant|reference|like this|inspired|vibe|feel)\b/i }
  ],
  motion: [
    { key: 'script', label: 'the script, voice-over or storyboard', need: true, files: ['doc', 'pdf', 'audio'], re: /\b(script|voice ?-?over|vo|storyboard|text on screen|copy|narration)\b/i },
    { key: 'length', label: 'how long it should be', need: true, re: /\b\d+\s*(?:-\s*)?(?:sec|secs|seconds?|min|mins|minutes?)\b/i },
    { key: 'style', label: 'a style or reference', need: false, re: STYLE }
  ],
  social: [
    { key: 'accounts', label: 'which accounts (and access)', need: true, re: /(@\w{2,}|\b(instagram|tiktok|facebook|linkedin|twitter|x\.com|handle|page|account|login|password|access)\b)/i },
    { key: 'topics', label: 'what to post about', need: true, re: /\b(topics?|content|pillars?|themes?|plan|calendar|ideas|post about|niche|products?|services?)\b/i },
    { key: 'frequency', label: 'how often to post', need: false, re: /\b(daily|weekly|every day|times a week|per week|per day|schedule|frequency|\d+\s*posts?)\b/i }
  ],
  web: [
    { key: 'pages', label: 'the pages and content', need: true, re: /\b(pages?|home|about|contact|services|shop|store|sections?|menu|content|blog|portfolio)\b/i },
    { key: 'domain', label: 'the domain or hosting details', need: true, re: /(\b(domain|hosting|url|cpanel|wordpress|wix|shopify|namecheap|godaddy|whogohost)\b|\.(com|ng|co|org|net)\b)/i },
    { key: 'style', label: 'sites they like', need: false, re: new RegExp(STYLE.source + '|https?:\\/\\/', 'i') }
  ],
  uiux: [
    { key: 'features', label: 'the screens or features needed', need: true, re: /\b(features?|screens?|flows?|pages?|login|sign ?up|dashboard|checkout|profile|users? (?:should|can|will)|booking|cart)\b/i },
    { key: 'users', label: 'who will use it', need: true, re: /\b(users?|audience|customers?|personas?|people who|students|patients|drivers|buyers|sellers)\b/i },
    { key: 'style', label: 'apps they like', need: false, re: STYLE }
  ],
  ads: [
    { key: 'budget', label: 'the budget', need: true, re: /(₦|\$|£|€|\b(budget|naira|ngn|usd|spend|\d+\s?k\b|\d{2,3},\d{3}))/i },
    { key: 'goal', label: 'the goal (sales, leads, followers…)', need: true, re: /\b(goal|leads?|sales|traffic|followers|awareness|sign ?-?ups?|messages|calls|conversions?|bookings?|downloads?|orders?)\b/i },
    { key: 'audience', label: 'who and where to target', need: true, re: /\b(audience|target|location|ages?|lagos|abuja|nigeria|ghana|kenya|uk|usa|city|country|interests?|women|men|nationwide)\b/i },
    { key: 'creative', label: 'the ad pictures or videos', need: false, files: ['image', 'video'], re: /\b(creatives?|ad (?:image|video|design)s?|pictures?|banner)\b/i }
  ],
  data: [
    { key: 'source', label: 'the data (file or access)', need: true, files: ['sheet', 'zip', 'pdf'], re: /\b(data|csv|excel|sheets?|spreadsheet|export|google analytics|access|database|records|numbers)\b/i },
    { key: 'questions', label: 'what they want to find out', need: true, re: /\b(want to (?:know|see|find|understand)|questions?|kpis?|metrics?|track|measure|insights?|report on|why|how many|which|compare|trend)\b/i },
    { key: 'period', label: 'the period to look at', need: false, re: /\b(months?|weeks?|years?|quarter|q[1-4]|20\d\d|since|last \d+|this year|last year|january|february|march|april|may|june|july|august|september|october|november|december)\b/i }
  ]
};
// messages: the client's own messages (newest last); requestText: what they wrote in the request form
function briefCheck(skill, messages, requestText, manual) {
  const rules = BRIEF[skill] || [];
  const have = {}; const evidence = {}; let readyAt = null;
  const need = rules.filter((r) => r.need);
  const scan = (text, file, at, src) => {
    rules.forEach((r) => {
      if (have[r.key]) return;
      const hitFile = file && r.files && r.files.includes(file.kind);
      const hitLink = r.link && LINKS.test(text || '');
      const hitText = text && r.re.test(text);
      if (hitFile || hitLink || hitText) { have[r.key] = at || 'form'; evidence[r.key] = { src, at: at || null, text: String(text || (file && file.name) || '').slice(0, 140) }; }
    });
    if (!readyAt && need.every((r) => have[r.key])) readyAt = at || 'form';
  };
  if (requestText) scan(requestText, null, null, 'request form');
  (messages || []).forEach((m) => scan(m.text || '', m.file || null, m.at, m.file ? 'file' : 'message'));
  const missing = need.filter((r) => !have[r.key]).map((r) => r.label);
  const nice = rules.filter((r) => !r.need && !have[r.key]).map((r) => r.label);
  let ready = !missing.length;
  let at = readyAt === 'form' ? null : readyAt;
  if (manual && manual.at) { ready = true; at = at && at < manual.at ? at : manual.at; }
  if (!rules.length) { ready = true; }
  return { skill, ready, readyAt: at, missing: manual && manual.at ? [] : missing, nice, have: Object.keys(have), evidence, manual: !!(manual && manual.at), total: rules.length };
}
function askForBrief(skill, missing, clientFirst) {
  if (!missing || !missing.length) return '';
  const list = missing.length === 1 ? missing[0] : missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1];
  return `Hi ${clientFirst || 'there'}, to start your ${skillName(skill).toLowerCase()} we just need ${list}. Once we have ${missing.length === 1 ? 'it' : 'these'}, we will get going right away.`;
}

// ---------- routing a client message ----------
const GENERAL_ONLY = /^(hi|hello|hey|good (morning|afternoon|evening)|thanks?( you)?( so much)?|ok(ay)?|alright|noted|great|cool|perfect|👍)[\s.!]*$/i;
function splitClauses(text) {
  const t = String(text || '').replace(/\r/g, '').trim(); if (!t) return [];
  let parts = t.split(/(?<=[.!?])\s+|\n+|;\s*/).map((x) => x.trim()).filter(Boolean);
  // "fix the music on video 3 and make the logo bigger on the flyer": two jobs in one sentence
  const out = [];
  parts.forEach((p) => {
    const raw = p.split(/,?\s+(and also|and then|also|plus|and|but)\s+(?=(?:please\s+)?(?:the|make|change|fix|add|remove|can|could|i|we|send|put|use|update|reduce|increase|on|for|my|our|when|what|how|is|are|will)\b)/i);
    // a piece that names no service ("...but the date is wrong") stays with the piece before it
    const bits = [raw[0]];
    for (let i = 1; i < raw.length; i += 2) { const conn = raw[i]; const b = raw[i + 1] || ''; if (skillHits(b).length && skillHits(bits[bits.length - 1]).length) bits.push(b); else bits[bits.length - 1] += ' ' + conn + ' ' + b; }
    if (bits.length > 1 && bits.filter((b) => skillHits(b).length).length > 1) bits.forEach((b) => out.push(b.trim())); else out.push(p);
  });
  return out.filter((x) => x.replace(/[^a-z0-9]/gi, '').length > 1);
}
function skillHits(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  const out = [];
  WORK_SKILLS.forEach((s) => { const m = t.match(new RegExp(s.words.source, 'gi')); if (m) out.push({ skill: s.id, w: m.length }); });
  // "caption" alone leans to social media; "video" in the same clause pulls it back to the editor
  return out.sort((a, b) => b.w - a.w);
}
function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
// items named in the text ("video 3", "the flyer", "Design 12", or the item's own title)
function itemsIn(text, items) {
  const t = ' ' + norm(text) + ' ';
  const found = [];
  (items || []).forEach((it) => {
    const title = norm(it.title); if (!title) return;
    if (title.length >= 4 && t.includes(' ' + title + ' ')) { found.push(it); return; }
    const m = title.match(/^(video|design|reel|flyer|poster|post|carousel|thumbnail|banner|logo|report)\s*(\d+)$/);
    if (m) {
      const re = new RegExp(`\\b(${m[1]}|${m[1]}s)\\s*(?:no\\.?|number|#)?\\s*${m[2]}\\b|\\b(?:${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][m[2] - 1] || 'zzz'})\\s+${m[1]}\\b`);
      if (re.test(t)) found.push(it);
    }
  });
  // "the flyer", "the logo": the one piece with that word in its name
  if (!found.length) {
    ['flyer', 'poster', 'logo', 'thumbnail', 'carousel', 'banner', 'report', 'website', 'landing page', 'reel', 'brochure', 'menu', 'invitation', 'business card', 'cover', 'intro', 'promo', 'trailer', 'testimonial', 'podcast', 'dashboard'].forEach((n) => {
      if (found.length || !new RegExp(`\\b${n}s?\\b`).test(t)) return;
      const l = (items || []).filter((it) => new RegExp(`\\b${n}s?\\b`).test(norm(it.title)));
      if (l.length === 1) found.push(l[0]);
    });
  }
  return found;
}
// ctx: { projects:[{id,title,items:[{id,title,type,status,link}]}], meta(itemId), assignees(projectId, skill, itemId) -> [workerIds],
//        workers: { id: { name, skills, away, coverId } }, recent: studio messages before this one (newest last) }
function routeMessage(msg, ctx) {
  const text = String((msg && msg.text) || '');
  const projects = ctx.projects || [];
  const allItems = []; projects.forEach((p) => (p.items || []).forEach((it) => allItems.push({ ...it, projectId: p.id, projectTitle: p.title })));
  const meta = ctx.meta || (() => ({}));
  const refItem = msg && msg.ref && msg.ref.itemId ? allItems.find((i) => i.id === msg.ref.itemId) : null;
  const refProject = msg && msg.ref && msg.ref.projectId ? projects.find((p) => p.id === msg.ref.projectId) : null;
  // who the client is answering: the last studio message in the last 3 days
  const recent = (ctx.recent || []).filter((m) => m.from === 'admin' && Date.parse(msg.at || 0) - Date.parse(m.at || 0) < 3 * DAY);
  const last = recent[recent.length - 1] || null;
  const lastBy = last && last.by && ctx.workers[last.by] ? last.by : null;
  const lastSkill = last && last.bySkill ? last.bySkill : null;
  const clauses = splitClauses(text);
  const voice = !text.trim() && msg && msg.voiceUrl;
  const file = msg && msg.file;
  const jobs = [];
  const whole = skillHits(text);
  (clauses.length ? clauses : ['']).forEach((cl) => {
    let skill = null; let items = itemsIn(cl, allItems); let why = '';
    if (items.length) { skill = skillOfItem(items[0], meta(items[0].id)); why = `names ${items.map((i) => i.title).join(', ')}`; }
    if (!skill) { const h = skillHits(cl); if (h.length) { skill = h[0].skill; why = `talks about ${skillName(skill).toLowerCase()}`; } }
    if (!skill && refItem) { skill = skillOfItem(refItem, meta(refItem.id)); items = [refItem]; why = `replied on ${refItem.title}`; }
    // a client who does not name anything is answering whoever spoke last
    let toLast = false;
    if (!skill && lastBy) { toLast = true; skill = lastSkill; why = `answers ${ctx.workers[lastBy].name}'s last message`; }
    if (!skill && whole.length) { skill = whole[0].skill; why = `the message is about ${skillName(skill).toLowerCase()}`; }
    if (!skill && file) {
      const k = file.kind; skill = k === 'video' ? 'video' : k === 'sheet' ? 'data' : (k === 'image' || k === 'design') ? 'design' : null;
      if (skill) why = `sent a ${k === 'sheet' ? 'spreadsheet' : k} file`;
    }
    jobs.push({ text: cl, skill, items, why, toLast });
  });
  // merge clauses that go to the same place
  const bySkill = new Map();
  jobs.forEach((j) => {
    const k = j.skill || 'general';
    if (!bySkill.has(k)) bySkill.set(k, { skill: j.skill, texts: [], items: [], why: [], toLast: false });
    const g = bySkill.get(k); if (j.text) g.texts.push(j.text); j.items.forEach((i) => { if (!g.items.some((x) => x.id === i.id)) g.items.push(i); });
    if (j.why && !g.why.includes(j.why)) g.why.push(j.why); g.toLast = g.toLast || j.toLast;
  });
  // a general "thanks" next to real jobs does not need its own delivery
  if (bySkill.size > 1 && bySkill.has('general') && bySkill.get('general').texts.every((t) => GENERAL_ONLY.test(t) || t.length < 12)) bySkill.delete('general');
  const a = insight.analyzeMessage(msg || {});
  const deliveries = [];
  const unassigned = [];
  bySkill.forEach((g) => {
    let targets = [];
    const pickProject = () => {
      if (g.items.length) return projects.find((p) => p.id === g.items[0].projectId);
      if (refProject) return refProject;
      return projects.find((p) => (p.items || []).some((i) => skillOfItem(i, meta(i.id)) === g.skill)) || projects[projects.length - 1] || null;
    };
    const proj = pickProject();
    if (g.skill) {
      if (g.items.length) g.items.forEach((it) => (ctx.assignees(it.projectId, g.skill, it.id) || []).forEach((w) => targets.push(w)));
      else if (proj) (ctx.assignees(proj.id, g.skill, null) || []).forEach((w) => targets.push(w));
      // the person who spoke last, if they do this kind of work for this client, is the one being answered
      if (lastBy && targets.includes(lastBy) && (g.toLast || !g.items.length)) targets = [lastBy];
      else if (g.toLast && lastBy) targets = [lastBy];
    } else {
      // nothing points anywhere: everyone working for this client sees it
      if (lastBy) targets = [lastBy];
      else projects.forEach((p) => (ctx.assignees(p.id, null, null) || []).forEach((w) => targets.push(w)));
    }
    targets = [...new Set(targets)];
    // someone away: the cover gets it
    const coverOf = (w) => { const x = ctx.workers[w]; if (!x || !x.away) return w; const cv = (x.cover && (x.cover[g.skill] || Object.values(x.cover)[0])) || x.coverId; return cv || null; };
    targets = [...new Set(targets.map(coverOf).filter((w) => w && ctx.workers[w] && !ctx.workers[w].gone && !ctx.workers[w].away))];
    const part = g.texts.join(' ');
    const pa = part ? insight.analyzeMessage({ text: part }) : a;
    const need = neededLine(g.skill, g.texts, g.items, pa, voice, file);
    const d = { skill: g.skill, skillName: g.skill ? skillName(g.skill) : 'General', projectId: proj ? proj.id : null, projectTitle: proj ? proj.title : '',
      items: g.items.map((i) => ({ id: i.id, title: i.title, projectId: i.projectId, link: i.link || '', status: i.status })), part: part || (voice ? 'Voice note' : file ? `File: ${file.name}` : ''),
      need, why: g.why.join('; ') || (g.skill ? '' : 'general message'), targets, mood: moodOf(part, pa.mood), urgent: !!(a.urgent || URGENT.test(String((msg && msg.text) || '')) || STRONG.test(part) || soonDeadline(part, msg && msg.at)), deadline: pa.deadline || '', tags: pa.tags || [] };
    if (!targets.length) unassigned.push(d);
    deliveries.push(d);
  });
  const fullText = String((msg && msg.text) || '');
  return { deliveries, unassigned, mood: moodOf(fullText, a.mood), urgent: !!(a.urgent || URGENT.test(fullText) || STRONG.test(fullText) || soonDeadline(fullText, msg && msg.at)), summary: a.rephrase };
}
function capFirst(x) { x = String(x || '').trim(); return x ? x[0].toUpperCase() + x.slice(1) : x; }
function theirWords(cl) {
  return String(cl).trim().replace(/\bI'm\b/g, 'they are').replace(/\bI need\b/g, 'they need').replace(/\bI want\b/g, 'they want').replace(/\bI\b/g, 'they').replace(/\b(my|our)\b/gi, 'their').replace(/\bme\b/gi, 'them').replace(/\bwe\b/gi, 'they').replace(/\bus\b/gi, 'them');
}
// ---------- reading whole sentences ----------
// Client messages are long and chatty. Greetings and small talk are dropped, "X but Y" is read for the Y,
// real questions ("when are you starting the logo?") are told apart from complaints and from polite requests ("maybe slow it down?").
const TASKY = /\b(video|reel|design|flyer|poster|logo|post|page|site|edit|caption|music|colou?r|font|text|please|pls|fix|change|can you|could you|need|want|wrong|send|when|how|why|what|where|which|approve|love|like|hate|thank|thanks)\b/i;
const GREET = /^(?:good (?:morning|afternoon|evening|day)|morning|hi|hello|hey|hiya|dear|greetings|happy (?:new week|sunday|monday|friday|weekend|new month))\b/i;
const WELLWISH = /\b(?:hope|trust)\s+(?:you|u|everyone|all|y'all|your team)\b|\bhow (?:are|r) (?:you|u|things)\b|\bhow was your (?:weekend|day|week)\b|\bwell done on the week\b/i;
function sentencesOf(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Za-z0-9"'])/).map((x) => x.trim()).filter(Boolean);
}
function stripPleasantries(text) {
  const out = [];
  sentencesOf(text).forEach((sen) => {
    let x = sen;
    // "Good morning guys, hope you had a nice weekend." with nothing else: drop it
    if ((GREET.test(x) || WELLWISH.test(x)) && !TASKY.test(x.replace(GREET, '').replace(/\b(?:weekend|week|day)\b/gi, ''))) return;
    // "Hi team, please fix ..." -> "please fix ..."
    x = x.replace(/^(?:good (?:morning|afternoon|evening|day)|morning|hi|hello|hey|hiya|dear)(?:\s+(?:guys|all|team|everyone|there|both|sir|ma|madam|boss|bro|sis|[A-Z][a-z]+))?\s*[,!.:-]\s*/i, '');
    x = x.replace(/^(?:so|also|and|ok(?:ay)?|well|anyway|alright|one more thing|another thing|lastly|finally|oh)\s*[,:-]?\s+/i, '');
    x = x.replace(/^(?:one more thing|another thing)\s*[,:-]\s*/i, '');
    if (x) out.push(x.charAt(0).toUpperCase() + x.slice(1));
  });
  return out.join(' ');
}
const UPSET = /\b(unprofessional|disappoint\w*|frustrat\w*|tired of|fed up|terrible|horrible|awful|worst|not happy|unhappy|annoy\w*|angry|ridiculous|waste of|refund|nobody|no one (?:has )?(?:replied|responded|said|answered)|still waiting|been \d+ days|this is (?:not|unacceptable)|unacceptable|very bad|so bad|poor (?:work|job|service))\b/i;
const PROBLEM = /\b(wrong|incorrect|typo|misspel\w*|mistake|error|broken|cut(?:s|ting)? off|not working|doesn'?t work|missing|blurry|pixelated|too (?:fast|slow|loud|quiet|long|short|small|big|dark|bright)|off[- ]brand|out of sync|should be|instead of|not \d+)\b/i;
const SOFTMID = /\b(?:maybe|perhaps|kindly)\s+(?:you could\s+|we could\s+|just\s+|try to\s+)?(?:slow|speed|make|add|change|cut|use|try|remove|put|reduce|increase|move|swap|tone|brighten|darken|shorten|lengthen|fix)\b|\b(?:didn'?t|don'?t|do not|did not)\s+(?:like|love)\b/i;
const ASKQ = /^(?:when|what|where|how|why|who|which|is|are|will|would it|do|does|did|have|has|any update|any news)\b/i;
const SOFTREQ = /^(?:maybe|perhaps|can (?:you|u)|could (?:you|u)|would (?:you|u)|will (?:you|u)|pls|please|kindly|is it possible to|any chance (?:you|u) (?:can|could))\b/i;
function phraseOf(cl) {
  const st = stripPleasantries(cl); if (!st) return { kind: 'chat', text: '' }; cl = st;
  const r = insight.analyzeMessage({ text: cl });
  let x = String(r.rephrase || '').trim().replace(/^Needs it [^.]*\.\s*/i, '').replace(/^Says:?\s*/i, '').replace(/\s*Says thank you\.$/i, '').trim();
  let m;
  const plain = (t) => capFirst(String(t).replace(/^(?:Asks you to|Asks:?)\s*/i, ''));
  if (UPSET.test(cl)) return { kind: 'concern', text: plain(x) };
  if (SOFTMID.test(cl) || PROBLEM.test(cl)) return { kind: 'request', text: /^Asks:/i.test(x) ? capFirst(theirWords(cl)) : plain(x) };
  // "the music is too loud, please lower it": "lower it" alone loses what "it" is, so keep their own words
  if ((m = x.match(/^Asks you to ([^.]+)\.?(?:\s+Says:?\s*(.+))?$/i)) && m[2] && m[1].split(/\s+/).length <= 5 && /\b(it|them|this|that|these|those)\b/i.test(m[1])) return { kind: 'request', text: capFirst(theirWords(cl)) };
  if ((m = x.match(/^Asks you to (.+)$/i))) return { kind: 'request', text: capFirst(m[1]) };
  if ((m = x.match(/^Asks:?\s*(.+)$/i))) return { kind: 'question', text: capFirst(m[1]) };
  // material for the brief ("here is the footage", "it's for our launch, A4, the text is ...") is information, not a task
  if (!/\b(please|pls|can you|could you|would you|make|change|fix|add|remove|redo|update|reduce|increase|lower|raise|move|replace|i need|we need|i want|we want|i'd like|asap|urgent)\b/i.test(cl) && /\b(here (is|are)|here's|attached|i('ve| have)? (sent|attached|uploaded|shared|dropped)|sending (you|the)|(it|this|they|these) (is|are|'s|'re) for|it's for|the text (is|should be|reads)|size|dimensions?|\d+\s?(sec|seconds|mins?|minutes)|a4|a3|1080|logo files?|brand colou?rs?|footage|raw clips?)\b/i.test(cl)) return { kind: 'info', text: capFirst(theirWords(cl)) };
  if (/^(thank you|thanks)\.?$/i.test(x)) return { kind: 'thanks', text: '' };
  // strong frustration first, then "great but the date is wrong", then real questions
  if (UPSET.test(cl)) return { kind: 'concern', text: capFirst(x) };
  const tail = (cl.split(/\b(?:but|however|except|only thing is|just that)\b/i)[1] || '');
  if (tail && (PROBLEM.test(tail) || /\b(not|n't|change|fix|instead|please|can you|could you)\b/i.test(tail))) return { kind: 'request', text: capFirst(x) };
  const first = sentencesOf(cl)[0] || cl;
  if (ASKQ.test(first) && !SOFTREQ.test(first) && !PROBLEM.test(cl) && !/\b(didn'?t|don'?t|do not|did not) like\b/i.test(cl)) return { kind: 'question', text: capFirst(x) };
  if (PROBLEM.test(cl) || /\b(didn'?t|don'?t|do not|did not) (?:like|love)\b/i.test(cl) || SOFTREQ.test(first)) return { kind: 'request', text: capFirst(x) };
  const praise = r.mood === 'happy' || /\b(love|loved|great|amazing|perfect|beautiful|awesome|excellent|fantastic|good job|well done|nice work|brilliant)\b/i.test(cl);
  if (praise && !/\b(but|change|fix|wrong|instead|not|can you|could you|please)\b/i.test(cl)) return { kind: /\b(approve|approved|go ahead|good to go|post it)\b/i.test(cl) ? 'approval' : 'praise', text: capFirst(x) };
  return { kind: (r.tags || []).includes('concern') ? 'concern' : (r.tags || []).includes('approval') ? 'approval' : (r.tags || []).includes('praise') ? 'praise' : (r.tags || []).includes('question') ? 'question' : 'request', text: capFirst(x) };
}
function neededLine(skill, texts, items, pa, voice, file) {
  pa = pa || {};
  const it = items && items[0] ? items[0].title : '';
  if (voice) return 'Listen to the voice note and reply to the client.';
  const list = (texts || []).filter(Boolean);
  if (!list.length && file) return `New ${file.kind || ''} file from the client${it ? ' for ' + it : ''}. Check it and use it.`.replace(/\s+/g, ' ');
  const ph = list.map(phraseOf).filter((p) => p.text && !/^short message/i.test(p.text));
  if (!ph.length) return 'Short message. Read it and reply if needed.';
  const kinds = new Set(ph.map((p) => p.kind));
  const tags = pa.tags || [];
  const head = (kinds.has('concern') || (tags.includes('concern') && UPSET.test(list.join(' ')))) ? 'Client is unhappy:' : kinds.has('request') ? 'To do:' : kinds.has('question') ? 'Client asks:' : kinds.has('info') ? 'Client sent details:' : (kinds.has('approval') || tags.includes('approval')) ? `Good news, the client approves${it ? ' ' + it : ''}:` : 'Client is pleased:';
  return `${head} ${ph.map((p) => p.text.replace(/[.\s]+$/, '') + (/[?!]$/.test(p.text) ? '' : '.')).join(' ')}`.replace(/\s+/g, ' ').replace(/\.\s*\?/g, '?').replace(/\?\s*\./g, '?').trim();
}

// ---------- scores ----------
// rows: one per piece of work for this worker: { stdH, allowedH, startAt, submitAt (first sent for review), overdue (still open past due),
//        changes (client change requests), approved, firstTime }
// replies: hours it took to act on each message the AI passed to them
function speedOf(ratio) { return Math.max(0, Math.min(1, 0.75 * Math.pow(Math.max(ratio, 0.01), 0.6))); }
function replyScore(h) { return h <= 1 ? 1 : h <= 3 ? 0.85 : h <= 8 ? 0.65 : h <= 24 ? 0.4 : 0.15; }
function scoreWorker(rows, replies) {
  const done = rows.filter((r) => r.submitAt && r.actualH != null);
  const open = rows.filter((r) => !r.submitAt && r.overdue);
  if (!done.length && !open.length) return { score: null, points: 0, done: 0, onTime: 0, late: 0, parts: null, avgSpeed: null, note: 'Not enough finished work yet' };
  const weight = (r) => Math.max(1, r.stdH);
  const totW = done.reduce((n, r) => n + weight(r), 0) || 1;
  const speed = done.length ? done.reduce((n, r) => n + speedOf(r.allowedH / Math.max(r.actualH, 0.5)) * weight(r), 0) / totW : 0.3;
  const onTime = done.filter((r) => r.actualH <= r.allowedH).length;
  const reliability = (onTime) / (done.length + open.length || 1);
  const delivered = done.filter((r) => r.sent);
  const quality = delivered.length ? Math.max(0, delivered.reduce((n, r) => n + (r.approved ? (r.changes ? Math.max(0.2, 0.75 - 0.15 * (r.changes - 1)) : 1) : (r.changes ? Math.max(0.1, 0.6 - 0.15 * r.changes) : 0.8)), 0) / delivered.length) : 0.8;
  const response = replies && replies.length ? replies.reduce((n, h) => n + replyScore(h), 0) / replies.length : 0.8;
  const score = Math.round(100 * (0.4 * speed + 0.25 * quality + 0.15 * response + 0.2 * reliability));
  const points = Math.round(done.reduce((n, r) => n + r.stdH, 0) * 10) / 10;
  return { score, points, done: done.length, onTime, late: done.length - onTime + open.length, overdue: open.length,
    parts: { speed: Math.round(speed * 100), quality: Math.round(quality * 100), response: Math.round(response * 100), reliability: Math.round(reliability * 100) },
    avgSpeed: done.length ? Math.round((done.reduce((n, r) => n + r.allowedH / Math.max(r.actualH, 0.5), 0) / done.length) * 100) / 100 : null };
}
function scoreTips(s) {
  if (!s || !s.parts) return ['Finish your first piece and send it for review to get a score.'];
  const t = [];
  if (s.parts.speed < 60) t.push('Send work for review sooner. Your speed is measured against the time each piece deserves.');
  if (s.parts.reliability < 70) t.push('Some pieces went past their time. Tell the team early when something is holding you back.');
  if (s.parts.quality < 70) t.push('Clients asked for changes often. Read the brief and the review comments before sending.');
  if (s.parts.response < 70) t.push('Reply faster when the AI passes you a client message.');
  if (!t.length) t.push('Great work. Keep sending pieces for review early and replying fast.');
  return t;
}

// ---------- answers for workers ----------
const fmtH = (h) => { if (h == null) return ''; if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`; if (h < 48) return `${Math.round(h)} h`; const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'}`; };
function dueWords(ms, now) {
  if (!ms) return 'no time set yet';
  const d = ms - now;
  if (d < 0) return `${fmtH(-d / H)} late`;
  return `due in ${fmtH(d / H)}`;
}
function taskLine(t, now) {
  const bits = [`${t.title} for ${t.client}`];
  if (t.change) bits.push(`client asked for changes: "${String(t.change).slice(0, 120)}"`);
  if (!t.briefReady) bits.push(`waiting for the client to send ${t.missing && t.missing.length ? t.missing.join(', ') : 'the brief'}`);
  else bits.push(`${fmtH(t.stdH)} of work, ${fmtH(t.allowedH)} allowed, ${dueWords(t.dueAt, now)}`);
  return bits.join(': ').replace(/: ([^:]+)$/, ' · $1');
}
const POLICY_TOPICS = [
  { re: /\b(meeting|meetings|call|calls|standup|stand-up)\b/, key: 'meetings' },
  { re: /\b(termina\w*|fire|fired|sack\w*|let go|dismiss\w*)\b/, key: 'exit' },
  { re: /\b(bonus|bonuses|raise|increase|salary|pay|paid|dubai|trip|reward)\b/, key: 'pay' },
  { re: /\b(leave|holiday|vacation|sick|off day|day off|time off)\b/, key: 'leave' },
  { re: /\b(score|grade|graded|rank|ranking|points|fair)\b/, key: 'score' },
  { re: /\b(hr|supervisor|supervision|rude|interfere\w*|disrespect\w*)\b/, key: 'hr' },
  { re: /\b(review|send to (the )?client|approve)\b/, key: 'review' },
  { re: /\b(skill|skills|two jobs|multiple|workload|too much)\b/, key: 'skills' }
];
// w: { name, skills, away, tasks:[...], inbox:[routed not done], reviewsForMe:[...], myReviews:[...], score, rank, of, policy:{key: text} }
function answerWorker(q, w, now) {
  now = now || Date.now();
  const t = ' ' + String(q || '').toLowerCase().replace(/[’']/g, "'") + ' ';
  const first = String(w.name || '').split(/\s+/)[0] || 'there';
  const open = (w.tasks || []).filter((x) => !x.submitted);
  const ready = open.filter((x) => x.briefReady).sort((a, b) => (b.change ? 1 : 0) - (a.change ? 1 : 0) || (a.dueAt || 9e15) - (b.dueAt || 9e15));
  const waiting = open.filter((x) => !x.briefReady);
  const inbox = w.inbox || [];
  const dmMine = (w.dm && w.dm.mine) || []; const dmWait = (w.dm && w.dm.waiting) || [];
  const say = (text, extra) => ({ text, ...(extra || {}) });
  if (/^\s*(hi|hello|hey|good (morning|afternoon|evening)|yo)\b[\s!.?]*$/.test(t)) return say(`Hi ${first}. Ask me "what do I need to do now?", "what did the client say?", "when is it due?" or anything about the policy.`);
  if (/\b(thanks|thank you|thx|nice one)\b/.test(t) && t.length < 30) return say('Any time. Shout if anything is holding you back, so the team can clear it fast.');
  // private chats: who is waiting on me, what I promised, who I am waiting on
  if (/\b(waiting (on|for) me|need(s|ed)? from me|want(s)? from me|i owe|owe (anyone|anybody)|asked me|private chats?|(teammates?|colleagues?|anyone|anybody) (need|needs|want|wants|waiting)|who needs me|anyone waiting|anybody waiting|people waiting|i promised|my promises|waiting on (them|him|her|anyone)|who am i waiting)\b/.test(t)) {
    if (!dmMine.length && !dmWait.length) return say('Nobody is waiting on you in your private chats, and you are not waiting on anyone. 👍');
    const parts = [];
    if (dmMine.length) parts.push('Waiting on you:\n\n' + dmMine.slice(0, 5).map((n) => `• ${n.text}${n.tip ? ' ' + n.tip : ''}`).join('\n'));
    if (dmWait.length) parts.push('You are waiting on:\n\n' + dmWait.slice(0, 4).map((n) => `• ${n.text.replace(/^Waiting on /, '')}`).join('\n'));
    return say(parts.join('\n\n') + '\n\nOpen Chats to reply.');
  }
  // help me reply
  if (/\b(help me (reply|answer|respond)|draft|write (a )?(reply|message)|what (should|do) i (tell|say|reply))\b/.test(t)) {
    const r = inbox[0];
    if (!r) return say('There is no client message waiting for you right now.');
    const it = r.items && r.items[0] ? r.items[0].title : 'it';
    const hi = `Hi ${r.clientFirst || 'there'}`; const when = r.deadline ? r.deadline : 'shortly';
    const draft = /^Client is unhappy/i.test(r.need) ? `${hi}, sorry about that, and thank you for telling us. I'm fixing ${it} now and will send the updated version ${when}.`
      : /^To do/i.test(r.need) ? `${hi}, noted, thank you. I'm working on ${it} now and will send it to you ${when}.`
      : /^Client asks/i.test(r.need) ? `${hi}, good question. Let me check and get back to you on ${it} ${r.deadline ? r.deadline : 'within the hour'}.`
      : `${hi}, thank you! Glad you like ${it}. The next one is coming up soon.`;
    return say(`Here is a reply you can send to ${r.client} (edit it first if you like):\n\n"${draft}"`, { draft, clientId: r.clientId });
  }
  // what did the client say
  if (/\b(client|customer)s?\b.*\b(say|said|want|wants|need|needs|ask|asked|complain\w*|feedback|tell|told|message)\b|\b(what('s| is| did) (they|he|she) (say|want|need))|\b(any (new )?(messages?|feedback|complaints?))\b|\binbox\b/.test(t)) {
    const named = inbox.filter((r) => t.includes(' ' + String(r.clientFirst || '').toLowerCase() + ' '));
    const list = (named.length ? named : inbox).slice(0, 4);
    if (!list.length) return say('No client message is waiting for you. Everything the AI passed to you is done.');
    return say(`${list.length === 1 ? 'This is' : 'These are'} waiting for you:\n\n` + list.map((r, i) => `${i + 1}. ${r.client}${r.items && r.items.length ? ' about ' + r.items.map((x) => x.title).join(', ') : ''}: ${r.need}${r.deadline ? ` (wants it ${r.deadline})` : ''}`).join('\n') + '\n\nOpen Today to see each message and the work it is about.');
  }
  // brief / can I start
  if (/\b(brief|missing|footage|can i start|start (the )?work|waiting for)\b/.test(t)) {
    if (!waiting.length) return say(open.length ? 'Every brief you need is in. You can work on all your pieces.' : 'You have no open pieces right now.');
    return say('Still waiting for the client on:\n\n' + waiting.slice(0, 5).map((x) => `• ${x.title} (${x.client}): needs ${x.missing && x.missing.length ? x.missing.join(', ') : 'the brief'}`).join('\n') + '\n\nThe clock does not run until the client sends it. You can ask them for it in Chats; I wrote a message you can use in the piece.');
  }
  // score / rank
  if (/\b(score|rank|position|how am i doing|my performance|points|leaderboard|grade)\b/.test(t)) {
    const s = w.score;
    if (!s || s.score == null) return say(`You don't have a score yet. ${scoreTips(s)[0]}`);
    return say(`Your score is ${s.score}/100${w.rank ? `, number ${w.rank} of ${w.of}` : ''}. Speed ${s.parts.speed}, quality ${s.parts.quality}, replies ${s.parts.response}, on time ${s.parts.reliability}. Work points this month: ${s.points} (the same points mean the same amount of work in every skill).\n\n${scoreTips(s).join(' ')}`);
  }
  // reviews
  if (/\b(reviews?|feedback from (the )?team|comments?)\b/.test(t) && !/\bclient\b/.test(t)) {
    const mine = (w.myReviews || []).filter((r) => r.status === 'open');
    const others = w.reviewsForMe || [];
    if (!mine.length && !others.length) return say('No reviews open right now.');
    return say([mine.length ? `Your work in review: ${mine.map((r) => `${r.title} (${r.comments} comment${r.comments === 1 ? '' : 's'})`).join(', ')}. When you are happy, press "Send to client". You decide the final version.` : '',
      others.length ? `Teammates' work you can look at: ${others.slice(0, 4).map((r) => `${r.title} by ${r.by}`).join(', ')}.` : ''].filter(Boolean).join('\n\n'));
  }
  // policy questions
  const pol = POLICY_TOPICS.find((p) => p.re.test(t) && !/\b(do now|next|today)\b/.test(t));
  if (pol && w.policy && w.policy[pol.key] && !/\b(due|deadline)\b/.test(t)) return say(w.policy[pol.key], { policy: pol.key });
  // due / time
  if (/\b(due|deadline|when|how long|how much time|time (do i have|left|allocated|allowed))\b/.test(t)) {
    if (!ready.length) return say(waiting.length ? `Nothing is on the clock yet. ${waiting.length} piece${waiting.length > 1 ? 's are' : ' is'} waiting for the client's brief.` : 'You have no open pieces right now.');
    return say('Your time:\n\n' + ready.slice(0, 6).map((x) => `• ${x.title} (${x.client}): ${fmtH(x.allowedH)} allowed, ${dueWords(x.dueAt, now)}`).join('\n'));
  }
  // what to do now (default for "what next", "todo", "what should I do")
  if (/\b(now|next|todo|to do|to-do|what should i|what do i|what can i|tasks?|work on|today|priority|priorities|first)\b/.test(t) || t.trim().length < 3) {
    if (w.away) return say(`You are on ${w.away.kind || 'leave'} until ${w.away.until}. Rest. ${w.away.cover ? w.away.cover + ' is covering your work.' : ''}`);
    const lines = [];
    if (inbox.length === 1) lines.push(`First, answer ${inbox[0].client}. ${inbox[0].need}`);
    else if (inbox.length) lines.push(`First, answer ${inbox.length} client messages:\n` + inbox.slice(0, 3).map((r) => `   • ${r.client}${r.items && r.items.length ? ' (' + r.items.map((x) => x.title).join(', ') + ')' : ''}: ${r.need}`).join('\n') + (inbox.length > 3 ? `\n   • and ${inbox.length - 3} more in Today` : ''));
    dmMine.filter((n) => n.late || n.status === 'open').slice(0, 2).forEach((n) => lines.push(`Private chat with ${String(n.withName || '').split(/\s+/)[0]}: ${n.text}${n.late ? '' : n.tip && /holding it up/.test(n.tip) ? ' ' + n.tip.split('. ').pop() : ''}`));
    ready.slice(0, 4).forEach((x) => lines.push(taskLine(x, now)));
    const mine = (w.myReviews || []).filter((r) => r.status === 'open' && r.comments);
    if (mine.length) lines.push(`Read the team's comments on ${mine[0].title}, then send it to the client.`);
    if (lines.length && waiting.length && ready.length < 4) lines.push(`${waiting.length} piece${waiting.length > 1 ? 's are' : ' is'} still waiting for the client's brief (${(waiting[0].missing || []).join(', ') || 'details'}). The clock starts when it comes in. You can ask for it in Chats.`);
    if (!lines.length && waiting.length) lines.push(`Nothing on the clock. ${waiting[0].title} for ${waiting[0].client} is waiting for ${waiting[0].missing && waiting[0].missing.length ? waiting[0].missing.join(', ') : 'the brief'}. Ask the client for it in Chats.`);
    if ((w.reviewsForMe || []).length) lines.push(`When you have a minute, look at ${w.reviewsForMe[0].by}'s ${w.reviewsForMe[0].title} in Reviews.`);
    if (!lines.length) return say(`You're all clear, ${first}. No open work right now. Check Reviews to help a teammate.`);
    return say(`Here is your plan, ${first}:\n\n` + lines.map((l, i) => `${i + 1}. ${l}`).join('\n'), { top: ready[0] ? ready[0].itemId : null });
  }
  if (pol && w.policy && w.policy[pol.key]) return say(w.policy[pol.key], { policy: pol.key });
  return say(`I can tell you what to do now, what a client said, when work is due, what a brief is missing, your score, or explain the policy. Try "what do I need to do now?"`);
}

module.exports = { setLearned, moodOf, STRONG, soonDeadline, sentencesOf, stripPleasantries, UPSET, PROBLEM, SKILLS, SKILL, WORK_SKILLS, skillName, roleName, skillOfItem, effortOf, allowedHours, DAY_HOURS, BRIEF, briefCheck, askForBrief,
  splitClauses, skillHits, itemsIn, routeMessage, neededLine, phraseOf, scoreWorker, scoreTips, speedOf, answerWorker, fmtH, dueWords };
