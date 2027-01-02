'use strict';
// Security for the whole platform:
//  - Admin sign in: password, then a 6-digit code emailed to the owner on a NEW device. Devices that passed the code
//    are remembered, so next time on them the password is enough.
//  - Admin sessions live on the server: signed in until you log out (renewed while used, no fixed expiry),
//    log out really ends the session, and any device can be signed out from Settings.
//  - Wrong tries are counted in the shared store (all servers see them): 5 wrong -> 15 min wait, 10 -> 1 hour, 20 -> 1 day.
//  - The admin page and its code are only sent to a signed-in admin (strangers get a sign-in box and nothing else).
//  - Safe headers on every response and requests from other websites are refused.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DAY = 86400000;
const COOKIE_DAYS = 400;                 // the longest a browser keeps a cookie; it is renewed while you use the admin
const CODE_TTL = 10 * 60000;
const CODE_TRIES = 5;
const MAX_CODES_PER_HOUR = 6;
const CAP = { sessions: 40, devices: 40, pending: 20, fails: 300, log: 150 };

function normSec(x) {
  const o = x && typeof x === 'object' ? x : {};
  const arr = (v) => (Array.isArray(v) ? v.filter((e) => e && typeof e === 'object' && e.id) : []);
  return {
    v: 1,
    sessions: arr(o.sessions), devices: arr(o.devices), pending: arr(o.pending), fails: arr(o.fails), log: arr(o.log),
    pwHash: typeof o.pwHash === 'string' ? o.pwHash : '', pwAt: typeof o.pwAt === 'string' ? o.pwAt : ''
  };
}

// "Chrome on Windows", "Safari on iPhone"...
function deviceName(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

module.exports = function createSecurity(d) {
  const { readStore, readStoreFresh, mutateStore, SESSION_SECRET, IS_VERCEL } = d;
  const ENV_PASSWORD = String(d.ADMIN_PASSWORD || '');
  const SECURE = IS_VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const hmac = (x) => crypto.createHmac('sha256', SESSION_SECRET + '::fd-sec-v2').update(String(x)).digest('hex');
  const sha = (x) => crypto.createHash('sha256').update('fd-sec::' + SESSION_SECRET + '::' + String(x)).digest('hex');
  const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const iso = () => new Date().toISOString();
  const rid = (n) => crypto.randomBytes(n || 18).toString('base64url');
  const S = (st) => { st.security = normSec(st.security); return st.security; };
  // tests only (never on Vercel): write the emailed code to a file instead of needing Gmail
  const CODE_FILE = !IS_VERCEL && process.env.FD_SEC_CODE_FILE ? process.env.FD_SEC_CODE_FILE : '';
  const CODE_OFF = /^(off|0|no|false)$/i.test(String(process.env.ADMIN_EMAIL_CODE || '').trim()); // emergency switch

  function cookies(req) {
    const out = {}; const c = req.headers.cookie; if (!c) return out;
    c.split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) { try { out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); } catch (_) { /* bad cookie */ } } });
    return out;
  }
  function ipOf(req) { return String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim().slice(0, 64); }
  function uaOf(req) { return String(req.headers['user-agent'] || '').slice(0, 300); }
  function addCookie(res, c) { const prev = res.getHeader('Set-Cookie'); res.setHeader('Set-Cookie', [].concat(prev || [], c)); }
  function trim(list, n, key) { if (list.length > n) { list.sort((a, b) => String(a[key] || '').localeCompare(String(b[key] || ''))); list.splice(0, list.length - n); } }
  function log(sec, ev, req, extra) {
    sec.log.push(Object.assign({ id: rid(6), at: iso(), ev, ip: req ? ipOf(req) : '', device: req ? deviceName(uaOf(req)) : '' }, extra || {}));
    trim(sec.log, CAP.log, 'at');
  }

  // ---------- sessions (kept in memory here, refreshed from the store before each request that carries one) ----------
  let cache = { at: 0, map: new Map() };
  const freshTried = new Map();
  function loadFrom(st) { const sec = normSec(st && st.security); cache = { at: Date.now(), map: new Map(sec.sessions.map((x) => [x.id, x])) }; }
  function parseTok(tok) {
    if (!tok || typeof tok !== 'string') return null;
    const p = tok.split('.'); if (p.length !== 3 || p[0] !== 's2' || !p[1]) return null;
    if (!safeEq(p[2], hmac('s2.' + p[1]))) return null;
    return p[1];
  }
  function verify(tok) { const sid = parseTok(tok); return !!(sid && cache.map.has(sid)); }
  function sessionCookie(sid) { return `fd_session=s2.${sid}.${hmac('s2.' + sid)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${COOKIE_DAYS * 86400}${SECURE}`; }
  const CLEAR_SESSION = `fd_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${SECURE}`;

  // runs before every route: makes sure the session list is current, so verify() can stay quick and simple
  async function middleware(req, res, next) {
    try {
      const sid = parseTok(cookies(req).fd_session);
      if (sid) {
        if (Date.now() - cache.at > 1500) loadFrom(await readStore());
        if (!cache.map.has(sid)) {
          // signed by us but not in this server's copy yet (made a moment ago on another server): look once, fresh
          const t = freshTried.get(sid) || 0;
          if (Date.now() - t > 5000) { freshTried.set(sid, Date.now()); if (freshTried.size > 500) freshTried.clear(); loadFrom(await (readStoreFresh || readStore)()); }
        }
      }
    } catch (_) { /* the store is unreachable: verify() falls back to the last copy */ }
    next();
  }

  async function newSession(req, devId) {
    const sid = rid(24); const now = iso();
    const rec = { id: sid, created: now, seen: now, ua: uaOf(req), ip: ipOf(req), dev: devId || '' };
    await mutateStore((st) => { const sec = S(st); sec.sessions.push(rec); trim(sec.sessions, CAP.sessions, 'seen'); log(sec, 'signed_in', req); });
    cache.map.set(sid, rec);
    return sid;
  }

  // ---------- trusted devices (passed the emailed code once) ----------
  function deviceOf(req, sec) {
    const v = cookies(req).fd_dev; if (!v) return null;
    const p = String(v).split('.'); if (p.length !== 2) return null;
    const dv = sec.devices.find((x) => x.id === p[0]);
    return dv && safeEq(dv.h, sha('dev.' + p[1])) ? dv : null;
  }

  // ---------- wrong tries (shared by every server through the store) ----------
  function lockMinutes(n) { return n >= 20 ? 1440 : n >= 10 ? 60 : n >= 5 ? 15 : 0; }
  function failKey(kind, v) { return kind + ':' + sha('f.' + String(v).toLowerCase()).slice(0, 24); }
  function blockedFor(sec, key) {
    const f = sec.fails.find((x) => x.id === key);
    return f && f.until && Date.parse(f.until) > Date.now() ? Math.ceil((Date.parse(f.until) - Date.now()) / 60000) : 0;
  }
  function addFail(sec, key) {
    let f = sec.fails.find((x) => x.id === key);
    if (f && Date.now() - Date.parse(f.last || 0) > DAY) { f.n = 0; f.until = ''; }
    if (!f) { f = { id: key, n: 0, last: '', until: '' }; sec.fails.push(f); }
    f.n += 1; f.last = iso();
    const m = lockMinutes(f.n); if (m && f.n % 5 === 0) f.until = new Date(Date.now() + m * 60000).toISOString();
    trim(sec.fails, CAP.fails, 'last');
    const wait = blockedFor(sec, key);
    return { n: f.n, wait, left: wait ? 0 : 5 - (f.n % 5) };
  }
  function clearFail(sec, key) { sec.fails = sec.fails.filter((x) => x.id !== key); }
  // for the client and team logins too: one helper, counted across all servers
  const limiter = {
    async blocked(kind, v) { const s = await readStore(); return blockedFor(normSec(s.security), failKey(kind, v)); },
    async fail(kind, v) { let out = null; await mutateStore((st) => { out = addFail(S(st), failKey(kind, v)); }); return out; },
    async clear(kind, v) { const s = await readStore(); const k = failKey(kind, v); if (!normSec(s.security).fails.some((x) => x.id === k)) return; await mutateStore((st) => clearFail(S(st), k)); }
  };

  // ---------- password ----------
  function checkPassword(sec, pw) {
    pw = String(pw || '');
    if (sec.pwHash) {
      const p = sec.pwHash.split('$'); if (p.length !== 3 || p[0] !== 'scrypt') return false;
      try { return safeEq(p[2], crypto.scryptSync(pw, p[1], 64).toString('hex')); } catch (_) { return false; }
    }
    if (!ENV_PASSWORD || ENV_PASSWORD === 'change-me') return false; // never accept the old default
    return safeEq(sha('pw.' + pw), sha('pw.' + ENV_PASSWORD));
  }
  function hashPassword(pw) { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(String(pw), salt, 64).toString('hex')}`; }

  function codeEmailReady(st) { return !!(CODE_FILE || (d.mailCreds(st) && d.ownerInbox(st))); }
  function secondStepOn(st) { return !CODE_OFF && codeEmailReady(st); }
  function maskEmail(e) { return String(e || '').replace(/^(.)(.*)(.@.*)$/, (m, a, b, c) => a + '*'.repeat(Math.min(6, b.length)) + c); }

  async function sendCode(st, code, req) {
    const where = deviceName(uaOf(req)); const ip = ipOf(req);
    if (CODE_FILE) { fs.writeFileSync(CODE_FILE, code); return 'test inbox'; }
    const to = d.ownerInbox(st); const creds = d.mailCreds(st);
    const F = d.EM_FONT || 'Arial,sans-serif';
    const body = `
<tr><td style="padding:0 4px;">
  <h1 class="em-h1" style="margin:0 0 10px;font-family:${F};font-size:24px;font-weight:800;color:#ffffff;">Your sign-in code</h1>
  <p style="margin:0 0 18px;font-family:${F};font-size:15px;line-height:1.6;color:#d9d1c1;">Someone entered your admin password on <b style="color:#fff">${d.escHtml(where)}</b>. Type this code to finish signing in. It works for 10 minutes.</p>
  <div style="margin:0 0 18px;padding:16px 0;border-radius:14px;background:#1d1414;text-align:center;font-family:${F};font-size:34px;font-weight:800;letter-spacing:10px;color:#ffffff;">${code}</div>
  <p style="margin:0;font-family:${F};font-size:13px;line-height:1.6;color:#a99997;">Not you? Don't share this code. Someone knows your admin password: sign in and change it in Settings &rarr; Security. (Address: ${d.escHtml(ip || 'unknown')})</p>
</td></tr>`;
    await d.smtpSend({ creds, to, subject: `${code} is your First Digitals sign-in code`, text: `Your First Digitals admin sign-in code is ${code}. It works for 10 minutes. Not you? Someone knows your admin password: change it in Settings > Security.`, html: d.emailShell({ preheader: `Your sign-in code is ${code}`, body }) });
    return maskEmail(to);
  }

  const noStore = (res) => res.setHeader('Cache-Control', 'no-store, max-age=0');
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const wrap = d.wrap;

  // ======================= routes =======================
  function mount(app) {
    app.post('/api/login', wrap(async (req, res) => {
      noStore(res);
      const pw = String((req.body || {}).password || '');
      const ipKey = failKey('admin-ip', ipOf(req));
      let s = await readStore(); let sec = normSec(s.security);
      const wait = blockedFor(sec, ipKey);
      if (wait) return res.status(429).json({ error: `Too many wrong tries. Please wait ${wait} minute${wait === 1 ? '' : 's'}.`, wait });
      if (!checkPassword(sec, pw)) {
        let r = null;
        await mutateStore((st) => { const x = S(st); r = addFail(x, ipKey); log(x, 'wrong_password', req); });
        await pause(400 + Math.floor(Math.random() * 400));
        if (r.wait) return res.status(429).json({ error: `Too many wrong tries. Please wait ${r.wait} minute${r.wait === 1 ? '' : 's'}.`, wait: r.wait });
        return res.status(401).json({ error: 'Wrong password.', left: r.left });
      }
      // right password
      const dev = deviceOf(req, sec);
      if (dev || !secondStepOn(s)) {
        const sid = await newSession(req, dev ? dev.id : '');
        await mutateStore((st) => { const x = S(st); clearFail(x, ipKey); if (dev) { const y = x.devices.find((k) => k.id === dev.id); if (y) y.seen = iso(); } });
        addCookie(res, sessionCookie(sid));
        return res.json({ ok: true });
      }
      // a new device: email a code
      const sentLastHour = sec.log.filter((e) => e.ev === 'code_sent' && Date.now() - Date.parse(e.at) < 3600000).length;
      if (sentLastHour >= MAX_CODES_PER_HOUR) return res.status(429).json({ error: 'Too many codes were sent in the last hour. Please wait a while and try again.' });
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const pid = rid(18);
      let to = '';
      try { to = await sendCode(s, code, req); } catch (e) { return res.status(503).json({ error: 'The sign-in code could not be emailed. Check the Gmail App Password in Client Spots, then try again.', detail: String(e.message || e).slice(0, 120) }); }
      await mutateStore((st) => { const x = S(st); clearFail(x, ipKey); x.pending = x.pending.filter((k) => Date.parse(k.exp) > Date.now()); x.pending.push({ id: pid, h: sha('code.' + pid + '.' + code), exp: new Date(Date.now() + CODE_TTL).toISOString(), tries: 0, ip: ipOf(req) }); trim(x.pending, CAP.pending, 'exp'); log(x, 'code_sent', req); });
      addCookie(res, `fd_pend=${pid}; HttpOnly; Path=/api/login; SameSite=Strict; Max-Age=${CODE_TTL / 1000}${SECURE}`);
      res.json({ need_code: true, to });
    }));

    app.post('/api/login/code', wrap(async (req, res) => {
      noStore(res);
      const pid = cookies(req).fd_pend || ''; const code = String((req.body || {}).code || '').replace(/\D/g, '');
      if (!pid) return res.status(400).json({ error: 'Your sign-in timed out. Enter your password again.', restart: true });
      let result = 'expired'; let devCookie = ''; let devId = '';
      await mutateStore((st) => {
        const x = S(st); const p = x.pending.find((k) => k.id === pid);
        if (!p || Date.parse(p.exp) < Date.now()) { result = 'expired'; return; }
        if (code.length === 6 && safeEq(p.h, sha('code.' + pid + '.' + code))) {
          x.pending = x.pending.filter((k) => k.id !== pid);
          const secret = rid(24); devId = rid(9);
          x.devices.push({ id: devId, h: sha('dev.' + secret), created: iso(), seen: iso(), ua: uaOf(req) }); trim(x.devices, CAP.devices, 'seen');
          devCookie = `fd_dev=${devId}.${secret}; HttpOnly; Path=/api; SameSite=Strict; Max-Age=${COOKIE_DAYS * 86400}${SECURE}`;
          log(x, 'new_device', req); result = 'ok'; return;
        }
        p.tries += 1; log(x, 'wrong_code', req);
        if (p.tries >= CODE_TRIES) { x.pending = x.pending.filter((k) => k.id !== pid); result = 'dead'; } else result = 'wrong:' + (CODE_TRIES - p.tries);
      });
      if (result === 'ok') {
        const sid = await newSession(req, devId);
        addCookie(res, sessionCookie(sid)); addCookie(res, devCookie); addCookie(res, `fd_pend=; HttpOnly; Path=/api/login; Max-Age=0${SECURE}`);
        return res.json({ ok: true });
      }
      await pause(300);
      if (result === 'expired') return res.status(400).json({ error: 'This code has expired. Enter your password again for a new one.', restart: true });
      if (result === 'dead') return res.status(400).json({ error: 'Too many wrong codes. Enter your password again for a new one.', restart: true });
      const left = Number(result.split(':')[1]);
      res.status(400).json({ error: `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`, left });
    }));

    app.post('/api/logout', wrap(async (req, res) => {
      noStore(res);
      const sid = parseTok(cookies(req).fd_session);
      if (sid) { cache.map.delete(sid); await mutateStore((st) => { const x = S(st); if (x.sessions.some((k) => k.id === sid)) { x.sessions = x.sessions.filter((k) => k.id !== sid); log(x, 'signed_out', req); } }).catch(() => {}); }
      addCookie(res, CLEAR_SESSION);
      res.json({ ok: true });
    }));

    app.get('/api/me', wrap(async (req, res) => {
      noStore(res);
      const sid = parseTok(cookies(req).fd_session); const ok = !!(sid && cache.map.has(sid));
      if (ok) {
        // stay signed in while used: renew the cookie and the "last active" time once a day
        const rec = cache.map.get(sid);
        if (Date.now() - Date.parse(rec.seen || 0) > DAY) {
          const now = iso(); rec.seen = now;
          await mutateStore((st) => { const y = S(st).sessions.find((k) => k.id === sid); if (y) { y.seen = now; y.ua = uaOf(req); y.ip = ipOf(req); } }).catch(() => {});
          addCookie(res, sessionCookie(sid));
        }
      } else if (cookies(req).fd_session) addCookie(res, CLEAR_SESSION);
      res.json({ admin: ok });
    }));

    // ---------- Settings > Security ----------
    function adminOnly(fn) { return wrap(async (req, res) => { noStore(res); if (!verify(cookies(req).fd_session)) return res.status(401).json({ error: 'unauthorized' }); return fn(req, res, parseTok(cookies(req).fd_session)); }); }
    app.get('/api/security', adminOnly(async (req, res, sid) => {
      const s = await readStore(); const sec = normSec(s.security); const dev = deviceOf(req, sec);
      res.json({
        second_step: CODE_OFF ? 'off_env' : secondStepOn(s) ? 'email' : 'off_no_mail',
        code_to: CODE_FILE ? 'test inbox' : maskEmail(d.ownerInbox(s)),
        password_source: sec.pwHash ? 'settings' : 'env', password_changed_at: sec.pwAt || null,
        sessions: sec.sessions.slice().sort((a, b) => String(b.seen).localeCompare(String(a.seen))).map((x) => ({ id: x.id, device: deviceName(x.ua), created: x.created, seen: x.seen, ip: x.ip, current: x.id === sid })),
        devices: sec.devices.slice().sort((a, b) => String(b.seen).localeCompare(String(a.seen))).map((x) => ({ id: x.id, device: deviceName(x.ua), created: x.created, seen: x.seen, current: !!(dev && dev.id === x.id) })),
        log: sec.log.slice(-40).reverse().map((e) => ({ at: e.at, ev: e.ev, ip: e.ip, device: e.device }))
      });
    }));
    app.post('/api/security/signout', adminOnly(async (req, res, sid) => {
      const b = req.body || {}; let n = 0;
      await mutateStore((st) => {
        const x = S(st); const before = x.sessions.length;
        if (b.all_others) x.sessions = x.sessions.filter((k) => k.id === sid);
        else if (b.id) x.sessions = x.sessions.filter((k) => k.id !== String(b.id) || k.id === sid);
        n = before - x.sessions.length; if (n) log(x, b.all_others ? 'signed_out_others' : 'signed_out_device', req);
        if (b.forget_devices) { x.devices = []; log(x, 'forgot_devices', req); }
        cache = { at: Date.now(), map: new Map(x.sessions.map((k) => [k.id, k])) };
      });
      res.json({ ok: true, signed_out: n });
    }));
    app.post('/api/security/forget-device', adminOnly(async (req, res) => {
      const id = String((req.body || {}).id || '');
      await mutateStore((st) => { const x = S(st); x.devices = x.devices.filter((k) => k.id !== id); log(x, 'forgot_device', req); });
      res.json({ ok: true });
    }));
    app.post('/api/security/password', adminOnly(async (req, res, sid) => {
      const b = req.body || {}; const cur = String(b.current || ''); const next = String(b.password || '');
      const s = await readStore(); const sec = normSec(s.security);
      const key = failKey('admin-pw-change', 'all');
      const wait = blockedFor(sec, key); if (wait) return res.status(429).json({ error: `Too many wrong tries. Please wait ${wait} minutes.` });
      if (!checkPassword(sec, cur)) { await mutateStore((st) => { addFail(S(st), key); log(S(st), 'wrong_password', req); }); await pause(400); return res.status(400).json({ error: 'Your current password is not right.' }); }
      if (next.length < 10) return res.status(400).json({ error: 'Use at least 10 characters for the new password.' });
      if (next.length > 200) return res.status(400).json({ error: 'That password is too long.' });
      if (/^(.)\1+$/.test(next) || /^(password|12345678|qwerty|firstdigitals)/i.test(next)) return res.status(400).json({ error: 'That password is too easy to guess. Mix words, numbers and symbols.' });
      if (next === cur) return res.status(400).json({ error: 'The new password must be different.' });
      const h = hashPassword(next); let n = 0;
      await mutateStore((st) => {
        const x = S(st); x.pwHash = h; x.pwAt = iso(); clearFail(x, key);
        const before = x.sessions.length; x.sessions = x.sessions.filter((k) => k.id === sid); n = before - x.sessions.length;
        log(x, 'password_changed', req);
        cache = { at: Date.now(), map: new Map(x.sessions.map((k) => [k.id, k])) };
      });
      res.json({ ok: true, signed_out: n });
    }));
  }

  // ======================= the admin page and its code: only for a signed-in admin =======================
  // Files live in /private (not /public), so the CDN cannot hand them out. Every path below is written out in full
  // so the hosting bundler includes these files with the server.
  const P = d.PRIVATE;
  const FILES = {
    '/js/admin.js': path.join(__dirname, 'private', 'js', 'admin.js'),
    '/js/browser-admin.js': path.join(__dirname, 'private', 'js', 'browser-admin.js'),
    '/js/concept-admin-ext.js': path.join(__dirname, 'private', 'js', 'concept-admin-ext.js'),
    '/js/contract-admin.js': path.join(__dirname, 'private', 'js', 'contract-admin.js'),
    '/js/fd-assistant.js': path.join(__dirname, 'private', 'js', 'fd-assistant.js'),
    '/js/fd-learn-team.js': path.join(__dirname, 'private', 'js', 'fd-learn-team.js'),
    '/js/fd-learn.js': path.join(__dirname, 'private', 'js', 'fd-learn.js'),
    '/js/fd-shell.js': path.join(__dirname, 'private', 'js', 'fd-shell.js'),
    '/js/media-compress.js': path.join(__dirname, 'private', 'js', 'media-compress.js'),
    '/js/portal-admin.js': path.join(__dirname, 'private', 'js', 'portal-admin.js'),
    '/js/spots-admin.js': path.join(__dirname, 'private', 'js', 'spots-admin.js'),
    '/js/coach-admin.js': path.join(__dirname, 'private', 'js', 'coach-admin.js'),
    '/js/team-admin-hr.js': path.join(__dirname, 'private', 'js', 'team-admin-hr.js'),
    '/js/team-admin.js': path.join(__dirname, 'private', 'js', 'team-admin.js'),
    '/js/ws-admin.js': path.join(__dirname, 'private', 'js', 'ws-admin.js'),
    '/js/security-admin.js': path.join(__dirname, 'private', 'js', 'security-admin.js'),
    '/css/admin.css': path.join(__dirname, 'private', 'css', 'admin.css'),
    '/css/admin-ui.css': path.join(__dirname, 'private', 'css', 'admin-ui.css'),
    '/css/fd-studio.css': path.join(__dirname, 'private', 'css', 'fd-studio.css'),
    '/js/fd-skills.js': path.join(__dirname, 'private', 'js', 'fd-skills.js'),
    '/css/fd-skills.css': path.join(__dirname, 'private', 'css', 'fd-skills.css')
  };
  const STAFF_FILES = { // admin, or a signed-in team member (shared workspaces, the Leads tab, the Browser)
    '/js/fd-leads.js': path.join(__dirname, 'private', 'js', 'fd-leads.js'),
    '/css/fd-leads.css': path.join(__dirname, 'private', 'css', 'fd-leads.css'),
    '/js/browser.js': path.join(__dirname, 'private', 'js', 'browser.js'),
    '/css/browser.css': path.join(__dirname, 'private', 'css', 'browser.css'),
    '/js/workspaces.js': path.join(__dirname, 'private', 'js', 'workspaces.js'),
    '/css/workspaces.css': path.join(__dirname, 'private', 'css', 'workspaces.css'),
    '/js/fd-arena.js': path.join(__dirname, 'private', 'js', 'fd-arena.js'),
    '/css/fd-arena.css': path.join(__dirname, 'private', 'css', 'fd-arena.css')
  };
  const PAGES = {
    admin: { file: path.join(__dirname, 'private', 'admin.html'), staff: false },
    insight: { file: path.join(__dirname, 'private', 'insight', 'index.html'), staff: false },
    seo: { file: path.join(__dirname, 'private', 'seo-desk', 'index.html'), staff: false, noindex: true },
    leads: { file: path.join(__dirname, 'private', 'leads-system', 'index.html'), staff: true },
    arena: { file: path.join(__dirname, 'private', 'arena', 'index.html'), staff: true },
    browser: { file: path.join(__dirname, 'private', 'browser', 'index.html'), staff: true },
    workspaces: { file: path.join(__dirname, 'private', 'workspaces', 'index.html'), staff: true },
    skills: { file: path.join(__dirname, 'private', 'skills', 'index.html'), staff: false, noindex: true }
  };
  const LOGIN_PAGE = path.join(__dirname, 'private', 'admin-login.html');
  void P;

  async function isStaff(req) {
    if (verify(cookies(req).fd_session)) return true;
    try { const f = d.currentWorker && d.currentWorker(); if (!f) return false; const { w } = await f(req); return !!(w && w.status === 'active'); } catch (_) { return false; }
  }
  function privateHeaders(res, html) {
    res.setHeader('Cache-Control', html ? 'private, no-store, max-age=0' : 'private, no-cache');
    res.setHeader('Vary', 'Cookie');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  function sendLogin(res) {
    privateHeaders(res, true); res.setHeader('X-FD-Signin', '1');
    res.status(200).sendFile(LOGIN_PAGE, { cacheControl: false, lastModified: false, etag: false });
  }
  function mountPages(app) {
    const page = (key) => wrap(async (req, res) => {
      const pg = PAGES[key];
      const ok = pg.staff ? await isStaff(req) : verify(cookies(req).fd_session);
      if (!ok) return sendLogin(res);
      privateHeaders(res, true); if (pg.noindex) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.sendFile(pg.file, { cacheControl: false, lastModified: false, etag: false });
    });
    app.get(['/admin', '/admin/', '/admin.html'], page('admin'));
    app.get(['/insight', '/insight/', '/insight/index.html'], page('insight'));
    app.get(['/seo-desk', '/seo-desk/', '/admin/seo', '/seo-desk/index.html'], page('seo'));
    app.get(['/leads-system', '/leads-system/', '/leads-system/index.html'], page('leads'));
    app.get(['/arena', '/arena/', '/arena/index.html'], page('arena'));
    app.get(['/browser', '/browser/', '/browser/index.html'], page('browser'));
    app.get(['/workspaces', '/workspaces/', '/workspaces/index.html'], page('workspaces'));
    app.get(['/skills', '/skills/', '/skills/index.html'], page('skills'));
    app.get(Object.keys(FILES), (req, res, next) => {
      if (!verify(cookies(req).fd_session)) return res.status(404).type('text/plain').send('Not found');
      privateHeaders(res, false); res.sendFile(FILES[req.path], { cacheControl: false });
    });
    app.get(Object.keys(STAFF_FILES), wrap(async (req, res) => {
      if (!(await isStaff(req))) return res.status(404).type('text/plain').send('Not found');
      privateHeaders(res, false); res.sendFile(STAFF_FILES[req.path], { cacheControl: false });
    }));
  }

  // ======================= headers + refusing requests sent from other websites =======================
  function headers(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'");
    next();
  }
  function sameSite(req, res, next) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    if (!req.path.startsWith('/api/')) return next();
    // Leads System AI calls sign in with a key, never a cookie, so another site cannot ride on a session (Task 61)
    if (/^\/api\/fdl\/mcp(\/|$)/.test(req.path)) return next();
    if (req.path.startsWith('/api/fdl/') && (req.headers['x-leads-key'] || /^Bearer\s+fdl_/.test(String(req.headers.authorization || '')))) return next();
    // Task 68: outside agents talk to the Arena with an Arena key, never a cookie
    if (/^\/api\/arena\/mcp(\/|$)/.test(req.path)) return next(); // Task 69: MCP with the agent key in the URL
    if (req.path.startsWith('/api/arena/') && (req.headers['x-arena-key'] || /^Bearer\s+fda_/.test(String(req.headers.authorization || '')))) return next();
    const origin = String(req.headers.origin || '');
    const site = String(req.headers['sec-fetch-site'] || '');
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    let bad = false;
    if (origin && origin !== 'null') { try { bad = new URL(origin).host.toLowerCase() !== host; } catch (_) { bad = true; } }
    else if (origin === 'null' || site === 'cross-site') bad = true;
    if (bad) return res.status(403).json({ error: 'This request came from another website and was blocked.' });
    next();
  }

  return { verify, middleware, mount, mountPages, headers, sameSite, limiter, deviceName, _t: { normSec, lockMinutes, checkPassword, hashPassword } };
};
module.exports.normSec = normSec;
module.exports.deviceName = deviceName;
