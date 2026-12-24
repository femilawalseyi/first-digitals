'use strict';
// ============================================================
// Growth tracking: paste a profile link, it is read once a day and kept as a daily snapshot.
// Public numbers only (what anyone can see on the page). Platforms that hide their numbers,
// paid ads and website analytics take typed-in numbers instead.
// ============================================================

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const DAY = 86400000;

const PLATFORMS = {
  youtube: { label: 'YouTube', kind: 'audience', auto: true, primary: 'Subscribers' },
  tiktok: { label: 'TikTok', kind: 'audience', auto: true, primary: 'Followers' },
  linkedin: { label: 'LinkedIn', kind: 'audience', auto: true, primary: 'Followers' },
  instagram: { label: 'Instagram', kind: 'audience', auto: false, primary: 'Followers' },
  facebook: { label: 'Facebook', kind: 'audience', auto: false, primary: 'Followers' },
  x: { label: 'X (Twitter)', kind: 'audience', auto: false, primary: 'Followers' },
  fbads: { label: 'Facebook and Instagram Ads', kind: 'ads', auto: false },
  web: { label: 'Website and data analytics', kind: 'web', auto: false }
};
// typed-in fields per platform (number boxes in admin)
const FIELDS = {
  youtube: [['followers', 'Subscribers'], ['views', 'Total views'], ['videos', 'Videos'], ['watchHours', 'Watch hours (last 28 days)']],
  tiktok: [['followers', 'Followers'], ['likes', 'Total likes'], ['videos', 'Videos'], ['reach7', 'Video views (last 7 days)']],
  linkedin: [['followers', 'Followers'], ['reach7', 'Impressions (last 7 days)'], ['eng7', 'Reactions, comments and shares (last 7 days)']],
  instagram: [['followers', 'Followers'], ['posts', 'Posts'], ['reach7', 'Accounts reached (last 7 days)'], ['eng7', 'Likes, comments, shares and saves (last 7 days)']],
  facebook: [['followers', 'Followers'], ['reach7', 'Reach (last 7 days)'], ['eng7', 'Reactions, comments and shares (last 7 days)']],
  x: [['followers', 'Followers'], ['reach7', 'Impressions (last 7 days)'], ['eng7', 'Engagements (last 7 days)']],
  fbads: [['spend', 'Amount spent'], ['impressions', 'Impressions'], ['reach', 'Reach'], ['clicks', 'Link clicks'], ['results', 'Results (leads, messages or sales)'], ['revenue', 'Sales value (if known)']],
  web: [['users', 'Visitors (users)'], ['sessions', 'Visits (sessions)'], ['views', 'Page views'], ['conversions', 'Conversions (sign ups, sales, enquiries)']]
};

const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const dayKey = (t) => new Date((t || Date.now()) + 3600000).toISOString().slice(0, 10); // Lagos day
function num(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  return wordsNum(String(v));
}
function wordsNum(label) {
  const m = /([\d.,]+)\s*(thousand|million|billion|[kmb])?/i.exec(String(label || '')); if (!m) return null;
  const base = parseFloat(m[1].replace(/,/g, '')); if (!isFinite(base)) return null;
  const mult = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, billion: 1e9, b: 1e9 }[(m[2] || '').toLowerCase()] || 1;
  return mult === 1 ? Math.round(base * 100) / 100 : Math.round(base * mult);
}
function decode(s) { return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\\u0026/g, '&'); }

// ---------- what kind of link is this ----------
function detect(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (/^@[\w.]+$/.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch (_) { return null; }
  const host = u.hostname.replace(/^(www|m|mobile|web)\./, '').toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);
  if (/(^|\.)youtube\.com$/.test(host) || host === 'youtu.be') {
    if (host === 'youtu.be' && parts[0]) return { platform: 'youtube', url: `https://www.youtube.com/watch?v=${parts[0]}`, handle: '', video: true };
    if (parts[0] === 'watch' || parts[0] === 'shorts') return { platform: 'youtube', url: u.href, handle: '', video: true };
    if (parts[0] && parts[0][0] === '@') return { platform: 'youtube', url: `https://www.youtube.com/${parts[0]}`, handle: parts[0] };
    if (['channel', 'c', 'user'].includes(parts[0]) && parts[1]) return { platform: 'youtube', url: `https://www.youtube.com/${parts[0]}/${parts[1]}`, handle: parts[0] === 'channel' ? '' : parts[1] };
    return null;
  }
  if (/(^|\.)tiktok\.com$/.test(host)) { const h = parts.find((p) => p[0] === '@'); return h ? { platform: 'tiktok', url: `https://www.tiktok.com/${h}`, handle: h } : null; }
  if (/(^|\.)linkedin\.com$/.test(host)) {
    if (['company', 'in', 'school', 'showcase'].includes(parts[0]) && parts[1]) return { platform: 'linkedin', url: `https://www.linkedin.com/${parts[0]}/${parts[1]}/`, handle: parts[1] };
    return null;
  }
  if (/(^|\.)instagram\.com$/.test(host)) return parts[0] && !['p', 'reel', 'explore', 'stories'].includes(parts[0]) ? { platform: 'instagram', url: `https://www.instagram.com/${parts[0]}/`, handle: '@' + parts[0] } : null;
  if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) return parts[0] ? { platform: 'facebook', url: `https://www.facebook.com/${parts.slice(0, parts[0] === 'profile.php' ? 1 : 1).join('/')}${u.search && parts[0] === 'profile.php' ? u.search : ''}`, handle: parts[0] === 'profile.php' ? '' : parts[0] } : null;
  if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) return parts[0] ? { platform: 'x', url: `https://x.com/${parts[0]}`, handle: '@' + parts[0] } : null;
  return null;
}

// ---------- reading public pages ----------
async function get(url, ms, headers) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms || 9000);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', Cookie: 'CONSENT=YES+1; SOCS=CAI', ...(headers || {}) }, redirect: 'follow', signal: ac.signal });
    const text = await r.text();
    return { status: r.status, url: r.url, text };
  } finally { clearTimeout(t); }
}
const fail = (msg) => { const e = new Error(msg); e.soft = true; throw e; };

async function readYouTube(acc) {
  let base = acc.channelId ? `https://www.youtube.com/channel/${acc.channelId}` : acc.url;
  if (/\/(watch|shorts)/.test(base)) {
    const v = await get(base);
    const id = (/"channelId":"(UC[\w-]{22})"/.exec(v.text) || [])[1];
    if (!id) fail('Could not find the channel of that video.');
    base = `https://www.youtube.com/channel/${id}`;
  }
  const page = await get(base.replace(/\/$/, '') + '/about?hl=en&gl=US');
  if (page.status === 404) fail('That YouTube channel was not found.');
  if (page.status >= 400) fail(`YouTube answered ${page.status}. It will try again tomorrow.`);
  const h = page.text;
  const channelId = (/"externalId":"(UC[\w-]{22})"/.exec(h) || /<meta itemprop="identifier" content="(UC[\w-]{22})"/.exec(h) || /"browseId":"(UC[\w-]{22})"/.exec(h) || [])[1] || acc.channelId || '';
  const name = decode((/<meta property="og:title" content="([^"]+)"/.exec(h) || [])[1] || '');
  const avatar = decode((/<meta property="og:image" content="([^"]+)"/.exec(h) || [])[1] || '');
  const handle = (/"canonicalBaseUrl":"\/(@[^"]+)"/.exec(h) || [])[1] || acc.handle || '';
  const m = {};
  const subs = (/"subscriberCountText":"([^"]+)"/.exec(h) || [])[1];
  const views = (/"viewCountText":"([\d,]+) views"/.exec(h) || [])[1];
  const vids = (/"videoCountText":"([\d,.KMB]+) videos?"/.exec(h) || [])[1];
  if (subs) m.followers = wordsNum(subs);
  if (views) m.views = num(views);
  if (vids) m.videos = wordsNum(vids);
  // the latest videos with their views and likes
  let recent = [];
  if (channelId) {
    try {
      const f = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, 8000, { Accept: 'application/atom+xml,application/xml' });
      recent = f.text.split('<entry>').slice(1).map((e) => ({
        t: decode((/<title>([^<]*)<\/title>/.exec(e) || [])[1] || '').slice(0, 140),
        u: (/<link rel="alternate" href="([^"]+)"/.exec(e) || [])[1] || '',
        id: (/<yt:videoId>([^<]+)<\/yt:videoId>/.exec(e) || [])[1] || '',
        at: (/<published>([^<]+)<\/published>/.exec(e) || [])[1] || '',
        v: Number((/<media:statistics views="(\d+)"/.exec(e) || [])[1] || 0),
        l: Number((/<media:starRating count="(\d+)"/.exec(e) || [])[1] || 0)
      })).filter((x) => x.u).slice(0, 15);
    } catch (_) {}
  }
  // YouTube's feed sometimes says no; the channel's Videos page has the same videos with "9 hours ago"
  if (!recent.length) {
    try {
      recent = await youTubeVideosPage(base);
      // for a few videos with only a rough day, the video page has the exact time
      const exact = new Set(acc._exact || []);
      const todo = recent.filter((r) => r.approx && !exact.has(r.id)).slice(0, 5);
      await Promise.all(todo.map(async (r) => {
        try {
          const w = await get(`https://www.youtube.com/watch?v=${r.id}&hl=en`, 6000);
          const up = (/"uploadDate":"([^"]+)"/.exec(w.text) || /itemprop="uploadDate" content="([^"]+)"/.exec(w.text) || [])[1];
          if (up && /T\d\d:/.test(up) && !isNaN(Date.parse(up))) { r.at = new Date(up).toISOString(); r.approx = ''; }
        } catch (_) {}
      }));
    } catch (_) {}
  }
  if (m.followers == null && m.views == null) fail('YouTube did not show the numbers this time. It will try again tomorrow.');
  return { m, recent, info: { name, avatar, channelId, handle } };
}

function agoToTime(label) {
  const m = /(\d+)\s*(second|minute|hour|day|week|month|year)s?\s+ago/i.exec(String(label || '')); if (!m) return null;
  const n = Number(m[1]), u = m[2].toLowerCase();
  const msPer = { second: 1000, minute: 60000, hour: 3600000, day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY }[u];
  // minutes and hours pin the time down; days or more only give a rough day
  return { at: new Date(Date.now() - n * msPer).toISOString(), approx: /second|minute|hour/.test(u) ? '' : 'day' };
}
async function youTubeVideosPage(base) {
  const r = await get(base.replace(/\/$/, '') + '/videos?hl=en&gl=US', 9000);
  const mm = /var ytInitialData = (\{[\s\S]*?\});<\/script>/.exec(r.text); if (!mm) return [];
  const found = [];
  (function walk(o) {
    if (!o || typeof o !== 'object' || found.length >= 30) return;
    if (o.lockupViewModel) { found.push(o.lockupViewModel); return; }
    for (const k in o) walk(o[k]);
  })(JSON.parse(mm[1]));
  return found.map((f) => {
    const md = (f.metadata || {}).lockupMetadataViewModel || {};
    const parts = []; ((((md.metadata || {}).contentMetadataViewModel || {}).metadataRows) || []).forEach((row) => (row.metadataParts || []).forEach((p) => parts.push(p.accessibilityLabel || (p.text && p.text.content) || '')));
    const views = parts.find((x) => /views?$/i.test(x)); const ago = parts.map(agoToTime).find(Boolean);
    if (!f.contentId || !ago) return null;
    return { id: f.contentId, t: String((md.title || {}).content || '').slice(0, 140), u: `https://www.youtube.com/watch?v=${f.contentId}`, at: ago.at, approx: ago.approx, v: views ? wordsNum(views) || 0 : 0, l: 0 };
  }).filter(Boolean).slice(0, 15);
}

async function readTikTok(acc) {
  const r = await get(acc.url);
  if (r.status >= 400) fail(`TikTok answered ${r.status}. It will try again tomorrow.`);
  const j = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/.exec(r.text);
  let ui = null;
  try { ui = JSON.parse(j[1]).__DEFAULT_SCOPE__['webapp.user-detail'].userInfo; } catch (_) {}
  if (!ui || !ui.stats) {
    const f = (/"followerCount":(\d+)/.exec(r.text) || [])[1];
    if (!f) fail('TikTok did not show the numbers this time (it sometimes hides them from websites). It will try again tomorrow.');
    return { m: { followers: Number(f), likes: Number((/"heart":(\d+)/.exec(r.text) || [])[1] || 0) || null, videos: Number((/"videoCount":(\d+)/.exec(r.text) || [])[1] || 0) || null }, recent: [], info: {} };
  }
  const s2 = ui.statsV2 || {}, s = ui.stats;
  const big = (a, b) => { const x = Number(a); return isFinite(x) && x >= 0 ? x : Number(b) || 0; };
  return {
    m: { followers: big(s2.followerCount, s.followerCount), likes: big(s2.heartCount, s.heart), videos: big(s2.videoCount, s.videoCount) },
    recent: [], info: { name: clean(ui.user && ui.user.nickname, 80), avatar: (ui.user && (ui.user.avatarMedium || ui.user.avatarThumb)) || '', handle: ui.user && ui.user.uniqueId ? '@' + ui.user.uniqueId : acc.handle }
  };
}

async function readLinkedIn(acc) {
  const r = await get(acc.url);
  if (r.status === 999 || /authwall|login\?/.test(r.url)) fail('LinkedIn asked for a login this time. It will try again tomorrow, or type the number in.');
  if (r.status >= 400) fail(`LinkedIn answered ${r.status}. It will try again tomorrow.`);
  const h = r.text;
  const desc = decode((/<meta (?:property|name)="(?:og:)?description" content="([^"]+)"/.exec(h) || [])[1] || '');
  const f = (/([\d,.]+[KMB]?)\s+followers/i.exec(desc) || /([\d,.]+[KMB]?)\s+followers/i.exec(h) || [])[1];
  if (!f) fail('LinkedIn did not show the follower number this time. It will try again tomorrow.');
  const name = decode((/<meta property="og:title" content="([^"|]+)/.exec(h) || [])[1] || '').trim();
  const avatar = decode((/<meta property="og:image" content="([^"]+)"/.exec(h) || [])[1] || '');
  return { m: { followers: wordsNum(f) }, recent: linkedInPosts(h), info: { name, avatar } };
}

function linkedInTime(id) { try { const t = Number(BigInt(id) >> 22n); return t > 1.2e12 && t < Date.now() + DAY ? new Date(t).toISOString() : ''; } catch (_) { return ''; } }
function linkedInPosts(h) {
  const out = []; const seen = new Set();
  String(h || '').split(/<article /).slice(1).forEach((a) => {
    a = a.slice(0, 30000);
    const id = (/data-activity-urn="urn:li:activity:(\d{15,22})"/.exec(a) || [])[1]; if (!id || seen.has(id)) return; seen.add(id);
    const at = linkedInTime(id); if (!at) return;
    const repost = /reposted this/i.test(a.slice(0, 3000));
    const likes = Number(((/data-num-reactions="(\d+)"/.exec(a) || [])[1]) || 0);
    const comments = num((/([\d,.]+[KMB]?)\s*Comments?\b/.exec(a) || [])[1]) || 0;
    const text = decode((/attributed-text-segment-list__content[^>]*>([^<]{1,200})/.exec(a) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const url = `https://www.linkedin.com/feed/update/urn:li:activity:${id}/`;
    out.push({ t: (text || 'LinkedIn post').slice(0, 140), u: url, at, v: 0, l: likes, c: comments, repost });
  });
  return out.slice(0, 20);
}

// Instagram, Facebook and X hide numbers from websites; try once, quietly, in case the page shows them
async function readOther(acc) {
  const r = await get(acc.url, 7000);
  const h = r.text || '';
  const desc = decode((/<meta (?:property|name)="(?:og:)?description" content="([^"]+)"/.exec(h) || [])[1] || '');
  const f = (/([\d,.]+[KMB]?)\s+Followers/i.exec(desc) || [])[1];
  if (r.status >= 400 || !f) fail(`${PLATFORMS[acc.platform].label} hides its numbers from websites. Type them in with Add numbers (takes 10 seconds a week).`);
  const posts = (/([\d,.]+[KMB]?)\s+Posts/i.exec(desc) || [])[1];
  return { m: { followers: wordsNum(f), ...(posts ? { posts: wordsNum(posts) } : {}) }, recent: [], info: { name: decode((/<meta property="og:title" content="([^"(•|]+)/.exec(h) || [])[1] || '').trim() } };
}

async function readAccount(acc) {
  if (acc.platform === 'youtube') return readYouTube(acc);
  if (acc.platform === 'tiktok') return readTikTok(acc);
  if (acc.platform === 'linkedin') return readLinkedIn(acc);
  if (['instagram', 'facebook', 'x'].includes(acc.platform)) return readOther(acc);
  fail('This one takes typed-in numbers.');
}

// ---------- storage helpers (store.portal.growth[clientId]) ----------
function blank() { return { accounts: [], snaps: [], recent: {}, periods: [], posts: {} }; }
function of(portal, clientId) {
  if (!portal.growth || typeof portal.growth !== 'object' || Array.isArray(portal.growth)) portal.growth = {};
  const g = portal.growth[clientId];
  if (!g || typeof g !== 'object') return (portal.growth[clientId] = blank());
  g.accounts = Array.isArray(g.accounts) ? g.accounts : []; g.snaps = Array.isArray(g.snaps) ? g.snaps : [];
  g.recent = g.recent && typeof g.recent === 'object' ? g.recent : {}; g.periods = Array.isArray(g.periods) ? g.periods : [];
  g.posts = g.posts && typeof g.posts === 'object' && !Array.isArray(g.posts) ? g.posts : {};
  return g;
}
function cleanMetrics(platform, raw) {
  const out = {};
  (FIELDS[platform] || []).forEach(([k]) => { const v = num(raw && raw[k]); if (v != null && v >= 0 && v < 1e13) out[k] = v; });
  return out;
}
// one snapshot per account per day; the newest reading of a day wins
function putSnap(g, accId, m, src, day) {
  const d = day || dayKey();
  const i = g.snaps.findIndex((x) => x.a === accId && x.d === d);
  const prev = i >= 0 ? g.snaps[i] : null;
  const merged = { a: accId, d, m: { ...(prev && prev.src === 'manual' && src === 'auto' ? prev.m : {}), ...(prev && src === 'manual' ? prev.m : {}), ...m }, src: prev && prev.src !== src ? 'mixed' : src };
  if (i >= 0) g.snaps[i] = merged; else g.snaps.push(merged);
  prune(g, accId);
}
// daily for the last 120 days, then one a week, so the store stays small
function prune(g, accId) {
  const mine = g.snaps.filter((x) => x.a === accId).sort((a, b) => (a.d < b.d ? -1 : 1));
  const cut = dayKey(Date.now() - 120 * DAY); const keep = new Set(); const weeks = new Set();
  mine.forEach((x, i) => {
    if (x.d >= cut || i === 0) { keep.add(x); return; }
    const w = Math.floor(Date.parse(x.d) / (7 * DAY)); if (!weeks.has(w)) { weeks.add(w); keep.add(x); }
  });
  const list = [...keep].slice(-600);
  g.snaps = g.snaps.filter((x) => x.a !== accId).concat(list);
}

// ---------- every post with the time it went out, and its numbers as they grow ----------
// g.posts[accId] = [{ id, t, u, at, short, repost, manual, h: [[day, views, likes, comments], ...] }]
function postKey(p) { return p.id || (/[?&]v=([\w-]+)/.exec(p.u || '') || /shorts\/([\w-]+)/.exec(p.u || '') || [])[1] || p.u || p.at; }
function putPosts(g, accId, list, day) {
  const d = day || dayKey(); const lib = Array.isArray(g.posts[accId]) ? g.posts[accId] : [];
  list.forEach((r) => {
    if (!r || !r.at || isNaN(Date.parse(r.at))) return;
    const id = postKey(r); let p = lib.find((x) => x.id === id);
    if (!p) { p = { id, t: clean(r.t, 140), u: String(r.u || '').slice(0, 300), at: new Date(r.at).toISOString(), short: /\/shorts\//.test(r.u || ''), repost: !!r.repost, h: [] }; if (r.approx) p.approx = r.approx; lib.push(p); }
    else {
      if (r.t) p.t = clean(r.t, 140);
      // an exact time replaces a rough one; a rough one never replaces an exact one
      if (p.approx && !r.approx) { p.at = new Date(r.at).toISOString(); delete p.approx; }
    }
    // rounded view counts (from the Videos page) never overwrite exact ones from the same day
    if (r.approx !== undefined && p.h.length && p.h[p.h.length - 1][0] === d && p.h[p.h.length - 1][1] > 0 && !r.l) return;
    const row = [d, Number(r.v) || 0, Number(r.l) || 0, Number(r.c) || 0];
    const i = p.h.findIndex((x) => x[0] === d); if (i >= 0) p.h[i] = row; else p.h.push(row);
    // keep the early readings (they show how a post did in its first days) and the newest
    if (p.h.length > 12) p.h = p.h.slice(0, 9).concat(p.h.slice(-3));
  });
  const cut = Date.now() - 150 * DAY;
  g.posts[accId] = lib.filter((p) => p.manual || Date.parse(p.at) >= cut).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 250);
}
// typed in by hand: when it went out (local time), and its numbers
const TZ_MIN = Number(process.env.GROWTH_TZ_OFFSET || 60); // Lagos is UTC+1 all year
function addManualPost(g, accId, b) {
  const local = String(b.when || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return 'Pick the day and time it was posted.';
  const t = Date.parse(local + ':00Z') - TZ_MIN * 60000;
  if (isNaN(t) || t > Date.now() + 3600000) return 'That time is in the future.';
  const v = num(b.views), l = num(b.likes), c = num(b.comments);
  const lib = Array.isArray(g.posts[accId]) ? g.posts[accId] : (g.posts[accId] = []);
  lib.push({ id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: clean(b.title, 140) || '', u: String(b.url || '').slice(0, 300), at: new Date(t).toISOString(), manual: true, short: false, repost: false, h: [[dayKey(), v || 0, l || 0, c || 0]] });
  lib.sort((a, b2) => (a.at < b2.at ? 1 : -1)); if (lib.length > 250) lib.length = 250;
  return '';
}

module.exports = { PLATFORMS, FIELDS, detect, readAccount, of, blank, cleanMetrics, putSnap, putPosts, addManualPost, TZ_MIN, dayKey, num, wordsNum, _linkedInPosts: linkedInPosts };
