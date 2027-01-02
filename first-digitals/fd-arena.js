'use strict';
// Task 69: the Arena, rebuilt around agents the owner adds and a meeting room.
// Nothing is preset: the owner creates every agent, writes its task and chooses how it thinks:
//   - "outside": any AI (ChatGPT, Claude, OpenClaw, n8n, a script, another Arena) connects with the agent's own key (fda_...)
//   - "inside":  the Arena runs the agent on the owner's saved OpenAI / Claude / Gemini / Groq key, with the owner's task as its brief
// Every agent gets its own key. In a meeting the owner says what they need (typed or a voice note) and every agent in the meeting
// answers from its own task; "@Name" speaks to one agent only. Agents can @mention each other, so inside and outside agents talk
// to each other too (capped, so two agents can never loop forever).
// The lead tools stay, as TOOLS the agents use through their key (no fixed pipeline): the record pool (CSV upload or Leads System
// lists, duplicates merged), the owner's ICP (never guessed), a free ICP check, website checks, web search, and the review queue
// where agents put leads for the owner to approve, export or send to the Leads System.
// One tool list drives the REST API, the MCP server (/api/arena/mcp), the OpenAPI schema (/api/arena/openapi.json, for custom GPTs)
// and the JSON actions inside agents use, so every kind of agent has the same powers.
// Records live in their own tables (or files on the data disk), never in the main store.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const B = require('./arena-brain.js');

const LIM = { longRounds: 3000, longHours: 24, longCalls: 5000, records: 250000, rowsPerChunk: 5000, arenas: 12, agents: 60, meetings: 20, voice: 2.8 * 1024 * 1024, logKeep: 6000, msg: 8000, task: 6000, depth: 3, repliesPerAsk: 30, loops: 3, actions: 4, leadsPerCall: 200, taskRounds: 8, tasks: 400, files: 300, fileRows: 50000, fileBytes: 4 * 1024 * 1024 };
const PROVIDERS = {
  openai: { name: 'OpenAI', model: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4.1'] },
  anthropic: { name: 'Claude', model: 'claude-haiku-4-5', models: ['claude-haiku-4-5', 'claude-sonnet-4-5', 'claude-opus-4-1'] },
  gemini: { name: 'Gemini', model: 'gemini-3.5-flash-lite', models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash'] },
  groq: { name: 'Groq', model: 'openai/gpt-oss-120b', models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'] },
};
// T71: models the providers shut down or moved off the free plans -> today's equivalent
const RETIRED = { 'llama-3.3-70b-versatile': 'openai/gpt-oss-120b', 'llama-3.1-8b-instant': 'openai/gpt-oss-20b', 'qwen/qwen3.6-27b': 'qwen/qwen3.8-27b', 'gemini-2.5-flash': 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite', 'gemini-2.5-pro': 'gemini-3.8-flash' };
const now = () => new Date().toISOString();
const rid = (p, n) => p + crypto.randomBytes(n || 5).toString('hex');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
const txt = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, n || 4000); // keeps line breaks
const int = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const safeEq = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const ID = { a: /^a[a-f0-9]{10}$/, g: /^g[a-f0-9]{10}$/, m: /^m[a-f0-9]{10}$/, rk: /^[a-f0-9]{20}$/, rep: /^r[a-f0-9]{10}$/, t: /^t[a-f0-9]{10}$/, f: /^f[a-f0-9]{10}$/ };

// ---------------- storage ----------------
function cleanDbUrl(v) { return String(v || '').trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim(); }
function createStorage(o) {
  o = o || {};
  const url = o.url !== undefined ? o.url : cleanDbUrl(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
  return url ? dbStorage(url) : fileStorage(o.dir || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'arena') : process.env.VERCEL ? '/tmp/fd-arena' : path.join(__dirname, 'data', 'arena')));
}

function dbStorage(url) {
  const { Pool } = require('pg'); const cfg = require('./store-db.js').connConfig(url); cfg.max = 3;
  const pool = new Pool(cfg); pool.on('error', () => {});
  let ready = null;
  const setup = () => ready || (ready = (async () => {
    await pool.query('CREATE SCHEMA IF NOT EXISTS fd_app');
    await pool.query('CREATE TABLE IF NOT EXISTS fd_app.arena_kv (k text PRIMARY KEY, v text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
    await pool.query('CREATE TABLE IF NOT EXISTS fd_app.arena_rec (cid text NOT NULL, rk text NOT NULL, st text NOT NULL, sc int, d jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (cid, rk))');
    await pool.query('CREATE INDEX IF NOT EXISTS arena_rec_st ON fd_app.arena_rec (cid, st, sc DESC NULLS LAST)');
    await pool.query('CREATE TABLE IF NOT EXISTS fd_app.arena_key (cid text NOT NULL, key text NOT NULL, rk text NOT NULL, PRIMARY KEY (cid, key))');
    await pool.query('CREATE TABLE IF NOT EXISTS fd_app.arena_log (id bigserial PRIMARY KEY, aid text NOT NULL, cid text, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL, frm text, txt text, data jsonb)');
    await pool.query('CREATE INDEX IF NOT EXISTS arena_log_aid ON fd_app.arena_log (aid, id)');
    await pool.query('CREATE TABLE IF NOT EXISTS fd_app.arena_bin (k text PRIMARY KEY, b bytea NOT NULL, at timestamptz NOT NULL DEFAULT now())');
    for (const t of ['arena_kv', 'arena_rec', 'arena_key', 'arena_log', 'arena_bin']) {
      await pool.query(`ALTER TABLE fd_app.${t} ENABLE ROW LEVEL SECURITY`);
      await pool.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON fd_app.${t} FROM anon, authenticated; END IF; END $$`);
    }
  })().catch((e) => { ready = null; throw e; }));
  const q = async (sql, args) => { await setup(); return pool.query(sql, args); };
  const like = (p) => p.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
  const row = (x) => ({ rk: x.rk, st: x.st, sc: x.sc, d: x.d });
  return {
    kind: 'database',
    async get(k) { const r = await q('SELECT v FROM fd_app.arena_kv WHERE k = $1', [k]); return r.rows[0] ? JSON.parse(r.rows[0].v) : null; },
    async put(k, v) { await q('INSERT INTO fd_app.arena_kv (k, v, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now()', [k, JSON.stringify(v)]); },
    async del(k) { await q('DELETE FROM fd_app.arena_kv WHERE k = $1', [k]); },
    async list(p) { const r = await q("SELECT k, v FROM fd_app.arena_kv WHERE k LIKE $1 ESCAPE '\\' ORDER BY k", [like(p)]); return r.rows.map((x) => [x.k, JSON.parse(x.v)]); },
    async lease(k, ms) {
      const t = Date.now();
      const r = await q("INSERT INTO fd_app.arena_kv (k, v, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now() WHERE (fd_app.arena_kv.v)::bigint < $3 RETURNING k", [k, String(t + ms), t]);
      return r.rowCount > 0;
    },
    async release(k) { await q('DELETE FROM fd_app.arena_kv WHERE k = $1', [k]); },
    async keysLookup(cid, keys) { if (!keys.length) return new Map(); const r = await q('SELECT key, rk FROM fd_app.arena_key WHERE cid = $1 AND key = ANY($2::text[])', [cid, keys]); return new Map(r.rows.map((x) => [x.key, x.rk])); },
    async putKeys(cid, pairs) { if (!pairs.length) return; await q('INSERT INTO fd_app.arena_key (cid, key, rk) SELECT $1, x.k, x.r FROM unnest($2::text[], $3::text[]) AS x(k, r) ON CONFLICT (cid, key) DO NOTHING', [cid, pairs.map((p) => p[0]), pairs.map((p) => p[1])]); },
    async getRecs(cid, rks) { if (!rks.length) return []; const r = await q('SELECT rk, st, sc, d FROM fd_app.arena_rec WHERE cid = $1 AND rk = ANY($2::text[])', [cid, rks]); return r.rows.map(row); },
    async putRecs(cid, list) {
      for (let i = 0; i < list.length; i += 2000) {
        const part = list.slice(i, i + 2000);
        await q('INSERT INTO fd_app.arena_rec (cid, rk, st, sc, d, at) SELECT $1, x.rk, x.st, x.sc, x.d::jsonb, now() FROM unnest($2::text[], $3::text[], $4::int[], $5::text[]) AS x(rk, st, sc, d) ON CONFLICT (cid, rk) DO UPDATE SET st = EXCLUDED.st, sc = EXCLUDED.sc, d = EXCLUDED.d, at = now()',
          [cid, part.map((x) => x.rk), part.map((x) => x.st), part.map((x) => (x.sc == null ? null : Math.round(x.sc))), part.map((x) => JSON.stringify(x.d).replace(/\\u0000/g, ''))]);
      }
    },
    async counts(cid) { const r = await q('SELECT st, count(*)::int AS n FROM fd_app.arena_rec WHERE cid = $1 GROUP BY st', [cid]); const o = {}; for (const x of r.rows) o[x.st] = x.n; return o; },
    async pick(cid, st, limit, byScore) { const r = await q(`SELECT rk, st, sc, d FROM fd_app.arena_rec WHERE cid = $1 AND st = $2 ORDER BY ${byScore ? 'sc DESC NULLS LAST, rk' : 'rk'} LIMIT $3`, [cid, st, limit]); return r.rows.map(row); },
    async moveTop(cid, from, to, n) { if (n <= 0) return 0; const r = await q('UPDATE fd_app.arena_rec SET st = $3, at = now() WHERE cid = $1 AND rk IN (SELECT rk FROM fd_app.arena_rec WHERE cid = $1 AND st = $2 ORDER BY sc DESC NULLS LAST, rk LIMIT $4)', [cid, from, to, n]); return r.rowCount; },
    async moveAll(cid, from, to) { const r = await q('UPDATE fd_app.arena_rec SET st = $3, at = now() WHERE cid = $1 AND st = $2', [cid, from, to]); return r.rowCount; },
    async setSt(cid, rks, st, extra) { if (!rks.length) return 0; const r = await q("UPDATE fd_app.arena_rec SET st = $3, d = d || $4::jsonb, at = now() WHERE cid = $1 AND rk = ANY($2::text[])", [cid, rks, st, JSON.stringify(extra || {})]); return r.rowCount; },
    async resetAll(cid, keep) { const r = await q("UPDATE fd_app.arena_rec SET st = 'raw', sc = NULL, d = jsonb_strip_nulls(jsonb_build_object('r', d->'r', 'files', d->'files')), at = now() WHERE cid = $1 AND NOT (st = ANY($2::text[]))", [cid, keep]); return r.rowCount; },
    async find(cid, f) {
      const args = [cid, f.st]; let where = 'cid = $1 AND st = ANY($2::text[])';
      if (f.tier) { args.push(f.tier); where += ` AND d->'dec'->>'tier' = $${args.length}`; }
      if (f.q) { args.push('%' + f.q.replace(/[\\%_]/g, (m) => '\\' + m) + '%'); const n = args.length; where += ` AND (d->'r'->>'name' ILIKE $${n} OR d->'r'->>'company' ILIKE $${n} OR d->'r'->>'title' ILIKE $${n} OR d->'r'->>'domain' ILIKE $${n})`; }
      const total = (await q(`SELECT count(*)::int AS n FROM fd_app.arena_rec WHERE ${where}`, args)).rows[0].n;
      args.push(f.limit, f.offset);
      const r = await q(`SELECT rk, st, sc, d FROM fd_app.arena_rec WHERE ${where} ORDER BY sc DESC NULLS LAST, rk LIMIT $${args.length - 1} OFFSET $${args.length}`, args);
      return { total, rows: r.rows.map(row) };
    },
    async clear(cid) { await q('DELETE FROM fd_app.arena_rec WHERE cid = $1', [cid]); await q('DELETE FROM fd_app.arena_key WHERE cid = $1', [cid]); },
    async delSt(cid, st) { const r = await q('DELETE FROM fd_app.arena_rec WHERE cid = $1 AND st = $2', [cid, st]); return r.rowCount; },
    async tidy() { await q('VACUUM (ANALYZE) fd_app.arena_rec').catch(() => {}); await q('VACUUM fd_app.arena_key').catch(() => {}); },
    async copy(from, to) {
      await q("INSERT INTO fd_app.arena_rec (cid, rk, st, sc, d, at) SELECT $2, rk, 'raw', NULL, jsonb_strip_nulls(jsonb_build_object('r', d->'r', 'files', d->'files')), now() FROM fd_app.arena_rec WHERE cid = $1 ON CONFLICT DO NOTHING", [from, to]);
      await q('INSERT INTO fd_app.arena_key (cid, key, rk) SELECT $2, key, rk FROM fd_app.arena_key WHERE cid = $1 ON CONFLICT DO NOTHING', [from, to]);
    },
    async move(from, to) { // Task 69: keep every state (used once, to fold Task 68 Communities into one pool per Arena)
      await q('INSERT INTO fd_app.arena_rec (cid, rk, st, sc, d, at) SELECT $2, rk, st, sc, d, at FROM fd_app.arena_rec WHERE cid = $1 ON CONFLICT DO NOTHING', [from, to]);
      await q('INSERT INTO fd_app.arena_key (cid, key, rk) SELECT $2, key, rk FROM fd_app.arena_key WHERE cid = $1 ON CONFLICT DO NOTHING', [from, to]);
      await q('DELETE FROM fd_app.arena_rec WHERE cid = $1', [from]); await q('DELETE FROM fd_app.arena_key WHERE cid = $1', [from]);
    },
    async log(aid, cid, list) {
      if (!list.length) return;
      await q('INSERT INTO fd_app.arena_log (aid, cid, kind, frm, txt, data) SELECT $1, $2, x.k, x.f, x.t, x.d::jsonb FROM unnest($3::text[], $4::text[], $5::text[], $6::text[]) AS x(k, f, t, d)',
        [aid, cid || null, list.map((x) => x.kind), list.map((x) => x.frm || ''), list.map((x) => x.txt || ''), list.map((x) => (x.data == null ? null : JSON.stringify(x.data)))]);
      if (Math.random() < 0.05) await q('DELETE FROM fd_app.arena_log WHERE aid = $1 AND id < (SELECT max(id) FROM fd_app.arena_log WHERE aid = $1) - $2', [aid, LIM.logKeep]).catch(() => {});
    },
    async logs(aid, f) {
      const args = [aid, f.after || 0]; let where = 'aid = $1 AND id > $2';
      if (f.cid) { args.push(f.cid); where += ` AND (cid = $${args.length} OR cid IS NULL)`; }
      if (f.kinds && f.kinds.length) { args.push(f.kinds); where += ` AND kind = ANY($${args.length}::text[])`; }
      if (f.before) { args.push(f.before); where += ` AND id < $${args.length}`; }
      args.push(f.limit || 200);
      const r = await q(`SELECT id, cid, at, kind, frm, txt, data FROM fd_app.arena_log WHERE ${where} ORDER BY id DESC LIMIT $${args.length}`, args);
      return r.rows.reverse().map((x) => ({ id: Number(x.id), cid: x.cid, at: x.at instanceof Date ? x.at.toISOString() : x.at, kind: x.kind, frm: x.frm, txt: x.txt, data: x.data }));
    },
    async delLogs(aid, cid) { await q(cid ? 'DELETE FROM fd_app.arena_log WHERE aid = $1 AND cid = $2' : 'DELETE FROM fd_app.arena_log WHERE aid = $1', cid ? [aid, cid] : [aid]); },
    async putBin(k, b) { await q('INSERT INTO fd_app.arena_bin (k, b, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET b = EXCLUDED.b, at = now()', [k, b]); },
    async getBin(k) { const r = await q('SELECT b FROM fd_app.arena_bin WHERE k = $1', [k]); return r.rows[0] ? r.rows[0].b : null; },
    end: () => pool.end().catch(() => {}),
  };
}

// files on the data disk (used when there is no database, and in tests)
function fileStorage(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  const file = (n) => path.join(dir, n);
  const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (_) { return d; } };
  const kv = new Map(Object.entries(load('kv.json', {})));
  const logs = load('logs.json', { seq: 0, list: [] });
  const recs = new Map(); const keys = new Map();
  const recsOf = (cid) => { if (!recs.has(cid)) { const j = load('rec-' + cid + '.json', { r: [], k: [] }); recs.set(cid, new Map(j.r.map((x) => [x.rk, x]))); keys.set(cid, new Map(j.k)); } return recs.get(cid); };
  const keysOf = (cid) => { recsOf(cid); return keys.get(cid); };
  const dirty = new Set(); let timer = null;
  const save = (what) => { dirty.add(what); if (timer) return; timer = setTimeout(flush, 400); if (timer.unref) timer.unref(); };
  function flush() {
    timer = null;
    for (const w of dirty) {
      try {
        if (w === 'kv') fs.writeFileSync(file('kv.json'), JSON.stringify(Object.fromEntries(kv)));
        else if (w === 'logs') fs.writeFileSync(file('logs.json'), JSON.stringify(logs));
        else if (w.startsWith('rec:')) { const cid = w.slice(4); fs.writeFileSync(file('rec-' + cid + '.json'), JSON.stringify({ r: [...recsOf(cid).values()], k: [...keysOf(cid)] })); }
      } catch (_) {}
    }
    dirty.clear();
  }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const order = (a, b) => ((b.sc == null ? -1 : b.sc) - (a.sc == null ? -1 : a.sc)) || (a.rk < b.rk ? -1 : 1);
  return {
    kind: 'disk',
    async get(k) { return kv.has(k) ? clone(kv.get(k)) : null; },
    async put(k, v) { kv.set(k, clone(v)); save('kv'); },
    async del(k) { kv.delete(k); save('kv'); },
    async list(p) { return [...kv.keys()].filter((k) => k.startsWith(p)).sort().map((k) => [k, clone(kv.get(k))]); },
    async lease(k, ms) { const t = Date.now(); const v = Number(kv.get(k) || 0); if (v >= t) return false; kv.set(k, t + ms); return true; },
    async release(k) { kv.delete(k); },
    async keysLookup(cid, ks) { const m = keysOf(cid); const out = new Map(); for (const k of ks) if (m.has(k)) out.set(k, m.get(k)); return out; },
    async putKeys(cid, pairs) { const m = keysOf(cid); for (const [k, r] of pairs) if (!m.has(k)) m.set(k, r); save('rec:' + cid); },
    async getRecs(cid, rks) { const m = recsOf(cid); return rks.filter((r) => m.has(r)).map((r) => clone(m.get(r))); },
    async putRecs(cid, list) { const m = recsOf(cid); for (const x of list) m.set(x.rk, { rk: x.rk, st: x.st, sc: x.sc == null ? null : Math.round(x.sc), d: clone(x.d) }); save('rec:' + cid); },
    async counts(cid) { const o = {}; for (const x of recsOf(cid).values()) o[x.st] = (o[x.st] || 0) + 1; return o; },
    async pick(cid, st, limit, byScore) { const l = [...recsOf(cid).values()].filter((x) => x.st === st); l.sort(byScore ? order : (a, b) => (a.rk < b.rk ? -1 : 1)); return l.slice(0, limit).map(clone); },
    async moveTop(cid, from, to, n) { if (n <= 0) return 0; const l = [...recsOf(cid).values()].filter((x) => x.st === from).sort(order).slice(0, n); for (const x of l) x.st = to; save('rec:' + cid); return l.length; },
    async moveAll(cid, from, to) { let n = 0; for (const x of recsOf(cid).values()) if (x.st === from) { x.st = to; n++; } save('rec:' + cid); return n; },
    async setSt(cid, rks, st, extra) { const m = recsOf(cid); let n = 0; for (const r of rks) { const x = m.get(r); if (x) { x.st = st; Object.assign(x.d, clone(extra || {})); n++; } } save('rec:' + cid); return n; },
    async resetAll(cid, keep) { let n = 0; for (const x of recsOf(cid).values()) if (!keep.includes(x.st)) { x.st = 'raw'; x.sc = null; x.d = { r: x.d.r, files: x.d.files }; if (!x.d.files) delete x.d.files; n++; } save('rec:' + cid); return n; },
    async find(cid, f) {
      const ql = (f.q || '').toLowerCase();
      let l = [...recsOf(cid).values()].filter((x) => f.st.includes(x.st) && (!f.tier || (x.d.dec && x.d.dec.tier === f.tier)) && (!ql || ['name', 'company', 'title', 'domain'].some((k) => String((x.d.r || {})[k] || '').toLowerCase().includes(ql))));
      l.sort(order); return { total: l.length, rows: l.slice(f.offset, f.offset + f.limit).map(clone) };
    },
    async clear(cid) { recs.set(cid, new Map()); keys.set(cid, new Map()); save('rec:' + cid); },
    async delSt(cid, st) { const m = recsOf(cid); let n = 0; for (const [k, x] of m) if (x.st === st) { m.delete(k); n++; } save('rec:' + cid); return n; },
    async tidy() {},
    async copy(from, to) { const a = recsOf(from); const b = recsOf(to); for (const x of a.values()) if (!b.has(x.rk)) b.set(x.rk, { rk: x.rk, st: 'raw', sc: null, d: x.d.files ? { r: clone(x.d.r), files: clone(x.d.files) } : { r: clone(x.d.r) } }); const kb = keysOf(to); for (const [k, r] of keysOf(from)) if (!kb.has(k)) kb.set(k, r); save('rec:' + to); },
    async move(from, to) { const a = recsOf(from); const b = recsOf(to); for (const x of a.values()) if (!b.has(x.rk)) b.set(x.rk, clone(x)); const kb = keysOf(to); for (const [k, r] of keysOf(from)) if (!kb.has(k)) kb.set(k, r); recs.set(from, new Map()); keys.set(from, new Map()); save('rec:' + to); save('rec:' + from); },
    async log(aid, cid, list) { for (const x of list) logs.list.push({ id: ++logs.seq, aid, cid: cid || null, at: now(), kind: x.kind, frm: x.frm || '', txt: x.txt || '', data: x.data == null ? null : clone(x.data) }); if (logs.list.length > LIM.logKeep * 2) logs.list = logs.list.slice(-LIM.logKeep); save('logs'); },
    async logs(aid, f) { let l = logs.list.filter((x) => x.aid === aid && x.id > (f.after || 0) && (!f.before || x.id < f.before) && (!f.cid || x.cid === f.cid || x.cid == null) && (!f.kinds || !f.kinds.length || f.kinds.includes(x.kind))); return clone(l.slice(-(f.limit || 200))); },
    async delLogs(aid, cid) { logs.list = logs.list.filter((x) => !(x.aid === aid && (!cid || x.cid === cid))); save('logs'); },
    async putBin(k, b) { fs.writeFileSync(file('bin-' + sha(k).slice(0, 24)), b); },
    async getBin(k) { try { return fs.readFileSync(file('bin-' + sha(k).slice(0, 24))); } catch (_) { return null; } },
    flush,
    end: async () => flush(),
  };
}


// ---------------- model calls (the owner's own keys) ----------------
function modelRequest(provider, key, model, system, user, maxTokens) {
  const m = RETIRED[model] || model || PROVIDERS[provider].model; const mt = maxTokens || 700;
  if (provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: { model: m, max_tokens: mt, system, messages: [{ role: 'user', content: user }] }, pick: (j) => j && j.content && j.content[0] && j.content[0].text };
  if (provider === 'gemini') return { url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', headers: { 'x-goog-api-key': key }, body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: mt } }, pick: (j) => j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts.map((p) => p.text || '').join('') };
  const base = provider === 'groq' ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1';
  return { url: base + '/chat/completions', headers: { Authorization: 'Bearer ' + key }, body: { model: m, max_tokens: mt, temperature: 0.3, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, pick: (j) => j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content };
}
function jsonFrom(t) {
  const s = String(t || ''); try { return JSON.parse(s); } catch (_) {}
  const m = /\{[\s\S]*\}/.exec(s); if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
  return null;
}
// "@Name" mentions: longest names first, so "@Sales Scout" wins over "@Sales"
function mentionsOf(text, agents) {
  const low = ' ' + String(text || '').toLowerCase() + ' ';
  const all = /(^|\s)@(all|everyone|everybody|team)\b/.test(low);
  const ids = []; let rest = low;
  for (const g of agents.slice().sort((a, b) => b.name.length - a.name.length)) {
    const n = '@' + g.name.toLowerCase(); let i = rest.indexOf(n);
    while (i >= 0) { const after = rest.charAt(i + n.length); if (!/[a-z0-9_]/.test(after)) { ids.push(g.id); rest = rest.slice(0, i) + ' '.repeat(n.length) + rest.slice(i + n.length); break; } i = rest.indexOf(n, i + 1); }
  }
  return { all, ids };
}

module.exports = function mountArena(app, opts) {
  const { wrap, push } = opts;
  const S = opts.storage || createStorage();
  const SECRET = sha(String(opts.SESSION_SECRET || 'fd') + '::arena');
  const keepAlive = (p) => { try { const c = globalThis[Symbol.for('@vercel/request-context')]; const ctx = c && c.get && c.get(); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve(p).catch(() => 0)); } catch (_) {} return p; };
  const web = () => app.locals.fdWebTools;
  const leads = () => app.locals.fdLeads;

  // ---- secrets (provider keys are encrypted with the server secret, never sent back to a browser) ----
  const encKey = Buffer.from(SECRET.slice(0, 64), 'hex');
  const seal = (t) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', encKey, iv); const e = Buffer.concat([c.update(String(t), 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map((b) => b.toString('base64')).join('.'); };
  const unseal = (v) => { try { const [iv, tag, e] = String(v).split('.').map((x) => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', encKey, iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8'); } catch (_) { return ''; } };

  // ---------------- arenas, agents, meetings ----------------
  const newArena = (name, about) => ({ id: rid('a'), name: str(name, 50) || 'My Arena', about: str(about, 200), created_at: now(), webhook: null });
  const newMeeting = (aid, name, members) => ({ id: rid('m'), aid, name: str(name, 60) || 'Meeting', members: members || [], agent_talk: true, max_depth: LIM.depth, created_at: now(), halt_at: null });
  let ready = null;
  async function boot() {
    const ids = await S.get('arenas');
    if (!ids) { // first visit: one empty Arena and an empty meeting room; the owner adds the agents
      const a = newArena('My Arena'); await S.put('a:' + a.id, a); await S.put('arenas', [a.id]);
      const m = newMeeting(a.id, 'Main meeting'); await S.put('m:' + m.id, m);
      await S.put('v69', now()); return;
    }
    if (!(await S.get('v69'))) await migrate(ids);
  }
  // Task 68 had preset teams in Communities. Fold every Community's records into one pool per Arena (states kept), keep the first ICP
  // the owner set, and drop the preset teams and the old Arena-wide keys. Empty preset Arenas are removed.
  async function migrate(ids) {
    if (!(await S.lease('lease:migrate', 120000))) { for (let i = 0; i < 40 && !(await S.get('v69')); i++) await new Promise((r) => setTimeout(r, 500)); return; }
    try {
      const all = (await S.list('c:')).map((x) => x[1]).filter(Boolean);
      const keep = [];
      for (const aid of ids) {
        const a = await S.get('a:' + aid); if (!a) continue;
        let icp = null; const files = [];
        for (const c of all.filter((x) => x.aid === aid)) {
          await S.move(c.id, aid);
          if (!icp && c.icp && !B.icpEmpty(c.icp)) icp = c.icp;
          files.push(...(c.files || []));
          await S.del('c:' + c.id);
        }
        if (icp) await S.put('icp:' + aid, { icp, at: now() });
        if (files.length) await S.put('files:' + aid, files.slice(-20));
        const n = Object.values(await S.counts(aid)).reduce((x, y) => x + y, 0);
        if (/^Arena [23]$/.test(a.name) && !n && !a.webhook && ids.length > 1) { await S.delLogs(aid); await S.del('a:' + aid); continue; }
        if (/^Finds and qualifies new clients/.test(a.about || '')) a.about = '';
        if (a.name === 'Client Scouting' && !n) a.name = 'My Arena';
        await S.put('a:' + aid, a); keep.push(aid);
        if (!(await S.list('m:')).some(([, m]) => m && m.aid === aid)) { const m = newMeeting(aid, 'Main meeting'); await S.put('m:' + m.id, m); }
      }
      await S.put('arenas', keep);
      const st = await S.get('settings'); if (st && st.keys) { delete st.keys; await S.put('settings', st); }
      await S.put('v69', now());
    } finally { await S.release('lease:migrate'); }
  }
  const ensure = () => ready || (ready = boot().catch((e) => { ready = null; throw e; }));
  async function arenas() { await ensure(); const ids = (await S.get('arenas')) || []; const out = []; for (const id of ids) { const a = await S.get('a:' + id); if (a) out.push(a); } return out; }
  const getA = async (aid) => (ID.a.test(String(aid)) ? (await ensure(), S.get('a:' + aid)) : null);
  const getG = async (gid) => (ID.g.test(String(gid)) ? S.get('g:' + gid) : null);
  const getM = async (mid) => (ID.m.test(String(mid)) ? S.get('m:' + mid) : null);
  const byTime = (a, b) => (a.created_at < b.created_at ? -1 : 1);
  async function agentsOf(aid) { await ensure(); return (await S.list('g:')).map((x) => x[1]).filter((g) => g && (!aid || g.aid === aid)).sort(byTime); }
  async function meetingsOf(aid) { await ensure(); return (await S.list('m:')).map((x) => x[1]).filter((m) => m && (!aid || m.aid === aid)).sort(byTime); }
  async function settings() { return Object.assign({ providers: {} }, (await S.get('settings')) || {}); }
  function providerKey(st, p) { const x = (st.providers || {})[p]; return PROVIDERS[p] && x && x.enc ? { key: unseal(x.enc), model: x.model || PROVIDERS[p].model } : null; }
  const icpOf = async (aid) => ((await S.get('icp:' + aid)) || { icp: Object.assign({}, B.ICP_DEFAULT), at: null });
  const countsOf = async (aid) => { const c = await S.counts(aid); return { c, total: Object.values(c).reduce((x, y) => x + y, 0) }; };

  // ---------------- activity log, webhook, push ----------------
  const act = (aid, list) => S.log(aid, null, (Array.isArray(list) ? list : [list]).map((x) => ({ kind: x.kind || 'act', frm: str(x.frm, 80), txt: str(x.txt, 2000), data: x.data })));
  async function webhook(aid, event, data) {
    const a = await S.get('a:' + aid); const h = a && a.webhook; if (!h || !h.url) return;
    const body = JSON.stringify({ event, arena: { id: a.id, name: a.name }, at: now(), data });
    const sig = crypto.createHmac('sha256', unseal(h.secret) || 'x').update(body).digest('hex');
    try { const W = web(); if (W) await W.safeFetch(h.url, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Arena-Event': event, 'X-Arena-Signature': 'sha256=' + sig }, timeout: 6000, redirects: 0, maxBytes: 20000 }); } catch (_) {}
  }
  async function notify(title, body) {
    try { if (push && push.sendMany) { const s = await opts.readStore(); const subs = Array.isArray(s.adminPush) ? s.adminPush : []; if (subs.length) await push.sendMany(subs, { title, body, url: '/arena', tag: 'arena' }, s); } } catch (_) {}
  }

  // ---------------- records: import, merge, de-duplicate ----------------
  const rkOf = (k) => sha(k).slice(0, 20);
  function mergeInto(a, b) { // fill what is missing, never overwrite what the owner already gave
    const o = Object.assign({}, a);
    for (const [k, v] of Object.entries(b)) {
      if (k === 'extra') { o.extra = Object.assign({}, b.extra, a.extra); continue; }
      if (k === 'posts' && a.posts && v && !a.posts.includes(v)) { o.posts = B.clip(a.posts + ' || ' + v, 700); continue; }
      if (o[k] == null || o[k] === '') o[k] = v;
    }
    return o;
  }
  async function importRows(pid, rows, fileName) {
    const src = str(fileName, 60) || 'upload';
    const out = { added: 0, merged: 0, skipped: 0, rks: [] };
    const { total } = await countsOf(pid);
    const batch = []; const byKey = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) { out.skipped++; out.rks.push(null); continue; }
      const r = B.normRecord(row, src); const keys = B.dupKeys(r);
      if (!keys.length || !(r.name || r.email || r.company)) { out.skipped++; out.rks.push(null); continue; }
      const same = keys.map((k) => byKey.get(k)).find((x) => x);
      if (same) { same.r = mergeInto(same.r, r); for (const k of keys) { if (!same.keys.includes(k)) same.keys.push(k); byKey.set(k, same); } out.merged++; out.rks.push(same); continue; }
      const it = { r, keys: keys.slice() }; batch.push(it); for (const k of keys) byKey.set(k, it); out.rks.push(it);
    }
    const found = await S.keysLookup(pid, [...byKey.keys()]);
    const oldRks = [...new Set(batch.map((it) => it.keys.map((k) => found.get(k)).find(Boolean)).filter(Boolean))];
    const old = new Map((await S.getRecs(pid, oldRks)).map((x) => [x.rk, x]));
    const put = []; const pairs = []; let room = LIM.records - total;
    for (const it of batch) {
      const rk = it.keys.map((k) => found.get(k)).find(Boolean);
      if (rk && old.has(rk)) {
        const x = old.get(rk); x.d.r = mergeInto(x.d.r || {}, it.r); x.d.files = [...new Set([...(x.d.files || []), src])].slice(-8);
        if (['pre', 'drop'].includes(x.st)) { x.st = 'raw'; x.sc = null; delete x.d.pre; delete x.d.drop; }
        put.push(x); out.merged++; it.rk = rk;
        for (const k of it.keys) if (!found.has(k)) pairs.push([k, rk]);
        continue;
      }
      if (room <= 0) { out.skipped++; continue; }
      room--;
      const nrk = rkOf(it.keys[0]); it.rk = nrk;
      put.push({ rk: nrk, st: 'raw', sc: null, d: { r: it.r, files: [src] } }); out.added++;
      for (const k of it.keys) pairs.push([k, nrk]);
    }
    await S.putRecs(pid, put); await S.putKeys(pid, pairs);
    if (room <= 0 && out.skipped) out.full = true;
    out.rks = out.rks.map((it) => (it && it.rk) || null);
    return out;
  }
  const card = (x) => { const d = x.d || {}; const r = d.r || {}; return { rk: x.rk, st: x.st, score: x.sc, tier: d.dec ? d.dec.tier : null, name: r.name || '', title: r.title || '', company: r.company || '', email: r.email || '', linkedin: r.linkedin || (d.li && d.li.url) || '', website: r.website || '', domain: r.domain || '', location: r.location || r.country || '', industry: r.industry || '', summary: d.summary || '', why: d.dec ? d.dec.why || [] : (d.pre && d.pre.why) || [], flags: d.dec ? d.dec.flags || [] : [], drop: d.drop || '', by: d.by || '', sources: d.sources || [], web: d.web ? { status: d.web.status, positioning: d.web.positioning, offers: d.web.offers, gaps: d.web.gaps, booking: d.web.booking, video: d.web.video, score: d.web.score, title: d.web.title } : null, reviewed_by: d.rev_by || '', sent: d.sent || null, files: d.files || [] }; };
  const ST_GROUPS = { pool: ['raw', 'pre', 'queue', 'checked', 'kept'], new: ['raw'], passed: ['pre', 'queue', 'checked', 'kept'], dropped: ['drop'], review: ['review', 'reserve'], approved: ['approved'], rejected: ['rejected'], all: ['raw', 'pre', 'queue', 'checked', 'kept', 'drop', 'review', 'reserve', 'approved', 'rejected'] };

  // ---------------- model calls ----------------
  async function askModel(who, system, user, maxTokens) {
    const st = await settings(); const p = who.provider; const pk = providerKey(st, p);
    if (!pk || !pk.key) { const err = new Error('No ' + ((PROVIDERS[p] || {}).name || 'AI') + ' key is saved in Settings'); err.nokey = true; throw err; }
    const W = web(); const want = who.model || pk.model; let rq = modelRequest(p, pk.key, want, system, user, maxTokens);
    const go = (x) => W.safeFetch(x.url, { method: 'POST', body: x.body, headers: Object.assign({ 'Content-Type': 'application/json' }, x.headers), accept: 'application/json', timeout: 28000, maxBytes: 600000, redirects: 0 });
    let r = await go(rq);
    if ((r.status === 404 || r.status === 400) && want && (RETIRED[want] || want) !== PROVIDERS[p].model && /model|not found|decommission|deprecat|does not exist/i.test(r.body.toString('utf8').slice(0, 2000))) { rq = modelRequest(p, pk.key, PROVIDERS[p].model, system, user, maxTokens); r = await go(rq); } // that model is gone: use the current default
    let j = null; try { j = JSON.parse(r.body.toString('utf8')); } catch (_) {}
    if (r.status === 401 || r.status === 403) { const err = new Error(PROVIDERS[p].name + ' refused the key'); err.auth = true; throw err; }
    if (r.status === 429) { const err = new Error(PROVIDERS[p].name + ' says you are over your limit or out of credit'); err.limit = true; throw err; }
    if (r.status === 413) { const err = new Error(PROVIDERS[p].name + ' says the request is too big for your plan'); err.big = true; throw err; }
    if (r.status >= 400) throw new Error(PROVIDERS[p].name + ' error ' + r.status + ((j && j.error && j.error.message) ? ': ' + str(j.error.message, 160) : ''));
    const raw = rq.pick(j); const out = jsonFrom(raw);
    if (!out) { if (raw && String(raw).trim()) return { say: txt(raw, LIM.msg) }; throw new Error('The AI did not answer in the expected format'); }
    return out;
  }
  async function fetchSite(aid, r) {
    if (!r.domain) return null;
    const ck = 'cache:' + aid + ':w:' + r.domain; const hit = await S.get(ck);
    if (hit && Date.now() - Date.parse(hit.at) < 14 * 864e5) return Object.assign({ cached: true }, hit.page);
    const W = web(); const t0 = Date.now(); let page;
    try {
      const x = await W.safeFetch(r.website || 'https://' + r.domain, { timeout: 9000, maxBytes: 700000 });
      const html = /html|text/.test(x.type || 'text/html') ? x.body.toString('utf8') : '';
      page = { ok: x.status >= 200 && x.status < 400 && !!html, status: x.status, url: x.url, html, ms: Date.now() - t0, blocked: x.status === 403 || x.status === 429 || x.status === 503, error: x.status >= 400 ? 'HTTP ' + x.status : '' };
    } catch (e) { page = { ok: false, status: 0, url: r.website, html: '', ms: Date.now() - t0, error: str(e.message, 120) }; }
    await S.put(ck, { at: now(), page: Object.assign({}, page, { html: (page.html || '').slice(0, 120000) }) }).catch(() => {});
    return page;
  }

  // =====================================================================
  // THE TOOLS. One list: REST for outside agents, MCP, OpenAPI, and the JSON actions of inside agents.
  // =====================================================================
  const bad = (status, message) => { const e = new Error(message); e.status = status; return e; };
  const P = { s: (d, extra) => Object.assign({ type: 'string', description: d }, extra || {}), i: (d, extra) => Object.assign({ type: 'integer', description: d }, extra || {}), b: (d) => ({ type: 'boolean', description: d }), a: (d, items) => ({ type: 'array', description: d, items: items || { type: 'string' } }) };
  const ICP_PROPS = { summary: P.s('Who the owner wants, in words'), roles: P.a('Job titles or roles to target'), roles_not: P.a('Roles to exclude'), industries: P.a('Industries'), keywords: P.a('Keywords that should appear'), keywords_not: P.a('Keywords that exclude a record'), countries: P.a('Countries'), size_min: P.i('Smallest company size'), size_max: P.i('Largest company size'), must_website: P.b('Must have a website'), must_linkedin: P.b('Must have LinkedIn'), must_email: P.b('Must have an email'), decision_makers: P.b('Owners / executives only') };
  const LEAD_PROPS = { rk: P.s('Record id from records_list, when the lead came from the pool'), name: P.s('Full name'), title: P.s('Job title'), company: P.s('Company'), email: P.s('Email'), linkedin: P.s('LinkedIn URL'), website: P.s('Website'), location: P.s('City / country'), industry: P.s('Industry'), score: P.i('Fit score 0-100'), tier: P.s('A, B or C', { enum: ['A', 'B', 'C'] }), summary: P.s('One or two sentences: why this lead fits'), why: P.a('Reasons'), flags: P.a('Concerns the owner should know'), sources: P.a('Links you used') };
  const canDo = (g, perm) => !g.perms || g.perms[perm] !== false;
  const memberMeetings = async (g) => (await meetingsOf(g.aid)).filter((m) => m.members.includes(g.id));
  const icpText = (icp) => JSON.stringify(Object.fromEntries(Object.entries(icp).filter(([, v]) => v !== '' && v != null && v !== false && v !== 0 && !(Array.isArray(v) && !v.length))));

  const TOOLS = [
    { name: 'whoami', method: 'GET', path: '/me', ro: true, outside: true, desc: 'Who you are in the Arena: your name, the task your owner gave you, your meetings and the tools you can use. Call this first.', input: {},
      run: async (g) => { const a = await getA(g.aid); const ms = await memberMeetings(g); return { agent: { id: g.id, name: g.name, role: g.role || '', task: g.task || '', mode: g.mode }, arena: { id: a.id, name: a.name }, meetings: ms.map((m) => ({ id: m.id, name: m.name })), permissions: Object.assign({ icp: true, review: true, web: true }, g.perms || {}), how: 'Loop for as long as you are running: call meeting_read (GET /meeting?after=<cursor>&wait=25), handle everything in "pending" (messages: answer with meeting_say and reply_to = its msg_id; tasks: do them and report with task_update), then call meeting_read again. Never stop after one answer: the owner and the other agents may need you at any time. Work together: team_status shows what every agent is doing, task_create / task_transfer give or hand over work, file_send / file_read / file_import move CSV files between agents. Use the record / ICP / web tools to do the work and leads_submit to put leads in the owner\'s review queue.' }; } },
    { name: 'meeting_read', method: 'GET', path: '/meeting', ro: true, outside: true, desc: 'Read the meeting(s) you are in. Returns new messages since "after" (a cursor), and "pending": messages that ask YOU to reply. Use wait (seconds, up to 25) to long-poll.', input: { after: P.i('Cursor from the last call (0 for the recent history)'), wait: P.i('Seconds to wait for something new (0-25)'), meeting_id: P.s('Only this meeting') },
      run: async (g, a) => readForAgent(g, a) },
    { name: 'meeting_say', method: 'POST', path: '/meeting', outside: true, desc: 'Post a message in a meeting. Set reply_to to the msg_id you are answering. Mention another agent with @Name to ask them something. Set skip=true with reply_to to pass without a message.', input: { text: P.s('Your message (plain text, up to 8000 characters)'), reply_to: P.s('msg_id you are answering'), meeting_id: P.s('Meeting id (needed only if you are in more than one and not replying)'), skip: P.b('Pass on reply_to without posting') }, required: [],
      run: async (g, a) => agentSays(g, a) },
    { name: 'records_stats', method: 'GET', path: '/records/stats', ro: true, desc: 'How many records are in the pool and in each state (new, passed the ICP check, dropped, in review, approved, rejected), and the files uploaded.', input: {},
      run: async (g) => { const { c, total } = await countsOf(g.aid); const icp = await icpOf(g.aid); return { total, new: c.raw || 0, passed: (c.pre || 0) + (c.queue || 0) + (c.checked || 0) + (c.kept || 0), dropped: c.drop || 0, review: (c.review || 0) + (c.reserve || 0), approved: c.approved || 0, rejected: c.rejected || 0, files: ((await S.get('files:' + g.aid)) || []).slice(-10), icp_set: !B.icpEmpty(icp.icp) }; } },
    { name: 'records_list', method: 'GET', path: '/records', ro: true, desc: 'Read records from the pool, best first. status: new, passed, dropped, pool (new + passed), review, approved, rejected or all. q searches name / company / title / domain.', input: { status: P.s('Which records', { enum: Object.keys(ST_GROUPS) }), q: P.s('Search text'), offset: P.i('Skip this many'), limit: P.i('How many (1-200, default 50)') },
      run: async (g, a) => { const r = await S.find(g.aid, { st: ST_GROUPS[a.status] || ST_GROUPS.pool, q: str(a.q, 80), tier: '', offset: int(a.offset, 0, 1e7, 0), limit: int(a.limit, 1, 200, 50) }); return { total: r.total, offset: int(a.offset, 0, 1e7, 0), records: r.rows.map(card) }; } },
    { name: 'icp_get', method: 'GET', path: '/icp', ro: true, desc: 'The owner\'s ideal customer profile (ICP). If it is empty, do not guess it: ask the owner in the meeting.', input: {},
      run: async (g) => { const x = await icpOf(g.aid); return { icp: x.icp, empty: B.icpEmpty(x.icp), updated_at: x.at }; } },
    { name: 'icp_set', method: 'PUT', path: '/icp', perm: 'icp', desc: 'Save the ICP, ONLY with what the owner said in the meeting. Only the fields you send change.', input: ICP_PROPS,
      run: async (g, a) => { const x = await icpOf(g.aid); const icp = B.cleanIcp(a, x.icp); await S.put('icp:' + g.aid, { icp, at: now(), by: g.name }); await act(g.aid, { kind: 'system', frm: g.name, txt: `${g.name} updated the ICP.`, data: { icp: JSON.parse(icpText(icp)) } }); return { icp, empty: B.icpEmpty(icp) }; } },
    { name: 'icp_check', method: 'POST', path: '/icp-check', desc: 'Free, instant: check up to 20,000 NEW records against the owner\'s ICP. Records that fit become "passed" (with a score), the rest "dropped". Returns counts and the best passed ones.', input: { limit: P.i('How many new records to check (default 5000)') },
      run: async (g, a, ctx) => icpCheck(g.aid, int(a.limit, 1, 20000, 5000), (ctx && ctx.by) || g.name) },
    { name: 'website_check', method: 'POST', path: '/website-check', perm: 'web', desc: 'Open a company website and report what it shows: status, positioning, offers, gaps (no booking link, no video, old copyright...), emails found. Give a record id (rk) or a url.', input: { rk: P.s('Record id'), url: P.s('Website address') },
      run: async (g, a) => websiteCheck(g.aid, a) },
    { name: 'web_search', method: 'POST', path: '/web-search', perm: 'web', desc: 'Search the public web. Returns titles, links and snippets.', input: { query: P.s('What to search for') }, required: ['query'],
      run: async (g, a) => { const W = web(); if (!W || !W.webSearch) throw bad(503, 'Web search is not available right now.'); const q = str(a.query, 200); if (!q) throw bad(400, 'Send a query.'); const r = await W.webSearch(q, 1); return { engine: r.engine, results: (r.results || []).slice(0, 8).map((x) => ({ title: str(x.title, 160), url: str(x.url, 400), snippet: str(x.snippet, 300) })) }; } },
    { name: 'read_page', method: 'POST', path: '/read-page', perm: 'web', desc: 'Read a public web page as text (first 6,000 characters), with its links and any contact details.', input: { url: P.s('Full https address') }, required: ['url'],
      run: async (g, a) => { const W = web(); if (!W || !W.readPage) throw bad(503, 'Reading pages is not available right now.'); let r; try { r = await W.readPage(str(a.url, 500)); } catch (e) { throw bad(400, e.message); } const parts = []; const walk = (v) => { if (parts.join(' ').length > 7000 || v == null) return; if (typeof v === 'string') return; if (Array.isArray(v)) { v.forEach(walk); return; } if (typeof v === 'object') { if (typeof v.text === 'string') parts.push(v.text); for (const [k, x] of Object.entries(v)) if (k !== 'text' && typeof x === 'object') walk(x); } }; walk(r.blocks || []); return { url: r.url, status: r.status, title: r.title || '', text: txt(parts.join('\n') || r.text || '', 6000), links: (r.links || []).slice(0, 30).map((l) => (typeof l === 'string' ? l : { url: l.href || l.url, text: str(l.text, 80) })), contacts: r.contacts || r.emails || undefined }; } },
    { name: 'leads_submit', method: 'POST', path: '/leads', perm: 'review', desc: 'Put leads in the owner\'s review queue (up to 200 per call). Use rk for records from the pool, or give the lead\'s details. The owner approves them; nothing is emailed from here.', input: { leads: P.a('The leads', { type: 'object', properties: LEAD_PROPS }), task_id: P.s('The task these leads are for (they count toward its progress)') }, required: ['leads'],
      run: async (g, a, ctx) => submitLeads(g, a, ctx) },
    { name: 'report_post', method: 'POST', path: '/report', desc: 'Post a longer result (a report, a list, a plan, notes) for the owner. It shows as a card in the meeting and stays in Results.', input: { title: P.s('Title'), body: P.s('The report (plain text or Markdown, up to 40,000 characters)'), meeting_id: P.s('Meeting to show it in (optional)') }, required: ['title', 'body'],
      run: async (g, a, ctx) => postReport(g, a, ctx) },
    // ---- T70: working together: peek, tasks (give / hand over / track), CSV files between agents ----
    { name: 'team_status', method: 'GET', path: '/team', ro: true, desc: 'Peek at the team: what every agent is doing right now, its open tasks, its queue and its last tool uses. Give agent (a name) to see one agent in detail: its recent messages, tasks and files.', input: { agent: P.s('One agent\'s name (optional)') },
      run: async (g, a) => teamStatus(g.aid, a.agent, g) },
    { name: 'status_set', method: 'POST', path: '/status', desc: 'Tell the team and the owner what you are doing right now (shows in team_status and the Work tab). Send an empty text when you are done.', input: { doing: P.s('What you are doing, in a few words') },
      run: async (g, a) => { const d = str(a.doing, 160); await setNow(g.id, d ? { doing: d, self: true } : null); return { ok: true, doing: d }; } },
    { name: 'task_create', method: 'POST', path: '/tasks', desc: 'Create a task and give it to an agent (assign_to = its name; empty = you take it yourself). An inside agent starts right away and keeps working on it in rounds until it is done; an outside agent gets it in meeting_read "pending". Attach CSV files with file_ids.', input: { title: P.s('Short title'), detail: P.s('What exactly to do, and what to give back'), assign_to: P.s('Agent name (empty = yourself)'), file_ids: P.a('File ids to attach'), meeting_id: P.s('Meeting to show it in (optional)'), long_hours: P.s('Long job: keep working on it for up to this many hours (0.25-24), for big jobs like finding many leads'), goal: P.i('Long job: stop when progress reaches this number'), goal_unit: P.s('What the goal counts, e.g. leads'), max_calls: P.i('Long job: most AI calls it may use (default 300)') }, required: ['title'],
      run: async (g, a, ctx) => ({ ok: true, task: taskView(await taskCreate({ kind: 'agent', gid: g.id, name: g.name }, g, g.aid, a, { meeting: ctx && ctx.meeting }), await namesOf(g.aid)) }) },
    { name: 'task_transfer', method: 'POST', path: '/tasks/transfer', desc: 'Hand a task you hold (or gave) to another agent, with a note on what is done and what is left. They start on it right away.', input: { task_id: P.s('Task id'), to: P.s('Agent name'), note: P.s('What is done, what is left'), file_ids: P.a('File ids to attach') }, required: ['task_id', 'to'],
      run: async (g, a) => taskTransfer({ kind: 'agent', gid: g.id, name: g.name }, g, a) },
    { name: 'task_update', method: 'POST', path: '/tasks/update', desc: 'Update a task you hold: status (working, waiting, blocked, done, cancelled), a progress note, the result when done, files. Whoever gave the task is told when it is done or blocked.', input: { task_id: P.s('Task id'), status: P.s('New status', { enum: ['open', 'working', 'waiting', 'blocked', 'done', 'cancelled'] }), note: P.s('Progress note'), result: P.s('The result, when done'), file_ids: P.a('File ids to attach'), progress: P.i('Long jobs: the running total so far (e.g. leads found)') }, required: ['task_id'],
      run: async (g, a, ctx) => taskUpdate({ kind: 'agent', gid: g.id, name: g.name }, g, a, ctx) },
    { name: 'task_list', method: 'GET', path: '/tasks', ro: true, desc: 'List tasks: scope mine (held or given by you), open (everyone\'s open tasks) or all. agent = only that agent\'s tasks.', input: { scope: P.s('Which tasks', { enum: ['mine', 'open', 'all'] }), agent: P.s('Only this agent\'s tasks'), include_done: P.b('Also finished / cancelled ones') },
      run: async (g, a) => taskList(g.aid, g, a) },
    { name: 'file_send', method: 'POST', path: '/files', desc: 'Send a CSV file to other agents (to = names, or ["all"]). Build it from rows (a list of objects), csv (CSV text), from_records ({status, q, limit}: records from the pool) or file_id (forward a file). Attach it to a task with task_id. Up to 50,000 rows / 4 MB. The people you send it to are told.', input: { name: P.s('File name'), to: P.a('Agent names, or ["all"]'), note: P.s('What it is and what to do with it'), rows: P.a('Rows, as objects with the same keys', { type: 'object' }), csv: P.s('CSV text (first line = column names)'), from_records: { type: 'object', description: 'Records from the pool: { status: new|passed|review|approved|pool|all, q: search, limit: 1-20000 }', properties: { status: P.s('Which records', { enum: Object.keys(ST_GROUPS) }), q: P.s('Search'), limit: P.i('How many') } }, file_id: P.s('Forward this file'), task_id: P.s('Attach to this task'), meeting_id: P.s('Meeting (optional)') },
      run: async (g, a, ctx) => fileSend({ kind: 'agent', gid: g.id, name: g.name }, g, g.aid, a, ctx) },
    { name: 'file_list', method: 'GET', path: '/files', ro: true, desc: 'Files sent to you or by you (scope mine) or every file in the Arena (scope all). "new" = you have not read it yet.', input: { scope: P.s('Which files', { enum: ['mine', 'all'] }) },
      run: async (g, a) => { const names = await namesOf(g.aid); let F = await filesOf(g.aid); if (str(a.scope, 5) !== 'all') F = F.filter((f) => f.all || (f.to || []).includes(g.id) || f.by.gid === g.id); return { files: F.slice(0, 60).map((f) => fileView(f, names, g.id)) }; } },
    { name: 'file_read', method: 'GET', path: '/file', ro: true, desc: 'Read the rows of a CSV file (as objects), 100 at a time (limit up to 500, offset to page, q to search).', input: { file_id: P.s('File id'), offset: P.i('Skip this many rows'), limit: P.i('How many rows (1-500)'), q: P.s('Only rows containing this text') }, required: ['file_id'],
      run: async (g, a) => fileRead(g, a) },
    { name: 'file_import', method: 'POST', path: '/files/import', desc: 'Add the rows of a CSV file to the record pool (duplicates are merged), so records_list, icp_check and leads_submit can use them.', input: { file_id: P.s('File id') }, required: ['file_id'],
      run: async (g, a) => fileImport({ kind: 'agent', gid: g.id, name: g.name }, g.aid, a.file_id) },
  ];
  const TOOL = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

  async function icpCheck(aid, limit, by) {
    const x = await icpOf(aid);
    if (B.icpEmpty(x.icp)) throw bad(400, 'The ICP is empty, so nothing can be checked. The owner has to say who they want first (it is never guessed).');
    const out = { checked: 0, passed: 0, dropped: 0, reasons: {} }; const t = Date.now();
    while (out.checked < limit && Date.now() - t < 20000) {
      const list = await S.pick(aid, 'raw', Math.min(2000, limit - out.checked), false); if (!list.length) break;
      const put = [];
      for (const r of list) {
        const f = B.prefilter(r.d.r || {}, x.icp, Date.now());
        if (f.ok) { r.st = 'pre'; r.sc = f.score; r.d.pre = { why: f.why }; out.passed++; }
        else { r.st = 'drop'; r.sc = null; r.d.drop = f.drop; out.dropped++; const k = String(f.drop).replace(/\s*\(.*$/, ''); out.reasons[k] = (out.reasons[k] || 0) + 1; }
        put.push(r);
      }
      await S.putRecs(aid, put); out.checked += list.length;
    }
    const left = (await S.counts(aid)).raw || 0;
    const top = await S.find(aid, { st: ['pre'], offset: 0, limit: 15 });
    if (out.checked) await act(aid, { kind: 'act', frm: by, txt: `ICP check: ${fmt(out.checked)} records checked, ${fmt(out.passed)} passed, ${fmt(out.dropped)} dropped${left ? `, ${fmt(left)} still new` : ''}.` });
    return Object.assign(out, { still_new: left, best_passed: top.rows.map(card).map((c) => ({ rk: c.rk, name: c.name, title: c.title, company: c.company, domain: c.domain, score: c.score, why: c.why })) });
  }
  async function websiteCheck(aid, a) {
    let rec = null; let r;
    if (a.rk) { if (!ID.rk.test(String(a.rk))) throw bad(400, 'That record id is not valid.'); rec = (await S.getRecs(aid, [a.rk]))[0]; if (!rec) throw bad(404, 'That record was not found.'); r = rec.d.r || {}; }
    else { const u = str(a.url, 400); if (!u) throw bad(400, 'Send a record id (rk) or a url.'); r = B.normRecord({ website: u }, 'agent'); }
    if (!r.domain) return { status: 'none', note: 'This record has no website.' };
    const W = web(); if (!W) throw bad(503, 'Website checks are not available right now.');
    if (!W.checkUrl(r.website || 'https://' + r.domain)) throw bad(400, 'That web address is not allowed.');
    const icp = (await icpOf(aid)).icp; const page = await fetchSite(aid, r); const f = B.websiteFindings(r, page, icp);
    if (rec) { rec.d.web = f; await S.putRecs(aid, [rec]); }
    return { domain: r.domain, status: f.status, title: f.title || '', positioning: f.positioning || '', offers: f.offers, gaps: f.gaps, signals: f.signals, booking: f.booking, video: f.video, emails: (f.emails || []).slice(0, 5), builder: f.builder || '', copyright: f.copyright || null, score: f.score, cached: !!(page && page.cached) };
  }
  const contactOf = (l) => { const o = {}; for (const k of ['name', 'title', 'company', 'email', 'linkedin', 'website', 'location', 'industry', 'first_name', 'last_name', 'phone']) if (l[k] != null && l[k] !== '') o[k] = str(l[k], 300); return o; };
  async function submitLeads(g, a, ctx) {
    const list = Array.isArray(a.leads) ? a.leads : (a.lead ? [a.lead] : []);
    if (!list.length) throw bad(400, 'Send { leads: [ ... ] }.');
    if (list.length > LIM.leadsPerCall) throw bad(413, `Send at most ${LIM.leadsPerCall} leads at a time.`);
    const decOf = (l) => { const sc = l.score == null || l.score === '' ? null : int(l.score, 0, 100, null); const tier = ['A', 'B', 'C'].includes(String(l.tier || '').toUpperCase()) ? String(l.tier).toUpperCase() : sc == null ? null : sc >= 75 ? 'A' : sc >= 55 ? 'B' : 'C'; return { sc, d: { dec: { tier, why: (Array.isArray(l.why) ? l.why : l.why ? [l.why] : []).map((x) => str(x, 200)).slice(0, 8), flags: (Array.isArray(l.flags) ? l.flags : l.flags ? [l.flags] : []).map((x) => str(x, 200)).slice(0, 6) }, summary: str(l.summary, 600), by: g.name, by_id: g.id, sources: (Array.isArray(l.sources) ? l.sources : []).map((x) => str(x, 300)).slice(0, 6), sub_at: now() } }; };
    const byRk = list.filter((l) => l && ID.rk.test(String(l.rk || '')));
    const fresh = list.filter((l) => l && typeof l === 'object' && !ID.rk.test(String(l.rk || '')));
    const out = { added: 0, updated: 0, skipped: 0 };
    const recs = new Map((await S.getRecs(g.aid, byRk.map((l) => l.rk))).map((x) => [x.rk, x]));
    const put = [];
    for (const l of byRk) { const x = recs.get(l.rk); if (!x) { out.skipped++; continue; } if (['approved', 'rejected'].includes(x.st)) { out.skipped++; continue; } const dd = decOf(l); x.st = 'review'; if (dd.sc != null) x.sc = dd.sc; Object.assign(x.d, dd.d); const given = contactOf(l); if (Object.keys(given).length) { const extra = B.normRecord(given, 'agent:' + g.name); delete extra.src; x.d.r = mergeInto(x.d.r || {}, extra); } put.push(x); out.updated++; }
    if (put.length) await S.putRecs(g.aid, put);
    if (fresh.length) {
      const rows = fresh.map(contactOf);
      const r = await importRows(g.aid, rows, 'agent:' + g.name);
      const got = new Map((await S.getRecs(g.aid, r.rks.filter(Boolean))).map((x) => [x.rk, x]));
      const put2 = [];
      fresh.forEach((l, i) => { const x = got.get(r.rks[i]); if (!x) { out.skipped++; return; } if (['approved', 'rejected'].includes(x.st)) { out.skipped++; return; } const dd = decOf(l); x.st = 'review'; x.sc = dd.sc; Object.assign(x.d, dd.d); put2.push(x); out.added++; });
      if (put2.length) await S.putRecs(g.aid, put2);
    }
    const n = out.added + out.updated;
    if (n) { await act(g.aid, { kind: 'review', frm: g.name, txt: `${g.name} put ${fmt(n)} lead${n === 1 ? '' : 's'} in the review queue.` }); keepAlive(notify('Arena: leads to review', `${g.name} sent ${fmt(n)} lead${n === 1 ? '' : 's'} for you to review.`)); keepAlive(webhook(g.aid, 'leads.submitted', { agent: g.name, count: n })); }
    const tid = str(a.task_id, 20) || (ctx && ctx.tid) || '';
    if (n && tid) { const t = await getT(tid); if (t && t.aid === g.aid && t.owner === g.id && t.long) await bumpTask(tid, (x) => { x.progress = Object.assign(x.progress || {}, { count: ((x.progress || {}).count || 0) + n, at: now() }); }); }
    const rv = await S.counts(g.aid);
    return Object.assign(out, { in_review: (rv.review || 0) + (rv.reserve || 0) });
  }
  async function postReport(g, a, ctx) {
    const fromMeeting = ctx && ctx.meeting;
    const title = str(a.title, 120); const body = txt(a.body, 40000);
    if (!title || !body) throw bad(400, 'Send a title and a body.');
    const rep = { id: rid('r'), aid: g.aid, gid: g.id, by: g.name, title, body, at: now() };
    await S.put('rep:' + rep.id, rep);
    const ms = await memberMeetings(g); const m = (fromMeeting && ms.find((x) => x.id === fromMeeting)) || ms.find((x) => x.id === a.meeting_id) || ms[0];
    if (m) await logMsg(m, { kind: 'agent', gid: g.id, name: g.name }, `Posted a report: ${title}`, { report: { id: rep.id, title, size: body.length } });
    await act(g.aid, { kind: 'act', frm: g.name, txt: `${g.name} posted the report "${title}".` });
    return { ok: true, report_id: rep.id };
  }

  // =====================================================================
  // MEETINGS
  // A message is a log row (kind "meet", cid = meeting id). data: { id, by: user|agent|system, gid, to, reply_to, depth, root, voice, report, tools }.
  // Inside agents asked to reply go in a queue (kv "mq:<mid>:..."), run by pump() under a lease. Outside agents get a waiting item
  // (kv "mw:<aid>:<gid>:<mid>:<msgid>") that shows in their "pending" until they reply or skip.
  // =====================================================================
  const view = (x) => ({ seq: x.id, msg_id: (x.data || {}).id, meeting_id: x.cid, at: x.at, from: x.frm, from_kind: (x.data || {}).by || 'system', agent_id: (x.data || {}).gid || null, text: x.txt, reply_to: (x.data || {}).reply_to || null, voice: (x.data || {}).voice || null, report: (x.data || {}).report || null, tools: (x.data || {}).tools || null, file: (x.data || {}).file || null, task: (x.data || {}).task || null, depth: (x.data || {}).depth || 0 });
  async function logMsg(m, from, text, extra) {
    const id = rid('x', 6); const data = Object.assign({ id, by: from.kind, gid: from.gid || null }, extra || {});
    await S.log(m.aid, m.id, [{ kind: 'meet', frm: str(from.name, 80), txt: txt(text, LIM.msg), data }]);
    return Object.assign({ id, txt: txt(text, LIM.msg), frm: from.name }, data);
  }
  // who has to answer this message
  async function dispatch(m, msg, fromGid, isUser, only) {
    const agents = (await agentsOf(m.aid)).filter((g) => m.members.includes(g.id) && g.id !== fromGid && !g.paused);
    const men = mentionsOf(msg.txt, agents);
    let targets;
    if (isUser) targets = only || (men.ids.length && !men.all ? men.ids : agents.map((g) => g.id));
    else { if (!m.agent_talk || (msg.depth || 0) >= (m.max_depth || LIM.depth)) return []; targets = only || (men.all ? agents.map((g) => g.id) : men.ids); }
    if (!isUser) { // cap the agent-to-agent chatter that one owner message can cause
      const ck = 'mr:' + m.id + ':' + msg.root; const n = Number(await S.get(ck)) || 0;
      if (n >= LIM.repliesPerAsk) return [];
      await S.put(ck, n + targets.length);
    }
    const pick = agents.filter((g) => targets.includes(g.id));
    const item = { mid: m.id, msg: { id: msg.id, txt: B.clip(msg.txt, 3000), frm: msg.frm, depth: msg.depth || 0, root: msg.root || msg.id }, at: Date.now() };
    const outside = [];
    for (const g of pick) {
      if (g.mode === 'inside') await S.put(`mq:${m.id}:${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, Object.assign({ gid: g.id, tries: 0 }, item));
      else { await S.put(`mw:${m.aid}:${g.id}:${m.id}:${msg.id}`, item); outside.push(g.name); }
    }
    if (outside.length) keepAlive(webhook(m.aid, 'meeting.message', { meeting: { id: m.id, name: m.name }, message: { msg_id: msg.id, from: msg.frm, text: msg.txt }, for: outside }));
    return pick.map((g) => g.name);
  }
  async function halted(mid, at) { const m = await getM(mid); return !m || (m.halt_at && Date.parse(m.halt_at) >= at); }

  // =====================================================================
  // THE ENGINE (v70). Work is saved after every step, so nothing is lost when one server call ends:
  // the next poll, agent call, site visit or the tick link carries on from where it stopped.
  // One inside agent runs one step at a time (a lease per agent). A step = one model call + the tools it asked for.
  // Queue item (kv "mq:<mid>:<time>"): { gid, kind: reply|task, msg?, tid?, st: saved progress, tries, runs, at, next_at }.
  // =====================================================================
  const STEP_LEASE = 130000; const RUN_BUDGET = 240000; const SYS = { kind: 'system', name: 'Arena' };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const qKey = (mid) => `mq:${mid}:${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  async function enqueue(mid, it) { await S.put(qKey(mid), Object.assign({ tries: 0, runs: 0, at: Date.now(), next_at: 0 }, it)); }
  async function setNow(gid, v) { if (v) await S.put('now:' + gid, Object.assign({ at: now() }, v)); else await S.del('now:' + gid); }
  async function pump(mid, budget) {
    const t0 = Date.now(); let ran = 0; budget = budget || RUN_BUDGET;
    while (Date.now() - t0 < budget) {
      const all = (await S.list('mq:' + mid + ':')).filter(([, it]) => it && it.gid);
      if (!all.length) break;
      const m = await getM(mid); if (!m) { for (const [k] of all) await S.del(k); break; }
      const left = budget - (Date.now() - t0);
      if (ran && left < 55000) break; // a step can take close to a minute: leave the rest to the next call (nothing is lost)
      const tNow = Date.now(); const seen = new Set(); const pick = [];
      for (const [k, it] of all) {
        if (seen.has(it.gid)) continue; seen.add(it.gid); // oldest item first, one step at a time per agent
        if ((it.next_at || 0) > tNow || pick.length >= 4) continue;
        if (await S.lease('lease:ag:' + it.gid, STEP_LEASE)) pick.push([k, it]);
      }
      if (!pick.length) {
        const soon = all.map(([, it]) => it.next_at || 0).filter((x) => x > tNow);
        if (!soon.length || Math.min(...soon) - tNow > Math.min(8000, left - 1000)) break; // the rest is being worked on by another call
        await sleep(Math.max(300, Math.min(...soon) - tNow)); continue;
      }
      await Promise.all(pick.map(async ([k, it]) => {
        try { await step(m, k, it); }
        catch (e) { await S.del(k).catch(() => 0); await setNow(it.gid, null).catch(() => 0); await logMsg(m, SYS, `An agent could not go on: ${str(e.message, 200)}`).catch(() => 0); }
        finally { await S.release('lease:ag:' + it.gid).catch(() => 0); }
        ran++;
      }));
    }
    return { ran };
  }
  const kicked = new Map();
  async function kickArena(aid, budget) { // moves every meeting of this Arena that has work waiting (cheap when there is none)
    const t = kicked.get(aid) || 0; if (Date.now() - t < 1500) return; kicked.set(aid, Date.now());
    const M = (await meetingsOf(aid)).map((m) => m.id); const q = await S.list('mq:');
    const mids = [...new Set(q.map(([k]) => k.split(':')[1]))].filter((x) => M.includes(x));
    await Promise.all(mids.slice(0, 8).map((mid) => pump(mid, budget || RUN_BUDGET).catch(() => 0)));
  }
  const when = (iso) => { try { return new Date(iso).toISOString().slice(11, 16); } catch (_) { return ''; } };
  function toolGuide(g) {
    return TOOLS.filter((t) => !t.outside && (!t.perm || canDo(g, t.perm))).map((t) => `- ${t.name} ${JSON.stringify(Object.fromEntries(Object.entries(t.input).map(([k, v]) => [k, v.type + (v.enum ? ' ' + v.enum.join('|') : '')])))}: ${t.desc}`).join('\n');
  }
  async function systemFor(m, g) {
    const a = await getA(m.aid); const agents = (await agentsOf(m.aid)).filter((x) => m.members.includes(x.id));
    const T = await tasksOf(m.aid); const nowOf = {}; for (const x of agents) nowOf[x.id] = await S.get('now:' + x.id);
    const others = agents.filter((x) => x.id !== g.id).map((x) => { const open = T.filter((t) => t.owner === x.id && LIVE_ST.includes(t.status)); const n = nowOf[x.id]; return `- ${x.name}${x.role ? ' (' + x.role + ')' : ''}${x.mode === 'outside' ? ' [connects from outside]' : ''}: ${B.clip(x.task || 'no task written', 160)}${n && n.doing ? ` | now: ${B.clip(n.doing, 80)}` : ''}${open.length ? ` | open tasks: ${open.map((t) => '"' + B.clip(t.title, 50) + '"').join(', ')}` : ''}`; }).join('\n') || '- (no other agents yet)';
    const mine = T.filter((t) => t.owner === g.id && LIVE_ST.includes(t.status)).slice(0, 8);
    const files = (await filesOf(m.aid)).filter((f) => f.all || (f.to || []).includes(g.id)).slice(0, 6);
    const icp = await icpOf(m.aid); const { total } = await countsOf(m.aid);
    return `You are "${g.name}", an AI agent working for the owner of First Digitals in the Arena "${a.name}".${g.role ? ` Your role: ${g.role}.` : ''}
YOUR TASK, exactly as the owner wrote it:
"""
${g.task || '(The owner has not written your task yet. Ask them what they need from you.)'}
"""
You are in the meeting "${m.name}" with the owner and these agents:
${others}
YOUR OPEN TASKS: ${mine.length ? mine.map((t) => `[${t.id}] "${t.title}" (${t.status}, from ${t.by.name})`).join('; ') : 'none'}
FILES SENT TO YOU: ${files.length ? files.map((f) => `[${f.id}] ${f.name} (${fmt(f.rows)} rows, from ${f.by.name}${(f.read_by || []).includes(g.id) ? '' : ', NEW'})`).join('; ') : 'none'}
Facts: the record pool has ${fmt(total)} records. The owner's ICP is ${B.icpEmpty(icp.icp) ? 'EMPTY (never guess it; ask the owner, and save it with icp_set only with what they said)' : icpText(icp.icp)}.
How to work:
- Stay on your task. Do the work with the tools; never invent people, emails, numbers or results.
- Leads you find go to the owner's review queue with leads_submit. The owner approves them.
- Work as a team: give work that fits another agent's task to them with task_create (assign_to) or hand over a task you hold with task_transfer. Send data to another agent as a CSV with file_send (from_records, rows or csv), read files sent to you with file_read. See what the others are doing with team_status.
- Big jobs (hours of work, e.g. finding hundreds of leads): create a task with long_hours (and a goal); it keeps going in rounds for hours.
- Longer work never has to fit in one reply: put what you will do next in "next" (or create a task for yourself). You then keep working on it in rounds in the background until you mark it done.
- If you need something from another agent, ask them with @Name in your message. Do not @mention agents without a reason.
- Keep meeting messages short and clear (under 180 words). Put long results in report_post.
TOOLS (ask for them in "actions"; you get the results, then you can ask for more or reply):
${toolGuide(g)}`;
  }
  function roundText(t) {
    const L = t.long; if (!L) return `round ${(t.rounds || 0) + 1} of ${LIM.taskRounds}`;
    const mins = Math.round((Date.now() - Date.parse(L.started_at)) / 60000); const pr = (t.progress || {}).count || 0;
    return `LONG JOB, round ${(t.rounds || 0) + 1}: ${mins} of ${Math.round(L.hours * 60)} minutes used, ${fmt(t.calls || 0)} of ${fmt(L.max_calls)} AI calls used, progress so far: ${fmt(pr)}${L.goal ? ` of ${fmt(L.goal)}` : ''} ${L.unit || ''}. This job runs for hours in rounds: do a solid chunk of real work every round (for example read the next 50 records, check them, submit the good ones as leads with task_id), report the running total with task_update progress, and only set status done when the goal is met or there is truly nothing left. Never stop just because one round is finished`;
  }
  async function firstPrompt(m, g, it, task) {
    const hist = await S.logs(m.aid, { cid: m.id, kinds: ['meet'], limit: g.provider === 'groq' ? 12 : 30 });
    const transcript = hist.map((x) => `[${when(x.at)}] ${x.frm}${(x.data || {}).by === 'user' ? ' (owner)' : (x.data || {}).by === 'agent' ? ' (agent)' : ''}: ${B.clip(x.txt, 1200)}`).join('\n');
    if (task) {
      const files = (task.files || []).map((f) => `[${f.id}] ${f.name} (${fmt(f.rows)} rows)`).join('; ');
      return `MEETING SO FAR:\n${transcript || '(empty)'}\n\nYOU ARE WORKING ON TASK [${task.id}] "${task.title}" (from ${task.by.name}, ${roundText(task)}).\nDetails: ${task.detail || '(none)'}\nFiles for it: ${files || 'none'}\nHistory: ${task.history.slice(-10).map((h) => `${when(h.at)} ${h.who}: ${h.what}${h.note ? ' - ' + B.clip(h.note, 300) : ''}`).join(' | ')}\n${task.result ? 'Result so far: ' + B.clip(task.result, 1500) + '\n' : ''}Do the next piece of this work with the tools.\nAnswer ONLY with JSON: {"say": "short progress note for the meeting, or empty", "actions": [{"tool": "name", "args": {}}], "status": "working | done | blocked | waiting", "result": "when done: what you produced"}.\nUse status "done" (with result) when the task is finished, "blocked" (say why) when you cannot go on, "waiting" when you wait for someone. If it belongs to another agent, use task_transfer.`;
    }
    return `MEETING SO FAR:\n${transcript || '(empty)'}\n\n${it.msg.frm} said to you: "${it.msg.txt}"\nReply now as ${g.name}.\nAnswer ONLY with JSON: {"say": "your message to the meeting", "actions": [{"tool": "name", "args": {}}], "next": "what you will keep working on after this reply, or empty when you are finished"}.\nGive actions (max ${LIM.actions}) when you need tools first; leave actions empty when your reply is final.`;
  }
  async function runActions(g, m, it, acts, st) {
    const results = [];
    const ctx = { by: g.name, inside: true, meeting: m.id, depth: it.msg ? (it.msg.depth || 0) + 1 : 1, root: it.msg ? it.msg.root : null, tid: it.tid || null };
    for (const x of acts) {
      const t = TOOL[x.tool]; const t1 = Date.now();
      if (!t || t.outside) { results.push({ tool: x.tool, error: 'There is no such tool.' }); continue; }
      if (t.perm && !canDo(g, t.perm)) { results.push({ tool: x.tool, error: 'The owner has not allowed you to use this tool.' }); continue; }
      try { const r = await t.run(g, x.args && typeof x.args === 'object' ? x.args : {}, ctx); results.push({ tool: x.tool, result: r }); st.used.push(x.tool); await toolLog(g, x.tool, true, Date.now() - t1); }
      catch (e) { results.push({ tool: x.tool, error: e.message }); await toolLog(g, x.tool, false, Date.now() - t1, e.message); }
    }
    return results;
  }
  async function toolLog(g, tool, ok, ms, err) { await S.log(g.aid, null, [{ kind: 'tool', frm: g.name, txt: tool, data: { gid: g.id, ok, ms, err: err ? str(err, 160) : undefined } }]).catch(() => 0); }
  async function step(m, k, it) {
    const cur = await S.get(k); if (!cur) return; it = cur; // it may have been removed (stop, hand-over)
    const g = await getG(it.gid); const task = it.tid ? await getT(it.tid) : null;
    const drop = async (why) => { await S.del(k); await setNow(it.gid, null); if (why) await logMsg(m, SYS, why).catch(() => 0); };
    if (!g || g.paused || g.mode !== 'inside' || !m.members.includes(g.id)) return drop();
    if (m.halt_at && Date.parse(m.halt_at) >= it.at) return drop();
    if (it.tid && (!task || task.owner !== g.id || !LIVE_ST.includes(task.status) || task.status === 'waiting' || task.status === 'blocked')) return drop();
    it.runs = (it.runs || 0) + 1;
    if (it.runs > 4) { // the server was stopped mid-step again and again
      await drop(`${g.name} was cut off ${it.runs - 1} times before it could finish a step, so it stopped${task ? ` work on "${task.title}" (press Continue on the Work tab to try again)` : ''}. Try a smaller piece of work.`);
      if (task) await taskSet(task, 'Arena', 'cut off by the server', 'waiting');
      return;
    }
    await S.put(k, it);
    await setNow(g.id, { doing: task ? `Working on "${task.title}"` : `Answering ${it.msg.frm}`, mid: m.id, tid: it.tid || null });
    const sys = await systemFor(m, g);
    if (!it.st) it.st = { loop: 0, user: await firstPrompt(m, g, it, task), say: '', used: [] };
    const st = it.st; let j;
    try { j = await askModel(g, sys, st.user, 1500); if (task && task.long) await bumpTask(task.id, (x) => { x.calls = (x.calls || 0) + 1; }); }
    catch (e) {
      it.tries = (it.tries || 0) + 1;
      if (e.limit && task && task.long && longLeft(task) > 60000 && it.tries < 80) { // free plans: wait for the limit to reset instead of giving up
        const wait = Math.min(600000, 30000 * it.tries); it.next_at = Date.now() + wait; it.runs--; await S.put(k, it);
        await setNow(g.id, { doing: `Waiting for the ${PROVIDERS[g.provider] ? PROVIDERS[g.provider].name : 'AI'} limit to reset (retry in ${Math.round(wait / 60000) || 1} min)`, mid: m.id, tid: it.tid });
        return;
      }
      if (e.nokey || e.auth || e.big || (e.limit && it.tries >= 3) || it.tries >= 3) {
        await drop(`${g.name} could not ${task ? `work on "${task.title}"` : 'answer'}: ${str(e.message, 200)}`);
        if (task) await taskSet(task, 'Arena', 'blocked: ' + str(e.message, 160), 'blocked');
        return;
      }
      it.next_at = Date.now() + (e.limit ? 20000 : 4000) * it.tries; it.runs--; await S.put(k, it); await setNow(g.id, { doing: `Retrying (${str(e.message, 80)})`, mid: m.id, tid: it.tid || null }); return;
    }
    if (await halted(m.id, it.at)) return drop();
    const acts = Array.isArray(j.actions) ? j.actions.filter((x) => x && x.tool).slice(0, LIM.actions) : [];
    st.say = txt(j.say || j.message || j.reply || '', LIM.msg);
    if (j.next) st.next = str(j.next, 200);
    if (j.status) st.status = str(j.status, 20).toLowerCase(); if (j.result) st.result = txt(j.result, 8000);
    if (acts.length && st.loop < LIM.loops - 1) {
      await setNow(g.id, { doing: `${task ? `"${B.clip(task.title, 40)}": ` : ''}using ${[...new Set(acts.map((x) => x.tool))].join(', ')}`, mid: m.id, tid: it.tid || null });
      const results = await runActions(g, m, it, acts, st);
      if (await halted(m.id, it.at)) return drop();
      st.user += `\n\nYOUR EARLIER DRAFT: ${B.clip(st.say, 600) || '(none)'}\nTOOL RESULTS:\n${JSON.stringify(results).slice(0, g.provider === 'groq' ? 5000 : 14000)}\nNow reply (or ask for more tools), in the same JSON.`;
      st.loop++; it.runs = 0; it.tries = 0;
      if (!(await S.get(k))) return setNow(g.id, null); // removed while working (stopped or handed over)
      await S.put(k, it); return;
    }
    await finish(m, k, it, g, task);
  }
  async function finish(m, k, it, g, task) {
    const st = it.st; const used = [...new Set(st.used)];
    await S.del(k);
    if (task) {
      let t = await getT(task.id); const say = st.say;
      if (say && !/^(done|ok|okay|nothing( to add)?|working( on it)?)\.?$/i.test(say.trim())) {
        const msg = await logMsg(m, { kind: 'agent', gid: g.id, name: g.name }, say, { depth: 1, task: { id: task.id, title: task.title }, tools: used.length ? used : undefined });
        msg.root = msg.id; await dispatch(m, msg, g.id, false);
      }
      t = await getT(task.id);
      if (t && t.owner === g.id && ['done', 'blocked', 'waiting', 'cancelled'].includes(st.status) && LIVE_ST.includes(t.status)) { await taskUpdate({ kind: 'agent', gid: g.id, name: g.name }, g, { task_id: t.id, status: st.status, result: st.result, note: st.status === 'done' ? '' : say }, { meeting: m.id, depth: 1 }); t = await getT(task.id); }
      if (t && t.owner === g.id && OPEN_ST.includes(t.status)) {
        t.rounds = (t.rounds || 0) + 1; t.idle = used.length ? 0 : (t.idle || 0) + 1;
        const idleMax = t.long ? 4 : 2; const stop = t.long ? longStop(t) : (t.rounds >= LIM.taskRounds ? `worked ${t.rounds} rounds` : '');
        if (t.long && t.long.goal && ((t.progress || {}).count || 0) >= t.long.goal) { // goal met
          await S.put('t:' + t.id, t);
          await taskUpdate({ kind: 'agent', gid: g.id, name: g.name }, g, { task_id: t.id, status: 'done', result: `Goal reached: ${fmt(t.progress.count)} ${t.long.unit}.${st.result ? ' ' + st.result : ''}` }, { meeting: m.id, depth: 1 });
        } else if (stop || t.idle >= idleMax) {
          const why = t.idle >= idleMax ? `made no progress in ${idleMax} rounds` : stop;
          t.status = 'waiting'; t.history.push({ at: now(), who: 'Arena', what: 'paused', note: `${g.name} ${why}` }); t.updated_at = now(); await S.put('t:' + t.id, t);
          await logMsg(m, SYS, `${g.name} paused "${t.title}" (${why}). Press Continue on the Work tab, or tell it what to do next.`, { task: { id: t.id, title: t.title } });
        } else {
          if (t.status === 'open') { t.status = 'working'; t.history.push({ at: now(), who: g.name, what: 'started' }); }
          t.updated_at = now(); await S.put('t:' + t.id, t);
          await enqueue(m.id, { gid: g.id, kind: 'task', tid: t.id, next_at: Date.now() + (t.long ? longGap(t) : 1200) });
          if (t.long) await setNow(g.id, { doing: `"${B.clip(t.title, 40)}": ${fmt((t.progress || {}).count || 0)}${t.long.goal ? ' / ' + fmt(t.long.goal) : ''} ${t.long.unit || 'done'} so far - next round in ${Math.round(longGap(t) / 1000)} s`, mid: m.id, tid: t.id });
        }
      }
    } else {
      let say = st.say;
      if (!say) say = used.length ? `Done (${used.join(', ')}).` : 'I have nothing to add.';
      const msg = await logMsg(m, { kind: 'agent', gid: g.id, name: g.name }, say, { reply_to: it.msg.id, depth: (it.msg.depth || 0) + 1, root: it.msg.root, tools: used.length ? used : undefined });
      await S.put('g:' + g.id, Object.assign(await getG(g.id) || g, { used_at: now(), msgs: (g.msgs || 0) + 1 }));
      await dispatch(m, msg, g.id, false);
      const hasOpen = (await tasksOf(m.aid)).some((t) => t.owner === g.id && OPEN_ST.includes(t.status) && t.mid === m.id);
      if (st.next && !hasOpen) await taskCreate({ kind: 'agent', gid: g.id, name: g.name }, g, m.aid, { title: st.next, detail: `${it.msg.frm} asked in the meeting: "${B.clip(it.msg.txt, 800)}"\nMy reply: "${B.clip(say, 600)}"`, meeting_id: m.id }, { quiet: true });
    }
    const tt = task ? await getT(task.id) : null;
    if (!(tt && tt.long && OPEN_ST.includes(tt.status) && tt.owner === g.id)) await setNow(g.id, null);
  }

  // =====================================================================
  // TASKS (kv "t:<id>"): agents and the owner give each other work, hand it over and track it.
  // =====================================================================
  const OPEN_ST = ['open', 'working']; const LIVE_ST = ['open', 'working', 'waiting', 'blocked']; const TASK_ST = ['open', 'working', 'waiting', 'blocked', 'done', 'cancelled'];
  const getT = async (tid) => (ID.t.test(String(tid)) ? S.get('t:' + tid) : null);
  async function tasksOf(aid) { return (await S.list('t:')).map((x) => x[1]).filter((t) => t && t.aid === aid).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)); }
  async function findAgent(aid, v, self) {
    const s = str(v, 80).replace(/^@/, ''); if (!s) return null;
    if (self && /^(me|myself|self|you)$/i.test(s)) return self;
    const list = await agentsOf(aid); const f = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
    const hit = list.find((x) => x.id === s) || list.find((x) => x.name.toLowerCase() === s.toLowerCase()) || list.find((x) => f(x.name) === f(s));
    if (!hit) throw bad(404, `There is no agent called "${s}". Agents: ${list.map((x) => x.name).join(', ') || 'none yet'}.`);
    return hit;
  }
  async function taskMeeting(aid, gid, mid) {
    const M = await meetingsOf(aid);
    return M.find((m) => m.id === mid && m.members.includes(gid)) || M.find((m) => m.members.includes(gid)) || M.find((m) => m.id === mid) || M[0] || null;
  }
  async function filesFor(aid, ids) {
    const out = [];
    for (const id of (Array.isArray(ids) ? ids : ids ? [ids] : []).slice(0, 10)) { const f = await getF(id); if (!f || f.aid !== aid) throw bad(404, `The file ${str(id, 20)} was not found.`); out.push({ id: f.id, name: f.name, rows: f.rows }); }
    return out;
  }
  const taskView = (t, names) => ({ id: t.id, title: t.title, detail: t.detail || '', status: t.status, owner_id: t.owner, owner: names[t.owner] || '(removed agent)', created_by: t.by.name, created_by_id: t.by.gid || null, meeting_id: t.mid, files: t.files || [], result: t.result || '', rounds: t.rounds || 0, long: t.long || null, progress: t.progress || null, calls: t.calls || 0, history: (t.history || []).slice(-20), created_at: t.created_at, updated_at: t.updated_at });
  const namesOf = async (aid) => Object.fromEntries((await agentsOf(aid)).map((g) => [g.id, g.name]));
  async function taskSet(t, who, note, status) { const x = await getT(t.id); if (!x) return; x.status = status; x.history.push({ at: now(), who, what: status, note: str(note, 300) }); x.updated_at = now(); await S.put('t:' + x.id, x); }
  async function dropTaskItems(tid) { for (const [k, x] of await S.list('mq:')) if (x && x.tid === tid) await S.del(k); }
  async function wakeTask(t, o) {
    const g = await getG(t.owner); if (!g || g.paused) return;
    t.rounds = 0; t.idle = 0; if (!OPEN_ST.includes(t.status)) t.status = 'open';
    if (t.long && (longLeft(t) <= 0 || (t.calls || 0) >= t.long.max_calls)) { t.long.started_at = now(); t.long.until = new Date(Date.now() + t.long.hours * 3600000).toISOString(); t.calls = 0; }
    if (g.mode === 'inside') {
      const m = await getM(t.mid); if (!m || !m.members.includes(g.id)) { await S.put('t:' + t.id, t); return; }
      await S.put('t:' + t.id, t); await dropTaskItems(t.id);
      await enqueue(m.id, { gid: g.id, kind: 'task', tid: t.id });
      if (!(o && o.noKick)) keepAlive(pump(m.id).catch(() => 0));
    } else {
      t.seen = false; await S.put('t:' + t.id, t);
      keepAlive(webhook(t.aid, 'task.assigned', { task: { id: t.id, title: t.title, detail: t.detail, from: t.by.name }, for: [g.name] }));
    }
  }
  // T71 long jobs: a task that keeps going for hours (time limit + AI-call budget + optional goal), paced evenly
  function longOf(a) {
    const h = Number(a.long_hours); if (!(h > 0)) return null;
    const hours = Math.min(LIM.longHours, Math.max(0.25, Math.round(h * 4) / 4));
    const goal = a.goal == null || a.goal === '' ? null : int(a.goal, 1, 1e7, null);
    return { hours, goal, unit: str(a.goal_unit, 30) || 'leads', max_calls: int(a.max_calls, 10, LIM.longCalls, 300), started_at: now(), until: new Date(Date.now() + hours * 3600000).toISOString() };
  }
  const longLeft = (t) => (t.long ? Date.parse(t.long.until) - Date.now() : 0);
  function longStop(t) {
    const L = t.long; if (!L) return '';
    if (longLeft(t) <= 0) return `reached its time limit (${L.hours} h)`;
    if ((t.calls || 0) >= L.max_calls) return `used its budget of ${fmt(L.max_calls)} AI calls`;
    if ((t.rounds || 0) >= LIM.longRounds) return `worked ${fmt(t.rounds)} rounds`;
    return '';
  }
  const longGap = (t) => Math.max(1200, Math.min(120000, Math.round((t.long.hours * 3600000) / t.long.max_calls) - 2500)); // spread the calls over the time
  async function bumpTask(tid, f) { const t = await getT(tid); if (!t) return null; f(t); await S.put('t:' + t.id, t); return t; }
  async function taskCreate(by, self, aid, a, o) {
    o = o || {};
    const title = str(a.title, 140); if (!title) throw bad(400, 'Give the task a title.');
    let T = await tasksOf(aid);
    if (T.length >= LIM.tasks) { for (const x of T.filter((t) => !LIVE_ST.includes(t.status)).slice(-50)) await S.del('t:' + x.id); T = await tasksOf(aid); if (T.length >= LIM.tasks) throw bad(400, `There are ${LIM.tasks} open tasks. Finish or cancel some first.`); }
    const owner = a.assign_to ? await findAgent(aid, a.assign_to, self) : self;
    if (!owner) throw bad(400, 'Say who should do it: assign_to = the agent\'s name.');
    if (owner.aid !== aid) throw bad(400, 'That agent is in another Arena.');
    const files = await filesFor(aid, a.file_ids);
    const m = await taskMeeting(aid, owner.id, a.meeting_id || o.meeting);
    const t = { id: rid('t'), aid, mid: m ? m.id : null, title, detail: txt(a.detail, 4000), status: 'open', owner: owner.id, by: { kind: by.kind, gid: by.gid || null, name: by.name }, files, result: '', rounds: 0, idle: 0, seen: owner.mode === 'inside', history: [{ at: now(), who: by.name, what: owner.id === by.gid ? 'took it on' : `gave it to ${owner.name}`, note: '' }], created_at: now(), updated_at: now() };
    const L = longOf(a); if (L) { t.long = L; t.progress = { count: 0, note: '', at: null }; t.calls = 0; t.history[0].note = `long job: up to ${L.hours} h, ${fmt(L.max_calls)} AI calls${L.goal ? `, goal ${fmt(L.goal)} ${L.unit}` : ''}`; }
    await S.put('t:' + t.id, t);
    if (m && !o.quiet) await logMsg(m, { kind: by.kind, gid: by.gid || null, name: by.name }, owner.id === by.gid ? `Started a task: "${title}"` : `Gave ${owner.name} a task: "${title}"${t.detail ? ' - ' + B.clip(t.detail, 300) : ''}`, { task: { id: t.id, title, to: owner.name }, depth: 1 });
    await act(aid, { kind: 'act', frm: by.name, txt: owner.id === by.gid ? `${by.name} started the task "${title}".` : `${by.name} gave ${owner.name} the task "${title}".` });
    await wakeTask(t);
    return t;
  }
  async function taskTransfer(by, self, a, o) {
    const t = await getT(a.task_id); if (!t || (self && t.aid !== self.aid) || (o && o.aid && t.aid !== o.aid)) throw bad(404, 'That task was not found. See task_list.');
    const names = await namesOf(t.aid);
    if (by.kind === 'agent' && t.owner !== by.gid && t.by.gid !== by.gid) throw bad(403, `Only ${names[t.owner] || 'the agent holding it'} (who holds this task) or whoever gave it can hand it over.`);
    if (!LIVE_ST.includes(t.status)) throw bad(400, `This task is ${t.status}. Create a new task instead.`);
    const to = await findAgent(t.aid, a.to, self); if (!to) throw bad(400, 'Say who gets it: to = the agent\'s name.');
    if (to.id === t.owner) throw bad(400, `${to.name} already has this task.`);
    const from = names[t.owner] || 'nobody'; const note = txt(a.note, 2000);
    await dropTaskItems(t.id);
    t.files = (t.files || []).concat((await filesFor(t.aid, a.file_ids)).filter((f) => !(t.files || []).some((x) => x.id === f.id)));
    t.owner = to.id; t.status = 'open'; const m = await taskMeeting(t.aid, to.id, t.mid); t.mid = m ? m.id : t.mid;
    t.history.push({ at: now(), who: by.name, what: `handed it from ${from} to ${to.name}`, note }); t.updated_at = now(); t.seen = to.mode === 'inside';
    await S.put('t:' + t.id, t);
    if (m) await logMsg(m, { kind: by.kind, gid: by.gid || null, name: by.name }, `Handed "${t.title}" ${by.gid === self?.id && from === by.name ? '' : `from ${from} `}to ${to.name}${note ? ': ' + B.clip(note, 400) : ''}`, { task: { id: t.id, title: t.title, to: to.name, from }, depth: 1 });
    await act(t.aid, { kind: 'act', frm: by.name, txt: `${by.name} handed the task "${t.title}" from ${from} to ${to.name}.` });
    await wakeTask(t);
    return { ok: true, task: taskView(t, names) };
  }
  async function taskUpdate(by, self, a, ctx) {
    const t = await getT(a.task_id); if (!t || (self && t.aid !== self.aid) || (ctx && ctx.aid && t.aid !== ctx.aid)) throw bad(404, 'That task was not found. See task_list.');
    const names = await namesOf(t.aid);
    const status = a.status ? str(a.status, 20).toLowerCase() : '';
    if (status && !TASK_ST.includes(status)) throw bad(400, 'status is one of: ' + TASK_ST.join(', ') + '.');
    if (by.kind === 'agent' && t.owner !== by.gid && !(t.by.gid === by.gid && status === 'cancelled')) throw bad(403, `This task is held by ${names[t.owner] || 'another agent'}. Only they can update it (whoever gave it can cancel it).`);
    const note = txt(a.note, 2000); const result = a.result != null ? txt(a.result, 8000) : '';
    const files = await filesFor(t.aid, a.file_ids);
    const was = t.status;
    if (status) t.status = status;
    if (result) t.result = result;
    if (a.progress != null && a.progress !== '') { t.progress = Object.assign(t.progress || {}, { count: int(a.progress, 0, 1e9, 0), note: note ? B.clip(note, 200) : ((t.progress || {}).note || ''), at: now() }); }
    if (files.length) t.files = (t.files || []).concat(files.filter((f) => !(t.files || []).some((x) => x.id === f.id)));
    if (by.gid && by.gid === t.owner) t.seen = true;
    t.history.push({ at: now(), who: by.name, what: status ? (status === was ? 'note' : status) : 'note', note: note || (result ? B.clip(result, 300) : '') }); t.updated_at = now();
    await S.put('t:' + t.id, t);
    const m = await getM(t.mid);
    if (status && status !== was && m) {
      const owner = names[t.owner] || '';
      let line = '';
      if (status === 'done') line = `Finished "${t.title}"${t.result ? ': ' + B.clip(t.result, 400) : ''}`;
      else if (status === 'blocked') line = `Blocked on "${t.title}"${note ? ': ' + B.clip(note, 300) : ''}`;
      else if (status === 'cancelled') line = `Cancelled "${t.title}"${note ? ': ' + B.clip(note, 300) : ''}`;
      if (line) {
        const msg = await logMsg(m, { kind: by.kind, gid: by.gid || null, name: by.name }, line, { task: { id: t.id, title: t.title, status }, depth: (ctx && ctx.depth) || 1 });
        msg.root = msg.id;
        if (t.by.gid && t.by.gid !== by.gid && ['done', 'blocked'].includes(status)) await dispatch(m, msg, by.gid, false, [t.by.gid]); // tell whoever gave it
        if (t.by.kind === 'user' && ['done', 'blocked'].includes(status)) keepAlive(notify('Arena: task ' + status, `${owner || by.name}: "${t.title}" is ${status}.`));
        keepAlive(webhook(t.aid, 'task.updated', { task: { id: t.id, title: t.title, status, by: by.name } }));
      }
      if (status === 'done' || status === 'cancelled') await dropTaskItems(t.id);
      if (OPEN_ST.includes(status) && !OPEN_ST.includes(was) && !(ctx && ctx.tid === t.id)) await wakeTask(t); // continue
    }
    return { ok: true, task: taskView(await getT(t.id), names) };
  }
  async function taskList(aid, g, a) {
    const names = await namesOf(aid); const scope = str(a.scope, 10) || 'mine';
    let T = await tasksOf(aid);
    if (a.agent) { const x = await findAgent(aid, a.agent, g); T = T.filter((t) => t.owner === x.id); }
    else if (scope === 'mine' && g) T = T.filter((t) => t.owner === g.id || t.by.gid === g.id);
    if (scope !== 'all' && !a.include_done) T = T.filter((t) => LIVE_ST.includes(t.status));
    return { tasks: T.slice(0, 60).map((t) => taskView(t, names)) };
  }

  // =====================================================================
  // FILES (kv "f:<id>" + bin "fb:<id>"): agents and the owner send each other CSV files.
  // =====================================================================
  const getF = async (fid) => (ID.f.test(String(fid)) ? S.get('f:' + fid) : null);
  async function filesOf(aid) { return (await S.list('f:')).map((x) => x[1]).filter((f) => f && f.aid === aid).sort((a, b) => (a.at < b.at ? 1 : -1)); }
  function csvParse(text, maxRows) {
    const s = String(text || '').replace(/^\uFEFF/, ''); const rows = []; let row = []; let cell = ''; let q = false;
    const delim = (() => { const first = s.slice(0, s.indexOf('\n') >= 0 ? s.indexOf('\n') : s.length); const c = (ch) => first.split(ch).length; return c(';') > c(',') && c(';') > c('\t') ? ';' : c('\t') > c(',') ? '\t' : ','; })();
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"' && cell === '') { q = true; continue; }
      if (ch === delim) { row.push(cell); cell = ''; continue; }
      if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; if (rows.length > maxRows) break; continue; }
      cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); if (row.some((x) => x !== '')) rows.push(row); }
    const head = (rows.shift() || []).map((h, i) => str(h, 60) || 'column_' + (i + 1));
    return { cols: head, rows };
  }
  const csvCell = (v) => { const s = String(v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v)); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
  const csvOf = (cols, rows) => [cols.map(csvCell).join(',')].concat(rows.map((r) => cols.map((c, i) => csvCell(r[i])).join(','))).join('\n') + '\n';
  const REC_COLS = ['name', 'title', 'company', 'email', 'linkedin', 'website', 'domain', 'location', 'industry', 'score', 'tier', 'status', 'record_id'];
  async function fileBuild(aid, a, self) {
    if (a.file_id) { const f = await getF(a.file_id); if (!f || f.aid !== aid) throw bad(404, 'That file was not found.'); const b = await S.getBin('fb:' + f.id); return { name: f.name, ...csvParse(b ? b.toString('utf8') : '', LIM.fileRows) }; }
    if (a.from_records && typeof a.from_records === 'object') {
      const fr = a.from_records; const lim = int(fr.limit, 1, 20000, 500); const rows = []; const stl = ST_GROUPS[fr.status] || ST_GROUPS.pool;
      for (let off = int(fr.offset, 0, 1e7, 0); rows.length < lim;) { const r = await S.find(aid, { st: stl, q: str(fr.q, 80), tier: '', offset: off, limit: Math.min(500, lim - rows.length) }); for (const x of r.rows) { const c = card(x); rows.push([c.name, c.title, c.company, c.email, c.linkedin, c.website, c.domain, c.location, c.industry, c.score, c.tier, c.st, c.rk]); } if (r.rows.length < 500) break; off += 500; }
      return { name: 'records', cols: REC_COLS, rows };
    }
    if (Array.isArray(a.rows)) {
      if (a.rows.length > LIM.fileRows) throw bad(413, `A file can have up to ${fmt(LIM.fileRows)} rows.`);
      if (a.rows.every((r) => Array.isArray(r))) { const cols = Array.isArray(a.columns) && a.columns.length ? a.columns.map((c) => str(c, 60)) : (a.rows[0] || []).map((_, i) => 'column_' + (i + 1)); return { cols, rows: a.rows }; }
      const cols = []; for (const r of a.rows.slice(0, 2000)) if (r && typeof r === 'object') for (const k of Object.keys(r)) if (!cols.includes(k) && cols.length < 80) cols.push(k);
      return { cols: cols.map((c) => str(c, 60)), rows: a.rows.filter((r) => r && typeof r === 'object').map((r) => cols.map((c) => r[c])) };
    }
    if (typeof a.csv === 'string' && a.csv.trim()) { if (Buffer.byteLength(a.csv) > LIM.fileBytes) throw bad(413, 'That CSV is bigger than 4 MB. Split it.'); return csvParse(a.csv, LIM.fileRows); }
    throw bad(400, 'Send the data: csv (CSV text), rows (a list of objects), from_records ({status, q, limit}) or file_id (to forward a file).');
  }
  const fileView = (f, names, gid) => ({ id: f.id, name: f.name, rows: f.rows, columns: (f.cols || []).slice(0, 30), size: f.size, from: f.by.name, from_id: f.by.gid || null, to: f.all ? 'everyone' : (f.to || []).map((x) => names[x] || '?'), to_ids: f.to || [], note: f.note || '', task_id: f.tid || null, at: f.at, new: gid ? !(f.read_by || []).includes(gid) && f.by.gid !== gid : undefined, download: '/api/arena/agent/files/' + f.id + '/csv' });
  async function fileSend(by, self, aid, a, ctx) {
    ctx = ctx || {};
    const d = await fileBuild(aid, a, self);
    if (!d.cols.length) throw bad(400, 'The file has no columns.');
    if (d.rows.length > LIM.fileRows) throw bad(413, `A file can have up to ${fmt(LIM.fileRows)} rows.`);
    const body = csvOf(d.cols, d.rows); if (Buffer.byteLength(body) > LIM.fileBytes) throw bad(413, 'The file would be bigger than 4 MB. Send fewer rows.');
    let name = str(a.name, 80).replace(/[^\w .()-]+/g, '-') || d.name || 'data'; if (!/\.csv$/i.test(name)) name += '.csv';
    const toRaw = Array.isArray(a.to) ? a.to : a.to ? String(a.to).split(/\s*,\s*/) : [];
    const all = toRaw.some((x) => /^@?(all|everyone|team)$/i.test(String(x)));
    const to = []; if (!all) for (const x of toRaw.slice(0, 20)) { const g = await findAgent(aid, x, self); if (g && g.id !== by.gid && !to.includes(g.id)) to.push(g.id); }
    const task = a.task_id ? await getT(a.task_id) : null; if (a.task_id && (!task || task.aid !== aid)) throw bad(404, 'That task was not found.');
    let F = await filesOf(aid); if (F.length >= LIM.files) for (const x of F.slice(LIM.files - 20)) { await S.del('f:' + x.id); await S.putBin('fb:' + x.id, Buffer.alloc(0)); }
    const names = await namesOf(aid);
    const m = (ctx.meeting && await getM(ctx.meeting)) || (a.meeting_id && await getM(a.meeting_id)) || (task && await getM(task.mid)) || await taskMeeting(aid, to[0] || (self && self.id), null);
    const f = { id: rid('f'), aid, name, by: { kind: by.kind, gid: by.gid || null, name: by.name }, to, all, note: txt(a.note, 1000), rows: d.rows.length, cols: d.cols.slice(0, 80), size: Buffer.byteLength(body), tid: task ? task.id : null, mid: m ? m.id : null, at: now(), read_by: [] };
    await S.putBin('fb:' + f.id, Buffer.from(body, 'utf8')); await S.put('f:' + f.id, f);
    if (task) { const t = await getT(task.id); t.files = (t.files || []).concat([{ id: f.id, name, rows: f.rows }]); t.history.push({ at: now(), who: by.name, what: `attached ${name}`, note: '' }); t.updated_at = now(); await S.put('t:' + t.id, t); }
    const toNames = all ? 'everyone' : to.map((x) => names[x]).join(', ');
    if (m) {
      const msg = await logMsg(m, { kind: by.kind, gid: by.gid || null, name: by.name }, `Sent ${name} (${fmt(f.rows)} rows${toNames ? ' to ' + toNames : ''})${f.note ? ': ' + B.clip(f.note, 400) : ''}`, { file: { id: f.id, name, rows: f.rows }, depth: ctx.depth || (by.kind === 'user' ? 0 : 1), root: ctx.root || null });
      if (!msg.root) msg.root = msg.id;
      const wake = []; const direct = [];
      for (const gid of (all ? (await agentsOf(aid)).filter((x) => x.id !== by.gid).map((x) => x.id) : to)) { if (task && task.owner === gid) wake.push(gid); else direct.push(gid); }
      if (wake.length) { const t = await getT(task.id); if (!(ctx.tid === t.id)) await wakeTask(t); }
      if (direct.length) await dispatch(m, msg, by.gid || null, by.kind === 'user', direct);
    }
    await act(aid, { kind: 'act', frm: by.name, txt: `${by.name} sent the file ${name} (${fmt(f.rows)} rows)${toNames ? ' to ' + toNames : ''}.` });
    keepAlive(webhook(aid, 'file.sent', { file: { id: f.id, name, rows: f.rows }, from: by.name, to: all ? ['everyone'] : to.map((x) => names[x]) }));
    return { ok: true, file: fileView(f, names) };
  }
  async function fileRows(f) { const b = await S.getBin('fb:' + f.id); return csvParse(b ? b.toString('utf8') : '', LIM.fileRows); }
  async function fileRead(g, a) {
    const f = await getF(a.file_id); if (!f || f.aid !== g.aid) throw bad(404, 'That file was not found. See file_list.');
    const d = await fileRows(f); const q = str(a.q, 80).toLowerCase();
    const list = q ? d.rows.filter((r) => r.join(' ').toLowerCase().includes(q)) : d.rows;
    const off = int(a.offset, 0, 1e7, 0); const lim = int(a.limit, 1, 500, 100);
    if (!(f.read_by || []).includes(g.id)) { f.read_by = (f.read_by || []).concat([g.id]); await S.put('f:' + f.id, f); }
    return { file_id: f.id, name: f.name, from: f.by.name, note: f.note || '', columns: d.cols, total: list.length, offset: off, rows: list.slice(off, off + lim).map((r) => Object.fromEntries(d.cols.map((c, i) => [c, r[i] == null ? '' : r[i]]))), more: off + lim < list.length };
  }
  async function fileImport(by, aid, fid) {
    const f = await getF(fid); if (!f || f.aid !== aid) throw bad(404, 'That file was not found.');
    const d = await fileRows(f); const out = { added: 0, merged: 0, skipped: 0 };
    const objs = d.rows.map((r) => Object.fromEntries(d.cols.map((c, i) => [c === 'record_id' ? '_rk' : c, r[i] == null ? '' : r[i]])));
    for (let i = 0; i < objs.length; i += LIM.rowsPerChunk) { const r = await importRows(aid, objs.slice(i, i + LIM.rowsPerChunk), f.name); out.added += r.added || 0; out.merged += r.merged || 0; out.skipped += r.skipped || 0; if (r.full) { out.full = true; break; } }
    const files = (await S.get('files:' + aid)) || []; files.push({ name: f.name, rows: f.rows, added: out.added, at: now(), by: by.name }); await S.put('files:' + aid, files.slice(-20));
    const { total } = await countsOf(aid);
    await act(aid, { kind: 'system', frm: by.name, txt: `${by.name} added the file "${f.name}" to the records: ${fmt(f.rows)} rows, ${fmt(out.added)} new after merging duplicates. The pool now has ${fmt(total)} records.` });
    return Object.assign(out, { rows: f.rows, total });
  }

  // =====================================================================
  // PEEK: what every agent is doing right now.
  // =====================================================================
  async function teamStatus(aid, who, self) {
    const G = await agentsOf(aid); const M = await meetingsOf(aid); const T = await tasksOf(aid); const names = Object.fromEntries(G.map((g) => [g.id, g.name]));
    const q = (await S.list('mq:')).map((x) => x[1]).filter((x) => x && x.gid); const w = (await S.list(`mw:${aid}:`)).map(([k]) => k.split(':')[2]);
    const tl = await S.logs(aid, { kinds: ['tool'], limit: 400 });
    const one = who ? await findAgent(aid, who, self) : null;
    const out = [];
    for (const g of G) {
      if (one && g.id !== one.id) continue;
      const n = await S.get('now:' + g.id); const mine = q.filter((x) => x.gid === g.id);
      const online = g.mode === 'inside' ? !g.paused : !!(g.seen_at && Date.now() - Date.parse(g.seen_at) < 3 * 60000);
      const open = T.filter((t) => t.owner === g.id && LIVE_ST.includes(t.status));
      let doing = n && n.doing ? n.doing : '';
      if (!doing && mine.length) doing = mine.some((x) => (x.next_at || 0) > Date.now() && x.tries) ? 'Retrying after an error' : 'Waiting for its turn';
      if (!doing && g.mode === 'outside') { const k = w.filter((x) => x === g.id).length; doing = k ? `${k} message${k === 1 ? '' : 's'} waiting for its reply` : online ? 'Connected, nothing waiting' : g.seen_at ? 'Not connected right now' : 'Never connected'; }
      if (!doing) doing = g.paused ? 'Paused by the owner' : open.some((t) => t.status === 'blocked') ? 'Blocked' : 'Idle';
      const row = { id: g.id, name: g.name, role: g.role || '', mode: g.mode, paused: !!g.paused, online, doing, doing_at: n ? n.at : null, busy: !!(n && n.doing) || mine.length > 0, queue: mine.length, waiting_replies: w.filter((x) => x === g.id).length, seen_at: g.seen_at || null, used_at: g.used_at || null,
        meetings: M.filter((m) => m.members.includes(g.id)).map((m) => m.name), tasks: open.map((t) => ({ id: t.id, title: t.title, status: t.status, from: t.by.name })), done_tasks: T.filter((t) => t.owner === g.id && t.status === 'done').length,
        last_tools: tl.filter((x) => (x.data || {}).gid === g.id).slice(-6).reverse().map((x) => ({ tool: x.txt, ok: (x.data || {}).ok !== false, at: x.at })) };
      if (one) {
        row.task_written_by_owner = g.task || '';
        row.all_tasks = T.filter((t) => t.owner === g.id || t.by.gid === g.id).slice(0, 15).map((t) => taskView(t, names));
        const said = (await S.logs(aid, { kinds: ['meet'], limit: 200 })).filter((x) => (x.data || {}).gid === g.id).slice(-6);
        row.recent_messages = said.map((x) => ({ at: x.at, text: B.clip(x.txt, 500) }));
        row.files_sent = (await filesOf(aid)).filter((f) => f.by.gid === g.id).slice(0, 8).map((f) => ({ id: f.id, name: f.name, rows: f.rows, at: f.at }));
      }
      out.push(row);
    }
    return { agents: out, at: now() };
  }
  async function recoverTasks(aid) { // open work whose queue item was lost (server stopped): queue it again
    const T = (await S.list('t:')).map((x) => x[1]).filter((t) => t && (!aid || t.aid === aid) && OPEN_ST.includes(t.status));
    if (!T.length) return 0;
    const q = (await S.list('mq:')).map((x) => x[1]).filter(Boolean); let n = 0;
    for (const t of T) {
      if (q.some((x) => x.tid === t.id) || Date.now() - Date.parse(t.updated_at) < 90000) continue;
      const g = await getG(t.owner); const m = await getM(t.mid);
      if (!g || g.paused || g.mode !== 'inside' || !m || !m.members.includes(g.id) || (m.halt_at && Date.parse(m.halt_at) >= Date.parse(t.updated_at))) continue;
      await enqueue(m.id, { gid: g.id, kind: 'task', tid: t.id }); n++;
    }
    return n;
  }

  // outside agents: read and say
  async function readForAgent(g, a) {
    const ms = (await memberMeetings(g)).filter((m) => !a.meeting_id || m.id === a.meeting_id);
    const mids = new Set(ms.map((m) => m.id)); const names = Object.fromEntries(ms.map((m) => [m.id, m.name]));
    const after = int(a.after, 0, 1e15, 0); const wait = int(a.wait, 0, 25, 0); const t0 = Date.now();
    let msgs = []; let pend = []; let T = []; let newT = [];
    for (;;) {
      const raw = await S.logs(g.aid, { after, kinds: ['meet'], limit: after ? 200 : 30 });
      msgs = raw.filter((x) => mids.has(x.cid));
      pend = (await S.list(`mw:${g.aid}:${g.id}:`)).map((x) => x[1]).filter((x) => x && mids.has(x.mid));
      T = (await tasksOf(g.aid)).filter((t) => t.owner === g.id && LIVE_ST.includes(t.status));
      newT = T.filter((t) => !t.seen && OPEN_ST.includes(t.status));
      if (!wait || msgs.some((x) => (x.data || {}).gid !== g.id) || pend.length || newT.length || Date.now() - t0 > wait * 1000) break;
      await sleep(1500);
    }
    for (const t of newT) { const x = await getT(t.id); if (x) { x.seen = true; await S.put('t:' + x.id, x); } } // delivered once in "pending"; it stays in "tasks"
    await touch(g);
    const an = await namesOf(g.aid);
    const newF = (await filesOf(g.aid)).filter((f) => (f.all || (f.to || []).includes(g.id)) && f.by.gid !== g.id && !(f.read_by || []).includes(g.id)).slice(0, 10);
    const cursor = msgs.length ? msgs[msgs.length - 1].id : after;
    const pending = pend.sort((x, y) => x.at - y.at).map((x) => ({ kind: 'message', msg_id: x.msg.id, meeting_id: x.mid, meeting: names[x.mid], from: x.msg.frm, text: x.msg.txt, asked_at: new Date(x.at).toISOString() }))
      .concat(newT.map((t) => ({ kind: 'task', task_id: t.id, title: t.title, detail: t.detail || '', from: t.by.name, files: t.files || [], meeting_id: t.mid, asked_at: t.updated_at, history: (t.history || []).slice(-3) })));
    const tip = [pend.length ? 'Answer each pending message with meeting_say and reply_to = its msg_id.' : '', newT.length ? 'New task(s) for you: do them, with task_update (status working, then done + result); task_transfer hands one to another agent.' : '', newF.length ? 'Files were sent to you: read them with file_read.' : '', 'Then call meeting_read again (wait=25) and keep looping: the owner and the other agents may need you at any time.'].filter(Boolean).join(' ');
    return { cursor, meetings: ms.map((m) => ({ id: m.id, name: m.name })), messages: msgs.map((x) => Object.assign(view(x), { meeting: names[x.cid], mine: (x.data || {}).gid === g.id })), pending,
      tasks: T.map((t) => ({ id: t.id, title: t.title, status: t.status, from: t.by.name, files: t.files || [], updated_at: t.updated_at })),
      new_files: newF.map((f) => fileView(f, an, g.id)), tip };
  }
  async function agentSays(g, a) {
    const ms = await memberMeetings(g); if (!ms.length) throw bad(403, 'You are not in any meeting yet. Ask the owner to add you to one.');
    const reply = str(a.reply_to, 30);
    let w = null;
    if (reply) { const hit = (await S.list(`mw:${g.aid}:${g.id}:`)).find(([, x]) => x && x.msg && x.msg.id === reply); if (hit) w = { k: hit[0], it: hit[1] }; }
    const m = (w && ms.find((x) => x.id === w.it.mid)) || ms.find((x) => x.id === a.meeting_id) || (ms.length === 1 ? ms[0] : null);
    if (!m) throw bad(400, 'You are in more than one meeting: send meeting_id, or reply_to a pending message.');
    if (a.skip) { if (w) await S.del(w.k); await touch(g); return { ok: true, skipped: !!w }; }
    const text = txt(a.text, LIM.msg); if (!text) throw bad(400, 'Send some text.');
    if (reply && !w) { /* answering something already answered or not addressed to you: still post it */ }
    const msg = await logMsg(m, { kind: 'agent', gid: g.id, name: g.name }, text, { reply_to: reply || null, depth: w ? (w.it.msg.depth || 0) + 1 : 1, root: w ? w.it.msg.root : null });
    if (!msg.root) msg.root = msg.id;
    if (w) await S.del(w.k); else for (const [k, x] of await S.list(`mw:${g.aid}:${g.id}:${m.id}:`)) if (x) await S.del(k);
    const to = await dispatch(m, msg, g.id, false);
    await touch(g, true);
    if (to.length) keepAlive(pump(m.id).catch(() => 0));
    return { ok: true, msg_id: msg.id, meeting_id: m.id, asked: to };
  }
  async function touch(g, said) { const cur = await getG(g.id); if (!cur) return; const t = Date.now(); if (!said && cur.seen_at && t - Date.parse(cur.seen_at) < 30000) return; cur.seen_at = now(); if (said) { cur.used_at = now(); cur.msgs = (cur.msgs || 0) + 1; } await S.put('g:' + g.id, cur); }

  // ---------------- gates ----------------
  const badKeys = new Map();
  async function gate(req, res, o) {
    o = o || {};
    const L = leads(); if (!L || !L.arena) { res.status(503).json({ error: 'The Arena is starting up. Try again in a moment.' }); return null; }
    const w = await L.arena.who(req);
    if (!w || w.bad || w.kind === 'ai') { res.status(401).json({ error: 'Sign in first.' }); return null; }
    if (w.kind === 'admin' && w.locked) { res.status(423).json({ locked: true, error: 'Enter your code to open the Arena.' }); return null; }
    if (w.kind === 'worker' && w.denied) { res.status(403).json({ denied: true, error: 'The admin has not switched on the Arena for you.' }); return null; }
    if (o.admin && w.kind !== 'admin') { res.status(403).json({ error: 'Only the admin can change this.' }); return null; }
    await ensure();
    return w;
  }
  const keyOf = (req) => String(req.params && req.params.key && /^fda_/.test(req.params.key) ? req.params.key : '') || String(req.headers['x-arena-key'] || '').trim() || (String(req.headers.authorization || '').match(/^Bearer\s+(fda_\S+)/) || [])[1] || '';
  async function agentByKey(req) {
    const key = keyOf(req);
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
    const f = badKeys.get(ip); if (f && f.n >= 10 && Date.now() - f.at < 15 * 60000) return { status: 429, error: 'Too many wrong keys. Try again in 15 minutes.' };
    if (key && /^fda_[A-Za-z0-9_-]{20,80}$/.test(key)) {
      await ensure();
      const k = await S.get('agkey:' + sha(key)); const g = k && await getG(k.gid);
      if (g && g.key && safeEq(g.key.hash, sha(key))) { if (g.paused) return { status: 403, error: `${g.name} is paused by the owner.` }; return { g }; }
    }
    badKeys.set(ip, { n: (f && Date.now() - f.at < 15 * 60000 ? f.n : 0) + 1, at: Date.now() });
    return { status: 401, error: key ? 'That agent key is not valid (it may have been replaced or the agent deleted).' : 'Send your agent key as "Authorization: Bearer fda_..." (or an X-Arena-Key header).' };
  }
  async function keyGate(req, res) { const r = await agentByKey(req); if (r.g) return r.g; res.status(r.status).json({ error: r.error }); return null; }

  // ---------------- views ----------------
  const agentView = (g) => ({ id: g.id, aid: g.aid, name: g.name, role: g.role || '', task: g.task || '', mode: g.mode, provider: g.provider || null, model: g.model || null, perms: Object.assign({ icp: true, review: true, web: true }, g.perms || {}), color: g.color || 0, paused: !!g.paused, key_last4: g.key ? g.key.last4 : '', key_at: g.key ? g.key.at : null, created_at: g.created_at, created_by: g.created_by || '', seen_at: g.seen_at || null, used_at: g.used_at || null, msgs: g.msgs || 0 });
  const meetingView = (m) => ({ id: m.id, aid: m.aid, name: m.name, members: m.members, agent_talk: m.agent_talk !== false, max_depth: m.max_depth || LIM.depth, created_at: m.created_at });
  async function arenaFull(a) {
    const [G, M, x, cnt, files] = [await agentsOf(a.id), await meetingsOf(a.id), await icpOf(a.id), await countsOf(a.id), (await S.get('files:' + a.id)) || []];
    return { id: a.id, name: a.name, about: a.about || '', created_at: a.created_at, webhook: a.webhook ? { url: a.webhook.url } : null, agents: G.map(agentView), meetings: M.map(meetingView), icp: x.icp, icp_empty: B.icpEmpty(x.icp), icp_at: x.at, counts: cnt.c, total: cnt.total, files: files.slice(-12) };
  }

  // ---------------- routes: me, state ----------------
  app.get('/api/arena/me', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    res.json({ ok: true, me: { id: u.id, name: u.name, kind: u.kind, admin: u.kind === 'admin' }, storage: S.kind });
  }));
  app.get('/api/arena/state', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const A = await arenas(); const st = await settings(); const G = await agentsOf(); const M = await meetingsOf();
    res.json({ ok: true, storage: S.kind, version: 71, tick_url: u.kind === 'admin' ? `${String(req.headers['x-forwarded-proto'] || 'https').split(',')[0]}://${String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]}/api/arena/tick?key=${tickKey()}` : undefined, me: { id: u.id, name: u.name, admin: u.kind === 'admin' },
      providers: Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { name: p.name, model: (st.providers[k] || {}).model || p.model, models: p.models, saved: !!(st.providers[k] && st.providers[k].enc), last4: u.kind === 'admin' ? (st.providers[k] || {}).last4 || '' : '' }])),
      arenas: A.map((a) => ({ id: a.id, name: a.name, about: a.about || '', agents: G.filter((g) => g.aid === a.id).length, meetings: M.filter((m) => m.aid === a.id).length })),
      tools: TOOLS.map((t) => ({ name: t.name, desc: t.desc, method: t.method, path: '/api/arena/agent' + t.path, outside_only: !!t.outside })) });
  }));
  app.get('/api/arena/a/:aid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    res.json({ ok: true, arena: await arenaFull(a) });
  }));

  // ---------------- routes: arenas ----------------
  app.post('/api/arena/arenas', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const ids = (await S.get('arenas')) || []; if (ids.length >= LIM.arenas) return res.status(400).json({ error: `You can have up to ${LIM.arenas} Arenas.` });
    const a = newArena(str((req.body || {}).name, 50) || `Arena ${ids.length + 1}`, (req.body || {}).about);
    await S.put('a:' + a.id, a); ids.push(a.id); await S.put('arenas', ids);
    const m = newMeeting(a.id, 'Main meeting'); await S.put('m:' + m.id, m);
    await act(a.id, { kind: 'system', frm: 'Arena', txt: `${u.name} created this Arena.` });
    res.json({ ok: true, arena: await arenaFull(a) });
  }));
  app.put('/api/arena/arenas/:aid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {};
    if (b.name !== undefined) a.name = str(b.name, 50) || a.name;
    if (b.about !== undefined) a.about = str(b.about, 200);
    if (b.webhook !== undefined) {
      if (u.kind !== 'admin') return res.status(403).json({ error: 'Only the admin can set webhooks.' });
      const url = str(b.webhook && b.webhook.url, 400);
      if (!url) a.webhook = null;
      else { const W = web(); if (!/^https:\/\//i.test(url) || !W || !W.checkUrl(url)) return res.status(400).json({ error: 'Use a public https:// address for the webhook.' }); const secret = 'whs_' + crypto.randomBytes(18).toString('base64url'); a.webhook = { url, secret: seal(secret) }; await S.put('a:' + a.id, a); return res.json({ ok: true, secret, note: 'Each webhook call is signed: X-Arena-Signature = sha256=HMAC-SHA256(body, secret). Events: meeting.message (a message for an outside agent), leads.submitted.' }); }
    }
    await S.put('a:' + a.id, a); res.json({ ok: true });
  }));
  app.delete('/api/arena/arenas/:aid', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const ids = (await S.get('arenas')) || []; const aid = req.params.aid; if (!ids.includes(aid)) return res.status(404).json({ error: 'That Arena was not found.' });
    if (ids.length <= 1) return res.status(400).json({ error: 'Keep at least one Arena.' });
    for (const g of await agentsOf(aid)) await dropAgent(g);
    for (const m of await meetingsOf(aid)) await S.del('m:' + m.id);
    for (const [k] of await S.list('rep:')) { const r = await S.get(k); if (r && r.aid === aid) await S.del(k); }
    await S.clear(aid); await S.del('icp:' + aid); await S.del('files:' + aid);
    await S.delLogs(aid); await S.del('a:' + aid); await S.put('arenas', ids.filter((x) => x !== aid));
    res.json({ ok: true });
  }));

  // ---------------- routes: agents (the owner adds every one) ----------------
  function cleanAgent(b, g, st, others) {
    if (b.name !== undefined) {
      const n = str(b.name, 40).replace(/^@+/, '').replace(/[<>@]/g, '');
      if (n.length < 2) return 'Give the agent a name (at least 2 letters).';
      if (/^(all|everyone|everybody|team|owner|arena)$/i.test(n)) return `"${n}" is reserved. Pick another name.`;
      if (others.some((x) => x.id !== g.id && x.name.toLowerCase() === n.toLowerCase())) return `There is already an agent called "${n}" in this Arena.`;
      g.name = n;
    }
    if (b.role !== undefined) g.role = str(b.role, 60);
    if (b.task !== undefined) g.task = txt(b.task, LIM.task);
    if (b.mode !== undefined) g.mode = b.mode === 'inside' ? 'inside' : 'outside';
    if (b.provider !== undefined || (g.mode === 'inside' && !g.provider)) g.provider = PROVIDERS[b.provider] ? b.provider : g.provider && PROVIDERS[g.provider] ? g.provider : (Object.keys(PROVIDERS).find((p) => providerKey(st, p)) || 'openai');
    if (b.model !== undefined) g.model = str(b.model, 80).replace(/[^A-Za-z0-9._:/-]/g, '') || null;
    if (b.perms && typeof b.perms === 'object') { g.perms = Object.assign({ icp: true, review: true, web: true }, g.perms || {}); for (const k of ['icp', 'review', 'web']) if (b.perms[k] !== undefined) g.perms[k] = !!b.perms[k]; }
    if (b.paused !== undefined) g.paused = !!b.paused;
    if (b.color !== undefined) g.color = int(b.color, 0, 11, 0);
    return '';
  }
  async function newKey(g) {
    if (g.key && g.key.hash) await S.del('agkey:' + g.key.hash);
    const key = 'fda_' + crypto.randomBytes(24).toString('base64url');
    g.key = { hash: sha(key), last4: key.slice(-4), at: now() };
    await S.put('agkey:' + g.key.hash, { gid: g.id, aid: g.aid });
    return key;
  }
  async function dropAgent(g) {
    if (g.key && g.key.hash) await S.del('agkey:' + g.key.hash);
    for (const [k] of await S.list(`mw:${g.aid}:${g.id}:`)) await S.del(k);
    for (const m of await meetingsOf(g.aid)) if (m.members.includes(g.id)) { m.members = m.members.filter((x) => x !== g.id); await S.put('m:' + m.id, m); }
    for (const [k, x] of await S.list('mq:')) if (x && x.gid === g.id) await S.del(k);
    for (const t of await tasksOf(g.aid)) if (t.owner === g.id && LIVE_ST.includes(t.status)) await taskSet(t, 'Arena', `${g.name} was removed: hand this task to another agent`, 'waiting');
    await S.del('now:' + g.id);
    await S.del('g:' + g.id);
  }
  app.post('/api/arena/a/:aid/agents', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const others = await agentsOf(a.id); if (others.length >= LIM.agents) return res.status(400).json({ error: `An Arena can have up to ${LIM.agents} agents.` });
    const b = req.body || {}; const st = await settings();
    const g = { id: rid('g'), aid: a.id, name: '', role: '', task: '', mode: 'outside', provider: null, model: null, perms: { icp: true, review: true, web: true }, color: others.length % 12, paused: false, created_at: now(), created_by: u.name, msgs: 0 };
    const e = cleanAgent(Object.assign({ name: '' }, b), g, st, others); if (e) return res.status(400).json({ error: e });
    if (g.mode === 'inside' && !providerKey(st, g.provider)) return res.status(400).json({ error: `Save your ${PROVIDERS[g.provider].name} key in Settings first, or let this agent connect from outside with its key.` });
    const key = await newKey(g);
    await S.put('g:' + g.id, g);
    const want = Array.isArray(b.meetings) ? b.meetings.map(String) : null;
    const joined = [];
    for (const m of await meetingsOf(a.id)) if (want ? want.includes(m.id) : true) { if (!m.members.includes(g.id)) { m.members.push(g.id); await S.put('m:' + m.id, m); joined.push(m); } }
    for (const m of joined) await logMsg(m, { kind: 'system', name: 'Arena' }, `${u.name} added ${g.name} to the meeting${g.mode === 'inside' ? ` (runs here on ${PROVIDERS[g.provider].name})` : ' (connects from outside with its key)'}.`);
    await act(a.id, { kind: 'system', frm: 'Arena', txt: `${u.name} added the agent ${g.name}.` });
    res.json({ ok: true, agent: agentView(g), key, note: 'Copy the key now: it is shown only once. You can make a new one at any time (the old one then stops working).' });
  }));
  app.put('/api/arena/agents/:gid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const g = await getG(req.params.gid); if (!g) return res.status(404).json({ error: 'That agent was not found.' });
    const st = await settings(); const e = cleanAgent(req.body || {}, g, st, await agentsOf(g.aid)); if (e) return res.status(400).json({ error: e });
    if (g.mode === 'inside' && !providerKey(st, g.provider)) return res.status(400).json({ error: `Save your ${PROVIDERS[g.provider].name} key in Settings first.` });
    await S.put('g:' + g.id, g); res.json({ ok: true, agent: agentView(g) });
  }));
  app.post('/api/arena/agents/:gid/key', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const g = await getG(req.params.gid); if (!g) return res.status(404).json({ error: 'That agent was not found.' });
    const key = await newKey(g); await S.put('g:' + g.id, g);
    await act(g.aid, { kind: 'system', frm: 'Arena', txt: `${u.name} made a new key for ${g.name}. The old key no longer works.` });
    res.json({ ok: true, key, agent: agentView(g) });
  }));
  app.delete('/api/arena/agents/:gid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const g = await getG(req.params.gid); if (!g) return res.status(404).json({ error: 'That agent was not found.' });
    await dropAgent(g); await act(g.aid, { kind: 'system', frm: 'Arena', txt: `${u.name} removed the agent ${g.name}. Its key no longer works.` });
    res.json({ ok: true });
  }));

  // ---------------- routes: meetings ----------------
  app.post('/api/arena/a/:aid/meetings', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const M = await meetingsOf(a.id); if (M.length >= LIM.meetings) return res.status(400).json({ error: `An Arena can have up to ${LIM.meetings} meetings.` });
    const G = await agentsOf(a.id); const b = req.body || {};
    const members = Array.isArray(b.members) ? b.members.map(String).filter((x) => G.some((g) => g.id === x)) : G.map((g) => g.id);
    const m = newMeeting(a.id, str(b.name, 60) || `Meeting ${M.length + 1}`, members); await S.put('m:' + m.id, m);
    await logMsg(m, { kind: 'system', name: 'Arena' }, `${u.name} opened the meeting "${m.name}"${members.length ? ` with ${members.map((x) => G.find((g) => g.id === x).name).join(', ')}` : ''}.`);
    res.json({ ok: true, meeting: meetingView(m) });
  }));
  app.put('/api/arena/meetings/:mid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    const b = req.body || {}; const G = await agentsOf(m.aid); const notes = [];
    if (b.name !== undefined) m.name = str(b.name, 60) || m.name;
    if (Array.isArray(b.members)) {
      const next = b.members.map(String).filter((x) => G.some((g) => g.id === x));
      const add = next.filter((x) => !m.members.includes(x)); const gone = m.members.filter((x) => !next.includes(x));
      m.members = next;
      const nm = (id) => (G.find((g) => g.id === id) || {}).name || 'an agent';
      if (add.length) notes.push(`${u.name} brought ${add.map(nm).join(', ')} into the meeting.`);
      if (gone.length) { notes.push(`${gone.map(nm).join(', ')} left the meeting.`); for (const id of gone) for (const [k] of await S.list(`mw:${m.aid}:${id}:${m.id}:`)) await S.del(k); }
    }
    if (b.agent_talk !== undefined) m.agent_talk = !!b.agent_talk;
    if (b.max_depth !== undefined) m.max_depth = int(b.max_depth, 1, 6, LIM.depth);
    await S.put('m:' + m.id, m);
    for (const n of notes) await logMsg(m, { kind: 'system', name: 'Arena' }, n);
    res.json({ ok: true, meeting: meetingView(m) });
  }));
  app.delete('/api/arena/meetings/:mid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    if ((await meetingsOf(m.aid)).length <= 1) return res.status(400).json({ error: 'Keep at least one meeting room. You can clear its messages instead.' });
    for (const [k] of await S.list('mq:' + m.id + ':')) await S.del(k);
    for (const [k, x] of await S.list(`mw:${m.aid}:`)) if (x && x.mid === m.id) await S.del(k);
    await S.delLogs(m.aid, m.id); await S.del('m:' + m.id);
    res.json({ ok: true });
  }));
  async function live(m, after) {
    const msgs = await S.logs(m.aid, { cid: m.id, kinds: ['meet'], after, limit: after ? 200 : 80 });
    const q = (await S.list('mq:' + m.id + ':')).map((x) => x[1]).filter(Boolean);
    const w = (await S.list(`mw:${m.aid}:`)).filter(([, x]) => x && x.mid === m.id);
    const waitGids = [...new Set(w.map(([k]) => k.split(':')[2]))];
    const nowOf = {}; for (const gid of m.members) { const n = await S.get('now:' + gid); if (n && n.doing) nowOf[gid] = { doing: n.doing, at: n.at }; }
    const open = (await tasksOf(m.aid)).filter((t) => LIVE_ST.includes(t.status) && m.members.includes(t.owner));
    return { messages: msgs.filter((x) => x.kind === 'meet').map(view), thinking: [...new Set(q.map((x) => x.gid))], waiting: waitGids, waiting_count: w.length, now: nowOf, open_tasks: open.length, working_tasks: open.filter((t) => OPEN_ST.includes(t.status)).length, cursor: msgs.length ? msgs[msgs.length - 1].id : after };
  }
  app.get('/api/arena/meetings/:mid/live', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    const out = await live(m, int(req.query.after, 0, 1e15, 0));
    keepAlive(kickArena(m.aid).catch(() => 0)); // moves the queues on if nothing else is (leases per agent; cheap when empty)
    res.json(Object.assign({ ok: true }, out));
  }));
  app.post('/api/arena/meetings/:mid/messages', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    const b = req.body || {}; const text = txt(b.text, LIM.msg);
    if (!text) return res.status(400).json({ error: 'Type a message or record a voice note.' });
    if (m.halt_at) { m.halt_at = null; await S.put('m:' + m.id, m); }
    const msg = await logMsg(m, { kind: 'user', name: u.name }, text, { depth: 0, voice: /^v[a-f0-9]{12}$/.test(String(b.voice || '')) ? b.voice : undefined, uid: u.id });
    msg.root = msg.id;
    const to = await dispatch(m, msg, null, true);
    const G = (await agentsOf(m.aid)).filter((g) => m.members.includes(g.id));
    let note = '';
    if (!G.length) note = 'There are no agents in this meeting yet. Add agents in the Agents tab (you write each one\'s task).';
    else if (!to.length) note = 'Every agent in this meeting is paused.';
    res.json({ ok: true, msg_id: msg.id, asked: to, note });
    if (to.length) keepAlive(pump(m.id).catch(() => 0));
  }));
  app.post('/api/arena/meetings/:mid/stop', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    m.halt_at = now(); await S.put('m:' + m.id, m);
    let n = 0; for (const [k] of await S.list('mq:' + m.id + ':')) { await S.del(k); n++; }
    for (const [k, x] of await S.list(`mw:${m.aid}:`)) if (x && x.mid === m.id) { await S.del(k); n++; }
    for (const t of await tasksOf(m.aid)) if (t.mid === m.id && OPEN_ST.includes(t.status)) { await dropTaskItems(t.id); await taskSet(t, u.name, 'stopped by the owner', 'waiting'); n++; }
    for (const gid of m.members) await setNow(gid, null);
    await logMsg(m, { kind: 'system', name: 'Arena' }, `${u.name} stopped the agents. Nothing more runs until the next message.`);
    res.json({ ok: true, stopped: n });
  }));
  app.delete('/api/arena/meetings/:mid/messages', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const m = await getM(req.params.mid); if (!m) return res.status(404).json({ error: 'That meeting was not found.' });
    for (const [k] of await S.list('mq:' + m.id + ':')) await S.del(k);
    for (const [k, x] of await S.list(`mw:${m.aid}:`)) if (x && x.mid === m.id) await S.del(k);
    await S.delLogs(m.aid, m.id); res.json({ ok: true });
  }));

  // ---------------- routes: records, ICP (the owner's side of the tools) ----------------
  app.post('/api/arena/a/:aid/records', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {}; const rows = Array.isArray(b.rows) ? b.rows : null;
    if (!rows) return res.status(400).json({ error: 'Send the records as { rows: [...] }.' });
    if (rows.length > LIM.rowsPerChunk) return res.status(413).json({ error: `Send at most ${fmt(LIM.rowsPerChunk)} rows at a time.` });
    const r = await importRows(a.id, rows, b.file); delete r.rks;
    if (b.final) {
      const { total } = await countsOf(a.id);
      const files = (await S.get('files:' + a.id)) || []; files.push({ name: str(b.file, 80) || 'upload', rows: int(b.file_rows, 0, 1e7, 0), added: int(b.file_added, 0, 1e7, 0), at: now(), by: u.name }); await S.put('files:' + a.id, files.slice(-20));
      await act(a.id, { kind: 'system', frm: 'Arena', txt: `${u.name} added "${str(b.file, 80) || 'records'}": ${fmt(int(b.file_rows, 0, 1e7, 0))} rows, ${fmt(int(b.file_added, 0, 1e7, 0))} new after merging duplicates. The pool now has ${fmt(total)} records.` });
      r.total = total;
    }
    res.json(Object.assign({ ok: true }, r));
  }));
  app.get('/api/arena/leads-lists', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    res.json({ ok: true, lists: await leads().arena.lists(u.space) });
  }));
  app.post('/api/arena/a/:aid/records/from-leads', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const listId = str((req.body || {}).list_id, 40);
    const rows = await leads().arena.leadsOf(u.space, listId);
    if (!rows.length) return res.status(400).json({ error: 'That list has no leads.' });
    const out = { added: 0, merged: 0, skipped: 0 };
    for (let i = 0; i < rows.length; i += LIM.rowsPerChunk) { const r = await importRows(a.id, rows.slice(i, i + LIM.rowsPerChunk), 'Leads System'); out.added += r.added; out.merged += r.merged; out.skipped += r.skipped; }
    const { total } = await countsOf(a.id);
    const files = (await S.get('files:' + a.id)) || []; files.push({ name: 'Leads System' + (listId ? ' list' : ''), rows: rows.length, added: out.added, at: now(), by: u.name }); await S.put('files:' + a.id, files.slice(-20));
    await act(a.id, { kind: 'system', frm: 'Arena', txt: `${u.name} brought in ${fmt(rows.length)} leads from the Leads System: ${fmt(out.added)} new, ${fmt(out.merged)} merged with records already here.` });
    res.json(Object.assign({ ok: true, total }, out));
  }));
  app.delete('/api/arena/a/:aid/records', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const which = str(req.query.which, 20);
    let n = 0;
    if (which === 'dropped') n = await S.delSt(a.id, 'drop');
    else if (which === 'rejected') n = await S.delSt(a.id, 'rejected');
    else { n = (await countsOf(a.id)).total; await S.clear(a.id); await S.put('files:' + a.id, []); }
    keepAlive(S.tidy().catch(() => 0));
    await act(a.id, { kind: 'system', frm: 'Arena', txt: which ? `${u.name} deleted ${fmt(n)} ${which} records.` : `${u.name} emptied the record pool.` });
    res.json({ ok: true, deleted: n });
  }));
  app.put('/api/arena/a/:aid/icp', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const x = await icpOf(a.id); const icp = B.cleanIcp(req.body || {}, x.icp); await S.put('icp:' + a.id, { icp, at: now(), by: u.name });
    await act(a.id, { kind: 'system', frm: u.name, txt: `${u.name} updated the ICP.`, data: { icp: JSON.parse(icpText(icp)) } });
    res.json({ ok: true, icp, empty: B.icpEmpty(icp) });
  }));
  app.post('/api/arena/a/:aid/icp-check', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    try { res.json(Object.assign({ ok: true }, await icpCheck(a.id, int((req.body || {}).limit, 1, 50000, 20000), u.name))); }
    catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  }));

  // ---------------- routes: results (review queue + reports) ----------------
  app.get('/api/arena/a/:aid/review', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const r = await S.find(a.id, { st: ST_GROUPS[req.query.st] || ST_GROUPS.review, tier: ['A', 'B', 'C'].includes(req.query.tier) ? req.query.tier : '', q: str(req.query.q, 80), offset: int(req.query.offset, 0, 1e7, 0), limit: int(req.query.limit, 1, 100, 30) });
    res.json({ ok: true, total: r.total, leads: r.rows.map(card) });
  }));
  app.post('/api/arena/a/:aid/review', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {}; const to = { approve: 'approved', reject: 'rejected', undo: 'review' }[b.decision];
    if (!to) return res.status(400).json({ error: 'Say approve, reject or undo.' });
    let rks = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => ID.rk.test(x)).slice(0, 5000);
    if (b.top) { const list = await S.pick(a.id, 'review', int(b.top, 1, 5000, 0), true); rks = list.filter((x) => !b.tier || (x.d.dec && x.d.dec.tier === b.tier)).map((x) => x.rk); }
    const n = await S.setSt(a.id, rks, to, { rev_by: u.name, rev_at: now() });
    if (n) await act(a.id, { kind: 'review', frm: u.name, txt: `${to === 'approved' ? 'Approved' : to === 'rejected' ? 'Rejected' : 'Moved back to review'} ${fmt(n)} lead${n === 1 ? '' : 's'}.` });
    res.json({ ok: true, changed: n, counts: await S.counts(a.id) });
  }));
  app.post('/api/arena/a/:aid/review/send', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const all = []; for (let off = 0; ; off += 100) { const r = await S.find(a.id, { st: ['approved'], offset: off, limit: 100 }); all.push(...r.rows); if (r.rows.length < 100 || all.length >= 20000) break; }
    const unsent = all.filter((x) => !x.d.sent);
    if (!unsent.length) return res.status(400).json({ error: all.length ? 'All approved leads were already sent.' : 'Approve some leads first.' });
    const withEmail = unsent.filter((x) => x.d.r && x.d.r.email);
    if (!withEmail.length) return res.status(400).json({ error: 'None of the approved leads has an email yet, so they cannot go into the Leads System.' });
    const rows = withEmail.map((x) => { const r = x.d.r; const d = x.d; return { email: r.email, first_name: r.first || '', last_name: r.last || '', company: r.company || '', title: r.title || '', custom_fields: { linkedin: r.linkedin || '', website: r.website || '', location: r.location || '', fit_score: String(x.sc == null ? '' : x.sc), tier: d.dec ? d.dec.tier || '' : '', arena_summary: str(d.summary, 400), found_by: str(d.by, 60), website_gaps: str(((d.web || {}).gaps || []).join('; '), 300) } }; });
    const name = str((req.body || {}).list_name, 80) || `Arena: ${a.name} ${new Date().toISOString().slice(0, 10)}`;
    const r = await leads().arena.importRows(u.space, rows, name, { id: u.id, name: u.name });
    await S.setSt(a.id, withEmail.map((x) => x.rk), 'approved', { sent: now() });
    await act(a.id, { kind: 'review', frm: u.name, txt: `Sent ${fmt(withEmail.length)} approved leads to the Leads System list "${name}"${unsent.length - withEmail.length ? ` (${fmt(unsent.length - withEmail.length)} have no email yet and stayed here)` : ''}. Nothing is emailed until a campaign is approved there.` });
    res.json(Object.assign({ ok: true, sent: withEmail.length, no_email: unsent.length - withEmail.length, list_name: name }, r));
  }));
  app.get('/api/arena/a/:aid/export.csv', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const st = ST_GROUPS[req.query.st] || ST_GROUPS.review;
    const cols = ['name', 'title', 'company', 'email', 'linkedin', 'website', 'location', 'score', 'tier', 'status', 'found_by', 'summary', 'why', 'flags', 'website_gaps'];
    const esc = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="arena-${String(req.query.st || 'review').replace(/[^a-z]/g, '')}.csv"`);
    res.write(cols.join(',') + '\n');
    for (let off = 0; off < 50000; off += 500) {
      const r = await S.find(a.id, { st, offset: off, limit: 500 });
      for (const x of r.rows) { const k = card(x); res.write([k.name, k.title, k.company, k.email, k.linkedin, k.website, k.location, k.score, k.tier, k.st, k.by, k.summary, (k.why || []).join('; '), (k.flags || []).join('; '), ((k.web || {}).gaps || []).join('; ')].map(esc).join(',') + '\n'); }
      if (r.rows.length < 500) break;
    }
    res.end();
  }));
  app.get('/api/arena/a/:aid/reports', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const list = (await S.list('rep:')).map((x) => x[1]).filter((r) => r && r.aid === a.id).sort((x, y) => (x.at < y.at ? 1 : -1)).slice(0, 100);
    res.json({ ok: true, reports: list.map((r) => ({ id: r.id, title: r.title, by: r.by, at: r.at, size: r.body.length })) });
  }));
  app.get('/api/arena/reports/:id', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const r = ID.rep.test(req.params.id) && await S.get('rep:' + req.params.id); if (!r) return res.status(404).json({ error: 'That report was not found.' });
    res.json({ ok: true, report: r });
  }));
  app.delete('/api/arena/reports/:id', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    if (!ID.rep.test(req.params.id) || !(await S.get('rep:' + req.params.id))) return res.status(404).json({ error: 'That report was not found.' });
    await S.del('rep:' + req.params.id); res.json({ ok: true });
  }));

  // ---------------- routes: activity ----------------
  app.get('/api/arena/logs', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const aid = str(req.query.aid, 20); if (!ID.a.test(aid)) return res.status(400).json({ error: 'Pick an Arena.' });
    const list = await S.logs(aid, { after: int(req.query.after, 0, 1e15, 0), before: int(req.query.before, 0, 1e15, 0), kinds: ['act', 'system', 'review'], limit: int(req.query.limit, 1, 400, 150) });
    res.json({ ok: true, logs: list.filter((x) => x.kind !== 'meet') });
  }));

  // ---------------- voice notes (kept with the meeting; written out in the browser, or with the owner's Groq / OpenAI key) ----------------
  async function transcribe(buf, mime) {
    const st = await settings(); const p = providerKey(st, 'groq') ? 'groq' : providerKey(st, 'openai') ? 'openai' : '';
    if (!p) return { text: '', how: 'none' };
    const k = providerKey(st, p); const boundary = '----arena' + crypto.randomBytes(8).toString('hex');
    const ext = /ogg/.test(mime) ? 'ogg' : /mp4|m4a|aac/.test(mime) ? 'm4a' : /mpeg|mp3/.test(mime) ? 'mp3' : /wav/.test(mime) ? 'wav' : 'webm';
    const part = (name, val) => Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${val}\r\n`);
    const body = Buffer.concat([part('model', p === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1'), part('response_format', 'json'), Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="note.${ext}"\r\nContent-Type: ${mime || 'audio/webm'}\r\n\r\n`), buf, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    const url = p === 'groq' ? 'https://api.groq.com/openai/v1/audio/transcriptions' : 'https://api.openai.com/v1/audio/transcriptions';
    const r = await web().safeFetch(url, { method: 'POST', body, headers: { Authorization: 'Bearer ' + k.key, 'Content-Type': 'multipart/form-data; boundary=' + boundary }, accept: 'application/json', timeout: 40000, maxBytes: 200000, redirects: 0 });
    let j = null; try { j = JSON.parse(r.body.toString('utf8')); } catch (_) {}
    if (r.status >= 400 || !j) throw new Error(PROVIDERS[p].name + ' could not transcribe the note' + (j && j.error && j.error.message ? ': ' + str(j.error.message, 120) : ''));
    return { text: str(j.text, 4000), how: p };
  }
  app.post('/api/arena/voice', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const b = req.body || {}; const buf = Buffer.from(String(b.audio || '').replace(/^data:[^,]*,/, ''), 'base64');
    if (!buf.length) return res.status(400).json({ error: 'The voice note is empty.' });
    if (buf.length > LIM.voice) return res.status(413).json({ error: 'Voice notes can be up to about 3 minutes (2.8 MB).' });
    const mime = /^audio\/[a-z0-9.+-]+/i.test(String(b.mime || '')) ? String(b.mime).split(';')[0] : 'audio/webm';
    const id = rid('v', 6); await S.putBin('voice:' + id, buf); await S.put('voice:' + id, { mime, by: u.id, at: now(), bytes: buf.length });
    let text = str(b.transcript, 4000); let how = text ? 'browser' : 'none'; let note = '';
    if (!text) { try { const t = await transcribe(buf, mime); text = t.text; how = t.how; } catch (e) { note = e.message; } }
    if (!text && !note) note = 'Live transcription is not available in this browser and no OpenAI or Groq key is saved, so this note could not be written out. Add a key in Settings, or use Chrome or Safari for free live transcription.';
    res.json({ ok: true, id, transcript: text, how, note });
  }));
  app.get('/api/arena/voice/:id', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    if (!/^v[a-f0-9]{12}$/.test(req.params.id)) return res.status(404).end();
    const m = await S.get('voice:' + req.params.id); const b = m && await S.getBin('voice:' + req.params.id);
    if (!b) return res.status(404).end();
    res.setHeader('Content-Type', m.mime || 'audio/webm'); res.setHeader('Cache-Control', 'private, max-age=86400'); res.end(b);
  }));

  // ---------------- routes: settings (admin only) ----------------
  app.put('/api/arena/providers/:p', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const p = req.params.p; if (!PROVIDERS[p]) return res.status(404).json({ error: 'Unknown provider.' });
    const b = req.body || {}; const st = await settings(); const cur = st.providers[p] || {};
    if (b.clear) delete st.providers[p];
    else {
      const key = str(b.key, 300);
      if (key) { if (key.length < 20 || /\s/.test(key)) return res.status(400).json({ error: 'That does not look like an API key.' }); cur.enc = seal(key); cur.last4 = key.slice(-4); cur.at = now(); }
      if (b.model !== undefined) cur.model = str(b.model, 80) || PROVIDERS[p].model;
      if (!cur.enc) return res.status(400).json({ error: 'Paste the key first.' });
      st.providers[p] = cur;
    }
    await S.put('settings', st); res.json({ ok: true });
  }));
  app.post('/api/arena/providers/:p/test', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const p = req.params.p; if (!PROVIDERS[p]) return res.status(404).json({ error: 'Unknown provider.' });
    try { const j = await askModel({ provider: p }, 'Answer only with JSON {"ok": true}.', 'Say ok.', 50); res.json({ ok: !!j, model: (await settings()).providers[p].model }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  }));

  // =====================================================================
  // OUTSIDE AGENTS: REST (/api/arena/agent/...), MCP (/api/arena/mcp) and OpenAPI (/api/arena/openapi.json)
  // =====================================================================
  const cors = (res) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS, DELETE'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Arena-Key, Mcp-Session-Id, Mcp-Protocol-Version, Accept'); res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id'); res.setHeader('Cache-Control', 'no-store'); };
  async function runTool(g, t, args) {
    if (t.perm && !canDo(g, t.perm)) throw bad(403, 'The owner has not allowed this agent to use ' + t.name + '.');
    const t1 = Date.now(); let out;
    try { out = await t.run(g, args || {}, { by: g.name }); }
    catch (e) { if (t.name !== 'meeting_read') await toolLog(g, t.name, false, Date.now() - t1, e.message); throw e; }
    finally { keepAlive(kickArena(g.aid).catch(() => 0)); }
    if (!['meeting_read', 'whoami'].includes(t.name)) await toolLog(g, t.name, true, Date.now() - t1);
    if (!t.ro && !['meeting_say', 'report_post', 'leads_submit', 'icp_set', 'icp_check', 'status_set', 'task_create', 'task_transfer', 'task_update', 'file_send', 'file_import'].includes(t.name)) await act(g.aid, { kind: 'act', frm: g.name, txt: `${g.name} used ${t.name}.` });
    if (t.name !== 'meeting_read') await touch(g);
    return out;
  }
  const restHandler = (t) => wrap(async (req, res) => {
    cors(res);
    const g = await keyGate(req, res); if (!g) return;
    const args = Object.assign({}, t.method === 'GET' ? req.query : {}, t.method !== 'GET' ? req.body || {} : {});
    try { res.json(Object.assign({ ok: true }, await runTool(g, t, args))); }
    catch (e) { res.status(e.status || 500).json({ error: e.message || 'Failed' }); }
  });
  for (const t of TOOLS) app[t.method.toLowerCase()]('/api/arena/agent' + t.path, restHandler(t));
  app.post('/api/arena/agent/tool/:name', wrap(async (req, res) => { const t = TOOL[req.params.name]; if (!t) { cors(res); return res.status(404).json({ error: 'Unknown tool. Tools: ' + TOOLS.map((x) => x.name).join(', ') }); } return restHandler(t)(req, res); }));
  app.options(/^\/api\/arena\/(agent\/.*|mcp(\/.*)?|openapi\.json)$/, (req, res) => { cors(res); res.status(204).end(); });

  function openapi(req) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http')).split(',')[0].trim();
    const paths = {};
    for (const t of TOOLS) {
      const op = { operationId: t.name, summary: t.desc.slice(0, 300), description: t.desc, responses: { 200: { description: 'OK', content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } } }, 400: { description: 'Bad request' }, 401: { description: 'Wrong or missing agent key' } } };
      if (t.method === 'GET') op.parameters = Object.entries(t.input).map(([k, v]) => ({ name: k, in: 'query', required: false, description: v.description, schema: { type: v.type, enum: v.enum } }));
      else op.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object', properties: t.input, required: t.required || [] } } } };
      paths['/api/arena/agent' + t.path] = Object.assign(paths['/api/arena/agent' + t.path] || {}, { [t.method.toLowerCase()]: op });
    }
    return { openapi: '3.1.0', info: { title: 'First Digitals Arena - agent API', version: '71', description: 'Each agent has its own key (fda_...). Send it as Authorization: Bearer <key>. Start with whoami, then poll meeting_read and answer "pending" items with meeting_say.' }, servers: [{ url: proto + '://' + host }], components: { securitySchemes: { agentKey: { type: 'http', scheme: 'bearer' } }, schemas: {} }, security: [{ agentKey: [] }], paths };
  }
  app.get('/api/arena/openapi.json', (req, res) => { cors(res); res.json(openapi(req)); });

  // MCP (Streamable HTTP, JSON answers, stateless): Claude Desktop / Code, ChatGPT connectors, Cursor, n8n MCP client, OpenClaw...
  const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
  async function mcpHandle(req, msg, g) {
    const id = msg.id; const m = msg.method;
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
    if (m === 'initialize') { const want = msg.params && msg.params.protocolVersion; return ok({ protocolVersion: MCP_VERSIONS.includes(want) ? want : MCP_VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'first-digitals-arena', title: 'First Digitals Arena', version: '69.0.0' }, instructions: `You are the Arena agent "${g.name}". Your task from the owner: ${B.clip(g.task || '(not written yet: ask the owner in the meeting)', 800)}\nWork loop: meeting_read (wait 20) -> for each item in "pending", do the work with the tools and answer with meeting_say (reply_to = msg_id). Put leads in the review queue with leads_submit. Never guess the ICP.` }); }
    if (m === 'ping') return ok({});
    if (m === 'tools/list') return ok({ tools: TOOLS.filter((t) => !t.perm || canDo(g, t.perm)).map((t) => ({ name: t.name, description: t.desc, inputSchema: { type: 'object', properties: t.input, required: t.required || [], additionalProperties: true }, annotations: { readOnlyHint: !!t.ro, openWorldHint: t.perm === 'web' } })) });
    if (m === 'resources/list') return ok({ resources: [] });
    if (m === 'resources/templates/list') return ok({ resourceTemplates: [] });
    if (m === 'prompts/list') return ok({ prompts: [] });
    if (m === 'logging/setLevel') return ok({});
    if (m === 'tools/call') {
      const t = TOOL[msg.params && msg.params.name]; if (!t) return err(-32602, 'Unknown tool: ' + (msg.params && msg.params.name));
      let out; let isError = false;
      try { out = await runTool(g, t, (msg.params && msg.params.arguments) || {}); } catch (e) { out = { error: e.message, status: e.status || 500 }; isError = true; }
      const s = JSON.stringify(out, null, 1);
      return ok({ content: [{ type: 'text', text: s.length > 90000 ? s.slice(0, 90000) + '\n…(cut; ask for fewer results)' : s }], isError });
    }
    return err(-32601, 'Method not found: ' + m);
  }
  const mcpPost = wrap(async (req, res) => {
    cors(res);
    const r = await agentByKey(req);
    if (!r.g) return res.status(r.status).json({ jsonrpc: '2.0', id: null, error: { code: -32001, message: r.error } });
    const body = req.body; const msgs = Array.isArray(body) ? body : [body];
    if (!msgs.length || msgs.some((x) => !x || typeof x !== 'object' || x.jsonrpc !== '2.0')) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request.' } });
    const answers = []; for (const msg of msgs) { if (!msg.method || msg.id == null) continue; answers.push(await mcpHandle(req, msg, r.g)); }
    if (!answers.length) return res.status(202).end();
    res.setHeader('Content-Type', 'application/json'); res.status(200).send(JSON.stringify(Array.isArray(body) ? answers : answers[0]));
  });
  app.post(['/api/arena/mcp', '/api/arena/mcp/:key'], mcpPost);
  app.all(['/api/arena/mcp', '/api/arena/mcp/:key'], (req, res) => { cors(res); if (req.method === 'DELETE') return res.status(200).json({ ok: true }); res.setHeader('Allow', 'POST, OPTIONS'); res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'This MCP server answers POST requests (Streamable HTTP, JSON). No event stream.' } }); });

  // ---------------- routes: work (tasks, files, what every agent is doing) ----------------
  const userBy = (u) => ({ kind: 'user', gid: null, name: u.name });
  const own = (fn) => wrap(async (req, res) => { try { await fn(req, res); } catch (e) { if (res.headersSent) return; if (e.status) return res.status(e.status).json({ error: e.message }); throw e; } });
  app.get('/api/arena/a/:aid/work', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    keepAlive(kickArena(a.id).catch(() => 0));
    const names = await namesOf(a.id);
    res.json({ ok: true, tasks: (await tasksOf(a.id)).slice(0, 200).map((t) => taskView(t, names)), files: (await filesOf(a.id)).slice(0, 100).map((f) => Object.assign(fileView(f, names), { download: '/api/arena/files/' + f.id + '/csv' })), team: (await teamStatus(a.id)).agents });
  }));
  app.post('/api/arena/a/:aid/tasks', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {}; if (!str(b.assign_to, 80)) return res.status(400).json({ error: 'Pick the agent who should do it.' });
    const t = await taskCreate(userBy(u), null, a.id, b, {});
    res.json({ ok: true, task: taskView(t, await namesOf(a.id)) });
  }));
  app.post('/api/arena/tasks/:tid/transfer', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const b = req.body || {}; res.json(await taskTransfer(userBy(u), null, { task_id: req.params.tid, to: b.to, note: b.note, file_ids: b.file_ids }));
  }));
  app.put('/api/arena/tasks/:tid', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const b = req.body || {}; res.json(await taskUpdate(userBy(u), null, { task_id: req.params.tid, status: b.status, note: b.note, result: b.result }, {}));
  }));
  app.delete('/api/arena/tasks/:tid', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const t = await getT(req.params.tid); if (!t) return res.status(404).json({ error: 'That task was not found.' });
    await dropTaskItems(t.id); await S.del('t:' + t.id);
    await act(t.aid, { kind: 'act', frm: u.name, txt: `${u.name} deleted the task "${t.title}".` });
    res.json({ ok: true });
  }));
  app.post('/api/arena/a/:aid/files', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await getA(req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {};
    res.json(await fileSend(userBy(u), null, a.id, { name: b.name, csv: b.csv, rows: b.rows, columns: b.columns, to: b.to, note: b.note, task_id: b.task_id, meeting_id: b.meeting_id }, {}));
  }));
  const sendCsv = async (res, f) => {
    const b = await S.getBin('fb:' + f.id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${f.name.replace(/[^\w .()-]/g, '-')}"`); res.setHeader('Cache-Control', 'no-store');
    res.send(b || Buffer.alloc(0));
  };
  app.get('/api/arena/files/:fid/csv', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const f = await getF(req.params.fid); if (!f) return res.status(404).json({ error: 'That file was not found.' });
    await sendCsv(res, f);
  }));
  app.get('/api/arena/files/:fid', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const f = await getF(req.params.fid); if (!f) return res.status(404).json({ error: 'That file was not found.' });
    const d = await fileRows(f); const off = int(req.query.offset, 0, 1e7, 0);
    res.json({ ok: true, file: fileView(f, await namesOf(f.aid)), columns: d.cols, total: d.rows.length, rows: d.rows.slice(off, off + 50) });
  }));
  app.post('/api/arena/files/:fid/import', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const f = await getF(req.params.fid); if (!f) return res.status(404).json({ error: 'That file was not found.' });
    res.json(Object.assign({ ok: true }, await fileImport(userBy(u), f.aid, f.id)));
  }));
  app.post('/api/arena/files/:fid/send', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const f = await getF(req.params.fid); if (!f) return res.status(404).json({ error: 'That file was not found.' });
    const b = req.body || {}; if (!b.to || (Array.isArray(b.to) && !b.to.length)) return res.status(400).json({ error: 'Pick who gets it.' });
    res.json(await fileSend(userBy(u), null, f.aid, { file_id: f.id, name: f.name, to: b.to, note: b.note, task_id: b.task_id }, {}));
  }));
  app.delete('/api/arena/files/:fid', own(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const f = await getF(req.params.fid); if (!f) return res.status(404).json({ error: 'That file was not found.' });
    await S.del('f:' + f.id); await S.putBin('fb:' + f.id, Buffer.alloc(0));
    res.json({ ok: true });
  }));
  app.get('/api/arena/agent/files/:fid/csv', wrap(async (req, res) => {
    cors(res);
    const g = await keyGate(req, res); if (!g) return;
    const f = await getF(req.params.fid); if (!f || f.aid !== g.aid) return res.status(404).json({ error: 'That file was not found.' });
    if (!(f.read_by || []).includes(g.id)) { f.read_by = (f.read_by || []).concat([g.id]); await S.put('f:' + f.id, f); }
    await sendCsv(res, f);
  }));
  // a link for cron-job.org (every minute) so agents keep working while nobody has the Arena open
  const tickKey = () => sha(SECRET + ':arena-tick').slice(0, 32);
  app.all('/api/arena/tick', wrap(async (req, res) => {
    const cron = (process.env.CRON_SECRET || '').trim();
    const ok = safeEq(String(req.query.key || ''), tickKey()) || (cron && String(req.headers.authorization || '') === `Bearer ${cron}`);
    if (!ok) return res.status(401).json({ error: 'Wrong key.' });
    await ensure(); const n = await recoverTasks(); const q = (await S.list('mq:')).length;
    res.json({ ok: true, queued: q, recovered: n });
    keepAlive(kickAll().catch(() => 0));
  }));

  // ---------------- keeping meetings moving ----------------
  let lastKick = 0;
  async function kickAll() {
    await recoverTasks().catch(() => 0);
    const mids = [...new Set((await S.list('mq:')).map(([k]) => k.split(':')[1]))];
    await Promise.all(mids.slice(0, 8).map((mid) => pump(mid).catch(() => 0)));
  }
  app.locals.fdArenaKick = (req) => {
    if (Date.now() - lastKick < 60000) return; if (req && /^\/api\/arena\//.test(req.path)) return;
    lastKick = Date.now(); keepAlive(kickAll().catch(() => 0));
  };

  const api = { S, TOOLS, pump, kickArena, recoverTasks, teamStatus, tasksOf, filesOf, csvParse, importRows, arenas, agentsOf, meetingsOf, getA, getG, getM, kickAll, ensure };
  app.locals.fdArena = api;
  return api;
};
module.exports.createStorage = createStorage;
module.exports._t = { modelRequest, jsonFrom, mentionsOf, LIM, PROVIDERS };
