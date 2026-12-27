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
  none: { ask: '', ex: ['will it rain tomorrow', 'sing me a song', 'order food for me', 'who is the president', 'which football team is the best', 'solve this maths problem',
    'send money to my friend', 'let us go out tonight', 'tell my colleague something for me', 'inform everyone that I am coming', 'what is the meaning of life', 'translate this word', 'book a ride for me', 'what is the latest news'] }
};

// everyday talk (team-ai-talk.js): greetings, feelings, "brb", jokes... learned the same way, as talk_<kind>
Object.assign(INTENTS, require('./team-ai-talk.js').meaningIntents());

const VEC_FILE = path.join(__dirname, 'team-ai-meaning-vecs.json');
const keyOf = (t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 12);
const pack = (v) => { const m = Math.max(...v.map(Math.abs)) || 1; return m.toFixed(6) + ':' + Buffer.from(Int8Array.from(v, (x) => Math.round((x / m) * 127)).buffer).toString('base64'); };
const unpack = (b) => { const [m, d] = String(b).split(':'); const buf = Buffer.from(d, 'base64'); const a = new Int8Array(buf.buffer, buf.byteOffset, buf.length); const v = Array.from(a, (x) => (x / 127) * Number(m)); const z = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1; return v.map((x) => x / z); };

let table = null; // [{ intent, text, v }]
let building = null;
function examples() { const out = []; const seen = new Set(); for (const [k, d] of Object.entries(INTENTS)) [d.ask, ...d.ex].forEach((text) => { if (!text || seen.has(text)) return; seen.add(text); out.push({ intent: k, text }); }); return out; }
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
    const bestWork = r.find((x) => x.intent !== 'none' && !INTENTS[x.intent].talk);
    const noneS = (r.find((x) => x.intent === 'none') || { score: 0 }).score;
    const talkLead = top.intent !== 'none' && INTENTS[top.intent].talk && top.score >= 0.78 && top.score - Math.max(bestWork ? bestWork.score : 0, noneS) >= 0.03;
    if (top.intent === 'none' || top.score < MIN_SCORE || (gap < MIN_GAP && !talkLead)) return null;
    return { intent: top.intent, ask: INTENTS[top.intent].ask, talk: INTENTS[top.intent].talk || '', score: Math.round(top.score * 1000) / 1000, gap: Math.round(gap * 1000) / 1000, near: top.near, work: bestWork ? Math.round(bestWork.score * 1000) / 1000 : 0 };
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

// the full answer:
//  1. follow-ups that need the last turns ("yes", "explain that again", "no, I mean the flyer")
//  2. clear everyday talk ("good morning", "I'm so tired", "brb", "lol")
//  3. a friendly opener in front of a real question ("good morning, what should I do today")
//  4. the work answers (word rules); the meaning reader helps when they are unsure, and catches everyday talk they missed
// ctx.hist = the last turns of this chat, oldest first: [{ from: 'me'|'ai', text, offer, asked }]
// Task 43: the same everyday reply twice in a row is said another way
// Task 44: ctx.mem = this worker's long chat memory (team-ai-memory.js): a nickname, facts they told, recent replies
async function answer(A, q, ctx, now, sense, ms) {
  if (ctx && !ctx._clause && !ctx._fixed && !ctx._longReady) {
    const m = ctx.mem ? require('./team-ai-memory.js').norm(ctx.mem) : null; const t = now || Date.now();
    ctx = { ...ctx, _longReady: true, _realName: ctx.name, ...(m && m.nick ? { name: m.nick } : {}), ...(m && m.workAt && t - m.workAt < 45 * 60000 && t >= m.workAt ? { _quietWork: true } : {}) };
  }
  // Task 46: observe first (grief, sickness, hold-ups in pidgin, sarcasm, worry, "I've asked three times", nobody replying,
  // "how do I tell the client..."), then the normal answer, then small fixes (both questions answered, a human first line)
  const top = ctx && !ctx._clause && !ctx._fixed && !ctx._noObserve; let O = null; let fx = q;
  // Task 50: a clear question about First Digitals is answered before everyday talk ("how is the business doing?")
  if (top) { let k = null; try { const F = require('./fd-facts.js'); k = F.answer(q, ctx); if (!k) { const q2 = require('./text-fix.js').fix(q, { keep: [] }); if (q2 && q2 !== q) k = F.answer(q2, ctx); } } catch (_) { k = null; } if (k) return { text: k.text, fd: k.fd, asked: q }; }
  if (top) {
    try { O = require('./team-ai-observe.js'); } catch (_) { O = null; }
    if (O) {
      try { const keep = [ctx.name, ctx._realName, ...(ctx.team || []).map((p) => p && p.name), ...(ctx.clients || []).map((c) => c && c.name), ...(ctx.tasks || []).map((t) => t && t.client), ...(ctx.tasks || []).map((t) => t && t.title)].filter(Boolean).join(' ').split(/\s+/).filter(Boolean); fx = require('./text-fix.js').fix(q, { keep }) || q; } catch (_) { fx = q; }
      const b0 = O.before(q, ctx, now || Date.now(), (ctx && ctx.hist) || [], fx);
      // Task 49: everyday gist that keeps its thread (details, "what would you do?", "lol", "where were we?"), after
      // observe (grief, hold-ups, sarcasm, writing...) and never over a know-how answer
      let g = null; try { g = require('./team-ai-gist.js').gist(q, fx, ctx, now || Date.now(), (ctx && ctx.hist) || [], b0); } catch (_) { g = null; }
      // a weak gist reply (a bare reaction, or no topic word of its own) gives way when the meaning reader clearly hears
      // everyday talk ("lmaooo", "back again", "make me smile", "I will talk to you later")
      if (g && g.weak && sense) {
        let mm = null; try { mm = await match(fx, sense, 1500); } catch (_) { mm = null; }
        const EVERY = /^(greet|howareyou|fine|back|away|bye|ok|yes|no|maybe|joke|laugh|praise|thanks|sorry|busy|done|newhere|confused|repeat|who|app|tired|stressed|sad|happy|chat)$/;
        // inside a running story only a clear greeting, goodbye, "brb" or joke request breaks it ("it came out really nice" stays on the food)
        const STORYBREAK = /^(greet|howareyou|back|away|bye|laugh|who|app|repeat|confused|sad|stressed|tired|chat|busy|newhere|joke)$/;
        if (mm && mm.talk && EVERY.test(mm.talk) && mm.score >= 0.74 && (!g.story || (STORYBREAK.test(mm.talk) && mm.score >= 0.8 && !(mm.talk === 'joke' && /^(movies|music)$/.test(g.topic || ''))))) g = null;
      }
      if (g) { delete g.weak; delete g.story; return g; }
      const b = b0;
      if (b) { // keep what the chat memory would have saved ("my uncle's burial is on Saturday" is remembered as well)
        try { const e = require('./team-ai-topics.js').early(fx, ctx, now || Date.now(), (ctx && ctx.hist) || []); if (e && e.remember) { b.remember = e.remember; if (e.remember.event && e.remember.label && e.remember.val) b.text += `\n\nI'll remember that ${e.remember.label} is on ${e.remember.val}.`; } } catch (_) {}
        return b;
      }
    }
  }
  const r = await answerCore(A, O ? String(q).replace(/\bsick and tired of\b/gi, 'fed up with').replace(/\b(?:sick|tired) of\b/gi, 'fed up with') : q, ctx, now, sense, ms);
  const v = (ctx && (ctx._clause || ctx._fixed)) ? r : require('./team-ai-talk.js').vary(r, ctx, (ctx && ctx.hist) || [], q, now);
  return O ? O.after(q, v, ctx, now || Date.now(), (ctx && ctx.hist) || [], fx) : v;
}
async function answerCore(A, q, ctx, now, sense, ms) {
  const Talk = require('./team-ai-talk.js'); const hist = (ctx && ctx.hist) || [];
  if (ctx && !ctx._fixed && !ctx._clause) { // Task 43: real-world typing first ("good mroning", "wat can u do", "thnaks"), names kept as typed
    const keep = [ctx.name, ctx._realName, ...(ctx.team || []).map((p) => p && p.name), ...(ctx.clients || []).map((c) => c && c.name), ...(ctx.tasks || []).map((t) => t && t.client), ...(ctx.tasks || []).map((t) => t && t.title), ...(ctx.clients || []).map((c) => c && c.brand && c.brand.name)].filter(Boolean).join(' ').split(/\s+/).filter(Boolean);
    let fx = q; try { fx = require('./text-fix.js').fix(q, { keep }); } catch (_) {}
    if (fx && fx !== q) { if (sense && sense.prime) await sense.prime([fx], ms || 1500).catch(() => {}); return answer(A, fx, { ...ctx, _fixed: true, _raw: q }, now, sense, ms); }
  }
  // Task 50: clear questions about First Digitals itself (prices, how clients start, websites, the coaches offer, contact,
  // approvals, the portal) and what the monthly business study learnt (edge, what clients want, the team, why people leave)
  if (!(ctx && ctx._clause)) { let k = null; try { k = require('./fd-facts.js').answer(q, ctx); } catch (_) { k = null; } if (k) return { text: k.text, fd: k.fd, asked: q }; }
  const workAnswer = async (x) => {
    const a = A.answerWorker(x, ctx, now); if (!a.unsure || !sense) return { ...a, asked: x };
    const m = await match(x, sense, ms);
    if (m && !m.talk) { const b = A.answerWorker(m.ask, ctx, now); if (!b.unsure) { const yes = /^\s*(do|did|can) you (understand|know|get)\b/i.test(x) && !/^Yes\./.test(b.text) ? 'Yes. ' : ''; return { ...b, text: yes + b.text, meaning: m, asked: m.ask }; } }
    return { ...a, asked: x };
  };
  const syncAnswer = (x) => ({ ...A.answerWorker(x, ctx, now), asked: x });
  const Tp = require('./team-ai-topics.js');
  // Task 44: facts the worker tells or asks about, "forget ...", "what have we talked about today?", and
  // "really?" / "why?" / "what about you?" right after an everyday topic
  if (!(ctx && ctx._clause)) { const e = Tp.early(q, ctx, now, hist); if (e) return e; }
  const f = Talk.followUp(q, ctx, now, hist, syncAnswer); if (f) return f;
  // Task 44: "how do I submit the video?" / "how do I send it for review?": how sending for review works
  if (/\bhow (do|can|should|will|would) i (submit|send|hand in|turn in|upload|deliver|share|pass)\b/i.test(q) && /\b(review|video|it|edit|work|piece|cut|flyer|design|reel|logo|draft|file)\b/i.test(q) && !/\b(client|customer|hr|admin|boss|message|email|whatsapp|leave)\b/i.test(q)) {
    const tsk = ((ctx && ctx.tasks) || []).find((x) => !x.submitted && new RegExp('\\b' + String(x.title || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(q)) || ((ctx && ctx.tasks) || []).filter((x) => !x.submitted && x.briefReady !== false)[0];
    return { text: `To send ${tsk ? tsk.title : 'a piece'} for review: open ${tsk ? 'it' : 'the piece'} in Work, check it against the brief one last time, then tap “Send for review”. A teammate checks it before the client sees it, and their notes show up in Reviews.`, asked: q };
  }
  if (/^\s*(tell|say|give|drop)( me| us)? (another|one more)( one| joke)?( please| abeg)?[\s!.?]*$/i.test(q)) { const r = Talk.reply('joke', 'tell me a joke', ctx, now + hist.length * 60000, hist); if (r) return r; }
  // "I'm busy right now" / "going for lunch" / "I'm back": turn the auto-reply for private chats on or off
  const st = Talk.statusOf(q, now) || (() => { const o = require('./team-clause.js').strip(q); return o.kind ? Talk.statusOf(o.rest, now) : null; })();
  if (st) {
    const r = Talk.statusReply(st, q, ctx, now); const a0 = A.answerWorker(q, ctx, now); const keep = (a0.actions || []);
    const nq = Talk.norm(q);
    if (st.kind !== 'clear' && Talk.WORK.test(nq) && Talk.ASK.test(nq)) { // "I'm busy, but when is my video due?"
      const rest = q.replace(/^[^,.!?;]*[,.!?;]+\s*(but\s+)?/i, '').trim(); const b = await workAnswer(rest && rest !== q ? rest : q);
      if (!b.unsure) return { ...b, text: `Auto-reply is on until ${Talk.timeLabel(st.until, now)}, so anyone who messages you directly knows you'll reply later.\n\n` + b.text, talk: 'status', actions: [...(b.actions || []), ...r.actions] };
    }
    return { ...r, actions: [...keep, ...r.actions] };
  }
  // Task 44: an everyday topic ("Lagos traffic will kill me", "did you watch the match?"), unless it holds up work
  { const tp = Tp.topic(q, ctx, now, hist);
    if (tp) { const a0 = A.answerWorker(q, ctx, now);
      if (!((a0.actions || []).length || a0.relay || a0.due || a0.brand)) {
        const mk = Talk.detect(q);
        // a feeling with the topic in it ("I barely slept, the generator noise kept me up"): the feeling, said with the topic
        if (['tired', 'stressed', 'sad', 'happy'].includes(mk)) { const r = Talk.reply(mk, q, ctx, now, hist); if (r) return { ...r, text: Tp.lead(tp, q) + r.text, topic: tp.topic }; }
        else if (!mk || ['newhere', 'done', 'away'].includes(mk)) return tp;
      } } }
  // "Sorry to bother you, is the reel due today?" / "...since morning and I want to know what my next task is": answer the real ask
  if (!(ctx && ctx._clause)) {
    const Cl = require('./team-clause.js'); const sub = { ...ctx, _clause: true }; const nr = (x) => Talk.norm(x);
    const op = Cl.strip(q);
    const strong = Talk.WORK.test(nr(op.rest)) || Cl.isErrandStart(op.rest) || Cl.tail(op.rest);
    if (op.kind && op.rest.split(/\s+/).length >= 3 && (strong || Talk.ASK.test(nr(op.rest)))) {
      const b = await answer(A, op.rest, sub, now, sense, ms);
      if (!b.unsure && (strong || !b.talk)) { const pre = ['greet', 'sorry', 'thanks'].includes(op.kind) && !b.talk ? Talk.prefix(op.kind, ctx, now) : ''; return { ...b, text: pre + b.text }; }
    }
    const tl = Cl.tail(op.rest);
    if (tl && tl.rest.split(/\s+/).length >= 2) {
      const b = await answer(A, tl.rest, sub, now, sense, ms);
      if (!b.unsure && !(b.talk && !Cl.isErrandStart(tl.rest) && !Talk.WORK.test(nr(tl.rest)))) {
        const h = A.answerWorker(tl.head, ctx, now); const extra = (h.actions || []).filter((y) => y && y.type === 'blocker' && !(b.actions || []).some((z) => z.type === 'blocker'));
        return extra.length ? { ...b, actions: [...(b.actions || []), ...extra], text: h.text + '\n\n' + b.text } : b;
      }
    }
  }
  const a = A.answerWorker(q, ctx, now);
  const acts = (a.actions || []).length > 0;
  if (a.relay || a.due || a.brand) return { ...a, asked: q }; // an errand, a named piece's due time or a brand fact: never swap it for chit-chat // a hold-up or a concern was found: keep it, just say it warmly
  const k = Talk.detect(q);
  if (k) { if (acts) return { ...a, text: Talk.prefix(k, ctx, now) + a.text, talk: k, asked: q }; const r = Talk.reply(k, q, ctx, now, hist); if (r) return r; }
  const ld = Talk.lead(q);
  if (ld) { const b = await workAnswer(ld.rest); if (!b.unsure) return { ...b, text: Talk.prefix(ld.kind, ctx, now) + b.text, talk: ld.kind }; }
  if (sense && !acts) {
    const m = await match(q, sense, ms);
    if (m && m.talk) {
      const workQ = Talk.WORK.test(Talk.norm(q)) && Talk.ASK.test(Talk.norm(q));
      if (!workQ && (a.unsure || (m.score >= 0.8 && m.score - m.work >= 0.04))) {
        const canon = { yes: 'yes', no: 'no', repeat: 'explain that again' }[m.talk];
        if (canon && hist.length) { const f = Talk.followUp(canon, ctx, now, hist, syncAnswer); if (f) return { ...f, meaning: m }; }
        const r = Talk.reply(m.talk, q, ctx, now, hist); if (r) return { ...r, meaning: m };
      }
    }
    if (!a.unsure) return { ...a, asked: q };
    if (m && !m.talk) { const b = A.answerWorker(m.ask, ctx, now); if (!b.unsure) { const yes = /^\s*(do|did|can) you (understand|know|get)\b/i.test(q) && !/^Yes\./.test(b.text) ? 'Yes. ' : ''; return { ...b, text: yes + b.text, meaning: m, asked: m.ask }; } }
  }
  // Task 44: an everyday statement it has no topic for: a friendly reply instead of "I didn't quite get that"
  if (a.unsure && !acts && !(ctx && ctx._clause)) { const g = Tp.generic(q, ctx, now, hist); if (g) return g; }
  return { ...a, asked: q };
}

module.exports = { INTENTS, match, answer, build, rank: (v) => (table ? rank(v) : []), rankWith, storedTable, pack, unpack, keyOf, writeVectors, MIN_SCORE, MIN_GAP, _reset: () => { table = null; } };
