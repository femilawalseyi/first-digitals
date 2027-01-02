'use strict';
// ============================================================
// First Digitals Leads System (Task 59): lead management + email outreach, built after the Leadash spec.
//
// Who can get in
//   - Admin: signed in to /admin AND has typed the 6-digit code (same code as the private training page).
//     4 wrong tries lock it for 15 minutes. An unlock lasts 12 hours on that device (or until "Lock now").
//   - Workers: only the ones the admin allows (Settings -> Worker access). No code. Full access, except the
//     Settings page. Nobody, not even the admin, can read an inbox password back.
//   - The admin's own AI: header X-Leads-Key. Creating a campaign, enrolling leads and starting a campaign
//     become Approvals that wait for the admin. The AI cannot delete things or touch Settings.
//
// Sending (no outside service): each inbox is a mailbox + App Password, sent over SMTP, replies read over IMAP.
// The engine runs in small "ticks": whenever the site gets traffic (at most once a minute), when the Leads
// System is open, and from an optional free cron link (Settings). It respects the send window in the
// campaign's time zone, the daily cap, random 30-120 s gaps per inbox, one inbox per lead, stop on reply,
// bounces and unsubscribes.
//
// Data lives in the store under `fdLeads` (each lead, campaign, send... is its own database row).
//
// Task 61: every worker the admin lets in gets THEIR OWN Leads System (store `fdLeadsW[workerId]`, same
// shape as `fdLeads`): own leads, inboxes, campaigns, research and AI key. The admin's stays in `fdLeads`.
// The admin can open any worker's one read-only (header X-FDL-Space). Which space a request works on is
// kept in AsyncLocalStorage, so G()/W() below always read/write the right one.
// Also: Research (fd-scout.js), 15 email looks + "no design" (fd-mail-designs.js), MCP server (fd-mcp.js).
// ============================================================
const crypto = require('crypto');
const tls = require('tls');
const net = require('net');
const dns = require('dns').promises;
const IM = require('./mail-sync.js');
const { AsyncLocalStorage } = require('async_hooks');
const DESIGNS = require('./fd-mail-designs.js');
const SPACE = new AsyncLocalStorage();
const curSpace = () => SPACE.getStore() || 'admin';

const DAY = 86400000;
// tests only: FDL_TEST_SCALE=0.001 shrinks waits, gaps and check intervals (never set in production)
const TS = (() => { const v = Number(process.env.FDL_TEST_SCALE); return v > 0 && v < 1 ? v : 1; })();
const CODE_HASH = 'e653e26aa86fd6e6ba9e7a4eb4bb6cd89d64ab693866f5bac65472c305f75359'; // the 6-digit code, hashed (same as the training page)
const UNLOCK_MS = 12 * 3600000;
const MAX_LEADS = 20000; // keeps the store (and every save) a sensible size
const MAX_LEADS_WORKER = 5000; // each worker's own Leads System
const maxLeads = () => (curSpace() === 'admin' ? MAX_LEADS : MAX_LEADS_WORKER);
const CAP = { sent: 5000, replies: 3000, activity: 300, actions: 300, body: 3000, jobs: 30 };
const STD = ['first_name', 'last_name', 'email', 'company', 'title'];
const CUSTOM_KEYS = ['subject_line', 'opener', 'follow_up_subject', 'follow_up_line', 'third_follow_up_subject', 'third_follow_up_line', 'coaching_type', 'niche', 'buying_signal_score', 'research_notes'];
const LEAD_STATUS = ['new', 'enrolled', 'sent', 'replied', 'bounced', 'unsubscribed', 'paused'];
const CATS = ['interested', 'not_interested', 'question', 'unsubscribe', 'auto_reply', 'other'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const PRESETS = {
  gmail: { smtp_host: 'smtp.gmail.com', smtp_port: 465, smtp_security: 'ssl', imap_host: 'imap.gmail.com', imap_port: 993 },
  outlook: { smtp_host: 'smtp-mail.outlook.com', smtp_port: 587, smtp_security: 'starttls', imap_host: 'outlook.office365.com', imap_port: 993 },
  zoho: { smtp_host: 'smtp.zoho.com', smtp_port: 465, smtp_security: 'ssl', imap_host: 'imap.zoho.com', imap_port: 993 },
  other: {}
};
const DISPOSABLE = new Set(['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'sharklasers.com', 'maildrop.cc', 'throwawaymail.com', 'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'tempail.com', 'moakt.com']);
const ROLE = /^(info|admin|support|sales|contact|hello|office|team|help|billing|noreply|no-reply|enquiries|inquiries|marketing|webmaster|postmaster|abuse|hr|jobs|careers|accounts|service|mail)@/i;

const iso = (t) => new Date(t == null ? Date.now() : t).toISOString();
const uid = () => crypto.randomUUID();
const str = (v, n = 300) => String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, n);
const isEmail = (v) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(String(v || ''));
const lc = (v) => String(v || '').trim().toLowerCase();
const slug = (k) => String(k || '').trim().toLowerCase().replace(/^custom:/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const clamp = (n, a, b, def) => { n = Number(n); return Number.isFinite(n) ? Math.min(b, Math.max(a, Math.round(n))) : def; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
function safeEq(a, b) { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); }
function kdf(secret, salt) { return crypto.scryptSync(String(secret), salt, 32); }

function emptyL() { return { v: 1, leads: [], lists: [], inboxes: [], campaigns: [], enrollments: [], sent: [], replies: [], actions: [], jobs: [], activity: [], access: {}, aiKey: null, lock: { fails: 0, until: 0 }, engine: {}, origin: '', brand: {}, scout: { runs: [], keys: {} }, audience: { icp: {}, fields: [], segments: [] }, myLock: null }; }
function normL(x) {
  x = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const e = emptyL();
  for (const k of Object.keys(e)) { if (x[k] == null || (Array.isArray(e[k]) && !Array.isArray(x[k]))) x[k] = e[k]; }
  if (!x.lock || typeof x.lock !== 'object') x.lock = { fails: 0, until: 0 };
  if (!x.engine || typeof x.engine !== 'object') x.engine = {};
  if (!x.access || typeof x.access !== 'object' || Array.isArray(x.access)) x.access = {};
  if (!x.brand || typeof x.brand !== 'object' || Array.isArray(x.brand)) x.brand = {};
  if (!x.scout || typeof x.scout !== 'object') x.scout = { runs: [], keys: {} };
  if (!Array.isArray(x.scout.runs)) x.scout.runs = [];
  if (!x.scout.keys || typeof x.scout.keys !== 'object') x.scout.keys = {};
  if (!x.audience || typeof x.audience !== 'object' || Array.isArray(x.audience)) x.audience = { icp: {}, fields: [], segments: [] };
  return x;
}
const EMPTY = Object.freeze(emptyL());
function rawSpace(s, id) { if (!s) return null; if (id === 'admin') return s.fdLeads; const m = s.fdLeadsW; return m && typeof m === 'object' && !Array.isArray(m) ? m[id] : null; }
const view = (x) => (x && typeof x === 'object' && Array.isArray(x.leads) ? Object.assign({}, EMPTY, x, { scout: x.scout && Array.isArray(x.scout.runs) ? x.scout : { runs: [], keys: {} }, brand: x.brand || {} }) : emptyL());
// read-only view of the current space (never writes into the shared store copy)
function G(s) { return view(rawSpace(s, curSpace())); }
// for edits inside mutateStore (current space)
function W(st) {
  const id = curSpace();
  if (id === 'admin') { st.fdLeads = normL(st.fdLeads); return st.fdLeads; }
  if (!st.fdLeadsW || typeof st.fdLeadsW !== 'object' || Array.isArray(st.fdLeadsW)) st.fdLeadsW = {};
  st.fdLeadsW[id] = normL(st.fdLeadsW[id]); return st.fdLeadsW[id];
}
// the admin's space: also holds what is shared (worker access, the code lock, the site address)
function GA(s) { return view(s && s.fdLeads); }
function WA(st) { st.fdLeads = normL(st.fdLeads); return st.fdLeads; }
const workerSpaces = (s) => Object.keys((s && s.fdLeadsW && typeof s.fdLeadsW === 'object' && !Array.isArray(s.fdLeadsW)) ? s.fdLeadsW : {});

// ---------- time zones ----------
// one formatter per zone, made once: building them is slow and the send window is checked very often
const TZF = new Map();
function tzFormatter(tz) {
  const k = String(tz || '');
  if (TZF.has(k)) return TZF.get(k);
  let f = null;
  try { f = new Intl.DateTimeFormat('en-US', { timeZone: k, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (_) { f = null; }
  if (TZF.size > 500) TZF.clear();
  TZF.set(k, f); return f;
}
function validTz(tz) { return !!(tz && tzFormatter(tz)); }
function tzParts(tz, ms) {
  const f = tzFormatter(tz) || tzFormatter('UTC');
  const p = {}; f.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
  const hh = p.hour === '24' ? '00' : p.hour;
  return { wd: String(p.weekday || '').slice(0, 3).toLowerCase(), day: `${p.year}-${p.month}-${p.day}`, hm: `${hh}:${p.minute}` };
}
function inWindow(c, ms) {
  const p = tzParts(c.timezone, ms);
  if (!(c.send_days || []).includes(p.wd)) return false;
  const a = c.send_start_time || '09:00'; const b = c.send_end_time || '17:00';
  return a <= b ? p.hm >= a && p.hm < b : p.hm >= a || p.hm < b; // a window may run past midnight
}
function nextWindow(c, ms) {
  if (inWindow(c, ms)) return ms;
  let t = Math.ceil(ms / 300000) * 300000;
  for (let i = 0; i < 8 * 288; i++, t += 300000) if (inWindow(c, t)) return t;
  return null;
}

// ---------- merge fields ----------
const MERGE = /\{\{\s*([a-zA-Z0-9_:.\-]+)\s*(?:\|([^}]*))?\}\}/g;
function fieldsUsed(tpl) { const out = []; String(tpl || '').replace(MERGE, (m, k, fb) => { out.push({ key: k, fallback: fb != null }); return m; }); return out; }
function weekdayName(t) { return t ? new Date(t).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) : ''; }
function mergeValue(key, ctx) {
  const lead = ctx.lead || {}; const k = key.toLowerCase();
  if (k.startsWith('custom:')) { const v = (lead.custom || {})[slug(k.slice(7))]; return v == null ? '' : String(v); }
  const ib = ctx.inbox || {};
  const std = {
    first_name: lead.first_name, last_name: lead.last_name, full_name: [lead.first_name, lead.last_name].filter(Boolean).join(' '), email: lead.email, company: lead.company, title: lead.title,
    sender_name: ib.display_name, sender_first_name: String(ib.display_name || '').split(/\s+/)[0], sender_email: ib.email_address, unsubscribe_link: ctx.unsub || ''
  };
  if (Object.prototype.hasOwnProperty.call(std, k)) return std[k] == null ? '' : String(std[k]);
  const jm = k.match(/^(email_(\d+)|last_email)\.(subject|body|sent_day|sent_date)$/);
  if (jm) {
    const hist = ctx.history || [];
    const e = jm[1] === 'last_email' ? hist[hist.length - 1] : hist[Number(jm[2]) - 1];
    if (!e) return '';
    if (jm[3] === 'subject') return e.subject || ''; if (jm[3] === 'body') return e.body || '';
    if (jm[3] === 'sent_day') return weekdayName(e.sent_at);
    return e.sent_at ? new Date(e.sent_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
  }
  const fx = ctx.fields; if (fx && Object.prototype.hasOwnProperty.call(fx, k)) { const v = (lead.custom || {})[k]; return v != null && String(v).trim() ? String(v) : String(fx[k] || ''); }
  return null; // unknown field
}
function render(tpl, ctx) {
  const missing = []; const unknown = [];
  let out = String(tpl || '').replace(MERGE, (m, key, fb) => {
    const v = mergeValue(key, ctx);
    if (v == null) { unknown.push(key); return fb != null ? fb : ''; }
    if (!String(v).trim()) { if (fb != null) return fb; missing.push(key); return ''; }
    return v;
  });
  out = out.replace(/[ \t]+([,.!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: out, missing, unknown };
}
// never send an email that still has a template left in it
function badLeftover(text) {
  if (/\{\{|\}\}/.test(text)) return 'a {{merge field}} was left in the text';
  if (/\[[^\]\n]{0,40}\b(name|company|insert|placeholder|first|last|title|niche|link|personali[sz]e\w*|opener|subject|city|your)\b[^\]\n]{0,40}\]/i.test(text)) return 'a [bracketed placeholder] was left in the text';
  if (/\[[A-Z][A-Z0-9 _-]{2,40}\]/.test(text)) return 'a [PLACEHOLDER] was left in the text';
  return '';
}

// ---------- reply sorting ----------
function categorize(subject, text, autoHeader) {
  const s = lc(subject); const t = lc(text).slice(0, 1500);
  if (autoHeader || /^(auto(matic)?[ -]?reply|out of (the )?office|ooo\b|away from|on vacation|on leave|i am away|automatische)/.test(s) || /\b(out of (the )?office|i am currently away|i'm currently away|i will be back|auto-?reply|limited access to (my )?email|on (annual )?leave until)\b/.test(t.slice(0, 400))) return 'auto_reply';
  if (/\b(unsubscribe|remove me|take me off|stop (emailing|contacting|sending)|do not (contact|email)|don't (contact|email)|opt[ -]?out)\b/.test(t)) return 'unsubscribe';
  if (/\b(not interested|no thanks|no thank you|not a (good )?fit|we're good|we are good|not right now|not at this time|pass on this|no need|not for us|we already have)\b/.test(t)) return 'not_interested';
  if (/\b(interested|sounds (good|great|interesting)|let's (talk|chat|do it)|let us talk|book a call|schedule|happy to (chat|talk)|tell me more|send (me )?(more|details|info|pricing)|what are your (rates|prices)|how much|yes please|count me in|love to|i'd like|i would like)\b/.test(t)) return 'interested';
  if (/\?/.test(t)) return 'question';
  return 'other';
}

// ---------- CSV ----------
function parseCsv(text) {
  const rows = []; let row = []; let f = ''; let q = false; const s = String(text || '').replace(/^\uFEFF/, '');
  // Excel in many countries saves with ; (or tabs): use whatever the first line is split by
  const first = s.split(/\r?\n/, 1)[0] || ''; const cnt = (ch) => first.split(ch).length - 1;
  const sep = cnt(',') ? (cnt(';') > cnt(',') ? ';' : cnt('\t') > cnt(',') ? '\t' : ',') : cnt(';') ? ';' : cnt('\t') ? '\t' : ',';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; }
    else f += c;
  }
  row.push(f); if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}
const csvCell = (v) => { const x = String(v == null ? '' : v); return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
const HEAD_MAP = {
  first_name: ['first name', 'firstname', 'first', 'given name', 'first_name', 'fname'], last_name: ['last name', 'lastname', 'last', 'surname', 'family name', 'last_name', 'lname'],
  full_name: ['name', 'full name', 'fullname', 'full_name', 'contact name'], email: ['email', 'email address', 'e-mail', 'mail', 'email_address', 'work email'],
  company: ['company', 'company name', 'organization', 'organisation', 'business', 'company_name', 'brand'], title: ['title', 'role', 'job title', 'position', 'job_title', 'title/role']
};
function mapHeader(h) {
  const k = lc(h).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const k2 = k.replace(/\be mail\b/g, 'email');
  for (const [f, list] of Object.entries(HEAD_MAP)) if (list.includes(k2) || list.map((x) => x.replace(/[_\-.]+/g, ' ')).includes(k2)) return f;
  for (const [f, list] of Object.entries(HEAD_MAP)) if (list.includes(k)) return f;
  return 'custom:' + slug(h);
}

// ---------- quoted-printable for plain text mail ----------
function qp(text) {
  const bytes = Buffer.from(String(text).replace(/\r?\n/g, '\r\n'), 'utf8'); let out = ''; let line = '';
  const push = (tok) => { if (line.length + tok.length > 75) { out += line + '=\r\n'; line = ''; } line += tok; };
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 13 && bytes[i + 1] === 10) { if (/[ \t]$/.test(line)) { const last = line.slice(-1); line = line.slice(0, -1) + (last === ' ' ? '=20' : '=09'); } out += line + '\r\n'; line = ''; i++; continue; }
    if ((b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 9) push(String.fromCharCode(b)); else push('=' + b.toString(16).toUpperCase().padStart(2, '0'));
  }
  return out + line;
}
const encH = (v) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=`);
const hval = (v) => String(v || '').replace(/[\r\n]+/g, ' ').trim();
function textToHtml(t) {
  const e = String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return e.split(/\n{2,}/).map((p) => '<p style="margin:0 0 14px">' + p.replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>') + '</p>').join('');
}

// ---------- a small SMTP client (SSL on 465, STARTTLS on 587; plain only for local tests) ----------
function smtpTalk(ib, pass, mail, o = {}) {
  return new Promise((resolve, reject) => {
    const host = ib.smtp_host; const port = Number(ib.smtp_port) || 465; const sec = ib.smtp_security || (port === 465 ? 'ssl' : 'starttls');
    const insecure = process.env.FDL_TLS_INSECURE === '1';
    if (sec === 'none' && process.env.FDL_ALLOW_PLAIN !== '1') return reject(Object.assign(new Error('This inbox needs SSL or STARTTLS.'), { kind: 'config' }));
    let sock; let buf = ''; let waiting = null; let lines = []; let done = false;
    const timer = setTimeout(() => fail(Object.assign(new Error('The mail server took too long to answer.'), { kind: 'temp' })), o.timeout || 20000);
    function fail(e) { if (done) return; done = true; clearTimeout(timer); try { sock.destroy(); } catch (_) {} reject(e); }
    function attach(sk) {
      sk.setEncoding('utf8');
      sk.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { lines.push(buf.slice(0, i)); buf = buf.slice(i + 2); } check(); });
      sk.on('error', (e) => fail(Object.assign(new Error('Could not reach the mail server: ' + e.message), { kind: 'temp' })));
    }
    function check() {
      if (!waiting) return;
      const end = lines.findIndex((l) => /^\d{3}(?: |$)/.test(l));
      if (end < 0) return;
      const got = lines.slice(0, end + 1); lines = lines.slice(end + 1);
      const w = waiting; waiting = null; w({ code: parseInt(got[end].slice(0, 3), 10), text: got.map((l) => l.slice(4)).join(' ') });
    }
    const reply = () => new Promise((r) => { waiting = r; check(); });
    const send = (line) => sock.write(line + '\r\n');
    async function step(line, ok, kind) {
      if (line != null) send(line);
      const r = await reply();
      if (!(Array.isArray(ok) ? ok : [ok]).includes(r.code)) {
        const e = new Error(`Mail server said ${r.code}: ${r.text.slice(0, 200)}`); e.code = r.code; e.kind = kind || (r.code >= 500 ? 'perm' : 'temp'); throw e;
      }
      return r;
    }
    async function run() {
      await step(null, 220);
      let ehlo = await step('EHLO first-digitals.app', 250);
      if (sec === 'starttls') {
        await step('STARTTLS', 220);
        sock.removeAllListeners('data'); buf = ''; lines = [];
        sock = tls.connect({ socket: sock, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: !insecure });
        attach(sock);
        await new Promise((r, j) => { sock.once('secureConnect', r); sock.once('error', j); });
        ehlo = await step('EHLO first-digitals.app', 250);
      }
      await step('AUTH LOGIN', 334, 'auth');
      await step(Buffer.from(ib.username || ib.email_address).toString('base64'), 334, 'auth');
      await step(Buffer.from(pass).toString('base64'), 235, 'auth');
      if (mail) {
        await step(`MAIL FROM:<${ib.email_address}>`, 250);
        try { await step(`RCPT TO:<${mail.to}>`, [250, 251]); } catch (e) { if (e.code >= 500) e.kind = 'recipient'; throw e; }
        await step('DATA', 354);
        const data = mail.raw.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
        await step(data + '\r\n.', 250);
      }
      send('QUIT'); done = true; clearTimeout(timer); setTimeout(() => { try { sock.end(); } catch (_) {} }, 30);
      resolve({ ok: true, ehlo: ehlo.text });
    }
    try {
      sock = sec === 'ssl' ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: !insecure }) : net.connect({ host, port });
      attach(sock);
    } catch (e) { return fail(e); }
    run().catch((e) => { if (e.kind === 'auth') e.message = 'The mail server refused the login. Check the email address and the App Password.'; fail(e); });
  });
}
function buildMail({ ib, to, toName, subject, text, html, inReplyTo, references, unsubUrl, inline }) {
  const domain = (ib.email_address.split('@')[1] || 'localhost').trim();
  const messageId = `${uid()}@${domain}`;
  const head = [
    `From: ${encH(hval(ib.display_name || ''))} <${ib.email_address}>`.replace(/^From:  </, 'From: <'),
    `To: ${toName ? encH(hval(toName)) + ' ' : ''}<${to}>`,
    `Subject: ${encH(hval(subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${messageId}>`,
    inReplyTo ? `In-Reply-To: <${inReplyTo}>` : null,
    references && references.length ? `References: ${references.map((r) => `<${r}>`).join(' ')}` : null,
    unsubUrl && /^https?:/i.test(unsubUrl) ? `List-Unsubscribe: <${unsubUrl}>, <mailto:${ib.email_address}?subject=unsubscribe>` : `List-Unsubscribe: <mailto:${ib.email_address}?subject=unsubscribe>`,
    unsubUrl && /^https?:/i.test(unsubUrl) ? 'List-Unsubscribe-Post: List-Unsubscribe=One-Click' : null,
    'MIME-Version: 1.0'
  ].filter(Boolean);
  let body;
  if (html) {
    const b = 'fdl_' + crypto.randomBytes(10).toString('hex');
    head.push(`Content-Type: multipart/alternative; boundary="${b}"`);
    const htmlPart = ['Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', qp(html)];
    let second = htmlPart;
    if (Array.isArray(inline) && inline.length) { // multipart/related: the html + its pictures (cid:)
      const r = 'fdr_' + crypto.randomBytes(10).toString('hex');
      second = [`Content-Type: multipart/related; boundary="${r}"`, '', `--${r}`].concat(htmlPart);
      inline.forEach((im) => { second = second.concat([`--${r}`, `Content-Type: ${im.type}`, 'Content-Transfer-Encoding: base64', `Content-ID: <${im.cid}>`, `Content-Disposition: inline; filename="${im.name || 'image'}"`, '', String(im.b64).replace(/(.{76})/g, '$1\r\n')]); });
      second = second.concat([`--${r}--`]);
    }
    body = [`--${b}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable', '', qp(text), `--${b}`].concat(second, [`--${b}--`, '']).join('\r\n');
  } else {
    head.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: quoted-printable');
    body = qp(text) + '\r\n';
  }
  return { raw: head.join('\r\n') + '\r\n\r\n' + body, messageId };
}

// ---------- email check (Task 62): our own Leadash-style checker, see fd-verify.js ----------
async function withTimeout(p, ms) { let t; try { return await Promise.race([p, new Promise((_, j) => { t = setTimeout(() => j(new Error('timeout')), ms); })]); } finally { clearTimeout(t); } }
const VER = require('./fd-verify.js');
// verdicts: safe 95, catch_all 55, risky 40, invalid 5, dangerous / disposable / unknown 0
async function verifyEmail(email, cache, opts) { return VER.verify(email, Object.assign({ cache: cache || new Map() }, opts || {})); }
const vCounts = (L) => { const c = { safe: 0, catch_all: 0, risky: 0, invalid: 0, dangerous: 0, disposable: 0, unknown: 0, unchecked: 0 }; L.forEach((l) => { const v = vStatus(l); c[v] = (c[v] || 0) + 1; }); return c; };
const vStatus = (l) => { const v = l && l.verification; return v ? VER.normalize(v).status : 'unchecked'; };
const VEXP = { verified: ['safe'], valid: ['safe'], failed: ['invalid', 'dangerous', 'disposable'], bad: ['invalid', 'dangerous', 'disposable'], good: ['safe', 'catch_all'], ok: ['safe', 'catch_all'], sendable: ['safe', 'catch_all', 'risky'], checked: ['safe', 'catch_all', 'risky', 'invalid', 'dangerous', 'disposable', 'unknown'] };

module.exports = function fdLeads(app, d) {
  const { readStore, mutateStore, wrap, isAdmin, push, SESSION_SECRET } = d;
  const secret = SESSION_SECRET || 'first-digitals';
  const hm = (v) => crypto.createHmac('sha256', secret).update(String(v)).digest('hex');
  const passKey = crypto.createHash('sha256').update('fd-leads-mail-v1::' + (process.env.MAIL_SECRET || secret)).digest();
  function enc(plain) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', passKey, iv); const e = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]); return [iv.toString('base64'), c.getAuthTag().toString('base64'), e.toString('base64')].join('.'); }
  function dec(p) { try { const [iv, tag, e] = String(p || '').split('.'); const x = crypto.createDecipheriv('aes-256-gcm', passKey, Buffer.from(iv, 'base64')); x.setAuthTag(Buffer.from(tag, 'base64')); return Buffer.concat([x.update(Buffer.from(e, 'base64')), x.final()]).toString('utf8'); } catch (_) { return ''; } }
  const keepAlive = (p) => { try { const c = globalThis[Symbol.for('@vercel/request-context')]; const ctx = c && c.get && c.get(); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve(p).catch(() => 0)); } catch (_) {} return p; };
  const noStore = (res) => res.setHeader('Cache-Control', 'no-store');
  const cookies = (req) => { const o = {}; String(req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; };
  const codeOk = (code) => { const c = String(code || '').trim(); if (!/^\d{6}$/.test(c)) return false; const own = process.env.LEADS_CODE || process.env.LEARN_CODE; const want = own ? kdf(String(own), 'fd-learn-code-v1') : Buffer.from(CODE_HASH, 'hex'); return crypto.timingSafeEqual(kdf(c, 'fd-learn-code-v1'), want); };
  const unlockSig = (exp) => hm('fdl-unlock:' + exp);
  const unlocked = (req) => { const [exp, sig] = String(cookies(req).fd_fdl || '').split('.'); return !!exp && Number(exp) > Date.now() && safeEq(sig, unlockSig(exp)); };
  const originOf = (req) => { const h = req.headers['x-forwarded-host'] || req.headers.host; const p = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http'); return h ? `${String(p).split(',')[0]}://${String(h).split(',')[0]}` : ''; };
  let originCache = '';
  const baseUrl = (F) => (process.env.PUBLIC_URL || (F && F.origin) || originCache || 'https://first-digitals.vercel.app').replace(/\/+$/, '');
  const aiFails = new Map();

  async function who(req) {
    const key = String(req.headers['x-leads-key'] || '').trim() || (String(req.headers.authorization || '').match(/^Bearer\s+(fdl_\S+)/) || [])[1] || '';
    if (key) {
      const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
      const f = aiFails.get(ip); if (f && f.n >= 10 && Date.now() - f.at < 15 * 60000) return { bad: 'Too many wrong keys. Try again in 15 minutes.', code: 429 };
      const s = await readStore(); const A = GA(s).aiKey; const h = sha(key);
      if (A && A.hash && safeEq(h, A.hash)) return { kind: 'ai', id: 'ai', name: A.name || 'AI assistant', space: 'admin', owner: 'admin', ownerName: 'Admin', view: viewOf(req) };
      for (const wid of workerSpaces(s)) { // a worker's own AI key works on that worker's own Leads System only
        const K = (s.fdLeadsW[wid] || {}).aiKey;
        if (K && K.hash && safeEq(h, K.hash)) {
          const w = ((s.team && s.team.workers) || []).find((x) => x.id === wid);
          if (!w || w.status !== 'active' || !GA(s).access[wid]) return { bad: 'This Leads System is switched off by the admin.', code: 403 };
          return { kind: 'ai', id: 'ai', name: K.name || 'AI assistant', space: wid, owner: wid, ownerName: w.name };
        }
      }
      aiFails.set(ip, { n: (f && Date.now() - f.at < 15 * 60000 ? f.n : 0) + 1, at: Date.now() });
      return { bad: 'Wrong Leads key.', code: 401 };
    }
    if (isAdmin(req)) return { kind: 'admin', id: 'admin', name: 'Admin', locked: !unlocked(req), space: 'admin', owner: 'admin', view: viewOf(req) };
    const cw = app.locals.fdCurrentWorker;
    if (cw) { const { s, w } = await cw(req); if (w && w.status === 'active') { const L = (rawSpace(s, w.id) || {}).myLock; return { kind: 'worker', id: w.id, name: w.name, denied: !GA(s).access[w.id], space: w.id, owner: w.id, locked: !!(L && L.hash) && !wUnlocked(req, w.id, L.hash) }; } }
    return null;
  }
  const wSig = (wid, exp, hash) => hm('fdlw:' + wid + ':' + exp + ':' + String(hash).slice(0, 16));
  const wUnlocked = (req, wid, hash) => { const [id, exp, sig] = String(cookies(req).fd_fdlw || '').split('.'); return id === wid && !!exp && Number(exp) > Date.now() && safeEq(sig, wSig(wid, exp, hash)); };
  const wLockHash = (wid, code) => kdf(String(code), 'fd-wlock-v1:' + wid).toString('hex');
  const wCookie = (req, wid, hash) => { const exp = Date.now() + UNLOCK_MS; return `fd_fdlw=${wid}.${exp}.${wSig(wid, exp, hash)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${UNLOCK_MS / 1000}${req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`; };
  // the admin (or the admin's AI) looking at a worker's own Leads System
  function viewOf(req) { const v = String(req.headers['x-fdl-space'] || (req.query && req.query.space) || '').trim(); return v && v !== 'admin' ? v.slice(0, 80) : ''; }
  // opt: admin (admin only), human (not the AI)
  function gate(fn, opt = {}) {
    return wrap(async (req, res) => {
      noStore(res);
      let u = await who(req);
      if (!u) return res.status(401).json({ error: 'Please sign in.' });
      if (u.bad) return res.status(u.code).json({ error: u.bad });
      if ((u.kind === 'admin' || u.kind === 'worker') && u.locked) return res.status(423).json({ error: 'Type your 6-digit code to open the Leads System.', locked: true });
      if (u.kind === 'worker' && u.denied) return res.status(403).json({ error: 'The admin has not given you access to the Leads System.', denied: true });
      if (opt.admin && u.kind !== 'admin') return res.status(403).json({ error: 'Only the admin can do this.' });
      if (opt.human && u.kind === 'ai') return res.status(403).json({ error: 'Your AI cannot do this. Ask the owner to do it in the Leads System.' });
      if (u.kind === 'admin') { const o = originOf(req); if (o && /^https:/.test(o)) { originCache = o; const s = await readStore(); if (GA(s).origin !== o) mutateStore((st) => { WA(st).origin = o; }).catch(() => {}); } }
      let space = u.space || 'admin';
      if (u.view) {
        if (u.owner !== 'admin') return res.status(403).json({ error: 'Only the admin can open someone else\'s Leads System.' });
        const s = await readStore(); const w = ((s.team && s.team.workers) || []).find((x) => x.id === u.view);
        if (!w) return res.status(404).json({ error: 'That worker was not found.' });
        if (req.method !== 'GET' && !opt.viewOk) return res.status(403).json({ error: `You are viewing ${w.name}'s Leads System. It is read-only: they run it themselves.`, view_only: true });
        space = w.id; u = Object.assign({}, u, { viewing: w.id, viewingName: w.name });
      }
      if (opt.mine && u.view) return res.status(403).json({ error: 'Open your own Leads System for this.' });
      req.u = u;
      return SPACE.run(space, () => fn(req, res, u));
    });
  }
  const B = '/api/fdl';
  function act(F, u, text) { F.activity.unshift({ id: uid(), at: iso(), by: u ? u.name : 'System', kind: u ? u.kind : 'system', text: str(text, 300) }); if (F.activity.length > CAP.activity) F.activity.length = CAP.activity; }
  const bad = (res, msg, code = 400, extra) => res.status(code).json(Object.assign({ error: msg }, extra || {}));

  // ---------- views ----------
  function leadView(F, l, full) {
    const en = F.enrollments.find((e) => e.lead_id === l.id && (e.status === 'active' || e.status === 'pending')) || F.enrollments.filter((e) => e.lead_id === l.id).slice(-1)[0];
    const c = en && F.campaigns.find((x) => x.id === en.campaign_id); const ib = en && F.inboxes.find((x) => x.id === en.inbox_id);
    const v = {
      id: l.id, first_name: l.first_name, last_name: l.last_name, email: l.email, company: l.company, title: l.title, status: l.status, current_step: l.current_step || 0,
      last_email_sent_at: l.last_email_sent_at || null, stopped_reason: l.stopped_reason || null, created_at: l.created_at, updated_at: l.updated_at,
      assigned_campaign_id: en ? en.campaign_id : null, assigned_campaign: c ? c.name : '', assigned_inbox_id: en ? en.inbox_id : null, assigned_inbox: ib ? ib.email_address : '',
      list_ids: l.list_ids || [], verification: l.verification ? VER.normalize(l.verification) : null, verification_status: vStatus(l), verification_score: l.verification ? VER.normalize(l.verification).score : null, verified_at: l.verification ? l.verification.checked_at || null : null, verification_detail: l.verification ? VER.normalize(l.verification).reason || '' : '', custom_fields: Object.assign({}, l.custom || {})
    };
    if (full) {
      v.enrollments = F.enrollments.filter((e) => e.lead_id === l.id).map((e) => ({ id: e.id, campaign_id: e.campaign_id, campaign: (F.campaigns.find((x) => x.id === e.campaign_id) || {}).name || '(deleted)', inbox: (F.inboxes.find((x) => x.id === e.inbox_id) || {}).email_address || '', status: e.status, current_step: e.current_step || 0, enrolled_at: e.enrolled_at, last_step_sent_at: e.last_step_sent_at, next_send_at: e.next_send_at, stopped_reason: e.stopped_reason || null, history: e.history || [] }));
      v.sent = F.sent.filter((x) => x.lead_id === l.id).map(sentView);
      v.replies = F.replies.filter((x) => x.lead_id === l.id);
    }
    return v;
  }
  function sentView(x) { return { id: x.id, lead_id: x.lead_id, campaign_id: x.campaign_id, inbox_id: x.inbox_id, step_number: x.step_number, variant: x.variant || 'A', subject: x.subject, body: x.body, status: x.status, error: x.error || '', sent_at: x.sent_at, message_id: x.message_id || null, opened_at: x.opened_at || null, opens: x.opens || 0, clicked_at: x.clicked_at || null, clicks: x.clicks || 0, manual: !!x.manual, by: x.by || '' }; }
  function inboxView(F, ib, todayKey) {
    const dayKey = todayKey || tzParts('UTC', Date.now()).day;
    return {
      id: ib.id, email_address: ib.email_address, display_name: ib.display_name, provider: ib.provider, status: ib.status, health_state: ib.health_state || 'unknown', can_send_campaigns: !!ib.can_send_campaigns,
      can_read_replies: ib.can_read_replies !== false && !!ib.imap_host, last_checked_at: ib.last_checked_at || null, last_error: ib.last_error || '', reply_error: ib.reply_error || '', reply_checked_at: ib.reply_checked_at || null,
      oauth_connected: false, connection: 'app_password', smtp_host: ib.smtp_host, smtp_port: ib.smtp_port, smtp_security: ib.smtp_security, imap_host: ib.imap_host, imap_port: ib.imap_port, username: ib.username || '',
      has_password: !!ib.passEnc, daily_limit: ib.daily_limit, sent_today: ib.day && ib.day.d === dayKey ? ib.day.n : 0, created_at: ib.created_at,
      campaigns: F.campaigns.filter((c) => (c.inbox_ids || []).includes(ib.id)).map((c) => ({ id: c.id, name: c.name, status: c.status }))
    };
  }
  function campaignStats(F, c) {
    const en = F.enrollments.filter((e) => e.campaign_id === c.id);
    const sent = F.sent.filter((x) => x.campaign_id === c.id && x.status === 'sent');
    const reps = F.replies.filter((r) => r.campaign_id === c.id);
    const human = reps.filter((r) => !r.is_auto_reply);
    const uniq = (a) => new Set(a).size;
    const steps = {}; sent.forEach((x) => { const k = x.step_number; steps[k] = steps[k] || { sent: 0, opened: 0, clicked: 0, A: 0, B: 0 }; steps[k].sent++; steps[k][x.variant === 'B' ? 'B' : 'A']++; if (x.opened_at) steps[k].opened++; if (x.clicked_at) steps[k].clicked++; });
    const today = tzParts(c.timezone, Date.now()).day;
    return {
      enrolled: en.length, active: en.filter((e) => e.status === 'active').length, pending: en.filter((e) => e.status === 'pending').length, completed: en.filter((e) => e.status === 'completed').length, stopped: en.filter((e) => e.status === 'stopped').length,
      sent: sent.length, contacted: uniq(sent.map((x) => x.lead_id)), opened: uniq(sent.filter((x) => x.opened_at).map((x) => x.lead_id)), clicked: uniq(sent.filter((x) => x.clicked_at).map((x) => x.lead_id)),
      replied: uniq(human.map((r) => r.lead_id)), interested: uniq(human.filter((r) => r.category === 'interested').map((r) => r.lead_id)), auto_replies: reps.length - human.length,
      bounced: en.filter((e) => e.stopped_reason === 'bounced').length, unsubscribed: en.filter((e) => e.stopped_reason === 'unsubscribed').length, failed: F.sent.filter((x) => x.campaign_id === c.id && x.status === 'failed').length,
      sent_today: c.day && c.day.d === today ? c.day.n : 0, daily_cap: c.daily_cap, by_step: steps
    };
  }
  function campaignView(F, c, full) {
    const v = Object.assign({}, c); delete v.day;
    v.stats = campaignStats(F, c);
    const now = Date.now();
    v.in_window = inWindow(c, now);
    const nw = c.status === 'active' ? nextWindow(c, now) : null; v.next_window_at = nw && nw > now ? iso(nw) : null;
    v.inboxes = (c.inbox_ids || []).map((id) => F.inboxes.find((x) => x.id === id)).filter(Boolean).map((ib) => ({ id: ib.id, email_address: ib.email_address, health_state: ib.health_state, can_send_campaigns: !!ib.can_send_campaigns, status: ib.status }));
    v.lists = (c.list_ids || []).map((id) => F.lists.find((x) => x.id === id)).filter(Boolean).map((l) => ({ id: l.id, name: l.name }));
    if (full) {
      v.warnings = startWarnings(F, c);
      v.recent_replies = F.replies.filter((r) => r.campaign_id === c.id).slice(-30).reverse();
    }
    return v;
  }
  const listCount = (F, id) => F.leads.reduce((n, l) => n + ((l.list_ids || []).includes(id) ? 1 : 0), 0);

  // ---------- leads ----------
  function cleanCustom(obj, prev, replace) {
    const out = replace ? {} : Object.assign({}, prev || {});
    Object.entries(obj && typeof obj === 'object' ? obj : {}).slice(0, 80).forEach(([k, v]) => {
      const key = slug(k); if (!key) return;
      if (v === null) { delete out[key]; return; }
      if (key === 'buying_signal_score') { out[key] = v === '' ? '' : clamp(v, 0, 100, ''); return; }
      out[key] = str(v, 6000);
    });
    return out;
  }
  function newLead(b, u) {
    const t = iso();
    return { id: uid(), first_name: str(b.first_name, 80), last_name: str(b.last_name, 80), email: lc(b.email).slice(0, 200), company: str(b.company, 160), title: str(b.title || b.role, 160), status: 'new', current_step: 0, last_email_sent_at: null, stopped_reason: null, list_ids: [], custom: cleanCustom(b.custom_fields || b.custom, {}), verification: null, created_at: t, updated_at: t, created_by: u ? u.name : '' };
  }
  function filterLeads(F, q) {
    if (q.segment) { const sg = ((F.audience || {}).segments || []).find((x) => x.id === q.segment); if (!sg) return []; const inSeg = new Set(filterLeads(F, sg.filters || {}).map((l) => l.id)); return filterLeads(F, Object.assign({}, q, { segment: '' })).filter((l) => inSeg.has(l.id)); }
    let L = F.leads;
    const term = lc(q.q || q.search || '');
    if (term) L = L.filter((l) => [l.first_name, l.last_name, l.email, l.company, l.title].some((v) => lc(v).includes(term)) || lc([l.first_name, l.last_name].join(' ')).includes(term));
    if (q.status) { const ss = String(q.status).split(','); L = L.filter((l) => ss.includes(l.status)); }
    if (q.list || q.list_id) { const id = q.list || q.list_id; L = id === 'none' ? L.filter((l) => !(l.list_ids || []).length) : L.filter((l) => (l.list_ids || []).includes(id)); }
    if (q.campaign || q.campaign_id) { const id = q.campaign || q.campaign_id; const set = new Set(F.enrollments.filter((e) => e.campaign_id === id).map((e) => e.lead_id)); L = L.filter((l) => set.has(l.id)); }
    if (q.inbox || q.inbox_id) { const id = q.inbox || q.inbox_id; const set = new Set(F.enrollments.filter((e) => e.inbox_id === id).map((e) => e.lead_id)); L = L.filter((l) => set.has(l.id)); }
    if (q.verify || q.verification_status) { const want = new Set(); String(q.verify || q.verification_status).split(',').forEach((x) => { x = x.trim(); (VEXP[x] || [x]).forEach((y) => want.add(y)); }); L = L.filter((l) => want.has(vStatus(l))); }
    if (q.location) { const t = lc(q.location); L = L.filter((l) => { const c = l.custom || {}; return lc([c.location, c.city, c.country, c.state].join(' ')).includes(t); }); }
    if (q.field) { const k = slug(q.field); const v = lc(q.value == null ? '*' : q.value); L = L.filter((l) => { const x = lc((l.custom || {})[k]); return v === '*' || v === '' ? !!x : x.includes(v); }); }
    if (q.personalized === 'yes' || q.personalized === 'no') { const y = q.personalized === 'yes'; L = L.filter((l) => !!String((l.custom || {}).first_line || '').trim() === y); }
    return L;
  }
  app.get([B + '/leads', B + '/leads/search'], gate(async (req, res) => {
    const s = await readStore(); const F = G(s);
    let L = filterLeads(F, req.query);
    const sort = String(req.query.sort || 'new');
    L = L.slice();
    if (sort === 'name') L.sort((a, b) => lc(a.first_name + a.last_name).localeCompare(lc(b.first_name + b.last_name)));
    else if (sort === 'company') L.sort((a, b) => lc(a.company).localeCompare(lc(b.company)));
    else if (sort === 'score') L.sort((a, b) => (Number((b.custom || {}).buying_signal_score) || 0) - (Number((a.custom || {}).buying_signal_score) || 0));
    else L.reverse();
    const per = clamp(req.query.per || req.query.limit, 1, 500, 50); const page = clamp(req.query.page, 1, 100000, 1);
    res.json({ total: L.length, page, per, leads: L.slice((page - 1) * per, page * per).map((l) => leadView(F, l)), all_ids: req.query.ids ? L.map((l) => l.id) : undefined });
  }));
  app.get(B + '/leads/export', gate(async (req, res) => {
    const s = await readStore(); const F = G(s);
    let L = filterLeads(F, req.query);
    if (req.query.ids) { const set = new Set(String(req.query.ids).split(',')); L = L.filter((l) => set.has(l.id)); }
    const views = L.map((l) => leadView(F, l));
    if (req.query.format === 'json') return res.json({ leads: views });
    const keys = []; const seen = new Set(); CUSTOM_KEYS.forEach((k) => { if (L.some((l) => (l.custom || {})[k] != null && (l.custom || {})[k] !== '')) { seen.add(k); keys.push(k); } });
    L.forEach((l) => Object.keys(l.custom || {}).forEach((k) => { if (!seen.has(k)) { seen.add(k); keys.push(k); } }));
    const listName = (id) => (F.lists.find((x) => x.id === id) || {}).name || '';
    const head = ['first_name', 'last_name', 'email', 'company', 'title', 'status', 'current_step', 'campaign', 'inbox', 'verification', 'lists', ...keys];
    const rows = [head.join(',')].concat(views.map((v) => [v.first_name, v.last_name, v.email, v.company, v.title, v.status, v.current_step, v.assigned_campaign, v.assigned_inbox, v.verification ? v.verification.status : '', v.list_ids.map(listName).join('; '), ...keys.map((k) => v.custom_fields[k])].map(csvCell).join(',')));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="first-digitals-leads-${iso().slice(0, 10)}.csv"`);
    res.send('\uFEFF' + rows.join('\r\n'));
  }));
  app.get(B + '/leads/:id', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const l = F.leads.find((x) => x.id === req.params.id);
    if (!l) return bad(res, 'Lead not found.', 404);
    res.json({ lead: leadView(F, l, true) });
  }));
  app.post(B + '/leads', gate(async (req, res, u) => {
    const b = req.body || {};
    if (!isEmail(b.email)) return bad(res, 'Add a valid email address.');
    let out = null; let dup = false;
    await mutateStore((st) => {
      const F = W(st); if (F.leads.some((l) => l.email === lc(b.email))) { dup = true; return; }
      if (F.leads.length >= maxLeads()) { dup = 'full'; return; }
      const l = newLead(b, u);
      if (b.list_id && F.lists.some((x) => x.id === b.list_id)) l.list_ids = [b.list_id];
      F.leads.push(l); act(F, u, `added lead ${l.email}`); out = leadView(F, l);
    });
    if (dup === 'full') return bad(res, 'The Leads System holds up to 20,000 leads. Delete old ones first.', 400);
    if (dup) return bad(res, 'A lead with this email already exists.', 409);
    res.json({ ok: true, lead: out });
  }));
  app.put(B + '/leads/:id', gate(async (req, res, u) => {
    const b = req.body || {}; let out = null; let err = '';
    await mutateStore((st) => {
      const F = W(st); const l = F.leads.find((x) => x.id === req.params.id); if (!l) { err = 'Lead not found.'; return; }
      if (b.email != null && lc(b.email) !== l.email) { if (!isEmail(b.email)) { err = 'That email address is not valid.'; return; } if (F.leads.some((x) => x.id !== l.id && x.email === lc(b.email))) { err = 'Another lead already has this email.'; return; } l.email = lc(b.email); l.verification = null; }
      ['first_name', 'last_name', 'company', 'title'].forEach((k) => { if (b[k] != null) l[k] = str(b[k], k === 'company' || k === 'title' ? 160 : 80); });
      if (b.role != null && b.title == null) l.title = str(b.role, 160);
      if (b.status != null && LEAD_STATUS.includes(b.status)) { l.status = b.status; if (b.status === 'paused') l.stopped_reason = 'manual'; }
      // custom fields: keys you leave out are KEPT (a partial update can never wipe the other fields); send null to remove a key
      if (b.custom_fields && typeof b.custom_fields === 'object') l.custom = cleanCustom(b.custom_fields, l.custom, b.replace_custom_fields === true);
      if (Array.isArray(b.list_ids)) l.list_ids = b.list_ids.filter((id) => F.lists.some((x) => x.id === id));
      l.updated_at = iso(); out = leadView(F, l, true);
    });
    if (err) return bad(res, err, err === 'Lead not found.' ? 404 : 400);
    res.json({ ok: true, lead: out });
  }));
  async function deleteLeads(ids, u) {
    const set = new Set(ids); let n = 0;
    await mutateStore((st) => {
      const F = W(st); const before = F.leads.length;
      F.leads = F.leads.filter((l) => !set.has(l.id)); n = before - F.leads.length;
      F.enrollments = F.enrollments.filter((e) => !set.has(e.lead_id));
      if (n) act(F, u, `deleted ${n} lead${n === 1 ? '' : 's'}`);
    });
    return n;
  }
  app.delete(B + '/leads/:id', gate(async (req, res, u) => { const n = await deleteLeads([req.params.id], u); if (!n) return bad(res, 'Lead not found.', 404); res.json({ ok: true }); }, { human: true }));
  app.post(B + '/leads/bulk-delete', gate(async (req, res, u) => { const ids = Array.isArray((req.body || {}).lead_ids) ? req.body.lead_ids : []; res.json({ ok: true, deleted: await deleteLeads(ids, u) }); }, { human: true }));

  // import: CSV text or a list of objects. dry_run shows how columns will be read without saving anything.
  app.post(B + '/leads/import', gate(async (req, res, u) => {
    const b = req.body || {};
    let records = [];
    let mapping = {};
    if (typeof b.csv === 'string' && b.csv.trim()) {
      const rows = parseCsv(b.csv); if (rows.length < 2) return bad(res, 'The file needs a header row and at least one lead.');
      const head = rows[0].map((h) => str(h, 80));
      head.forEach((h, i) => { mapping[i] = b.mapping && b.mapping[h] ? String(b.mapping[h]) : mapHeader(h); });
      if (!Object.values(mapping).includes('email')) return bad(res, 'No email column found. Name one column "email".', 400, { headers: head, mapping: head.map((h, i) => ({ column: h, field: mapping[i] })) });
      records = rows.slice(1).map((r) => { const o = { custom_fields: {} }; r.forEach((v, i) => { const f = mapping[i]; if (!f || f === 'skip') return; if (f.startsWith('custom:')) { if (String(v).trim() !== '') o.custom_fields[f.slice(7)] = v; } else o[f] = v; }); return o; });
      mapping = head.map((h, i) => ({ column: h, field: mapping[i] }));
    } else if (Array.isArray(b.leads)) {
      records = b.leads.map((x) => { const o = { custom_fields: Object.assign({}, x.custom_fields || x.custom || {}) }; Object.entries(x || {}).forEach(([k, v]) => { if (k === 'custom_fields' || k === 'custom') return; const f = mapHeader(k); if (f.startsWith('custom:')) o.custom_fields[f.slice(7)] = v; else o[f] = v; }); return o; });
    } else return bad(res, 'Send a CSV file or a list of leads.');
    if (records.length > 10000) return bad(res, 'Up to 10,000 leads per import.');
    records.forEach((o) => { if (o.full_name && !o.first_name) { const p = String(o.full_name).trim().split(/\s+/); o.first_name = p.shift() || ''; if (!o.last_name) o.last_name = p.join(' '); } delete o.full_name; });
    const update = b.update_existing !== false;
    const result = { created: 0, updated: 0, skipped: [], mapping, total: records.length, preview: records.slice(0, 5) };
    if (b.dry_run) {
      const s = await readStore(); const F = G(s); const have = new Set(F.leads.map((l) => l.email)); const seen = new Set();
      records.forEach((o, i) => { const e = lc(o.email); if (!isEmail(e)) result.skipped.push({ row: i + 2, email: o.email || '', reason: 'no valid email' }); else if (seen.has(e)) result.skipped.push({ row: i + 2, email: e, reason: 'duplicate in file' }); else { seen.add(e); have.has(e) ? result.updated++ : result.created++; } });
      result.skipped = result.skipped.slice(0, 50); return res.json(Object.assign({ dry_run: true }, result));
    }
    let listId = null;
    await mutateStore((st) => {
      const F = W(st);
      if (b.new_list_name) { const l = { id: uid(), name: str(b.new_list_name, 80), description: '', created_at: iso() }; F.lists.push(l); listId = l.id; }
      else if (b.list_id && F.lists.some((x) => x.id === b.list_id)) listId = b.list_id;
      const byEmail = new Map(F.leads.map((l) => [l.email, l])); const seen = new Set();
      records.forEach((o, i) => {
        const e = lc(o.email);
        if (!isEmail(e)) { result.skipped.push({ row: i + 2, email: o.email || '', reason: 'no valid email' }); return; }
        if (seen.has(e)) { result.skipped.push({ row: i + 2, email: e, reason: 'duplicate in file' }); return; }
        seen.add(e);
        let l = byEmail.get(e);
        if (l) {
          if (!update) { result.skipped.push({ row: i + 2, email: e, reason: 'already a lead' }); if (listId && !l.list_ids.includes(listId)) l.list_ids.push(listId); return; }
          ['first_name', 'last_name', 'company', 'title'].forEach((k) => { if (o[k] != null && String(o[k]).trim()) l[k] = str(o[k], 160); });
          l.custom = cleanCustom(o.custom_fields, l.custom); l.updated_at = iso(); result.updated++;
        } else if (F.leads.length >= maxLeads()) { result.skipped.push({ row: i + 2, email: e, reason: `the Leads System holds up to ${maxLeads().toLocaleString()} leads; delete old ones first` }); return; }
        else { l = newLead(o, u); F.leads.push(l); byEmail.set(e, l); result.created++; }
        l.list_ids = l.list_ids || [];
        if (listId && !l.list_ids.includes(listId)) l.list_ids.push(listId);
      });
      act(F, u, `imported leads: ${result.created} new, ${result.updated} updated${listId ? ' into "' + ((F.lists.find((x) => x.id === listId) || {}).name || '') + '"' : ''}`);
    });
    result.skipped = result.skipped.slice(0, 50); result.list_id = listId; delete result.preview;
    res.json(Object.assign({ ok: true }, result));
  }));
  // personalize: custom fields for many leads at once. Keys you leave out are kept (no accidental wipes).
  app.post(B + '/leads/personalize', gate(async (req, res, u) => {
    const list = Array.isArray((req.body || {}).leads) ? req.body.leads : [];
    if (!list.length) return bad(res, 'Send leads: [{ lead_id, custom_fields: {...} }].');
    if (list.length > 5000) return bad(res, 'Up to 5,000 leads at once.');
    const r = { updated: 0, not_found: [] };
    await mutateStore((st) => {
      const F = W(st); const byId = new Map(F.leads.map((l) => [l.id, l])); const byEmail = new Map(F.leads.map((l) => [l.email, l]));
      list.forEach((x) => { const l = byId.get(x.lead_id) || byEmail.get(lc(x.email)); if (!l) { r.not_found.push(x.lead_id || x.email || ''); return; } l.custom = cleanCustom(x.custom_fields || {}, l.custom, x.replace === true); l.updated_at = iso(); r.updated++; });
      act(F, u, `personalized ${r.updated} lead${r.updated === 1 ? '' : 's'}`);
    });
    r.not_found = r.not_found.slice(0, 50);
    res.json(Object.assign({ ok: true }, r));
  }));
  app.post(B + '/leads/:id/verify', gate(async (req, res, u) => {
    const s = await readStore(); const l = G(s).leads.find((x) => x.id === req.params.id);
    if (!l) return bad(res, 'Lead not found.', 404);
    const v = stamp(await withTimeout(verifyEmail(l.email, new Map(), verifyOpts(G(s))), 45000).catch(() => timeoutResult()), 'manual');
    await mutateStore((st) => { const x = W(st).leads.find((y) => y.id === l.id); if (x) x.verification = v; });
    res.json({ ok: true, verification: v });
  }));
  app.post(B + '/leads/verify', gate(async (req, res, u) => { // many leads: becomes a job
    const b = req.body || {}; let ids = Array.isArray(b.lead_ids) ? b.lead_ids : [];
    if (!ids.length && (b.all || b.filter || b.segment_id || b.list_id)) { const s = await readStore(); const F = G(s); const q = Object.assign({}, b.filter && typeof b.filter === 'object' ? b.filter : {}); if (b.segment_id) q.segment = String(b.segment_id); if (b.list_id) q.list = String(b.list_id); ids = filterLeads(F, q).map((l) => l.id); }
    if (!ids.length) return bad(res, 'Pick some leads to check first.');
    const job = await newJob(ids, u, str(b.label, 80) || (b.all ? 'all leads' : 'selected leads'), !!b.reverify); kickJobs();
    res.json({ ok: true, job_id: job.id, job: jobView(job) });
  }));

  // ---------- verification jobs ----------
  const ZERO = () => ({ safe: 0, catch_all: 0, risky: 0, invalid: 0, dangerous: 0, disposable: 0, unknown: 0 });
  const stamp = (r, source) => Object.assign({}, r, { checked_at: iso(), source: source || 'check' });
  const timeoutResult = () => ({ status: 'unknown', verdict: 'unknown', score: 0, reason: 'Their mail server took too long to answer', detail: 'Their mail server took too long to answer', method: 'smtp' });
  // the checker's sender: this Leads System's own inbox (some mail servers refuse made-up senders), and the site's name
  function verifyOpts(F) {
    const ib = (F.inboxes || []).find((x) => x.can_send_campaigns && isEmail(x.email_address)) || (F.inboxes || []).find((x) => isEmail(x.email_address));
    let host = ''; try { host = new URL(baseUrl(F)).hostname; } catch (_) {}
    const hk = F.scout && F.scout.keys && F.scout.keys.hunter ? dec(F.scout.keys.hunter) : (curSpace() === 'admin' ? (process.env.HUNTER_API_KEY || '').trim() : '');
    return { from: ib ? ib.email_address : '', helo: host && /\./.test(host) ? host : 'first-digitals.vercel.app', hunterKey: hk };
  }
  function jobView(j) { const o = Object.assign({}, j); delete o.lead_ids; o.processed = j.done || 0; o.counts = Object.assign(ZERO(), j.results || {}); o.completed_at = j.finished_at || null; o.error = j.error || null; o.percent = j.total ? Math.round(100 * (j.done || 0) / j.total) : 100; return o; }
  // a lead checked in the last 30 days (with a real answer) is not checked again unless reverify
  const freshCheck = (l) => { const v = l && l.verification; if (!v || !VER.VERDICTS.includes(v.status) || v.status === 'unknown') return false; return Date.now() - Date.parse(v.checked_at || 0) < 30 * DAY; };
  async function newJob(ids, u, label, reverify) {
    let job = null;
    await mutateStore((st) => {
      const F = W(st); const byId = new Map(F.leads.map((l) => [l.id, l]));
      let list = [...new Set(ids)].filter((id) => byId.has(id)); const asked = list.length;
      if (!reverify) list = list.filter((id) => !freshCheck(byId.get(id)));
      job = { id: uid(), label: str(label, 80), lead_ids: list, done: 0, total: list.length, skipped_recent: asked - list.length, reverify: !!reverify, status: list.length ? 'running' : 'done', results: ZERO(), created_at: iso(), finished_at: list.length ? null : iso(), by: u ? u.name : '' };
      F.jobs.push(job); if (F.jobs.length > CAP.jobs) F.jobs = F.jobs.slice(-CAP.jobs);
      act(F, u, `started an email check of ${list.length} lead${list.length === 1 ? '' : 's'}${asked - list.length ? ` (${asked - list.length} checked recently, skipped)` : ''}`);
    });
    return job;
  }
  const jobBusy = new Map(); // space -> started (one runner per space; a stale one is ignored after 90 s)
  const kickJobs = () => keepAlive(runJobs(Date.now() + 25000).catch(() => 0));
  async function runJobs(deadline) {
    const sp = curSpace(); const me = Date.now();
    if ((jobBusy.get(sp) || 0) > Date.now() - 90000) return; jobBusy.set(sp, me);
    try {
      const cache = new Map(); let opts = null;
      for (;;) {
        if (Date.now() > deadline - 4000) return;
        const s = await readStore(); const F = G(s); const job = F.jobs.find((j) => j.status === 'running'); if (!job) return;
        if (!opts) opts = verifyOpts(F);
        const chunk = job.lead_ids.slice(job.done, job.done + 5); // about 5 at a time
        const leads = chunk.map((id) => F.leads.find((l) => l.id === id));
        const left = Math.max(6000, Math.min(30000, deadline - Date.now()));
        const res = await Promise.all(leads.map((l) => (l ? withTimeout(verifyEmail(l.email, cache, opts), left).catch(() => timeoutResult()) : null)));
        await mutateStore((st) => {
          const X = W(st); const j = X.jobs.find((y) => y.id === job.id); if (!j || j.status !== 'running' || j.done !== job.done) return; // stopped, or another runner moved it
          if (!j.results || j.results.verified != null) j.results = Object.assign(ZERO(), {});
          chunk.forEach((id, i) => { const r = res[i]; if (!r) return; const l = X.leads.find((y) => y.id === id); if (l) l.verification = stamp(r, 'job'); j.results[r.status] = (j.results[r.status] || 0) + 1; });
          j.done = Math.min(j.total, j.done + chunk.length);
          if (j.done >= j.total) { j.status = 'done'; j.finished_at = iso(); const c = j.results; act(X, null, `email check done: ${c.safe} safe, ${c.catch_all} catch-all, ${c.risky} risky, ${c.invalid} invalid, ${c.unknown} unknown`); }
        });
      }
    } finally { if (jobBusy.get(sp) === me) jobBusy.delete(sp); }
  }
  app.get(B + '/verifications/:job_id', gate(async (req, res) => {
    const s = await readStore(); const j = G(s).jobs.find((x) => x.id === req.params.job_id);
    if (!j) return bad(res, 'Job not found.', 404);
    if (j.status === 'running') kickJobs();
    res.json({ job: jobView(j) });
  }));
  app.get(B + '/verifications', gate(async (req, res) => { const s = await readStore(); const F = G(s); if (F.jobs.some((j) => j.status === 'running')) kickJobs(); res.json({ jobs: F.jobs.slice().reverse().slice(0, 20).map(jobView) }); }));
  app.post(B + '/verifications/:job_id/stop', gate(async (req, res, u) => {
    let out = null; await mutateStore((st) => { const F = W(st); const j = F.jobs.find((x) => x.id === req.params.job_id); if (!j) return; if (j.status === 'running') { j.status = 'stopped'; j.finished_at = iso(); act(F, u, `stopped an email check at ${j.done} of ${j.total}`); } out = jobView(j); });
    if (!out) return bad(res, 'Job not found.', 404); res.json({ ok: true, job: out });
  }));
  // check one address (saved on the lead if it is one of yours)
  app.post(B + '/verify/email', gate(async (req, res) => {
    const b = req.body || {}; const e = lc(b.email); if (!e) return bad(res, 'Type an email address.');
    const s = await readStore(); const F = G(s);
    const v = stamp(await withTimeout(verifyEmail(e, new Map(), verifyOpts(F)), 45000).catch(() => timeoutResult()), 'single');
    const l = F.leads.find((x) => x.email === e); const save = !!l && b.save !== false;
    if (save) await mutateStore((st) => { const x = W(st).leads.find((y) => y.id === l.id); if (x) x.verification = v; });
    res.json({ ok: true, email: e, verdict: v.status, score: v.score, detail: v.detail, result: v, lead_id: l ? l.id : null, saved: save });
  }));
  // check a few pasted addresses straight away (up to 20; more: import them and check the list)
  app.post(B + '/verify/emails', gate(async (req, res) => {
    const b = req.body || {}; const raw = Array.isArray(b.emails) ? b.emails.join('\n') : String(b.emails || b.text || '');
    const list = [...new Set((raw.match(/[^\s,;<>"']+@[^\s,;<>"']+/g) || []).map(lc))];
    if (!list.length) return bad(res, 'Paste some email addresses.');
    if (list.length > 20) return bad(res, `That is ${list.length} addresses. Up to 20 are checked here; import more as leads and check them as a list.`);
    const s = await readStore(); const F = G(s); const opts = verifyOpts(F); const cache = new Map(); const out = [];
    for (let i = 0; i < list.length; i += 5) { const part = await Promise.all(list.slice(i, i + 5).map((e) => withTimeout(verifyEmail(e, cache, opts), 40000).catch(() => timeoutResult()).then((r) => ({ email: e, verdict: r.status, score: r.score, detail: r.detail || r.reason })))); out.push(...part); }
    const byEmail = new Map(out.map((x) => [x.email, x]));
    await mutateStore((st) => { W(st).leads.forEach((l) => { const r = byEmail.get(l.email); if (r) l.verification = stamp({ status: r.verdict, verdict: r.verdict, score: r.score, reason: r.detail, detail: r.detail }, 'single'); }); });
    res.json({ ok: true, results: out });
  }));
  app.get(B + '/verify/status', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const o = verifyOpts(F); const smtp = await VER.canSmtp();
    res.json({ smtp, method: smtp ? 'mailbox' : o.hunterKey ? 'hunter' : 'domain', sender: o.from || '', helo: o.helo, hunter: !!o.hunterKey, scores: VER.SCORES,
      note: smtp ? 'Full mailbox check: we ask each mail server if the address exists, without sending an email.' : o.hunterKey ? 'This server cannot reach mail servers directly, so mailbox checks go through your Hunter.io key.' : 'This server cannot reach mail servers directly (port 25 is closed here), so only the domain is checked and most results show as unknown. Add a Hunter.io key in Settings for full mailbox checks.' });
  }));

  // check every lead in a campaign (its enrolled leads)
  app.post(B + '/campaigns/:id/verify', gate(async (req, res, u) => {
    const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404);
    const ids = [...new Set(F.enrollments.filter((e) => e.campaign_id === c.id).map((e) => e.lead_id))];
    if (!ids.length) return bad(res, 'This campaign has no leads yet. Enroll some first.');
    const job = await newJob(ids, u, c.name, !!(req.body || {}).reverify); kickJobs();
    res.json({ ok: true, job_id: job.id, job: jobView(job) });
  }));

  // which fields exist (for the merge-field helper)
  app.get(B + '/fields', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const cnt = {};
    CUSTOM_KEYS.forEach((k) => { cnt[k] = 0; });
    F.leads.forEach((l) => Object.entries(l.custom || {}).forEach(([k, v]) => { if (cnt[k] == null) cnt[k] = 0; if (String(v).trim()) cnt[k]++; }));
    res.json({ standard: ['first_name', 'last_name', 'full_name', 'company', 'title', 'email', 'sender_name', 'sender_first_name', 'unsubscribe_link'], journey: ['email_1.subject', 'last_email.sent_day'], custom: Object.entries(cnt).map(([key, filled]) => ({ key, filled })), total: F.leads.length });
  }));

  // ---------- lists ----------
  app.get(B + '/lists', gate(async (req, res) => { const s = await readStore(); const F = G(s); res.json({ lists: F.lists.map((l) => { const L = F.leads.filter((x) => (x.list_ids || []).includes(l.id)); return Object.assign({}, l, { lead_count: L.length, verification: vCounts(L), personalized: L.filter((x) => String((x.custom || {}).first_line || '').trim()).length }); }) }); }));
  app.post(B + '/lists', gate(async (req, res, u) => {
    const name = str((req.body || {}).name, 80); if (!name) return bad(res, 'Give the list a name.');
    let out; await mutateStore((st) => { const F = W(st); out = { id: uid(), name, description: str(req.body.description, 300), created_at: iso() }; F.lists.push(out); act(F, u, `created list "${name}"`); });
    res.json({ ok: true, list: Object.assign({ lead_count: 0 }, out) });
  }));
  app.get(B + '/lists/:id', gate(async (req, res) => { const s = await readStore(); const F = G(s); const l = F.lists.find((x) => x.id === req.params.id); if (!l) return bad(res, 'List not found.', 404); res.json({ list: Object.assign({}, l, { lead_count: listCount(F, l.id) }) }); }));
  app.put(B + '/lists/:id', gate(async (req, res, u) => {
    let out = null; await mutateStore((st) => { const F = W(st); const l = F.lists.find((x) => x.id === req.params.id); if (!l) return; if (req.body.name != null && str(req.body.name, 80)) l.name = str(req.body.name, 80); if (req.body.description != null) l.description = str(req.body.description, 300); out = Object.assign({}, l, { lead_count: listCount(F, l.id) }); });
    if (!out) return bad(res, 'List not found.', 404); res.json({ ok: true, list: out });
  }));
  app.delete(B + '/lists/:id', gate(async (req, res, u) => {
    let ok = false; await mutateStore((st) => { const F = W(st); const l = F.lists.find((x) => x.id === req.params.id); if (!l) return; ok = true; F.lists = F.lists.filter((x) => x.id !== l.id); F.leads.forEach((x) => { if ((x.list_ids || []).includes(l.id)) x.list_ids = x.list_ids.filter((y) => y !== l.id); }); F.campaigns.forEach((c) => { c.list_ids = (c.list_ids || []).filter((y) => y !== l.id); }); act(F, u, `deleted list "${l.name}" (the leads stay)`); });
    if (!ok) return bad(res, 'List not found.', 404); res.json({ ok: true });
  }, { human: true }));
  app.post(B + '/lists/:id/leads', gate(async (req, res, u) => {
    const ids = new Set(Array.isArray(req.body.lead_ids) ? req.body.lead_ids : []); let n = 0; let ok = false;
    await mutateStore((st) => { const F = W(st); const l = F.lists.find((x) => x.id === req.params.id); if (!l) return; ok = true; F.leads.forEach((x) => { if (ids.has(x.id) && !(x.list_ids || []).includes(l.id)) { x.list_ids = (x.list_ids || []).concat(l.id); n++; } }); if (n) act(F, u, `added ${n} lead${n === 1 ? '' : 's'} to "${l.name}"`); });
    if (!ok) return bad(res, 'List not found.', 404); res.json({ ok: true, added: n });
  }));
  app.delete(B + '/lists/:id/leads', gate(async (req, res, u) => {
    const ids = new Set(Array.isArray((req.body || {}).lead_ids) ? req.body.lead_ids : String(req.query.lead_ids || '').split(',')); let n = 0;
    await mutateStore((st) => { const F = W(st); F.leads.forEach((x) => { if (ids.has(x.id) && (x.list_ids || []).includes(req.params.id)) { x.list_ids = x.list_ids.filter((y) => y !== req.params.id); n++; } }); });
    res.json({ ok: true, removed: n });
  }));
  app.post(B + '/lists/:id/verify', gate(async (req, res, u) => {
    const s = await readStore(); const F = G(s); const l = F.lists.find((x) => x.id === req.params.id); if (!l) return bad(res, 'List not found.', 404);
    const ids = F.leads.filter((x) => (x.list_ids || []).includes(l.id)).map((x) => x.id);
    const job = await newJob(ids, u, l.name, !!(req.body || {}).reverify); kickJobs();
    res.json({ ok: true, job_id: job.id, job: jobView(job) });
  }));

  // ---------- inboxes ----------
  function inboxFrom(b, prev) {
    const provider = PRESETS[b.provider] ? b.provider : prev ? prev.provider : 'gmail';
    const pre = PRESETS[provider] || {};
    const x = Object.assign({}, prev || {});
    if (!prev) Object.assign(x, { id: uid(), status: 'active', health_state: 'unknown', can_send_campaigns: false, created_at: iso(), daily_limit: 40 });
    x.provider = provider;
    if (b.email_address != null) x.email_address = lc(b.email_address).slice(0, 200);
    if (b.display_name != null) x.display_name = str(b.display_name, 80);
    if (b.username != null) x.username = str(b.username, 200);
    ['smtp_host', 'imap_host'].forEach((k) => { if (b[k] != null && str(b[k], 200)) x[k] = str(b[k], 200).toLowerCase(); else if (!x[k] && pre[k]) x[k] = pre[k]; });
    ['smtp_port', 'imap_port'].forEach((k) => { if (b[k] != null && b[k] !== '') x[k] = clamp(b[k], 1, 65535, pre[k] || 0); else if (!x[k] && pre[k]) x[k] = pre[k]; });
    if (b.smtp_security != null && ['ssl', 'starttls', 'none'].includes(b.smtp_security)) x.smtp_security = b.smtp_security; else if (!x.smtp_security) x.smtp_security = pre.smtp_security || (Number(x.smtp_port) === 465 ? 'ssl' : 'starttls');
    if (b.imap_tls != null) x.imap_tls = b.imap_tls !== false && b.imap_tls !== 'false'; else if (x.imap_tls == null) x.imap_tls = true;
    if (b.daily_limit != null) x.daily_limit = clamp(b.daily_limit, 1, 2000, 40);
    if (b.status != null && ['active', 'paused', 'inactive'].includes(b.status)) x.status = b.status;
    const pw = String(b.app_password || b.password || '').replace(/\s+/g, '');
    if (pw) { x.passEnc = enc(pw); x.health_state = 'unknown'; x.can_send_campaigns = false; }
    return x;
  }
  // check one inbox: can we log in to send (SMTP)? and to read replies (IMAP)?
  async function checkInbox(id) {
    const s = await readStore(); const ib = G(s).inboxes.find((x) => x.id === id); if (!ib) return null;
    const pass = dec(ib.passEnc);
    let smtp = { ok: false, error: '' }; let imap = { ok: false, error: '' };
    if (!pass) smtp.error = 'No App Password saved.';
    else {
      await Promise.all([
        smtpTalk(ib, pass, null, { timeout: 15000 }).then(() => { smtp.ok = true; }).catch((e) => { smtp.error = e.message; smtp.kind = e.kind; }),
        ib.imap_host ? imapLogin(ib, pass).then(() => { imap.ok = true; }).catch((e) => { imap.error = e.message; }) : Promise.resolve(imap.error = 'No IMAP server set, so replies cannot be read.')
      ]);
    }
    let out = null;
    await mutateStore((st) => {
      const F = W(st); const x = F.inboxes.find((y) => y.id === id); if (!x) return;
      x.last_checked_at = iso();
      x.can_send_campaigns = smtp.ok && x.status === 'active';
      x.can_read_replies = imap.ok;
      x.health_state = smtp.ok && imap.ok ? 'healthy' : smtp.ok ? 'warning' : smtp.kind === 'temp' ? 'warning' : 'unhealthy';
      x.last_error = smtp.ok ? (imap.ok ? '' : 'Sending works, but replies cannot be read: ' + imap.error) : smtp.error;
      if (!smtp.ok && smtp.kind === 'temp') x.can_send_campaigns = !!x.can_send_campaigns_before;
      x.can_send_campaigns_before = x.can_send_campaigns;
      out = inboxView(F, x);
    });
    return out;
  }
  async function imapLogin(ib, pass) {
    const deadline = Date.now() + 12000;
    const conn = await IM._imap.connect(deadline, { host: ib.imap_host, port: Number(ib.imap_port) || 993, tls: ib.imap_tls !== false });
    try { const r = await IM._imap.cmd(conn, `LOGIN ${IM._imap.q(ib.username || ib.email_address)} ${IM._imap.q(pass)}`); if (r.status !== 'OK') throw new Error('The mailbox refused the login (IMAP). Check the App Password and that IMAP is turned on.'); await IM._imap.cmd(conn, 'LOGOUT').catch(() => {}); }
    finally { try { conn.sock.end(); conn.sock.destroy(); } catch (_) {} }
  }
  app.get(B + '/inboxes', gate(async (req, res) => { const s = await readStore(); const F = G(s); res.json({ inboxes: F.inboxes.map((ib) => inboxView(F, ib)), presets: PRESETS }); }));
  app.get(B + '/inboxes/:id', gate(async (req, res) => { const s = await readStore(); const F = G(s); const ib = F.inboxes.find((x) => x.id === req.params.id); if (!ib) return bad(res, 'Inbox not found.', 404); res.json({ inbox: inboxView(F, ib) }); }));
  app.post(B + '/inboxes', gate(async (req, res, u) => {
    const b = req.body || {};
    if (!isEmail(b.email_address)) return bad(res, 'Add the inbox email address.');
    if (!String(b.app_password || b.password || '').trim()) return bad(res, 'Add the App Password for this inbox.');
    let id = null; let dup = false;
    await mutateStore((st) => { const F = W(st); if (F.inboxes.some((x) => x.email_address === lc(b.email_address))) { dup = true; return; } const x = inboxFrom(b); if (!x.smtp_host) { id = 'nohost'; return; } F.inboxes.push(x); id = x.id; act(F, u, `added inbox ${x.email_address}`); });
    if (dup) return bad(res, 'This inbox is already added.', 409);
    if (id === 'nohost') return bad(res, 'Add the SMTP server for this inbox.');
    const inbox = await checkInbox(id);
    res.json({ ok: true, inbox });
  }, { human: true }));
  app.put(B + '/inboxes/:id', gate(async (req, res, u) => {
    let found = false; const b = req.body || {}; const pw = !!String(b.app_password || '').trim(); const conn = ['smtp_host', 'smtp_port', 'smtp_security', 'imap_host', 'imap_port', 'username', 'email_address'].some((k) => b[k] != null);
    await mutateStore((st) => { const F = W(st); const i = F.inboxes.findIndex((x) => x.id === req.params.id); if (i < 0) return; found = true; F.inboxes[i] = inboxFrom(b, F.inboxes[i]); if (F.inboxes[i].status !== 'active') F.inboxes[i].can_send_campaigns = false; act(F, u, `updated inbox ${F.inboxes[i].email_address}`); });
    if (!found) return bad(res, 'Inbox not found.', 404);
    const inbox = pw || conn || b.status === 'active' ? await checkInbox(req.params.id) : null;
    const s = await readStore(); const F = G(s);
    res.json({ ok: true, inbox: inbox || inboxView(F, F.inboxes.find((x) => x.id === req.params.id)) });
  }, { human: true }));
  app.delete(B + '/inboxes/:id', gate(async (req, res, u) => {
    let err = ''; let ok = false;
    await mutateStore((st) => {
      const F = W(st); const ib = F.inboxes.find((x) => x.id === req.params.id); if (!ib) return;
      const live = F.campaigns.filter((c) => c.status === 'active' && (c.inbox_ids || []).includes(ib.id));
      if (live.length && req.query.force !== '1') { err = `Pause "${live[0].name}" first, it is sending from this inbox.`; return; }
      F.inboxes = F.inboxes.filter((x) => x.id !== ib.id); F.campaigns.forEach((c) => { c.inbox_ids = (c.inbox_ids || []).filter((y) => y !== ib.id); });
      F.enrollments.forEach((e) => { if (e.inbox_id === ib.id && (e.status === 'active' || e.status === 'pending')) { e.status = 'stopped'; e.stopped_reason = 'inbox removed'; } });
      ok = true; act(F, u, `removed inbox ${ib.email_address}`);
    });
    if (err) return bad(res, err, 409); if (!ok) return bad(res, 'Inbox not found.', 404); res.json({ ok: true });
  }, { human: true }));
  app.post(B + '/inboxes/:id/health', gate(async (req, res) => { const inbox = await checkInbox(req.params.id); if (!inbox) return bad(res, 'Inbox not found.', 404); res.json({ ok: true, inbox }); }));
  app.post(B + '/inboxes/:id/reconnect', gate(async (req, res, u) => {
    const pw = String((req.body || {}).app_password || '').replace(/\s+/g, ''); let found = false;
    await mutateStore((st) => { const F = W(st); const ib = F.inboxes.find((x) => x.id === req.params.id); if (!ib) return; found = true; if (pw) ib.passEnc = enc(pw); if (ib.status === 'inactive') ib.status = 'active'; act(F, u, `reconnected inbox ${ib.email_address}`); });
    if (!found) return bad(res, 'Inbox not found.', 404);
    res.json({ ok: true, inbox: await checkInbox(req.params.id) });
  }, { human: true }));

  // ---------- campaigns ----------
  function cleanStep(x, i, prev) {
    const type = ['email', 'wait', 'if', 'end'].includes(x && x.type) ? x.type : 'email';
    const st = { id: (x && x.id && prev && prev.has(x.id)) ? x.id : (x && typeof x.id === 'string' && /^[\w-]{6,40}$/.test(x.id) ? x.id : uid()), step_number: i + 1, type };
    if (type === 'email') {
      st.subject = str(x.subject, 500); st.body = str(x.body, 20000);
      st.subject_b = str(x.subject_b, 500); st.body_b = str(x.body_b, 20000);
      st.if_missing = ['skip', 'send', 'stop'].includes(x.if_missing) ? x.if_missing : 'skip';
    } else if (type === 'wait') st.wait_days = clamp(x.wait_days, 0, 365, 3);
    else if (type === 'if') {
      const c = x.condition || {};
      st.condition = { type: ['replied', 'opened', 'clicked', 'field', 'verified'].includes(c.type) ? c.type : 'replied', field: slug(c.field || ''), negate: !!c.negate };
      const a = (y) => ({ action: ['next', 'end', 'goto'].includes(y && y.action) ? y.action : 'next', step: clamp(y && y.step, 1, 100, 1) });
      st.then_steps = a(x.then_steps || { action: 'end' }); st.else_steps = a(x.else_steps || { action: 'next' });
    }
    return st;
  }
  function cleanCampaign(b, prev, F) {
    const c = Object.assign({}, prev || {});
    if (!prev) Object.assign(c, { id: uid(), status: 'draft', channel: 'email', sequence_mode: 'linear', list_ids: [], inbox_ids: [], linkedin_account_ids: [], timezone: 'America/New_York', daily_cap: 30, send_days: ['mon', 'tue', 'wed', 'thu', 'fri'], send_start_time: '09:00', send_end_time: '17:00', min_delay_seconds: 30, max_delay_seconds: 120, text_only: true, stop_on_reply: true, track_opens: false, track_clicks: false, steps: [], created_at: iso(), started_at: null });
    if (b.name != null) c.name = str(b.name, 120); // "$" and every other character is kept as typed
    if (b.channel != null) c.channel = 'email';
    if (b.sequence_mode != null) c.sequence_mode = b.sequence_mode === 'flow' ? 'flow' : 'linear';
    if (Array.isArray(b.list_ids)) c.list_ids = b.list_ids.filter((id) => F.lists.some((x) => x.id === id));
    if (b.segment_id != null) c.segment_id = ((F.audience || {}).segments || []).some((x) => x.id === b.segment_id) ? String(b.segment_id) : '';
    if (b.verify_rule != null) c.verify_rule = ['any', 'not_bad', 'safe_catch', 'safe'].includes(b.verify_rule) ? b.verify_rule : 'not_bad';
    if (Array.isArray(b.inbox_ids)) c.inbox_ids = [...new Set(b.inbox_ids)].filter((id) => F.inboxes.some((x) => x.id === id));
    if (b.timezone != null && validTz(b.timezone)) c.timezone = String(b.timezone);
    if (b.daily_cap != null) c.daily_cap = clamp(b.daily_cap, 1, 5000, 30);
    if (Array.isArray(b.send_days)) { const ds = b.send_days.map((x) => String(x).slice(0, 3).toLowerCase()).filter((x) => DAYS.includes(x)); if (ds.length) c.send_days = DAYS.filter((x) => ds.includes(x)); }
    const tm = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : null);
    if (b.send_start_time != null && tm(b.send_start_time)) c.send_start_time = tm(b.send_start_time);
    if (b.send_end_time != null && tm(b.send_end_time)) c.send_end_time = tm(b.send_end_time);
    if (b.min_delay_seconds != null) c.min_delay_seconds = clamp(b.min_delay_seconds, 10, 3600, 30);
    if (b.max_delay_seconds != null) c.max_delay_seconds = clamp(b.max_delay_seconds, 10, 7200, 120);
    if (c.max_delay_seconds < c.min_delay_seconds) c.max_delay_seconds = c.min_delay_seconds;
    ['text_only', 'stop_on_reply', 'track_opens', 'track_clicks'].forEach((k) => { if (b[k] != null) c[k] = !!b[k]; });
    if (b.design != null) { const d = String(b.design); c.design = d === '' || d === 'default' ? '' : d === 'none' ? 'none' : DESIGNS.get(d) ? d : (c.design || ''); }
    if (Array.isArray(b.steps)) { const prevIds = new Set((prev && prev.steps || []).map((x) => x.id)); c.steps = b.steps.slice(0, 40).map((x, i) => cleanStep(x, i, prevIds)); }
    c.updated_at = iso();
    return c;
  }
  // inbox check at creation time (an inbox can look fine and still fail; we try a real login)
  async function eligibleInboxes(ids) {
    const s = await readStore(); const F = G(s);
    const out = [];
    await Promise.all(ids.map(async (id) => {
      const ib = F.inboxes.find((x) => x.id === id); if (!ib) { out.push({ id, ok: false, error: 'Inbox not found.' }); return; }
      if (ib.status !== 'active') { out.push({ id, email: ib.email_address, ok: false, error: 'This inbox is paused.' }); return; }
      const fresh = ib.last_checked_at && Date.now() - Date.parse(ib.last_checked_at) < 3600000 && ib.can_send_campaigns;
      const v = fresh ? inboxView(F, ib) : await checkInbox(id);
      out.push({ id, email: ib.email_address, ok: !!(v && v.can_send_campaigns), error: v && !v.can_send_campaigns ? v.last_error || 'This inbox cannot send right now.' : '' });
    }));
    return out;
  }
  async function createCampaign(b, u) {
    if (!str(b.name, 120)) return { error: 'Give the campaign a name.' };
    if (b.channel === 'linkedin') return { error: 'LinkedIn sending is not available. Campaigns send email.' };
    const ids = Array.isArray(b.inbox_ids) ? [...new Set(b.inbox_ids)] : [];
    if (ids.length) { const el = await eligibleInboxes(ids); const no = el.filter((x) => !x.ok); if (no.length) return { error: `${no.map((x) => x.email || x.id).join(', ')} cannot send campaigns: ${no[0].error}`, inboxes: el, code: 422 }; }
    let out = null;
    await mutateStore((st) => { const F = W(st); const c = cleanCampaign(b, null, F); c.created_by = u ? u.name : ''; F.campaigns.push(c); act(F, u, `created campaign "${c.name}"`); out = campaignView(F, c, true); });
    return { campaign: out };
  }
  // what to look at before starting
  function startWarnings(F, c) {
    const w = [];
    const en = F.enrollments.filter((e) => e.campaign_id === c.id && (e.status === 'pending' || e.status === 'active'));
    const emails = (c.steps || []).filter((x) => x.type === 'email');
    if (!emails.length) w.push({ level: 'error', code: 'no_steps', text: 'Add at least one email step.' });
    if (!(c.inbox_ids || []).length) w.push({ level: 'error', code: 'no_inbox', text: 'Pick at least one inbox to send from.' });
    if (!en.length) w.push({ level: 'error', code: 'no_leads', text: 'Enroll leads first.' });
    (c.inbox_ids || []).forEach((id) => { const ib = F.inboxes.find((x) => x.id === id); if (ib && !ib.can_send_campaigns) w.push({ level: 'warn', code: 'inbox', text: `${ib.email_address} cannot send right now${ib.last_error ? ': ' + ib.last_error : ''}. Its leads wait until it works.` }); });
    if (emails[0] && !str(emails[0].subject)) w.push({ level: 'error', code: 'subject', text: 'The first email needs a subject.' });
    const leads = new Map(F.leads.map((l) => [l.id, l]));
    emails.forEach((st, i) => {
      const used = fieldsUsed(st.subject + ' ' + st.body + ' ' + (st.subject_b || '') + ' ' + (st.body_b || '')).filter((f) => !f.fallback);
      const fm = AUD.fieldMap(F); const unknown = [...new Set(used.filter((f) => mergeValue(f.key, { lead: {}, inbox: {}, fields: fm }) == null).map((f) => f.key))];
      if (unknown.length) w.push({ level: 'error', code: 'unknown_field', step: st.step_number, text: `Email ${i + 1} uses ${unknown.map((k) => '{{' + k + '}}').join(', ')}, which is not a field. Custom fields are written {{custom:name}}.` });
      const left = badLeftover(String(st.subject || '').replace(/\{\{[^}]*\}\}/g, '') + '\n' + String(st.body || '').replace(/\{\{[^}]*\}\}/g, ''));
      if (left) w.push({ level: 'error', code: 'placeholder', step: st.step_number, text: `Email ${i + 1}: ${left}. Replace it with real words or a {{field}}.` });
      const keys = [...new Set(used.map((f) => f.key).filter((k) => /^custom:|^(first_name|last_name|company|title)$/.test(k) || (Object.prototype.hasOwnProperty.call(fm, k) && !fm[k])))];
      if (!keys.length) return;
      const miss = en.filter((e) => { const l = leads.get(e.lead_id); return l && keys.some((k) => !String(mergeValue(k, { lead: l, inbox: {}, fields: fm }) || '').trim()); }).length;
      if (miss) w.push({ level: 'warn', code: 'missing_fields', step: st.step_number, count: miss, text: `${miss} lead${miss === 1 ? ' is' : 's are'} missing ${keys.map((k) => '{{' + k + '}}').join(' or ')} for email ${i + 1}. ${st.if_missing === 'send' ? 'They get it with those parts blank.' : st.if_missing === 'stop' ? 'Their sequence stops there.' : 'That email is skipped for them.'}` });
      if (i > 0 && !str(st.subject)) w.push({ level: 'info', code: 'thread', step: st.step_number, text: `Email ${i + 1} has no subject, so it goes as a reply in the same thread ("Re: ...").` });
    });
    const unv = en.filter((e) => { const l = leads.get(e.lead_id); return l && VER.BAD.has(vStatus(l)); }).length;
    if (unv) w.push({ level: 'warn', code: 'failed_verify', count: unv, text: `${unv} enrolled lead${unv === 1 ? ' has an email that' : 's have emails that'} failed the check and may bounce.` });
    if (c.track_opens && c.text_only) w.push({ level: 'info', code: 'opens', text: 'Opens cannot be counted on plain-text emails. Turn off "plain text only" to count opens.' });
    return w;
  }
  async function enroll(cid, b, u) {
    let out = null; let err = '';
    await mutateStore((st) => {
      const F = W(st); const c = F.campaigns.find((x) => x.id === cid); if (!c) { err = 'Campaign not found.'; return; }
      if (c.status === 'completed') { err = 'This campaign has finished. Make a new one.'; return; }
      const ibs = (c.inbox_ids || []).filter((id) => F.inboxes.some((x) => x.id === id));
      if (!ibs.length) { err = 'Pick an inbox for this campaign first.'; return; }
      let ids;
      const segId = b.segment_id || (!(Array.isArray(b.lead_ids) && b.lead_ids.length) && !(Array.isArray(b.list_ids) && b.list_ids.length) ? c.segment_id || '' : '');
      if (segId) { if (!((F.audience || {}).segments || []).some((x) => x.id === segId)) { err = 'That saved audience was not found.'; return; } ids = filterLeads(F, { segment: segId }).map((l) => l.id); }
      else if (Array.isArray(b.lead_ids) && b.lead_ids.length) ids = b.lead_ids;
      else { const lists = Array.isArray(b.list_ids) && b.list_ids.length ? b.list_ids : c.list_ids || []; if (!lists.length) { err = 'Pick a list or some leads to enroll.'; return; } ids = F.leads.filter((l) => (l.list_ids || []).some((x) => lists.includes(x))).map((l) => l.id); }
      const r = { enrolled: 0, skipped: { already_in_campaign: 0, active_in_other_campaign: 0, bounced: 0, unsubscribed: 0, failed_check: 0, not_verified: 0, not_found: 0, paused: 0 } };
      const load = {}; ibs.forEach((id) => { load[id] = F.enrollments.filter((e) => e.campaign_id === c.id && e.inbox_id === id).length; });
      const byId = new Map(F.leads.map((l) => [l.id, l]));
      const RULES = ['any', 'not_bad', 'safe_catch', 'safe'];
      const rule = RULES.includes(b.verify_rule) ? b.verify_rule : RULES.includes(c.verify_rule) && b.skip_failed_verification == null ? c.verify_rule : (b.skip_failed_verification === false ? 'any' : 'not_bad');
      const okV = (l) => { const v = vStatus(l); if (rule === 'any') return true; if (rule === 'not_bad') return !VER.BAD.has(v); if (rule === 'safe') return v === 'safe'; return v === 'safe' || v === 'catch_all'; };
      r.verify_rule = rule;
      const mode = b.inbox_assignment === 'random' ? 'random' : 'round_robin';
      [...new Set(ids)].forEach((id) => {
        const l = byId.get(id); if (!l) { r.skipped.not_found++; return; }
        if (F.enrollments.some((e) => e.lead_id === id && e.campaign_id === c.id)) { r.skipped.already_in_campaign++; return; }
        if (F.enrollments.some((e) => e.lead_id === id && (e.status === 'active' || e.status === 'pending'))) { r.skipped.active_in_other_campaign++; return; }
        if (l.status === 'bounced') { r.skipped.bounced++; return; }
        if (l.status === 'unsubscribed') { r.skipped.unsubscribed++; return; }
        if (l.status === 'paused') { r.skipped.paused++; return; }
        if (!okV(l)) { if (VER.BAD.has(vStatus(l))) r.skipped.failed_check++; else r.skipped.not_verified++; return; }
        // one lead = one inbox, for every step of this campaign
        const ib = mode === 'random' ? pick(ibs) : ibs.slice().sort((a, b2) => load[a] - load[b2])[0];
        load[ib]++;
        F.enrollments.push({ id: uid(), lead_id: id, campaign_id: c.id, inbox_id: ib, status: c.status === 'active' ? 'active' : 'pending', step_index: 0, current_step: 0, enrolled_at: iso(), last_step_sent_at: null, next_send_at: null, stopped_reason: null, history: [], message_ids: [], first_subject: '' });
        if (l.status === 'new' || l.status === 'sent' || l.status === 'replied') l.status = 'enrolled';
        l.stopped_reason = null; l.current_step = 0;
        r.enrolled++;
      });
      act(F, u, `enrolled ${r.enrolled} lead${r.enrolled === 1 ? '' : 's'} in "${c.name}"`);
      out = r;
    });
    return err ? { error: err } : out;
  }
  async function startCampaign(cid, ack, u) {
    const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === cid);
    if (!c) return { error: 'Campaign not found.', code: 404 };
    if (c.status === 'active') return { ok: true, already: true, campaign: campaignView(F, c) };
    const w = startWarnings(F, c);
    const errors = w.filter((x) => x.level === 'error');
    if (errors.length) return { error: errors[0].text, warnings: w, code: 400 };
    const el = await eligibleInboxes(c.inbox_ids);
    if (!el.some((x) => x.ok)) return { error: 'None of the inboxes can send right now: ' + (el[0] && el[0].error), inboxes: el, code: 422 };
    const warns = w.filter((x) => x.level === 'warn');
    let view = null;
    if (warns.length && !ack) return { need_ack: true, warnings: w, error: 'Check the warnings, then start again with acknowledge_warnings: true.', code: 409 };
    await mutateStore((st) => {
      const X = W(st); const cc = X.campaigns.find((x) => x.id === cid); if (!cc) return;
      cc.status = 'active'; cc.started_at = cc.started_at || iso(); cc.updated_at = iso();
      X.enrollments.forEach((e) => { if (e.campaign_id === cid && e.status === 'pending') e.status = 'active'; });
      act(X, u, `started campaign "${cc.name}"${warns.length ? ' (warnings acknowledged)' : ''}`);
      view = campaignView(X, cc);
    });
    keepAlive(tick({ force: false }).catch(() => 0));
    return { ok: true, warnings: w, campaign: view };
  }
  app.get(B + '/campaigns', gate(async (req, res) => { const s = await readStore(); const F = G(s); res.json({ campaigns: F.campaigns.slice().reverse().map((c) => campaignView(F, c)) }); }));
  app.get(B + '/campaigns/:id', gate(async (req, res) => { const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404); res.json({ campaign: campaignView(F, c, true) }); }));
  app.get(B + '/campaigns/:id/stats', gate(async (req, res) => { const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404); res.json({ stats: campaignStats(F, c) }); }));
  app.get(B + '/campaigns/:id/leads', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404);
    const byId = new Map(F.leads.map((l) => [l.id, l]));
    let en = F.enrollments.filter((e) => e.campaign_id === c.id); if (req.query.status) en = en.filter((e) => e.status === req.query.status);
    const per = clamp(req.query.per, 1, 500, 100); const page = clamp(req.query.page, 1, 100000, 1);
    const allL = F.enrollments.filter((e) => e.campaign_id === c.id).map((e) => byId.get(e.lead_id)).filter(Boolean);
    res.json({ verification: vCounts(allL), lead_ids: allL.map((l) => l.id), total: en.length, page, per, enrollments: en.slice((page - 1) * per, page * per).map((e) => { const l = byId.get(e.lead_id) || {}; return { id: e.id, lead_id: e.lead_id, name: [l.first_name, l.last_name].filter(Boolean).join(' '), email: l.email, company: l.company, inbox: (F.inboxes.find((x) => x.id === e.inbox_id) || {}).email_address || '', inbox_id: e.inbox_id, status: e.status, current_step: e.current_step || 0, next_send_at: e.next_send_at, last_step_sent_at: e.last_step_sent_at, stopped_reason: e.stopped_reason, verification_status: vStatus(l), verification_score: l.verification ? VER.normalize(l.verification).score : null, verification_detail: l.verification ? VER.normalize(l.verification).reason || '' : '', first_line: (l.custom || {}).first_line || '' }; }) });
  }));
  app.post(B + '/campaigns', gate(async (req, res, u) => {
    if (u.kind === 'ai') return res.status(202).json(await propose(u, 'create_campaign', req.body || {}, `Create campaign "${str((req.body || {}).name, 120)}"`));
    const r = await createCampaign(req.body || {}, u); if (r.error) return bad(res, r.error, r.code || 400, { inboxes: r.inboxes });
    res.json({ ok: true, campaign: r.campaign });
  }));
  app.put(B + '/campaigns/:id', gate(async (req, res, u) => {
    const b = req.body || {}; let out = null;
    if (Array.isArray(b.inbox_ids)) { const s = await readStore(); const cur = (G(s).campaigns.find((x) => x.id === req.params.id) || {}).inbox_ids || []; const added = b.inbox_ids.filter((x) => !cur.includes(x)); if (added.length) { const el = await eligibleInboxes(added); const no = el.filter((x) => !x.ok); if (no.length) return bad(res, `${no.map((x) => x.email || x.id).join(', ')} cannot send campaigns: ${no[0].error}`, 422, { inboxes: el }); } }
    await mutateStore((st) => { const F = W(st); const i = F.campaigns.findIndex((x) => x.id === req.params.id); if (i < 0) return; F.campaigns[i] = cleanCampaign(b, F.campaigns[i], F); act(F, u, `edited campaign "${F.campaigns[i].name}"`); out = campaignView(F, F.campaigns[i], true); });
    if (!out) return bad(res, 'Campaign not found.', 404); res.json({ ok: true, campaign: out });
  }));
  app.delete(B + '/campaigns/:id', gate(async (req, res, u) => {
    let ok = false; await mutateStore((st) => { const F = W(st); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return; ok = true; F.campaigns = F.campaigns.filter((x) => x.id !== c.id); const gone = new Set(F.enrollments.filter((e) => e.campaign_id === c.id).map((e) => e.lead_id)); F.enrollments = F.enrollments.filter((e) => e.campaign_id !== c.id); F.leads.forEach((l) => { if (gone.has(l.id) && l.status === 'enrolled') l.status = 'new'; }); act(F, u, `deleted campaign "${c.name}"`); });
    if (!ok) return bad(res, 'Campaign not found.', 404); res.json({ ok: true });
  }, { human: true }));
  app.post(B + '/campaigns/:id/enroll', gate(async (req, res, u) => {
    if (u.kind === 'ai') { const s = await readStore(); const c = G(s).campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404); const n = Array.isArray(req.body.lead_ids) ? req.body.lead_ids.length : 0; return res.status(202).json(await propose(u, 'enroll_leads', Object.assign({}, req.body || {}, { campaign_id: c.id }), `Enroll ${n ? n + ' lead' + (n === 1 ? '' : 's') : 'the campaign lists'} in "${c.name}"`)); }
    const r = await enroll(req.params.id, req.body || {}, u); if (r.error) return bad(res, r.error, r.error === 'Campaign not found.' ? 404 : 400);
    res.json(Object.assign({ ok: true }, r));
  }));
  app.post(B + '/campaigns/:id/start', gate(async (req, res, u) => {
    if (u.kind === 'ai') { const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) return bad(res, 'Campaign not found.', 404); return res.status(202).json(await propose(u, 'start_campaign', { campaign_id: c.id, acknowledge_warnings: !!(req.body || {}).acknowledge_warnings }, `Start sending "${c.name}"`, startWarnings(F, c))); }
    const r = await startCampaign(req.params.id, !!(req.body || {}).acknowledge_warnings, u);
    if (r.error) return bad(res, r.error, r.code || 400, { warnings: r.warnings, need_ack: r.need_ack, inboxes: r.inboxes });
    res.json(r);
  }));
  const setStatus = (to, from) => gate(async (req, res, u) => {
    let out = null; let err = '';
    await mutateStore((st) => { const F = W(st); const c = F.campaigns.find((x) => x.id === req.params.id); if (!c) { err = 'Campaign not found.'; return; } if (!from.includes(c.status)) { err = `This campaign is ${c.status}.`; return; } c.status = to; c.updated_at = iso(); act(F, u, `${to === 'paused' ? 'paused' : 'resumed'} campaign "${c.name}"`); out = campaignView(F, c); });
    if (err) return bad(res, err, err === 'Campaign not found.' ? 404 : 400);
    if (to === 'active') keepAlive(tick().catch(() => 0));
    res.json({ ok: true, campaign: out });
  });
  app.post(B + '/campaigns/:id/pause', setStatus('paused', ['active']));
  app.post(B + '/campaigns/:id/resume', setStatus('active', ['paused']));
  app.post(B + '/campaigns/:id/preview', gate(async (req, res) => { // see a step written out for one lead
    const s = await readStore(); const F = G(s); const c = F.campaigns.find((x) => x.id === req.params.id); const b = req.body || {};
    const previewOwn = curSpace() === 'admin' || !!(GA(s).access[curSpace()] || {}).own_image;
    const steps = Array.isArray(b.steps) ? b.steps : (c || {}).steps || [];
    const lead = F.leads.find((l) => l.id === b.lead_id) || F.leads.find((l) => F.enrollments.some((e) => e.lead_id === l.id && e.campaign_id === (c || {}).id)) || F.leads[0] || { first_name: 'Alex', last_name: 'Smith', email: 'alex@example.com', company: 'Example Co', custom: {} };
    const ib = F.inboxes.find((x) => x.id === ((c && c.inbox_ids[0]) || b.inbox_id)) || F.inboxes[0] || { display_name: 'You', email_address: 'you@example.com' };
    let firstSubj = ''; const hist = [];
    const out = steps.filter((x) => x.type === 'email').map((x, i) => {
      const fm = AUD.fieldMap(F); const subj = render(x.subject, { lead, inbox: ib, history: hist, unsub: baseUrl(F) + '/fdl/u/preview', fields: fm }); const body = render(x.body, { lead, inbox: ib, history: hist, unsub: baseUrl(F) + '/fdl/u/preview', fields: fm });
      let subject = subj.text; if (!subject && i > 0 && firstSubj) subject = 'Re: ' + firstSubj.replace(/^re:\s*/i, ''); if (i === 0) firstSubj = subject;
      hist.push({ subject, body: body.text, sent_at: iso() });
      const look = composeLook(F, Object.assign({}, c || {}, b.design != null ? { design: b.design } : {}), ib, previewOwn, body.text);
      const lookHtml = (c && c.text_only) ? '' : look.wrap(look.bodyHtml, '').replace(/cid:me\.[^"']+/g, F.brand && F.brand.image ? `data:${F.brand.image_type || 'image/jpeg'};base64,${F.brand.image}` : '');
      return { design: look.design, html: lookHtml, text_with_signature: look.text, step_number: x.step_number || i + 1, subject, body: body.text, missing: [...new Set(subj.missing.concat(body.missing))], unknown: [...new Set(subj.unknown.concat(body.unknown))], problem: badLeftover(subject + '\n' + body.text) };
    });
    res.json({ lead: { id: lead.id, name: [lead.first_name, lead.last_name].filter(Boolean).join(' '), email: lead.email }, emails: out });
  }));

  // ---------- approvals (what the AI asked to do) ----------
  async function propose(u, type, payload, summary, warnings) {
    let a = null;
    await mutateStore((st) => {
      const F = W(st);
      a = { id: uid(), action_type: type, payload: JSON.parse(JSON.stringify(payload || {})), status: 'pending_approval', approval_url: '/admin#leads-system', summary: str(summary, 300), warnings: warnings || [], expires_at: iso(Date.now() + 7 * DAY), created_at: iso(), completed_at: null, error_message: null, created_by: u.name };
      F.actions.push(a); if (F.actions.length > CAP.actions) F.actions = F.actions.slice(-CAP.actions);
      act(F, u, `asked for approval: ${a.summary}`);
    });
    keepAlive(notifyTeam({ title: 'Leads System: approval needed', body: a.summary, tag: 'fdl-approve', page: 'approvals' }));
    return { ok: true, pending_approval: true, action: a, message: curSpace() === 'admin' ? 'Waiting for the admin to approve this in the Leads System (Approvals).' : 'Waiting for the owner of this Leads System to approve it (Approvals).' };
  }
  function actionView(a) { const o = Object.assign({}, a); if (o.status === 'pending_approval' && Date.parse(o.expires_at) < Date.now()) o.status = 'expired'; return o; }
  app.get(B + '/actions', gate(async (req, res) => { const s = await readStore(); let A = G(s).actions.slice().reverse().map(actionView); if (req.query.status) A = A.filter((a) => a.status === req.query.status); res.json({ actions: A }); }));
  app.get(B + '/actions/:id', gate(async (req, res) => { const s = await readStore(); const a = G(s).actions.find((x) => x.id === req.params.id); if (!a) return bad(res, 'Not found.', 404); res.json({ action: actionView(a) }); }));
  app.post(B + '/actions/:id/approve', gate(async (req, res, u) => {
    let a = null; let err = '';
    await mutateStore((st) => { const F = W(st); const x = F.actions.find((y) => y.id === req.params.id); if (!x) { err = 'Not found.'; return; } const v = actionView(x); if (v.status !== 'pending_approval') { err = `This request is ${v.status.replace('_', ' ')}.`; return; } x.status = 'approved'; x.approved_by = u.name; a = JSON.parse(JSON.stringify(x)); });
    if (err) return bad(res, err, err === 'Not found.' ? 404 : 400);
    let r;
    try {
      if (a.action_type === 'create_campaign') r = await createCampaign(a.payload, u);
      else if (a.action_type === 'enroll_leads') r = await enroll(a.payload.campaign_id, a.payload, u);
      else if (a.action_type === 'start_campaign') r = await startCampaign(a.payload.campaign_id, true, u); // approving = acknowledging the warnings shown with it
      else r = { error: 'Unknown request type.' };
    } catch (e) { r = { error: e.message }; }
    await mutateStore((st) => { const F = W(st); const x = F.actions.find((y) => y.id === a.id); if (!x) return; x.completed_at = iso(); if (r.error) { x.status = 'failed'; x.error_message = r.error; } else { x.status = 'executed'; x.result = r.campaign ? { campaign_id: r.campaign.id } : r.enrolled != null ? { enrolled: r.enrolled, skipped: r.skipped } : {}; } act(F, u, `${r.error ? 'approved but it failed' : 'approved'}: ${x.summary}`); });
    if (r.error) return bad(res, r.error, 400);
    const s2 = await readStore(); const done = G(s2).actions.find((y) => y.id === a.id);
    res.json({ ok: true, result: r, action: done ? actionView(done) : null });
  }, { human: true }));
  app.post(B + '/actions/:id/reject', gate(async (req, res, u) => {
    let err = ''; await mutateStore((st) => { const F = W(st); const x = F.actions.find((y) => y.id === req.params.id); if (!x) { err = 'Not found.'; return; } if (actionView(x).status !== 'pending_approval') { err = 'This request is no longer waiting.'; return; } x.status = 'rejected'; x.completed_at = iso(); x.rejected_by = u.name; act(F, u, `rejected: ${x.summary}`); });
    if (err) return bad(res, err, err === 'Not found.' ? 404 : 400); res.json({ ok: true });
  }, { human: true }));

  // ---------- replies & threads ----------
  app.get(B + '/replies', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); let R = F.replies.slice().reverse(); const q = req.query;
    if (q.campaign || q.campaign_id) R = R.filter((r) => r.campaign_id === (q.campaign || q.campaign_id));
    if (q.inbox || q.inbox_id) R = R.filter((r) => r.inbox_id === (q.inbox || q.inbox_id));
    if (q.lead || q.lead_id) R = R.filter((r) => r.lead_id === (q.lead || q.lead_id));
    if (q.category) R = R.filter((r) => r.category === q.category);
    if (q.hide_auto === '1') R = R.filter((r) => !r.is_auto_reply);
    if (q.from) R = R.filter((r) => r.received_at >= q.from); if (q.to) R = R.filter((r) => r.received_at <= q.to);
    const byLead = new Map(F.leads.map((l) => [l.id, l]));
    const per = clamp(q.per, 1, 500, 50); const page = clamp(q.page, 1, 100000, 1);
    res.json({ total: R.length, page, per, replies: R.slice((page - 1) * per, page * per).map((r) => { const l = byLead.get(r.lead_id) || {}; return Object.assign({}, r, { lead_name: [l.first_name, l.last_name].filter(Boolean).join(' '), company: l.company || '', campaign: (F.campaigns.find((c) => c.id === r.campaign_id) || {}).name || '', inbox: (F.inboxes.find((x) => x.id === r.inbox_id) || {}).email_address || '' }); }) });
  }));
  app.get(B + '/replies/:id', gate(async (req, res) => { const s = await readStore(); const r = G(s).replies.find((x) => x.id === req.params.id); if (!r) return bad(res, 'Reply not found.', 404); res.json({ reply: r }); }));
  app.put(B + '/replies/:id/category', gate(async (req, res, u) => {
    const cat = String((req.body || {}).category || ''); if (!CATS.includes(cat)) return bad(res, 'Pick one of: ' + CATS.join(', '));
    let ok = false; await mutateStore((st) => { const F = W(st); const r = F.replies.find((x) => x.id === req.params.id); if (!r) return; ok = true; r.category = cat; r.is_auto_reply = cat === 'auto_reply'; if (cat === 'unsubscribe') unsubscribeLead(F, r.lead_id, u); });
    if (!ok) return bad(res, 'Reply not found.', 404); res.json({ ok: true });
  }));
  function threadOf(F, id) {
    let e = F.enrollments.find((x) => x.id === id);
    if (!e) { const r = F.replies.find((x) => x.id === id || x.thread_id === id); if (r) e = F.enrollments.find((x) => x.id === r.thread_id) || { id: r.thread_id, lead_id: r.lead_id, campaign_id: r.campaign_id, inbox_id: r.inbox_id }; }
    if (!e) return null;
    const l = F.leads.find((x) => x.id === e.lead_id) || {};
    const items = F.sent.filter((x) => x.lead_id === e.lead_id && (x.campaign_id === e.campaign_id || x.thread_id === e.id)).map((x) => Object.assign({ kind: 'sent', at: x.sent_at }, sentView(x)))
      .concat(F.replies.filter((x) => x.thread_id === e.id || (x.lead_id === e.lead_id && x.campaign_id === e.campaign_id)).map((x) => Object.assign({ kind: 'reply', at: x.received_at }, x)))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    return { id: e.id, lead: leadView(F, l.id ? l : { id: '', custom: {} }), campaign: (F.campaigns.find((c) => c.id === e.campaign_id) || {}).name || '', campaign_id: e.campaign_id, inbox: (F.inboxes.find((x) => x.id === e.inbox_id) || {}).email_address || '', inbox_id: e.inbox_id, status: e.status, items };
  }
  app.get(B + '/threads/:id', gate(async (req, res) => { const s = await readStore(); const t = threadOf(G(s), req.params.id); if (!t) return bad(res, 'Thread not found.', 404); res.json({ thread: t }); }));
  app.post(B + '/threads/:id/reply', gate(async (req, res, u) => { // write back to a lead from the same inbox, in the same thread
    const text = str((req.body || {}).body, 20000); if (!text) return bad(res, 'Write your reply.');
    const s = await readStore(); const F = G(s); const t = threadOf(F, req.params.id); if (!t) return bad(res, 'Thread not found.', 404);
    const ib = F.inboxes.find((x) => x.id === t.inbox_id); if (!ib) return bad(res, 'The inbox for this thread was removed.');
    const l = F.leads.find((x) => x.id === t.lead.id); if (!l) return bad(res, 'Lead not found.');
    const last = t.items.slice().reverse().find((x) => x.message_id);
    const refs = t.items.map((x) => x.message_id).filter(Boolean);
    const subj0 = (t.items.find((x) => x.subject) || {}).subject || 'Following up';
    const subject = str((req.body || {}).subject, 300) || 'Re: ' + subj0.replace(/^re:\s*/i, '');
    const m = buildMail({ ib, to: l.email, toName: [l.first_name, l.last_name].filter(Boolean).join(' '), subject, text, inReplyTo: last && last.message_id, references: refs.slice(-10) });
    try { await smtpTalk(ib, dec(ib.passEnc), { to: l.email, raw: m.raw }); } catch (e) { return bad(res, 'Not sent: ' + e.message, 502); }
    await mutateStore((st) => { const X = W(st); X.sent.push({ id: uid(), lead_id: l.id, campaign_id: t.campaign_id, thread_id: t.id, inbox_id: ib.id, step_number: 0, subject, body: text.slice(0, CAP.body), status: 'sent', sent_at: iso(), message_id: m.messageId, manual: true, by: u.name }); trimLogs(X); act(X, u, `replied to ${l.email}`); });
    res.json({ ok: true });
  }, { human: true }));

  // ---------- dashboard ----------
  app.get(B + '/dashboard', gate(async (req, res, u) => {
    if (app.locals.fdLeadsKick) app.locals.fdLeadsKick(); // at most once a minute
    const s = await readStore(); const F = G(s);
    const today = iso().slice(0, 10);
    const human = F.replies.filter((r) => !r.is_auto_reply);
    const active = F.campaigns.filter((c) => c.status === 'active');
    res.json({
      me: { kind: u.kind, name: u.name },
      totals: { leads: F.leads.length, enrolled: F.enrollments.filter((e) => e.status === 'active' || e.status === 'pending').length, sent: F.sent.filter((x) => x.status === 'sent' && !x.manual).length, replied: new Set(human.map((r) => r.lead_id)).size, interested: new Set(human.filter((r) => r.category === 'interested').map((r) => r.lead_id)).size, bounced: F.leads.filter((l) => l.status === 'bounced').length, unsubscribed: F.leads.filter((l) => l.status === 'unsubscribed').length },
      replies: { total: human.length, today: human.filter((r) => String(r.received_at).slice(0, 10) === today).length, unread: human.filter((r) => !r.seen).length },
      campaigns: active.map((c) => campaignView(F, c)),
      campaign_count: { all: F.campaigns.length, active: active.length, draft: F.campaigns.filter((c) => c.status === 'draft').length, paused: F.campaigns.filter((c) => c.status === 'paused').length },
      inboxes: { total: F.inboxes.length, healthy: F.inboxes.filter((x) => x.health_state === 'healthy').length, warning: F.inboxes.filter((x) => x.health_state === 'warning').length, unhealthy: F.inboxes.filter((x) => x.health_state === 'unhealthy').length, list: F.inboxes.map((ib) => inboxView(F, ib)) },
      approvals: F.actions.filter((a) => actionView(a).status === 'pending_approval').length,
      jobs: F.jobs.filter((j) => j.status === 'running').map((j) => ({ id: j.id, label: j.label, done: j.done, total: j.total })),
      engine: { last_run_at: F.engine.lastDoneAt || null, last_send_at: F.engine.lastSendAt || null, last_error: F.engine.lastError || '' },
      recent_replies: human.slice(-6).reverse().map((r) => { const l = F.leads.find((x) => x.id === r.lead_id) || {}; return { id: r.id, thread_id: r.thread_id, lead_name: [l.first_name, l.last_name].filter(Boolean).join(' ') || r.from_email, company: l.company || '', category: r.category, received_at: r.received_at, snippet: String(r.body_text || '').slice(0, 140) }; }),
      activity: F.activity.slice(0, 15)
    });
  }));
  app.post(B + '/replies/seen', gate(async (req, res) => { const ids = new Set(Array.isArray((req.body || {}).ids) ? req.body.ids : []); await mutateStore((st) => { W(st).replies.forEach((r) => { if (ids.has(r.id) || ids.has('all')) r.seen = true; }); }); res.json({ ok: true }); }));

  // ---------- me, code, settings ----------
  app.get(B + '/me', wrap(async (req, res) => {
    noStore(res); const u = await who(req);
    if (!u) return res.json({ kind: 'none' });
    if (u.bad) return res.status(u.code).json({ error: u.bad });
    const s = await readStore(); const F = GA(s);
    let view = null;
    if (u.view && u.owner === 'admin') { const w = ((s.team && s.team.workers) || []).find((x) => x.id === u.view); if (w) view = { id: w.id, name: w.name, avatar: w.avatar || '' }; }
    const acc = u.kind === 'worker' ? F.access[u.id] || {} : {};
    res.json({ kind: u.kind, name: u.name, locked: !!u.locked, denied: !!u.denied, lock_wait: (() => { const lk = u.kind === 'worker' ? ((rawSpace(s, u.id) || {}).myLock || {}) : F.lock; return (lk.until || 0) > Date.now() ? Math.ceil((lk.until - Date.now()) / 60000) : 0; })(), own_lock: u.kind === 'worker' ? !!((rawSpace(s, u.id) || {}).myLock || {}).hash : undefined, settings: u.kind === 'admin' || u.kind === 'worker', admin: u.kind === 'admin', space: u.space || 'admin', owner_name: u.ownerName || u.name, view, own_image: u.kind === 'worker' ? !!acc.own_image : true });
  }));
  app.post(B + '/unlock', wrap(async (req, res) => {
    noStore(res);
    if (!isAdmin(req)) { // a worker opening their own Leads System with their own code
      const cw = app.locals.fdCurrentWorker; const r = cw ? await cw(req) : {}; const w = r && r.w;
      if (!w || w.status !== 'active') return res.status(401).json({ error: 'Sign in first.' });
      const s0 = await readStore(); const L0 = (rawSpace(s0, w.id) || {}).myLock;
      if (!L0 || !L0.hash) return res.json({ ok: true, no_lock: true });
      if ((L0.until || 0) > Date.now()) return res.status(429).json({ error: `Too many wrong tries. Try again in ${Math.ceil((L0.until - Date.now()) / 60000)} min.` });
      const c = String((req.body || {}).code || '').trim(); const good = /^\d{6}$/.test(c) && safeEq(wLockHash(w.id, c), L0.hash);
      let msg2 = '';
      await SPACE.run(w.id, () => mutateStore((st) => { const L = W(st).myLock; if (!L) return; if (good) { L.fails = 0; L.until = 0; return; } L.fails = (L.fails || 0) + 1; if (L.fails >= 4) { L.fails = 0; L.until = Date.now() + 15 * 60000; msg2 = 'Wrong code. Locked for 15 minutes.'; } else msg2 = `Wrong code. ${4 - L.fails} ${4 - L.fails === 1 ? 'try' : 'tries'} left.`; }));
      if (!good) return res.status(403).json({ error: msg2 });
      res.setHeader('Set-Cookie', wCookie(req, w.id, L0.hash));
      return res.json({ ok: true });
    }
    const s = await readStore(); const F = G(s);
    if (F.lock.until > Date.now()) return res.status(429).json({ error: `Too many wrong tries. Try again in ${Math.ceil((F.lock.until - Date.now()) / 60000)} min.` });
    const ok = codeOk((req.body || {}).code);
    let msg = '';
    await mutateStore((st) => { const X = W(st); if (ok) { X.lock = { fails: 0, until: 0 }; return; } X.lock.fails = (X.lock.fails || 0) + 1; if (X.lock.fails >= 4) { X.lock = { fails: 0, until: Date.now() + 15 * 60000 }; msg = 'Wrong code. Locked for 15 minutes.'; } else msg = `Wrong code. ${4 - X.lock.fails} ${4 - X.lock.fails === 1 ? 'try' : 'tries'} left.`; });
    if (!ok) return res.status(403).json({ error: msg });
    const exp = Date.now() + UNLOCK_MS;
    res.setHeader('Set-Cookie', `fd_fdl=${exp}.${unlockSig(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${UNLOCK_MS / 1000}${req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`);
    res.json({ ok: true, until: iso(exp) });
  }));
  app.post(B + '/lock', wrap(async (req, res) => { res.setHeader('Set-Cookie', ['fd_fdl=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0', 'fd_fdlw=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0']); res.json({ ok: true }); }));
  // a worker's own optional 6-digit code for their Leads System (the admin's code is separate)
  app.put(B + '/my-lock', gate(async (req, res, u) => {
    if (u.kind !== 'worker') return bad(res, 'The admin uses the main Leads System code.', 403);
    const c = String((req.body || {}).code || '').trim(); if (!/^\d{6}$/.test(c)) return bad(res, 'The code must be 6 digits.');
    if (/^(\d)\1{5}$/.test(c) || c === '123456' || c === '654321') return bad(res, 'Pick a code that is harder to guess.');
    const hash = wLockHash(u.id, c);
    await mutateStore((st) => { const F = W(st); F.myLock = { hash, set_at: iso(), fails: 0, until: 0 }; act(F, u, 'set their own 6-digit code'); });
    res.setHeader('Set-Cookie', wCookie(req, u.id, hash));
    res.json({ ok: true, own_lock: true });
  }, { human: true, mine: true }));
  app.delete(B + '/my-lock', gate(async (req, res, u) => {
    if (u.kind !== 'worker') return bad(res, 'Only for workers.', 403);
    await mutateStore((st) => { const F = W(st); F.myLock = null; act(F, u, 'removed their own code'); });
    res.json({ ok: true, own_lock: false });
  }, { human: true, mine: true }));
  const tickKey = () => hm('fdl-tick-v1').slice(0, 32);
  app.get(B + '/settings', gate(async (req, res, u) => {
    const s = await readStore(); const F = G(s); const A = GA(s);
    const out = { kind: u.kind, ai: F.aiKey ? { has_key: true, last4: F.aiKey.last4, created_at: F.aiKey.created_at, name: F.aiKey.name || 'AI assistant' } : { has_key: false }, api_base: baseUrl(A) + B, mcp_url: baseUrl(A) + B + '/mcp', brand: brandView(F), own_image: canOwnImage(s, u), designs: DESIGNS.list(), research_keys: { apify: !!F.scout.keys.apify, hunter: !!F.scout.keys.hunter }, limits: { leads: maxLeads() }, own_lock: u.kind === 'worker' ? !!(F.myLock && F.myLock.hash) : undefined, unlock_hours: UNLOCK_MS / 3600000 };
    if (u.kind === 'admin') {
      out.workers = ((s.team && s.team.workers) || []).filter((w) => w && w.status !== 'gone').map((w) => { const X = view(rawSpace(s, w.id)); const acc = A.access[w.id]; return { id: w.id, name: w.name, email: w.email || '', status: w.status, skills: w.skills || [], avatar: w.avatar || '', allowed: !!acc, own_image: !!(acc && acc.own_image), since: acc ? acc.at : null, stats: spaceStats(X) }; });
      out.engine = { last_run_at: A.engine.lastDoneAt || null, last_send_at: A.engine.lastSendAt || null, last_error: A.engine.lastError || '', cron_url: baseUrl(A) + B + '/tick?key=' + tickKey() };
      out.unlock_hours = UNLOCK_MS / 3600000;
    }
    res.json(out);
  }, { mine: true, human: true }));
  app.put(B + '/access', gate(async (req, res, u) => {
    const b = req.body || {}; const wid = String(b.worker_id || '');
    const s = await readStore(); const w = ((s.team && s.team.workers) || []).find((x) => x.id === wid); if (!w) return bad(res, 'Worker not found.', 404);
    const was = !!GA(s).access[wid];
    const allowed = b.allowed == null ? was : !!b.allowed;
    await mutateStore((st) => {
      const F = WA(st);
      if (!allowed) { delete F.access[wid]; act(F, u, `removed ${w.name} from the Leads System (their own one is kept, switched off)`); return; }
      const prev = F.access[wid] || { at: iso() };
      F.access[wid] = Object.assign({}, prev, b.own_image != null ? { own_image: !!b.own_image } : {});
      if (!was) act(F, u, `gave ${w.name} their own Leads System`);
      if (b.own_image != null && !!prev.own_image !== !!b.own_image) act(F, u, `${b.own_image ? 'let' : 'stopped'} ${w.name} ${b.own_image ? 'use' : 'using'} their own picture in emails`);
    });
    if (allowed && !was && app.locals.fdPushWorkers) keepAlive(Promise.resolve(app.locals.fdPushWorkers([wid], { title: 'Leads System', body: 'The admin gave you your own Leads System. Open the Leads tab.', q: '#leads', tag: 'fdl-access' })).catch(() => 0));
    res.json({ ok: true });
  }, { admin: true, mine: true }));
  app.post(B + '/ai-key', gate(async (req, res, u) => {
    const key = 'fdl_' + crypto.randomBytes(24).toString('base64url');
    await mutateStore((st) => { const F = W(st); F.aiKey = { hash: sha(key), last4: key.slice(-4), created_at: iso(), name: str((req.body || {}).name, 60) || 'AI assistant' }; act(F, u, 'made a new AI key (the old one stops working)'); });
    res.json({ ok: true, key });
  }, { human: true, mine: true }));
  app.delete(B + '/ai-key', gate(async (req, res, u) => { await mutateStore((st) => { const F = W(st); F.aiKey = null; act(F, u, 'switched off the AI key'); }); res.json({ ok: true }); }, { human: true, mine: true }));

  // ---------- email look (Task 61): 15 designs, or none = an ordinary email ----------
  const HEX = /^#[0-9a-f]{6}$/i;
  function canOwnImage(s, u) { const sp = u.viewing || u.space || 'admin'; return sp === 'admin' ? true : !!(GA(s).access[sp] || {}).own_image; }
  function brandView(F) { const b = F.brand || {}; return { design: b.design == null ? 'none' : String(b.design), accent: b.accent || '', sender_name: b.sender_name || '', company: b.company || '', role: b.role || '', website: b.website || '', phone: b.phone || '', signature: b.signature || '', signature_on_plain: b.signature_on_plain !== false, has_image: !!b.image, image: b.image ? `data:${b.image_type || 'image/jpeg'};base64,${b.image}` : '', image_shape: b.image_shape || 'circle', no_site_links: !!b.no_site_links, updated_at: b.updated_at || null }; }
  function cleanBrand(body, prev) {
    const b = Object.assign({}, prev || {}); const x = body || {};
    if (x.design != null) { const d = String(x.design); b.design = d === 'none' || d === '' ? 'none' : DESIGNS.get(d) ? d : (b.design || 'none'); }
    if (x.accent != null) b.accent = HEX.test(String(x.accent)) ? String(x.accent).toLowerCase() : '';
    ['sender_name', 'company', 'role', 'phone'].forEach((k) => { if (x[k] != null) b[k] = str(x[k], 120); });
    if (x.website != null) { const w = str(x.website, 200); b.website = /^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(w) ? w : ''; }
    if (x.signature != null) b.signature = String(x.signature).replace(/\u0000/g, '').slice(0, 600);
    if (x.signature_on_plain != null) b.signature_on_plain = !!x.signature_on_plain;
    if (x.no_site_links != null) b.no_site_links = !!x.no_site_links;
    if (x.image_shape != null) b.image_shape = ['circle', 'square', 'logo'].includes(x.image_shape) ? x.image_shape : 'circle';
    if (x.image === null || x.image === '') { delete b.image; delete b.image_type; }
    else if (typeof x.image === 'string') {
      const m = /^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(x.image);
      if (!m) return { error: 'The picture must be a PNG, JPG, GIF or WebP image.' };
      if (m[2].length > 200000) return { error: 'The picture is too big. Use one under 140 KB (the page shrinks it for you).' };
      b.image = m[2]; b.image_type = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
    }
    b.updated_at = iso();
    return { brand: b };
  }
  // what the design gets: the sender's own details (never First Digitals')
  function designCtx(F, ib, ownImage, imgSrc) {
    const b = F.brand || {};
    return { name: b.sender_name || (ib && ib.display_name) || '', company: b.company || '', role: b.role || '', website: b.website || '', phone: b.phone || '', signature: b.signature || '', accent: b.accent || '', shape: b.image_shape || 'circle', image: ownImage && b.image ? (imgSrc || `data:${b.image_type || 'image/jpeg'};base64,${b.image}`) : '' };
  }
  app.get(B + '/designs', gate(async (req, res, u) => { const s = await readStore(); const F = G(s); res.json({ designs: DESIGNS.list(), current: brandView(F), own_image: canOwnImage(s, u) }); }));
  app.get(B + '/brand', gate(async (req, res, u) => { const s = await readStore(); res.json({ brand: brandView(G(s)), own_image: canOwnImage(s, u) }); }));
  app.put(B + '/brand', gate(async (req, res, u) => {
    const s = await readStore(); const own = canOwnImage(s, u);
    if (typeof (req.body || {}).image === 'string' && req.body.image && !own) return bad(res, 'The admin has not switched on your own picture in emails yet.', 403);
    let err = ''; let out = null;
    await mutateStore((st) => { const F = W(st); const r = cleanBrand(req.body, F.brand); if (r.error) { err = r.error; return; } F.brand = r.brand; out = brandView(F); });
    if (err) return bad(res, err);
    res.json({ ok: true, brand: out });
  }, { human: true, mine: true }));
  // see a design with sample words (or the body you send), as the lead would
  app.post(B + '/designs/preview', gate(async (req, res, u) => {
    const s = await readStore(); const F = G(s); const b = req.body || {};
    const tmp = cleanBrand(b.brand || {}, F.brand); const brand = tmp.error ? F.brand : tmp.brand;
    const ib = F.inboxes[0] || { display_name: brand.sender_name || u.name, email_address: 'you@example.com' };
    const sample = String(b.body || `Hi Alex,\n\nI came across your coaching page and loved how clearly you explain your method.\n\nWould you be open to a short chat this week about getting more clients from your videos?${brand.signature ? '' : `\n\nThanks,\n${(brand.sender_name || ib.display_name || u.name || '').split(/\s+/)[0]}`}`);
    const d = b.design != null ? String(b.design) : String(brand.design || 'none');
    const ctx = designCtx({ brand }, ib, canOwnImage(s, u));
    const sig = (d === 'none' && brand.signature_on_plain !== false) ? DESIGNS.textSignature(ctx) : '';
    const html = d === 'none' ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222;padding:16px">${textToHtml(sample + sig)}</div>` : DESIGNS.render(d, Object.assign({}, ctx, { body: textToHtml(sample) }));
    res.json({ design: d, html: html || '' });
  }, { viewOk: true }));
  app.put(B + '/scout/keys', gate(async (req, res, u) => {
    const b = req.body || {};
    await mutateStore((st) => { const F = W(st); ['apify', 'hunter'].forEach((k) => { if (b[k] === null || b[k] === '') delete F.scout.keys[k]; else if (typeof b[k] === 'string' && b[k].trim()) F.scout.keys[k] = enc(b[k].trim().slice(0, 300)); }); act(F, u, 'changed the research keys'); });
    const s = await readStore(); const F = G(s); res.json({ ok: true, research_keys: { apify: !!F.scout.keys.apify, hunter: !!F.scout.keys.hunter } });
  }, { human: true, mine: true }));

  // ---------- the team's own Leads Systems (admin) ----------
  function spaceStats(X) {
    const human = X.replies.filter((r) => !r.is_auto_reply);
    const runs = (X.scout && X.scout.runs) || [];
    return { leads: X.leads.length, campaigns: X.campaigns.length, active_campaigns: X.campaigns.filter((c) => c.status === 'active').length, inboxes: X.inboxes.length, sent: X.sent.filter((x) => x.status === 'sent').length, replies: human.length, interested: human.filter((r) => r.category === 'interested').length, research_runs: runs.length, researched: runs.reduce((n, r) => n + ((r.results || []).length), 0), last_activity: (X.activity[0] || {}).at || null };
  }
  function researchSummary(X) { return ((X.scout && X.scout.runs) || []).slice().reverse().slice(0, 8).map((r) => ({ id: r.id, name: r.name, keywords: (r.params || {}).keywords, location: (r.params || {}).location, source: (r.params || {}).source, status: r.status, created_at: r.created_at, found: (r.results || []).filter((x) => x.status === 'qualified').length, with_email: (r.results || []).filter((x) => x.email).length })); }
  app.get(B + '/spaces', gate(async (req, res, u) => {
    if (u.owner !== 'admin') return bad(res, 'Only the admin can see the team.', 403);
    const s = await readStore(); const A = GA(s);
    const spaces = ((s.team && s.team.workers) || []).filter((w) => w && (A.access[w.id] || rawSpace(s, w.id))).map((w) => { const X = view(rawSpace(s, w.id)); return { worker_id: w.id, name: w.name, avatar: w.avatar || '', allowed: !!A.access[w.id], own_image: !!(A.access[w.id] || {}).own_image, stats: spaceStats(X), research: researchSummary(X) }; });
    res.json({ spaces, admin: { stats: spaceStats(A), research: researchSummary(A) } });
  }));
  // the study: what everybody researches and what works (free, no outside AI)
  app.get(B + '/study', gate(async (req, res, u) => {
    if (u.owner !== 'admin') return bad(res, 'Only the admin can see the team study.', 403);
    const s = await readStore(); const A = GA(s);
    const people = [{ id: 'admin', name: 'You', X: A }].concat(((s.team && s.team.workers) || []).filter((w) => rawSpace(s, w.id)).map((w) => ({ id: w.id, name: w.name, X: view(rawSpace(s, w.id)) })));
    const kw = {}; const loc = {}; let runs = 0; let checked = 0; let qualified = 0; let emails = 0;
    const rows = people.map((p) => {
      const R = (p.X.scout && p.X.scout.runs) || []; runs += R.length;
      R.forEach((r) => { const k = String((r.params || {}).keywords || '').toLowerCase().trim(); const l = String((r.params || {}).location || '').toLowerCase().trim(); const res2 = r.results || []; const q = res2.filter((x) => x.status === 'qualified').length; checked += res2.length; qualified += q; emails += res2.filter((x) => x.email).length; if (k) { kw[k] = kw[k] || { keywords: k, runs: 0, found: 0, people: new Set() }; kw[k].runs++; kw[k].found += q; kw[k].people.add(p.name); } if (l) { loc[l] = loc[l] || { location: l, runs: 0, found: 0 }; loc[l].runs++; loc[l].found += q; } });
      const st = spaceStats(p.X); const reply_rate = st.sent ? Math.round((st.replies / st.sent) * 1000) / 10 : 0;
      const niches = {}; p.X.leads.forEach((l) => { const n = String((l.custom || {}).niche || '').toLowerCase().trim(); if (n) niches[n] = (niches[n] || 0) + 1; });
      return { id: p.id, name: p.name, stats: st, reply_rate, top_niches: Object.entries(niches).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, c]) => ({ niche: n, leads: c })), recent: researchSummary(p.X).slice(0, 3) };
    });
    const topK = Object.values(kw).map((x) => ({ keywords: x.keywords, runs: x.runs, found: x.found, people: [...x.people] })).sort((a, b) => b.runs - a.runs).slice(0, 10);
    const topL = Object.values(loc).sort((a, b) => b.runs - a.runs).slice(0, 10);
    const notes = [];
    if (!runs) notes.push('Nobody has run a research search yet.');
    else {
      notes.push(`${runs} research run${runs === 1 ? '' : 's'} so far: ${checked} profiles checked, ${qualified} qualified (${checked ? Math.round((qualified / checked) * 100) : 0}%), ${emails} with an email.`);
      if (topK[0]) notes.push(`Most searched: "${topK[0].keywords}" (${topK[0].runs} run${topK[0].runs === 1 ? '' : 's'}, by ${topK[0].people.join(', ')}).`);
      const best = topK.filter((x) => x.runs).sort((a, b) => b.found / b.runs - a.found / a.runs)[0]; if (best && best !== topK[0]) notes.push(`Finds the most per run: "${best.keywords}" (${Math.round(best.found / best.runs)} per run).`);
      const dup = topK.filter((x) => x.people.length > 1); if (dup.length) notes.push(`Overlap: ${dup.map((x) => `"${x.keywords}" (${x.people.join(' & ')})`).join(', ')} is researched by more than one person. Split places or niches to avoid emailing the same coaches twice.`);
    }
    const replied = rows.filter((r) => r.stats.sent >= 20).sort((a, b) => b.reply_rate - a.reply_rate);
    if (replied[0]) notes.push(`Best reply rate: ${replied[0].name} (${replied[0].reply_rate}% of ${replied[0].stats.sent} emails).`);
    res.json({ notes, people: rows, top_keywords: topK, top_locations: topL, totals: { runs, checked, qualified, emails } });
  }));
  app.get(B + '/help', wrap(async (req, res) => { noStore(res); res.json(apiHelp()); }));
  function apiHelp() {
    return {
      name: 'First Digitals Leads System API', auth: 'Send your key in the X-Leads-Key header (or Authorization: Bearer fdl_...). Each key works on ONE Leads System: the admin\'s, or a worker\'s own.', base: '/api/fdl',
      mcp: { url: '/api/fdl/mcp', also: '/api/fdl/mcp/<your key> for apps that only take a URL', transport: 'Streamable HTTP (JSON, no SSE)', tools: require('./fd-mcp.js').TOOLS.map((t) => t[0]) },
      research: ['POST /scout/runs {keywords, location, source:"instagram"|"websites", limit, min_followers, min_posts, require_website, require_email, verify_linkedin, skip_known} -> works ~15 s, returns the run', 'POST /scout/runs/:id/continue -> ~20 s more work; repeat until status "done"', 'GET /scout/runs/:id?only=qualified|rejected|with_email', 'POST /scout/runs/:id/add {result_ids?, list_name | list_id, include_without_email} -> leads', 'GET /scout/runs/:id/export?format=csv|json', 'POST /scout/profile {handle | website}', 'POST /scout/email {website, name?}', 'POST /scout/linkedin {name, location, keywords}', 'POST /scout/search {query, page}'],
      email_look: ['GET /designs: 15 designs + "none" (an ordinary email) and the current look', 'Campaign field design: "" = my default, "none" = ordinary email, "1".."15" = a design'],
      rules: ['Creating a campaign, enrolling leads and starting a campaign return 202 with pending_approval: the admin approves them in the Leads System.', 'Custom fields are written {{custom:key}} in templates. Standard: {{first_name}} {{last_name}} {{company}} {{title}} {{sender_name}} {{unsubscribe_link}}. Journey: {{email_1.subject}} {{last_email.sent_day}}. Fallback: {{first_name|there}}.', 'Updating custom_fields keeps keys you leave out (no wipes). Send a key as null to remove it. You may still send the full dict.', 'A later email with an empty subject goes as "Re: <first subject>" in the same thread.', 'Deleting and Settings are not available to the AI.'],
      endpoints: ['GET /leads?q=&status=&list=&campaign=&inbox=&verify=safe,catch_all|unchecked|bad&segment=&location=&field=&value=&page=&per=', 'POST /verify/email {email}', 'POST /verify/emails {emails:[...]} (up to 20)', 'POST /leads/verify {lead_ids | all:true | list_id | segment_id, reverify}', 'POST /lists/:id/verify {reverify}', 'POST /campaigns/:id/verify {reverify}', 'GET /verifications/:job_id', 'GET /verifications', 'GET /verify/status', 'GET /audience', 'PUT /audience/icp {niche, location, offer, tone, notes}', 'PUT /audience/fields {fields:[{key,label,default}]}', 'GET|POST /segments {name, filters:{verify, list, q, location, field, value, personalized}}', 'PUT|DELETE /segments/:id', 'POST /segments/preview {filters}', 'GET /personalize/verified?verdicts=safe&include_catch_all=&limit= (for your AI)', 'POST /personalize/verified {verdicts, include_catch_all, segment_id, overwrite, mode:"builtin"|"ai"}', 'POST /leads', 'GET|PUT /leads/:id', 'POST /leads/import {csv | leads:[...], list_id | new_list_name, update_existing, dry_run}', 'GET /leads/export?format=csv|json', 'POST /leads/personalize {leads:[{lead_id|email, custom_fields}]}', 'POST /leads/:id/verify', 'POST /leads/verify {lead_ids}', 'GET /verifications/:job_id', 'GET|POST /lists', 'GET|PUT /lists/:id', 'POST|DELETE /lists/:id/leads {lead_ids}', 'POST /lists/:id/verify', 'GET /inboxes', 'GET /inboxes/:id', 'POST /inboxes/:id/health', 'GET /campaigns', 'POST /campaigns (approval)', 'GET|PUT /campaigns/:id', 'GET /campaigns/:id/stats', 'GET /campaigns/:id/leads', 'POST /campaigns/:id/preview', 'POST /campaigns/:id/enroll {lead_ids | list_ids} (approval)', 'POST /campaigns/:id/start {acknowledge_warnings} (approval)', 'POST /campaigns/:id/pause', 'POST /campaigns/:id/resume', 'GET /actions', 'GET /actions/:id', 'GET /replies?campaign=&inbox=&lead=&category=', 'GET /replies/:id', 'PUT /replies/:id/category', 'GET /threads/:id', 'GET /dashboard'],
      step_types: { email: '{type:"email", subject, body, subject_b?, body_b?, if_missing:"skip"|"send"|"stop"}', wait: '{type:"wait", wait_days}', if: '{type:"if", condition:{type:"replied"|"opened"|"clicked"|"field"|"verified", field?, negate?}, then_steps:{action:"next"|"end"|"goto", step?}, else_steps:{...}}', end: '{type:"end"}' }
    };
  }

  // ---------- notifications ----------
  async function notifyAdmin(payload) {
    try { if (!push) return; const s = await readStore(); const subs = Array.isArray(s.adminPush) ? s.adminPush : []; if (subs.length) await push.sendMany(subs, Object.assign({ url: '/leads-system#' + (payload.page || 'replies') }, payload), s); } catch (_) {}
  }
  // the owner of the Leads System this happens in: the admin, or the worker whose own one it is
  async function notifyTeam(payload) {
    const sp = curSpace();
    if (sp === 'admin') return notifyAdmin(payload);
    try { if (app.locals.fdPushWorkers) await app.locals.fdPushWorkers([sp], Object.assign({}, payload, { url: '/team/#leads' })); } catch (_) {}
  }

  // ---------- unsubscribe, opens, clicks (public links in the emails) ----------
  // links in the emails: "<id>.<sig>" for the admin's, "<workerId>~<id>.<sig>" for a worker's own Leads System
  const tok = (kind, id) => { const sp = curSpace(); const base = sp === 'admin' ? id : `${sp}~${id}`; return `${base}.${hm(kind + ':' + base).slice(0, 16)}`; };
  const untokS = (kind, t) => { const v = String(t || ''); const i = v.lastIndexOf('.'); if (i < 1) return null; const base = v.slice(0, i); if (!safeEq(v.slice(i + 1), hm(kind + ':' + base).slice(0, 16))) return null; const j = base.indexOf('~'); return j > 0 ? { sp: base.slice(0, j), id: base.slice(j + 1) } : { sp: 'admin', id: base }; };
  const untok = (kind, t) => { const x = untokS(kind, t); return x ? x.id : null; };
  function unsubscribeLead(F, leadId, u) {
    const l = F.leads.find((x) => x.id === leadId); if (!l) return false;
    l.status = 'unsubscribed'; l.stopped_reason = 'unsubscribed'; l.updated_at = iso();
    F.enrollments.forEach((e) => { if (e.lead_id === leadId && (e.status === 'active' || e.status === 'pending')) { e.status = 'stopped'; e.stopped_reason = 'unsubscribed'; } });
    act(F, u || null, `${l.email} unsubscribed`);
    return true;
  }
  const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f4f2;color:#1b1412;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}main{background:#fff;border-radius:16px;padding:32px;max-width:440px;box-shadow:0 10px 40px -20px rgba(0,0,0,.3);text-align:center}h1{font-size:22px;margin:0 0 10px}p{color:#5c514d;line-height:1.5}button{background:#c81e1e;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer}</style></head><body><main>${body}</main></body></html>`;
  app.get('/fdl/u/:t', wrap(async (req, res) => {
    noStore(res); const id = untok('u', req.params.t);
    if (!id) return res.status(404).send(page('Link not valid', '<h1>This link is not valid</h1><p>You can simply reply to the email and ask to be removed.</p>'));
    res.send(page('Unsubscribe', `<h1>Stop these emails?</h1><p>Press the button and you will not get any more emails like this from us.</p><form method="post"><button type="submit">Unsubscribe</button></form>`));
  }));
  app.post('/fdl/u/:t', wrap(async (req, res) => {
    noStore(res); const x = untokS('u', req.params.t);
    if (!x) return res.status(404).send(page('Link not valid', '<h1>This link is not valid</h1>'));
    await SPACE.run(x.sp, () => mutateStore((st) => { unsubscribeLead(W(st), x.id, null); }));
    res.send(page('Unsubscribed', '<h1>You are unsubscribed</h1><p>You will not get any more of these emails. Sorry for the bother.</p>'));
  }));
  const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  app.get('/fdl/o/:t', (req, res) => {
    res.setHeader('Content-Type', 'image/gif'); res.setHeader('Cache-Control', 'no-store, private'); res.end(GIF);
    const k = untokS('o', String(req.params.t).replace(/\.gif$/, '')); if (!k) return; const id = k.id;
    keepAlive(SPACE.run(k.sp, () => mutateStore((st) => { const x = W(st).sent.find((y) => y.id === id); if (x) { x.opens = (x.opens || 0) + 1; if (!x.opened_at) x.opened_at = iso(); } })).catch(() => 0));
  });
  app.get('/fdl/c/:t', wrap(async (req, res) => {
    const k = untokS('c', req.params.t); const id = k && k.id; const url = String(req.query.u || '');
    if (!id || !/^https?:\/\//i.test(url) || !safeEq(String(req.query.s || ''), hm('cu:' + id + ':' + url).slice(0, 16))) return res.status(400).send('Link not valid');
    await SPACE.run(k.sp, () => mutateStore((st) => { const x = W(st).sent.find((y) => y.id === id); if (x) { x.clicks = (x.clicks || 0) + 1; if (!x.clicked_at) x.clicked_at = iso(); } })).catch(() => 0);
    res.redirect(302, url);
  }));

  // ============================================================
  // THE ENGINE
  // ============================================================
  function trimLogs(F) {
    if (F.sent.length > CAP.sent) F.sent = F.sent.slice(-CAP.sent);
    if (F.replies.length > CAP.replies) F.replies = F.replies.slice(-CAP.replies);
  }
  function hasReplied(F, e) { return F.replies.some((r) => r.lead_id === e.lead_id && !r.is_auto_reply && (r.campaign_id === e.campaign_id || r.received_at >= e.enrolled_at)); }
  function evalCond(F, e, st, lead) {
    const c = st.condition || {}; let r = false;
    const sent = F.sent.filter((x) => x.lead_id === e.lead_id && x.campaign_id === e.campaign_id);
    if (c.type === 'replied') r = hasReplied(F, e);
    else if (c.type === 'opened') r = sent.some((x) => x.opened_at);
    else if (c.type === 'clicked') r = sent.some((x) => x.clicked_at);
    else if (c.type === 'field') r = !!String((lead.custom || {})[c.field] || '').trim();
    else if (c.type === 'verified') r = c.verdict ? String(c.verdict).split(',').includes(vStatus(lead)) : vStatus(lead) === 'safe';
    return c.negate ? !r : r;
  }
  function finish(F, e, status, reason) {
    e.status = status; e.stopped_reason = reason || null; e.next_send_at = null;
    const l = F.leads.find((x) => x.id === e.lead_id);
    if (l && status === 'stopped' && reason && !['replied', 'bounced', 'unsubscribed'].includes(l.status)) l.stopped_reason = reason;
    if (l && status === 'completed' && l.status === 'enrolled') l.status = 'new';
  }
  // move past wait / if / end steps. Returns 'email' when the next thing is an email that is due now.
  function advance(F, c, e, now) {
    const lead = F.leads.find((x) => x.id === e.lead_id) || {};
    for (let guard = 0; guard < 60; guard++) {
      const st = (c.steps || [])[e.step_index];
      if (!st) { finish(F, e, 'completed'); return 'done'; }
      if (st.type === 'email') return 'email';
      if (st.type === 'end') { finish(F, e, 'completed'); return 'done'; }
      if (st.type === 'wait') { e.step_index++; const days = Number(st.wait_days) || 0; if (days > 0) { e.next_send_at = iso(now + days * DAY * TS); return 'wait'; } continue; }
      if (st.type === 'if') {
        const yes = evalCond(F, e, st, lead); const a = (yes ? st.then_steps : st.else_steps) || { action: 'next' };
        (e.history = e.history || []).push({ at: iso(now), step: st.step_number, type: 'if', result: yes });
        if (a.action === 'end') { finish(F, e, 'completed', 'condition'); return 'done'; }
        if (a.action === 'goto') { const to = clamp(a.step, 1, c.steps.length, e.step_index + 2) - 1; e.step_index = to <= e.step_index ? e.step_index + 1 : to; continue; } // only forward jumps (no endless loops)
        e.step_index++; continue;
      }
      e.step_index++;
    }
    return 'done';
  }
  function afterEmail(c, e, at) {
    e.step_index++;
    let days = 0;
    while ((c.steps || [])[e.step_index] && c.steps[e.step_index].type === 'wait') { days += Number(c.steps[e.step_index].wait_days) || 0; e.step_index++; }
    e.next_send_at = days ? iso(at + days * DAY * TS) : null;
  }
  const inboxReady = (ib, now, day) => ib && ib.status === 'active' && ib.can_send_campaigns && ib.passEnc && !(ib.next_ok_at && Date.parse(ib.next_ok_at) > now) && !(ib.day && ib.day.d === day && ib.day.n >= (ib.daily_limit || 40));

  // one sending round: at most one email per inbox (the random gap between sends is per inbox)
  async function sendRound(deadline) {
    const now = Date.now();
    // 1) move every due enrollment past waits / conditions, apply stop-on-reply
    let touched = false;
    {
      const s = await readStore(); const F = G(s);
      const live = new Set(F.campaigns.filter((c) => c.status === 'active').map((c) => c.id));
      const camp = new Map(F.campaigns.map((c) => [c.id, c]));
      touched = F.enrollments.some((e) => {
        if (!live.has(e.campaign_id) || e.status !== 'active') return false;
        const c = camp.get(e.campaign_id);
        if (c.stop_on_reply && hasReplied(F, e)) return true;
        return (!e.next_send_at || Date.parse(e.next_send_at) <= now) && ((c.steps || [])[e.step_index] || {}).type !== 'email';
      });
    }
    if (touched) {
      await mutateStore((st) => {
        const F = W(st);
        F.campaigns.filter((c) => c.status === 'active').forEach((c) => {
          F.enrollments.forEach((e) => {
            if (e.campaign_id !== c.id || e.status !== 'active') return;
            if (c.stop_on_reply && hasReplied(F, e)) { finish(F, e, 'stopped', 'replied'); return; }
            if (e.next_send_at && Date.parse(e.next_send_at) > now) return;
            advance(F, c, e, now);
          });
        });
      });
    }
    // 2) plan: per inbox, the oldest due email
    const s = await readStore(); const F = G(s);
    const ownImage = curSpace() === 'admin' || !!(GA(s).access[curSpace()] || {}).own_image;
    const jobs = []; const usedInbox = new Set(); const perCampaign = {};
    const leads = new Map(F.leads.map((l) => [l.id, l]));
    const utcDay = tzParts('UTC', now).day;
    for (const c of F.campaigns.filter((x) => x.status === 'active')) {
      if (!inWindow(c, now)) continue;
      const day = tzParts(c.timezone, now).day;
      const left = (c.daily_cap || 30) - (c.day && c.day.d === day ? c.day.n : 0);
      if (left <= 0) continue;
      perCampaign[c.id] = 0;
      const due = F.enrollments.filter((e) => e.campaign_id === c.id && e.status === 'active' && (!e.next_send_at || Date.parse(e.next_send_at) <= now) && ((c.steps || [])[e.step_index] || {}).type === 'email')
        .sort((a, b) => String(a.next_send_at || a.enrolled_at).localeCompare(String(b.next_send_at || b.enrolled_at)));
      for (const e of due) {
        if (perCampaign[c.id] >= left) break;
        if (usedInbox.has(e.inbox_id)) continue;
        const ib = F.inboxes.find((x) => x.id === e.inbox_id);
        if (!inboxReady(ib, now, utcDay)) continue;
        const l = leads.get(e.lead_id);
        if (!l || ['bounced', 'unsubscribed', 'paused'].includes(l.status) || (c.stop_on_reply && l.status === 'replied' && hasReplied(F, e))) continue;
        usedInbox.add(e.inbox_id); perCampaign[c.id]++;
        jobs.push({ c, e, ib, l, ownImage });
      }
    }
    if (!jobs.length) return 0;
    // 3) write and send (in parallel, one per inbox)
    const results = await Promise.all(jobs.map((j) => (Date.now() > deadline - 2000 ? null : sendOne(F, j).catch((err) => ({ error: err })))));
    // 4) record
    let sentN = 0;
    await mutateStore((st) => {
      const X = W(st);
      results.forEach((r, i) => {
        if (!r) return; const j = jobs[i];
        const e = X.enrollments.find((y) => y.id === j.e.id); const c = X.campaigns.find((y) => y.id === j.c.id); const ib = X.inboxes.find((y) => y.id === j.ib.id); const l = X.leads.find((y) => y.id === j.l.id);
        if (!e || !c || !ib || !l) return;
        const at = Date.now(); const st0 = c.steps[e.step_index] || {};
        const gap = (c.min_delay_seconds || 30) + Math.random() * Math.max(0, (c.max_delay_seconds || 120) - (c.min_delay_seconds || 30));
        if (r.skip) {
          (e.history = e.history || []).push({ at: iso(at), step: st0.step_number, type: 'skipped', reason: r.skip });
          if (r.stop) finish(X, e, 'stopped', 'missing fields'); else afterEmail(c, e, at);
          return;
        }
        if (r.error) {
          const err = r.error; const msg = String(err.message || err).slice(0, 300);
          X.sent.push({ id: uid(), lead_id: l.id, campaign_id: c.id, thread_id: e.id, inbox_id: ib.id, step_number: st0.step_number, subject: r.subject || '', body: '', status: err.kind === 'recipient' ? 'bounced' : 'failed', error: msg, sent_at: iso(at), message_id: null });
          if (err.kind === 'recipient') { l.status = 'bounced'; l.stopped_reason = 'bounced'; finish(X, e, 'stopped', 'bounced'); act(X, null, `${l.email} bounced (the server refused it)`); }
          else if (err.kind === 'auth' || err.kind === 'config') { ib.can_send_campaigns = false; ib.health_state = 'unhealthy'; ib.last_error = msg; act(X, null, `${ib.email_address} stopped sending: ${msg}`); }
          else { ib.health_state = 'warning'; ib.last_error = msg; e.next_send_at = iso(at + 10 * 60000); ib.next_ok_at = iso(at + 5 * 60000); }
          X.engine.lastError = `${ib.email_address}: ${msg}`;
          trimLogs(X); return;
        }
        X.sent.push({ id: r.id, lead_id: l.id, campaign_id: c.id, thread_id: e.id, inbox_id: ib.id, step_number: st0.step_number, variant: r.variant, subject: r.subject, body: r.text.slice(0, CAP.body), status: 'sent', sent_at: iso(at), message_id: r.messageId });
        e.history = e.history || []; e.history.push({ at: iso(at), step: st0.step_number, type: 'sent', sent_id: r.id });
        e.current_step = (e.current_step || 0) + 1; e.last_step_sent_at = iso(at);
        e.message_ids = (e.message_ids || []).concat(r.messageId).slice(-12); if (!e.first_subject) e.first_subject = r.subject;
        afterEmail(c, e, at);
        if (!(c.steps || []).slice(e.step_index).some((x) => x.type === 'email')) finish(X, e, 'completed'); // nothing more to send
        if (!['replied', 'bounced', 'unsubscribed'].includes(l.status)) l.status = 'sent';
        l.current_step = e.current_step; l.last_email_sent_at = iso(at);
        const day = tzParts(c.timezone, at).day; c.day = c.day && c.day.d === day ? { d: day, n: c.day.n + 1 } : { d: day, n: 1 }; c.last_send_at = iso(at);
        const ud = tzParts('UTC', at).day; ib.day = ib.day && ib.day.d === ud ? { d: ud, n: ib.day.n + 1 } : { d: ud, n: 1 };
        ib.next_ok_at = iso(at + gap * 1000 * TS);
        if (ib.health_state === 'warning' && /took too long|Could not reach/.test(ib.last_error || '')) { ib.health_state = 'healthy'; ib.last_error = ''; }
        X.engine.lastSendAt = iso(at); X.engine.lastError = '';
        sentN++;
      });
      // campaigns with nobody left to send to are done
      X.campaigns.forEach((c) => { if (c.status !== 'active') return; const en = X.enrollments.filter((e) => e.campaign_id === c.id); if (en.length && !en.some((e) => e.status === 'active' || e.status === 'pending')) { c.status = 'completed'; c.completed_at = iso(); act(X, null, `campaign "${c.name}" finished`); } });
      trimLogs(X);
    });
    return sentN;
  }
  // write one email for one lead and send it
  async function sendOne(F, { c, e, ib, l, ownImage }) {
    const st = c.steps[e.step_index];
    const variant = (st.subject_b || st.body_b) && parseInt(sha(l.id + st.id).slice(0, 8), 16) % 2 ? 'B' : 'A';
    const subjT = variant === 'B' && st.subject_b ? st.subject_b : st.subject; const bodyT = variant === 'B' && st.body_b ? st.body_b : st.body;
    const history = (e.history || []).filter((h) => h.type === 'sent').map((h) => F.sent.find((x) => x.id === h.sent_id)).filter(Boolean);
    const brand = F.brand || {}; const noLinks = !!brand.no_site_links; // "keep the site's links out of my emails"
    const unsub = noLinks ? `mailto:${ib.email_address}?subject=Unsubscribe` : baseUrl(F) + '/fdl/u/' + tok('u', l.id);
    const ctx = { lead: l, inbox: ib, history, unsub, fields: AUD.fieldMap(F) };
    const subj = render(subjT, ctx); const body = render(bodyT, ctx);
    const missing = [...new Set(subj.missing.concat(body.missing))];
    if (missing.length && st.if_missing !== 'send') return { skip: 'missing ' + missing.map((k) => '{{' + k + '}}').join(', '), stop: st.if_missing === 'stop' };
    if (!body.text) return { skip: 'the email came out empty' };
    let subject = subj.text;
    const threaded = !subject;
    if (threaded) { if (!e.first_subject) return { skip: 'no subject and no earlier email to reply to' }; subject = 'Re: ' + e.first_subject.replace(/^re:\s*/i, ''); }
    const problem = badLeftover(subject + '\n' + body.text);
    if (problem) return { skip: problem };
    const id = uid();
    const look = composeLook(F, c, ib, ownImage, body.text);
    let text = look.text; let html = null;
    if (!c.text_only) {
      html = look.bodyHtml;
      if (c.track_clicks && !noLinks) html = html.replace(/href="(https?:\/\/[^"]+)"/g, (m, u) => { const raw = u.replace(/&amp;/g, '&'); return `href="${baseUrl(F)}/fdl/c/${tok('c', id)}?u=${encodeURIComponent(raw)}&amp;s=${hm('cu:' + id + ':' + raw).slice(0, 16)}"`; });
      const pixel = c.track_opens && !noLinks ? `<img src="${baseUrl(F)}/fdl/o/${tok('o', id)}.gif" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px">` : '';
      html = look.wrap(html, pixel);
    }
    const m = buildMail({ ib, to: l.email, toName: [l.first_name, l.last_name].filter(Boolean).join(' '), subject, text, html, inline: !c.text_only ? look.inline : null, inReplyTo: threaded ? (e.message_ids || []).slice(-1)[0] : null, references: threaded ? (e.message_ids || []) : null, unsubUrl: unsub });
    await smtpTalk(ib, dec(ib.passEnc), { to: l.email, raw: m.raw });
    return { id, subject, text, variant, messageId: m.messageId };
  }

  // the email look: design (1-15) or none (an ordinary email), with the sender's own details and picture
  function composeLook(F, c, ib, ownImage, bodyText) {
    const brand = F.brand || {};
    let d = c.design != null && String(c.design) !== '' ? String(c.design) : String(brand.design || 'none');
    if (d !== 'none' && !DESIGNS.get(d)) d = 'none';
    const cid = `me.${crypto.randomBytes(6).toString('hex')}@${(ib.email_address.split('@')[1] || 'mail').trim()}`;
    const dctx = designCtx(F, ib, ownImage, 'cid:' + cid);
    const inline = dctx.image ? [{ cid, type: brand.image_type || 'image/jpeg', b64: brand.image, name: 'picture.' + String(brand.image_type || 'image/jpeg').split('/')[1].replace('jpeg', 'jpg') }] : [];
    if (d === 'none' || c.text_only) {
      const sig = brand.signature && brand.signature_on_plain !== false ? '\n\n' + brand.signature : '';
      const text = bodyText + sig;
      return { design: 'none', text, bodyHtml: textToHtml(text), inline: [], wrap: (h, px) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">${h}${px}</div>` };
    }
    return { design: d, text: bodyText + DESIGNS.textSignature(dctx), bodyHtml: textToHtml(bodyText), inline, wrap: (h, px) => { const out = DESIGNS.render(d, Object.assign({}, dctx, { body: h })); return px ? out.replace('</body>', px + '</body>') : out; } };
  }

  // read replies and bounces from the inboxes (IMAP), one or two inboxes per round
  async function replyRound(deadline) {
    const s = await readStore(); const F = G(s); const now = Date.now();
    const sentTo = new Map(); // inbox id -> Map(email -> lead id)
    F.sent.forEach((x) => { if (x.status !== 'sent') return; const l = F.leads.find((y) => y.id === x.lead_id); if (!l) return; if (!sentTo.has(x.inbox_id)) sentTo.set(x.inbox_id, new Map()); sentTo.get(x.inbox_id).set(l.email, l.id); });
    const due = F.inboxes.filter((ib) => ib.status === 'active' && ib.imap_host && ib.passEnc && sentTo.has(ib.id) && (!ib.reply_checked_at || now - Date.parse(ib.reply_checked_at) > 150000 * TS))
      .sort((a, b) => String(a.reply_checked_at || '').localeCompare(String(b.reply_checked_at || ''))).slice(0, 2);
    let found = 0;
    for (const ib of due) {
      if (Date.now() > deadline - 4000) break;
      found += await checkReplies(ib, sentTo.get(ib.id), Math.min(deadline, Date.now() + 15000)).catch(async (err) => { await mutateStore((st) => { const x = W(st).inboxes.find((y) => y.id === ib.id); if (x) { x.reply_checked_at = iso(); x.reply_error = String(err.message || err).slice(0, 200); } }); return 0; });
    }
    return found;
  }
  async function checkReplies(ib, emails, deadline) {
    const pass = dec(ib.passEnc);
    const conn = await IM._imap.connect(deadline, { host: ib.imap_host, port: Number(ib.imap_port) || 993, tls: ib.imap_tls !== false });
    const got = [];
    let newState = ib.imap_state || null;
    try {
      const lg = await IM._imap.cmd(conn, `LOGIN ${IM._imap.q(ib.username || ib.email_address)} ${IM._imap.q(pass)}`);
      if (lg.status !== 'OK') throw new Error('The mailbox refused the login (IMAP).');
      const s = await readStore(); const F = G(s);
      const firstSend = F.sent.filter((x) => x.inbox_id === ib.id).reduce((m, x) => Math.min(m, Date.parse(x.sent_at) || m), Date.now());
      const r = await IM._imap.folderNew(conn, 'INBOX', ib.imap_state, firstSend - DAY, 80);
      newState = r.st;
      const seen = new Set(F.replies.map((x) => x.message_id).filter(Boolean));
      for (const m of r.list) {
        if (Date.now() > deadline - 1500) { newState = { v: r.st.v, uid: Math.min(r.st.uid, m.uid - 1) }; break; }
        if (m.messageId && seen.has(m.messageId)) continue;
        const from = lc(m.from);
        const isBounce = /mailer-daemon|postmaster|mail-daemon/i.test(from) || /^(delivery status notification|undeliver|mail delivery (failed|subsystem)|returned mail|failure notice)/i.test(m.subject || '');
        if (!emails.has(from) && !isBounce) continue;
        const b = await IM._imap.bodyOf(conn, m.uid, m.size);
        if (isBounce) { const hit = [...emails.keys()].find((em) => lc(b.text).includes(em)); if (hit) got.push({ bounce: true, lead_id: emails.get(hit), email: hit, message_id: m.messageId, at: m.date }); continue; }
        got.push({ lead_id: emails.get(from), from, fromName: m.fromName, subject: m.subject, text: b.text, auto: m.auto, message_id: m.messageId, at: m.date });
      }
      await IM._imap.cmd(conn, 'LOGOUT').catch(() => {});
    } finally { try { conn.sock.end(); conn.sock.destroy(); } catch (_) {} }
    const notes = [];
    await mutateStore((st) => {
      const F = W(st); const x = F.inboxes.find((y) => y.id === ib.id); if (x) { x.imap_state = newState; x.reply_checked_at = iso(); x.reply_error = ''; }
      const seen = new Set(F.replies.map((r) => r.message_id).filter(Boolean));
      got.forEach((g) => {
        if (g.message_id && seen.has(g.message_id)) return;
        const l = F.leads.find((y) => y.id === g.lead_id); if (!l) return;
        const ens = F.enrollments.filter((e) => e.lead_id === l.id);
        const e = ens.find((y) => y.inbox_id === ib.id && (y.status === 'active' || y.status === 'pending')) || ens.filter((y) => y.inbox_id === ib.id).slice(-1)[0] || ens.slice(-1)[0];
        if (g.bounce) {
          if (g.message_id) seen.add(g.message_id);
          F.replies.push({ id: uid(), thread_id: e ? e.id : null, lead_id: l.id, campaign_id: e ? e.campaign_id : null, inbox_id: ib.id, from_email: 'mailer-daemon', from_name: 'Mail server', subject: 'Bounced', body_text: `The email to ${l.email} could not be delivered.`, category: 'other', is_auto_reply: true, bounce: true, received_at: iso(g.at || Date.now()), message_id: g.message_id || null, seen: true });
          l.status = 'bounced'; l.stopped_reason = 'bounced';
          ens.forEach((y) => { if (y.status === 'active' || y.status === 'pending') finish(F, y, 'stopped', 'bounced'); });
          act(F, null, `${l.email} bounced`);
          return;
        }
        const cat = categorize(g.subject, g.text, g.auto);
        const isAuto = cat === 'auto_reply';
        const rep = { id: uid(), thread_id: e ? e.id : null, lead_id: l.id, campaign_id: e ? e.campaign_id : null, inbox_id: ib.id, from_email: g.from, from_name: g.fromName || '', subject: str(g.subject, 500), body_text: str(g.text, 4000), category: cat, is_auto_reply: isAuto, received_at: iso(g.at || Date.now()), message_id: g.message_id || null, seen: false };
        F.replies.push(rep); if (g.message_id) seen.add(g.message_id);
        if (!isAuto) {
          if (!['bounced', 'unsubscribed'].includes(l.status)) l.status = 'replied';
          ens.forEach((y) => { const c = F.campaigns.find((k) => k.id === y.campaign_id); if ((y.status === 'active' || y.status === 'pending') && (!c || c.stop_on_reply)) { finish(F, y, 'stopped', 'replied'); l.stopped_reason = 'replied'; } });
          if (cat === 'unsubscribe') unsubscribeLead(F, l.id, null);
          notes.push({ name: [l.first_name, l.last_name].filter(Boolean).join(' ') || l.email, cat, text: rep.body_text });
        }
      });
      trimLogs(F);
    });
    for (const n of notes.slice(0, 3)) await notifyTeam({ title: `${n.name} replied${n.cat === 'interested' ? ' (interested)' : ''}`, body: n.text.slice(0, 120) || 'Open the Leads System to read it.', tag: 'fdl-reply' });
    return got.length;
  }
  async function healthRound(deadline) {
    const s = await readStore(); const F = G(s); const now = Date.now();
    const due = F.inboxes.filter((ib) => ib.status === 'active' && ib.passEnc && (!ib.last_checked_at || now - Date.parse(ib.last_checked_at) > 6 * 3600000)).slice(0, 1);
    for (const ib of due) { if (Date.now() > deadline - 5000) break; await checkInbox(ib.id).catch(() => 0); }
  }

  // ---------- ticks ----------
  let ticking = false; let lastKick = 0;
  function needsWork(F, now) {
    if (F.campaigns.some((c) => c.status === 'active')) return true;
    if (F.jobs.some((j) => j.status === 'running')) return true;
    if (scout.needsWork(F)) return true;
    if (F.inboxes.some((ib) => ib.status === 'active' && ib.passEnc && (!ib.last_checked_at || now - Date.parse(ib.last_checked_at) > 6 * 3600000))) return true;
    // keep reading replies for 21 days after the last send
    if (F.engine.lastSendAt && now - Date.parse(F.engine.lastSendAt) < 21 * DAY) return true;
    return false;
  }
  async function tick(o = {}) {
    if (ticking) return { skipped: 'busy' };
    const budget = o.budgetMs || 20000; const now = Date.now();
    const s0 = await readStore(); const A0 = GA(s0); if (A0.origin && !originCache) originCache = A0.origin;
    const all = ['admin'].concat(workerSpaces(s0).filter((id) => A0.access[id]));
    const busy = all.filter((id) => SPACE.run(id, () => needsWork(G(s0), now)));
    if (!o.force && !busy.length) return { skipped: 'idle' };
    if (!o.force && A0.engine.lastTickAt && now - Date.parse(A0.engine.lastTickAt) < 25000 * TS) return { skipped: 'recent' };
    let claimed = false;
    await mutateStore((st) => { const E = WA(st).engine; if (E.lockUntil && E.lockUntil > Date.now()) return; E.lockUntil = Date.now() + budget + 10000; E.lastTickAt = iso(); claimed = true; });
    if (!claimed) return { skipped: 'locked' };
    ticking = true; const deadline = now + budget; const out = { sent: 0, replies: 0 };
    const order = o.only ? all.filter((id) => id === o.only) : o.force ? all : busy;
    const k = order.length ? Math.floor(now / 60000) % order.length : 0; // take turns starting first
    const turn = order.slice(k).concat(order.slice(0, k));
    try {
      for (const id of turn) {
        if (Date.now() > deadline - 2500) break;
        const r = await SPACE.run(id, () => spaceRound(deadline));
        out.sent += r.sent; out.replies += r.replies; if (r.research) out.research = (out.research || 0) + r.research; if (r.error && !out.error) out.error = r.error;
      }
    } finally {
      ticking = false;
      await mutateStore((st) => { const E = WA(st).engine; E.lockUntil = 0; E.lastDoneAt = iso(); if (out.error) E.lastError = out.error; }).catch(() => 0);
    }
    return out;
  }
  async function spaceRound(deadline) {
    const r = { sent: 0, replies: 0 };
    r.sent = await sendRound(deadline).catch((e) => { r.error = e.message; return 0; });
    r.replies = await replyRound(deadline).catch((e) => { r.error = r.error || e.message; return 0; });
    await healthRound(deadline).catch(() => 0);
    await runJobs(deadline).catch(() => 0);
    r.research = await scout.tickRuns(deadline).catch(() => 0);
    if (curSpace() !== 'admin') await mutateStore((st) => { const E = W(st).engine; E.lastDoneAt = iso(); if (r.error) E.lastError = r.error; }).catch(() => 0);
    return r;
  }
  // any visit to the site can move the engine forward (at most once a minute per server)
  app.locals.fdLeadsKick = function () {
    if (Date.now() - lastKick < 55000) return;
    lastKick = Date.now();
    keepAlive(tick({ budgetMs: 15000 }).catch(() => 0));
  };
  // the free cron link (Settings) and Vercel's own cron secret
  app.get(B + '/tick', wrap(async (req, res) => {
    noStore(res);
    const cron = (process.env.CRON_SECRET || '').trim();
    const ok = safeEq(String(req.query.key || ''), tickKey()) || (cron && String(req.headers.authorization || '') === `Bearer ${cron}`) || (isAdmin(req) && unlocked(req));
    if (!ok) return res.status(403).json({ error: 'Wrong key.' });
    const r = await tick({ budgetMs: 25000, force: req.query.force === '1' });
    res.json(Object.assign({ ok: true }, r));
  }));
  app.post(B + '/tick', gate(async (req, res) => { res.json(Object.assign({ ok: true }, await tick({ budgetMs: 20000 }))); }, { viewOk: true }));

  // ============================================================
  // RESEARCH (Task 61): find coaches, their website, email and LinkedIn (fd-scout.js)
  // ============================================================
  const AUD = require('./fd-audience.js')({ app, gate, readStore, mutateStore, G, W, uid, iso, str, slug, bad, act, filterLeads, leadView, vStatus, B });
  const scout = require('./fd-scout.js')({ app, readStore, mutateStore, G, W, uid, iso, keysOf: (F) => ({ apify: F.scout.keys.apify ? dec(F.scout.keys.apify) : (curSpace() === 'admin' ? (process.env.APIFY_TOKEN || '').trim() : ''), hunter: F.scout.keys.hunter ? dec(F.scout.keys.hunter) : (curSpace() === 'admin' ? (process.env.HUNTER_API_KEY || '').trim() : '') }) });
  const findRun = (F, id) => F.scout.runs.find((r) => r.id === id);
  const scoutErr = (res, e) => bad(res, e && e.status ? e.message : 'Research failed. Please try again.', (e && e.status) || 500);
  app.get(B + '/scout/runs', gate(async (req, res) => { const s = await readStore(); const F = G(s); res.json({ runs: F.scout.runs.slice().reverse().map((r) => scout.runView(r)), keys: { apify: !!F.scout.keys.apify, hunter: !!F.scout.keys.hunter } }); }));
  app.post(B + '/scout/runs', gate(async (req, res, u) => {
    const s = await readStore(); const F = G(s);
    if (F.scout.runs.filter((r) => r.status === 'running').length >= 2) return bad(res, 'Two searches are already running. Wait for one to finish, or stop one.', 429);
    let run; try { run = await scout.startRun(req.body || {}, u); } catch (e) { return scoutErr(res, e); }
    await mutateStore((st) => { act(W(st), u, `started research "${run.name}"`); });
    const r = await scout.step(run.id, clamp((req.body || {}).wait_seconds, 3, 25, 15) * 1000).catch(() => ({}));
    res.status(201).json({ ok: true, run: r.view || scout.runView(run, { results: true }), next: 'POST /scout/runs/' + run.id + '/continue until status is "done"' });
  }));
  app.get(B + '/scout/runs/:id', gate(async (req, res) => { const s = await readStore(); const r = findRun(G(s), req.params.id); if (!r) return bad(res, 'Research run not found.', 404); res.json({ run: scout.runView(r, { results: true, only: req.query.only }) }); }));
  app.post(B + '/scout/runs/:id/continue', gate(async (req, res) => {
    const s = await readStore(); const r0 = findRun(G(s), req.params.id); if (!r0) return bad(res, 'Research run not found.', 404);
    if (r0.status !== 'running') return res.json({ run: scout.runView(r0, { results: true }) });
    const out = await scout.step(r0.id, clamp((req.body || {}).seconds, 5, 25, 20) * 1000).catch((e) => ({ error: e }));
    if (out.view) return res.json({ run: out.view });
    const s2 = await readStore(); const r2 = findRun(G(s2), req.params.id); res.json({ run: r2 ? scout.runView(r2, { results: true }) : null, busy: !!out.busy });
  }));
  app.post(B + '/scout/runs/:id/stop', gate(async (req, res, u) => {
    let v = null; await mutateStore((st) => { const F = W(st); const r = findRun(F, req.params.id); if (!r) return; if (r.status === 'running') { r.status = 'stopped'; r.finished_at = iso(); act(F, u, `stopped research "${r.name}"`); } v = scout.runView(r, { results: true }); });
    if (!v) return bad(res, 'Research run not found.', 404); res.json({ ok: true, run: v });
  }));
  app.delete(B + '/scout/runs/:id', gate(async (req, res, u) => {
    let ok = false; await mutateStore((st) => { const F = W(st); const n = F.scout.runs.length; F.scout.runs = F.scout.runs.filter((r) => r.id !== req.params.id); ok = F.scout.runs.length < n; if (ok) act(F, u, 'deleted a research run'); });
    if (!ok) return bad(res, 'Research run not found.', 404); res.json({ ok: true });
  }, { human: true }));
  app.post(B + '/scout/runs/:id/add', gate(async (req, res, u) => {
    const b = req.body || {}; let out = null; let err = '';
    await mutateStore((st) => {
      const F = W(st); const run = findRun(F, req.params.id); if (!run) { err = 'Research run not found.'; return; }
      const want = Array.isArray(b.result_ids) && b.result_ids.length ? new Set(b.result_ids) : null;
      const pick = (run.results || []).filter((r) => (want ? want.has(r.id) : r.status === 'qualified') && (r.email || b.include_without_email));
      if (!pick.length) { err = want ? 'None of those can be added (they need an email).' : 'No qualified results with an email yet.'; return; }
      let list = b.list_id ? F.lists.find((l) => l.id === b.list_id) : null;
      if (!list) { const name = str(b.list_name, 80) || str(run.name, 80) || 'Research'; list = F.lists.find((l) => l.name === name) || null; if (!list) { list = { id: uid(), name, description: 'From research: ' + str(run.name, 200), created_at: iso() }; F.lists.push(list); } }
      const byEmail = new Map(F.leads.filter((l) => l.email).map((l) => [l.email, l]));
      const r0 = { added: 0, updated: 0, skipped: 0, list: { id: list.id, name: list.name } };
      pick.forEach((x) => {
        const row = scout.toLead(x, run.params);
        const ex = row.email ? byEmail.get(lc(row.email)) : null;
        if (ex) { ex.custom = Object.assign({}, cleanCustom(row.custom_fields, {}), ex.custom || {}); if (!(ex.list_ids || []).includes(list.id)) ex.list_ids = (ex.list_ids || []).concat(list.id); ex.updated_at = iso(); x.lead_id = ex.id; r0.updated++; return; }
        if (F.leads.length >= maxLeads()) { r0.skipped++; return; }
        if (!row.email) { r0.skipped++; return; }
        const l = newLead(row, u); l.list_ids = [list.id]; l.source = 'research'; F.leads.push(l); byEmail.set(l.email, l); x.lead_id = l.id; r0.added++;
      });
      act(F, u, `added ${r0.added} researched lead${r0.added === 1 ? '' : 's'} to "${list.name}"`);
      out = r0;
    });
    if (err) return bad(res, err, err.endsWith('not found.') ? 404 : 400);
    res.json(Object.assign({ ok: true }, out));
  }));
  app.get(B + '/scout/runs/:id/export', gate(async (req, res) => {
    const s = await readStore(); const r = findRun(G(s), req.params.id); if (!r) return bad(res, 'Research run not found.', 404);
    const fname = String(r.name || 'research').replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 40) || 'research';
    if (req.query.format === 'json') { res.setHeader('Content-Disposition', `attachment; filename="${fname}.json"`); return res.json({ leads: (r.results || []).filter((x) => x.status === 'qualified').map((x) => scout.toLead(x, r.params)) }); }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${fname}.csv"`); res.send(scout.csv(r));
  }));
  app.post(B + '/scout/profile', gate(async (req, res) => { try { res.json({ result: await scout.profile(req.body || {}, 25000) }); } catch (e) { scoutErr(res, e); } }, { viewOk: true }));
  app.post(B + '/scout/email', gate(async (req, res) => { try { res.json(await scout.emailFor(req.body || {})); } catch (e) { scoutErr(res, e); } }, { viewOk: true }));
  app.post(B + '/scout/linkedin', gate(async (req, res) => { try { res.json(await scout.linkedin(req.body || {})); } catch (e) { scoutErr(res, e); } }, { viewOk: true }));
  app.post(B + '/scout/search', gate(async (req, res) => {
    const q = str((req.body || {}).query, 300); if (!q) return bad(res, 'Type something to search for.');
    try { const r = await scout.search(q, clamp((req.body || {}).page, 1, 5, 1)); res.json({ engine: r.engine, results: r.results.slice(0, 10), error: r.error || undefined }); } catch (e) { scoutErr(res, e); }
  }, { viewOk: true }));

  // MCP: any AI that speaks the Model Context Protocol uses all of this with a Leads key
  const mcp = require('./fd-mcp.js')(app, { wrap });

  // the app page
  // the page itself (/leads-system) is served by fd-security.js: only to the admin or a signed-in team member

  // Task 68: the Arena shares the Leads System's sign-in (same code, same allowed workers) and sends approved leads here
  const arena = {
    who, unlocked,
    hasAccess: (s, wid) => wid === 'admin' || !!GA(s).access[wid],
    lists: async (space) => SPACE.run(space || 'admin', async () => { const F = G(await readStore()); return F.lists.map((l) => ({ id: l.id, name: l.name, count: F.leads.filter((x) => (x.list_ids || []).includes(l.id)).length })); }),
    leadsOf: async (space, listId) => SPACE.run(space || 'admin', async () => { const F = G(await readStore()); return F.leads.filter((l) => !listId || (l.list_ids || []).includes(listId)).map((l) => Object.assign({ first_name: l.first_name, last_name: l.last_name, email: l.email, company: l.company, title: l.title }, l.custom || {})); }),
    importRows: async (space, rows, listName, u) => SPACE.run(space || 'admin', async () => {
      const result = { created: 0, updated: 0, skipped: 0, list_id: null };
      await mutateStore((st) => {
        const F = W(st); const l0 = { id: uid(), name: str(listName, 80), description: 'Approved in the Arena', created_at: iso() }; F.lists.push(l0); result.list_id = l0.id;
        const byEmail = new Map(F.leads.map((l) => [l.email, l]));
        for (const o of rows) {
          const e = lc(o.email); if (!isEmail(e)) { result.skipped++; continue; }
          let l = byEmail.get(e);
          if (l) { l.custom = cleanCustom(o.custom_fields, l.custom); l.updated_at = iso(); result.updated++; }
          else if (F.leads.length >= maxLeads()) { result.skipped++; continue; }
          else { l = newLead(o, u); l.source = 'arena'; F.leads.push(l); byEmail.set(e, l); result.created++; }
          l.list_ids = l.list_ids || []; if (!l.list_ids.includes(l0.id)) l.list_ids.push(l0.id);
        }
        act(F, u, `Arena: ${result.created} new and ${result.updated} updated leads into "${l0.name}"`);
      });
      return result;
    }),
  };
  const api = { tick, render, categorize, parseCsv, verifyEmail, inWindow, tzParts, qp, buildMail, scout, mcp, SPACE, arena };
  app.locals.fdLeads = api;
  return api;
};
module.exports._t = { render, categorize, parseCsv, inWindow, tzParts, qp, badLeftover, nextWindow, mapHeader };
