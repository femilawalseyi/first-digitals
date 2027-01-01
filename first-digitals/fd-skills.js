'use strict';
// Design skills (Task 64 + 64b): the admin drops skill folders (or .zip / .skill files) on the website.
// Each skill is a folder, usually with a SKILL.md, plus any guides, examples, fonts or images.
// Big skills (up to 250 MB) go up in 25 MB rounds of small requests (the host takes ~4.5 MB a request),
// big files are cut into pieces, and a stopped upload carries on where it stopped.
// Files are kept as raw bytes in their own table (or a folder on the data disk), away from the main store.
// The AI that works on the site reads them with a read-only key (Authorization: Bearer fds_...).

const crypto = require('crypto');
const fs = require('fs');
const zlib = require('zlib');
const gunzip = (b, raw) => { const out = zlib.gunzipSync(b, { maxOutputLength: LIM.piece + 1 }); if (raw != null && out.length !== raw) throw new Error('size'); return out; };
const path = require('path');

const MB = 1024 * 1024;
const LIM = { file: 150 * MB, skill: 250 * MB, total: 300 * MB, files: 100000, piece: 3.5 * MB, request: 3.9 * MB, round: 25 * MB, send: 4 * MB };
const ID = /^[a-f0-9]{18}$/;
const IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', svg: 'image/svg+xml' };
const now = () => new Date().toISOString();
const rid = () => crypto.randomBytes(9).toString('hex');
const hashK = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
const phash = (p) => crypto.createHash('sha1').update(p).digest('hex').slice(0, 20);
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);

// ---------- storage: own tables in the database, or folders on the data disk ----------
function cleanDbUrl(v) { return String(v || '').trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim(); }
function createStorage(o) {
  o = o || {};
  const url = o.url !== undefined ? o.url : cleanDbUrl(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
  if (url) {
    const { Pool } = require('pg'); const cfg = require('./store-db.js').connConfig(url); cfg.max = 3;
    const pool = new Pool(cfg); pool.on('error', () => {});
    let ready = null;
    const setup = () => ready || (ready = (async () => {
      await pool.query('CREATE SCHEMA IF NOT EXISTS fd_app');
      await pool.query('CREATE TABLE IF NOT EXISTS fd_app.skills (k text PRIMARY KEY, v text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
      await pool.query('CREATE TABLE IF NOT EXISTS fd_app.skill_bytes (k text PRIMARY KEY, b bytea NOT NULL, at timestamptz NOT NULL DEFAULT now())');
      for (const t of ['skills', 'skill_bytes']) {
        await pool.query(`ALTER TABLE fd_app.${t} ENABLE ROW LEVEL SECURITY`);
        await pool.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON fd_app.${t} FROM anon, authenticated; END IF; END $$`);
      }
    })().catch((e) => { ready = null; throw e; }));
    const like = (p) => p.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    const q = async (sql, args) => { await setup(); return pool.query(sql, args); };
    return { kind: 'database',
      async get(k) { const r = await q('SELECT v FROM fd_app.skills WHERE k = $1', [k]); return r.rows[0] ? JSON.parse(r.rows[0].v) : null; },
      async put(k, v) { await q('INSERT INTO fd_app.skills (k, v, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now()', [k, JSON.stringify(v)]); },
      async del(k) { await q('DELETE FROM fd_app.skills WHERE k = $1', [k]); },
      async delPrefix(p) { await q("DELETE FROM fd_app.skills WHERE k LIKE $1 ESCAPE '\\'", [like(p)]); },
      async getPrefix(p) { const r = await q("SELECT k, v FROM fd_app.skills WHERE k LIKE $1 ESCAPE '\\' ORDER BY k", [like(p)]); return r.rows.map((x) => [x.k, JSON.parse(x.v)]); },
      async putBins(list) { if (!list.length) return; await q('INSERT INTO fd_app.skill_bytes (k, b, at) SELECT x.k, x.b, now() FROM unnest($1::text[], $2::bytea[]) AS x(k, b) ON CONFLICT (k) DO UPDATE SET b = EXCLUDED.b, at = now()', [list.map((x) => x[0]), list.map((x) => x[1])]); },
      async getBin(k) { const r = await q('SELECT b FROM fd_app.skill_bytes WHERE k = $1', [k]); return r.rows[0] ? r.rows[0].b : null; },
      async binKeys(p) { const r = await q("SELECT k, octet_length(b) AS n FROM fd_app.skill_bytes WHERE k LIKE $1 ESCAPE '\\'", [like(p)]); return new Map(r.rows.map((x) => [x.k, Number(x.n)])); },
      async delBins(p) { await q("DELETE FROM fd_app.skill_bytes WHERE k LIKE $1 ESCAPE '\\'", [like(p)]); },
      async delBin(k) { await q('DELETE FROM fd_app.skill_bytes WHERE k = $1', [k]); },
      end: () => pool.end().catch(() => {}) };
  }
  const dir = o.dir || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'skills') : process.env.VERCEL ? '/tmp/fd-skills' : path.join(__dirname, 'data', 'skills'));
  const bdir = path.join(dir, 'bytes');
  const enc = (k) => k.replace(/[^a-z0-9-]/gi, (c) => '_' + c.charCodeAt(0).toString(16).padStart(2, '0'));
  const dec = (f) => f.replace(/_([0-9a-f]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  const file = (k) => path.join(dir, enc(k) + '.json');
  const list = (d, sfx) => { try { return fs.readdirSync(d).filter((f) => f.endsWith(sfx)).map((f) => dec(f.slice(0, -sfx.length))); } catch (_) { return []; } };
  const api = { kind: process.env.VERCEL && !process.env.STORAGE_DIR ? 'temporary' : 'disk',
    async get(k) { try { return JSON.parse(fs.readFileSync(file(k), 'utf8')); } catch (_) { return null; } },
    async put(k, v) { fs.mkdirSync(dir, { recursive: true }); const f = file(k); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); },
    async del(k) { try { fs.unlinkSync(file(k)); } catch (_) {} },
    async delPrefix(p) { for (const k of list(dir, '.json')) if (k.startsWith(p)) await api.del(k); },
    async getPrefix(p) { const out = []; for (const k of list(dir, '.json').filter((x) => x.startsWith(p)).sort()) out.push([k, await api.get(k)]); return out; },
    async putBins(l) { fs.mkdirSync(bdir, { recursive: true }); for (const [k, b] of l) { const f = path.join(bdir, enc(k) + '.bin'); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); } },
    async getBin(k) { try { return fs.readFileSync(path.join(bdir, enc(k) + '.bin')); } catch (_) { return null; } },
    async binKeys(p) { const m = new Map(); for (const k of list(bdir, '.bin')) if (k.startsWith(p)) { try { m.set(k, fs.statSync(path.join(bdir, enc(k) + '.bin')).size); } catch (_) {} } return m; },
    async delBin(k) { try { fs.unlinkSync(path.join(bdir, enc(k) + '.bin')); } catch (_) {} },
    async delBins(p) { for (const k of list(bdir, '.bin')) if (k.startsWith(p)) { try { fs.unlinkSync(path.join(bdir, enc(k) + '.bin')); } catch (_) {} } },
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
const bkey = (id, p, n) => 'b:' + id + ':' + phash(p) + ':' + n;
const fkeyOld = (id, p) => 'f:' + id + ':' + phash(p); // first version kept files as text rows
function ext(p) { const m = /\.([a-z0-9]+)$/i.exec(p); return m ? m[1].toLowerCase() : ''; }
function frontMatter(txt) {
  const m = /^\uFEFF?---\s*\n([\s\S]*?)\n---/.exec(String(txt || '').replace(/\r\n?/g, '\n')); const o = {};
  if (m) { let last = ''; m[1].split('\n').forEach((l) => { const x = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(l); if (x) { last = x[1].toLowerCase(); o[last] = /^[>|][+-]?$/.test(x[2].trim()) ? '' : x[2].replace(/^['"]|['"]$/g, '').trim(); } else if (last && /^\s+\S/.test(l)) o[last] = (o[last] + ' ' + l.trim()).trim(); }); }
  return o;
}
function firstPara(txt) {
  const body = String(txt || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF?---[\s\S]*?\n---/, '');
  const p = body.split(/\n\s*\n/).map((x) => x.replace(/^#+\s.*$/gm, '').replace(/[*_`>#]/g, '').trim()).find((x) => x.length > 20);
  return p ? p.replace(/\s+/g, ' ').slice(0, 400) : '';
}
const piecesOf = (size) => Math.max(1, Math.ceil(size / LIM.piece));
// With Cloudinary the bytes live there (files under 1 MB stay in the database, up to 40 MB in all).
const LIM_CLOUD = { file: 500 * MB, skill: 1024 * MB, total: 2048 * MB };
const SMALL = 1 * MB; const DB_ROOM = 40 * MB; const SMALL_SKILL = 8 * MB; const CHUNK = 2000; const PACK = '@pack';
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
const pad = (i) => String(i).padStart(5, '0');

// ---------- Cloudinary (private "authenticated" raw files, read back with signed links) ----------
function makeCloud(o) {
  o = o || {};
  const name = String(o.name || '').trim(); const key = String(o.key || '').trim(); const secret = String(o.secret || '').trim();
  if (!name || !key || !secret) return null;
  const api = String(o.api || process.env.FD_CLOUDINARY_API || 'https://api.cloudinary.com').replace(/\/+$/, '');
  const resB = String(o.res || process.env.FD_CLOUDINARY_RES || 'https://res.cloudinary.com').replace(/\/+$/, '');
  const sha1 = (x) => crypto.createHash('sha1').update(x).digest();
  const sign = (p) => sha1(Object.keys(p).filter((k) => p[k] !== undefined && p[k] !== '').sort().map((k) => k + '=' + p[k]).join('&') + secret).toString('hex');
  const uploadUrl = api + '/v1_1/' + name + '/raw/upload';
  const c = {
    name, key, uploadUrl,
    pid: (id, p, n) => 'fd-skills/' + id + '/' + phash(p) + '-' + n,
    signUpload: (pid, ts) => sign({ public_id: pid, timestamp: ts, type: 'authenticated' }),
    verify: (pid, version, sig) => typeof sig === 'string' && sig.length === 40 && sign({ public_id: pid, version: version }) === sig,
    url(pid, version) { const sg = sha1(pid + secret).toString('base64').slice(0, 8).replace(/\+/g, '-').replace(/\//g, '_'); return resB + '/' + name + '/raw/authenticated/s--' + sg + '--/v' + (Number(version) || 1) + '/' + pid; },
    async get(pid, version) {
      for (let t = 0; t < 3; t++) {
        try { const r = await fetch(c.url(pid, version)); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (r.status === 404 || r.status === 401) return null; } catch (_) {}
        await new Promise((ok) => setTimeout(ok, 400 * (t + 1)));
      }
      return null;
    },
    async put(pid, buf) {
      const ts = Math.floor(Date.now() / 1000); const fd = new FormData();
      fd.append('file', new Blob([buf]), 'piece'); fd.append('api_key', key); fd.append('timestamp', String(ts)); fd.append('public_id', pid); fd.append('type', 'authenticated'); fd.append('signature', c.signUpload(pid, ts));
      const r = await fetch(uploadUrl, { method: 'POST', body: fd }); const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.version) throw new Error('Cloudinary said: ' + ((j.error && j.error.message) || ('HTTP ' + r.status)));
      return j;
    },
    async delPrefix(prefix) {
      let cursor = ''; const auth = 'Basic ' + Buffer.from(key + ':' + secret).toString('base64');
      for (let i = 0; i < 20; i++) {
        const body = new URLSearchParams({ prefix }); if (cursor) body.set('next_cursor', cursor);
        const r = await fetch(api + '/v1_1/' + name + '/resources/raw/authenticated', { method: 'DELETE', headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('Cloudinary said: ' + ((j.error && j.error.message) || ('HTTP ' + r.status)));
        if (!j.partial && !j.next_cursor) return; cursor = j.next_cursor || '';
      }
    }
  };
  return c;
}

// zip (stored, no compression): simple, fast, opens everywhere
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function makeZip(entries) {
  const parts = []; const cen = []; let off = 0;
  const d = new Date(); const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(); const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const e of entries) {
    const name = Buffer.from(e.path, 'utf8'); const data = e.data; const crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(tm, 10); lh.writeUInt16LE(dt, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(tm, 12); ch.writeUInt16LE(dt, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    cen.push(ch, name); off += 30 + name.length + data.length;
  }
  const cs = cen.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cs, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat(parts.concat(cen, [end]));
}
// the raw body of a part: [4 bytes: header length][header JSON {pieces:[{path,n,len}]}][the bytes, one piece after another]
function readBody(req, max) {
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  return new Promise((ok, no) => { const out = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > max) { no(Object.assign(new Error('That part is too big.'), { code: 413 })); req.destroy(); } else out.push(c); }); req.on('end', () => ok(Buffer.concat(out))); req.on('error', no); });
}

module.exports = function mount(app, d) {
  let storage = null; const S = () => storage || (storage = d.storage || createStorage());
  const cloud = d.cloud !== undefined ? d.cloud : makeCloud({ name: d.cloudName, key: d.cloudKey, secret: d.cloudSecret });
  const lim = () => (cloud ? Object.assign({}, LIM, LIM_CLOUD) : LIM);
  const ckey = (id, p, n) => 'c:' + id + ':' + phash(p) + ':' + n;
  const cloudDrop = (id) => (cloud ? cloud.delPrefix('fd-skills/' + id + '/').catch((e) => console.warn('[skills] cloudinary delete', id, e.message)) : Promise.resolve());
  const packLen = (s, k) => Math.min(LIM.piece, s.size - k * LIM.piece);
  const packDb = (s) => { let t = 0; for (let k = 0; k < (s.packs || 0); k++) if (!(s.cv && s.cv[k])) t += packLen(s, k); return t; };
  const dbBytes = (ix) => ix.skills.reduce((a, s) => s.fmt === 2 ? a + packDb(s) : a + s.files.reduce((b, f) => b + (f.cv ? f.cv.reduce((x, v, n) => x + (v ? 0 : Math.min(LIM.piece, f.size - n * LIM.piece)), 0) : f.size), 0), 0);
  const wrap = d.wrap;
  const admin = (fn) => wrap(async (req, res) => { if (!d.isAdmin(req)) return res.status(401).json({ error: 'Please sign in as the admin.' }); return fn(req, res); });
  const bad = (res, msg, code) => res.status(code || 400).json({ error: msg });

  async function index() { const x = (await S().get('index')) || {}; x.skills = Array.isArray(x.skills) ? x.skills : []; return x; }
  const used = (ix) => ix.skills.reduce((a, s) => a + (s.size || 0), 0);
  const fview = (f) => ({ path: f.path, size: f.size, enc: f.text === false || (f.text === undefined && f.enc === 'b64') ? 'b64' : 'utf8', parts: f.of || (f.off !== undefined ? Math.max(1, Math.ceil(f.size / LIM.piece)) : 1) });
  function upStats(x, u, size) { x = x && typeof x === 'object' ? x : {}; const secs = Math.max(0, Math.round((Date.now() - Date.parse(u.started_at || now())) / 1000)); const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : undefined); return { secs, send_secs: num(x.secs), sent: num(x.sent), size, cloud: !!x.cloud, resumed: num(x.resumed), zip: num(x.zip), agent: str(x.agent, 120) }; }
  const view = (s) => ({ id: s.id, name: s.name, description: s.description, on: s.on !== false, note: s.note || '', source: s.source, file_count: s.fmt === 2 ? s.file_count : s.files.length, size: s.size, created_at: s.created_at, updated_at: s.updated_at, upload: s.upload || null, files: s.fmt === 2 ? undefined : s.files.map(fview), packed: s.fmt === 2 ? { packs: s.packs, pack_size: LIM.piece } : undefined });
  function summary(ix) { return { skills: ix.skills.map(view), used: used(ix), limits: lim(), storage: S().kind, cloud: cloud ? { on: true, check: ix.cloud_check || null, small: SMALL, db_room: DB_ROOM, small_skill: SMALL_SKILL, to_move: ix.skills.reduce((a, s) => s.fmt === 2 ? a + (s.size > SMALL_SKILL ? Array.from({ length: s.packs || 0 }, (_, k) => k).filter((k) => !(s.cv && s.cv[k])).length : 0) : a + s.files.reduce((b, f) => b + (f.of && f.size > SMALL ? f.cv ? f.cv.filter((v) => !v).length : f.of : 0), 0), 0) } : { on: false }, db_used: dbBytes(ix), key: ix.key_hash ? { on: true, hint: ix.key_hint, made_at: ix.key_at } : { on: false } }; }

  // bytes of one file (or one piece of it)
  async function pieceOf(s, f, n) {
    if (!f.of) { const row = await S().get(fkeyOld(s.id, f.path)); return row ? (row.enc === 'b64' ? Buffer.from(row.data, 'base64') : Buffer.from(row.data, 'utf8')) : null; }
    if (f.cv && f.cv[n]) { if (!cloud) return null; const b = await cloud.get(cloud.pid(s.id, f.path, n), f.cv[n]); if (b && f.cz && f.cz[n]) { try { return gunzip(b); } catch (_) { return null; } } return b; }
    return S().getBin(bkey(s.id, f.path, n));
  }
  // ---- packed skills (fmt 2) ----
  async function packOf(s, k, cache) {
    if (cache && cache.has(k)) return cache.get(k);
    let b;
    if (s.cv && s.cv[k]) { if (!cloud) return null; b = await cloud.get(cloud.pid(s.id, PACK, k), s.cv[k]); if (b && s.cz && s.cz[k]) { try { b = gunzip(b); } catch (_) { b = null; } } }
    else b = await S().getBin(bkey(s.id, PACK, k));
    if (cache && b) { cache.set(k, b); if (cache.size > 6) cache.delete(cache.keys().next().value); }
    return b;
  }
  async function streamRead(s, off, len, cache) {
    if (len <= 0) return Buffer.alloc(0); const out = [];
    for (let k = Math.floor(off / LIM.piece); k * LIM.piece < off + len; k++) { const b = await packOf(s, k, cache); if (!b) return null; out.push(b.subarray(Math.max(0, off - k * LIM.piece), Math.min(b.length, off + len - k * LIM.piece))); }
    return Buffer.concat(out);
  }
  async function fileList(s) { if (s.fmt !== 2) return s.files; const out = []; for (const [, v] of await S().getPrefix('sf:' + s.id + ':')) if (Array.isArray(v)) for (const f of v) out.push(f); return out; }
  async function findFile(s, p) {
    if (s.fmt !== 2) return s.files.find((x) => x.path === p) || null;
    const h = s.heads || []; let lo = 0; let hi = h.length - 1; let at = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (h[m] <= p) { at = m; lo = m + 1; } else hi = m - 1; }
    if (at < 0) return null; const rows = await S().get('sf:' + s.id + ':' + pad(at)); return (Array.isArray(rows) && rows.find((x) => x.path === p)) || null;
  }
  async function bytesOf(s, f, cache) { if (s.fmt === 2) return streamRead(s, f.off, f.size, cache); return bytesOld(s, f); }
  async function bytesOld(s, f) { const out = []; for (let n = 0; n < (f.of || 1); n++) { const b = await pieceOf(s, f, n); if (!b) return null; out.push(b); } return Buffer.concat(out); }
  async function dropSkillData(id, keepCloud) { await S().delPrefix('sf:' + id + ':'); await S().delPrefix('m:' + id + ':'); await S().delBins('b:' + id + ':'); await S().delPrefix('f:' + id + ':'); await S().delPrefix('c:' + id + ':'); if (!keepCloud) await cloudDrop(id); }

  // half-finished uploads left for 3 days are cleared now and then
  let lastSweep = 0;
  async function sweep() {
    if (Date.now() - lastSweep < 3600e3) return; lastSweep = Date.now();
    for (const [k, u] of await S().getPrefix('u:')) if (!u || Date.now() - Date.parse(u.touched_at || u.started_at || 0) > 3 * 86400e3) { await dropSkillData(k.slice(2)); await S().del(k); }
  }

  // ---------- admin ----------
  app.get('/api/skills', admin(async (req, res) => { sweep().catch(() => {}); res.json(summary(await index())); }));

  app.post('/api/skills/upload', admin(async (req, res) => {
    const b = req.body || {}; const name = str(b.name, 120); if (!name) return bad(res, 'Give the skill a name.');
    const total = Math.max(0, Number(b.total) || 0); const ix = await index();
    const replace = b.replace_id ? ix.skills.find((s) => s.id === String(b.replace_id)) : null;
    const room = lim().total - used(ix) + (replace ? replace.size : 0);
    if (total > lim().skill) return bad(res, 'This skill is ' + Math.round(total / MB) + ' MB. One skill can be up to ' + lim().skill / MB + ' MB. Split it into two folders.');
    if (total > room) return bad(res, 'Not enough room: this skill is ' + Math.round(total / MB) + ' MB and ' + Math.max(0, Math.round(room / MB)) + ' MB is free (' + lim().total / MB + ' MB in all). Delete a skill you no longer need first.');
    const id = rid(); await S().put('u:' + id, { name, total, started_at: now(), touched_at: now() });
    res.json({ ok: true, upload_id: id, cloud: cloud && !(ix.cloud_check && ix.cloud_check.ok === false) ? { url: cloud.uploadUrl, api_key: cloud.key } : null, small: SMALL, small_skill: SMALL_SKILL, db_room: Math.max(0, DB_ROOM - dbBytes(ix)) });
  }));

  async function cloudRows(id) { const m = new Map(); for (const [k, v] of await S().getPrefix('c:' + id + ':')) if (v) m.set(k.slice(id.length + 3), v); return m; }

  // Cloudinary: the page sends big pieces straight there. We sign each piece's name, then the page tells us it arrived.
  app.post('/api/skills/upload/:id/sign', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    if (!cloud) return bad(res, 'Cloudinary is not connected.', 409);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const list = Array.isArray((req.body || {}).pieces) ? req.body.pieces.slice(0, 200) : []; const ts = Math.floor(Date.now() / 1000);
    const items = list.map((pc) => { const p = cleanPath(pc && pc.path); const n = Number(pc && pc.n); if (!p || junk(p) || !Number.isInteger(n) || n < 0 || n > 100000) return null; const pid = cloud.pid(id, p, n); return { path: p, n, public_id: pid, signature: cloud.signUpload(pid, ts) }; });
    res.json({ ok: true, url: cloud.uploadUrl, api_key: cloud.key, timestamp: ts, type: 'authenticated', items });
  }));
  app.post('/api/skills/upload/:id/got', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    if (!cloud) return bad(res, 'Cloudinary is not connected.', 409);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const list = Array.isArray((req.body || {}).pieces) ? req.body.pieces.slice(0, 200) : []; let saved = 0; const refused = [];
    for (const pc of list) {
      const p = cleanPath(pc && pc.path); const n = Number(pc && pc.n); const v = Number(pc && pc.version); const z = !!(pc && pc.z); const sz = z ? Number(pc.raw) : Number(pc && pc.bytes);
      if (!p || !Number.isInteger(n) || n < 0 || !(v > 0) || !(sz >= 0) || sz > LIM.piece || (z && !(Number(pc.bytes) <= LIM.piece))) { refused.push({ path: p, n }); continue; }
      const pid = cloud.pid(id, p, n);
      if (pc.public_id !== pid || !cloud.verify(pid, pc.version, pc.signature)) { refused.push({ path: p, n }); continue; }
      await S().put(ckey(id, p, n), z ? { v, s: sz, z: 1 } : { v, s: sz }); saved++;
    }
    if (Date.now() - Date.parse(u.touched_at || 0) > 60e3) { u.touched_at = now(); await S().put('u:' + id, u); }
    res.json({ ok: true, saved, refused });
  }));

  // is Cloudinary taking and giving back private files? (tiny test file, removed right after)
  let lastCheck = 0;
  async function cloudCheck() {
    if (!cloud) return { ok: false, error: 'Cloudinary is not connected.' };
    const t0 = Date.now(); const pid = 'fd-skills/check/' + rid(); const data = Buffer.from('First Digitals skills check ' + now());
    let out;
    try {
      const j = await cloud.put(pid, data); const back = await cloud.get(pid, j.version);
      out = back && back.equals(data) ? { ok: true } : { ok: false, error: 'Saved, but could not read it back with a signed link.' };
    } catch (e) { out = { ok: false, error: String(e.message || e).slice(0, 300) }; }
    try { await cloud.delPrefix('fd-skills/check/'); } catch (e) { if (out.ok) out.note = 'Could not delete the test file: ' + String(e.message || e).slice(0, 200); }
    out.at = now(); out.ms = Date.now() - t0;
    const ix = await index(); ix.cloud_check = out; await S().put('index', ix); lastCheck = Date.now();
    return out;
  }
  app.post('/api/skills/cloud-check', admin(async (req, res) => res.json(await cloudCheck())));

  // skills saved in the database before Cloudinary: move their big files over, a few pieces at a time
  app.post('/api/skills/move', admin(async (req, res) => {
    if (!cloud) return res.json({ ok: true, moved: 0, left: 0 });
    let ix = await index(); const t0 = Date.now(); let moved = 0; let bytes = 0;
    const todo = () => { const out = []; for (const s of ix.skills) { if (s.fmt === 2) { if (s.size > SMALL_SKILL) for (let k = 0; k < s.packs; k++) if (!(s.cv && s.cv[k])) out.push([s.id, PACK, k]); continue; } for (const f of s.files) if (f.of && f.size > SMALL) for (let n = 0; n < f.of; n++) if (!(f.cv && f.cv[n])) out.push([s.id, f.path, n]); } return out; };
    for (const [sid, p, n] of todo()) {
      if (Date.now() - t0 > 8000 || bytes > 12 * MB) break;
      const buf = await S().getBin(bkey(sid, p, n)); if (!buf) continue;
      const j = await cloud.put(cloud.pid(sid, p, n), buf);
      ix = await index(); const s = ix.skills.find((x) => x.id === sid);
      if (s && s.fmt === 2) { s.cv = s.cv && s.cv.length === s.packs ? s.cv : new Array(s.packs).fill(0); s.cv[n] = Number(j.version); await S().put('index', ix); await S().delBin(bkey(sid, p, n)); moved++; bytes += buf.length; continue; }
      const f = s && s.files.find((x) => x.path === p);
      if (!f) { await cloudDrop(sid); continue; }
      f.cv = f.cv && f.cv.length === f.of ? f.cv : new Array(f.of).fill(0); f.cv[n] = Number(j.version);
      await S().put('index', ix); await S().delBin(bkey(sid, p, n)); moved++; bytes += buf.length;
    }
    const left = todo(); res.json({ ok: true, moved, left: left.length, db_used: dbBytes(ix) });
  }));

  // which pieces of these files are already saved (to carry on a stopped upload)
  app.post('/api/skills/upload/:id/check', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended.', 404);
    const have = await S().binKeys('b:' + id + ':'); const cmap = await cloudRows(id); const files = Array.isArray((req.body || {}).files) ? req.body.files : [];
    const missing = []; let saved = 0;
    files.forEach((f, i) => { const p = cleanPath(f && f.path); if (!p) return; const of = Math.max(1, Math.min(100000, Number(f.of) || 1)); for (let n = 0; n < of; n++) { const k = phash(p) + ':' + n; const sz = have.has('b:' + id + ':' + k) ? have.get('b:' + id + ':' + k) : cmap.has(k) ? cmap.get(k).s : null; if (sz == null) missing.push([i, n]); else saved += sz; } });
    u.touched_at = now(); await S().put('u:' + id, u);
    res.json({ ok: true, missing, saved });
  }));

  app.post('/api/skills/upload/:id/part', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    let body; try { body = await readBody(req, LIM.send); } catch (e) { return bad(res, e.message, e.code || 400); }
    if (body.length < 4) return bad(res, 'That part is empty.');
    const hl = body.readUInt32LE(0); if (hl < 2 || hl > 512 * 1024 || 4 + hl > body.length) return bad(res, 'That part looks broken.');
    let head; try { head = JSON.parse(body.subarray(4, 4 + hl).toString('utf8')); } catch (_) { return bad(res, 'That part looks broken.'); }
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const pcs = Array.isArray(head && head.pieces) ? head.pieces : []; let off = 4 + hl; const rows = []; const skipped = [];
    for (const pc of pcs) {
      const len = Number(pc && pc.len); const n = Number(pc && pc.n); const p = cleanPath(pc && pc.path);
      if (!(len >= 0) || len > LIM.piece || !Number.isInteger(n) || n < 0 || n > 100000 || off + len > body.length) return bad(res, 'That part looks broken.');
      const bytes = body.subarray(off, off + len); off += len;
      if (!p || junk(p)) { skipped.push({ path: String((pc && pc.path) || '').slice(0, 200), why: 'not allowed' }); continue; }
      let plain = Buffer.from(bytes);
      if (pc.z) { try { plain = gunzip(plain, Number(pc.raw)); } catch (_) { return bad(res, 'That part looks broken.'); } }
      rows.push([bkey(id, p, n), plain]);
    }
    if (off !== body.length) return bad(res, 'That part looks broken.');
    await S().putBins(rows);
    if (Date.now() - Date.parse(u.touched_at || 0) > 60e3) { u.touched_at = now(); await S().put('u:' + id, u); }
    res.json({ ok: true, saved: rows.length, skipped });
  }));

  app.post('/api/skills/upload/:id/files', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    const b = req.body || {}; const i = Number(b.i); const list = Array.isArray(b.files) ? b.files : null;
    if (!Number.isInteger(i) || i < 0 || i > 1000 || !list || list.length > CHUNK) return bad(res, 'That file list looks broken.');
    await S().put('m:' + id + ':' + pad(i), list.map((f) => ({ path: String((f && f.path) || '').slice(0, 400), size: Math.max(0, Number(f && f.size) || 0), text: !!(f && f.text) })));
    res.json({ ok: true, i });
  }));

  async function finishPacked(req, res, id, u, b) {
    const total = Number(b.total); const K = Math.max(1, Math.ceil(total / LIM.piece));
    if (!(total >= 0) || Number(b.packs) !== K) return bad(res, 'That upload looks broken. Drop the folder again.');
    const have = await S().binKeys('b:' + id + ':' + phash(PACK) + ':'); const cmap = await cloudRows(id);
    const cv = new Array(K).fill(0); const cz = new Array(K).fill(0); const missing = [];
    for (let k = 0; k < K; k++) {
      const want = k === K - 1 ? total - k * LIM.piece : LIM.piece; const kk = phash(PACK) + ':' + k; let x = have.get('b:' + id + ':' + kk);
      if (x == null && cmap.has(kk)) { const c = cmap.get(kk); x = c.s; cv[k] = c.v; if (c.z) cz[k] = 1; }
      if (x == null || x !== want) missing.push(k);
    }
    if (missing.length) return res.status(409).json({ error: 'Some parts did not arrive yet. Carrying on…', missing: missing.slice(0, 50).map((k) => PACK + '#' + k), missing_count: missing.length });
    const rows = await S().getPrefix('m:' + id + ':');
    if (rows.length !== Number(b.chunks)) return res.status(409).json({ error: 'The file list did not all arrive. Carrying on…', missing: ['file list'], missing_count: 1, list_missing: true });
    let off = 0; const files = []; const seen = new Set(); const skipped = [];
    for (const [, list] of rows) for (const f of list) {
      const sz = f.size; const o = off; off += sz; const p = cleanPath(f.path);
      if (!p || junk(p)) { skipped.push({ path: String(f.path).slice(0, 200), why: 'not allowed' }); continue; }
      if (seen.has(p)) continue;
      if (sz > lim().file) { skipped.push({ path: p, why: 'bigger than ' + lim().file / MB + ' MB' }); continue; }
      seen.add(p); files.push({ path: p, size: sz, off: o, text: f.text });
    }
    if (off !== total) return bad(res, 'The file list does not match what was sent. Drop the folder again.');
    if (!files.length) { await dropSkillData(id); await S().del('u:' + id); return bad(res, 'Nothing in that folder could be kept.'); }
    if (files.length > lim().files) return bad(res, 'That skill has more than ' + lim().files + ' files. Split it into two folders.');
    if (total > lim().skill) return bad(res, 'That skill is bigger than ' + lim().skill / MB + ' MB.');
    const ix = await index(); const replace = b.replace_id ? ix.skills.find((x) => x.id === String(b.replace_id)) : null;
    if (total > lim().total - used(ix) + (replace ? replace.size : 0)) return bad(res, 'Your skills space is full (' + lim().total / MB + ' MB). Delete a skill you no longer need first.');
    const dbMine = cv.reduce((a, v, k) => a + (v ? 0 : (k === K - 1 ? total - k * LIM.piece : LIM.piece)), 0);
    if (cloud && dbMine > 0 && dbBytes(ix) - (replace ? dbBytes({ skills: [replace] }) : 0) + dbMine > LIM.total) return bad(res, 'Cloudinary did not take these files and the database space (' + LIM.total / MB + ' MB) is full.');
    files.sort(byPath);
    const heads = []; await S().delPrefix('sf:' + id + ':');
    for (let i = 0; i * CHUNK < files.length; i++) { const part = files.slice(i * CHUNK, (i + 1) * CHUNK); heads.push(part[0].path); await S().put('sf:' + id + ':' + pad(i), part); }
    const main = files.find((f) => /^SKILL\.md$/i.test(f.path)) || files.find((f) => /^[^/]+\/SKILL\.md$/i.test(f.path)) || files.find((f) => /^README\.md$/i.test(f.path)) || files.find((f) => /^[^/]*\.md$/i.test(f.path));
    const skill = { id, name: str(b.name, 120) || u.name, description: str(b.description, 600), on: replace ? replace.on !== false : true, note: replace ? replace.note || '' : '', source: b.source === 'zip' ? 'zip' : 'folder', fmt: 2, main: main ? main.path : '', files: [], file_count: files.length, size: total, packs: K, heads, created_at: replace ? replace.created_at : now(), updated_at: now(), upload: upStats(b.stats, u, total) };
    if (cv.some(Boolean)) skill.cv = cv; if (cz.some(Boolean)) skill.cz = cz;
    if (main && main.size < 2 * MB && (!skill.description || !b.name)) { const buf = await streamRead(skill, main.off, main.size); if (buf) { const t = buf.toString('utf8'); const fm = frontMatter(t); if (!b.name && fm.name) skill.name = str(fm.name, 120); if (!skill.description) skill.description = str(fm.description, 600) || firstPara(t); } }
    const ix2 = await index(); ix2.skills = ix2.skills.filter((x) => !replace || x.id !== replace.id); ix2.skills.unshift(skill);
    await S().put('index', ix2); await S().del('u:' + id); await S().delPrefix('c:' + id + ':'); await S().delPrefix('m:' + id + ':');
    if (replace) await dropSkillData(replace.id);
    res.json({ ok: true, skill: view(skill), replaced: !!replace, used: used(ix2), skipped });
  }

  app.post('/api/skills/upload/:id/finish', admin(async (req, res) => {
    const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404);
    const u = await S().get('u:' + id); if (!u) return bad(res, 'That upload has ended. Drop the folder again.', 404);
    if ((req.body || {}).fmt === 2) return finishPacked(req, res, id, u, req.body);
    const b = req.body || {}; const have = await S().binKeys('b:' + id + ':'); const cmap = await cloudRows(id);
    const seen = new Set(); const files = []; const missing = []; const skipped = []; let size = 0;
    for (const f of Array.isArray(b.files) ? b.files : []) {
      const p = cleanPath(f && f.path); const sz = Math.max(0, Number(f && f.size) || 0);
      if (!p || junk(p) || seen.has(p)) continue;
      if (sz > lim().file) { skipped.push({ path: p, why: 'bigger than ' + lim().file / MB + ' MB' }); continue; }
      const of = piecesOf(sz); let got = 0; let ok = true; let cv = null; let cz = null;
      for (let n = 0; n < of; n++) { const k = phash(p) + ':' + n; let x = have.get('b:' + id + ':' + k); if (x == null && cmap.has(k)) { const c = cmap.get(k); x = c.s; cv = cv || new Array(of).fill(0); cv[n] = c.v; if (c.z) { cz = cz || new Array(of).fill(0); cz[n] = 1; } } if (x == null) { ok = false; missing.push(p); break; } got += x; }
      if (!ok) continue;
      if (got !== sz) { missing.push(p); continue; }
      seen.add(p); const rec = { path: p, size: sz, of, text: !!(f && f.text) }; if (cv) rec.cv = cv; if (cz) rec.cz = cz; files.push(rec); size += sz;
    }
    if (missing.length) return res.status(409).json({ error: 'Some files did not arrive yet. Carrying on…', missing: missing.slice(0, 50), missing_count: missing.length });
    if (!files.length) { await dropSkillData(id); await S().del('u:' + id); return bad(res, 'Nothing in that folder could be kept.'); }
    if (files.length > LIM.files) return bad(res, 'That skill has more than ' + LIM.files + ' files.');
    if (size > lim().skill) return bad(res, 'That skill is bigger than ' + lim().skill / MB + ' MB.');
    const ix = await index(); const replace = b.replace_id ? ix.skills.find((s) => s.id === String(b.replace_id)) : null;
    if (size > lim().total - used(ix) + (replace ? replace.size : 0)) return bad(res, 'Your skills space is full (' + lim().total / MB + ' MB). Delete a skill you no longer need first.');
    files.sort((a, c) => a.path.localeCompare(c.path));
    { const mine = files.reduce((a, f) => a + (f.cv ? f.cv.reduce((x, v, n) => x + (v ? 0 : Math.min(LIM.piece, f.size - n * LIM.piece)), 0) : f.size), 0); if (cloud && mine > 0 && dbBytes(ix) - (replace ? dbBytes({ skills: [replace] }) : 0) + mine > LIM.total) return bad(res, 'Cloudinary did not take these files and the database space (' + LIM.total / MB + ' MB) is full.'); }
    let desc = str(b.description, 600); let name = str(b.name, 120) || u.name;
    const main = files.find((f) => /^SKILL\.md$/i.test(f.path)) || files.find((f) => /(^|\/)SKILL\.md$/i.test(f.path)) || files.find((f) => /(^|\/)README\.md$/i.test(f.path)) || files.find((f) => /\.md$/i.test(f.path));
    const skill = { id, name, description: desc, on: replace ? replace.on !== false : true, note: replace ? replace.note || '' : '', source: b.source === 'zip' ? 'zip' : 'folder', main: main ? main.path : '', files, size, upload: upStats(b.stats, u, size), created_at: replace ? replace.created_at : now(), updated_at: now() };
    if (main && main.size < 2 * MB && (!desc || !b.name)) { const buf = await bytesOf(skill, main); if (buf) { const t = buf.toString('utf8'); const fm = frontMatter(t); if (!b.name && fm.name) skill.name = str(fm.name, 120); if (!desc) skill.description = str(fm.description, 600) || firstPara(t); } }
    const ix2 = await index(); // read again right before writing
    ix2.skills = ix2.skills.filter((s) => !replace || s.id !== replace.id); ix2.skills.unshift(skill);
    await S().put('index', ix2); await S().del('u:' + id); await S().delPrefix('c:' + id + ':');
    if (replace) await dropSkillData(replace.id);
    res.json({ ok: true, skill: view(skill), replaced: !!replace, used: used(ix2), skipped });
  }));

  app.delete('/api/skills/upload/:id', admin(async (req, res) => { const id = String(req.params.id); if (!ID.test(id)) return bad(res, 'Unknown upload.', 404); await dropSkillData(id); await S().del('u:' + id); res.json({ ok: true }); }));

  // ---------- the AI's read-only key (before the /:id routes) ----------
  app.post('/api/skills/key', admin(async (req, res) => { const ix = await index(); const k = 'fds_' + crypto.randomBytes(24).toString('base64url'); ix.key_hash = hashK(k); ix.key_hint = k.slice(-4); ix.key_at = now(); await S().put('index', ix); res.json({ ok: true, key: k, hint: ix.key_hint }); }));
  app.delete('/api/skills/key', admin(async (req, res) => { const ix = await index(); delete ix.key_hash; delete ix.key_hint; delete ix.key_at; await S().put('index', ix); res.json({ ok: true }); }));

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
    ix.skills = ix.skills.filter((x) => x !== s); await S().put('index', ix); await dropSkillData(s.id);
    res.json({ ok: true, used: used(ix) });
  }));

  // ---------- reading files (admin cookie or the AI key). Big files come in pieces: ?part=0,1,2… ----------
  function safeHeaders(res) { res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, no-store'); }
  async function sendFile(req, res, s, download) {
    const p = String(req.query.path || ''); const f = await findFile(s, p); if (!f) return bad(res, 'No such file in this skill.', 404);
    const of = fview(f).parts; let buf;
    if (req.query.part !== undefined) { const n = Number(req.query.part); if (!Number.isInteger(n) || n < 0 || n >= of) return bad(res, 'No such part.', 404); buf = s.fmt === 2 ? await streamRead(s, f.off + n * LIM.piece, Math.min(LIM.piece, f.size - n * LIM.piece)) : await pieceOf(s, f, n); }
    else { if (f.size > LIM.send) return res.status(413).json({ error: 'This file is big, so it comes in ' + of + ' parts. Add &part=0 … &part=' + (of - 1) + '.', parts: of, size: f.size }); buf = await bytesOf(s, f); }
    if (!buf) return bad(res, 'That file is missing.', 404);
    safeHeaders(res); res.setHeader('X-Parts', String(of)); const e = ext(p);
    if (download) res.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(p).replace(/[^\w.-]/g, '_') + '"');
    res.type(IMG[e] || (fview(f).enc === 'utf8' ? 'text/plain; charset=utf-8' : 'application/octet-stream')).send(buf);
  }
  async function zipOf(skills) {
    const entries = [];
    for (const s of skills) { const dirn = skills.length > 1 ? s.name.replace(/[^\w .-]/g, '_').trim() || s.id : ''; const cache = new Map(); for (const f of await fileList(s)) { const b = await bytesOf(s, f, cache); if (b) entries.push({ path: (dirn ? dirn + '/' : '') + f.path, data: b }); } }
    return makeZip(entries);
  }
  const zipName = (n) => (String(n).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'skill') + '.zip';
  const tooBigZip = (res, list) => res.status(413).json({ error: 'Too big for one download (the host sends up to 4 MB at a time). Get the files one by one.', skills: list.map((s) => ({ id: s.id, name: s.name, size: s.size })) });

  const one = (ix, id) => ix.skills.find((x) => x.id === String(id));
  async function sendList(req, res, s, urlOf) {
    const all = await fileList(s); const page = Math.max(0, Number(req.query.page) || 0); const per = CHUNK;
    const files = all.slice(page * per, (page + 1) * per).map((f) => Object.assign(fview(f), f.off !== undefined ? { off: f.off } : {}, urlOf ? { url: urlOf(s, f) } : {}));
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ id: s.id, name: s.name, total_files: all.length, page, pages: Math.max(1, Math.ceil(all.length / per)), files, layout: s.fmt === 2 ? { packed: true, pack_size: LIM.piece, packs: s.packs, total: s.size, how: 'join packs 0..packs-1 in order; a file is bytes [off, off+size) of that stream' } : { packed: false } });
  }
  async function sendPack(req, res, s) {
    if (s.fmt !== 2) return bad(res, 'This skill is not packed. Read its files one by one.', 404);
    const k = Number(req.params.k); if (!Number.isInteger(k) || k < 0 || k >= s.packs) return bad(res, 'No such pack.', 404);
    const b = await packOf(s, k); if (!b) return bad(res, 'That pack is missing.', 404);
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Packs', String(s.packs)); res.type('application/octet-stream').send(b);
  }
  app.get('/api/skills/:id([a-f0-9]{18})/files', admin(async (req, res) => { const s = one(await index(), req.params.id); if (!s) return bad(res, 'That skill is gone.', 404); return sendList(req, res, s); }));
  app.get('/api/skills/:id([a-f0-9]{18})/pack/:k', admin(async (req, res) => { const s = one(await index(), req.params.id); if (!s) return bad(res, 'That skill is gone.', 404); return sendPack(req, res, s); }));
  app.get('/api/skills/:id([a-f0-9]{18})/file', admin(async (req, res) => { const s = one(await index(), req.params.id); if (!s) return bad(res, 'That skill is gone.', 404); return sendFile(req, res, s, req.query.download === '1'); }));
  app.get('/api/skills/:id([a-f0-9]{18})/zip', admin(async (req, res) => { const s = one(await index(), req.params.id); if (!s) return bad(res, 'That skill is gone.', 404); if (s.size > LIM.send) return tooBigZip(res, [s]); const z = await zipOf([s]); res.setHeader('Content-Disposition', 'attachment; filename="' + zipName(s.name) + '"'); res.setHeader('Cache-Control', 'private, no-store'); res.type('application/zip').send(z); }));

  const fails = new Map();
  const aiGate = (fn) => wrap(async (req, res) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const f = fails.get(ip); if (f && f.n >= 20 && Date.now() - f.at < 600e3) return bad(res, 'Too many wrong keys. Try again in 10 minutes.', 429);
    const h = String(req.headers.authorization || ''); const m = /^Bearer\s+(fds_[\w-]+)$/.exec(h); const k = m ? m[1] : String(req.headers['x-skills-key'] || req.query.key || '');
    const ix = await index();
    const ok = k && ix.key_hash && crypto.timingSafeEqual(Buffer.from(hashK(k)), Buffer.from(ix.key_hash));
    if (!ok) { const g = f && Date.now() - f.at < 600e3 ? f : { n: 0, at: Date.now() }; g.n++; fails.set(ip, g); return bad(res, 'That skills key is not right, or it was turned off.', 401); }
    fails.delete(ip); return fn(req, res, ix);
  });
  const onOnly = (ix) => ix.skills.filter((s) => s.on !== false);
  const fileUrl = (s, f) => '/api/skills/ai/' + s.id + '/file?path=' + encodeURIComponent(f.path);
  app.post('/api/skills/ai/cloud-check', aiGate(async (req, res) => { if (Date.now() - lastCheck < 300e3) { const ix = await index(); return res.json(Object.assign({ again_in_s: Math.ceil((300e3 - (Date.now() - lastCheck)) / 1000) }, ix.cloud_check || {})); } res.json(await cloudCheck()); }));
  app.get('/api/skills/ai/:id([a-f0-9]{18})/files', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); return sendList(req, res, s, fileUrl); }));
  app.get('/api/skills/ai/:id([a-f0-9]{18})/pack/:k', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); return sendPack(req, res, s); }));
  app.get('/api/skills/ai', aiGate(async (req, res, ix) => res.json({ storage: { bytes: cloud ? 'cloudinary (files under 1 MB in the database)' : S().kind, check: ix.cloud_check || null }, skills: await Promise.all(onOnly(ix).map(async (s) => { const big = s.fmt === 2 && s.file_count > 3000; const list = big ? [] : await fileList(s); return Object.assign(view(s), { files: big ? undefined : list.map((f) => Object.assign(fview(f), { url: fileUrl(s, f) })), files_url: '/api/skills/ai/' + s.id + '/files?page=0', packs_url: s.fmt === 2 ? '/api/skills/ai/' + s.id + '/pack/<k>' : undefined }); })), how: { many_files: 'packed skills: GET files_url (pages of 2000, each file has off + size) and every pack 0..packs-1; join the packs in order and cut each file out', bundle: '/api/skills/ai/bundle (text files inline, as JSON)', zip: '/api/skills/ai/zip (all skills that are on, up to 4 MB)', file: '<url> for a file; big files: <url>&part=0 … part=parts-1, joined in order' } })));
  app.get('/api/skills/ai/bundle', aiGate(async (req, res, ix) => {
    const out = []; let total = 0;
    for (const s of onOnly(ix)) {
      const files = [];
      const cache = new Map(); const list = await fileList(s); if (list.length > 3000) { out.push({ id: s.id, name: s.name, description: s.description, note: s.note || '', file_count: list.length, files_url: '/api/skills/ai/' + s.id + '/files?page=0', note_big: 'too many files to inline: use files_url + packs' }); continue; }
      for (const f of list) { const v = fview(f); let text; if (v.enc === 'utf8' && f.size <= LIM.piece && total + f.size < 3.5 * MB) { const b = await bytesOf(s, f, cache); if (b) { text = b.toString('utf8'); total += f.size; } } files.push({ path: f.path, size: f.size, parts: v.parts, text, url: text === undefined ? fileUrl(s, f) : undefined }); }
      out.push({ id: s.id, name: s.name, description: s.description, note: s.note || '', files });
    }
    res.setHeader('Cache-Control', 'private, no-store'); res.json({ skills: out });
  }));
  app.get('/api/skills/ai/zip', aiGate(async (req, res, ix) => { const list = onOnly(ix); if (list.reduce((a, s) => a + s.size, 0) > LIM.send) return tooBigZip(res, list); const z = await zipOf(list); res.setHeader('Content-Disposition', 'attachment; filename="design-skills.zip"'); res.setHeader('Cache-Control', 'private, no-store'); res.type('application/zip').send(z); }));
  app.get('/api/skills/ai/:id([a-f0-9]{18})/zip', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); if (s.size > LIM.send) return tooBigZip(res, [s]); const z = await zipOf([s]); res.setHeader('Content-Disposition', 'attachment; filename="' + zipName(s.name) + '"'); res.type('application/zip').send(z); }));
  app.get('/api/skills/ai/:id([a-f0-9]{18})/file', aiGate(async (req, res, ix) => { const s = onOnly(ix).find((x) => x.id === String(req.params.id)); if (!s) return bad(res, 'No such skill (or it is turned off).', 404); return sendFile(req, res, s, false); }));
};
module.exports.createStorage = createStorage;
module.exports.makeCloud = makeCloud;
module.exports._t = { cleanPath, junk, frontMatter, firstPara, makeZip, crc32, LIM, LIM_CLOUD, SMALL, DB_ROOM, piecesOf };
