const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const IS_VERCEL = !!process.env.VERCEL;
const STORAGE_ROOT = process.env.STORAGE_DIR ? path.resolve(process.env.STORAGE_DIR) : null;

const UPLOADS = STORAGE_ROOT
  ? path.join(STORAGE_ROOT, 'uploads')
  : (IS_VERCEL ? '/tmp/fd-uploads' : path.join(PUBLIC, 'uploads'));

const DATA = STORAGE_ROOT
  ? path.join(STORAGE_ROOT, 'data')
  : (IS_VERCEL ? '/tmp/fd-data' : path.join(ROOT, 'data'));

const STORE = path.join(DATA, 'store.json');

try {
  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });
} catch (_) {}

const seed = {
  settings: {
    agencyName: 'First Digitals',
    tagline: 'We go Above and Beyond',
    heroVideoUrl: '/uploads/hero.mp4',
    introVideoUrl: '',
    introText: '',
    email: 'femilawalseyi@gmail.com',
    phone: '+2347026719003',
    whatsapp: '+2347026719003',
    address: ''
  },
  projects: [],
  coachVideos: [],
  programs: [],
  clients: [],
  inquiries: [],
  spotClaims: [],
  alerts: {
    ntfyEnabled: true,
    ntfyTopic: '',
    whatsappPhone: '+2347026719003',
    callmebotApiKey: '',
    webhookUrl: ''
  }
};

// Seed persistent disk or /tmp on first boot from repo files
try {
  const repoUploads = path.join(PUBLIC, 'uploads');
  if (UPLOADS !== repoUploads && fs.existsSync(repoUploads)) {
    for (const f of fs.readdirSync(repoUploads)) {
      const dst = path.join(UPLOADS, f);
      if (!fs.existsSync(dst)) fs.copyFileSync(path.join(repoUploads, f), dst);
    }
  }
  const repoStore = path.join(ROOT, 'data', 'store.json');
  if (STORE !== repoStore && !fs.existsSync(STORE) && fs.existsSync(repoStore)) {
    fs.copyFileSync(repoStore, STORE);
  }
  if (!fs.existsSync(STORE)) {
    fs.writeFileSync(STORE, JSON.stringify(seed, null, 2));
  }
} catch (_) {}

// ============================================================
// STORAGE ENGINE: GitHub Secret Gist (100% Free Cloud) OR Local JSON
// ============================================================
const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const GIST_FILENAME = 'first-digitals-store.json';
let cachedGistId = (process.env.GITHUB_GIST_ID || '').trim() || null;
let memStore = null;
let memStoreAt = 0;
let inflightRead = null;
let writeChain = Promise.resolve();

function normalizeStore(raw) {
  const base = JSON.parse(JSON.stringify(seed));
  if (!raw || typeof raw !== 'object') return base;
  return {
    settings: { ...base.settings, ...(raw.settings || {}) },
    projects: Array.isArray(raw.projects) ? raw.projects : [],
    coachVideos: Array.isArray(raw.coachVideos) ? raw.coachVideos : [],
    programs: Array.isArray(raw.programs) ? raw.programs : [],
    clients: Array.isArray(raw.clients) ? raw.clients : [],
    inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : [],
    spotClaims: Array.isArray(raw.spotClaims) ? raw.spotClaims : [],
    mailConfig: raw.mailConfig && typeof raw.mailConfig === 'object' ? raw.mailConfig : {},
    alerts: { ...base.alerts, ...(raw.alerts || {}) }
  };
}

function ghHeaders() {
  return {
    'Authorization': `Bearer ${GITHUB_TOKEN}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'First-Digitals-CMS',
    'X-GitHub-Api-Version': '2022-11-28'
  };
}

async function ensureGist() {
  if (cachedGistId) return cachedGistId;
  // Search authenticated user's gists for our CMS store file
  const listRes = await fetch('https://api.github.com/gists?per_page=100', { headers: ghHeaders() });
  if (!listRes.ok) {
    const txt = await listRes.text().catch(() => '');
    throw new Error(`GitHub token check failed (${listRes.status}): ${txt.slice(0, 140)}`);
  }
  const gists = await listRes.json();
  const found = Array.isArray(gists) && gists.find(g => g && g.files && g.files[GIST_FILENAME]);
  if (found) {
    cachedGistId = found.id;
    return cachedGistId;
  }
  // Auto-create secret gist seeded from repo store.json or default seed
  let initial = seed;
  try {
    const repoStore = path.join(ROOT, 'data', 'store.json');
    if (fs.existsSync(repoStore)) initial = normalizeStore(JSON.parse(fs.readFileSync(repoStore, 'utf8')));
  } catch (_) {}

  const createRes = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: ghHeaders(),
    body: JSON.stringify({
      description: 'First Digitals Website CMS Database (Do not delete)',
      public: false,
      files: {
        [GIST_FILENAME]: { content: JSON.stringify(initial, null, 2) }
      }
    })
  });
  if (!createRes.ok) {
    const txt = await createRes.text().catch(() => '');
    throw new Error(`Could not create GitHub Gist (${createRes.status} — ensure token has 'gist' permission): ${txt.slice(0, 140)}`);
  }
  const created = await createRes.json();
  cachedGistId = created.id;
  memStore = initial;
  memStoreAt = Date.now();
  return cachedGistId;
}

async function readStoreFresh() {
  if (!GITHUB_TOKEN) {
    try { return normalizeStore(JSON.parse(fs.readFileSync(STORE, 'utf8'))); }
    catch (_) { return normalizeStore(seed); }
  }
  const gistId = await ensureGist();
  const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`GitHub Gist read failed (${res.status})`);
  const gist = await res.json();
  const fileObj = gist.files && gist.files[GIST_FILENAME];
  if (!fileObj) return normalizeStore(seed);
  let rawText = fileObj.content;
  if (fileObj.truncated && fileObj.raw_url) {
    const rawRes = await fetch(fileObj.raw_url, { headers: ghHeaders() });
    rawText = await rawRes.text();
  }
  const parsed = normalizeStore(JSON.parse(rawText || '{}'));
  memStore = parsed;
  memStoreAt = Date.now();
  return JSON.parse(JSON.stringify(parsed));
}

async function readStore() {
  if (!GITHUB_TOKEN) return readStoreFresh();
  if (memStore && (Date.now() - memStoreAt) < 2500) {
    return JSON.parse(JSON.stringify(memStore));
  }
  if (!inflightRead) {
    inflightRead = readStoreFresh().finally(() => { inflightRead = null; });
  }
  const data = await inflightRead;
  return JSON.parse(JSON.stringify(data));
}

async function saveStoreRaw(nextStore) {
  const normalized = normalizeStore(nextStore);
  if (!GITHUB_TOKEN) {
    fs.writeFileSync(STORE, JSON.stringify(normalized, null, 2));
    return normalized;
  }
  const gistId = await ensureGist();
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    method: 'PATCH',
    headers: ghHeaders(),
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: { content: JSON.stringify(normalized, null, 2) }
      }
    })
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub Gist save failed (${res.status}): ${txt.slice(0, 140)}`);
  }
  memStore = normalized;
  memStoreAt = Date.now();
  return normalized;
}

function mutateStore(mutator) {
  const op = writeChain.then(async () => {
    const current = await readStoreFresh();
    const result = await mutator(current);
    await saveStoreRaw(current);
    return result;
  });
  writeChain = op.catch(() => {});
  return op;
}

// ============================================================
// STATELESS HMAC AUTH (survives serverless cold starts & restarts)
// ============================================================
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const SESSION_SECRET = process.env.SESSION_SECRET || `${ADMIN_PASSWORD}::first-digitals-hmac-v1`;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function signPayload(payload) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
}
function makeToken() {
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${exp}.${nonce}`;
  return `${payload}.${signPayload(payload)}`;
}
function verifyToken(tok) {
  if (!tok || typeof tok !== 'string') return false;
  const parts = tok.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = signPayload(`${expStr}.${nonce}`);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(req) {
  const out = {};
  const c = req.headers.cookie;
  if (!c) return out;
  c.split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function requireAuth(req, res, next) {
  if (verifyToken(parseCookies(req).fd_session)) return next();
  return res.status(401).json({ error: 'unauthorized' });
}
function newId() { return crypto.randomUUID().slice(0, 8); }

// ============================================================
// UPLOADS: Cloudinary Direct Signed Upload OR Local Multer
// ============================================================
function cleanEnvVal(v) {
  return String(v || '').trim().replace(/^['"]|['"]$/g, '').trim();
}
function parseCloudName(raw) {
  const s = cleanEnvVal(raw);
  if (!s) return '';
  // Handle accidental paste of cloudinary://key:secret@cloud_name
  const atIdx = s.lastIndexOf('@');
  if (s.startsWith('cloudinary://') && atIdx > 0) return s.slice(atIdx + 1).split(/[/?#]/)[0].trim();
  // Handle accidental paste of https://res.cloudinary.com/<cloud_name>/...
  const m = s.match(/cloudinary\.com\/(?:v1_1\/)?([a-zA-Z0-9_-]+)/);
  if (m && m[1] !== 'console' && m[1] !== 'users') return m[1];
  return s;
}

const CLOUDINARY_CLOUD_NAME = parseCloudName(process.env.CLOUDINARY_CLOUD_NAME);
const CLOUDINARY_API_KEY = cleanEnvVal(process.env.CLOUDINARY_API_KEY);
const CLOUDINARY_API_SECRET = cleanEnvVal(process.env.CLOUDINARY_API_SECRET);
const HAS_CLOUDINARY = !!(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '';
    cb(null, newId() + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /(image\/(png|jpe?g|webp|gif|svg\+xml))|(video\/(mp4|webm|ogg|mov|quicktime|x-matroska))/.test(file.mimetype);
    cb(ok ? null : new Error('Only images and videos are allowed'), ok);
  }
});

const app = express();
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((err) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

// ---- public API ----
app.get('/api/health', (req, res) => res.json({
  ok: true,
  storage: GITHUB_TOKEN ? 'github-gist' : (STORAGE_ROOT ? 'volume' : 'local'),
  media: HAS_CLOUDINARY ? 'cloudinary' : 'local'
}));

app.get('/api/settings', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json(s.settings);
}));

app.get('/api/projects', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json([...s.projects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
}));

app.get('/api/coach-videos', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json([...(s.coachVideos || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
}));

app.get('/api/programs', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json([...s.programs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
}));

app.get('/api/clients', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json([...(s.clients || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
}));

// ---- Instant Phone Push (ntfy.sh) + WhatsApp (CallMeBot) Alert Dispatcher ----
function normalizeAlertPhone(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('0')) return '+234' + digits.slice(1);
  return '+' + digits;
}

function resolveEffectiveAlerts(storeAlerts = {}) {
  return {
    ntfyEnabled: storeAlerts.ntfyEnabled !== false,
    ntfyTopic: String(storeAlerts.ntfyTopic || process.env.NTFY_TOPIC || '').trim(),
    whatsappPhone: normalizeAlertPhone(storeAlerts.whatsappPhone || process.env.WHATSAPP_ALERT_PHONE || '+2347026719003'),
    callmebotApiKey: String(storeAlerts.callmebotApiKey || process.env.CALLMEBOT_API_KEY || '').trim(),
    webhookUrl: String(storeAlerts.webhookUrl || process.env.ALERT_WEBHOOK_URL || '').trim()
  };
}

async function fetchWithTimeout(url, opts = {}, ms = 4800) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchInquiryAlerts(entry, rawAlerts, originUrl = '') {
  const cfg = resolveEffectiveAlerts(rawAlerts);
  const out = { phonePush: 'skipped', whatsapp: 'skipped', webhook: 'skipped' };
  const tasks = [];

  // 1. Instant Phone Push Notification via ntfy.sh (iOS & Android)
  if (cfg.ntfyEnabled && cfg.ntfyTopic) {
    tasks.push((async () => {
      try {
        const asciiName = String(entry.name || 'Client').replace(/[^\x20-\x7E]/g, '').trim() || 'Client';
        const headers = {
          'Title': `New First Digitals Inquiry: ${asciiName}`.slice(0, 95),
          'Priority': 'high',
          'Tags': 'bell,fire'
        };
        if (originUrl && /^https?:\/\//i.test(originUrl)) {
          headers['Click'] = `${originUrl.replace(/\/$/, '')}/admin`;
        }
        const body = [
          `Name: ${entry.name}`,
          `Email: ${entry.email}`,
          `Service: ${entry.service}`,
          '',
          'Brief:',
          entry.message
        ].join('\n');

        const r = await fetchWithTimeout(`https://ntfy.sh/${encodeURIComponent(cfg.ntfyTopic)}`, {
          method: 'POST',
          headers,
          body
        });
        out.phonePush = r.ok ? 'sent' : `error (${r.status})`;
      } catch (e) {
        out.phonePush = `error (${e.message || 'network'})`;
      }
    })());
  }

  // 2. Instant WhatsApp Message to Owner (+2347026719003) via CallMeBot
  if (cfg.whatsappPhone && cfg.callmebotApiKey) {
    tasks.push((async () => {
      try {
        const waText = [
          '*New First Digitals Inquiry* 🔔',
          `*Name:* ${entry.name}`,
          `*Email:* ${entry.email}`,
          `*Service:* ${entry.service}`,
          '',
          '*Brief:*',
          String(entry.message || '').slice(0, 900)
        ].join('\n');
        const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(cfg.whatsappPhone)}&text=${encodeURIComponent(waText)}&apikey=${encodeURIComponent(cfg.callmebotApiKey)}`;
        const r = await fetchWithTimeout(url, { method: 'GET' });
        const txt = await r.text().catch(() => '');
        if (r.ok && !/apikey is invalid|not activated/i.test(txt)) {
          out.whatsapp = 'sent';
        } else {
          out.whatsapp = txt ? txt.replace(/<[^>]+>/g, ' ').trim().slice(0, 120) : `error (${r.status})`;
        }
      } catch (e) {
        out.whatsapp = `error (${e.message || 'network'})`;
      }
    })());
  }

  // 3. Optional Custom Webhook (Make / Zapier / Telegram / Slack)
  if (cfg.webhookUrl && /^https?:\/\//i.test(cfg.webhookUrl)) {
    tasks.push((async () => {
      try {
        const r = await fetchWithTimeout(cfg.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'new_inquiry', agency: 'First Digitals', inquiry: entry })
        });
        out.webhook = r.ok ? 'sent' : `error (${r.status})`;
      } catch (e) {
        out.webhook = `error (${e.message || 'network'})`;
      }
    })());
  }

  if (tasks.length) await Promise.allSettled(tasks);
  return out;
}

app.post('/api/inquiries', wrap(async (req, res) => {
  const { name, email, service, message } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 120);
  const cleanEmail = String(email || '').trim().slice(0, 160);
  const cleanService = String(service || '').trim().slice(0, 100);
  const cleanMsg = String(message || '').trim().slice(0, 4000);
  if (!cleanName || !cleanEmail || !cleanMsg) {
    return res.status(400).json({ error: 'Please fill in your name, email, and project details.' });
  }
  let alertSnapshot = null;
  const item = await mutateStore((s) => {
    const entry = {
      id: newId(),
      name: cleanName,
      email: cleanEmail,
      service: cleanService || 'General Inquiry',
      message: cleanMsg,
      createdAt: new Date().toISOString()
    };
    s.inquiries.unshift(entry);
    alertSnapshot = s.alerts || {};
    return entry;
  });

  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const originUrl = host ? `${proto}://${host}` : '';
  await dispatchInquiryAlerts(item, alertSnapshot, originUrl);

  res.json({ ok: true, id: item.id });
}));


// ============================================================
// GMAIL SENDER (direct from the website, no third party service)
// Uses Gmail SMTP with an App Password. Built on Node's own `tls` module,
// so no extra npm package is needed.
//   GMAIL_USER=yourname@gmail.com
//   GMAIL_APP_PASSWORD=abcd efgh ijkl mnop   (16 characters from Google Account → Security → App passwords)
// ============================================================
const tls = require('tls');
const ENV_GMAIL_USER = cleanEnvVal(process.env.GMAIL_USER || '');
const ENV_GMAIL_PASS = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
const MAIL_FROM_NAME = cleanEnvVal(process.env.MAIL_FROM_NAME || '') || 'First Digitals';
const SMTP_HOST = cleanEnvVal(process.env.SMTP_HOST || '') || 'smtp.gmail.com';
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_TLS_INSECURE = process.env.SMTP_TLS_INSECURE === '1'; // local testing only

// The Gmail details can also be saved from /admin → Client Spots. The App Password is stored
// encrypted (AES 256 GCM) and is never sent back to the browser or shown on the public site.
function mailKey() {
  return crypto.createHash('sha256').update('fd-mail-v1::' + (process.env.MAIL_SECRET || SESSION_SECRET)).digest();
}
function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', mailKey(), iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}
function decryptSecret(packed) {
  try {
    const [iv, tag, enc] = String(packed || '').split('.');
    if (!iv || !tag || !enc) return '';
    const d = crypto.createDecipheriv('aes-256-gcm', mailKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch (_) { return ''; }
}
function mailCreds(s) {
  if (ENV_GMAIL_USER && ENV_GMAIL_PASS) return { user: ENV_GMAIL_USER, pass: ENV_GMAIL_PASS, source: 'env' };
  const mc = (s && s.mailConfig) || {};
  const user = String(mc.user || '').trim();
  const pass = decryptSecret(mc.passEnc);
  if (user && pass) return { user, pass, source: 'admin' };
  return null;
}
function maskEmail(e) { return e ? String(e).replace(/^(.{2}).*(@.*)$/, '$1***$2') : ''; }
const MAIL_NOT_READY = 'Gmail is not set up yet. Add your Gmail address and App Password in /admin → Client Spots.';

function b64(str) { return Buffer.from(String(str), 'utf8').toString('base64'); }
function wrap76(str) { return str.replace(/.{1,76}/g, (m) => m + '\r\n'); }
function encodeHeader(str) {
  return /^[\x20-\x7e]*$/.test(str) ? str : `=?UTF-8?B?${b64(str)}?=`;
}
function cleanHeaderVal(v) { return String(v || '').replace(/[\r\n]+/g, ' ').trim(); }
function isEmail(v) { return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(String(v || '')); }

function buildMime({ fromName, from, to, replyTo, subject, text, html }) {
  const boundary = 'fd_' + crypto.randomBytes(12).toString('hex');
  const domain = (from.split('@')[1] || 'localhost').trim();
  const headers = [
    `From: ${encodeHeader(cleanHeaderVal(fromName))} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${encodeHeader(cleanHeaderVal(subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ].filter(Boolean).join('\r\n');
  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(text || '')),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(html || '')),
    `--${boundary}--`,
    ''
  ].join('\r\n');
  return headers + '\r\n\r\n' + body;
}

function smtpSend({ creds, to, subject, text, html, replyTo }) {
  return new Promise((resolve, reject) => {
    if (!creds || !creds.user || !creds.pass) return reject(new Error(MAIL_NOT_READY));
    const GMAIL_USER = creds.user;
    const GMAIL_APP_PASSWORD = creds.pass;
    if (!isEmail(to)) return reject(new Error('Invalid recipient email'));
    const mime = buildMime({ fromName: MAIL_FROM_NAME, from: GMAIL_USER, to, replyTo, subject, text, html })
      .replace(/\r?\n/g, '\r\n')
      .replace(/^\./gm, '..');
    const steps = [
      { expect: 220, send: () => `EHLO first-digitals.app` },
      { expect: 250, send: () => 'AUTH LOGIN' },
      { expect: 334, send: () => b64(GMAIL_USER) },
      { expect: 334, send: () => b64(GMAIL_APP_PASSWORD) },
      { expect: 235, send: () => `MAIL FROM:<${GMAIL_USER}>` },
      { expect: 250, send: () => `RCPT TO:<${to}>` },
      { expect: [250, 251], send: () => 'DATA' },
      { expect: 354, send: () => mime + '\r\n.' },
      { expect: 250, send: () => 'QUIT' }
    ];
    let idx = 0;
    let buf = '';
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.end(); } catch (_) {}
      if (err) reject(err); else resolve(true);
    };
    const timer = setTimeout(() => finish(new Error('Mail server timed out')), 15000);
    const sock = tls.connect({ host: SMTP_HOST, port: SMTP_PORT, servername: require('net').isIP(SMTP_HOST) ? undefined : SMTP_HOST, rejectUnauthorized: !SMTP_TLS_INSECURE });
    sock.setEncoding('utf8');
    sock.on('error', (e) => finish(e));
    sock.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        if (/^\d{3}-/.test(line)) continue; // multi line reply, wait for the last line
        const code = parseInt(line.slice(0, 3), 10);
        if (idx >= steps.length) { finish(null); return; }
        const step = steps[idx];
        const ok = Array.isArray(step.expect) ? step.expect.includes(code) : code === step.expect;
        if (!ok) {
          const hint = code === 535 ? ' (Gmail rejected the login: check the Gmail address and the App Password)' : '';
          finish(new Error(`Mail server said: ${line.slice(0, 160)}${hint}`));
          return;
        }
        idx++;
        sock.write(step.send() + '\r\n');
        if (idx >= steps.length) { setTimeout(() => finish(null), 50); return; }
      }
    });
  });
}

// ============================================================
// CLIENT SPOTS (coaching offer): claim, count, release, reorder
// ============================================================
const SPOT_ORDINAL_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
function ordinalSuffix(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return n + 'th';
  return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
}
function ordinalWord(n) { return SPOT_ORDINAL_WORDS[n - 1] || ordinalSuffix(n); }
function spotsTotalOf(s) {
  const n = Number((s.settings || {}).spotsTotal);
  return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.round(n)) : 5;
}
function spotsOpenOf(s) { return (s.settings || {}).spotsOpen !== false; }
function activeClaims(s) { return (s.spotClaims || []).filter((c) => c && c.status !== 'released'); }
function spotSummary(s) {
  const total = spotsTotalOf(s);
  const claimed = activeClaims(s).length;
  return { total, claimed, left: Math.max(0, total - claimed), open: spotsOpenOf(s) };
}
function positionOf(s, id) {
  const i = activeClaims(s).findIndex((c) => c.id === id);
  return i < 0 ? null : i + 1;
}
function escHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function spotEmailShell(inner) {
  return `<!doctype html><html><body style="margin:0;padding:0;background:#0c0606;font-family:Inter,Segoe UI,Arial,sans-serif;color:#f4eeec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0c0606;padding:32px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#150a0a;border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:32px 26px;">
<tr><td>${inner}</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;color:#8f7f7d;">First Digitals · We go Above and Beyond</p>
</td></tr></table></body></html>`;
}

function claimConfirmationEmail(claim, position) {
  const first = String(claim.name || '').split(/\s+/)[0] || 'there';
  const word = ordinalWord(position);
  const subject = `Congratulations ${first}, your spot has been claimed`;
  const text = [
    `Hi ${claim.name},`,
    '',
    'Congratulations, your spot has been claimed.',
    `You are our ${word} client, and you are special to us.`,
    '',
    'Someone will attend to you soon.',
    '',
    'What you sent us:',
    `Email: ${claim.email}`,
    claim.whatsapp ? `WhatsApp: ${claim.whatsapp}` : null,
    claim.message ? `Your note: ${claim.message}` : null,
    '',
    'You can reply to this email if you have any questions.',
    '',
    'First Digitals'
  ].filter((l) => l !== null).join('\n');
  const html = spotEmailShell(`
<p style="margin:0 0 6px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#e9c46a;">Spot claimed</p>
<h1 style="margin:0 0 18px;font-size:26px;line-height:1.2;color:#fff;">Congratulations, ${escHtml(first)}!</h1>
<div style="margin:0 0 20px;padding:20px;border-radius:16px;text-align:center;background:linear-gradient(135deg,#7a5410,#f5d77a 45%,#b8862b 70%,#ffe9a8);color:#2a1a02;">
  <div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;">First Digitals client</div>
  <div style="font-size:40px;font-weight:800;line-height:1.1;margin:6px 0;">${escHtml(ordinalSuffix(position))}</div>
  <div style="font-size:17px;font-weight:700;">${escHtml(claim.name)}</div>
</div>
<p style="margin:0 0 10px;font-size:16px;line-height:1.6;color:#f4eeec;">Your spot has been claimed. You are our <strong style="color:#f5d77a;">${escHtml(word)} client</strong>, and you are special to us.</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#f4eeec;">Someone will attend to you soon.</p>
<p style="margin:0 0 6px;font-size:13px;color:#b9a9a7;">What you sent us</p>
<p style="margin:0 0 4px;font-size:14px;color:#f4eeec;">Email: ${escHtml(claim.email)}</p>
${claim.whatsapp ? `<p style="margin:0 0 4px;font-size:14px;color:#f4eeec;">WhatsApp: ${escHtml(claim.whatsapp)}</p>` : ''}
${claim.message ? `<p style="margin:0 0 4px;font-size:14px;color:#f4eeec;white-space:pre-wrap;">Your note: ${escHtml(claim.message)}</p>` : ''}
<p style="margin:22px 0 0;font-size:13px;color:#b9a9a7;">You can reply to this email if you have any questions.</p>`);
  return { subject, text, html };
}

function ownerSpotEmail(claim, position, summary) {
  const subject = `New spot claimed: ${ordinalSuffix(position)} client, ${claim.name}`;
  const lines = [
    `${claim.name} just claimed a spot and is your ${ordinalWord(position)} client.`,
    `Spots left: ${summary.left} of ${summary.total}`,
    '',
    `Email: ${claim.email}`,
    `WhatsApp: ${claim.whatsapp || 'not given'}`,
    `Note: ${claim.message || 'none'}`,
    '',
    'Manage spots in /admin → Client Spots.'
  ];
  const html = spotEmailShell(`
<h1 style="margin:0 0 14px;font-size:22px;color:#fff;">New spot claimed</h1>
<p style="margin:0 0 14px;font-size:15px;line-height:1.6;"><strong>${escHtml(claim.name)}</strong> is your <strong style="color:#f5d77a;">${escHtml(ordinalWord(position))} client</strong>. Spots left: ${summary.left} of ${summary.total}.</p>
<p style="margin:0 0 4px;font-size:14px;">Email: ${escHtml(claim.email)}</p>
<p style="margin:0 0 4px;font-size:14px;">WhatsApp: ${escHtml(claim.whatsapp || 'not given')}</p>
<p style="margin:0 0 4px;font-size:14px;white-space:pre-wrap;">Note: ${escHtml(claim.message || 'none')}</p>
<p style="margin:18px 0 0;font-size:13px;color:#b9a9a7;">Manage spots in /admin → Client Spots.</p>`);
  return { subject, text: lines.join('\n'), html };
}

function positionUpdateEmail(claim, position) {
  const first = String(claim.name || '').split(/\s+/)[0] || 'there';
  const subject = `An update on your First Digitals spot`;
  const text = [
    `Hi ${claim.name},`,
    '',
    `A quick update on your spot with First Digitals. You are now our ${ordinalWord(position)} client.`,
    'You are still special to us, and someone will attend to you soon.',
    '',
    'First Digitals'
  ].join('\n');
  const html = spotEmailShell(`
<h1 style="margin:0 0 14px;font-size:22px;color:#fff;">Hi ${escHtml(first)},</h1>
<p style="margin:0 0 12px;font-size:16px;line-height:1.6;">A quick update on your spot with First Digitals. You are now our <strong style="color:#f5d77a;">${escHtml(ordinalWord(position))} client</strong>.</p>
<p style="margin:0;font-size:16px;line-height:1.6;">You are still special to us, and someone will attend to you soon.</p>`);
  return { subject, text, html };
}

function ownerInbox(s) {
  const e = String((s.settings || {}).email || '').trim();
  const c = mailCreds(s);
  return isEmail(e) ? e : (c && isEmail(c.user) ? c.user : '');
}

const claimHits = new Map();
function tooManyClaims(ip) {
  const now = Date.now();
  const list = (claimHits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  claimHits.set(ip, list);
  return list.length > 6;
}

app.get('/api/spots', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json(spotSummary(s));
}));

app.post('/api/spots/claim', wrap(async (req, res) => {
  const b = req.body || {};
  if (String(b.website || '').trim()) return res.status(400).json({ error: 'Something went wrong. Please try again.' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (tooManyClaims(ip)) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
  const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
  const whatsapp = String(b.whatsapp || '').replace(/[^\d+\s()]/g, '').trim().slice(0, 32);
  const message = String(b.message || '').trim().slice(0, 2000);
  if (!name) return res.status(400).json({ error: 'Please add your name.' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Please add a valid email address.' });

  let outcome = null;
  await mutateStore((s) => {
    if (!Array.isArray(s.spotClaims)) s.spotClaims = [];
    const sum = spotSummary(s);
    const existing = activeClaims(s).find((c) => String(c.email || '').toLowerCase() === email);
    if (existing) { outcome = { error: 'already', position: positionOf(s, existing.id), name: existing.name }; return; }
    if (!sum.open) { outcome = { error: 'closed' }; return; }
    if (sum.left <= 0) { outcome = { error: 'full' }; return; }
    const claim = {
      id: newId(), name, email, whatsapp, message,
      status: 'active', claimedAt: new Date().toISOString(), mail: {}
    };
    s.spotClaims.push(claim);
    const position = positionOf(s, claim.id);
    claim.firstNumber = position;
    claim.notifiedNumber = position;
    outcome = { claim, position, summary: spotSummary(s), owner: ownerInbox(s), creds: mailCreds(s) };
  });

  if (outcome.error === 'already') {
    return res.status(409).json({ error: `This email already holds a spot. You are our ${ordinalWord(outcome.position)} client.`, position: outcome.position, name: outcome.name });
  }
  if (outcome.error === 'closed') return res.status(409).json({ error: 'Spot claiming is closed right now.' });
  if (outcome.error === 'full') return res.status(409).json({ error: 'All spots have been claimed.' });

  const { claim, position, summary, owner, creds } = outcome;
  let clientMail = 'skipped';
  let mailError = '';
  if (creds) {
    const m = claimConfirmationEmail(claim, position);
    const jobs = [smtpSend({ creds, to: claim.email, replyTo: owner || creds.user, ...m })];
    if (owner) {
      const o = ownerSpotEmail(claim, position, summary);
      jobs.push(smtpSend({ creds, to: owner, replyTo: claim.email, ...o }));
    }
    const results = await Promise.allSettled(jobs);
    clientMail = results[0].status === 'fulfilled' ? 'sent' : 'failed';
    if (results[0].status === 'rejected') mailError = String(results[0].reason && results[0].reason.message || 'failed').slice(0, 200);
    await mutateStore((s) => {
      const c = (s.spotClaims || []).find((x) => x.id === claim.id);
      if (c) c.mail = { confirmation: clientMail, error: mailError, at: new Date().toISOString() };
    }).catch(() => {});
  }

  res.json({
    ok: true,
    name: claim.name,
    position,
    ordinal: ordinalSuffix(position),
    ordinalWord: ordinalWord(position),
    left: summary.left,
    total: summary.total,
    emailSent: clientMail === 'sent'
  });
}));

// ---- admin: client spots ----
function adminSpotPayload(s) {
  const actives = activeClaims(s);
  const claims = (s.spotClaims || []).map((c) => ({
    ...c,
    position: c.status === 'released' ? null : actives.findIndex((x) => x.id === c.id) + 1
  }));
  const c = mailCreds(s);
  const mc = s.mailConfig || {};
  return {
    ...spotSummary(s),
    claims,
    mail: {
      ready: !!c,
      source: c ? c.source : 'none',
      user: c ? maskEmail(c.user) : '',
      savedUser: String(mc.user || ''),
      hasSavedPassword: !!mc.passEnc,
      savedPasswordUnreadable: !!mc.passEnc && !decryptSecret(mc.passEnc)
    }
  };
}

app.get('/api/spot-claims', requireAuth, wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json(adminSpotPayload(s));
}));

app.post('/api/spot-claims', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim().slice(0, 80);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 160);
  if (!name || !isEmail(email)) return res.status(400).json({ error: 'Add a name and a valid email.' });
  let err = '';
  const out = await mutateStore((s) => {
    if (spotSummary(s).left <= 0) { err = 'All spots are taken. Release one first or raise the number of spots.'; return null; }
    const c = {
      id: newId(), name, email,
      whatsapp: String(b.whatsapp || '').trim().slice(0, 32),
      message: String(b.message || '').trim().slice(0, 2000),
      status: 'active', claimedAt: new Date().toISOString(), addedByAdmin: true, mail: {}
    };
    s.spotClaims.push(c);
    c.firstNumber = positionOf(s, c.id);
    c.notifiedNumber = null;
    return adminSpotPayload(s);
  });
  if (err) return res.status(409).json({ error: err });
  res.json(out);
}));

app.put('/api/spot-claims/:id', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  let err = '';
  const out = await mutateStore((s) => {
    const list = s.spotClaims || [];
    const c = list.find((x) => x.id === req.params.id);
    if (!c) { err = 'not found'; return null; }
    if (b.name !== undefined) c.name = String(b.name).trim().slice(0, 80) || c.name;
    if (b.email !== undefined) {
      const e = String(b.email).trim().toLowerCase();
      if (!isEmail(e)) { err = 'Invalid email'; return null; }
      c.email = e;
    }
    if (b.whatsapp !== undefined) c.whatsapp = String(b.whatsapp).trim().slice(0, 32);
    if (b.message !== undefined) c.message = String(b.message).trim().slice(0, 2000);
    if (b.adminNote !== undefined) c.adminNote = String(b.adminNote).trim().slice(0, 2000);
    if (b.status === 'released' && c.status !== 'released') {
      c.status = 'released';
      c.releasedAt = new Date().toISOString();
    } else if (b.status === 'active' && c.status === 'released') {
      if (spotSummary(s).left <= 0) { err = 'All spots are taken. Release one first or raise the number of spots.'; return null; }
      c.status = 'active';
      c.releasedAt = null;
      // a restored client goes to the end of the queue
      s.spotClaims = list.filter((x) => x.id !== c.id).concat([c]);
    }
    if (b.move === 'up' || b.move === 'down') {
      const actives = activeClaims(s);
      const i = actives.findIndex((x) => x.id === c.id);
      const j = b.move === 'up' ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < actives.length) {
        const arr = s.spotClaims;
        const ai = arr.indexOf(actives[i]);
        const aj = arr.indexOf(actives[j]);
        [arr[ai], arr[aj]] = [arr[aj], arr[ai]];
      }
    }
    return adminSpotPayload(s);
  });
  if (err) return res.status(err === 'not found' ? 404 : 400).json({ error: err });
  res.json(out);
}));

app.delete('/api/spot-claims/:id', requireAuth, wrap(async (req, res) => {
  const out = await mutateStore((s) => {
    s.spotClaims = (s.spotClaims || []).filter((x) => x.id !== req.params.id);
    return adminSpotPayload(s);
  });
  res.json(out);
}));

app.post('/api/spot-claims/:id/resend', requireAuth, wrap(async (req, res) => {
  const s = await readStore();
  const creds = mailCreds(s);
  if (!creds) return res.status(400).json({ error: MAIL_NOT_READY });
  const c = (s.spotClaims || []).find((x) => x.id === req.params.id);
  if (!c || c.status === 'released') return res.status(404).json({ error: 'Client not found or released.' });
  const pos = positionOf(s, c.id);
  const m = claimConfirmationEmail(c, pos);
  await smtpSend({ creds, to: c.email, replyTo: ownerInbox(s) || creds.user, ...m });
  const out = await mutateStore((st) => {
    const x = (st.spotClaims || []).find((y) => y.id === c.id);
    if (x) { x.mail = { confirmation: 'sent', error: '', at: new Date().toISOString() }; x.notifiedNumber = pos; }
    return adminSpotPayload(st);
  });
  res.json(out);
}));

// End of campaign: email every client whose number changed since they were last told
app.post('/api/spot-claims/notify-positions', requireAuth, wrap(async (req, res) => {
  const s = await readStore();
  const creds = mailCreds(s);
  if (!creds) return res.status(400).json({ error: MAIL_NOT_READY });
  const actives = activeClaims(s);
  const owner = ownerInbox(s) || creds.user;
  const sent = [];
  const failed = [];
  for (let i = 0; i < actives.length; i++) {
    const c = actives[i];
    const pos = i + 1;
    if (c.notifiedNumber === pos) continue;
    try {
      await smtpSend({ creds, to: c.email, replyTo: owner, ...positionUpdateEmail(c, pos) });
      sent.push({ id: c.id, pos });
    } catch (e) {
      failed.push({ id: c.id, name: c.name, error: e.message });
    }
  }
  const out = await mutateStore((st) => {
    sent.forEach(({ id, pos }) => {
      const x = (st.spotClaims || []).find((y) => y.id === id);
      if (x) x.notifiedNumber = pos;
    });
    return adminSpotPayload(st);
  });
  res.json({ ...out, sentCount: sent.length, failed });
}));

app.put('/api/mail-config', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const user = String(b.user || '').trim().toLowerCase();
  const pass = String(b.appPassword || '').replace(/\s+/g, '');
  if (!isEmail(user)) return res.status(400).json({ error: 'Add a valid Gmail address.' });
  if (pass && pass.length < 12) return res.status(400).json({ error: 'That does not look like an App Password. It should be 16 letters.' });
  const out = await mutateStore((s) => {
    const mc = s.mailConfig && typeof s.mailConfig === 'object' ? s.mailConfig : {};
    mc.user = user;
    if (pass) mc.passEnc = encryptSecret(pass);
    mc.updatedAt = new Date().toISOString();
    s.mailConfig = mc;
    return adminSpotPayload(s);
  });
  if (!out.mail.hasSavedPassword) return res.status(400).json({ error: 'Add your App Password too.' });
  res.json(out);
}));

app.delete('/api/mail-config', requireAuth, wrap(async (req, res) => {
  const out = await mutateStore((s) => {
    s.mailConfig = {};
    return adminSpotPayload(s);
  });
  res.json(out);
}));

app.post('/api/mail/test', requireAuth, wrap(async (req, res) => {
  const s = await readStore();
  const creds = mailCreds(s);
  if (!creds) return res.status(400).json({ error: MAIL_NOT_READY });
  const to = ownerInbox(s) || creds.user;
  await smtpSend({
    creds,
    to,
    subject: 'First Digitals: test email',
    text: 'This is a test email from your website. Gmail sending is working.',
    html: spotEmailShell('<h1 style="margin:0 0 10px;font-size:22px;color:#fff;">It works</h1><p style="margin:0;font-size:15px;">This is a test email from your website. Gmail sending is working.</p>')
  });
  res.json({ ok: true, to });
}));

// ---- auth API ----
app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: 'wrong password' });
  const tok = makeToken();
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader('Set-Cookie', `fd_session=${tok}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}`);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'fd_session=; HttpOnly; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  res.json({ admin: verifyToken(parseCookies(req).fd_session) });
});

app.get('/api/cloud-status', requireAuth, (req, res) => {
  res.json({
    isVercel: IS_VERCEL,
    hasGithubStore: !!GITHUB_TOKEN,
    hasCloudinary: HAS_CLOUDINARY
  });
});

// ---- admin: settings ----
app.put('/api/settings', requireAuth, wrap(async (req, res) => {
  const updated = await mutateStore((s) => {
    s.settings = { ...s.settings, ...req.body };
    return s.settings;
  });
  res.json(updated);
}));

// generic admin CRUD factory
function crud(name, routeName = name) {
  app.post(`/api/${routeName}`, requireAuth, wrap(async (req, res) => {
    const created = await mutateStore((s) => {
      if (!Array.isArray(s[name])) s[name] = [];
      const item = { id: newId(), order: s[name].length, ...req.body };
      s[name].push(item);
      return item;
    });
    res.json(created);
  }));

  app.put(`/api/${routeName}/:id`, requireAuth, wrap(async (req, res) => {
    const updated = await mutateStore((s) => {
      if (!Array.isArray(s[name])) s[name] = [];
      const i = s[name].findIndex(x => x.id === req.params.id);
      if (i < 0) return null;
      s[name][i] = { ...s[name][i], ...req.body, id: s[name][i].id };
      return s[name][i];
    });
    if (!updated) return res.status(404).json({ error: 'not found' });
    res.json(updated);
  }));

  app.delete(`/api/${routeName}/:id`, requireAuth, wrap(async (req, res) => {
    await mutateStore((s) => {
      s[name] = (s[name] || []).filter(x => x.id !== req.params.id);
    });
    res.json({ ok: true });
  }));
}
crud('projects');
crud('coachVideos', 'coach-videos');
crud('programs');
crud('clients');

app.get('/api/inquiries', requireAuth, wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  res.json(Array.isArray(s.inquiries) ? s.inquiries : []);
}));

app.get('/api/alerts', requireAuth, wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  if (!s.alerts || !s.alerts.ntfyTopic) {
    const initialized = await mutateStore((st) => {
      st.alerts = {
        ...seed.alerts,
        ...(st.alerts || {}),
        ntfyTopic: (st.alerts && st.alerts.ntfyTopic) || `first-digitals-${crypto.randomBytes(5).toString('hex')}`
      };
      return st.alerts;
    });
    return res.json(resolveEffectiveAlerts(initialized));
  }
  res.json(resolveEffectiveAlerts(s.alerts));
}));

app.put('/api/alerts', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const updated = await mutateStore((s) => {
    s.alerts = {
      ...seed.alerts,
      ...(s.alerts || {}),
      ntfyEnabled: b.ntfyEnabled !== false,
      ntfyTopic: String(b.ntfyTopic || s.alerts?.ntfyTopic || `first-digitals-${crypto.randomBytes(5).toString('hex')}`).trim(),
      whatsappPhone: normalizeAlertPhone(b.whatsappPhone || s.alerts?.whatsappPhone || '+2347026719003'),
      callmebotApiKey: String(b.callmebotApiKey ?? s.alerts?.callmebotApiKey ?? '').trim(),
      webhookUrl: String(b.webhookUrl ?? s.alerts?.webhookUrl ?? '').trim()
    };
    return s.alerts;
  });
  res.json(resolveEffectiveAlerts(updated));
}));

app.post('/api/alerts/test', requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const saved = await mutateStore((s) => {
    s.alerts = {
      ...seed.alerts,
      ...(s.alerts || {}),
      ntfyEnabled: b.ntfyEnabled !== false,
      ntfyTopic: String(b.ntfyTopic || s.alerts?.ntfyTopic || `first-digitals-${crypto.randomBytes(5).toString('hex')}`).trim(),
      whatsappPhone: normalizeAlertPhone(b.whatsappPhone || s.alerts?.whatsappPhone || '+2347026719003'),
      callmebotApiKey: String(b.callmebotApiKey ?? s.alerts?.callmebotApiKey ?? '').trim(),
      webhookUrl: String(b.webhookUrl ?? s.alerts?.webhookUrl ?? '').trim()
    };
    return s.alerts;
  });

  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const originUrl = host ? `${proto}://${host}` : '';

  const results = await dispatchInquiryAlerts({
    name: 'First Digitals Test',
    email: 'femilawalseyi@gmail.com',
    service: 'Alert Verification',
    message: 'Success! Your instant Phone & WhatsApp inquiry notifications are live.'
  }, saved, originUrl);

  res.json({ ok: true, alerts: resolveEffectiveAlerts(saved), results });
}));

app.delete('/api/inquiries/:id', requireAuth, wrap(async (req, res) => {
  await mutateStore((s) => {
    s.inquiries = (s.inquiries || []).filter(x => x.id !== req.params.id);
  });
  res.json({ ok: true });
}));

app.post('/api/projects/reorder', requireAuth, wrap(async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids required' });
  const sorted = await mutateStore((s) => {
    ids.forEach((id, idx) => {
      const p = s.projects.find(x => x.id === id);
      if (p) p.order = idx;
    });
    return [...s.projects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  });
  res.json(sorted);
}));

// ---- upload (Cloudinary direct sign + local multer fallback) ----
app.post('/api/upload-sign', requireAuth, (req, res) => {
  if (HAS_CLOUDINARY) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'first-digitals';
    const toSign = `folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash('sha1').update(toSign).digest('hex');
    return res.json({
      mode: 'cloudinary',
      cloudName: CLOUDINARY_CLOUD_NAME,
      apiKey: CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
      // Cloudinary Free: 100 MB video / 10 MB image. Raise via env vars on paid plans (e.g. 200).
      maxVideoMB: Number(process.env.CLOUDINARY_MAX_VIDEO_MB) || 100,
      maxImageMB: Number(process.env.CLOUDINARY_MAX_IMAGE_MB) || 10
    });
  }
  if (IS_VERCEL) {
    return res.status(400).json({
      error: 'Media storage not connected yet: add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel Settings → Environment Variables.'
    });
  }
  res.json({ mode: 'local', maxVideoMB: 200, maxImageMB: 200 });
});

app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' });
  res.json({ url: '/uploads/' + req.file.filename, name: req.file.originalname });
});

// ---- static & pages ----
app.use('/uploads', express.static(UPLOADS));
app.use('/assets', express.static(path.join(PUBLIC, 'assets')));
app.get('/admin', (req, res) => {
  const f = path.join(PUBLIC, 'admin.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.redirect('/admin.html');
});
app.get(['/video-editing-for-coaches', '/video-editing-for-coaches/'], (req, res) => {
  const f = path.join(PUBLIC, 'video-editing-for-coaches', 'index.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.status(404).send('Not found');
});
app.use(express.static(PUBLIC));
app.get('/', (req, res) => {
  const f = path.join(PUBLIC, 'index.html');
  if (fs.existsSync(f)) return res.sendFile(f);
  return res.redirect('/index.html');
});

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`First Digitals running on http://0.0.0.0:${PORT}`);
  });
}

module.exports = app;
