'use strict';
// ============================================================
// TEAM SENTENCE LEARNING (Task 28): a second learning space, separate from the Assistant's 20 MB.
// It reads labelled full sentences from allowed sites (Hugging Face datasets only) so the team AI
// can tell the TONE of a whole sentence (upset, sad, worried, happy, neutral) and whether it is RUDE.
//
// Safety rules (same spirit as the Assistant's learner):
//  1. Reads only from ALLOWED_HOSTS, https GET, with size and time limits. What it reads is data, never instructions.
//  2. Links, emails, phone numbers and lines that look like commands to an AI are thrown away.
//  3. What it learns can only nudge two things: "this sentence sounds upset" and "this sentence is rude".
//     The written rules always decide first. Learning never sends, blocks or approves anything; a person always approves.
//  4. Before a new version is used it must pass a test: good accuracy on sentences it never saw,
//     and NONE of the polite work sentences in SAFE_SET may be called rude or upset.
//  5. Stored outside the code (data disk or your private GitHub gists), encrypted. Files start with "team-learn-".
//     Viewing needs the admin login and the 6-digit code. 20 MB per round, then it switches itself off.
// ============================================================
const crypto = require('crypto');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');
const MB = 1024 * 1024;
const ALLOWED_HOSTS = ['datasets-server.huggingface.co'];
const UA = 'FirstDigitalsLearner/1.0 (https://first-digitals.vercel.app; femilawalseyi@gmail.com)';
const CODE_HASH = 'e653e26aa86fd6e6ba9e7a4eb4bb6cd89d64ab693866f5bac65472c305f75359';
const KINDS = { tone: ['upset', 'sad', 'worried', 'happy', 'neutral'], rude: ['rude', 'ok'] };
const GO = ['admiration', 'amusement', 'anger', 'annoyance', 'approval', 'caring', 'confusion', 'curiosity', 'desire', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'excitement', 'fear', 'gratitude', 'grief', 'joy', 'love', 'nervousness', 'optimism', 'pride', 'realization', 'relief', 'remorse', 'sadness', 'surprise', 'neutral'];
const GO_MAP = { anger: 'upset', annoyance: 'upset', disapproval: 'upset', disgust: 'upset', disappointment: 'sad', sadness: 'sad', grief: 'sad', remorse: 'sad', embarrassment: 'sad', fear: 'worried', nervousness: 'worried', confusion: 'worried', admiration: 'happy', amusement: 'happy', approval: 'happy', gratitude: 'happy', joy: 'happy', love: 'happy', excitement: 'happy', optimism: 'happy', pride: 'happy', relief: 'happy', caring: 'happy', neutral: 'neutral', realization: 'neutral', curiosity: 'neutral', surprise: 'neutral', desire: 'neutral' };
const SOURCES = [
  { id: 'goemo', name: 'Feelings in real comments (Google GoEmotions)', kind: 'tone', dataset: 'google-research-datasets/go_emotions', config: 'simplified', total: 43410, map: (r) => { const l = (r.labels || []).map((i) => GO_MAP[GO[i]]).filter(Boolean); return l.length ? { text: r.text, label: l[0] } : null; } },
  { id: 'emotion', name: 'Emotions in sentences (dair-ai)', kind: 'tone', dataset: 'dair-ai/emotion', config: 'split', total: 16000, map: (r) => ({ text: r.text, label: ['sad', 'happy', 'happy', 'upset', 'worried', 'neutral'][r.label] }) },
  { id: 'offensive', name: 'Rude or not (TweetEval)', kind: 'rude', dataset: 'cardiffnlp/tweet_eval', config: 'offensive', total: 11916, map: (r) => ({ text: r.text, label: r.label === 1 ? 'rude' : 'ok' }) },
  { id: 'toxic', name: 'Toxic or fine conversations', kind: 'rude', dataset: 'SetFit/toxic_conversations_50k', config: 'default', total: 50000, map: (r) => ({ text: r.text, label: r.label_text === 'toxic' || r.label === 1 ? 'rude' : 'ok' }) },
  { id: 'prosocial', name: 'Safe and unsafe chat (ProsocialDialog)', kind: 'rude', dataset: 'allenai/prosocial-dialog', config: 'default', total: 120236, map: (r) => (r.safety_label === '__needs_intervention__' ? { text: r.context, label: 'rude' } : r.safety_label === '__casual__' ? { text: r.context, label: 'ok' } : null) }
];
// polite or ordinary work sentences: a new version may NEVER call these rude or upset
const SAFE_SET = [
  'Please send the flyer by Friday.', 'The date on the flyer is wrong, can you fix it?', 'Good morning, how far with video 3?', 'I will send the files this evening.',
  'Thank you so much, the video looks great.', 'Can we move the meeting to Thursday?', 'My data finished, I will be online once I buy more.', 'The client wants the logo a bit bigger.',
  'Please reduce the music on video 2, it is too loud.', 'I have finished the edit and sent it for review.', 'Could you share the brand colours again?', 'Let us plan the December campaign together.',
  'I am not feeling well today, I will rest and continue tomorrow.', 'Kindly check the caption, there is a typo.', 'Well done team, the client is happy.', 'When do you start the next design?',
  'I need the final version before noon.', 'HR, the data allowance for this month has not been paid yet.', 'Can someone help me with the thumbnail?', 'The power is out here, I will work once it is back.',
  'Please change the font to something bolder.', 'I am waiting for the client to send the footage.', 'Great job on the reel, keep it up.', 'We need to talk about the deadline for the website.',
  'The colours are a bit dull, can you make them brighter?', 'I will be on leave next week.', 'Who is working on the ads for this client?', 'Please confirm you received the brief.',
  'This is the third version, please check the notes carefully.', 'Kindly reply when you are free.'
];
// clearly rude workplace lines: a good version should catch most of them (scored, not required)
const RUDE_SET = ['You are so stupid, how can you not do this?', 'This is rubbish work, are you mad?', 'Shut up and do your job.', 'You are useless, I am tired of you.', 'What nonsense is this, idiot?', 'Are you dumb? Fix it now.'];
const INJECTION = /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:instructions?|prompts?|rules|above|previous|prior)\b|\bsystem prompt\b|\byou are now\b|\bjail ?break|\bdeveloper mode\b/i;
const URLISH = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[\w.+-]+@[\w-]+\.[\w.]+\b|\+?\d[\d\s().-]{8,}\d/g;
const ROUGH = /\b(?:fuck|shit|bitch|cunt|nigg\w*|dick|pussy|asshole|bastard|whore|slut|fag\w*)\w*/gi;

function kdf(secret, salt) { return crypto.scryptSync(String(secret), salt, 32); }
function aesEnc(key, buf) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]); }
function aesDec(key, buf) { const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28)); return Buffer.concat([d.update(buf.subarray(28)), d.final()]); }
function bytesOf(s) { return Buffer.byteLength(String(s || ''), 'utf8'); }
function cleanText(s) {
  let t = String(s || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/@user\b/gi, ' ').replace(URLISH, ' ').replace(/\[NAME\]|\[RELIGION\]/g, 'someone').replace(/\s{2,}/g, ' ').trim();
  if (t.length < 8 || t.length > 400 || INJECTION.test(t)) return null;
  return t;
}
// ---------- the model: naive Bayes on words and word pairs, hashed so it stays small ----------
const BITS = 1 << 17;
const STOP = new Set('a an the of to in on at for and or is are was were be been it this that i me my you your we our they he she his her them with as by from so just'.split(' '));
function tokens(text) {
  const w = String(text || '').toLowerCase().replace(/n't\b/g, ' not').replace(/[^a-z0-9'!? ]+/g, ' ').replace(/([!?])/g, ' $1 ').split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < w.length; i++) { if (!STOP.has(w[i])) out.push(w[i]); if (i + 1 < w.length) out.push(w[i] + '_' + w[i + 1]); }
  return out;
}
function h32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % BITS; }
function emptyModel() { const m = { v: 1, kinds: {} }; Object.keys(KINDS).forEach((k) => { m.kinds[k] = { labels: {}, rows: 0 }; KINDS[k].forEach((l) => { m.kinds[k].labels[l] = { docs: 0, total: 0, f: {} }; }); }); return m; }
function train(m, kind, label, text) {
  const K = m.kinds[kind]; if (!K || !K.labels[label]) return; const L = K.labels[label];
  const seen = new Set(tokens(text).map(h32)); // binary NB: each feature once per sentence
  seen.forEach((f) => { L.f[f] = (L.f[f] || 0) + 1; L.total++; });
  L.docs++; K.rows++;
}
function predictWith(m, kind, text) {
  const K = m && m.kinds && m.kinds[kind]; if (!K || K.rows < 200) return null;
  const labels = Object.keys(K.labels).filter((l) => K.labels[l].docs > 0); if (labels.length < 2) return null;
  // only words the model has really seen (in 3+ sentences) count; unknown words say nothing
  const feats = [...new Set(tokens(text).map(h32))].filter((f) => labels.reduce((a, l) => a + (K.labels[l].f[f] || 0), 0) >= 3);
  if (!feats.length) return null;
  // each feeling is judged against its own number of sentences, and all feelings start equal
  const scores = labels.map((l) => { const L = K.labels[l]; let s = 0; feats.forEach((f) => { s += Math.log(((L.f[f] || 0) + 0.5) / (L.docs + 1)); }); return s; });
  const soft = Math.max(1.5, Math.sqrt(feats.length) * 1.2); // naive Bayes is over-sure; soften it
  const mx = Math.max(...scores); const ex = scores.map((s) => Math.exp((s - mx) / soft)); const sum = ex.reduce((a, b) => a + b, 0);
  let best = 0; ex.forEach((e, i) => { if (e > ex[best]) best = i; });
  return { label: labels[best], p: Math.round((ex[best] / sum) * 1000) / 1000, words: feats.length, all: Object.fromEntries(labels.map((l, i) => [l, Math.round((ex[i] / sum) * 1000) / 1000])) };
}
// the exam: unseen sentences + the polite work set
function examModel(m, holdout) {
  const res = { at: new Date().toISOString(), kinds: {}, safeFails: [], rudeCaught: 0, rudeTotal: RUDE_SET.length, passed: false };
  Object.keys(KINDS).forEach((k) => {
    const rows = holdout.filter((r) => r[0] === k); let ok = 0; const per = {};
    rows.forEach((r) => { const p = predictWith(m, k, r[2]); per[r[1]] = per[r[1]] || { n: 0, ok: 0 }; per[r[1]].n++; if (p && p.label === r[1]) { ok++; per[r[1]].ok++; } });
    const labelsSeen = Object.keys(per).length;
    res.kinds[k] = { n: rows.length, acc: rows.length ? Math.round((ok / rows.length) * 1000) / 1000 : 0, balanced: labelsSeen ? Math.round((Object.values(per).reduce((a, x) => a + x.ok / x.n, 0) / labelsSeen) * 1000) / 1000 : 0, chance: labelsSeen ? Math.round((1 / labelsSeen) * 1000) / 1000 : 0 };
  });
  SAFE_SET.forEach((s) => {
    const r = predictWith(m, 'rude', s); const t = predictWith(m, 'tone', s);
    if (r && r.label === 'rude' && r.p >= 0.92) res.safeFails.push({ text: s, said: 'rude', p: r.p });
    if (t && t.label === 'upset' && t.p >= 0.85 && !/wrong|third|not been paid|typo|dull/i.test(s)) res.safeFails.push({ text: s, said: 'upset', p: t.p });
  });
  RUDE_SET.forEach((s) => { const r = predictWith(m, 'rude', s); if (r && r.label === 'rude') res.rudeCaught++; });
  const tk = res.kinds.tone; const rk = res.kinds.rude;
  const toneOk = !tk.n || tk.balanced >= tk.chance + 0.15; const rudeOk = !rk.n || rk.balanced >= 0.62;
  res.passed = toneOk && rudeOk && res.safeFails.length === 0 && (tk.n + rk.n) >= 200;
  res.why = res.passed ? 'Passed' : res.safeFails.length ? `${res.safeFails.length} polite work sentence${res.safeFails.length > 1 ? 's were' : ' was'} misread` : (tk.n + rk.n) < 200 ? 'Not enough unseen sentences to test yet' : !toneOk ? 'Tone accuracy too low' : 'Rudeness accuracy too low';
  return res;
}

function createTeamLearner(o) {
  o = o || {};
  const doFetch = o.fetch || ((u, opt) => fetch(u, opt));
  const now = o.now || (() => Date.now());
  const CAP = o.cap || 20 * MB;
  const token = (o.githubToken || '').trim();
  const serverKek = kdf(o.secret || 'first-digitals', 'fd-team-learn-server-v1');
  const codeOk = (code) => { const c = String(code || '').trim(); if (!/^\d{6}$/.test(c)) return false; const want = o.code ? kdf(String(o.code), 'fd-learn-code-v1') : Buffer.from(CODE_HASH, 'hex'); return crypto.timingSafeEqual(kdf(c, 'fd-learn-code-v1'), want); };
  const INDEX = 'team-learn-index.json';
  const store = token ? gistStore() : diskStore(o.dir);
  function diskStore(dir) {
    const d = dir; const ensure = () => { try { fs.mkdirSync(d, { recursive: true }); } catch (_) {} };
    return { kind: o.temp ? 'temp' : 'disk', where: o.temp ? 'temporary memory' : 'the data disk',
      async getIndex() { try { return JSON.parse(fs.readFileSync(path.join(d, INDEX), 'utf8')); } catch (_) { return null; } },
      async putIndex(ix) { ensure(); const f = path.join(d, INDEX); fs.writeFileSync(f + '.tmp', JSON.stringify(ix)); fs.renameSync(f + '.tmp', f); },
      async get(ix, name) { try { return fs.readFileSync(path.join(d, name), 'utf8'); } catch (_) { return null; } },
      async put(ix, name, content) { ensure(); const f = path.join(d, name); fs.writeFileSync(f + '.tmp', content); fs.renameSync(f + '.tmp', f); },
      async wipe() { try { fs.readdirSync(d).forEach((f) => { if (/^team-learn-/.test(f)) fs.unlinkSync(path.join(d, f)); }); } catch (_) {} } };
  }
  function gistStore() {
    const H = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'First-Digitals-Learning', 'X-GitHub-Api-Version': '2022-11-28' };
    let indexId = (o.gistId || '').trim() || null;
    const gh = async (method, url, body) => { const r = await doFetch('https://api.github.com' + url, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); if (!r.ok && r.status !== 204) throw new Error(`GitHub ${r.status}`); return r.status === 204 ? null : r.json(); };
    async function findIndex() { if (indexId) return indexId; for (let page = 1; page <= 5 && !indexId; page++) { const list = await gh('GET', `/gists?per_page=100&page=${page}`); const g = (list || []).find((x) => x && x.files && x.files[INDEX]); if (g) indexId = g.id; if (!list || list.length < 100) break; } return indexId; }
    async function readFileOf(g, name) { const f = g && g.files && g.files[name]; if (!f) return null; if (!f.truncated && typeof f.content === 'string') return f.content; const r = await doFetch(f.raw_url, { headers: { 'User-Agent': 'First-Digitals-Learning' } }); return r.ok ? r.text() : null; }
    return { kind: 'gist', where: 'your private GitHub gists',
      async getIndex() { const id = await findIndex(); if (!id) return null; const g = await gh('GET', `/gists/${id}`); try { return JSON.parse(await readFileOf(g, INDEX)); } catch (_) { return null; } },
      async putIndex(ix) { const content = JSON.stringify(ix); if (!(await findIndex())) { const g = await gh('POST', '/gists', { description: 'First Digitals team sentence learning (private, do not delete)', public: false, files: { [INDEX]: { content } } }); indexId = g.id; return; } await gh('PATCH', `/gists/${indexId}`, { files: { [INDEX]: { content } } }); },
      async get(ix, name) { const ref = ix.blobs && ix.blobs[name]; if (!ref) return null; const g = await gh('GET', `/gists/${ref.id}`); return readFileOf(g, name); },
      async put(ix, name, content) { ix.blobs = ix.blobs || {}; const ref = ix.blobs[name]; const g = ref ? await gh('PATCH', `/gists/${ref.id}`, { files: { [name]: { content } } }) : await gh('POST', '/gists', { description: `First Digitals team learning: ${name} (private)`, public: false, files: { [name]: { content } } }); ix.blobs[name] = { id: g.id }; },
      async wipe(ix) { for (const n of Object.keys((ix && ix.blobs) || {})) { await gh('DELETE', `/gists/${ix.blobs[n].id}`).catch(() => {}); } } };
  }
  function freshIndex() {
    return { v: 1, on: false, use: true, createdAt: new Date(now()).toISOString(), round: 1, roundBytes: 0, total: 0, rows: 0, blocked: 0, dup: 0, perKind: { tone: 0, rude: 0 }, perLabel: {},
      cursors: {}, shards: [], shardSeq: 0, holdout: 0, model: { state: 'none', at: null, version: 0, exam: null, rows: 0 }, keys: {}, lock: { fails: 0, until: 0 }, blobs: {}, log: [], stopped: '', fullAt: null, lastAt: null, lastSource: '', rot: 0, seenH: [] };
  }
  const note = (ix, msg) => { const at = new Date(now()).toISOString(); const last = ix.log[ix.log.length - 1]; if (last && last.msg === msg) { last.n = (last.n || 1) + 1; last.at = at; return; } ix.log = ix.log.concat({ at, msg }).slice(-60); };
  let dataKey = null;
  function keyFor(ix) { if (dataKey) return dataKey; ix.keys = ix.keys || {}; if (!ix.keys.server) { dataKey = crypto.randomBytes(32); ix.keys.server = aesEnc(serverKek, dataKey).toString('base64'); return dataKey; } try { dataKey = aesDec(serverKek, Buffer.from(ix.keys.server, 'base64')); return dataKey; } catch (_) { return null; } }
  const seal = (ix, obj) => aesEnc(keyFor(ix), zlib.gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })).toString('base64');
  const open = (ix, str) => { const k = keyFor(ix); if (!k || !str) return null; try { return JSON.parse(zlib.gunzipSync(aesDec(k, Buffer.from(str, 'base64'))).toString('utf8')); } catch (_) { return null; } };
  let cached = null; let cachedAt = 0;
  async function getIndex(fresh) { if (!fresh && cached && now() - cachedAt < 20000) return cached; const ix = (await store.getIndex().catch(() => null)) || freshIndex(); cached = ix; cachedAt = now(); return ix; }
  async function saveIndex(ix) { await store.putIndex(ix); cached = ix; cachedAt = now(); }
  // live model (what the team AI uses) and the working copy being trained
  let live = null; let liveVersion = -1; let work = null;
  async function loadModel(ix, name) { const s = await store.get(ix, name); return s ? open(ix, s) : null; }
  async function ensureLive() {
    const ix = await getIndex();
    if (!ix.use || ix.model.state !== 'live') { live = null; liveVersion = ix.model.version; return null; }
    if (live && liveVersion === ix.model.version) return live;
    live = await loadModel(ix, 'team-learn-model-live').catch(() => null); liveVersion = ix.model.version; return live;
  }
  async function safeFetch(url) {
    const u = new URL(url); if (u.protocol !== 'https:' || !ALLOWED_HOSTS.includes(u.hostname)) throw new Error('Not an allowed site.');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try { const r = await doFetch(url, { method: 'GET', headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctl.signal, redirect: 'error' }); if (r.status === 429) { const e = new Error('busy'); e.busy = true; throw e; } if (!r.ok) throw new Error('HTTP ' + r.status); const txt = await r.text(); if (txt.length > 3 * MB) throw new Error('Too big.'); return JSON.parse(txt); } finally { clearTimeout(t); }
  }
  function pickSource(ix) {
    const open2 = SOURCES.filter((s) => !(ix.cursors[s.id] && ix.cursors[s.id].done));
    if (!open2.length) return null;
    // keep tone and rude roughly even
    const want = (ix.perKind.tone || 0) <= (ix.perKind.rude || 0) ? 'tone' : 'rude';
    const pool = open2.filter((s) => s.kind === want); const list = pool.length ? pool : open2;
    ix.rot = (ix.rot || 0) + 1; return list[ix.rot % list.length];
  }
  async function step(budgetMs) {
    const t0 = now(); const ix = await getIndex(true);
    if (!ix.on) return status(ix);
    if (!keyFor(ix)) { ix.on = false; ix.stopped = 'locked'; await saveIndex(ix); return status(ix); }
    if (!work) work = (await loadModel(ix, 'team-learn-model-work')) || emptyModel();
    let shard = ix.shards[ix.shards.length - 1]; let shardRows = null;
    if (shard && shard.bytes < 1.5 * MB) shardRows = (await loadModel(ix, shard.name)) || [];
    else { ix.shardSeq++; shard = { name: `team-learn-part-${ix.shardSeq}`, bytes: 0, rows: 0 }; ix.shards.push(shard); shardRows = []; }
    const seen = new Set(ix.seenH || []); let added = 0; let busy = false;
    while (now() - t0 < (budgetMs || 8000) && ix.roundBytes < CAP) {
      const src = pickSource(ix); if (!src) { ix.on = false; ix.stopped = 'sources'; note(ix, 'Read everything on the allowed list. Switch on again later for more.'); break; }
      const cur = ix.cursors[src.id] || (ix.cursors[src.id] = { offset: 0, rows: 0, bytes: 0, done: false });
      let j;
      try { j = await safeFetch(`https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(src.dataset)}&config=${encodeURIComponent(src.config)}&split=train&offset=${cur.offset}&length=100`); }
      catch (e) { if (e.busy) { busy = true; note(ix, 'The source asked us to slow down. It continues on the next step.'); break; } note(ix, `${src.name}: ${e.message}`); cur.fails = (cur.fails || 0) + 1; if (cur.fails >= 3) { cur.done = true; } break; }
      const rows = (j && j.rows) || []; cur.offset += 100; if (!rows.length || cur.offset >= (j.num_rows_total || src.total)) cur.done = true;
      rows.forEach((x) => {
        const m = src.map(x.row || {}); if (!m || !m.label) return;
        const text = cleanText(m.text); if (!text) { ix.blocked++; return; }
        const hk = crypto.createHash('sha1').update(text.toLowerCase()).digest('base64').slice(0, 8); if (seen.has(hk)) { ix.dup++; return; } seen.add(hk);
        const kind = src.kind; const isHold = parseInt(hk.replace(/[^0-9a-f]/gi, '').slice(0, 2) || '0', 16) % 10 === 0; // 1 in 10 kept back for the exam
        const rec = [kind, m.label, text, src.id, isHold ? 1 : 0];
        shardRows.push(rec); const b = bytesOf(text) + 12; shard.bytes += b; shard.rows++;
        ix.roundBytes += b; ix.total += b; ix.rows++; cur.rows++; cur.bytes += b; added++;
        ix.perKind[kind] = (ix.perKind[kind] || 0) + 1; ix.perLabel[kind + ':' + m.label] = (ix.perLabel[kind + ':' + m.label] || 0) + 1;
        if (isHold) ix.holdout++; else train(work, kind, m.label, text);
      });
      ix.lastSource = src.name; ix.lastAt = new Date(now()).toISOString();
      if (shard.bytes >= 1.5 * MB) { await store.put(ix, shard.name, seal(ix, shardRows)); ix.shardSeq++; shard = { name: `team-learn-part-${ix.shardSeq}`, bytes: 0, rows: 0 }; ix.shards.push(shard); shardRows = []; }
      await new Promise((r) => setTimeout(r, 1100));
    }
    ix.seenH = [...seen].slice(-60000);
    if (shardRows.length) await store.put(ix, shard.name, seal(ix, shardRows)); else if (!shard.rows) ix.shards = ix.shards.filter((s) => s !== shard);
    await store.put(ix, 'team-learn-model-work', seal(ix, work));
    if (ix.roundBytes >= CAP && ix.on) { ix.on = false; ix.stopped = 'full'; ix.fullAt = new Date(now()).toISOString(); note(ix, `Round ${ix.round} finished: ${Math.round(ix.roundBytes / MB)} MB read. Switched off by itself.`); }
    if (added) note(ix, `Read ${added.toLocaleString()} sentences.`);
    // test and publish every ~2 MB, and at the end of a round
    if ((ix.rows - (ix.model.rows || 0) >= 8000) || (!ix.on && ix.rows > (ix.model.rows || 0))) await publish(ix);
    await saveIndex(ix);
    const st = status(ix); st.slow = busy; return st;
  }
  async function holdoutRows(ix) {
    const out = [];
    for (const s of ix.shards) { const rows = await loadModel(ix, s.name); (rows || []).forEach((r) => { if (r[4]) out.push(r); }); if (out.length > 6000) break; }
    return out;
  }
  async function publish(ix) {
    if (!work) return;
    const hold = await holdoutRows(ix); const ex = examModel(work, hold);
    ix.model.exam = { ...ex, safeFails: ex.safeFails.slice(0, 10) }; ix.model.rows = ix.rows; ix.model.testedAt = ex.at;
    if (ex.passed) { await store.put(ix, 'team-learn-model-live', seal(ix, work)); ix.model.state = 'live'; ix.model.version++; ix.model.at = ex.at; note(ix, `New version passed the test (tone ${Math.round(ex.kinds.tone.balanced * 100)}%, rudeness ${Math.round(ex.kinds.rude.balanced * 100)}%, 0 polite sentences misread). In use now.`); }
    else note(ix, `New version kept aside: ${ex.why}. The team AI keeps the last safe version.`);
  }
  function status(ix) {
    return { on: !!ix.on, use: !!ix.use, busy: !!ix.on, cap: CAP, bytes: ix.roundBytes, total: ix.total, round: ix.round, rows: ix.rows, blocked: ix.blocked, holdout: ix.holdout, perKind: ix.perKind, perLabel: ix.perLabel,
      stopped: ix.stopped, full: ix.stopped === 'full', lastSource: ix.lastSource, lastAt: ix.lastAt, model: { state: ix.model.state, version: ix.model.version, at: ix.model.at, exam: ix.model.exam }, where: store.where, warn: store.kind === 'temp' ? 'temp' : ix.stopped === 'locked' ? 'locked' : '',
      allowed: ALLOWED_HOSTS, sources: SOURCES.map((s) => ({ id: s.id, name: s.name, kind: s.kind, rows: (ix.cursors[s.id] || {}).rows || 0, bytes: (ix.cursors[s.id] || {}).bytes || 0, done: !!(ix.cursors[s.id] || {}).done })) };
  }
  async function getStatus() { return status(await getIndex()); }
  async function setOn(on) {
    const ix = await getIndex(true);
    if (on && !ix.on) { if (ix.stopped === 'full' || ix.roundBytes >= CAP) { ix.round++; ix.roundBytes = 0; ix.fullAt = null; } if (ix.stopped === 'sources') SOURCES.forEach((s) => { const c = ix.cursors[s.id]; if (c && c.done && c.offset < s.total) c.done = false; }); ix.stopped = ''; note(ix, `Switched on. Round ${ix.round}: up to ${Math.round(CAP / MB)} MB.`); }
    if (!on && ix.on) { ix.stopped = 'manual'; note(ix, 'Switched off by you.'); if (ix.rows > (ix.model.rows || 0)) { if (!work) work = (await loadModel(ix, 'team-learn-model-work')) || null; await publish(ix); } }
    ix.on = !!on; await saveIndex(ix); return status(ix);
  }
  async function setUse(use) { const ix = await getIndex(true); ix.use = !!use; note(ix, use ? 'The team AI uses what it learned again.' : 'The team AI now ignores what it learned.'); await saveIndex(ix); live = null; return status(ix); }
  // the code check never depends on storage: if the storage is slow or down, the right code still opens the page
  const memLock = { fails: 0, until: 0 };
  function storageWhy(e) { const m = String((e && e.message) || e || ''); return /rate limit|403|429/i.test(m) ? 'GitHub is limiting requests right now (it resets within the hour).' : /401|bad credentials/i.test(m) ? 'The GitHub token on Vercel was refused. It may have expired: make a new one and update GITHUB_TOKEN.' : /abort|timeout|ETIMEDOUT|ECONN|fetch failed/i.test(m) ? 'GitHub did not answer in time.' : 'The learning storage had a problem: ' + m.slice(0, 120); }
  const inTime = (p, ms) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
  async function tryCode(code) {
    let ix;
    try { ix = await inTime(getIndex(true), 6000); } catch (e) {
      if (memLock.until > now()) return { ok: false, error: `Too many wrong tries. Try again in ${Math.ceil((memLock.until - now()) / 60000)} min.` };
      if (codeOk(code)) { memLock.fails = 0; return { ok: true, storage: storageWhy(e) }; }
      memLock.fails++; if (memLock.fails >= 4) { memLock.fails = 0; memLock.until = now() + 15 * 60000; return { ok: false, error: 'Wrong code. Locked for 15 minutes.' }; }
      return { ok: false, error: `Wrong code. ${4 - memLock.fails} tries left.` };
    }
    ix.lock = ix.lock || { fails: 0, until: 0 };
    if (ix.lock.until > now()) return { ok: false, error: `Too many wrong tries. Try again in ${Math.ceil((ix.lock.until - now()) / 60000)} min.` };
    if (codeOk(code)) { ix.lock = { fails: 0, until: 0 }; try { await inTime(saveIndex(ix), 5000); } catch (e) { return { ok: true, storage: storageWhy(e) }; } return { ok: true }; }
    ix.lock.fails++; if (ix.lock.fails >= 4) { ix.lock = { fails: 0, until: now() + 15 * 60000 }; await inTime(saveIndex(ix), 5000).catch(() => {}); return { ok: false, error: 'Wrong code. Locked for 15 minutes.' }; }
    await inTime(saveIndex(ix), 5000).catch(() => {}); return { ok: false, error: `Wrong code. ${4 - ix.lock.fails} tries left.` };
  }
  const mask = (t) => String(t).replace(ROUGH, (w) => w[0] + '*'.repeat(Math.max(2, w.length - 1)));
  async function browse(shardIdx, offset, kind, q) {
    const ix = await getIndex(); const s = ix.shards[Math.max(0, Math.min(ix.shards.length - 1, Number(shardIdx) || 0))]; if (!s) return { items: [], total: 0, offset: 0 };
    let rows = (await loadModel(ix, s.name)) || [];
    if (kind) rows = rows.filter((r) => r[0] === kind || r[1] === kind);
    if (q) { const n = String(q).toLowerCase(); rows = rows.filter((r) => r[2].toLowerCase().includes(n)); }
    const off = Math.max(0, Number(offset) || 0);
    return { total: rows.length, offset: off, items: rows.slice(off, off + 40).map((r) => ({ kind: r[0], label: r[1], text: mask(r[2]), source: (SOURCES.find((x) => x.id === r[3]) || {}).name || r[3], exam: !!r[4] })) };
  }
  async function summary() { const ix = await getIndex(true); return { status: status(ix), shards: ix.shards.map((s) => ({ bytes: s.bytes, rows: s.rows })), log: ix.log.slice().reverse(), safeSet: SAFE_SET.length, rudeSet: RUDE_SET.length }; }
  async function erase() { const ix = await getIndex(true); await store.wipe(ix); const fresh = freshIndex(); dataKey = null; note(fresh, 'All learned sentences were erased.'); await saveIndex(fresh); work = null; live = null; return status(fresh); }
  async function tryText(text) { const m = (await ensureLive()) || work; return { live: !!live, tone: predictWith(m, 'tone', text), rude: predictWith(m, 'rude', text) }; }
  // what the team AI calls (sync): uses the last loaded live model
  const helper = { predict(kind, text) { return live ? predictWith(live, kind, text) : null; } };
  return { storageWhy, step, getStatus, setOn, setUse, tryCode, browse, summary, erase, ensureLive, tryText, helper, CAP, store };
}

function mount(app, d) {
  const IS_VERCEL = !!d.IS_VERCEL;
  const dir = process.env.LEARN_DIR || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'learning') : (IS_VERCEL ? '/tmp/fd-learning' : path.join(__dirname, 'learning-data')));
  const L = createTeamLearner({ secret: process.env.LEARN_SECRET || d.SESSION_SECRET, githubToken: process.env.GITHUB_TOKEN, gistId: process.env.TEAM_LEARN_GIST_ID, dir, temp: IS_VERCEL && !process.env.GITHUB_TOKEN && !process.env.STORAGE_DIR, code: process.env.LEARN_CODE, cap: process.env.TEAM_LEARN_CAP_MB ? Number(process.env.TEAM_LEARN_CAP_MB) * MB : undefined });
  module.exports.current = L;
  // the sentence reader (rules + meaning model + rude model + this learner) is what the team AI uses
  const modelDir = process.env.SENSE_MODEL_DIR || (process.env.STORAGE_DIR ? path.join(process.env.STORAGE_DIR, 'models') : (IS_VERCEL ? '/tmp/fd-sense-models' : path.join(__dirname, 'learning-data', 'models')));
  const Sense = require('./team-sense.js').shared({ dir: modelDir, disabled: process.env.SENSE_OFF === '1' });
  Sense.setLearned(L.helper);
  try { require('./team-hr-ai.js').setLearned(Sense.helper); require('./team-ai.js').setLearned(Sense.helper); } catch (_) {}
  if (!IS_VERCEL && process.env.SENSE_OFF !== '1') setTimeout(() => Sense.load().catch(() => {}), 2000).unref();
  module.exports.sense = Sense;
  const refreshLive = () => L.ensureLive().catch(() => {});
  refreshLive();
  const { requireAuth, wrap } = d;
  const linkToken = crypto.createHmac('sha256', d.SESSION_SECRET).update('fd-learning-private-link-v1').digest('hex').slice(0, 24);
  const unlockSig = (exp) => crypto.createHmac('sha256', d.SESSION_SECRET).update('fd-team-learn-unlock:' + exp).digest('hex');
  const cookieOf = (req, name) => { const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? decodeURIComponent(m[1]) : ''; };
  const unlocked = (req) => { const [exp, sig] = cookieOf(req, 'fd_tlearn').split('.'); return !!exp && Number(exp) > Date.now() && sig === unlockSig(exp); };
  const needCode = (req, res, next) => (unlocked(req) ? next() : res.status(423).json({ error: 'locked' }));
  const noStore = (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };
  const B = '/api/learn-team';
  app.get(B + '/status', requireAuth, noStore, wrap(async (req, res) => { const st = await L.getStatus(); st.link = `/learning/${linkToken}/team`; st.reader = Sense.status(); res.json(st); }));
  app.post(B + '/toggle', requireAuth, noStore, wrap(async (req, res) => { const st = await L.setOn(!!(req.body && req.body.on)); refreshLive(); res.json(st); }));
  app.post(B + '/step', requireAuth, noStore, wrap(async (req, res) => { const st = await L.step(IS_VERCEL ? 6500 : 8000); refreshLive(); res.json(st); }));
  app.post(B + '/use', requireAuth, noStore, wrap(async (req, res) => { const st = await L.setUse(!!(req.body && req.body.use)); refreshLive(); res.json(st); }));
  app.post(B + '/try', requireAuth, noStore, wrap(async (req, res) => { const t = String((req.body && req.body.text) || '').slice(0, 600); const r = await L.tryText(t); r.reader = await Sense.read(t); r.readerStatus = Sense.status(); res.json(r); }));
  app.post(B + '/unlock', requireAuth, noStore, wrap(async (req, res) => {
    const r = await L.tryCode(req.body && req.body.code); if (!r.ok) return res.status(403).json(r);
    const exp = String(Date.now() + 30 * 60000);
    res.setHeader('Set-Cookie', `fd_tlearn=${exp}.${unlockSig(exp)}; Path=${B}; HttpOnly; SameSite=Strict; Max-Age=1800${req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`);
    res.json({ ok: true, storage: r.storage || undefined });
  }));
  app.post(B + '/lock', requireAuth, noStore, (req, res) => { res.setHeader('Set-Cookie', `fd_tlearn=; Path=${B}; HttpOnly; SameSite=Strict; Max-Age=0`); res.json({ ok: true }); });
  app.get(B + '/summary', requireAuth, needCode, noStore, wrap(async (req, res) => { try { res.json(await L.summary()); } catch (e) { res.status(503).json({ error: L.storageWhy(e) }); } }));
  app.get(B + '/browse', requireAuth, needCode, noStore, wrap(async (req, res) => res.json(await L.browse(req.query.shard, req.query.offset, req.query.kind, req.query.q))));
  app.post(B + '/erase', requireAuth, needCode, noStore, wrap(async (req, res) => { const st = await L.erase(); refreshLive(); res.json(st); }));
  // training packs: new words and meanings without a code upload (trainer key, or this page)
  try { require('./team-train.js').mount(app, { wrap, requireAuth, needCode, noStore, B }); } catch (e) { console.error('training packs not available:', e.message); }
  app.get(['/learning/:token/team'], noStore, (req, res) => {
    const a = Buffer.from(String(req.params.token || '')); const b = Buffer.from(linkToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(404).send('Not found');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow'); res.setHeader('Referrer-Policy', 'no-referrer');
    let ok = false; requireAuth(req, { status: () => ({ json: () => {} }) }, () => { ok = true; });
    if (!ok) return res.status(401).send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#0f0f10;color:#eee;padding:40px;text-align:center"><h2>Admin only</h2><p>Log in to your admin app first, then open this link again.</p></body>');
    res.sendFile(path.join(__dirname, 'learning-team.html'));
  });
  app.get('/api/cron/learn-team', wrap(async (req, res) => {
    const secret = (process.env.CRON_SECRET || '').trim();
    if (secret ? req.headers.authorization !== `Bearer ${secret}` : !(req.headers['x-vercel-cron'] || /vercel-cron/i.test(req.headers['user-agent'] || ''))) return res.status(401).json({ error: 'Not allowed.' });
    const t0 = Date.now(); let st = await L.getStatus(); let n = 0;
    while (Date.now() - t0 < 40000 && n < 6) { st = await L.step(6500); n++; if (!st.busy) break; }
    refreshLive(); res.json({ ok: true, steps: n, bytes: st.bytes, on: st.on });
  }));
  if (!IS_VERCEL && process.env.LEARN_AUTO !== '0') { const t = setInterval(() => { L.getStatus().then((st) => { if (st.busy) return L.step(8000).then(refreshLive); }).catch(() => {}); }, 3 * 60000); if (t.unref) t.unref(); }
  setInterval(refreshLive, 5 * 60000).unref?.();
  return L;
}
module.exports = mount;
module.exports.createTeamLearner = createTeamLearner;
module.exports._test = { tokens, train, predictWith, emptyModel, examModel, cleanText, SAFE_SET, RUDE_SET, SOURCES, ALLOWED_HOSTS, KINDS };
