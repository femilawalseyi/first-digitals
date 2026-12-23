// ============================================================
// CLIENT SPACE ("/my-project")
// A private place for each client: roadmap tracker, approvals,
// messages with voice notes, and reviews. Not linked from the main page.
// ============================================================
'use strict';
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const GOLDEN_TEMPLATE = { videos: 8, designs: 20, weeks: 4, days: 30, videosPerWeek: 2, designsPerWeek: 5 };
const CLIENT_TTL_MS = 365 * 24 * 60 * 60 * 1000;   // stay logged in for a year on that device
const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;       // login links work for 7 days
const ITEM_STATUSES = ['planned', 'working', 'delivered', 'changes', 'approved'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function emptyPortal() { return { clients: [], projects: [], messages: [], reviews: [], avatars: [], requests: [] }; }
function normalizePortal(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  return {
    clients: Array.isArray(p.clients) ? p.clients : [],
    projects: Array.isArray(p.projects) ? p.projects : [],
    messages: Array.isArray(p.messages) ? p.messages : [],
    reviews: Array.isArray(p.reviews) ? p.reviews : [],
    avatars: Array.isArray(p.avatars) ? p.avatars.filter((a) => a && a.id && a.url) : [],
    requests: Array.isArray(p.requests) ? p.requests : []
  };
}

const insight = require('./portal-ai.js');

module.exports = function mountPortal(app, d) {
  const { readStore, mutateStore, requireAuth, wrap, newId, isEmail, escHtml, emSafe, emailShell, smtpSend, mailCreds, ownerInbox,
    SESSION_SECRET, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, IS_VERCEL, UPLOADS, multer, EM_FONT, EM_GOLD } = d;

  // ---------- helpers ----------
  const P = (s) => { s.portal = normalizePortal(s.portal); return s.portal; };
  const nowIso = () => new Date().toISOString();
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
  const hmac = (str) => crypto.createHmac('sha256', SESSION_SECRET + '::fd-client-v1').update(str).digest('hex');
  const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const codeHash = (code) => crypto.createHash('sha256').update('fd-code-v1::' + SESSION_SECRET + '::' + String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
  function makeCode() { let c = ''; const b = crypto.randomBytes(8); for (let i = 0; i < 8; i++) c += CODE_ALPHABET[b[i] % CODE_ALPHABET.length]; return c.slice(0, 4) + ' ' + c.slice(4); }
  function cookies(req) {
    const out = {}; const c = req.headers.cookie; if (!c) return out;
    c.split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
    return out;
  }
  function originOf(req) {
    const proto = String(req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return host ? `${proto}://${host}` : '';
  }
  function ipOf(req) { return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); }
  const hits = new Map();
  function limited(key, max, windowMs) {
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    list.push(now); hits.set(key, list);
    return list.length > max;
  }

  // ---------- sessions ----------
  function sessionToken(c) {
    const exp = Date.now() + CLIENT_TTL_MS;
    const body = `${c.id}.${c.loginVersion || 1}.${exp}`;
    return `${body}.${hmac('s.' + body)}`;
  }
  function setSession(res, c) {
    const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `fd_client=${sessionToken(c)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(CLIENT_TTL_MS / 1000)}${secure}`);
  }
  function readSession(req) {
    const t = cookies(req).fd_client; if (!t) return null;
    const parts = t.split('.'); if (parts.length !== 4) return null;
    const [id, ver, exp, sig] = parts;
    if (!safeEq(sig, hmac('s.' + `${id}.${ver}.${exp}`))) return null;
    if (!Number(exp) || Date.now() > Number(exp)) return null;
    return { id, ver: Number(ver) };
  }
  async function currentClient(req) {
    const sess = readSession(req); if (!sess) return { s: null, c: null };
    const s = await readStore();
    const c = P(s).clients.find((x) => x.id === sess.id && !x.disabled);
    if (!c || (c.loginVersion || 1) !== sess.ver) return { s, c: null };
    return { s, c };
  }
  function requireClient(handler) {
    return wrap(async (req, res) => {
      const { s, c } = await currentClient(req);
      if (!c) return res.status(401).json({ error: 'Please log in again.' });
      req.portalClient = c; req.portalStore = s;
      return handler(req, res);
    });
  }
  function linkToken(c) {
    const exp = Date.now() + LINK_TTL_MS;
    const body = `${c.id}.${c.linkNonce}.${exp}`;
    return `${body}.${hmac('l.' + body)}`;
  }
  function loginUrl(req, c) { return `${originOf(req)}/my-project/?t=${encodeURIComponent(linkToken(c))}`; }

  // ---------- project maths ----------
  function goldenItems() {
    const items = [];
    let v = 0, g = 0;
    for (let w = 1; w <= GOLDEN_TEMPLATE.weeks; w++) {
      for (let i = 0; i < GOLDEN_TEMPLATE.videosPerWeek; i++) { v++; items.push({ id: newId(), type: 'video', title: `Video ${v}`, week: w, status: 'planned' }); }
      for (let i = 0; i < GOLDEN_TEMPLATE.designsPerWeek; i++) { g++; items.push({ id: newId(), type: 'design', title: `Design ${g}`, week: w, status: 'planned' }); }
    }
    return items;
  }
  function parseCustomItems(list, weeks) {
    const out = [];
    (Array.isArray(list) ? list : []).slice(0, 200).forEach((it) => {
      const title = clean(it && it.title, 90); if (!title) return;
      const type = ['video', 'design', 'other'].includes(it.type) ? it.type : 'other';
      const week = Math.min(Math.max(parseInt(it.week, 10) || 1, 1), weeks);
      out.push({ id: newId(), type, title, week, status: 'planned' });
    });
    return out;
  }
  function dayOf(project) {
    if (!project.startDate) return 0;
    const start = new Date(project.startDate + 'T00:00:00Z').getTime();
    const d = Math.floor((Date.now() - start) / 86400000) + 1;
    return Math.max(0, Math.min(d, project.days || 30));
  }
  function projectStats(p) {
    const items = p.items || [];
    const count = (fn) => items.filter(fn).length;
    const done = (i) => i.status === 'approved' || i.status === 'delivered';
    const byType = (t) => ({ total: count((i) => i.type === t), done: count((i) => i.type === t && done(i)) });
    return {
      total: items.length,
      done: count(done),
      approved: count((i) => i.status === 'approved'),
      delivered: count((i) => i.status === 'delivered'),
      changes: count((i) => i.status === 'changes'),
      working: count((i) => i.status === 'working'),
      videos: byType('video'), designs: byType('design'), other: byType('other'),
      percent: items.length ? Math.round((count(done) / items.length) * 100) : 0,
      day: dayOf(p), days: p.days || 30
    };
  }
  function publicClient(c) {
    return { id: c.id, name: c.name, firstName: String(c.name || '').split(/\s+/)[0], email: c.email, avatar: c.avatar || '', golden: !!c.golden, rating: c.rating || 0 };
  }
  function publicProject(p) {
    return {
      id: p.id, title: p.title, kind: p.kind, startDate: p.startDate, days: p.days, weeks: p.weeks, status: p.status,
      items: (p.items || []).map((i) => ({ id: i.id, type: i.type, title: i.title, week: i.week, status: i.status, link: i.link || '', note: i.note || '', deliveredAt: i.deliveredAt || null, approvedAt: i.approvedAt || null, changeRequest: i.changeRequest || null })),
      weekNotes: p.weekNotes || {},
      stats: projectStats(p),
      allApproved: allApproved(p),
      confirmedAt: p.clientConfirmedAt || null,
      continueAnswer: p.continueAnswer ? p.continueAnswer.answer : null
    };
  }
  const DAY = 86400000;
  const firstDelivery = (i) => i.firstDeliveredAt || i.deliveredAt || null;
  const allApproved = (p) => (p.items || []).length > 0 && (p.items || []).every((i) => i.status === 'approved');
  function addDaysIso(date, n) { return new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  // Everything here is collected automatically from the work itself
  function projectReport(p, portal, forAdmin) {
    const items = p.items || [];
    const start = p.startDate ? Date.parse(p.startDate + 'T00:00:00Z') : null;
    const approved = items.filter((i) => i.status === 'approved');
    const times = approved.filter((i) => i.deliveredAt && i.approvedAt).map((i) => Date.parse(i.approvedAt) - Date.parse(i.deliveredAt)).filter((x) => x >= 0);
    const byType = {};
    ['video', 'design', 'other'].forEach((t) => {
      const l = items.filter((i) => i.type === t);
      byType[t] = { total: l.length, delivered: l.filter(firstDelivery).length, approved: l.filter((i) => i.status === 'approved').length };
    });
    const weeks = [];
    for (let w = 1; w <= (p.weeks || 0); w++) {
      const l = items.filter((i) => i.week === w);
      const delivered = l.filter(firstDelivery);
      const dueEnd = start ? start + Math.min(7 * w, p.days || 7 * w) * DAY - 1 : null;
      const lastAt = delivered.map(firstDelivery).sort().pop() || null;
      const row = {
        week: w, total: l.length, delivered: delivered.length, approved: l.filter((i) => i.status === 'approved').length,
        revisions: l.reduce((n, i) => n + (i.changeCount || 0), 0), lastDeliveredAt: lastAt,
        from: p.startDate ? addDaysIso(p.startDate, 7 * (w - 1)) : null, to: p.startDate ? addDaysIso(p.startDate, Math.min(7 * w, p.days || 7 * w) - 1) : null
      };
      if (forAdmin && dueEnd) row.onTime = delivered.filter((i) => Date.parse(firstDelivery(i)) <= dueEnd).length;
      weeks.push(row);
    }
    const since = p.createdAt || '';
    const until = p.closedAt || '9999';
    const msgs = portal.messages.filter((m) => m.clientId === p.clientId && m.at >= since && m.at <= until && m.from !== 'system');
    const revs = portal.reviews.filter((r) => r.projectId === p.id);
    return {
      total: items.length,
      delivered: items.filter(firstDelivery).length,
      approved: approved.length,
      firstTime: approved.filter((i) => !(i.changeCount > 0)).length,
      revisions: items.reduce((n, i) => n + (i.changeCount || 0), 0),
      itemsRevised: items.filter((i) => i.changeCount > 0).length,
      avgApprovalHours: times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length / 3600000) * 10) / 10 : null,
      byType, weeks,
      library: items.filter((i) => i.link).map((i) => ({ id: i.id, title: i.title, type: i.type, week: i.week, link: i.link, status: i.status, approvedAt: i.approvedAt || null })),
      conversation: { messages: msgs.length, fromClient: msgs.filter((m) => m.from === 'client').length, fromStudio: msgs.filter((m) => m.from === 'admin').length, voiceNotes: msgs.filter((m) => m.voiceUrl).length },
      reviews: { count: revs.length, average: revs.length ? Math.round((revs.reduce((n, r) => n + r.stars, 0) / revs.length) * 10) / 10 : null },
      startDate: p.startDate || null,
      plannedEnd: p.startDate ? addDaysIso(p.startDate, (p.days || 30) - 1) : null,
      firstDeliveryAt: items.map(firstDelivery).filter(Boolean).sort()[0] || null,
      lastDeliveryAt: items.map(firstDelivery).filter(Boolean).sort().pop() || null,
      confirmedAt: p.clientConfirmedAt || null,
      daysTaken: p.clientConfirmedAt && start ? Math.max(1, Math.ceil((Date.parse(p.clientConfirmedAt) - start) / DAY)) : null,
      generatedAt: nowIso()
    };
  }
  function clientProject(portal, clientId) {
    const list = portal.projects.filter((p) => p.clientId === clientId);
    return list.find((p) => p.status === 'active') || list[list.length - 1] || null;
  }
  function publicMessage(m) { return { id: m.id, from: m.from, kind: m.kind || '', text: m.text || '', voiceUrl: m.voiceUrl || '', voiceSec: m.voiceSec || 0, at: m.at, seenByAdmin: !!m.seenByAdmin, seenByClient: !!m.seenByClient }; }
  function pastProjects(portal, clientId, current) {
    return portal.projects.filter((p) => p.clientId === clientId && (!current || p.id !== current.id)).map((p) => ({
      id: p.id, title: p.title, kind: p.kind, startDate: p.startDate, days: p.days, status: p.status, confirmedAt: p.clientConfirmedAt || null,
      stats: projectStats(p), report: projectReport(p, portal, false)
    })).reverse();
  }

  // ---------- email ----------
  function simpleEmail({ preheader, kicker, title, lines, button, buttonUrl }) {
    const body = `
<tr><td style="padding:0 4px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td bgcolor="#15120b" style="background:#15120b;border:1px solid #4a3a14;border-radius:18px;padding:28px 26px;" class="em-pad">
      ${kicker ? `<p style="margin:0 0 10px;font-family:${EM_FONT};font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:700;color:${EM_GOLD};">${escHtml(kicker)}</p>` : ''}
      <h1 class="em-h1" style="margin:0 0 12px;font-family:${EM_FONT};font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">${title}</h1>
      ${(lines || []).map((l) => `<p style="margin:0 0 8px;font-family:${EM_FONT};font-size:15px;line-height:1.6;color:#d9d1c1;">${l}</p>`).join('')}
      ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;"><tr><td bgcolor="#d29a22" style="background-color:#d29a22;background-image:linear-gradient(135deg,#f7dc8a 0%,#e2ad3a 45%,#b97f10 100%);border-radius:12px;">
        <a href="${escHtml(buttonUrl)}" style="display:inline-block;padding:13px 22px;font-family:${EM_FONT};font-size:15px;font-weight:700;color:#2b1c03;text-decoration:none;">${escHtml(button)}</a>
      </td></tr></table>` : ''}
    </td>
  </tr></table>
</td></tr>`;
    return emailShell({ preheader, body });
  }
  async function mailClient(s, req, c, { subject, kicker, title, lines, button }) {
    const creds = mailCreds(s);
    if (!creds || !isEmail(c.email)) return { ok: false, error: 'Gmail is not set up in Client Spots yet.' };
    const url = loginUrl(req, c);
    const html = simpleEmail({ preheader: subject, kicker, title, lines, button: button || 'Open my project', buttonUrl: url });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', `${button || 'Open my project'}: ${url}`, '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to: c.email, replyTo: ownerInbox(s) || undefined, subject, text, html }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  async function mailTo(s, to, { subject, kicker, title, lines, button, buttonUrl }) {
    const creds = mailCreds(s);
    if (!creds || !isEmail(to)) return { ok: false, error: 'Gmail is not set up in Client Spots yet.' };
    const html = simpleEmail({ preheader: subject, kicker, title, lines, button, buttonUrl });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', button ? `${button}: ${buttonUrl}` : '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to, replyTo: ownerInbox(s) || undefined, subject, text, html }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  async function mailOwner(s, req, { subject, title, lines }) {
    const creds = mailCreds(s); const owner = ownerInbox(s);
    if (!creds || !owner) return;
    const url = `${originOf(req)}/admin`;
    const html = simpleEmail({ preheader: subject, kicker: 'Client space', title, lines, button: 'Open admin', buttonUrl: url });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', `Open admin: ${url}`].join('\n');
    try { await smtpSend({ creds, to: owner, subject, text, html }); } catch (_) {}
  }

  // ---------- uploads (voice notes, profile photos) ----------
  const portalUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, UPLOADS),
      filename: (req, file, cb) => {
        const ext = (path.extname(file.originalname || '').toLowerCase() || (/audio\/(webm|ogg)/.test(file.mimetype) ? '.webm' : /audio\/mp4/.test(file.mimetype) ? '.m4a' : /audio\/mpeg/.test(file.mimetype) ? '.mp3' : '')).replace(/[^.a-z0-9]/g, '');
        cb(null, 'p_' + newId() + ext);
      }
    }),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const ok = /^(audio\/(webm|ogg|mp4|mpeg|x-m4a|aac|wav)|image\/(png|jpe?g|webp))/.test(file.mimetype);
      cb(ok ? null : new Error('Only voice notes and photos can be uploaded here.'), ok);
    }
  });
  function signFor(folder) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`).digest('hex');
    return { mode: 'cloudinary', cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, timestamp, folder, signature };
  }
  function okMediaUrl(u) {
    const v = String(u || '').trim();
    if (!v) return '';
    if (/^\/uploads\/p_[a-z0-9-]+\.[a-z0-9]{2,5}$/i.test(v)) return v;
    if (HAS_CLOUDINARY && v.startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/`)) return v.slice(0, 400);
    return '';
  }
  // images the admin uploads as avatar choices (admin upload names, or Cloudinary)
  function okAdminImageUrl(u) {
    const v = String(u || '').trim();
    if (/^\/uploads\/[a-z0-9_-]+\.(png|jpe?g|webp|gif|svg)$/i.test(v)) return v;
    if (HAS_CLOUDINARY && v.startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/`)) return v.slice(0, 400);
    return '';
  }
  const publicAvatars = (portal) => portal.avatars.map((a) => ({ id: a.id, url: a.url }));

  // ============================================================
  // CLIENT ROUTES
  // ============================================================
  app.get('/api/portal/me', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { s, c } = await currentClient(req);
    if (!c) return res.json({ client: null });
    const p = clientProject(P(s), c.id);
    res.json({ client: publicClient(c), project: p ? { id: p.id, title: p.title, percent: projectStats(p).percent, status: p.status } : null });
  }));

  app.post('/api/portal/magic', wrap(async (req, res) => {
    if (limited('m:' + ipOf(req), 20, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
    const t = String((req.body || {}).token || '');
    const parts = t.split('.');
    if (parts.length !== 4) return res.status(400).json({ error: 'This login link is not valid. Ask for a new one below.' });
    const [id, nonce, exp, sig] = parts;
    if (!safeEq(sig, hmac('l.' + `${id}.${nonce}.${exp}`))) return res.status(400).json({ error: 'This login link is not valid. Ask for a new one below.' });
    if (Date.now() > Number(exp)) return res.status(400).json({ error: 'This login link has expired. Ask for a new one below.' });
    let client = null;
    await mutateStore((s) => {
      const c = P(s).clients.find((x) => x.id === id && !x.disabled);
      if (!c || !c.linkNonce || c.linkNonce !== nonce) return;
      c.lastSeenAt = nowIso();
      client = c;
    });
    if (!client) return res.status(400).json({ error: 'This login link is no longer active. Ask for a new one below.' });
    setSession(res, client);
    res.json({ ok: true, client: publicClient(client) });
  }));

  app.post('/api/portal/login', wrap(async (req, res) => {
    if (limited('c:' + ipOf(req), 10, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries. Please wait 15 minutes.' });
    const email = clean((req.body || {}).email, 160).toLowerCase();
    const code = String((req.body || {}).code || '');
    if (!isEmail(email) || code.replace(/[^A-Za-z0-9]/g, '').length < 6) return res.status(400).json({ error: 'Please enter your email and access code.' });
    let client = null;
    await mutateStore((s) => {
      const c = P(s).clients.find((x) => String(x.email || '').toLowerCase() === email && !x.disabled);
      if (!c || !c.codeHash || !safeEq(c.codeHash, codeHash(code))) return;
      c.lastSeenAt = nowIso();
      client = c;
    });
    if (!client) return res.status(401).json({ error: 'That email and code do not match.' });
    setSession(res, client);
    res.json({ ok: true, client: publicClient(client) });
  }));

  app.post('/api/portal/request-link', wrap(async (req, res) => {
    const email = clean((req.body || {}).email, 160).toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (limited('r:' + ipOf(req), 5, 15 * 60 * 1000) || limited('re:' + email, 3, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
    let found = null; let store = null;
    await mutateStore((s) => {
      const c = P(s).clients.find((x) => String(x.email || '').toLowerCase() === email && !x.disabled);
      if (!c) return;
      if (!c.linkNonce) c.linkNonce = crypto.randomBytes(9).toString('hex');
      found = { ...c }; store = s;
    });
    if (found) {
      await mailClient(store, req, found, {
        subject: 'Your First Digitals login link',
        kicker: 'Your project space',
        title: `Hi ${escHtml(found.name.split(/\s+/)[0])}, here is your login link`,
        lines: ['Tap the button to open your project space. The link works for 7 days.', 'After that you stay logged in on this device.'],
        button: 'Open my project'
      });
    }
    // Same answer either way, so nobody can check which emails are clients
    res.json({ ok: true });
  }));

  app.post('/api/portal/logout', (req, res) => {
    res.setHeader('Set-Cookie', 'fd_client=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/portal/dashboard', requireClient(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = req.portalClient; const portal = P(req.portalStore);
    const p = clientProject(portal, c.id);
    const messages = portal.messages.filter((m) => m.clientId === c.id).slice(-200).map(publicMessage);
    const reviews = portal.reviews.filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, stars: r.stars, text: r.text, week: r.week || 0, at: r.at }));
    res.json({ client: publicClient(c), project: p ? publicProject(p) : null, report: p ? projectReport(p, portal, false) : null, pastProjects: pastProjects(portal, c.id, p), messages, reviews, avatars: publicAvatars(portal), uploads: HAS_CLOUDINARY ? 'cloudinary' : (IS_VERCEL ? 'none' : 'local') });
  }));

  app.post('/api/portal/messages', requireClient(async (req, res) => {
    const c = req.portalClient;
    if (limited('pm:' + c.id, 30, 10 * 60 * 1000)) return res.status(429).json({ error: 'You are sending messages very fast. Please wait a moment.' });
    const text = cleanText((req.body || {}).text, 4000);
    const voiceUrl = okMediaUrl((req.body || {}).voiceUrl);
    const voiceSec = Math.min(Math.max(Math.round(Number((req.body || {}).voiceSec) || 0), 0), 600);
    if (!text && !voiceUrl) return res.status(400).json({ error: 'Write a message or record a voice note.' });
    let msg = null; let store = null;
    await mutateStore((s) => {
      msg = { id: newId(), clientId: c.id, from: 'client', text, voiceUrl, voiceSec, at: nowIso(), seenByAdmin: false, seenByClient: true };
      P(s).messages.push(msg); store = s;
    });
    const short = insight.analyzeMessage(msg);
    await mailOwner(store, req, {
      subject: `New ${voiceUrl ? 'voice note' : 'message'} from ${c.name}`,
      title: `${escHtml(c.name)} sent you a ${voiceUrl ? 'voice note' : 'message'}`,
      lines: (text ? [`<strong>In short:</strong> ${escHtml(short.rephrase)}${short.urgent ? ' <strong>Marked urgent.</strong>' : ''}`, `<span style="color:#a89f8e">Their words:</span><br />${escHtml(text.slice(0, 600)).replace(/\n/g, '<br />')}`] : []).concat(voiceUrl ? ['Open admin to listen to the voice note.'] : [])
    });
    res.json({ ok: true, message: publicMessage(msg) });
  }));

  app.post('/api/portal/messages/seen', requireClient(async (req, res) => {
    const c = req.portalClient;
    await mutateStore((s) => { P(s).messages.forEach((m) => { if (m.clientId === c.id && m.from === 'admin') m.seenByClient = true; }); });
    res.json({ ok: true });
  }));

  app.post('/api/portal/reviews', requireClient(async (req, res) => {
    const c = req.portalClient;
    if (limited('pr:' + c.id, 10, 60 * 60 * 1000)) return res.status(429).json({ error: 'Please wait a little before sending another review.' });
    const stars = Math.min(Math.max(parseInt((req.body || {}).stars, 10) || 0, 1), 5);
    const text = cleanText((req.body || {}).text, 3000);
    const week = Math.min(Math.max(parseInt((req.body || {}).week, 10) || 0, 0), 52);
    if (!(req.body || {}).stars) return res.status(400).json({ error: 'Please pick a star rating.' });
    let review = null; let store = null;
    await mutateStore((s) => {
      const p = clientProject(P(s), c.id);
      review = { id: newId(), clientId: c.id, projectId: p ? p.id : null, stars, text, week, at: nowIso() };
      P(s).reviews.push(review); store = s;
    });
    await mailOwner(store, req, {
      subject: `${c.name} left a ${stars} star review`,
      title: `${escHtml(c.name)} rated you ${'&#9733;'.repeat(stars)}`,
      lines: [week ? `For week ${week}.` : 'For the project overall.', text ? escHtml(text.slice(0, 800)).replace(/\n/g, '<br />') : 'No written review.']
    });
    res.json({ ok: true, review: { id: review.id, stars, text, week, at: review.at } });
  }));

  app.post('/api/portal/items/:id/approve', requireClient(async (req, res) => {
    const c = req.portalClient; let item = null; let store = null; let err = '';
    await mutateStore((s) => {
      const p = clientProject(P(s), c.id); if (!p) { err = 'No project found.'; return; }
      const it = (p.items || []).find((i) => i.id === req.params.id); if (!it) { err = 'Item not found.'; return; }
      if (it.status !== 'delivered' && it.status !== 'changes') { err = 'This item is not ready for approval yet.'; return; }
      it.status = 'approved'; it.approvedAt = nowIso(); it.changeRequest = null;
      item = { ...it }; store = s;
      req._project = publicProject(p);
    });
    if (err) return res.status(400).json({ error: err });
    await mailOwner(store, req, { subject: `${c.name} approved ${item.title}`, title: `${escHtml(c.name)} approved ${escHtml(item.title)}`, lines: ['Nice work. It is marked as approved in their roadmap.'] });
    res.json({ ok: true, project: req._project });
  }));

  app.post('/api/portal/items/:id/changes', requireClient(async (req, res) => {
    const c = req.portalClient; let item = null; let store = null; let err = '';
    const text = cleanText((req.body || {}).text, 3000);
    if (!text) return res.status(400).json({ error: 'Tell us what you would like changed.' });
    await mutateStore((s) => {
      const p = clientProject(P(s), c.id); if (!p) { err = 'No project found.'; return; }
      const it = (p.items || []).find((i) => i.id === req.params.id); if (!it) { err = 'Item not found.'; return; }
      if (it.status !== 'delivered' && it.status !== 'approved' && it.status !== 'changes') { err = 'You can ask for changes once this item is delivered.'; return; }
      it.status = 'changes'; it.changeRequest = { text, at: nowIso() }; it.approvedAt = null;
      it.changeCount = (it.changeCount || 0) + 1;
      item = { ...it }; store = s;
      req._project = publicProject(p);
    });
    if (err) return res.status(400).json({ error: err });
    await mailOwner(store, req, { subject: `${c.name} asked for changes on ${item.title}`, title: `Changes requested on ${escHtml(item.title)}`, lines: [escHtml(text.slice(0, 800)).replace(/\n/g, '<br />')] });
    res.json({ ok: true, project: req._project });
  }));

  app.post('/api/portal/upload-sign', requireClient(async (req, res) => {
    if (HAS_CLOUDINARY) return res.json(signFor('first-digitals/client-space'));
    if (IS_VERCEL) return res.status(400).json({ error: 'Uploads are not switched on yet.' });
    res.json({ mode: 'local' });
  }));
  app.post('/api/portal/upload', (req, res, next) => {
    // check the session before accepting any file
    const sess = readSession(req);
    if (!sess) return res.status(401).json({ error: 'Please log in again.' });
    if (limited('pu:' + sess.id, 40, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many uploads. Please wait a bit.' });
    next();
  }, (req, res, next) => portalUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Upload failed.' });
    next();
  }), requireClient(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    res.json({ url: '/uploads/' + req.file.filename });
  }));

  app.put('/api/portal/profile', requireClient(async (req, res) => {
    const c = req.portalClient;
    const b = req.body || {};
    let out = null;
    await mutateStore((s) => {
      const x = P(s).clients.find((k) => k.id === c.id); if (!x) return;
      if (b.avatarId) {
        // one of the avatars the admin provided
        const a = P(s).avatars.find((k) => k.id === String(b.avatarId));
        if (a) x.avatar = a.url;
      } else if (b.avatar !== undefined) x.avatar = b.avatar ? okMediaUrl(b.avatar) || x.avatar || '' : '';
      out = publicClient(x);
    });
    res.json({ ok: true, client: out });
  }));


  // ---------- the finish line: confirm, victory, keep working together ----------
  app.post('/api/portal/project/confirm', requireClient(async (req, res) => {
    const c = req.portalClient; let err = ''; let store = null; let out = null; let already = false;
    await mutateStore((s) => {
      const portal = P(s); const p = clientProject(portal, c.id);
      if (!p) { err = 'No project found.'; return; }
      if (!allApproved(p)) { err = 'Approve every delivery first, then confirm.'; return; }
      if (p.clientConfirmedAt) { already = true; } else {
        p.clientConfirmedAt = nowIso(); p.status = 'complete';
        portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'confirmed', text: `${String(c.name).split(/\s+/)[0]} confirmed they received everything. Project complete.`, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: false, seenByClient: true });
      }
      out = { project: publicProject(p), report: projectReport(p, portal, false) };
      store = s;
    });
    if (err) return res.status(400).json({ error: err });
    if (!already) {
      await mailOwner(store, req, {
        subject: `${c.name} confirmed the final submission`,
        title: `${escHtml(c.name)} confirmed the final submission`,
        lines: ['Every delivery is approved and they confirmed they have everything. They are now seeing the victory message and will be asked if they would like to keep working with you.']
      });
    }
    res.json({ ok: true, ...out });
  }));

  app.post('/api/portal/project/continue', requireClient(async (req, res) => {
    const c = req.portalClient;
    const answer = (req.body || {}).answer === 'yes' ? 'yes' : 'later';
    let err = ''; let store = null; let note = null; let firstYes = false;
    await mutateStore((s) => {
      const portal = P(s); const p = clientProject(portal, c.id);
      if (!p || !p.clientConfirmedAt) { err = 'Nothing to continue yet.'; return; }
      firstYes = answer === 'yes' && !(p.continueAnswer && p.continueAnswer.answer === 'yes');
      p.continueAnswer = { answer, at: nowIso() };
      if (firstYes) {
        note = { id: newId(), clientId: c.id, from: 'system', kind: 'continue', text: `${String(c.name).split(/\s+/)[0]} would like to keep working with you. Review their initial quote and reply here.`, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: false, seenByClient: true };
        portal.messages.push(note);
      }
      store = s;
    });
    if (err) return res.status(400).json({ error: err });
    if (firstYes) {
      await mailOwner(store, req, {
        subject: `${c.name} wants to keep working with you`,
        title: `${escHtml(c.name)} would like to keep working with you`,
        lines: ['They tapped Yes after finishing their project. Their chat is open and waiting for you.', 'Review their initial quote and reply to them in their thread.']
      });
    }
    res.json({ ok: true, answer, message: note ? publicMessage(note) : null });
  }));

  // ---------- project requests (template: deliverables plus timeline) ----------
  const inviteToken = (inqId) => { const exp = Date.now() + 30 * DAY; const body = `${inqId}.${exp}`; return `${body}.${hmac('i.' + body)}`; };
  function readInvite(t) {
    const parts = String(t || '').split('.'); if (parts.length !== 3) return null;
    const [id, exp, sig] = parts;
    if (!safeEq(sig, hmac('i.' + `${id}.${exp}`)) || Date.now() > Number(exp)) return null;
    return id;
  }
  function parseRequestItems(list) {
    const out = [];
    (Array.isArray(list) ? list : []).slice(0, 30).forEach((r) => {
      const title = clean(r && r.title, 90); if (!title) return;
      out.push({ type: ['video', 'design', 'other'].includes(r.type) ? r.type : 'other', title, qty: Math.min(Math.max(parseInt(r.qty, 10) || 1, 1), 50) });
    });
    return out;
  }

  app.get('/api/portal/request-info', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { s, c } = await currentClient(req);
    const store = s || await readStore();
    let prefill = null;
    const inqId = readInvite(req.query.i);
    if (inqId) { const q = (store.inquiries || []).find((x) => x.id === inqId); if (q) prefill = { name: q.name || '', email: q.email || '', service: q.service || '' }; }
    res.json({ client: c ? publicClient(c) : null, prefill, invalidInvite: !!req.query.i && !prefill });
  }));

  app.post('/api/portal/requests', wrap(async (req, res) => {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true }); // bots fill the hidden field
    if (limited('rq:' + ipOf(req), 6, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Please try again in a little while.' });
    const { c } = await currentClient(req);
    const inqId = readInvite(b.i);
    const name = c ? c.name : clean(b.name, 80);
    const email = c ? String(c.email).toLowerCase() : clean(b.email, 160).toLowerCase();
    if (!name) return res.status(400).json({ error: 'Please add your name.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Please add a valid email.' });
    const items = parseRequestItems(b.items);
    if (!items.length) return res.status(400).json({ error: 'Add at least one thing you need.' });
    const days = Math.min(Math.max(parseInt(b.days, 10) || 0, 1), 365);
    if (!parseInt(b.days, 10)) return res.status(400).json({ error: 'Pick how much time the project should take.' });
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || '')) ? b.startDate : '';
    let request = null; let store = null;
    await mutateStore((s) => {
      request = {
        id: newId(), source: c ? 'client' : inqId ? 'inquiry' : 'link', clientId: c ? c.id : null, inquiryId: inqId || null,
        name, email, whatsapp: c ? (c.whatsapp || '') : clean(b.whatsapp, 32), items, days, startDate, notes: cleanText(b.notes, 3000),
        status: 'new', createdAt: nowIso()
      };
      P(s).requests.push(request);
      if (P(s).requests.length > 500) P(s).requests = P(s).requests.slice(-500);
      store = s;
    });
    const list = items.map((i) => `${i.qty} × ${escHtml(i.title)}`).join('<br />');
    await mailOwner(store, req, {
      subject: `New project request from ${name}`,
      title: `${escHtml(name)} sent a project request`,
      lines: [list, `Time needed: ${days} days${startDate ? `, starting ${escHtml(startDate)}` : ''}.`, request.notes ? escHtml(request.notes.slice(0, 600)).replace(/\n/g, '<br />') : '', 'Open Client Projects in admin to accept it or adjust it.'].filter(Boolean)
    });
    await mailTo(store, email, {
      subject: 'We received your project request',
      kicker: 'Project request',
      title: `Thanks ${escHtml(name.split(/\s+/)[0])}, we have your request`,
      lines: [list, `Time needed: ${days} days.`, 'We will review it and get back to you.']
    });
    res.json({ ok: true });
  }));

  // ============================================================
  // ADMIN ROUTES
  // ============================================================
  // ---------- spot claims become golden client spaces automatically ----------
  function spaceForClaim(s, claim) {
    if (!claim || !claim.id || !isEmail(String(claim.email || ''))) return null;
    const portal = P(s);
    const email = String(claim.email).toLowerCase();
    let c = portal.clients.find((k) => k.claimId === claim.id) || portal.clients.find((k) => String(k.email).toLowerCase() === email);
    if (c) {
      // someone who already had a space: link it to the claim, never log anyone in from here
      if (!c.claimId) { c.claimId = claim.id; c.golden = true; c.rating = 5; }
      return { client: c, created: false };
    }
    c = {
      id: newId(), name: clean(claim.name, 80) || email.split('@')[0], email, whatsapp: clean(claim.whatsapp, 32), avatar: '',
      golden: true, rating: 5, claimId: claim.id, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso(), autoCreated: true
    };
    portal.clients.push(c);
    const start = String(claim.claimedAt || nowIso()).slice(0, 10);
    portal.projects.push({
      id: newId(), clientId: c.id, title: '30 day sprint', kind: 'golden', startDate: /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : nowIso().slice(0, 10),
      days: GOLDEN_TEMPLATE.days, weeks: GOLDEN_TEMPLATE.weeks, status: 'active', items: goldenItems(), weekNotes: {}, createdAt: nowIso()
    });
    return { client: c, created: true };
  }
  function missingClaimSpaces(s) {
    const portal = P(s);
    return (s.spotClaims || []).filter((k) => k && k.status !== 'released' && !portal.clients.some((c) => c.claimId === k.id || String(c.email).toLowerCase() === String(k.email || '').toLowerCase()));
  }
  function syncClaimSpaces(s) { let n = 0; missingClaimSpaces(s).forEach((k) => { const r = spaceForClaim(s, k); if (r && r.created) n++; }); return n; }
  app.locals.portal = { spaceForClaim, syncClaimSpaces, setSession };

  function adminPayload(s) {
    const portal = P(s);
    const claims = (s.spotClaims || []).filter((c) => c && c.status !== 'released');
    return {
      clients: portal.clients.map((c) => {
        const p = clientProject(portal, c.id);
        const msgs = portal.messages.filter((m) => m.clientId === c.id);
        return {
          ...publicClient(c), whatsapp: c.whatsapp || '', createdAt: c.createdAt, lastSeenAt: c.lastSeenAt || null, claimId: c.claimId || null,
          hasCode: !!c.codeHash, disabled: !!c.disabled,
          unread: msgs.filter((m) => m.from !== 'admin' && !m.seenByAdmin).length,
          lastMessageAt: msgs.length ? msgs[msgs.length - 1].at : null,
          project: p ? publicProject(p) : null,
          report: p ? projectReport(p, portal, true) : null,
          continueAnswer: p && p.continueAnswer ? p.continueAnswer : null,
          pastProjects: portal.projects.filter((x) => x.clientId === c.id && (!p || x.id !== p.id)).map((x) => ({ id: x.id, title: x.title, startDate: x.startDate, status: x.status, confirmedAt: x.clientConfirmedAt || null, stats: projectStats(x) })),
          insight: insight.digestThread(msgs.map(publicMessage), String(c.name || '').split(/\s+/)[0]),
          reviews: portal.reviews.filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, stars: r.stars, text: r.text, week: r.week || 0, at: r.at }))
        };
      }),
      claims: claims.map((c) => ({ id: c.id, name: c.name, email: c.email, whatsapp: c.whatsapp || '', hasSpace: portal.clients.some((k) => k.claimId === c.id || String(k.email).toLowerCase() === String(c.email).toLowerCase()) })),
      golden: GOLDEN_TEMPLATE,
      avatars: publicAvatars(portal),
      requests: portal.requests.slice().reverse().map((r) => ({ ...r, existingClientId: (portal.clients.find((c) => c.id === r.clientId || String(c.email).toLowerCase() === String(r.email).toLowerCase()) || {}).id || null })),
      inquiries: (s.inquiries || []).slice(0, 60).map((q) => ({ id: q.id, name: q.name, email: q.email, service: q.service || '', createdAt: q.createdAt, invitedAt: q.requestInvitedAt || null, requested: portal.requests.some((r) => r.inquiryId === q.id) })),
      requestLink: '/my-project/request',
      uploads: HAS_CLOUDINARY ? 'cloudinary' : (IS_VERCEL ? 'none' : 'local'),
      mailReady: !!mailCreds(s)
    };
  }

  app.get('/api/portal-admin', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let st = await readStore();
    // spots claimed before this existed (or added by hand) get their space here
    if (missingClaimSpaces(st).length) { await mutateStore((s) => { syncClaimSpaces(s); }); st = await readStore(); }
    res.json(adminPayload(st));
  }));

  // avatar choices for clients (provided by the admin)
  app.post('/api/portal-admin/avatars', requireAuth, wrap(async (req, res) => {
    const urls = [].concat((req.body || {}).urls || (req.body || {}).url || []).map(okAdminImageUrl).filter(Boolean);
    if (!urls.length) return res.status(400).json({ error: 'Upload a PNG, JPG, WEBP, GIF or SVG image.' });
    let out = null, err = '';
    await mutateStore((s) => {
      const portal = P(s);
      if (portal.avatars.length + urls.length > 60) { err = 'You can keep up to 60 avatars.'; return; }
      urls.forEach((url) => { if (!portal.avatars.some((a) => a.url === url)) portal.avatars.push({ id: newId(), url, createdAt: nowIso() }); });
      out = adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    res.json(out);
  }));
  app.put('/api/portal-admin/avatars/order', requireAuth, wrap(async (req, res) => {
    const ids = [].concat((req.body || {}).ids || []).map(String);
    let out = null;
    await mutateStore((s) => {
      const portal = P(s);
      portal.avatars.sort((a, b) => { const ia = ids.indexOf(a.id), ib = ids.indexOf(b.id); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
      out = adminPayload(s);
    });
    res.json(out);
  }));
  app.delete('/api/portal-admin/avatars/:id', requireAuth, wrap(async (req, res) => {
    let out = null;
    await mutateStore((s) => {
      const portal = P(s);
      portal.avatars = portal.avatars.filter((a) => a.id !== req.params.id);
      out = adminPayload(s);
    });
    res.json(out);
  }));

  app.post('/api/portal-admin/clients', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const name = clean(b.name, 80); const email = clean(b.email, 160).toLowerCase();
    if (!name) return res.status(400).json({ error: 'Add the client name.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Add a valid email.' });
    const golden = !!b.golden;
    const kind = b.template === 'custom' ? 'custom' : 'golden';
    const weeks = kind === 'golden' ? GOLDEN_TEMPLATE.weeks : Math.min(Math.max(parseInt(b.weeks, 10) || 4, 1), 52);
    const days = kind === 'golden' ? GOLDEN_TEMPLATE.days : Math.min(Math.max(parseInt(b.days, 10) || weeks * 7, 1), 365);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || '')) ? b.startDate : new Date().toISOString().slice(0, 10);
    const items = kind === 'golden' ? goldenItems() : parseCustomItems(b.items, weeks);
    if (kind === 'custom' && !items.length) return res.status(400).json({ error: 'Add at least one deliverable.' });
    let err = ''; let out = null; let created = null;
    await mutateStore((s) => {
      const portal = P(s);
      if (portal.clients.some((c) => String(c.email).toLowerCase() === email)) { err = 'A client space with this email already exists.'; return; }
      const c = {
        id: newId(), name, email, whatsapp: clean(b.whatsapp, 32), avatar: '', golden, rating: golden ? 5 : Math.min(Math.max(parseInt(b.rating, 10) || 0, 0), 5),
        claimId: clean(b.claimId, 20) || null, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso()
      };
      portal.clients.push(c);
      portal.projects.push({
        id: newId(), clientId: c.id, title: clean(b.title, 90) || (kind === 'golden' ? '30 day sprint' : 'Project'), kind, startDate, days, weeks,
        status: 'active', items, weekNotes: {}, createdAt: nowIso()
      });
      created = c;
      out = adminPayload(s);
    });
    if (err) return res.status(409).json({ error: err });
    res.json({ ...out, createdId: created.id });
  }));

  app.put('/api/portal-admin/clients/:id', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; let err = '';
    const out = await mutateStore((s) => {
      const portal = P(s);
      const c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return null; }
      if (b.name !== undefined) c.name = clean(b.name, 80) || c.name;
      if (b.email !== undefined) {
        const e = clean(b.email, 160).toLowerCase();
        if (!isEmail(e)) { err = 'Add a valid email.'; return null; }
        if (portal.clients.some((x) => x.id !== c.id && String(x.email).toLowerCase() === e)) { err = 'Another client already uses this email.'; return null; }
        c.email = e;
      }
      if (b.whatsapp !== undefined) c.whatsapp = clean(b.whatsapp, 32);
      if (b.golden !== undefined) { c.golden = !!b.golden; if (c.golden) c.rating = 5; }
      if (b.rating !== undefined && !c.golden) c.rating = Math.min(Math.max(parseInt(b.rating, 10) || 0, 0), 5);
      if (b.disabled !== undefined) c.disabled = !!b.disabled;
      const p = clientProject(portal, c.id);
      if (p) {
        if (b.title !== undefined) p.title = clean(b.title, 90) || p.title;
        if (b.startDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate))) p.startDate = b.startDate;
        if (b.days !== undefined) p.days = Math.min(Math.max(parseInt(b.days, 10) || p.days, 1), 365);
        if (b.weeks !== undefined) p.weeks = Math.min(Math.max(parseInt(b.weeks, 10) || p.weeks, 1), 52);
      }
      return adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    res.json(out);
  }));

  app.delete('/api/portal-admin/clients/:id', requireAuth, wrap(async (req, res) => {
    const out = await mutateStore((s) => {
      const portal = P(s); const id = req.params.id;
      portal.clients = portal.clients.filter((c) => c.id !== id);
      portal.projects = portal.projects.filter((p) => p.clientId !== id);
      portal.messages = portal.messages.filter((m) => m.clientId !== id);
      portal.reviews = portal.reviews.filter((r) => r.clientId !== id);
      return adminPayload(s);
    });
    res.json(out);
  }));

  // login helpers for admin: copyable link, access code, email the link, log the client out everywhere
  app.post('/api/portal-admin/clients/:id/access', requireAuth, wrap(async (req, res) => {
    const action = String((req.body || {}).action || '');
    let c = null; let code = ''; let store = null; let err = '';
    await mutateStore((s) => {
      const x = P(s).clients.find((k) => k.id === req.params.id); if (!x) { err = 'Client not found.'; return; }
      if (action === 'new-link') x.linkNonce = crypto.randomBytes(9).toString('hex');
      if (action === 'code') { code = makeCode(); x.codeHash = codeHash(code); }
      if (action === 'logout-all') { x.loginVersion = (x.loginVersion || 1) + 1; x.linkNonce = crypto.randomBytes(9).toString('hex'); x.codeHash = ''; }
      if (!x.linkNonce) x.linkNonce = crypto.randomBytes(9).toString('hex');
      c = { ...x }; store = s;
    });
    if (err) return res.status(404).json({ error: err });
    if (action === 'email-link') {
      const r = await mailClient(store, req, c, {
        subject: c.golden ? 'Your Golden Client space is ready' : 'Your First Digitals project space is ready',
        kicker: c.golden ? 'Golden Client' : 'Your project space',
        title: `Hi ${escHtml(c.name.split(/\s+/)[0])}, your project space is ready`,
        lines: ['Track every video and design, approve work, send voice notes and leave reviews, all in one place.', 'Tap the button to log in. You will stay logged in on this device.'],
        button: 'Open my project'
      });
      if (!r.ok) return res.status(400).json({ error: r.error || 'Email failed.' });
      return res.json({ ok: true, emailed: true });
    }
    res.json({ ok: true, link: loginUrl(req, c), code: code || undefined });
  }));

  app.put('/api/portal-admin/clients/:id/items', requireAuth, wrap(async (req, res) => {
    const list = Array.isArray((req.body || {}).items) ? req.body.items : null;
    if (!list) return res.status(400).json({ error: 'Nothing to save.' });
    const notify = !!(req.body || {}).notify;
    let err = ''; let newlyDelivered = []; let c = null; let store = null;
    const out = await mutateStore((s) => {
      const portal = P(s);
      c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return null; }
      const p = clientProject(portal, c.id); if (!p) { err = 'No project found.'; return null; }
      const weeks = p.weeks || 4;
      const old = new Map((p.items || []).map((i) => [i.id, i]));
      const next = [];
      list.slice(0, 300).forEach((raw) => {
        const title = clean(raw && raw.title, 90); if (!title) return;
        const prev = raw.id && old.get(raw.id);
        const status = ITEM_STATUSES.includes(raw.status) ? raw.status : 'planned';
        const it = prev ? { ...prev } : { id: newId() };
        it.title = title;
        it.type = ['video', 'design', 'other'].includes(raw.type) ? raw.type : (it.type || 'other');
        it.week = Math.min(Math.max(parseInt(raw.week, 10) || 1, 1), weeks);
        it.link = /^https?:\/\//i.test(String(raw.link || '').trim()) ? String(raw.link).trim().slice(0, 600) : '';
        it.note = cleanText(raw.note, 600);
        if (status === 'delivered' && it.status !== 'delivered') { it.deliveredAt = nowIso(); if (!it.firstDeliveredAt) it.firstDeliveredAt = it.deliveredAt; newlyDelivered.push(it.title); }
        if (status === 'approved' && !it.firstDeliveredAt) it.firstDeliveredAt = it.deliveredAt || nowIso();
        if (status === 'approved' && it.status !== 'approved') it.approvedAt = nowIso();
        if (status !== 'changes' && it.status === 'changes' && status !== 'approved') { /* keep the request text for history */ }
        it.status = status;
        next.push(it);
      });
      p.items = next;
      if (req.body.weekNotes && typeof req.body.weekNotes === 'object') {
        const wn = {};
        Object.keys(req.body.weekNotes).slice(0, 60).forEach((k) => { const n = parseInt(k, 10); if (n >= 1 && n <= weeks) wn[n] = cleanText(req.body.weekNotes[k], 300); });
        p.weekNotes = wn;
      }
      store = s;
      return adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    let emailed = false;
    if (notify && newlyDelivered.length && c) {
      const r = await mailClient(store, req, c, {
        subject: newlyDelivered.length === 1 ? `${newlyDelivered[0]} is ready for you` : `${newlyDelivered.length} new deliveries are ready for you`,
        kicker: 'New delivery',
        title: newlyDelivered.length === 1 ? `${escHtml(newlyDelivered[0])} is ready` : `${newlyDelivered.length} new deliveries are ready`,
        lines: [newlyDelivered.map(escHtml).join(', '), 'Open your roadmap to view, approve or ask for changes.'],
        button: 'View my roadmap'
      });
      emailed = r.ok;
    }
    res.json({ ...out, emailed });
  }));

  app.get('/api/portal-admin/clients/:id/messages', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore();
    const list = P(s).messages.filter((m) => m.clientId === req.params.id).map(publicMessage);
    const c = P(s).clients.find((x) => x.id === req.params.id);
    res.json({
      messages: list.map((m) => (m.from === 'client' ? { ...m, ai: insight.analyzeMessage(m) } : m)),
      insight: insight.digestThread(list, c ? String(c.name || '').split(/\s+/)[0] : '')
    });
  }));

  app.post('/api/portal-admin/clients/:id/messages/seen', requireAuth, wrap(async (req, res) => {
    await mutateStore((s) => { P(s).messages.forEach((m) => { if (m.clientId === req.params.id && m.from !== 'admin') m.seenByAdmin = true; }); });
    res.json({ ok: true });
  }));

  app.post('/api/portal-admin/clients/:id/messages', requireAuth, wrap(async (req, res) => {
    const text = cleanText((req.body || {}).text, 4000);
    const notify = (req.body || {}).notify !== false;
    if (!text) return res.status(400).json({ error: 'Write a message first.' });
    let msg = null; let c = null; let store = null;
    await mutateStore((s) => {
      c = P(s).clients.find((x) => x.id === req.params.id); if (!c) return;
      msg = { id: newId(), clientId: c.id, from: 'admin', text, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: true, seenByClient: false };
      P(s).messages.push(msg);
      P(s).messages.forEach((m) => { if (m.clientId === c.id && m.from !== 'admin') m.seenByAdmin = true; });
      c = { ...c }; store = s;
    });
    if (!msg) return res.status(404).json({ error: 'Client not found.' });
    let emailed = false;
    if (notify) {
      const r = await mailClient(store, req, c, {
        subject: 'New message from First Digitals',
        kicker: 'New message',
        title: `Hi ${escHtml(c.name.split(/\s+/)[0])}, you have a new message`,
        lines: [escHtml(text.slice(0, 600)).replace(/\n/g, '<br />')],
        button: 'Reply in my project space'
      });
      emailed = r.ok;
    }
    res.json({ ok: true, message: publicMessage(msg), emailed });
  }));


  // ---------- project requests (admin) ----------
  app.post('/api/portal-admin/requests/:id/accept', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const weeks = Math.min(Math.max(parseInt(b.weeks, 10) || 4, 1), 52);
    const days = Math.min(Math.max(parseInt(b.days, 10) || weeks * 7, 1), 365);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || '')) ? b.startDate : new Date().toISOString().slice(0, 10);
    const items = parseCustomItems(b.items, weeks);
    if (!items.length) return res.status(400).json({ error: 'Add at least one deliverable.' });
    let err = ''; let out = null; let client = null; let store = null; let isNew = false;
    await mutateStore((s) => {
      const portal = P(s);
      const r = portal.requests.find((x) => x.id === req.params.id); if (!r) { err = 'Request not found.'; return; }
      if (r.status === 'accepted') { err = 'This request was already accepted.'; return; }
      let c = portal.clients.find((x) => x.id === r.clientId) || portal.clients.find((x) => String(x.email).toLowerCase() === String(r.email).toLowerCase());
      if (!c) {
        isNew = true;
        c = { id: newId(), name: clean(b.name, 80) || r.name, email: r.email, whatsapp: r.whatsapp || '', avatar: '', golden: !!b.golden, rating: b.golden ? 5 : Math.min(Math.max(parseInt(b.rating, 10) || 0, 0), 5), claimId: null, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso() };
        portal.clients.push(c);
      }
      // the new project becomes the current one; earlier projects move to the past list
      portal.projects.forEach((p) => { if (p.clientId === c.id && p.status !== 'closed') { if (p.status === 'active' && !p.clientConfirmedAt) p.status = 'closed'; if (p.status === 'complete') p.status = 'closed'; p.closedAt = p.closedAt || nowIso(); } });
      portal.projects.push({ id: newId(), clientId: c.id, title: clean(b.title, 90) || 'Project', kind: 'custom', startDate, days, weeks, status: 'active', items, weekNotes: {}, createdAt: nowIso(), requestId: r.id });
      r.status = 'accepted'; r.decidedAt = nowIso(); r.clientId = c.id;
      client = { ...c }; store = s;
      out = adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    let emailed = false;
    if (b.emailLink) {
      const r = await mailClient(store, req, client, {
        subject: isNew ? 'Your First Digitals project space is ready' : 'Your new project is ready',
        kicker: 'Your project space',
        title: `Hi ${escHtml(client.name.split(/\s+/)[0])}, your ${isNew ? 'project space is' : 'new project is'} ready`,
        lines: ['Track every delivery, approve work, send voice notes and leave reviews, all in one place.', 'Tap the button to open it. You will stay logged in on this device.'],
        button: 'Open my project'
      });
      emailed = r.ok;
    }
    res.json({ ...out, createdId: client.id, emailed });
  }));
  app.post('/api/portal-admin/requests/:id/decline', requireAuth, wrap(async (req, res) => {
    const out = await mutateStore((s) => { const r = P(s).requests.find((x) => x.id === req.params.id); if (r && r.status === 'new') { r.status = 'declined'; r.decidedAt = nowIso(); } return adminPayload(s); });
    res.json(out);
  }));
  app.delete('/api/portal-admin/requests/:id', requireAuth, wrap(async (req, res) => {
    const out = await mutateStore((s) => { P(s).requests = P(s).requests.filter((x) => x.id !== req.params.id); return adminPayload(s); });
    res.json(out);
  }));
  // send the request form to someone who left their contacts in the website contact form
  app.post('/api/portal-admin/request-invite', requireAuth, wrap(async (req, res) => {
    const id = String((req.body || {}).inquiryId || '');
    const send = (req.body || {}).send !== false;
    let q = null; let store = null;
    await mutateStore((s) => {
      const x = (s.inquiries || []).find((k) => k.id === id); if (!x) return;
      if (send) x.requestInvitedAt = nowIso();
      q = { ...x }; store = s;
    });
    if (!q) return res.status(404).json({ error: 'Inquiry not found.' });
    const link = `${originOf(req)}/my-project/request?i=${encodeURIComponent(inviteToken(q.id))}`;
    if (!send) return res.json({ ok: true, link });
    const r = await mailTo(store, q.email, {
      subject: 'Tell us what you need',
      kicker: 'First Digitals',
      title: `Hi ${escHtml(String(q.name || '').split(/\s+/)[0] || 'there')}, thanks for reaching out`,
      lines: ['To plan your project properly, tell us what you need and how much time you have. It only takes a minute.'],
      button: 'Start my request', buttonUrl: link
    });
    if (!r.ok) return res.status(400).json({ error: r.error || 'Email failed.', link });
    res.json({ ok: true, emailed: true, link, ...adminPayload(store) });
  }));

  app.delete('/api/portal-admin/reviews/:id', requireAuth, wrap(async (req, res) => {
    const out = await mutateStore((s) => { P(s).reviews = P(s).reviews.filter((r) => r.id !== req.params.id); return adminPayload(s); });
    res.json(out);
  }));

  // ---------- the page itself ----------
  app.get(['/my-project/request', '/my-project/request/'], (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(d.PUBLIC, 'my-project', 'request.html'));
  });
  app.get(['/my-project', '/my-project/'], (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(d.PUBLIC, 'my-project', 'index.html'));
  });
};

module.exports.normalizePortal = normalizePortal;
module.exports.emptyPortal = emptyPortal;
