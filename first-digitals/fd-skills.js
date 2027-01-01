'use strict';
// Design skills (Task 64): the admin drops skill folders (or .zip / .skill files) on the website.
// Each skill is a folder, usually with a SKILL.md, plus any guides, examples, fonts or images.
// They are kept in their own table (or a folder on the data disk) so the main store stays small.
// The AI that works on the site reads them with a read-only key (Authorization: Bearer fds_...).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LIM = { file: 2.5 * 1024 * 1024, skill: 25 * 1024 * 1024, total: 100 * 1024 * 1024, files: 2000, batch: 3.2 * 1024 * 1024 };
const ID = /^[a-z0-9]{6,40}$/;
const IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', svg: 'image/svg+xml' };
const now = () => new Date().toISOString();
const rid = (n) => crypto.randomBytes(n || 9).toString('hex');
const hashK = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);

// ---------- storage: own table in the database, or a folder on the data disk ----------
function cleanDbUrl(v) { return String(v || '').trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim(); }
function createStorage(o) {
  o = o || {};
  const url = o.url !== undefined ? o.url : cleanDbUrl(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
  if (url) {
    const { Pool } = require('pg'); const cfg = require('./store-db.js').connConfig(url); cfg.max = 2;
    const pool = new Pool(cfg); pool.on('error', () => {});
    let ready = null;
    const setup = () => ready || (ready = (async () => {
      await pool.query('CREATE SCHEMA IF NOT EXISTS fd_app');
      await pool.query('CREATE TABLE IF NOT EXISTS fd_app.skills (k text PRIMARY KEY, v text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
      await pool.query('ALTER TABLE fd_app.skills ENABLE ROW LEVEL SECURITY');
      await pool.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON fd_app.skills FROM anon, authenticated; END IF; END $$");
    })().catch((e) => { ready = null; throw e; }));
    const like = (p) => p.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    return { kind: 'database',
      async get(k) { await setup(); const r = await pool.query('SELECT v FROM fd_app.skills WHERE k = $1', [k]); return r.rows[0] ? JSON.parse(r.rows[0].v) : null; },
      async put(k, v) { await setup(); await pool.query('INSERT INTO fd_app.skills (k, v, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now()', [k, JSON.stringify(v)]); },
      async putMany(list) { if (!list.length) return; await setup(); const ks = list.map((x) => x[0]); const vs = list.map((x) => JSON.stringify(x[1])); await pool.query('INSERT INTO fd_app.skills (k, v, at) SELECT * , now() FROM unnest($1::text[], $2::text[]) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now()', [ks, vs]); },
      async del(k) { await setup(); await pool.query('DELETE FROM fd_app.skills WHERE k = $1', [k]); },
      async delPrefix(p) { await setup(); await pool.query("DELETE FROM fd_app.skills WHERE k LIKE $1 ESCAPE '\\'", [like(p)]); },
      async getPrefix(p) { await setup(); const r = await pool.query("SELECT k, v FROM fd_app.skills WHERE k LIKE $1 ESCAPE '\\' ORDER BY k", [like(p)]); return r.rows.map((x) => [x.k, JSON.parse(x.v)]); },
      end: () => pool.end().catch(() => {}) };
  }
  const dir = o.dir || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'skills') : process.env.VERCEL ? '/tmp/fd-skills' : path.join(__dirname, 'data', 'skills'));
  const enc = (k) => k.replace(/[^a-z0-9-]/gi, (c) => '_' + c.charCodeAt(0).toString(16).padStart(2, '0'));
  const dec = (f) => f.replace(/_([0-9a-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  const file = (k) => path.join(dir, enc(k) + '.json');
  const list = () => { try { return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => dec(f.slice(0, -5))); } catch (_) { return []; } };
  const api = { kind: process.env.VERCEL && !process.env.STORAGE_DIR ? 'temporary' : 'disk',
    async get(k) { try { return JSON.parse(fs.readFileSync(file(k), 'utf8')); } catch (_) { return null; } },
    async put(k, v) { fs.mkdirSync(dir, { recursive: true }); const f = file(k); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); },
    async putMany(l) { for (const [k, v] of l) await api.put(k, v); },
    async del(k) { try { fs.unlinkSync(file(k)); } catch (_) {} },
    async delPrefix(p) { for (const k of list()) if (k.startsWith(p)) await api.del(k); },
    async getPrefix(p) { const out = []; for (const k of list().filter((x) => x.startsWith(p)).sort()) out.push([k, await api.get(k)]); return out; },
    end() {} };
  return api;
}

// ---------- small helpers ----------
function cleanPath(p) {
  const parts = String(p || '').replace(/\\/g, '/').split('/').map((x) => x.trim()).filter((x) => x && x !== '.');
  if (!parts.length || parts.some((x) => x === '..' || /[\u0000-\u001f<>:"|?*]/.test(x))) return '';
  const out = parts.join('/'); return out.length > 300 ? '' : out;
}
function junk(p) { return /(^|\/)(\.git|node_modules|__MACOSX|\.svn|\.hg|\.idea|\.vscode|\.cache)(\/|$)/i.test(p) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(p) || /(^|\/)\._/.test(p); }
const fkey = (id, p) => 'f:' + id + ':' + crypto.createHash('sha1').update(p).digest('hex').slice(0, 20);
function ext(p) { const m = /\.([a-z0-9]+)$/i.exec(p); return m ? m[1].toLowerCase() : ''; }
function frontMatter(txt) {
  const m = /^\uFEFF?---\s*\n([\s\S]*?)\n---/.exec(String(txt || '').replace(/\r\n?/g, '\n')); const o = {};
  if (m) { let last = ''; m[1].split('\n').forEach((l) => { const x = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(l); if (x) { last = x[1].toLowerCase(); o[last] = /^[>|][+-]?$/.test(x[2].trim()) ? '' : x[2].replace(/^['"]|['"]$/g, '').trim(); } else if (last && /^\s+\S/.test(l)) o[last] = (o[last] + ' ' + l.trim()).trim(); }); }
  return o;
}
function firstPara(txt) {
  const body = String(txt || '').replace(/^\uFEFF?---[\s\S]*?\n---/, '');
  const p = body.split(/\n\s*\n/).map((x) => x.replace(/^#+\s.*$/gm, '').replace(/[*_`>#]/g, '').trim()).find((x) => x.length > 20);
  return p ? p.replace(/\s+/g, ' ').slice(0, 400) : '';
}

// zip (stored, no compression): simple, fast, opens everywhere
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function makeZip(entries) {
  const parts = []; const cen = []; let off = 0;
  const d = new Date(); const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(); const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const e of entries) {
    const name = Buffer.from(e.path, 'utf8'); const data = e.data; const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8); lh.writeUInt16LE(tm, 10); lh.writeUInt16LE(dt, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(tm, 12); ch.writeUInt16LE(dt, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    cen.push(ch, name); off += 30 + name.length + data.length;
  }
  const cs = cen.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cs, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat(parts.concat(cen, [end]));
}

module.exports = function mount(app, d) {
  let storage = null; const S = () => storage || (storage = d.storage || createStorage());
  const wrap = d.wrap;
  const admin = (fn) => wrap(async (req, res) => { if (!d.isAdmin(req)) return res.status(401).json({ error: 'Please sign in as the admin.' }); return fn(req, res); });
  const bad = (res, msg, code) => res.status(code || 400).json({ error: msg });

  async function index() { const x = (await S().get('index')) || {}; x.skills = Array.isArray(x.skills) ? x.skills : []; return x; }
  const used = (ix) => ix.skills.reduce((a, s) => a + (s.size || 0), 0);
  const view = (s) => ({ id: s.id, name: s.name, description: s.description, on: s.on !== false, note: s.note || '', source: s.source, file_count: s.files.length, size: s.size, created_at: s.created_at, updated_at: s.updated_at, files: s.files.map((f) => ({ path: f.path, size: f.size, enc: f.enc })) });
  function summary(ix) { return { skills: ix.skills.map(view), used: used(ix), limits: LIM, storage: S().kind, key: ix.key_hash ? { on: true, hint: ix.key_hint, made_at: ix.key_at } : { on: false } }; }

  // old half-finished uploads (older than a day) are cleared now and then
  let lastSweep = 0;
  async function sweep() {
    if (Date.now() - lastSweep < 3600e3) return; lastSweep = Date.now();
    for (const [k, u] of await S().getPrefix('u:')) if (!u || Date.now() - Date.parse(u.started_at || 0) > 86400e3) { const id = k.slice(2); await S().delPrefix('f:' + id + ':'); await S().del(k); }
  }

  // ---------- admin ----------
  app.get('/api/skills', admin(async (req, res) => { sweep().catch(() => {}); res.json(summary(await index())); }));

  app.post('/api/skills/upload', admin(async (req, res) => {
    const name = str((req.body || {}).name, 120); if (!name) return bad(res, 'Give the skill a name.');
    const ix = await index(); if (used(ix) >= LIM.total) return bad(res, 'Your skills space is full (100 MB). Delete a skill you no longer need first.');
    const id = rid(9); await S().put('u:' + id, { name, started_at: now(), bytes: 0, files: {} });
    res.json({ ok: true, upload_id: id });
  }));

  app.post('/api/skills/upload/:id/files', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const files = Array.isArray((req.body || {}).files) ? req.body.files : []; if (!files.length) return bad(res, 'No files in this part.');
    const ix = await index(); const room = LIM.total - used(ix);
    const rows = []; const skipped = [];
    for (const f of files) {
      const p = cleanPath(f && f.path); const e = f && f.enc === 'b64' ? 'b64' : 'utf8'; const data = typeof (f && f.data) === 'string' ? f.data : null;
      if (!p || data == null || junk(p)) { skipped.push({ path: String((f && f.path) || '').slice(0, 200), why: 'not allowed' }); continue; }
      const size = e === 'b64' ? Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0) : Buffer.byteLength(data, 'utf8');
      if (e === 'b64' && !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) { skipped.push({ path: p, why: 'broken file' }); continue; }
      if (size > LIM.file) { skipped.push({ path: p, why: 'bigger than 2.5 MB' }); continue; }
      const prev = u.files[p] ? u.files[p].size : 0;
      if (!u.files[p] && Object.keys(u.files).length >= LIM.files) { skipped.push({ path: p, why: 'more than 2000 files' }); continue; }
      if (u.bytes - prev + size > LIM.skill) { skipped.push({ path: p, why: 'skill bigger than 25 MB' }); continue; }
      if (u.bytes - prev + size > room) { skipped.push({ path: p, why: 'skills space full' }); continue; }
      u.bytes += size - prev; u.files[p] = { size, enc: e };
      rows.push([fkey(id, p), { path: p, enc: e, data }]);
    }
    await S().putMany(rows); await S().put('u:' + id, u);
    res.json({ ok: true, saved: rows.length, skipped, bytes: u.bytes });
  }));

  app.post('/api/skills/upload/:id/finish', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const b = req.body || {}; const paths = Object.keys(u.files).sort();
    if (!paths.length) { await S().del('u:' + id); return bad(res, 'Nothing in that folder could be kept.'); }
    let desc = str(b.description, 600); let name = str(b.name, 120) || u.name;
    const main = paths.find((p) => /(^|\/)SKILL\.md$/i.test(p)) || paths.find((p) => /(^|\/)README\.md$/i.test(p)) || paths.find((p) => /\.md$/i.test(p));
    if (main && (!desc || !b.name)) { const row = await S().get(fkey(id, main)); if (row && row.enc === 'utf8') { const fm = frontMatter(row.data); if (!b.name && fm.name) name = str(fm.name, 120); if (!desc) desc = str(fm.description, 600) || firstPara(row.data); } }
    const ix = await index();
    const replace = b.replace_id ? ix.skills.find((s) => s.id === String(b.replace_id)) : null;
    const skill = { id, name, description: desc, on: replace ? replace.on !== false : true, note: replace ? replace.note || '' : '', source: b.source === 'zip' ? 'zip' : 'folder', main: main || '', files: paths.map((p) => ({ path: p, size: u.files[p].size, enc: u.files[p].enc })), size: u.bytes, created_at: replace ? replace.created_at : now(), updated_at: now() };
    ix.skills = ix.skills.filter((s) => !replace || s.id !== replace.id);
    ix.skills.unshift(skill); await S().put('index', ix); await S().del('u:' + id);
    if (replace) await S().delPrefix('f:' + replace.id + ':');
    res.json({ ok: true, skill: view(skill), replaced: !!replace, used: used(ix) });
  }));

  app.delete('/api/skills/upload/:id', admin(async (req, res) => { const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404); await S().delPrefix('f:' + id + ':'); await S().del('u:' + id); res.json({ ok: true }); }));

  app.put('/api/skills/:id([a-f0-9]{18})', admin(async (req, res) => {
    const ix = await index(); const s = ix.skills.find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'That skill is gone.', 404);
    const b = req.body || {};
    if (typeof b.on === 'boolean') s.on = b.on;
    if (b.name !== undefined) { const n = str(b.name, 120); if (!n) return bad(res, 'Give the skill a name.'); s.name = n; }
    if (b.note !== undefined) s.note = str(b.note, 1000);
    if (b.description !== undefined) s.description = str(b.description, 600);
    s.updated_at = now(); await S().put('index', ix); res.json({ ok: true, skill: view(s) });
  }));

  app.delete('/api/skills/:id([a-f0-9]{18})', admin(async (req, res) => {
    const ix = await index(); const s = ix.skills.find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'That skill is gone.', 404);
    ix.skills = ix.skills.filter((x) => x !== s); await S().put('index', ix); await S().delPrefix('f:' + s.id + ':');
    res.json({ ok: true, used: used(ix) });
  }));

  // ---------- reading files (admin cookie or the AI key) ----------
  function safeHeaders(res) { res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, no-store'); }
  async function sendFile(res, s, p, download) {
    const f = s.files.find((x) => x.path === p); if (!f) return bad(res, 'No such file in this skill.', 404);
    const row = await S().get(fkey(s.id, p)); if (!row) return bad(res, 'That file is missing.', 404);
    const buf = row.enc === 'b64' ? Buffer.from(row.data, 'base64') : Buffer.from(row.data, 'utf8');
    safeHeaders(res); const e = ext(p);
    if (download) res.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(p).replace(/[^\w.-]/g, '_') + '"');
    res.type(IMG[e] || (row.enc === 'utf8' ? 'text/plain; charset=utf-8' : 'application/octet-stream')).send(buf);
  }
  async function zipOf(skills) {
    const entries = [];
    for (const s of skills) {
      const rows = new Map((await S().getPrefix('f:' + s.id + ':')).map(([, v]) => [v.path, v]));
      const dirn = skills.length > 1 ? s.name.replace(/[^\w .-]/g, '_').trim() || s.id : '';
      for (const f of s.files) { const r = rows.get(f.path); if (r) entries.push({ path: (dirn ? dirn + '/' : '') + f.path, data: r.enc === 'b64' ? Buffer.from(r.data, 'base64') : Buffer.from(r.data, 'utf8') }); }
    }
    return makeZip(entries);
  }
  const zipName = (n) => (String(n).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'skill') + '.zip';

  app.get('/api/skills/:id([a-f0-9]{18})/file', admin(async (req, res) => { const ix = await index(); const s = ix.skills.find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'That skill is gone.', 404); return sendFile(res, s, String(req.query.path || ''), req.query.download === '1'); }));
  app.get('/api/skills/:id([a-f0-9]{18})/zip', admin(async (req, res) => { const ix = await index(); const s = ix.skills.find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'That skill is gone.', 404); const z = await zipOf([s]); res.setHeader('Content-Disposition', 'attachment; filename="' + zipName(s.name) + '"'); res.setHeader('Cache-Control', 'private, no-store'); res.type('application/zip').send(z); }));

  // ---------- the AI's read-only key ----------
  app.post('/api/skills/key', admin(async (req, res) => { const ix = await index(); const k = 'fds_' + crypto.randomBytes(24).toString('base64url'); ix.key_hash = hashK(k); ix.key_hint = k.slice(-4); ix.key_at = now(); await S().put('index', ix); res.json({ ok: true, key: k, hint: ix.key_hint }); }));
  app.delete('/api/skills/key', admin(async (req, res) => { const ix = await index(); delete ix.key_hash; delete ix.key_hint; delete ix.key_at; await S().put('index', ix); res.json({ ok: true }); }));

  const fails = new Map();
  const aiGate = (fn) => wrap(async (req, res) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const f = fails.get(ip); if (f && f.n >= 20 && Date.now() - f.at < 600e3) return bad(res, 'Too many wrong keys. Try again in 10 minutes.', 429);
    const h = String(req.headers.authorization || ''); const k = /^Bearer\s+(fds_[\w-]+)$/.exec(h) ? RegExp.$1 : String(req.headers['x-skills-key'] || req.query.key || '');
    const ix = await index();
    const ok = k && ix.key_hash && crypto.timingSafeEqual(Buffer.from(hashK(k)), Buffer.from(ix.key_hash));
    if (!ok) { const g = f && Date.now() - f.at < 600e3 ? f : { n: 0, at: Date.now() }; g.n++; fails.set(ip, g); return bad(res, 'That skills key is not right, or it was turned off.', 401); }
    fails.delete(ip); return fn(req, res, ix);
  });
  const onOnly = (ix) => ix.skills.filter((s) => s.on !== false);
  app.get('/api/skills/ai', aiGate(async (req, res, ix) => res.json({ skills: onOnly(ix).map(view), how: { bundle: '/api/skills/ai/bundle (all text files of every skill that is on, as JSON)', zip: '/api/skills/ai/zip (every skill that is on, one .zip)', skill_zip: '/api/skills/ai/<id>/zip', file: '/api/skills/ai/<id>/file?path=<path>' } })));
  app.get('/api/skills/ai/bundle', aiGate(async (req, res, ix) => {
    const out = []; let total = 0;
    for (const s of onOnly(ix)) {
      const rows = new Map((await S().getPrefix('f:' + s.id + ':')).map(([, v]) => [v.path, v]));
      out.push({ id: s.id, name: s.name, description: s.description, note: s.note || '', files: s.files.map((f) => { const r = rows.get(f.path); const text = r && r.enc === 'utf8' && total + f.size < 3.5e6; if (text) total += f.size; return { path: f.path, size: f.size, text: text ? r.data : undefined, url: text ? undefined : '/api/skills/ai/' + s.id + '/file?path=' + encodeURIComponent(f.path) }; }) });
    }
    res.setHeader('Cache-Control', 'private, no-store'); res.json({ skills: out });
  }));
  app.get('/api/skills/ai/zip', aiGate(async (req, res, ix) => {
    const list = onOnly(ix); if (list.reduce((a, s) => a + s.size, 0) > 4e6) return res.status(413).json({ error: 'Too big for one download. Get each skill on its own.', skills: list.map((s) => ({ id: s.id, name: s.name, zip: '/api/skills/ai/' + s.id + '/zip' })) });
    const z = await zipOf(list); res.setHeader('Content-Disposition', 'attachment; filename="design-skills.zip"'); res.setHeader('Cache-Control', 'private, no-store'); res.type('application/zip').send(z);
  }));
  app.get('/api/skills/ai/:id/zip', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); const z = await zipOf([s]); res.setHeader('Content-Disposition', 'attachment; filename="' + zipName(s.name) + '"'); res.type('application/zip').send(z); }));
  app.get('/api/skills/ai/:id/file', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); return sendFile(res, s, String(req.query.path || ''), false); }));
};
module.exports.createStorage = createStorage;
module.exports._t = { cleanPath, junk, frontMatter, firstPara, makeZip, crc32, LIM };
