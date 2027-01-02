'use strict';
// Task 68: the multi-agent Arena.
// Arenas (3 to start, more can be added) hold Communities. A Community is a team of 2 to 60 agents with one Leading AI
// (the supervisor), plus LinkedIn Researchers, Website Auditors, ICP Filters and Data Enrichers.
// Agents in an Arena share one message bus and one shared findings cache (so a cloned Community never audits the same site twice).
// The default pipeline takes a big pool of raw records (about 147,000), filters them against the owner's ICP for free,
// researches the best ones (LinkedIn data from the records first, public search for the shortlist only, live website audits),
// lets the Leading AI cross-check and rank them, and puts the top ones (about 2,000) in a review queue for a human to approve.
// Records live in their own tables (or files on the data disk), never in the main store.
// Work runs in short rounds (the host stops a request after a while): the page moves a run on while it is open,
// and any visit to the site moves running jobs on at most once a minute.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const B = require('./arena-brain.js');

const LIM = { records: 250000, rowsPerChunk: 5000, arenas: 12, communities: 40, agents: 60, agentsMin: 2, voice: 2.8 * 1024 * 1024, logKeep: 6000, lookupsPerRun: 300 };
const ROLES = { lead: 'Leading AI', linkedin: 'LinkedIn Researcher', website: 'Website Auditor', icp: 'ICP Filter', enrich: 'Data Enricher' };
const ROLE_PLURAL = { lead: 'Leading AI', linkedin: 'LinkedIn Researchers', website: 'Website Auditors', icp: 'ICP Filters', enrich: 'Data Enrichers' };
const MODEL_ROLES = ['lead', 'linkedin', 'website']; // the ICP filter and enricher run on every record, so they stay on free rules
const PROVIDERS = {
  openai: { name: 'OpenAI', model: 'gpt-4o-mini' },
  anthropic: { name: 'Claude', model: 'claude-haiku-4-5' },
  gemini: { name: 'Gemini', model: 'gemini-2.5-flash' },
  groq: { name: 'Groq', model: 'llama-3.3-70b-versatile' },
};
const DEFAULT_TEAM = { lead: 1, linkedin: 2, website: 2, icp: 1, enrich: 1 };
const now = () => new Date().toISOString();
const rid = (p, n) => p + crypto.randomBytes(n || 5).toString('hex');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
const int = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const safeEq = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const ID = { a: /^a[a-f0-9]{10}$/, c: /^c[a-f0-9]{12}$/, rk: /^[a-f0-9]{20}$/ };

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
function modelRequest(provider, key, model, system, user) {
  const m = model || PROVIDERS[provider].model;
  if (provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: { model: m, max_tokens: 700, system, messages: [{ role: 'user', content: user }] }, pick: (j) => j && j.content && j.content[0] && j.content[0].text };
  if (provider === 'gemini') return { url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', headers: { 'x-goog-api-key': key }, body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 700 } }, pick: (j) => j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts.map((p) => p.text || '').join('') };
  const base = provider === 'groq' ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1';
  return { url: base + '/chat/completions', headers: { Authorization: 'Bearer ' + key }, body: { model: m, max_tokens: 700, temperature: 0.2, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, pick: (j) => j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content };
}
function jsonFrom(t) {
  const s = String(t || ''); try { return JSON.parse(s); } catch (_) {}
  const m = /\{[\s\S]*\}/.exec(s); if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
  return null;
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

  // ---------------- arenas and communities ----------------
  let seeded = null;
  async function seed() {
    if (await S.get('arenas')) return;
    const ids = [];
    const names = ['Client Scouting', 'Arena 2', 'Arena 3'];
    for (let i = 0; i < names.length; i++) {
      const a = { id: rid('a'), name: names[i], about: i === 0 ? 'Finds and qualifies new clients: LinkedIn and website research, checked against your ICP.' : '', created_at: now(), webhook: null };
      await S.put('a:' + a.id, a); ids.push(a.id);
      const c = newCommunity(a.id, i === 0 ? 'Scouting Team A' : 'Community 1', i === 0 ? 'Client scouting' : '');
      await S.put('c:' + c.id, c);
    }
    await S.put('arenas', ids);
  }
  const ensure = () => seeded || (seeded = seed().catch((e) => { seeded = null; throw e; }));
  function agentsFor(team, prev) {
    const out = []; const old = prev || [];
    for (const role of Object.keys(ROLES)) {
      const n = role === 'lead' ? 1 : team[role] || 0;
      const mine = old.filter((x) => x.role === role);
      for (let i = 0; i < n; i++) {
        const o = mine[i] || { id: role + '-' + crypto.randomBytes(3).toString('hex'), role, done: 0 };
        o.name = role === 'lead' ? ROLES.lead : ROLES[role] + ' ' + (i + 1);
        out.push(o);
      }
    }
    return out;
  }
  function newCommunity(aid, name, project) {
    return { id: rid('c', 6), aid, name: str(name, 60) || 'Community', project: str(project, 80), created_at: now(), clone_of: null,
      agents: agentsFor(DEFAULT_TEAM), engines: { lead: { engine: 'builtin' }, linkedin: { engine: 'builtin' }, website: { engine: 'builtin' }, icp: { engine: 'builtin' }, enrich: { engine: 'builtin' } },
      icp: Object.assign({}, B.ICP_DEFAULT), icp_at: null, target: 2000, max_checks: 6000, public_li: true, lookups_cap: 200,
      run: { status: 'idle' }, files: [] };
  }
  const teamOf = (c) => { const t = {}; for (const r of Object.keys(ROLES)) t[r] = c.agents.filter((x) => x.role === r).length; return t; };
  const engineOf = (c, role) => ((c.engines || {})[role] || {}).engine || 'builtin';
  async function arenas() { await ensure(); const ids = (await S.get('arenas')) || []; const out = []; for (const id of ids) { const a = await S.get('a:' + id); if (a) out.push(a); } return out; }
  async function communities(aid) { await ensure(); return (await S.list('c:')).map((x) => x[1]).filter((c) => c && (!aid || c.aid === aid)).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); }
  const getC = async (cid) => (ID.c.test(String(cid)) ? S.get('c:' + cid) : null);
  async function patchC(cid, fn) { const c = await S.get('c:' + cid); if (!c) return null; const r = fn(c); await S.put('c:' + cid, c); return r === undefined ? c : r; }
  async function settings() { return Object.assign({ providers: {}, keys: [] }, (await S.get('settings')) || {}); }
  function providerKey(st, p) { const x = (st.providers || {})[p]; return x && x.enc ? { key: unseal(x.enc), model: x.model || PROVIDERS[p].model } : null; }

  // ---------------- message bus ----------------
  const bus = (aid, cid, list) => S.log(aid, cid, (Array.isArray(list) ? list : [list]).map((x) => ({ kind: x.kind || 'bus', frm: str(x.frm, 80), txt: str(x.txt, 2000), data: x.data })));
  async function webhook(aid, event, data) {
    const a = await S.get('a:' + aid); const h = a && a.webhook; if (!h || !h.url) return;
    const body = JSON.stringify({ event, arena: { id: a.id, name: a.name }, at: now(), data });
    const sig = crypto.createHmac('sha256', unseal(h.secret) || 'x').update(body).digest('hex');
    try { const W = web(); if (W) await W.safeFetch(h.url, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Arena-Event': event, 'X-Arena-Signature': 'sha256=' + sig }, timeout: 6000, redirects: 0, maxBytes: 20000 }); } catch (_) {}
  }
  async function notify(c, title, body) {
    try {
      const by = c.run && c.run.by;
      if (by && by !== 'admin' && app.locals.fdPushWorkers) await app.locals.fdPushWorkers([by], { title, body, url: '/team/#arena', tag: 'arena' });
      else if (push && push.sendMany) { const s = await opts.readStore(); const subs = Array.isArray(s.adminPush) ? s.adminPush : []; if (subs.length) await push.sendMany(subs, { title, body, url: '/arena', tag: 'arena' }, s); }
    } catch (_) {}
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
  async function importRows(c, rows, fileName) {
    const src = str(fileName, 60) || 'upload';
    const out = { added: 0, merged: 0, skipped: 0 };
    const counts = await S.counts(c.id); const total = Object.values(counts).reduce((x, y) => x + y, 0);
    const batch = []; const byKey = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) { out.skipped++; continue; }
      const r = B.normRecord(row, src); const keys = B.dupKeys(r);
      if (!keys.length || !(r.name || r.email || r.company)) { out.skipped++; continue; }
      const same = keys.map((k) => byKey.get(k)).find((x) => x);
      if (same) { same.r = mergeInto(same.r, r); for (const k of keys) { if (!same.keys.includes(k)) same.keys.push(k); byKey.set(k, same); } out.merged++; continue; }
      const it = { r, keys: keys.slice() }; batch.push(it); for (const k of keys) byKey.set(k, it);
    }
    const found = await S.keysLookup(c.id, [...byKey.keys()]);
    const oldRks = [...new Set(batch.map((it) => it.keys.map((k) => found.get(k)).find(Boolean)).filter(Boolean))];
    const old = new Map((await S.getRecs(c.id, oldRks)).map((x) => [x.rk, x]));
    const put = []; const pairs = []; let room = LIM.records - total;
    for (const it of batch) {
      const rk = it.keys.map((k) => found.get(k)).find(Boolean);
      if (rk && old.has(rk)) {
        const x = old.get(rk); x.d.r = mergeInto(x.d.r || {}, it.r); x.d.files = [...new Set([...(x.d.files || []), src])].slice(-8);
        if (['pre', 'drop'].includes(x.st)) { x.st = 'raw'; x.sc = null; delete x.d.pre; delete x.d.drop; }
        put.push(x); out.merged++;
        for (const k of it.keys) if (!found.has(k)) pairs.push([k, rk]);
        continue;
      }
      if (room <= 0) { out.skipped++; continue; }
      room--;
      const nrk = rkOf(it.keys[0]);
      put.push({ rk: nrk, st: 'raw', sc: null, d: { r: it.r, files: [src] } }); out.added++;
      for (const k of it.keys) pairs.push([k, nrk]);
    }
    await S.putRecs(c.id, put); await S.putKeys(c.id, pairs);
    if (room <= 0 && out.skipped) out.full = true;
    return out;
  }

  // ---------------- the pipeline ----------------
  const compact = (r) => { const o = {}; for (const k of ['name', 'title', 'company', 'domain', 'email', 'linkedin', 'location', 'src']) if (r[k]) o[k] = r[k]; return o; };
  const tally = (list) => { const m = new Map(); for (const x of list) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const agentsOf = (c, role) => c.agents.filter((a) => a.role === role);
  function needsOf(c) { const t = teamOf(c); return { li: t.linkedin > 0 ? engineOf(c, 'linkedin') : 'skip', web: t.website > 0 ? engineOf(c, 'website') : 'skip' }; }
  const isDone = (d, need) => ['li', 'web'].every((k) => need[k] === 'skip' || (d.done && d.done[k]));

  async function askModel(c, role, system, user) {
    const e = (c.engines || {})[role] || {}; const st = await settings(); const pk = providerKey(st, e.provider);
    if (!pk || !pk.key) { const err = new Error('No ' + ((PROVIDERS[e.provider] || {}).name || 'AI') + ' key saved'); err.nokey = true; throw err; }
    const W = web(); const rq = modelRequest(e.provider, pk.key, e.model || pk.model, system, user);
    const r = await W.safeFetch(rq.url, { method: 'POST', body: rq.body, headers: Object.assign({ 'Content-Type': 'application/json' }, rq.headers), accept: 'application/json', timeout: 25000, maxBytes: 400000, redirects: 0 });
    let j = null; try { j = JSON.parse(r.body.toString('utf8')); } catch (_) {}
    if (r.status === 401 || r.status === 403) { const err = new Error((PROVIDERS[e.provider] || {}).name + ' refused the key'); err.auth = true; throw err; }
    if (r.status === 429) { const err = new Error((PROVIDERS[e.provider] || {}).name + ' says you are over your limit or out of credit'); err.limit = true; throw err; }
    if (r.status >= 400) throw new Error((PROVIDERS[e.provider] || {}).name + ' error ' + r.status + ((j && j.error && j.error.message) ? ': ' + str(j.error.message, 160) : ''));
    const out = jsonFrom(rq.pick(j)); if (!out) throw new Error('The AI did not answer in the expected format');
    return out;
  }
  const icpText = (icp) => JSON.stringify(Object.fromEntries(Object.entries(icp).filter(([, v]) => v !== '' && v != null && v !== false && v !== 0 && !(Array.isArray(v) && !v.length))));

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
    // keep a small copy for other Communities in this Arena (the shared findings cache)
    await S.put(ck, { at: now(), page: Object.assign({}, page, { html: (page.html || '').slice(0, 120000) }) }).catch(() => {});
    return page;
  }

  // one record through the research agents that run on this server
  async function research(c, x, ctx) {
    const d = x.d; const r = d.r; d.done = d.done || {}; const need = ctx.need;
    if (need.web !== 'skip' && need.web !== 'external' && !d.done.web) {
      const page = await fetchSite(c.aid, r); let w = B.websiteFindings(r, page, c.icp);
      if (need.web === 'model' && page && page.ok && w.status === 'ok') {
        try {
          const txt = String(page.html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 5000);
          const m = await askModel(c, 'website', 'You audit a business website for a sales team. Answer only with JSON: {"positioning": string, "offers": string[], "gaps": string[], "fit": number 0-100}. "gaps" are concrete weaknesses a marketing agency could fix. Judge fit against this ICP: ' + icpText(c.icp), 'Website ' + r.domain + '\n' + txt);
          w = Object.assign({}, w, { positioning: str(m.positioning, 200) || w.positioning, offers: B.uniq([...(w.offers || []), ...(Array.isArray(m.offers) ? m.offers : [])].map((s) => str(s, 60))).slice(0, 8), gaps: B.uniq([...(w.gaps || []), ...(Array.isArray(m.gaps) ? m.gaps : [])].map((s) => str(s, 120))).slice(0, 8), score: Number.isFinite(+m.fit) ? Math.round((w.score + Math.max(0, Math.min(100, +m.fit))) / 2) : w.score, model: true });
          ctx.modelCalls++;
        } catch (e) { ctx.modelErr = ctx.modelErr || e; }
      }
      d.web = w; d.done.web = true; ctx.by.web.push(w);
    }
    if (need.li !== 'skip' && need.li !== 'external' && !d.done.li) {
      let pub = null;
      const hasLi = !!(r.linkedin || r.headline || r.posts);
      if (!hasLi && c.public_li && ctx.lookups < ctx.lookupCap && (r.name || (r.first && r.last))) {
        ctx.lookups++;
        try { const sc = leads() && leads().scout; if (sc && sc.linkedin) pub = await sc.linkedin({ first_name: r.first, last_name: r.last, name: r.name, location: r.location || r.country || '', keywords: r.company || r.title || '' }); } catch (_) { pub = { found: false, unavailable: true }; }
      }
      let li = B.linkedinFindings(r, pub, c.icp);
      if (need.li === 'model' && (r.headline || r.title || r.about || r.posts || (pub && pub.found))) {
        try {
          const m = await askModel(c, 'linkedin', 'You read LinkedIn profile data for a sales team. Answer only with JSON: {"signals": string[], "red_flags": string[], "role_match": boolean, "fit": number 0-100}. Use only the facts given. ICP: ' + icpText(c.icp), JSON.stringify({ name: r.name, title: r.title, headline: li.headline, about: r.about, posts: r.posts, last_post: r.last_post, followers: r.followers, company: r.company }));
          li = Object.assign({}, li, { signals: B.uniq([...(li.signals || []), ...(Array.isArray(m.signals) ? m.signals : [])].map((s) => str(s, 120))).slice(0, 8), red_flags: B.uniq([...(li.red_flags || []), ...(Array.isArray(m.red_flags) ? m.red_flags : [])].map((s) => str(s, 120))).slice(0, 5), role_match: typeof m.role_match === 'boolean' && (c.icp.roles || []).length ? m.role_match : li.role_match, score: Number.isFinite(+m.fit) ? Math.round((li.score + Math.max(0, Math.min(100, +m.fit))) / 2) : li.score, model: true });
          ctx.modelCalls++;
        } catch (e) { ctx.modelErr = ctx.modelErr || e; }
      }
      d.li = li; d.done.li = true; ctx.by.li.push(li);
    }
    if (isDone(d, need)) {
      if (teamOf(c).enrich > 0) { const e = B.enrich(r, { website: d.web || {}, linkedin: d.li || {} }); if (Object.keys(e).length) { d.enriched = Object.keys(e).filter((k) => k !== 'email_from'); d.r = Object.assign({}, r, e); ctx.enriched++; } }
      x.st = 'checked';
    }
  }

  async function decide(c, x, ctx) {
    const d = x.d; const cand = { r: d.r, pre: d.pre, li: d.li, web: d.web };
    let dec = B.leadDecide(cand, c.icp);
    if (dec.keep && engineOf(c, 'lead') === 'model') {
      try {
        const m = await askModel(c, 'lead', 'You are the Leading AI of a lead research team. Cross-check the LinkedIn and website findings against the ICP. Discard leads that do not fit. Answer only with JSON: {"keep": boolean, "adjust": number -15..15, "reason": string}.', 'ICP: ' + icpText(c.icp) + '\nICP notes from the owner: ' + str(c.icp.summary, 800) + '\nLead: ' + B.summaryOf(cand, dec) + '\nLinkedIn: ' + JSON.stringify(d.li || {}).slice(0, 1500) + '\nWebsite: ' + JSON.stringify(Object.assign({}, d.web || {}, { html: undefined })).slice(0, 1500));
        ctx.modelCalls++;
        if (m.keep === false) dec = { keep: false, drop: 'Leading AI: ' + (str(m.reason, 140) || 'not a fit') };
        else { dec = B.leadDecide(Object.assign({}, cand, { model: { adjust: +m.adjust || 0 } }), c.icp); if (m.reason) dec.why = B.uniq([str(m.reason, 160), ...dec.why]).slice(0, 5); d.model = { reason: str(m.reason, 200) }; }
      } catch (e) { ctx.modelErr = ctx.modelErr || e; }
    }
    if (!dec.keep) { x.st = 'drop'; x.sc = null; x.d = { r: compact(d.r), files: d.files, drop: dec.drop, by: 'lead' }; ctx.drops.push(dec.drop); return; }
    d.dec = dec; d.summary = B.summaryOf(cand, dec); x.sc = dec.score; x.st = 'kept'; ctx.kept++;
    if ((dec.flags || []).length) ctx.flagged++;
  }

  // a round of work for one Community; returns what happened
  async function step(cid, budget) {
    const until = Date.now() + (budget || 18000);
    if (!(await S.lease('lease:' + cid, (budget || 18000) + 15000))) return { busy: true };
    const out = { filtered: 0, researched: 0, decided: 0 };
    try {
      let c = await getC(cid); if (!c || c.run.status !== 'running') return out;
      const need = needsOf(c);
      const ctx = { need, by: { li: [], web: [] }, lookups: c.run.lookups || 0, lookupCap: Math.min(LIM.lookupsPerRun, c.lookups_cap == null ? 200 : c.lookups_cap), modelCalls: 0, modelErr: null, enriched: 0, kept: 0, flagged: 0, drops: [] };
      const logs = [];
      const lead = agentsOf(c, 'lead')[0] || { name: ROLES.lead, id: 'lead' };
      const stats = {};
      const credit = (role, n) => { const list = agentsOf(c, role); if (!list.length || !n) return; const each = Math.floor(n / list.length); let rest = n - each * list.length; for (const a of list) { const k = each + (rest-- > 0 ? 1 : 0); if (k) stats[a.id] = (stats[a.id] || 0) + k; } };
      let finished = false; let waiting = false;
      while (Date.now() < until - 1500) {
        const n = await S.counts(cid);
        // 1) ICP Filters: free rules on every raw record
        if (n.raw) {
          const list = await S.pick(cid, 'raw', 4000, false); const drops = []; let ok = 0;
          for (const x of list) {
            const p = B.prefilter(x.d.r, c.icp);
            if (p.ok) { x.st = 'pre'; x.sc = p.score; x.d.pre = { score: p.score, why: p.why }; ok++; }
            else { x.st = 'drop'; x.sc = null; x.d = { r: compact(x.d.r), files: x.d.files, drop: p.drop, by: 'icp' }; drops.push(p.drop); }
          }
          await S.putRecs(cid, list); out.filtered += list.length; credit('icp', list.length);
          const icps = agentsOf(c, 'icp'); const per = Math.ceil(list.length / Math.max(1, icps.length));
          icps.forEach((a, i) => { const part = Math.max(0, Math.min(per, list.length - i * per)); if (part) logs.push({ kind: 'work', frm: a.name, txt: `Checked ${fmt(part)} records against the ICP.` }); });
          const top = tally(drops).slice(0, 3).map(([k, v]) => `${fmt(v)} ${k}`).join(', ');
          logs.push({ kind: 'finding', frm: icps[0] ? icps[0].name : ROLES.icp, txt: `${fmt(ok)} of ${fmt(list.length)} passed the ICP${top ? '. Dropped: ' + top : ''}.`, data: { passed: ok, checked: list.length, dropped: tally(drops).slice(0, 6) } });
          continue;
        }
        // 2) Leading AI: cross-check researched records
        if (n.checked && engineOf(c, 'lead') !== 'external') {
          const list = await S.pick(cid, 'checked', engineOf(c, 'lead') === 'model' ? 12 : 300, true);
          const k0 = ctx.kept; const d0 = ctx.drops.length; const f0 = ctx.flagged;
          for (const x of list) { if (Date.now() > until - 1500) break; await decide(c, x, ctx); }
          const done = list.filter((x) => x.st !== 'checked'); await S.putRecs(cid, done); out.decided += done.length;
          const dropped = ctx.drops.slice(d0);
          logs.push({ kind: 'decision', frm: lead.name, txt: `Cross-checked ${fmt(done.length)} researched leads: kept ${fmt(ctx.kept - k0)}, discarded ${fmt(dropped.length)}${dropped.length ? ' (' + tally(dropped).slice(0, 3).map(([k, v]) => `${v} ${k}`).join(', ') + ')' : ''}${ctx.flagged - f0 ? `, ${ctx.flagged - f0} flagged for your review` : ''}.`, data: { kept: ctx.kept - k0, dropped: tally(dropped).slice(0, 6) } });
          if (ctx.modelErr && (ctx.modelErr.auth || ctx.modelErr.nokey || ctx.modelErr.limit)) break;
          continue;
        }
        // 3) research agents on the shortlist
        const inside = (v) => v === 'builtin' || v === 'model';
        const hasOutside = need.li === 'external' || need.web === 'external';
        let list = [];
        if (n.queue && (inside(need.li) || inside(need.web))) {
          const lanes0 = Math.max(1, Math.min(40, teamOf(c).website * 3 + teamOf(c).linkedin));
          const size = (need.li === 'model' || need.web === 'model') ? Math.min(lanes0, 10) : lanes0 * 4;
          list = (await S.pick(cid, 'queue', hasOutside ? Math.max(800, size) : size, true)).filter((x) => !((inside(need.li) ? (x.d.done || {}).li : true) && (inside(need.web) ? (x.d.done || {}).web : true))).slice(0, size);
        }
        if (list.length) {
          const lanes = Math.max(1, Math.min(40, teamOf(c).website * 3 + teamOf(c).linkedin));
          const w0 = ctx.by.web.length; const l0 = ctx.by.li.length; const e0 = ctx.enriched;
          let i = 0;
          await Promise.all(Array.from({ length: Math.min(lanes, list.length) }, async () => {
            while (i < list.length && Date.now() < until - 2500) { const x = list[i++]; try { await research(c, x, ctx); } catch (e) { x.d.err = str(e.message, 120); } }
          }));
          await S.putRecs(cid, list); out.researched += list.filter((x) => x.st === 'checked').length;
          const webs = ctx.by.web.slice(w0); const lis = ctx.by.li.slice(l0);
          credit('website', webs.length); credit('linkedin', lis.length); credit('enrich', ctx.enriched - e0);
          if (webs.length) {
            const st = tally(webs.map((w) => w.status)).map(([k, v]) => `${v} ${k === 'ok' ? 'live' : k === 'none' ? 'with no site' : k}`).join(', ');
            const gaps = tally(webs.flatMap((w) => w.gaps || [])).slice(0, 3);
            const wa = agentsOf(c, 'website');
            logs.push({ kind: 'finding', frm: wa.length > 1 ? `${wa.length} ${ROLE_PLURAL.website}` : (wa[0] || {}).name || ROLES.website, txt: `Audited ${webs.length} websites: ${st}.${gaps.length ? ' Common gaps: ' + gaps.map(([k, v]) => `${k.toLowerCase()} (${v})`).join(', ') + '.' : ''}`, data: { sample: webs.filter((w) => w.status === 'ok').slice(0, 2).map((w) => ({ url: w.url, status: w.status, positioning: w.positioning, offers: w.offers, gaps: w.gaps, score: w.score })) } });
          }
          if (lis.length) {
            const la = agentsOf(c, 'linkedin'); const found = lis.filter((l) => l.lookup === 'found').length; const rec = lis.filter((l) => l.source === 'record').length;
            logs.push({ kind: 'finding', frm: la.length > 1 ? `${la.length} ${ROLE_PLURAL.linkedin}` : (la[0] || {}).name || ROLES.linkedin, txt: `Read ${lis.length} LinkedIn profiles: ${rec} from your data${found ? `, ${found} found by public search` : ''}. ${lis.filter((l) => l.decision_maker).length} are decision makers, ${lis.filter((l) => l.activity && l.activity.level === 'high').length} are very active.`, data: { sample: lis.slice(0, 2).map((l) => ({ url: l.url, headline: l.headline, seniority: l.seniority, signals: l.signals, score: l.score })) } });
          }
          if (ctx.enriched - e0) logs.push({ kind: 'work', frm: (agentsOf(c, 'enrich')[0] || {}).name || ROLES.enrich, txt: `Filled in missing details (emails, company names, countries) on ${ctx.enriched - e0} leads.` });
          if (ctx.modelErr && (ctx.modelErr.auth || ctx.modelErr.nokey || ctx.modelErr.limit)) break;
          continue;
        }
        // 4) top up the shortlist until there are enough qualified leads
        const kept = (n.kept || 0) + (n.review || 0) + (n.approved || 0);
        const checks = c.run.checks || 0;
        if (kept < c.target && n.pre && checks < c.max_checks && (n.queue || 0) + (n.checked || 0) < 300) {
          const want = Math.min(n.pre, c.max_checks - checks, Math.max(50, Math.min(600, Math.ceil((c.target - kept) * 1.6))));
          const moved = await S.moveTop(cid, 'pre', 'queue', want);
          c.run.checks = checks + moved;
          logs.push({ kind: 'task', frm: lead.name, txt: `Shortlisted the next ${fmt(moved)} best matches for deep research (${fmt(kept)} of ${fmt(c.target)} qualified so far).` });
          continue;
        }
        // 5) rank, fill the review queue, finish (unless outside agents still have work)
        if (n.queue || n.checked) { waiting = true; break; }
        const inReview = (n.review || 0) + (n.approved || 0) + (n.rejected || 0);
        const add = Math.max(0, c.target - inReview);
        const moved = await S.moveTop(cid, 'kept', 'review', add);
        await S.moveAll(cid, 'kept', 'reserve');
        const n2 = await S.counts(cid);
        logs.push({ kind: 'decision', frm: lead.name, txt: `Done. Ranked the qualified leads and put the top ${fmt(moved)} in your review queue${n2.reserve ? ` (${fmt(n2.reserve)} more are kept in reserve)` : ''}. ${fmt(n2.drop || 0)} records were discarded.`, data: { review: n2.review || 0, reserve: n2.reserve || 0, dropped: n2.drop || 0 } });
        finished = true; break;
      }
      // save run state and agent stats
      c = await patchC(cid, (cc) => {
        cc.run.lookups = ctx.lookups; cc.run.checks = c.run.checks || cc.run.checks || 0; cc.run.rounds = (cc.run.rounds || 0) + 1; cc.run.model_calls = (cc.run.model_calls || 0) + ctx.modelCalls; cc.run.last_round = now();
        for (const a of cc.agents) if (stats[a.id]) a.done = (a.done || 0) + stats[a.id];
        cc.run.waiting = waiting ? 'outside' : '';
        if (ctx.modelErr) { cc.run.note = ctx.modelErr.message; if (ctx.modelErr.auth || ctx.modelErr.nokey || ctx.modelErr.limit) { cc.run.status = 'paused'; cc.run.note = ctx.modelErr.message + '. The run is paused: fix the key in Settings, or switch the agent to free rules, then resume.'; } }
        if (finished) { cc.run.status = 'done'; cc.run.finished_at = now(); cc.run.note = ''; }
      });
      if (ctx.modelErr) logs.push({ kind: 'error', frm: lead.name, txt: ctx.modelErr.message + ((ctx.modelErr.auth || ctx.modelErr.nokey || ctx.modelErr.limit) ? '. Run paused.' : '. Used free rules for those leads instead.') });
      if (waiting && !c.run.waited) { logs.push({ kind: 'task', frm: lead.name, txt: 'Waiting for your outside agents to send their findings.' }); await patchC(cid, (cc) => { cc.run.waited = true; }); }
      await bus(c.aid, cid, logs);
      if (finished) { keepAlive(S.tidy().catch(() => 0)); const n3 = await S.counts(cid); keepAlive(notify(c, 'Arena: leads ready to review', `${c.name}: ${fmt(n3.review || 0)} qualified leads are waiting for you.`)); keepAlive(webhook(c.aid, 'review.ready', { community: { id: c.id, name: c.name }, review: n3.review || 0 })); }
      return Object.assign(out, { finished, waiting });
    } finally { await S.release('lease:' + cid).catch(() => {}); }
  }

  async function startRun(c, u, restart) {
    if (B.icpEmpty(c.icp)) return { error: 'Set your ICP first. The Arena never guesses who your ideal client is.' };
    const n = await S.counts(c.id); const total = Object.values(n).reduce((a, b) => a + b, 0);
    if (!total) return { error: 'Add records first: upload a CSV or JSON file, or bring in leads from the Leads System.' };
    if (engineOf(c, 'lead') === 'model' || engineOf(c, 'linkedin') === 'model' || engineOf(c, 'website') === 'model') {
      const st = await settings(); for (const role of MODEL_ROLES) { const e = c.engines[role] || {}; if (e.engine === 'model' && !providerKey(st, e.provider)) return { error: `The ${ROLES[role]} is set to ${(PROVIDERS[e.provider] || {}).name || 'an AI provider'}, but no key is saved. Add the key in Settings or switch it to free rules.` }; }
    }
    if (restart !== false) await S.resetAll(c.id, ['approved', 'rejected']);
    await patchC(c.id, (cc) => { cc.run = { status: 'running', started_at: now(), by: u.id, by_name: u.name, rounds: 0, lookups: 0, checks: 0, model_calls: 0, target: cc.target }; });
    const lead = agentsOf(c, 'lead')[0] || { name: ROLES.lead }; const t = teamOf(c);
    const plan = [`${t.icp} ${t.icp === 1 ? ROLES.icp : ROLE_PLURAL.icp}: check all ${fmt(total)} records against your ICP (free rules).`];
    if (t.linkedin) plan.push(`${t.linkedin} ${t.linkedin === 1 ? ROLES.linkedin : ROLE_PLURAL.linkedin}: read roles, activity and posts for the shortlist${c.public_li ? ` (public search for up to ${c.lookups_cap} people with no LinkedIn data)` : ''}${engineOf(c, 'linkedin') === 'model' ? ' with your AI key' : engineOf(c, 'linkedin') === 'external' ? ' (your outside agents)' : ''}.`);
    if (t.website) plan.push(`${t.website} ${t.website === 1 ? ROLES.website : ROLE_PLURAL.website}: audit each shortlisted website for offers, positioning and gaps${engineOf(c, 'website') === 'model' ? ' with your AI key' : engineOf(c, 'website') === 'external' ? ' (your outside agents)' : ''}.`);
    if (t.enrich) plan.push(`${t.enrich} ${t.enrich === 1 ? ROLES.enrich : ROLE_PLURAL.enrich}: fill in missing emails, company names and countries.`);
    plan.push(`${lead.name}: cross-check everything against the ICP, discard mismatches and duplicates, rank, and send the top ${fmt(c.target)} to your review queue.`);
    await bus(c.aid, c.id, [{ kind: 'task', frm: lead.name, txt: `Run started by ${u.name}. Plan:\n• ` + plan.join('\n• ') }]);
    keepAlive(webhook(c.aid, 'run.started', { community: { id: c.id, name: c.name }, records: total, target: c.target }));
    return { ok: true, total };
  }

  // ---------------- access (same as the Leads System: the admin with the code, or workers the admin allowed) ----------------
  const badKeys = new Map();
  async function gate(req, res, o) {
    o = o || {};
    const L = leads(); if (!L || !L.arena) { res.status(503).json({ error: 'The Arena is starting up. Try again in a moment.' }); return null; }
    const w = await L.arena.who(req);
    if (!w || w.bad || w.kind === 'ai') { res.status(401).json({ error: 'Sign in first.' }); return null; }
    if (w.kind === 'admin' && w.locked) { res.status(423).json({ locked: true, error: 'Enter your code to open the Arena.' }); return null; }
    if (w.kind === 'worker' && w.denied) { res.status(403).json({ denied: true, error: 'The admin has not switched on the Arena for you.' }); return null; }
    if (o.admin && w.kind !== 'admin') { res.status(403).json({ error: 'Only the admin can change this.' }); return null; }
    return w;
  }
  async function keyGate(req, res) {
    const key = String(req.headers['x-arena-key'] || '').trim() || (String(req.headers.authorization || '').match(/^Bearer\s+(fda_\S+)/) || [])[1] || '';
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
    const f = badKeys.get(ip); if (f && f.n >= 10 && Date.now() - f.at < 15 * 60000) { res.status(429).json({ error: 'Too many wrong keys. Try again in 15 minutes.' }); return null; }
    if (key) {
      const st = await settings(); const h = sha(key); const k = st.keys.find((x) => safeEq(x.hash, h));
      if (k) return { kind: 'agent', id: 'agent:' + k.id, name: k.name || 'Outside agent', aid: k.aid || null };
    }
    badKeys.set(ip, { n: (f && Date.now() - f.at < 15 * 60000 ? f.n : 0) + 1, at: Date.now() });
    res.status(401).json({ error: key ? 'Wrong Arena key.' : 'Send your Arena key as "Authorization: Bearer fda_..." or an x-arena-key header.' }); return null;
  }
  const canArena = (u, aid) => !u.aid || u.aid === aid;

  // ---------------- views ----------------
  async function viewC(c, full) {
    const counts = await S.counts(c.id); const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const o = { id: c.id, aid: c.aid, name: c.name, project: c.project, created_at: c.created_at, clone_of: c.clone_of, team: teamOf(c), agents: c.agents.map((a) => ({ id: a.id, role: a.role, name: a.name, done: a.done || 0 })), engines: c.engines, target: c.target, max_checks: c.max_checks, public_li: c.public_li, lookups_cap: c.lookups_cap, run: c.run, counts, total, icp_empty: B.icpEmpty(c.icp), files: (c.files || []).slice(-12) };
    if (full) o.icp = c.icp;
    return o;
  }
  function costHint(c, counts) {
    const models = MODEL_ROLES.filter((r) => engineOf(c, r) === 'model');
    if (!models.length) return null;
    const checks = Math.min(c.max_checks, Math.max(c.target * 2, (counts.pre || 0) + (counts.queue || 0)) || c.target * 2);
    const calls = models.reduce((a, r) => a + (r === 'lead' ? Math.round(checks * 0.7) : checks), 0);
    return { roles: models, calls, tokens: calls * 1800 };
  }

  // ---------------- routes: pages data ----------------
  app.get('/api/arena/me', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    res.json({ ok: true, me: { id: u.id, name: u.name, kind: u.kind, admin: u.kind === 'admin' }, storage: S.kind });
  }));

  app.get('/api/arena/state', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const A = await arenas(); const C = await communities();
    const st = await settings();
    const out = { ok: true, storage: S.kind, me: { id: u.id, name: u.name, admin: u.kind === 'admin' }, roles: ROLES, providers: Object.fromEntries(Object.entries(PROVIDERS).map(([k, p]) => [k, { name: p.name, model: (st.providers[k] || {}).model || p.model, saved: !!(st.providers[k] && st.providers[k].enc), last4: u.kind === 'admin' ? (st.providers[k] || {}).last4 || '' : '' }])),
      arenas: A.map((a) => ({ id: a.id, name: a.name, about: a.about || '', created_at: a.created_at, webhook: a.webhook ? { url: a.webhook.url } : null, communities: C.filter((c) => c.aid === a.id).map((c) => c.id) })), communities: [] };
    for (const c of C) { const v = await viewC(c, false); v.cost = costHint(c, v.counts); out.communities.push(v); }
    if (u.kind === 'admin') out.keys = st.keys.map((k) => ({ id: k.id, name: k.name, last4: k.last4, aid: k.aid || null, created_at: k.created_at, used_at: k.used_at || null }));
    res.json(out);
  }));

  // ---------------- routes: arenas ----------------
  app.post('/api/arena/arenas', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const ids = (await S.get('arenas')) || []; if (ids.length >= LIM.arenas) return res.status(400).json({ error: `You can have up to ${LIM.arenas} Arenas.` });
    const a = { id: rid('a'), name: str((req.body || {}).name, 50) || `Arena ${ids.length + 1}`, about: str((req.body || {}).about, 200), created_at: now(), webhook: null };
    await S.put('a:' + a.id, a); ids.push(a.id); await S.put('arenas', ids);
    const c = newCommunity(a.id, 'Community 1', ''); await S.put('c:' + c.id, c);
    await bus(a.id, null, { kind: 'system', frm: 'Arena', txt: `${u.name} created this Arena.` });
    res.json({ ok: true, arena: a, community: await viewC(c) });
  }));
  app.put('/api/arena/arenas/:aid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = await S.get('a:' + req.params.aid); if (!a || !ID.a.test(req.params.aid)) return res.status(404).json({ error: 'That Arena was not found.' });
    const b = req.body || {};
    if (b.name !== undefined) a.name = str(b.name, 50) || a.name;
    if (b.about !== undefined) a.about = str(b.about, 200);
    if (b.webhook !== undefined) {
      if (u.kind !== 'admin') return res.status(403).json({ error: 'Only the admin can set webhooks.' });
      const url = str(b.webhook && b.webhook.url, 400);
      if (!url) a.webhook = null;
      else { const W = web(); if (!/^https:\/\//i.test(url) || !W || !W.checkUrl(url)) return res.status(400).json({ error: 'Use a public https:// address for the webhook.' }); const secret = 'whs_' + crypto.randomBytes(18).toString('base64url'); a.webhook = { url, secret: seal(secret) }; await S.put('a:' + a.id, a); return res.json({ ok: true, secret, note: 'Each webhook call is signed: X-Arena-Signature = sha256 HMAC of the body with this secret. It is shown only once.' }); }
    }
    await S.put('a:' + a.id, a); res.json({ ok: true });
  }));
  app.delete('/api/arena/arenas/:aid', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const ids = (await S.get('arenas')) || []; if (!ids.includes(req.params.aid)) return res.status(404).json({ error: 'That Arena was not found.' });
    if (ids.length <= 1) return res.status(400).json({ error: 'Keep at least one Arena.' });
    for (const c of await communities(req.params.aid)) { await S.clear(c.id); await S.del('c:' + c.id); }
    await S.delLogs(req.params.aid); await S.del('a:' + req.params.aid); await S.put('arenas', ids.filter((x) => x !== req.params.aid));
    res.json({ ok: true });
  }));

  // ---------------- routes: communities ----------------
  app.post('/api/arena/arenas/:aid/communities', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const a = ID.a.test(req.params.aid) && await S.get('a:' + req.params.aid); if (!a) return res.status(404).json({ error: 'That Arena was not found.' });
    const mine = await communities(a.id); if (mine.length >= LIM.communities) return res.status(400).json({ error: `An Arena can have up to ${LIM.communities} Communities.` });
    const c = newCommunity(a.id, str((req.body || {}).name, 60) || `Community ${mine.length + 1}`, (req.body || {}).project);
    await S.put('c:' + c.id, c);
    await bus(a.id, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} created the Community "${c.name}" with ${c.agents.length} agents.` });
    res.json({ ok: true, community: await viewC(c, true) });
  }));
  app.get('/api/arena/c/:cid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const v = await viewC(c, true); v.cost = costHint(c, v.counts); res.json({ ok: true, community: v });
  }));
  function applyTeam(c, team) {
    const t = Object.assign(teamOf(c), team || {});
    for (const r of ['linkedin', 'website', 'enrich']) t[r] = int(t[r], 0, 30, 0);
    t.icp = int(t.icp, 1, 10, 1); t.lead = 1;
    const sum = Object.values(t).reduce((a, b) => a + b, 0);
    if (sum < LIM.agentsMin) return `A Community needs at least ${LIM.agentsMin} agents.`;
    if (sum > LIM.agents) return `A Community can have up to ${LIM.agents} agents.`;
    c.agents = agentsFor(t, c.agents); return '';
  }
  function applyEngines(c, eng, st) {
    for (const [role, e] of Object.entries(eng || {})) {
      if (!ROLES[role] || !e) continue;
      const engine = ['builtin', 'model', 'external'].includes(e.engine) ? e.engine : 'builtin';
      if (!MODEL_ROLES.includes(role) && engine !== 'builtin') return `${ROLE_PLURAL[role]} run on every record, so they stay on free rules.`;
      const o = { engine };
      if (engine === 'model') {
        const p = PROVIDERS[e.provider] ? e.provider : Object.keys(PROVIDERS).find((k) => st && providerKey(st, k)) || 'openai';
        o.provider = p; if (e.model) o.model = str(e.model, 60);
      }
      c.engines[role] = o;
    }
    return '';
  }
  app.put('/api/arena/c/:cid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const b = req.body || {}; const st = await settings(); const notes = [];
    if (b.name !== undefined) c.name = str(b.name, 60) || c.name;
    if (b.project !== undefined) c.project = str(b.project, 80);
    if (b.target !== undefined) c.target = int(b.target, 1, 100000, c.target);
    if (b.max_checks !== undefined) c.max_checks = int(b.max_checks, 10, LIM.records, c.max_checks);
    if (b.public_li !== undefined) c.public_li = !!b.public_li;
    if (b.lookups_cap !== undefined) c.lookups_cap = int(b.lookups_cap, 0, LIM.lookupsPerRun, c.lookups_cap);
    const before = teamOf(c);
    if (b.team) { const e = applyTeam(c, b.team); if (e) return res.status(400).json({ error: e }); }
    if (b.engines) { const e = applyEngines(c, b.engines, st); if (e) return res.status(400).json({ error: e }); }
    if (b.icp) { c.icp = B.cleanIcp(b.icp, c.icp); c.icp_at = now(); notes.push('ICP saved.'); }
    await S.put('c:' + c.id, c);
    const after = teamOf(c); const changes = Object.keys(ROLES).filter((r) => before[r] !== after[r]).map((r) => `${ROLE_PLURAL[r]} ${before[r]} → ${after[r]}`);
    const logs = [];
    if (changes.length) logs.push({ kind: 'system', frm: 'Arena', txt: `${u.name} changed the team: ${changes.join(', ')}.` });
    if (b.engines) logs.push({ kind: 'system', frm: 'Arena', txt: `${u.name} changed how agents think: ${Object.keys(b.engines).filter((r) => ROLES[r]).map((r) => `${ROLES[r]} → ${engineName(c.engines[r])}`).join(', ')}.` });
    if (b.icp) logs.push({ kind: 'system', frm: 'Arena', txt: `${u.name} updated the ICP.`, data: { icp: JSON.parse(icpText(c.icp)) } });
    if (logs.length) await bus(c.aid, c.id, logs);
    const v = await viewC(c, true); v.cost = costHint(c, v.counts); res.json({ ok: true, community: v, notes });
  }));
  const engineName = (e) => (!e || e.engine === 'builtin' ? 'free rules' : e.engine === 'external' ? 'outside agents' : (PROVIDERS[e.provider] || {}).name || 'AI');
  async function cloneC(c, u, name, withRecords) {
    const mine = await communities(c.aid); if (mine.length >= LIM.communities) return { error: `An Arena can have up to ${LIM.communities} Communities.` };
    const k = newCommunity(c.aid, str(name, 60) || `${c.name} (copy)`, c.project);
    Object.assign(k, { clone_of: c.id, agents: agentsFor(teamOf(c)), engines: JSON.parse(JSON.stringify(c.engines)), icp: JSON.parse(JSON.stringify(c.icp)), icp_at: c.icp_at, target: c.target, max_checks: c.max_checks, public_li: c.public_li, lookups_cap: c.lookups_cap, files: (c.files || []).slice() });
    await S.put('c:' + k.id, k);
    if (withRecords) await S.copy(c.id, k.id);
    await bus(c.aid, k.id, { kind: 'system', frm: 'Arena', txt: `${u.name} cloned "${c.name}" as "${k.name}" (${k.agents.length} agents, same ICP${withRecords ? ', same records' : ''}). Both can run in parallel and share website findings.` });
    return { ok: true, community: k };
  }
  app.post('/api/arena/c/:cid/clone', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const r = await cloneC(c, u, (req.body || {}).name, (req.body || {}).records !== false);
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true, community: await viewC(r.community, true) });
  }));
  app.delete('/api/arena/c/:cid', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    if ((await communities(c.aid)).length <= 1) return res.status(400).json({ error: 'An Arena needs at least one Community.' });
    await S.clear(c.id); await S.del('c:' + c.id);
    await bus(c.aid, null, { kind: 'system', frm: 'Arena', txt: `${u.name} deleted the Community "${c.name}".` });
    res.json({ ok: true });
  }));

  // ---------------- routes: records ----------------
  app.post('/api/arena/c/:cid/records', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const b = req.body || {}; const rows = Array.isArray(b.rows) ? b.rows : null;
    if (!rows) return res.status(400).json({ error: 'Send the records as { rows: [...] }.' });
    if (rows.length > LIM.rowsPerChunk) return res.status(413).json({ error: `Send at most ${fmt(LIM.rowsPerChunk)} rows at a time.` });
    if (c.run.status === 'running') return res.status(409).json({ error: 'Pause the run before adding records.' });
    const r = await importRows(c, rows, b.file);
    if (b.final) {
      const n = await S.counts(c.id); const total = Object.values(n).reduce((x, y) => x + y, 0);
      await patchC(c.id, (cc) => { cc.files = [...(cc.files || []), { name: str(b.file, 80) || 'upload', rows: int(b.file_rows, 0, 1e7, 0), added: int(b.file_added, 0, 1e7, 0), at: now(), by: u.name }].slice(-20); });
      await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} added "${str(b.file, 80) || 'records'}": ${fmt(int(b.file_rows, 0, 1e7, 0))} rows, ${fmt(int(b.file_added, 0, 1e7, 0))} new after merging duplicates. The pool now has ${fmt(total)} records.` });
      r.total = total;
    }
    res.json(Object.assign({ ok: true }, r));
  }));
  app.get('/api/arena/leads-lists', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    res.json({ ok: true, lists: await leads().arena.lists(u.space) });
  }));
  app.post('/api/arena/c/:cid/records/from-leads', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    if (c.run.status === 'running') return res.status(409).json({ error: 'Pause the run before adding records.' });
    const listId = str((req.body || {}).list_id, 40);
    const rows = await leads().arena.leadsOf(u.space, listId);
    if (!rows.length) return res.status(400).json({ error: 'That list has no leads.' });
    const out = { added: 0, merged: 0, skipped: 0 };
    for (let i = 0; i < rows.length; i += LIM.rowsPerChunk) { const r = await importRows(c, rows.slice(i, i + LIM.rowsPerChunk), 'Leads System'); out.added += r.added; out.merged += r.merged; out.skipped += r.skipped; }
    const n = await S.counts(c.id); const total = Object.values(n).reduce((x, y) => x + y, 0);
    await patchC(c.id, (cc) => { cc.files = [...(cc.files || []), { name: 'Leads System' + (listId ? ' list' : ''), rows: rows.length, added: out.added, at: now(), by: u.name }].slice(-20); });
    await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} brought in ${fmt(rows.length)} leads from the Leads System: ${fmt(out.added)} new, ${fmt(out.merged)} merged with records already here.` });
    res.json(Object.assign({ ok: true, total }, out));
  }));
  app.delete('/api/arena/c/:cid/discarded', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    if (c.run.status === 'running') return res.status(409).json({ error: 'Pause the run first.' });
    const n = await S.delSt(c.id, 'drop'); keepAlive(S.tidy().catch(() => 0));
    await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} deleted ${fmt(n)} discarded records to free up space. If the same people are uploaded again they are checked again.` });
    res.json({ ok: true, deleted: n });
  }));
  app.delete('/api/arena/c/:cid/records', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    if (c.run.status === 'running') return res.status(409).json({ error: 'Pause the run first.' });
    await S.clear(c.id); await patchC(c.id, (cc) => { cc.files = []; cc.run = { status: 'idle' }; });
    await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} emptied the record pool.` });
    res.json({ ok: true });
  }));

  // ---------------- routes: runs ----------------
  app.post('/api/arena/c/:cid/run', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const a = str((req.body || {}).action, 20);
    if (a === 'start') { const r = await startRun(c, u, true); if (r.error) return res.status(400).json(r); keepAlive(step(c.id, 15000).catch(() => 0)); }
    else if (a === 'pause') { await patchC(c.id, (cc) => { if (cc.run.status === 'running') cc.run.status = 'paused'; }); await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} paused the run.` }); }
    else if (a === 'resume') {
      if (!['paused', 'error'].includes(c.run.status)) return res.status(400).json({ error: 'There is no paused run. Start a new run instead.' });
      await patchC(c.id, (cc) => { cc.run.status = 'running'; cc.run.note = ''; }); await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} resumed the run.` }); keepAlive(step(c.id, 15000).catch(() => 0));
    } else if (a === 'stop') { await patchC(c.id, (cc) => { cc.run.status = 'idle'; }); await bus(c.aid, c.id, { kind: 'system', frm: 'Arena', txt: `${u.name} stopped the run.` }); }
    else return res.status(400).json({ error: 'Unknown action.' });
    const v = await viewC(await getC(c.id)); res.json({ ok: true, community: v });
  }));
  app.post('/api/arena/c/:cid/tick', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    let r = {}; if (c.run.status === 'running') r = await step(c.id, int((req.body || {}).budget, 3000, 20000, 15000));
    res.json({ ok: true, step: r, community: await viewC(await getC(c.id)) });
  }));

  // ---------------- routes: logs (the inter-agent message bus) ----------------
  app.get('/api/arena/logs', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const aid = str(req.query.aid, 20); if (!ID.a.test(aid)) return res.status(400).json({ error: 'Pick an Arena.' });
    const kinds = str(req.query.kinds, 100).split(',').filter(Boolean);
    const list = await S.logs(aid, { cid: ID.c.test(String(req.query.cid || '')) ? req.query.cid : '', after: int(req.query.after, 0, 1e15, 0), before: int(req.query.before, 0, 1e15, 0), kinds, limit: int(req.query.limit, 1, 400, 150) });
    res.json({ ok: true, logs: list });
  }));

  // ---------------- routes: review queue ----------------
  const card = (x) => { const d = x.d || {}; const r = d.r || {}; return { rk: x.rk, st: x.st, score: x.sc, tier: d.dec ? d.dec.tier : null, name: r.name || '', title: r.title || '', company: r.company || '', email: r.email || '', email_from: r.email_from || '', linkedin: r.linkedin || (d.li && d.li.url) || '', website: r.website || '', domain: r.domain || '', location: r.location || r.country || '', summary: d.summary || '', why: d.dec ? d.dec.why : [], flags: d.dec ? d.dec.flags : [], drop: d.drop || '', li: d.li ? { headline: d.li.headline, seniority: d.li.seniority, signals: d.li.signals, red_flags: d.li.red_flags, activity: d.li.activity, topics: d.li.topics, source: d.li.source, score: d.li.score } : null, web: d.web ? { status: d.web.status, positioning: d.web.positioning, offers: d.web.offers, gaps: d.web.gaps, booking: d.web.booking, video: d.web.video, score: d.web.score, title: d.web.title } : null, model: d.model || null, reviewed_by: d.rev_by || '', files: d.files || [] }; };
  const ST_GROUPS = { review: ['review'], approved: ['approved'], rejected: ['rejected'], reserve: ['reserve'], dropped: ['drop'], queue: ['queue', 'checked'], pool: ['raw', 'pre'] };
  app.get('/api/arena/c/:cid/review', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const st = ST_GROUPS[req.query.st] || ST_GROUPS.review;
    const r = await S.find(c.id, { st, tier: ['A', 'B', 'C'].includes(req.query.tier) ? req.query.tier : '', q: str(req.query.q, 80), offset: int(req.query.offset, 0, 1e7, 0), limit: int(req.query.limit, 1, 100, 30) });
    res.json({ ok: true, total: r.total, leads: r.rows.map(card) });
  }));
  app.post('/api/arena/c/:cid/review', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const b = req.body || {}; const to = { approve: 'approved', reject: 'rejected', undo: 'review' }[b.decision];
    if (!to) return res.status(400).json({ error: 'Say approve, reject or undo.' });
    let rks = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x) => ID.rk.test(x)).slice(0, 5000);
    if (b.top) { const list = await S.pick(c.id, 'review', int(b.top, 1, 5000, 0), true); rks = list.filter((x) => !b.tier || (x.d.dec && x.d.dec.tier === b.tier)).map((x) => x.rk); }
    const n = await S.setSt(c.id, rks, to, { rev_by: u.name, rev_at: now() });
    if (n) await bus(c.aid, c.id, { kind: 'review', frm: u.name, txt: `${to === 'approved' ? 'Approved' : to === 'rejected' ? 'Rejected' : 'Moved back to review'} ${fmt(n)} lead${n === 1 ? '' : 's'}.` });
    res.json({ ok: true, changed: n, counts: await S.counts(c.id) });
  }));
  app.post('/api/arena/c/:cid/review/send', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const all = []; for (let off = 0; ; off += 100) { const r = await S.find(c.id, { st: ['approved'], offset: off, limit: 100 }); all.push(...r.rows); if (r.rows.length < 100 || all.length >= 20000) break; }
    const unsent = all.filter((x) => !x.d.sent);
    if (!unsent.length) return res.status(400).json({ error: all.length ? 'All approved leads were already sent.' : 'Approve some leads first.' });
    const withEmail = unsent.filter((x) => x.d.r && x.d.r.email);
    if (!withEmail.length) return res.status(400).json({ error: 'None of the approved leads has an email yet, so they cannot go into the Leads System.' });
    const rows = withEmail.map((x) => { const r = x.d.r; const d = x.d; return { email: r.email, first_name: r.first || '', last_name: r.last || '', company: r.company || '', title: r.title || '', custom_fields: { linkedin: r.linkedin || (d.li && d.li.url) || '', website: r.website || '', location: r.location || '', fit_score: String(x.sc == null ? '' : x.sc), tier: d.dec ? d.dec.tier : '', arena_summary: str(d.summary, 400), website_gaps: str(((d.web || {}).gaps || []).join('; '), 300) } }; });
    const name = str((req.body || {}).list_name, 80) || `Arena: ${c.name} ${new Date().toISOString().slice(0, 10)}`;
    const r = await leads().arena.importRows(u.space, rows, name, { id: u.id, name: u.name });
    await S.setSt(c.id, withEmail.map((x) => x.rk), 'approved', { sent: now() });
    await bus(c.aid, c.id, { kind: 'review', frm: u.name, txt: `Sent ${fmt(withEmail.length)} approved leads to the Leads System list "${name}"${unsent.length - withEmail.length ? ` (${fmt(unsent.length - withEmail.length)} have no email yet and stayed here)` : ''}. Nothing is emailed until a campaign is approved there.` });
    res.json(Object.assign({ ok: true, sent: withEmail.length, no_email: unsent.length - withEmail.length, list_name: name }, r));
  }));
  app.get('/api/arena/c/:cid/export.csv', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const c = await getC(req.params.cid); if (!c) return res.status(404).json({ error: 'That Community was not found.' });
    const st = ST_GROUPS[req.query.st] || ST_GROUPS.review;
    const cols = ['name', 'title', 'company', 'email', 'linkedin', 'website', 'location', 'score', 'tier', 'status', 'summary', 'why', 'website_gaps', 'linkedin_signals', 'flags'];
    const esc = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="arena-${(req.query.st || 'review').replace(/[^a-z]/g, '')}.csv"`);
    res.write(cols.join(',') + '\n');
    for (let off = 0; off < 50000; off += 500) {
      const r = await S.find(c.id, { st, offset: off, limit: 500 });
      for (const x of r.rows) { const k = card(x); res.write([k.name, k.title, k.company, k.email, k.linkedin, k.website, k.location, k.score, k.tier, k.st, k.summary, (k.why || []).join('; '), ((k.web || {}).gaps || []).join('; '), ((k.li || {}).signals || []).join('; '), (k.flags || []).join('; ')].map(esc).join(',') + '\n'); }
      if (r.rows.length < 500) break;
    }
    res.end();
  }));

  // ---------------- routes: chat with the Leading AI (typed or voice) ----------------
  async function runActions(c, acts, u) {
    const said = []; let cur = c; const st = await settings();
    for (const a of acts) {
      cur = await getC(cur.id);
      if (a.type === 'help') said.push('Tell me what to do in plain words, for example: "only coaches and consultants in the US and UK", "must have a website", "add 3 website agents", "use Claude for the Leading AI", "target 2,000 leads", "start the run", "clone this community as Team B", or "show the top 10".');
      else if (a.type === 'status') { const v = await viewC(cur); said.push(statusLine(cur, v.counts)); }
      else if (a.type === 'show_top') { const r = await S.find(cur.id, { st: ['review', 'approved', 'kept', 'reserve'], offset: 0, limit: Math.min(25, a.n || 10) }); said.push(r.rows.length ? 'Top leads right now:\n' + r.rows.map((x, i) => `${i + 1}. ${card(x).summary || card(x).name}`).join('\n') : 'There are no qualified leads yet. Start a run first.'); }
      else if (a.type === 'pause_run') { if (cur.run.status === 'running') { await patchC(cur.id, (cc) => { cc.run.status = 'paused'; }); said.push('Paused. Say "resume" when you want me to carry on.'); } else said.push('Nothing is running right now.'); }
      else if (a.type === 'resume_run') { if (['paused', 'error'].includes(cur.run.status)) { await patchC(cur.id, (cc) => { cc.run.status = 'running'; cc.run.note = ''; }); keepAlive(step(cur.id, 15000).catch(() => 0)); said.push('Resumed.'); } else said.push('There is no paused run. Say "start the run" to begin a new one.'); }
      else if (a.type === 'set_target') { await patchC(cur.id, (cc) => { cc.target = int(a.n, 1, 100000, cc.target); if (cc.max_checks < cc.target * 2) cc.max_checks = Math.min(LIM.records, cc.target * 3); }); said.push(`Target set: the top ${fmt(a.n)} qualified leads go to your review queue.`); }
      else if (a.type === 'set_pool') said.push(`Noted. Upload your ${fmt(a.n)} records with "Add records", in CSV or JSON. Big files go up in small parts automatically.`);
      else if (a.type === 'set_agents') {
        const t = teamOf(cur); const role = a.role === 'all' ? null : a.role;
        if (!role || role === 'lead') { said.push(role === 'lead' ? 'Each Community has exactly one Leading AI. Clone the Community if you want a second team.' : 'Say which agents, for example "add 2 website agents".'); continue; }
        const nv = a.mode === 'add' ? t[role] + a.n : a.mode === 'remove' ? t[role] - a.n : a.n;
        const e = await applyTeam(cur, { [role]: nv }); if (e) { said.push(e); continue; }
        await S.put('c:' + cur.id, cur); const t2 = teamOf(cur);
        said.push(`Done: ${t2[role]} ${t2[role] === 1 ? ROLES[role] : ROLE_PLURAL[role]} now (${cur.agents.length} agents in total).`);
        await bus(cur.aid, cur.id, { kind: 'system', frm: 'Arena', txt: `${u.name} changed the team: ${ROLE_PLURAL[role]} ${t[role]} → ${t2[role]}.` });
      } else if (a.type === 'set_engine') {
        const roles = a.role === 'all' ? MODEL_ROLES : [a.role];
        if (roles.some((r) => !MODEL_ROLES.includes(r))) { said.push(`${ROLE_PLURAL[a.role] || 'Those agents'} run on every record, so they stay on free rules.`); continue; }
        const eng = {}; for (const r of roles) eng[r] = { engine: a.engine, provider: a.provider };
        const e = applyEngines(cur, eng, st); if (e) { said.push(e); continue; }
        await S.put('c:' + cur.id, cur);
        const nm = engineName(cur.engines[roles[0]]);
        let line = `${roles.map((r) => ROLE_PLURAL[r]).join(', ')} now use ${nm}.`;
        if (a.engine === 'model' && !providerKey(st, cur.engines[roles[0]].provider)) line += ` Add your ${nm} key in Settings before you start.`;
        if (a.engine === 'model') line += ' Paid AI is billed by your provider for every lead it reads.';
        if (a.engine === 'external') line += ' Your outside agents pick up these tasks with an Arena key.';
        said.push(line);
      } else if (a.type === 'icp') {
        const next = a.set ? Object.assign({}, a.set) : {};
        if (a.add) for (const [k, v] of Object.entries(a.add)) next[k] = B.uniq([...(cur.icp[k] || []), ...v]);
        cur.icp = B.cleanIcp(next, cur.icp); cur.icp_at = now(); await S.put('c:' + cur.id, cur);
        said.push('ICP updated: ' + icpLine(cur.icp) + '.');
        await bus(cur.aid, cur.id, { kind: 'system', frm: 'Arena', txt: `${u.name} updated the ICP.`, data: { icp: JSON.parse(icpText(cur.icp)) } });
      } else if (a.type === 'start_run') {
        if (cur.run.status === 'running') { said.push('A run is already going.'); continue; }
        const r = await startRun(cur, u, true); if (r.error) { said.push(r.error); continue; }
        keepAlive(step(cur.id, 15000).catch(() => 0));
        said.push(`Started. I have given each agent its part (see the logs). ${fmt(r.total)} records are going through the ICP check now.`);
      } else if (a.type === 'clone_community') {
        const r = await cloneC(cur, u, a.name, true); if (r.error) { said.push(r.error); continue; }
        said.push(`Cloned as "${r.community.name}" with the same agents, ICP and records. Start it when you are ready; both can run side by side.`);
      } else if (a.type === 'create_community') {
        const mine = await communities(cur.aid); if (mine.length >= LIM.communities) { said.push(`An Arena can have up to ${LIM.communities} Communities.`); continue; }
        const k = newCommunity(cur.aid, a.name || `Community ${mine.length + 1}`, ''); await S.put('c:' + k.id, k);
        said.push(`Created the Community "${k.name}" with ${k.agents.length} agents. Its ICP is empty: set it before a run.`);
      }
    }
    return said;
  }
  const icpLine = (icp) => { const p = []; if (icp.roles.length) p.push('roles: ' + icp.roles.join(', ')); if (icp.industries.length) p.push('industries: ' + icp.industries.join(', ')); if (icp.countries.length) p.push('countries: ' + icp.countries.join(', ')); if (icp.keywords.length) p.push('keywords: ' + icp.keywords.join(', ')); if (icp.keywords_not.length) p.push('exclude: ' + icp.keywords_not.join(', ')); if (icp.roles_not.length) p.push('not: ' + icp.roles_not.join(', ')); if (icp.size_min != null || icp.size_max != null) p.push(`size ${icp.size_min == null ? 'any' : icp.size_min}–${icp.size_max == null ? 'any' : icp.size_max}`); if (icp.must_website) p.push('must have a website'); if (icp.must_linkedin) p.push('must have LinkedIn'); if (icp.must_email) p.push('must have an email'); if (icp.decision_makers) p.push('decision makers only'); if (icp.active_days) p.push(`posted in the last ${icp.active_days} days`); if (icp.min_followers) p.push(`${fmt(icp.min_followers)}+ followers`); return p.join('; ') || 'empty'; };
  function statusLine(c, n) {
    const total = Object.values(n).reduce((a, b) => a + b, 0); const r = c.run || {};
    const stage = n.raw ? `checking the ICP (${fmt(total - (n.raw || 0))} of ${fmt(total)} done)` : (n.queue || n.checked) ? `researching the shortlist (${fmt((n.queue || 0) + (n.checked || 0))} in progress)` : '';
    return `"${c.name}": ${r.status === 'running' ? 'running' + (stage ? ', ' + stage : '') : r.status || 'idle'}. ${fmt(total)} records, ${fmt(n.drop || 0)} discarded, ${fmt((n.kept || 0) + (n.review || 0) + (n.reserve || 0) + (n.approved || 0) + (n.rejected || 0))} qualified, ${fmt(n.review || 0)} waiting for your review, ${fmt(n.approved || 0)} approved.${r.note ? ' Note: ' + r.note : ''}`;
  }
  async function chat(aid, cid, text, u, voiceId) {
    const c = await getC(cid); if (!c || c.aid !== aid) return { error: 'Pick a Community in this Arena.' };
    await bus(aid, cid, { kind: 'chat', frm: u.name, txt: text, data: Object.assign({ who: 'user', uid: u.id }, voiceId ? { voice: voiceId } : {}) });
    let acts = B.parseCommand(text); let how = 'rules';
    if (!acts.length && engineOf(c, 'lead') === 'model') {
      try {
        const m = await askModel(c, 'lead', 'Turn the owner\'s instruction into JSON actions for a lead research Arena. Answer only with JSON {"actions": [...]}. Allowed actions: {"type":"status"}, {"type":"start_run"}, {"type":"pause_run"}, {"type":"resume_run"}, {"type":"show_top","n":10}, {"type":"set_target","n":2000}, {"type":"set_agents","role":"linkedin|website|icp|enrich","n":3,"mode":"set|add|remove"}, {"type":"set_engine","role":"lead|linkedin|website|all","engine":"builtin|model|external","provider":"openai|anthropic|gemini|groq"}, {"type":"clone_community","name":"..."}, {"type":"create_community","name":"..."}, {"type":"icp","set":{"roles":[],"roles_not":[],"industries":[],"keywords":[],"keywords_not":[],"countries":[],"size_min":null,"size_max":null,"must_website":false,"must_email":false,"decision_makers":false,"active_days":0,"min_followers":0}}. Only include ICP fields the owner actually said. Never invent anything. If nothing matches, return {"actions":[]}.', text);
        acts = (Array.isArray(m.actions) ? m.actions : []).filter((x) => x && typeof x.type === 'string').slice(0, 8); how = 'model';
      } catch (_) {}
    }
    let said;
    if (acts.length) said = await runActions(c, acts, u);
    else if (/\b(my )?(ideal (client|customer)s?|icp)\b/i.test(text) && text.length > 30) {
      await patchC(c.id, (cc) => { cc.icp = B.cleanIcp({ summary: text }, cc.icp); cc.icp_at = now(); });
      said = ['I saved your words as the ICP notes. The free filters need the exact rules too, so fill in roles, countries and the rest in the ICP panel (or tell me, for example "only founders and coaches in the US").'];
    } else said = ['I did not catch an instruction there. Say "help" to see what I can do, or try "status".'];
    const reply = said.join('\n\n');
    const lead = agentsOf(await getC(c.id) || c, 'lead')[0] || { name: ROLES.lead };
    await bus(aid, cid, { kind: 'chat', frm: lead.name, txt: reply, data: { who: 'lead', actions: acts.map((a) => a.type), how } });
    return { ok: true, reply, actions: acts, how };
  }
  app.post('/api/arena/chat', wrap(async (req, res) => {
    const u = await gate(req, res); if (!u) return;
    const b = req.body || {}; const text = str(b.text, 4000);
    if (!text) return res.status(400).json({ error: 'Type a message or record a voice note.' });
    const r = await chat(str(b.aid, 20), str(b.cid, 20), text, u, /^v[a-f0-9]{12}$/.test(String(b.voice || '')) ? b.voice : '');
    if (r.error) return res.status(400).json(r);
    const c = await getC(b.cid); res.json(Object.assign(r, { community: c ? await viewC(c, true) : null }));
  }));

  // voice notes: kept with the chat, transcribed in the browser (free) or with the owner's OpenAI / Groq key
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
      if (b.model !== undefined) cur.model = str(b.model, 60) || PROVIDERS[p].model;
      if (!cur.enc) return res.status(400).json({ error: 'Paste the key first.' });
      st.providers[p] = cur;
    }
    await S.put('settings', st); res.json({ ok: true });
  }));
  app.post('/api/arena/providers/:p/test', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const p = req.params.p; if (!PROVIDERS[p]) return res.status(404).json({ error: 'Unknown provider.' });
    const fake = { engines: { lead: { engine: 'model', provider: p } } };
    try { const j = await askModel(fake, 'lead', 'Answer only with JSON {"ok": true}.', 'Say ok.'); res.json({ ok: !!j, model: (await settings()).providers[p].model }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  }));
  app.post('/api/arena/keys', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const st = await settings(); if (st.keys.length >= 20) return res.status(400).json({ error: 'You can have up to 20 Arena keys.' });
    const aid = str((req.body || {}).aid, 20); if (aid && !(await S.get('a:' + aid))) return res.status(400).json({ error: 'That Arena was not found.' });
    const key = 'fda_' + crypto.randomBytes(24).toString('base64url');
    const k = { id: rid('k', 4), name: str((req.body || {}).name, 60) || 'Outside agent', hash: sha(key), last4: key.slice(-4), aid: aid || null, created_at: now() };
    st.keys.push(k); await S.put('settings', st);
    res.json({ ok: true, key, id: k.id, note: 'Copy it now: it is shown only once.' });
  }));
  app.delete('/api/arena/keys/:id', wrap(async (req, res) => {
    const u = await gate(req, res, { admin: true }); if (!u) return;
    const st = await settings(); const n = st.keys.length; st.keys = st.keys.filter((k) => k.id !== req.params.id);
    if (st.keys.length === n) return res.status(404).json({ error: 'That key was not found.' });
    await S.put('settings', st); res.json({ ok: true });
  }));

  // ---------------- routes: outside agents (Arena key) ----------------
  const touchKey = async (u) => { const st = await settings(); const k = st.keys.find((x) => 'agent:' + x.id === u.id); if (k && (!k.used_at || Date.now() - Date.parse(k.used_at) > 60000)) { k.used_at = now(); await S.put('settings', st); } };
  app.get('/api/arena/agent/state', wrap(async (req, res) => {
    const u = await keyGate(req, res); if (!u) return; await touchKey(u);
    const A = (await arenas()).filter((a) => canArena(u, a.id)); const C = await communities();
    const out = { ok: true, agent: u.name, arenas: [] };
    for (const a of A) { const cs = []; for (const c of C.filter((x) => x.aid === a.id)) { const v = await viewC(c, true); cs.push({ id: v.id, name: v.name, project: v.project, team: v.team, engines: v.engines, run: { status: v.run.status }, counts: v.counts, icp: v.icp, target: v.target }); } out.arenas.push({ id: a.id, name: a.name, communities: cs }); }
    out.help = { tasks: 'GET /api/arena/agent/tasks?cid=<community>&role=linkedin|website|lead&n=25', findings: 'POST /api/arena/agent/findings { cid, role, items: [{ rk, findings }] }', message: 'POST /api/arena/agent/message { cid, text, data }', command: 'POST /api/arena/agent/command { cid, text }' };
    res.json(out);
  }));
  app.get('/api/arena/agent/tasks', wrap(async (req, res) => {
    const u = await keyGate(req, res); if (!u) return;
    const c = await getC(req.query.cid); if (!c || !canArena(u, c.aid)) return res.status(404).json({ error: 'That Community was not found.' });
    const role = str(req.query.role, 20); if (!MODEL_ROLES.includes(role)) return res.status(400).json({ error: 'role must be linkedin, website or lead.' });
    if (engineOf(c, role) !== 'external') return res.status(409).json({ error: `The ${ROLES[role]} in this Community is not set to outside agents.` });
    if (c.run.status !== 'running') return res.json({ ok: true, tasks: [], note: 'No run is going.' });
    const n = int(req.query.n, 1, 100, 25); const t = Date.now(); const key = role === 'linkedin' ? 'li' : 'web';
    const list = role === 'lead' ? await S.pick(c.id, 'checked', 400, true) : await S.pick(c.id, 'queue', 600, true);
    const mine = list.filter((x) => (role === 'lead' || !(x.d.done && x.d.done[key])) && !((x.d.claim || {})[role] > t)).slice(0, n);
    for (const x of mine) { x.d.claim = Object.assign({}, x.d.claim, { [role]: t + 10 * 60000 }); }
    await S.putRecs(c.id, mine);
    await bus(c.aid, c.id, { kind: 'work', frm: u.name, txt: `Picked up ${mine.length} ${role === 'lead' ? 'leads to judge' : role === 'website' ? 'websites to audit' : 'LinkedIn profiles to read'}.` });
    await touchKey(u);
    res.json({ ok: true, icp: c.icp, tasks: mine.map((x) => ({ rk: x.rk, record: x.d.r, linkedin: x.d.li || null, website: x.d.web || null, prefilter: x.d.pre || null })) });
  }));
  app.post('/api/arena/agent/findings', wrap(async (req, res) => {
    const u = await keyGate(req, res); if (!u) return;
    const b = req.body || {}; const c = await getC(b.cid); if (!c || !canArena(u, c.aid)) return res.status(404).json({ error: 'That Community was not found.' });
    const role = str(b.role, 20); if (!MODEL_ROLES.includes(role)) return res.status(400).json({ error: 'role must be linkedin, website or lead.' });
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200).filter((x) => x && ID.rk.test(String(x.rk)) && x.findings && typeof x.findings === 'object');
    const recs = new Map((await S.getRecs(c.id, items.map((x) => x.rk))).map((x) => [x.rk, x]));
    const need = needsOf(c); const put = []; let kept = 0; let dropped = 0;
    const L = (v, n, m) => (Array.isArray(v) ? v : []).map((s) => str(s, m || 120)).filter(Boolean).slice(0, n);
    for (const it of items) {
      const x = recs.get(it.rk); if (!x) continue; const f = it.findings; x.d.done = x.d.done || {};
      if (role === 'website' && x.st === 'queue') { x.d.web = { url: x.d.r.website || '', status: ['ok', 'dead', 'parked', 'redirected', 'none', 'blocked'].includes(f.status) ? f.status : 'ok', positioning: str(f.positioning, 200), offers: L(f.offers, 8, 60), gaps: L(f.gaps, 8), signals: L(f.signals, 8), booking: !!f.booking, video: !!f.video, score: int(f.score, 0, 100, 50), by: u.name }; x.d.done.web = true; }
      else if (role === 'linkedin' && x.st === 'queue') { x.d.li = { url: str(f.url, 220) || x.d.r.linkedin || '', headline: str(f.headline, 220), seniority: str(f.seniority, 20), decision_maker: !!f.decision_maker, role_match: typeof f.role_match === 'boolean' ? f.role_match : null, signals: L(f.signals, 8), red_flags: L(f.red_flags, 5), source: 'outside', score: int(f.score, 0, 100, 50), by: u.name }; x.d.done.li = true; }
      else if (role === 'lead' && x.st === 'checked') {
        if (f.keep === false) { x.st = 'drop'; x.sc = null; x.d = { r: compact(x.d.r), files: x.d.files, drop: str(f.reason || f.drop, 140) || 'outside agent: not a fit', by: u.name }; dropped++; }
        else { const base = B.leadDecide({ r: x.d.r, pre: x.d.pre, li: x.d.li, web: x.d.web }, c.icp); const sc = int(f.score, 0, 100, base.keep ? base.score : 50); x.d.dec = { keep: true, score: sc, tier: sc >= 75 ? 'A' : sc >= 60 ? 'B' : 'C', why: L(f.why, 5, 160).length ? L(f.why, 5, 160) : base.why || [], flags: base.flags || [] }; x.d.summary = B.summaryOf({ r: x.d.r, li: x.d.li, web: x.d.web }, x.d.dec); x.sc = sc; x.st = 'kept'; kept++; }
        put.push(x); continue;
      } else continue;
      if (x.d.claim) delete x.d.claim[role];
      if (x.st === 'queue' && ['li', 'web'].every((k) => need[k] === 'skip' || x.d.done[k] || false)) x.st = 'checked';
      put.push(x);
    }
    await S.putRecs(c.id, put);
    if (put.length) await bus(c.aid, c.id, { kind: role === 'lead' ? 'decision' : 'finding', frm: u.name, txt: role === 'lead' ? `Judged ${put.length} leads: kept ${kept}, discarded ${dropped}.` : `Sent ${put.length} ${role === 'website' ? 'website audits' : 'LinkedIn findings'}.`, data: { sample: items.slice(0, 2).map((x) => x.findings) } });
    if (put.length && c.run.waited) await patchC(c.id, (cc) => { cc.run.waited = false; });
    await touchKey(u);
    res.json({ ok: true, saved: put.length });
  }));
  app.post('/api/arena/agent/message', wrap(async (req, res) => {
    const u = await keyGate(req, res); if (!u) return;
    const b = req.body || {}; const c = await getC(b.cid); if (!c || !canArena(u, c.aid)) return res.status(404).json({ error: 'That Community was not found.' });
    const text = str(b.text, 2000); if (!text) return res.status(400).json({ error: 'Send some text.' });
    let data = null; try { data = b.data && JSON.stringify(b.data).length < 8000 ? b.data : null; } catch (_) {}
    await bus(c.aid, c.id, { kind: 'bus', frm: u.name, txt: text, data }); res.json({ ok: true });
  }));
  app.post('/api/arena/agent/command', wrap(async (req, res) => {
    const u = await keyGate(req, res); if (!u) return;
    const b = req.body || {}; const c = await getC(b.cid); if (!c || !canArena(u, c.aid)) return res.status(404).json({ error: 'That Community was not found.' });
    const text = str(b.text, 4000); if (!text) return res.status(400).json({ error: 'Send some text.' });
    const r = await chat(c.aid, c.id, text, { id: u.id, name: u.name, kind: 'agent' }, '');
    if (r.error) return res.status(400).json(r); res.json(r);
  }));

  // ---------------- moving runs on ----------------
  let lastKick = 0;
  async function kickAll() {
    const list = (await communities()).filter((c) => c.run && c.run.status === 'running');
    for (const c of list.slice(0, 3)) await step(c.id, 12000).catch(() => 0);
  }
  app.locals.fdArenaKick = (req) => {
    if (Date.now() - lastKick < 60000) return; if (req && /^\/api\/arena\//.test(req.path)) return;
    lastKick = Date.now(); keepAlive(kickAll().catch(() => 0));
  };

  const api = { S, step, importRows: async (cid, rows, f) => importRows(await getC(cid), rows, f), communities, arenas, getC, startRun, chat, kickAll };
  app.locals.fdArena = api;
  return api;
};
module.exports.createStorage = createStorage;
module.exports._t = { modelRequest, jsonFrom, LIM, ROLES };
