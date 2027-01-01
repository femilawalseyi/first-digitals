// Task 65: simple analytics for the coaches offer.
// Who opened the coach link (/coach), viewed the coaches page, saw the coaches section on the home page,
// clicked a button there, claimed a spot or sent a brief. Anonymous visitors are told apart by a first-party
// cookie; no IP address is stored (it is only used in memory to slow down floods). Bots and link previews
// (WhatsApp, Facebook, Slack...) are skipped so the numbers are real people.
'use strict';

const crypto = require('crypto');

const MAX_EVENTS = 5000;        // keep the latest 5000 events
const VID = 'fd_vid';           // anonymous visitor id (1 year)
const VIA = 'fd_cl';            // "came from the coach link" (30 days)
const KINDS = ['link', 'page', 'home', 'price', 'click', 'claim', 'brief'];

const BOT_RX = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-externalagent|whatsapp\/|telegrambot|slackbot|twitterbot|linkedinbot|discordbot|skypeuripreview|embedly|pinterest\/|redditbot|applebot|bingpreview|googleother|google-inspectiontool|lighthouse|pagespeed|headlesschrome|phantomjs|puppeteer|playwright|python-requests|python-urllib|aiohttp|curl\/|wget\/|httpclient|okhttp|go-http-client|node-fetch|axios\/|undici|postman|insomnia|vercel-screenshot|vercelbot|uptime|pingdom|monitor|scan/i;

function isBot(ua) { return !ua || ua.length < 12 || BOT_RX.test(ua); }

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) { try { out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); } catch (_) {} }
  });
  return out;
}
function setCookie(req, res, name, val, days) {
  const secure = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || !!req.secure;
  const c = `${name}=${encodeURIComponent(val)}; Path=/; Max-Age=${Math.round(days * 86400)}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
const newVid = () => crypto.randomBytes(8).toString('base64url');

function device(ua) {
  if (/ipad|tablet|kindle|silk|playbook/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return 'Tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return 'Phone';
  return 'Computer';
}
function os(ua) {
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/android/i.test(ua)) return 'Android';
  if (/windows/i.test(ua)) return 'Windows';
  if (/cros/i.test(ua)) return 'ChromeOS';
  if (/mac os x|macintosh/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Other';
}
function browser(ua) {
  if (/instagram/i.test(ua)) return 'Instagram app';
  if (/fban|fbav|fb_iab|fbios|messenger/i.test(ua)) return 'Facebook app';
  if (/musical_ly|bytedancewebview|tiktok|trill_/i.test(ua)) return 'TikTok app';
  if (/linkedinapp/i.test(ua)) return 'LinkedIn app';
  if (/snapchat/i.test(ua)) return 'Snapchat app';
  if (/twitter|twitterandroid/i.test(ua)) return 'X (Twitter) app';
  if (/threads/i.test(ua)) return 'Threads app';
  if (/edg(a|ios|e)?\//i.test(ua)) return 'Edge';
  if (/opr\/|opera/i.test(ua)) return 'Opera';
  if (/samsungbrowser/i.test(ua)) return 'Samsung Internet';
  if (/fxios|firefox/i.test(ua)) return 'Firefox';
  if (/crios|chrome|chromium/i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua)) return 'Safari';
  return 'Other';
}
function refHost(ref, selfHost) {
  if (!ref) return '';
  try {
    const h = new URL(String(ref)).hostname.replace(/^www\.|^m\.|^l\.|^lm\.|^out\./, '').toLowerCase();
    if (!h || (selfHost && h === String(selfHost).replace(/^www\./, '').split(':')[0].toLowerCase())) return '';
    return h.slice(0, 80);
  } catch (_) { return ''; }
}
// where the visit came from, in plain words
function sourceOf(e) {
  const r = e.r || '', b = e.b || '';
  if (e.s) { const t = String(e.s); const known = { instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', youtube: 'YouTube', whatsapp: 'WhatsApp', email: 'Email', x: 'X (Twitter)', twitter: 'X (Twitter)' }; return (known[t.toLowerCase()] || t.charAt(0).toUpperCase() + t.slice(1)) + ' (your tagged link)'; }
  if (/instagram/.test(r) || b === 'Instagram app') return 'Instagram';
  if (/facebook|fb\.com|fb\.me/.test(r) || b === 'Facebook app') return 'Facebook';
  if (/tiktok/.test(r) || b === 'TikTok app') return 'TikTok';
  if (/linkedin|lnkd\.in/.test(r) || b === 'LinkedIn app') return 'LinkedIn';
  if (/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(r) || b === 'X (Twitter) app') return 'X (Twitter)';
  if (/youtube|youtu\.be/.test(r)) return 'YouTube';
  if (/whatsapp|wa\.me/.test(r)) return 'WhatsApp';
  if (/mail\.|gmail|outlook|yahoo/.test(r)) return 'Email';
  if (/google\./.test(r)) return 'Google';
  if (/bing\.|duckduckgo|yahoo\./.test(r)) return 'Search engine';
  if (r) return r;
  return 'Direct or unknown';
}
function placeOf(req) {
  const h = req.headers;
  let city = '';
  try { city = decodeURIComponent(String(h['x-vercel-ip-city'] || '')); } catch (_) { city = String(h['x-vercel-ip-city'] || ''); }
  return {
    c: String(h['x-vercel-ip-country'] || h['cf-ipcountry'] || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2),
    ci: city.replace(/[<>]/g, '').slice(0, 60),
    rg: String(h['x-vercel-ip-country-region'] || '').replace(/[^\w-]/g, '').slice(0, 8)
  };
}
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cleanTag = (v) => clip(v, 40).replace(/[^\w .&@+-]/g, '');

// ---- flood control (memory only) ----
const hits = new Map();
function tooMany(ip, max) {
  const now = Date.now();
  const a = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) { for (const k of hits.keys()) { hits.delete(k); if (hits.size < 2500) break; } }
  return a.length > max;
}
const ipOf = (req) => String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();

function bucket(s) {
  if (!s.coachStats || typeof s.coachStats !== 'object') s.coachStats = {};
  if (!Array.isArray(s.coachStats.events)) s.coachStats.events = [];
  if (!s.coachStats.since) s.coachStats.since = new Date().toISOString();
  return s.coachStats;
}
// a repeat of the same thing a moment ago (refresh, double click) is not counted again
function isRepeat(list, e) {
  const now = Date.parse(e.t);
  const win = e.k === 'page' || e.k === 'home' || e.k === 'price' ? 30 * 60e3 : e.k === 'link' ? 60e3 : 10e3;
  for (let i = list.length - 1, n = 0; i >= 0 && n < 400; i--, n++) {
    const o = list[i];
    if (now - Date.parse(o.t) > win) break;
    if (o.v && o.v === e.v && o.k === e.k && (o.p || '') === (e.p || '') && (o.x || '') === (e.x || '')) return true;
  }
  return false;
}
function push(s, e) {
  const b = bucket(s);
  if (e.v && isRepeat(b.events, e)) return false;
  b.events.push(e);
  if (b.events.length > MAX_EVENTS) b.events.splice(0, b.events.length - MAX_EVENTS);
  return true;
}

module.exports = function coachStats(app, ctx) {
  const { mutateStore, readStore, wrap, isAdmin, newId } = ctx;

  // who this request is; sets the visitor cookie when it is missing
  function who(req, res, extra) {
    const ck = parseCookies(req);
    let v = /^[\w-]{6,24}$/.test(ck[VID] || '') ? ck[VID] : '';
    if (!v && res) { v = newVid(); setCookie(req, res, VID, v, 365); }
    const ua = String(req.headers['user-agent'] || '');
    const via = ck[VIA] || '';
    const e = Object.assign({ id: newId(), t: new Date().toISOString(), v, d: device(ua), o: os(ua), b: browser(ua) }, placeOf(req), extra || {});
    if (via && !e.l) { e.l = 1; if (!e.s && via !== '1') e.s = cleanTag(via); }
    Object.keys(e).forEach((k) => { if (e[k] === '' || e[k] == null) delete e[k]; });
    return e;
  }

  // used by the spot-claim and brief endpoints (inside their own save, so no extra write)
  app.locals.fdCoachAdd = function (s, req, kind, name, service) {
    try {
      if (!req || isBot(String(req.headers['user-agent'] || ''))) return;
      const ck = parseCookies(req);
      if (kind === 'brief' && !ck[VIA] && !/coach/i.test(service || '')) return; // only briefs about the coaches offer, or from link visitors
      push(s, who(req, null, { k: kind, x: clip(name, 80), p: clip(service, 80) || undefined }));
    } catch (_) {}
  };

  // ---- the short link to share: /coach  (optional tag: /coach?s=instagram or /coach/instagram) ----
  async function linkHit(req, res) {
    const q = req.query || {};
    const tag = cleanTag(req.params.tag || q.s || q.src || q.utm_source || '');
    const to = /^(home|h)$/i.test(String(q.to || '')) ? '/#for-coaches' : '/video-editing-for-coaches/';
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex');
    const ua = String(req.headers['user-agent'] || '');
    if (!isBot(ua) && !tooMany(ipOf(req), 40)) {
      const e = who(req, res, { k: 'link', l: 1, s: tag || undefined, r: refHost(req.headers.referer || req.headers.referrer, req.headers.host) || undefined, u: clip(q.utm_campaign, 60) || undefined });
      setCookie(req, res, VIA, tag || '1', 30);
      try { await mutateStore((s) => { push(s, e); }); } catch (err) { console.warn('[coach-stats] link save failed:', err.message); }
    }
    res.redirect(302, to);
  }
  app.get(['/coach', '/coach/'], wrap(linkHit));
  app.get('/coach/:tag', wrap(linkHit));

  // ---- what the pages send (page view, home section seen, button clicks) ----
  app.post('/api/coach-track', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const ua = String(req.headers['user-agent'] || '');
    const k = String(b.k || '');
    if (!['page', 'home', 'price', 'click'].includes(k)) return res.status(400).json({ error: 'Unknown event.' });
    if (isBot(ua)) return res.json({ ok: true, skipped: 'bot' });
    if (tooMany(ipOf(req), 90)) return res.status(429).json({ error: 'Too many events.' });
    const p = clip(b.p, 120).replace(/[^\w\-/.#]/g, '') || '/';
    const e = who(req, res, {
      k, p,
      x: k === 'click' ? clip(b.x, 60) || 'a button' : undefined,
      r: refHost(b.r, req.headers.host) || undefined,
      s: cleanTag(b.s) || undefined,
      u: clip(b.u, 60) || undefined
    });
    let saved = false;
    await mutateStore((s) => { saved = push(s, e); });
    res.json({ ok: true, saved });
  }));

  // ---- admin: the numbers ----
  app.get('/api/coach-stats', wrap(async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore();
    const all = (s.coachStats && Array.isArray(s.coachStats.events) ? s.coachStats.events : []).filter((e) => e && KINDS.includes(e.k));
    const days = Math.max(1, Math.min(365, parseInt(req.query.days, 10) || 30));
    const tz = Math.max(-840, Math.min(840, parseInt(req.query.tz, 10) || 0)); // minutes, like getTimezoneOffset()
    const only = String(req.query.only || ''); // 'link' = only people who came from the link
    const now = Date.now();
    const dayKey = (iso) => new Date(Date.parse(iso) - tz * 60e3).toISOString().slice(0, 10);
    const firstDay = dayKey(new Date(now - (days - 1) * 86400e3).toISOString());
    let ev = all.filter((e) => dayKey(e.t) >= firstDay);
    if (only === 'link') ev = ev.filter((e) => e.l);

    const uniq = (list) => new Set(list.map((e) => e.v || e.id)).size;
    const of = (k) => ev.filter((e) => e.k === k);
    const totals = {
      linkOpens: of('link').length, linkPeople: uniq(of('link')),
      pageViews: of('page').length, pagePeople: uniq(of('page')),
      homeViews: of('home').length, homePeople: uniq(of('home')),
      priceViews: of('price').length, pricePeople: uniq(of('price')),
      clicks: of('click').length, clickPeople: uniq(of('click')),
      claims: of('claim').length, briefs: of('brief').length,
      people: uniq(ev), viaLinkPeople: uniq(ev.filter((e) => e.l))
    };
    // per day
    const series = [];
    for (let i = days - 1; i >= 0; i--) {
      const key = dayKey(new Date(now - i * 86400e3).toISOString());
      series.push({ day: key, link: 0, page: 0, home: 0, price: 0, click: 0, people: 0, _v: new Set() });
    }
    const byDay = new Map(series.map((d) => [d.day, d]));
    ev.forEach((e) => { const d = byDay.get(dayKey(e.t)); if (!d) return; if (d[e.k] != null) d[e.k]++; d._v.add(e.v || e.id); });
    series.forEach((d) => { d.people = d._v.size; delete d._v; });

    // top lists (counted per person, not per event)
    function top(fn, n) {
      const m = new Map();
      const seen = new Set();
      ev.forEach((e) => { const val = fn(e); if (!val) return; const key = (e.v || e.id) + '|' + val; if (seen.has(key)) return; seen.add(key); m.set(val, (m.get(val) || 0) + 1); });
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n || 8).map(([name, count]) => ({ name, count }));
    }
    const firstOf = new Map(); // a person's first event decides their source
    ev.forEach((e) => { const k = e.v || e.id; if (!firstOf.has(k)) firstOf.set(k, e); });
    const srcCount = new Map();
    firstOf.forEach((e) => { const n = sourceOf(e); srcCount.set(n, (srcCount.get(n) || 0) + 1); });

    // people: one row per visitor with what they did
    const people = new Map();
    ev.forEach((e) => {
      const k = e.v || e.id;
      let p = people.get(k);
      if (!p) { p = { id: String(k).slice(0, 6), first: e.t, last: e.t, country: e.c || '', city: e.ci || '', device: e.d || '', os: e.o || '', browser: e.b || '', source: sourceOf(e), viaLink: false, link: 0, page: 0, home: 0, price: 0, clicks: [], claimed: '', brief: '' }; people.set(k, p); }
      p.last = e.t;
      if (e.l) p.viaLink = true;
      if (!p.country && e.c) { p.country = e.c; p.city = e.ci || ''; }
      if (e.k === 'link') p.link++;
      else if (e.k === 'page') p.page++;
      else if (e.k === 'home') p.home++;
      else if (e.k === 'price') p.price++;
      else if (e.k === 'click') { if (p.clicks.length < 6 && !p.clicks.includes(e.x)) p.clicks.push(e.x); }
      else if (e.k === 'claim') p.claimed = e.x || 'yes';
      else if (e.k === 'brief') p.brief = e.x || 'yes';
    });
    const peopleList = [...people.values()].sort((a, b) => Date.parse(b.last) - Date.parse(a.last)).slice(0, 150);

    const recent = ev.slice(-60).reverse().map((e) => ({ t: e.t, k: e.k, who: String(e.v || e.id).slice(0, 6), country: e.c || '', city: e.ci || '', device: e.d || '', browser: e.b || '', source: sourceOf(e), viaLink: !!e.l, page: e.p || '', label: e.x || '' }));

    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = req.headers['x-forwarded-host'] || req.headers.host || '';
    res.json({
      link: host ? `${proto}://${host}/coach` : '/coach',
      days, since: (s.coachStats && s.coachStats.since) || '', stored: all.length, max: MAX_EVENTS,
      totals, series,
      sources: [...srcCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count })),
      countries: top((e) => e.c, 8),
      cities: top((e) => (e.ci ? e.ci + (e.c ? ', ' + e.c : '') : ''), 8),
      devices: top((e) => e.d, 4),
      browsers: top((e) => e.b, 8),
      clicks: (() => { const m = new Map(); of('click').forEach((e) => m.set(e.x, (m.get(e.x) || 0) + 1)); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count })); })(),
      people: peopleList, recent
    });
  }));

  // ---- admin: start the counts again ----
  app.post('/api/coach-stats/clear', wrap(async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Please sign in.' });
    if (!req.body || req.body.confirm !== 'clear') return res.status(400).json({ error: 'Please confirm.' });
    await mutateStore((s) => { s.coachStats = { events: [], since: new Date().toISOString() }; });
    res.json({ ok: true });
  }));
};
module.exports.isBot = isBot;
module.exports.sourceOf = sourceOf;
