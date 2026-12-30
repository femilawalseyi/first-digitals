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
const CLIENT_TTL_MS = 400 * 24 * 60 * 60 * 1000;   // Task 60: stays logged in until they log out (renewed while used; 400 days is a browser's longest)
const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;       // login links work for 7 days
const ITEM_STATUSES = ['planned', 'working', 'delivered', 'changes', 'approved'];
const ITEM_TYPES = ['video', 'design', 'data', 'other'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function emptyPortal() { return { clients: [], projects: [], messages: [], reviews: [], avatars: [], requests: [], calls: [], contracts: [], growth: {} }; }
// one email is one person: case, spaces and (for Gmail) dots and +tags do not make a new client
function emailKey(e) {
  let x = String(e || '').trim().toLowerCase();
  const at = x.lastIndexOf('@'); if (at < 1) return x;
  let local = x.slice(0, at), dom = x.slice(at + 1);
  if (dom === 'googlemail.com') dom = 'gmail.com';
  if (dom === 'gmail.com') local = local.split('+')[0].replace(/\./g, '');
  return local + '@' + dom;
}
// spaces made twice for the same email (for example a spot claim and a request form) become one space
function mergeDuplicateClients(p) {
  const groups = new Map();
  p.clients.forEach((c) => { if (!c || !c.email || c.disabled) return; const k = emailKey(c.email); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); });
  let merged = 0;
  groups.forEach((list) => {
    if (list.length < 2) return;
    const hasProject = (c) => p.projects.some((x) => x.clientId === c.id);
    const rank = (c) => (hasProject(c) ? 4 : 0) + (c.claimId ? 2 : 0) + (c.lead ? 0 : 1);
    const keep = list.slice().sort((a, b) => rank(b) - rank(a) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0];
    list.filter((c) => c !== keep).forEach((d) => {
      ['messages', 'projects', 'reviews', 'requests', 'calls', 'contracts'].forEach((k) => p[k].forEach((x) => { if (x && x.clientId === d.id) x.clientId = keep.id; }));
      if (p.growth[d.id]) { if (!p.growth[keep.id]) p.growth[keep.id] = p.growth[d.id]; delete p.growth[d.id]; }
      if (!keep.claimId && d.claimId) keep.claimId = d.claimId;
      if (d.golden) { keep.golden = true; keep.rating = 5; } else keep.rating = Math.max(keep.rating || 0, d.rating || 0);
      if (!keep.pwHash && d.pwHash) { keep.pwHash = d.pwHash; keep.pwSetAt = d.pwSetAt; keep.pwTemp = d.pwTemp; }
      if (!keep.codeHash && d.codeHash) keep.codeHash = d.codeHash;
      ['whatsapp', 'avatar'].forEach((k) => { if (!keep[k] && d[k]) keep[k] = d[k]; });
      if (Array.isArray(d.push)) keep.push = (Array.isArray(keep.push) ? keep.push : []).concat(d.push);
      if (d.lastSeenAt && (!keep.lastSeenAt || d.lastSeenAt > keep.lastSeenAt)) keep.lastSeenAt = d.lastSeenAt;
      if (d.createdAt && (!keep.createdAt || d.createdAt < keep.createdAt)) keep.createdAt = d.createdAt;
      (keep.mergedIds = keep.mergedIds || []).push(d.id);
      merged++;
    });
    // still a lead only if every copy was a lead and there is no roadmap yet
    if (p.projects.some((x) => x.clientId === keep.id) || list.some((c) => !c.lead)) delete keep.lead;
    p.clients = p.clients.filter((c) => !list.includes(c) || c === keep);
  });
  if (merged) p.messages.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  return merged;
}
function normalizePortal(raw) {
  const p0 = normalizePortalRaw(raw);
  mergeDuplicateClients(p0);
  return p0;
}
function normalizePortalRaw(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  return {
    clients: Array.isArray(p.clients) ? p.clients : [],
    projects: Array.isArray(p.projects) ? p.projects : [],
    messages: Array.isArray(p.messages) ? p.messages : [],
    reviews: Array.isArray(p.reviews) ? p.reviews : [],
    avatars: Array.isArray(p.avatars) ? p.avatars.filter((a) => a && a.id && a.url) : [],
    requests: Array.isArray(p.requests) ? p.requests : [],
    calls: Array.isArray(p.calls) ? p.calls : [],
    contracts: Array.isArray(p.contracts) ? p.contracts : [],
    adminSign: p.adminSign && typeof p.adminSign === 'object' ? p.adminSign : null,
    growth: p.growth && typeof p.growth === 'object' && !Array.isArray(p.growth) ? p.growth : {}
  };
}

const insight = require('./portal-ai.js');
const mailSync = require('./mail-sync.js');
// two-way Gmail: client replies and the owner's Gmail replies are copied into the chats
const MAIL_SYNC_ON = process.env.MAIL_SYNC !== '0';
const growth = require('./growth.js');
const growthAi = require('./growth-ai.js');

module.exports = function mountPortal(app, d) {
  const push = d.push || null;
  const { readStore, readStoreFresh, mutateStore, requireAuth, wrap, newId, isEmail, escHtml, emSafe, emailShell, smtpSend, mailCreds, ownerInbox,
    SESSION_SECRET, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, IS_VERCEL, UPLOADS, multer, EM_FONT, EM_GOLD } = d;

  // ---------- helpers ----------
  const P = (s) => { s.portal = normalizePortal(s.portal); return s.portal; };
  let contractsApi = null;
  const nowIso = () => new Date().toISOString();
  const clean = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').trim().slice(0, n);
  const hmac = (str) => crypto.createHmac('sha256', SESSION_SECRET + '::fd-client-v1').update(str).digest('hex');
  const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const codeHash = (code) => crypto.createHash('sha256').update('fd-code-v1::' + SESSION_SECRET + '::' + String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
  // passwords: scrypt with a per client salt
  function hashPw(pw) { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(String(pw), salt, 64).toString('hex')}`; }
  function checkPw(c, pw) {
    const parts = String((c && c.pwHash) || '').split('$'); if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    try { return safeEq(parts[2], crypto.scryptSync(String(pw || ''), parts[1], 64).toString('hex')); } catch (_) { return false; }
  }
  const FRESH_MS = 30 * 60 * 1000; // after an email link or access code login they can set a new password without the old one
  const isFresh = (c) => !!(c && c.linkLoginAt && Date.now() - new Date(c.linkLoginAt).getTime() < FRESH_MS);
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
    return { id, ver: Number(ver), issued: Number(exp) - CLIENT_TTL_MS };
  }
  async function currentClient(req) {
    const sess = readSession(req); if (!sess) return { s: null, c: null };
    let s = await readStore();
    let c = P(s).clients.find((x) => x.id === sess.id && !x.disabled);
    // a brand new account (claimed a spot / registered seconds ago) can be missing from a stale copy
    // of the store on another server: re read it fresh a few times before saying "log in again"
    if (!c && readStoreFresh && sess.issued && Date.now() - sess.issued < 10 * 60 * 1000) {
      for (let i = 0; i < 4 && !c; i++) {
        await new Promise((r) => setTimeout(r, i ? 900 : 300));
        s = await readStoreFresh();
        c = P(s).clients.find((x) => x.id === sess.id && !x.disabled);
      }
    }
    // a space that was merged into another one (same email): the old login keeps working
    if (!c) { c = P(s).clients.find((x) => !x.disabled && Array.isArray(x.mergedIds) && x.mergedIds.includes(sess.id)); if (c) return { s, c }; }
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
      const type = ITEM_TYPES.includes(it.type) ? it.type : 'other';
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
      videos: byType('video'), designs: byType('design'), data: byType('data'), other: byType('other'),
      percent: items.length ? Math.round((count(done) / items.length) * 100) : 0,
      day: dayOf(p), days: p.days || 30
    };
  }
  // appearance choices (chat colour and pattern, chart colour and style, text size...). Only known values are kept.
  const LOOK_OPTS = { chat: ['brand', 'ocean', 'violet', 'emerald', 'rose', 'sunset', 'teal', 'graphite', 'pink', 'gold'], pattern: ['none', 'dots', 'grid', 'diagonal', 'waves', 'bubbles', 'confetti', 'doodle', 'hearts'], shape: ['round', 'soft', 'square'], chart: ['brand', 'ocean', 'violet', 'emerald', 'rose', 'sunset', 'teal', 'graphite', 'pink', 'gold'], cstyle: ['smooth', 'solid', 'striped', 'glow'], text: ['sm', 'md', 'lg', 'xl'] };
  const cleanLook = (v) => { const o = {}; const x = v && typeof v === 'object' ? v : {}; Object.keys(LOOK_OPTS).forEach((k) => { if (LOOK_OPTS[k].includes(x[k])) o[k] = x[k]; }); ['calm', 'enter'].forEach((k) => { if (typeof x[k] === 'boolean') o[k] = x[k]; }); return o; };
  function publicClient(c) {
    return { id: c.id, name: c.name, firstName: String(c.name || '').split(/\s+/)[0], email: c.email, avatar: c.avatar || '', golden: !!c.golden, rating: c.rating || 0, hasPassword: !!c.pwHash, pwTemp: !!(c.pwHash && c.pwTemp), pwResetOk: !!c.pwHash && isFresh(c), lead: !!c.lead, look: c.look || null };
  }
  function publicProject(p) {
    return {
      id: p.id, title: p.title, kind: p.kind, startDate: p.startDate, days: p.days, weeks: p.weeks, status: p.status, createdAt: p.createdAt || null,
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
    ITEM_TYPES.forEach((t) => {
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
    const msgs = projectMessages(p, portal).filter((m) => m.from !== 'system');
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
      calls: (() => { const l = (portal.calls || []).filter((k) => k.projectId === p.id && k.startedAt); return { count: l.length, minutes: Math.round(l.reduce((n, k) => n + (k.durationSec || 0), 0) / 60) }; })(),
      conversation: { messages: msgs.length, fromClient: msgs.filter((m) => m.from === 'client').length, fromStudio: msgs.filter((m) => m.from === 'admin').length, voiceNotes: msgs.filter((m) => m.voiceUrl).length },
      chat: insight.projectChat(msgs.map(publicMessage), items, !!forAdmin),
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
  function projectMessages(p, portal) {
    const since = p.createdAt || ''; const until = p.closedAt || '9999';
    return portal.messages.filter((m) => m.clientId === p.clientId && (m.ref && m.ref.projectId ? m.ref.projectId === p.id : (m.at >= since && m.at <= until)));
  }
  // what a message is about: the whole project or one piece of work in it
  function makeRef(portal, clientId, raw) {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw.projectId ? portal.projects.find((x) => x.id === raw.projectId && x.clientId === clientId) : (raw.itemId ? projectOfItem(portal, clientId, raw.itemId) : clientProject(portal, clientId));
    if (!p) return null;
    const ref = { projectId: p.id, projectTitle: p.title || 'Project' };
    if (raw.itemId) {
      const it = (p.items || []).find((i) => i.id === raw.itemId); if (!it) return null;
      ref.itemId = it.id; ref.itemTitle = it.title; ref.itemType = it.type; ref.week = it.week;
    } else if (!raw.project) return null;
    return ref;
  }
  const refLabel = (r) => (r ? (r.itemTitle ? `${r.itemTitle} (${r.projectTitle})` : r.projectTitle) : '');
  // a client can have several projects running at once; the newest unfinished one is shown first
  function clientProject(portal, clientId, projectId) {
    const list = portal.projects.filter((p) => p.clientId === clientId);
    if (projectId) { const x = list.find((p) => p.id === String(projectId)); if (x) return x; }
    const act = list.filter((p) => p.status === 'active');
    return act[act.length - 1] || list.filter((p) => p.status !== 'closed').pop() || list[list.length - 1] || null;
  }
  // every project still on the roadmap (running, or finished but not yet moved to Earlier projects)
  function liveProjects(portal, clientId) {
    const list = portal.projects.filter((p) => p.clientId === clientId);
    const live = list.filter((p) => p.status !== 'closed');
    return live.length ? live : list.slice(-1);
  }
  function projectOfItem(portal, clientId, itemId) {
    return portal.projects.find((p) => p.clientId === clientId && p.status !== 'closed' && (p.items || []).some((i) => i.id === itemId))
      || portal.projects.find((p) => p.clientId === clientId && (p.items || []).some((i) => i.id === itemId)) || null;
  }
  function projectChip(p) {
    const st = projectStats(p);
    return { id: p.id, title: p.title || 'Project', status: p.status, startDate: p.startDate, days: p.days, percent: st.percent, total: st.total,
      ready: (p.items || []).filter((i) => i.status === 'delivered').length, confirmedAt: p.clientConfirmedAt || null, itemIds: (p.items || []).map((i) => i.id), createdAt: p.createdAt || null };
  }
  // earlier projects never close by themselves now; only finished and confirmed ones move to Earlier projects
  function closeFinished(portal, clientId) {
    portal.projects.forEach((p) => { if (p.clientId === clientId && p.status === 'complete') { p.status = 'closed'; p.closedAt = p.closedAt || nowIso(); } });
  }
  function publicMessage(m) { return { id: m.id, from: m.from, kind: m.kind || '', chatCall: m.chatCallId ? { id: m.chatCallId, link: m.link || '' } : null, text: m.text || '', voiceUrl: m.voiceUrl || '', voiceSec: m.voiceSec || 0, at: m.at, seenByAdmin: !!m.seenByAdmin, seenByClient: !!m.seenByClient, ref: m.ref || null, link: m.link || '', callId: m.callId || '', file: m.file || null, via: m.via || '', emailFiles: m.emailFiles || 0 }; }
  function pastProjects(portal, clientId, current) {
    const live = new Set(liveProjects(portal, clientId).map((p) => p.id));
    return portal.projects.filter((p) => p.clientId === clientId && (!current || p.id !== current.id) && !live.has(p.id)).map((p) => ({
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
  async function mailClient(s, req, c, { subject, kicker, title, lines, button, thread }) {
    const creds = mailCreds(s);
    if (!creds || !isEmail(c.email)) return { ok: false, error: 'Gmail is not set up in Client Spots yet.' };
    const url = loginUrl(req, c);
    const html = simpleEmail({ preheader: subject, kicker, title, lines, button: button || 'Open my project', buttonUrl: url });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', `${button || 'Open my project'}: ${url}`, '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to: c.email, replyTo: MAIL_SYNC_ON ? undefined : (ownerInbox(s) || undefined), subject, text, html, thread }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  // chat emails: one fixed subject per client and one thread id, so each side gets ONE Gmail conversation
  const chatThread = (c, side) => `fd-chat-${side}-${c.id}`;
  function earlierUnread(s, c, from, exceptId) {
    const l = P(s).messages.filter((m) => m.clientId === c.id && m.from === from && m.id !== exceptId && (from === 'client' ? !m.seenByAdmin : !m.seenByClient));
    if (!l.length) return [];
    const show = l.slice(-4);
    return [`<span style="color:#a89f8e">Earlier, still unread${l.length > show.length ? ` (last ${show.length} of ${l.length})` : ''}:</span><br />` +
      show.map((m) => `${escHtml(new Date(m.at).toLocaleString('en-GB', { timeZone: process.env.MAIL_TIMEZONE || 'Africa/Lagos', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))} · ${m.file && !m.text ? 'Sent a ' + fileWord(m.file) + ': ' + escHtml(m.file.name) : m.voiceUrl && !m.text ? 'Voice note' : escHtml(String(m.text || '').slice(0, 160)).replace(/\n/g, ' ')}`).join('<br />')];
  }
  async function mailTo(s, to, { subject, kicker, title, lines, button, buttonUrl }) {
    const creds = mailCreds(s);
    if (!creds || !isEmail(to)) return { ok: false, error: 'Gmail is not set up in Client Spots yet.' };
    const html = simpleEmail({ preheader: subject, kicker, title, lines, button, buttonUrl });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', button ? `${button}: ${buttonUrl}` : '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to, replyTo: ownerInbox(s) || undefined, subject, text, html }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  async function mailOwner(s, req, { subject, title, lines, thread, replyTo }) {
    const creds = mailCreds(s); const owner = ownerInbox(s);
    if (!creds || !owner) return;
    const url = `${originOf(req)}/admin`;
    const html = simpleEmail({ preheader: subject, kicker: 'Client space', title, lines, button: 'Open admin', buttonUrl: url });
    const text = [title.replace(/<[^>]+>/g, ''), '', ...(lines || []).map((l) => l.replace(/<[^>]+>/g, '')), '', `Open admin: ${url}`].join('\n');
    try { await smtpSend({ creds, to: owner, replyTo: replyTo && isEmail(replyTo) ? replyTo : undefined, subject, text, html, thread }); } catch (_) {}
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
  // ---------- files in Messages (both sides) ----------
  const FILE_KINDS = {
    image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'], video: ['mp4', 'mov', 'webm', 'm4v'], audio: ['mp3', 'm4a', 'wav', 'aac', 'ogg'],
    pdf: ['pdf'], doc: ['doc', 'docx', 'txt', 'rtf', 'odt'], sheet: ['xls', 'xlsx', 'csv', 'ods'], slides: ['ppt', 'pptx', 'key', 'odp'],
    zip: ['zip', 'rar', '7z'], design: ['psd', 'ai', 'eps', 'svg', 'fig', 'xd', 'indd']
  };
  const fileKind = (name) => { const e = (String(name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || ''; return Object.keys(FILE_KINDS).find((k) => FILE_KINDS[k].includes(e)) || ''; };
  const chatUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, UPLOADS),
      filename: (req, file, cb) => cb(null, 'p_' + newId() + path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6))
    }),
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (req, file, cb) => { const ok = !!fileKind(file.originalname); cb(ok ? null : new Error('This type of file cannot be sent.'), ok); }
  });
  function chatFileDone(req, res) {
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    const kind = fileKind(req.file.originalname);
    if (kind !== 'video' && req.file.size > 10 * 1024 * 1024) { try { fs.unlinkSync(req.file.path); } catch (_) {} return res.status(400).json({ error: 'Files can be up to 10 MB. Videos can be up to 100 MB.' }); }
    res.json({ url: '/uploads/' + req.file.filename, name: req.file.originalname, size: req.file.size, kind });
  }
  function cleanFile(f) {
    if (!f || typeof f !== 'object') return null;
    const url = okMediaUrl(f.url); if (!url) return null;
    const name = clean(f.name, 140) || 'file';
    const kind = fileKind(name) || (/\/image\/upload\//.test(url) ? 'image' : /\/video\/upload\//.test(url) ? 'video' : '');
    if (!kind) return null;
    return { url, name, size: Math.max(0, Math.min(Number(f.size) || 0, 200 * 1024 * 1024)), type: clean(f.type, 100), kind };
  }
  const fileWord = (f) => f.kind === 'image' ? 'photo' : f.kind === 'video' ? 'video' : 'file';

  // ---------- push notifications to the apps ----------
  // who is looking right now (kept in memory): no buzz on a phone that already shows the chat
  const presence = { client: new Map(), admin: new Map() };
  const lookedAt = (m, k, ms) => Date.now() - (m.get(k) || 0) < ms;
  // Vercel freezes the server once it has answered; this asks it to stay awake until the push has gone (no-op elsewhere)
  const keepAlive = (p) => { try { const c = globalThis[Symbol.for('@vercel/request-context')]; const ctx = c && c.get && c.get(); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(Promise.resolve(p).catch(() => 0)); } catch (_) {} return p; };
  function pushClient(c, payload, opt) { return keepAlive(pushClientNow(c, payload, opt)); }
  function pushAdmin(payload, clientId, opt) { return keepAlive(pushAdminNow(payload, clientId, opt)); }
  async function pushClientNow(c, payload, opt) {
    try {
      if (!push || !c || !Array.isArray(c.push) || !c.push.length) return 0;
      if (!(opt && opt.always) && lookedAt(presence.client, c.id, 35000)) return 0;
      const s = await readStore();
      const r = await push.sendMany(c.push, payload, s);
      if (r.dead.length) await mutateStore((st) => { const x = P(st).clients.find((k) => k.id === c.id); if (x) x.push = (x.push || []).filter((p) => !r.dead.includes(p.endpoint)); }).catch(() => {});
      return r.sent;
    } catch (_) { return 0; }
  }
  async function pushAdminNow(payload, clientId, opt) {
    try {
      if (!push) return 0;
      const s = await readStore();
      const subs = Array.isArray(s.adminPush) ? s.adminPush : [];
      if (!subs.length) return 0;
      if (clientId && !(opt && opt.always) && lookedAt(presence.admin, clientId, 30000)) return 0;
      const r = await push.sendMany(subs, payload, s);
      if (r.dead.length) await mutateStore((st) => { st.adminPush = (st.adminPush || []).filter((p) => !r.dead.includes(p.endpoint)); }).catch(() => {});
      return r.sent;
    } catch (_) { return 0; }
  }
  const msgGist = (text, file, voice, who) => text ? text : file ? `${who} a ${fileWord(file)}: ${file.name}` : voice ? `${who} a voice note` : 'New message';
  function saveSub(list, sub) {
    const out = (Array.isArray(list) ? list : []).filter((p) => p.endpoint !== sub.endpoint);
    out.push(sub);
    return out.slice(-6);
  }
  const sameSub = (list, sub) => (Array.isArray(list) ? list : []).some((p) => p.endpoint === sub.endpoint && p.keys && p.keys.p256dh === sub.keys.p256dh && p.keys.auth === sub.keys.auth);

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
    // Task 60: stay logged in while the app is used: renew the login once a day
    const ss = readSession(req); if (ss && ss.issued && Date.now() - ss.issued > 24 * 3600 * 1000) setSession(res, c);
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
      c.lastSeenAt = nowIso(); c.linkLoginAt = nowIso();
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
    const password = String((req.body || {}).password || '');
    const byPw = !!password;
    if (byPw) {
      if (!isEmail(email)) return res.status(400).json({ error: 'Please enter your email and password.' });
      if (limited('pe:' + email, 8, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries. Please wait 15 minutes or email yourself a login link.' });
    } else if (!isEmail(email) || code.replace(/[^A-Za-z0-9]/g, '').length < 6) return res.status(400).json({ error: 'Please enter your email and access code.' });
    // Task 60: wrong tries are also counted across every server (5 wrong -> 15 min, 10 -> 1 hour, 20 -> 1 day)
    const lim = app.locals.fdLimiter;
    if (lim) { const wait = await lim.blocked('client-email', email).catch(() => 0); if (wait) return res.status(429).json({ error: `Too many tries. Please wait ${wait} minute${wait === 1 ? '' : 's'} or email yourself a login link.` }); }
    let client = null;
    // look the client up and check the password outside the store lock (scrypt is slow on purpose)
    const st = await readStore();
    const found = P(st).clients.find((x) => emailKey(x.email) === emailKey(email) && !x.disabled);
    const ok = found && (byPw ? checkPw(found, password) : (found.codeHash && safeEq(found.codeHash, codeHash(code))));
    if (ok) {
      await mutateStore((s) => {
        const c = P(s).clients.find((x) => x.id === found.id); if (!c) return;
        c.lastSeenAt = nowIso(); if (!byPw) c.linkLoginAt = nowIso();
        client = c;
      });
    }
    if (!client) {
      const r = lim ? await lim.fail('client-email', email).catch(() => null) : null;
      if (r && r.wait) return res.status(429).json({ error: `Too many tries. Please wait ${r.wait} minutes or email yourself a login link.` });
      return res.status(401).json({ error: byPw ? 'That email and password do not match. No password yet, or forgot it? Email yourself a login link instead.' : 'That email and code do not match.' });
    }
    if (lim) await lim.clear('client-email', email).catch(() => {});
    setSession(res, client);
    res.json({ ok: true, client: publicClient(client) });
  }));

  app.post('/api/portal/request-link', wrap(async (req, res) => {
    const email = clean((req.body || {}).email, 160).toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
    if (limited('r:' + ipOf(req), 5, 15 * 60 * 1000) || limited('re:' + email, 3, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
    let found = null; let store = null;
    await mutateStore((s) => {
      const c = P(s).clients.find((x) => emailKey(x.email) === emailKey(email) && !x.disabled);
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

  // ---------- register: a new person makes their own account (empty space, no project yet) ----------
  app.post('/api/portal/register', wrap(async (req, res) => {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true }); // bots fill the hidden field
    if (limited('reg:' + ipOf(req), 5, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many sign ups from here. Please try again later.' });
    const name = clean(b.name, 80); const email = clean(b.email, 160).toLowerCase(); const whatsapp = clean(b.whatsapp, 32); const pw = String(b.password || '');
    if (name.length < 2) return res.status(400).json({ error: 'Please add your full name.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Please add a valid email.' });
    if (pw.length < 8) return res.status(400).json({ error: 'Use at least 8 characters for your password.' });
    if (pw.length > 200) return res.status(400).json({ error: 'That password is too long.' });
    if (pw.trim().toLowerCase() === email) return res.status(400).json({ error: 'Please do not use your email as your password.' });
    const hash = hashPw(pw);
    let err = ''; let client = null; let store = null;
    await mutateStore((s) => {
      const portal = P(s);
      if (portal.clients.some((c) => emailKey(c.email) === emailKey(email))) { err = 'You already have an account with this email. Log in instead, or email yourself a login link if you have no password yet.'; return; }
      const c = {
        id: newId(), name, email, whatsapp, avatar: '', golden: false, rating: 0, claimId: null, loginVersion: 1,
        linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', pwHash: hash, pwSetAt: nowIso(), selfSignup: true, createdAt: nowIso(), lastSeenAt: nowIso()
      };
      portal.clients.push(c);
      client = { ...c }; store = s;
    });
    if (err) return res.status(409).json({ error: err });
    await mailOwner(store, req, {
      subject: `New sign up: ${name}`,
      title: `${escHtml(name)} created a client account`,
      lines: [`Email: ${escHtml(email)}${whatsapp ? `<br />WhatsApp: ${escHtml(whatsapp)}` : ''}`, 'Their space is empty for now. Open Client Projects in admin to chat with them or start a project.']
    });
    setSession(res, client);
    res.json({ ok: true, client: publicClient(client) });
  }));

  app.post('/api/portal/logout', (req, res) => {
    res.setHeader('Set-Cookie', 'fd_client=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/portal/dashboard', requireClient(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = req.portalClient; const portal = P(req.portalStore);
    presence.client.set(c.id, Date.now());
    if (IS_VERCEL) await mailNudge(req, 5000); else mailNudge(req);
    const want = String((req.query || {}).project || '');
    const p = (want && liveProjects(portal, c.id).find((x) => x.id === want)) || clientProject(portal, c.id);
    const messages = portal.messages.filter((m) => m.clientId === c.id).slice(-200).map(publicMessage);
    const reviews = portal.reviews.filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, stars: r.stars, text: r.text, week: r.week || 0, at: r.at }));
    res.json({ call: clientCall(activeCall(portal, c.id)), ice: iceServers(req.portalStore), client: publicClient(c), project: p ? publicProject(p) : null, report: p ? projectReport(p, portal, false) : null, pastProjects: pastProjects(portal, c.id, p), projects: liveProjects(portal, c.id).map(projectChip), messages, reviews, avatars: publicAvatars(portal), uploads: HAS_CLOUDINARY ? 'cloudinary' : (IS_VERCEL ? 'none' : 'local'),
      // notifications: anything older than seenAt, or in seen, is read (kept on the server so every device agrees)
      contracts: contractsApi ? contractsApi.summaryForClient(req.portalStore, c) : [],
      notif: { seenAt: c.notifSeenAt || new Date(Math.max(Date.parse(c.createdAt || 0) || 0, Date.now() - 14 * 864e5)).toISOString(), seen: c.notifSeen || [] } });
  }));

  app.post('/api/portal/notifications/seen', requireClient(async (req, res) => {
    const c = req.portalClient; const b = req.body || {};
    const ids = (Array.isArray(b.ids) ? b.ids : []).map((x) => String(x).slice(0, 80)).filter(Boolean).slice(0, 50);
    let out = null;
    await mutateStore((s) => {
      const x = P(s).clients.find((k) => k.id === c.id); if (!x) return;
      if (b.all) { x.notifSeenAt = nowIso(); x.notifSeen = []; }
      else x.notifSeen = (x.notifSeen || []).filter((i) => !ids.includes(i)).concat(ids).slice(-300);
      out = { seenAt: x.notifSeenAt || null, seen: x.notifSeen || [] };
    });
    res.json({ ok: true, notif: out });
  }));

  app.post('/api/portal/messages', requireClient(async (req, res) => {
    const c = req.portalClient;
    if (limited('pm:' + c.id, 30, 10 * 60 * 1000)) return res.status(429).json({ error: 'You are sending messages very fast. Please wait a moment.' });
    const text = cleanText((req.body || {}).text, 4000);
    const voiceUrl = okMediaUrl((req.body || {}).voiceUrl);
    const voiceSec = Math.min(Math.max(Math.round(Number((req.body || {}).voiceSec) || 0), 0), 600);
    const file = cleanFile((req.body || {}).file);
    if ((req.body || {}).file && !file) return res.status(400).json({ error: 'That file could not be attached. Please upload it again.' });
    if (!text && !voiceUrl && !file) return res.status(400).json({ error: 'Write a message, record a voice note or attach a file.' });
    let msg = null; let store = null;
    await mutateStore((s) => {
      const ref = makeRef(P(s), c.id, (req.body || {}).ref);
      msg = { id: newId(), clientId: c.id, from: 'client', text, voiceUrl, voiceSec, at: nowIso(), seenByAdmin: false, seenByClient: true, ref, ...(file ? { file } : {}) };
      P(s).messages.push(msg); store = s;
    });
    const short = insight.analyzeMessage(msg);
    // FD Team: pass the message to the worker(s) it is meant for
    if (d.hooks && typeof d.hooks.clientMessage === 'function') { try { await d.hooks.clientMessage(msg, c, req); } catch (e) { console.error('team routing:', e.message); } }
    const pushed = pushAdmin({ title: c.name, body: msgGist(text, file, voiceUrl, 'Sent'), url: `/admin?portal=${c.id}&chat=1`, tag: `chat-${c.id}` }, c.id);
    await mailOwner(store, req, {
      subject: `Chat with ${c.name}`,
      thread: chatThread(c, 'owner'),
      replyTo: c.email,
      title: `${escHtml(c.name)} sent you a ${file ? fileWord(file) : voiceUrl ? 'voice note' : 'message'}`,
      lines: (msg.ref ? [`<strong>About:</strong> ${escHtml(refLabel(msg.ref))}`] : []).concat(text ? [`<strong>In short:</strong> ${escHtml(short.rephrase)}${short.urgent ? ' <strong>Marked urgent.</strong>' : ''}`, `<span style="color:#a89f8e">Their words:</span><br />${escHtml(text.slice(0, 600)).replace(/\n/g, '<br />')}`] : []).concat(voiceUrl ? ['Open admin to listen to the voice note.'] : []).concat(file ? [`<strong>Attached:</strong> ${escHtml(file.name)} <span style="color:#a89f8e">(${Math.max(1, Math.round(file.size / 1024))} KB)</span>. Open admin to see it.`] : []).concat(earlierUnread(store, c, 'client', msg.id))
    });
    await pushed;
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
      const p = clientProject(P(s), c.id, (req.body || {}).projectId);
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
      const p = projectOfItem(P(s), c.id, req.params.id); if (!p) { err = 'Item not found.'; return; }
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

  // approve several deliveries in one go (only work that is delivered and waiting)
  app.post('/api/portal/items/approve-many', requireClient(async (req, res) => {
    const c = req.portalClient; let titles = []; let store = null; let err = '';
    const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.map(String).slice(0, 300) : null;
    if (limited('pa:' + c.id, 30, 10 * 60 * 1000)) return res.status(429).json({ error: 'Please wait a moment and try again.' });
    await mutateStore((s) => {
      const pick = (req.body || {}).projectId;
      const list = pick ? [clientProject(P(s), c.id, pick)].filter(Boolean) : liveProjects(P(s), c.id);
      if (!list.length) { err = 'No project found.'; return; }
      const at = nowIso(); let touched = null;
      list.forEach((p) => (p.items || []).forEach((it) => {
        if (it.status !== 'delivered') return;
        if (ids && !ids.includes(it.id)) return;
        it.status = 'approved'; it.approvedAt = at; it.changeRequest = null; titles.push(it.title); touched = touched || p;
      }));
      if (!titles.length) { err = 'Nothing is waiting for your approval right now.'; return; }
      store = s; req._project = publicProject(touched);
    });
    if (err) return res.status(400).json({ error: err });
    await mailOwner(store, req, {
      subject: titles.length === 1 ? `${c.name} approved ${titles[0]}` : `${c.name} approved ${titles.length} deliveries`,
      title: `${escHtml(c.name)} approved ${titles.length === 1 ? escHtml(titles[0]) : titles.length + ' deliveries'}`,
      lines: [titles.map(escHtml).join(', '), 'They are marked as approved in their roadmap.']
    });
    res.json({ ok: true, approved: titles.length, project: req._project });
  }));

  app.post('/api/portal/items/:id/changes', requireClient(async (req, res) => {
    const c = req.portalClient; let item = null; let store = null; let err = '';
    const text = cleanText((req.body || {}).text, 3000);
    if (!text) return res.status(400).json({ error: 'Tell us what you would like changed.' });
    await mutateStore((s) => {
      const p = projectOfItem(P(s), c.id, req.params.id); if (!p) { err = 'Item not found.'; return; }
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

  app.post('/api/portal/files', (req, res, next) => {
    const sess = readSession(req);
    if (!sess) return res.status(401).json({ error: 'Please log in again.' });
    if (IS_VERCEL) return res.status(400).json({ error: 'Uploads are not switched on yet.' });
    if (limited('pf:' + sess.id, 40, 60 * 60 * 1000)) return res.status(429).json({ error: 'Too many uploads. Please wait a bit.' });
    next();
  }, (req, res, next) => chatUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 10 MB. Videos can be up to 100 MB.' : (err.message || 'Upload failed.') });
    next();
  }), requireClient(async (req, res) => chatFileDone(req, res)));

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


  // ---------- password: add one, or change it ----------
  app.post('/api/portal/look', requireClient(async (req, res) => {
    const look = cleanLook((req.body || {}).look);
    await mutateStore((st) => { const x = P(st).clients.find((k) => k.id === req.portalClient.id); if (x) x.look = look; });
    res.json({ ok: true, look });
  }));
  app.post('/api/portal/password', requireClient(async (req, res) => {
    const c = req.portalClient; const b = req.body || {};
    if (limited('pw:' + c.id, 10, 15 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries. Please wait 15 minutes.' });
    const pw = String(b.password || '');
    if (pw.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
    if (pw.length > 200) return res.status(400).json({ error: 'That password is too long.' });
    if (pw.trim().toLowerCase() === String(c.email).toLowerCase()) return res.status(400).json({ error: 'Please do not use your email as your password.' });
    if (c.pwHash && !isFresh(c) && !checkPw(c, b.current)) return res.status(400).json({ error: 'Your current password is not right. Forgot it? Log out and email yourself a login link, then set a new one.' });
    const hash = hashPw(pw);
    let out = null; let fresh = null;
    await mutateStore((s) => {
      const x = P(s).clients.find((k) => k.id === c.id); if (!x) return;
      const had = !!x.pwHash;
      x.pwHash = hash; x.pwSetAt = nowIso(); x.linkLoginAt = null; x.pwTemp = false;
      // changing it logs out every other device; this one stays logged in
      if (had) x.loginVersion = (x.loginVersion || 1) + 1;
      out = publicClient(x); fresh = { ...x };
    });
    if (!out) return res.status(404).json({ error: 'Please log in again.' });
    setSession(res, fresh);
    res.json({ ok: true, client: out });
  }));

  // ---------- the finish line: confirm, victory, keep working together ----------
  app.post('/api/portal/project/confirm', requireClient(async (req, res) => {
    const c = req.portalClient; let err = ''; let store = null; let out = null; let already = false;
    await mutateStore((s) => {
      const portal = P(s); const p = clientProject(portal, c.id, (req.body || {}).projectId);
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
      const portal = P(s); const p = clientProject(portal, c.id, (req.body || {}).projectId);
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
      out.push({ type: ITEM_TYPES.includes(r.type) ? r.type : 'other', title, qty: Math.min(Math.max(parseInt(r.qty, 10) || 1, 1), 50) });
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
    let request = null; let store = null; let space = null; let spaceNew = false;
    const list = items.map((i) => `${i.qty} × ${escHtml(i.title)}`).join('<br />');
    const plain = items.map((i) => `${i.qty} × ${i.title}`).join('\n');
    await mutateStore((s) => {
      const portal = P(s);
      request = {
        id: newId(), source: c ? 'client' : inqId ? 'inquiry' : 'link', clientId: c ? c.id : null, inquiryId: inqId || null,
        name, email, whatsapp: c ? (c.whatsapp || '') : clean(b.whatsapp, 32), items, days, startDate, notes: cleanText(b.notes, 3000),
        status: 'new', createdAt: nowIso()
      };
      // the request opens (or reuses) their client space, so the whole talk lives in Messages from now on
      let k = (c && portal.clients.find((x) => x.id === c.id)) || portal.clients.find((x) => emailKey(x.email) === emailKey(email) && !x.disabled);
      if (!k) {
        spaceNew = true;
        k = { id: newId(), name, email, whatsapp: request.whatsapp, avatar: '', golden: false, rating: 0, claimId: null, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso(), lead: true, fromRequest: request.id };
        portal.clients.push(k);
      }
      request.clientId = k.id;
      const inq = inqId ? (s.inquiries || []).find((x) => x.id === inqId) : null;
      const has = (fn) => portal.messages.some((m) => m.clientId === k.id && fn(m));
      const at0 = Date.now();
      // their first enquiry from the website contact form, then the form we sent them
      if (inq && !has((m) => m.inquiryId === inq.id)) {
        portal.messages.push({ id: newId(), clientId: k.id, from: 'client', kind: 'enquiry', text: cleanText(inq.message, 4000), voiceUrl: '', voiceSec: 0, at: new Date(Math.min(Date.parse(inq.createdAt) || at0 - 2, at0 - 2)).toISOString(), seenByAdmin: true, seenByClient: true, ref: null, inquiryId: inq.id, via: 'site' });
        if (inq.requestInvitedAt) portal.messages.push({ id: newId(), clientId: k.id, from: 'system', kind: 'invite', text: 'First Digitals sent the project request form', voiceUrl: '', voiceSec: 0, at: new Date(Math.min(Date.parse(inq.requestInvitedAt) || at0 - 1, at0 - 1)).toISOString(), seenByAdmin: true, seenByClient: true, ref: null });
      }
      const summary = ['Project request', plain, `Time needed: ${days} days${startDate ? `, starting ${startDate}` : ''}`].concat(request.notes ? ['', request.notes] : []).join('\n');
      portal.messages.push({ id: newId(), clientId: k.id, from: 'client', kind: 'request', text: summary.slice(0, 4000), voiceUrl: '', voiceSec: 0, at: new Date(at0).toISOString(), seenByAdmin: false, seenByClient: true, ref: null, requestId: request.id });
      portal.messages.push({ id: newId(), clientId: k.id, from: 'system', kind: 'request-got', text: 'Request received. We will review it and reply here.', voiceUrl: '', voiceSec: 0, at: new Date(at0 + 1).toISOString(), seenByAdmin: true, seenByClient: true, ref: null });
      portal.requests.push(request);
      if (portal.requests.length > 500) portal.requests = portal.requests.slice(-500);
      space = { ...k }; store = s;
    });
    pushAdmin({ title: name, body: `Sent a project request: ${items.map((i) => i.title).slice(0, 3).join(', ')}`, url: `/admin?portal=${space.id}&chat=1`, tag: `chat-${space.id}` }, space.id).catch(() => {});
    await mailOwner(store, req, {
      subject: `New project request from ${name}`,
      replyTo: email,
      title: `${escHtml(name)} sent a project request`,
      lines: [list, `Time needed: ${days} days${startDate ? `, starting ${escHtml(startDate)}` : ''}.`, request.notes ? escHtml(request.notes.slice(0, 600)).replace(/\n/g, '<br />') : '', `It is now in ${escHtml(name.split(/\s+/)[0])}'s chat too. Reply in the admin Chats tab or just reply to this email.`, 'Open Leads in admin to accept it or adjust it.'].filter(Boolean)
    });
    // one email with a login link to their space, on the same thread as every later chat email
    await mailClient(store, req, space, {
      subject: 'Your chat with First Digitals',
      thread: chatThread(space, 'client'),
      kicker: 'Project request',
      title: `Thanks ${escHtml(name.split(/\s+/)[0])}, we have your request`,
      lines: [list, `Time needed: ${days} days.`, spaceNew ? 'We opened a private space for you. Our replies show up there and in this email thread, so you can answer either way.' : 'It is in your project space now. Our replies show up there and in this email thread, so you can answer either way.'],
      button: 'Open my space'
    });
    res.json({ ok: true });
  }));

  // ============================================================
  // ADMIN ROUTES
  // ============================================================
  // ---------- spot claims become golden client spaces automatically ----------
  function spaceForClaim(s, claim, opts) {
    if (!claim || !claim.id || !isEmail(String(claim.email || ''))) return null;
    const portal = P(s);
    const email = String(claim.email).toLowerCase();
    let c = portal.clients.find((k) => k.claimId === claim.id) || portal.clients.find((k) => emailKey(k.email) === emailKey(email));
    if (c) {
      // someone who already had a space: link it to the claim, never log anyone in from here
      if (!c.claimId) { c.claimId = claim.id; c.golden = true; c.rating = 5; }
      return { client: c, created: false };
    }
    c = {
      id: newId(), name: clean(claim.name, 80) || email.split('@')[0], email, whatsapp: clean(claim.whatsapp, 32), avatar: '',
      golden: true, rating: 5, claimId: claim.id, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso(), autoCreated: true
    };
    // a starter password, emailed in the 2nd claim email; they can change it from their account menu
    const password = opts && opts.withPassword ? tempPassword() : '';
    if (password) { c.pwHash = hashPw(password); c.pwSetAt = nowIso(); c.pwTemp = true; }
    portal.clients.push(c);
    const start = String(claim.claimedAt || nowIso()).slice(0, 10);
    portal.projects.push({
      id: newId(), clientId: c.id, title: '30 day sprint', kind: 'golden', startDate: /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : nowIso().slice(0, 10),
      days: GOLDEN_TEMPLATE.days, weeks: GOLDEN_TEMPLATE.weeks, status: 'active', items: goldenItems(), weekNotes: {}, createdAt: nowIso()
    });
    return { client: c, created: true, password };
  }
  function tempPassword() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', a = 'abcdefghijkmnpqrstuvwxyz', n = '23456789', all = A + a + n;
    const pick = (set) => set[crypto.randomInt(set.length)];
    const out = [pick(A), pick(a), pick(n), pick(n)];
    while (out.length < 10) out.push(pick(all));
    for (let i = out.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out.join('');
  }
  // 2nd email after a spot claim: how to log in + the password
  async function accountEmail(creds, owner, req, c, password) {
    if (!creds || !c || !isEmail(c.email)) return { ok: false, error: 'Gmail is not set up in Client Spots yet.' };
    const first = String(c.name || '').split(/\s+/)[0] || 'there';
    const page = `${originOf(req)}/my-project/`;
    const url = loginUrl(req, c);
    const subject = `Your First Digitals account details`;
    const row = (k, v) => `<tr><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${EM_FONT};font-size:13px;color:#a89f8e;width:96px;vertical-align:top;">${k}</td><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${EM_FONT};font-size:14px;color:#ffffff;font-weight:600;word-break:break-all;">${v}</td></tr>`;
    const lines = [
      `Hi ${emSafe(c.name)}, your client account is ready. This is where you follow your 30 day sprint, see every video and design, approve work and chat with us.`,
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 2px;">` +
        row('Login page', `<span style="color:#ffffff;">${emSafe(page.replace(/^https?:\/\//, ''))}</span>`) +
        row('Email', emSafe(c.email)) +
        row('Password', `<span style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:17px;letter-spacing:.12em;color:${EM_GOLD};">${escHtml(password)}</span>`) +
      `</table>`,
      `Log in with your email and this password on any phone or computer. Keep it private. You can change it any time from the menu in your account, under Change password.`,
      `The button below logs you in straight away on this device.`
    ];
    const html = simpleEmail({ preheader: `Hi ${first}, here is how to log in to your client account.`, kicker: 'Your account', title: 'Your account details', lines, button: 'Open my project', buttonUrl: url });
    const text = [`Hi ${c.name},`, '', 'Your client account is ready.', '', `Login page: ${page}`, `Email: ${c.email}`, `Password: ${password}`, '', 'Log in with your email and this password on any phone or computer. Keep it private. You can change it any time from the menu in your account, under Change password.', '', `Open my project: ${url}`, '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to: c.email, replyTo: owner || undefined, subject, text, html }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  function missingClaimSpaces(s) {
    const portal = P(s);
    return (s.spotClaims || []).filter((k) => k && k.status !== 'released' && !portal.clients.some((c) => c.claimId === k.id || emailKey(c.email) === emailKey(k.email)));
  }
  function syncClaimSpaces(s) { let n = 0; missingClaimSpaces(s).forEach((k) => { const r = spaceForClaim(s, k); if (r && r.created) n++; }); return n; }
  app.locals.portal = { spaceForClaim, syncClaimSpaces, setSession, accountEmail };
  contractsApi = require('./contracts.js')(app, {
    P, requireClient, requireAuth, wrap, readStore, mutateStore, newId, nowIso, clean, cleanText, hmac, safeEq, originOf, loginUrl,
    simpleEmail, emailShell, smtpSend, mailCreds, ownerInbox, isEmail, escHtml, emSafe, EM_FONT, EM_GOLD, ipOf, limited, pushClient
  });

  function adminPayload(s) {
    const portal = P(s);
    const claims = (s.spotClaims || []).filter((c) => c && c.status !== 'released');
    return {
      clients: portal.clients.map((c) => {
        const p = clientProject(portal, c.id);
        const msgs = portal.messages.filter((m) => m.clientId === c.id);
        return {
          ...publicClient(c), whatsapp: c.whatsapp || '', createdAt: c.createdAt, lastSeenAt: c.lastSeenAt || null, claimId: c.claimId || null,
          appPush: Array.isArray(c.push) ? c.push.length : 0,
          hasCode: !!c.codeHash, hasPassword: !!c.pwHash, passwordSetAt: c.pwSetAt || null, disabled: !!c.disabled, selfSignup: !!c.selfSignup,
          unread: msgs.filter((m) => m.from !== 'admin' && !m.seenByAdmin).length,
          lastMessageAt: msgs.length ? msgs[msgs.length - 1].at : null,
          lastMessage: (() => { const m = msgs.filter((x) => x.from !== 'system').pop(); return m ? { from: m.from, text: String(m.text || '').slice(0, 140), kind: m.voiceUrl ? 'voice' : (m.file ? 'file' : ''), via: m.via || '', byName: m.byName || '', at: m.at } : null; })(),
          project: p ? publicProject(p) : null,
          report: p ? projectReport(p, portal, true) : null,
          continueAnswer: p && p.continueAnswer ? p.continueAnswer : null,
          projects: liveProjects(portal, c.id).map((x) => ({ ...publicProject(x), report: projectReport(x, portal, true), continueAnswer: x.continueAnswer || null, status: x.status, createdAt: x.createdAt || null })),
          pastProjects: portal.projects.filter((x) => x.clientId === c.id && (!p || x.id !== p.id) && x.status === 'closed').map((x) => ({ id: x.id, title: x.title, startDate: x.startDate, status: x.status, confirmedAt: x.clientConfirmedAt || null, stats: projectStats(x) })),
          insight: insight.digestThread(msgs.map(publicMessage), String(c.name || '').split(/\s+/)[0]),
          callWaiting: (() => { const k = activeCall(portal, c.id); return k && callState(k) === 'waiting' ? { id: k.id, at: k.createdAt } : null; })(),
          calls: portal.calls.filter((k) => k.clientId === c.id).slice(-10).reverse().map((k) => adminCall(k)),
          reviews: portal.reviews.filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, stars: r.stars, text: r.text, week: r.week || 0, at: r.at }))
        };
      }),
      claims: claims.map((c) => ({ id: c.id, name: c.name, email: c.email, whatsapp: c.whatsapp || '', hasSpace: portal.clients.some((k) => k.claimId === c.id || emailKey(k.email) === emailKey(c.email)) })),
      golden: GOLDEN_TEMPLATE,
      avatars: publicAvatars(portal),
      requests: portal.requests.slice().reverse().map((r) => ({ ...r, existingClientId: (portal.clients.find((c) => c.id === r.clientId || emailKey(c.email) === emailKey(r.email)) || {}).id || null })),
      inquiries: (s.inquiries || []).slice(0, 60).map((q) => ({ id: q.id, name: q.name, email: q.email, service: q.service || '', createdAt: q.createdAt, invitedAt: q.requestInvitedAt || null, requested: portal.requests.some((r) => r.inquiryId === q.id) })),
      requestLink: '/my-project/request',
      uploads: HAS_CLOUDINARY ? 'cloudinary' : (IS_VERCEL ? 'none' : 'local'),
      mailReady: !!mailCreds(s),
      callConfig: (() => { const r = relaySource(s); return { stunUrl: (s.callConfig || {}).stunUrl && s.callConfig.stunUrl !== 'stun:stun.l.google.com:19302' ? s.callConfig.stunUrl : '', turnUrl: String(r.url || '').split(' ').filter((u) => !/\?transport=tcp$/.test(u)).map((u) => u.replace(/^turn:/, '')).join(' '), turnUser: r.user || '', turnPass: r.pass || '' }; })()
    };
  }

  // ---------- Studio Assistant (admin only, in house, no network) ----------
  const brain = require('./assistant-brain.js');
  function assistantWorld(s) {
    const portal = P(s); const now = Date.now();
    const clients = portal.clients.map((c) => {
      const p = clientProject(portal, c.id);
      const msgs = portal.messages.filter((m) => m.clientId === c.id).map(publicMessage);
      const cm = msgs.filter((m) => m.from === 'client');
      const pub = p ? publicProject(p) : null;
      let behind = null;
      if (pub && !pub.confirmedAt) {
        const st = pub.stats; const expected = Math.round(st.total * Math.min(st.day, st.days) / Math.max(st.days, 1));
        if (st.day >= 5 && st.total && st.done < expected * 0.7 && expected - st.done >= 2) behind = { expected };
      }
      const k = activeCall(portal, c.id);
      return {
        id: c.id, name: c.name, email: c.email, whatsapp: c.whatsapp || '', golden: !!c.golden, avatar: c.avatar || '', createdAt: c.createdAt, lastSeenAt: c.lastSeenAt || null,
        disabled: !!c.disabled, claimId: c.claimId || null, selfSignup: !!c.selfSignup, hasPassword: !!c.pwHash, lead: !!c.lead,
        // pieces from every running project, so "mark the logo delivered" works whichever roadmap it is in
        project: pub ? { id: p.id, title: pub.title, items: pub.items.map((i) => ({ ...i, projectId: p.id })).concat(liveProjects(portal, c.id).filter((x) => x.id !== p.id).flatMap((x) => publicProject(x).items.map((i) => ({ ...i, projectId: x.id, projectTitle: x.title })))), stats: pub.stats, confirmedAt: pub.confirmedAt, others: liveProjects(portal, c.id).filter((x) => x.id !== p.id).map((x) => ({ id: x.id, title: x.title, stats: projectStats(x) })) } : null,
        msgs, lastMessageAt: msgs.length ? msgs[msgs.length - 1].at : null, lastClientAt: cm.length ? cm[cm.length - 1].at : null,
        digest: insight.digestThread(msgs, String(c.name || '').split(/\s+/)[0], now),
        callWaiting: k && callState(k) === 'waiting' ? { id: k.id, at: k.createdAt } : null,
        calls: portal.calls.filter((x) => x.clientId === c.id).slice(-10).reverse().map((x) => adminCall(x)),
        contracts: portal.contracts.filter((x) => x.clientId === c.id).slice().reverse().map((x) => ({ id: x.id, number: x.number, title: (x.doc && x.doc.title) || x.title || 'Contract', status: x.status, total: (x.doc ? x.doc.total : x.total) || 0, currency: (x.doc ? x.doc.currency : x.currency) || 'NGN', createdAt: x.createdAt, sentAt: x.sentAt || null, signedAt: x.signedAt || null })),
        reviews: portal.reviews.filter((r) => r.clientId === c.id).map((r) => ({ stars: r.stars, at: r.at })),
        behind,
        growth: assistantGrowth(s, portal, c.id)
      };
    });
    const st = s.settings || {};
    const site = { portfolio: (s.projects || []).length, coachVideos: (s.coachVideos || []).length, programs: (s.programs || []).length, logos: (s.clients || []).length, introVideo: !!st.introVideoUrl, email: st.email || '', whatsapp: st.whatsapp || '' };
    const claims = (s.spotClaims || []).filter((c) => c && c.status !== 'released').map((c) => ({ name: c.name, email: c.email, at: c.createdAt || c.at || null }));
    return {
      now, clients, claims, site, reminders: remindersOf(s),
      // the brand, so the assistant knows the business name, tagline and contacts as saved in Settings
      brand: { name: st.agencyName || 'First Digitals', tagline: st.tagline || '', email: st.email || '', phone: st.phone || '', whatsapp: st.whatsapp || '', address: st.address || '' },
      spots: typeof d.spotSummary === 'function' ? d.spotSummary(s) : null,
      inquiries: (s.inquiries || []).slice(0, 80).map((q) => ({ id: q.id, name: q.name, email: q.email, service: q.service || '', message: String(q.message || '').slice(0, 600), createdAt: q.createdAt, invitedAt: q.requestInvitedAt || null, requested: portal.requests.some((r) => r.inquiryId === q.id) })),
      requests: portal.requests.slice(-120).map((r) => ({ id: r.id, name: r.name, email: r.email, status: r.status, createdAt: r.createdAt, clientId: r.clientId || null, inquiryId: r.inquiryId || null, items: (r.items || []).map((i) => ({ title: i.title, qty: i.qty || 1, type: i.type || 'other' })), days: r.days || 30, startDate: r.startDate || '', notes: String(r.notes || '').slice(0, 800) })),
      mail: (() => { const m = s.mailSync || {}; return { ready: !!mailCreds(s), sync: { on: MAIL_SYNC_ON, lastAt: m.lastAt || null, ok: !!m.lastOk, error: m.lastError || '', imported: m.imported || 0 } }; })()
    };
  }
  // growth numbers the assistant can talk about (only for clients with profile links)
  function assistantGrowth(s, portal, clientId) {
    try {
      const g0 = portal.growth && portal.growth[clientId];
      if (!g0 || !Array.isArray(g0.accounts) || !g0.accounts.length) return null;
      const rep = growthReportFor(s, clientId);
      return { accounts: g0.accounts.map((a) => (growth.PLATFORMS[a.platform] || {}).label || a.platform), headline: rep.headline || '', totals: rep.totals || null, bestTimes: rep.bestTimes || [], wins: (rep.wins || []).slice(0, 3), watch: (rep.watch || []).slice(0, 3), next: (rep.next || []).slice(0, 3), work: rep.work || '', tz: rep.tz || '' };
    } catch (_) { return null; }
  }
  const remindersOf = (s) => ((s.assistant && Array.isArray(s.assistant.reminders)) ? s.assistant.reminders : []);
  function assistantBox(s) { s.assistant = s.assistant && typeof s.assistant === 'object' ? s.assistant : {}; return s.assistant; }
  // reminders that came due: one buzz on the owner's phone (checked every minute on a normal server)
  let remBusy = false;
  async function checkReminders() {
    if (remBusy) return 0; remBusy = true;
    try {
      const s = await readStore(); const now = Date.now();
      const due = remindersOf(s).filter((r) => r.at && Date.parse(r.at) <= now && !r.pushedAt);
      if (!due.length) return 0;
      await mutateStore((st) => { remindersOf(st).forEach((r) => { if (due.some((d) => d.id === r.id)) r.pushedAt = nowIso(); }); });
      for (const r of due) await pushAdmin({ title: 'Reminder', body: r.text, url: '/admin#assistant', tag: `fd-rem-${r.id}` }, null, { always: true });
      return due.length;
    } catch (_) { return 0; } finally { remBusy = false; }
  }
  if (!IS_VERCEL) { const remTimer = setInterval(() => { checkReminders(); }, 60000); if (remTimer.unref) remTimer.unref(); }

  // ---------- Gmail <-> chat sync ----------
  // Client replies to our emails, and replies the owner writes in Gmail, become chat messages (marked "by email").
  let mailBusy = null; let mailLastTry = 0; let mailOrigin = process.env.PUBLIC_URL || '';
  function originReq() { const m = String(mailOrigin).match(/^(https?):\/\/([^/]+)/); return { headers: m ? { 'x-forwarded-proto': m[1], host: m[2] } : {}, socket: {} }; }
  const MAIL_GAP = IS_VERCEL ? 90000 : 45000;
  function syncMail(opt) {
    const o = opt || {};
    if (!MAIL_SYNC_ON) return Promise.resolve({ skipped: 'off' });
    if (mailBusy) return mailBusy;
    if (!o.force && Date.now() - mailLastTry < MAIL_GAP) return Promise.resolve({ skipped: 'recent' });
    mailLastTry = Date.now();
    mailBusy = runMailSync(o).catch((e) => ({ error: e.message })).finally(() => { mailBusy = null; });
    return mailBusy;
  }
  async function runMailSync(o) {
    const s0 = await readStore();
    const creds = mailCreds(s0);
    if (!creds) return { skipped: 'no-gmail' };
    const ms = s0.mailSync || {};
    if (!o.force && ms.lastAt && Date.now() - Date.parse(ms.lastAt) < MAIL_GAP - 5000) return { skipped: 'recent' };
    if (ms.pauseUntil && Date.now() < Date.parse(ms.pauseUntil) && !o.force) return { skipped: 'paused' };
    // first run: start from now, never pull old history into the chats
    const notBefore = ms.notBefore ? Date.parse(ms.notBefore) : Date.now() - 5 * 60000;
    const mine = new Set([creds.user, ownerInbox(s0), (s0.settings || {}).email].map((x) => String(x || '').trim().toLowerCase()).filter(isEmail));
    const byEmail = new Map();
    P(s0).clients.forEach((c) => { const e = String(c.email || '').toLowerCase(); if (isEmail(e) && !c.disabled && !mine.has(e) && !byEmail.has(e)) byEmail.set(e, c.id); });
    if (!byEmail.size) { await mutateStore((st) => { st.mailSync = { ...(st.mailSync || {}), notBefore: new Date(notBefore).toISOString(), lastAt: nowIso(), lastOk: true, lastError: '' }; }); return { imported: 0 }; }
    const seen = new Set((ms.seen || []).concat(P(s0).messages.filter((m) => m.emailId).map((m) => m.emailId)));
    let res;
    try {
      res = await mailSync.sync({ creds, state: ms.imap || {}, mine, seen, sinceMs: notBefore - 86400000, budgetMs: o.budgetMs || (IS_VERCEL ? 7000 : 25000),
        wantInbox: (a) => byEmail.has(a), wantSent: (to) => to.some((a) => byEmail.has(a)) });
    } catch (e) {
      const auth = e.code === 'auth';
      await mutateStore((st) => { st.mailSync = { ...(st.mailSync || {}), notBefore: new Date(notBefore).toISOString(), lastAt: nowIso(), lastOk: false, lastError: auth ? e.message : 'Could not reach Gmail just now. It will try again by itself.', pauseUntil: auth ? new Date(Date.now() + 30 * 60000).toISOString() : null }; });
      return { error: e.message };
    }
    const added = [];
    await mutateStore((st) => {
      const portal = P(st);
      const have = new Set(portal.messages.filter((m) => m.emailId).map((m) => m.emailId));
      const take = (m, from) => {
        const id = m.messageId || `${m.folder}:${m.uid}`;
        if (have.has(id) || (m.date && m.date < notBefore)) return;
        const addr = from === 'client' ? m.from : m.to.find((a) => byEmail.has(a));
        const c = portal.clients.find((k) => k.id === byEmail.get(addr)); if (!c) return;
        const text = cleanText(m.text, 4000);
        if (!text && !m.attachments) return;
        const at = new Date(Math.min(m.date || Date.now(), Date.now())).toISOString();
        const msg = { id: newId(), clientId: c.id, from, text, voiceUrl: '', voiceSec: 0, at, seenByAdmin: from === 'admin', seenByClient: true, ref: null, via: 'email', emailId: id, ...(m.attachments ? { emailFiles: Math.min(m.attachments, 20) } : {}) };
        // keep the thread in time order
        let idx = portal.messages.length;
        for (let i = portal.messages.length - 1; i >= 0; i--) { const x = portal.messages[i]; if (x.clientId !== c.id) continue; if (x.at > at) idx = i; else break; }
        portal.messages.splice(idx, 0, msg);
        if (from === 'admin') portal.messages.forEach((x) => { if (x.clientId === c.id && x.from === 'client' && x.at <= at) x.seenByAdmin = true; });
        have.add(id); added.push({ msg, client: { ...c } });
      };
      res.inbox.forEach((m) => take(m, 'client'));
      res.sent.forEach((m) => take(m, 'admin'));
      const prev = st.mailSync || {};
      const seenIds = (prev.seen || []).concat(res.inbox.concat(res.sent).map((m) => m.messageId).filter(Boolean));
      st.mailSync = { imap: res.state, notBefore: new Date(notBefore).toISOString(), lastAt: nowIso(), lastOk: true, lastError: '', pauseUntil: null, seen: seenIds.slice(-400), imported: (prev.imported || 0) + added.length };
    });
    if (added.length) {
      const s1 = await readStore();
      const ownerDiff = (() => { const ow = String(ownerInbox(s1) || '').toLowerCase(); return ow && ow !== String(creds.user).toLowerCase() ? ow : ''; })();
      for (const { msg, client } of added) {
        if (msg.from !== 'client') continue;
        await pushAdmin({ title: client.name, body: 'By email: ' + (msg.text || 'Sent an attachment'), url: `/admin?portal=${client.id}&chat=1`, tag: `chat-${client.id}` }, client.id).catch(() => {});
        // the client's reply landed in the studio Gmail; if the owner reads a different inbox, tell them there too
        if (ownerDiff) await mailOwner(s1, originReq(), { subject: `Chat with ${client.name}`, thread: chatThread(client, 'owner'), replyTo: client.email, title: `${escHtml(client.name)} replied by email`, lines: [escHtml(msg.text.slice(0, 600)).replace(/\n/g, '<br />')] });
      }
    }
    return { imported: added.length };
  }
  if (!IS_VERCEL && MAIL_SYNC_ON) {
    const mt0 = setTimeout(() => { syncMail(); }, 20000); if (mt0.unref) mt0.unref();
    const mt = setInterval(() => { syncMail(); }, 60000); if (mt.unref) mt.unref();
  }
  // on Vercel nothing runs in the background, so opening admin screens or the client app checks instead
  const mailNudge = (req, budgetMs) => (req && (mailOrigin = originOf(req) || mailOrigin), IS_VERCEL ? syncMail({ budgetMs: budgetMs || 6000 }) : (syncMail(), Promise.resolve()));
  const learnedOf = (s) => ((s.assistant && Array.isArray(s.assistant.learned)) ? s.assistant.learned : []);
  function saveLearned(s, item) {
    s.assistant = s.assistant && typeof s.assistant === 'object' ? s.assistant : {};
    const list = learnedOf(s).filter((L) => L.key !== item.key);
    list.push({ id: newId(), phrase: clean(item.phrase, 160), key: clean(item.key, 300), intent: clean(item.intent, 40), at: nowIso() });
    s.assistant.learned = list.slice(-300);
  }
  app.post('/api/portal-admin/assistant', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const text = cleanText(b.text, 2000);
    const ctx = b.ctx && typeof b.ctx === 'object' ? JSON.parse(JSON.stringify(b.ctx).slice(0, 8000)) : {};
    const s = await readStore();
    await require('./assistant-learn.js').ready().catch(() => {});
    const world = assistantWorld(s);
    // the team side first: "I'm busy", "tell the HR to work on this", "how is the team doing" (then any client part goes to the brain)
    const tm = d.hooks && d.hooks.teamAssist ? await d.hooks.teamAssist(text, s, ctx, world.clients.map((c) => c.name)).catch((e) => { console.error('team assistant:', e.message); return null; }) : null;
    if (tm) {
      let next = { ...ctx, lastTopic: tm.topic || ctx.lastTopic }; delete next.pending; const extra = {}; const texts = [tm.text];
      for (const r0 of tm.rest) {
        const o = brain.respond(r0.text, world, next, learnedOf(s)); next = { ...o.ctx, lastTopic: next.lastTopic };
        if (o.reply.intent && !['unknown', 'confused'].includes(o.reply.intent)) { texts.push(o.reply.text + (o.reply.intent === 'overview' && d.hooks.teamSummary ? '\n\n' + d.hooks.teamSummary(s) : '')); ['confirm', 'cards', 'buttons', 'chips', 'clarify'].forEach((k) => { if (o.reply[k] && !extra[k]) extra[k] = o.reply[k]; }); }
        else if (r0.overview && d.hooks.teamSummary) texts.push(d.hooks.teamSummary(s));
      }
      return res.json({ reply: { text: texts.join('\n\n'), intent: tm.intent, teamCards: tm.cards && tm.cards.length ? tm.cards : undefined, ...extra }, ctx: next });
    }
    const out = brain.respond(text, world, ctx, learnedOf(s));
    const r = out.reply;
    if (r.intent === 'overview' && d.hooks && d.hooks.teamSummary) { const ts = d.hooks.teamSummary(s); if (ts) r.text += '\n\n' + ts; }
    // remember what we just talked about, so "tell the HR to work on this" knows what "this" is
    { const k = out.ctx && out.ctx.clientId ? world.clients.find((c) => c.id === out.ctx.clientId) : null; const line = String(r.text || '').split('\n').find((x) => x.trim()) || '';
      if (out.ctx && r.intent && !['unknown', 'help', 'chitchat', 'laugh', 'how_are_you'].includes(r.intent)) out.ctx.lastTopic = ((k ? k.name + ': ' : '') + line).slice(0, 240); }
    if (r.learn && r.learn.key && brain.CATALOG[r.learn.intent]) await mutateStore((st) => { saveLearned(st, r.learn); });
    if (r.unlearn) await mutateStore((st) => { if (st.assistant && Array.isArray(st.assistant.learned)) st.assistant.learned = st.assistant.learned.filter((L) => L.id !== r.unlearn); });
    if (r.remember && clean(r.remember.text, 300)) {
      const item = { id: newId(), text: clean(r.remember.text, 300), at: r.remember.at && isFinite(Date.parse(r.remember.at)) ? new Date(r.remember.at).toISOString() : null, clientId: clean(r.remember.clientId, 60), createdAt: nowIso() };
      await mutateStore((st) => { const box = assistantBox(st); box.reminders = remindersOf(st).concat([item]).slice(-100); });
      r.reminderId = item.id;
    }
    if (r.clearReminders) await mutateStore((st) => { assistantBox(st).reminders = []; });
    delete r.learn; delete r.unlearn; delete r.remember; delete r.clearReminders;
    res.json(out);
  }));
  app.post('/api/portal-admin/assistant/teach', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const phrase = cleanText(b.phrase, 300); const intent = clean(b.intent, 40);
    if (!phrase || !brain.CATALOG[intent]) return res.status(400).json({ error: 'Pick what you meant first.' });
    const s0 = await readStore();
    const w = assistantWorld(s0);
    const f = brain.analyse(phrase, w.clients);
    const key = brain.learnKey(f);
    if (!key) return res.status(400).json({ error: 'That phrase is too short to learn.' });
    await mutateStore((st) => { saveLearned(st, { phrase, key, intent }); });
    const ctx = b.ctx && typeof b.ctx === 'object' ? b.ctx : {};
    // answer the original question the right way straight away
    const s = await readStore();
    const out = brain.respond(phrase, assistantWorld(s), Object.assign({}, ctx, { pending: null }), learnedOf(s));
    out.reply.text = `Got it, I will remember that. ${out.reply.text}`;
    res.json(out);
  }));
  app.get('/api/portal-admin/assistant/learned', requireAuth, wrap(async (req, res) => {
    const s = await readStore();
    res.json({ learned: learnedOf(s).slice().reverse().map((L) => ({ id: L.id, phrase: L.phrase, intent: L.intent, label: (brain.CATALOG[L.intent] || { label: L.intent }).label, at: L.at })), catalog: Object.keys(brain.CATALOG).map((k) => ({ intent: k, label: brain.CATALOG[k].label })) });
  }));
  app.delete('/api/portal-admin/assistant/reminders/:id', requireAuth, wrap(async (req, res) => {
    await mutateStore((st) => { if (st.assistant && Array.isArray(st.assistant.reminders)) st.assistant.reminders = st.assistant.reminders.filter((r) => r.id !== req.params.id); });
    res.json({ ok: true });
  }));
  // a tiny summary for the assistant button: the red count and the first suggestions
  app.get('/api/portal-admin/assistant/brief', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (IS_VERCEL) await checkReminders();
    await mailNudge(req);
    const s = await readStore(); const portal = P(s); const now = Date.now();
    const due = remindersOf(s).filter((r) => r.at && Date.parse(r.at) <= now);
    const waiting = portal.clients.filter((c) => { const ms = portal.messages.filter((m) => m.clientId === c.id && m.from !== 'system'); const last = ms[ms.length - 1]; return last && last.from === 'client' && !last.seenByAdmin; }).length;
    const calls = portal.calls.filter((k) => callState(k) === 'waiting').length;
    const chips = [];
    if (due.length) chips.push('Show my reminders');
    chips.push('What needs my attention?');
    if (waiting) chips.push('Who is waiting for my reply?');
    if (Object.keys(portal.growth || {}).some((id) => portal.growth[id] && Array.isArray(portal.growth[id].accounts) && portal.growth[id].accounts.length)) chips.push('Who is growing?');
    chips.push('What can you do?');
    res.json({ due: due.length, waiting, calls, count: due.length + waiting + calls, chips: chips.slice(0, 5) });
  }));
  app.delete('/api/portal-admin/assistant/learned/:id', requireAuth, wrap(async (req, res) => {
    await mutateStore((st) => { if (st.assistant && Array.isArray(st.assistant.learned)) st.assistant.learned = st.assistant.learned.filter((L) => L.id !== req.params.id); });
    res.json({ ok: true });
  }));

  // ---------- app notifications: turn on or off per device ----------
  async function keepClientSub(c, sub, old) {
    const s0 = await readStoreFresh();
    const x0 = P(s0).clients.find((k) => k.id === c.id);
    if (x0 && sameSub(x0.push, sub) && !old) return x0.push.length;
    let n = 0;
    await mutateStore((s) => {
      // one device belongs to one person: a phone that logged in as someone else before is moved over
      P(s).clients.forEach((x) => { if (x.id !== c.id && Array.isArray(x.push)) x.push = x.push.filter((p) => p.endpoint !== sub.endpoint); });
      s.adminPush = (s.adminPush || []).filter((p) => p.endpoint !== sub.endpoint);
      const x = P(s).clients.find((k) => k.id === c.id); if (!x) return;
      x.push = saveSub((x.push || []).filter((p) => !old || p.endpoint !== old), sub); n = x.push.length;
    });
    return n;
  }
  async function keepAdminSub(sub, old) {
    const s0 = await readStoreFresh();
    if (sameSub(s0.adminPush, sub) && !old) return s0.adminPush.length;
    let n = 0;
    await mutateStore((s) => {
      P(s).clients.forEach((x) => { if (Array.isArray(x.push)) x.push = x.push.filter((p) => p.endpoint !== sub.endpoint); });
      s.adminPush = (s.adminPush || []).filter((p) => !old || p.endpoint !== old);
      s.adminPush = saveSub(s.adminPush, sub).slice(-10); n = s.adminPush.length;
    });
    return n;
  }
  // a test notification to this one device, with the answer of the push service, so problems show up in plain words
  async function testSub(sub, who) {
    const s = await readStore();
    const r = await push.sendMany([sub], who === 'admin'
      ? { title: 'FD Studio', body: 'Notifications work on this device. Client messages and call requests will show up like this.', url: '/admin', tag: 'fd-test', ttl: 600 }
      : { title: 'First Digitals', body: 'Notifications work on this device. Replies, new work and live calls will show up like this.', url: '/my-project/', tag: 'fd-test', ttl: 600 }, s);
    return { ok: r.sent === 1, code: (r.codes || [])[0] || 0 };
  }
  app.post('/api/portal/push', requireClient(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    const n = await keepClientSub(req.portalClient, sub, String((req.body || {}).old || ''));
    res.json({ ok: true, devices: n });
  }));
  app.post('/api/portal/push/test', requireClient(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    await keepClientSub(req.portalClient, sub, '');
    res.json(await testSub(sub, 'client'));
  }));
  app.post('/api/portal/push/off', requireClient(async (req, res) => {
    const ep = String((req.body || {}).endpoint || '');
    await mutateStore((s) => { const x = P(s).clients.find((k) => k.id === req.portalClient.id); if (x && Array.isArray(x.push)) x.push = x.push.filter((p) => p.endpoint !== ep); });
    res.json({ ok: true });
  }));
  app.post('/api/portal-admin/push', requireAuth, wrap(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    const n = await keepAdminSub(sub, String((req.body || {}).old || ''));
    res.json({ ok: true, devices: n });
  }));
  app.post('/api/portal-admin/push/test', requireAuth, wrap(async (req, res) => {
    if (!push) return res.status(400).json({ error: 'Notifications are not available.' });
    const sub = push.cleanSubscription((req.body || {}).subscription, req.headers['user-agent']);
    if (!sub) return res.status(400).json({ error: 'This device could not be set up for notifications.' });
    await keepAdminSub(sub, '');
    res.json(await testSub(sub, 'admin'));
  }));
  app.post('/api/portal-admin/push/off', requireAuth, wrap(async (req, res) => {
    const ep = String((req.body || {}).endpoint || '');
    await mutateStore((s) => { s.adminPush = (s.adminPush || []).filter((p) => p.endpoint !== ep); });
    res.json({ ok: true });
  }));

  app.get('/api/portal-admin', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await mailNudge(req);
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
      if (portal.clients.some((c) => emailKey(c.email) === emailKey(email))) { err = 'A client space with this email already exists.'; return; }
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

  app.post('/api/portal-admin/clients/:id/project', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const kind = b.template === 'custom' ? 'custom' : 'golden';
    const weeks = kind === 'golden' ? GOLDEN_TEMPLATE.weeks : Math.min(Math.max(parseInt(b.weeks, 10) || 4, 1), 52);
    const days = kind === 'golden' ? GOLDEN_TEMPLATE.days : Math.min(Math.max(parseInt(b.days, 10) || weeks * 7, 1), 365);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || '')) ? b.startDate : new Date().toISOString().slice(0, 10);
    const items = kind === 'golden' ? goldenItems() : parseCustomItems(b.items, weeks);
    if (kind === 'custom' && !items.length) return res.status(400).json({ error: 'Add at least one deliverable.' });
    let err = ''; let out = null; let client = null; let store = null;
    await mutateStore((s) => {
      const portal = P(s);
      const c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return; }
      if (b.golden !== undefined) { c.golden = !!b.golden; if (c.golden) c.rating = 5; }
      closeFinished(portal, c.id);
      const running = portal.projects.some((x) => x.clientId === c.id && x.status === 'active');
      const ptitle = clean(b.title, 90) || (kind === 'golden' ? '30 day sprint' : 'Project');
      portal.projects.push({ id: newId(), clientId: c.id, title: ptitle, kind, startDate, days, weeks, status: 'active', items, weekNotes: {}, createdAt: nowIso() });
      if (running) portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'accepted', text: `New project added: ${ptitle}. Switch between your projects at the top of your Roadmap.`, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: true, seenByClient: false, ref: null });
      client = { ...c }; store = s; out = adminPayload(s);
    });
    if (err) return res.status(404).json({ error: err });
    let emailed = false;
    if (b.emailLink) {
      const r = await mailClient(store, req, client, {
        subject: 'Your project is ready', kicker: 'Your project space',
        title: `Hi ${escHtml(client.name.split(/\s+/)[0])}, your project is ready`,
        lines: ['Your roadmap is now in your project space. Track every delivery, approve work and talk to us there.'],
        button: 'Open my project'
      });
      emailed = r.ok;
    }
    res.json({ ...out, createdId: client.id, emailed });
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
        if (portal.clients.some((x) => x.id !== c.id && emailKey(x.email) === emailKey(e))) { err = 'Another client already uses this email.'; return null; }
        c.email = e;
      }
      if (b.whatsapp !== undefined) c.whatsapp = clean(b.whatsapp, 32);
      if (b.golden !== undefined) { c.golden = !!b.golden; if (c.golden) c.rating = 5; }
      if (b.rating !== undefined && !c.golden) c.rating = Math.min(Math.max(parseInt(b.rating, 10) || 0, 0), 5);
      if (b.disabled !== undefined) c.disabled = !!b.disabled;
      const p = clientProject(portal, c.id, b.projectId);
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
      portal.calls = portal.calls.filter((k) => k.clientId !== id);
      if (portal.growth) delete portal.growth[id];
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
      if (action === 'remove-password') { x.pwHash = ''; x.pwSetAt = null; }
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

  // change one roadmap piece (used by the assistant: "mark Ada's logo as delivered")
  app.post('/api/portal-admin/clients/:id/items/:itemId/status', requireAuth, wrap(async (req, res) => {
    const status = String((req.body || {}).status || ''); const notify = !!(req.body || {}).notify;
    if (!ITEM_STATUSES.includes(status) || status === 'changes') return res.status(400).json({ error: 'That status is not allowed here.' });
    let err = ''; let c = null; let it = null; let store = null; let changed = false;
    const out = await mutateStore((s) => {
      const portal = P(s);
      c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return null; }
      const p = projectOfItem(portal, c.id, req.params.itemId); if (!p) { err = 'That piece was not found. It may have been removed.'; return null; }
      it = (p.items || []).find((i) => i.id === req.params.itemId); if (!it) { err = 'That piece was not found. It may have been removed.'; return null; }
      if (it.status !== status) {
        changed = true; const at = nowIso();
        if (status === 'delivered') { it.deliveredAt = at; if (!it.firstDeliveredAt) it.firstDeliveredAt = at; it.approvedAt = null; }
        if (status === 'approved') { if (!it.firstDeliveredAt) it.firstDeliveredAt = it.deliveredAt || at; it.approvedAt = at; }
        it.status = status;
        if (status === 'delivered' && notify && it.link) {
          it.sentAt = at; it.sendCount = (it.sendCount || 0) + 1;
          portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'sent', text: `${it.title} is ready. Open it from your roadmap to approve it or ask for changes.`, voiceUrl: '', voiceSec: 0, at, seenByAdmin: true, seenByClient: false, ref: { projectId: p.id, projectTitle: p.title || 'Project', itemId: it.id, itemTitle: it.title, itemType: it.type, week: it.week } });
        }
      }
      store = s;
      return adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    let emailed = false; let pushed = 0;
    if (changed && status === 'delivered' && notify && c) {
      pushed = await pushClient(c, { title: `${it.title} is ready`, body: 'Open your roadmap to view, approve or ask for changes.', url: '/my-project/#roadmap', tag: 'fd-delivery' });
      const r = await mailClient(store, req, c, { subject: `${it.title} is ready for you`, kicker: 'New delivery', title: `${escHtml(it.title)} is ready`, lines: [escHtml(it.title), 'Open your roadmap to view, approve or ask for changes.'], button: 'View my roadmap' });
      emailed = !!r.ok;
    }
    res.json({ ...out, ok: true, changed, emailed, pushed, title: it.title, status });
  }));
  app.put('/api/portal-admin/clients/:id/items', requireAuth, wrap(async (req, res) => {
    const list = Array.isArray((req.body || {}).items) ? req.body.items : null;
    if (!list) return res.status(400).json({ error: 'Nothing to save.' });
    const notify = !!(req.body || {}).notify;
    const sendKeys = Array.isArray((req.body || {}).send) ? req.body.send.map(String).slice(0, 300) : [];
    const blank = list.findIndex((raw) => !clean(raw && raw.title, 90));
    if (blank >= 0) return res.status(400).json({ error: 'One item has no title yet. Give it a name, or remove it, then save.' });
    for (const k of sendKeys) {
      const raw = list.find((r) => String(r && (r.id || r.key)) === k);
      if (!raw) return res.status(400).json({ error: 'That item was not found. Save and try again.' });
      if (!/^https?:\/\//i.test(String(raw.link || '').trim())) return res.status(400).json({ error: `Paste the link for ${clean(raw.title, 90) || 'this item'} first, then send it.` });
    }
    let err = ''; let newlyDelivered = []; let sentNow = []; let c = null; let store = null;
    const out = await mutateStore((s) => {
      const portal = P(s);
      c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return null; }
      const p = clientProject(portal, c.id, (req.body || {}).projectId); if (!p) { err = 'No project found.'; return null; }
      const weeks = p.weeks || 4;
      const old = new Map((p.items || []).map((i) => [i.id, i]));
      const next = [];
      list.slice(0, 300).forEach((raw) => {
        const title = clean(raw && raw.title, 90); if (!title) return;
        const prev = raw.id && old.get(raw.id);
        const status = ITEM_STATUSES.includes(raw.status) ? raw.status : 'planned';
        const it = prev ? { ...prev } : { id: newId() };
        it.title = title;
        it.type = ITEM_TYPES.includes(raw.type) ? raw.type : (it.type || 'other');
        it.week = Math.min(Math.max(parseInt(raw.week, 10) || 1, 1), weeks);
        it.link = /^https?:\/\//i.test(String(raw.link || '').trim()) ? String(raw.link).trim().slice(0, 600) : '';
        it.note = cleanText(raw.note, 600);
        if (sendKeys.includes(String(raw.id || raw.key))) {
          // "Send to client": the link is ready, deliver it now (again if it was sent before)
          const at = nowIso();
          it.status = 'delivered'; it.deliveredAt = at; it.sentAt = at; it.approvedAt = null;
          if (!it.firstDeliveredAt) it.firstDeliveredAt = at;
          it.sendCount = (it.sendCount || 0) + 1;
          sentNow.push({ id: it.id, title: it.title, type: it.type, week: it.week, again: it.sendCount > 1 });
          next.push(it);
          return;
        }
        if (status === 'delivered' && it.status !== 'delivered') { it.deliveredAt = nowIso(); if (!it.firstDeliveredAt) it.firstDeliveredAt = it.deliveredAt; newlyDelivered.push(it.title); }
        if (status === 'approved' && !it.firstDeliveredAt) it.firstDeliveredAt = it.deliveredAt || nowIso();
        if (status === 'approved' && it.status !== 'approved') it.approvedAt = nowIso();
        if (status !== 'changes' && it.status === 'changes' && status !== 'approved') { /* keep the request text for history */ }
        it.status = status;
        next.push(it);
      });
      p.items = next;
      // a small note in the chat so the conversation about this piece starts in the right place
      sentNow.forEach((x) => {
        portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'sent', text: `${x.title} ${x.again ? 'was sent again' : 'is ready'}. Open it from your roadmap to approve it or ask for changes.`, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: true, seenByClient: false, ref: { projectId: p.id, projectTitle: p.title || 'Project', itemId: x.id, itemTitle: x.title, itemType: x.type, week: x.week } });
      });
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
    // items sent with the Send button always email the client; plain saves follow the checkbox
    newlyDelivered = sentNow.map((x) => x.title).concat(notify ? newlyDelivered : []);
    if (newlyDelivered.length && c) {
      await pushClient(c, { title: newlyDelivered.length === 1 ? `${newlyDelivered[0]} is ready` : `${newlyDelivered.length} new deliveries are ready`, body: 'Open your roadmap to view, approve or ask for changes.', url: '/my-project/#roadmap', tag: 'fd-delivery' });
      const r = await mailClient(store, req, c, {
        subject: newlyDelivered.length === 1 ? `${newlyDelivered[0]} is ready for you` : `${newlyDelivered.length} new deliveries are ready for you`,
        kicker: 'New delivery',
        title: newlyDelivered.length === 1 ? `${escHtml(newlyDelivered[0])} is ready` : `${newlyDelivered.length} new deliveries are ready`,
        lines: [newlyDelivered.map(escHtml).join(', '), 'Open your roadmap to view, approve or ask for changes.'],
        button: 'View my roadmap'
      });
      emailed = r.ok;
    }
    res.json({ ...out, emailed, sent: sentNow.map((x) => x.title), mailReady: out ? out.mailReady : false });
  }));

  app.post('/api/portal-admin/mail-sync', requireAuth, wrap(async (req, res) => {
    const r = await syncMail({ force: true, budgetMs: IS_VERCEL ? 8000 : 25000 });
    const s = await readStore(); const m = s.mailSync || {};
    res.json({ ...r, status: { on: MAIL_SYNC_ON, lastAt: m.lastAt || null, ok: !!m.lastOk, error: m.lastError || '', imported: m.imported || 0 } });
  }));
  app.get('/api/portal-admin/clients/:id/messages', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await mailNudge(req);
    presence.admin.set(req.params.id, Date.now());
    const s = await readStore();
    const list = P(s).messages.filter((m) => m.clientId === req.params.id).map((m) => (m.byName && m.by ? { ...publicMessage(m), byName: m.byName, bySkill: m.bySkill || '' } : publicMessage(m)));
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

  app.post('/api/portal-admin/upload-sign', requireAuth, wrap(async (req, res) => {
    if (HAS_CLOUDINARY) return res.json(signFor('first-digitals/client-space'));
    if (IS_VERCEL) return res.status(400).json({ error: 'Uploads are not switched on yet. Connect Cloudinary in Vercel.' });
    res.json({ mode: 'local' });
  }));
  app.post('/api/portal-admin/files', requireAuth, (req, res, next) => chatUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 10 MB. Videos can be up to 100 MB.' : (err.message || 'Upload failed.') });
    next();
  }), (req, res) => chatFileDone(req, res));

  app.post('/api/portal-admin/clients/:id/messages', requireAuth, wrap(async (req, res) => {
    const text = cleanText((req.body || {}).text, 4000);
    const notify = (req.body || {}).notify !== false;
    const file = cleanFile((req.body || {}).file);
    if ((req.body || {}).file && !file) return res.status(400).json({ error: 'That file could not be attached. Please upload it again.' });
    const voiceUrl = okMediaUrl((req.body || {}).voiceUrl); const voiceSec = Math.min(Math.max(Math.round(Number((req.body || {}).voiceSec) || 0), 0), 600); // Task 57: voice notes from the admin
    if (!text && !file && !voiceUrl) return res.status(400).json({ error: 'Write a message first.' });
    let msg = null; let c = null; let store = null;
    await mutateStore((s) => {
      c = P(s).clients.find((x) => x.id === req.params.id); if (!c) return;
      msg = { id: newId(), clientId: c.id, from: 'admin', text, voiceUrl, voiceSec, at: nowIso(), seenByAdmin: true, seenByClient: false, ref: makeRef(P(s), c.id, (req.body || {}).ref), ...(file ? { file } : {}) };
      P(s).messages.push(msg);
      P(s).messages.forEach((m) => { if (m.clientId === c.id && m.from !== 'admin') m.seenByAdmin = true; });
      c = { ...c }; store = s;
    });
    if (!msg) return res.status(404).json({ error: 'Client not found.' });
    let emailed = false;
    // the app notification always goes; the tick only decides about the email
    const pushed = pushClient(c, { title: 'First Digitals', body: msgGist(text, file, false, 'Sent you'), url: '/my-project/#messages', tag: 'fd-chat' });
    if (notify) {
      const r = await mailClient(store, req, c, {
        subject: 'Your chat with First Digitals',
        thread: chatThread(c, 'client'),
        kicker: 'New message',
        title: `Hi ${escHtml(c.name.split(/\s+/)[0])}, you have a new ${file && !text ? fileWord(file) : 'message'}`,
        lines: (msg.ref ? [`<strong>About:</strong> ${escHtml(refLabel(msg.ref))}`] : []).concat(text ? [escHtml(text.slice(0, 600)).replace(/\n/g, '<br />')] : []).concat(file ? [`<strong>Attached:</strong> ${escHtml(file.name)}. Open your project space to see it.`] : []).concat(earlierUnread(store, c, 'admin', msg.id)),
        button: 'Reply in my project space'
      });
      emailed = r.ok;
    }
    await pushed;
    res.json({ ok: true, message: publicMessage(msg), emailed });
  }));


  // ============================================================
  // LIVE CALLS (video straight between the two browsers)
  // The server only passes the connection details back and forth once (offer, answer),
  // keeps a history, the transcript from live captions and the AI summary.
  // ============================================================
  const CALL_RING_MS = 15 * 60 * 1000;
  const CALL_MAX_MS = 6 * 60 * 60 * 1000;
  function callState(k) {
    if (!k) return null;
    const age = Date.now() - Date.parse((k.status === 'ringing' && k.ringAt) || k.createdAt);
    if ((k.status === 'waiting' || k.status === 'ringing') && age > CALL_RING_MS) return 'missed';
    if (k.status === 'live' && Date.now() - Date.parse(k.startedAt || k.createdAt) > CALL_MAX_MS) return 'ended';
    return k.status;
  }
  function activeCall(portal, clientId) {
    const l = portal.calls.filter((k) => k.clientId === clientId);
    const k = l[l.length - 1];
    return k && ['waiting', 'ringing', 'live'].includes(callState(k)) ? k : null;
  }
  function clientCall(k) {
    if (!k) return null;
    const st = callState(k);
    return { id: k.id, status: st, startedBy: k.startedBy, offer: st === 'ringing' ? k.offer : null, createdAt: k.createdAt, startedAt: k.startedAt || null };
  }
  // relay addresses are pasted in many shapes: "relay1.expressturn.com:3478", "turn:host:3478", "turns:host:443?transport=tcp"
  function normIce(v, scheme) {
    const out = [];
    String(v || '').split(/[\s,;]+/).map((u) => u.trim()).filter(Boolean).slice(0, 8).forEach((u) => {
      u = u.replace(/^(https?|wss?):\/\//i, '').replace(/\/+$/, '');
      if (!/^(stun|stuns|turn|turns):/i.test(u)) {
        if (!/^([a-z0-9-]+\.)+[a-z0-9-]+(:\d{2,5})?(\?transport=(udp|tcp))?$/i.test(u)) return;
        u = `${scheme}:${u}`;
      }
      if (!/^(stun|stuns|turn|turns):[a-z0-9.\[\]:-]+(\?transport=(udp|tcp))?$/i.test(u)) return;
      if (scheme === 'turn' && !/^turns?:/i.test(u)) return;
      if (scheme === 'stun' && !/^stuns?:/i.test(u)) return;
      out.push(u);
      // plain turn on UDP is often blocked; the same server over TCP gets through more networks
      if (/^turn:/i.test(u) && !/\?transport=/i.test(u)) out.push(`${u}?transport=tcp`);
    });
    return [...new Set(out)];
  }
  // the studio's own ExpressTURN relay (free plan), so calls work from the first deploy.
  // Live call settings in admin, or TURN_URL / TURN_USERNAME / TURN_PASSWORD on the host, replace it.
  const BUILTIN_TURN = { url: 'free.expressturn.com:3478', user: '000000002113479504', pass: '0P7XM7nv0sF8M5pXhv8WARjZuU4=' };
  function relaySource(s) {
    const cfg = (s && s.callConfig) || {};
    if (cfg.turnUrl) return { url: cfg.turnUrl, user: cfg.turnUser || '', pass: cfg.turnPass || '', from: 'admin' };
    const env = (process.env.TURN_URL || '').trim();
    if (env) return { url: env, user: (process.env.TURN_USERNAME || '').trim(), pass: (process.env.TURN_PASSWORD || '').trim(), from: 'env' };
    return { ...BUILTIN_TURN, from: 'builtin' };
  }
  function relayConfig(s) {
    const r = relaySource(s);
    return r.url ? { urls: normIce(r.url, 'turn'), username: r.user, credential: r.pass } : null;
  }
  function iceServers(s) {
    const cfg = (s && s.callConfig) || {};
    const list = [];
    const stun = cfg.stunUrl && cfg.stunUrl !== 'stun:stun.l.google.com:19302' ? normIce(cfg.stunUrl, 'stun') : ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
    if (stun.length) list.push({ urls: stun });
    const r = relayConfig(s);
    if (r && r.urls.length) list.push(r);
    return list;
  }
  const okSdp = (v) => { const t = String(v || ''); return /^v=0\r?\n/.test(t) && t.length < 30000 ? t : ''; };
  function cleanLines(list, forceWho) {
    return (Array.isArray(list) ? list : []).slice(0, 3000).map((l) => ({
      who: forceWho || (l && l.who === 'admin' ? 'admin' : 'client'),
      text: clean(l && l.text, 500), at: /^\d{4}-\d{2}-\d{2}T/.test(String(l && l.at)) ? String(l.at).slice(0, 30) : nowIso()
    })).filter((l) => l.text);
  }
  function mergeLines(a, b) {
    const seen = new Set(); const out = [];
    a.concat(b).sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).forEach((l) => { const k = l.who + '|' + l.text.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push(l); });
    return out.slice(-3000);
  }
  function callSummaryFor(s, k) {
    const c = P(s).clients.find((x) => x.id === k.clientId);
    k.summary = insight.callSummary(k.transcript || [], c ? String(c.name || '').split(/\s+/)[0] : '', k.durationSec || 0);
  }
  function adminCall(k, withTranscript) {
    const o = { id: k.id, status: callState(k), startedBy: k.startedBy, createdAt: k.createdAt, startedAt: k.startedAt || null, endedAt: k.endedAt || null,
      durationSec: k.durationSec || 0, recordings: k.recordings || [], summary: k.summary || null, lines: (k.transcript || []).length, answer: k.status === 'live' ? (k.answer || null) : null };
    if (withTranscript) o.transcript = k.transcript || [];
    return o;
  }
  function sysMsg(portal, clientId, kind, text, extra) {
    const m = { id: newId(), clientId, from: 'system', kind, text, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: kind !== 'callreq', seenByClient: kind === 'callreq', ...(extra || {}) };
    portal.messages.push(m); return m;
  }
  const mins = (sec) => { const m = Math.round((sec || 0) / 60); return m < 1 ? 'under 1 min' : `${m} min`; };

  // ----- client side -----
  app.get('/api/portal/call', requireClient(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ call: clientCall(activeCall(P(req.portalStore), req.portalClient.id)), ice: iceServers(req.portalStore) });
  }));
  app.post('/api/portal/call/request', requireClient(async (req, res) => {
    const c = req.portalClient;
    if (limited('cr:' + c.id, 6, 60 * 60 * 1000)) return res.status(429).json({ error: 'You asked a few times already. Please wait for us to join.' });
    let k = null; let store = null; let fresh = false;
    await mutateStore((s) => {
      const portal = P(s);
      k = activeCall(portal, c.id);
      // asking to go live means they are not in a call, so an old one left open (closed tab) is closed first
      if (k && callState(k) === 'live') { k.status = 'ended'; k.endedAt = nowIso(); k.durationSec = Math.round((Date.parse(k.endedAt) - Date.parse(k.startedAt)) / 1000); k.offer = ''; k.answer = ''; k = null; }
      if (!k) {
        const p = clientProject(portal, c.id);
        k = { id: newId(), clientId: c.id, projectId: p ? p.id : null, startedBy: 'client', status: 'waiting', createdAt: nowIso() };
        portal.calls.push(k); fresh = true;
        sysMsg(portal, c.id, 'callreq', `${String(c.name).split(/\s+/)[0]} asked to go live.`, { callId: k.id });
        if (portal.calls.length > 1000) portal.calls = portal.calls.slice(-1000);
      }
      k = { ...k }; store = s;
    });
    if (fresh) await pushAdmin({ title: `${c.name} wants to go live`, body: 'Tap to join the live call. The request stays open for 15 minutes.', url: `/admin?portal=${c.id}&chat=1`, tag: `call-${c.id}`, urgent: true, ttl: 900 }, c.id, { always: true });
    if (fresh) await mailOwner(store, req, { subject: `${c.name} wants to go live now`, title: `${escHtml(c.name)} is waiting for you on a live call`, lines: ['Open Client Projects in admin, pick their space and press Join live call.', 'The request stays open for 15 minutes.'] });
    res.json({ ok: true, call: clientCall(k) });
  }));
  app.post('/api/portal/call/:id/answer', requireClient(async (req, res) => {
    const c = req.portalClient; const sdp = okSdp((req.body || {}).sdp); let err = ''; let out = null;
    if (!sdp) return res.status(400).json({ error: 'Could not connect. Please try again.' });
    await mutateStore((s) => {
      const k = P(s).calls.find((x) => x.id === req.params.id && x.clientId === c.id);
      if (!k || callState(k) !== 'ringing') { err = 'This call is no longer ringing.'; return; }
      k.answer = sdp; k.status = 'live'; k.startedAt = nowIso(); k.offer = k.offer || '';
      out = clientCall(k);
    });
    if (err) return res.status(409).json({ error: err });
    res.json({ ok: true, call: out });
  }));
  app.post('/api/portal/call/:id/decline', requireClient(async (req, res) => {
    const c = req.portalClient;
    await mutateStore((s) => {
      const k = P(s).calls.find((x) => x.id === req.params.id && x.clientId === c.id);
      if (k && ['waiting', 'ringing'].includes(callState(k))) { k.status = k.startedBy === 'client' ? 'cancelled' : 'declined'; k.endedAt = nowIso(); k.offer = ''; }
    });
    res.json({ ok: true });
  }));
  app.post('/api/portal/call/:id/end', requireClient(async (req, res) => {
    const c = req.portalClient; const lines = cleanLines((req.body || {}).lines, 'client');
    await mutateStore((s) => {
      const k = P(s).calls.find((x) => x.id === req.params.id && x.clientId === c.id); if (!k) return;
      if (lines.length) { k.transcript = mergeLines(k.transcript || [], lines); }
      if (callState(k) === 'live') { k.status = 'ended'; k.endedAt = nowIso(); k.durationSec = Math.round((Date.parse(k.endedAt) - Date.parse(k.startedAt)) / 1000); k.offer = ''; k.answer = ''; }
      if (k.transcript && k.transcript.length) callSummaryFor(s, k);
    });
    res.json({ ok: true });
  }));

  // ----- admin side -----
  app.get('/api/portal-admin/clients/:id/calls', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore(); const portal = P(s);
    const list = portal.calls.filter((k) => k.clientId === req.params.id);
    const act = activeCall(portal, req.params.id);
    res.json({ active: act ? adminCall(act) : null, history: list.slice(-20).reverse().map((k) => adminCall(k, req.query.full === k.id)), ice: iceServers(s) });
  }));
  app.post('/api/portal-admin/clients/:id/calls', requireAuth, wrap(async (req, res) => {
    const sdp = okSdp((req.body || {}).sdp); const notify = (req.body || {}).notify !== false;
    if (!sdp) return res.status(400).json({ error: 'Could not start the call. Please try again.' });
    let k = null; let c = null; let store = null; let err = ''; let isNew = false;
    await mutateStore((s) => {
      const portal = P(s);
      c = portal.clients.find((x) => x.id === req.params.id); if (!c) { err = 'Client not found.'; return; }
      k = activeCall(portal, c.id);
      if (k && callState(k) === 'live') { k.status = 'ended'; k.endedAt = nowIso(); k.durationSec = Math.round((Date.parse(k.endedAt) - Date.parse(k.startedAt)) / 1000); k = null; }
      if (k) { k.offer = sdp; k.status = 'ringing'; k.answer = ''; k.ringAt = nowIso(); }
      else {
        const p = clientProject(portal, c.id);
        k = { id: newId(), clientId: c.id, projectId: p ? p.id : null, startedBy: 'admin', status: 'ringing', offer: sdp, createdAt: nowIso(), ringAt: nowIso() };
        portal.calls.push(k); isNew = true;
      }
      k = { ...k }; c = { ...c }; store = s;
    });
    if (err) return res.status(404).json({ error: err });
    let emailed = false;
    if (isNew || k.startedBy === 'admin') await pushClient(c, { title: 'First Digitals is live now', body: 'Tap to join the live call.', url: '/my-project/#messages', tag: 'fd-call', urgent: true, ttl: 900 }, { always: true });
    if (notify && (isNew || k.startedBy === 'admin')) {
      const r = await mailClient(store, req, c, {
        subject: 'We are live now, join the call', kicker: 'Live call',
        title: `Hi ${escHtml(c.name.split(/\s+/)[0])}, we are waiting for you on a live call`,
        lines: ['Tap the button to open your project space, then press Join live call. Use Chrome or Safari for the best result.'],
        button: 'Join live call'
      });
      emailed = r.ok;
    }
    res.json({ ok: true, call: adminCall(k), emailed });
  }));
  app.get('/api/portal-admin/calls/:callId', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore(); const k = P(s).calls.find((x) => x.id === req.params.callId);
    if (!k) return res.status(404).json({ error: 'Call not found.' });
    res.json({ call: adminCall(k, req.query.full === '1') });
  }));
  app.post('/api/portal-admin/calls/:callId/end', requireAuth, wrap(async (req, res) => {
    const lines = cleanLines((req.body || {}).lines); let out = null;
    await mutateStore((s) => {
      const portal = P(s); const k = portal.calls.find((x) => x.id === req.params.callId); if (!k) return;
      const st = callState(k);
      if (st === 'live') {
        k.status = 'ended'; k.endedAt = nowIso();
        k.durationSec = Math.min(Math.max(parseInt((req.body || {}).durationSec, 10) || Math.round((Date.parse(k.endedAt) - Date.parse(k.startedAt)) / 1000), 0), 6 * 3600);
      } else if (st === 'waiting' || st === 'ringing') { k.status = 'missed'; k.endedAt = nowIso(); }
      k.offer = ''; k.answer = '';
      if (lines.length) k.transcript = mergeLines(k.transcript || [], lines);
      if (k.startedAt && !k.loggedMsg) { k.loggedMsg = true; sysMsg(portal, k.clientId, 'call', `Live call · ${mins(k.durationSec)}`, { callId: k.id }); }
      if (k.transcript && k.transcript.length) callSummaryFor(s, k);
      out = adminCall(k, true);
    });
    if (!out) return res.status(404).json({ error: 'Call not found.' });
    res.json({ ok: true, call: out });
  }));
  // a part of the recording was uploaded (Cloudinary or this server); it shows in their chat too
  app.post('/api/portal-admin/calls/:callId/recording', requireAuth, wrap(async (req, res) => {
    const url = String((req.body || {}).url || '').trim();
    const okUrl = /^\/uploads\/[a-z0-9_-]+\.(webm|mp4|mkv|mov)$/i.test(url) || (HAS_CLOUDINARY && url.startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/`));
    if (!okUrl) return res.status(400).json({ error: 'That recording link is not valid.' });
    const part = Math.min(Math.max(parseInt((req.body || {}).part, 10) || 1, 1), 99);
    const sec = Math.min(Math.max(parseInt((req.body || {}).sec, 10) || 0, 0), 6 * 3600);
    let out = null;
    await mutateStore((s) => {
      const portal = P(s); const k = portal.calls.find((x) => x.id === req.params.callId); if (!k) return;
      k.recordings = (k.recordings || []).filter((r) => r.part !== part).concat([{ url: url.slice(0, 500), part, sec, at: nowIso() }]).sort((a, b) => a.part - b.part);
      sysMsg(portal, k.clientId, 'recording', `Call recording${k.recordings.length > 1 || part > 1 ? `, part ${part}` : ''}`, { callId: k.id, link: url.slice(0, 500) });
      out = adminCall(k);
    });
    if (!out) return res.status(404).json({ error: 'Call not found.' });
    res.json({ ok: true, call: out });
  }));
  app.put('/api/portal-admin/call-config', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const turn = normIce(b.turnUrl, 'turn').filter((u) => !/\?transport=tcp$/.test(u) || !normIce(b.turnUrl, 'turn').includes(u.replace(/\?transport=tcp$/, '')));
    const typed = String(b.turnUrl || '').split(/[\s,;]+/).filter(Boolean);
    if (typed.length && typed.some((t) => !normIce(t, 'turn').length)) return res.status(400).json({ error: 'That relay address does not look right. Paste it like relay1.expressturn.com:3478' });
    if (String(b.stunUrl || '').split(/[\s,;]+/).filter(Boolean).some((t) => !normIce(t, 'stun').length)) return res.status(400).json({ error: 'That STUN address does not look right. Leave it empty to use the free default.' });
    if (String(b.turnUrl || '').trim() && !turn.length) return res.status(400).json({ error: 'That relay address does not look right. Paste it like relay1.expressturn.com:3478' });
    if (turn.length && (!clean(b.turnUser, 120) || !String(b.turnPass || '').trim())) return res.status(400).json({ error: 'Add the relay username and password too.' });
    await mutateStore((s) => {
      s.callConfig = { stunUrl: normIce(b.stunUrl, 'stun').join(' ').slice(0, 400), turnUrl: turn.join(' ').slice(0, 400), turnUser: clean(b.turnUser, 120), turnPass: String(b.turnPass || '').trim().slice(0, 200) };
    });
    const s = await readStore();
    res.json({ ok: true, callConfig: s.callConfig, ice: iceServers(s) });
  }));

  // ---------- project requests (admin) ----------
  app.post('/api/portal-admin/requests/:id/accept', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const weeks = Math.min(Math.max(parseInt(b.weeks, 10) || 4, 1), 52);
    const days = Math.min(Math.max(parseInt(b.days, 10) || weeks * 7, 1), 365);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate || '')) ? b.startDate : new Date().toISOString().slice(0, 10);
    const items = parseCustomItems(b.items, weeks);
    if (!items.length) return res.status(400).json({ error: 'Add at least one deliverable.' });
    let err = ''; let out = null; let client = null; let store = null; let isNew = false; let fromLead = false;
    await mutateStore((s) => {
      const portal = P(s);
      const r = portal.requests.find((x) => x.id === req.params.id); if (!r) { err = 'Request not found.'; return; }
      if (r.status === 'accepted') { err = 'This request was already accepted.'; return; }
      let c = portal.clients.find((x) => x.id === r.clientId) || portal.clients.find((x) => emailKey(x.email) === emailKey(r.email));
      if (!c) {
        isNew = true;
        c = { id: newId(), name: clean(b.name, 80) || r.name, email: r.email, whatsapp: r.whatsapp || '', avatar: '', golden: !!b.golden, rating: b.golden ? 5 : Math.min(Math.max(parseInt(b.rating, 10) || 0, 0), 5), claimId: null, loginVersion: 1, linkNonce: crypto.randomBytes(9).toString('hex'), codeHash: '', createdAt: nowIso() };
        portal.clients.push(c);
      }
      // the new project runs next to any unfinished one; finished and confirmed projects move to Earlier projects
      closeFinished(portal, c.id);
      portal.projects.push({ id: newId(), clientId: c.id, title: clean(b.title, 90) || 'Project', kind: 'custom', startDate, days, weeks, status: 'active', items, weekNotes: {}, createdAt: nowIso(), requestId: r.id });
      r.status = 'accepted'; r.decidedAt = nowIso(); r.clientId = c.id;
      const wasLead = !!c.lead; fromLead = wasLead; delete c.lead;
      portal.messages.push({ id: newId(), clientId: c.id, from: 'system', kind: 'accepted', text: wasLead ? 'Request accepted. Your roadmap is ready.' : (portal.projects.filter((x) => x.clientId === c.id && x.status === 'active').length > 1 ? 'New project added. Switch between your projects at the top of your Roadmap.' : 'New project added to your roadmap.'), voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: true, seenByClient: false, ref: null });
      client = { ...c }; store = s;
      out = adminPayload(s);
    });
    if (err) return res.status(400).json({ error: err });
    let emailed = false;
    if (b.emailLink) {
      const r = await mailClient(store, req, client, {
        subject: isNew ? 'Your First Digitals project space is ready' : fromLead ? 'Your project roadmap is ready' : 'Your new project is ready',
        kicker: 'Your project space',
        title: `Hi ${escHtml(client.name.split(/\s+/)[0])}, your ${isNew ? 'project space is' : fromLead ? 'roadmap is' : 'new project is'} ready`,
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

  // ---------- growth tracking (profile links read once a day, plus typed-in numbers) ----------
  function growthReportFor(s, clientId) {
    const portal = P(s); const g = growth.of(portal, clientId); const p = clientProject(portal, clientId);
    return growthAi.report(g, { projectStart: p && p.startDate, items: p ? p.items : [] });
  }
  function growthAdminView(s, clientId) {
    const portal = P(s); const g = growth.of(portal, clientId);
    const accounts = g.accounts.map((a) => {
      const mine = g.snaps.filter((x) => x.a === a.id).sort((x, y) => (x.d < y.d ? -1 : 1));
      return { ...a, kind: (growth.PLATFORMS[a.platform] || {}).kind, label: (growth.PLATFORMS[a.platform] || {}).label, last: mine[mine.length - 1] || null, days: mine.length,
        manual: mine.filter((x) => x.src !== 'auto').slice(-8).reverse(),
        logged: ((g.posts || {})[a.id] || []).filter((x) => x.manual).slice(0, 12).map((x) => ({ id: x.id, at: x.at, u: x.u, t: x.t, h: x.h[x.h.length - 1] || [] })),
        autoPosts: ((g.posts || {})[a.id] || []).filter((x) => !x.manual).length, periods: g.periods.filter((x) => x.a === a.id).sort((x, y) => (x.to < y.to ? 1 : -1)).slice(0, 12) };
    });
    return { accounts, fields: growth.FIELDS, platforms: growth.PLATFORMS, report: growthReportFor(s, clientId), today: growth.dayKey(), tzMin: growth.TZ_MIN };
  }
  const growthBusy = new Set();
  // read a list of accounts (a few at a time, within a time budget), then save all results in ONE write
  async function refreshGrowth(list, budgetMs) {
    const t0 = Date.now(); const results = []; let i = 0;
    const todo = list.filter((x) => !growthBusy.has(x.acc.id)); todo.forEach((x) => growthBusy.add(x.acc.id));
    if (todo.some((x) => x.acc.platform === 'youtube')) {
      try { const s0 = await readStore(); todo.forEach((x) => { if (x.acc.platform !== 'youtube') return; const lib = (growth.of(P(s0), x.clientId).posts || {})[x.acc.id] || []; x.acc = { ...x.acc, _exact: lib.filter((p) => !p.approx).map((p) => p.id) }; }); } catch (_) {}
    }
    async function worker() {
      while (i < todo.length && Date.now() - t0 < budgetMs - 1500) {
        const x = todo[i++];
        try { const r = await Promise.race([growth.readAccount(x.acc), new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('The page took too long to answer. It will try again later.'), { soft: true })), Math.max(2500, budgetMs - (Date.now() - t0) - 500)))]); results.push({ ...x, ok: true, r }); }
        catch (e) { results.push({ ...x, ok: false, err: e && e.soft ? e.message : 'Could not read the page this time. It will try again later.' }); }
      }
    }
    try {
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (!results.length) return 0;
      await mutateStore((s) => {
        const portal = P(s);
        results.forEach((x) => {
          const g = growth.of(portal, x.clientId); const a = g.accounts.find((k) => k.id === x.acc.id); if (!a) return;
          a.lastCheckAt = nowIso();
          if (x.ok) {
            a.lastOkAt = a.lastCheckAt; a.error = ''; a.fails = 0;
            const info = x.r.info || {};
            if (info.name) a.name = clean(info.name, 80); if (info.avatar) a.avatar = String(info.avatar).slice(0, 500);
            if (info.channelId) a.channelId = info.channelId; if (info.handle && !a.handle) a.handle = clean(info.handle, 60);
            const m = {}; Object.keys(x.r.m || {}).forEach((k) => { if (x.r.m[k] != null && isFinite(x.r.m[k])) m[k] = x.r.m[k]; });
            if (Object.keys(m).length) growth.putSnap(g, a.id, m, 'auto');
            if (x.r.recent && x.r.recent.length) { g.recent[a.id] = x.r.recent; growth.putPosts(g, a.id, x.r.recent); }
          } else { a.error = x.err; a.fails = (a.fails || 0) + 1; }
        });
      });
      return results.length;
    } finally { todo.forEach((x) => growthBusy.delete(x.acc.id)); }
  }
  function staleGrowth(s, hours, clientId) {
    const portal = P(s); const out = []; const cut = Date.now() - hours * 3600000;
    Object.keys(portal.growth || {}).forEach((cid) => {
      if (clientId && cid !== clientId) return;
      if (!portal.clients.some((c) => c.id === cid)) return;
      growth.of(portal, cid).accounts.forEach((a) => {
        if (!a.auto) return;
        const last = Date.parse(a.lastCheckAt || 0) || 0;
        // after repeated failures, wait longer between tries
        const wait = a.fails >= 3 ? Math.min(72, hours * Math.pow(2, Math.min(a.fails - 2, 2))) * 3600000 : 0;
        if (last < cut && (!wait || Date.now() - last > wait)) out.push({ clientId: cid, acc: a, last });
      });
    });
    return out.sort((a, b) => a.last - b.last);
  }
  app.get('/api/portal-admin/clients/:id/growth', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let s = await readStore();
    if (!P(s).clients.some((c) => c.id === req.params.id)) return res.status(404).json({ error: 'Client not found.' });
    const stale = staleGrowth(s, 20, req.params.id);
    if (stale.length) { await refreshGrowth(stale, 8000); s = await readStoreFresh(); }
    res.json(growthAdminView(s, req.params.id));
  }));
  app.post('/api/portal-admin/clients/:id/growth/accounts', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; const cid = req.params.id;
    let acc;
    if (b.platform === 'fbads' || b.platform === 'web') {
      acc = { id: newId(), platform: b.platform, url: clean(b.url, 300), name: clean(b.name, 80) || growth.PLATFORMS[b.platform].label, handle: '', auto: false, currency: b.platform === 'fbads' ? (clean(b.currency, 4) || '₦') : undefined, addedAt: nowIso() };
    } else {
      const d = growth.detect(b.url);
      if (!d) return res.status(400).json({ error: 'Paste a full profile link from YouTube, TikTok, LinkedIn, Instagram, Facebook or X.' });
      acc = { id: newId(), platform: d.platform, url: d.url, handle: d.handle || '', name: '', auto: !!growth.PLATFORMS[d.platform].auto, addedAt: nowIso() };
      const s0 = await readStore(); const g0 = growth.of(P(s0), cid);
      if (!P(s0).clients.some((c) => c.id === cid)) return res.status(404).json({ error: 'Client not found.' });
      if (!d.video && g0.accounts.some((a) => a.platform === d.platform && a.url.toLowerCase() === d.url.toLowerCase())) return res.status(400).json({ error: 'That link is already being tracked.' });
    }
    await mutateStore((s) => { if (!P(s).clients.some((c) => c.id === cid)) return; growth.of(P(s), cid).accounts.push(acc); });
    let msg = '';
    if (growth.PLATFORMS[acc.platform].kind === 'audience') {
      // first reading now; Instagram, Facebook and X stay on typed-in numbers if their page hides the numbers
      const tryAcc = { ...acc };
      await refreshGrowth([{ clientId: cid, acc: tryAcc }], 12000);
      const s1 = await readStoreFresh(); const a1 = growth.of(P(s1), cid).accounts.find((a) => a.id === acc.id);
      if (a1 && !a1.lastOkAt && !growth.PLATFORMS[acc.platform].auto) {
        await mutateStore((s) => { const a = growth.of(P(s), cid).accounts.find((k) => k.id === acc.id); if (a) { a.auto = false; a.error = ''; } });
        msg = `${growth.PLATFORMS[acc.platform].label} hides its numbers from websites, so type them in with Add numbers (about once a week).`;
      } else if (a1 && a1.lastOkAt) { if (!growth.PLATFORMS[acc.platform].auto) await mutateStore((s) => { const a = growth.of(P(s), cid).accounts.find((k) => k.id === acc.id); if (a) a.auto = true; }); msg = 'Added. It will be checked every day.'; }
      else msg = a1 && a1.error ? `Added, but the first reading did not work: ${a1.error}` : 'Added.';
    } else msg = 'Added. Now add the numbers for a week or a month.';
    const s2 = await readStoreFresh();
    res.json({ ...growthAdminView(s2, cid), message: msg });
  }));
  app.post('/api/portal-admin/clients/:id/growth/accounts/:aid/check', requireAuth, wrap(async (req, res) => {
    const s0 = await readStore(); const a = growth.of(P(s0), req.params.id).accounts.find((k) => k.id === req.params.aid);
    if (!a) return res.status(404).json({ error: 'Not found.' });
    await refreshGrowth([{ clientId: req.params.id, acc: { ...a, fails: 0 } }], 12000);
    const s = await readStoreFresh(); const a2 = growth.of(P(s), req.params.id).accounts.find((k) => k.id === req.params.aid);
    res.json({ ...growthAdminView(s, req.params.id), message: a2 && a2.error ? a2.error : 'Checked just now.' });
  }));
  app.delete('/api/portal-admin/clients/:id/growth/accounts/:aid', requireAuth, wrap(async (req, res) => {
    const aid = req.params.aid;
    await mutateStore((s) => { const g = growth.of(P(s), req.params.id); g.accounts = g.accounts.filter((a) => a.id !== aid); g.snaps = g.snaps.filter((x) => x.a !== aid); g.periods = g.periods.filter((x) => x.a !== aid); delete g.recent[aid]; delete g.posts[aid]; });
    res.json(growthAdminView(await readStoreFresh(), req.params.id));
  }));
  app.post('/api/portal-admin/clients/:id/growth/accounts/:aid/numbers', requireAuth, wrap(async (req, res) => {
    const b = req.body || {}; let err = '';
    const okDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !isNaN(Date.parse(d)) && d <= growth.dayKey(Date.now() + 86400000);
    await mutateStore((s) => {
      const g = growth.of(P(s), req.params.id); const a = g.accounts.find((k) => k.id === req.params.aid); if (!a) { err = 'Not found.'; return; }
      const m = growth.cleanMetrics(a.platform, b.m || {});
      if (!Object.keys(m).length) { err = 'Type at least one number.'; return; }
      const kind = growth.PLATFORMS[a.platform].kind;
      if (kind === 'audience') {
        const day = okDay(b.date) ? b.date : growth.dayKey();
        growth.putSnap(g, a.id, m, 'manual', day);
      } else {
        if (!okDay(b.from) || !okDay(b.to) || b.from > b.to) { err = 'Pick the start and end dates of the period.'; return; }
        if (b.currency && a.platform === 'fbads') a.currency = clean(b.currency, 4);
        g.periods = g.periods.filter((x) => !(x.a === a.id && x.from === b.from && x.to === b.to));
        g.periods.push({ id: newId(), a: a.id, from: b.from, to: b.to, m, note: clean(b.note, 80), at: nowIso() });
      }
    });
    if (err) return res.status(400).json({ error: err });
    res.json({ ...growthAdminView(await readStoreFresh(), req.params.id), message: 'Saved.' });
  }));
  app.post('/api/portal-admin/clients/:id/growth/accounts/:aid/posts', requireAuth, wrap(async (req, res) => {
    let err = '';
    await mutateStore((s) => {
      const g = growth.of(P(s), req.params.id); const a = g.accounts.find((k) => k.id === req.params.aid);
      if (!a || (growth.PLATFORMS[a.platform] || {}).kind !== 'audience') { err = 'Not found.'; return; }
      err = growth.addManualPost(g, a.id, req.body || {});
    });
    if (err) return res.status(400).json({ error: err });
    res.json({ ...growthAdminView(await readStoreFresh(), req.params.id), message: 'Post saved.' });
  }));
  app.delete('/api/portal-admin/clients/:id/growth/accounts/:aid/posts/:pid', requireAuth, wrap(async (req, res) => {
    await mutateStore((s) => { const g = growth.of(P(s), req.params.id); const l = g.posts[req.params.aid]; if (Array.isArray(l)) g.posts[req.params.aid] = l.filter((x) => !(x.manual && x.id === req.params.pid)); });
    res.json(growthAdminView(await readStoreFresh(), req.params.id));
  }));
  app.delete('/api/portal-admin/clients/:id/growth/accounts/:aid/numbers/:key', requireAuth, wrap(async (req, res) => {
    const k = req.params.key;
    await mutateStore((s) => {
      const g = growth.of(P(s), req.params.id);
      g.periods = g.periods.filter((x) => !(x.a === req.params.aid && x.id === k));
      g.snaps = g.snaps.filter((x) => !(x.a === req.params.aid && x.d === k && x.src !== 'auto'));
    });
    res.json(growthAdminView(await readStoreFresh(), req.params.id));
  }));
  app.get('/api/portal/growth', requireClient(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cid = req.portalClient.id; let s = req.portalStore;
    const stale = staleGrowth(s, 20, cid);
    if (stale.length) { await refreshGrowth(stale, 7000); s = await readStoreFresh(); }
    const rep = growthReportFor(s, cid);
    rep.parts.forEach((x) => { if (x.status) x.status.error = ''; }); // check problems are for the team only
    res.json({ growth: rep });
  }));
  // once a day (Vercel Cron, see vercel.json); also safe to call by hand
  app.get('/api/cron/growth', wrap(async (req, res) => {
    const secret = (process.env.CRON_SECRET || '').trim();
    if (secret ? req.headers.authorization !== `Bearer ${secret}` : !(req.headers['x-vercel-cron'] || /vercel-cron/i.test(req.headers['user-agent'] || ''))) return res.status(401).json({ error: 'Not allowed.' });
    const s = await readStore();
    // Vercel may stop a function early, so read in a short burst there; opening a report catches up the rest
    const mail = await syncMail({ force: true, budgetMs: IS_VERCEL ? 6000 : 25000 });
    const n = await refreshGrowth(staleGrowth(s, 20), IS_VERCEL ? 9000 : 50000);
    res.json({ ok: true, checked: n, mail });
  }));
  // a server that stays on (Render, your own computer) checks by itself every hour
  if (!IS_VERCEL && process.env.GROWTH_AUTO !== '0') {
    const tick = async () => { try { const s = await readStore(); const list = staleGrowth(s, 23); if (list.length) await refreshGrowth(list, 60000); } catch (_) {} };
    const t0 = setTimeout(tick, 45000); if (t0.unref) t0.unref();
    const iv = setInterval(tick, 3600000); if (iv.unref) iv.unref();
  }

  // ---------- FD Team (workers app) uses the same client spaces ----------
  async function notifyDelivered(store, req, c, it) {
    const pushed = await pushClient(c, { title: `${it.title} is ready`, body: 'Open your roadmap to view, approve or ask for changes.', url: '/my-project/#roadmap', tag: 'fd-delivery' });
    const r = await mailClient(store, req, c, { subject: `${it.title} is ready for you`, kicker: 'New delivery', title: `${escHtml(it.title)} is ready`, lines: [escHtml(it.title), 'Open your roadmap to view, approve or ask for changes.'], button: 'View my roadmap' });
    return { pushed, emailed: !!r.ok };
  }
  async function notifyChat(store, req, c, msg) {
    const pushed = pushClient(c, { title: 'First Digitals', body: msgGist(msg.text, msg.file, msg.voiceUrl, 'Sent you'), url: '/my-project/#messages', tag: 'fd-chat' });
    const r = await mailClient(store, req, c, {
      subject: 'Your chat with First Digitals', thread: chatThread(c, 'client'), kicker: 'New message',
      title: `Hi ${escHtml(String(c.name || '').split(/\s+/)[0])}, you have a new ${msg.file && !msg.text ? fileWord(msg.file) : msg.voiceUrl && !msg.text ? 'voice note' : 'message'}`,
      lines: (msg.ref ? [`<strong>About:</strong> ${escHtml(refLabel(msg.ref))}`] : []).concat(msg.text ? [escHtml(msg.text.slice(0, 600)).replace(/\n/g, '<br />')] : []).concat(msg.file ? [`<strong>Attached:</strong> ${escHtml(msg.file.name)}. Open your project space to see it.`] : []).concat(msg.voiceUrl && !msg.text ? ['Open your project space to listen.'] : []),
      button: 'Reply in my project space'
    });
    await pushed; return { emailed: !!r.ok };
  }
  if (typeof d.expose === 'function') d.expose({ P, nowIso, clean, cleanText, hashPw, checkPw, safeEq, cookies, originOf, ipOf, limited, publicProject, projectStats, projectOfItem, clientProject, liveProjects,
    publicAvatars, okMediaUrl, okAdminImageUrl, cleanFile, chatUpload, chatFileDone, portalUpload, signFor, makeRef, refLabel, fileWord, msgGist, mailTo, simpleEmail, pushAdmin, pushClient, notifyDelivered, notifyChat, emailKey, presence, iceServers, currentClient });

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
