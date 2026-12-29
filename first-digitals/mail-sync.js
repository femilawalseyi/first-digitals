'use strict';
// ============================================================
// Gmail two-way sync (read only, no outside service).
// Logs into the studio Gmail over IMAP with the same App Password used for sending,
// looks at new mail in the Inbox (client replies) and in Sent Mail (replies the owner
// wrote in Gmail), and hands back clean text so the chats stay complete.
// Nothing is marked read, moved or deleted.
// ============================================================
const tls = require('tls');
const net = require('net');

const HOST = process.env.MAIL_IMAP_HOST || 'imap.gmail.com';
const PORT = parseInt(process.env.MAIL_IMAP_PORT || '993', 10);
const USE_TLS = process.env.MAIL_IMAP_TLS !== '0';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- a tiny IMAP client: one command at a time ----------
function connect(deadline, o) {
  // o (optional, Leads System inboxes): { host, port, tls } for a mailbox other than the studio Gmail
  return new Promise((resolve, reject) => {
    const left = Math.max(1000, deadline - Date.now());
    const host = (o && o.host) || HOST; const port = (o && o.port) || PORT; const useTls = o && o.tls != null ? !!o.tls : USE_TLS;
    const opts = { host, port, servername: net.isIP(host) ? undefined : host };
    const sock = useTls ? tls.connect(opts) : net.connect(opts);
    const conn = { sock, buf: '', tag: 0, pending: null, records: [], greeted: false, onGreet: null, closed: false, error: null };
    const fail = (e) => { if (conn.closed) return; conn.closed = true; conn.error = e; try { sock.destroy(); } catch (_) {} if (conn.pending) { const p = conn.pending; conn.pending = null; p.reject(e); } if (conn.onGreet) { const g = conn.onGreet; conn.onGreet = null; g.reject(e); } };
    sock.setTimeout(left, () => fail(new Error('Gmail took too long to answer.')));
    sock.on('error', (e) => fail(e));
    sock.on('close', () => fail(new Error('Gmail closed the connection.')));
    sock.on('data', (d) => { conn.buf += d.toString('latin1'); pump(conn); });
    conn.onGreet = { resolve: () => resolve(conn), reject };
  });
}
// cut the buffer into whole responses (a response can carry {n} byte literals)
function pump(conn) {
  for (;;) {
    let pos = 0; let text = ''; const lits = [];
    let done = false;
    for (;;) {
      const nl = conn.buf.indexOf('\r\n', pos);
      if (nl < 0) return; // wait for more
      const line = conn.buf.slice(pos, nl);
      const m = line.match(/\{(\d+)\}$/);
      if (!m) { text += line; pos = nl + 2; done = true; break; }
      const n = parseInt(m[1], 10);
      if (conn.buf.length < nl + 2 + n) return; // literal not complete yet
      const before = line.slice(0, line.length - m[0].length);
      const name = (before.match(/([A-Z0-9.]+\[[^\]]*\](?:<\d+>)?)\s*$/i) || [])[1] || '';
      lits.push({ name: name.toUpperCase(), data: conn.buf.slice(nl + 2, nl + 2 + n) });
      text += before + '\u0000' + (lits.length - 1) + '\u0000';
      pos = nl + 2 + n;
    }
    if (!done) return;
    conn.buf = conn.buf.slice(pos);
    handle(conn, { text, lits });
  }
}
function handle(conn, rec) {
  if (!conn.greeted) {
    conn.greeted = true;
    const g = conn.onGreet; conn.onGreet = null;
    if (/^\* (OK|PREAUTH)/i.test(rec.text)) g && g.resolve(); else g && g.reject(new Error('Gmail did not greet us.'));
    return;
  }
  const p = conn.pending;
  if (!p) return;
  if (rec.text.startsWith(p.tag + ' ')) {
    conn.pending = null;
    const st = rec.text.slice(p.tag.length + 1).split(' ')[0].toUpperCase();
    p.resolve({ status: st, text: rec.text, records: conn.records.splice(0) });
    return;
  }
  if (rec.text.startsWith('+')) return; // not used
  conn.records.push(rec);
}
function cmd(conn, line) {
  if (conn.closed) return Promise.reject(conn.error || new Error('Not connected.'));
  return new Promise((resolve, reject) => {
    const tag = 'f' + (++conn.tag);
    conn.pending = { tag, resolve, reject }; conn.records = [];
    conn.sock.write(`${tag} ${line}\r\n`);
  });
}
const q = (s) => '"' + String(s).replace(/(["\\])/g, '\\$1') + '"';
function imapDate(t) { const d = new Date(t); return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`; }

// ---------- reading headers and MIME ----------
function headersOf(raw) {
  const end = raw.search(/\r?\n\r?\n/);
  const head = (end < 0 ? raw : raw.slice(0, end)).replace(/\r?\n[ \t]+/g, ' ');
  const h = {};
  head.split(/\r?\n/).forEach((l) => { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).trim().toLowerCase(); if (!(k in h)) h[k] = l.slice(i + 1).trim(); } });
  const bodyStart = end < 0 ? raw.length : end + (raw.slice(end).match(/^\r?\n\r?\n/) || [''])[0].length;
  return { h, body: raw.slice(bodyStart) };
}
function decodeBytes(latin, charset) {
  const buf = Buffer.from(latin, 'latin1');
  const cs = String(charset || 'utf-8').toLowerCase().replace(/^"|"$/g, '');
  if (/^(utf-?8|us-ascii|ascii)$/.test(cs)) return buf.toString('utf8');
  if (/^(iso-8859-1|latin1|latin-1)$/.test(cs)) return buf.toString('latin1');
  try { return new TextDecoder(cs).decode(buf); } catch (_) { return buf.toString('utf8'); }
}
function qpDecode(s) { return s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (m, x) => String.fromCharCode(parseInt(x, 16))); }
function words(v) {
  // =?utf-8?B?...?= and =?utf-8?Q?...?=
  return String(v || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (m, cs, enc, data) => {
    try { const latin = /b/i.test(enc) ? Buffer.from(data, 'base64').toString('latin1') : qpDecode(data.replace(/_/g, ' ')); return decodeBytes(latin, cs); } catch (_) { return m; }
  });
}
function param(v, name) { const m = String(v || '').match(new RegExp(`(?:^|;)\\s*${name}\\*?=\\s*(?:"([^"]*)"|([^;\\s]*))`, 'i')); return m ? (m[1] != null ? m[1] : m[2]) : ''; }
function addrs(v) {
  const out = []; const s = String(v || '');
  const re = /<?([A-Za-z0-9._%+'=-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>?/g; let m;
  while ((m = re.exec(s))) out.push(m[1].toLowerCase());
  return Array.from(new Set(out));
}
function nameOf(v) { const s = words(v); const m = s.match(/^\s*"?([^"<]+?)"?\s*</); return m ? m[1].trim() : ''; }
function walk(raw, out, depth) {
  const { h, body } = headersOf(raw);
  const ct = h['content-type'] || 'text/plain';
  const type = ct.split(';')[0].trim().toLowerCase();
  const disp = (h['content-disposition'] || '').toLowerCase();
  if (type.startsWith('multipart/') && depth < 8) {
    const b = param(ct, 'boundary'); if (!b) return;
    const parts = body.split(new RegExp(`\\r?\\n?--${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:--)?[ \\t]*\\r?\\n?`));
    parts.slice(1).forEach((p) => { if (p.trim()) walk(p, out, depth + 1); });
    return;
  }
  if (type === 'message/rfc822') { out.attachments++; return; }
  const named = param(ct, 'name') || param(h['content-disposition'] || '', 'filename');
  if (/^attachment/.test(disp) || (named && !/^inline/.test(disp)) || !/^text\/(plain|html)$/.test(type)) { if (!/^inline/.test(disp) || named) out.attachments++; return; }
  const enc = (h['content-transfer-encoding'] || '').toLowerCase();
  let latin = body;
  if (enc === 'base64') latin = Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('latin1');
  else if (enc === 'quoted-printable') latin = qpDecode(body);
  const text = decodeBytes(latin, param(ct, 'charset'));
  if (type === 'text/plain' && out.plain == null) out.plain = text;
  if (type === 'text/html' && out.html == null) out.html = text;
}
function htmlToText(html) {
  let s = String(html || '');
  // Gmail, Outlook and Apple put the earlier mail in these blocks
  const cutAt = s.search(/<div[^>]+class=["'][^"']*(gmail_quote|gmail_attr|yahoo_quoted)|<blockquote|<div id=["']?(appendonsend|divRplyFwdMsg)|<hr[^>]*id=["']?stopSpelling/i);
  if (cutAt > 0) s = s.slice(0, cutAt);
  s = s.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, '');
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));
}
// keep only what they just wrote: drop the quoted earlier mail and phone signatures
function cleanReply(text) {
  let lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let cut = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim(); const two = (l + ' ' + (lines[i + 1] || '').trim()).trim();
    if (/^On\b.{4,200}\bwrote:\s*$/i.test(l) || (/^On\b.{4,200}$/i.test(l) && /^.{0,120}wrote:\s*$/i.test((lines[i + 1] || '').trim()) && /\bwrote:\s*$/i.test(two)) ||
      /^Le\b.{4,200}a écrit\s*:\s*$/i.test(l) || /^-{2,}\s*Original Message\s*-{2,}/i.test(l) || /^_{6,}$/.test(l) ||
      (/^From:\s/i.test(l) && lines.slice(i + 1, i + 5).some((x) => /^(Sent|Date|To|Subject):\s/i.test(x.trim()))) ||
      /^-{2,}\s*Forwarded message\s*-{2,}/i.test(l) || /^>/.test(l)) { cut = i; break; }
  }
  lines = lines.slice(0, cut);
  let s = lines.join('\n');
  s = s.replace(/\n\s*(Sent from my (iPhone|iPad|Android|Samsung|Galaxy|phone|mobile)[^\n]*|Get Outlook for [^\n]*|Sent from (Yahoo Mail|Mail|Outlook)[^\n]*)\s*$/i, '');
  s = s.replace(/\n-- \n[\s\S]*$/, '');
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function readMessage(raw) {
  const out = { plain: null, html: null, attachments: 0 };
  walk(raw, out, 0);
  const base = out.plain != null && out.plain.trim() ? out.plain : htmlToText(out.html || '');
  return { text: cleanReply(base).slice(0, 4000), attachments: out.attachments };
}

// ---------- one sync run ----------
const HEADER_FIELDS = 'FROM TO CC SUBJECT DATE MESSAGE-ID X-FD-APP AUTO-SUBMITTED X-AUTOREPLY X-AUTORESPOND PRECEDENCE';
async function folderNew(conn, name, st, sinceMs, limit) {
  const ex = await cmd(conn, `EXAMINE ${q(name)}`);
  if (ex.status !== 'OK') return { list: [], st };
  const all = ex.records.map((r) => r.text).join('\n');
  const v = parseInt((all.match(/UIDVALIDITY (\d+)/i) || [])[1] || '0', 10);
  const next = parseInt((all.match(/UIDNEXT (\d+)/i) || [])[1] || '0', 10);
  let uids = [];
  const fresh = !st || st.v !== v || !st.uid;
  const sr = await cmd(conn, fresh ? `UID SEARCH SINCE ${imapDate(sinceMs)}` : `UID SEARCH UID ${st.uid + 1}:*`);
  sr.records.forEach((r) => { const m = r.text.match(/^\* SEARCH\b(.*)$/i); if (m) m[1].trim().split(/\s+/).filter(Boolean).forEach((x) => uids.push(parseInt(x, 10))); });
  if (!fresh) uids = uids.filter((u) => u > st.uid);
  uids.sort((a, b) => a - b);
  const newSt = { v, uid: Math.max(fresh ? 0 : st.uid, ...uids, 0) || (next ? next - 1 : 0) };
  if (uids.length > limit) uids = uids.slice(-limit);
  const list = [];
  for (let i = 0; i < uids.length; i += 150) {
    const set = uids.slice(i, i + 150).join(',');
    const fr = await cmd(conn, `UID FETCH ${set} (UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (${HEADER_FIELDS})])`);
    fr.records.forEach((r) => {
      if (!/^\* \d+ FETCH/i.test(r.text)) return;
      const uid = parseInt((r.text.match(/\bUID (\d+)/i) || [])[1] || '0', 10);
      const size = parseInt((r.text.match(/RFC822\.SIZE (\d+)/i) || [])[1] || '0', 10);
      const lit = r.lits.find((l) => /^BODY\[HEADER/.test(l.name)) || r.lits[0];
      if (!uid || !lit) return;
      const { h } = headersOf(lit.data + '\r\n\r\n');
      list.push({ uid, size, folder: name, from: addrs(h.from)[0] || '', fromName: nameOf(h.from), to: addrs((h.to || '') + ',' + (h.cc || '')), subject: words(h.subject || ''), date: Date.parse(h.date || '') || null, messageId: String(h['message-id'] || '').trim().replace(/^<|>$/g, ''), app: !!h['x-fd-app'], auto: /auto-(replied|generated)/i.test(h['auto-submitted'] || '') || !!h['x-autoreply'] || !!h['x-autorespond'] || /^(bulk|junk|list|auto_reply)$/i.test(h.precedence || '') });
    });
  }
  return { list, st: newSt };
}
async function bodyOf(conn, uid, size) {
  if (size > 1800000) {
    // big mail (photos attached): only the first part, which is where the words are
    const r = await cmd(conn, `UID FETCH ${uid} (BODY.PEEK[1.MIME] BODY.PEEK[1])`);
    const rec = r.records.find((x) => /FETCH/i.test(x.text)); if (!rec) return { text: '', attachments: 1 };
    const mime = (rec.lits.find((l) => l.name === 'BODY[1.MIME]') || {}).data || '';
    const body = (rec.lits.find((l) => l.name === 'BODY[1]') || {}).data || '';
    const m = readMessage((mime || 'Content-Type: text/plain\r\n') .replace(/\r?\n?$/, '\r\n') + '\r\n' + body);
    return { text: m.text, attachments: Math.max(1, m.attachments) };
  }
  const r = await cmd(conn, `UID FETCH ${uid} (BODY.PEEK[])`);
  const rec = r.records.find((x) => /FETCH/i.test(x.text));
  const lit = rec && (rec.lits.find((l) => l.name === 'BODY[]') || rec.lits[0]);
  return lit ? readMessage(lit.data) : { text: '', attachments: 0 };
}
/**
 * sync({ creds, state, wantInbox(addr), wantSent(addrs) -> bool, mine: Set, sinceMs, budgetMs })
 * -> { state, inbox: [...], sent: [...] }  (throws a friendly error when Gmail refuses)
 */
async function sync(o) {
  const deadline = Date.now() + (o.budgetMs || 20000);
  const conn = await connect(deadline);
  const out = { state: Object.assign({}, o.state || {}), inbox: [], sent: [] };
  try {
    const lg = await cmd(conn, `LOGIN ${q(o.creds.user)} ${q(o.creds.pass)}`);
    if (lg.status !== 'OK') { const e = new Error('Gmail refused the login. Check the Gmail address and App Password.'); e.code = 'auth'; throw e; }
    let sentName = out.state.sentName || '';
    if (!sentName) {
      const ls = await cmd(conn, 'LIST "" "*"');
      ls.records.forEach((r) => { if (sentName) return; const m = r.text.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+)$/i); if (m && /\\Sent\b/i.test(m[1])) sentName = m[2].trim().replace(/^"(.*)"$/, '$1').replace(/\\(["\\])/g, '$1'); });
      if (!sentName) sentName = '[Gmail]/Sent Mail';
      out.state.sentName = sentName;
    }
    const mine = o.mine || new Set();
    const folders = [['INBOX', 'inbox', (m) => !m.app && !m.auto && !mine.has(m.from) && o.wantInbox(m.from)], [sentName, 'sent', (m) => !m.app && mine.has(m.from) && o.wantSent(m.to)]];
    for (const [name, key, keep] of folders) {
      if (Date.now() > deadline - 1500) break;
      const r = await folderNew(conn, name, out.state[key], o.sinceMs, 60);
      out.state[key] = r.st;
      const pick = r.list.filter(keep).filter((m) => !o.seen || !o.seen.has(m.messageId));
      for (const m of pick.slice(0, 25)) {
        if (Date.now() > deadline - 1000) { out.state[key] = { v: r.st.v, uid: Math.min(r.st.uid, m.uid - 1) }; break; }
        const b = await bodyOf(conn, m.uid, m.size);
        out[key].push(Object.assign({}, m, b));
      }
    }
    await cmd(conn, 'LOGOUT').catch(() => {});
  } finally { try { conn.sock.end(); conn.sock.destroy(); } catch (_) {} }
  return out;
}

module.exports = { sync, _t: { readMessage, cleanReply, htmlToText, headersOf, addrs, words }, _imap: { connect, cmd, folderNew, bodyOf, q } };
