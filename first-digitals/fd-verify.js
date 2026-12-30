'use strict';
// Email verification engine (Task 62). Leadash-compatible verdicts and scores, ported from the user's verify_leads.py
// with fixes found by testing real mail servers:
//  - a server refusing US (blocklist / policy, "550 5.7.1 ... Spamhaus") is NOT "invalid" -> unknown
//  - the checker's sender must be a real address (some servers reject verify@verify.local) -> the owner's inbox, then <>
//  - the domain reputation check uses the Spamhaus DOMAIN list (dbl), not IP lists
//  - one SMTP session per email: real address + a made-up one (catch-all test), polite pacing per mail server
// When port 25 is closed (many cloud hosts), it falls back to Hunter.io (if a key is given) or a domain-only check.
const net = require('net');
const dns = require('dns').promises;
const https = require('https');

const SCORES = { safe: 95, catch_all: 55, risky: 40, invalid: 5, dangerous: 0, disposable: 0, unknown: 0 };
const VERDICTS = Object.keys(SCORES);
const SENDABLE = new Set(['safe', 'catch_all', 'risky']); // "with caution" for the last two
const BAD = new Set(['invalid', 'dangerous', 'disposable']);

const DISPOSABLE = new Set(('mailinator.com guerrillamail.com guerrillamailblock.com guerrillamail.info guerrillamail.net guerrillamail.org guerrillamail.biz guerrillamail.de sharklasers.com grr.la ' +
  '10minutemail.com 10minutemail.net 10minutemail.org 10minutemail.co.uk 20minutemail.com tempmail.com tempmail.net tempmail.org temp-mail.com temp-mail.org temp-mail.io throwawaymail.com throwawaymail.net ' +
  'maildrop.cc mailnesia.com mailcatch.com mailcatch.net trashmail.com trashmail.net trashmail.me trashmail.de yopmail.com yopmail.fr yopmail.net dispostable.com getnada.com nada.email getairmail.com ' +
  'fakemail.com fakemail.net fakemailgenerator.com fakemailz.com mailforspam.com spamgourmet.com spam4.me mohmal.com emailondeck.com tempinbox.com tempinbox.co.uk tempinbox.xyz mail7.io moakt.com ' +
  'tmpmail.org tmpmail.net tmpmail.co linshiyouxiang.net linshiyouxiang.com mail.tm mail.gw mail.kg burnermail.io tempmailo.com tempmailo.net tempmailo.org tempmailo.co etempmail.com etempmail.net etempmail.org ' +
  'tempmailbox.com tempmailbox.net tempr.email tempmail.plus inboxbear.com inboxbear.co mailmetrash.com mailmetrash.net spamhole.com spamhole.net usenetmail.com usenetmail.net spamavert.com spamavert.net ' +
  'thisisnotmyrealemail.com tradermail.info veryrealemail.com mbox.re mbox.im tempmail.email tempmail.co tempmail.dev tempmail.ai tempmail.ninja tempmail.pro tempmail.us tempmail.to tempmail.today ' +
  'tempmail.online tempmail.site tempmail.xyz emailtemporanea.net mintemail.com mytemp.email mailpoof.com discard.email discardmail.com spambox.us trbvm.com mvrht.com byom.de wegwerfmail.de ' +
  'einrot.com cuvox.de dayrep.com armyspy.com fleckens.hu gustr.com jourrapide.com rhyta.com superrito.com teleworm.us anonbox.net mailinator.net mailinator2.com notmailinator.com binkmail.com ' +
  'bobmail.info chammy.info devnullmail.com letthemeatspam.com mailin8r.com mailinater.com spamherelots.com thisisnotmyrealemail.com tempail.com tempemail.net emailfake.com fake-mail.net crazymailing.com ' +
  'inboxkitten.com mailsac.com harakirimail.com 33mail.com anonaddy.me getnada.cc').split(/\s+/).filter(Boolean));
const FREE = new Set('gmail.com googlemail.com yahoo.com yahoo.co.uk hotmail.com hotmail.co.uk outlook.com live.com msn.com icloud.com me.com mac.com aol.com mail.com protonmail.com proton.me gmx.com gmx.de gmx.net web.de t-online.de qq.com 163.com 126.com foxmail.com yandex.com yandex.ru mail.ru bk.ru list.ru inbox.com zoho.com hushmail.com fastmail.com'.split(' '));
const RISKY_TLD = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'xyz', 'top', 'win', 'bid', 'loan', 'download', 'click', 'link', 'work', 'rest', 'zip']);
const TOXIC = ['spam', 'scam', 'phishing', 'malware', 'virus'];
const ROLE = /^(info|admin|support|sales|contact|hello|hi|team|office|help|enquiries|enquiry|inquiries|billing|accounts|marketing|noreply|no-reply|webmaster|postmaster|abuse|mail|booking|bookings|studio|careers|jobs|press|media)@/i;
const EMAIL_RE = /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function validFormat(e) {
  if (!e || typeof e !== 'string') return false;
  e = e.trim().toLowerCase(); if (!EMAIL_RE.test(e)) return false;
  const [local, domain] = e.split('@');
  if (local.includes('..') || local.startsWith('.') || local.endsWith('.')) return false;
  if (domain.includes('..') || domain.startsWith('-') || domain.startsWith('.')) return false;
  return local.length <= 64 && e.length <= 254;
}
function isDisposable(d) { if (DISPOSABLE.has(d)) return true; for (const x of DISPOSABLE) if (d.endsWith('.' + x)) return true; return false; }
// toxic words only as a whole part of the domain ("scam-alert.com"), never inside another word ("scampi.com")
function isToxic(d) { const parts = d.split(/[.-]/); return TOXIC.some((t) => parts.includes(t)); }
function isRiskyDomain(d) {
  const p = d.split('.'); if (p.length < 2) return true;
  if (RISKY_TLD.has(p[p.length - 1])) return true;
  if (/\d/.test(d) && d.length < 8) return true;
  return false;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms))]);

async function mxOf(domain, cache) {
  const k = 'mx:' + domain; if (cache && cache.has(k)) return cache.get(k);
  let out = { hosts: [], error: '' };
  try { const r = await withTimeout(dns.resolveMx(domain), 6000); out.hosts = (r || []).filter((x) => x.exchange).sort((a, b) => a.priority - b.priority).map((x) => x.exchange.toLowerCase().replace(/\.$/, '')); }
  catch (e) {
    const c = String(e.code || e.message);
    if (/ENOTFOUND|ENODATA|NXDOMAIN/i.test(c)) { // no MX: RFC 5321 says the domain itself (A record) may take mail
      try { const a = await withTimeout(dns.resolve4(domain), 4000); if (a && a.length) out.hosts = [domain]; else out.error = 'none'; } catch (_) { out.error = 'none'; }
    } else out.error = 'dns';
  }
  if (cache) cache.set(k, out);
  return out;
}
// Spamhaus Domain Block List. 127.0.1.x = listed; 127.255.255.x = the query was refused (public resolver) -> ignore
async function dblListed(domain, cache) {
  const k = 'dbl:' + domain; if (cache && cache.has(k)) return cache.get(k);
  let v = false;
  try { const a = await withTimeout(dns.resolve4(domain + '.dbl.spamhaus.org'), 3000); v = (a || []).some((ip) => /^127\.0\.1\.\d+$/.test(ip)); } catch (_) { v = false; }
  if (cache) cache.set(k, v);
  return v;
}

// ---------- SMTP: one polite conversation ----------
const lastHit = new Map(); // mail server -> last connection time (1 per second per server)
async function pace(host) { const t = lastHit.get(host) || 0; const wait = t + 1000 - Date.now(); lastHit.set(host, Math.max(Date.now(), t + 1000)); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); if (lastHit.size > 2000) lastHit.clear(); }
const POLICY = /(5\.7\.\d|spamhaus|block ?list|blacklist|blocked|black list|\bpolicy\b|reputation|client host|not permitted|access denied|relay|rbl|dnsbl|barracuda|spamcop|sorbs|banned|too many|rate limit|try again later|service unavailable|protocol error|authentication|rdns|reverse dns|helo)/i;
const NO_USER = /(5\.1\.[0-6]|no such user|user unknown|unknown user|does not exist|doesn't exist|not exist|mailbox unavailable|mailbox not found|no mailbox|recipient (address )?rejected|invalid recipient|recipient not found|unknown recipient|address rejected|undeliverable|not a valid|no such recipient|account (is )?disabled|account has been disabled|inactive|unrouteable|unrouteable address)/i;

function classify(code, text) {
  const t = String(text || '');
  if (code === 250 || code === 251) return 'ok';
  if (code >= 400 && code < 500) return 'temp';
  if (code === 552 && /full|quota|storage/i.test(t)) return 'full';
  if (code >= 500) { if (POLICY.test(t) && !/5\.1\.1/.test(t)) return 'policy'; if (NO_USER.test(t) || code === 550 || code === 551 || code === 553) return 'nouser'; return 'policy'; }
  return 'other';
}

function smtpSession(host, from, helo, rcpts, ms) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port: 25 });
    const out = { connected: false, greet: null, mail: null, rcpt: [], error: '' };
    let buf = ''; let step = 0; let done = false;
    const finish = (err) => { if (done) return; done = true; if (err) out.error = err; try { s.write('QUIT\r\n'); } catch (_) {} s.destroy(); resolve(out); };
    const timer = setTimeout(() => finish(out.connected ? 'slow' : 'no_connect'), ms);
    s.setTimeout(ms);
    s.on('connect', () => { out.connected = true; });
    s.on('timeout', () => finish(out.connected ? 'slow' : 'no_connect'));
    s.on('error', (e) => finish(out.connected ? 'closed' : (e.code || 'no_connect')));
    s.on('close', () => { clearTimeout(timer); finish(out.connected ? (step < 4 ? 'closed' : '') : 'no_connect'); });
    s.on('data', (b) => {
      buf += b.toString('latin1'); if (buf.length > 20000) buf = buf.slice(-20000);
      if (!/\r?\n$/.test(buf)) return;
      const lines = buf.split(/\r?\n/).filter(Boolean); const last = lines[lines.length - 1] || '';
      if (/^\d{3}-/.test(last)) return; // multi-line reply continues
      buf = '';
      const code = parseInt(last.slice(0, 3), 10) || 0; const text = lines.join(' ').slice(0, 300);
      if (step === 0) { out.greet = { code, text }; if (code !== 220) return finish('greet'); s.write(`EHLO ${helo}\r\n`); step = 1; return; }
      if (step === 1) { if (code !== 250) { s.write(`HELO ${helo}\r\n`); step = 11; return; } s.write(`MAIL FROM:<${from}>\r\n`); step = 2; return; }
      if (step === 11) { if (code !== 250) return finish('helo'); s.write(`MAIL FROM:<${from}>\r\n`); step = 2; return; }
      if (step === 2) { out.mail = { code, text }; if (code !== 250) return finish('mail_from'); s.write(`RCPT TO:<${rcpts[0]}>\r\n`); step = 3; return; }
      if (step >= 3) {
        out.rcpt.push({ code, text });
        const i = out.rcpt.length;
        if (i < rcpts.length && (code === 250 || code === 251)) { s.write(`RCPT TO:<${rcpts[i]}>\r\n`); return; } // catch-all test only if the real one was accepted
        step = 4; s.write('RSET\r\n'); return finish('');
      }
    });
  });
}

// is port 25 reachable from here at all? (cached; many cloud hosts close it)
let port25 = { ok: null, at: 0 };
async function canSmtp() {
  if (port25.ok != null && Date.now() - port25.at < (port25.ok ? 6 : 1) * 3600000) return port25.ok;
  const hosts = ['gmail-smtp-in.l.google.com', 'mx1.mail.icloud.com'];
  let ok = false;
  for (const h of hosts) {
    ok = await new Promise((res) => { const s = net.connect({ host: h, port: 25 }); const t = setTimeout(() => { s.destroy(); res(false); }, 5000); s.once('data', (b) => { clearTimeout(t); s.destroy(); res(/^220/.test(String(b))); }); s.on('error', () => { clearTimeout(t); res(false); }); });
    if (ok) break;
  }
  port25 = { ok, at: Date.now() };
  return ok;
}

// ---------- Hunter.io (optional key) ----------
function getJson(url, ms) {
  return new Promise((resolve) => {
    const rq = https.get(url, { headers: { accept: 'application/json', 'user-agent': 'FD-Leads/1.0' }, timeout: ms }, (r) => { const c = []; let n = 0; r.on('data', (b) => { n += b.length; if (n < 200000) c.push(b); }); r.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString('utf8'))); } catch (_) { resolve(null); } }); r.on('error', () => resolve(null)); });
    rq.on('timeout', () => { rq.destroy(); resolve(null); }); rq.on('error', () => resolve(null));
  });
}
async function hunterVerify(key, email, fetcher) {
  if (!key) return null;
  try {
    const j = await (fetcher || getJson)(`https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(email)}&api_key=${encodeURIComponent(key)}`, 25000);
    const d = j && j.data; if (!d) return null;
    const st = String(d.status || ''); const res = String(d.result || '');
    if (st === 'valid' || (st === 'webmail' && res === 'deliverable')) return { verdict: 'safe', detail: 'Mailbox confirmed (Hunter.io)' };
    if (st === 'accept_all') return { verdict: 'catch_all', detail: 'Domain accepts all addresses (Hunter.io)' };
    if (st === 'invalid') return { verdict: 'invalid', detail: 'Mailbox does not exist (Hunter.io)' };
    if (st === 'disposable') return { verdict: 'disposable', detail: 'Throwaway email service (Hunter.io)' };
    if (res === 'risky' || st === 'webmail') return { verdict: 'risky', detail: 'Might deliver (Hunter.io)' };
    return { verdict: 'unknown', detail: 'Hunter.io could not tell' };
  } catch (_) { return null; }
}

const R = (verdict, detail, extra) => Object.assign({ status: verdict, verdict, score: SCORES[verdict], reason: detail, detail }, extra || {});

// o: { from, helo, cache, smtp (default true), hunterKey, fetcher, timeoutMs }
async function verify(email, o = {}) {
  const e = String(email || '').trim().toLowerCase();
  if (!validFormat(e)) return R('invalid', 'Not a valid email address', { method: 'format' });
  const domain = e.split('@')[1]; const role = ROLE.test(e); const free = FREE.has(domain);
  const extra = { role, free, method: 'dns' };
  if (isDisposable(domain)) return R('disposable', `Throwaway email service (${domain})`, extra);
  if (isToxic(domain)) return R('dangerous', `Suspicious domain name (${domain})`, extra);
  const mx = await mxOf(domain, o.cache);
  if (!mx.hosts.length) return R(mx.error === 'dns' ? 'unknown' : 'invalid', mx.error === 'dns' ? 'The domain could not be looked up right now' : `This domain cannot receive email (${domain})`, extra);
  extra.mx = mx.hosts[0];
  const listed = await dblListed(domain, o.cache);
  if (listed) return R('dangerous', `Domain is on the Spamhaus abuse list (${domain})`, extra);
  const riskyDom = isRiskyDomain(domain);

  const smtpOk = o.smtp !== false && await canSmtp();
  if (smtpOk) {
    const from = o.from && validFormat(o.from) ? o.from : '';
    const helo = o.helo || 'mail.example.com';
    const fake = `zq${Date.now().toString(36)}x${Math.random().toString(36).slice(2, 7)}nouser@${domain}`;
    const catchKey = 'ca:' + domain; const knownCatch = o.cache && o.cache.get(catchKey);
    let last = null; let sawPolicy = ''; let sawTemp = false;
    for (const host of mx.hosts.slice(0, 3)) {
      await pace(host);
      let r = await smtpSession(host, from || '', helo, knownCatch == null ? [e, fake] : [e], o.timeoutMs || 9000);
      if (r.error === 'mail_from' && from) { await pace(host); r = await smtpSession(host, '', helo, knownCatch == null ? [e, fake] : [e], o.timeoutMs || 9000); } // the null sender, once
      last = r;
      if (r.error === 'no_connect') continue;
      if (!r.rcpt.length) { if (r.mail && classify(r.mail.code, r.mail.text) === 'policy') sawPolicy = r.mail.text; else if (r.greet && r.greet.code >= 400) sawPolicy = sawPolicy || r.greet.text; else sawTemp = true; continue; }
      const a = r.rcpt[0]; const k = classify(a.code, a.text);
      extra.method = 'smtp'; extra.smtp = `${a.code} ${a.text}`.slice(0, 160);
      if (k === 'temp') { sawTemp = true; continue; }
      if (k === 'policy') { sawPolicy = a.text; continue; }
      if (k === 'full') return R('risky', 'Mailbox is full (soft bounce)', extra);
      if (k === 'nouser') return R('invalid', 'Mailbox does not exist', extra);
      if (k === 'ok') {
        let catchAll = knownCatch;
        if (catchAll == null) { const b = r.rcpt[1]; catchAll = b ? classify(b.code, b.text) === 'ok' : null; if (catchAll != null && o.cache) o.cache.set(catchKey, catchAll); }
        if (catchAll) return R('catch_all', `Domain accepts every address (${domain})`, extra);
        if (catchAll == null) return R('risky', 'Accepted, but the domain could not be tested for catch-all', extra);
        if (riskyDom) return R('risky', `Mailbox accepted, but the domain looks risky (${domain})`, extra);
        return R('safe', `Mailbox confirmed on ${host}`, extra);
      }
    }
    // could not get a real answer from the mail servers
    if (o.hunterKey) { const h = await hunterVerify(o.hunterKey, e, o.fetcher); if (h) return R(h.verdict, h.detail, Object.assign(extra, { method: 'hunter' })); }
    if (sawPolicy) return R(riskyDom ? 'risky' : 'unknown', 'Their mail server refused the check (it blocks testers). The address may still be fine.', Object.assign(extra, { method: 'smtp', smtp: String(sawPolicy).slice(0, 160) }));
    if (sawTemp) return R('risky', 'Their mail server asked to try later (greylisting). Check again later.', Object.assign(extra, { method: 'smtp' }));
    if (last && last.error === 'no_connect') port25.ok = null; // re-test port 25 next time
    return R(riskyDom ? 'risky' : 'unknown', 'Their mail servers did not answer', extra);
  }
  // port 25 closed here: Hunter.io if there is a key, otherwise a domain-only answer
  if (o.hunterKey) { const h = await hunterVerify(o.hunterKey, e, o.fetcher); if (h) return R(h.verdict, h.detail, Object.assign(extra, { method: 'hunter' })); }
  if (riskyDom) return R('risky', `Domain takes email but looks risky (${domain}); the mailbox could not be tested from this server`, extra);
  return R('unknown', 'Domain takes email; the mailbox itself could not be tested from this server', Object.assign(extra, { domain_ok: true }));
}

// older checks (before Task 62) stored verified / failed / unknown
function normalize(v) {
  if (!v) return null;
  if (VERDICTS.includes(v.status)) return v;
  const map = { verified: 'unknown', failed: 'invalid', unknown: 'unknown', pending: 'unknown' };
  const st = map[v.status] || 'unknown';
  return Object.assign({}, v, { status: st, verdict: st, score: SCORES[st], legacy: v.status, reason: v.status === 'verified' ? 'Old domain-only check. Check again for a mailbox test.' : v.reason });
}

module.exports = { verify, normalize, canSmtp, SCORES, VERDICTS, SENDABLE, BAD, _t: { validFormat, isDisposable, isToxic, isRiskyDomain, classify, smtpSession, mxOf }, _port25: () => port25 };
