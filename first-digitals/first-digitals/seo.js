'use strict';
// Task 50: the hidden SEO desk. 500 MB of research space (files live in Cloudinary as raw text, outside Supabase),
// up to 5 MB of text per research item. The AI researches by itself (a live audit of our own pages, Google
// Autocomplete keyword ideas, and the words clients actually use from the monthly business study); the assistant
// vets it (with the SEO key) and can edit any research or upload its own. Nothing here touches the public pages.
//   store.seo = { key, items: [{ id, title, by, status, bytes, url, publicId, at, updatedAt, note, ver }], log: [] }
// Access: admin cookie (/api/admin/seo/...) or the key (/api/seo-desk/... with header X-SEO-Key).
const crypto = require('crypto'); const fs = require('fs'); const path = require('path');

const CAP_BYTES = 500 * 1048576; const ITEM_BYTES = 5 * 1048576;
const STATUSES = ['draft', 'vetted', 'applied', 'rejected'];
const LOCAL_DIR = process.env.SEO_DIR || path.join(__dirname, 'learning-data', 'seo');
const SITE = process.env.SITE_URL || 'https://first-digitals.vercel.app';
const PAGES = ['/', '/video-editing-for-coaches'];
const SEEDS = ['video editing agency', 'video editing for coaches', 'video editor for youtube', 'creative agency nigeria', 'creative agency abuja', 'creative agency lagos', 'branding agency nigeria', 'graphic design agency', 'motion design studio', 'social media management agency nigeria', 'website design abuja', 'ui ux design agency', 'ads agency nigeria', 'course video editing', 'thumbnail design service'];

const tok = (n) => crypto.randomBytes(n).toString('base64url');
const nowIso = () => new Date().toISOString();
const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
function normalizeSeo(raw) {
  const x = raw && typeof raw === 'object' ? raw : {};
  return { key: typeof x.key === 'string' && x.key.startsWith('fds_') ? x.key : '', items: Array.isArray(x.items) ? x.items.filter((i) => i && i.id) : [], log: Array.isArray(x.log) ? x.log.slice(-300) : [] };
}
const used = (S) => S.items.reduce((n, i) => n + (Number(i.bytes) || 0), 0);
const pub = (i) => ({ id: i.id, title: i.title, by: i.by, status: i.status, bytes: i.bytes, url: i.url, at: i.at, updatedAt: i.updatedAt, note: i.note || '', ver: i.ver || 1, kind: i.kind || 'research' });

// ---------------- the AI's own research ----------------
async function get(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 6000);
  try { const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'FirstDigitalsSEO/1.0 (+https://first-digitals.vercel.app; femilawalseyi@gmail.com)' } }); return r.ok ? await r.text() : ''; } catch (_) { return ''; } finally { clearTimeout(t); }
}
const strip = (h) => String(h || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
function audit(html, url) {
  const m = (re) => { const x = re.exec(html); return x ? x[1].trim() : ''; };
  const dec = (x) => x.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const title = dec(m(/<title[^>]*>([\s\S]*?)<\/title>/i)); const desc = m(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || m(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const h1 = (html.match(/<h1[\s>]/gi) || []).length; const imgs = html.match(/<img\b[^>]*>/gi) || []; const noAlt = imgs.filter((i) => !/\balt=["'][^"']+["']/i.test(i)).length;
  const canonical = m(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i); const og = /property=["']og:title["']/i.test(html); const ld = (html.match(/application\/ld\+json/gi) || []).length;
  const words = strip(html).split(' ').filter(Boolean).length; const kb = Math.round(Buffer.byteLength(html) / 1024);
  const checks = [
    ['Title 30–60 characters', title.length >= 30 && title.length <= 60, `${title.length} chars: "${title}"`],
    ['Meta description 70–160 characters', desc.length >= 70 && desc.length <= 160, desc ? `${desc.length} chars` : 'missing'],
    ['Exactly one H1', h1 === 1, `${h1} found`], ['Every image has alt text', noAlt === 0, `${noAlt} of ${imgs.length} images without alt`],
    ['Canonical link', !!canonical, canonical || 'missing'], ['Open Graph tags', og, og ? 'present' : 'missing'], ['Structured data (JSON-LD)', ld > 0, `${ld} block(s)`],
    ['At least 300 words of text', words >= 300, `${words} words`], ['HTML under 200 KB', kb < 200, `${kb} KB`],
  ];
  return { url, title, desc, words, checks };
}
async function suggest(q) {
  const t = await get(`https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=ng&q=${encodeURIComponent(q)}`, 5000);
  try { const j = JSON.parse(t); return Array.isArray(j[1]) ? j[1].filter((s) => s && s !== q).slice(0, 10) : []; } catch (_) { return []; }
}
async function research(s, opt) {
  opt = opt || {}; const base = opt.base || SITE; const started = Date.now();
  const pages = []; for (const p of PAGES) { const h = await get(base.replace(/\/$/, '') + p, 8000); if (h) pages.push(audit(h, base.replace(/\/$/, '') + p)); }
  const robots = await get(base.replace(/\/$/, '') + '/robots.txt', 5000); const sitemap = await get(base.replace(/\/$/, '') + '/sitemap.xml', 5000);
  const brain = s.insight && s.insight.summary; const rep = brain && brain.report;
  const clientWords = [...new Set([...(rep && rep.customersWant || []).map((x) => x.label.split(' (')[0].toLowerCase()), ...((brain && brain.discovered) || []).map((d) => d.phrase)])].slice(0, 8);
  const seeds = [...SEEDS, ...(opt.seeds || []), ...clientWords.map((w) => `${w} agency`)].map((x) => clean(x, 80)).filter(Boolean).slice(0, 30);
  const sug = {}; for (let i = 0; i < seeds.length; i += 6) { const part = seeds.slice(i, i + 6); const got = await Promise.all(part.map(suggest)); part.forEach((q, k) => { sug[q] = got[k]; }); if (Date.now() - started > 40000) break; }
  const reached = Object.values(sug).some((l) => l.length);
  const L = [];
  L.push(`# SEO research — ${new Date().toISOString().slice(0, 10)}`, '', `Written by the First Digitals AI. Status: draft, waiting to be vetted. Nothing here changes the website until someone applies it.`, '');
  L.push('## 1. Health check of our pages', '');
  if (!pages.length) L.push('_Could not load our pages from ' + base + ' this time._', '');
  pages.forEach((p) => { L.push(`### ${p.url}`, '', '| Check | Result | Detail |', '|---|---|---|'); p.checks.forEach(([n, ok, d]) => L.push(`| ${n} | ${ok ? 'pass' : '**fix**'} | ${d.replace(/\|/g, '/')} |`)); L.push(''); });
  L.push(`robots.txt: ${robots ? (/sitemap:/i.test(robots) ? 'found, points to the sitemap' : 'found, but does not list the sitemap') : 'not found'}. sitemap.xml: ${sitemap ? `${(sitemap.match(/<loc>/g) || []).length} URL(s)` : 'not found'}.`, '');
  L.push('## 2. What people type into Google (Autocomplete, Nigeria)', '');
  if (!reached) L.push('_Google Autocomplete could not be reached from the server this time; run the research again later._', '');
  Object.entries(sug).filter(([, l]) => l.length).forEach(([q, l]) => { L.push(`**${q}**`, ...l.map((x) => `- ${x}`), ''); });
  L.push('## 3. Words our own clients use (from the monthly business study)', '');
  L.push(clientWords.length ? clientWords.map((w) => `- ${w}`).join('\n') : '_The business study has not run yet._', '');
  L.push('## 4. Suggestions to vet', '');
  const fix = pages.flatMap((p) => p.checks.filter(([, ok]) => !ok).map(([n, , d]) => `- [${p.url.replace(base.replace(/\/$/, ''), '') || '/'}] ${n} — now: ${d}`));
  L.push(...(fix.length ? fix : ['- Our pages pass the basic checks.']));
  const longTail = [...new Set(Object.values(sug).flat())].filter((x) => /\b(nigeria|abuja|lagos|coach|course|youtube|near me|agency|freelance|price|cost)\b/i.test(x)).slice(0, 15);
  if (longTail.length) L.push('', 'Long-tail phrases worth a section, an FAQ answer or a page:', ...longTail.map((x) => `- ${x}`));
  L.push('', 'Draft title ideas (keep under 60 characters):', '- First Digitals | Video Editing & Creative Agency in Nigeria', '- Video Editing for Coaches & Course Creators | First Digitals', '');
  L.push('---', `Sources: our live pages, Google Autocomplete (${Object.keys(sug).length} searches), the business study. Took ${Math.round((Date.now() - started) / 1000)} s.`);
  return { title: `AI research ${new Date().toISOString().slice(0, 10)}${opt.topic ? ' — ' + clean(opt.topic, 60) : ''}`, text: L.join('\n') };
}

module.exports = function mountSeo(app, d) {
  const { readStore, mutateStore, wrap, isAdmin } = d;
  const CN = (process.env.CLOUDINARY_CLOUD_NAME || '').trim(); const AK = (process.env.CLOUDINARY_API_KEY || '').trim(); const AS = (process.env.CLOUDINARY_API_SECRET || '').trim();
  const CLOUD = !!(CN && AK && AS); const IS_VERCEL = !!process.env.VERCEL;
  const mode = () => (CLOUD ? 'cloudinary' : IS_VERCEL ? 'none' : 'local');
  const keyOk = (S, req) => { const k = String(req.headers['x-seo-key'] || req.query.key || ''); return !!(S.key && k.length === S.key.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(S.key))); };
  // who is asking: the admin (cookie) or the key holder; returns 'admin' | 'key' | ''
  const who = async (req) => { if (isAdmin(req)) return 'admin'; const S = normalizeSeo((await readStore()).seo); return keyOk(S, req) ? 'key' : ''; };
  const guard = (fn) => wrap(async (req, res) => { res.set('Cache-Control', 'no-store'); const w = await who(req); if (!w) return res.status(403).json({ error: 'Wrong or missing SEO key.' }); req.seoWho = w; return fn(req, res); });
  const R = (x) => ['/api/admin/seo' + x, '/api/seo-desk' + x];
  const log = (S, by, what) => { S.log.push({ at: nowIso(), by, what: clean(what, 200) }); if (S.log.length > 300) S.log.shift(); };
  const byName = (req) => (req.seoWho === 'admin' ? 'Admin' : 'Assistant (key)');

  // save text: Cloudinary raw (server-side; fine for the AI's own research), or a local file when running locally
  async function putText(publicId, text) {
    if (mode() === 'local') { fs.mkdirSync(LOCAL_DIR, { recursive: true }); const f = publicId.replace(/[^\w-]/g, '_') + '.md'; fs.writeFileSync(path.join(LOCAL_DIR, f), text); return { url: '/api/seo-desk/file/' + f, publicId }; }
    if (mode() === 'none') throw new Error('File storage is not connected. Add the Cloudinary keys in Vercel → Settings → Environment Variables.');
    const ts = Math.floor(Date.now() / 1000); const sig = crypto.createHash('sha1').update(`overwrite=true&public_id=${publicId}&timestamp=${ts}${AS}`).digest('hex');
    const fd = new FormData(); fd.append('file', new Blob([text], { type: 'text/markdown' }), 'research.md'); fd.append('api_key', AK); fd.append('timestamp', String(ts)); fd.append('public_id', publicId); fd.append('overwrite', 'true'); fd.append('signature', sig);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CN}/raw/upload`, { method: 'POST', body: fd }); const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.secure_url) throw new Error('Saving the research failed: ' + ((j.error && j.error.message) || r.status)); return { url: j.secure_url, publicId };
  }
  const newPid = (id, ver) => `fd-seo/${id}__v${ver}_${tok(6).replace(/[^a-zA-Z0-9]/g, '')}.md`;
  const okUrl = (u, id) => (mode() === 'local' ? /^\/api\/seo-desk\/file\/[\w-]+\.md$/.test(u) : u.startsWith(`https://res.cloudinary.com/${CN}/raw/upload/`) && u.includes(`/fd-seo/${id}__v`));

  // ---- overview ----
  app.get(R(''), guard(async (req, res) => {
    const S = normalizeSeo((await readStore()).seo);
    res.json({ who: req.seoWho, storage: mode(), cap: CAP_BYTES, itemCap: ITEM_BYTES, used: used(S), items: S.items.slice().reverse().map(pub), log: S.log.slice(-40).reverse(), key: req.seoWho === 'admin' ? S.key : undefined,
      howTo: { header: 'X-SEO-Key', list: 'GET /api/seo-desk', read: 'GET item.url (Cloudinary raw text)', newUpload: 'POST /api/seo-desk/sign {bytes, id?} then upload to upload_url, then POST /api/seo-desk/items {title, url, bytes, id?, note}', small: 'POST /api/seo-desk/items {title, text} (text up to ~4 MB)', status: 'POST /api/seo-desk/items/:id/status {status: draft|vetted|applied|rejected, note}', research: 'POST /api/seo-desk/research {topic?, seeds?[]}' } });
  }));
  // ---- the admin makes or changes the key ----
  app.post('/api/admin/seo/key', wrap(async (req, res) => {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Please log in again.' });
    let key = ''; await mutateStore((s) => { const S = normalizeSeo(s.seo); S.key = 'fds_' + tok(24); key = S.key; log(S, 'Admin', 'Made a new SEO key (the old one stopped working)'); s.seo = S; }); res.json({ key });
  }));
  // ---- signed direct upload (for files up to 5 MB; they never pass through our server) ----
  app.post(R('/sign'), guard(async (req, res) => {
    const b = req.body || {}; const bytes = Number(b.bytes) || 0; const S = normalizeSeo((await readStore()).seo);
    if (bytes <= 0) return res.status(400).json({ error: 'Send the size in bytes.' });
    if (bytes > ITEM_BYTES) return res.status(400).json({ error: `Each research can hold up to 5 MB of text; this one is ${(bytes / 1048576).toFixed(1)} MB.` });
    const old = b.id ? S.items.find((i) => i.id === b.id) : null; if (used(S) - (old ? old.bytes : 0) + bytes > CAP_BYTES) return res.status(400).json({ error: 'The 500 MB SEO space is full. Delete or shorten some research first.' });
    if (mode() !== 'cloudinary') return res.json({ mode: mode(), next: mode() === 'local' ? 'Local server: POST /items with {title, text} instead.' : 'File storage is not connected.' });
    const id = old ? old.id : tok(9).replace(/[^a-zA-Z0-9]/g, ''); const ver = old ? (old.ver || 1) + 1 : 1; const publicId = newPid(id, ver); const ts = Math.floor(Date.now() / 1000);
    const signature = crypto.createHash('sha1').update(`public_id=${publicId}&timestamp=${ts}${AS}`).digest('hex');
    res.json({ mode: 'cloudinary', id, ver, upload_url: `https://api.cloudinary.com/v1_1/${CN}/raw/upload`, fields: { api_key: AK, timestamp: String(ts), public_id: publicId, signature }, next: 'POST the text file as multipart field "file" plus every key in "fields" to upload_url, then POST /items with {id, title, url: secure_url, bytes}.' });
  }));
  // ---- add or replace a research item (either a signed upload's URL, or small text sent directly) ----
  app.post(R('/items'), guard(async (req, res) => {
    const b = req.body || {}; const title = clean(b.title, 140) || 'Research'; let url = String(b.url || ''); let bytes = Number(b.bytes) || 0; let pid = ''; let err = ''; let out = null;
    const S0 = normalizeSeo((await readStore()).seo); const old = b.id ? S0.items.find((i) => i.id === b.id) : null;
    const id = old ? old.id : (b.id && /^[a-zA-Z0-9]{6,20}$/.test(b.id) ? b.id : tok(9).replace(/[^a-zA-Z0-9]/g, '')); const ver = old ? (old.ver || 1) + 1 : 1;
    if (typeof b.text === 'string') {
      bytes = Buffer.byteLength(b.text); if (!bytes) return res.status(400).json({ error: 'The research is empty.' });
      if (bytes > ITEM_BYTES) return res.status(400).json({ error: 'Each research can hold up to 5 MB of text.' });
      if (used(S0) - (old ? old.bytes : 0) + bytes > CAP_BYTES) return res.status(400).json({ error: 'The 500 MB SEO space is full.' });
      try { const r = await putText(newPid(id, ver), b.text); url = r.url; pid = r.publicId; } catch (e) { return res.status(400).json({ error: e.message }); }
    } else if (!url || !okUrl(url, id) || bytes <= 0 || bytes > ITEM_BYTES) return res.status(400).json({ error: 'Send {title, text} or the uploaded file\'s url and bytes (up to 5 MB).' });
    await mutateStore((s) => {
      const S = normalizeSeo(s.seo); const cur = S.items.find((i) => i.id === id);
      if (used(S) - (cur ? cur.bytes : 0) + bytes > CAP_BYTES) { err = 'The 500 MB SEO space is full.'; return; }
      const it = cur || { id, at: nowIso(), by: byName(req), status: 'draft' };
      Object.assign(it, { title, url, bytes, publicId: pid || it.publicId || '', updatedAt: nowIso(), ver, note: clean(b.note, 600) || it.note || '', kind: b.kind === 'ai' ? 'ai' : it.kind || 'research', editedBy: byName(req) });
      if (!cur) S.items.push(it); log(S, byName(req), `${cur ? 'Edited' : 'Uploaded'} "${title}" (${Math.round(bytes / 1024)} KB)`); s.seo = S; out = pub(it);
    });
    if (err) return res.status(400).json({ error: err }); res.json({ ok: true, item: out });
  }));
  // ---- vetting ----
  app.post(R('/items/:id/status'), guard(async (req, res) => {
    const st = String((req.body || {}).status || ''); if (!STATUSES.includes(st)) return res.status(400).json({ error: 'Status must be draft, vetted, applied or rejected.' });
    let out = null; await mutateStore((s) => { const S = normalizeSeo(s.seo); const it = S.items.find((i) => i.id === req.params.id); if (!it) return; it.status = st; it.note = clean((req.body || {}).note, 600) || it.note || ''; it.vettedBy = byName(req); it.vettedAt = nowIso(); log(S, byName(req), `Marked "${it.title}" ${st}`); s.seo = S; out = pub(it); });
    if (!out) return res.status(404).json({ error: 'No such research.' }); res.json({ ok: true, item: out });
  }));
  app.delete(R('/items/:id'), guard(async (req, res) => {
    let ok = false; await mutateStore((s) => { const S = normalizeSeo(s.seo); const i = S.items.findIndex((x) => x.id === req.params.id); if (i < 0) return; log(S, byName(req), `Deleted "${S.items[i].title}"`); S.items.splice(i, 1); s.seo = S; ok = true; });
    res.json({ ok });
  }));
  // ---- the AI researches ----
  app.post(R('/research'), guard(async (req, res) => {
    const s = await readStore(); const S0 = normalizeSeo(s.seo); if (used(S0) > CAP_BYTES - ITEM_BYTES) return res.status(400).json({ error: 'The 500 MB SEO space is almost full.' });
    const b = req.body || {}; const base = /^https:\/\//.test(String(b.base || '')) ? String(b.base) : SITE;
    const r = await research(s, { topic: b.topic, seeds: Array.isArray(b.seeds) ? b.seeds.slice(0, 10) : [], base });
    const id = tok(9).replace(/[^a-zA-Z0-9]/g, ''); let saved; try { saved = await putText(newPid(id, 1), r.text); } catch (e) { return res.status(400).json({ error: e.message }); }
    let out = null; await mutateStore((x) => { const S = normalizeSeo(x.seo); const it = { id, title: r.title, by: 'AI', status: 'draft', bytes: Buffer.byteLength(r.text), url: saved.url, publicId: saved.publicId, at: nowIso(), updatedAt: nowIso(), ver: 1, kind: 'ai', note: '' }; S.items.push(it); log(S, 'AI', `Researched "${r.title}" (${Math.round(it.bytes / 1024)} KB)`); x.seo = S; out = pub(it); });
    res.json({ ok: true, item: out, preview: r.text.slice(0, 4000) });
  }));
  // ---- local files (only when running without Cloudinary) ----
  app.get('/api/seo-desk/file/:f', guard(async (req, res) => {
    if (mode() !== 'local') return res.status(404).end(); const f = String(req.params.f); if (!/^[\w-]+\.md$/.test(f)) return res.status(400).end();
    const p = path.join(LOCAL_DIR, f); if (!fs.existsSync(p)) return res.status(404).end(); res.type('text/markdown').send(fs.readFileSync(p, 'utf8'));
  }));
};
module.exports.research = research; module.exports.audit = audit; module.exports.normalizeSeo = normalizeSeo; module.exports.CAP_BYTES = CAP_BYTES; module.exports.ITEM_BYTES = ITEM_BYTES;
