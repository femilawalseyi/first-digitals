'use strict';
// Workers' AI, second reader: understands questions by MEANING when the word rules are not sure.
// Free and built in: the same small meaning model the chat reader already uses (team-sense.js).
// Each kind of question has a few example phrasings. A new question is compared with all of them; if it is clearly
// closest to one kind, the AI answers it as that kind. If nothing is clearly close, the word rules' answer stays.
// The example fingerprints are made once ahead of time (team-ai-meaning-vecs.json) so the first answer is fast.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const INTENTS = {
  plan: { ask: 'what do I need to do now', ex: ['what should I be doing right now', 'what is on my plate', 'give me my tasks', 'what is next for me', 'which piece should I start with', 'what is pending for me', 'do I have any work', 'what have I been assigned'] },
  due: { ask: 'when is it due', ex: ['when must I submit', 'how many hours are left on my piece', 'what time is the deadline', 'how much time remains', 'when should I deliver'] },
  inbox: { ask: 'what did the client say', ex: ['did any client message me', 'what does the customer want from me', 'is a client waiting for a reply', 'any complaints from clients', 'show me client feedback'] },
  brief: { ask: 'what is the brief missing', ex: ['the client has not sent the files', 'I am waiting for the footage', 'what do I still need from the client', 'the details from the client are incomplete'] },
  reply: { ask: 'help me reply to the client', ex: ['write a message to the client for me', 'what should I tell the client', 'draft an answer for the customer'] },
  score: { ask: 'how am I doing', ex: ['what is my performance like', 'how am I rated', 'my ranking on the team', 'how is my score worked out', 'am I doing well'] },
  company: { ask: 'what is the company about', ex: ['what does our agency do', 'tell me about this business', 'what field is the company in', 'what kind of company is this', 'what services do we provide to clients', 'what is our brand', 'what does the firm specialise in', 'introduce the company to me'] },
  policyAll: { ask: 'what are the policies', ex: ['what are the rules at work', 'summarise the employee policy', 'what are the company guidelines', 'what must I follow here', 'what are the conditions of working here', 'the rules of this job'] },
  clients: { ask: 'who are our clients', ex: ['which customers do we have', 'name the clients I serve', 'who are the customers on my projects', 'which brands are we working with'] },
  team: { ask: 'who are my teammates', ex: ['who are my coworkers', 'who else is in this company', 'who are the other workers', 'list the people on my team'] },
  skillsMine: { ask: 'what are my skills', ex: ['what position do I hold', 'what was I hired for', 'what is my role in the team', 'what is my job title'] },
  pay: { ask: 'how does the bonus work', ex: ['when is salary paid', 'how do I earn more money', 'how are raises decided', 'tell me about rewards', 'how much can I earn'] },
  leave: { ask: 'how does leave work', ex: ['can I go on holiday', 'I need some days off', 'I am not feeling well and need rest', 'how do I take time off work'] },
  exit: { ask: 'what happens if I miss a deadline', ex: ['what if I deliver late', 'can I lose my job', 'what gets someone fired', 'what are the consequences of not delivering'] },
  blockers: { ask: 'I am stuck and cannot work', ex: ['something is stopping me from working', 'my computer is not working', 'there is no electricity', 'I do not have what I need to do the job', 'I am having a problem with my work'] },
  final: { ask: 'this is unfair', ex: ['who makes the final decision', 'I do not agree with my score', 'who has the last word', 'I want to challenge a decision'] },
  time: { ask: 'how much time do I get for a design', ex: ['how is the time for each piece decided', 'how many hours does a video get', 'how is work measured fairly', 'what are work points'] },
  review: { ask: 'how does team review work before the client sees it', ex: ['who checks my work before it goes out', 'how do I submit my work', 'how does the client receive my work'] },
  oneVoice: { ask: 'how do I talk to clients', ex: ['can the client tell who did the work', 'how should I write to a customer', 'will the client know my name'] },
  meetings: { ask: 'how many meetings do we have', ex: ['are there weekly calls', 'how long are team calls', 'do we have standups'] },
  hr: { ask: 'what does HR do', ex: ['who supervises me', 'what is the role of human resources', 'who is my manager'] },
  start: { ask: 'when does the clock start', ex: ['when does my time begin counting', 'when do I officially start a piece'] },
  ai: { ask: 'what does the AI read', ex: ['are my messages being monitored', 'what do you look at', 'does the AI see my chats'] },
  me: { ask: 'what can you do', ex: ['how do you help me', 'what are you', 'what questions can I ask you'] },
  admin: { ask: 'how do I contact the admin', ex: ['how do I reach the owner', 'I want to speak with the boss', 'how can I message HR'] },
  // not about work here: if a question is closest to these, the meaning reader stays out of it
  none: { ask: '', ex: ['will it rain tomorrow', 'sing me a song', 'tell me a joke', 'what should I eat', 'order food for me', 'who is the president', 'which football team is the best', 'solve this maths problem',
    'send money to my friend', 'let us go out tonight', 'tell my colleague something for me', 'inform everyone that I am coming', 'what is the meaning of life', 'translate this word', 'book a ride for me', 'what is the latest news'] }
};

const VEC_FILE = path.join(__dirname, 'team-ai-meaning-vecs.json');
const keyOf = (t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 12);
const pack = (v) => { const m = Math.max(...v.map(Math.abs)) || 1; return m.toFixed(6) + ':' + Buffer.from(Int8Array.from(v, (x) => Math.round((x / m) * 127)).buffer).toString('base64'); };
const unpack = (b) => { const [m, d] = String(b).split(':'); const buf = Buffer.from(d, 'base64'); const a = new Int8Array(buf.buffer, buf.byteOffset, buf.length); const v = Array.from(a, (x) => (x / 127) * Number(m)); const z = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1; return v.map((x) => x / z); };

let table = null; // [{ intent, text, v }]
let building = null;
function examples() { const out = []; for (const [k, d] of Object.entries(INTENTS)) [d.ask, ...d.ex].forEach((text) => out.push({ intent: k, text })); return out; }
function stored() { try { return require('./team-ai-meaning-vecs.json'); } catch (_) { try { return JSON.parse(fs.readFileSync(VEC_FILE, 'utf8')); } catch (__) { return {}; } } } // require() so hosting (Vercel) always bundles the file

async function build(sense) {
  if (table) return true;
  if (building) return building;
  building = (async () => {
    if (!(await sense.load())) return false;
    const st = stored(); const out = [];
    for (const e of examples()) { const k = keyOf(e.text); out.push({ ...e, v: st[k] ? unpack(st[k]) : await sense.embed(e.text) }); }
    table = out; return true;
  })().catch(() => false).finally(() => { building = null; });
  return building;
}

const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const MIN_SCORE = 0.70; // must be at least this close to an example
const MIN_GAP = 0.025;   // and clearly closer to one kind than to any other

let TRmod = null; const TR = () => { if (TRmod === null) { try { TRmod = require('./team-train.js'); } catch (_) { TRmod = false; } } return TRmod || null; };
function rank(v, base, extra) {
  const best = {};
  const more = extra || (TR() ? TR().extraExamples() : []);
  for (const e of (base || table).concat(more)) { const c = cos(v, e.v); if (!best[e.intent] || c > best[e.intent].c) best[e.intent] = { c, text: e.text }; }
  return Object.entries(best).map(([intent, b]) => ({ intent, score: b.c, near: b.text })).sort((a, b) => b.score - a.score);
}

// -> { intent, ask, score, gap, near } or null; never waits longer than ms
async function match(q, sense, ms) {
  const work = (async () => {
    if (!(await build(sense))) return null;
    const v = await sense.embed(String(q || '').slice(0, 300)); if (!v) return null;
    const r = rank(v); const top = r[0]; const gap = top.score - (r[1] ? r[1].score : 0);
    if (top.intent === 'none' || top.score < MIN_SCORE || gap < MIN_GAP) return null;
    return { intent: top.intent, ask: INTENTS[top.intent].ask, score: Math.round(top.score * 1000) / 1000, gap: Math.round(gap * 1000) / 1000, near: top.near };
  })();
  return Promise.race([work, new Promise((r) => setTimeout(() => r(null), ms || 2500))]).catch(() => null);
}

// built-in examples with their stored fingerprints (no model needed), and a ranking with extra (training pack) examples
let stTable = null;
function storedTable() { if (!stTable) { const st = stored(); stTable = examples().map((e) => ({ ...e, v: st[keyOf(e.text)] ? unpack(st[keyOf(e.text)]) : null })).filter((e) => e.v); } return stTable; }
function rankWith(v, extra) { const r = rank(v, storedTable(), extra || []); const top = r[0]; const gap = top ? top.score - (r[1] ? r[1].score : 0) : 0; if (!top || top.intent === 'none' || top.score < MIN_SCORE || gap < MIN_GAP) return null; return { intent: top.intent, score: top.score, gap }; }

// node -e "require('./team-ai-meaning.js').writeVectors()"  (run after changing the examples)
async function writeVectors(sense) {
  sense = sense || require('./team-sense.js').shared();
  if (!(await sense.load())) throw new Error('meaning model not available');
  const out = {}; for (const e of examples()) out[keyOf(e.text)] = pack(await sense.embed(e.text));
  fs.writeFileSync(VEC_FILE, JSON.stringify(out)); return Object.keys(out).length;
}

// the full answer: word rules first; only when they are unsure, the meaning reader picks the kind of question
async function answer(A, q, ctx, now, sense, ms) {
  const a = A.answerWorker(q, ctx, now);
  if (!a.unsure || !sense) return a;
  const m = await match(q, sense, ms);
  if (m) { const b = A.answerWorker(m.ask, ctx, now); if (!b.unsure) { const yes = /^\s*(do|did|can) you (understand|know|get)\b/i.test(q) && !/^Yes\./.test(b.text) ? 'Yes. ' : ''; return { ...b, text: yes + b.text, meaning: m }; } }
  return a;
}

module.exports = { INTENTS, match, answer, build, rank: (v) => (table ? rank(v) : []), rankWith, storedTable, pack, unpack, keyOf, writeVectors, MIN_SCORE, MIN_GAP, _reset: () => { table = null; } };
