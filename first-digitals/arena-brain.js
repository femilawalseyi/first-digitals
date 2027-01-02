'use strict';
// Arena (Task 68): the thinking of the built-in agents. Pure functions, no network, no storage.
//  - normRecord: any scraped row (CSV / JSON / Leads System) -> one clean record
//  - prefilter:  the ICP Filter agent (strict ICP rules + a first fit score)
//  - linkedinFindings / websiteFindings: what the LinkedIn and Website agents conclude from the data they have
//  - leadDecide: the Leading AI's cross-check (LinkedIn + website + ICP), final score, tier and summary card
//  - parseCommand: understands typed / spoken instructions ("add 2 website agents", "only US and UK", "start")
// Nothing here invents facts: every line of a summary comes from a field that was actually found.

const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 200);
const fold = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const uniq = (a) => [...new Set(a.filter(Boolean))];
const num = (v) => { if (v == null || v === '') return null; const s = String(v).toLowerCase().replace(/,/g, '').trim(); const m = /(\d+(?:\.\d+)?)\s*([km])?/.exec(s); if (!m) return null; let n = parseFloat(m[1]); if (m[2] === 'k') n *= 1e3; if (m[2] === 'm') n *= 1e6; return Math.round(n); };

// ---------------- records ----------------
const FIELD_OF = {
  name: ['name', 'full name', 'fullname', 'person name', 'contact name', 'contact', 'profile name'],
  first: ['first name', 'firstname', 'first', 'given name'],
  last: ['last name', 'lastname', 'last', 'surname', 'family name'],
  email: ['email', 'email address', 'e-mail', 'work email', 'business email', 'personal email', 'emails'],
  title: ['title', 'job title', 'position', 'role', 'job', 'occupation', 'current title', 'current position'],
  headline: ['headline', 'linkedin headline', 'tagline', 'bio', 'summary headline'],
  company: ['company', 'company name', 'organization', 'organisation', 'employer', 'business', 'business name', 'current company', 'account name'],
  website: ['website', 'company website', 'url', 'site', 'web', 'domain', 'company domain', 'company url', 'website url', 'homepage'],
  linkedin: ['linkedin', 'linkedin url', 'linkedin profile', 'profile url', 'person linkedin url', 'linkedin profile url', 'li url', 'profileurl', 'profile link'],
  location: ['location', 'city', 'address', 'region', 'state', 'geo', 'person location', 'company location', 'locality'],
  country: ['country', 'country code', 'nation'],
  industry: ['industry', 'sector', 'niche', 'category', 'vertical', 'company industry'],
  size: ['employees', 'company size', 'size', 'headcount', 'employee count', 'staff', 'number of employees', '# employees', 'employees count'],
  about: ['about', 'summary', 'description', 'bio text', 'profile summary', 'company description', 'notes'],
  posts: ['posts', 'recent posts', 'activity', 'recent activity', 'last post text', 'post text', 'latest post'],
  last_post: ['last post', 'last post date', 'last active', 'last activity', 'last post at', 'posted at', 'recent post date', 'days since last post'],
  followers: ['followers', 'follower count', 'linkedin followers', 'followers count'],
  connections: ['connections', 'connection count', 'linkedin connections'],
};
const HEAD = new Map(); for (const [f, list] of Object.entries(FIELD_OF)) for (const h of list) HEAD.set(h, f);
function fieldOf(h) { const k = fold(h).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim(); return HEAD.get(k) || HEAD.get(k.replace(/^(person|contact|lead|profile) /, '')) || null; }

function domainOf(u) {
  let s = String(u || '').trim().toLowerCase(); if (!s) return '';
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(s)) return '';
  s = s.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0].replace(/:\d+$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : '';
}
const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|aol|proton(mail)?|gmx|mail|yandex|zoho)\./i;
const SOCIAL_HOST = /(^|\.)(linkedin|facebook|instagram|twitter|x|tiktok|youtube|linktr|beacons|bit|wa|t)\.(com|ee|ly|me|co|ai)$/;
function liSlug(u) { const m = /linkedin\.com\/(?:in|pub)\/([^/?#]+)/i.exec(String(u || '')); return m ? decodeURIComponent(m[1]).toLowerCase().replace(/\/$/, '') : ''; }

// one clean record from any row (keys can be anything: headers are mapped)
function normRecord(row, src) {
  const o = {}; const extra = {};
  for (const [k, v] of Object.entries(row || {})) {
    if (v == null || v === '' || typeof v === 'object') continue;
    const f = FIELD_OF[k] ? k : fieldOf(k);
    if (f && o[f] == null) o[f] = v; else if (Object.keys(extra).length < 6) extra[clip(k, 40)] = clip(v, 160);
  }
  let name = clip(o.name || [o.first, o.last].filter(Boolean).join(' '), 120);
  let first = clip(o.first, 60); let last = clip(o.last, 60);
  if (name && !first) { const p = name.split(' '); first = p[0] || ''; last = last || p.slice(1).join(' '); }
  let email = clip(o.email, 160).toLowerCase().split(/[;, ]/)[0];
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) email = '';
  let website = clip(o.website, 200); let domain = domainOf(website);
  if (domain && SOCIAL_HOST.test(domain)) { domain = ''; website = ''; }
  if (!domain && email && !FREE_MAIL.test(email)) domain = email.split('@')[1];
  if (domain && !website) website = 'https://' + domain;
  if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
  let linkedin = clip(o.linkedin, 220); if (linkedin && !/linkedin\.com\//i.test(linkedin)) linkedin = '';
  if (linkedin && !/^https?:\/\//i.test(linkedin)) linkedin = 'https://' + linkedin.replace(/^\/+/, '');
  const r = {
    name, first, last, email, title: clip(o.title, 140), headline: clip(o.headline, 220), company: clip(o.company, 140),
    website, domain, linkedin, location: clip(o.location, 120), country: clip(o.country, 60), industry: clip(o.industry, 100),
    size: clip(o.size, 40), about: clip(o.about, 400), posts: clip(o.posts, 500), last_post: clip(o.last_post, 40),
    followers: num(o.followers), connections: num(o.connections), src: clip(src, 60),
  };
  if (Object.keys(extra).length) r.extra = extra;
  for (const k of Object.keys(r)) if (r[k] === '' || r[k] == null) delete r[k];
  return r;
}
// keys that mean "the same person or business"
function dupKeys(r) {
  const k = [];
  if (r.email) k.push('e:' + r.email);
  const s = liSlug(r.linkedin); if (s) k.push('l:' + s);
  const n = fold(r.name).replace(/[^a-z]/g, '');
  if (n && r.domain) k.push('nd:' + n + '@' + r.domain);
  const c = fold(r.company).replace(/[^a-z0-9]/g, '');
  if (n && c) k.push('nc:' + n + '@' + c);
  return k;
}

// ---------------- ICP ----------------
const ICP_DEFAULT = { summary: '', roles: [], roles_not: [], industries: [], keywords: [], keywords_not: [], countries: [], size_min: null, size_max: null, must_website: false, must_linkedin: false, must_email: false, active_days: 0, min_followers: 0, decision_makers: false };
const list = (v, n) => uniq((Array.isArray(v) ? v : String(v || '').split(/[,\n;]+/)).map((x) => clip(x, 60)).filter((x) => x.length > 1)).slice(0, n || 40);
function cleanIcp(b, prev) {
  const p = Object.assign({}, ICP_DEFAULT, prev || {}); b = b || {};
  const o = Object.assign({}, p);
  if (b.summary !== undefined) o.summary = clip(b.summary, 1200);
  for (const k of ['roles', 'roles_not', 'industries', 'keywords', 'keywords_not', 'countries']) if (b[k] !== undefined) o[k] = list(b[k]);
  for (const k of ['size_min', 'size_max']) if (b[k] !== undefined) { const n = b[k] === '' || b[k] == null ? null : Math.max(0, Math.min(10000000, parseInt(b[k], 10) || 0)); o[k] = n; }
  for (const k of ['must_website', 'must_linkedin', 'must_email', 'decision_makers']) if (b[k] !== undefined) o[k] = !!b[k];
  if (b.active_days !== undefined) o.active_days = Math.max(0, Math.min(3650, parseInt(b.active_days, 10) || 0));
  if (b.min_followers !== undefined) o.min_followers = Math.max(0, Math.min(100000000, parseInt(b.min_followers, 10) || 0));
  return o;
}
function icpEmpty(icp) { const i = icp || {}; return !(i.roles || []).length && !(i.industries || []).length && !(i.countries || []).length && !(i.keywords || []).length && !(i.roles_not || []).length && !(i.keywords_not || []).length && i.size_min == null && i.size_max == null && !i.must_website && !i.must_linkedin && !i.must_email && !i.active_days && !i.min_followers && !i.decision_makers; }

// word-ish matching: "coach" matches "life coach", "coaching"; "ceo" does not match "ceos" issues much
function has(hay, term) {
  const t = fold(term).trim(); if (!t) return false;
  const h = ' ' + hay + ' ';
  if (t.length <= 3) return new RegExp('[^a-z0-9]' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^a-z0-9]').test(h);
  return h.includes(t);
}
const anyOf = (hay, terms) => (terms || []).find((t) => has(hay, t)) || '';

const COUNTRY_ALIAS = {
  'united states': ['usa', 'us', 'u.s.', 'united states', 'america', 'new york', 'california', 'texas', 'florida', 'ny', 'ca', 'tx', 'fl', 'chicago', 'los angeles', 'san francisco', 'boston', 'seattle', 'miami', 'atlanta', 'denver', 'austin', 'dallas', 'houston', 'washington', 'nyc'],
  'united kingdom': ['uk', 'u.k.', 'united kingdom', 'england', 'scotland', 'wales', 'london', 'manchester', 'birmingham', 'great britain', 'gb', 'britain'],
  canada: ['canada', 'toronto', 'vancouver', 'montreal', 'ontario', 'calgary', 'ottawa'],
  australia: ['australia', 'sydney', 'melbourne', 'brisbane', 'perth', 'au'],
  'new zealand': ['new zealand', 'auckland', 'wellington', 'nz'],
  ireland: ['ireland', 'dublin'],
  germany: ['germany', 'deutschland', 'berlin', 'munich', 'hamburg', 'de'],
  netherlands: ['netherlands', 'amsterdam', 'rotterdam', 'holland', 'nl'],
  'united arab emirates': ['uae', 'united arab emirates', 'dubai', 'abu dhabi'],
  france: ['france', 'paris', 'fr'], spain: ['spain', 'madrid', 'barcelona', 'es'], italy: ['italy', 'rome', 'milan', 'it'],
  singapore: ['singapore', 'sg'], india: ['india', 'mumbai', 'delhi', 'bangalore', 'bengaluru', 'in'], 'south africa': ['south africa', 'johannesburg', 'cape town', 'za'],
};
function countryTerms(c) {
  const k = fold(c).trim().replace(/\./g, '');
  for (const [name, al] of Object.entries(COUNTRY_ALIAS)) if (name === k || al.map((x) => x.replace(/\./g, '')).includes(k)) return al.concat([name]);
  return [k];
}
function inCountries(r, countries) {
  const hay = fold([r.location, r.country].filter(Boolean).join(' , ')).replace(/\./g, '');
  if (!hay.trim()) return null; // unknown
  return countries.some((c) => countryTerms(c).some((t) => has(hay, t)));
}
function sizeRange(v) {
  const s = String(v || '').toLowerCase().replace(/,/g, ''); if (!s) return null;
  const m = /(\d+)\s*(?:-|–|to)\s*(\d+)/.exec(s); if (m) return [Number(m[1]), Number(m[2])];
  const p = /(\d+)\s*\+/.exec(s); if (p) return [Number(p[1]), Number(p[1]) * 10];
  const n = num(s); return n == null ? null : [n, n];
}
const NOT_BUYER = ['student', 'intern', 'internship', 'retired', 'unemployed', 'open to work', 'seeking opportunities', 'looking for new opportunities', 'job seeker', 'aspiring'];
const DECIDER = ['founder', 'co-founder', 'cofounder', 'owner', 'ceo', 'chief executive', 'president', 'principal', 'managing director', 'partner', 'proprietor', 'director', 'head of', 'vp', 'vice president', 'cmo', 'coo', 'self-employed', 'self employed', 'solopreneur', 'entrepreneur'];
function seniorityOf(t) {
  const h = fold(t);
  if (!h.trim()) return 'unknown';
  if (['founder', 'co-founder', 'cofounder', 'owner', 'ceo', 'chief executive', 'proprietor', 'self-employed', 'self employed', 'solopreneur', 'president', 'principal'].some((x) => has(h, x))) return 'owner';
  if (['managing director', 'partner', 'cmo', 'coo', 'cto', 'cfo', 'chief', 'vp', 'vice president', 'head of', 'director'].some((x) => has(h, x))) return 'exec';
  if (['manager', 'lead', 'supervisor'].some((x) => has(h, x))) return 'manager';
  if (['coach', 'consultant', 'therapist', 'trainer', 'mentor', 'speaker', 'author', 'creator', 'freelance'].some((x) => has(h, x))) return 'owner'; // usually their own business
  return 'ic';
}
function postAgeDays(v, nowMs) {
  const s = String(v || '').trim().toLowerCase(); if (!s) return null;
  let m = /^(\d+)\s*(d|day|days|w|wk|week|weeks|mo|month|months|y|yr|year|years|h|hr|hour|hours)\b/.exec(s.replace(/\s*ago$/, ''));
  if (m) { const n = Number(m[1]); const u = m[2][0]; return u === 'h' ? 0 : u === 'd' ? n : u === 'w' ? n * 7 : u === 'm' ? n * 30 : n * 365; }
  if (/^\d+$/.test(s)) return Number(s);
  const t = Date.parse(s); if (!isNaN(t)) return Math.max(0, Math.round(((nowMs || Date.now()) - t) / 86400000));
  return null;
}

// the ICP Filter agent: strict rules first (drop), then a first fit score
function prefilter(r, icp, nowMs) {
  icp = icp || ICP_DEFAULT; const why = [];
  const who = fold([r.title, r.headline].filter(Boolean).join(' | '));
  const all = fold([r.title, r.headline, r.company, r.industry, r.about, r.posts].filter(Boolean).join(' | '));
  if (!r.name && !r.company && !r.email) return { ok: false, drop: 'empty record' };
  if (r.email && /(^|[.@])(test|example|noreply|no-reply|donotreply)[.@]/.test(r.email)) return { ok: false, drop: 'placeholder email' };
  const nb = anyOf(who, NOT_BUYER); if (nb) return { ok: false, drop: 'not a buyer (' + nb + ')' };
  const rn = anyOf(who, icp.roles_not); if (rn) return { ok: false, drop: 'excluded role (' + rn + ')' };
  const kn = anyOf(fold([r.title, r.headline, r.company, r.industry].join(' | ')), icp.keywords_not); if (kn) return { ok: false, drop: 'excluded (' + kn + ')' };
  let score = 40;
  if ((icp.roles || []).length) {
    const m = anyOf(who, icp.roles);
    if (m) { score += 20; why.push('Role fits (' + m + ')'); } else if (who.trim()) return { ok: false, drop: 'wrong role' }; else { score -= 10; why.push('Role unknown'); }
  }
  if ((icp.countries || []).length) {
    const c = inCountries(r, icp.countries);
    if (c === false) return { ok: false, drop: 'outside target countries' };
    if (c === null) { score -= 5; why.push('Location unknown'); } else { score += 5; why.push('In a target country'); }
  }
  if (icp.size_min != null || icp.size_max != null) {
    const s = sizeRange(r.size);
    if (s) { if ((icp.size_min != null && s[1] < icp.size_min) || (icp.size_max != null && s[0] > icp.size_max)) return { ok: false, drop: 'company size out of range' }; score += 5; }
  }
  if ((icp.industries || []).length) {
    const m = anyOf(fold([r.industry, r.headline, r.about, r.company, r.title].join(' | ')), icp.industries);
    if (m) { score += 10; why.push('Industry fits (' + m + ')'); } else if (r.industry) { score -= 10; why.push('Industry unclear'); }
  }
  if (icp.must_website && !r.domain) return { ok: false, drop: 'no website' };
  if (icp.must_linkedin && !r.linkedin && !r.headline) { score -= 10; why.push('LinkedIn needs a lookup'); }
  if (icp.must_email && !r.email) { score -= 10; why.push('No email yet'); }
  const kws = (icp.keywords || []).filter((k) => has(all, k));
  if (kws.length) { score += Math.min(15, kws.length * 5); why.push('Mentions ' + kws.slice(0, 3).join(', ')); }
  const sen = seniorityOf(r.title || r.headline);
  if (sen === 'owner' || sen === 'exec') { score += 10; why.push('Decision maker'); } else if (icp.decision_makers && who.trim()) return { ok: false, drop: 'not a decision maker' };
  const age = postAgeDays(r.last_post, nowMs);
  if (age != null && icp.active_days) { if (age <= icp.active_days) { score += 10; why.push('Posted ' + (age ? age + ' days ago' : 'today')); } else { score -= 8; why.push('Quiet for ' + age + ' days'); } }
  if (icp.min_followers && r.followers != null && r.followers < icp.min_followers) { score -= 6; why.push('Small audience (' + r.followers + ')'); }
  if (r.email) score += 4; if (r.domain) score += 4; if (r.linkedin) score += 4;
  return { ok: true, score: Math.max(0, Math.min(100, score)), why };
}

// ---------------- LinkedIn agent ----------------
const TOPIC_STOP = new Set(('the and for with you your our are was this that from have has will can not but all just more about what when how who into out get got they them their there here been being also than then its it\'s i\'m we\'re don\'t like new one two time day week year years today help helping people') .split(' '));
function topicsOf(text, n) {
  const c = new Map();
  for (const w of fold(text).match(/[a-z][a-z-]{3,}/g) || []) { if (TOPIC_STOP.has(w)) continue; c.set(w, (c.get(w) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, n || 5).map((x) => x[0]);
}
// r = record, pub = public search result ({url, title, snippet}) or null, icp
function linkedinFindings(r, pub, icp, nowMs) {
  icp = icp || ICP_DEFAULT;
  const f = { source: r.linkedin || r.headline ? 'record' : 'none', lookup: pub ? (pub.found ? 'found' : pub.unavailable ? 'unavailable' : 'not_found') : 'skipped', signals: [], red_flags: [] };
  f.url = r.linkedin || (pub && pub.url) || '';
  let headline = r.headline || '';
  if (pub && pub.found) {
    if (!r.linkedin && !r.headline) f.source = 'public';
    const t = String(pub.title || '').replace(/\s*\|\s*LinkedIn.*$/i, '');
    const parts = t.split(/\s+[-–—]\s+/); if (!headline && parts.length > 1) headline = parts.slice(1).join(' · ');
    if (pub.snippet && !headline) headline = clip(pub.snippet, 200);
    f.public_snippet = clip(pub.snippet, 240);
  }
  f.headline = clip(headline, 220); f.title = r.title || '';
  const who = [r.title, headline].filter(Boolean).join(' | ');
  f.seniority = seniorityOf(who); f.decision_maker = f.seniority === 'owner' || f.seniority === 'exec';
  f.role_match = (icp.roles || []).length ? !!anyOf(fold(who), icp.roles) : null;
  const age = postAgeDays(r.last_post, nowMs);
  const postsText = r.posts || ''; const postsCount = postsText ? Math.max(1, (postsText.match(/\|\||\n|•/g) || []).length + 1) : 0;
  const level = age == null ? (postsCount ? 'medium' : 'unknown') : age <= 14 ? 'high' : age <= 60 ? 'medium' : 'low';
  f.activity = { last_post_days: age, followers: r.followers == null ? null : r.followers, connections: r.connections == null ? null : r.connections, level };
  f.topics = topicsOf([postsText, r.about, headline].join(' '), 5);
  if (f.decision_maker) f.signals.push(f.seniority === 'owner' ? 'Owns or runs the business' : 'Senior decision maker');
  if (f.role_match) f.signals.push('Role matches your ICP');
  if (age != null) f.signals.push(age <= 1 ? 'Posted in the last day' : 'Last posted ' + age + ' days ago');
  if (r.followers != null) f.signals.push(r.followers.toLocaleString('en-US') + ' followers');
  const pt = fold(postsText + ' ' + (r.about || ''));
  if (/(launch|launching|new program|new course|enrol|enroll|cohort|waitlist|masterclass)/.test(pt)) f.signals.push('Launching or selling a program');
  if (/(hiring|we're hiring|join our team|looking for a)/.test(pt)) f.signals.push('Hiring (growing)');
  if (/(video|youtube|reels|podcast|content)/.test(pt)) f.signals.push('Creates content (video / podcast)');
  if (f.topics.length) f.signals.push('Talks about ' + f.topics.slice(0, 3).join(', '));
  if (anyOf(fold(who), NOT_BUYER)) f.red_flags.push('Looks like a job seeker, not a buyer');
  if (level === 'low') f.red_flags.push('Inactive on LinkedIn');
  if (f.source === 'none' && f.lookup !== 'found') f.red_flags.push('No LinkedIn profile found');
  let s = 50; if (f.decision_maker) s += 20; if (f.role_match) s += 15; else if (f.role_match === false) s -= 20;
  s += level === 'high' ? 15 : level === 'medium' ? 5 : level === 'low' ? -10 : 0;
  if (icp.min_followers && r.followers != null) s += r.followers >= icp.min_followers ? 5 : -5;
  s -= f.red_flags.length * 10;
  f.score = Math.max(0, Math.min(100, s));
  return f;
}

// ---------------- Website agent ----------------
const OFFER_WORDS = [['coaching', /\bcoach(ing)?\b/], ['program', /\bprogram(me)?s?\b/], ['course', /\bcourses?\b/], ['masterclass', /masterclass/], ['membership', /membership/], ['retreat', /retreats?\b/], ['workshop', /workshops?\b/], ['consulting', /consult(ing|ation|ancy)/], ['speaking', /\bspeaking|keynote/], ['book', /\bmy book|new book|bestselling/], ['podcast', /podcast/], ['community', /\bcommunity\b/], ['done-for-you service', /done[- ]for[- ]you/], ['agency services', /\bagency\b/], ['products', /add to cart|shop now|checkout/]];
function textOf(html) { return String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim(); }
function firstTag(html, tag) { const m = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i').exec(html || ''); return m ? clip(textOf(m[1]), 160) : ''; }
function metaOf(html, name) { const re = new RegExp('<meta[^>]+(?:name|property)=["\']' + name + '["\'][^>]*>', 'i'); const m = re.exec(html || ''); if (!m) return ''; const c = /content=["']([^"']*)["']/i.exec(m[0]); return c ? clip(c[1], 240) : ''; }
// page = { ok, status, url, html, ms, error } from the fetcher (or null when there is no website)
function websiteFindings(r, page, icp) {
  icp = icp || ICP_DEFAULT;
  const f = { url: r.website || '', status: 'none', offers: [], gaps: [], signals: [], socials: {}, emails: [] };
  if (!r.domain) { f.gaps.push('No website'); f.score = icp.must_website ? 0 : 35; return f; }
  if (!page) { f.status = 'skipped'; f.score = 45; return f; }
  f.ms = page.ms || null; f.http = page.status || null; f.final_url = page.url || '';
  if (!page.ok) { f.status = page.blocked ? 'blocked' : 'dead'; f.error = clip(page.error, 120); if (f.status === 'dead') f.gaps.push('Website is down or unreachable'); f.score = f.status === 'dead' ? 15 : 40; return f; }
  const html = page.html || ''; const low = html.toLowerCase(); const text = textOf(html); const tl = fold(text);
  if (/(this domain (is|may be) for sale|buy this domain|domain parking|parked free|sedoparking|hugedomains|godaddy\.com\/domainsearch)/i.test(html) || (text.length < 250 && /for sale|coming soon|under construction/i.test(text))) { f.status = 'parked'; f.gaps.push('Domain is parked or "coming soon"'); f.score = 10; return f; }
  f.status = 'ok';
  const fh = domainOf(page.url); if (fh && r.domain && fh !== r.domain && !fh.endsWith('.' + r.domain) && !r.domain.endsWith('.' + fh)) { f.status = 'redirected'; f.signals.push('Redirects to ' + fh); }
  f.title = metaOf(html, 'og:title') || firstTag(html, 'title'); f.description = metaOf(html, 'description') || metaOf(html, 'og:description'); f.h1 = firstTag(html, 'h1');
  f.positioning = clip(f.h1 || f.description || f.title, 160);
  for (const [name, rx] of OFFER_WORDS) if (rx.test(tl)) f.offers.push(name);
  f.offers = f.offers.slice(0, 6);
  f.booking = /calendly\.com|acuityscheduling|tidycal|savvycal|cal\.com\/|book a (call|session|consult)|schedule a (call|consult)|free (discovery|strategy|clarity) call|book now/i.test(html);
  f.video = /<video\b|youtube\.com\/embed|youtube-nocookie\.com|player\.vimeo\.com|wistia|vidyard|loom\.com\/embed|\.mp4["'?]/i.test(html);
  f.mobile = /<meta[^>]+name=["']?viewport/i.test(html);
  f.https = /^https:/i.test(page.url || r.website || '');
  const yr = new Date().getFullYear();
  const years = (html.match(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi) || []).map((s) => Number(s.match(/(\d{4})\s*$/)[1])).filter((y) => y > 1995 && y <= yr + 1);
  f.copyright = years.length ? Math.max(...years) : null;
  f.builder = /wix\.com|wixstatic/.test(low) ? 'Wix' : /wp-content|wordpress/.test(low) ? 'WordPress' : /squarespace/.test(low) ? 'Squarespace' : /shopify/.test(low) ? 'Shopify' : /webflow/.test(low) ? 'Webflow' : /kajabi/.test(low) ? 'Kajabi' : /kartra/.test(low) ? 'Kartra' : /clickfunnels/.test(low) ? 'ClickFunnels' : /leadpages/.test(low) ? 'Leadpages' : '';
  f.analytics = /googletagmanager|google-analytics|gtag\(|fbq\(|plausible|segment\.com/.test(low);
  f.email_capture = /type=["']?email|newsletter|subscribe|mailchimp|convertkit|klaviyo|flodesk|mailerlite/i.test(html);
  f.testimonials = /testimonial|what (my|our) clients say|success stor|reviews?\b|★/i.test(text);
  f.blog = /\/blog\b|\/articles?\b|\/insights\b/i.test(low);
  f.kb = Math.round(html.length / 1024);
  for (const [k, rx] of [['instagram', /instagram\.com\/([A-Za-z0-9_.]{2,30})/i], ['youtube', /youtube\.com\/(@[A-Za-z0-9_.-]+|c\/[^"'\s]+|channel\/[^"'\s]+)/i], ['tiktok', /tiktok\.com\/@([A-Za-z0-9_.]{2,30})/i], ['facebook', /facebook\.com\/([A-Za-z0-9_.-]{2,60})/i], ['linkedin', /linkedin\.com\/(in|company)\/([^"'\s?#]+)/i]]) { const m = rx.exec(html); if (m) f.socials[k] = true; }
  f.emails = uniq((text.match(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,10}/g) || []).map((e) => e.toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/(sentry|wixpress|example|domain\.com|yourmail)/.test(e))).slice(0, 4);
  // gaps = what they are missing (what First Digitals can help with)
  if (!f.video) f.gaps.push('No video on the website');
  if (!f.mobile) f.gaps.push('Not set up for phones');
  if (f.copyright && f.copyright < yr - 1) f.gaps.push('Footer still says ' + f.copyright);
  if (!f.https) f.gaps.push('No https (shows "not secure")');
  if (!f.booking && f.offers.length) f.gaps.push('No booking link for calls');
  if (!f.email_capture) f.gaps.push('No email sign-up');
  if (!f.testimonials) f.gaps.push('No testimonials');
  if (!f.description) f.gaps.push('No search description (weak on Google)');
  if (!f.analytics) f.gaps.push('No analytics / ad tracking');
  if (f.kb > 1500) f.gaps.push('Very heavy page (' + f.kb + ' KB)');
  if (!f.socials.youtube && !f.video) f.signals.push('No YouTube presence');
  if (f.offers.length) f.signals.push('Sells: ' + f.offers.slice(0, 3).join(', '));
  if (f.booking) f.signals.push('Takes calls / bookings');
  if (f.builder) f.signals.push('Built with ' + f.builder);
  let s = 50 + Math.min(30, f.gaps.length * 6);
  if (f.offers.length) s += 12; if (f.booking) s += 5; if (f.status === 'redirected') s -= 5;
  const kn = anyOf(fold([f.title, f.description, f.h1].join(' | ')), icp.keywords_not); if (kn) { f.red_flag = 'Website mentions "' + kn + '"'; s = 0; }
  f.score = Math.max(0, Math.min(100, s));
  return f;
}

// ---------------- enricher ----------------
function enrich(r, f) {
  const out = {};
  const w = f.website || {};
  if (!r.email && (w.emails || []).length) { const best = w.emails.find((e) => r.domain && e.endsWith('@' + r.domain)) || w.emails[0]; out.email = best; out.email_from = 'website'; }
  if (!r.linkedin && f.linkedin && f.linkedin.url) out.linkedin = f.linkedin.url;
  if (!r.company && w.title) out.company = clip(String(w.title).split(/[|–—-]/)[0], 80);
  if (!r.country && r.location) { for (const [name, al] of Object.entries(COUNTRY_ALIAS)) if (al.some((t) => has(fold(r.location), t))) { out.country = name.replace(/\b\w/g, (c) => c.toUpperCase()); break; } }
  return out;
}

// ---------------- Leading AI ----------------
function companyMatches(r, w) {
  const c = fold(r.company).replace(/\b(llc|ltd|inc|co|limited|group|the|company|coaching|consulting)\b/g, '').replace(/[^a-z0-9]/g, '');
  if (!c || c.length < 3 || !w || w.status !== 'ok') return null;
  const hay = fold([w.title, w.h1, r.domain].join(' ')).replace(/[^a-z0-9]/g, '');
  const n = fold(r.name).replace(/[^a-z]/g, '');
  return hay.includes(c) || c.includes(fold(r.domain.split('.')[0]).replace(/[^a-z0-9]/g, '')) || (n.length > 4 && hay.includes(n));
}
// c = candidate { r (record+enriched), pre:{score, why}, li:findings, web:findings, model:{...} }
function leadDecide(c, icp) {
  icp = icp || ICP_DEFAULT; const r = c.r; const li = c.li || {}; const w = c.web || {};
  const why = []; const flags = [];
  if (w.red_flag) return { keep: false, drop: w.red_flag };
  if (icp.must_website && (!r.domain || w.status === 'dead' || w.status === 'parked')) return { keep: false, drop: w.status === 'parked' ? 'website is parked' : 'no working website' };
  if (icp.must_linkedin && !li.url && li.source === 'none') return { keep: false, drop: 'no LinkedIn profile found' };
  if (icp.must_email && !r.email) return { keep: false, drop: 'no email found' };
  if (li.role_match === false && (icp.roles || []).length) return { keep: false, drop: 'LinkedIn shows a different role' };
  if ((li.red_flags || []).includes('Looks like a job seeker, not a buyer')) return { keep: false, drop: 'job seeker' };
  const webDeal = anyOf(fold([w.title, w.description, w.h1, (w.offers || []).join(' ')].join(' | ')), icp.keywords_not);
  if (webDeal) return { keep: false, drop: 'website mentions "' + webDeal + '"' };
  const pre = (c.pre && c.pre.score) || 40; const ls = li.score == null ? 50 : li.score; const ws = w.score == null ? 45 : w.score;
  let score = Math.round(pre * 0.4 + ls * 0.3 + ws * 0.3);
  const cm = companyMatches(r, w); if (cm === false) { flags.push('Company name does not match the website'); score -= 5; }
  if (w.status === 'redirected') flags.push('Website redirects elsewhere');
  if (li.lookup === 'found' && li.source === 'public') flags.push('LinkedIn found by public search: check it is the right person');
  if (!r.email) flags.push('No email yet');
  if (c.model && typeof c.model.adjust === 'number') score += Math.max(-15, Math.min(15, c.model.adjust));
  score = Math.max(0, Math.min(100, score));
  (c.pre && c.pre.why || []).slice(0, 2).forEach((x) => why.push(x));
  (li.signals || []).slice(0, 2).forEach((x) => why.push(x));
  if ((w.gaps || []).length && w.status === 'ok') why.push((w.gaps.length === 1 ? 'Gap: ' : w.gaps.length + ' website gaps, e.g. ') + w.gaps[0].toLowerCase());
  const tier = score >= 75 ? 'A' : score >= 60 ? 'B' : 'C';
  return { keep: true, score, tier, why: uniq(why).slice(0, 5), flags: uniq(flags).slice(0, 4) };
}
// the summary card text: only facts that were found
function summaryOf(c, d) {
  const r = c.r; const li = c.li || {}; const w = c.web || {};
  const who = [r.name || 'This lead', r.title || li.headline ? 'is ' + (r.title || li.headline) : '', r.company ? 'at ' + r.company : '', r.location ? '(' + r.location + ')' : ''].filter(Boolean).join(' ');
  const parts = [who.trim() + '.'];
  const ls = (li.signals || []).slice(0, 2); if (ls.length) parts.push('LinkedIn: ' + ls.join('; ').replace(/\.$/, '') + '.');
  if (w.status === 'ok' || w.status === 'redirected') {
    const bits = []; if ((w.offers || []).length) bits.push('sells ' + w.offers.slice(0, 2).join(' and ')); if ((w.gaps || []).length) bits.push('gaps: ' + w.gaps.slice(0, 2).map((g) => g.toLowerCase()).join(', '));
    parts.push('Website' + (bits.length ? ' ' + bits.join('; ') : ' checked') + '.');
  } else if (w.status === 'none') parts.push('No website on record.');
  else if (w.status) parts.push('Website: ' + w.status + '.');
  parts.push('Fit ' + d.score + '/100.');
  return parts.join(' ');
}

// ---------------- commands (typed or spoken) ----------------
const ROLE_WORDS = [['linkedin', /linked\s*in|linkedin|li researchers?/], ['website', /web\s*site|websites?|site auditors?|web auditors?|scrapers?/], ['icp', /icp|filters?|filtering/], ['enrich', /enrich(er|ers|ment)?|data enrich/]];
const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, a: 1, an: 1 };
function nval(s) { if (s == null) return null; const t = String(s).toLowerCase().replace(/,/g, '').trim(); if (WORDNUM[t] != null) return WORDNUM[t]; const m = /^(\d+(?:\.\d+)?)\s*(k|thousand)?$/.exec(t); if (!m) return null; return Math.round(parseFloat(m[1]) * (m[2] ? 1000 : 1)); }
const NUM = '\\b(\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|a|an)\\b';
const singular = (x) => x.replace(/(ch|sh|x|ss)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1');
function roleIn(s) { for (const [k, rx] of ROLE_WORDS) if (rx.test(s)) return k; return ''; }
function providerIn(s) { return /\b(gpt|openai|chatgpt)\b/.test(s) ? 'openai' : /\b(claude|anthropic)\b/.test(s) ? 'anthropic' : /\b(gemini|google ai)\b/.test(s) ? 'gemini' : /\bgroq\b/.test(s) ? 'groq' : /\bopenrouter\b/.test(s) ? 'openrouter' : ''; }
function splitList(s) { return uniq(String(s).replace(/\b(and|or|plus)\b/gi, ',').split(/[,/]+/).map((x) => clip(x.replace(/^(the|only|just)\s+/i, ''), 60)).filter((x) => x.length > 1)); }

// returns [{ type, ...args }] — an empty list means "not understood"
const ROLEISH = /(founder|owner|ceo|coach|consultant|director|manager|therapist|trainer|speaker|author|creator|agenc|expert|executive|president|partner|marketer|freelancer|realtor|dentist|lawyer|doctor|designer|photographer|influencer|entrepreneur|head of|vp)/;
function parseCommand(text) {
  const out = [];
  const clauses = String(text || '').split(/(?<=[.!?])\s+|\n+|;\s*|\s+then\s+|\s+also\s+/i).map((x) => x.trim()).filter(Boolean);
  for (const raw of clauses) {
    const s = fold(raw).replace(/[.!?]+$/, '').trim(); let m;
    if (!s) continue;
    if (/^(help|what can you do|commands)\b/.test(s)) { out.push({ type: 'help' }); continue; }
    if (/\b(status|progress|how(?:'s| is) (it|the run|everything) going|where are we|update me|report)\b/.test(s) && !/\bset\b/.test(s)) { out.push({ type: 'status' }); continue; }
    if ((m = new RegExp('\\b(?:show|list|give me|see)\\b.*?\\btop\\s+' + NUM + '\\b').exec(s))) { out.push({ type: 'show_top', n: Math.min(50, nval(m[1]) || 10) }); continue; }
    if (/\b(pause|stop|hold|halt)\b/.test(s) && !/\bstop (sending|emailing)/.test(s)) { out.push({ type: 'pause_run' }); continue; }
    if (/\b(resume|continue|unpause|carry on|keep going)\b/.test(s)) { out.push({ type: 'resume_run' }); continue; }
    if ((m = /\b(?:clone|duplicate|copy|replicate)\b(?:\s+(?:this|the))?(?:\s+community)?(?:\s+(?:as|named|called)\s+["']?([^"']+?)["']?)?(?:\s+(in parallel|parallel|to split|split))?$/.exec(s)) || (/\b(?:clone|duplicate|replicate)\b/.test(s) && (m = [s, '', /parallel|split|same run|same data/.test(s) ? 'parallel' : '']))) { out.push({ type: 'clone_community', name: m[1] ? clip(raw.replace(/^.*?\b(?:as|named|called)\s+/i, '').replace(/\s+(in parallel|parallel|to split|split).*$/i, '').replace(/["'.]/g, ''), 60) : '', mode: m[2] || /parallel|split|same run|same data/.test(s) ? 'parallel' : 'copy' }); continue; }
    if ((m = /\b(?:create|make|start|add|open|set up)\s+(?:a\s+)?(?:new\s+)?community\b(?:\s+(?:called|named|for))?\s*["']?([^"']*)["']?/.exec(s))) { const name = clip(raw.replace(/^.*?\bcommunity\b\s*(?:called|named|for)?\s*/i, '').replace(/["'.]/g, ''), 60); out.push({ type: 'create_community', name: name || '' }); continue; }
    if ((m = new RegExp('\\b(?:target|shortlist|aim for|narrow (?:it )?(?:down )?to|give me|get me|find)\\b\\s*(?:of|to|is)?\\s*(?:about|around|~)?\\s*' + NUM + '\\s*(?:pure |qualified |high[- ]intent |good |best )*(?:leads?|prospects?|clients?)?').exec(s)) && !/agents?/.test(s) && /lead|prospect|client|target|shortlist/.test(s)) { out.push({ type: 'set_target', n: nval(m[1]) }); continue; }
    if ((m = new RegExp('\\b(?:research )?pool\\b.*?' + NUM).exec(s))) { out.push({ type: 'set_pool', n: nval(m[1]) }); continue; }
    const prov = providerIn(s);
    if ((prov || /\b(built[- ]?in|free)\b|\b(external|outside|my own) (agent|ai)s?\b/.test(s)) && /\b(use|switch|run|power|set|make)\b/.test(s)) {
      const target = /leading ai|lead ai|leader|supervisor/.test(s) ? 'lead' : roleIn(s) || (/\b(all|every|everything|everyone)\b/.test(s) ? 'all' : 'all');
      const engine = prov ? 'model' : /external|outside|my own/.test(s) ? 'external' : 'builtin';
      out.push({ type: 'set_engine', role: target, engine, provider: prov || '' }); continue;
    }
    if (/\bagents?\b|\bresearchers?\b|\bauditors?\b|\bscrapers?\b|\bfilters?\b|\benrichers?\b/.test(s) && (m = new RegExp('\\b(add|remove|drop|use|set|put|give|deploy|assign|need|want)\\b[^\\d]*?' + NUM + '\\s*(?:more\\s+)?(?:\\w+\\s+){0,3}').exec(s) || new RegExp('(?:set|put|make|change)\\s+(?:the\\s+)?(?:\\w+\\s+){0,3}(?:agents?|researchers?|auditors?)\\s+(?:to|at)\\s+' + NUM).exec(s))) {
      const role = roleIn(s); const verb = m[1] && /^[a-z]+$/.test(m[1]) && isNaN(Number(m[1])) && !WORDNUM[m[1]] ? m[1] : 'set';
      const n = nval(m[2] != null ? m[2] : m[1]);
      if (role && n != null) { out.push({ type: 'set_agents', role, n, mode: /remove|drop/.test(verb) ? 'remove' : /add|more|deploy|give/.test(verb) || /\bmore\b/.test(s) ? 'add' : 'set' }); continue; }
    }
    if (/\b(start|run|begin|launch|kick off|go)\b/.test(s) && /\b(run|pipeline|scouting|scout|research|it|now|processing|filtering|the agents)\b|^(go|start|run)$/.test(s)) { out.push({ type: 'start_run' }); continue; }
    // ICP changes
    if ((m = /\b(?:only|just|target|focus on|look for|find|want|keep)\s+(?:only\s+)?(?:leads\s+who are\s+|people who are\s+)?(.+?)\s+(?:in|from|based in|located in)\s+(.+)$/.exec(s)) && ROLEISH.test(m[1]) && !/\bagents?\b/.test(m[1])) { out.push({ type: 'icp', set: { roles: splitList(m[1]).map(singular), countries: splitList(m[2]) } }); continue; }
    if ((m = /\b(?:only|just|focus on|target|limit to|restrict to)\b\s+(?:leads\s+|people\s+|prospects\s+)?(?:in|from|based in|located in)\s+(.+)$/.exec(s)) || (m = /\bcountr(?:y|ies)\s*(?:is|are|:|=|to)?\s*(.+)$/.exec(s))) { out.push({ type: 'icp', set: { countries: splitList(m[1]) } }); continue; }
    if ((m = /\b(?:exclude|skip|ignore|no|remove|drop|avoid|not)\b\s+(?:any\s+)?(?:leads?\s+(?:from|that are)\s+|people who are\s+)?(.+)$/.exec(s)) && !/\bemail\b|\bwebsite\b|\blinkedin\b/.test(s)) { out.push({ type: 'icp', add: { keywords_not: splitList(m[1]) } }); continue; }
    if ((m = /\b(?:roles?|titles?|job titles?)\s*(?:are|is|:|=|should be)?\s*(.+)$/.exec(s)) || (m = /\b(?:target|focus on|look for|find|want|only)\s+(?:only\s+)?((?:[a-z-]+\s*){0,4}(?:founders?|owners?|ceos?|coaches?|consultants?|directors?|managers?|therapists?|trainers?|speakers?|authors?|creators?|agencies|experts?|executives?|presidents?|partners?)(?:\s*(?:,|and|or)\s*[a-z -]+)*)$/.exec(s))) { out.push({ type: 'icp', set: { roles: splitList(m[1]).map(singular) } }); continue; }
    if ((m = /\b(?:industr(?:y|ies)|niches?|sectors?)\s*(?:are|is|:|=|should be)?\s*(.+)$/.exec(s))) { out.push({ type: 'icp', set: { industries: splitList(m[1]) } }); continue; }
    if ((m = /\b(?:keywords?|mentions?|talks? about)\s*(?:are|is|:|=)?\s*(.+)$/.exec(s))) { out.push({ type: 'icp', add: { keywords: splitList(m[1]) } }); continue; }
    if ((m = /\bmust (?:have|include)\s+(?:an?\s+)?(website|linkedin|email)/.exec(s))) { out.push({ type: 'icp', set: { ['must_' + m[1]]: true } }); continue; }
    if ((m = /\b(?:don'?t|do not|no need to)\s+(?:need|require)\s+(?:an?\s+)?(website|linkedin|email)/.exec(s))) { out.push({ type: 'icp', set: { ['must_' + m[1]]: false } }); continue; }
    if ((m = /\b(?:company size|employees?|team size|size)\b.*?(\d+)\s*(?:-|to|–)\s*(\d+)/.exec(s))) { out.push({ type: 'icp', set: { size_min: Number(m[1]), size_max: Number(m[2]) } }); continue; }
    if ((m = /\b(?:under|less than|fewer than|below|max(?:imum)?)\s*(\d+)\s*(?:employees|staff|people)/.exec(s))) { out.push({ type: 'icp', set: { size_max: Number(m[1]) } }); continue; }
    if ((m = /\bactive\b.*?(?:last|past)\s*(\d+)\s*(day|week|month)/.exec(s))) { out.push({ type: 'icp', set: { active_days: Number(m[1]) * (m[2] === 'week' ? 7 : m[2] === 'month' ? 30 : 1) } }); continue; }
    if ((m = /\b(?:at least|minimum|min|over|more than)\s*(\d[\d,]*\s*k?)\s*followers/.exec(s))) { out.push({ type: 'icp', set: { min_followers: nval(m[1]) } }); continue; }
    if (/\b(only )?decision makers?\b/.test(s)) { out.push({ type: 'icp', set: { decision_makers: true } }); continue; }
  }
  return out;
}

module.exports = { clip, fold, uniq, num, normRecord, fieldOf, domainOf, liSlug, dupKeys, ICP_DEFAULT, cleanIcp, icpEmpty, prefilter, seniorityOf, postAgeDays, linkedinFindings, websiteFindings, enrich, leadDecide, summaryOf, parseCommand, companyMatches, topicsOf, FIELD_OF };
