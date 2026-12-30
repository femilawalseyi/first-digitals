'use strict';
// ============================================================
// Research (Task 61): the coach scouting pipeline from uploads/self_hosted_tool_spec.md, built in.
//
//   1. Find Instagram profiles by keyword + location (web search of instagram.com: free Bing first,
//      then the Browser's Google/Tavily keys, then DuckDuckGo). The result snippets already carry
//      followers / following / posts, the display name and the start of the bio.
//   2. Website: the bio link when Instagram answers (or Apify, if a token is added), otherwise a web search
//      for the handle, confirmed by opening the site and finding a link back to that Instagram.
//      Link-in-bio pages (Linktree, Beacons, Stan...) are opened and followed.
//   3. Activity: minimum followers and posts.
//   4. LinkedIn: a link on their website, or a search of linkedin.com/in for the person's name.
//   5. Email: homepage + contact/about pages (mailto, plain text, Cloudflare-protected, "name [at] site"),
//      the Instagram business email, and Hunter.io if a key is added.
//
// Everything is free by default. Runs are stored per Leads System space (F.scout.runs) and move forward
// in small steps (the open page, the AI's calls and the engine's ticks), so they work on Vercel.
// ============================================================

const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|linkedin\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|youtu\.be|pinterest\.[a-z.]+|threads\.net|snapchat\.com|whatsapp\.com|wa\.me|t\.me|telegram\.me|reddit\.com|quora\.com|spotify\.com|apple\.com|podcasts\.google\.com|soundcloud\.com|medium\.com|substack\.com|tumblr\.com|vimeo\.com|twitch\.tv|discord\.gg|discord\.com)$/i;
const HUB = /(^|\.)(linktr\.ee|linktree\.com|beacons\.ai|stan\.store|bio\.link|lnk\.bio|msha\.ke|campsite\.bio|linkin\.bio|tap\.bio|hoo\.be|komi\.io|snipfeed\.co|solo\.to|carrd\.co|withkoji\.com|later\.com|linkpop\.com|allmylinks\.com|direct\.me|flowcode\.com|koji\.to|taplink\.cc|milkshake\.app|link\.me|bento\.me|lnk\.to|liinks\.co|contactinbio\.com|linkr\.bio|instabio\.cc|heylink\.me|linkbio\.co)$/i;
const NOISE = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|wikipedia\.org|wikimedia\.org|yelp\.[a-z.]+|tripadvisor\.[a-z.]+|thumbtack\.com|bark\.com|noomii\.com|psychologytoday\.com|lifecoach-directory\.org\.uk|coach-directory|clutch\.co|glassdoor\.[a-z.]+|indeed\.[a-z.]+|crunchbase\.com|zoominfo\.com|rocketreach\.co|signalhire\.com|apollo\.io|imdb\.com|amazon\.[a-z.]+|ebay\.[a-z.]+|eventbrite\.[a-z.]+|meetup\.com|gstatic\.com|picuki\.com|imginn\.com|picnob\.com|dumpor\.com|greatfon\.com|inflact\.com|storiesig\.|social-searcher|socialblade\.com|hypeauditor\.com|starngage\.com|influencer|feedspot\.com|upwork\.com|fiverr\.com|mapquest\.com|manta\.com|yellowpages|bbb\.org|trustpilot\.com|alignable\.com|nextdoor\.com|patch\.com|issuu\.com|scribd\.com|slideshare\.net|goodreads\.com|audible\.|calendly\.com|acuityscheduling\.com|paypal\.|venmo\.|cash\.app|gofundme\.com|patreon\.com|etsy\.com|shopify\.com|gravatar\.com|about\.me|wix\.com|squarespace\.com|wordpress\.com|weebly\.com|blogspot\.com|godaddy\.com|canva\.site|notion\.site)$/i;
const RESERVED = new Set(['p', 'reel', 'reels', 'explore', 'popular', 'stories', 'tv', 'accounts', 'about', 'developer', 'legal', 'directory', 'tags', 'locations', 'web', 'direct', 'share', 'challenge', 'privacy', 'terms', 'press', 'api', 'static', 'oauth', 'emails', 'session', 'login', 'signup', 'download', 'lite', 'topics', 'blog', 'help', 'invites', 'ar', 'music', 'audio', '_u', '_n']);
const BAD_MAIL = /(^|[.@])(example\.(com|org|net)|domain\.com|email\.com|yourdomain|yoursite|yourname|mysite\.com|test\.com|sentry\.io|sentry-next\.wixpress\.com|wixpress\.com|wix\.com|squarespace\.com|godaddy\.com|mailchimp\.com|cloudflare\.com|schema\.org|w3\.org|jquery|bootstrap|googleapis|gstatic\.com|shopify\.com|sentry\.|ingest\.|placeholder|company\.com|website\.com|address\.com|mail\.com\.au$)/i;
const ROLE = /^(info|admin|support|sales|contact|hello|hi|office|team|help|billing|enquiries|inquiries|marketing|webmaster|postmaster|bookings?|booking|studio|mail|general|reception|care|service|customerservice|accounts)@/i;
const PERSONAL_HOSTS = /@(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|protonmail|proton|zoho|gmx|yandex|mail)\.[a-z.]+$/i;
const NOT_A_NAME = /\b(coach|coaching|coaches|life|official|the|llc|ltd|inc|studio|academy|institute|center|centre|club|school|team|group|agency|co|company|consulting|consultancy|wellness|fitness|health|healing|therapy|therapist|mindset|business|success|nyc|la|uk|usa|global|world|podcast|show|tv|media|brand|shop|store|mentor|mentoring|program|method|lab|labs|hq|daily|tips|motivation|leadership|career|careers|money|love|dating|relationship|relationships|mindfulness|yoga|nutrition|spiritual|spirit|soul|life's|lifestyle|transformation|empowerment|women|men|mom|moms|mama|dad|online|virtual|certified|executive|holistic|integrative|intuitive|energy|confidence|growth|living|living's|inspiration|inspire|midlife|motivational|speaker|author|founder|ceo|creator|expert|specialist|strategist|trainer|guide|consultant|counselor|counsellor|advisor|healer|teacher|educator|doula|nutritionist|dietitian|psychologist|new|york|city|san|los|angeles|london|beach|county|north|south|east|west|real|estate|hair|beauty|skin|art|arts|design|photo|photography|travel|food|kitchen|home|house|church|ministries|ministry|foundation|network|collective|society|association|official|page|account|fan|fans)\b/i;
const LOC_SYN = { 'new york': ['nyc', 'ny', 'manhattan', 'brooklyn'], 'los angeles': ['la', 'l.a.', 'socal'], 'san francisco': ['sf', 'bay area'], 'united states': ['usa', 'us', 'america'], 'united kingdom': ['uk', 'britain', 'england'], london: ['ldn'], toronto: ['gta'], 'washington dc': ['dc', 'd.c.'], australia: ['aus'], 'new zealand': ['nz'], dubai: ['uae'], 'united arab emirates': ['uae', 'dubai'] };

const clip = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const lc = (v) => String(v || '').toLowerCase();
const fold = (v) => lc(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', middot: '·', bull: '•', ndash: '–', mdash: '—' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; } catch (_) { return ''; } }
    return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
  });
}
const text = (h) => decode(String(h || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./i, '').toLowerCase(); } catch (_) { return ''; } }
function rootOf(u) { try { const x = new URL(u); return `${x.protocol}//${x.host}/`; } catch (_) { return ''; } }
function num(v) { // "8,069" "7.6K" "1.2M" "12 mil" -> number
  const s = String(v || '').trim().toLowerCase().replace(/\s/g, ''); const m = /^([\d.,]+)([km]|mil|million|thousand)?$/.exec(s); if (!m) return null;
  let n = m[2] ? parseFloat(m[1].replace(/,/g, '.').replace(/\.(?=.*\.)/g, '')) : parseFloat(m[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  if (m[2] === 'k' || m[2] === 'thousand') n *= 1e3; else if (m[2] === 'm' || m[2] === 'mil' || m[2] === 'million') n *= 1e6;
  return Math.round(n);
}
function handleFrom(u) {
  const m = /^https?:\/\/(?:[a-z]+\.)?instagram\.com\/([A-Za-z0-9_.]{1,30})\/?(?:[?#].*)?$/i.exec(String(u || '').trim());
  if (!m) return '';
  const h = m[1].replace(/\.+$/, '').toLowerCase();
  return RESERVED.has(h) || /^\d+$/.test(h) ? '' : h;
}
function cleanHandle(v) {
  const s = String(v || '').trim();
  const fromUrl = handleFrom(/^https?:/i.test(s) ? s : (/instagram\.com/i.test(s) ? 'https://' + s.replace(/^\/+/, '') : ''));
  if (fromUrl) return fromUrl;
  const h = s.replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_.]{1,30}$/.test(h) && !RESERVED.has(h) ? h : '';
}
// pull what an Instagram search result tells us
function parseIgResult(r) {
  const handle = handleFrom(r.url); if (!handle) return null;
  const t = decode(r.title || ''); const sn = decode(r.snippet || '');
  const all = t + ' ' + sn;
  const cnt = (word) => { const m = new RegExp('([\\d][\\d.,]*\\s*[KkMm]?)\\s+' + word, 'i').exec(all); return m ? num(m[1]) : null; };
  let name = ''; const nm = /^(.*?)\s*\(@[A-Za-z0-9_.]+\)/.exec(t) || /-\s*(.*?)\s*\(@[A-Za-z0-9_.]+\)/.exec(sn);
  if (nm) name = nm[1].replace(/^.*?Posts\s*-\s*/i, '').replace(/^See Instagram photos and videos from\s*/i, '').trim();
  let bio = ''; const bm = /on Instagram:\s*["“](.*?)(?:["”]|…|\.\.\.|$)/i.exec(sn); if (bm) bio = bm[1];
  return { handle, ig_url: `https://www.instagram.com/${handle}/`, name: clip(name, 120), bio: clip(bio, 300), followers: cnt('Followers?'), following: cnt('Following'), posts: cnt('Posts?'), snippet: clip(sn, 400), title: clip(t, 200) };
}
// "Erin | Life Coach | NYC" -> { first: 'Erin', last: '' } ; "Jane Doe Coaching" -> Jane Doe ; brands -> null
function personName(display, bio) {
  const segs = String(display || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').split(/\s*[|•·\-–—:,/]\s*|\s+\|\s+/).map((s) => s.trim()).filter(Boolean);
  const isWordName = (w) => /^[A-Z][a-zà-ÿ'’]+(?:-[A-Z][a-zà-ÿ'’]+)?$/.test(w) && !NOT_A_NAME.test(w);
  for (let i = 0; i < segs.length; i++) {
    let words = segs[i].replace(/\b(Dr|Mrs|Mr|Ms|Coach)\.?\s+/g, '').split(/\s+/).filter(Boolean);
    while (words.length > 1 && NOT_A_NAME.test(words[words.length - 1])) words.pop(); // "Jane Doe Coaching" -> Jane Doe
    if (words.length >= 2 && words.length <= 3 && words.every(isWordName)) return { first: words[0], last: words.slice(1).join(' ') };
    if (i === 0 && words.length === 1 && isWordName(words[0]) && words[0].length > 2) return { first: words[0], last: '' }; // "Erin | Life Coach"
  }
  const b = /\b(?:I'm|I am|Hi,? I'm|my name is)\s+([A-Z][a-z]+)(?:\s+([A-Z][a-z]+))?/.exec(String(bio || ''));
  if (b && !NOT_A_NAME.test(b[1])) return { first: b[1], last: b[2] && !NOT_A_NAME.test(b[2]) ? b[2] : '' };
  return null;
}
function locTokens(loc) {
  const base = fold(loc).split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
  const out = new Set(base);
  base.forEach((b) => (LOC_SYN[b] || []).forEach((x) => out.add(x)));
  return [...out].filter((x) => x.length >= 2);
}
function hasLoc(hay, toks) {
  if (!toks.length) return true;
  const h = ' ' + fold(hay).replace(/[^a-z0-9.]+/g, ' ') + ' ';
  return toks.some((t) => (t.length <= 3 ? h.includes(' ' + t.replace(/[^a-z0-9.]+/g, ' ').trim() + ' ') : h.includes(t.replace(/[^a-z0-9.]+/g, ' ').trim())));
}
// emails on a page: mailto, plain text, Cloudflare protection, "name [at] site [dot] com"
function cfDecode(hex) { try { const k = parseInt(hex.slice(0, 2), 16); let s = ''; for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k); return s; } catch (_) { return ''; } }
function emailsIn(html) {
  const out = new Set(); const add = (e) => { e = lc(decodeURIComponent(String(e || '').trim())).replace(/^mailto:/, '').split('?')[0].replace(/[.,;:)]+$/, ''); if (/^[a-z0-9._%+\-]{1,64}@[a-z0-9.\-]{1,120}\.[a-z]{2,12}$/.test(e) && !/\.(png|jpe?g|gif|webp|svg|css|js|ico|mp4|pdf)$/.test(e) && !BAD_MAIL.test(e) && !/^(u00|x22|%)/.test(e)) out.add(e); };
  const h = String(html || '');
  let m; const re1 = /mailto:([^"'?\s>]+)/gi; while ((m = re1.exec(h))) { try { add(m[1]); } catch (_) {} }
  const re2 = /data-cfemail=["']([0-9a-f]+)["']/gi; while ((m = re2.exec(h))) add(cfDecode(m[1]));
  const re3 = /\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/gi; while ((m = re3.exec(h))) add(cfDecode(m[1]));
  const t = text(h);
  (t.match(/[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,120}\.[A-Za-z]{2,12}/g) || []).forEach(add);
  const re4 = /([A-Za-z0-9._%+\-]{2,64})\s*[[(]\s*at\s*[\])]\s*([A-Za-z0-9\-]{2,63})\s*(?:[[(]\s*dot\s*[\])]|\.)\s*([A-Za-z]{2,12})/gi; while ((m = re4.exec(t))) add(`${m[1]}@${m[2]}.${m[3]}`);
  return [...out];
}
function rankEmails(list, site, person) {
  const host = hostOf(site).replace(/^www\./, ''); const base = host.split('.').slice(-2).join('.');
  const first = fold(person && person.first);
  return [...new Set(list)].map((e) => {
    const d = e.split('@')[1]; let s = 0;
    if (base && (d === host || d.endsWith('.' + base) || d === base)) s += 6;
    else if (PERSONAL_HOSTS.test(e)) s += 3;
    if (!ROLE.test(e)) s += 2;
    if (first && e.startsWith(first)) s += 2;
    if (/^(no-?reply|donotreply|privacy|legal|abuse|dmca|press|media|jobs|careers|unsubscribe)@/.test(e)) s -= 8;
    return { e, s };
  }).filter((x) => x.s > -4).sort((a, b) => b.s - a.s).map((x) => x.e);
}
function linksIn(html, base) {
  const out = []; const re = /<a\b[^>]*\bhref\s*=\s*("([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(String(html || ''))) && out.length < 600) {
    let u = decode(m[2] != null ? m[2] : m[3]); if (!u || /^(#|javascript:|mailto:|tel:|sms:)/i.test(u)) continue;
    try { u = new URL(u, base).toString(); } catch (_) { continue; }
    if (!/^https?:/i.test(u)) continue;
    out.push({ u, t: clip(text(m[4]), 80) });
  }
  return out;
}

module.exports = function createScout(deps) {
  const { readStore, mutateStore, G, W, uid, iso, keysOf } = deps;
  const tools = () => (deps.app && deps.app.locals.fdWebTools) || {};
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
  async function get(u, o = {}) {
    const f = tools().safeFetch; if (!f) throw new Error('Web tools are not ready.');
    const r = await f(u, Object.assign({ ua: UA, timeout: o.timeout || 7000, maxBytes: o.maxBytes || 1572864, headers: Object.assign({ 'Accept-Language': 'en' }, o.headers || {}) }, o.method ? { method: o.method, body: o.body } : {}));
    return { status: r.status, url: r.url, type: r.type, html: /html|xml|text|json/.test(r.type || 'text/html') ? r.body.toString('utf8') : '' };
  }
  const cache = new Map();
  const remember = async (k, ms, fn) => { const c = cache.get(k); if (c && Date.now() - c.t < ms) return c.v; const v = await fn(); if (v && (!Array.isArray(v.results) || v.results.length)) { cache.set(k, { t: Date.now(), v }); if (cache.size > 500) cache.delete(cache.keys().next().value); } return v; };

  // ---------- web search: Bing (free) -> Google/Tavily keys -> DuckDuckGo (free) ----------
  let bingBlockedUntil = 0; let ddgBlockedUntil = 0;
  async function bing(q, page) {
    if (Date.now() < bingBlockedUntil) return null;
    const r = await get(`https://www.bing.com/search?q=${encodeURIComponent(q)}&first=${1 + 10 * (page - 1)}&setlang=en&safeSearch=Moderate`, { timeout: 8000 });
    if (r.status !== 200 || !r.html) { bingBlockedUntil = Date.now() + 10 * 60000; return null; }
    const blocks = r.html.split(/<li class="b_algo"/).slice(1);
    if (!blocks.length) { if (/captcha|challenge|unusual traffic/i.test(r.html) && !/b_no\b|There are no results/i.test(r.html)) bingBlockedUntil = Date.now() + 10 * 60000; return { engine: 'Bing', results: [], blocked: Date.now() < bingBlockedUntil }; }
    const results = [];
    for (const b of blocks) {
      const m = /<h2[^>]*>\s*<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i.exec(b); if (!m) continue;
      let u = decode(m[1]); const enc = /[?&]u=a1([^&]+)/.exec(u);
      if (enc) { try { u = Buffer.from(enc[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch (_) {} }
      if (!/^https?:\/\//i.test(u)) continue;
      const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(b) || /<div class="b_caption"[^>]*>([\s\S]*?)<\/div>/i.exec(b);
      results.push({ title: text(m[2]), url: u, snippet: p ? text(p[1]) : '' });
    }
    // from server addresses Bing sometimes answers with unrelated pages: drop those
    const toks = fold(q.replace(/site:\S+/gi, ' ').replace(/["()]/g, ' ')).split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !/^(instagram|https?|www|com)$/.test(t));
    if (toks.length && results.length && !results.some((x) => { const hay = fold(x.url + ' ' + x.title + ' ' + x.snippet).replace(/[^a-z0-9]+/g, ' '); const sq = hay.replace(/ /g, ''); return toks.some((t) => hay.includes(t) || sq.includes(t)); })) return { engine: 'Bing', results: [], junk: true };
    return { engine: 'Bing', results };
  }
  async function ddg(q, page) {
    if (Date.now() < ddgBlockedUntil || page > 1) return null;
    const r = await get('https://html.duckduckgo.com/html/', { method: 'POST', body: 'q=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 8000 });
    if (r.status !== 200) { ddgBlockedUntil = Date.now() + 15 * 60000; return null; }
    const results = []; const re = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/gi; let m;
    while ((m = re.exec(r.html))) { let u = decode(m[1]); const x = /uddg=([^&]+)/.exec(u); if (x) u = decodeURIComponent(x[1]); if (/^\/\//.test(u)) u = 'https:' + u; if (/^https?:/.test(u)) results.push({ title: text(m[2]), url: u, snippet: text(m[3] || '') }); }
    return { engine: 'DuckDuckGo', results };
  }
  async function keyed(q, page) {
    const ws = tools().webSearch; if (!ws) return null;
    try { const r = await ws(q, page); return r && r.results ? { engine: r.engine, results: r.results } : null; } catch (e) { if (e && (e.status === 412)) return null; throw e; }
  }
  async function search(q, page = 1) {
    return remember(`s:${q}:${page}`, 30 * 60000, async () => {
      const errors = [];
      for (const fn of [bing, keyed, ddg]) {
        try { const r = await fn(q, page); if (r && r.results.length) return r; if (r && fn === bing && !r.blocked && !r.junk) return r; } catch (e) { errors.push(e.message || String(e)); }
      }
      return { engine: 'none', results: [], error: errors[0] || 'The free search engines are busy right now. Add a Serper or Tavily key in Browser → Settings for steadier results.' };
    });
  }

  // ---------- Instagram profile (when it answers), Apify (optional) ----------
  let igBlockedUntil = 0;
  async function igProfile(handle) {
    if (Date.now() < igBlockedUntil) return null;
    try {
      const r = await get(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(handle)}`, { timeout: 5000, headers: { 'x-ig-app-id': '936619743392459', Accept: 'application/json', Referer: 'https://www.instagram.com/' } });
      let j = null; try { j = JSON.parse(r.html); } catch (_) {}
      const u = j && j.data && j.data.user;
      if (r.status !== 200 || !u) { igBlockedUntil = Date.now() + 30 * 60000; return null; }
      const links = (u.bio_links || []).map((b) => b.url).filter(Boolean);
      return { name: u.full_name || '', bio: u.biography || '', website: u.external_url || links[0] || '', followers: (u.edge_followed_by || {}).count, following: (u.edge_follow || {}).count, posts: (u.edge_owner_to_timeline_media || {}).count, email: u.business_email || '', category: u.category_name || '', private: !!u.is_private };
    } catch (_) { igBlockedUntil = Date.now() + 30 * 60000; return null; }
  }
  async function apifyProfiles(token, handles, ms) {
    if (!token || !handles.length || ms < 8000) return {};
    try {
      const f = tools().safeFetch;
      const r = await f(`https://api.apify.com/v2/acts/apify~instagram-profile-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=${Math.max(5, Math.floor(ms / 1000) - 3)}`, { method: 'POST', body: { usernames: handles }, accept: 'application/json', timeout: ms, maxBytes: 4 * 1048576 });
      let j = []; try { j = JSON.parse(r.body.toString('utf8')); } catch (_) {}
      const out = {};
      (Array.isArray(j) ? j : []).forEach((u) => { if (!u || !u.username) return; out[lc(u.username)] = { name: u.fullName || '', bio: u.biography || '', website: u.externalUrl || '', followers: u.followersCount, following: u.followsCount, posts: u.postsCount, email: u.businessEmail || u.publicEmail || '', category: u.businessCategoryName || '', private: !!u.private }; });
      return out;
    } catch (_) { return {}; }
  }
  async function hunter(key, domain, person) {
    if (!key || !domain) return [];
    try {
      const f = tools().safeFetch;
      const url = person && person.first && person.last
        ? `https://api.hunter.io/v2/email-finder?domain=${encodeURIComponent(domain)}&first_name=${encodeURIComponent(person.first)}&last_name=${encodeURIComponent(person.last)}&api_key=${encodeURIComponent(key)}`
        : `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&limit=5&api_key=${encodeURIComponent(key)}`;
      const r = await f(url, { accept: 'application/json', timeout: 8000 });
      const j = JSON.parse(r.body.toString('utf8') || '{}'); const d = j.data || {};
      if (d.email) return [lc(d.email)];
      return (d.emails || []).sort((a, b) => (b.confidence || 0) - (a.confidence || 0)).map((x) => lc(x.value)).filter(Boolean);
    } catch (_) { return []; }
  }

  // ---------- websites ----------
  const pageCache = new Map();
  async function page(u, ms) {
    const k = u.replace(/#.*$/, ''); const c = pageCache.get(k); if (c && Date.now() - c.t < 20 * 60000) return c.v;
    let v = null;
    const lim = Math.max(2500, Math.min(7000, ms || 7000)); let tm;
    try { // a hard limit too: some servers accept the connection and then never answer
      const r = await Promise.race([get(u, { timeout: lim }), new Promise((_, rej) => { tm = setTimeout(() => rej(new Error('slow')), lim + 300); })]);
      if (r.status < 400 && r.html) v = { url: r.url, html: r.html.slice(0, 900000) };
    } catch (_) {} finally { clearTimeout(tm); }
    pageCache.set(k, { t: Date.now(), v }); if (pageCache.size > 300) pageCache.delete(pageCache.keys().next().value);
    return v;
  }
  const linksToIg = (html, handle) => new RegExp('instagram\\.com/' + handle.replace(/\./g, '\\.') + '(?![A-Za-z0-9_.])', 'i').test(html);
  const squash = (v) => fold(v).replace(/[^a-z0-9]/g, '');
  // a link-in-bio page: its outbound links and emails
  async function readHub(u, ms) {
    const p = await page(u, ms); if (!p) return { site: '', emails: [], links: [] };
    const links = linksIn(p.html, p.url).map((l) => l.u).filter((x) => { const h = hostOf(x); return h && !HUB.test(h) && !SOCIAL.test(h) && !NOISE.test(h); });
    // Linktree keeps links in its JSON too
    (p.html.match(/"url":"(https?:[^"]+)"/g) || []).forEach((m) => { const x = m.slice(7, -1).replace(/\\u002F/g, '/').replace(/\\\//g, '/'); const h = hostOf(x); if (h && !HUB.test(h) && !SOCIAL.test(h) && !NOISE.test(h)) links.push(x); });
    return { site: links[0] ? rootOf(links[0]) : '', emails: emailsIn(p.html), links: [...new Set(links)].slice(0, 20) };
  }
  // coaches usually own <their handle>.com: try a few and keep one that links back to the account
  function guessDomains(handle) {
    const b = String(handle || '').toLowerCase().replace(/[._]/g, ''); if (b.length < 5) return [];
    const bases = [b];
    ['the', 'its', 'iam', 'im', 'official', 'real', 'coach'].forEach((x) => { if (b.startsWith(x) && b.length - x.length >= 5) bases.push(b.slice(x.length)); });
    ['official', 'uk', 'us', 'co'].forEach((x) => { if (b.endsWith(x) && b.length - x.length >= 5) bases.push(b.slice(0, -x.length)); });
    const out = []; bases.forEach((x) => ['.com', '.co', '.co.uk', '.net', '.coach'].forEach((t) => out.push(x + t)));
    return [...new Set(out)].slice(0, 10);
  }
  async function guessSite(c, person, kw, until) {
    if (!c.handle || Date.now() > until - 4500) return null;
    const ds = guessDomains(c.handle); if (!ds.length) return null;
    const ms = Math.min(4500, until - Date.now() - 1500);
    const pages = new Array(ds.length).fill(null);
    const strong = (p) => p && linksToIg(p.html, c.handle) && !SOCIAL.test(hostOf(p.url)) && !HUB.test(hostOf(p.url));
    // stop as soon as one links back to the account
    const hit = await new Promise((res) => { let left = ds.length; ds.forEach((d, i) => page('https://' + d + '/', ms).then((p) => { pages[i] = p; if (strong(p)) res(p); if (--left === 0) res(null); })); });
    if (hit) return { url: rootOf(hit.url), how: 'their own domain (links to their Instagram)', page: hit };
    if (person && person.first && person.last) {
      const kt = fold(kw).split(/\s+/).filter((t) => t.length > 3);
      for (let i = 0; i < ds.length; i++) { const p = pages[i]; if (!p) continue; const ttl = fold((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(p.html) || [])[1] || ''); const body = fold(text(p.html.slice(0, 200000))); if (ttl.includes(fold(person.first)) && ttl.includes(fold(person.last)) && (!kt.length || kt.some((t) => body.includes(t))) && !/for sale|domain|parked/i.test(ttl)) return { url: rootOf(p.url), how: 'their own domain (name matches)', page: p }; }
    }
    return null;
  }
  // a web address written in the bio ("book a call: janecoach.com")
  function siteInBio(bio) {
    const m = String(bio || '').match(/\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]{3,}\.(?:com|co|net|org|io|coach|life|me|uk|co\.uk|ca|com\.au|us)(?:\/[^\s"]*)?)\b/i);
    if (!m) return '';
    const u = /^https?:/i.test(m[1]) ? m[1] : 'https://' + m[1]; const h = hostOf(u);
    return h && !SOCIAL.test(h) && !NOISE.test(h) ? u : '';
  }
  // find (and confirm) the website of an Instagram account
  async function findWebsite(c, kw, until) {
    const qs = [`"instagram.com/${c.handle}"`, `"@${c.handle}" ${kw || ''}`.trim()];
    if (c.name && c.name.length > 3) qs.push(`"${c.name.replace(/"/g, '')}" ${kw || ''}`.trim());
    const cands = []; const seen = new Set();
    for (const q of qs) {
      if (Date.now() > until - 6000 || cands.length >= 4) break;
      const r = await search(q).catch(() => null);
      for (const x of (r && r.results) || []) {
        const h = hostOf(x.url); if (!h || seen.has(h) || SOCIAL.test(h) || NOISE.test(h)) continue;
        seen.add(h); cands.push({ url: HUB.test(h) ? x.url : rootOf(x.url), hub: HUB.test(h), h });
        if (cands.length >= 4) break;
      }
    }
    if (!cands.length || Date.now() > until - 3000) return null;
    const ms = Math.min(7000, until - Date.now() - 1000);
    const pages = await Promise.all(cands.map((x) => page(x.url, ms)));
    const hc = squash(c.handle).replace(/^(the|its|im|iam)/, '');
    for (let i = 0; i < cands.length; i++) {
      const p = pages[i]; if (!p) continue;
      if (linksToIg(p.html, c.handle)) {
        if (cands[i].hub) { const hub = await readHub(cands[i].url, ms); if (hub.site) return { url: hub.site, how: 'link page', hub }; continue; }
        return { url: rootOf(p.url), how: 'links to their Instagram', page: p };
      }
    }
    for (let i = 0; i < cands.length; i++) {
      const p = pages[i]; if (!p || cands[i].hub) continue;
      const d = squash(cands[i].h.split('.').slice(0, -1).join(''));
      if (hc.length >= 5 && d.length >= 5 && (d.includes(hc) || hc.includes(d))) return { url: rootOf(p.url), how: 'name matches', page: p };
    }
    return null;
  }
  // emails (and LinkedIn link) from a website: homepage + contact / about pages
  async function siteContacts(site, until, first) {
    const out = { emails: [], linkedin: '', title: '', pages: 0, instagram: '' };
    const home = first || await page(site, Math.min(7000, until - Date.now() - 500));
    if (!home) return out;
    out.pages++;
    const meta = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(home.html); out.title = meta ? clip(text(meta[1]), 120) : '';
    let emails = emailsIn(home.html);
    const host = hostOf(home.url);
    const links = linksIn(home.html, home.url);
    const li = links.find((l) => /linkedin\.com\/in\/[A-Za-z0-9_\-%.]{2,}/i.test(l.u)); if (li) out.linkedin = li.u.split('?')[0];
    const ig = links.find((l) => handleFrom(l.u)); if (ig) out.instagram = handleFrom(ig.u);
    if (emails.length < 1 && Date.now() < until - 3000) {
      const more = links.filter((l) => hostOf(l.u) === host && /contact|about|connect|work-with|get-in-touch|book|enquir|inquir|hello/i.test(l.u + ' ' + l.t)).map((l) => l.u.split('#')[0]);
      const tries = [...new Set(more)].slice(0, 2);
      ['contact', 'about'].forEach((p) => { if (tries.length < 3 && !tries.some((t) => t.includes('/' + p))) tries.push(rootOf(home.url) + p); });
      const ms = Math.min(6000, until - Date.now() - 500);
      const ps = await Promise.all(tries.slice(0, 3).map((u) => page(u, ms)));
      ps.forEach((p) => { if (!p) return; out.pages++; emails = emails.concat(emailsIn(p.html)); if (!out.linkedin) { const l2 = linksIn(p.html, p.url).find((l) => /linkedin\.com\/in\//i.test(l.u)); if (l2) out.linkedin = l2.u.split('?')[0]; } });
    }
    out.emails = emails;
    return out;
  }
  async function linkedinFor(person, display, loc, kw, until) {
    if (Date.now() > until - 2500) return null;
    const name = person ? [person.first, person.last].filter(Boolean).join(' ') : '';
    let q;
    if (person && person.last) q = `site:linkedin.com/in "${name}" ${loc ? `"${loc}"` : ''}`.trim();
    else if (person && person.first) q = `site:linkedin.com/in "${person.first}" ${kw ? `"${kw}"` : ''} ${loc ? `"${loc}"` : ''}`.trim();
    else if (display && display.length > 3) q = `site:linkedin.com/in "${display.replace(/"/g, '')}"`;
    else return null;
    const r = await search(q).catch(() => null);
    const toks = fold(name || display).split(/\s+/).filter((t) => t.length > 1);
    const lt = locTokens(loc); const kt = fold(kw).split(/\s+/).filter((t) => t.length > 2);
    for (const x of (r && r.results) || []) {
      if (!/linkedin\.com\/in\//i.test(x.url)) continue;
      const hay = fold(x.title + ' ' + x.snippet); const title = fold(x.title);
      const nameOk = toks.length && toks.every((t) => title.includes(t));
      if (!nameOk) continue;
      const ctxOk = hasLoc(hay, lt) || kt.some((t) => hay.includes(t));
      return { url: x.url.split('?')[0], match: person && person.last && ctxOk ? 'strong' : 'possible', title: clip(x.title, 140) };
    }
    return null;
  }

  // ---------- one profile, start to finish ----------
  async function enrich(c, p, until, extra) {
    const t0 = Date.now(); const lt = locTokens(p.location); const kw = p.keywords || '';
    const r = Object.assign({ id: uid(), handle: c.handle || '', ig_url: c.handle ? `https://www.instagram.com/${c.handle}/` : '', name: c.name || '', bio: c.bio || '', followers: c.followers ?? null, following: c.following ?? null, posts: c.posts ?? null, website: '', website_how: '', email: '', emails: [], email_from: '', linkedin: '', linkedin_match: '', location_match: false, category: '' }, {});
    const ig = (extra && extra[c.handle]) || (c.handle && p.source !== 'websites' ? await igProfile(c.handle) : null);
    if (ig) {
      r.name = ig.name || r.name; r.bio = clip(ig.bio || r.bio, 300); r.category = ig.category || '';
      ['followers', 'following', 'posts'].forEach((k) => { if (ig[k] != null) r[k] = ig[k]; });
      if (ig.email) { r.emails.push(lc(ig.email)); r.email_from = 'Instagram'; }
    }
    let first = null; let hubEmails = [];
    if (c.website) { r.website = rootOf(c.website); r.website_how = c.website_how || 'search result'; first = c.page || null; }
    else if (ig && ig.website) {
      const h = hostOf(ig.website);
      if (HUB.test(h)) { const hub = await readHub(ig.website, Math.min(7000, until - Date.now())); hubEmails = hub.emails; if (hub.site) { r.website = hub.site; r.website_how = 'bio link page'; } }
      else if (h && !SOCIAL.test(h)) { r.website = rootOf(ig.website); r.website_how = 'bio link'; }
    }
    if (!r.website) { const bu = siteInBio(r.bio); if (bu) { const h = hostOf(bu); if (HUB.test(h)) { const hub = await readHub(bu, Math.min(7000, until - Date.now())); hubEmails = hub.emails; if (hub.site) { r.website = hub.site; r.website_how = 'link page in bio'; } } else { r.website = rootOf(bu); r.website_how = 'written in bio'; } } }
    if (!r.website && c.handle && p.find_website !== false && Date.now() < until - 5000) {
      const g = await guessSite(c, personName(r.name, r.bio), kw, until);
      if (g) { r.website = g.url; r.website_how = g.how; first = g.page; }
    }
    if (!r.website && c.handle && p.find_website !== false && Date.now() < until - 5000) {
      const w = await findWebsite({ handle: c.handle, name: r.name }, kw, until);
      if (w) { r.website = w.url; r.website_how = w.how; first = w.page || null; if (w.hub) hubEmails = w.hub.emails; }
    }
    if (!r.website && c.handle && Date.now() > until - 5000 && t0 > until - 30000) return null; // ran out of time: try again next step
    const person = personName(r.name, r.bio);
    if (person) { r.first_name = person.first; r.last_name = person.last; }
    // email + LinkedIn side by side
    const jobs = [];
    jobs.push(r.website && p.find_email !== false ? siteContacts(r.website, until, first) : Promise.resolve(null));
    jobs.push(p.verify_linkedin !== false ? linkedinFor(person, r.name, p.location, kw, until).catch(() => null) : Promise.resolve(null));
    const [sc, li] = await Promise.all(jobs);
    let found = [].concat(r.emails, hubEmails);
    if (sc) { found = found.concat(sc.emails); if (sc.linkedin) { r.linkedin = sc.linkedin; r.linkedin_match = 'on their website'; } if (!r.handle && sc.instagram) { r.handle = sc.instagram; r.ig_url = `https://www.instagram.com/${sc.instagram}/`; } r.site_title = sc.title; }
    found = found.concat(emailsIn(r.bio));
    let ranked = rankEmails(found, r.website, person);
    if (!ranked.length && r.website && p.keys && p.keys.hunter && Date.now() < until - 2000) { const hx = await hunter(p.keys.hunter, hostOf(r.website), person); if (hx.length) { ranked = hx; r.email_from = 'Hunter.io'; } }
    r.emails = ranked.slice(0, 3); r.email = ranked[0] || '';
    if (r.email && !r.email_from) r.email_from = hubEmails.includes(r.email) ? 'link page' : (sc && sc.emails.includes(r.email) ? (sc.pages > 1 ? 'website (contact page)' : 'website') : 'bio');
    if (!r.linkedin && li) { r.linkedin = li.url; r.linkedin_match = li.match; }
    r.location_match = hasLoc([r.name, r.bio, c.title, c.snippet, r.site_title].join(' '), lt);
    if ((!r.name || /^(home|welcome|index|homepage|about|untitled)$/i.test(r.name)) && r.site_title) r.name = r.site_title.split(/\s[|\-–—:]\s|[|–—]/).map((x) => x.trim()).find((x) => x && !/^(home|welcome|index|homepage|home page|about|untitled)$/i.test(x)) || '';
    return qualify(r, p);
  }
  function qualify(r, p) {
    const why = [];
    if (p.require_website !== false && !r.website) why.push('no website found');
    if (r.followers != null && r.followers < (p.min_followers || 0)) why.push(`only ${r.followers} followers`);
    if (r.followers == null && p.source !== 'websites' && (p.min_followers || 0) > 0) why.push('followers unknown');
    if (r.posts != null && r.posts < (p.min_posts || 0)) why.push(`only ${r.posts} posts`);
    if (p.require_email && !r.email) why.push('no email found');
    if (p.require_location && !r.location_match) why.push('location not mentioned');
    if (p.require_linkedin && !r.linkedin) why.push('no LinkedIn found');
    // the main word of what was searched ("coach" in "life coach") must show up somewhere
    const heads = String(p.keywords || '').split(/[,;/]|\bor\b/i).map((x) => fold(x).trim().split(/\s+/).pop()).filter((x) => x && x.length >= 4).map((x) => x.replace(/(ing|es|s)$/, '').slice(0, 6));
    if (heads.length) { const hay = fold([r.handle, r.name, r.bio, r.category, r.site_title, r.website].join(' ')).replace(/[^a-z0-9]+/g, ''); if (!heads.some((h) => hay.includes(h))) why.push(`does not look like a ${String(p.keywords).split(/[,;]/)[0].trim()}`); }
    let score = 20 + (r.website ? 20 : 0) + (r.email ? 25 : 0) + (r.linkedin_match === 'on their website' || r.linkedin_match === 'strong' ? 10 : r.linkedin ? 5 : 0) + (r.location_match ? 5 : 0);
    if (r.followers != null) score += r.followers >= 5000 ? 15 : r.followers >= 1000 ? 10 : r.followers >= 300 ? 5 : 0;
    if (r.posts != null && r.posts >= 50) score += 5;
    r.score = Math.min(100, score); r.reasons = why; r.status = why.length ? 'rejected' : 'qualified'; r.checked_at = iso();
    return r;
  }

  // ---------- search plan for a run ----------
  function queriesFor(p) {
    const kws = String(p.keywords || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5);
    const locs = String(p.location || '').split(/[;\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 3);
    const L = locs.length ? locs : [''];
    const out = [];
    for (const k of kws) for (const l of L) {
      if (p.source === 'websites') {
        out.push(`"${k}" ${l ? `"${l}"` : ''} contact -site:instagram.com -site:facebook.com -site:linkedin.com -site:youtube.com -site:tiktok.com -site:yelp.com -site:psychologytoday.com`.replace(/\s+/g, ' ').trim());
        out.push(`${k} ${l} email`.trim());
      } else {
        out.push(`site:instagram.com "${k}" ${l ? `"${l}"` : ''}`.trim());
        out.push(`site:instagram.com ${k} ${l}`.trim());
      }
    }
    return out.slice(0, 12);
  }
  function knownSet(F) {
    const s = new Set();
    F.leads.forEach((l) => { const c = l.custom || {}; if (c.instagram) s.add('ig:' + cleanHandle(c.instagram)); if (c.website) s.add('web:' + hostOf(/^https?:/.test(c.website) ? c.website : 'https://' + c.website)); if (l.email) s.add('mail:' + l.email); });
    return s;
  }
  async function searchNext(run, known, until) {
    const st = run.search; const qs = run.queries;
    while (st.qi < qs.length && Date.now() < until - 2500) {
      const q = qs[st.qi]; const pg = st.page || 1;
      let r = await search(q, pg).catch((e) => ({ results: [], error: e.message }));
      // Bing from a server repeats itself after ~10 accounts: then use the Serper/Tavily key if there is one
      if (r.engine === 'Bing' && st.via !== 'Bing') { const fresh = (r.results || []).filter((x) => { const c = run.source === 'websites' ? null : parseIgResult(x); const key = run.source === 'websites' ? 'web:' + hostOf(x.url) : c ? 'ig:' + c.handle : ''; return key && !run.seen.includes(key); }); if (!fresh.length) { const k = await remember(`k:${q}:${pg}`, 30 * 60000, () => keyed(q, pg).catch(() => null)); if (k && k.results && k.results.length) { r = k; st.via = 'key'; } } }
      if (r.error && !r.results.length) run.note = r.error;
      if (r.engine && r.engine !== 'none') run.engine = r.engine;
      let added = 0;
      for (const x of r.results || []) {
        if (run.source === 'websites') {
          const h = hostOf(x.url); if (!h || SOCIAL.test(h) || NOISE.test(h) || HUB.test(h)) continue;
          const key = 'web:' + h; if (run.seen.includes(key) || (run.skip_known && known.has(key))) continue;
          run.seen.push(key); run.candidates.push({ website: rootOf(x.url), website_how: 'search result', name: clip(x.title.split(/[|\-–—]/)[0], 100), title: x.title, snippet: clip(x.snippet, 300) }); added++;
        } else {
          const c = parseIgResult(x); if (!c) continue;
          const key = 'ig:' + c.handle; if (run.seen.includes(key) || (run.skip_known && known.has(key))) continue;
          run.seen.push(key); run.candidates.push(c); added++;
        }
      }
      const more = (r.results || []).length >= 6 && pg < 5;
      if (more) st.page = pg + 1; else { st.qi++; st.page = 1; }
      if (run.seen.length > 800) run.seen = run.seen.slice(-800);
      if (added) return added;
    }
    if (st.qi >= qs.length) st.exhausted = true;
    return 0;
  }

  // ---------- runs ----------
  const RUN_CAP = { runs: 15, results: 220, candidates: 300, limit: 100 };
  function cleanParams(b) {
    const n = (v, a, z, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(z, Math.max(a, Math.round(v))) : d; };
    const bool = (v, d) => (v == null || v === '' ? d : v === true || v === 'true' || v === 1 || v === '1' || v === 'on');
    return {
      keywords: clip(b.keywords || b.keyword || b.query || '', 200), location: clip(b.location || '', 120),
      source: b.source === 'websites' ? 'websites' : 'instagram',
      limit: n(b.limit, 1, RUN_CAP.limit, 25), min_followers: n(b.min_followers, 0, 10000000, 100), min_posts: n(b.min_posts, 0, 100000, 10),
      require_website: bool(b.require_website, true), require_email: bool(b.require_email, false), require_location: bool(b.require_location, false), require_linkedin: bool(b.require_linkedin, false),
      verify_linkedin: bool(b.verify_linkedin, true), find_email: bool(b.find_email, true), skip_known: bool(b.skip_known, true)
    };
  }
  function stats(run) {
    const R = run.results || [];
    return { checked: R.length, qualified: R.filter((r) => r.status === 'qualified').length, with_email: R.filter((r) => r.email).length, with_linkedin: R.filter((r) => r.linkedin).length, with_website: R.filter((r) => r.website).length, added: R.filter((r) => r.lead_id).length, waiting: (run.candidates || []).length };
  }
  function runView(run, o = {}) {
    const v = { id: run.id, name: run.name, status: run.status, params: run.params, created_at: run.created_at, finished_at: run.finished_at || null, updated_at: run.updated_at || null, by: run.by || '', engine: run.engine || '', note: run.note || '', stats: stats(run) };
    v.progress = Math.min(100, Math.round((v.stats.qualified / Math.max(1, run.params.limit)) * 100));
    if (o.results) {
      let R = (run.results || []).slice();
      if (o.only === 'qualified') R = R.filter((r) => r.status === 'qualified'); else if (o.only === 'rejected') R = R.filter((r) => r.status === 'rejected'); else if (o.only === 'with_email') R = R.filter((r) => r.email);
      v.results = R.sort((a, b) => (a.status === b.status ? (b.score || 0) - (a.score || 0) : a.status === 'qualified' ? -1 : 1));
    }
    return v;
  }
  async function startRun(b, u) {
    const p = cleanParams(b || {});
    if (!p.keywords) { const e = new Error('Type what to look for, for example "life coach".'); e.status = 400; throw e; }
    const run = { id: uid(), name: clip(b.name, 80) || `${p.keywords}${p.location ? ' · ' + p.location : ''}`, status: 'running', params: p, source: p.source, skip_known: p.skip_known, queries: queriesFor(p), search: { qi: 0, page: 1, exhausted: false }, seen: [], candidates: [], results: [], created_at: iso(), updated_at: iso(), by: u ? u.name : '', lock_until: 0 };
    await mutateStore((st) => { const F = W(st); F.scout.runs.push(run); if (F.scout.runs.length > RUN_CAP.runs) F.scout.runs = F.scout.runs.slice(-RUN_CAP.runs); });
    return run;
  }
  // move one run forward for up to budgetMs
  async function step(runId, budgetMs) {
    const t0 = Date.now(); const until = t0 + budgetMs;
    let claimed = null;
    await mutateStore((st) => { const F = W(st); const r = F.scout.runs.find((x) => x.id === runId); if (!r || r.status !== 'running') return; if (r.lock_until && r.lock_until > Date.now()) return; r.lock_until = until + 20000; claimed = JSON.parse(JSON.stringify(r)); });
    if (!claimed) return { busy: true };
    const run = claimed; const p = run.params; const s = await readStore(); const F = G(s);
    const known = run.skip_known ? knownSet(F) : new Set();
    const keys = keysOf ? keysOf(F) : {}; p.keys = keys;
    const fresh = []; let done = false;
    const qualifiedNow = () => stats(run).qualified + fresh.filter((r) => r.status === 'qualified').length;
    try {
      while (Date.now() < until - 4000) {
        if (qualifiedNow() >= p.limit) { done = true; break; }
        if (!run.candidates.length) {
          if (run.search.exhausted) { done = true; break; }
          await searchNext(run, known, until);
          if (!run.candidates.length && run.search.exhausted) { done = true; break; }
          continue;
        }
        if (until - Date.now() < 9000) break;
        const batch = run.candidates.splice(0, 4);
        let extra = null;
        if (keys.apify && run.source !== 'websites') extra = await apifyProfiles(keys.apify, batch.map((c) => c.handle).filter(Boolean), Math.min(25000, until - Date.now() - 9000));
        const out = await Promise.all(batch.map((c) => enrich(c, p, until, extra).catch(() => null)));
        out.forEach((r, i) => { if (r) fresh.push(r); else run.candidates.unshift(batch[i]); });
        if (out.every((r) => !r)) break;
      }
    } catch (e) { run.note = e.message; }
    delete p.keys;
    let view = null;
    await mutateStore((st) => {
      const X = W(st); const r = X.scout.runs.find((y) => y.id === runId); if (!r) return;
      r.results = (r.results || []).concat(fresh).slice(-RUN_CAP.results);
      r.candidates = run.candidates.slice(0, RUN_CAP.candidates); r.search = run.search; r.seen = run.seen; r.engine = run.engine || r.engine; r.note = run.note || '';
      if (r.status === 'running' && (done || stats(r).qualified >= r.params.limit)) { r.status = 'done'; r.finished_at = iso(); const q = stats(r).qualified; if (q < r.params.limit && !r.note) r.note = `Found ${q} of the ${r.params.limit} you wanted: the search ran out of new profiles. Try another place (a nearby city or state), other words (for example "mindset coach" or "career coach"), or fewer filters. A Serper or Tavily key in Browser settings gives many more results.`; }
      r.lock_until = 0; r.updated_at = iso();
      view = runView(r, { results: true });
    });
    return { view, added: fresh.length, ms: Date.now() - t0 };
  }
  // the engine: advance any running run in this space
  async function tickRuns(until) {
    const s = await readStore(); const F = G(s);
    const r = F.scout.runs.find((x) => x.status === 'running' && !(x.lock_until > Date.now()) && (!x.updated_at || Date.now() - Date.parse(x.updated_at) > 20000));
    if (!r || until - Date.now() < 12000) return 0;
    const out = await step(r.id, Math.min(22000, until - Date.now() - 1000));
    return out.added || 0;
  }
  const needsWork = (F) => F.scout && Array.isArray(F.scout.runs) && F.scout.runs.some((r) => r.status === 'running');

  // ---------- single tools (for the page and the AI) ----------
  async function profile(b, budgetMs) {
    const p = cleanParams(Object.assign({ min_followers: 0, min_posts: 0, require_website: false }, b || {}));
    const until = Date.now() + (budgetMs || 25000);
    if (b.website && !b.handle) {
      const w = /^https?:/i.test(b.website) ? b.website : 'https://' + b.website;
      return enrich({ website: w, website_how: 'given', name: '' }, Object.assign(p, { source: 'websites' }), until);
    }
    const handle = cleanHandle(b.handle || b.instagram || b.url);
    if (!handle) { const e = new Error('Give an Instagram handle (like @janedoe) or a profile link.'); e.status = 400; throw e; }
    let c = { handle };
    const r = await search(`site:instagram.com/${handle}`).catch(() => null);
    const hit = ((r && r.results) || []).map(parseIgResult).find((x) => x && x.handle === handle);
    if (hit) c = hit;
    const s = await readStore(); p.keys = keysOf ? keysOf(G(s)) : {};
    let extra = null; if (p.keys.apify) extra = await apifyProfiles(p.keys.apify, [handle], 20000);
    return enrich(c, p, until + (extra ? 15000 : 0), extra);
  }
  async function emailFor(b) {
    const w = String(b.website || b.url || b.domain || '').trim(); if (!w) { const e = new Error('Give a website.'); e.status = 400; throw e; }
    const site = /^https?:/i.test(w) ? w : 'https://' + w; const until = Date.now() + 20000;
    const h = hostOf(site);
    if (HUB.test(h)) { const hub = await readHub(site, 8000); return { website: hub.site, emails: hub.emails, email: hub.emails[0] || '', from: 'link page' }; }
    const sc = await siteContacts(rootOf(site) || site, until);
    const person = b.name ? personName(b.name) : null;
    let ranked = rankEmails(sc.emails, site, person); let from = 'website';
    if (!ranked.length) { const s = await readStore(); const k = keysOf ? keysOf(G(s)) : {}; if (k.hunter) { ranked = await hunter(k.hunter, h, person); from = 'Hunter.io'; } }
    return { website: rootOf(site), email: ranked[0] || '', emails: ranked.slice(0, 5), from: ranked.length ? from : '', linkedin: sc.linkedin || '', instagram: sc.instagram || '', pages_checked: sc.pages, title: sc.title };
  }
  async function linkedin(b) {
    const person = b.first_name || b.last_name ? { first: b.first_name || '', last: b.last_name || '' } : personName(b.name || '');
    const r = await linkedinFor(person, b.name || '', b.location || '', b.keywords || '', Date.now() + 15000);
    return r ? Object.assign({ found: true }, r) : { found: false };
  }
  // rows ready for the Leads System
  function toLead(r, p) {
    const custom = { instagram: r.handle ? '@' + r.handle : '', instagram_url: r.ig_url || '', instagram_followers: r.followers != null ? String(r.followers) : '', instagram_posts: r.posts != null ? String(r.posts) : '', website: r.website || '', linkedin: r.linkedin || '', location: p.location || '', niche: p.keywords || '', research_notes: clip([r.bio, r.website_how ? `Website: ${r.website_how}.` : '', r.linkedin_match ? `LinkedIn: ${r.linkedin_match}.` : '', r.email_from ? `Email from ${r.email_from}.` : ''].filter(Boolean).join(' '), 1200), buying_signal_score: r.score != null ? r.score : '' };
    Object.keys(custom).forEach((k) => { if (custom[k] === '' || custom[k] == null) delete custom[k]; });
    const kwTitle = String(p.keywords || '').split(/[,;]/)[0].trim().replace(/\b\w/g, (m) => m.toUpperCase());
    return { first_name: r.first_name || '', last_name: r.last_name || '', email: r.email || '', company: r.name || r.site_title || '', title: kwTitle, custom_fields: custom };
  }
  function csv(run) {
    const cols = ['status', 'score', 'name', 'first_name', 'last_name', 'instagram', 'followers', 'posts', 'website', 'website_how', 'email', 'email_from', 'linkedin', 'linkedin_match', 'location_match', 'reasons', 'bio'];
    const cell = (v) => { const x = String(v == null ? '' : v); return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    return [cols.join(',')].concat((run.results || []).map((r) => cols.map((c) => cell(c === 'instagram' ? (r.handle ? '@' + r.handle : '') : c === 'reasons' ? (r.reasons || []).join('; ') : r[c])).join(','))).join('\n');
  }
  return { startRun, step, tickRuns, needsWork, runView, profile, emailFor, linkedin, search, toLead, csv, cleanParams, RUN_CAP };
};
module.exports._t = { guessDomainsT: (h) => { const b = String(h || '').toLowerCase().replace(/[._]/g, ''); return b; }, parseIgResult, personName, emailsIn, rankEmails, num, handleFrom, cleanHandle, locTokens, hasLoc, cfDecode };
