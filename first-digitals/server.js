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
let gistEtag = null; // GitHub does not count "not changed" (304) answers against the hourly limit
const GH_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// GitHub limits: a busy account gets 403/429 for a while. Wait a little and try again, then explain in plain words.
function ghLimited(res, txt) { return res.status === 429 || (res.status === 403 && /rate limit|abuse|secondary/i.test(txt || '')); }
function ghWait(res, attempt) { const ra = Number(res.headers.get('retry-after')); return Math.min(4000, ra > 0 ? ra * 1000 : 900 * (attempt + 1)); }
function ghFriendly(res, txt, what) {
  if (ghLimited(res, txt)) { const e = new Error('Saving is paused for a few minutes because GitHub is limiting requests on your account (this clears by itself, usually within the hour). Please try again shortly.'); e.status = 503; e.ghLimit = true; return e; }
  if (res.status === 401) return new Error(`GitHub ${what} failed: the GitHub token in Vercel is wrong or has expired (401). Make a new token with the "gist" permission and update GITHUB_TOKEN.`);
  return new Error(`GitHub ${what} failed (${res.status}): ${String(txt || '').slice(0, 140)}`);
}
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
    callConfig: raw.callConfig && typeof raw.callConfig === 'object' ? raw.callConfig : undefined,
    pushConfig: raw.pushConfig && typeof raw.pushConfig === 'object' ? raw.pushConfig : undefined,
    adminPush: Array.isArray(raw.adminPush) ? raw.adminPush : [],
    assistant: raw.assistant && typeof raw.assistant === 'object' ? raw.assistant : undefined,
    mailSync: raw.mailSync && typeof raw.mailSync === 'object' ? raw.mailSync : undefined,
    portal: require('./portal.js').normalizePortal(raw.portal),
    team: raw.team && typeof raw.team === 'object' ? raw.team : undefined,
    workspaces: raw.workspaces && typeof raw.workspaces === 'object' ? raw.workspaces : undefined,
    insight: raw.insight && typeof raw.insight === 'object' ? raw.insight : undefined,
    seo: raw.seo && typeof raw.seo === 'object' ? raw.seo : undefined,
    webtools: raw.webtools && typeof raw.webtools === 'object' ? raw.webtools : undefined,
    chatCalls: raw.chatCalls && typeof raw.chatCalls === 'object' ? raw.chatCalls : undefined, // Task 56: calls from the chats
    fdLeads: raw.fdLeads && typeof raw.fdLeads === 'object' ? raw.fdLeads : undefined, // Task 59: First Digitals Leads System
    fdLeadsW: raw.fdLeadsW && typeof raw.fdLeadsW === 'object' && !Array.isArray(raw.fdLeadsW) ? raw.fdLeadsW : undefined, // Task 61: each worker's own Leads System
    security: raw.security && typeof raw.security === 'object' ? raw.security : undefined, // Task 60: admin sessions, devices, wrong tries
    coachStats: raw.coachStats && typeof raw.coachStats === 'object' && !Array.isArray(raw.coachStats) ? raw.coachStats : undefined, // Task 65: coach link analytics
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
  const listRes = await fetch(`${GH_API}/gists?per_page=100`, { headers: ghHeaders() });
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

  const createRes = await fetch(`${GH_API}/gists`, {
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

async function gistReadFresh() {
  if (!GITHUB_TOKEN) {
    try { return normalizeStore(JSON.parse(fs.readFileSync(STORE, 'utf8'))); }
    catch (_) { return normalizeStore(seed); }
  }
  const gistId = await ensureGist();
  // cache buster + no-cache: right after a save GitHub can hand back the old copy for a few seconds
  let res = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const h = { ...ghHeaders(), 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' };
    if (gistEtag && memStore) h['If-None-Match'] = gistEtag; // "has it changed?" costs nothing when the answer is no
    res = await fetch(`${GH_API}/gists/${gistId}?fresh=${Date.now()}`, { headers: h, cache: 'no-store' });
    if (res.status === 304 && memStore) { memStoreAt = Date.now(); return JSON.parse(JSON.stringify(memStore)); }
    if (res.ok) break;
    const txt = await res.text().catch(() => '');
    if ((ghLimited(res, txt) || res.status >= 500) && attempt < 2) { await sleep(ghWait(res, attempt)); continue; }
    if (ghLimited(res, txt) && memStore) { memStoreAt = Date.now(); return JSON.parse(JSON.stringify(memStore)); } // keep showing the last copy we have
    throw ghFriendly(res, txt, 'read');
  }
  const etag = res.headers.get('etag');
  const gist = await res.json();
  const fileObj = gist.files && gist.files[GIST_FILENAME];
  if (!fileObj) return normalizeStore(seed);
  let rawText = fileObj.content;
  if (fileObj.truncated && fileObj.raw_url) {
    const rawRes = await fetch(fileObj.raw_url + (fileObj.raw_url.includes('?') ? '&' : '?') + 'fresh=' + Date.now(), { headers: { ...ghHeaders(), 'Cache-Control': 'no-cache' }, cache: 'no-store' });
    rawText = await rawRes.text();
  }
  const parsed = normalizeStore(JSON.parse(rawText || '{}'));
  memStore = parsed;
  memStoreAt = Date.now();
  gistEtag = etag || null;
  return JSON.parse(JSON.stringify(parsed));
}

async function gistRead() {
  if (!GITHUB_TOKEN) return gistReadFresh();
  if (memStore && (Date.now() - memStoreAt) < 2500) {
    return JSON.parse(JSON.stringify(memStore));
  }
  if (!inflightRead) {
    inflightRead = gistReadFresh().finally(() => { inflightRead = null; });
  }
  const data = await inflightRead;
  return JSON.parse(JSON.stringify(data));
}

async function gistSaveRaw(nextStore) {
  const normalized = normalizeStore(nextStore);
  if (!GITHUB_TOKEN) {
    fs.writeFileSync(STORE, JSON.stringify(normalized, null, 2));
    return normalized;
  }
  const gistId = await ensureGist();
  const body = JSON.stringify({ files: { [GIST_FILENAME]: { content: JSON.stringify(normalized, null, 2) } } });
  let res = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(`${GH_API}/gists/${gistId}`, { method: 'PATCH', headers: ghHeaders(), body });
    if (res.ok) break;
    const txt = await res.text().catch(() => '');
    if ((ghLimited(res, txt) || res.status >= 500 || res.status === 409) && attempt < 2) { await sleep(ghWait(res, attempt)); continue; }
    throw ghFriendly(res, txt, 'save');
  }
  memStore = normalized;
  memStoreAt = Date.now();
  gistEtag = null; // next read fetches the new copy once, then goes back to cheap "has it changed?" checks
  return normalized;
}

function gistMutate(mutator) {
  const op = writeChain.then(async () => {
    const current = await gistReadFresh();
    const result = await mutator(current);
    await gistSaveRaw(current);
    return result;
  });
  writeChain = op.catch(() => {});
  return op;
}

// ============================================================
// DATABASE (Supabase / any Postgres): used when DATABASE_URL is set in Vercel.
// No hourly save limit, saves never overwrite each other. On first start everything is copied over from the
// GitHub Gist automatically, and a backup copy is still written to the Gist every few hours.
// Remove DATABASE_URL to go back to the Gist (it holds the latest backup copy).
// ============================================================
const DATABASE_URL = cleanDbUrl(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '');
function cleanDbUrl(v) { return String(v || '').trim().replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim(); }
const GIST_BACKUP_MS = 2 * 60 * 60 * 1000;
let db = null;
if (DATABASE_URL) {
  db = require('./store-db.js').createDbStore({
    url: DATABASE_URL,
    normalize: normalizeStore,
    seed: () => gistReadFresh(), // the Gist (or the local file when there is no GitHub token)
    afterSave: async (d) => {
      if (!GITHUB_TOKEN || !(await d.claim('gist-backup', GIST_BACKUP_MS))) return;
      try { await gistSaveRaw(d.current()); } catch (e) { console.error('GitHub backup copy skipped:', e.message); }
    }
  });
}
function dbFriendly(e) {
  if (!e || e.status) return e;
  const m = String(e.message || '');
  let msg = 'Could not reach the database. ';
  if (/password authentication failed|SASL|28P01/i.test(m)) msg += 'The database password in DATABASE_URL is wrong. Copy the connection string again from Supabase and put your password in it.';
  else if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(m)) msg += 'The address in DATABASE_URL was not found. Copy the "Transaction pooler" string from Supabase again.';
  else if (/Tenant or user not found/i.test(m)) msg += 'The user name in DATABASE_URL does not match the project. Copy the "Transaction pooler" string from Supabase again.';
  else if (/timeout|ETIMEDOUT|ECONNREFUSED|ECONNRESET/i.test(m)) msg += 'It did not answer in time (if the Supabase project is paused, open supabase.com and press Restore). Please try again shortly.';
  else msg += m.slice(0, 160);
  const x = new Error(msg); x.status = 503; x.cause = e; return x;
}
async function readStoreFresh() {
  if (!db) return gistReadFresh();
  try { return await db.read(); } catch (e) { throw dbFriendly(e); }
}
async function readStore() {
  if (!db) return gistRead();
  if (Date.now() - db.lastSyncAt() < 1500) return db.current(); // checked a moment ago: use the copy in memory
  return readStoreFresh();
}
async function mutateStore(mutator) {
  if (!db) return gistMutate(mutator);
  try { return await db.mutate(mutator); } catch (e) { throw dbFriendly(e); }
}

// ============================================================
// STATELESS HMAC AUTH (survives serverless cold starts & restarts)
// ============================================================
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const SESSION_SECRET = process.env.SESSION_SECRET || `${ADMIN_PASSWORD}::first-digitals-hmac-v1`;
// Task 60: admin sessions live on the server (fd-security.js): signed in until you log out, and log out really ends it.
function verifyToken(tok) { return SEC ? SEC.verify(tok) : false; }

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
// Task 59: any visit can move the Leads System's sending engine forward (at most once a minute)
app.use((req, res, next) => { try { if (app.locals.fdLeadsKick) app.locals.fdLeadsKick(req); } catch (_) {} next(); });
// Task 68: the same for running Arena jobs
app.use((req, res, next) => { try { if (app.locals.fdArenaKick) app.locals.fdArenaKick(req); } catch (_) {} next(); });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((err) => {
  console.error(err);
  res.status(err && (err.ghLimit || err.status === 503) ? 503 : 500).json({ error: err.message || 'Server error' });
});

// ---- Task 60: security (admin sign in with emailed code, server sessions, locked admin pages, safe headers) ----
app.disable('x-powered-by');
const SEC = require('./fd-security.js')({
  readStore, readStoreFresh, mutateStore, wrap, SESSION_SECRET, ADMIN_PASSWORD, IS_VERCEL,
  mailCreds, ownerInbox, smtpSend, emailShell, escHtml, get EM_FONT() { return EM_FONT; },
  currentWorker: () => app.locals.fdCurrentWorker
});
app.locals.fdLimiter = SEC.limiter;
app.use(SEC.headers);
app.use(SEC.sameSite);
app.use(SEC.middleware);
SEC.mount(app);
SEC.mountPages(app);

// ---- public API ----
app.get('/api/health', (req, res) => res.json({
  ok: true,
  storage: db ? 'database' : GITHUB_TOKEN ? 'github-gist' : (STORAGE_ROOT ? 'volume' : 'local'),
  media: HAS_CLOUDINARY ? 'cloudinary' : 'local'
}));

// a quick check that the database is connected (safe to open: shows counts only, no data)
app.get('/api/health/storage', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!db) return res.json({ ok: true, storage: GITHUB_TOKEN ? 'github-gist' : 'local', note: 'DATABASE_URL is not set, so the GitHub Gist is used.' });
  try {
    const st = await db.status(); const bak = GITHUB_TOKEN ? await db.metaGet('gist-backup') : null;
    res.json({ ok: true, storage: 'database', rows: st.rows, sizeKB: Math.round(st.tableBytes / 1024), savesSinceStart: st.saves, copiedFromGistAt: st.migratedAt || undefined, lastGithubBackup: bak ? new Date(Number(bak.n)).toISOString() : 'not yet' });
  } catch (e) { const f = dbFriendly(e); res.status(503).json({ ok: false, storage: 'database', error: f.message }); }
}));

app.get('/api/settings', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const s = await readStore();
  // Task 55: the public site shows no phone/WhatsApp; only the logged-in admin gets them (for the Settings form)
  if (verifyToken(parseCookies(req).fd_session)) return res.json(s.settings);
  const { phone, whatsapp, extraPhones, extraWhatsapps, ...pub } = s.settings || {};
  res.json(pub);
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
    if (app.locals.fdCoachAdd) app.locals.fdCoachAdd(s, req, 'brief', entry.name, entry.service); // Task 65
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

const EMAIL_LOGO_CID = 'fdlogo@firstdigitals';
let EMAIL_ASSETS = {};
try { EMAIL_ASSETS = require('./email-assets.js'); } catch (_) { EMAIL_ASSETS = {}; }
const EMAIL_LOGO_B64 = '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';

function buildMime({ fromName, from, to, replyTo, subject, text, html, thread }) {
  const boundary = 'fd_' + crypto.randomBytes(12).toString('hex');
  const rel = 'fdr_' + crypto.randomBytes(12).toString('hex');
  const domain = (from.split('@')[1] || 'localhost').trim();
  const inline = [
    { cid: EMAIL_LOGO_CID, type: 'image/png', name: 'first-digitals.png', data: EMAIL_LOGO_B64 },
    { cid: 'fdenvtop@firstdigitals', type: 'image/jpeg', name: 'envelope-top.jpg', data: EMAIL_ASSETS.envTop },
    { cid: 'fdenvbot@firstdigitals', type: 'image/jpeg', name: 'envelope-bottom.jpg', data: EMAIL_ASSETS.envBottom },
    { cid: 'fdglowtop@firstdigitals', type: 'image/jpeg', name: 'envelope-glow-top.jpg', data: EMAIL_ASSETS.glowTop },
    { cid: 'fdglowbot@firstdigitals', type: 'image/jpeg', name: 'envelope-glow-bottom.jpg', data: EMAIL_ASSETS.glowBottom },
    { cid: 'fdhandbot@firstdigitals', type: 'image/jpeg', name: 'envelope-hand.jpg', data: EMAIL_ASSETS.handBottom }
  ].filter((im) => im.data && String(html || '').includes('cid:' + im.cid));
  const withLogo = inline.length > 0;
  const headers = [
    `From: ${encodeHeader(cleanHeaderVal(fromName))} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${encodeHeader(cleanHeaderVal(subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    // marks mail the website sent itself, so the Gmail sync never copies it back into a chat
    'X-FD-App: 1',
    // every email of one chat points at the same thread id, so Gmail keeps them in one conversation
    thread ? `In-Reply-To: <${String(thread).replace(/[^A-Za-z0-9._-]/g, '')}@${domain}>` : null,
    thread ? `References: <${String(thread).replace(/[^A-Za-z0-9._-]/g, '')}@${domain}>` : null,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ].filter(Boolean).join('\r\n');
  const htmlPart = [
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(html || ''))
  ];
  const htmlBlock = withLogo
    ? [
        `Content-Type: multipart/related; boundary="${rel}"`,
        '',
        `--${rel}`,
        ...htmlPart,
        ...[].concat(...inline.map((im) => [
          `--${rel}`,
          `Content-Type: ${im.type}; name="${im.name}"`,
          'Content-Transfer-Encoding: base64',
          `Content-ID: <${im.cid}>`,
          `Content-Disposition: inline; filename="${im.name}"`,
          '',
          wrap76(im.data)
        ])),
        `--${rel}--`
      ]
    : htmlPart;
  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(text || '')),
    `--${boundary}`,
    ...htmlBlock,
    `--${boundary}--`,
    ''
  ].join('\r\n');
  return headers + '\r\n\r\n' + body;
}

function smtpSend({ creds, to, subject, text, html, replyTo, thread }) {
  return new Promise((resolve, reject) => {
    if (!creds || !creds.user || !creds.pass) return reject(new Error(MAIL_NOT_READY));
    const GMAIL_USER = creds.user;
    const GMAIL_APP_PASSWORD = creds.pass;
    if (!isEmail(to)) return reject(new Error('Invalid recipient email'));
    const mime = buildMime({ fromName: MAIL_FROM_NAME, from: GMAIL_USER, to, replyTo, subject, text, html, thread })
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

// ---------- Email design: dark stage, small logo top left, golden client folder ----------
const EM_FONT = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const EM_SERIF = "Georgia,'Times New Roman',Times,serif";
const EM_GOLD = '#f2c94c';

// Stops Gmail / Apple Mail from turning names, emails and numbers into blue links
function emSafe(v) {
  return escHtml(String(v == null ? '' : v).replace(/(\d{3})(?=\d)/g, '$1\u200B'))
    .replace(/\u200B/g, '&#8203;')
    .replace(/@/g, '&#8203;@&#8203;')
    .replace(/\./g, '&#8203;.&#8203;');
}
function pad2(n) { return String(n).padStart(2, '0'); }

function emailShell({ preheader, body }) {
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>First Digitals</title>
<style>
  a[x-apple-data-detectors], #MessageViewBody a, u + #body a { color: inherit !important; text-decoration: none !important; font: inherit !important; }
  @media (max-width: 600px) {
    .em-wrap { padding: 14px 6px !important; }
    .em-card { padding: 24px 14px 26px !important; border-radius: 18px !important; }
    .em-big { font-size: 92px !important; }
    .em-name { font-size: 24px !important; }
    .em-h1 { font-size: 22px !important; }
    .em-tab { font-size: 14px !important; padding: 10px 14px 8px !important; }
    .em-pad { padding-left: 18px !important; padding-right: 18px !important; }
    .em-col { display: block !important; width: 100% !important; }
    .em-env-h { font-size: 20px !important; }
    .em-env-card { padding: 2px 12px 26px !important; }
  }
</style>
</head>
<body id="body" style="margin:0;padding:0;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#0b0a07;">${escHtml(preheader || '')}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" class="em-wrap" style="padding:28px 12px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0b0a07" style="max-width:608px;width:100%;background:#0b0a07;border-radius:22px;">
<tr><td class="em-card" style="padding:34px 20px 34px;border-radius:22px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
<tr><td style="padding:0 4px 26px;" align="left">
  <img src="cid:${EMAIL_LOGO_CID}" width="84" height="29" alt="First Digitals" style="display:block;width:84px;height:auto;border:0;outline:none;color:#ffffff;font-family:${EM_FONT};font-size:13px;font-weight:700;" />
</td></tr>
${body}
<tr><td style="padding:34px 4px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="border-top:1px solid #2a251a;padding-top:16px;font-family:${EM_FONT};font-size:11px;line-height:1.6;color:#7d7462;">
      &copy;${new Date().getFullYear()} First Digitals. All rights reserved.<br />We go Above and Beyond
    </td>
  </tr></table>
</td></tr>
</table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// The golden client folder (tab with reference, big number, client name)
function goldFolder({ name, position, total, note }) {
  const parts = String(name || '').trim().split(/\s+/);
  const first = parts.shift() || '';
  const rest = parts.join(' ');
  const ref = `FD/${pad2(position)}/${pad2(total || 5)}`;
  return `
<tr><td style="padding:0 4px 10px;font-family:${EM_SERIF};font-size:11px;line-height:1.5;color:#a79e8a;">
  <span style="display:inline-block;width:7px;height:7px;background:#ffffff;margin-bottom:6px;"></span><br />
  <span style="color:#a79e8a;">Client:</span><br />
  <strong style="color:#ffffff;font-weight:700;">${emSafe(name)}</strong><br />
  <span style="color:#a79e8a;">First Digitals coaching spot</span>
</td></tr>
<tr><td style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td width="62%" style="font-size:0;line-height:0;">&nbsp;</td>
      <td align="right" class="em-tab" bgcolor="#c9961a" style="background:#c9961a;background-image:linear-gradient(135deg,#e0b23a 0%,#b9850f 100%);border-radius:14px 14px 0 0;padding:12px 18px 9px;font-family:${EM_SERIF};font-size:17px;font-weight:700;letter-spacing:.02em;color:#fff8e1;white-space:nowrap;">${ref}</td>
    </tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td bgcolor="#efd27a" style="background:#efd27a;background-image:linear-gradient(120deg,#fffdf3 0%,#fbeec0 26%,#f1d57f 52%,#e2b443 76%,#b8860b 100%);border-radius:16px 0 16px 16px;padding:0;box-shadow:0 30px 70px -20px rgba(242,201,76,.35);">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td class="em-pad" style="padding:22px 24px 0;" valign="top">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                <td valign="top" width="14" style="padding-top:2px;">
                  <div style="width:4px;height:58px;background:#5b4304;border-radius:2px;"></div>
                </td>
                <td valign="top" style="font-family:${EM_FONT};font-size:10px;line-height:1.5;letter-spacing:.14em;text-transform:uppercase;color:#5b4304;font-weight:700;">
                  Spot claimed<br /><span style="letter-spacing:.08em;font-weight:600;color:#7a5a0a;">No. ${pad2(position)} of ${pad2(total || 5)}</span>
                </td>
                <td valign="top" align="right" style="font-family:${EM_FONT};font-size:11px;line-height:1.5;color:#3d2c02;font-weight:600;max-width:200px;">
                  ${escHtml(note || '')}
                </td>
              </tr></table>
            </td>
          </tr>
          <tr>
            <td align="center" class="em-big" style="padding:6px 16px 0;font-family:${EM_SERIF};font-size:128px;line-height:1;font-weight:700;letter-spacing:-0.04em;color:#7a5604;">
              <span style="color:#7a5604;text-shadow:0 2px 0 rgba(255,255,255,.45);">${escHtml(ordinalSuffix(position))}</span>
            </td>
          </tr>
          <tr>
            <td class="em-pad" style="padding:8px 24px 22px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                <td valign="bottom" class="em-name" style="font-family:${EM_SERIF};font-size:28px;line-height:1.08;font-weight:700;color:#2a1d00;">
                  ${emSafe(first)}${rest ? '<br />' + emSafe(rest) : ''}
                </td>
                <td valign="bottom" align="right" style="font-family:${EM_FONT};font-size:22px;line-height:1;color:#5b4304;">&#10022;</td>
              </tr></table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</td></tr>`;
}

// The glowing gold envelope (sample 2): glow + open flap picture, real text card, front pocket picture
function goldEnvelope({ variant, name, position, total, kicker, title, lines }) {
  if (variant === 'glow' || variant === 'hand') return glowEnvelope({ variant, name, position, kicker, title, lines });
  const C1 = '#b0760a', C2 = '#d69e24', EB = '#1e1a14', BG = '#0b0a07';
  return `
<tr><td style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td colspan="5" style="padding:0;font-size:0;line-height:0;"><img src="cid:fdenvtop@firstdigitals" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;" /></td></tr>
    <tr>
      <td width="7%" bgcolor="${BG}" style="background:${BG};font-size:0;line-height:0;">&nbsp;</td>
      <td width="7%" bgcolor="${EB}" style="background:${EB};font-size:0;line-height:0;">&nbsp;</td>
      <td width="72%" align="center" class="em-env-card" bgcolor="${C1}" style="background:${C1};background-image:linear-gradient(180deg,${C1} 0%,#c3891a 45%,${C2} 100%);padding:4px 22px 34px;text-align:center;">
        <p style="margin:0 0 14px;font-family:${EM_FONT};font-size:10.5px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#ffe9b0;">${escHtml(kicker)}</p>
        <p class="em-env-h" style="margin:0 0 10px;font-family:${EM_FONT};font-size:25px;line-height:1.22;font-weight:600;letter-spacing:-0.02em;color:#ffffff;text-shadow:0 1px 12px rgba(90,50,0,.35);">${title}</p>
        <p style="margin:0 0 18px;font-family:${EM_FONT};font-size:14px;line-height:1.55;color:#fff4d6;">${lines}</p>
        <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="#7a5206" style="background:#7a5206;border:1px solid #f0d389;border-radius:999px;padding:8px 16px;font-family:${EM_FONT};font-size:13px;line-height:1.2;font-weight:700;color:#ffffff;">
            <span style="color:#ffe08a;">&#9733;</span>&nbsp; ${emSafe(name)} &nbsp;<span style="color:#ffe9b0;font-weight:600;">&middot; ${escHtml(ordinalSuffix(position))} client</span>
          </td>
        </tr></table>
      </td>
      <td width="7%" bgcolor="${EB}" style="background:${EB};font-size:0;line-height:0;">&nbsp;</td>
      <td width="7%" bgcolor="${BG}" style="background:${BG};font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr><td colspan="5" style="padding:0;font-size:0;line-height:0;"><img src="cid:fdenvbot@firstdigitals" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;" /></td></tr>
  </table>
</td></tr>`;
}
// Samples 3 and 4: the card itself gives off the light (sample 3 adds a hand holding the envelope)
const GLOW_HALO = '#0b0a07 0%,#150f08 12%,#2e1c09 24%,#4e2d0b 36%,#6f3f0e 48%,#824b10 58%,#8f5612 68%,#9c6014 76%,#ac6e18 84%,#ba7b1d 90%,#c78823 95%,#d2962a 100%';
// one horizontal gradient that matches the join rows of the pictures (hides hairline gaps when phones scale them)
function glowSeam(card) {
  const stops = GLOW_HALO.split(',').map((st) => { const [c, p] = st.trim().split(' '); return [c, parseFloat(p)]; });
  const left = stops.map(([c, p]) => `${c} ${(p * 0.14).toFixed(2)}%`);
  const right = stops.slice().reverse().map(([c, p]) => `${c} ${(100 - p * 0.14).toFixed(2)}%`);
  return `linear-gradient(90deg,${left.join(',')},${card} 14%,${card} 86%,${right.join(',')})`;
}
function glowEnvelope({ variant, name, position, kicker, title, lines }) {
  const C1 = '#a65608', CM = '#c67610', C2 = '#e4961a', BG = '#0b0a07', GAP = '#c8821c';
  const bottomCid = variant === 'hand' ? 'fdhandbot@firstdigitals' : 'fdglowbot@firstdigitals';
  const sideL = `background:${BG};background-image:linear-gradient(90deg,${GLOW_HALO});font-size:0;line-height:0;`;
  const sideR = `background:${BG};background-image:linear-gradient(270deg,${GLOW_HALO});font-size:0;line-height:0;`;
  return `
<tr><td style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${GAP}" style="background:${GAP};">
    <tr><td colspan="3" bgcolor="${C1}" style="padding:0;font-size:0;line-height:0;background:${C1};background-image:${glowSeam(C1)};"><img src="cid:fdglowtop@firstdigitals" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;" /></td></tr>
    <tr>
      <td width="14%" bgcolor="${BG}" style="${sideL}">&nbsp;</td>
      <td width="72%" align="center" class="em-env-card" bgcolor="${CM}" style="background:${CM};background-image:linear-gradient(180deg,${C1} 0%,${CM} 50%,${C2} 100%);padding:2px 22px 30px;text-align:center;">
        <p style="margin:0 0 14px;font-family:${EM_FONT};font-size:10.5px;line-height:1.4;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#ffe3a6;">${escHtml(kicker)}</p>
        <p class="em-env-h" style="margin:0 0 10px;font-family:${EM_FONT};font-size:25px;line-height:1.22;font-weight:600;letter-spacing:-0.02em;color:#ffffff;text-shadow:0 1px 14px rgba(110,40,0,.45);">${title}</p>
        <p style="margin:0 0 18px;font-family:${EM_FONT};font-size:14px;line-height:1.55;font-weight:500;color:#fffaf0;text-shadow:0 1px 8px rgba(110,45,0,.5);">${lines}</p>
        <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="#5e3604" style="background:#5e3604;border:1px solid #ffd98a;border-radius:999px;padding:8px 16px;font-family:${EM_FONT};font-size:13px;line-height:1.2;font-weight:700;color:#ffffff;">
            <span style="color:#ffe08a;">&#9733;</span>&nbsp; ${emSafe(name)} &nbsp;<span style="color:#ffe3a6;font-weight:600;">&middot; ${escHtml(ordinalSuffix(position))} client</span>
          </td>
        </tr></table>
      </td>
      <td width="14%" bgcolor="${BG}" style="${sideR}">&nbsp;</td>
    </tr>
    <tr><td colspan="3" bgcolor="${C2}" style="padding:0;font-size:0;line-height:0;background:${C2};background-image:${glowSeam(C2)};"><img src="cid:${bottomCid}" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;" /></td></tr>
  </table>
</td></tr>`;
}
const EMAIL_DESIGNS = ['folder', 'envelope', 'hand', 'glow'];
function normEmailDesign(v) { return EMAIL_DESIGNS.includes(v) ? v : 'folder'; }
function isEnvelopeDesign(d) { return d === 'envelope' || d === 'hand' || d === 'glow'; }
function emailDesignOf(s) { return normEmailDesign(((s && s.settings) || {}).emailDesign); }

function detailRow(label, value) {
  return `<tr>
    <td valign="top" width="96" style="padding:9px 0;border-bottom:1px solid #262116;font-family:${EM_FONT};font-size:12px;color:#8e8572;">${escHtml(label)}</td>
    <td valign="top" style="padding:9px 0;border-bottom:1px solid #262116;font-family:${EM_FONT};font-size:14px;line-height:1.55;color:#f4eee2;white-space:pre-wrap;"><span style="color:#f4eee2;text-decoration:none;">${value}</span></td>
  </tr>`;
}

function claimConfirmationEmail(claim, position, total, design) {
  const first = String(claim.name || '').split(/\s+/)[0] || 'there';
  const word = ordinalWord(position);
  const subject = `Congratulations ${first}, your spot has been claimed`;
  const text = [
    `Hi ${claim.name},`,
    '',
    'Congratulations, your spot has been claimed!',
    `You are our ${word} client. And you are special to us.`,
    '',
    'Someone will attend to you soon.',
    '',
    'What you sent us:',
    `Name: ${claim.name}`,
    `Email: ${claim.email}`,
    claim.whatsapp ? `WhatsApp: ${claim.whatsapp}` : null,
    claim.message ? `Your note: ${claim.message}` : null,
    '',
    'You can reply to this email if you have any questions.',
    '',
    'First Digitals'
  ].filter((l) => l !== null).join('\n');
  const hero = isEnvelopeDesign(design)
    ? goldEnvelope({ variant: design,
        name: claim.name, position, total,
        kicker: `Spot claimed \u00b7 No. ${pad2(position)} of ${pad2(total || 5)}`,
        title: 'Congratulations,<br />your spot has been claimed!',
        lines: `You are our ${escHtml(word)} client.<br />And you are special to us.`
      })
    : goldFolder({ name: claim.name, position, total, note: 'You are special to us.' }) + `
<tr><td style="padding:30px 4px 0;">
  <h1 class="em-h1" style="margin:0 0 10px;font-family:${EM_FONT};font-size:26px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">Congratulations, your spot has been claimed!</h1>
  <p style="margin:0 0 4px;font-family:${EM_FONT};font-size:17px;line-height:1.55;font-weight:600;color:${EM_GOLD};">You are our ${escHtml(word)} client.</p>
  <p style="margin:0;font-family:${EM_FONT};font-size:16px;line-height:1.55;color:#d9d1c1;">And you are special to us.</p>
</td></tr>`;
  const body = hero + `
<tr><td style="padding:${isEnvelopeDesign(design) ? '10px' : '22px'} 4px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td bgcolor="#d29a22" style="background-color:#d29a22;background-image:linear-gradient(135deg,#f7dc8a 0%,#e2ad3a 45%,#b97f10 100%);border:1px solid #f0d389;border-radius:14px;padding:17px 20px;font-family:${EM_FONT};font-size:16px;line-height:1.5;font-weight:700;color:#2b1c03;text-align:center;">Someone will attend to you soon.</td>
  </tr></table>
</td></tr>
<tr><td style="padding:28px 4px 0;">
  <p style="margin:0 0 4px;font-family:${EM_FONT};font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:#8e8572;">What you sent us</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${detailRow('Name', emSafe(claim.name))}
    ${detailRow('Email', emSafe(claim.email))}
    ${claim.whatsapp ? detailRow('WhatsApp', emSafe(claim.whatsapp)) : ''}
    ${claim.message ? detailRow('Your note', escHtml(claim.message)) : ''}
  </table>
  <p style="margin:18px 0 0;font-family:${EM_FONT};font-size:13px;line-height:1.6;color:#8e8572;">You can reply to this email if you have any questions.</p>
</td></tr>`;
  return { subject, text, html: emailShell({ preheader: `You are our ${word} client. Someone will attend to you soon.`, body }) };
}

function ownerSpotEmail(claim, position, summary, design) {
  const subject = `New spot claimed: ${ordinalSuffix(position)} client, ${claim.name}`;
  const text = [
    `${claim.name} just claimed a spot and is your ${ordinalWord(position)} client.`,
    `Spots available: ${summary.left}, claimed: ${summary.claimed}`,
    '',
    `Email: ${claim.email}`,
    `WhatsApp: ${claim.whatsapp || 'not given'}`,
    `Note: ${claim.message || 'none'}`,
    '',
    'Manage spots in /admin, Client Spots.'
  ].join('\n');
  const hero = isEnvelopeDesign(design)
    ? goldEnvelope({ variant: design,
        name: claim.name, position, total: summary.total,
        kicker: `${summary.left} available \u00b7 ${summary.claimed} claimed`,
        title: 'New spot claimed',
        lines: `${emSafe(claim.name)} is your ${escHtml(ordinalWord(position))} client.`
      })
    : goldFolder({ name: claim.name, position, total: summary.total, note: `${summary.left} available, ${summary.claimed} claimed` });
  const body = hero + `
<tr><td style="padding:${isEnvelopeDesign(design) ? '12px' : '28px'} 4px 0;">
  ${isEnvelopeDesign(design) ? '' : `<h1 class="em-h1" style="margin:0 0 8px;font-family:${EM_FONT};font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">New spot claimed</h1>`}
  <p style="margin:0 0 18px;font-family:${EM_FONT};font-size:15px;line-height:1.6;color:#d9d1c1;"><span style="color:#ffffff;font-weight:700;">${emSafe(claim.name)}</span> is your <span style="color:${EM_GOLD};font-weight:700;">${escHtml(ordinalWord(position))} client</span>. ${summary.left} ${summary.left === 1 ? 'spot' : 'spots'} available, ${summary.claimed} claimed.</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${detailRow('Email', emSafe(claim.email))}
    ${detailRow('WhatsApp', claim.whatsapp ? emSafe(claim.whatsapp) : 'Not given')}
    ${detailRow('Note', claim.message ? escHtml(claim.message) : 'None')}
  </table>
  <p style="margin:18px 0 0;font-family:${EM_FONT};font-size:13px;line-height:1.6;color:#8e8572;">Reply to this email to write to them directly. Manage spots in /admin, Client Spots.</p>
</td></tr>`;
  return { subject, text, html: emailShell({ preheader: `${claim.name} is your ${ordinalWord(position)} client.`, body }) };
}

function positionUpdateEmail(claim, position, total, design) {
  const first = String(claim.name || '').split(/\s+/)[0] || 'there';
  const word = ordinalWord(position);
  const subject = `An update on your First Digitals spot`;
  const text = [
    `Hi ${claim.name},`,
    '',
    `A quick update on your spot with First Digitals. You are now our ${word} client.`,
    'You are still special to us, and someone will attend to you soon.',
    '',
    'First Digitals'
  ].join('\n');
  const hero = isEnvelopeDesign(design)
    ? goldEnvelope({ variant: design,
        name: claim.name, position, total,
        kicker: `Spot update \u00b7 No. ${pad2(position)} of ${pad2(total || 5)}`,
        title: `Hi ${emSafe(first)},<br />a quick update on your spot`,
        lines: `You are now our ${escHtml(word)} client.<br />You are still special to us.`
      })
    : goldFolder({ name: claim.name, position, total, note: 'Your spot is confirmed.' }) + `
<tr><td style="padding:30px 4px 0;">
  <h1 class="em-h1" style="margin:0 0 10px;font-family:${EM_FONT};font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">Hi ${emSafe(first)}, a quick update on your spot</h1>
  <p style="margin:0 0 4px;font-family:${EM_FONT};font-size:17px;line-height:1.55;font-weight:600;color:${EM_GOLD};">You are now our ${escHtml(word)} client.</p>
  <p style="margin:0;font-family:${EM_FONT};font-size:16px;line-height:1.55;color:#d9d1c1;">You are still special to us.</p>
</td></tr>`;
  const body = hero + `
<tr><td style="padding:${isEnvelopeDesign(design) ? '10px' : '22px'} 4px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td bgcolor="#d29a22" style="background-color:#d29a22;background-image:linear-gradient(135deg,#f7dc8a 0%,#e2ad3a 45%,#b97f10 100%);border:1px solid #f0d389;border-radius:14px;padding:17px 20px;font-family:${EM_FONT};font-size:16px;line-height:1.5;font-weight:700;color:#2b1c03;text-align:center;">Someone will attend to you soon.</td>
  </tr></table>
</td></tr>`;
  return { subject, text, html: emailShell({ preheader: `You are now our ${word} client.`, body }) };
}

function testEmail() {
  const body = `
<tr><td style="padding:0 4px;">
  <h1 class="em-h1" style="margin:0 0 10px;font-family:${EM_FONT};font-size:24px;font-weight:800;color:#ffffff;">It works</h1>
  <p style="margin:0;font-family:${EM_FONT};font-size:15px;line-height:1.6;color:#d9d1c1;">This is a test email from your website. Gmail sending is working, and your clients will get their golden confirmation.</p>
</td></tr>`;
  return {
    subject: 'First Digitals: test email',
    text: 'This is a test email from your website. Gmail sending is working.',
    html: emailShell({ preheader: 'Gmail sending is working.', body })
  };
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
    if (app.locals.fdCoachAdd) app.locals.fdCoachAdd(s, req, 'claim', claim.name); // Task 65
    const position = positionOf(s, claim.id);
    claim.firstNumber = position;
    claim.notifiedNumber = position;
    // golden client space with the 30 day roadmap, created on the spot
    let space = null;
    try { space = app.locals.portal ? app.locals.portal.spaceForClaim(s, claim, { withPassword: true }) : null; } catch (e) { space = null; }
    outcome = { claim, position, space, summary: spotSummary(s), owner: ownerInbox(s), creds: mailCreds(s), design: emailDesignOf(s) };
  });

  if (outcome.error === 'already') {
    return res.status(409).json({ error: `This email already holds a spot. You are our ${ordinalWord(outcome.position)} client.`, position: outcome.position, name: outcome.name });
  }
  if (outcome.error === 'closed') return res.status(409).json({ error: 'Spot claiming is closed right now.' });
  if (outcome.error === 'full') return res.status(409).json({ error: 'All spots have been claimed.' });

  const { claim, position, summary, owner, creds, design, space } = outcome;
  // log them in on this browser only when the space was made for this claim just now
  if (space && space.created && app.locals.portal) app.locals.portal.setSession(res, space.client);
  let clientMail = 'skipped';
  let accountMail = 'skipped';
  let mailError = '';
  if (creds) {
    const m = claimConfirmationEmail(claim, position, summary.total, design);
    const jobs = [smtpSend({ creds, to: claim.email, replyTo: owner || creds.user, ...m })];
    if (owner) {
      const o = ownerSpotEmail(claim, position, summary, design);
      jobs.push(smtpSend({ creds, to: owner, replyTo: claim.email, ...o }));
    }
    const results = await Promise.allSettled(jobs);
    clientMail = results[0].status === 'fulfilled' ? 'sent' : 'failed';
    if (results[0].status === 'rejected') mailError = String(results[0].reason && results[0].reason.message || 'failed').slice(0, 200);
    // 2nd email, after the confirmation so it lands under it: account details + the password
    if (space && space.created && space.password && app.locals.portal && app.locals.portal.accountEmail) {
      const r = await app.locals.portal.accountEmail(creds, owner, req, space.client, space.password).catch((e) => ({ ok: false, error: e.message }));
      accountMail = r && r.ok ? 'sent' : 'failed';
      if (!(r && r.ok) && !mailError) mailError = String(r && r.error || 'failed').slice(0, 200);
    }
    await mutateStore((s) => {
      const c = (s.spotClaims || []).find((x) => x.id === claim.id);
      if (c) c.mail = { confirmation: clientMail, account: accountMail, error: mailError, at: new Date().toISOString() };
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
    emailSent: clientMail === 'sent',
    accountEmailSent: accountMail === 'sent',
    space: !!(space && space.created)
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
    emailDesign: emailDesignOf(s),
    mail: {
      ready: !!c,
      source: c ? c.source : 'none',
      user: c ? maskEmail(c.user) : '',
      savedUser: String(mc.user || ''),
      hasSavedPassword: !!mc.passEnc,
      savedPasswordUnreadable: !!mc.passEnc && !decryptSecret(mc.passEnc),
      sync: (() => { const m = s.mailSync || {}; return { on: process.env.MAIL_SYNC !== '0', lastAt: m.lastAt || null, ok: !!m.lastOk, error: m.lastError || '', imported: m.imported || 0 }; })()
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
    try { if (app.locals.portal) app.locals.portal.spaceForClaim(s, c); } catch (e) { /* the portal tab will retry */ }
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
  const m = claimConfirmationEmail(c, pos, spotsTotalOf(s), emailDesignOf(s));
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
      await smtpSend({ creds, to: c.email, replyTo: owner, ...positionUpdateEmail(c, pos, spotsTotalOf(s), emailDesignOf(s)) });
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
  await smtpSend({ creds, to, ...testEmail() });
  res.json({ ok: true, to });
}));

// ---- auth API: see fd-security.js (/api/login, /api/login/code, /api/logout, /api/me, /api/security) ----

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

// ---- installable apps: version for the Update button, Web Push keys ----
const push = require('./push.js')({ readStore, mutateStore, secret: `${SESSION_SECRET}::web-push`, subject: (s) => (process.env.VAPID_SUBJECT || '').trim() || `mailto:${(s && ownerInbox(s)) || 'femilawalseyi@gmail.com'}` });
let appVer = { at: 0, v: '' };
function appVersion() {
  // every deploy has its own id on Vercel or Render; locally the files themselves decide
  const env = process.env.APP_VERSION || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT;
  if (env) return crypto.createHash('sha1').update(String(env)).digest('hex').slice(0, 12);
  if (appVer.v && Date.now() - appVer.at < 8000) return appVer.v;
  const h = crypto.createHash('sha1');
  (function walk(dir, rel) {
    let names = []; try { names = fs.readdirSync(dir).sort(); } catch (_) { return; }
    for (const n of names) {
      if (rel === '' && n === 'uploads') continue;
      const f = path.join(dir, n); let st; try { st = fs.statSync(f); } catch (_) { continue; }
      if (st.isDirectory()) walk(f, rel + n + '/'); else h.update(`${rel}${n}:${st.size}:${Math.floor(st.mtimeMs)}\n`);
    }
  })(PUBLIC, '');
  (function walkP(dir, rel) { let names = []; try { names = fs.readdirSync(dir).sort(); } catch (_) { return; } for (const n of names) { const f = path.join(dir, n); let st; try { st = fs.statSync(f); } catch (_) { continue; } if (st.isDirectory()) walkP(f, rel + n + '/'); else h.update(`private/${rel}${n}:${st.size}:${Math.floor(st.mtimeMs)}\n`); } })(path.join(__dirname, 'private'), '');
  appVer = { at: Date.now(), v: h.digest('hex').slice(0, 12) };
  return appVer.v;
}
app.get('/api/app/version', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  let key = null; try { key = (await push.keys()).publicKey; } catch (_) {}
  res.json({ version: appVersion(), push: key });
}));

// ---- client space (/my-project): roadmap, messages, voice notes, reviews ----
const portalHooks = {}; let portalApi = null;
// Task 50: the daily growth cron also closes the business study's month when a new month has started (no extra cron job)
app.use('/api/cron/growth', (req, res, next) => {
  (async () => { const I = require('./insight.js'); const s = await readStore(); const ni = I.normalizeInsight(s.insight); const d = new Date(); if (ni.cursor < Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)) await mutateStore((x) => { I.run(x); }); })().catch((e) => console.error('insight close failed', e && e.message)).finally(() => next());
});
require('./portal.js')(app, {
  push, spotSummary, hooks: portalHooks, expose: (x) => { portalApi = x; },
  readStore, readStoreFresh, mutateStore, requireAuth, wrap, newId, isEmail, escHtml, emSafe, emailShell, smtpSend, mailCreds, ownerInbox,
  SESSION_SECRET, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, IS_VERCEL, UPLOADS, PUBLIC, multer, EM_FONT, EM_GOLD
});

// ---- FD Team: the workers app (/team) and the Team tab in admin ----
require('./team.js')(app, { api: () => portalApi, hooks: portalHooks, push, readStore, readStoreFresh, mutateStore, requireAuth, wrap, newId, isEmail, escHtml, smtpSend, mailCreds, ownerInbox, SESSION_SECRET, IS_VERCEL, HAS_CLOUDINARY, PUBLIC });

// ---- Workspaces (Task 45): project homes the admin shares with chosen workers ----
// Task 50: the monthly business study (competitive edge, what clients want, features, the team) and the hidden SEO desk
require('./insight.js')(app, { readStore, mutateStore, wrap, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), spots: (s) => ({ total: spotsTotalOf(s), claimed: (s.spotClaims || []).length }) });
require('./seo.js')(app, { readStore, mutateStore, wrap, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session) });
require('./chat-calls.js')(app, { readStore, mutateStore, wrap, newId, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), portal: () => portalApi, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, UPLOADS }); // Task 56: WhatsApp-style calls
require('./web-tools.js')(app, { readStore, mutateStore, wrap, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), PUBLIC }); // Task 53: Browser + free resources
require('./fd-leads.js')(app, { readStore, mutateStore, wrap, newId, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), push, SESSION_SECRET, PUBLIC }); // Task 59: First Digitals Leads System
require('./fd-arena.js')(app, { readStore, mutateStore, wrap, push, SESSION_SECRET }); // Task 68: the multi-agent Arena
require('./coach-stats.js')(app, { readStore, mutateStore, wrap, newId, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session) }); // Task 65: coach link analytics
require('./fd-skills.js')(app, { wrap, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), cloudName: CLOUDINARY_CLOUD_NAME, cloudKey: CLOUDINARY_API_KEY, cloudSecret: CLOUDINARY_API_SECRET }); // Task 64: design skills the admin drops in
require('./workspaces.js')(app, { readStore, mutateStore, wrap, isAdmin: (req) => !!verifyToken(parseCookies(req).fd_session), push: (o) => app.locals.fdPushWorkers && app.locals.fdPushWorkers([o.workerId], { title: o.title, body: o.body, url: o.url, tag: 'ws' }), IS_VERCEL, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, UPLOADS, multer });

// ---- Assistant learning (Task 25): separate storage, allow-listed reading, safety test before use ----
require('./assistant-learn.js')(app, { requireAuth, wrap, SESSION_SECRET, IS_VERCEL });
require('./team-learn.js')(app, { requireAuth, wrap, SESSION_SECRET, IS_VERCEL });

// ---- static & pages ----
app.use('/uploads', express.static(UPLOADS));
app.use('/assets', express.static(path.join(PUBLIC, 'assets')));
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

app.__emailTemplates = { claimConfirmationEmail, ownerSpotEmail, positionUpdateEmail, testEmail, EMAIL_LOGO_CID, EMAIL_LOGO_B64, EMAIL_ASSETS };
module.exports = app;
