'use strict';
// ============================================================
// CONTRACTS: draft in /admin, edit by hand or with the in house command editor,
// sign and send to the client portal, client signs in Messages, then the contract is
// frozen (SHA 256 fingerprint), stamped and the signed original is emailed to both.
// No outside services: everything runs here.
// ============================================================
const crypto = require('crypto');

const CURRENCIES = { NGN: '\u20a6', USD: '$', GBP: '\u00a3', EUR: '\u20ac' };
const TYPE_PLURAL = { video: 'videos', design: 'designs', data: 'Data Analytics pieces', other: 'other pieces' };
const sha = (str) => crypto.createHash('sha256').update(String(str)).digest('hex');
const PLACEHOLDER = /\[[^\]]{1,200}\]/;

function money(currency, total) {
  const sym = CURRENCIES[currency] || '';
  const n = Number(total) || 0;
  return sym + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
function addDays(iso, days) {
  const d = new Date(String(iso || '').slice(0, 10) + 'T12:00:00Z');
  if (isNaN(d)) return '';
  d.setUTCDate(d.getUTCDate() + Math.max(0, (Number(days) || 1) - 1));
  return d.toISOString().slice(0, 10);
}
function niceDate(iso) {
  const d = new Date(String(iso || '').slice(0, 10) + 'T12:00:00Z');
  return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// the frozen document: fixed key order so the fingerprint is stable forever
function canonicalDoc(c) {
  return {
    v: 1,
    number: c.number,
    title: c.title,
    provider: { name: c.provider.name, email: c.provider.email },
    client: { name: c.client.name, email: c.client.email },
    currency: c.currency,
    total: Number(c.total) || 0,
    startDate: c.startDate,
    days: Number(c.days) || 0,
    endDate: addDays(c.startDate, c.days),
    deliverables: c.deliverables.map((d) => String(d.text)),
    sections: c.sections.map((s) => ({ heading: String(s.heading), body: String(s.body) })),
    issuedAt: c.sentAt
  };
}
const docHash = (doc) => sha(JSON.stringify(doc));
const sigDigest = (g) => g ? sha(JSON.stringify({ name: g.name, role: g.role || '', method: g.method, typed: g.typed || '', image: g.image || '', at: g.at })) : '';

module.exports = function mountContracts(app, d) {
  const { P, requireClient, requireAuth, wrap, readStore, mutateStore, newId, nowIso, clean, cleanText, hmac, safeEq, originOf, loginUrl,
    simpleEmail, emailShell, smtpSend, mailCreds, ownerInbox, isEmail, escHtml, emSafe, EM_FONT, EM_GOLD, ipOf, limited, pushClient } = d;

  const list = (s) => { const p = P(s); if (!Array.isArray(p.contracts)) p.contracts = []; return p.contracts; };
  const viewToken = (c) => hmac('contract.' + c.id + '.' + (c.hash || ''));
  const viewUrl = (req, c) => `${originOf(req)}/contract/?id=${encodeURIComponent(c.id)}&k=${viewToken(c)}`;
  const sigUrl = (req, c, who) => `${originOf(req)}/api/contracts/${encodeURIComponent(c.id)}/sig/${who}.png?k=${viewToken(c)}`;

  function nextNumber(s) {
    const y = new Date().getFullYear();
    const n = list(s).filter((c) => String(c.number || '').startsWith('FD' + y)).length + 1;
    return 'FD' + y + String(n).padStart(3, '0');
  }

  // ---------- starter draft (the owner reviews it; [square brackets] must be filled before sending) ----------
  function starter(s, client) {
    const portal = P(s);
    const p = portal.projects.filter((x) => x.clientId === client.id && x.status !== 'archived').slice(-1)[0];
    const counts = {};
    ((p && p.items) || []).forEach((i) => { counts[i.type] = (counts[i.type] || 0) + 1; });
    const deliverables = Object.keys(counts).map((t) => ({ id: newId(), text: `${counts[t]} ${TYPE_PLURAL[t] || 'pieces'}` }));
    if (!deliverables.length) deliverables.push({ id: newId(), text: '[describe a deliverable, for example 8 videos]' });
    const sec = (heading, body) => ({ id: newId(), heading, body });
    return {
      title: 'Service agreement',
      currency: 'NGN',
      total: 0,
      startDate: (p && p.startDate) || nowIso().slice(0, 10),
      days: (p && p.days) || 30,
      deliverables,
      sections: [
        sec('Scope of work', 'We will create the deliverables listed in this contract during the project period. Work that is not listed here is outside this agreement and needs a new agreement, or an update signed by both parties.'),
        sec('Fees and payment', 'The total cost for the project period is shown in this contract. Payment schedule: [when payments are due, for example the amount due before work starts and when the balance is due]. Payment method: [bank transfer details or payment link].'),
        sec('Delivery and approval', 'We deliver each piece through your client portal, where you can approve it or ask for changes. Approved pieces are treated as final.'),
        sec('Changes', 'Each deliverable includes [number] rounds of changes. Extra changes, or new work outside the scope, are agreed in writing before we start them.'),
        sec('What we need from you', 'You will share the footage, files, brand assets, access and feedback we need in good time. Late materials or feedback can move delivery dates.'),
        sec('Ownership and use', 'When the total cost is paid in full, you own the final delivered files made for you. [State whether First Digitals may show the work in its portfolio.]'),
        sec('Confidentiality', 'Both parties will keep private any information shared during this project that is not already public, and will not share it without permission.'),
        sec('Ending this agreement', 'Either party can end this agreement with [number] days written notice, through the client portal or by email. Work completed up to that date is paid for.'),
        sec('Electronic signatures', 'Both parties agree to sign this contract electronically. Once both have signed, the contract is locked and cannot be changed by either party. The fingerprint printed on it proves a copy is the original.')
      ]
    };
  }

  // ---------- shapes sent to the browser ----------
  function verifiedOf(c) { return !!(c.doc && c.hash && docHash(c.doc) === c.hash); }
  function sigOut(g, admin) {
    if (!g) return null;
    return { name: g.name, role: g.role || '', method: g.method, typed: g.typed || '', image: g.image || '', at: g.at, ...(admin ? { ip: g.ip || '', ua: g.ua || '' } : {}) };
  }
  function adminOut(c) {
    return {
      id: c.id, number: c.number, status: c.status, title: c.title, currency: c.currency, total: c.total, startDate: c.startDate, days: c.days,
      endDate: addDays(c.startDate, c.days), deliverables: c.deliverables, sections: c.sections, starter: !!c.starter,
      provider: c.provider, client: c.client, createdAt: c.createdAt, updatedAt: c.updatedAt, sentAt: c.sentAt || null, signedAt: c.signedAt || null,
      voidedAt: c.voidedAt || null, canUndo: (c.versions || []).length > 0, doc: c.doc || null, hash: c.hash || '', finalHash: c.finalHash || '',
      verified: c.doc ? verifiedOf(c) : null, signatures: { provider: sigOut(c.signatures && c.signatures.provider, true), client: sigOut(c.signatures && c.signatures.client, true) },
      viewPath: c.hash ? `/contract/?id=${encodeURIComponent(c.id)}&k=${viewToken(c)}` : '', mail: c.mail || {}
    };
  }
  function clientOut(c) {
    return {
      id: c.id, number: c.number, status: c.status, doc: c.doc, hash: c.hash, finalHash: c.finalHash || '', verified: verifiedOf(c),
      sentAt: c.sentAt, signedAt: c.signedAt || null, voidedAt: c.voidedAt || null,
      signatures: { provider: sigOut(c.signatures && c.signatures.provider), client: sigOut(c.signatures && c.signatures.client) },
      viewPath: `/contract/?id=${encodeURIComponent(c.id)}&k=${viewToken(c)}`
    };
  }
  function forClient(s, client) {
    return list(s).filter((c) => c.clientId === client.id && c.status !== 'draft').map(clientOut);
  }
  // small summary for the dashboard poll (no document text, no signature images)
  function summaryForClient(s, client) {
    return list(s).filter((c) => c.clientId === client.id && c.status !== 'draft').map((c) => ({
      id: c.id, number: c.number, status: c.status, title: c.doc ? c.doc.title : c.title, total: c.doc ? c.doc.total : c.total,
      currency: c.doc ? c.doc.currency : c.currency, days: c.doc ? c.doc.days : c.days, sentAt: c.sentAt, signedAt: c.signedAt || null, voidedAt: c.voidedAt || null
    }));
  }

  // ---------- validation of draft edits ----------
  function cleanDraft(b, base) {
    const out = { ...base };
    if (b.title !== undefined) out.title = clean(b.title, 90) || 'Service agreement';
    if (b.currency !== undefined) out.currency = CURRENCIES[String(b.currency).toUpperCase()] ? String(b.currency).toUpperCase() : base.currency;
    if (b.total !== undefined) { const n = Number(String(b.total).replace(/[^0-9.]/g, '')); out.total = isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : base.total; }
    if (b.startDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate))) out.startDate = String(b.startDate);
    if (b.days !== undefined) out.days = Math.min(Math.max(parseInt(b.days, 10) || 1, 1), 730);
    if (Array.isArray(b.deliverables)) out.deliverables = b.deliverables.slice(0, 40).map((x) => ({ id: clean(x && x.id, 20) || newId(), text: clean(x && x.text, 200) })).filter((x) => x.text);
    if (Array.isArray(b.sections)) out.sections = b.sections.slice(0, 40).map((x) => ({ id: clean(x && x.id, 20) || newId(), heading: clean(x && x.heading, 90), body: cleanText(x && x.body, 4000) })).filter((x) => x.heading || x.body);
    return out;
  }
  const DRAFT_KEYS = ['title', 'currency', 'total', 'startDate', 'days', 'deliverables', 'sections'];
  const snapOf = (c) => JSON.parse(JSON.stringify(DRAFT_KEYS.reduce((o, k) => { o[k] = c[k]; return o; }, {})));
  function pushVersion(c, note) {
    c.versions = (c.versions || []).concat([{ at: nowIso(), note: note || '', snap: snapOf(c) }]).slice(-25);
  }
  function problems(c) {
    const out = [];
    if (!(Number(c.total) > 0)) out.push('Add the total cost.');
    if (!c.deliverables.length) out.push('Add at least one deliverable.');
    if (!c.sections.length) out.push('Add at least one clause.');
    const ph = [];
    c.deliverables.forEach((x, i) => { if (PLACEHOLDER.test(x.text)) ph.push('deliverable ' + (i + 1)); });
    c.sections.forEach((x, i) => { if (PLACEHOLDER.test(x.heading + ' ' + x.body)) ph.push('clause ' + (i + 1) + ' (' + (x.heading || 'untitled') + ')'); if (!x.body.trim()) ph.push('clause ' + (i + 1) + ' has no text'); });
    if (ph.length) out.push('Fill in the parts in [square brackets]: ' + ph.join(', ') + '.');
    return out;
  }

  // ---------- in house command editor ("tell the AI what to change") ----------
  function parseAmount(str) {
    const m = String(str).replace(/,/g, '').match(/([\d.]+)\s*(k|m|thousand|million)?/i);
    if (!m) return NaN;
    let n = parseFloat(m[1]);
    const u = (m[2] || '').toLowerCase();
    if (u === 'k' || u === 'thousand') n *= 1e3;
    if (u === 'm' || u === 'million') n *= 1e6;
    return n;
  }
  function currencyOf(str) {
    const t = String(str).toLowerCase();
    if (/\u20a6|naira|ngn/.test(t)) return 'NGN';
    if (/\$|dollar|usd/.test(t)) return 'USD';
    if (/\u00a3|pound|gbp|sterling/.test(t)) return 'GBP';
    if (/\u20ac|euro|eur\b/.test(t)) return 'EUR';
    return '';
  }
  function findIndex(arr, ref, key) {
    const r = String(ref || '').trim().replace(/^(the|number|no\.?|#)\s*/i, '').replace(/^["“'](.*)["”']$/, '$1');
    if (/^\d+$/.test(r)) { const i = parseInt(r, 10) - 1; return i >= 0 && i < arr.length ? i : -1; }
    if (/^(last|final)$/i.test(r)) return arr.length - 1;
    if (/^first$/i.test(r)) return arr.length ? 0 : -1;
    const low = r.toLowerCase();
    let i = arr.findIndex((x) => String(x[key]).toLowerCase() === low);
    if (i < 0) i = arr.findIndex((x) => String(x[key]).toLowerCase().includes(low));
    if (i < 0) { const words = low.split(/\s+/).filter((w) => w.length > 3); i = arr.findIndex((x) => words.some((w) => String(x[key]).toLowerCase().includes(w))); }
    return i;
  }
  const cap = (t) => { t = String(t || '').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const unq = (t) => String(t || '').trim().replace(/^["“']([\s\S]*)["”']$/, '$1').trim();
  function parseDate(str) {
    const t = String(str).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const now = new Date();
    if (/^today$/i.test(t)) return now.toISOString().slice(0, 10);
    if (/^tomorrow$/i.test(t)) { now.setDate(now.getDate() + 1); return now.toISOString().slice(0, 10); }
    const wds = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const wm = t.toLowerCase().match(/^(?:on\s+)?(?:(next|this|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
    if (wm) { let add = (wds.indexOf(wm[2]) - now.getDay() + 7) % 7; if (add === 0) add = 7; now.setDate(now.getDate() + add); return now.toISOString().slice(0, 10); }
    const im = t.toLowerCase().match(/^in\s+(\d+|a|one|two|three)\s+(days?|weeks?|months?)$/);
    if (im) { const n = { a: 1, one: 1, two: 2, three: 3 }[im[1]] || parseInt(im[1], 10); const u = im[2]; now.setDate(now.getDate() + (u.startsWith('week') ? n * 7 : u.startsWith('month') ? n * 30 : n)); return now.toISOString().slice(0, 10); }
    if (/^next\s+week$/i.test(t)) { now.setDate(now.getDate() + 7); return now.toISOString().slice(0, 10); }
    if (/^next\s+month$/i.test(t)) { now.setMonth(now.getMonth() + 1, 1); return now.toISOString().slice(0, 10); }
    const d = new Date(t.replace(/^(?:on|from)\s+/i, '').replace(/(\d+)(st|nd|rd|th)(\s+of)?/i, '$1') + (/\d{4}/.test(t) ? '' : ' ' + now.getFullYear()) + ' 12:00 UTC');
    return isNaN(d) ? '' : d.toISOString().slice(0, 10);
  }

  function applyCommand(c, raw) {
    const t = String(raw || '').trim().replace(/[.!]+$/, '');
    if (!t) return null;
    // keep the full stop the owner typed at the end of clause text
    const tail = (String(raw || '').trim().match(/[.!?]+$/) || [''])[0];
    const sent = (x) => { x = cap(unq(x)); return tail && !/[.!?:]$/.test(x) ? x + tail.charAt(0) : x; };
    let m;
    const S = 'clause|section|term|paragraph';
    // deliverables
    if ((m = t.match(/^(?:add|include|insert)\s+(?:a\s+|another\s+|new\s+)*deliverables?\s*:?\s*([\s\S]+)$/i))) {
      const items = m[1].split(/\s*;\s*|\s*\|\s*/).map(unq).filter(Boolean);
      items.forEach((x) => c.deliverables.push({ id: newId(), text: cap(x).slice(0, 200) }));
      return 'Added deliverable: ' + items.join(', ');
    }
    if ((m = t.match(/^(?:remove|delete|drop)\s+(?:the\s+)?deliverables?\s+([\s\S]+)$/i))) {
      const i = findIndex(c.deliverables, m[1], 'text'); if (i < 0) return { error: 'I could not find deliverable "' + m[1] + '".' };
      const x = c.deliverables.splice(i, 1)[0]; return 'Removed deliverable: ' + x.text;
    }
    if ((m = t.match(/^(?:change|set|update|make|edit|replace)\s+(?:the\s+)?deliverable\s+(.+?)(?:\s+(?:to|into|with)\s*:?\s+|\s*:\s*)([\s\S]+)$/i))) {
      const i = findIndex(c.deliverables, m[1], 'text'); if (i < 0) return { error: 'I could not find deliverable "' + m[1] + '".' };
      const was = c.deliverables[i].text; c.deliverables[i].text = cap(unq(m[2])).slice(0, 200); return 'Deliverable "' + was + '" is now "' + c.deliverables[i].text + '"';
    }
    // clauses: append before add
    if ((m = t.match(new RegExp('^(?:append|add)\\s+(?:this\\s+)?to\\s+(?:the\\s+)?(?:' + S + ')\\s+(.+?)\\s*:\\s*([\\s\\S]+)$', 'i')))) {
      const i = findIndex(c.sections, m[1], 'heading'); if (i < 0) return { error: 'I could not find clause "' + m[1] + '".' };
      c.sections[i].body = (c.sections[i].body.trim() + ' ' + sent(m[2])).trim(); return 'Added to clause ' + (i + 1) + ' (' + c.sections[i].heading + ')';
    }
    if ((m = t.match(new RegExp('^(?:add|insert|include|create)\\s+(?:a\\s+|another\\s+|new\\s+)*(?:' + S + ')\\s*(?:called|named|titled|about|for|on)?\\s*:?\\s*([\\s\\S]+)$', 'i')))) {
      let rest = unq(m[1]), heading, body;
      const pos = rest.match(/\s+(?:at|to)\s+(?:position\s+)?(\d+|the\s+top|top|the\s+end|end)$/i);
      if (pos) rest = rest.slice(0, pos.index);
      const k = rest.indexOf(':');
      if (k > 0) { heading = rest.slice(0, k).trim(); body = rest.slice(k + 1).trim(); }
      else if (rest.length > 60 || /\.\s/.test(rest)) { heading = 'Additional terms'; body = rest; }
      else { heading = rest; body = '[write this clause]'; }
      const sec = { id: newId(), heading: cap(heading).slice(0, 90), body: (body === '[write this clause]' ? body : sent(body)).slice(0, 4000) };
      let at = c.sections.length;
      if (pos) { const p = pos[1].toLowerCase(); at = /top/.test(p) ? 0 : /end/.test(p) ? c.sections.length : Math.min(Math.max(parseInt(p, 10) - 1, 0), c.sections.length); }
      c.sections.splice(at, 0, sec);
      return 'Added clause ' + (at + 1) + ': ' + sec.heading + (body === '[write this clause]' ? ' (write its text before sending)' : '');
    }
    if ((m = t.match(new RegExp('^(?:remove|delete|drop|take\\s+out)\\s+(?:the\\s+)?(?:' + S + ')\\s+([\\s\\S]+)$', 'i')))) {
      const i = findIndex(c.sections, m[1], 'heading'); if (i < 0) return { error: 'I could not find clause "' + m[1] + '".' };
      const x = c.sections.splice(i, 1)[0]; return 'Removed clause: ' + x.heading;
    }
    if ((m = t.match(new RegExp('^(?:rename|retitle)\\s+(?:the\\s+)?(?:' + S + ')\\s+(.+?)\\s+(?:to|as)\\s+([\\s\\S]+)$', 'i')))) {
      const i = findIndex(c.sections, m[1], 'heading'); if (i < 0) return { error: 'I could not find clause "' + m[1] + '".' };
      const was = c.sections[i].heading; c.sections[i].heading = cap(unq(m[2])).slice(0, 90); return 'Renamed "' + was + '" to "' + c.sections[i].heading + '"';
    }
    if ((m = t.match(new RegExp('^move\\s+(?:the\\s+)?(?:' + S + ')\\s+(.+?)\\s+to\\s+(?:position\\s+)?(\\d+|the\\s+top|top|the\\s+end|end|the\\s+bottom|bottom)$', 'i')))) {
      const i = findIndex(c.sections, m[1], 'heading'); if (i < 0) return { error: 'I could not find clause "' + m[1] + '".' };
      const x = c.sections.splice(i, 1)[0]; const p = m[2].toLowerCase();
      const at = /top/.test(p) ? 0 : /end|bottom/.test(p) ? c.sections.length : Math.min(Math.max(parseInt(p, 10) - 1, 0), c.sections.length);
      c.sections.splice(at, 0, x); return 'Moved "' + x.heading + '" to position ' + (at + 1);
    }
    if ((m = t.match(new RegExp('^(?:change|rewrite|replace|update|set|edit|make)\\s+(?:the\\s+)?(?:text\\s+of\\s+)?(?:' + S + ')\\s+(.+?)(?:\\s+(?:to|with|into|so\\s+it\\s+says)\\s*:?\\s+|\\s*:\\s*)([\\s\\S]+)$', 'i')))) {
      const i = findIndex(c.sections, m[1], 'heading'); if (i < 0) return { error: 'I could not find clause "' + m[1] + '".' };
      c.sections[i].body = sent(m[2]).slice(0, 4000); return 'Rewrote clause ' + (i + 1) + ' (' + c.sections[i].heading + ')';
    }
    // money, currency, title, period
    if ((m = t.match(/^(?:set|change|make|update|put)?\s*(?:the\s+)?(?:total|price|cost|amount|fee|fees|budget)(?:\s+cost|\s+price|\s+amount)?\s*(?:to|=|:|is|at|of)?\s*([\s\S]+)$/i)) && /\d/.test(m[1])) {
      const n = parseAmount(m[1]); if (!isFinite(n) || n <= 0) return { error: 'I could not read the amount in "' + t + '".' };
      const cur = currencyOf(m[1]); if (cur) c.currency = cur;
      c.total = Math.round(n * 100) / 100; return 'Total cost is now ' + money(c.currency, c.total);
    }
    if ((m = t.match(/^(?:set|change|switch|make|use)?\s*(?:the\s+)?currency\s*(?:to|=|:|in)?\s*([\s\S]+)$/i)) || (m = t.match(/^(?:make\s+it|use|switch\s+to|change\s+to|in)\s+(naira|dollars?|usd|ngn|pounds?|gbp|euros?|eur)$/i))) {
      const cur = currencyOf(m[1]); if (!cur) return { error: 'Currency can be naira, dollars, pounds or euros.' };
      c.currency = cur; return 'Currency is now ' + cur + ' (' + CURRENCIES[cur] + ')';
    }
    if ((m = t.match(/^(?:change|set|rename|make)\s+(?:the\s+)?(?:contract\s+)?(?:title|name)\s+(?:to|as|:)\s*([\s\S]+)$/i))) {
      c.title = cap(unq(m[1])).slice(0, 90); return 'Title is now "' + c.title + '"';
    }
    if ((m = t.match(/^(?:set|change|make|update|extend|shorten)?\s*(?:the\s+)?(?:project\s+)?(?:period|duration|length|timeline|time\s+period|days|project)\s*(?:to|=|:|is|for)?\s*(\d+)\s*(days?|weeks?|months?)\b/i)) || (m = t.match(/^make\s+it\s+(\d+)\s*(days?|weeks?|months?)$/i))) {
      const n = parseInt(m[1], 10), u = m[2].toLowerCase();
      c.days = Math.min(Math.max(u.startsWith('week') ? n * 7 : u.startsWith('month') ? n * 30 : n, 1), 730);
      return 'Project period is now ' + c.days + ' days (ends ' + niceDate(addDays(c.startDate, c.days)) + ')';
    }
    if ((m = t.match(/^(?:set|change|make|move)?\s*(?:the\s+)?start(?:s|ing)?(?:\s+date)?\s*(?:to|on|=|:|from)?\s*([\s\S]+)$/i))) {
      const dt = parseDate(m[1]); if (!dt) return { error: 'I could not read the date "' + m[1] + '". Try 2027-01-05.' };
      c.startDate = dt; return 'Start date is now ' + niceDate(dt);
    }
    // find and replace across the whole contract
    if ((m = t.match(/^(?:replace|change|swap)\s+["“'](.+?)["”']\s+(?:with|to|for)\s+["“']([\s\S]*?)["”']\s*(?:everywhere)?$/i)) || (m = t.match(/^replace\s+(.+?)\s+with\s+([\s\S]+)$/i))) {
      const from = m[1], to = m[2];
      const rx = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      let n = 0;
      const rep = (str) => String(str).replace(rx, () => { n++; return to; });
      c.title = rep(c.title);
      c.deliverables.forEach((x) => { x.text = rep(x.text); });
      c.sections.forEach((x) => { x.heading = rep(x.heading); x.body = rep(x.body); });
      return n ? 'Replaced "' + from + '" with "' + to + '" (' + n + (n === 1 ? ' place)' : ' places)') : { error: 'I could not find "' + from + '" in the contract.' };
    }
    return { error: 'I did not understand "' + t + '".' };
  }
  // ---------- understands loose wording: rewrites it into a command applyCommand knows ----------
  const KEYWORDS = ['clause', 'clauses', 'section', 'deliverable', 'deliverables', 'currency', 'total', 'price', 'remove', 'delete', 'change', 'rename', 'title', 'start', 'days', 'weeks', 'months', 'dollars', 'naira', 'pounds', 'euros', 'payment', 'confidentiality', 'ownership', 'add', 'replace', 'agreement', 'contract', 'charge', 'charges', 'charged', 'starts', 'starting', 'prices', 'delivery', 'deliver', 'payments', 'title', 'delete', 'change', 'changes', 'chance', 'cause', 'class', 'close', 'claim', 'stage', 'state', 'total', 'tools', 'deliverables'];
  function lev1(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    const d = []; for (let i = 0; i <= a.length; i++) d[i] = [i]; for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[a.length][b.length];
  }
  function fixWords(t) {
    return t.replace(/[A-Za-z]{4,}/g, (w) => {
      const lw = w.toLowerCase(); if (KEYWORDS.includes(lw)) return w;
      let best = null, bd = 9; KEYWORDS.forEach((k) => { if (k[0] !== lw[0] || k.length < 5) return; const x = lev1(lw, k); if (x < bd) { bd = x; best = k; } });
      return best && bd <= (lw.length >= 8 ? 2 : 1) ? best : w;
    });
  }
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5, '6th': 6, '7th': 7, '8th': 8, '9th': 9, '10th': 10 };
  const CUR_RX = '(naira|ngn|dollars?|usd|pounds?|gbp|sterling|euros?|eur|\u20a6|\\$|\u00a3|\u20ac)';
  function loosen(c, raw) {
    let t = ' ' + fixWords(String(raw || '').trim().replace(/[.!]+$/, '')) + ' ';
    t = t.replace(/^\s*(?:(?:please|pls|kindly|abeg|can you|could you|would you|will you|i want you to|i need you to|i'd like you to|i would like you to|i want to|i need to|i would like to|go ahead and|help me|let's|lets|also|and|then|now|just|ok|okay|so)\s+)+/i, ' ').trim();
    t = t.replace(/\b(?:put in|throw in|stick in|slot in|write in|bring in|introduce|create|insert|include)\b/gi, 'add')
      .replace(/\b(?:get rid of|take away|take off|scrap|erase|strike out|strike|cut out|cut|kill|lose)\b/gi, 'remove')
      .replace(/\b(?:part|bit|point|condition|provision|article|rule|paragraph)\b/gi, 'clause')
      .replace(/\b(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th)\s+(clause|section|term|deliverable)\b/gi, (m, o, w) => `${w} ${ORD[o.toLowerCase()]}`)
      .replace(/\b(clause|section|deliverable)\s+(?:number|no\.?|#)\s*(\d+)/gi, '$1 $2');
    let m;
    if ((m = t.match(/^(remove|delete|drop|rename|change|update|edit)\s+(?:the\s+)?(.+?)\s+(clause|section|term|deliverable)(\s+.*)?$/i)) && !/^(?:a|an|new)\s/i.test(m[2]) && !/\b(say|read)\b/i.test(m[4] || '')) return `${m[1]} ${m[3]} ${m[2]}${m[4] || ''}`;
    const hasClauseWord = /\b(clause|section|term|deliverable)s?\b/i.test(t);
    // money
    if (!hasClauseWord && /\d/.test(t) && /\b(price|total|cost|costs|fee|fees|charge|charges|amount|budget|bill|pay|paying|worth)\b/i.test(t)) {
      const am = t.match(new RegExp(CUR_RX + '?\\s*[\\d][\\d,.]*\\s*(?:k|m|thousand|million)?\\b\\s*' + CUR_RX + '?', 'i'));
      if (am) return 'set total to ' + am[0].trim();
    }
    // currency only
    if (!/\d/.test(t) && (m = t.match(new RegExp('\\b(?:in|to|into|use|using|be|switch|change|bill|charge|make it|currency)\\b.*?' + CUR_RX + '\\s*$', 'i')))) return 'currency ' + m[1];
    // period
    if (!hasClauseWord && (m = t.match(/\b(\d+)\s*(days?|weeks?|months?)\b/i)) && /\b(project|period|duration|last|lasts|long|timeline|make it|extend|shorten|run|runs|for|be|should|change|set|length)\b/i.test(t) && !/\bstart/i.test(t)) return `make it ${m[1]} ${m[2]}`;
    if (!hasClauseWord && (m = t.match(/\b(one|two|three|four|six|twelve)\s+(weeks?|months?)\b/i))) return `make it ${{ one: 1, two: 2, three: 3, four: 4, six: 6, twelve: 12 }[m[1].toLowerCase()]} ${m[2]}`;
    // start date
    if ((m = t.match(/\b(?:start|starts|starting|begin|begins|beginning|kick ?off|kicks off|commence|commences)\b(?:\s+(?:date|day))?(?:\s+(?:is|on|from|to|at|should be|will be|=))*\s+(.+)$/i))) return 'start date ' + m[1].replace(/^(the\s+)/i, '');
    // title
    if ((m = t.match(/^(?:call it|name it|title it|rename (?:it|the contract|this|the agreement)(?: to| as)?|the title (?:should be|is|to)|make the title|change the title to|set the title to|title)\s*:?\s+(.+)$/i))) return 'set title to ' + m[1];
    // clause text: "the payment clause should say X", "make the payment clause say X", "payment clause: X"
    if ((m = t.match(/^(?:make\s+)?(?:the\s+)?(.+?)\s+clause\s+(?:should|must|needs to|to)?\s*(?:say|read|state)s?\s*:?\s+(.+)$/i)) || (m = t.match(/^(?:the\s+)?(.+?)\s+clause\s*:\s*(.+)$/i))) return `change clause ${m[1]} to ${m[2]}`;
    if ((m = t.match(/^(?:change|update|edit|rewrite)\s+(?:the\s+)?(.+?)\s+clause\s+(?:to say|so it says|to read|to)\s*:?\s+(.+)$/i))) return `change clause ${m[1]} to ${m[2]}`;
    if ((m = t.match(/^(?:rename|retitle|call)\s+(?:the\s+)?(.+?)\s+clause\s+(?:to|as)?\s*(.+)$/i))) return `rename clause ${m[1]} to ${m[2]}`;
    // add a clause
    if ((m = t.match(/^add\s+(?:a\s+|an\s+|another\s+|new\s+|some\s+)?(?:clause|line|sentence|note|term|something|bit)?\s*(?:about|on|for|covering|regarding|re|around|that covers)\s+(.+)$/i))) return 'add clause ' + cap(m[1].replace(/^(the|a)\s+/i, ''));
    if ((m = t.match(/^add\s+(?:a\s+|an\s+)?(?:clause|line|sentence|note|term)\s+(?:that says|saying|stating|which says|that)\s*:?\s+(.+)$/i))) return 'add clause Additional terms: ' + m[1];
    // deliverables
    if ((m = t.match(/^add\s+(.+?)\s+(?:to|as|in|into|on)\s+(?:the\s+)?(?:deliverables?|list|scope)(?:\s+list)?$/i))) return 'add deliverable: ' + m[1];
    if ((m = t.match(/^(?:add|also deliver|deliver|we will deliver|plus)\s+(\d+\s+.+|one\s+.+|an?\s+extra\s+.+|extra\s+.+)$/i)) && !/\bclause\b/i.test(m[1])) return 'add deliverable: ' + m[1];
    if ((m = t.match(/^remove\s+(.+?)\s+from\s+(?:the\s+)?(deliverables?|clauses?|sections?|list|scope)$/i))) return `remove ${/^deliv|list|scope/i.test(m[2]) ? 'deliverable' : 'clause'} ${m[1]}`;
    if ((m = t.match(/^(?:remove|delete|drop)\s+(?:the\s+)?(.+?)\s*$/i)) && !/\b(clause|section|term|deliverable)s?\b/i.test(m[1])) {
      const ref = m[1].replace(/^(?:bit|clause)\s+(?:about|on)\s+/i, '');
      if (findIndex(c.deliverables, ref, 'text') >= 0 && !/^(?:about|on)\s/i.test(m[1])) return 'remove deliverable ' + ref;
      if (findIndex(c.sections, ref, 'heading') >= 0) return 'remove clause ' + ref;
    }
    if ((m = t.match(/^(?:remove|delete|drop)\s+(?:the\s+)?(?:clause|section)\s+(?:about|on|for|regarding)\s+(.+)$/i))) return 'remove clause ' + m[1];
    if ((m = t.match(/^(?:change|update|edit|make)\s+(?:the\s+)?deliverable\s+(.+?)\s+(?:say|read)\s+(.+)$/i))) return `change deliverable ${m[1]} to ${m[2]}`;
    if (t !== String(raw || '').trim()) return t;
    return '';
  }
  // the closest working example for a failed line
  function hintFor(raw) {
    const t = String(raw).toLowerCase();
    if (/clause|section|term|part/.test(t)) return 'Try: add a clause about late payment, remove the confidentiality clause, or change the payment clause to say ...';
    if (/deliver/.test(t)) return 'Try: add deliverable: 4 thumbnails, or remove deliverable 2.';
    if (/\d/.test(t)) return 'Try: set total to 450000, make it 60 days, or start date 2027-01-05.';
    return 'Try: set total to 450k, currency dollars, make it 60 days, add a clause about late payment.';
  }
  function runCommands(c, text) {
    // one instruction per line; ";" or " then " or ", and " also split
    const VERB_AND = /\s*,?\s+(?:and\s+(?:also\s+)?|also\s+|plus\s+)(?=(?:add|remove|delete|drop|set|change|make|rename|move|replace|use|switch|put|include|update|bump|raise|lower|increase|reduce|extend|shorten|get rid of|call it|start)\b)/i;
    const parts = [];
    String(text || '').split(/\n+|;\s*(?=[a-z])|\s+then\s+/i).forEach((x) => {
      // "add a clause about X and set the total to Y" is two changes, unless it is clause text after a colon
      if (x.includes(':')) parts.push(x); else x.split(VERB_AND).forEach((y) => parts.push(y));
    });
    parts.splice(0, parts.length, ...parts.map((x) => x.trim()).filter(Boolean).slice(0, 20));
    const applied = [], failed = [];
    parts.forEach((p) => {
      let r = null;
      if (/\b(saying|that says|which says|stating)\b/i.test(p)) { const pre = loosen(c, p); if (pre) { const r0 = applyCommand(c, pre); if (typeof r0 === 'string') r = r0; } }
      if (!r) r = applyCommand(c, p);
      if (!r) return;
      if (typeof r !== 'string') { const alt = loosen(c, p); if (alt) { const r2 = applyCommand(c, alt); if (typeof r2 === 'string') r = r2; } }
      if (typeof r === 'string') applied.push(r);
      else failed.push(/did not understand/.test(r.error) ? `I did not understand "${p}". ${hintFor(p)}` : r.error);
    });
    return { applied, failed };
  }

  // ---------- signatures ----------
  function cleanSig(b, ip, ua, role) {
    const g = b && typeof b === 'object' ? b : {};
    const method = g.method === 'type' ? 'type' : 'draw';
    const image = String(g.image || '');
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 400000) return { error: 'Please sign in the box first.' };
    const name = clean(g.name, 80);
    if (name.length < 2) return { error: 'Please type your full name.' };
    return { name, role: clean(role != null ? role : g.role, 60), method, typed: method === 'type' ? clean(g.typed || name, 80) : '', image, at: nowIso(), ip: clean(ip, 64), ua: clean(ua, 200) };
  }

  // ---------- system note in the chat ----------
  function note(s, c, text, extra) {
    const m = { id: newId(), clientId: c.clientId, from: 'system', kind: 'contract', text, voiceUrl: '', voiceSec: 0, at: nowIso(), seenByAdmin: true, seenByClient: false, ref: { contractId: c.id, number: c.number, title: c.title }, ...(extra || {}) };
    P(s).messages.push(m);
    return m;
  }

  // ---------- emails ----------
  function contractEmailHtml(req, c, intro) {
    const doc = c.doc, sp = c.signatures.provider, sc = c.signatures.client;
    const F = EM_FONT;
    const para = (t) => escHtml(t).replace(/\n/g, '<br />');
    const sigCell = (g, who, label) => `<td width="50%" valign="top" style="padding:10px 8px 0 0;">
        <p style="margin:0 0 6px;font-family:${F};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#a89f8e;font-weight:700;">${label}</p>
        ${g ? `<img src="${sigUrl(req, c, who)}" alt="Signature of ${escHtml(g.name)}" width="180" style="display:block;width:180px;max-width:100%;height:auto;background:#fffdf8;border-radius:8px;padding:6px;" />
        <p style="margin:8px 0 0;font-family:${F};font-size:14px;color:#ffffff;font-weight:700;">${emSafe(g.name)}</p>
        <p style="margin:2px 0 0;font-family:${F};font-size:12px;color:#a89f8e;">${escHtml(g.role ? g.role + ', ' : '')}signed ${escHtml(new Date(g.at).toLocaleString('en-GB', { timeZone: process.env.MAIL_TIMEZONE || 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}</p>` : '<p style="margin:0;font-family:' + F + ';font-size:13px;color:#a89f8e;">Not signed yet</p>'}
      </td>`;
    const stamp = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:18px auto 4px;"><tr><td align="center" valign="middle" width="132" height="132" style="width:132px;height:132px;border:4px double #d22b20;border-radius:50%;text-align:center;font-family:${F};color:#d22b20;">
        <div style="font-size:10px;letter-spacing:.2em;font-weight:800;">FIRST DIGITALS</div>
        <div style="font-size:19px;letter-spacing:.12em;font-weight:900;margin:5px 0 3px;border-top:2px solid #d22b20;border-bottom:2px solid #d22b20;padding:2px 0;">SIGNED</div>
        <div style="font-size:10px;font-weight:700;letter-spacing:.06em;">${escHtml(niceDate(c.signedAt || c.sentAt))}</div>
        <div style="font-size:9px;font-weight:700;letter-spacing:.14em;margin-top:2px;">${escHtml(c.number)}</div>
      </td></tr></table>`;
    const body = `
<tr><td style="padding:0 4px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td bgcolor="#15120b" style="background:#15120b;border:1px solid #4a3a14;border-radius:18px;padding:28px 26px;" class="em-pad">
      <p style="margin:0 0 10px;font-family:${F};font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:700;color:${EM_GOLD};">Signed contract \u00b7 ${escHtml(doc.number)}</p>
      <h1 class="em-h1" style="margin:0 0 12px;font-family:${F};font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">${escHtml(doc.title)}</h1>
      <p style="margin:0 0 16px;font-family:${F};font-size:15px;line-height:1.6;color:#d9d1c1;">${intro}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #2c2416;">
        <tr><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:13px;color:#a89f8e;width:110px;">Between</td><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:14px;color:#ffffff;font-weight:600;">${emSafe(doc.provider.name)} and ${emSafe(doc.client.name)}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:13px;color:#a89f8e;">Period</td><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:14px;color:#ffffff;font-weight:600;">${doc.days} days, ${escHtml(niceDate(doc.startDate))} to ${escHtml(niceDate(doc.endDate))}</td></tr>
        <tr><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:13px;color:#a89f8e;">Total cost</td><td style="padding:9px 0;border-bottom:1px solid #2c2416;font-family:${F};font-size:18px;color:${EM_GOLD};font-weight:800;">${escHtml(money(doc.currency, doc.total))} <span style="font-size:12px;color:#a89f8e;font-weight:600;">${escHtml(doc.currency)}</span></td></tr>
      </table>
      <p style="margin:18px 0 6px;font-family:${F};font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:${EM_GOLD};font-weight:700;">Deliverables</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${doc.deliverables.map((x, i) => `<tr><td width="30" valign="top" style="padding:5px 0;font-family:${F};font-size:12px;color:${EM_GOLD};font-weight:800;">${String(i + 1).padStart(2, '0')}</td><td style="padding:5px 0;font-family:${F};font-size:14px;color:#ffffff;">${escHtml(x)}</td></tr>`).join('')}</table>
      <p style="margin:18px 0 6px;font-family:${F};font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:${EM_GOLD};font-weight:700;">Terms and conditions</p>
      ${doc.sections.map((x, i) => `<p style="margin:12px 0 4px;font-family:${F};font-size:14px;color:#ffffff;font-weight:700;">${i + 1}. ${escHtml(x.heading)}</p><p style="margin:0;font-family:${F};font-size:13.5px;line-height:1.6;color:#d9d1c1;">${para(x.body)}</p>`).join('')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;border-top:1px solid #2c2416;"><tr>${sigCell(sp, 'provider', 'For ' + escHtml(doc.provider.name))}${sigCell(sc, 'client', 'Client')}</tr></table>
      ${c.status === 'signed' ? stamp : ''}
      <p style="margin:16px 0 0;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:11px;line-height:1.6;color:#a89f8e;word-break:break-all;">Fingerprint (SHA 256): ${escHtml(c.hash)}${c.finalHash ? '<br />Signed record: ' + escHtml(c.finalHash) : ''}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;"><tr><td bgcolor="${EM_GOLD}" style="border-radius:12px;background:linear-gradient(135deg,#fff6c4 0%,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900 100%);">
        <a href="${viewUrl(req, c)}" target="_blank" style="display:inline-block;padding:13px 22px;font-family:${F};font-size:14px;font-weight:800;color:#3b2600;text-decoration:none;border-radius:12px;">View the signed original</a></td></tr></table>
    </td>
  </tr></table>
</td></tr>`;
    return emailShell({ preheader: `${doc.title} ${doc.number}, signed by both parties.`, body });
  }
  function contractText(req, c) {
    const doc = c.doc;
    return [`${doc.title} (${doc.number})`, `Between ${doc.provider.name} and ${doc.client.name}`, `Period: ${doc.days} days, ${niceDate(doc.startDate)} to ${niceDate(doc.endDate)}`, `Total cost: ${money(doc.currency, doc.total)} ${doc.currency}`, '',
      'Deliverables:', ...doc.deliverables.map((x, i) => `${i + 1}. ${x}`), '', 'Terms and conditions:', ...doc.sections.map((x, i) => `${i + 1}. ${x.heading}\n${x.body}`), '',
      `Signed by ${c.signatures.provider.name} for ${doc.provider.name}`, c.signatures.client ? `Signed by ${c.signatures.client.name}` : '', `Fingerprint (SHA 256): ${c.hash}`, '', `View the signed original: ${viewUrl(req, c)}`, '', 'First Digitals'].join('\n');
  }
  async function mailSigned(s, req, c) {
    const creds = mailCreds(s); const owner = ownerInbox(s);
    const out = { client: 'skipped', owner: 'skipped', at: nowIso() };
    if (!creds) return out;
    const subject = `Signed contract ${c.number}: ${c.doc.title}`;
    const text = contractText(req, c);
    const jobs = [];
    if (isEmail(c.doc.client.email)) jobs.push(['client', smtpSend({ creds, to: c.doc.client.email, replyTo: owner || undefined, subject, text,
      html: contractEmailHtml(req, c, `Hi ${emSafe(c.doc.client.name.split(/\s+/)[0])}, here is your signed contract. Both parties have signed it, and it is now locked. Keep this email as your original copy.`) })]);
    if (owner) jobs.push(['owner', smtpSend({ creds, to: owner, replyTo: c.doc.client.email, subject, text,
      html: contractEmailHtml(req, c, `${emSafe(c.doc.client.name)} signed the contract. Both parties have signed it, and it is now locked. Keep this email as your original copy.`) })]);
    const r = await Promise.allSettled(jobs.map((j) => j[1]));
    r.forEach((x, i) => { out[jobs[i][0]] = x.status === 'fulfilled' ? 'sent' : 'failed'; });
    return out;
  }
  async function mailReady(s, req, cl, c) {
    const creds = mailCreds(s);
    if (!creds || !isEmail(cl.email)) return 'skipped';
    const url = loginUrl(req, cl) + '&contract=' + encodeURIComponent(c.id);
    const first = String(cl.name || '').split(/\s+/)[0] || 'there';
    const lines = [
      `Hi ${emSafe(first)}, your contract with First Digitals is ready for you to read and sign.`,
      `<span style="color:#a89f8e">Contract</span> <span style="color:#ffffff;font-weight:700">${escHtml(c.number)} \u00b7 ${escHtml(c.doc.title)}</span><br /><span style="color:#a89f8e">Total cost</span> <span style="color:${EM_GOLD};font-weight:800">${escHtml(money(c.doc.currency, c.doc.total))}</span> <span style="color:#a89f8e">for ${c.doc.days} days</span>`,
      'Open it in your client portal, read it, and sign with your finger, mouse or by typing your name. Once you sign, the signed original is emailed to you.'
    ];
    const html = simpleEmail({ preheader: `Your contract ${c.number} is ready to sign.`, kicker: 'Contract', title: 'Your contract is ready to sign', lines, button: 'Review and sign', buttonUrl: url });
    const text = [`Hi ${first},`, '', 'Your contract with First Digitals is ready for you to read and sign.', `Contract ${c.number}: ${c.doc.title}`, `Total cost: ${money(c.doc.currency, c.doc.total)} for ${c.doc.days} days`, '', `Review and sign: ${url}`, '', 'First Digitals'].join('\n');
    try { await smtpSend({ creds, to: cl.email, replyTo: ownerInbox(s) || undefined, subject: `Your contract ${c.number} is ready to sign`, text, html }); return 'sent'; }
    catch (e) { return 'failed'; }
  }

  // ============================================================
  // ADMIN ROUTES
  // ============================================================
  app.get('/api/portal-admin/clients/:id/contracts', requireAuth, wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = await readStore();
    const cl = P(s).clients.find((x) => x.id === req.params.id);
    if (!cl) return res.status(404).json({ error: 'Client not found.' });
    const sig = P(s).adminSign || null;
    res.json({ contracts: list(s).filter((c) => c.clientId === cl.id).map(adminOut).reverse(), savedSignature: sig ? { name: sig.name, role: sig.role || '', method: sig.method, typed: sig.typed || '', image: sig.image } : null });
  }));

  app.post('/api/portal-admin/clients/:id/contracts', requireAuth, wrap(async (req, res) => {
    let out = null, err = '';
    await mutateStore((s) => {
      const cl = P(s).clients.find((x) => x.id === req.params.id);
      if (!cl) { err = 'Client not found.'; return; }
      const from = req.body && req.body.fromId ? list(s).find((x) => x.id === req.body.fromId && x.clientId === cl.id) : null;
      const base = from ? snapOf(from) : starter(s, cl);
      const c = {
        id: newId(), clientId: cl.id, number: nextNumber(s), status: 'draft', starter: !from, ...base,
        provider: { name: 'First Digitals', email: ownerInbox(s) || '' }, client: { name: cl.name, email: cl.email },
        createdAt: nowIso(), updatedAt: nowIso(), versions: [], signatures: {}
      };
      if (from) c.deliverables = c.deliverables.map((x) => ({ ...x, id: newId() }));
      list(s).push(c);
      out = adminOut(c);
    });
    if (err) return res.status(404).json({ error: err });
    res.json({ ok: true, contract: out });
  }));

  function draftRoute(fn) {
    return wrap(async (req, res) => {
      let out = null, err = '', code = 400, extra = {};
      await mutateStore((s) => {
        const c = list(s).find((x) => x.id === req.params.cid);
        if (!c) { err = 'Contract not found.'; code = 404; return; }
        if (c.status !== 'draft') { err = 'This contract was already sent, so it is locked. Cancel it and make a new one to change anything.'; code = 409; return; }
        const r = fn(s, c, req.body || {});
        if (r && r.error) { err = r.error; return; }
        extra = r || {};
        c.updatedAt = nowIso();
        out = adminOut(c);
      });
      if (err) return res.status(code).json({ error: err });
      res.json({ ok: true, contract: out, ...extra });
    });
  }

  app.put('/api/portal-admin/contracts/:cid', requireAuth, draftRoute((s, c, b) => {
    const next = cleanDraft(b, snapOf(c));
    if (JSON.stringify(next) !== JSON.stringify(snapOf(c))) { pushVersion(c, 'Edited'); Object.assign(c, next); }
  }));

  app.post('/api/portal-admin/contracts/:cid/ai', requireAuth, draftRoute((s, c, b) => {
    const text = cleanText(b.command, 3000);
    if (!text) return { error: 'Tell me what to change.' };
    const before = snapOf(c);
    const work = JSON.parse(JSON.stringify(before));
    const r = runCommands(work, text);
    if (r.applied.length) { pushVersion(c, 'AI: ' + text.slice(0, 80)); Object.assign(c, cleanDraft(work, before)); }
    return { applied: r.applied, failed: r.failed };
  }));

  app.post('/api/portal-admin/contracts/:cid/undo', requireAuth, draftRoute((s, c) => {
    const v = (c.versions || []).pop();
    if (!v) return { error: 'Nothing to undo.' };
    Object.assign(c, v.snap);
    return { undone: v.note };
  }));

  app.delete('/api/portal-admin/contracts/:cid', requireAuth, wrap(async (req, res) => {
    let err = '';
    await mutateStore((s) => {
      const c = list(s).find((x) => x.id === req.params.cid);
      if (!c) { err = 'Contract not found.'; return; }
      if (c.status !== 'draft') { err = 'Only drafts can be deleted. Sent contracts stay on record.'; return; }
      P(s).contracts = list(s).filter((x) => x.id !== c.id);
    });
    if (err) return res.status(409).json({ error: err });
    res.json({ ok: true });
  }));

  app.post('/api/portal-admin/contracts/:cid/send', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const sig = cleanSig(b.signature, ipOf(req), req.headers['user-agent']);
    if (sig.error) return res.status(400).json({ error: sig.error });
    let out = null, err = '', code = 400, cl = null, frozen = null;
    await mutateStore((s) => {
      const c = list(s).find((x) => x.id === req.params.cid);
      if (!c) { err = 'Contract not found.'; code = 404; return; }
      if (c.status !== 'draft') { err = 'This contract was already sent.'; code = 409; return; }
      const client = P(s).clients.find((x) => x.id === c.clientId);
      if (!client) { err = 'Client not found.'; code = 404; return; }
      const prob = problems(c);
      if (prob.length) { err = prob.join(' '); return; }
      c.client = { name: client.name, email: client.email };
      c.provider = { name: 'First Digitals', email: ownerInbox(s) || c.provider.email || '' };
      c.sentAt = nowIso();
      c.doc = canonicalDoc(c);
      c.hash = docHash(c.doc);
      c.signatures = { provider: sig };
      c.status = 'sent';
      c.versions = [];
      if (b.saveSignature) P(s).adminSign = { name: sig.name, role: sig.role, method: sig.method, typed: sig.typed, image: sig.image, at: nowIso() };
      note(s, c, `Contract ${c.number} is ready for you to sign.`);
      cl = { ...client }; frozen = JSON.parse(JSON.stringify(c));
      out = adminOut(c);
    });
    if (err) return res.status(code).json({ error: err });
    let mailed = 'skipped';
    if (b.notify !== false && pushClient) await pushClient(cl, { title: `Contract ${frozen.number} is ready to sign`, body: 'Open it in your project space to read and sign.', url: `/my-project/?contract=${frozen.id}`, tag: 'fd-contract' }, { always: true });
    if (b.notify !== false) {
      const s = await readStore();
      mailed = await mailReady(s, req, cl, frozen);
      await mutateStore((s2) => { const c = list(s2).find((x) => x.id === frozen.id); if (c) c.mail = { ...(c.mail || {}), ready: mailed, readyAt: nowIso() }; }).catch(() => {});
    }
    res.json({ ok: true, contract: out, mailed });
  }));

  app.post('/api/portal-admin/contracts/:cid/void', requireAuth, wrap(async (req, res) => {
    let out = null, err = '';
    await mutateStore((s) => {
      const c = list(s).find((x) => x.id === req.params.cid);
      if (!c) { err = 'Contract not found.'; return; }
      if (c.status !== 'sent') { err = c.status === 'signed' ? 'A contract signed by both parties cannot be cancelled or changed.' : 'Only a sent contract waiting for a signature can be cancelled.'; return; }
      c.status = 'void'; c.voidedAt = nowIso();
      note(s, c, `Contract ${c.number} was cancelled by First Digitals. It can no longer be signed.`);
      out = adminOut(c);
    });
    if (err) return res.status(409).json({ error: err });
    res.json({ ok: true, contract: out });
  }));

  app.post('/api/portal-admin/contracts/:cid/resend', requireAuth, wrap(async (req, res) => {
    const s = await readStore();
    const c = list(s).find((x) => x.id === req.params.cid);
    if (!c || c.status !== 'signed') return res.status(409).json({ error: 'Only signed contracts can be emailed again.' });
    const r = await mailSigned(s, req, c);
    res.json({ ok: true, mail: r });
  }));

  // ============================================================
  // CLIENT ROUTES
  // ============================================================
  app.get('/api/portal/contracts', requireClient(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ contracts: forClient(req.portalStore, req.portalClient) });
  }));

  app.post('/api/portal/contracts/:cid/sign', requireClient(async (req, res) => {
    const me = req.portalClient;
    if (limited('sign:' + me.id, 12, 10 * 60 * 1000)) return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
    const b = req.body || {};
    if (!b.agree) return res.status(400).json({ error: 'Please tick the box to confirm you have read and agree to the contract.' });
    const sig = cleanSig(b.signature, ipOf(req), req.headers['user-agent'], '');
    if (sig.error) return res.status(400).json({ error: sig.error });
    let out = null, err = '', code = 400, done = null;
    await mutateStore((s) => {
      const c = list(s).find((x) => x.id === req.params.cid && x.clientId === me.id);
      if (!c) { err = 'Contract not found.'; code = 404; return; }
      if (c.status === 'signed') { err = 'You already signed this contract.'; code = 409; return; }
      if (c.status !== 'sent') { err = 'This contract was cancelled and can no longer be signed.'; code = 409; return; }
      if (!verifiedOf(c)) { err = 'This contract does not match its original fingerprint, so it cannot be signed. Please message us.'; code = 409; return; }
      if (b.hash && b.hash !== c.hash) { err = 'This contract changed while you were reading it. Please reload and read it again.'; code = 409; return; }
      c.signatures.client = sig;
      c.signedAt = sig.at;
      c.status = 'signed';
      c.finalHash = sha([c.hash, sigDigest(c.signatures.provider), sigDigest(sig)].join('|'));
      note(s, c, `Contract ${c.number} is signed by both parties. The signed original was emailed to both of you.`, { seenByAdmin: false, seenByClient: true });
      done = JSON.parse(JSON.stringify(c));
      out = clientOut(c);
    });
    if (err) return res.status(code).json({ error: err });
    const s = await readStore();
    const mail = await mailSigned(s, req, done).catch(() => ({ client: 'failed', owner: 'failed' }));
    await mutateStore((s2) => { const c = list(s2).find((x) => x.id === done.id); if (c) c.mail = { ...(c.mail || {}), signed: mail }; }).catch(() => {});
    res.json({ ok: true, contract: out, emailed: mail.client === 'sent' });
  }));

  // ============================================================
  // PUBLIC (token protected): the locked printable original + signature images for emails
  // ============================================================
  app.get('/api/contracts/:cid/view', wrap(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    const s = await readStore();
    const c = list(s).find((x) => x.id === req.params.cid);
    if (!c || c.status === 'draft' || !safeEq(String(req.query.k || ''), viewToken(c))) return res.status(404).json({ error: 'This contract link is not valid.' });
    res.json({ contract: clientOut(c) });
  }));

  app.get('/api/contracts/:cid/sig/:who.png', wrap(async (req, res) => {
    const s = await readStore();
    const c = list(s).find((x) => x.id === req.params.cid);
    if (!c || !safeEq(String(req.query.k || ''), viewToken(c))) return res.status(404).end();
    const g = c.signatures && c.signatures[req.params.who === 'client' ? 'client' : 'provider'];
    if (!g || !g.image) return res.status(404).end();
    const buf = Buffer.from(g.image.split(',')[1], 'base64');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.end(buf);
  }));

  return { forClient, summaryForClient, runCommands, canonicalDoc, docHash, _loosen: loosen, _applyCommand: applyCommand };
};
module.exports.money = money;
