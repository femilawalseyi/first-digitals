'use strict';
// Task 56: WhatsApp-style voice and video calls from any chat.
// Admin, clients and workers can call each other (one to one, a client calling "First Digitals",
// or the whole team chat as a group call of up to 6 people). The browsers talk straight to each other
// (WebRTC); this file only rings people, passes the connection notes between browsers, keeps the
// captions, writes the call note into the chat, stores the recording link and makes the AI summary.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const R = require('./team-hr-ai.js');

const RING_MS = 45000;      // ring for 45 seconds, then it is a missed call
const STALE_MS = 30000;     // a browser that has not checked in for 30 seconds has gone
const MAX_LIVE = 6;         // people in one call at the same time (every browser sends to every other one)
const CAP = { calls: 80, signals: 400, lines: 1500 };

function normCalls(x) {
  const o = x && typeof x === 'object' ? x : {};
  return { calls: Array.isArray(o.calls) ? o.calls : [] };
}

module.exports = function (app, d) {
  const { readStore, mutateStore, wrap, newId, isAdmin } = d;
  const PA = () => d.portal() || {};                 // client spaces (P, pushClient, pushAdmin, iceServers, currentClient)
  const TI = () => app.locals.teamInternals || {};   // the team app (T, addThread, pushWorkers, canSeeClient, isHr)
  const nowIso = () => new Date().toISOString();
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  const CC = (s) => { s.chatCalls = normCalls(s.chatCalls); return s.chatCalls; };
  const trim = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pidRaw = (pid) => pid === 'admin' ? 'admin' : String(pid).slice(2);
  const team = (s) => (TI().T ? TI().T(s) : (s.team || { workers: [], threads: [] }));
  const portalOf = (s) => (PA().P ? PA().P(s) : (s.portal || { clients: [], messages: [] }));
  const APP_URL = { admin: '/admin', worker: '/team/', hr: '/team/', client: '/my-project/' };
  const roleOfPid = (pid) => pid === 'admin' ? 'admin' : pid.startsWith('c_') ? 'client' : 'worker';

  // ---------- who is asking ----------
  // each app says who it is (?as=admin|worker|client), so a phone logged in as two people still rings the right one
  async function who(req) {
    const as = String((req.query && req.query.as) || (req.body && req.body.as) || '');
    if ((!as || as === 'admin') && isAdmin(req)) return { pid: 'admin', role: 'admin', id: 'admin', name: 'Admin', avatar: '' };
    if (!as || as === 'worker') {
      const cw = app.locals.fdCurrentWorker;
      if (cw) { const { w } = await cw(req); if (w && w.status === 'active') return { pid: 'w_' + w.id, role: TI().isHr && TI().isHr(w) ? 'hr' : 'worker', id: w.id, name: w.name, avatar: w.avatar || '', w }; }
    }
    if (!as || as === 'client') {
      const cc = PA().currentClient;
      if (cc) { const { c } = await cc(req); if (c) return { pid: 'c_' + c.id, role: 'client', id: c.id, name: c.name, avatar: c.avatar || '' }; }
    }
    return null;
  }
  function needMe(handler) {
    return wrap(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const me = await who(req);
      if (!me) return res.status(401).json({ error: 'Please log in again.' });
      req.me = me; return handler(req, res);
    });
  }

  // ---------- names: the admin is "First Digitals" to clients and "Admin" to the team ----------
  function nameFor(pid, rawName, viewer, c) {
    if (pid === 'admin') return viewer && viewer.role === 'client' ? 'First Digitals' : (c && c.thread && c.thread.type === 'client' && viewer && viewer.pid !== 'admin' ? 'First Digitals' : 'Admin');
    return rawName || 'Someone';
  }
  function personOf(s, pid) {
    if (pid === 'admin') return { pid, name: 'Admin', avatar: '', role: 'admin' };
    if (pid.startsWith('w_')) { const w = team(s).workers.find((x) => x.id === pid.slice(2)); return w ? { pid, name: w.name, avatar: w.avatar || '', role: TI().isHr && TI().isHr(w) ? 'hr' : 'worker', active: w.status === 'active' } : null; }
    if (pid.startsWith('c_')) { const c = portalOf(s).clients.find((x) => x.id === pid.slice(2)); return c ? { pid, name: c.name, avatar: c.avatar || '', role: 'client', active: !c.disabled } : null; }
    return null;
  }
  const alive = (p, now) => p && !p.left && now - (p.seen || 0) < STALE_MS;
  const aliveList = (c, now) => Object.keys(c.peers || {}).filter((k) => alive(c.peers[k], now));

  // ---------- which chat a call belongs to, and who it rings ----------
  function resolveThread(s, me, t) {
    t = t && typeof t === 'object' ? t : {};
    const tm = team(s); const portal = portalOf(s);
    const activeWorkers = tm.workers.filter((w) => w.status === 'active');
    if (t.type === 'client') {
      if (me.role === 'client') {
        // a client calls the studio: it rings you and the team members on their project; the first to answer takes it
        const canSee = TI().canSeeClient;
        const ws = activeWorkers.filter((w) => { try { return canSee ? canSee(tm, portal, w, me.id) : false; } catch (_) { return false; } }).map((w) => 'w_' + w.id);
        return { thread: { type: 'client', clientId: me.id }, mode: 'line', invite: ['admin', ...ws] };
      }
      const cid = String(t.clientId || ''); const c = portal.clients.find((x) => x.id === cid && !x.disabled);
      if (!c) return { err: 'That client was not found.' };
      if (me.role !== 'admin') {
        const canSee = TI().canSeeClient; let ok = false;
        try { ok = !!(canSee && canSee(tm, portal, me.w, cid)); } catch (_) { ok = false; }
        if (!ok) return { err: 'You can only call clients on your projects.' };
      }
      return { thread: { type: 'client', clientId: cid }, mode: 'direct', invite: ['c_' + cid] };
    }
    if (me.role === 'client') return { err: 'Clients can call First Digitals from their chat.' };
    if (t.type === 'dm') {
      const other = String(t.with || '');
      const otherPid = other === 'admin' ? 'admin' : 'w_' + other;
      if (otherPid === me.pid) return { err: 'You cannot call yourself.' };
      if (otherPid !== 'admin' && !activeWorkers.some((w) => w.id === other)) return { err: 'That person is not on the team right now.' };
      const dmKey = 'dm:' + [pidRaw(me.pid), pidRaw(otherPid)].sort().join(':');
      return { thread: { type: 'dm', dmKey }, mode: 'direct', invite: [otherPid] };
    }
    if (t.type === 'team') {
      const invite = ['admin', ...activeWorkers.map((w) => 'w_' + w.id)].filter((p) => p !== me.pid);
      if (!invite.length) return { err: 'There is nobody else on the team yet.' };
      return { thread: { type: 'team' }, mode: 'group', invite };
    }
    return { err: 'Open a chat first, then press call.' };
  }

  // ---------- the call as one person sees it ----------
  function titleFor(c, me, s) {
    if (c.mode === 'group') return 'Team call';
    const others = [c.from, ...c.invited].filter((p) => p !== me.pid);
    if (c.mode === 'line') {
      if (me.pid === c.from) { const ans = Object.keys(c.peers).find((p) => p !== c.from); return ans ? nameFor(ans, c.peers[ans].name, me, c) : 'First Digitals'; }
      return c.fromName;
    }
    const o = others[0]; const p = c.peers[o] || (s && personOf(s, o)) || {};
    return nameFor(o, p.name || (o === c.from ? c.fromName : ''), me, c);
  }
  function view(c, me, s) {
    const now = Date.now();
    const peers = Object.keys(c.peers || {}).map((pid) => { const p = c.peers[pid]; return { id: pid, name: nameFor(pid, p.name, me, c), avatar: p.avatar || '', role: p.role || roleOfPid(pid), alive: alive(p, now), left: !!p.left, gen: p.gen || 0, cam: !!p.cam, mic: p.mic !== false }; });
    const fromP = personOf(s, c.from) || {};
    return {
      id: c.id, kind: c.kind, mode: c.mode, status: c.status, thread: { type: c.thread.type, clientId: c.thread.clientId || '' },
      title: titleFor(c, me, s), from: c.from, fromName: nameFor(c.from, c.fromName, me, c), fromAvatar: c.from === 'admin' ? '' : fromP.avatar || '',
      startedAt: c.startedAt, answeredAt: c.answeredAt, endedAt: c.endedAt, endReason: c.endReason, me: me.pid, peers,
      recorder: c.rec ? c.rec.by : '', recorded: true, seq: c.seq || 0,
      sec: c.answeredAt ? Math.max(0, Math.round(((c.endedAt ? Date.parse(c.endedAt) : now) - Date.parse(c.answeredAt)) / 1000)) : 0,
      summary: c.status === 'ended' ? c.summary || null : null, viewUrl: c.answeredAt ? '/calls/' + c.id : ''
    };
  }

  // ---------- ending a call: the note in the chat, the summary, the "missed call" buzz ----------
  const durText = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), x = sec % 60; return m ? `${m} min${x ? ' ' + x + ' s' : ''}` : `${x} s`; };
  function noteText(c, s) {
    const icon = c.kind === 'video' ? '📹' : '📞'; const word = c.kind === 'video' ? 'video call' : 'voice call';
    const caller = c.from === 'admin' ? (c.thread.type === 'client' ? 'First Digitals' : 'Admin') : first(c.fromName);
    if (!c.answeredAt) {
      if (c.mode === 'group') return `${icon} ${caller} started a team ${word}. Nobody joined.`;
      return `${icon} Missed ${word} from ${caller}`;
    }
    const sec = (Date.parse(c.endedAt) - Date.parse(c.answeredAt)) / 1000;
    const names = [...new Set(Object.keys(c.peers).map((p) => p === 'admin' ? (c.thread.type === 'client' ? 'First Digitals' : 'Admin') : first(c.peers[p].name)))];
    let t = `${icon} ${word.charAt(0).toUpperCase() + word.slice(1)} · ${durText(sec)}${c.mode === 'group' || c.thread.type === 'client' ? ' · ' + names.join(', ') : ''}`;
    const sm = c.summary;
    if (sm && sm.actions && sm.actions.length) t += `. To do: ${sm.actions.slice(0, 2).join(' · ')}`;
    else if (sm && sm.decisions && sm.decisions.length) t += `. Agreed: ${sm.decisions.slice(0, 2).join(' · ')}`;
    t += '. Recorded: open it for the recording and the summary.';
    void s; return t;
  }
  function postNote(s, c) {
    if (c.noted) return; c.noted = true;
    const text = noteText(c, s); const link = c.answeredAt ? '/calls/' + c.id : '';
    try {
      if (c.thread.type === 'client') {
        const portal = portalOf(s);
        portal.messages.push({ id: newId(), clientId: c.thread.clientId, from: 'system', kind: c.answeredAt ? 'recording' : 'call', text: c.answeredAt ? text : text, link: link || undefined, chatCallId: c.id, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: c.from !== 'admin' && !c.answeredAt ? false : true });
      } else if (TI().addThread) {
        TI().addThread(team(s), c.thread.type === 'team' ? 'team' : c.thread.dmKey, 'system', text, { kind: 'call', chatCallId: c.id, link: link || undefined, auto: true });
      }
    } catch (e) { console.error('call note failed', e && e.message); }
  }
  // the AI summary (in a client's chat the admin is "First Digitals", as everywhere else the client looks)
  function summarize(c) {
    try {
      const lines = (c.lines || []).map((l) => ({ ...l, name: l.who === 'admin' && c.thread.type === 'client' ? 'FD' : l.name }));
      const sm = R.meetingSummary(lines);
      const fd = (x) => String(x).replace(/^FD:/, 'First Digitals:');
      const tidy = (a, cut) => (Array.isArray(a) ? a.map((x) => fd(cut ? String(x).replace(/\s*[.!?]+\s*$/, '') : x)) : a);
      if (sm) { sm.actions = tidy(sm.actions, 1); sm.decisions = tidy(sm.decisions, 1); sm.questions = tidy(sm.questions); if (Array.isArray(sm.talk)) sm.talk.forEach((t) => { if (t.name === 'FD') t.name = 'First Digitals'; }); }
      return sm || null;
    } catch (_) { return null; }
  }
  function endCall(s, c, reason, out) {
    if (c.status === 'ended') return false;
    c.status = 'ended'; c.endedAt = nowIso(); c.endReason = reason; c.signals = [];
    if (c.answeredAt && (c.lines || []).length) c.summary = summarize(c);
    postNote(s, c);
    if (!c.answeredAt && out) out.push({ kind: 'missed', call: c });
    return true;
  }
  // close calls that rang out, whose people have all gone, or (one to one) where one side vanished
  function sweep(s, now, out) {
    let n = 0;
    CC(s).calls.forEach((c) => {
      if (c.status === 'ended') return;
      const al = aliveList(c, now);
      if (c.status === 'ringing') {
        if (now - Date.parse(c.startedAt) > RING_MS) { endCall(s, c, 'missed', out); n++; }
        else if (!al.includes(c.from)) { endCall(s, c, 'cancelled', out); n++; }
        return;
      }
      if (!al.length) { endCall(s, c, 'done', out); n++; return; }
      if (c.mode !== 'group' && al.length < 2 && now - Date.parse(c.answeredAt || c.startedAt) > 8000) { endCall(s, c, 'done', out); n++; }
    });
    trim(CC(s).calls, CAP.calls);
    // keep the saved data small: only the latest 30 calls keep every caption line (the summary always stays)
    const all = CC(s).calls; all.slice(0, Math.max(0, all.length - 30)).forEach((c) => { if (c.status === 'ended' && c.lines && c.lines.length) { c.linesDropped = c.lines.length; c.lines = []; } });
    return n;
  }
  function needsSweep(s, now) {
    return CC(s).calls.some((c) => {
      if (c.status === 'ended') return false;
      const al = aliveList(c, now);
      if (c.status === 'ringing') return now - Date.parse(c.startedAt) > RING_MS || !al.includes(c.from);
      return !al.length || (c.mode !== 'group' && al.length < 2 && now - Date.parse(c.answeredAt || c.startedAt) > 8000);
    });
  }

  // ---------- buzzing phones ----------
  async function pushTo(pids, payload) {
    const api = PA(); const ti = TI();
    const ws = pids.filter((p) => p.startsWith('w_')).map((p) => p.slice(2));
    const jobs = [];
    if (pids.includes('admin') && api.pushAdmin) jobs.push(api.pushAdmin({ ...payload, url: APP_URL.admin + payload.q }, null, { always: true }));
    if (ws.length && ti.pushWorkers) jobs.push(ti.pushWorkers(ws, { ...payload, url: APP_URL.worker + payload.q }));
    const cs = pids.filter((p) => p.startsWith('c_'));
    if (cs.length && api.pushClient) {
      const s = await readStore();
      cs.forEach((p) => { const c = portalOf(s).clients.find((x) => x.id === p.slice(2)); if (c) jobs.push(api.pushClient(c, { ...payload, url: APP_URL.client + payload.q }, { always: true })); });
    }
    const sent = await Promise.all(jobs.map((j) => Promise.resolve(j).catch(() => 0)));
    return sent.reduce((t, n) => t + (Number(n) || 0), 0);
  }
  // On Vercel the server is frozen the moment it answers, so a push that is still on its way never leaves.
  // Always finish sending before answering (capped, so a slow push service cannot hold the call up).
  const keepAlive = (p) => { try { const c = globalThis[Symbol.for('@vercel/request-context')]; const ctx = c && c.get && c.get(); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve(p).catch(() => 0)); } catch (_) {} return p; };
  // keep ringing: a push every 5 s to everyone who has not answered or declined yet, until the ring time is up.
  // Older app versions show each one as a new ring; newer ones ring by themselves and use these as a safety net.
  // ring again if the last ring was 5 s or more ago. The time is claimed inside the store write, so the
  // background loop and the caller's own call screen (which checks in every second) never double up.
  async function reRing(id) {
    let c2 = null;
    await mutateStore((st) => {
      const c = findCall(st, id); const now = Date.now(); if (!c || c.status === 'ended') return;
      const age = now - Date.parse(c.startedAt);
      if (age > RING_MS - 3000 || (c.mode !== 'group' && c.status !== 'ringing')) return;
      if (now - (c.lastRingAt || Date.parse(c.startedAt)) < 4800) return;
      const still = c.invited.filter((p) => !(c.declined || []).includes(p) && !alive(c.peers[p], now) && !(c.peers[p] && c.peers[p].left));
      if (!still.length) return;
      c.lastRingAt = now; c2 = { ...c, invited: still };
    });
    if (c2) await settle(ringPush(c2), 4500);
    return !!c2;
  }
  // keep ringing: a push every 5 s to everyone who has not answered or declined yet, until the ring time is up.
  async function ringLoop(id) {
    const t0 = Date.now();
    while (Date.now() - t0 < RING_MS - 3000) {
      await new Promise((r) => setTimeout(r, 5000));
      const s = await readStore(); const c = findCall(s, id);
      if (!c || c.status === 'ended' || (c.mode !== 'group' && c.status !== 'ringing')) return;
      await reRing(id).catch(() => 0);
    }
  }
  const settle = (p, ms = 7000) => Promise.race([Promise.resolve(p).catch(() => 0), new Promise((r) => setTimeout(() => r(0), ms))]);
  function callerLabelFor(c, toPid) { return c.from === 'admin' ? (toPid.startsWith('c_') || c.thread.type === 'client' ? 'First Digitals' : 'Admin') : c.fromName; }
  async function ringPush(c) {
    const word = c.kind === 'video' ? 'Video call' : 'Voice call';
    const groups = {}; c.invited.forEach((p) => { const label = callerLabelFor(c, p); (groups[label] = groups[label] || []).push(p); });
    await Promise.all(Object.entries(groups).map(([label, pids]) => pushTo(pids, { title: c.mode === 'group' ? `${first(label)} started a team call` : `${label} is calling you`, body: `${word} · tap to answer`, q: '?call=' + c.id, tag: 'fd-call-' + c.id, urgent: true, call: c.id, kind: c.kind, ttl: 60 })));
  }
  async function missedPush(list) {
    for (const x of list || []) {
      const c = x.call; if (c.mode === 'group') continue;
      const word = c.kind === 'video' ? 'video call' : 'voice call';
      const to = c.invited.filter((p) => !(c.declined || []).includes(p));
      const groups = {}; to.forEach((p) => { const label = callerLabelFor(c, p); (groups[label] = groups[label] || []).push(p); });
      await Promise.all(Object.entries(groups).map(([label, pids]) => pushTo(pids, { title: `Missed ${word}`, body: `From ${label}. Open the chat to call back.`, q: '', tag: 'fd-call-' + c.id, missed: true, call: c.id })));
    }
  }
  async function sweepNow() {
    const s0 = await readStore();
    if (!needsSweep(s0, Date.now())) return;
    const out = [];
    await mutateStore((s) => { sweep(s, Date.now(), out); });
    if (out.length) await settle(missedPush(out));
  }
  const iceOf = (s) => (PA().iceServers ? PA().iceServers(s) : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]);
  const canJoin = (c, me) => me.pid === c.from || c.invited.includes(me.pid) || (c.mode === 'group' && me.role === 'admin');
  const isParty = (c, me) => canJoin(c, me) || !!(c.peers && c.peers[me.pid]);
  const findCall = (s, id) => CC(s).calls.find((x) => x.id === String(id || ''));

  // ============================================================
  // ROUTES
  // ============================================================
  // is anyone calling me? (every app asks every few seconds; a push makes it ask at once)
  app.get('/api/calls/incoming', needMe(async (req, res) => {
    await sweepNow().catch(() => {});
    const s = await readStore(); const me = req.me; const now = Date.now();
    const ringing = []; const joinable = []; const mine = [];
    CC(s).calls.forEach((c) => {
      if (c.status === 'ended') return;
      const p = c.peers[me.pid]; const inIt = alive(p, now);
      if (inIt) { mine.push(view(c, me, s)); return; }
      if (!canJoin(c, me) || me.pid === c.from) return;
      const declined = (c.declined || []).includes(me.pid);
      const ringingNow = c.mode === 'group' ? now - Date.parse(c.startedAt) < RING_MS : c.status === 'ringing';
      if (ringingNow && !declined && !(p && p.left)) ringing.push(view(c, me, s));
      else if (c.mode === 'group' && c.status === 'live') joinable.push(view(c, me, s));
    });
    res.json({ me: { pid: me.pid, role: me.role, name: me.role === 'admin' ? 'Admin' : me.name }, ringing, joinable, mine, ringMs: RING_MS });
  }));

  // hear how a call rings on this phone (Task 58): rings 3 times, follows silent / vibrate / normal
  const testAt = {};
  app.post('/api/calls/test-ring', needMe(async (req, res) => {
    const me = req.me; if (Date.now() - (testAt[me.pid] || 0) < 10000) return res.status(429).json({ error: 'Wait a few seconds, then try again.' });
    testAt[me.pid] = Date.now();
    const sent = await settle(pushTo([me.pid], { title: 'Test call', body: 'This is how calls ring on this phone', q: '', tag: 'fd-call-test', urgent: true, call: 'test', kind: 'voice', ttl: 60 }), 9000);
    keepAlive((async () => { for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 3500)); await pushTo([me.pid], { title: 'Test call', body: 'This is how calls ring on this phone', q: '', tag: 'fd-call-test', urgent: true, call: 'test', kind: 'voice', ttl: 30 }).catch(() => 0); } })());
    res.json({ ok: true, sent: Number(sent) || 0 });
  }));

  // start a call from a chat
  app.post('/api/calls', needMe(async (req, res) => {
    const b = req.body || {}; const me = req.me; let out = null; let err = '';
    const kind = b.kind === 'video' ? 'video' : 'voice';
    await mutateStore((s) => {
      const now = Date.now(); sweep(s, now, []);
      const busy = CC(s).calls.find((c) => c.status !== 'ended' && alive(c.peers[me.pid], now));
      if (busy) { err = 'You are already on a call. End it first.'; return; }
      const r = resolveThread(s, me, b.thread);
      if (r.err) { err = r.err; return; }
      if (CC(s).calls.filter((c) => c.status !== 'ended').length >= 20) { err = 'Too many calls are going on right now. Try again in a minute.'; return; }
      if (r.mode === 'group') { const g = CC(s).calls.find((c) => c.status !== 'ended' && c.mode === 'group'); if (g) { err = 'A team call is already going. Join it from the team chat.'; out = { joinId: g.id }; return; } }
      const pid = me.pid;
      const c = { id: newId(), kind, mode: r.mode, thread: r.thread, from: pid, fromName: me.role === 'admin' ? 'Admin' : me.name, fromRole: me.role,
        invited: r.invite, declined: [], status: 'ringing', startedAt: nowIso(), answeredAt: null, endedAt: null, endReason: '',
        peers: {}, signals: [], lines: [], seq: 0, rec: { by: pid, url: '', sec: 0, at: '' }, summary: null, noted: false };
      c.peers[pid] = { name: c.fromName, role: me.role, avatar: me.avatar || '', joinedAt: nowIso(), seen: now, left: false, gen: 1, cam: kind === 'video' && b.cam !== false, mic: true };
      CC(s).calls.push(c); trim(CC(s).calls, CAP.calls);
      out = { call: view(c, me, s), me: pid, gen: 1, seq: 0 };
    });
    if (err) return res.status(out && out.joinId ? 409 : 400).json({ error: err, ...(out || {}) });
    const s = await readStore(); const c = findCall(s, out.call.id);
    await settle(ringPush(c));
    keepAlive(ringLoop(c.id).catch(() => 0));
    res.json({ ok: true, ...out, ice: iceOf(s) });
  }));

  // answer / join
  app.post('/api/calls/:id/join', needMe(async (req, res) => {
    const me = req.me; let out = null; let err = '';
    await mutateStore((s) => {
      const now = Date.now(); sweep(s, now, []);
      const c = findCall(s, req.params.id);
      if (!c || c.status === 'ended') { err = c && c.endReason === 'missed' ? 'This call has ended. You can call them back from the chat.' : 'This call has ended.'; return; }
      if (!canJoin(c, me)) { err = 'You are not part of this call.'; return; }
      if (c.mode === 'line' && c.status === 'live' && me.pid !== c.from && !c.peers[me.pid]) { err = 'Someone else already answered this call.'; return; }
      const al = aliveList(c, now).filter((p) => p !== me.pid);
      if (al.length >= MAX_LIVE) { err = `This call is full (${MAX_LIVE} people).`; return; }
      const old = c.peers[me.pid] || {};
      c.peers[me.pid] = { name: me.role === 'admin' ? 'Admin' : me.name, role: me.role, avatar: me.avatar || '', joinedAt: old.joinedAt || nowIso(), seen: now, left: false, gen: (old.gen || 0) + 1, cam: !!(req.body || {}).cam, mic: true };
      c.declined = (c.declined || []).filter((p) => p !== me.pid);
      if (me.pid !== c.from && !c.answeredAt) { c.answeredAt = nowIso(); c.status = 'live'; }
      if (c.mode === 'line' && me.pid !== c.from) c.invited = [me.pid]; // the first to answer takes the call; it stops ringing for the others
      c.signals = c.signals.filter((x) => x.to !== me.pid && x.from !== me.pid); // a fresh start for this person
      out = { call: view(c, me, s), me: me.pid, gen: c.peers[me.pid].gen, seq: c.seq || 0 };
    });
    if (err) return res.status(400).json({ error: err });
    const s = await readStore();
    res.json({ ok: true, ...out, ice: iceOf(s) });
  }));

  app.post('/api/calls/:id/decline', needMe(async (req, res) => {
    const me = req.me; const out = [];
    await mutateStore((s) => {
      const c = findCall(s, req.params.id); if (!c || c.status === 'ended' || !c.invited.includes(me.pid)) return;
      c.declined = [...new Set([...(c.declined || []), me.pid])];
      if (c.mode === 'direct' && c.status === 'ringing') endCall(s, c, 'declined', null);
      else if (c.mode === 'line' && c.status === 'ringing' && c.invited.every((p) => c.declined.includes(p))) endCall(s, c, 'declined', null);
      void out;
    });
    res.json({ ok: true });
  }));

  // the call screen asks for news every second or so: who is here, connection notes for me, new captions
  app.get('/api/calls/:id/poll', needMe(async (req, res) => {
    const me = req.me; const since = Number(req.query.since || 0); const lsince = String(req.query.lsince || '');
    let s = await readStore(); let c = findCall(s, req.params.id);
    if (!c) return res.status(404).json({ error: 'Call not found.' });
    const p = c.peers[me.pid]; const now = Date.now();
    if (c.status !== 'ended' && p && !p.left && now - (p.seen || 0) > 8000) {
      const out = [];
      await mutateStore((st) => { const cc = findCall(st, req.params.id); if (cc && cc.peers[me.pid] && !cc.peers[me.pid].left) cc.peers[me.pid].seen = Date.now(); sweep(st, Date.now(), out); });
      if (out.length) await settle(missedPush(out));
      s = await readStore(); c = findCall(s, req.params.id);
    } else if (c.status !== 'ended' && needsSweep(s, now)) {
      const out = []; await mutateStore((st) => { sweep(st, Date.now(), out); }); if (out.length) await settle(missedPush(out));
      s = await readStore(); c = findCall(s, req.params.id);
    }
    if (!isParty(c, me)) return res.status(403).json({ error: 'You are not part of this call.' });
    // the caller's screen keeps the other phone ringing (works even if the background loop was stopped)
    if (c.from === me.pid && c.status !== 'ended' && Date.now() - (c.lastRingAt || Date.parse(c.startedAt)) >= 4800 && Date.now() - Date.parse(c.startedAt) < RING_MS - 3000) { if (await reRing(c.id).catch(() => false)) { s = await readStore(); c = findCall(s, req.params.id) || c; } }
    res.json({ call: view(c, me, s), signals: (c.signals || []).filter((x) => x.to === me.pid && x.seq > since), seq: c.seq || 0, lines: (c.lines || []).filter((l) => l.at > lsince).slice(-60).map((l) => ({ who: l.who, name: nameFor(l.who, l.name, me, c), text: l.text, at: l.at, me: l.who === me.pid })) });
  }));

  app.post('/api/calls/:id/signal', needMe(async (req, res) => {
    const b = req.body || {}; const me = req.me; let ok = false;
    const sdp = String(b.sdp || ''); if (!/^v=0\r?\n/.test(sdp) && b.kind !== 'bye') return res.status(400).json({ error: 'Bad signal.' });
    await mutateStore((s) => {
      const c = findCall(s, req.params.id); if (!c || c.status === 'ended' || !c.peers[me.pid] || c.peers[me.pid].left) return;
      c.seq = (c.seq || 0) + 1;
      c.signals.push({ id: newId(), seq: c.seq, from: me.pid, to: String(b.to || ''), kind: ['offer', 'answer', 'bye'].includes(b.kind) ? b.kind : 'offer', sdp: sdp.slice(0, 30000), gen: Number(b.gen || 0), at: Date.now() });
      trim(c.signals, CAP.signals); c.peers[me.pid].seen = Date.now(); ok = true;
    });
    res.json({ ok });
  }));

  // camera / microphone on or off (so the others show a picture or the face circle)
  app.post('/api/calls/:id/state', needMe(async (req, res) => {
    const b = req.body || {}; const me = req.me;
    await mutateStore((s) => { const c = findCall(s, req.params.id); const p = c && c.peers[me.pid]; if (!p || c.status === 'ended') return; if ('cam' in b) p.cam = !!b.cam; if ('mic' in b) p.mic = !!b.mic; p.seen = Date.now(); });
    res.json({ ok: true });
  }));

  // captions: each browser sends what its own person said (that is what the summary is made from)
  app.post('/api/calls/:id/lines', needMe(async (req, res) => {
    const me = req.me; const list = Array.isArray((req.body || {}).lines) ? req.body.lines.slice(0, 40) : []; let n = 0;
    await mutateStore((s) => {
      const c = findCall(s, req.params.id); if (!c || !c.peers[me.pid]) return;
      if (c.status === 'ended' && Date.now() - Date.parse(c.endedAt) > 60000) return; // the last few lines may arrive just after hanging up
      list.forEach((l) => { const text = clean(l && l.text, 500); if (!text) return; c.lines.push({ who: me.pid, name: me.role === 'admin' ? 'Admin' : me.name, role: me.role, text, at: /^\d{4}-/.test(String(l.at)) ? String(l.at).slice(0, 30) : nowIso(), typed: !!(l && l.typed) }); n++; });
      trim(c.lines, CAP.lines); if (c.status !== 'ended') c.peers[me.pid].seen = Date.now();
      if (c.status === 'ended' && n && c.answeredAt) {
        c.summary = summarize(c);
        // the last words came in just after hanging up: refresh the call note in the chat too
        const list = c.thread.type === 'client' ? portalOf(s).messages : team(s).threads;
        const m = list.find((x) => x.chatCallId === c.id); if (m) m.text = noteText(c, s);
      }
    });
    res.json({ ok: true, n });
  }));

  // hang up (or cancel before anyone answered)
  app.post('/api/calls/:id/leave', needMe(async (req, res) => {
    const me = req.me; const out = []; let ended = false;
    await mutateStore((s) => {
      const c = findCall(s, req.params.id); if (!c || c.status === 'ended') return;
      if (c.peers[me.pid]) { c.peers[me.pid].left = true; c.peers[me.pid].seen = 0; }
      c.seq = (c.seq || 0) + 1; Object.keys(c.peers).forEach((to) => { if (to !== me.pid) c.signals.push({ id: newId(), seq: c.seq, from: me.pid, to, kind: 'bye', sdp: '', at: Date.now() }); });
      const endAll = (req.body || {}).end && (me.role === 'admin' || c.from === me.pid);
      const left = aliveList(c, Date.now()).filter((p) => p !== me.pid);
      if (c.status === 'ringing' && me.pid === c.from) ended = endCall(s, c, 'cancelled', out);
      else if (c.mode !== 'group' || !left.length || endAll) ended = endCall(s, c, 'done', out);
    });
    if (out.length) await settle(missedPush(out));
    const s = await readStore(); const c = findCall(s, req.params.id);
    res.json({ ok: true, ended: !!(c && c.status === 'ended'), call: c ? view(c, me, s) : null });
  }));

  // the summary and recording of one call (for the end screen and the chat note)
  app.get('/api/calls/:id', needMe(async (req, res) => {
    const s = await readStore(); const c = findCall(s, req.params.id); const me = req.me;
    if (!c) return res.status(404).json({ error: 'Call not found.' });
    if (me.role !== 'admin' && !isParty(c, me)) return res.status(403).json({ error: 'You are not part of this call.' });
    res.json({ call: view(c, me, s), recording: c.rec && c.rec.url ? { url: c.rec.url, sec: c.rec.sec } : null, lines: (c.lines || []).map((l) => ({ name: nameFor(l.who, l.name, me, c), text: l.text, at: l.at })) });
  }));

  // ---------- recording: the caller's browser records everyone's sound and uploads it straight to Cloudinary ----------
  app.post('/api/calls/:id/rec-sign', needMe(async (req, res) => {
    const s = await readStore(); const c = findCall(s, req.params.id); const me = req.me;
    if (!c || !c.rec || c.rec.by !== me.pid) return res.status(403).json({ error: 'Only the person who started the call uploads its recording.' });
    if (Date.now() - Date.parse(c.startedAt) > 8 * 3600000) return res.status(400).json({ error: 'This call is too old to add a recording.' });
    if (!d.HAS_CLOUDINARY) return res.json({ local: true, url: `/api/calls/${c.id}/rec-upload` });
    const timestamp = Math.floor(Date.now() / 1000); const folder = 'fd-calls'; const public_id = `call-${c.id}-${crypto.randomBytes(4).toString('hex')}`;
    const toSign = `folder=${folder}&public_id=${public_id}&timestamp=${timestamp}`;
    const signature = crypto.createHash('sha1').update(toSign + d.CLOUDINARY_API_SECRET).digest('hex');
    res.json({ cloud: d.CLOUDINARY_CLOUD_NAME, apiKey: d.CLOUDINARY_API_KEY, timestamp, folder, public_id, signature, url: `https://api.cloudinary.com/v1_1/${d.CLOUDINARY_CLOUD_NAME}/video/upload` });
  }));
  // local fallback (no Cloudinary, e.g. a test computer): the file goes into uploads/calls
  const rawBody = require('express').raw({ type: () => true, limit: '60mb' });
  app.post('/api/calls/:id/rec-upload', rawBody, needMe(async (req, res) => {
    if (d.HAS_CLOUDINARY) return res.status(400).json({ error: 'Recordings go to Cloudinary.' });
    const s = await readStore(); const c = findCall(s, req.params.id); const me = req.me;
    if (!c || !c.rec || c.rec.by !== me.pid) return res.status(403).json({ error: 'Only the person who started the call uploads its recording.' });
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (buf.length < 100) return res.status(400).json({ error: 'The recording is empty.' });
    const ext = /mp4|aac|m4a/i.test(String(req.headers['content-type'] || '')) ? 'm4a' : 'webm';
    const dir = path.join(d.UPLOADS, 'calls'); fs.mkdirSync(dir, { recursive: true });
    const name = `call-${c.id}-${crypto.randomBytes(3).toString('hex')}.${ext}`; fs.writeFileSync(path.join(dir, name), buf);
    res.json({ ok: true, url: `/uploads/calls/${name}` });
  }));
  app.post('/api/calls/:id/recording', needMe(async (req, res) => {
    const b = req.body || {}; const me = req.me; const url = String(b.url || ''); let ok = false;
    const okUrl = (d.CLOUDINARY_CLOUD_NAME && url.startsWith(`https://res.cloudinary.com/${d.CLOUDINARY_CLOUD_NAME}/`)) || /^\/uploads\/calls\/call-[\w-]+\.(webm|m4a)$/.test(url);
    if (!okUrl) return res.status(400).json({ error: 'That recording link is not ours.' });
    await mutateStore((s) => { const c = findCall(s, req.params.id); if (!c || !c.rec || c.rec.by !== me.pid) return; c.rec.url = url.slice(0, 500); c.rec.sec = Math.max(0, Math.min(36000, Math.round(Number(b.sec) || 0))); c.rec.at = nowIso(); ok = true; });
    res.json({ ok });
  }));

  // ---------- the page a call note opens: recording, summary and what was said ----------
  app.get('/calls/:id', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const me = await who(req); const s = await readStore(); const c = findCall(s, req.params.id);
    const page = (title, body) => res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · First Digitals</title><style>
      body{margin:0;background:#0b0a09;color:#f3efe9;font:15px/1.55 Inter,system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:720px;margin:0 auto;padding:28px 18px 60px}
      h1{font-size:22px;margin:0 0 4px;letter-spacing:-.01em}.m{color:#a59d93;font-size:13.5px}.card{background:#151311;border:1px solid #2a2622;border-radius:16px;padding:16px 18px;margin-top:16px}
      h2{font-size:12px;letter-spacing:.08em;color:#e5261d;margin:0 0 8px;text-transform:uppercase}ul{margin:0;padding-left:18px}li{margin:3px 0}audio{width:100%;margin-top:4px}
      .l{padding:6px 0;border-top:1px solid #221f1c}.l:first-child{border-top:0}.l b{color:#fff}.l small{color:#857d74;margin-left:6px}a{color:#ff6b5f}.chip{display:inline-block;background:#221e1b;border-radius:99px;padding:2px 10px;font-size:12px;margin:2px 4px 2px 0}
    </style></head><body><main>${body}</main></body></html>`);
    if (!me) return page('Log in', '<h1>Please log in first</h1><p class="m">Open your First Digitals app, log in, then tap the call note again.</p>');
    if (!c || (me.role !== 'admin' && !isParty(c, me))) return page('Not found', '<h1>Call not found</h1><p class="m">This call does not exist or you were not part of it.</p>');
    const v = view(c, me, s); const sm = c.summary || null;
    const people = [...new Set(Object.keys(c.peers).map((p) => nameFor(p, c.peers[p].name, me, c)))];
    const list = (h, a) => a && a.length ? `<div class="card"><h2>${h}</h2><ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    const when = new Date(c.answeredAt || c.startedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const rec = c.rec && c.rec.url ? `<div class="card"><h2>Recording</h2><audio controls preload="metadata" src="${esc(c.rec.url)}"></audio><p class="m" style="margin:6px 0 0"><a href="${esc(c.rec.url)}" download>Download the recording</a></p></div>`
      : `<div class="card"><h2>Recording</h2><p class="m" style="margin:0">${c.status === 'ended' && Date.now() - Date.parse(c.endedAt) > 15 * 60000 ? 'No recording was saved for this call (the browser that started it could not record or upload it).' : 'The recording is still uploading. Refresh this page in a minute.'}</p></div>`;
    const lines = (c.lines || []).length ? `<div class="card"><h2>What was said</h2>${c.lines.map((l) => `<div class="l"><b>${esc(first(nameFor(l.who, l.name, me, c)))}</b><small>${new Date(l.at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}</small><br>${esc(l.text)}</div>`).join('')}</div>`
      : '<div class="card"><h2>Summary</h2><p class="m" style="margin:0">No captions were picked up in this call, so there is no written summary. Live captions work best in Chrome or Edge, and on Android.</p></div>';
    page(`${c.kind === 'video' ? 'Video' : 'Voice'} call`, `<h1>${c.kind === 'video' ? '📹 Video' : '📞 Voice'} call${c.mode === 'group' ? ' · team' : ' with ' + esc(v.title)}</h1>
      <div class="m">${esc(when)} · ${esc(durText(v.sec))}</div><div style="margin-top:8px">${people.map((p) => `<span class="chip">${esc(p)}</span>`).join('')}</div>
      ${rec}${sm && sm.topics && sm.topics.length ? `<div class="card"><h2>Topics</h2>${sm.topics.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
      ${list('To do', sm && sm.actions)}${list('Agreed', sm && sm.decisions)}${list('Questions', sm && sm.questions)}${lines}`);
  }));

  app.locals.chatCalls = { sweep, needsSweep, endCall, resolveThread, view, RING_MS };
};
module.exports.normCalls = normCalls;
