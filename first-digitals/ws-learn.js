// ============================================================
// Workspaces · Training videos (Task 54)
// One library for all work: the admin and workers with edit access upload example videos
// (our finished style, before/after, tutorials, "don't do this", inspiration) with a note on what to learn.
// Every workspace AI link can read the library (GET api/learn) and write back what it learnt
// (POST api/learn/<id> with the work key), so you can see what the outside AI took from each video.
// Files: Cloudinary fd-workspaces/_learn/... (live) or /uploads/ws/_learn/ (local test server).
// ============================================================
'use strict';
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const KINDS = {
  example: 'Our style: finished example',
  before_after: 'Before and after',
  tutorial: 'Tutorial / how-to',
  avoid: "Don't do this",
  inspiration: 'Inspiration from others',
};
const KIND_AI = {
  example: 'A finished edit in the house style. Copy its pacing, cuts, captions, colour, music choice and structure.',
  before_after: 'Raw footage next to the finished edit (or two parts in one video). Learn what was cut, reordered and added.',
  tutorial: 'A how-to. Learn the technique and use it when an edit asks for it.',
  avoid: 'An example of what NOT to do. Learn the mistakes and never repeat them.',
  inspiration: 'Someone else\'s work the owner likes. Learn the idea and the feel; never copy footage from it.',
};
const EXT = { video: ['mp4', 'mov', 'webm', 'm4v'], image: ['jpg', 'jpeg', 'png', 'webp'], audio: ['mp3', 'm4a', 'wav', 'aac'] };
const LIMIT = { video: 100, image: 10, audio: 100 }; // MB (Cloudinary free plan)
const MAX_ITEMS = 400;
const typeOf = (name) => { const e = (String(name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || ''; return Object.keys(EXT).find((k) => EXT[k].includes(e)) || ''; };
const clip = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
const slug = (s) => String(s || 'video').toLowerCase().replace(/\.[a-z0-9]{1,5}$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'video';
const tagsOf = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(','))
  .map((t) => String(t).toLowerCase().replace(/[^a-z0-9 &+-]/g, '').trim().slice(0, 30)).filter(Boolean))].slice(0, 8);

module.exports = function mountLearn(app, c) {
  const { wrap, noStore, who, readStore, mutateStore, W, level, token, aiP, AIP, baseFor, uploadMode, HAS_CLOUDINARY, UPLOADS, multer,
    CLOUDINARY_CLOUD_NAME: CLOUD, CLOUDINARY_API_KEY: KEY, CLOUDINARY_API_SECRET: SECRET } = c;
  const L = (s) => { const w = W(s); if (!Array.isArray(w.learn)) w.learn = []; return w.learn; };
  const err = (m, st) => Object.assign(new Error(m), { status: st || 400 });

  // who may see / add: the admin, and workers who have at least one workspace shared with them (edit access to add)
  async function access(req, res, needUpload) {
    const u = await who(req);
    if (!u) { res.status(401).json({ error: 'Please log in.' }); return null; }
    const s = await readStore();
    if (u.admin) return { u, s, up: true };
    const lv = W(s).projects.map((p) => level(p, u)).filter(Boolean);
    if (!lv.length) { res.status(403).json({ error: 'The admin has not shared a workspace with you yet.' }); return null; }
    const up = lv.includes('edit');
    if (needUpload && !up) { res.status(403).json({ error: 'Only the admin and workers with edit access can add training videos.' }); return null; }
    return { u, s, up };
  }
  const mine = (it, u) => u.admin || it.byId === u.id;
  function thumbOf(it) {
    if (it.type === 'image') return /\/image\/upload\//.test(it.url) ? it.url.replace('/image/upload/', '/image/upload/w_480,h_270,c_fill,q_auto,f_auto/') : it.url;
    if (it.type === 'video' && /res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(it.url)) return it.url.replace('/video/upload/', '/video/upload/so_1,w_480,h_270,c_fill,q_auto/').replace(/\.[a-z0-9]{2,5}$/i, '.jpg');
    return '';
  }
  const view = (it, u) => ({ ...it, thumb: thumbOf(it), kindLabel: KINDS[it.kind] || it.kind, canEdit: !!u && mine(it, u) });
  function okUrl(url) {
    url = String(url || '');
    if (HAS_CLOUDINARY && url.startsWith(`https://res.cloudinary.com/${CLOUD}/`) && url.includes('/fd-workspaces/_learn/')) return true;
    return uploadMode() === 'local' && /^\/uploads\/ws\/_learn\/[a-z0-9_.-]+$/i.test(url);
  }

  // ---------- people ----------
  app.get('/api/ws-learn', noStore, wrap(async (req, res) => {
    const x = await access(req, res); if (!x) return;
    const items = L(x.s).slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).map((it) => view(it, x.u));
    res.json({ items, kinds: KINDS, canUpload: x.up, me: x.u, uploads: uploadMode(), limits: LIMIT,
      aiLinks: x.u.admin ? W(x.s).projects.filter((p) => p.link && p.link.on).length : undefined });
  }));
  app.post('/api/ws-learn/sign', noStore, wrap(async (req, res) => {
    const x = await access(req, res, true); if (!x) return;
    const b = req.body || {}; const t = typeOf(b.name);
    if (!t) return res.status(400).json({ error: 'Add a video (MP4, MOV, WEBM), a picture (JPG, PNG) or an audio file.' });
    const mb = (Number(b.size) || 0) / 1048576;
    if (mb > LIMIT[t]) return res.status(400).json({ error: `${clip(b.name, 80)} is ${mb.toFixed(1)} MB. The free storage plan takes up to ${LIMIT[t]} MB for this kind of file. Export it smaller (for an MP4: 1080p at 6–8 Mbps) and try again.` });
    if (L(x.s).length >= MAX_ITEMS) return res.status(400).json({ error: 'The library is full (400 items). Delete old ones first.' });
    const mode = uploadMode();
    if (mode === 'none') return res.status(400).json({ error: 'File storage is not connected. Add the Cloudinary keys in Vercel.' });
    if (mode === 'local') return res.json({ mode, url: '/api/ws-learn/local-upload', type: t });
    const rtype = t === 'image' ? 'image' : 'video';
    const publicId = `fd-workspaces/_learn/${slug(b.name)}__${token(5).replace(/[^a-zA-Z0-9]/g, '')}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${SECRET}`).digest('hex');
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUD}/${rtype}/upload`;
    res.json({ mode, type: t, uploadUrl, apiKey: KEY, timestamp, signature, publicId, fields: { api_key: KEY, timestamp: String(timestamp), signature, public_id: publicId } });
  }));
  if (multer && UPLOADS) {
    const dir = path.join(UPLOADS, 'ws', '_learn');
    const up = multer({
      storage: multer.diskStorage({
        destination: (req, file, cb) => { fs.mkdirSync(dir, { recursive: true }); cb(null, dir); },
        filename: (req, file, cb) => cb(null, slug(file.originalname) + '__' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + '.' + ((String(file.originalname).toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || 'bin')),
      }),
      limits: { fileSize: 100 * 1048576 },
      fileFilter: (req, file, cb) => { const ok = !!typeOf(file.originalname); cb(ok ? null : new Error('Add a video, a picture or an audio file.'), ok); },
    });
    app.post('/api/ws-learn/local-upload', noStore, async (req, res) => {
      if (uploadMode() !== 'local') return res.status(400).json({ error: 'Uploads go to Cloudinary on this server.' });
      const x = await access(req, res, true).catch(() => null); if (!x) return;
      up.single('file')(req, res, (e) => {
        if (e) return res.status(400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? 'That file is too big (100 MB at most).' : e.message || 'The upload did not work.' });
        if (!req.file) return res.status(400).json({ error: 'No file came through.' });
        res.json({ url: '/uploads/ws/_learn/' + req.file.filename, bytes: req.file.size });
      });
    });
  }
  app.post('/api/ws-learn', noStore, wrap(async (req, res) => {
    const x = await access(req, res, true); if (!x) return;
    const b = req.body || {};
    if (!okUrl(b.url)) return res.status(400).json({ error: 'That file did not come from the upload. Please upload it again.' });
    const type = typeOf(b.name) || typeOf(b.url); if (!type) return res.status(400).json({ error: 'That kind of file cannot be added.' });
    const it = {
      id: 'l' + token(6).replace(/[^a-zA-Z0-9]/g, '').slice(0, 9), type, url: clip(b.url, 500), name: clip(b.name, 140),
      title: clip(b.title, 120) || clip(b.name, 120).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_-]+/g, ' '),
      kind: KINDS[b.kind] ? b.kind : 'example', notes: clip(b.notes, 3000), tags: tagsOf(b.tags),
      bytes: Math.max(0, Number(b.bytes) || 0), dur: Number(b.duration) > 0 ? Math.round(Number(b.duration) * 10) / 10 : null,
      w: Number(b.width) || null, h: Number(b.height) || null,
      by: x.u.name, byId: x.u.id, at: new Date().toISOString(), ai: [], seen: 0,
    };
    let full = false;
    await mutateStore((s) => { const l = L(s); if (l.length >= MAX_ITEMS) { full = true; return; } l.push(it); });
    if (full) return res.status(400).json({ error: 'The library is full (400 items). Delete old ones first.' });
    res.json({ ok: true, item: view(it, x.u) });
  }));
  app.patch('/api/ws-learn/:id', noStore, wrap(async (req, res) => {
    const x = await access(req, res); if (!x) return;
    const b = req.body || {}; let out = null; let e = null;
    await mutateStore((s) => {
      const it = L(s).find((k) => k.id === req.params.id); if (!it) { e = err('That video was not found.', 404); return; }
      if (!mine(it, x.u)) { e = err('Only the admin or the person who added it can change it.', 403); return; }
      if (b.title != null) it.title = clip(b.title, 120) || it.title;
      if (b.kind != null && KINDS[b.kind]) it.kind = b.kind;
      if (b.notes != null) it.notes = clip(b.notes, 3000);
      if (b.tags != null) it.tags = tagsOf(b.tags);
      if (b.clearAi && x.u.admin) it.ai = [];
      it.updatedAt = new Date().toISOString(); out = it;
    });
    if (e) return res.status(e.status).json({ error: e.message });
    res.json({ ok: true, item: view(out, x.u) });
  }));
  app.delete('/api/ws-learn/:id', noStore, wrap(async (req, res) => {
    const x = await access(req, res); if (!x) return;
    let e = null;
    await mutateStore((s) => {
      const l = L(s); const i = l.findIndex((k) => k.id === req.params.id);
      if (i < 0) { e = err('That video was not found.', 404); return; }
      if (!mine(l[i], x.u)) { e = err('Only the admin or the person who added it can delete it.', 403); return; }
      const it = l[i];
      if (it.url.startsWith('/uploads/ws/_learn/') && UPLOADS) { try { fs.unlinkSync(path.join(UPLOADS, it.url.replace(/^\/uploads\//, ''))); } catch (_) { /* gone */ } }
      l.splice(i, 1);
    });
    if (e) return res.status(e.status).json({ error: e.message });
    res.json({ ok: true });
  }));

  // ---------- the outside AI ----------
  const aiItem = (it, base) => ({
    id: it.id, title: it.title, kind: it.kind, what_it_is: KIND_AI[it.kind] || '', owner_notes: it.notes || '', tags: it.tags || [],
    type: it.type, url: it.url.startsWith('/') ? new URL(base).origin + it.url : it.url,
    thumbnail: thumbOf(it), duration_sec: it.dur, size_mb: it.bytes ? Math.round(it.bytes / 104857.6) / 10 : null, added: (it.at || '').slice(0, 10), added_by: it.by,
    your_lessons: (it.ai || []).map((a) => ({ at: a.at.slice(0, 10), lesson: a.text })),
  });
  app.get(AIP('/learn'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, false); if (!p) return;
    const base = baseFor(req, `/w/${req.params.token}/`);
    const s = await readStore(); let list = L(s).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const kind = String(req.query.kind || ''); const tag = String(req.query.tag || '').toLowerCase(); const fresh = req.query.new === '1';
    if (KINDS[kind]) list = list.filter((it) => it.kind === kind);
    if (tag) list = list.filter((it) => (it.tags || []).includes(tag));
    if (fresh) list = list.filter((it) => !(it.ai || []).length);
    res.json({
      library: 'First Digitals training videos (shared by every workspace)',
      how: [
        'These are examples the owner uploaded so you learn how First Digitals edits. Study them before you edit, especially "example" and "avoid".',
        'Download each url (or look at the thumbnail), watch it, and note pacing, cut length, hooks, captions (font, size, position, colour), transitions, music, colour grade, logo use, aspect ratio and length.',
        'Read owner_notes first: they say what to learn from that video.',
        `After you study one, POST ${base}api/learn/<id> {"learned": "short, concrete lessons"} with the X-Workspace-Key header. The owner sees your lessons under the video. Keep them specific (e.g. "cuts every 1.5-2 s in the first 5 s; captions bottom third, white, bold, 2-4 words").`,
        'Use these lessons in every edit job (api/edits). If an edit\'s instructions disagree with the library, the instructions win.',
      ],
      kinds: Object.fromEntries(Object.entries(KIND_AI)),
      filters: '?kind=example|before_after|tutorial|avoid|inspiration  &tag=<tag>  &new=1 (only videos you have not written lessons for)',
      count: list.length, items: list.map((it) => aiItem(it, base)),
    });
  }));
  app.post(AIP('/learn/:id'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const text = clip((req.body || {}).learned || (req.body || {}).lesson || (req.body || {}).text, 2000);
    if (text.length < 10) return res.status(400).json({ error: 'Send {"learned": "what you learnt from this video"} (at least a sentence).' });
    let out = null;
    await mutateStore((s) => {
      const it = L(s).find((k) => k.id === req.params.id); if (!it) return;
      it.ai = Array.isArray(it.ai) ? it.ai : [];
      it.ai.push({ at: new Date().toISOString(), text, ws: p.name }); it.ai = it.ai.slice(-20); it.seen = (it.seen || 0) + 1; out = it;
    });
    if (!out) return res.status(404).json({ error: 'That video was not found. GET api/learn for the list.' });
    res.json({ ok: true, id: out.id, lessons: out.ai.length });
  }));
  return { KINDS, count: async () => L(await readStore()).length };
};
module.exports._t = { typeOf, slug, tagsOf, KINDS };
