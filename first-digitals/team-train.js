'use strict';
// ============================================================
// TRAINING PACKS (Task 37): teach the team AI new words and meanings WITHOUT a code upload.
// A pack is data only: word swaps ("b roll" -> "b-roll"), phrase lists (what counts as a complaint, a request for files,
// a hold-up, a video-editing word...), extra example questions for the meaning reader, and test sentences.
//
// Safety rules:
//  1. Data only. Phrases are plain words (letters, digits, spaces, - ' &, and * = "up to 3 words"); they are turned into
//     safe patterns here. A pack can't add code, new answers, or change penalties, approvals, pay or who sees what.
//  2. Every pack takes an exam before it is used: built-in guard sentences must all still pass, every question the AI
//     already answered must get the same answer, the pack's own tests must not get worse, and its examples may not
//     clash with the built-in ones. If any of that fails, the pack is refused and the AI keeps what it had.
//  3. The last 10 packs are kept. Undo (admin page or trainer) goes back one step; "Switch off" goes back to built-in only.
//  4. Uploading needs the TRAINER KEY, made by the admin on the private learning page (login + 6-digit code).
//     The key opens only /api/train: it can't read chats, clients, workers or anything else. The admin can replace or
//     switch it off at any time. Only a fingerprint (hash) of the key is stored.
//  5. Stored in the database (Supabase) in its own table, or on the data disk when there is no database.
//  6. Meaning heads (optional): small learned weights that read a message's MEANING fingerprint (the same model the
//     tone reader uses) to tell the skill, the kind of hold-up and whether files are being asked for. They are only
//     used when the word rules found nothing, only when they are clearly sure, and they take the same exam.
// ============================================================
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LIMITS = { bytes: 3.5 * 1024 * 1024, syn: 4000, perList: 800, phraseLen: 60, examples: 4000, tests: 3000, history: 10, nameLen: 80, headLabels: 12 };
const HEADS = { skill: { type: 'softmax', labels: ['none', 'video', 'design', 'brand', 'motion', 'social', 'web', 'uiux', 'ads', 'data'] }, block: { type: 'sigmoid', labels: ['payment', 'data', 'device', 'software', 'power', 'client', 'files', 'health'] }, need: { type: 'sigmoid', labels: ['files'] } };
const CUE_KEYS = ['shout', 'rude', 'embarrass', 'threat', 'meetings', 'override', 'interrupt', 'withhold', 'general'];
const PART_KEYS = ['files', 'penalty', 'now', 'late', 'relay', 'more'];
const BLOCKER_KINDS = ['payment', 'data', 'device', 'software', 'power', 'client', 'files', 'health'];
const SKILL_IDS = ['video', 'design', 'brand', 'motion', 'social', 'web', 'uiux', 'ads', 'data'];
const EXPECT_KEYS = ['skill', 'concern', 'parts', 'blockers', 'intent', 'unsure', 'nofiles'];
const PHRASE = /^[a-z0-9&](?:[a-z0-9 '&\-*]{0,58}[a-z0-9&])?$/;
const SWAP_TO = /^[a-z0-9&](?:[a-z0-9 '&\-]{0,58}[a-z0-9&])?$/;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normPhrase = (p) => String(p == null ? '' : p).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
function phraseSrc(p) {
  const toks = p.split(' '); let s = '';
  toks.forEach((tk, i) => {
    if (tk === '*') { s += '(?:[^\\s.?!]+\\s+){0,3}'; return; }
    s += esc(tk).replace(/\\-/g, '[- ]?').replace(/-/g, '[- ]?');
    if (i < toks.length - 1) s += '\\s+';
  });
  return s;
}
function listRe(list) {
  if (!list || !list.length) return null;
  const src = [...list].sort((a, b) => b.length - a.length).map(phraseSrc).join('|');
  return new RegExp('(?<![a-z0-9])(?:' + src + ')(?![a-z0-9])', 'gi');
}

// ---------- checking a pack (shape, sizes, characters) ----------
function validate(pack, opt) {
  opt = opt || {};
  const errs = []; const P = pack && typeof pack === 'object' && !Array.isArray(pack) ? pack : null;
  if (!P) return { ok: false, errors: ['The pack must be a JSON object.'] };
  const bytes = Buffer.byteLength(JSON.stringify(P), 'utf8');
  if (bytes > LIMITS.bytes) errs.push(`The pack is ${(bytes / 1048576).toFixed(1)} MB; the limit is 3.5 MB.`);
  const allowed = new Set(['v', 'name', 'note', 'model', 'syn', 'cues', 'parts', 'blockers', 'skills', 'examples', 'tests', 'heads']);
  Object.keys(P).forEach((k) => { if (!allowed.has(k)) errs.push(`Unknown part "${k}".`); });
  if (P.v !== 1) errs.push('Pack version (v) must be 1.');
  const out = { v: 1, name: String(P.name || 'Pack').replace(/[^\w .,:()'&-]/g, '').slice(0, LIMITS.nameLen) || 'Pack', note: String(P.note || '').replace(/[<>]/g, '').slice(0, 400), model: String(P.model || '').slice(0, 60), syn: [], cues: {}, parts: {}, blockers: {}, skills: {}, examples: [], tests: [] };
  // word swaps
  const syn = Array.isArray(P.syn) ? P.syn : P.syn == null ? [] : (errs.push('syn must be a list of [from, to] pairs.'), []);
  if (syn.length > LIMITS.syn) errs.push(`Too many word swaps (${syn.length}; limit ${LIMITS.syn}).`);
  const seenFrom = new Set();
  syn.slice(0, LIMITS.syn).forEach((pair, i) => {
    if (!Array.isArray(pair) || pair.length !== 2) { errs.push(`syn[${i}] must be [from, to].`); return; }
    const a = normPhrase(pair[0]); const b = normPhrase(pair[1]);
    if (!PHRASE.test(a) || a.includes('*')) errs.push(`syn[${i}] "from" has characters that are not allowed: "${String(pair[0]).slice(0, 40)}"`);
    else if (!SWAP_TO.test(b)) errs.push(`syn[${i}] "to" has characters that are not allowed: "${String(pair[1]).slice(0, 40)}"`);
    else if (a === b) { /* nothing to swap */ } else if (!seenFrom.has(a)) { seenFrom.add(a); out.syn.push([a, b]); }
  });
  // phrase lists
  const lists = (field, keys) => {
    const src = P[field]; if (src == null) return;
    if (typeof src !== 'object' || Array.isArray(src)) { errs.push(`${field} must be an object of lists.`); return; }
    Object.keys(src).forEach((k) => {
      if (!keys.includes(k)) { errs.push(`${field}.${k} is not a known kind (allowed: ${keys.join(', ')}).`); return; }
      const arr = Array.isArray(src[k]) ? src[k] : (errs.push(`${field}.${k} must be a list.`), []);
      if (arr.length > LIMITS.perList) errs.push(`${field}.${k} has ${arr.length} phrases; the limit is ${LIMITS.perList}.`);
      const clean = [...new Set(arr.slice(0, LIMITS.perList).map(normPhrase))];
      clean.forEach((p) => { if (!PHRASE.test(p) || /^\*|\*$/.test(p) || /\*\s*\*/.test(p) || p.replace(/[^a-z0-9]/g, '').length < 2) errs.push(`${field}.${k}: "${p.slice(0, 40)}" is not allowed (plain words only; * only between words).`); });
      out[field][k] = clean.filter((p) => PHRASE.test(p) && !/^\*|\*$/.test(p) && !/\*\s*\*/.test(p) && p.replace(/[^a-z0-9]/g, '').length >= 2);
    });
  };
  lists('cues', CUE_KEYS); lists('parts', PART_KEYS); lists('blockers', BLOCKER_KINDS); lists('skills', SKILL_IDS);
  // meaning examples: { intent, text, vec }
  const intents = opt.intents || null; const dim = opt.dim || 384;
  const ex = Array.isArray(P.examples) ? P.examples : P.examples == null ? [] : (errs.push('examples must be a list.'), []);
  if (ex.length > LIMITS.examples) errs.push(`Too many examples (${ex.length}; limit ${LIMITS.examples}).`);
  ex.slice(0, LIMITS.examples).forEach((e, i) => {
    if (!e || typeof e !== 'object') { errs.push(`examples[${i}] must be an object.`); return; }
    const intent = String(e.intent || ''); const text = String(e.text || '').replace(/\s+/g, ' ').trim().slice(0, 300); const vec = String(e.vec || '');
    if (intents && !intents.includes(intent)) { errs.push(`examples[${i}]: "${intent}" is not a kind of question the AI knows (a pack can't add new answers).`); return; }
    if (!text) { errs.push(`examples[${i}] has no text.`); return; }
    const v = unpackVec(vec, dim); if (!v) { errs.push(`examples[${i}] has a broken fingerprint (vec).`); return; }
    out.examples.push({ intent, text, vec });
  });
  // meaning heads: { skill|block|need: { labels: [...], w: [[dim numbers] per label], b: [per label], min: [per label] } }
  if (P.heads != null) {
    if (typeof P.heads !== 'object' || Array.isArray(P.heads)) errs.push('heads must be an object.');
    else Object.keys(P.heads).forEach((k) => {
      const H = HEADS[k]; const h = P.heads[k]; if (!H) { errs.push(`heads.${k} is not a known head (allowed: ${Object.keys(HEADS).join(', ')}).`); return; }
      if (!h || typeof h !== 'object' || !Array.isArray(h.labels) || !Array.isArray(h.w) || !Array.isArray(h.b) || !Array.isArray(h.min)) { errs.push(`heads.${k} needs labels, w, b and min lists.`); return; }
      const n = h.labels.length; if (!n || n > LIMITS.headLabels || h.w.length !== n || h.b.length !== n || h.min.length !== n) { errs.push(`heads.${k}: labels, w, b and min must all have the same length (1-${LIMITS.headLabels}).`); return; }
      if (h.labels.some((l) => !H.labels.includes(l)) || new Set(h.labels).size !== n) { errs.push(`heads.${k}: labels must come from ${H.labels.join(', ')}.`); return; }
      if (H.type === 'softmax' && !h.labels.includes('none')) { errs.push(`heads.${k} must include "none".`); return; }
      const fin = (x, lim) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= lim;
      if (h.w.some((row) => !Array.isArray(row) || row.length !== dim || row.some((x) => !fin(x, 100)))) { errs.push(`heads.${k}: every weight row must have ${dim} numbers between -100 and 100.`); return; }
      if (h.b.some((x) => !fin(x, 100)) || h.min.some((x) => !fin(x, 1) || x < 0.5)) { errs.push(`heads.${k}: b must be numbers, min must be between 0.5 and 1.`); return; }
      if (h.over != null && (H.type !== 'softmax' || !fin(h.over, 1) || h.over < 0.8)) { errs.push(`heads.${k}.over (optional) is only for the skill head and must be between 0.8 and 1.`); return; }
      out.heads = out.heads || {}; out.heads[k] = { labels: h.labels.slice(), w: h.w.map((row) => row.map((x) => Math.round(x * 1e4) / 1e4)), b: h.b.map((x) => Math.round(x * 1e4) / 1e4), min: h.min.slice() }; if (h.over != null) out.heads[k].over = h.over;
    });
  }
  // tests: { q, expect: {...}, vec? }
  const ts = Array.isArray(P.tests) ? P.tests : P.tests == null ? [] : (errs.push('tests must be a list.'), []);
  if (ts.length > LIMITS.tests) errs.push(`Too many tests (${ts.length}; limit ${LIMITS.tests}).`);
  ts.slice(0, LIMITS.tests).forEach((t, i) => {
    if (!t || typeof t !== 'object' || !t.expect || typeof t.expect !== 'object') { errs.push(`tests[${i}] needs q and expect.`); return; }
    const q = String(t.q || '').replace(/\s+/g, ' ').trim().slice(0, 2000); if (!q) { errs.push(`tests[${i}] has no q.`); return; }
    const e = {}; Object.keys(t.expect).forEach((k) => { if (EXPECT_KEYS.includes(k)) e[k] = t.expect[k]; else errs.push(`tests[${i}].expect.${k} is not a known check.`); });
    if (e.skill != null && e.skill !== 'none' && !SKILL_IDS.includes(e.skill)) errs.push(`tests[${i}]: unknown skill "${e.skill}".`);
    if (e.parts && (!Array.isArray(e.parts) || e.parts.some((p) => !['complaint', ...PART_KEYS].includes(p)))) errs.push(`tests[${i}]: parts must be a list of ${['complaint', ...PART_KEYS].join(', ')}.`);
    if (e.blockers && (!Array.isArray(e.blockers) || e.blockers.some((b) => !BLOCKER_KINDS.includes(b)))) errs.push(`tests[${i}]: unknown hold-up kind.`);
    const vec = t.vec ? String(t.vec) : ''; if (vec && !unpackVec(vec, dim)) errs.push(`tests[${i}] has a broken fingerprint (vec).`);
    out.tests.push({ q, expect: e, ...(vec ? { vec } : {}) });
  });
  return { ok: !errs.length, errors: errs.slice(0, 40), pack: out, bytes };
}
function unpackVec(b, dim) {
  const s = String(b || ''); const i = s.indexOf(':'); if (i < 1) return null;
  const m = Number(s.slice(0, i)); if (!(m > 0 && m < 100)) return null;
  let buf; try { buf = Buffer.from(s.slice(i + 1), 'base64'); } catch (_) { return null; }
  if (buf.length !== (dim || 384)) return null;
  const a = new Int8Array(buf.buffer, buf.byteOffset, buf.length); const v = Array.from(a, (x) => (x / 127) * m);
  const z = Math.sqrt(v.reduce((t, x) => t + x * x, 0)) || 1; return v.map((x) => x / z);
}

// ---------- turning a pack into fast patterns ----------
const EMPTY = Object.freeze({ id: null, name: 'Built-in only', syn: null, synMap: new Map(), words: new Set(), cues: {}, parts: {}, blockers: {}, skills: {}, examples: [] });
function compile(p, id) {
  const C = { id: id || null, name: p.name, syn: null, synMap: new Map(), words: new Set(), cues: {}, parts: {}, blockers: {}, skills: {}, examples: [] };
  if (p.syn.length) { p.syn.forEach(([a, b]) => C.synMap.set(a, b)); C.syn = listRe(p.syn.map((x) => x[0])); }
  const addWords = (s) => String(s).split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4) C.words.add(w); });
  p.syn.forEach(([a, b]) => { addWords(a); addWords(b); });
  ['cues', 'parts', 'blockers', 'skills'].forEach((f) => Object.entries(p[f] || {}).forEach(([k, list]) => { if (list.length) { C[f][k] = listRe(list); list.forEach(addWords); } }));
  C.examples = p.examples.map((e) => ({ intent: e.intent, text: e.text, v: unpackVec(e.vec) })).filter((e) => e.v);
  C.heads = {}; Object.entries(p.heads || {}).forEach(([k, h]) => { C.heads[k] = { type: HEADS[k].type, labels: h.labels, w: h.w, b: h.b, min: h.min, over: h.over || 0 }; });
  return C;
}
let cur = EMPTY; let curVer = -1;
const compiled = () => cur;
function test(re, t) { if (!re) return false; re.lastIndex = 0; return re.test(t); }
function count(re, t) { if (!re) return 0; re.lastIndex = 0; const m = String(t).match(re); return m ? m.length : 0; }
function applySyn(t) {
  const C = cur; if (!C.syn) return t;
  C.syn.lastIndex = 0;
  return String(t).replace(C.syn, (m) => { const k = m.toLowerCase().replace(/\s+/g, ' ').replace(/[- ]/g, (c) => c); return C.synMap.get(k) || C.synMap.get(k.replace(/-/g, ' ')) || C.synMap.get(k.replace(/ /g, '-')) || C.synMap.get(k.replace(/[- ]/g, '')) || m; });
}
const cue = (k, t) => test(cur.cues[k], t);
const part = (k, t) => test(cur.parts[k], t);
const blocker = (k, t) => test(cur.blockers[k], t);
const skillCount = (k, t) => count(cur.skills[k], t);
const knownWord = (w) => cur.words.has(w);
const extraExamples = () => cur.examples;
// ---------- meaning heads: what a message is about, from its meaning fingerprint ----------
let hints = null; // text -> fingerprint, used during the exam (test sentences carry their fingerprints)
let SenseMod = null; const senseVec = (t) => { if (SenseMod === null) { try { SenseMod = require('./team-sense.js').shared(); } catch (_) { SenseMod = false; } } return SenseMod && SenseMod.vecSync ? SenseMod.vecSync(t) : null; };
const mkey = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 600);
function vecFor(text) { const k = mkey(text); if (!k) return null; return (hints && hints.get(k)) || senseVec(text); }
const headCache = new Map();
// -> softmax head: { label, p } or null (null when unsure or "none"); sigmoid head: [labels it is sure about]
function headSays(name, text) {
  const H = cur.heads && cur.heads[name]; if (!H) return HEADS[name] && HEADS[name].type === 'sigmoid' ? [] : null;
  const v = vecFor(text); if (!v) return H.type === 'sigmoid' ? [] : null;
  const ck = (cur.id || '') + '|' + name + '|' + mkey(text) + (hints ? '|h' : ''); if (headCache.has(ck)) return headCache.get(ck);
  const z = H.labels.map((l, i) => { let s = H.b[i]; const w = H.w[i]; for (let j = 0; j < w.length; j++) s += w[j] * v[j]; return s; });
  let res;
  if (H.type === 'softmax') { const mx = Math.max(...z); const e = z.map((x) => Math.exp(x - mx)); const sum = e.reduce((a, b) => a + b, 0); let bi = 0; e.forEach((x, i) => { if (x > e[bi]) bi = i; }); const p = e[bi] / sum; res = H.labels[bi] !== 'none' && p >= H.min[bi] ? { label: H.labels[bi], p: Math.round(p * 1000) / 1000, over: H.over || 0 } : null; }
  else res = H.labels.filter((l, i) => 1 / (1 + Math.exp(-z[i])) >= H.min[i]);
  headCache.set(ck, res); if (headCache.size > 4000) headCache.delete(headCache.keys().next().value);
  return res;
}
function withHints(map, fn) { const keep = hints; hints = map; try { return fn(); } finally { hints = keep; } }
function withPack(C, fn) { const keep = cur; cur = C; try { return fn(); } finally { cur = keep; } }

// ---------- storage: its own table in the database, or a folder on the data disk ----------
function cleanDbUrl(v) { return String(v || '').trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim(); }
function createStorage(o) {
  o = o || {};
  const url = o.url !== undefined ? o.url : cleanDbUrl(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
  if (url) {
    const { Pool } = require('pg'); const cfg = require('./store-db.js').connConfig(url); cfg.max = 1;
    const pool = new Pool(cfg); pool.on('error', () => {});
    let ready = null;
    const setup = () => ready || (ready = (async () => {
      await pool.query('CREATE SCHEMA IF NOT EXISTS fd_app');
      await pool.query('CREATE TABLE IF NOT EXISTS fd_app.train (k text PRIMARY KEY, v text NOT NULL, at timestamptz NOT NULL DEFAULT now())');
      await pool.query('ALTER TABLE fd_app.train ENABLE ROW LEVEL SECURITY');
      await pool.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON fd_app.train FROM anon, authenticated; END IF; END $$");
    })().catch((e) => { ready = null; throw e; }));
    return { kind: 'database', async get(k) { await setup(); const r = await pool.query('SELECT v FROM fd_app.train WHERE k = $1', [k]); return r.rows[0] ? JSON.parse(r.rows[0].v) : null; },
      async put(k, v) { await setup(); await pool.query('INSERT INTO fd_app.train (k, v, at) VALUES ($1, $2, now()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, at = now()', [k, JSON.stringify(v)]); },
      async del(k) { await setup(); await pool.query('DELETE FROM fd_app.train WHERE k = $1', [k]); }, end: () => pool.end().catch(() => {}) };
  }
  const dir = o.dir || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'train') : process.env.VERCEL ? '/tmp/fd-train' : path.join(__dirname, 'learning-data', 'train'));
  const file = (k) => path.join(dir, 'train-' + k.replace(/[^a-z0-9_-]/gi, '_') + '.json');
  return { kind: process.env.VERCEL && !process.env.STORAGE_DIR ? 'temporary' : 'disk',
    async get(k) { try { return JSON.parse(fs.readFileSync(file(k), 'utf8')); } catch (_) { return null; } },
    async put(k, v) { fs.mkdirSync(dir, { recursive: true }); const f = file(k); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); },
    async del(k) { try { fs.unlinkSync(file(k)); } catch (_) {} }, end() {} };
}
let storage = null; const S = () => storage || (storage = createStorage());
function useStorage(s) { storage = s; cur = EMPTY; curVer = -1; lastCheck = 0; }

// ---------- live: every server copy picks up the active pack (checks once a minute, tiny read) ----------
let lastCheck = 0; let checking = null; let loadErr = '';
async function refresh(force) {
  if (!force && Date.now() - lastCheck < 60000) return cur;
  if (checking) return checking;
  checking = (async () => {
    lastCheck = Date.now();
    const ptr = await S().get('active');
    const ver = ptr ? Number(ptr.ver || 0) : 0;
    if (ver === curVer) return cur;
    if (!ptr || !ptr.on || !ptr.id) { cur = EMPTY; curVer = ver; return cur; }
    const p = await S().get('pack:' + ptr.id);
    if (!p) { cur = EMPTY; curVer = ver; loadErr = 'active pack missing'; return cur; }
    const v = validate(p); cur = v.ok ? compile(v.pack, ptr.id) : EMPTY; curVer = ver; loadErr = v.ok ? '' : 'stored pack failed its check';
    return cur;
  })().catch((e) => { loadErr = e.message; return cur; }).finally(() => { checking = null; });
  return checking;
}
// wait a little for the pack (first request on a fresh server), never block for long
function ready(ms) { return Promise.race([refresh(), new Promise((r) => setTimeout(r, ms || 1500))]).catch(() => {}); }

// ---------- the exam ----------
function readQ(A, q) { return ' ' + A.fixTypos(applySyn(String(q || '').toLowerCase().replace(/[’']/g, "'"))) + ' '; }
function checkTest(t, G, A, R, M) {
  const e = t.expect; const why = [];
  if (e.skill === 'none') { const h = A.skillHits(t.q); if (h.length) why.push(`skill ${h[0].skill} (wanted none)`); }
  else if (e.skill != null) { const h = A.skillHits(t.q); if (!h.length || h[0].skill !== e.skill) why.push(`skill ${h.length ? h[0].skill : 'none'} (wanted ${e.skill})`); }
  if (e.concern != null || e.unsure != null) {
    const a = A.answerWorker(t.q, G.ctx(), G.NOW);
    if (e.concern != null && !!(a.actions || []).some((x) => x.type === 'concern') !== !!e.concern) why.push(e.concern ? 'missed the complaint' : 'called it a complaint');
    if (e.unsure != null && !!a.unsure !== !!e.unsure) why.push(e.unsure ? 'answered when it should say it is unsure' : 'unsure');
  }
  if (e.parts) { const p = A.multiParts(readQ(A, t.q), G.ctx(), t.q); const have = Object.keys(p); const miss = e.parts.filter((x) => !have.includes(x)); if (miss.length) why.push('missed ' + miss.join(', ')); }
  if (e.nofiles) { const p = A.multiParts(readQ(A, t.q), G.ctx(), t.q); if (p.files) why.push('saw a request for files that is not there'); }
  if (e.nocue) { const c = A.conductCues(readQ(A, t.q)).filter((k) => k !== 'general'); if (c.length) why.push('reads a polite sentence as ' + c.join(', ')); }
  if (e.blockers) { const k = R.detectBlockers(t.q).map((b) => b.kind); const miss = e.blockers.filter((x) => !k.includes(x)); if (miss.length) why.push('missed hold-up ' + miss.join(', ')); if (!e.blockers.length && k.length) why.push('saw a hold-up that is not there: ' + k.join(', ')); }
  if (e.intent != null && t.vec && M.rankWith) { const r = M.rankWith(unpackVec(t.vec), cur.examples); const got = r ? r.intent : 'none'; if (got !== e.intent) why.push(`meaning ${got} (wanted ${e.intent})`); }
  return why;
}
function exam(p, C) {
  const A = require('./team-ai.js'); const R = require('./team-hr-ai.js'); const M = require('./team-ai-meaning.js'); const G = require('./team-train-guard.js');
  const t0 = Date.now();
  const hm = new Map(); try { const gv = require('./team-train-guard-vecs.json'); Object.entries(gv).forEach(([k, b]) => { const v = unpackVec(b); if (v) hm.set(k, v); }); } catch (_) {}
  p.tests.forEach((t) => { if (t.vec) { const v = unpackVec(t.vec); if (v) hm.set(mkey(t.q), v); } });
  const run = (X) => withHints(hm, () => withPack(X, () => {
    const guard = G.CHECKS.map((c) => ({ c, why: checkTest(c, G, A, R, M) }));
    const answers = G.QUESTIONS.map((q) => { const a = A.answerWorker(q, G.ctx(), G.NOW); return { q, unsure: !!a.unsure, text: a.text }; });
    const tests = p.tests.map((t) => ({ t, why: checkTest(t, G, A, R, M) }));
    return { guard, answers, tests };
  }));
  const base = run(EMPTY); const next = run(C);
  const testedQs = new Set(next.tests.filter((x) => !x.why.length).map((x) => x.t.q));
  const broken = next.guard.filter((g, i) => g.why.length && !base.guard[i].why.length).map((g) => ({ q: g.c.q, why: g.why.join('; ') }));
  const changed = next.answers.filter((a, i) => !base.answers[i].unsure && a.text !== base.answers[i].text && !testedQs.has(a.q)).map((a) => ({ q: a.q, why: 'a question the AI already answered now gets a different answer' }));
  const helped = next.answers.filter((a, i) => base.answers[i].unsure && !a.unsure).length;
  // clashes: a pack example that is almost the same as a built-in example of a DIFFERENT kind
  const clashes = [];
  if (M.storedTable) { const tb = M.storedTable(); C.examples.forEach((e) => { for (const b of tb) { if (b.intent !== e.intent && cos(b.v, e.v) > 0.95) { clashes.push({ q: e.text, why: `almost the same as "${b.text}" (${b.intent})` }); break; } } }); }
  const bScore = base.tests.filter((x) => !x.why.length).length; const nScore = next.tests.filter((x) => !x.why.length).length;
  const passed = !broken.length && !changed.length && !clashes.length && nScore >= bScore;
  const why = passed ? 'Passed' : broken.length ? `${broken.length} built-in check${broken.length > 1 ? 's' : ''} would break` : changed.length ? `${changed.length} answer${changed.length > 1 ? 's' : ''} the AI already gave would change` : clashes.length ? `${clashes.length} example${clashes.length > 1 ? 's clash' : ' clashes'} with built-in ones` : 'The pack makes its own tests worse';
  return { passed, why, ms: Date.now() - t0, guard: { n: G.CHECKS.length, broken }, answers: { n: G.QUESTIONS.length, changed, nowAnswered: helped }, tests: { n: p.tests.length, before: bScore, after: nScore, failing: next.tests.filter((x) => x.why.length).slice(0, 25).map((x) => ({ q: x.t.q.slice(0, 160), why: x.why.join('; ') })) }, clashes: clashes.slice(0, 20) };
}
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
function intentsAndDim() { try { const M = require('./team-ai-meaning.js'); const tb = M.storedTable ? M.storedTable() : []; return { intents: Object.keys(M.INTENTS), dim: tb[0] ? tb[0].v.length : 384 }; } catch (_) { return {}; } }

// ---------- actions (used by both the trainer key and the admin page) ----------
const sizes = (p) => ({ swaps: p.syn.length, phrases: ['cues', 'parts', 'blockers', 'skills'].reduce((a, f) => a + Object.values(p[f] || {}).reduce((x, l) => x + l.length, 0), 0), examples: p.examples.length, tests: p.tests.length, heads: Object.keys(p.heads || {}).length });
async function pointer() { return (await S().get('active')) || { on: true, id: null, ver: 0, history: [], log: [] }; }
function note(ptr, what, by, extra) { ptr.log = [{ at: new Date().toISOString(), what, by, ...(extra || {}) }, ...(ptr.log || [])].slice(0, 40); }
async function status() {
  await refresh(true); const ptr = await pointer();
  return { on: !!ptr.on, active: ptr.id ? (ptr.history || []).find((h) => h.id === ptr.id) || { id: ptr.id } : null, history: ptr.history || [], log: (ptr.log || []).slice(0, 20), storage: S().kind, loaded: cur.id, loadError: loadErr || '', limits: LIMITS, kinds: { cues: CUE_KEYS, parts: PART_KEYS, blockers: BLOCKER_KINDS, skills: SKILL_IDS, expect: EXPECT_KEYS, intents: intentsAndDim().intents || [] } };
}
async function check(raw) {
  const v = validate(raw, intentsAndDim()); if (!v.ok) return { passed: false, why: 'The pack has mistakes', errors: v.errors };
  return { ...exam(v.pack, compile(v.pack, 'check')), sizes: sizes(v.pack) };
}
async function upload(raw, by) {
  const v = validate(raw, intentsAndDim()); const ptr = await pointer();
  if (!v.ok) { note(ptr, `Refused a pack: it has mistakes (${v.errors[0]})`, by); await S().put('active', ptr); return { passed: false, why: 'The pack has mistakes', errors: v.errors }; }
  const id = crypto.createHash('sha256').update(JSON.stringify(v.pack)).digest('hex').slice(0, 10) + '-' + Date.now().toString(36);
  const ex = exam(v.pack, compile(v.pack, id));
  if (!ex.passed) { note(ptr, `Refused "${v.pack.name}": ${ex.why}`, by); await S().put('active', ptr); return { ...ex, sizes: sizes(v.pack) }; }
  await S().put('pack:' + id, v.pack);
  const h = { id, name: v.pack.name, note: v.pack.note, at: new Date().toISOString(), by, sizes: sizes(v.pack), score: { before: ex.tests.before, after: ex.tests.after, n: ex.tests.n, nowAnswered: ex.answers.nowAnswered } };
  ptr.history = [h, ...(ptr.history || [])];
  const drop = ptr.history.slice(LIMITS.history); ptr.history = ptr.history.slice(0, LIMITS.history);
  for (const d of drop) await S().del('pack:' + d.id).catch(() => {});
  ptr.id = id; ptr.on = true; ptr.ver = Number(ptr.ver || 0) + 1;
  note(ptr, `Now using "${h.name}" (its tests: ${ex.tests.before} → ${ex.tests.after} of ${ex.tests.n})`, by, { id });
  await S().put('active', ptr); await refresh(true);
  return { ...ex, id, sizes: h.sizes, active: true };
}
async function undo(by) {
  const ptr = await pointer(); const i = (ptr.history || []).findIndex((h) => h.id === ptr.id);
  const prev = i >= 0 ? ptr.history[i + 1] : null;
  if (!prev) { ptr.id = null; note(ptr, 'Undo: back to built-in only', by); } else { ptr.id = prev.id; note(ptr, `Undo: back to "${prev.name}"`, by, { id: prev.id }); }
  if (i >= 0) { const gone = ptr.history.splice(i, 1)[0]; await S().del('pack:' + gone.id).catch(() => {}); }
  ptr.ver = Number(ptr.ver || 0) + 1; await S().put('active', ptr); await refresh(true); return status();
}
async function setOn(on, by) { const ptr = await pointer(); ptr.on = !!on; ptr.ver = Number(ptr.ver || 0) + 1; note(ptr, on ? 'Training packs switched on' : 'Training packs switched off: built-in only', by); await S().put('active', ptr); await refresh(true); return status(); }
async function activePack() { const ptr = await pointer(); return ptr.id ? S().get('pack:' + ptr.id) : null; }
function tryText(text) {
  const A = require('./team-ai.js'); const R = require('./team-hr-ai.js'); const G = require('./team-train-guard.js');
  const q = String(text || '').slice(0, 2000);
  const meaning = { read: !!vecFor(q), skill: headSays('skill', q), blockers: headSays('block', q), files: headSays('need', q).includes('files') };
  return { readAs: readQ(A, q).trim(), skills: A.skillHits(q).slice(0, 3), parts: Object.keys(A.multiParts(readQ(A, q), G.ctx(), q)), blockers: R.detectBlockers(q).map((b) => b.kind), cues: A.conductCues(readQ(A, q)), meaning, pack: cur.id };
}

// ---------- trainer key ----------
const hashKey = (k) => crypto.createHash('sha256').update('fd-trainer-key-v1:' + String(k)).digest('hex');
async function newKey(by) { const key = 'fdt_' + crypto.randomBytes(24).toString('base64url'); await S().put('key', { hash: hashKey(key), at: new Date().toISOString(), last: null, uses: 0 }); const ptr = await pointer(); note(ptr, 'A new trainer key was made (the old one stops working)', by); await S().put('active', ptr); return key; }
async function keyOff(by) { await S().del('key'); const ptr = await pointer(); note(ptr, 'Trainer key switched off', by); await S().put('active', ptr); }
async function keyInfo() { const k = await S().get('key'); return k ? { exists: true, at: k.at, last: k.last, uses: k.uses || 0 } : { exists: false }; }
const fails = new Map();
function needTrainer(wrap) {
  return wrap(async (req, res, next) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const f = fails.get(ip); if (f && f.n >= 10 && Date.now() - f.at < 15 * 60000) return res.status(429).json({ error: 'Too many wrong keys. Try again in 15 minutes.' });
    const given = String(req.headers['x-trainer-key'] || (String(req.headers.authorization || '').match(/^Bearer\s+(\S+)$/i) || [])[1] || '');
    const k = await S().get('key');
    const ok = !!(k && given && given.startsWith('fdt_') && crypto.timingSafeEqual(Buffer.from(hashKey(given), 'hex'), Buffer.from(k.hash, 'hex')));
    if (!ok) { fails.set(ip, { n: (f && Date.now() - f.at < 15 * 60000 ? f.n : 0) + 1, at: Date.now() }); return res.status(401).json({ error: k ? 'Wrong trainer key.' : 'No trainer key yet. Make one on the private learning page.' }); }
    fails.delete(ip);
    if (!k.last || Date.now() - Date.parse(k.last) > 60000) { k.last = new Date().toISOString(); k.uses = (k.uses || 0) + 1; S().put('key', k).catch(() => {}); }
    next();
  });
}

// ---------- routes ----------
function mount(app, d) {
  const { wrap, requireAuth, needCode, noStore } = d;
  const T = needTrainer(wrap); const nos = noStore || ((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  // trainer key only (nothing else in the app accepts this key)
  app.get('/api/train/status', nos, T, wrap(async (req, res) => res.json(await status())));
  app.get('/api/train/pack', nos, T, wrap(async (req, res) => res.json({ pack: await activePack() })));
  app.post('/api/train/check', nos, T, wrap(async (req, res) => res.json(await check((req.body || {}).pack))));
  app.post('/api/train/pack', nos, T, wrap(async (req, res) => res.json(await upload((req.body || {}).pack, 'trainer'))));
  app.post('/api/train/undo', nos, T, wrap(async (req, res) => res.json(await undo('trainer'))));
  app.post('/api/train/try', nos, T, wrap(async (req, res) => { await refresh(); const text = String((req.body || {}).text || '').slice(0, 2000);
    if (process.env.SENSE_OFF !== '1') { try { await require('./team-sense.js').shared().prime([text], 6000); } catch (_) {} } // read its meaning first, like the real chat routes do
    res.json(tryText(text)); }));
  // admin page (login + 6-digit code)
  const B = d.B || '/api/learn-team';
  app.get(B + '/train', requireAuth, needCode, nos, wrap(async (req, res) => res.json({ ...(await status()), key: await keyInfo() })));
  app.post(B + '/train/key', requireAuth, needCode, nos, wrap(async (req, res) => res.json({ key: await newKey('admin'), info: await keyInfo() })));
  app.post(B + '/train/key/off', requireAuth, needCode, nos, wrap(async (req, res) => { await keyOff('admin'); res.json({ ok: true, key: await keyInfo() }); }));
  app.post(B + '/train/undo', requireAuth, needCode, nos, wrap(async (req, res) => res.json({ ...(await undo('admin')), key: await keyInfo() })));
  app.post(B + '/train/on', requireAuth, needCode, nos, wrap(async (req, res) => res.json({ ...(await setOn(!!(req.body || {}).on, 'admin')), key: await keyInfo() })));
  refresh(true).catch(() => {});
}

module.exports = { mount, validate, compile, exam, check, upload, undo, setOn, status, activePack, tryText, newKey, keyOff, keyInfo, refresh, ready, compiled, applySyn, cue, part, blocker, skillCount, knownWord, extraExamples, withPack, headSays, withHints, mkey, HEADS, useStorage, createStorage, unpackVec, EMPTY, LIMITS, CUE_KEYS, PART_KEYS, BLOCKER_KINDS, SKILL_IDS };
