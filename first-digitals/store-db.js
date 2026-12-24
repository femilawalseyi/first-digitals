'use strict';
// Database storage for the whole site (Supabase or any Postgres), used instead of the single GitHub Gist file.
//
// Why: one big file can only take ~500 saves an hour on GitHub, and two saves at the same moment can overwrite
// each other. Here the store is cut into small rows (every chat message, client, worker... is its own row), so:
//   - a save only writes the rows that changed (a new message = one small row),
//   - two people saving at the same time never wipe each other out (rows are checked before writing),
//   - each server only downloads rows that changed since it last looked (keeps data transfer tiny),
//   - a compressed copy of everything makes a cold start cheap.
// The rest of the app does not change: it still gets one store object, edits it, and saves it.

const zlib = require('zlib');

const SPLIT = 2000;          // a piece bigger than this (characters of JSON) gets its own row
const MARK_R = '{"$$fd":"r"}'; // "this value lives in its own row"
const MARK_A = '{"$$fd":"a"}'; // "this list is made of rows, one per item"
const LOCK = 4242017;        // one save at a time across all servers (keeps the change counter in commit order)
const SCHEMA = 'fd_app';     // own schema: not exposed by Supabase's public API

const esc = (s) => String(s).replace(/~/g, '~0').replace(/\//g, '~1');
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isMarker = (v) => isPlain(v) && typeof v.$$fd === 'string' && Object.keys(v).length === 1;

// a list of objects that each have their own unique id (messages, clients, workers...)
function idList(a) {
  if (!Array.isArray(a) || !a.length) return false;
  const seen = new Set(); let type = null;
  for (const e of a) {
    if (!isPlain(e)) return false;
    const id = e.id; const t = typeof id;
    if (!((t === 'string' && id) || (t === 'number' && Number.isFinite(id)))) return false;
    if (type && type !== t) return false;
    type = t; const k = String(id);
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

// keep each item's position number when the order did not change, so adding a message touches one row only
function orderOf(ids, known) {
  const n = ids.length; const out = new Array(n);
  let last = -Infinity; let fine = true;
  for (const o of known) if (o != null) { if (!(o > last)) { fine = false; break; } last = o; }
  if (!fine) { for (let i = 0; i < n; i++) out[i] = i + 1; return out; }
  let i = 0;
  while (i < n) {
    if (known[i] != null) { out[i] = known[i]; i++; continue; }
    let j = i; while (j < n && known[j] == null) j++;
    const lo = i > 0 ? out[i - 1] : null; const hi = j < n ? known[j] : null; const cnt = j - i;
    for (let t = 0; t < cnt; t++) {
      out[i + t] = lo == null && hi == null ? t + 1 : hi == null ? lo + t + 1 : lo == null ? hi - (cnt - t) : lo + ((hi - lo) * (t + 1)) / (cnt + 1);
    }
    i = j;
  }
  for (let k = 1; k < n; k++) if (!(out[k] > out[k - 1])) { for (let q = 0; q < n; q++) out[q] = q + 1; break; }
  return out;
}

// store object -> rows (Map key -> { coll, ord, data })
function encode(store, base) {
  const rows = new Map();
  const baseOrd = (key, coll) => { const r = base && base.get(key); return r && r.coll === coll ? r.ord : null; };
  function enc(path, v, force, coll, ord) {
    let text;
    if (v === null || typeof v !== 'object') text = JSON.stringify(v === undefined ? null : v);
    else if (Array.isArray(v)) {
      const whole = JSON.stringify(v);
      if (whole.length > SPLIT && idList(v)) {
        const keys = v.map((e) => path + '/#' + esc(String(e.id)));
        const ords = orderOf(keys, keys.map((k) => baseOrd(k, path)));
        v.forEach((e, i) => enc(keys[i], e, true, path, ords[i]));
        text = MARK_A;
      } else text = whole;
    } else {
      const parts = []; const kids = [];
      for (const k of Object.keys(v)) {
        const cv = v[k]; if (cv === undefined || typeof cv === 'function') continue;
        const t = enc(path + '/' + esc(k), cv, false);
        parts.push([k, t]); kids.push({ k, cv, len: t.length, i: parts.length - 1 });
      }
      let size = parts.reduce((s, p) => s + p[0].length + p[1].length + 4, 2);
      if (size > SPLIT) { // still too big: move the biggest inner objects into their own rows
        kids.sort((a, b) => b.len - a.len);
        for (const kid of kids) {
          if (size <= SPLIT) break;
          if (!(isPlain(kid.cv) || Array.isArray(kid.cv)) || kid.len < 256 || parts[kid.i][1] === MARK_R || parts[kid.i][1] === MARK_A) continue;
          enc(path + '/' + esc(kid.k), kid.cv, true);
          size -= kid.len - MARK_R.length; parts[kid.i][1] = MARK_R;
        }
      }
      text = '{' + parts.map((p) => JSON.stringify(p[0]) + ':' + p[1]).join(',') + '}';
      if (!force && text.length > SPLIT) force = true;
    }
    if (force || path === '') { rows.set(path, { coll: coll || null, ord: ord == null ? null : ord, data: text }); return MARK_R; }
    return text;
  }
  enc('', store, true);
  return rows;
}

// rows -> store object
function decode(rows, byColl) {
  function load(path) { const r = rows.get(path); return r ? fix(path, JSON.parse(r.data)) : undefined; }
  function list(path) {
    const keys = [...(byColl.get(path) || [])];
    keys.sort((a, b) => rows.get(a).ord - rows.get(b).ord);
    return keys.map((k) => load(k)).filter((x) => x !== undefined);
  }
  function fix(path, v) {
    if (!isPlain(v)) return v;
    for (const k of Object.keys(v)) {
      const cv = v[k]; const cp = path + '/' + esc(k);
      if (isMarker(cv)) {
        if (cv.$$fd === 'a') v[k] = list(cp);
        else { const x = load(cp); if (x === undefined) delete v[k]; else v[k] = x; }
      } else if (isPlain(cv)) fix(cp, cv);
    }
    return v;
  }
  return load('') || {};
}

// accepts the string exactly as Supabase shows it; copes with special characters in the password
function connConfig(url) {
  let s = String(url || '').trim().replace(/^['"]|['"]$/g, '').trim();
  const m = s.match(/^postgres(?:ql)?:\/\/(.*)$/i);
  if (!m) throw new Error('DATABASE_URL should start with postgresql://  (copy it from Supabase: Connect > Transaction pooler).');
  s = m[1];
  const q = s.indexOf('?'); const query = q >= 0 ? s.slice(q + 1) : ''; if (q >= 0) s = s.slice(0, q);
  const at = s.lastIndexOf('@'); if (at < 0) throw new Error('DATABASE_URL is missing the user and password part.');
  const userinfo = s.slice(0, at); const hostpart = s.slice(at + 1);
  const ci = userinfo.indexOf(':');
  const dec = (x) => { try { return decodeURIComponent(x); } catch (_) { return x; } };
  const user = dec(ci >= 0 ? userinfo.slice(0, ci) : userinfo); const password = dec(ci >= 0 ? userinfo.slice(ci + 1) : '');
  if (/YOUR[-_ ]PASSWORD/i.test(password)) throw new Error('DATABASE_URL still has [YOUR-PASSWORD] in it. Replace it with your database password (no square brackets).');
  const sl = hostpart.indexOf('/'); const hp = sl >= 0 ? hostpart.slice(0, sl) : hostpart; const database = dec(sl >= 0 ? hostpart.slice(sl + 1) : '') || 'postgres';
  const pm = hp.match(/^\[?([^\]]+?)\]?(?::(\d+))?$/); const host = pm ? pm[1] : hp; const port = Number(pm && pm[2] ? pm[2] : 5432);
  const local = /^(localhost|127\.0\.0\.1|::1)$/.test(host) || /(^|&)sslmode=disable(&|$)/.test(query);
  return { host, port, user, password, database, ssl: local ? false : { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 15000, connectionTimeoutMillis: 12000, allowExitOnIdle: true };
}

function createDbStore(opt) {
  const { Pool } = require('pg');
  const normalize = opt.normalize || ((x) => x);
  const pool = new Pool(connConfig(opt.url));
  pool.on('error', (e) => console.error('database (idle connection):', e.message));
  const q = (text, params) => pool.query(text, params);

  let rows = new Map(); let byColl = new Map(); let lastRev = 0; let loaded = false; let ready = null;
  let obj = null; let dirty = true; let syncing = null; let chain = Promise.resolve();
  let lastSync = 0; let snapRev = 0; let snapAt = 0; let writesSinceSnap = 0;
  const stats = { reads: 0, rowsIn: 0, saves: 0, rowsOut: 0, conflicts: 0, fullLoads: 0, snapLoads: 0, snapsWritten: 0, startedAt: new Date().toISOString(), lastError: '' };

  function setRow(k, r) {
    const old = rows.get(k);
    if (old && old.coll && old.coll !== r.coll) { const s = byColl.get(old.coll); if (s) s.delete(k); }
    rows.set(k, r);
    if (r.coll) { let s = byColl.get(r.coll); if (!s) byColl.set(r.coll, (s = new Set())); s.add(k); }
    dirty = true;
  }
  function dropRow(k) { const old = rows.get(k); if (!old) return; if (old.coll) { const s = byColl.get(old.coll); if (s) s.delete(k); } rows.delete(k); dirty = true; }
  function apply(list) {
    for (const r of list) {
      const rev = Number(r.rev);
      if (r.deleted) dropRow(r.k); else setRow(r.k, { coll: r.coll || null, ord: r.ord == null ? null : Number(r.ord), data: r.data, rev });
      if (rev > lastRev) lastRev = rev;
    }
    stats.rowsIn += list.length;
  }

  async function setup() {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK]);
      await c.query(`CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`);
      await c.query(`CREATE SEQUENCE IF NOT EXISTS ${SCHEMA}.rev_seq`);
      await c.query(`CREATE TABLE IF NOT EXISTS ${SCHEMA}.docs (k text PRIMARY KEY, coll text, ord double precision, data text, deleted boolean NOT NULL DEFAULT false, rev bigint NOT NULL DEFAULT nextval('${SCHEMA}.rev_seq'))`);
      await c.query(`CREATE INDEX IF NOT EXISTS docs_rev ON ${SCHEMA}.docs (rev)`);
      await c.query(`CREATE TABLE IF NOT EXISTS ${SCHEMA}.meta (k text PRIMARY KEY, n bigint, b bytea, at timestamptz DEFAULT now())`);
      // nobody but the site itself may read these tables (Supabase's public API keys are locked out)
      await c.query(`ALTER TABLE ${SCHEMA}.docs ENABLE ROW LEVEL SECURITY`);
      await c.query(`ALTER TABLE ${SCHEMA}.meta ENABLE ROW LEVEL SECURITY`);
      await c.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON SCHEMA ${SCHEMA} FROM anon, authenticated; END IF; END $$`);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  }

  async function fullLoad() {
    const meta = (await q(`SELECT k, n, b FROM ${SCHEMA}.meta WHERE k IN ('snap', 'purge')`)).rows;
    const purge = Number((meta.find((m) => m.k === 'purge') || {}).n || 0);
    const snap = meta.find((m) => m.k === 'snap');
    rows = new Map(); byColl = new Map(); lastRev = 0; dirty = true;
    if (snap && snap.b && Number(snap.n) >= purge) {
      const list = JSON.parse(zlib.gunzipSync(snap.b).toString('utf8'));
      for (const [k, coll, ord, data, rev] of list) setRow(k, { coll, ord, data, rev });
      lastRev = Number(snap.n); snapRev = lastRev; snapAt = Date.now(); stats.snapLoads++;
      await syncRows();
    } else {
      const all = (await q(`SELECT k, coll, ord, data, deleted, rev FROM ${SCHEMA}.docs`)).rows;
      apply(all); stats.fullLoads++;
    }
    loaded = true;
  }

  async function syncRows(c) {
    const res = (await (c || pool).query(`SELECT k, coll, ord, data, deleted, rev FROM ${SCHEMA}.docs WHERE rev > $1
      UNION ALL SELECT '~purge', NULL, NULL, NULL, false, n FROM ${SCHEMA}.meta WHERE k = 'purge' ORDER BY rev`, [lastRev])).rows;
    const p = res.find((r) => r.k === '~purge');
    if (p && Number(p.rev) > lastRev && lastRev > 0) { if (c) throw Object.assign(new Error('resync'), { resync: true }); return fullLoad(); } // we were away so long that old deletions were cleared
    apply(res.filter((r) => r.k !== '~purge'));
  }

  async function init() {
    await setup();
    await fullLoad();
    if (!rows.has('')) await migrate();
  }
  function start() { if (!ready) ready = init().catch((e) => { ready = null; stats.lastError = e.message; throw e; }); return ready; }

  // first switch-on: copy everything from the old storage (GitHub Gist or file) into the database
  async function migrate() {
    const seed = normalize(await opt.seed());
    if (!seed || typeof seed !== 'object') throw new Error('Could not read the existing data to copy into the database.');
    const enc = encode(seed, null);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK]);
      const has = (await c.query(`SELECT 1 FROM ${SCHEMA}.docs WHERE k = '' AND NOT deleted`)).rows.length;
      if (!has) await writeRows(c, [...enc].map(([k, r]) => ({ k, ...r })), []);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    await fullLoad();
    await writeSnapshot().catch(() => {});
    stats.migratedAt = new Date().toISOString();
  }

  async function writeRows(c, up, del) {
    const out = [];
    for (let i = 0; i < up.length; i += 2000) {
      const part = up.slice(i, i + 2000);
      const r = await c.query(`INSERT INTO ${SCHEMA}.docs (k, coll, ord, data) SELECT * FROM unnest($1::text[], $2::text[], $3::float8[], $4::text[])
        ON CONFLICT (k) DO UPDATE SET coll = EXCLUDED.coll, ord = EXCLUDED.ord, data = EXCLUDED.data, deleted = false, rev = nextval('${SCHEMA}.rev_seq') RETURNING k, rev`,
        [part.map((x) => x.k), part.map((x) => x.coll), part.map((x) => x.ord), part.map((x) => x.data)]);
      const byK = new Map(part.map((p) => [p.k, p]));
      out.push(...r.rows.map((x) => ({ ...byK.get(x.k), k: x.k, rev: x.rev })));
    }
    if (del.length) {
      const r = await c.query(`UPDATE ${SCHEMA}.docs SET deleted = true, data = NULL, rev = nextval('${SCHEMA}.rev_seq') WHERE k = ANY($1::text[]) RETURNING k, rev`, [del.map((x) => x.k)]);
      out.push(...r.rows.map((x) => ({ k: x.k, rev: x.rev, deleted: true })));
    }
    return out;
  }

  async function sync() {
    await start();
    if (!syncing) syncing = syncRows().finally(() => { syncing = null; });
    await syncing; stats.reads++; lastSync = Date.now();
  }
  function current() { if (dirty || !obj) { obj = decode(rows, byColl); dirty = false; } return obj; }
  async function read() { await sync(); return JSON.parse(JSON.stringify(current())); }

  // Saves happen one at a time across every server: lock, catch up on the latest rows, make the change, write only
  // the rows that changed, unlock. Nothing is ever overwritten and nothing is run twice (so no double emails).
  async function lockedSave(mutator) {
    const c = await pool.connect();
    let open = false;
    try {
      await c.query(`BEGIN; SET LOCAL lock_timeout = '25s'; SET LOCAL idle_in_transaction_session_timeout = '30s'; SELECT pg_advisory_xact_lock(${LOCK});`);
      open = true;
      await syncRows(c);
      const base = new Map(rows); const store = JSON.parse(JSON.stringify(current()));
      const result = await mutator(store);
      const next = encode(normalize(store), base);
      const up = []; const del = [];
      for (const [k, r] of next) { const b = base.get(k); if (!b || b.data !== r.data || b.coll !== r.coll || b.ord !== r.ord) up.push({ k, ...r }); }
      for (const k of base.keys()) if (!next.has(k)) del.push({ k });
      let done = [];
      if (up.length || del.length) done = await writeRows(c, up, del);
      await c.query('COMMIT'); open = false;
      for (const d of done) { if (d.deleted) dropRow(d.k); else setRow(d.k, { coll: d.coll || null, ord: d.ord == null ? null : d.ord, data: d.data, rev: Number(d.rev) }); }
      if (done.length) { stats.saves++; stats.rowsOut += done.length; writesSinceSnap++; stats.lastSaveAt = new Date().toISOString(); }
      return { result, changed: done.length > 0 };
    } catch (e) {
      if (open) await c.query('ROLLBACK').catch(() => {});
      if (e && e.code === '55P03') { const x = new Error('The database is very busy right now. Please try again in a moment.'); x.status = 503; throw x; }
      throw e;
    } finally { c.release(); }
  }

  async function writeSnapshot() {
    await syncRows();
    const list = [...rows].map(([k, r]) => [k, r.coll, r.ord, r.data, r.rev]);
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(list)), { level: 6 });
    await q(`INSERT INTO ${SCHEMA}.meta (k, n, b, at) VALUES ('snap', $1, $2, now()) ON CONFLICT (k) DO UPDATE SET n = EXCLUDED.n, b = EXCLUDED.b, at = now() WHERE ${SCHEMA}.meta.n < EXCLUDED.n`, [lastRev, gz]);
    snapRev = lastRev; snapAt = Date.now(); writesSinceSnap = 0; stats.snapsWritten++; stats.snapBytes = gz.length;
  }
  async function housekeeping() {
    if (writesSinceSnap >= 400 || (writesSinceSnap > 0 && Date.now() - snapAt > 30 * 60000)) await writeSnapshot().catch((e) => console.error('database snapshot:', e.message));
    if (Math.random() < 0.002) { // now and then, clear out deletions older than ~20,000 changes
      const cut = lastRev - 20000;
      if (cut > 0 && cut < snapRev) await q(`WITH d AS (DELETE FROM ${SCHEMA}.docs WHERE deleted AND rev < $1) INSERT INTO ${SCHEMA}.meta (k, n) VALUES ('purge', $1) ON CONFLICT (k) DO UPDATE SET n = GREATEST(${SCHEMA}.meta.n, EXCLUDED.n)`, [cut]).catch(() => {});
    }
  }

  function mutate(mutator) {
    const op = chain.then(async () => {
      await start();
      let out;
      try { out = await lockedSave(mutator); } catch (e) {
        if (!e || !e.resync) throw e;
        await fullLoad(); out = await lockedSave(mutator); // only reached before the change was made, so nothing runs twice
      }
      if (out.changed) { await housekeeping(); if (opt.afterSave) await opt.afterSave(api).catch(() => {}); }
      return out.result;
    });
    chain = op.catch(() => {});
    return op;
  }

  async function status() {
    await start();
    const size = (await q(`SELECT count(*) FILTER (WHERE NOT deleted) AS live, count(*) AS total, pg_total_relation_size('${SCHEMA}.docs') AS bytes FROM ${SCHEMA}.docs`)).rows[0];
    return { ok: true, rows: Number(size.live), tombstones: Number(size.total) - Number(size.live), tableBytes: Number(size.bytes), lastRev, ...stats };
  }
  async function test() { const r = await q('SELECT version() AS v'); return String(r.rows[0].v).split(',')[0]; }
  async function wipe() { await q(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`); rows = new Map(); byColl = new Map(); lastRev = 0; loaded = false; ready = null; dirty = true; }
  function end() { return pool.end().catch(() => {}); }

  // claim a job for this server only, at most once per `everyMs` (used for the GitHub backup copy)
  async function claim(name, everyMs) {
    const now = Date.now();
    const r = await q(`INSERT INTO ${SCHEMA}.meta (k, n, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET n = EXCLUDED.n, at = now() WHERE ${SCHEMA}.meta.n < $3 RETURNING k`, [name, now, now - everyMs]);
    return r.rows.length > 0;
  }
  async function metaGet(name) { const r = await q(`SELECT n, at FROM ${SCHEMA}.meta WHERE k = $1`, [name]); return r.rows[0] || null; }
  function lastSyncAt() { return lastSync; }
  const api = { read, mutate, status, test, wipe, end, start, writeSnapshot, claim, metaGet, current: () => JSON.parse(JSON.stringify(current())), lastSyncAt, _debug: () => ({ rows, byColl, lastRev }) };
  return api;
}

module.exports = { createDbStore, encode, decode, orderOf, connConfig, SPLIT };
