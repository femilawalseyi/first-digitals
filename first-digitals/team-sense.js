'use strict';
// FD Team · the sentence reader ("merger"). One reading of how a message sounds, made from four parts:
//   1. Pidgin and chat-speak turned into plain English ("I don vex o" -> "I am angry")
//   2. Work-chat rules (refund, "how many times", "will it be ready", "well done" ...). Rules win when they are clear.
//   3. Two small free open-source models that run on this server (no API, no fees):
//        meaning: bge-small-en-v1.5 turns a sentence into numbers that capture what it means, then a small classifier
//                 trained on labelled work-chat sentences (team-sense-weights.json) reads the tone from that meaning
//        rude or not: MiniLMv2-toxic-jigsaw
//   4. The team sentence learner (team-learn.js), a small extra vote when the others are unsure.
// Output: tone (upset | worried | happy | neutral) and rude (true/false). When unsure, it says neutral and not rude.
// Nothing here sends, blocks or approves anything. A person always approves.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ---------- 1. pidgin and chat-speak -> plain English ----------
const PIDGIN = [
  [/\b(?:e|it) don spoil\b/gi, 'it is ruined'], [/\bfine (?:well well|die)\b/gi, 'is very good'], [/\bwetin happen\b/gi, 'what happened'],
  [/\bno reach (?:the )?standard\b/gi, 'is not up to standard'], [/\bno reach\b/gi, 'is not up to'], [/\bwey\b/gi, 'that'], [/\bwetin\b/gi, 'what'],
  [/\bdon spoil\b/gi, 'is ruined'], [/\bno good\b/gi, 'is not good'], [/\bdey waste\b/gi, 'are wasting'], [/\bno dey\b/gi, 'do not'],
  [/\bi don vex\b/gi, 'I am angry'], [/\b(?:don|dey) vex\b/gi, 'is angry'], [/\bvex(?:ed)?\b/gi, 'angry'],
  [/\bi dey fear\b/gi, 'I am scared'], [/\bi dey worry\b/gi, 'I am worried'], [/\bi fear say\b/gi, 'I am afraid that'],
  [/\bno go finish\b/gi, 'will not finish'], [/\bno fit\b/gi, 'cannot'], [/\bno dey hear word\b/gi, 'do not listen'],
  [/\bno make sense\b/gi, 'makes no sense'], [/\bmake sense well well\b/gi, 'is very good'], [/\be make sense\b/gi, 'it is good'],
  [/\be no good\b/gi, 'it is not good'], [/\be sweet me\b/gi, 'I love it'], [/\bwell well\b/gi, 'very much'],
  [/\bweldone\b/gi, 'well done'], [/\bwahala\b/gi, 'trouble'], [/\bdey play with\b/gi, 'are playing with'],
  [/\bnever ready\b/gi, 'is not ready'], [/\bnever reply\b/gi, 'has not replied'], [/\bdon dey call\b/gi, 'is calling'],
  [/\bdon finish\b/gi, 'have finished'], [/\bdon upload\b/gi, 'have uploaded'], [/\bdon see\b/gi, 'have seen'],
  [/\bi dey come\b/gi, 'I am coming'], [/\bi dey on\b/gi, 'I am on'], [/\bsend am\b/gi, 'send it'], [/\bcheck am\b/gi, 'check it'], [/\bfinish am\b/gi, 'finish it'], [/\bupload am\b/gi, 'upload it'],
  [/\bno serious\b/gi, 'not serious'], [/\btalk (?:am|it) tire\b/gi, 'have said it many times'], [/\btry well well\b/gi, 'did very well'], [/\be don sweet me\b/gi, 'I love it'],
  [/\blight don come\b/gi, 'power is back'], [/\byou don see\b/gi, 'have you seen'], [/\bdey work\b/gi, 'is working'], [/\bi go\b/gi, 'I will'], [/\bno go\b/gi, 'will not'], [/\bdon tire\b/gi, 'am tired'],
  [/\b(?:una |you )?wan kill me\b/gi, 'you are frustrating me'], [/\bwan\b/gi, 'want to'],
  [/\bsabi\b/gi, 'know'], [/\bwetin\b/gi, 'what'], [/\buna\b/gi, 'you people'], [/\babeg\b/gi, 'please'], [/\bpls\b|\bplz\b/gi, 'please'],
  [/\bhow far\b/gi, 'what is the update'], [/\bthis na\b/gi, 'this is'], [/\bna (?=wahala|trouble|lie|scam)/gi, 'this is '],
  [/\bah ah\b/gi, 'why'], [/\bthis is fire\b/gi, 'this is great'], [/\bdey\b/gi, 'are'], [/\s+o([.!?,]|$)/gi, '$1']
];
function normalize(text) { let t = String(text || ''); PIDGIN.forEach(([re, to]) => { t = t.replace(re, to); }); return t.replace(/\s{2,}/g, ' ').trim(); }

// ---------- 2. work-chat rules ----------
const CUE = {
  upset: [
    /\b(?:unacceptable|ridiculous|terrible|horrible|awful|worst|unprofessional|embarrassing|displeased|frustrat\w*|annoy\w*|angry|upset|disappoint\w*|fed up|sick of|tired of|losing patience|regret paying)\b/i,
    /\b(?:not|never) (?:happy|pleased|satisfied|acceptable|what i (?:asked|wanted|said))\b/i, /\bvery (?:poor|bad|unhappy)\b|\bpoor (?:quality|service|work|job)\b|\bquality is (?:very )?(?:poor|bad)\b/i,
    /\b(?:second|third|fourth|fifth) time\b|\bagain and again\b|\bover and over\b|\bkeeps? (?:happening|making|doing)\b|\bevery time it'?s\b|\bsame mistake\b/i,
    /\bhow many times\b/i, /\brefund\b|\bnot paying for\b|\bwasting my (?:time|money)\b|\bplaying with my money\b|\bcosting me\b/i,
    /\b(?:still|yet) nothing\b|\bnothing has been done\b|\bstill (?:waiting|not (?:ready|done|here))\b|\bwaiting for (?:days|weeks|over a week|so long)\b|\bwaiting for over\b|\bbeen waiting\b|\btaking (?:so|too) long\b/i,
    /\byou (?:said|promised) [^.?!]{0,40}(?:still|nothing|not)\b/i, /\bnobody (?:is )?(?:replying|replied|answering|told)\b|\bwhy has nobody\b|\bno one (?:has )?(?:replied|responded|answered)\b/i,
    /\b(?:one )?excuses?\b/i, /\bwhy (?:is it|are you|is the [a-z ]+)? ?(?:red|late|wrong|taking)\b|\bi (?:specifically|clearly) said\b/i, /\bmakes no sense\b|\bit is not good\b|\bdo not listen\b|\bthis is trouble\b|\bit looks rushed\b/i,
    // time has passed and something is still missing
    { all: [/\b(?:it'?s been|been|for|over|since|ago)\b[^.?!]{0,25}\b(?:\d+|a|an|one|two|three|four|five|six|several|many|few)\s+(?:hours?|days?|weeks?|months?)\b|\b(?:\d+|a|an|one|two|three|four|five|six|several|many|few)\s+(?:hours?|days?|weeks?|months?) (?:ago|now)\b|\bsince (?:last|yesterday|morning|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
      /\b(?:still|yet|haven'?t|have not|hasn'?t|has not|didn'?t|did not|nothing|no one|no reply|no response|no update|no(?! (?:light|power|electricity|data|network|internet|signal|fuel|network))|not (?:a )?single|never)\b/i,
      { not: /\b(?:no|without) (?:light|power|electricity|data|network|internet|signal|fuel)\b|\bpower (?:cut|outage)\b|\bmy (?:laptop|phone|data|network)\b|\bi(?:'ve| have) been (?:working|editing|designing|on)\b/i }] },
    /\byou (?:still|again) (?:used|sent|did|made|haven'?t|have not|didn'?t|ignored|forgot)\b|\bstill (?:used|sent|using) the (?:old|wrong)\b/i,
    /\b(?:second|third|fourth|fifth|sixth|\d+(?:st|nd|rd|th)|another|yet another) (?:reminder|follow[- ]?up)\b|\breminding you\b/i,
    /\bevery (?:time|revision|draft|version|delivery|change|edit)\b[^.?!]{0,40}\b(?:mistakes?|wrong|errors?|late|problems?|issues?)\b|\balways (?:late|wrong|delayed|making mistakes)\b/i,
    /\b(?:far |way |much )?below (?:what|my|our|the|expectations?|standard)\b|\bnot up to (?:standard|par)\b|\bsubstandard\b|\bnot what (?:you|we) (?:showed|promised|agreed)\b|\bexpected (?:much |far )?better\b/i,
    /\b(?:take my (?:business|money|project)s? (?:elsewhere|somewhere else)|find another (?:agency|designer|editor|team|company)|cancel (?:the|my|this|our) (?:contract|project|order|subscription)|end (?:this|the|our) (?:contract|partnership))\b/i,
    /\b(?:ignored|disrespect\w*|treated like this|being treated|not (?:taking|treating) (?:me|this|us) seriously|not serious|careless|sloppy|have said it many times)\b/i
  ],
  worried: [
    /\b(?:worried|worry|worrying|scared|afraid|nervous|anxious|concerned|uneasy|fear)\b/i,
    /\bwill it be ready\b|\bare we (?:sure|still on track)\b|\bstill on track\b|\bdo you think we'?ll (?:finish|make it)\b|\bnot sure (?:we|i) can\b|\bwhat if\b/i,
    /\bhope(?:fully)? (?:nothing|it doesn'?t|it does not|we are still|we'?re still|the files arrive|we can)\b/i, /\bmight lose\b|\bwill cancel\b|\bmiss the deadline\b/i,
    /\bwill (?:the|it|this|my|our|we|they|you)\b[^.?!]{0,40}\b(?:be (?:ready|live|done|finished|approved|delivered|printed)|make it|arrive|finish)\b[^.?!]{0,40}\b(?:before|by|in time|on time)\b/i,
    /\bnot sure (?:if |whether |that |)(?:the|we|it|this|they|i|our|my)\b[^.?!]{0,40}\b(?:enough|make it|ready|on time|in time|will|can|approve|like|work|finish)\b/i,
    /\bhope(?:fully)? (?:the|it|they|we|this|our|my) [^.?!]{0,40}\b(?:still|on time|in time|approves?|likes?|pays?|arrives?|doesn'?t|won'?t|not|works? out|goes? well)\b/i,
    /\b(?:at risk|risky|might (?:not|miss|crash|fail)|may not (?:be|make|finish|arrive)|could (?:crash|fail|miss)|running out of time|cutting it close|tight deadline)\b/i
  ],
  happy: [
    /\b(?:love|loved) (?:it|the|this|how)\b|\bi love it\b|\bwell done\b|\bgreat (?:job|work|week)\b|\b(?:amazing|beautiful|brilliant|fantastic|excellent|perfect|lovely|wonderful|awesome|impressed|delighted|thrilled|excited)\b/i,
    /\bexactly what (?:i|we) (?:wanted|needed)\b|\byou (?:guys )?are the best\b|\bthe best\b|\bnailed it\b|\bgod bless\b|\blifesaver\b|\bcongrat\w*\b|\bthis is great\b|\bis very good\b/i,
    /\bproud of\b|\b(?:sales|views|followers|engagement|bookings|orders) (?:went up|increased|doubled|grew|are up)\b|\bdid very well\b|\byou (?:people |guys )?tried\b/i,
    /\b(?:so|very|really) (?:happy|pleased|good)\b|\bi'?m (?:so |very )?happy\b|\bappreciate\b|\bthanks a (?:lot|million)\b|\bthank you so much\b|\bthanks so much\b|\brecommend you\b|\bclient (?:is very happy|loved it)\b|\bhit our target\b/i
  ]
};
// short replies that are just "ok", "thanks", "morning" are neutral, never happy
const ACK = /^(?:(?:ok(?:ay)?|alright|noted|received|thanks?|thank you|cool|sure|fine|got it|done|yes|no|good (?:morning|afternoon|evening)|morning|evening|afternoon|team|boss|sir|ma|on it|i'?m on it|please)[\s,.!]*)+$/i;
const RUDE = /\b(?:stupid|idiot\w*|useless|nonsense|rubbish|foolish|fool|shut up|are you(?: people| guys| all)? (?:mad|crazy|blind|dumb|deaf|stupid|okay in the head)|dumb|incompetent|mumu|olodo|garbage|trash|clown|moron|get lost|imbecile|bastard)\b/i;
const RUDE_NOT = /\b(?:not stupid|no nonsense policy|garbage collection|trash can|recycle bin)\b/i;
const hits = (re, t) => (re.all ? re.all.every((r) => (r.not ? !r.not.test(t) : r.test(t))) : re.test(t));
function cuesOf(t) { const out = {}; Object.keys(CUE).forEach((k) => { const n = CUE[k].filter((re) => hits(re, t)).length; if (n) out[k] = n; }); return out; }

// ---------- 3. models ----------
const MODELS = {
  meaning: { repo: 'Xenova/bge-small-en-v1.5', rev: 'main', file: 'onnx/model_quantized.onnx', size: 34014426, pool: 'cls' },
  rude: { repo: 'minuva/MiniLMv2-toxic-jigsaw-onnx', rev: 'main', file: 'model_optimized_quantized.onnx', size: 22864978 }
};
const TONES = ['upset', 'worried', 'happy', 'neutral'];
const W_RULES = 0.5; const MIN_P = 0.55; // tuned on labelled sets; the sealed set was never used for tuning
const SIDE = ['config.json', 'tokenizer.json', 'tokenizer_config.json'];
const MODEL_HOSTS = ['huggingface.co'];

function createSense(o) {
  o = o || {};
  let dir = o.dir || path.join(require('os').tmpdir(), 'fd-sense-models');
  const doFetch = o.fetch || ((u, opt) => fetch(u, opt));
  let ort = null; let Tok = null; const M = {}; let W = null; let loading = null; let state = { ready: false, error: '', loadedAt: null, ms: 0 }; let failedAt = 0;
  let learned = null; // { predict(kind, text) } from team-learn.js
  const cache = new Map(); const CACHE_MAX = 3000;
  // meaning fingerprints of what was read, so the skill / hold-up / files readers (training packs) can use them without waiting
  const vecs = new Map(); const mkey = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 600);
  const keepVec = (t, v) => { const k = mkey(t); if (!k || !v) return; vecs.delete(k); vecs.set(k, v); if (vecs.size > CACHE_MAX) vecs.delete(vecs.keys().next().value); };

  function libs() {
    if (ort) return true;
    try { ort = require('onnxruntime-web'); Tok = require('@huggingface/tokenizers').Tokenizer; } catch (e) { state.error = 'The model engine is not installed (npm install).'; return false; }
    ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
    // name the engine files directly so hosting bundlers (Vercel) include them
    try { const wasm = require.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'); require.resolve('onnxruntime-web/ort-wasm-simd-threaded.mjs'); ort.env.wasm.wasmPaths = path.dirname(wasm) + '/'; } catch (_) {}
    return true;
  }
  async function getFile(repo, rev, file, size) {
    const local = path.join(dir, repo.replace(/[^a-z0-9]+/gi, '_'), file.replace(/[^a-z0-9.]+/gi, '_'));
    try { const st = fs.statSync(local); if (!size || st.size === size) return fs.readFileSync(local); } catch (_) {}
    if (o.offline) throw new Error('model file missing: ' + file);
    const url = `https://huggingface.co/${repo}/resolve/${rev}/${file}`; const u = new URL(url);
    if (u.protocol !== 'https:' || !MODEL_HOSTS.includes(u.hostname)) throw new Error('Not an allowed site.');
    const r = await doFetch(url, { headers: { 'User-Agent': 'FirstDigitalsTeam/1.0' } }); if (!r.ok) throw new Error(`download ${file}: HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer()); if (size && buf.length !== size) throw new Error(`download ${file}: wrong size`);
    fs.mkdirSync(path.dirname(local), { recursive: true }); const tmp = local + '.' + crypto.randomBytes(4).toString('hex'); fs.writeFileSync(tmp, buf); fs.renameSync(tmp, local);
    return buf;
  }
  async function loadOne(key) {
    const d = MODELS[key]; const side = {};
    for (const f of SIDE) side[f] = JSON.parse((await getFile(d.repo, d.rev, f)).toString('utf8'));
    const onnx = await getFile(d.repo, d.rev, d.file, d.size);
    const session = await ort.InferenceSession.create(onnx);
    return { tk: new Tok(side['tokenizer.json'], side['tokenizer_config.json']), s: session, labels: side['config.json'].id2label, sig: side['config.json'].problem_type !== 'single_label_classification' };
  }
  function load() {
    if (state.ready) return Promise.resolve(true);
    if (loading) return loading;
    if (o.disabled || !libs()) return Promise.resolve(false);
    if (failedAt && Date.now() - failedAt < 10 * 60000) return Promise.resolve(false); // wait before trying a failed download again
    const t0 = Date.now();
    loading = (async () => {
      try {
        const wf = o.weightsFile || path.join(__dirname, 'team-sense-weights.json');
        W = o.weights || JSON.parse(fs.readFileSync(wf, 'utf8'));
        M.meaning = await loadOne('meaning'); M.rude = await loadOne('rude'); state = { ready: true, error: '', loadedAt: new Date().toISOString(), ms: Date.now() - t0 }; return true; }
      catch (e) { state.error = String(e.message || e).slice(0, 200); failedAt = Date.now(); return false; }
      finally { loading = null; }
    })();
    return loading;
  }
  async function embed(text) {
    const m = M.meaning; const ids = m.tk.encode(text).ids.slice(0, 128); const n = ids.length; const big = (a) => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, n]); const feeds = {};
    for (const nm of m.s.inputNames) feeds[nm] = nm === 'input_ids' ? big(ids) : nm === 'attention_mask' ? big(ids.map(() => 1)) : big(ids.map(() => 0));
    const out = (await m.s.run(feeds))[m.s.outputNames[0]]; const d = out.dims[2]; const v = new Float64Array(d);
    for (let j = 0; j < d; j++) v[j] = out.data[j]; // CLS token
    const z = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1; return Array.from(v, (x) => x / z);
  }
  function classify(vec) {
    const s = W.labels.map((l, k) => { const w = W.w[k]; let t = W.b[k]; for (let j = 0; j < vec.length; j++) t += w[j] * vec[j]; return t; });
    const mx = Math.max(...s); const e = s.map((x) => Math.exp(x - mx)); const z = e.reduce((a, b) => a + b, 0); const out = {}; W.labels.forEach((l, k) => { out[l] = e[k] / z; }); return out;
  }
  async function infer(m, text) {
    const ids = m.tk.encode(text).ids.slice(0, 128); const n = ids.length; const big = (a) => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, n]); const feeds = {};
    for (const nm of m.s.inputNames) feeds[nm] = nm === 'input_ids' ? big(ids) : nm === 'attention_mask' ? big(ids.map(() => 1)) : big(ids.map(() => 0));
    const lg = Array.from((await m.s.run(feeds))[m.s.outputNames[0]].data); const r = {};
    if (m.sig) lg.forEach((x, i) => { r[m.labels[i]] = 1 / (1 + Math.exp(-x)); });
    else { const mx = Math.max(...lg); const e = lg.map((x) => Math.exp(x - mx)); const z = e.reduce((a, b) => a + b, 0); e.forEach((x, i) => { r[m.labels[i]] = x / z; }); }
    return r;
  }
  async function models(norm) {
    if (!state.ready) return null;
    const vec = await embed(norm); const tone = classify(vec);
    const tx = await infer(M.rude, norm); const rude = Math.max(tx.toxic || 0, tx.insult || 0, tx.obscene || 0, tx.severe_toxic || 0);
    return { tone, rude, vec };
  }
  function learnedOf(text) { if (!learned) return null; try { return learned.predict('tone', text); } catch (_) { return null; } }

  // ---------- 4. the merger ----------
  function fuse(text, norm, mo, lt) {
    const t = norm; const why = []; const cues = cuesOf(t); const words = t.split(/\s+/).filter(Boolean).length;
    let rude = RUDE.test(t) && !RUDE_NOT.test(t); if (rude) why.push('rude word');
    let rudeP = rude ? 1 : 0;
    if (mo) { rudeP = Math.max(rudeP, mo.rude); if (!rude && mo.rude >= 0.5 && words >= 3) { rude = true; why.push('model: rude ' + Math.round(mo.rude * 100) + '%'); } }
    let tone = 'neutral'; let p = 0.5;
    if (rude) { tone = 'upset'; p = Math.max(0.9, rudeP); }
    else if (ACK.test(t.trim())) { tone = 'neutral'; p = 0.95; why.push('short reply'); }
    else if (mo) {
      // the merger: meaning classifier + rules (half weight) + a small tip from the learner; unsure means neutral
      const P = {}; TONES.forEach((k) => { P[k] = (mo.tone[k] || 0) + (cues[k] ? W_RULES : 0); });
      if (lt && lt.label && lt.p >= 0.6) { const k = lt.label === 'sad' ? 'upset' : lt.label; if (P[k] != null) P[k] += 0.1; }
      const z = TONES.reduce((a, k) => a + P[k], 0) || 1; TONES.forEach((k) => { P[k] /= z; });
      const top = TONES.slice().sort((a, b) => P[b] - P[a])[0];
      if (top !== 'neutral' && P[top] < MIN_P) { tone = 'neutral'; p = 1 - P[top]; why.push('unsure, so neutral'); }
      else { tone = top; p = P[top]; why.push(`meaning ${top} ${Math.round(mo.tone[top] * 100)}%` + (cues[top] ? ' + rule' : '')); }
    } else {
      // no models (not installed or still loading): rules only
      const hit = Object.keys(cues);
      if (hit.length === 1) { tone = hit[0]; p = 0.8; why.push('rule: ' + tone); }
      else if (hit.length > 1) { tone = hit.includes('upset') ? 'upset' : hit.sort((a, b) => cues[b] - cues[a])[0]; p = 0.7; why.push('rules: ' + tone); }
      else why.push('rules only');
    }
    return { tone, p: Math.round(p * 100) / 100, rude, rudeP: Math.round(rudeP * 100) / 100, why, normalized: norm !== String(text).trim() ? norm : '', models: !!mo };
  }

  async function read(text) {
    const raw = String(text || '').slice(0, 600); const key = raw.trim().toLowerCase(); if (!key) return { tone: 'neutral', p: 1, rude: false, rudeP: 0, why: ['empty'], models: false };
    const hit = cache.get(key); if (hit && (hit.models || !state.ready)) return hit;
    const norm = normalize(raw);
    let mo = null; if (await load().catch(() => false)) { try { mo = await models(norm); } catch (e) { state.error = String(e.message || e).slice(0, 200); } }
    const r = fuse(raw, norm, mo, learnedOf(norm));
    if (mo && mo.vec) { keepVec(raw, mo.vec); keepVec(norm, mo.vec); }
    cache.set(key, r); if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return r;
  }
  // synchronous: what we already know (from read/prime), else rules only
  function readSync(text) {
    const raw = String(text || '').slice(0, 600); const key = raw.trim().toLowerCase(); const hit = cache.get(key); if (hit) return hit;
    const norm = normalize(raw); return fuse(raw, norm, null, learnedOf(norm));
  }
  // read several messages ahead of time, but never wait longer than ms
  async function prime(texts, ms) {
    const all = []; (Array.isArray(texts) ? texts : [texts]).forEach((x) => { x = String(x || '').slice(0, 600); if (!x.trim()) return; all.push(x); const parts = x.split(/(?<=[.!?])\s+/).filter((y) => y.split(/\s+/).length >= 3); if (parts.length > 1) parts.forEach((y) => all.push(y)); });
    const list = [...new Set(all)].filter((x) => !cache.has(x.trim().toLowerCase())).slice(0, 60);
    if (!list.length) return true;
    const work = (async () => { for (const x of list) await read(x); return true; })();
    return Promise.race([work, new Promise((r) => setTimeout(() => r(false), ms || 2500))]).catch(() => false);
  }
  // the helper the HR brain and the worker AI already know how to use: predict(kind, text) -> { label, p }
  const helper = {
    predict(kind, text) {
      const r = readSync(text); if (!r.models) return null;
      if (kind === 'rude') return { label: r.rude ? 'rude' : 'ok', p: r.rude ? r.rudeP : 1 - r.rudeP, sure: true };
      if (kind === 'tone') return { label: r.tone, p: r.p, sure: true, why: r.why };
      return null;
    }
  };
  const vecSync = (t) => vecs.get(mkey(t)) || null;
  return { read, readSync, prime, load, helper, vecSync, mkey, embed: async (t) => { if (!(await load())) return null; return embed(normalize(t)); }, status: () => ({ ...state, loading: !!loading, disabled: !!o.disabled, models: Object.keys(MODELS).map((k) => ({ kind: k, repo: MODELS[k].repo, mb: Math.round(MODELS[k].size / 1e6) })), cached: cache.size }),
    setLearned(m) { learned = m && typeof m.predict === 'function' ? m : null; }, setDir(d) { if (d && !state.ready && !loading) dir = d; }, _fuse: fuse };
}

let current = null;
function shared(o) { if (!current) current = createSense(o); else if (o && o.dir) current.setDir(o.dir); return current; }
module.exports = { createSense, shared, normalize, cuesOf, MODELS, TONES, _test: { PIDGIN, CUE, ACK, RUDE } };
