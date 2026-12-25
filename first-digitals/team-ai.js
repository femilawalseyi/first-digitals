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
// training packs (team-train.js): extra words and phrases, loaded from the database; empty when there is no pack
let TRmod = null; const TR = () => { if (TRmod === null) { try { TRmod = require('./team-train.js'); } catch (_) { TRmod = false; } } return TRmod || null; };
const trSyn = (t) => { const T = TR(); return T ? T.applySyn(t) : t; };
const trTest = (fn, k, t) => { const T = TR(); return !!(T && T[fn](k, t)); };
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
  const t = ' ' + trSyn(String(text || '').toLowerCase()) + ' ';
  const out = []; const T = TR();
  WORK_SKILLS.forEach((s) => { const m = t.match(new RegExp(s.words.source, 'gi')); const extra = T ? T.skillCount(s.id, t) : 0; const n = (m ? m.length : 0) + extra; if (n) out.push({ skill: s.id, w: n }); });
  // no skill word at all: the meaning head (training pack) may still tell, if it is clearly sure
  if (!out.length && T && T.headSays) { const h = T.headSays('skill', text); if (h) out.push({ skill: h.label, w: 1, meaning: true }); }
  // a lone skill word, or a tie between skills: a pack may let the meaning head decide when it is very sure
  else if (T && T.headSays && out.length <= 3) { const mx = Math.max(...out.map((o) => o.w)); const top = out.filter((o) => o.w === mx);
    if (mx === 1 || top.length > 1) { const h = T.headSays('skill', text); if (h && h.over && h.p >= h.over && (top.length > 1 ? top.some((o) => o.skill === h.label) || mx === 1 : h.label !== out[0].skill)) { const keep = out.filter((o) => o.skill !== h.label); out.length = 0; out.push({ skill: h.label, w: mx + 1, meaning: true }, ...keep); } } }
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
  { re: /\b(termina\w*|fire|fired|sack\w*|let go|dismiss\w*|warnings?|penalt(y|ies)|i'?m late|am late|i'?m behind|miss(ed)? (a |the |my )?deadlines?|(don'?t|do not|didn'?t|did not|can'?t|cannot) deliver)\b/, key: 'exit' },
  { re: /\b(bonus|bonuses|raise|increase|salary|salaries|pay|paid|payment|payments|payroll|paycheck|payday|wages?|my money|dubai|trip|rewards?|incentives?)\b/, key: 'pay' },
  { re: /\b(leave|holidays?|vacations?|sick|ill|unwell|not (feeling )?well|hospital|travel(l?ing)?|off days?|days? off|time off|rest days?|break from work)\b/, key: 'leave' },
  { re: /\b(score|grade|graded|rank|ranking|points|fair)\b/, key: 'score' },
  { re: /\b(hr|supervisor|supervision|rude|interfere\w*|disrespect\w*)\b/, key: 'hr' },
  { re: /\b(review|send to (the )?client|approve)\b/, key: 'review' },
  { re: /\b(skill|skills|two jobs|multiple|workload|too much)\b/, key: 'skills' },
  { re: /\b(one voice|(clients?|customers?) (see|know) (my|our|who)|see my name|(talk|talking|speak|speaking|write|writing|reply|replying) to (the |a |our )?(clients?|customers?)|how (should|do) i (talk|write|reply|speak) to)\b/, key: 'one-voice' },
  { re: /\b(stuck|blocked|blockers?|holding me (back|up)|no tools|can'?t (work|edit|design)|cannot (work|edit|design)|no (internet|light|power|electricity|network|data)|power (cut|outage)|nepa|(light|power|electricity) (is |has been |don |don |go |went )?(off|gone|out|not (on|back))|(generator|laptop|computer|pc|phone|system|network|software|internet) (is |has )?(down|spoilt|spoiled|broken|bad|not working|crashed|dead))\b/, key: 'blockers' },
  { re: /\b(unfair|appeal|final say|disagree|not fair)\b/, key: 'final' },
  { re: /\b(work points?|time allowed|allowed time|how (long|much time) (is|for|do i get for|do we get for) (a|an|each|one))\b/, key: 'time' },
  { re: /\b(when (does|do|will) (the |my |our )?(work|clock|timer|time) (start|begin)|when (do|will) (i|we) start|(clock|timer) (start|begin))\b/, key: 'start' },
  { re: /\b(what (does|do) (the |this )?ai (read|see|study|watch|check)|what do you (read|study|watch|monitor|check)|are you (watching|monitoring|reading|recording)|do you read)\b/, key: 'ai' }
];

// ---------- understanding everyday questions (typos, the company, the team, small talk) ----------
// spelling slips on the words that matter: "polices" -> "policies", "salery" -> "salary", "comapny" -> "company"
const FIX_WORDS = ['policy', 'policies', 'company', 'salary', 'holiday', 'holidays', 'meeting', 'meetings', 'deadline', 'deadlines', 'review', 'reviews', 'client', 'clients',
  'service', 'services', 'business', 'schedule', 'payment', 'teammate', 'teammates', 'colleague', 'colleagues', 'supervisor', 'warning', 'warnings', 'termination',
  'guidelines', 'regulations', 'bonuses', 'vacation', 'customer', 'customers', 'agency', 'branding', 'project', 'projects', 'skills', 'priority', 'promotion', 'feedback'];
const FIX_SET = new Set(FIX_WORDS);
const FIX_MAP = { polices: 'policies', policys: 'policies', policie: 'policies', plicy: 'policy', pollicy: 'policy', polcy: 'policy', ploicy: 'policy', rulez: 'rules', compny: 'company', salry: 'salary', bonous: 'bonus', bonuss: 'bonus', clints: 'clients', clint: 'client' };
function osa(a, b) {
  const m = a.length; const n = b.length; if (Math.abs(m - n) > 2) return 3;
  const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0))); for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function fixTypos(t) {
  const T = TR();
  return t.replace(/[a-z]{4,}/g, (wd) => {
    if (T && T.knownWord(wd)) return wd;
    if (FIX_MAP[wd]) return FIX_MAP[wd];
    if (FIX_SET.has(wd) || wd.length < 6) return wd;
    let best = null; let bd = 9;
    for (const v of FIX_WORDS) { const dd = osa(wd, v); if (dd < bd) { bd = dd; best = v; } }
    return bd === 1 || (bd === 2 && wd.length >= 8) ? best : wd;
  });
}
const STOP = new Set('the a an and or but if of to in on at for from by with about as is are was were be been being am do does did have has had i me my mine you your we our us they them their he she his her it its this that these those what which who whom whose when where why how can could would should will shall may might must there here please tell know want need get got give make let just also very really much many some any all each every more most other into over than then so too not no yes ok okay hi hello hey thanks thank one two'.split(' '));
const stem = (x) => x.replace(/(ings|ing|ies|ied|es|ed|s)$/, (m) => (m === 'ies' || m === 'ied' ? 'y' : '')).slice(0, 7);
const words = (x) => (String(x).toLowerCase().match(/[a-z]{3,}/g) || []).filter((y) => !STOP.has(y)).map(stem);
// best policy section for a question no rule caught (needs at least two shared meaningful words, or one strong one)
function bestSection(t, sections) {
  const q = [...new Set(words(t))]; if (!q.length || !sections || !sections.length) return null;
  const docs = sections.map((s) => new Set(words(s.title + ' ' + s.body.join(' '))));
  const df = (x) => docs.filter((d) => d.has(x)).length;
  let best = null; let bs = 0; let bh = 0;
  docs.forEach((d, i) => {
    let sc = 0; let hits = 0; const titleW = new Set(words(sections[i].title));
    for (const x of q) if (d.has(x)) { hits++; sc += Math.log(1 + sections.length / df(x)) + (titleW.has(x) ? 1 : 0); }
    if (sc > bs) { bs = sc; best = sections[i]; bh = hits; }
  });
  return best && (bh >= 2 || bs >= 3.2) ? best : null;
}
const sectionText = (s) => `${s.title}:\n\n${s.body.map((b) => '• ' + b).join('\n')}`;
const firstSentence = (b) => { const m = String(b).match(/^.*?[.!?](\s|$)/); return (m ? m[0] : String(b)).trim(); };
// ---------- long messages that say several things at once ----------
// e.g. a complaint about HR + a request for footage + "will I be penalised?" + "what do I do now?" in one breath.
// Each part is found on its own and answered in a sensible order; actions (a private concern for the admin,
// a "held up" note) are returned for the server to carry out. Nothing is ever sent to HR or the client by itself.
const CONDUCT_CUES = [
  { key: 'shout', re: /\b(shout(s|ed|ing)?|yell(s|ed|ing)?|scream(s|ed|ing)?|raised? (her|his|their) voice|bark(s|ed)?)\b/ },
  { key: 'rude', re: /\b(rude(ly|ness)?|insult(s|ed|ing)?|abus(e|es|ed|ive)|disrespect\w*|(no|not|never) (dey )?respect\w*|talks? (to|with) (me|us) (anyhow|anyway|badly|any how|rudely)|talk(s|ed)? down to|like (i am|i'?m|we are) (a |an )?(small |little )?(child|boy|girl|kid|baby|slave|nobody)|belittl\w*|condescend\w*|mock(s|ed|ing)?|insult\w*)\b/ },
  { key: 'embarrass', re: /\b(embarrass\w*|humiliat\w*|in front of (the )?(whole |entire |rest of the )?(everybody|everyone|team|people|others|all|office|group|clients?|call|meeting|staff|colleagues)|disgrac\w*|(called|calls|said|says|told me|tells me)[^.?!]{0,25}\b(was|is|are|were|looks?|looked)( so| very| just)? (rubbish|trash|useless|stupid|nonsense|terrible|awful|garbage|amateur\w*|childish|bad))\b/ },
  { key: 'threat', re: /\b(threaten\w*|harass\w*|bull(y|ies|ied|ying)|intimidat\w*)\b/ },
  { key: 'meetings', re: /\b((too |so )?many meetings|(endless|long|pointless|useless|constant|back-to-back|daily|countless|unending|plenty) meetings?|meetings? (for|of|lasting|that last) (hours|\w+ hours|\d+ hours)|hours? (of|in) meetings?|(sit|sitting|stuck|trapped) in meetings?|(makes?|making|made|forc\w*) (us|me) (sit|join|attend|come)[^.?!]{0,20}\bmeetings?|meetings? (she|he|hr|they) (schedul|call|organi[sz]|book|hold)\w*|extra meetings?|unnecessary meetings?|meetings? (that are |which are )?(not|never) (even |really )?(necessary|needed|useful)|useless meetings?|(calls?|calling|holds?|holding|forc\w*) (us |me )?(for |into |to )?(meetings?|calls?) every\w*|every (single )?day[^.?!]{0,40}\bmeetings?|meetings? every (single )?day|wetin (i|we) don do|what (i|we) (have|'ve) done (this|for the|in the) week|asks? (me|us) (for )?(updates?|reports?) (all the time|every day|every time))\b/ },
  { key: 'override', re: /\b(overrul\w*|over-?rid\w*|chang(e|ed|es|ing) my (edit|design|colou?r\w*|grade|grading|cut|work|video|music|font|layout)|(edit|design|colou?r\w*|grade|grading|cut|video|music)[^.?!]{0,25}\bwithout (asking|telling|consulting) me|force(s|d)? (me|us) to (change|redo|use)|do it (her|his) way|tells? me how to (edit|design|do my job))\b/ },
  { key: 'interrupt', re: /\b(interrupt\w*|disturb\w*|dey disturb|distract\w*|keeps? (calling|pinging|messaging|bothering) me|won'?t (let|allow) me (work|focus|finish)|micro-?manag\w*|breathing down my neck|pressur\w*|interfer\w*|meddl\w*|poke nose|poking (her|his) nose|(pings?|pinging|calls?|calling|messag\w*|texts?|texting|chas\w*) (me|us) every (few |ten |five |\d+ |single )?(minutes?|hours?|time)|every (few|ten|five|\d+) minutes|(asking|asks|ask) (me |us )?for (an )?updates? (every|all the time|constantly|non-?stop)|barely (been )?able to (work|focus|finish))\b/ },
  { key: 'withhold', re: /\b(holding back|hold(s|ing)? back|withhold\w*|refus(e|es|ed|ing) to (give|send|share|pay|approve)|won'?t (give|send|share|pay|approve)|has(n'?t| not) (given|sent|shared|paid) me|blocking me|keeps? (the|my) [a-z-]+ from me)\b/ },
  { key: 'general', re: /\b(tired of|fed up (with)?|sick of|frustrat\w*|unfair to me|not fair to me|annoy\w*|stress(es|ed|ing)? me|making (my )?(work|life|job) (hard|difficult)|giving me (a hard time|problems|wahala)|wahala|toxic|enough is enough|can'?t (take|stand) (it|this|her|him) (any ?more)?)\b/ }
];
const POLICY_LINES = {
  shout: 'Nobody may be shouted at.', rude: 'HR must be respectful. Rudeness is not allowed.', embarrass: 'No one may be blamed or embarrassed in front of others; problems are raised privately and with facts.',
  threat: 'Threats or harassment are never allowed.', meetings: 'Strategy meetings are capped at 1 hour a week, there are no "what have you done this week?" meetings (progress is in the app), and Monday to Wednesday are focus days.',
  override: 'You are the expert on your own work: HR may suggest changes, but may not overrule your edit or design.', interrupt: 'Slowing work down with constant interruptions is not allowed.',
  withhold: 'HR is there to clear what holds you back, never to hold things back.', general: ''
};
function conductCues(t) { const T = TR(); return CONDUCT_CUES.filter((c) => c.re.test(t) || (T && T.cue(c.key, t))).map((c) => c.key); }
function multiParts(t, w, raw) {
  const hrNames = (w.hrPeople || []).map((h) => h.first.toLowerCase()).filter(Boolean);
  const mates = (w.team || []).filter((m) => m.id && m.first);
  const nameRe = (n) => new RegExp('\\b' + n.replace(/[^a-z]/g, '') + '\\b');
  const hrRef = /\b(hr|h\.r\.?|human resources?|the supervisor|our supervisor|my supervisor|people manager)\b/.test(t) || hrNames.some((n) => nameRe(n).test(t));
  const cues = conductCues(t);
  const parts = {};
  // who the complaint is about: an HR person (named or "HR"), or a named teammate
  // a question about the rules ("can HR change my edit?", "remind me what the policy says about meetings") is not a complaint,
  // unless it also describes something that happened ("is it normal that HR makes us sit in meetings for hours?")
  const who = '(she|he|they|hr|this \\w+|that \\w+' + hrNames.concat(mates.map((m) => m.first.toLowerCase())).map((n) => '|' + n.replace(/[^a-z]/g, '')).join('') + ')';
  const happened = new RegExp('\\b' + who + '\\b[^.?!]{0,15}\\b(\\w+(s|ed)|keeps?|kept|always|never|has been|have been|is always|told|made|took|gave)\\b[^.?!]{0,40}\\b(me|us|my|our)\\b').test(t);
  const asking = /^\s*(can|could|may|is|are|does|do|should|will|would|what|how|who|why|when|if)\b|\b(remind me|tell me (what|whether|if)|what (does|do) the (policy|rules?) say)\b/.test(t);
  const hurtCue = cues.some((c) => ['shout', 'rude', 'embarrass', 'threat'].includes(c));
  const shortQ = asking && !happened && !(hurtCue && /\b(me|us)\b/.test(t) && !/\b(policy|rules?|allowed)\b/.test(t));
  if (cues.length && !shortQ && (cues.some((c) => c !== 'general') || hrRef)) {
    let subject = null;
    const namedHr = (w.hrPeople || []).find((h) => nameRe(h.first.toLowerCase()).test(t));
    if (namedHr) subject = { ...namedHr, hr: true };
    else if (hrRef && (w.hrPeople || []).length) subject = { ...w.hrPeople[0], hr: true, general: (w.hrPeople || []).length > 1 };
    else { const m = mates.find((x) => nameRe(x.first.toLowerCase()).test(t)); if (m) subject = { id: m.id, name: m.name, first: m.first, hr: false }; }
    const pron = /\b(she|he|they|this (woman|man|guy|lady|person)|that (woman|man|guy|lady|person))\b/.test(t);
    if (subject || hrRef || (pron && cues.some((c) => c !== 'general'))) parts.complaint = { cues: cues.filter((c) => c !== 'general').length ? cues.filter((c) => c !== 'general') : ['general'], subject, hrRef };
  }
  const mat = /\b(raw (videos?|files?|footage|clips?)|footage|b-?roll|clips?|assets|materials?|source files?|the (videos|pictures|photos|images|files)|brief)\b/;
  const ask = /\b(request|ask (them|the client|the customer|him|her)? ?for|need|get (me )?|send( me)?|sends|chase|collect|remaining|still not sent|has(n'?t| not) (sent|shared)|did(n'?t| not) send|never sent|yet to send|waiting for)\b/;
  if (trTest('part', 'more', t) || /\b(remaining|the rest of (the )?(footage|videos|clips|files)|more (footage|clips|videos)|next (two|three|four|five|\d+|few) videos|other videos)\b/.test(t)) parts.more = true;
  if (trTest('part', 'files', t) || (mat.test(t) && ask.test(t)) || /\b(request|ask for|get) (the )?(videos?|files?|pictures?|photos?|images?) from (the )?(client|customer)\b/.test(t) || /\b(client|customer)[^.?!]{0,30}\b(has(n'?t| not)|did(n'?t| not)|never|yet to|still (has(n'?t| not)|not)) (sent|shared|provided|given)\b/.test(t)) parts.files = true;
  if (!parts.files) { const T = TR(); if (T && T.headSays && T.headSays('need', raw || t).includes('files')) parts.files = true; }
  if (trTest('part', 'penalty', t) || /\b(penali[sz]\w*|punish\w*|blamed?|be warned|get a warning|a warning|queried|query me|sack\w*|be fired|get fired|lose my job|in trouble|affect my score|hurt my score|reduce my (pay|score|salary|bonus)|deduct\w*|cut my (pay|salary|bonus))\b/.test(t)) parts.penalty = true;
  if (trTest('part', 'late', t) || /\b(won'?t|will not|wont|can'?t|cannot|not going to|may not|might not|no way i can) (be able to )?(meet|make|finish|deliver|submit|beat)\b|\b(will|would|might) be late\b|\b(miss|missing) the deadline\b|\bdelay(ed)?\b|\balready (be )?(late|behind)\b/.test(t)) parts.late = true;
  if (trTest('part', 'now', t) || /\b(what (do|should|can|must) i do( now| next)?|what now|way forward|wetin i (go|fit|suppose) do|advi[sc]e me|what is the next step|what next)\b/.test(t)) parts.now = true;
  if (trTest('part', 'relay', t) || /\b(let (them|the client|the customer|him|her) know|tell (them|the client|the customer)|inform (them|the client|the customer)|if (the client|the customer|they) (asks?|complains?))\b/.test(t)) parts.relay = true;
  return parts;
}
function firstUrl(x) { const m = String(x || '').match(/https?:\/\/[^\s)]+/); return m ? m[0].replace(/[.,;]+$/, '') : ''; }
function composeMulti(t, w, now, first, q) {
  const raw = String(q || t).replace(/\s+/g, ' ').trim();
  const parts = multiParts(t, w, q); const keys = Object.keys(parts).filter((k) => k !== 'more');
  const said = (w.recent || []).filter((m) => now - Date.parse(m.at || 0) < 6 * 3600000).map((m) => m.text).join('\n');
  const words = t.trim().split(/\s+/).length;
  if (!parts.complaint && (keys.length < 2 || (keys.length === 2 && parts.now && words < 14))) return null;
  const out = []; const actions = []; let draft = ''; let clientId = '';
  const open = (w.tasks || []).filter((x) => !x.submitted); const waiting = open.filter((x) => !x.briefReady); const inbox = w.inbox || [];
  let R = null; try { R = require('./team-hr-ai.js'); } catch (_) {}
  const blockers = R ? R.detectBlockers(t).filter((b) => b.kind !== 'files' || !parts.files) : [];
  // 1. the complaint: listen, say what the policy says, pass it to the admin privately
  if (parts.complaint) {
    const c = parts.complaint; const sub = c.subject; const who = sub ? sub.first : 'HR';
    const hurt = c.cues.some((k) => ['shout', 'rude', 'embarrass', 'threat'].includes(k));
    const again = !!(sub && sub.id && said.split('\n').some((l) => /(wrote this up|added this) .*admin/.test(l) && l.includes(sub.first)));
    const lines = [...new Set(c.cues.map((k) => POLICY_LINES[k]).filter(Boolean))].filter((l) => !said.includes(l));
    let txt = again ? `I hear you, ${first}. ${hurt ? "That's not okay." : "That's not how it should be."}` : `I'm sorry, ${first}. ${hurt ? 'Being treated like that is not okay, and you were right to say it.' : 'That sounds really frustrating, and you were right to say it.'}`;
    if (lines.length) txt += `\n\n${again ? 'The policy also says' : 'What the policy says'}:\n${lines.map((l) => '• ' + l).join('\n')}`;
    const ev = [];
    if (sub && sub.hr) {
      if (c.cues.includes('meetings') && sub.meetings) ev.push(`${sub.first} held ${sub.meetings} meeting${sub.meetings === 1 ? '' : 's'} in the last 7 days${sub.flagged ? `, and ${sub.flagged === sub.meetings ? (sub.meetings === 1 ? 'it was' : 'all were') : sub.flagged + ' were'} flagged for breaking the meeting rules` : ''}`);
      if (sub.cases) ev.push(`there ${sub.cases > 1 ? 'are' : 'is'} ${sub.cases} other note${sub.cases > 1 ? 's' : ''} about ${sub.first}'s conduct from the last 30 days`);
    }
    if (sub && sub.id) {
      actions.push({ type: 'concern', subjectId: sub.id, cues: c.cues, quote: raw.slice(0, 900), evidence: ev.map((e) => e.charAt(0).toUpperCase() + e.slice(1) + '.') });
      if (again) txt += `\n\nI've added this to the note for the admin, word for word. ${who} still can't see it.`;
      else txt += `\n\nWhat I did: I wrote this up for the admin privately, in your words${ev.length ? `, with what the records show: ${ev.join('; ')}` : ''}. ${sub.hr ? `${who} can't see it.` : `${who} can't see it, and neither can HR.`} Nothing is sent to anyone until the admin decides, and I'll tell you here when they have looked at it.`;
    } else {
      txt += `\n\nI couldn't tell who you mean, so I haven't passed it on. Tell me their name, or message the admin privately in Chats.`;
    }
    // files that HR is holding back count as being held up (so the delay is not held against the worker)
    if (c.cues.includes('withhold') && sub && sub.hr) actions.push({ type: 'blocker', kind: 'files', owner: 'admin', label: 'Files or details missing', text: 'Files needed for the work have not arrived. Details are with the admin.', keepText: true });
    out.push(txt);
  }
  // which piece is the worker talking about? ("Video 2"), else the next one due
  const named = open.find((x) => new RegExp('\\b' + String(x.title || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, '\\s*') + '\\b').test(t.replace(/[^a-z0-9 ]/g, ' ')));
  // 2. the files / footage
  if (parts.files) {
    const sent = inbox.filter((r) => /client sent details|sent (the )?(details|files|footage|brief)/i.test(r.need || '') && firstUrl(r.need));
    const cl = sent[0] || (named && inbox.find((r) => r.client === named.client)) || inbox[0] || {};
    const clientName = cl.client || (named && named.client) || (open[0] && open[0].client) || ''; const cf = cl.clientFirst || String(clientName).split(/\s+/)[0] || 'there';
    if (sent.length) {
      const link = firstUrl(sent[0].need);
      out.push(said.includes(link) ? `The footage ${sent[0].client} sent is still here: ${link} (also in Today).` : `About the footage: good news, ${sent[0].client} already sent it: ${link}${sent.length > 1 ? ` (and ${sent.length - 1} more message${sent.length > 2 ? 's' : ''} with files)` : ''}. It's also in Today, on the piece.`);
      if (parts.more) {
        const NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, few: 3 }; const nm = t.match(/\bnext (two|three|four|five|six|few|\d+) (videos?|designs?|pieces?)\b/);
        const howMany = nm ? (NUM[nm[1]] || parseInt(nm[1], 10) || 3) : 4;
        const kindW = nm ? nm[2].replace(/s$/, '') : /\bvideos?\b/.test(t) ? 'video' : /\bdesigns?\b/.test(t) ? 'design' : '';
        const pool = open.filter((x) => x.client === sent[0].client && (!named || x.itemId !== named.itemId) && (!kindW || new RegExp('\\b' + kindW, 'i').test(x.title + ' ' + (x.skill || ''))));
        const notReady = pool.filter((x) => !x.briefReady); const later = notReady.length ? notReady : pool.filter((x) => x.startAt && x.startAt > now);
        const others = (later.length ? later : pool.slice(1)).slice(0, howMany).map((x) => x.title);
        draft = `Hi ${cf}, thank you for the footage! Could you please also send the footage for ${others.length ? others.slice(0, -1).join(', ') + (others.length > 1 ? ' and ' : '') + others[others.length - 1] : 'the remaining videos'}? As soon as it's in, we'll get started and keep you posted.`;
        clientId = sent[0].clientId || cl.clientId || '';
        out.push(`For the rest of the footage, here's a message you can send ${clientName || 'the client'} (it goes out as First Digitals, so they won't see your name):\n\n"${draft}"`);
      } else out.push('If something is still missing from it, tell me and I\'ll write the message to the client for you.');
    } else {
      const wt = named || waiting[0] || open[0];
      const what = wt && wt.missing && wt.missing.length ? wt.missing.join(', ') : 'the raw footage';
      draft = `Hi ${cf}, could you please send ${what}${wt ? ` for ${wt.title}` : ''}${waiting.length > 1 ? ' and the other pieces' : ''}? As soon as it's in, we'll get started and keep you posted. Thank you!`;
      clientId = cl.clientId || (wt && wt.clientId) || '';
      out.push(`About the footage: I can't message the client for you, but here is a message you can send${clientName ? ` to ${clientName}` : ''} (it goes out as First Digitals, so they won't see your name):\n\n"${draft}"`);
      actions.push({ type: 'blocker', kind: 'client', owner: 'client', label: 'Waiting for the client', text: raw.slice(0, 600) });
    }
  }
  blockers.filter((b) => b.kind !== 'client' || !parts.files).forEach((b) => actions.push({ type: 'blocker', kind: b.kind, owner: b.owner, label: b.label, text: raw.slice(0, 600) }));
  // tell the worker what was noted, and who can see it
  const noted = actions.filter((x) => x.type === 'blocker' && x.kind !== 'client' && !x.keepText);
  if (noted.length && R) out.push(`I've noted that you're held up: ${noted.map((x) => `${x.label.toLowerCase()} (${R.OWNER_NAME[x.owner] || x.owner} will see it)`).join('; ')}. That time won't count against you.`);
  // 3. "will I be penalised?" / "I'll be late"
  if (parts.penalty || parts.late) {
    const held = actions.filter((a) => a.type === 'blocker').map((a) => a.label);
    const soon = named || open.filter((x) => x.briefReady && x.dueAt).sort((a, b) => a.dueAt - b.dueAt)[0];
    let txt = '';
    if (parts.penalty) {
      const why = held.length ? `I've noted "${held[0]}" on your record, so that time counts as being held up, not as late work` : parts.complaint ? 'what held you back is in the note for the admin, so it counts as being held up, not as late work' : 'tell me what held you back and I\'ll note it';
      txt = `Will you be penalised? Not for time you were held up: ${why}. A warning is only drafted when nothing is delivered for 3 working days in a row with nothing holding you back, and even then the admin reads the full story and decides.`;
    }
    if (parts.late && soon && soon.dueAt) txt += `${txt ? '\n\n' : ''}${soon.title} is ${dueWords(soon.dueAt, now)}. If you can't make it, tell the client early in the chat with a new time; being honest early is always better.`;
    else if (parts.late && soon) txt += `${txt ? '\n\n' : ''}${soon.title} has no due time yet, because its brief isn't complete. Its clock only starts once everything is in.`;
    if (txt) out.push(txt);
  }
  // 4. "if the client asks, let them know..."
  if (parts.relay && !draft) {
    const cl = inbox[0] || {}; const cf = cl.clientFirst || 'there'; const soon = named || open.filter((x) => x.briefReady).sort((a, b) => (a.dueAt || 9e15) - (b.dueAt || 9e15))[0];
    draft = `Hi ${cf}, a quick update${soon ? ` on ${soon.title}` : ''}: it's taking a little longer than planned, and we'll have it with you as soon as possible. Thank you for your patience!`;
    clientId = cl.clientId || (soon && soon.clientId) || '';
    out.push(`I can't message the client for you, but here is an update you can send them (as First Digitals):\n\n"${draft}"`);
  }
  // 5. what to do now (always when asked; otherwise only the first time in a while)
  if (parts.now || ((keys.length >= 3 || parts.complaint) && !said.includes('What to do now:'))) {
    const plan = answerWorker('what do I need to do now', w, now, { single: true });
    const steps = []; String(plan.text || '').split('\n').forEach((l) => { if (/^\d+\.\s/.test(l)) steps.push(l); else if (/^\s+•/.test(l) && steps.length && steps.length <= 3) steps[steps.length - 1] += '\n' + l; });
    if (steps.length) out.push(`What to do now:\n${steps.slice(0, 3).join('\n')}`);
    else if (parts.now && plan.text) out.push(plan.text);
  }
  if (!out.length) return null;
  return { text: out.join('\n\n'), actions, ...(draft && clientId ? { draft, clientId } : {}), multi: keys };
}

// w: { name, skills, away, tasks:[...], inbox:[routed not done], reviewsForMe:[...], myReviews:[...], score, rank, of, policy:{key: text} }
// a lead-in that only sets the scene ("my boss asked me to check so ...", "I just got to the office and ...") is dropped,
// so the real question after it is answered
const SCENE = /^\s*(?:(?:i (?:just |have just |'ve just )?(?:got|came|reached|arrived|returned|woke up|logged in|resumed)\b[^,.?!]{0,40}?)|(?:i (?:have |'ve )?(?:finished|done|completed) (?:the |my )?(?:first|second|third) (?:part|half|bit|section|round)(?: already)?)|(?:my (?:boss|manager|lead|supervisor|team lead|hr) (?:asked|told|wants|wanted) me to (?:check|confirm|find out|ask|look)(?: on it)?)|(?:the [a-z0-9&' ]{2,40} (?:team|client|people|folks) (?:sent|shared|dropped|gave us) (?:new|more|some|fresh|extra) (?:notes|comments|feedback|changes)))\s*(?:,\s*(?:and |so )?|\s+(?:and|so)\s+)(?:i want to know\s+|i'd like to know\s+|tell me\s+)?(?=(?:what|when|who|which|how|is|are|am|can|could|will|tell|ask|remind|let|message|send|ping|explain|give|help|please|kindly|i (?:cannot|can't|can not|need|want|am)|my|the|there|colou?rs?|remind|where)\b)/i;
function answerWorker(q, w, now, opt) {
  now = now || Date.now();
  if (SCENE.test(String(q || ''))) q = String(q).replace(SCENE, '');
  const t = ' ' + fixTypos(trSyn(String(q || '').toLowerCase().replace(/[’']/g, "'"))) + ' ';
  const first = String(w.name || '').split(/\s+/)[0] || 'there';
  const yes = /^\s*(do|did|can) you (understand|know|get)\b/.test(t) ? 'Yes. ' : '';
  const open = (w.tasks || []).filter((x) => !x.submitted);
  const ready = open.filter((x) => x.briefReady).sort((a, b) => (b.change ? 1 : 0) - (a.change ? 1 : 0) || (a.dueAt || 9e15) - (b.dueAt || 9e15));
  const waiting = open.filter((x) => !x.briefReady);
  const inbox = w.inbox || [];
  const dmMine = (w.dm && w.dm.mine) || []; const dmWait = (w.dm && w.dm.waiting) || [];
  const say = (text, extra) => ({ text, ...(extra || {}) });
  if (/^\s*(hi|hello|hey|good (morning|afternoon|evening)|yo)\b[\s!.?]*$/.test(t)) return say(`Hi ${first}. Ask me "what do I need to do now?", "what did the client say?", "when is it due?" or anything about the policy.`);
  if (/\b(thanks|thank you|thank u|thanku|thx|tnx|tanks|nice one|appreciate it)\b/.test(t) && t.length < 40) return say('Any time. Shout if anything is holding you back, so the team can clear it fast.');
  // "tell Grace I'll be late": the AI does not pass messages on; point to the private chat
  // errands: "tell Ada the logo is approved", "ask the admin to approve my leave", "remind everyone to submit by 5pm" -> a ready message with Send
  { const people = (w.team || []).map((x) => ({ id: x.id, name: x.name, roles: x.roles || [], hr: (x.roles || []).some((r) => /\bhr\b/i.test(r)) || (w.hrPeople || []).some((h) => h.id === x.id) }));
    const er = require('./team-errand.js').parse(String(q || ''), people, { topic: opt && opt.topic });
    if (er && er.client) return say(`Clients see every reply as "${(w.company || {}).name || 'First Digitals'}", so write to the client yourself in their chat (Chats, then the client). If you like, ask me "help me reply" and I'll draft it.`);
    if (er && er.unknown) return say(`I can't find ${er.unknown} on the team, ${first}. Check the name, or open Chats to see everyone.`);
    if (er && er.needText) return say(`What should I tell ${er.team ? 'the team' : er.targets.map((p) => String(p.name).split(' ')[0]).join(' and ')}?`);
    if (er && er.messages && er.messages.length) {
      const names = er.team ? 'the team chat' : er.messages.map((m) => String(m.name).split(' ')[0]).join(' and ');
      return say(er.hrPick ? `There are ${er.messages.length} HR people. Here's the message. Send it to the one you want (or both):` : `Here's the message for ${names}. Check it, change anything you like, then tap Send:`, { relay: { messages: er.messages.slice(0, 6), team: !!er.team } });
    } }
  const relay = t.match(/^\s*(please |pls |abeg )?(tell|inform|let|remind|notify|ask) (?:the |my |our )?(?!me\b|us\b)([a-z]+)(?: (?:know|that|to))?\b/);
  if (relay && !/^(what|how|why|when|where|who|if)$/.test(relay[3]) && false) {
    const who = /^(everyone|everybody|all|team|teammates|guys)$/.test(relay[3]) ? 'the team' : relay[3].charAt(0).toUpperCase() + relay[3].slice(1);
    return say(`I can't pass messages on, ${first}, but you can tell ${who} yourself in Chats${who === 'the team' ? ' (Team chat)' : ' (private chat)'}. They'll see it straight away.`);
  }
  // small talk
  if (/^\s*(hi|hello|hey)?[\s,]*(how are you|how're you|how are things|how is it going|how's it going|how do you do|what's up|whats up|how far(?! (?:am i|are we|is (?:the|my|it)|with|on|from|have you|did|do i|left)))\b/.test(t) && t.length < 45) return say(`I'm good, thanks for asking, ${first}! Ready when you are. Ask me "what do I need to do now?" or anything about the company or the policy.`);
  if (/^\s*(are you (there|awake|online|working)|you there|anyone there)\b/.test(t)) return say(`Yes, I'm here, ${first}. What do you need?`);
  if (/^\s*(good ?night|bye|goodbye|see you|later|talk later)\b/.test(t) && t.length < 30) return say(`Bye for now, ${first}. Have a good one.`);
  if (/^\s*(ok|okay|alright|cool|great|nice|noted|sure|fine|got it)[\s!.]*$/.test(t)) return say('👍 I\'m here if you need anything else.');
  if (/\b(who are you|what are you|your name|are you (a )?(bot|robot|human|person|real|ai)|what can you do|how can you help|what do you do|what can i ask)\b/.test(t)) {
    return say(`I'm FD AI, the assistant built into the First Digitals team app. Only you see this chat. I can tell you:\n\n• what to work on now, and when each piece is due\n• what a client said and what they still need to send\n• your score, pay, bonuses and leave\n• about the company, our services, your clients and teammates\n• any part of the employee policy\n\nJust ask in your own words.`);
  }
  // several things in one message (complaints, requests, questions together)
  if (!(opt && opt.single)) { const mm = composeMulti(t, w, now, first, q); if (mm) return mm; }
  // one hold-up said plainly ("my data is finished, I cannot upload"): note it so the time is not held against the worker
  { let R1 = null; try { R1 = require('./team-hr-ai.js'); } catch (_) {}
    const resolved = /\b(bought|fixed|restored|sorted|resolved|is back|came back|back now|working now|repaired|charged)\b/.test(t);
    const hypo = resolved || /\b(what if|what happens if|what happens when|in case|suppose|supposing|should i do (if|when)|do i do (if|when)|can i (get|claim)|how do i (report|claim)|is it (ok|okay|fine) if|if (my|the|i|there)\b)/.test(t) || /^\s*(how|what|when|who|which|why|can|could|should|is|are|do|does)\b/.test(t);
    const lq = String(q || '').toLowerCase().replace(/[’‘`]/g, "'");
    const bl = R1 && !hypo ? R1.BLOCKERS.filter((b) => b.re.test(lq)).map((b) => ({ kind: b.kind, owner: b.owner, label: b.label })) : []; // fixed patterns only, so a training pack never changes this answer
    if (bl.length) {
      const b = bl[0]; const ownerName = { hr: 'HR', admin: 'the admin', client: 'HR and the admin', other: 'HR and the admin', self: 'HR' }[b.owner] || 'HR';
      const tip = { client: 'If you want, ask me "help me ask the client for it" and I\'ll write the message (it goes out as First Digitals).', health: 'Please rest. HR can pass your pieces to a teammate with the same skill while you are away.', data: 'If you can, tell HR how long you\'ll be offline so they can plan around it.', power: 'Save your work often, and tell the team if it will take long.', device: 'HR will see it and can help with a fix or a spare.', payment: 'HR will follow it up with the admin.', software: 'HR or the admin can sort out the access or a fix.' }[b.kind] || '';
      const acts1 = bl.slice(0, 2).map((x) => ({ type: 'blocker', kind: x.kind, owner: x.owner, label: x.label, text: String(q || '').slice(0, 600) }));
      if (b.kind === 'health' && w.policy && w.policy.leave) return say(`${w.policy.leave}\n\nI'm sorry you're unwell, ${first}. I've noted it, so that time won't count against you. Please rest.`, { actions: acts1, policy: 'leave' });
      return say(`That's a hold-up, ${first}, and it's not your fault. I've noted what's holding you back: ${b.label.toLowerCase()} (${ownerName} will see it), so that time won't count against you.${tip ? ' ' + tip : ''}`, { actions: bl.slice(0, 2).map((x) => ({ type: 'blocker', kind: x.kind, owner: x.owner, label: x.label, text: String(q || '').slice(0, 600) })) });
    } }
  // private chats: who is waiting on me, what I promised, who I am waiting on
  if (/\bwhat(?:'s| is| are)? (?:still |else )?(?:waiting|pending|left) (?:for|on) me\b/.test(t) && !(opt && opt.wfm)) return answerWorker('what do I need to do now', w, now, Object.assign({}, opt || {}, { wfm: 1 })); // "what is waiting for me" = my work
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
  if (/\b(client|customer)s?\b.*\b(say|said|saying|says|want|wants|need|needs|ask|asked|asking|asks|complain\w*|feedback|tell|told|message)\b|\b(what('s| is| did) (they|he|she) (say|want|need))|\b(any (new )?(messages?|feedback|complaints?))\b|\binbox\b/.test(t) || (inbox.length && ((m) => !!m && (/^(client|customer|clients|customers|they|he|she)$/.test(m[3]) || inbox.some((r) => String(r.clientFirst || '').toLowerCase() === m[3])))(t.match(/\b(did|has|have) (the )?([a-z]+) (reply|replied|respond|responded|answer|answered|text|texted|write|written|message|messaged|say|said)\b/))) || (inbox.length && inbox.some((r) => { const f = String(r.clientFirst || '').toLowerCase(); const full = String(r.client || '').toLowerCase(); return (f.length > 1 && t.includes(' ' + f + ' ')) || (full.length > 2 && t.includes(full)); }) && /\b(say|said|saying|says|asking|asked|want|wants|wanted|feedback|repl(y|ied)|told|complain\w*)\b/.test(t) && /\b(what|any|did|has|have|is|was)\b/.test(t) && !/\b(tell|remind|inform|ping|message|let)\s+(him|her|them|tola|the client)\b/.test(t))) {
    const named = inbox.filter((r) => t.includes(' ' + String(r.clientFirst || '').toLowerCase() + ' '));
    const list = (named.length ? named : inbox).slice(0, 4);
    if (!list.length) return say('No client message is waiting for you. Everything the AI passed to you is done.');
    return say(`${list.length === 1 ? 'This is' : 'These are'} waiting for you:\n\n` + list.map((r, i) => `${i + 1}. ${r.client}${r.items && r.items.length ? ' about ' + r.items.map((x) => x.title).join(', ') : ''}: ${r.need}${r.deadline ? ` (wants it ${r.deadline})` : ''}`).join('\n') + '\n\nOpen Today to see each message and the work it is about.');
  }
  // a named piece: "how many hours do I still have for the landing page?" / "the influencer brief, when do they need it?"
  { const tl = t.replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ');
    const hit = open.filter((x) => { const ti = String(x.title || '').toLowerCase().replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim(); return ti.length > 3 && tl.includes(ti); }).sort((a, b) => String(b.title).length - String(a.title).length)[0];
    if (hit && /\b(due|deadline|when|how long|how (much|many) (time|hours?|days?)|hours? (do i|left|still)|time (do i have|left)|ready by|need (it|them)|expect|late|overdue|deliver|submit (it )?by|by when|how soon|still time|enough time|time for|in by|how far am i)\b/.test(tl) && !/\b(tell|ask|remind|let|message|inform|ping)\s+(?!me\b)[a-z]+/.test(tl.replace(/^\s*(please|pls|kindly)\s+/, '').slice(0, 30))) {
      const cl = hit.client ? ` for ${hit.client}` : '';
      if (!hit.briefReady) return say(`${hit.title}${cl} has no due time yet: it's waiting for the client to send ${hit.missing && hit.missing.length ? hit.missing.join(', ') : 'the brief'}. The clock only starts once it's in.`, { due: hit.itemId });
      if (!hit.dueAt) return say(`${hit.title}${cl} has no due time set yet.`, { due: hit.itemId });
      const left = hit.dueAt - now; const at = new Date(hit.dueAt).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
      return say(left < 0 ? `${hit.title}${cl} is ${dueWords(hit.dueAt, now)} (it was due ${at}). Send what you have as soon as you can, and tell the client honestly in the chat.` : `${hit.title}${cl} is ${dueWords(hit.dueAt, now)}, by ${at}. It has ${fmtH(hit.allowedH)} of time allowed.`, { due: hit.itemId });
    } }
  // a client's brand named with what about it ("Ivory Bridal colour palette please") before the brief / policy rules
  { const BP0 = require('./brand-profile.js'); let tb0 = t; open.forEach((x) => { const ti = String(x.title || '').toLowerCase().trim(); if (ti.length > 3) tb0 = tb0.split(ti).join(' piece '); });
    const named0 = (w.clients || []).some((c) => c.brand && c.brand.name && c.brand.name.length > 2 && tb0.includes(c.brand.name.toLowerCase()));
    if (named0 && /\b(mission|vision|purpose|audience|target\w*|colou?rs?|palette|tone|background|overview|stand for|customers)\b/.test(tb0) && BP0.isClientBrandQ(tb0, w.clients)) return say(BP0.answerClientBrand(tb0, w.clients, w.tasks), { brand: 'client' }); }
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
  // reaching the admin or HR
  if (/\b(contact|reach|talk to|speak (to|with)|message|call|complain to|tell) (the )?(admin|boss|owner|manager|ceo|hr)\b/.test(t)) {
    return say('Open Chats and pick the admin (or HR) to message them privately. Say what you need with the facts, and they will see it straight away.');
  }
  const co = w.company || {}; const coName = co.name || 'First Digitals';
  // my skills / my role (before the policy topics, so "my skills" is about me, not the skills policy)
  if (/\b(my (skills?|roles?|job|position|title|department)|what (is|are) my (skills?|roles?|job)|what do i do here|what am i (here )?for|what is my work)\b/.test(t)) {
    const sk = (w.skills || []).filter(Boolean);
    if (!sk.length) return say(`You don't have a skill on your profile yet, ${first}, so no work can be given to you. Ask the admin (or HR) to add your skill in the Team section, for example Video Editing or Graphic Design. Then your pieces show up in Today.`);
    return say(`You are on the team as ${sk.map(roleName).join(' and ')}. Work that needs ${sk.length > 1 ? 'these skills' : 'this skill'} comes to you automatically.`);
  }
  // brand knowledge: the client's brand (name, mission, audience...) and First Digitals itself, as short specific answers
  { const BP = require('./brand-profile.js');
    let tb = t; (w.tasks || []).forEach((x) => { const ti = String(x.title || '').toLowerCase().trim(); if (ti.length > 3) tb = tb.split(ti).join(' piece '); });
    if (BP.isClientBrandQ(tb, w.clients)) return say(BP.answerClientBrand(t, w.clients, w.tasks), { brand: 'client' });
    const ca = BP.answerCompany(t, co.mission ? co : { ...BP.companyFacts({ agencyName: coName, tagline: co.tagline }), ...co, mission: co.mission || BP.DEFAULT_MISSION, tagline: co.tagline || 'We go Above and Beyond' }, SKILLS.filter((k) => k.id !== 'hr').map((k) => k.name));
    if (ca) return say(yes + ca, { brand: 'company' }); }
  // policy questions
  const pol = POLICY_TOPICS.find((p) => p.re.test(t) && !/\b(do now|what('s| is)? next|next (task|piece|thing|job)|(do|work on|start) (first )?today|today'?s (work|plan|tasks?))\b/.test(t));
  if (pol && w.policy && w.policy[pol.key] && (pol.key === 'exit' || !/\b(due|deadline)\b/.test(t))) return say(yes + w.policy[pol.key], { policy: pol.key });
    // the employee policy as a whole
  if (/\b(polic(y|ies)|rules?|guidelines?|handbook|regulations?|code of conduct|terms and conditions|expected of me|my expectations|what applies to me|do'?s and don'?ts)\b/.test(t) && (w.sections || []).length) {
    const keep = ['welcome', 'one-voice', 'start', 'time', 'score', 'review', 'blockers', 'meetings', 'leave', 'pay', 'exit', 'final'];
    const list = keep.map((id) => w.sections.find((x) => x.id === id)).filter(Boolean);
    return say(`${yes}Here is the ${coName} employee policy in short:\n\n` + list.map((x) => `• ${x.title}: ${firstSentence(x.body[x.id === 'welcome' ? 1 : 0] || x.body[0])}`).join('\n') +
      `\n\nAsk me about any part, for example "how is my score worked out?" or "how do bonuses work?". You can read the full policy any time: tap your photo at the top, then Employee policy.`, { policy: 'all' });
  }
  // the company / the brand / what we do
  if (/\b(company|brand|agency|business|organi[sz]ation|firm|first digitals|about us|who are we|who we are|what (exactly |really |actually )?do we do|what we do|what is this place|mission|vision|our values|core values|industry|sector|line of business|tagline|slogan|motto|our promise|services?|what do we offer|what we offer|disciplines|what do we sell)\b/.test(t) && !/\b(client|customer)'?s?'? brand\b/.test(t) && !/\b(now|today|next|due|deadline)\b/.test(t)) {
    const disc = SKILLS.filter((k) => k.id !== 'hr').map((k) => k.name);
    const offers = (co.offers || []).filter((o) => o && o.title);
    return say(`${yes}${coName} is a creative agency${co.tagline ? `. Our promise: "${co.tagline}"` : ''}.\n\nWhat we do (${disc.length} disciplines, one standard): ${disc.join(', ')}.` +
      (offers.length ? `\n\nMain offers right now: ${offers.map((o) => o.title + (o.caption ? ` (${o.caption.charAt(0).toLowerCase() + o.caption.slice(1)})` : '')).join(' and ')}.` : '') +
      `\n\nHow we show up: clients see every reply as "${coName}", so we write like the company: polite, clear and fast. The person doing the work is the expert on that work, and every piece is reviewed by the team before the client sees it.` +
      `\n\nAsk me "who are our clients?" or "what are the policies?" to learn more.`);
  }
  // our clients
  if (/\b(who are|which|list|name|names of|how many|all) (of )?(our |my |the )?(clients|customers)\b|\b(our|my) (clients|customers)\b|\b(clients|customers) (do we have|we have|i have|am i on|i work)\b|\bwho (am i|do i|will i|do we|are we) work(ing)? (for|with)\b|\bwho (do|does) (we|i) (serve|do work for)\b/.test(t)) {
    const cl = w.clients || [];
    if (!cl.length) return say(`You are not on any client's work yet, ${first}. ${(w.skills || []).length ? 'When the admin adds you to a project, your clients show up in Today.' : 'First the admin needs to add your skill to your profile; then client work comes to you.'}`);
    return say(`You work with ${cl.length} client${cl.length > 1 ? 's' : ''}:\n\n` + cl.slice(0, 12).map((c) => `• ${c.name}${c.projects ? ` (${c.projects} project${c.projects > 1 ? 's' : ''})` : ''}${c.open ? `: ${c.open} open piece${c.open > 1 ? 's' : ''} for you` : ''}`).join('\n') + '\n\nOpen Today to see the work and their messages.');
  }
  // teammates
  if (/\b(team ?mates?|colleagues?|co-?workers?|team members?|who (is|are|else is) (on|in) (my |the |our )?team|who else works|who works here|my team|on the team|in the team)\b/.test(t) && !/\b(tell|send|ask|show) (the|my) team\b/.test(t)) {
    const tm = w.team || [];
    if (!tm.length) return say(`Right now you are the only one in the team app, ${first}. When others join, I'll show them here, and you can chat with them in Chats.`);
    return say(`Your teammates:\n\n` + tm.slice(0, 15).map((m) => `• ${m.name}${m.roles && m.roles.length ? ' (' + m.roles.join(', ') + ')' : ''}`).join('\n') + '\n\nYou can message any of them privately in Chats.');
  }
  // due / time
  if (/\b(due|deadline|when|how long|how much time|time (do i have|left|allocated|allowed))\b/.test(t)) {
    if (!ready.length) return say(waiting.length ? `Nothing is on the clock yet. ${waiting.length} piece${waiting.length > 1 ? 's are' : ' is'} waiting for the client's brief.` : 'You have no open pieces right now.');
    return say('Your time:\n\n' + ready.slice(0, 6).map((x) => `• ${x.title} (${x.client}): ${fmtH(x.allowedH)} allowed, ${dueWords(x.dueAt, now)}`).join('\n'));
  }
  // what to do now (default for "what next", "todo", "what should I do")
  if (/\b(now|next|todo|to do|to-do|what should i|what do i|what can i|tasks?|work on|today|priority|priorities|first|supposed to|meant to|focus|my work|my job today|most urgent|urgent (thing|one|task|work)|on my (list|plate|desk|table)|pending for me|start (with|first)|face first|arrange my work)\b/.test(t) || t.trim().length < 3) {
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
    if (!lines.length && !(w.skills || []).filter(Boolean).length && w.skills) return say(`Nothing for you yet, ${first}: your profile has no skill, so no work can come to you. Ask the admin (or HR) to add your skill in the Team section. After that your pieces and their due times show up in Today.`);
    if (!lines.length) return say(`You're all clear, ${first}. No open work right now. Check Reviews to help a teammate.`);
    return say(`Here is your plan, ${first}:\n\n` + lines.map((l, i) => `${i + 1}. ${l}`).join('\n'), { top: ready[0] ? ready[0].itemId : null });
  }
  if (pol && w.policy && w.policy[pol.key]) return say(yes + w.policy[pol.key], { policy: pol.key });
  const sec = bestSection(t, w.sections);
  if (sec) return say(`${yes}Here is what the policy says about that.\n\n${sectionText(sec)}`, { policy: sec.id, unsure: true });
  return say(`Sorry ${first}, I didn't quite get that. I can help with:\n\n• your work: what to do now, due times, briefs, reviews\n• clients: what they said, who our clients are\n• you: your score, pay and bonuses, leave, your skills\n• the company, our services, your teammates and the policy\n\nTry asking another way, for example "what do I need to do now?" or "what are the policies?"`, { unsure: true });
}

module.exports = { setLearned, moodOf, STRONG, soonDeadline, sentencesOf, stripPleasantries, UPSET, PROBLEM, SKILLS, SKILL, WORK_SKILLS, skillName, roleName, skillOfItem, effortOf, allowedHours, DAY_HOURS, BRIEF, briefCheck, askForBrief,
  splitClauses, skillHits, itemsIn, routeMessage, neededLine, phraseOf, scoreWorker, scoreTips, speedOf, answerWorker, fmtH, dueWords, fixTypos, bestSection, multiParts, conductCues };
