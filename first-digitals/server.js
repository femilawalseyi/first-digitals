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
  programs: [],
  clients: [],
  inquiries: []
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
    programs: Array.isArray(raw.programs) ? raw.programs : [],
    clients: Array.isArray(raw.clients) ? raw.clients : [],
    inquiries: Array.isArray(raw.inquiries) ? raw.inquiries : []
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
    const ok = /(image\/(png|jpe?g|webp|gif|svg\+xml))|(video\/(mp4|webm|ogg|mov|quicktime))/.test(file.mimetype);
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

app.post('/api/inquiries', wrap(async (req, res) => {
  const { name, email, service, message } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 120);
  const cleanEmail = String(email || '').trim().slice(0, 160);
  const cleanService = String(service || '').trim().slice(0, 100);
  const cleanMsg = String(message || '').trim().slice(0, 4000);
  if (!cleanName || !cleanEmail || !cleanMsg) {
    return res.status(400).json({ error: 'Please fill in your name, email, and project details.' });
  }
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
    return entry;
  });
  res.json({ ok: true, id: item.id });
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
function crud(name) {
  app.post(`/api/${name}`, requireAuth, wrap(async (req, res) => {
    const created = await mutateStore((s) => {
      const item = { id: newId(), order: s[name].length, ...req.body };
      s[name].push(item);
      return item;
    });
    res.json(created);
  }));

  app.put(`/api/${name}/:id`, requireAuth, wrap(async (req, res) => {
    const updated = await mutateStore((s) => {
      const i = s[name].findIndex(x => x.id === req.params.id);
      if (i < 0) return null;
      s[name][i] = { ...s[name][i], ...req.body, id: s[name][i].id };
      return s[name][i];
    });
    if (!updated) return res.status(404).json({ error: 'not found' });
    res.json(updated);
  }));

  app.delete(`/api/${name}/:id`, requireAuth, wrap(async (req, res) => {
    await mutateStore((s) => {
      s[name] = s[name].filter(x => x.id !== req.params.id);
    });
    res.json({ ok: true });
  }));
}
crud('projects');
crud('programs');
crud('clients');

app.get('/api/inquiries', requireAuth, wrap(async (req, res) => {
  const s = await readStore();
  res.json(Array.isArray(s.inquiries) ? s.inquiries : []);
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
      signature
    });
  }
  if (IS_VERCEL) {
    return res.status(400).json({
      error: 'Media storage not connected yet: add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Vercel Settings → Environment Variables.'
    });
  }
  res.json({ mode: 'local' });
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
