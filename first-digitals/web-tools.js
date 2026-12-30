'use strict';
// Web tools (Task 53): a safe built-in browser for the admin.
// - Search the web (Google results through Serper, or Tavily), Google Maps businesses, images, Pinterest.
// - Read any page in a clean "reader" view (no scripts), with the contacts found on it (email, phone, WhatsApp, socials).
// - Lead finder: search -> check each business website -> score how well it fits First Digitals -> draft a first message. You approve.
// - Free resources for video edits: Pexels, Pixabay, Openverse, Wikimedia Commons (licence + credit kept), Pinterest as reference only.
// Keys live in the store (admin-only, never sent to the browser) or in Vercel env vars.
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const zlib = require('zlib');
const crypto = require('crypto');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BOT_UA = 'FirstDigitalsWebTools/1.0 (https://first-digitals.vercel.app; femilawalseyi@gmail.com)';
const KEY_NAMES = ['serper', 'tavily', 'pexels', 'pixabay', 'openverseId', 'openverseSecret'];
const ENV_OF = { serper: 'SERPER_API_KEY', tavily: 'TAVILY_API_KEY', pexels: 'PEXELS_API_KEY', pixabay: 'PIXABAY_API_KEY', openverseId: 'OPENVERSE_CLIENT_ID', openverseSecret: 'OPENVERSE_CLIENT_SECRET' };
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- safe fetch (no private / internal addresses, ever) ----------------
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const s = ip.toLowerCase();
  if (s === '::' || s === '::1') return true;
  if (s.startsWith('::ffff:')) return privateIp(s.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s);
}
function safeLookup(host, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(host, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = (addrs || []).filter((a) => !privateIp(a.address));
    if (!ok.length || ok.length !== addrs.length) return cb(Object.assign(new Error('That address is not allowed.'), { code: 'EBLOCKED' }));
    if (opts && opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}
function checkUrl(u) {
  let x; try { x = new URL(String(u)); } catch (_) { return null; }
  if (!/^https?:$/.test(x.protocol)) return null;
  if (x.username || x.password) return null;
  if (x.port && !['80', '443', '8080', '8443'].includes(x.port)) return null;
  if (net.isIP(x.hostname.replace(/^\[|\]$/g, '')) && privateIp(x.hostname.replace(/^\[|\]$/g, ''))) return null;
  if (/^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(x.hostname)) return null;
  x.hash = '';
  return x;
}
// GET (or POST) a public URL. Returns { status, url, headers, body: Buffer, type }. Never throws for HTTP errors.
function safeFetch(u, o = {}) {
  const maxBytes = o.maxBytes || 3 * 1048576; const timeout = o.timeout || 9000; const max = o.redirects == null ? 5 : o.redirects;
  return new Promise((resolve, reject) => {
    let hops = 0; const t0 = Date.now();
    const go = (cur) => {
      const x = checkUrl(cur); if (!x) return reject(Object.assign(new Error('That web address is not allowed.'), { status: 400 }));
      const lib = x.protocol === 'https:' ? https : http;
      const headers = Object.assign({ 'User-Agent': o.ua || UA, Accept: o.accept || 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-NG,en;q=0.9', 'Accept-Encoding': 'gzip, deflate, br' }, o.headers || {});
      let body = o.body; if (body && typeof body !== 'string' && !Buffer.isBuffer(body)) { body = JSON.stringify(body); headers['Content-Type'] = headers['Content-Type'] || 'application/json'; }
      if (body) headers['Content-Length'] = Buffer.byteLength(body);
      const req = lib.request(x, { method: o.method || 'GET', headers, lookup: safeLookup, timeout: Math.max(1000, timeout - (Date.now() - t0)) }, (res) => {
        const loc = res.headers.location;
        if (res.statusCode >= 300 && res.statusCode < 400 && loc && hops < max && (o.method || 'GET') === 'GET') { res.resume(); hops++; let nx; try { nx = new URL(loc, x).toString(); } catch (_) { return reject(new Error('Bad redirect.')); } return go(nx); }
        const enc = String(res.headers['content-encoding'] || '').toLowerCase();
        let stream = res;
        if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        const chunks = []; let n = 0; let cut = false;
        stream.on('data', (c) => { if (cut) return; n += c.length; if (n > maxBytes) { cut = true; chunks.push(c.slice(0, c.length - (n - maxBytes))); req.destroy(); finish(); return; } chunks.push(c); });
        let done = false;
        const finish = () => { if (done) return; done = true; resolve({ status: res.statusCode, url: x.toString(), headers: res.headers, body: Buffer.concat(chunks), type: String(res.headers['content-type'] || '').toLowerCase(), cut }); };
        stream.on('end', finish); stream.on('error', (e) => (chunks.length ? finish() : reject(e)));
      });
      req.on('timeout', () => req.destroy(Object.assign(new Error('The page took too long to answer.'), { status: 504 })));
      req.on('error', (e) => reject(e.code === 'EBLOCKED' ? Object.assign(new Error('That web address is not allowed.'), { status: 400 }) : e.status ? e : Object.assign(new Error(e.code === 'ENOTFOUND' ? 'That website could not be found.' : 'That website could not be reached.'), { status: 502 })));
      if (body) req.write(body);
      req.end();
    };
    go(u);
  });
}
async function getJson(u, o = {}) {
  const r = await safeFetch(u, Object.assign({ accept: 'application/json', ua: o.ua || BOT_UA }, o));
  let j = null; try { j = JSON.parse(r.body.toString('utf8') || 'null'); } catch (_) {}
  return { status: r.status, json: j, headers: r.headers };
}

// ---------------- HTML -> clean reader blocks ----------------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ouml: 'ö', uuml: 'ü', auml: 'ä', naira: '₦' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; } catch (_) { return ''; } }
    return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
  });
}
const squash = (s) => decode(s).replace(/\s+/g, ' ').trim();
function attr(tag, name) { const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m ? decode(m[2] != null ? m[2] : m[3] != null ? m[3] : m[4]) : ''; }
function absUrl(u, base) { if (!u) return ''; u = String(u).trim(); if (/^(javascript|data|blob|about):/i.test(u)) return ''; try { const x = new URL(u, base); return /^(https?|mailto|tel):$/.test(x.protocol) ? x.toString() : ''; } catch (_) { return ''; } }
function metaOf(html) {
  const out = {};
  const re = /<meta\b[^>]*>/gi; let m;
  while ((m = re.exec(html))) { const k = (attr(m[0], 'property') || attr(m[0], 'name') || attr(m[0], 'itemprop')).toLowerCase(); const v = attr(m[0], 'content'); if (k && v && out[k] == null) out[k] = v; }
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html); out.__title = t ? squash(t[1]) : '';
  return out;
}
const DROP = /<(script|style|noscript|svg|template|iframe|object|canvas|select|textarea|form)\b[\s\S]*?<\/\1\s*>/gi;
function readerFrom(html, base) {
  const meta = metaOf(html);
  let body = html.replace(/<!--[\s\S]*?-->/g, '').replace(DROP, ' ');
  const pick = (tag) => { const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)<\\/${tag}>`, 'i'); const m = re.exec(body); return m && m[1].replace(/<[^>]+>/g, '').trim().length > 400 ? m[1] : null; };
  const main = pick('main') || pick('article') || (/<body\b[^>]*>([\s\S]*)<\/body>/i.exec(body) || [null, body])[1];
  const blocks = []; const links = new Map(); const imgs = new Set();
  let cur = null; let curTag = '';
  const flush = () => { if (cur && cur.parts.some((p) => (p.text || '').trim())) { cur.parts = cur.parts.filter((p) => p.text); cur.parts.forEach((p) => { p.text = p.text.replace(/\s+/g, ' '); }); if (cur.parts.length) { cur.parts[0].text = cur.parts[0].text.replace(/^\s+/, ''); cur.parts[cur.parts.length - 1].text = cur.parts[cur.parts.length - 1].text.replace(/\s+$/, ''); } blocks.push(cur); } cur = null; curTag = ''; };
  const start = (t, extra) => { flush(); cur = Object.assign({ t, parts: [] }, extra || {}); curTag = t; };
  const tokens = main.split(/(<[^>]+>)/);
  let aHref = ''; let skipDepth = 0;
  for (const tk of tokens) {
    if (blocks.length > 600) break;
    if (!tk) continue;
    if (tk[0] === '<') {
      const m = /^<\s*(\/)?\s*([a-z0-9]+)/i.exec(tk); if (!m) continue;
      const close = !!m[1]; const tag = m[2].toLowerCase();
      if (/^h[1-6]$/.test(tag)) { if (close) flush(); else start('h', { l: Math.min(4, Math.max(1, Number(tag[1]))) }); continue; }
      if (tag === 'p' || tag === 'blockquote' || tag === 'figcaption' || tag === 'dd' || tag === 'dt' || tag === 'address') { if (close) flush(); else start(tag === 'blockquote' ? 'q' : 'p'); continue; }
      if (tag === 'li') { if (close) flush(); else start('li'); continue; }
      if (tag === 'td' || tag === 'th') { if (!close && !cur) start('p'); else if (cur && !close) cur.parts.push({ text: ' · ' }); continue; }
      if (tag === 'tr' || tag === 'div' || tag === 'section' || tag === 'header' || tag === 'footer' || tag === 'ul' || tag === 'ol' || tag === 'table') { if (cur && curTag === 'p' && close) flush(); continue; }
      if (tag === 'br') { if (cur) cur.parts.push({ text: ' ' }); continue; }
      if (tag === 'pre') { if (close) flush(); else start('pre'); continue; }
      if (tag === 'img' && !close) {
        let src = attr(tk, 'src'); const ds = attr(tk, 'data-src') || attr(tk, 'data-lazy-src') || attr(tk, 'data-original');
        if (ds || !src || src.startsWith('data:')) src = ds || (attr(tk, 'srcset') || attr(tk, 'data-srcset')).split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean).pop() || src;
        const a = absUrl(src, base); if (!a || !/^https?:/.test(a) || imgs.has(a)) continue;
        const w = Number(attr(tk, 'width')) || 0; if (w && w < 60) continue;
        if (/sprite|pixel|spacer|1x1|tracking/i.test(a)) continue;
        imgs.add(a); flush(); blocks.push({ t: 'img', src: a, alt: clip(squash(attr(tk, 'alt')), 200) }); continue;
      }
      if (tag === 'a') {
        if (close) { aHref = ''; continue; }
        aHref = absUrl(attr(tk, 'href'), base);
        if (aHref && /^https?:/.test(aHref) && !links.has(aHref) && links.size < 400) links.set(aHref, squash(attr(tk, 'title') || attr(tk, 'aria-label')));
        continue;
      }
      continue;
    }
    if (skipDepth) continue;
    const text = decode(tk);
    if (!text.trim()) { if (cur && text) cur.parts.push({ text: ' ' }); continue; }
    if (!cur) start('p');
    if (aHref) { cur.parts.push({ text, a: aHref }); const prev = links.get(aHref); if (aHref.startsWith('http') && !prev) links.set(aHref, clip(squash(text), 120)); }
    else cur.parts.push({ text });
  }
  flush();
  // merge tiny repeated menu items into fewer blocks; drop empty
  const out = blocks.filter((b) => b.t === 'img' || b.parts.map((p) => p.text).join('').trim().length > 1).slice(0, 500);
  return {
    title: meta['og:title'] || meta.__title || '', description: meta['og:description'] || meta.description || '', image: absUrl(meta['og:image'] || meta['twitter:image'], base), site: meta['og:site_name'] || '',
    blocks: out, links: [...links.entries()].slice(0, 300).map(([u, t]) => ({ u, t: clip(t, 120) })),
  };
}

// ---------------- contacts + "fit" signals for a business website ----------------
const SOCIAL = [['instagram', /instagram\.com\/(?!p\/|reel\/|explore|accounts|about|developer|legal)([A-Za-z0-9_.]{2,30})/i], ['facebook', /facebook\.com\/(?!sharer|share|plugins|dialog|tr\b|login|policies)([A-Za-z0-9_.\-]{2,60})/i], ['linkedin', /linkedin\.com\/(company|in)\/([A-Za-z0-9_\-%.]{2,80})/i], ['x', /(?:twitter|x)\.com\/(?!intent|share|home|search|i\/)([A-Za-z0-9_]{2,20})/i], ['tiktok', /tiktok\.com\/@([A-Za-z0-9_.]{2,30})/i], ['youtube', /youtube\.com\/(?:@|channel\/|c\/|user\/)([A-Za-z0-9_\-.]{2,60})/i]];
function contactsFrom(html, base) {
  const text = decode(html.replace(DROP, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  const hrefs = []; const re = /href\s*=\s*("([^"]*)"|'([^']*)')/gi; let m;
  while ((m = re.exec(html))) hrefs.push(decode(m[2] != null ? m[2] : m[3]));
  const emails = new Set(); const phones = new Set(); const whatsapp = new Set(); const socials = {};
  for (const h of hrefs) {
    if (/^mailto:/i.test(h)) { const e = h.slice(7).split('?')[0].trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) emails.add(decodeURIComponent(e)); }
    else if (/^tel:/i.test(h)) { const p = h.slice(4).replace(/[^\d+]/g, ''); if (p.replace(/\D/g, '').length >= 7) phones.add(p); }
    else if (/wa\.me\/|api\.whatsapp\.com\/send|whatsapp\.com\/send/i.test(h)) { const n = (/wa\.me\/(\+?\d{7,15})/i.exec(h) || /phone=(\+?\d{7,15})/i.exec(h) || [])[1]; whatsapp.add(n ? '+' + n.replace(/^\+/, '') : h); }
    for (const [k, rx] of SOCIAL) { if (socials[k]) continue; const s = rx.exec(h); if (s) { const u = absUrl(h, base); if (u) socials[k] = u.split('?')[0]; } }
  }
  (text.match(/[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,120}\.[A-Za-z]{2,10}/g) || []).forEach((e) => { e = e.toLowerCase(); if (!/\.(png|jpe?g|gif|webp|svg|css|js)$/.test(e) && !/(sentry|wixpress|example|domain\.com|email\.com|yourmail|godaddy)/.test(e)) emails.add(e); });
  (text.match(/(?:\+?234[\s\-.]?|\b0)[789][01][\s\-.]?\d{3,4}[\s\-.]?\d{3,4}\b/g) || []).forEach((p) => { const d = p.replace(/[^\d+]/g, ''); if (d.replace(/\D/g, '').length >= 10 && d.replace(/\D/g, '').length <= 14) phones.add(d); });
  const norm = (p) => { let d = p.replace(/[^\d]/g, ''); if (d.startsWith('234')) d = '0' + d.slice(3); return d; };
  const seen = new Set(); const ph = [...phones].filter((p) => { const k = norm(p); if (seen.has(k)) return false; seen.add(k); return true; });
  return { emails: [...emails].slice(0, 8), phones: ph.slice(0, 8), whatsapp: [...whatsapp].slice(0, 4), socials };
}
function signalsFrom(html, r, base) {
  const low = html.toLowerCase(); const meta = metaOf(html); const yr = new Date().getFullYear();
  const years = (html.match(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi) || []).map((s) => Number(s.match(/(\d{4})\s*$/)[1])).filter((y) => y > 1995 && y <= yr + 1);
  const copyright = years.length ? Math.max(...years) : null;
  const gen = (meta.generator || '').toLowerCase();
  return {
    https: String(base).startsWith('https:'),
    mobile: /<meta[^>]+name=["']?viewport/i.test(html),
    description: !!(meta.description || meta['og:description']),
    title: meta.__title || '',
    video: /<video\b|youtube\.com\/embed|youtube-nocookie\.com|player\.vimeo\.com|wistia|\.mp4["'?]/i.test(html),
    copyright,
    builder: /wix\.com|wixstatic/.test(low) ? 'Wix' : /wp-content|wordpress/.test(low) || gen.includes('wordpress') ? 'WordPress' : /squarespace/.test(low) ? 'Squarespace' : /shopify/.test(low) ? 'Shopify' : /webflow/.test(low) ? 'Webflow' : gen ? meta.generator : '',
    kb: Math.round(html.length / 1024),
    analytics: /googletagmanager|google-analytics|gtag\(|fbq\(/.test(low),
  };
}
// how well this business fits First Digitals (video editing, design, branding, websites, social, ads, data)
function scoreLead(c, s, place) {
  let score = 30; const why = []; const pitch = [];
  const reach = c.emails.length + c.phones.length + c.whatsapp.length + (place && place.phone ? 1 : 0);
  if (reach) { score += 15; why.push('You can reach them (' + [c.emails.length && 'email', (c.phones.length || (place && place.phone)) && 'phone', c.whatsapp.length && 'WhatsApp'].filter(Boolean).join(', ') + ').'); } else { score -= 10; why.push('No email or phone found on the site.'); }
  if (s) {
    if (!s.video) { score += 15; why.push('No video on their website.'); pitch.push('video'); }
    if (!s.mobile) { score += 12; why.push('Website is not set up for phones.'); pitch.push('website'); }
    if (s.copyright && s.copyright < new Date().getFullYear() - 1) { score += 10; why.push(`Website footer still says ${s.copyright}.`); pitch.push('website'); }
    if (!s.https) { score += 6; why.push('Website is not secure (no https).'); pitch.push('website'); }
    if (!s.description) { score += 5; why.push('No search description (weak on Google).'); pitch.push('seo'); }
    if (!s.analytics) { score += 3; why.push('No analytics or ad tracking found.'); pitch.push('ads'); }
  } else if (place) { score += 12; why.push(place.website ? 'Website could not be checked.' : 'No website on Google Maps.'); pitch.push('website'); }
  const soc = Object.keys(c.socials);
  if (soc.includes('instagram') || soc.includes('tiktok') || soc.includes('facebook')) { score += 8; why.push('Active on social media (' + soc.filter((k) => ['instagram', 'tiktok', 'facebook'].includes(k)).join(', ') + '): needs content.'); pitch.push('social'); }
  if (!soc.includes('youtube') && s && !s.video) pitch.push('video');
  if (place && place.rating >= 4 && place.ratingCount >= 10) { score += 5; why.push(`Good reviews on Google (${place.rating}★, ${place.ratingCount}).`); }
  if (place && place.ratingCount > 300) { score -= 5; }
  return { score: Math.max(0, Math.min(100, score)), why, pitch: [...new Set(pitch)] };
}
const PITCH = {
  video: 'short, professionally edited videos for your website and social pages',
  website: 'a fast, modern website that works well on phones',
  social: 'consistent, eye-catching social media content',
  seo: 'getting found on Google when people search for what you do',
  ads: 'digital ads that bring in customers you can measure',
};
const SHORT = { video: 'video editing', website: 'website design', social: 'social media content', seo: 'showing up on Google (SEO)', ads: 'digital ads' };
function draftMessage(lead, o = {}) {
  const name = lead.name || 'there'; const firstPitch = (lead.pitch || [])[0] || 'video';
  const reason = (lead.why || []).find((w) => /No video|not set up for phones|still says|not secure|search description|social media/.test(w));
  const hook = reason ? reason.replace(/\.$/, '').replace(/^Website/, 'your website').replace(/^No video on their website/, 'there is no video on your website yet').replace(/^Active on social media \(([^)]+)\): needs content/, 'you are active on $1') : '';
  const lines = [
    `Hello ${name} team,`,
    '',
    `I came across ${lead.name ? lead.name : 'your business'}${lead.website ? ' (' + String(lead.website).replace(/^https?:\/\//, '').replace(/\/$/, '') + ')' : ''}${hook ? ' and noticed ' + hook : ''}.`,
    `At First Digitals we help businesses with ${PITCH[firstPitch]}.${(lead.pitch || []).length > 1 ? ' We can also help with ' + lead.pitch.slice(1, 3).map((p) => SHORT[p]).join(' and ') + '.' : ''}`,
    'Would you be open to a quick chat this week? I can share a few ideas for you, free.',
    '',
    'Best regards,',
    o.sender || 'First Digitals',
  ];
  return lines.join('\n');
}
const DIRECTORY = /(^|\.)((facebook|instagram|linkedin|twitter|x|tiktok|youtube|pinterest|wikipedia|google|bing|yelp|tripadvisor|jiji|nairaland|vconnect|businesslist|finelib|ngcareers|jobberman|indeed|glassdoor|propertypro|nigeriapropertycentre|amazon|jumia|konga|reddit|quora|medium|blogspot|wordpress|crunchbase|yellowpages|bloomberg|clutch|upwork|fiverr|trustpilot|yell|angi|thumbtack|houzz|bbb|manta|g2|capterra|goodfirms|designrush|sortlist|dribbble|behance|forbes|punchng|vanguardngr|guardian|thecable|premiumtimesng|legit|bbc|cnn)\.[a-z.]+)$/i;
const isDirectory = (u) => { try { return DIRECTORY.test(new URL(u).hostname.replace(/^www\./, '')); } catch (_) { return true; } };
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };

// ---------------- free media libraries ----------------
const LIC = {
  pexels: { name: 'Pexels License', url: 'https://www.pexels.com/license/', credit: false },
  pixabay: { name: 'Pixabay Content License', url: 'https://pixabay.com/service/license-summary/', credit: false },
};
function ovLicense(r) { const l = String(r.license || '').toLowerCase(); const v = r.license_version || ''; return { name: l === 'cc0' ? 'CC0 (public domain)' : l === 'pdm' ? 'Public domain' : `CC ${l.toUpperCase()} ${v}`.trim(), url: r.license_url || '', credit: !['cc0', 'pdm'].includes(l), shareAlike: l.includes('sa') }; }
function wmLicense(meta) { const n = squash(((meta.LicenseShortName || {}).value) || ''); const l = n.toLowerCase(); return { name: n || 'See source page', url: ((meta.LicenseUrl || {}).value) || '', credit: !/public domain|cc0|pd\b|no restrictions/.test(l), shareAlike: /sa\b|share/.test(l), ok: /cc0|public domain|cc[ -]by|pd\b|no restrictions|attribution/.test(l) && !/nc|nd/.test(l) }; }
const strip = (h) => squash(String(h || '').replace(/<[^>]+>/g, ' '));
function cleanName(s, ext) { return (clip(String(s || 'file').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), 48) || 'file') + '.' + ext; }

module.exports = function mountWebTools(app, d) {
  const { readStore, mutateStore, wrap, isAdmin } = d;
  const noStore = (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };
  const WT = (s) => { s.webtools = s.webtools && typeof s.webtools === 'object' ? s.webtools : {}; const w = s.webtools; w.keys = w.keys || {}; w.leads = Array.isArray(w.leads) ? w.leads : []; w.allow = Array.isArray(w.allow) ? w.allow : []; w.usage = w.usage || {}; w.history = Array.isArray(w.history) ? w.history : []; return w; };
  const keyOf = (s, k) => (WT(s).keys[k] || process.env[ENV_OF[k]] || '').trim();
  const fail = (res, e) => res.status(e.status || 500).json({ error: e.status ? e.message : 'Something went wrong. Please try again.' });
  const err = (m, st) => Object.assign(new Error(m), { status: st || 400 });

  async function who(req, s) {
    if (isAdmin(req)) return { admin: true, id: 'admin', name: 'Admin' };
    const cw = app.locals.fdCurrentWorker; if (!cw) return null;
    const { w } = await cw(req); if (!w || w.status !== 'active') return null;
    return WT(s).allow.includes(w.id) ? { admin: false, id: w.id, name: w.name } : null;
  }
  async function gate(req, res, adminOnly) {
    const s = await readStore(); const u = await who(req, s);
    if (!u) { res.status(401).json({ error: isAdmin(req) ? 'Please log in.' : 'Please log in as the admin, or ask the admin to give you access to the Browser.' }); return null; }
    if (adminOnly && !u.admin) { res.status(403).json({ error: 'Only the admin can do that.' }); return null; }
    return { s, u };
  }
  // count paid-provider calls per month so you see what is left of the free allowance
  const month = () => new Date().toISOString().slice(0, 7);
  async function count(provider, n = 1) { try { await mutateStore((s) => { const u = WT(s).usage; const m = month(); u[provider] = u[provider] && u[provider].m === m ? u[provider] : { m, n: 0, total: (u[provider] || {}).total || 0 }; u[provider].n += n; u[provider].total = (u[provider].total || 0) + n; }); } catch (_) {} }
  const cache = new Map(); // in-memory, 15 minutes
  const cached = async (k, fn, ms = 15 * 60000) => { const c = cache.get(k); if (c && Date.now() - c.t < ms) return c.v; const v = await fn(); cache.set(k, { t: Date.now(), v }); if (cache.size > 400) cache.delete(cache.keys().next().value); return v; };

  // ---------- providers ----------
  async function serper(s, kind, q, extra) {
    const key = keyOf(s, 'serper'); if (!key) return null;
    return cached(`serper:${kind}:${q}:${JSON.stringify(extra || {})}`, async () => {
      const r = await getJson(`https://google.serper.dev/${kind}`, { method: 'POST', body: Object.assign({ q, hl: 'en', num: 10 }, extra || {}), headers: { 'X-API-KEY': key }, ua: UA, timeout: 12000 });
      if (r.status === 401 || r.status === 403) throw err('The Serper key was refused. Check it in Browser → Settings.', 502);
      if (r.status === 400 && /credits/i.test(JSON.stringify(r.json || ''))) throw err('Your Serper searches are used up. Add Tavily (1,000 free a month) or buy Serper credits.', 402);
      if (r.status !== 200 || !r.json) throw err('Google search did not answer. Try again.', 502);
      count('serper', kind === 'maps' || kind === 'places' ? 1 : 1); return r.json;
    });
  }
  async function tavily(s, q, o = {}) {
    const key = keyOf(s, 'tavily'); if (!key) return null;
    return cached(`tavily:${q}:${JSON.stringify(o)}`, async () => {
      const r = await getJson('https://api.tavily.com/search', { method: 'POST', body: Object.assign({ query: q, max_results: 10, search_depth: 'basic', include_images: !!o.images, country: o.country || undefined }, o.domains ? { include_domains: o.domains } : {}), headers: { Authorization: 'Bearer ' + key }, ua: UA, timeout: 15000 });
      if (r.status === 401 || r.status === 403) throw err('The Tavily key was refused. Check it in Browser → Settings.', 502);
      if (r.status === 429 || r.status === 432 || r.status === 433) throw err('Tavily free searches for this month are used up. They reset on the 1st.', 402);
      if (r.status !== 200 || !r.json) throw err('Web search did not answer. Try again.', 502);
      count('tavily'); return r.json;
    });
  }
  function noSearchKey() { return err('Add a free search key first (Browser → Settings): Serper gives Google results, Tavily gives 1,000 free searches a month.', 412); }
  async function webSearch(s, q, page) {
    const sj = await serper(s, 'search', q, page > 1 ? { page } : null);
    if (sj) return { engine: 'Google', results: (sj.organic || []).map((r) => ({ title: r.title, url: r.link, snippet: r.snippet || '', date: r.date || '' })), related: (sj.relatedSearches || []).map((r) => r.query).slice(0, 8), people: (sj.peopleAlsoAsk || []).map((r) => r.question).slice(0, 4) };
    const tj = await tavily(s, q, {}); // Task 55: worldwide, no country bias
    if (tj) return { engine: 'Tavily', results: (tj.results || []).map((r) => ({ title: r.title, url: r.url, snippet: clip(r.content || '', 300) })), related: [] };
    throw noSearchKey();
  }
  async function placesSearch(s, q) {
    const sj = await serper(s, 'places', q);
    if (!sj) throw err('Google Maps business search needs the free Serper key (Browser → Settings).', 412);
    return { engine: 'Google Maps', results: (sj.places || []).map((p) => ({ name: p.title, address: p.address || '', phone: p.phoneNumber || '', website: p.website || '', rating: p.rating || null, ratingCount: p.ratingCount || 0, category: p.category || '', cid: p.cid || '', maps: p.cid ? `https://www.google.com/maps?cid=${p.cid}` : '' })) };
  }
  async function imageSearch(s, q) {
    const sj = await serper(s, 'images', q);
    if (sj) return { engine: 'Google Images', results: (sj.images || []).map((r) => ({ title: r.title, image: r.imageUrl, thumb: r.thumbnailUrl || r.imageUrl, url: r.link, source: r.source || r.domain || '', w: r.imageWidth, h: r.imageHeight })) };
    const tj = await tavily(s, q, { images: true });
    if (tj) return { engine: 'Tavily', results: (tj.images || []).map((u) => (typeof u === 'string' ? { image: u, thumb: u, url: u, title: '' } : { image: u.url, thumb: u.url, url: u.url, title: u.description || '' })) };
    throw noSearchKey();
  }
  // Pinterest: search through Google Images/Tavily limited to pinterest.com; a pasted Pin link works with no key.
  async function pinOf(url) {
    const x = checkUrl(url); if (!x || !/(^|\.)pinterest\.[a-z.]+$|^pin\.it$/i.test(x.hostname)) throw err('That is not a Pinterest link.');
    let pinUrl = x.toString();
    if (/^pin\.it$/i.test(x.hostname)) { const r = await safeFetch(pinUrl, { redirects: 5 }); pinUrl = r.url; }
    const o = await getJson('https://www.pinterest.com/oembed.json?url=' + encodeURIComponent(pinUrl.split('?')[0]), { ua: UA });
    let image = ''; let title = ''; let author = '';
    if (o.status === 200 && o.json) { title = o.json.title || ''; author = o.json.author_name || ''; image = (o.json.thumbnail_url || '').replace('/236x/', '/736x/'); }
    if (!image) { const r = await safeFetch(pinUrl, { maxBytes: 2 * 1048576 }); const m = metaOf(r.body.toString('utf8')); image = m['og:image'] || ''; title = title || m['og:title'] || m.__title || ''; }
    if (!image) throw err('Pinterest did not share a picture for that link. Open it and save the picture yourself.', 404);
    return { title: clip(title, 200), image, thumb: image.replace('/736x/', '/236x/'), url: pinUrl.split('?')[0], source: 'Pinterest', author };
  }
  async function pinterestSearch(s, q) {
    const sj = await serper(s, 'images', q + ' site:pinterest.com');
    if (sj) return { engine: 'Pinterest (via Google)', results: (sj.images || []).filter((r) => /pinterest\./i.test(r.link || '') || /pinimg\.com/.test(r.imageUrl || '')).map((r) => ({ title: r.title, image: r.imageUrl, thumb: r.thumbnailUrl || r.imageUrl, url: r.link, source: 'Pinterest', w: r.imageWidth, h: r.imageHeight })) };
    const tj = await tavily(s, q, { images: true, domains: ['pinterest.com'] });
    if (tj) return { engine: 'Pinterest (via Tavily)', results: [...(tj.images || []).map((u) => ({ image: typeof u === 'string' ? u : u.url, thumb: typeof u === 'string' ? u : u.url, url: '', title: typeof u === 'string' ? '' : (u.description || ''), source: 'Pinterest' })), ...(tj.results || []).filter((r) => /\/pin\//.test(r.url)).map((r) => ({ url: r.url, title: r.title, source: 'Pinterest', needsLookup: true }))] };
    throw err('Pinterest search needs a free search key (Browser → Settings). With no key you can still paste a Pin link.', 412);
  }

  let ovToken = { t: '', exp: 0 };
  async function openverseAuth(s) {
    const id = keyOf(s, 'openverseId'); const sec = keyOf(s, 'openverseSecret'); if (!id || !sec) return {};
    if (ovToken.t && Date.now() < ovToken.exp) return { Authorization: 'Bearer ' + ovToken.t };
    const r = await safeFetch('https://api.openverse.org/v1/auth_tokens/token/', { method: 'POST', body: `grant_type=client_credentials&client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(sec)}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, ua: BOT_UA, accept: 'application/json' });
    let j = null; try { j = JSON.parse(r.body.toString()); } catch (_) {}
    if (j && j.access_token) { ovToken = { t: j.access_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 120) * 1000 }; return { Authorization: 'Bearer ' + ovToken.t }; }
    return {};
  }
  // one item shape for every library: { id, src, kind:'image'|'video'|'audio', title, thumb, preview, file, ext, w, h, dur, size, author, authorUrl, page, licence:{name,url,credit,shareAlike} }
  async function pexels(s, q, kind) {
    const key = keyOf(s, 'pexels'); if (!key || kind === 'audio') return [];
    const r = await getJson(kind === 'video' ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&per_page=18` : `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=18`, { headers: { Authorization: key }, ua: UA });
    if (r.status === 401 || r.status === 403) throw err('The Pexels key was refused. Check it in Browser → Settings.', 502);
    if (r.status !== 200 || !r.json) return [];
    if (kind === 'video') return (r.json.videos || []).map((v) => {
      const files = (v.video_files || []).filter((f) => /mp4/.test(f.file_type || '') && f.width);
      const best = files.filter((f) => f.width <= 1920 && f.height <= 1920).sort((a, b) => b.width * b.height - a.width * a.height)[0] || files[0] || {};
      const prev = files.filter((f) => f.width <= 960).sort((a, b) => b.width - a.width)[0] || best;
      return { id: 'px' + v.id, src: 'Pexels', kind: 'video', title: (v.url || '').split('/').filter(Boolean).pop().replace(/-\d+$/, '').replace(/-/g, ' ') || 'Pexels video', thumb: v.image, preview: prev.link, file: best.link, ext: 'mp4', w: best.width || v.width, h: best.height || v.height, dur: v.duration, author: (v.user || {}).name || '', authorUrl: (v.user || {}).url || '', page: v.url, licence: LIC.pexels };
    });
    return (r.json.photos || []).map((p) => ({ id: 'pp' + p.id, src: 'Pexels', kind: 'image', title: p.alt || 'Pexels photo', thumb: (p.src || {}).medium, preview: (p.src || {}).large, file: (p.src || {}).large2x || (p.src || {}).original, ext: 'jpg', w: p.width, h: p.height, author: p.photographer || '', authorUrl: p.photographer_url || '', page: p.url, licence: LIC.pexels }));
  }
  async function pixabay(s, q, kind) {
    const key = keyOf(s, 'pixabay'); if (!key || kind === 'audio') return [];
    const r = await getJson(kind === 'video' ? `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=18&safesearch=true` : `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&per_page=18&safesearch=true`, { ua: UA });
    if (r.status !== 200 || !r.json) { if (r.status === 400 || r.status === 401) throw err('The Pixabay key was refused. Check it in Browser → Settings.', 502); return []; }
    if (kind === 'video') return (r.json.hits || []).map((v) => {
      const vs = v.videos || {}; const best = [vs.large, vs.medium, vs.small].find((x) => x && x.url && x.size && x.size < 95 * 1048576 && x.width <= 1920) || vs.medium || vs.small || {};
      return { id: 'pv' + v.id, src: 'Pixabay', kind: 'video', title: v.tags || 'Pixabay video', thumb: (vs.tiny || vs.small || {}).thumbnail || '', preview: (vs.tiny || vs.small || best).url, file: best.url, ext: 'mp4', w: best.width, h: best.height, dur: v.duration, size: best.size, author: v.user || '', authorUrl: v.user ? `https://pixabay.com/users/${v.user}-${v.user_id}/` : '', page: v.pageURL, licence: LIC.pixabay };
    });
    return (r.json.hits || []).map((p) => ({ id: 'pi' + p.id, src: 'Pixabay', kind: 'image', title: p.tags || 'Pixabay image', thumb: p.webformatURL, preview: p.webformatURL, file: p.largeImageURL, ext: /\.png/i.test(p.largeImageURL) ? 'png' : 'jpg', w: p.imageWidth, h: p.imageHeight, author: p.user || '', authorUrl: p.user ? `https://pixabay.com/users/${p.user}-${p.user_id}/` : '', page: p.pageURL, licence: LIC.pixabay }));
  }
  async function openverse(s, q, kind) {
    if (kind === 'video') return [];
    const h = await openverseAuth(s);
    const r = await getJson(`https://api.openverse.org/v1/${kind === 'audio' ? 'audio' : 'images'}/?q=${encodeURIComponent(q)}&license_type=commercial,modification&page_size=18&mature=false`, { headers: h });
    if (r.status === 429) throw err('Openverse allows only a few searches a day without a free key. Add one in Browser → Settings, or pick another library.', 429);
    if (r.status !== 200 || !r.json) return [];
    return (r.json.results || []).map((x) => ({ id: 'ov' + x.id, src: 'Openverse' + (x.source ? ' · ' + x.source : ''), kind: kind === 'audio' ? 'audio' : 'image', title: x.title || 'Untitled', thumb: x.thumbnail || '', preview: x.url, file: x.url, ext: kind === 'audio' ? (x.filetype || (x.url.match(/\.(mp3|wav|ogg|flac|m4a)/i) || [0, 'mp3'])[1]).toLowerCase() : (x.url.match(/\.(png|jpe?g|webp|gif)/i) || [0, 'jpg'])[1].toLowerCase().replace('jpeg', 'jpg'), w: x.width, h: x.height, dur: x.duration ? Math.round(x.duration / 1000) : null, author: x.creator || '', authorUrl: x.creator_url || '', page: x.foreign_landing_url || '', licence: ovLicense(x) }));
  }
  async function wikimedia(s, q, kind) {
    const ft = kind === 'video' ? ' filetype:video' : kind === 'audio' ? ' filetype:audio' : ' filetype:bitmap';
    const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=18&gsrsearch=${encodeURIComponent(q + ft)}&prop=imageinfo%7Cvideoinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=480&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist&viprop=derivatives`;
    let r = await getJson(wmUrl, {});
    if (r.status === 200 && r.json && r.json.error && /busy|ratelimit/i.test(r.json.error.code || '')) { await new Promise((ok) => setTimeout(ok, 1500)); r = await getJson(wmUrl, {}); }
    if (r.status !== 200) throw err(`Wikimedia is busy right now (${r.status}). Try again in a minute.`, 502);
    if (r.json && r.json.error) throw err('Wikimedia search is busy right now. Try again in a minute.', 503);
    if (!r.json || !r.json.query) return [];
    return Object.values(r.json.query.pages).sort((a, b) => (a.index || 0) - (b.index || 0)).map((p) => {
      const i = (p.imageinfo || [])[0] || {}; const m = i.extmetadata || {}; const lic = wmLicense(m); if (!lic.ok) return null;
      const name = p.title.replace(/^File:/, '');
      let file = i.url; let ext = (name.split('.').pop() || '').toLowerCase(); let w = i.width; let h = i.height;
      if (kind === 'video') {
        const der = ((p.videoinfo || [])[0] || {}).derivatives || [];
        const pick = der.filter((x) => /mp4|webm/.test(x.type || '') && (x.height || 0) <= 1080 && (x.height || 0) >= 360).sort((a, b) => (b.height || 0) - (a.height || 0))[0];
        if (pick) { file = pick.src; ext = /mp4/.test(pick.type) ? 'mp4' : 'webm'; w = pick.width; h = pick.height; } else if ((i.size || 0) > 95 * 1048576) return null;
      }
      if (kind === 'image' && (i.size || 0) > 9.5 * 1048576) file = i.thumburl ? i.thumburl.replace(/\/\d+px-/, '/2560px-') : file;
      return { id: 'wm' + p.pageid, src: 'Wikimedia Commons', kind, title: name.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' '), thumb: i.thumburl || '', preview: kind === 'image' ? i.thumburl : file, file, ext: ext === 'jpeg' ? 'jpg' : ext, w, h, dur: i.duration ? Math.round(i.duration) : null, size: i.size, author: strip((m.Artist || {}).value), authorUrl: '', page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, licence: lic };
    }).filter(Boolean);
  }
  const LIBS = { pexels, pixabay, openverse, wikimedia };
  async function mediaSearch(s, q, kind, src) {
    kind = ['image', 'video', 'audio'].includes(kind) ? kind : 'image';
    q = clip(String(q || '').trim(), 120); if (!q) throw err('Type what you are looking for.');
    const names = src && LIBS[src] ? [src] : Object.keys(LIBS);
    const out = []; const notes = [];
    await Promise.all(names.map(async (n) => {
      try { const list = await cached(`media:${n}:${kind}:${q.toLowerCase()}`, () => LIBS[n](s, q, kind), 30 * 60000); out.push(...list.map((x) => Object.assign(x, { lib: n }))); }
      catch (e) { notes.push(e.status ? e.message : `${n} did not answer.`); }
    }));
    // interleave libraries so one source does not fill the page
    const by = {}; out.forEach((x) => { (by[x.lib] = by[x.lib] || []).push(x); });
    const mixed = []; for (let i = 0; i < 18; i++) for (const n of names) if (by[n] && by[n][i]) mixed.push(by[n][i]);
    const on = { pexels: !!keyOf(s, 'pexels'), pixabay: !!keyOf(s, 'pixabay'), openverse: true, wikimedia: true, openverseKey: !!keyOf(s, 'openverseId') };
    return { kind, q, items: mixed, notes, sources: on };
  }

  // ---------- reading pages + checking a business site ----------
  async function readPage(url) {
    if (/^[a-z][a-z0-9+.-]*:(\/\/|[^0-9])/i.test(url) && !/^https?:\/\//i.test(url)) throw err('Only http and https web addresses can be opened.');
    const x = checkUrl(/^https?:\/\//i.test(url) ? url : 'https://' + url); if (!x) throw err('That web address is not allowed.');
    const r = await safeFetch(x.toString(), { maxBytes: 3 * 1048576, timeout: 10000 });
    if (/^image\//.test(r.type)) return { url: r.url, status: r.status, kind: 'image', title: r.url.split('/').pop(), blocks: [{ t: 'img', src: r.url, alt: '' }], links: [] };
    if (/^(video|audio)\//.test(r.type)) return { url: r.url, status: r.status, kind: r.type.split('/')[0], title: r.url.split('/').pop(), blocks: [], links: [] };
    if (/json|text\/plain|xml|csv/.test(r.type) && !/html/.test(r.type)) return { url: r.url, status: r.status, kind: 'text', title: r.url.split('/').pop(), blocks: [{ t: 'pre', parts: [{ text: clip(r.body.toString('utf8'), 60000) }] }], links: [] };
    if (!/html/.test(r.type) && r.type) return { url: r.url, status: r.status, kind: 'file', title: r.url.split('/').pop(), blocks: [], links: [], type: r.type };
    const html = r.body.toString('utf8');
    const rd = readerFrom(html, r.url);
    const c = contactsFrom(html, r.url);
    const js = rd.blocks.filter((b) => b.t !== 'img').reduce((n, b) => n + b.parts.reduce((m, p) => m + p.text.length, 0), 0) < 200;
    return Object.assign({ url: r.url, status: r.status, kind: 'html', contacts: c, cut: r.cut, thin: js }, rd);
  }
  async function inspect(url, place) {
    let home = null; let html = ''; let c = { emails: [], phones: [], whatsapp: [], socials: {} }; let sig = null; let error = '';
    if (url) {
      try {
        const x = checkUrl(/^https?:\/\//i.test(url) ? url : 'https://' + url); if (!x) throw err('bad url');
        const r = await safeFetch(x.toString(), { maxBytes: 2 * 1048576, timeout: 8000 }); home = r.url;
        if (r.status >= 400) throw err('The website answered with an error (' + r.status + ').');
        html = r.body.toString('utf8'); c = contactsFrom(html, r.url); sig = signalsFrom(html, r, r.url);
        // contact page often has the email/phone
        if (!c.emails.length || !c.phones.length) {
          const cand = [...html.matchAll(/href\s*=\s*["']([^"']*(contact|about)[^"']*)["']/gi)].map((m) => absUrl(decode(m[1]), r.url)).filter((u) => u && domainOf(u) === domainOf(r.url))[0];
          if (cand) { try { const r2 = await safeFetch(cand, { maxBytes: 1048576, timeout: 6000 }); const c2 = contactsFrom(r2.body.toString('utf8'), r2.url); c = { emails: [...new Set([...c.emails, ...c2.emails])].slice(0, 8), phones: [...new Set([...c.phones, ...c2.phones])].slice(0, 8), whatsapp: [...new Set([...c.whatsapp, ...c2.whatsapp])].slice(0, 4), socials: Object.assign({}, c2.socials, c.socials) }; } catch (_) {} }
        }
      } catch (e) { error = e.message || 'The website could not be opened.'; }
    }
    const m = html ? metaOf(html) : {};
    const name = (place && place.name) || clip((m['og:site_name'] || (m.__title || '').split(/\s[|\-–—:]\s/)[0] || domainOf(url)).trim(), 100);
    const sc = scoreLead(c, sig, place);
    const lead = { name, website: home || url || '', domain: domainOf(home || url || ''), emails: c.emails, phones: [...new Set([...(place && place.phone ? [place.phone.replace(/\s+/g, '')] : []), ...c.phones])].slice(0, 6), whatsapp: c.whatsapp, socials: c.socials, signals: sig, score: sc.score, why: sc.why, pitch: sc.pitch, error, address: (place && place.address) || '', category: (place && place.category) || '', rating: (place && place.rating) || null, ratingCount: (place && place.ratingCount) || 0, maps: (place && place.maps) || '', description: clip(m.description || m['og:description'] || '', 300) };
    lead.message = draftMessage(lead);
    return lead;
  }

  // ---------- routes ----------
  const maskKey = (v) => (v ? v.slice(0, 3) + '…' + v.slice(-3) : '');
  function status(s, u) {
    const w = WT(s);
    const src = (k) => ({ on: !!keyOf(s, k), from: w.keys[k] ? 'settings' : process.env[ENV_OF[k]] ? 'vercel' : '', masked: u.admin ? maskKey(keyOf(s, k)) : '' });
    return { me: u, search: { serper: src('serper'), tavily: src('tavily') }, media: { pexels: src('pexels'), pixabay: src('pixabay'), openverse: src('openverseId'), wikimedia: { on: true } }, usage: Object.fromEntries(Object.entries(w.usage).map(([k, v]) => [k, { month: v.m === month() ? v.n : 0, total: v.total || 0 }])), leads: w.leads.length, allow: u.admin ? w.allow : undefined, workers: u.admin ? ((s.team || {}).workers || []).filter((x) => x.status === 'active').map((x) => ({ id: x.id, name: x.name, role: x.role || '' })) : undefined };
  }
  app.get('/api/web/status', noStore, wrap(async (req, res) => { const g = await gate(req, res); if (!g) return; res.json(status(g.s, g.u)); }));
  app.post('/api/web/keys', noStore, wrap(async (req, res) => {
    const g = await gate(req, res, true); if (!g) return;
    const b = req.body || {}; const tests = {};
    // quick live check of each new key so you know at once if it works
    const test = async (k, v) => {
      try {
        if (k === 'serper') { const r = await getJson('https://google.serper.dev/search', { method: 'POST', body: { q: 'first digitals', num: 1 }, headers: { 'X-API-KEY': v }, ua: UA }); return r.status === 200 ? 'ok' : 'refused (' + r.status + ')'; }
        if (k === 'tavily') { const r = await getJson('https://api.tavily.com/search', { method: 'POST', body: { query: 'first digitals', max_results: 1 }, headers: { Authorization: 'Bearer ' + v }, ua: UA }); return r.status === 200 ? 'ok' : 'refused (' + r.status + ')'; }
        if (k === 'pexels') { const r = await getJson('https://api.pexels.com/v1/search?query=office&per_page=1', { headers: { Authorization: v }, ua: UA }); return r.status === 200 ? 'ok' : 'refused (' + r.status + ')'; }
        if (k === 'pixabay') { const r = await getJson(`https://pixabay.com/api/?key=${encodeURIComponent(v)}&q=office&per_page=3`, { ua: UA }); return r.status === 200 ? 'ok' : 'refused (' + r.status + ')'; }
        return 'saved';
      } catch (e) { return 'could not check: ' + (e.message || 'no answer'); }
    };
    const set = {};
    for (const k of KEY_NAMES) if (typeof b[k] === 'string') { const v = b[k].trim(); set[k] = clip(v, 200); if (v && !/^openverse/.test(k)) tests[k] = await test(k, v); }
    await mutateStore((s) => { const w = WT(s); for (const [k, v] of Object.entries(set)) { if (v) w.keys[k] = v; else delete w.keys[k]; } });
    if (set.openverseId != null || set.openverseSecret != null) ovToken = { t: '', exp: 0 };
    cache.clear();
    const s = await readStore(); res.json(Object.assign(status(s, g.u), { tests }));
  }));
  app.post('/api/web/allow', noStore, wrap(async (req, res) => {
    const g = await gate(req, res, true); if (!g) return;
    const id = clip((req.body || {}).workerId, 60); const on = !!(req.body || {}).on;
    if (!((g.s.team || {}).workers || []).some((w) => w.id === id)) return res.status(404).json({ error: 'That worker was not found.' });
    await mutateStore((s) => { const w = WT(s); w.allow = w.allow.filter((x) => x !== id); if (on) w.allow.push(id); });
    const s = await readStore(); res.json(status(s, g.u));
  }));
  app.get('/api/web/search', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const q = clip(String(req.query.q || '').trim(), 200); const mode = String(req.query.mode || 'web'); const page = Math.max(1, Math.min(5, Number(req.query.page) || 1));
    if (!q) return res.status(400).json({ error: 'Type something to search for.' });
    try {
      let out;
      if (/^https?:\/\/(www\.)?(pinterest\.[a-z.]+|pin\.it)\//i.test(q)) out = { engine: 'Pinterest', results: [await pinOf(q)] };
      else if (mode === 'places') out = await placesSearch(g.s, q);
      else if (mode === 'images') out = await imageSearch(g.s, q);
      else if (mode === 'pinterest') out = await pinterestSearch(g.s, q);
      else if (mode === 'free') out = await mediaSearch(g.s, q, String(req.query.kind || 'image'), String(req.query.src || ''));
      else out = await webSearch(g.s, q, page);
      res.json(Object.assign({ q, mode }, out));
    } catch (e) { fail(res, e); }
  }));
  app.get('/api/web/read', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const u = String(req.query.url || '').trim(); if (!u) return res.status(400).json({ error: 'Type a web address.' });
    try {
      if (/^https?:\/\/(www\.)?(pinterest\.[a-z.]+\/pin\/|pin\.it\/)/i.test(u)) { const p = await pinOf(u); return res.json({ url: p.url, kind: 'html', title: p.title || 'Pinterest pin', description: p.author ? 'Pinned by ' + p.author : '', image: p.image, blocks: [{ t: 'img', src: p.image, alt: p.title }], links: [], contacts: { emails: [], phones: [], whatsapp: [], socials: {} }, pin: p }); }
      res.json(await readPage(u));
    } catch (e) { fail(res, e); }
  }));
  app.post('/api/web/inspect', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const b = req.body || {}; const place = b.place && typeof b.place === 'object' ? { name: clip(b.place.name, 120), phone: clip(b.place.phone, 40), address: clip(b.place.address, 200), category: clip(b.place.category, 80), rating: Number(b.place.rating) || null, ratingCount: Number(b.place.ratingCount) || 0, maps: clip(b.place.maps, 300), website: clip(b.place.website, 300) } : null;
    const url = clip(b.url || (place && place.website) || '', 500);
    if (!url && !place) return res.status(400).json({ error: 'Send a website.' });
    if (url && !checkUrl(/^https?:\/\//i.test(url) ? url : 'https://' + url)) return res.status(400).json({ error: 'That web address is not allowed.' });
    const lead = await inspect(url, place);
    lead.known = WT(g.s).leads.some((l) => (lead.domain && l.domain === lead.domain) || (place && l.name === place.name && l.address === place.address));
    res.json({ lead });
  }));
  // the lead finder plan: which searches to run for a request like "real estate companies in Abuja"
  app.post('/api/web/find', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const q = clip(String((req.body || {}).q || '').trim(), 160); if (!q) return res.status(400).json({ error: 'Say what kind of businesses to look for, e.g. "real estate companies in Abuja".' });
    const out = []; const notes = []; const seen = new Set(); const known = new Set(WT(g.s).leads.map((l) => l.domain).filter(Boolean));
    const add = (x) => { const k = x.website ? domainOf(x.website) : 'p:' + x.name + '|' + x.address; if (!k || seen.has(k)) return; if (x.website && isDirectory(x.website)) { if (!x.name) return; x.website = ''; } seen.add(k); x.known = !!(x.website && known.has(domainOf(x.website))); out.push(x); };
    const hasSerper = !!keyOf(g.s, 'serper'); const hasTavily = !!keyOf(g.s, 'tavily');
    if (!hasSerper && !hasTavily) return fail(res, noSearchKey());
    try {
      if (hasSerper) { const pl = await placesSearch(g.s, q); pl.results.forEach((p) => add({ name: p.name, website: p.website, place: p, from: 'Google Maps' })); }
    } catch (e) { notes.push(e.message); }
    try {
      const w = await webSearch(g.s, q + ' contact', 1);
      w.results.forEach((r) => { if (!isDirectory(r.url)) add({ name: '', website: new URL(r.url).origin + '/', snippet: r.snippet, title: r.title, from: w.engine }); });
    } catch (e) { notes.push(e.message); }
    res.json({ q, candidates: out.slice(0, 24), notes });
  }));
  // saved leads
  const leadFields = (b) => ({ name: clip(b.name, 120), website: clip(b.website, 300), domain: domainOf(b.website || ''), emails: (Array.isArray(b.emails) ? b.emails : []).map((x) => clip(x, 120)).slice(0, 8), phones: (Array.isArray(b.phones) ? b.phones : []).map((x) => clip(x, 40)).slice(0, 8), whatsapp: (Array.isArray(b.whatsapp) ? b.whatsapp : []).map((x) => clip(x, 200)).slice(0, 4), socials: Object.fromEntries(Object.entries(b.socials && typeof b.socials === 'object' ? b.socials : {}).slice(0, 8).map(([k, v]) => [clip(k, 20), clip(v, 300)])), address: clip(b.address, 200), category: clip(b.category, 80), rating: Number(b.rating) || null, ratingCount: Number(b.ratingCount) || 0, maps: clip(b.maps, 300), score: Math.max(0, Math.min(100, Number(b.score) || 0)), why: (Array.isArray(b.why) ? b.why : []).map((x) => clip(x, 200)).slice(0, 10), pitch: (Array.isArray(b.pitch) ? b.pitch : []).map((x) => clip(x, 20)).slice(0, 6), message: clip(b.message, 3000), notes: clip(b.notes, 3000), search: clip(b.search, 160), description: clip(b.description, 300) });
  const STATUS = ['new', 'contacted', 'replied', 'meeting', 'won', 'no'];
  app.get('/api/web/leads', noStore, wrap(async (req, res) => { const g = await gate(req, res); if (!g) return; res.json({ leads: WT(g.s).leads, statuses: STATUS }); }));
  app.post('/api/web/leads', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const list = Array.isArray((req.body || {}).leads) ? req.body.leads.slice(0, 50) : [req.body || {}];
    const added = []; const skipped = [];
    await mutateStore((s) => {
      const w = WT(s);
      for (const b of list) {
        const f = leadFields(b); if (!f.name && !f.website) continue;
        if (w.leads.some((l) => (f.domain && l.domain === f.domain) || (f.name && l.name === f.name && l.address === f.address && f.address))) { skipped.push(f.name || f.domain); continue; }
        const l = Object.assign({ id: 'ld' + crypto.randomBytes(5).toString('hex'), status: 'new', addedBy: g.u.name, at: new Date().toISOString(), log: [{ at: new Date().toISOString(), by: g.u.name, text: 'Saved from the Browser' + (f.search ? ` (search: ${f.search})` : '') }] }, f);
        w.leads.unshift(l); added.push(l);
      }
      w.leads = w.leads.slice(0, 3000);
    });
    res.json({ added, skipped });
  }));
  app.patch('/api/web/leads/:lid', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const b = req.body || {}; let out = null;
    await mutateStore((s) => {
      const l = WT(s).leads.find((x) => x.id === req.params.lid); if (!l) return;
      const now = new Date().toISOString(); l.log = l.log || [];
      if (b.status && STATUS.includes(b.status) && b.status !== l.status) { l.log.unshift({ at: now, by: g.u.name, text: `Status: ${l.status} → ${b.status}` }); l.status = b.status; }
      if (b.approve && l.review) { l.review = false; l.log.unshift({ at: now, by: g.u.name, text: 'Checked and kept (saved by your AI)' }); }
      if (typeof b.notes === 'string') l.notes = clip(b.notes, 3000);
      if (typeof b.message === 'string') l.message = clip(b.message, 3000);
      if (b.contacted) { l.log.unshift({ at: now, by: g.u.name, text: 'Sent the first message (' + clip(b.contacted, 20) + ')' }); if (l.status === 'new') l.status = 'contacted'; l.lastContact = now; }
      l.log = l.log.slice(0, 50); l.updatedAt = now; out = l;
    });
    if (!out) return res.status(404).json({ error: 'That lead was not found.' });
    res.json({ lead: out });
  }));
  app.delete('/api/web/leads/:lid', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    let ok = false; await mutateStore((s) => { const w = WT(s); const n = w.leads.length; w.leads = w.leads.filter((x) => x.id !== req.params.lid); ok = w.leads.length < n; });
    if (!ok) return res.status(404).json({ error: 'That lead was not found.' });
    res.json({ ok: true });
  }));
  app.get('/api/web/leads.csv', noStore, wrap(async (req, res) => {
    const g = await gate(req, res); if (!g) return;
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['Name', 'Status', 'Score', 'Website', 'Emails', 'Phones', 'WhatsApp', 'Instagram', 'Facebook', 'LinkedIn', 'Address', 'Category', 'Google rating', 'Why', 'Notes', 'Saved']].concat(WT(g.s).leads.map((l) => [l.name, l.status, l.score, l.website, (l.emails || []).join(' '), (l.phones || []).join(' '), (l.whatsapp || []).join(' '), (l.socials || {}).instagram || '', (l.socials || {}).facebook || '', (l.socials || {}).linkedin || '', l.address, l.category, l.rating ? `${l.rating} (${l.ratingCount})` : '', (l.why || []).join(' '), l.notes, (l.at || '').slice(0, 10)]));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="first-digitals-leads.csv"');
    res.send('\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n'));
  }));
  // the page itself (/browser) is served by fd-security.js: only to the admin or a signed-in team member

  // ============================================================
  // Task 54b: a key for your own AI (ChatGPT, Claude, Gemini, an agent...) to surf with the Browser:
  // Google + Google Maps search, images, Pinterest ideas, free media, read any page, check a business, find leads,
  // save leads (marked "from your AI" for you to check). Works with a header OR ?key= in the link
  // (many chat AIs can only open links). Daily limit per key protects the free search credits. Every call is logged.
  // ============================================================
  const AIK = (s) => { const w = WT(s); w.ai = w.ai && typeof w.ai === 'object' ? w.ai : {}; w.ai.keys = Array.isArray(w.ai.keys) ? w.ai.keys : []; w.ai.log = Array.isArray(w.ai.log) ? w.ai.log : []; return w.ai; };
  const today = () => new Date().toISOString().slice(0, 10);
  const newKey = () => 'fdb_' + crypto.randomBytes(24).toString('base64url');
  const keyView = (k) => ({ id: k.id, name: k.name, key: k.key, on: k.on !== false, perDay: k.perDay, canSave: k.canSave !== false, canLeads: k.canLeads !== false, at: k.at, lastUsed: k.lastUsed || '', today: k.day && k.day.d === today() ? k.day.n : 0, total: k.total || 0 });
  const baseUrl = (req) => { const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim(); const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim(); return `${proto}://${host}`; };
  const aiRate = new Map();
  function keyFrom(req) {
    const h = String(req.headers['x-browser-key'] || '').trim() || (String(req.headers.authorization || '').match(/^Bearer\s+(fdb_[\w-]+)/i) || [])[1] || '';
    return (h || String(req.query.key || '')).trim();
  }
  // check the key, the daily limit and a per-minute limit; cost = how many searches this call may use
  async function aiGate(req, res, cost, need) {
    const k = keyFrom(req);
    if (!/^fdb_[\w-]{20,}$/.test(k)) { res.status(401).json({ error: 'Add your Browser AI key: header "X-Browser-Key: fdb_..." or ?key=fdb_... at the end of the link. The admin makes keys in Browser → Connect your AI.' }); return null; }
    const s = await readStore(); const ai = AIK(s);
    const K = ai.keys.find((x) => x.key.length === k.length && crypto.timingSafeEqual(Buffer.from(x.key), Buffer.from(k)));
    if (!K) { res.status(401).json({ error: 'That Browser AI key is not valid (it may have been deleted or replaced).' }); return null; }
    if (K.on === false) { res.status(403).json({ error: 'This AI key is switched off. The admin can switch it on in Browser → Connect your AI.' }); return null; }
    if (need === 'save' && K.canSave === false) { res.status(403).json({ error: 'This key is not allowed to save leads.' }); return null; }
    if (need === 'leads' && K.canLeads === false) { res.status(403).json({ error: 'This key is not allowed to see saved leads.' }); return null; }
    const used = K.day && K.day.d === today() ? K.day.n : 0;
    if (cost && used + cost > K.perDay) { res.status(429).json({ error: `Daily limit reached (${K.perDay} a day for this key, to protect your free search credits). It resets at midnight UTC, or the admin can raise it.`, used, limit: K.perDay }); return null; }
    const now = Date.now(); const r = (aiRate.get(K.id) || []).filter((t) => now - t < 60000);
    if (r.length >= 40) { res.status(429).json({ error: 'Too many calls in one minute. Wait a moment.' }); return null; }
    r.push(now); aiRate.set(K.id, r);
    return { s, K, u: { admin: false, id: 'ai:' + K.id, name: 'AI: ' + K.name } };
  }
  async function aiLog(K, what, detail, cost) {
    try {
      await mutateStore((s) => {
        const ai = AIK(s); const x = ai.keys.find((k) => k.id === K.id); if (!x) return;
        const d = today(); x.day = x.day && x.day.d === d ? x.day : { d, n: 0 }; x.day.n += cost || 0; x.total = (x.total || 0) + (cost || 0); x.lastUsed = new Date().toISOString();
        ai.log.unshift({ at: x.lastUsed, key: K.id, name: K.name, what, detail: clip(detail, 200) }); ai.log = ai.log.slice(0, 300);
      });
    } catch (_) { /* logging never blocks */ }
  }
  const MODES = ['web', 'places', 'images', 'pinterest', 'free'];
  function guideJson(req, key) {
    const B = baseUrl(req) + '/api/web-ai'; const kq = key ? `key=${key}&` : 'key=YOUR_KEY&';
    return {
      name: 'First Digitals Browser for AI',
      what: 'Search Google and Google Maps, images, Pinterest ideas and free stock media; read any public web page as clean text; check a business for contacts and fit; find leads; save leads for the owner to check. Use it for research, video ideas and finding clients for First Digitals (a Nigerian digital marketing agency: video editing, websites, social media, ads, branding).',
      auth: 'Send the key as header "X-Browser-Key: fdb_..." (or "Authorization: Bearer fdb_..."), or add ?key=fdb_... to any link below.',
      endpoints: {
        search: `GET ${B}/search?${kq}q=<words>&mode=web|places|images|pinterest|free  (places = Google Maps businesses with phone, website, rating; free = free videos/photos/music with licence, add &kind=video|image|audio; web takes &page=1..5)`,
        read: `GET ${B}/read?${kq}url=<https://...>  -> page title, clean text blocks, links, contacts`,
        inspect: `GET ${B}/inspect?${kq}url=<website>  -> emails, phones, WhatsApp, socials, signals and a fit score /100 with reasons and a first message draft`,
        find: `GET ${B}/find?${kq}q=<e.g. real estate companies in Abuja>  -> candidate businesses from Google Maps + Google (then inspect the good ones)`,
        leads: `GET ${B}/leads?${kq}  -> leads already saved (do not save duplicates)`,
        save: `POST ${B}/leads  {"name","website","phones":[],"emails":[],"address","category","why","message"}  or  GET ${B}/save?${kq}name=..&website=..&phone=..&email=..&why=..  -> saved as "from your AI" for the owner to check`,
        usage: `GET ${B}?${kq} -> this guide plus how many searches are left today`,
        openapi: `${B}/openapi.json (for ChatGPT GPT Actions and other tool systems)`,
      },
      rules: [
        'Searches cost free credits: search, find (counts 3) and inspect (counts 1) use the daily limit; read, leads and save are free.',
        'Never invent contacts. Only save what you found on the page or on Google Maps, and say where in "why".',
        'Do not contact anyone yourself. Save the lead with a short draft message; the owner checks and sends.',
        'Respect licences: for videos/photos/music use mode=free results and keep the licence and credit.',
        'Pinterest results are ideas only; never use those pictures in client work.',
      ],
    };
  }
  function guideMd(req, key) {
    const g = guideJson(req, key);
    return `# ${g.name}\n\n${g.what}\n\n## How to connect\n${g.auth}\n\n## What you can do\n${Object.entries(g.endpoints).map(([k, v]) => `- **${k}**: ${v}`).join('\n')}\n\n## Rules\n${g.rules.map((r) => '- ' + r).join('\n')}\n\n## Example: find real estate leads in Abuja\n1. find?q=real estate companies in Abuja\n2. inspect?url=<each promising website>\n3. leads (check it is not already saved)\n4. save the good ones with why + a short first message\n`;
  }
  // the guide (works with or without a key; with a key it also shows what is left today)
  app.get('/api/web-ai', noStore, wrap(async (req, res) => {
    const k = keyFrom(req); let left = null;
    if (k) { const g = await aiGate(req, res, 0); if (!g) return; const v = keyView(g.K); left = { name: v.name, used_today: v.today, limit_per_day: v.perDay, left_today: Math.max(0, v.perDay - v.today), can_save_leads: v.canSave, can_see_leads: v.canLeads, search_ready: !!(keyOf(g.s, 'serper') || keyOf(g.s, 'tavily')) }; }
    res.json(Object.assign(guideJson(req, k && left ? k : ''), left ? { you: left } : {}));
  }));
  app.get('/api/web-ai/guide.md', noStore, (req, res) => { res.type('text/markdown; charset=utf-8').send(guideMd(req, /^fdb_[\w-]{20,}$/.test(String(req.query.key || '')) ? String(req.query.key) : '')); });
  app.get('/api/web-ai/openapi.json', noStore, (req, res) => {
    const q = (name, desc, req2) => ({ name, in: 'query', required: !!req2, description: desc, schema: { type: 'string' } });
    const ok = { 200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } } };
    res.json({
      openapi: '3.1.0', info: { title: 'First Digitals Browser', version: '1.0', description: 'Search Google and Google Maps, read web pages, check businesses and find/save leads for First Digitals.' },
      servers: [{ url: baseUrl(req) }],
      components: { securitySchemes: { browserKey: { type: 'apiKey', in: 'header', name: 'X-Browser-Key' } }, schemas: {} },
      security: [{ browserKey: [] }],
      paths: {
        '/api/web-ai': { get: { operationId: 'usage', summary: 'Guide and searches left today', responses: ok } },
        '/api/web-ai/search': { get: { operationId: 'search', summary: 'Search Google (web), Google Maps businesses (places), images, Pinterest ideas or free media', parameters: [q('q', 'What to search for', true), { name: 'mode', in: 'query', schema: { type: 'string', enum: MODES } }, { name: 'kind', in: 'query', description: 'For mode=free', schema: { type: 'string', enum: ['video', 'image', 'audio'] } }, { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 5 } }], responses: ok } },
        '/api/web-ai/read': { get: { operationId: 'readPage', summary: 'Read a public web page as clean text, links and contacts', parameters: [q('url', 'Full https address', true)], responses: ok } },
        '/api/web-ai/inspect': { get: { operationId: 'inspectBusiness', summary: 'Check a business website: contacts, socials, fit score /100, reasons, draft first message', parameters: [q('url', 'Business website', true)], responses: ok } },
        '/api/web-ai/find': { get: { operationId: 'findLeads', summary: 'Find candidate businesses, e.g. "real estate companies in Abuja"', parameters: [q('q', 'Kind of business and place', true)], responses: ok } },
        '/api/web-ai/leads': {
          get: { operationId: 'listLeads', summary: 'Leads already saved', responses: ok },
          post: { operationId: 'saveLead', summary: 'Save a lead for the owner to check', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, website: { type: 'string' }, phones: { type: 'array', items: { type: 'string' } }, emails: { type: 'array', items: { type: 'string' } }, address: { type: 'string' }, category: { type: 'string' }, why: { type: 'string', description: 'Why this is a good lead and where the contacts came from' }, message: { type: 'string', description: 'Short first message draft' } } } } } }, responses: ok },
        },
      },
    });
  });
  const send = (res, e) => fail(res, e);
  app.get('/api/web-ai/search', noStore, wrap(async (req, res) => {
    const q = clip(String(req.query.q || '').trim(), 200); const mode = MODES.includes(String(req.query.mode)) ? String(req.query.mode) : 'web';
    if (!q) return res.status(400).json({ error: 'Add q=<what to search for>.' });
    const g = await aiGate(req, res, 1); if (!g) return;
    try {
      let out; const page = Math.max(1, Math.min(5, Number(req.query.page) || 1));
      if (/^https?:\/\/(www\.)?(pinterest\.[a-z.]+|pin\.it)\//i.test(q)) out = { engine: 'Pinterest', results: [await pinOf(q)] };
      else if (mode === 'places') out = await placesSearch(g.s, q);
      else if (mode === 'images') out = await imageSearch(g.s, q);
      else if (mode === 'pinterest') out = await pinterestSearch(g.s, q);
      else if (mode === 'free') out = await mediaSearch(g.s, q, String(req.query.kind || 'image'), String(req.query.src || ''));
      else out = await webSearch(g.s, q, page);
      await aiLog(g.K, 'search', `${mode}: ${q}`, 1);
      res.json(Object.assign({ q, mode }, out));
    } catch (e) { send(res, e); }
  }));
  app.get('/api/web-ai/read', noStore, wrap(async (req, res) => {
    const u = String(req.query.url || '').trim(); if (!u) return res.status(400).json({ error: 'Add url=<https://...>.' });
    const g = await aiGate(req, res, 0); if (!g) return;
    try {
      const out = /^https?:\/\/(www\.)?(pinterest\.[a-z.]+\/pin\/|pin\.it\/)/i.test(u) ? await pinOf(u) : await readPage(u);
      await aiLog(g.K, 'read', u, 0); res.json(out);
    } catch (e) { send(res, e); }
  }));
  const inspectAi = wrap(async (req, res) => {
    const b = Object.assign({}, req.query, req.body || {}); let url = clip(String(b.url || '').trim(), 500);
    if (!url) return res.status(400).json({ error: 'Add url=<business website>.' });
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    if (!checkUrl(url)) return res.status(400).json({ error: 'That web address is not allowed.' });
    const g = await aiGate(req, res, 1); if (!g) return;
    try {
      const lead = await inspect(url, null); lead.already_saved = WT(g.s).leads.some((l) => lead.domain && l.domain === lead.domain);
      await aiLog(g.K, 'inspect', url, 1); res.json({ lead });
    } catch (e) { send(res, e); }
  });
  app.get('/api/web-ai/inspect', noStore, inspectAi); app.post('/api/web-ai/inspect', noStore, inspectAi);
  const findAi = wrap(async (req, res) => {
    const q = clip(String((Object.assign({}, req.query, req.body || {})).q || '').trim(), 160);
    if (!q) return res.status(400).json({ error: 'Add q=<kind of business and place>, e.g. real estate companies in Abuja.' });
    const g = await aiGate(req, res, 3); if (!g) return;
    const hasSerper = !!keyOf(g.s, 'serper'); const hasTavily = !!keyOf(g.s, 'tavily');
    if (!hasSerper && !hasTavily) return send(res, noSearchKey());
    const out = []; const notes = []; const seen = new Set(); const known = new Set(WT(g.s).leads.map((l) => l.domain).filter(Boolean));
    const add = (x) => { const k = x.website ? domainOf(x.website) : 'p:' + x.name + '|' + x.address; if (!k || seen.has(k)) return; if (x.website && isDirectory(x.website)) { if (!x.name) return; x.website = ''; } seen.add(k); x.already_saved = !!(x.website && known.has(domainOf(x.website))); out.push(x); };
    try { if (hasSerper) { const pl = await placesSearch(g.s, q); pl.results.forEach((p) => add({ name: p.name, website: p.website, phone: p.phone, address: p.address, rating: p.rating, reviews: p.ratingCount, category: p.category, maps: p.maps, from: 'Google Maps' })); } } catch (e) { notes.push(e.message); }
    try { const w = await webSearch(g.s, q + ' contact', 1); w.results.forEach((r) => { if (!isDirectory(r.url)) add({ name: '', website: new URL(r.url).origin + '/', title: r.title, snippet: r.snippet, from: w.engine }); }); } catch (e) { notes.push(e.message); }
    await aiLog(g.K, 'find', q, 3);
    res.json({ q, candidates: out.slice(0, 24), notes, next: 'Use inspect?url=<website> on the promising ones, then save the good leads.' });
  });
  app.get('/api/web-ai/find', noStore, findAi); app.post('/api/web-ai/find', noStore, findAi);
  app.get('/api/web-ai/leads', noStore, wrap(async (req, res) => {
    const g = await aiGate(req, res, 0, 'leads'); if (!g) return;
    res.json({ count: WT(g.s).leads.length, leads: WT(g.s).leads.slice(0, 500).map((l) => ({ id: l.id, name: l.name, website: l.website, domain: l.domain, status: l.status, category: l.category, address: l.address, score: l.score, saved: (l.at || '').slice(0, 10), from_ai: !!l.fromAi })) });
  }));
  const saveAi = wrap(async (req, res) => {
    const g = await aiGate(req, res, 0, 'save'); if (!g) return;
    const raw = req.method === 'GET' ? req.query : (req.body || {});
    const list = (Array.isArray(raw.leads) ? raw.leads : [raw]).slice(0, 20).map((b) => Object.assign({}, b, {
      phones: Array.isArray(b.phones) ? b.phones : b.phone ? [b.phone] : [], emails: Array.isArray(b.emails) ? b.emails : b.email ? [b.email] : [],
      whatsapp: Array.isArray(b.whatsapp) ? b.whatsapp : b.whatsapp ? [b.whatsapp] : [], why: undefined, message: undefined,
    }));
    const added = []; const skipped = []; const now = new Date().toISOString();
    await mutateStore((s) => {
      const w = WT(s);
      list.forEach((b, i) => {
        const src = (Array.isArray(raw.leads) ? raw.leads : [raw])[i] || {};
        const f = leadFields(b); if (!f.name && !f.website) return;
        if (w.leads.some((l) => (f.domain && l.domain === f.domain) || (f.name && l.name === f.name && l.address === f.address && f.address))) { skipped.push(f.name || f.domain); return; }
        const l = Object.assign({ id: 'ld' + crypto.randomBytes(5).toString('hex'), status: 'new', addedBy: 'AI: ' + g.K.name, at: now, fromAi: g.K.name, review: true,
          log: [{ at: now, by: 'AI: ' + g.K.name, text: 'Saved by your AI' + (src.why ? ': ' + clip(src.why, 300) : '') }] }, f);
        if (src.why) l.notes = clip('Why (from your AI): ' + src.why, 3000);
        if (src.message) l.message = clip(src.message, 3000);
        w.leads.unshift(l); added.push({ id: l.id, name: l.name, website: l.website });
      });
      w.leads = w.leads.slice(0, 3000);
    });
    await aiLog(g.K, 'save', added.map((a) => a.name || a.website).join(', ') || 'nothing new', 0);
    res.json({ added, skipped, note: added.length ? 'Saved as "from your AI". The owner checks them before anyone is contacted.' : 'Nothing new was saved (missing name/website or already saved).' });
  });
  app.post('/api/web-ai/leads', noStore, saveAi); app.get('/api/web-ai/save', noStore, saveAi);

  // ---- admin: make and manage AI keys ----
  app.get('/api/web/ai-keys', noStore, wrap(async (req, res) => { const g = await gate(req, res, true); if (!g) return; const ai = AIK(g.s); res.json({ keys: ai.keys.map(keyView), log: ai.log.slice(0, 80), base: baseUrl(req), search: !!(keyOf(g.s, 'serper') || keyOf(g.s, 'tavily')) }); }));
  app.post('/api/web/ai-keys', noStore, wrap(async (req, res) => {
    const g = await gate(req, res, true); if (!g) return;
    const name = clip(String((req.body || {}).name || '').trim(), 40) || 'My AI';
    let made = null; let full = false;
    await mutateStore((s) => { const ai = AIK(s); if (ai.keys.length >= 10) { full = true; return; } made = { id: 'k' + crypto.randomBytes(4).toString('hex'), name, key: newKey(), on: true, perDay: 100, canSave: true, canLeads: true, at: new Date().toISOString() }; ai.keys.push(made); });
    if (full) return res.status(400).json({ error: 'You can have up to 10 AI keys. Delete one first.' });
    res.json({ key: keyView(made) });
  }));
  app.patch('/api/web/ai-keys/:id', noStore, wrap(async (req, res) => {
    const g = await gate(req, res, true); if (!g) return;
    const b = req.body || {}; let out = null;
    await mutateStore((s) => {
      const k = AIK(s).keys.find((x) => x.id === req.params.id); if (!k) return;
      if (typeof b.name === 'string' && b.name.trim()) k.name = clip(b.name.trim(), 40);
      if (typeof b.on === 'boolean') k.on = b.on;
      if (typeof b.canSave === 'boolean') k.canSave = b.canSave;
      if (typeof b.canLeads === 'boolean') k.canLeads = b.canLeads;
      if (b.perDay != null) k.perDay = Math.max(1, Math.min(2000, Math.round(Number(b.perDay) || 100)));
      if (b.regenerate) k.key = newKey();
      out = k;
    });
    if (!out) return res.status(404).json({ error: 'That key was not found.' });
    res.json({ key: keyView(out) });
  }));
  app.delete('/api/web/ai-keys/:id', noStore, wrap(async (req, res) => {
    const g = await gate(req, res, true); if (!g) return;
    let ok = false; await mutateStore((s) => { const ai = AIK(s); const n = ai.keys.length; ai.keys = ai.keys.filter((x) => x.id !== req.params.id); ok = ai.keys.length < n; });
    if (!ok) return res.status(404).json({ error: 'That key was not found.' });
    res.json({ ok: true });
  }));

  const api = { webSearch: async (q, page) => webSearch(await readStore(), q, page), safeFetch, checkUrl, mediaSearch: async (q, kind, src) => mediaSearch(await readStore(), q, kind, src), pinterest: async (q) => pinterestSearch(await readStore(), q), pinOf, readPage, cleanName, LIBS: Object.keys(LIBS) };
  app.locals.fdWebTools = api;
  return api;
};
module.exports._t = { privateIp, checkUrl, readerFrom, contactsFrom, signalsFrom, scoreLead, draftMessage, decode, isDirectory, cleanName, wmLicense, ovLicense };
