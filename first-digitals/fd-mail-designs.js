'use strict';
// ============================================================
// Email looks for the Leads System (Task 61).
// 15 designs + "No design" (an ordinary email). Nothing here says First Digitals: every design shows only
// the sender's own name, company, picture and signature. Email-safe: tables + inline styles, 600 px wide,
// no web fonts, no outside links unless the sender adds their own website.
//
// render(designId, ctx) -> html (or null for "none")
// ctx = { body (html paragraphs), name, company, role, website, phone, signature, image ('cid:..' | url | ''),
//         shape ('circle' | 'square' | 'logo'), accent ('#rrggbb') }
// ============================================================

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : d);
function mix(a, b, t) { // blend two #rrggbb colours (t = share of b)
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a); const y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const FONT = "Arial,Helvetica,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";
const MONO = "'Courier New',Courier,monospace";

function initials(name) { const p = String(name || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); }
function siteLabel(u) { return String(u || '').replace(/^https?:\/\//i, '').replace(/\/$/, ''); }
function siteHref(u) { const s = String(u || '').trim(); if (!s) return ''; return /^https?:\/\//i.test(s) ? s : 'https://' + s; }
function sigLines(ctx) { return String(ctx.signature || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean); }

// picture: the sender's own image (if allowed) or their initials in a coloured box
function pic(ctx, size, o = {}) {
  const r = ctx.shape === 'square' ? Math.round(size / 6) : ctx.shape === 'logo' ? 0 : size / 2;
  if (ctx.image) {
    if (ctx.shape === 'logo') return `<img src="${esc(ctx.image)}" alt="${esc(ctx.company || ctx.name || '')}" height="${size}" style="display:block;height:${size}px;width:auto;max-width:${size * 3}px;border:0;outline:none">`;
    return `<img src="${esc(ctx.image)}" alt="${esc(ctx.name || '')}" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;border-radius:${r}px;border:0;outline:none;object-fit:cover">`;
  }
  if (o.noInitials) return '';
  const bg = o.bg || ctx.accent; const fg = o.fg || '#ffffff';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="${size}" height="${size}" align="center" valign="middle" style="width:${size}px;height:${size}px;border-radius:${r || 4}px;background:${bg};color:${fg};font:700 ${Math.round(size * 0.38)}px ${FONT};line-height:${size}px">${esc(initials(ctx.name || ctx.company))}</td></tr></table>`;
}
// small text block: name, role · company, website, phone
function who(ctx, o = {}) {
  const c = o.color || '#1f1f1f'; const m = o.muted || '#6b6b6b'; const f = o.font || FONT;
  const role = [ctx.role, ctx.company].filter(Boolean).join(' · ');
  const bits = [];
  if (ctx.name) bits.push(`<div style="font:700 ${o.size || 15}px ${f};color:${c};line-height:1.3">${esc(ctx.name)}</div>`);
  if (role) bits.push(`<div style="font:400 13px ${f};color:${m};line-height:1.5">${esc(role)}</div>`);
  const line = [];
  if (ctx.website) line.push(`<a href="${esc(siteHref(ctx.website))}" style="color:${o.link || ctx.accent};text-decoration:none">${esc(siteLabel(ctx.website))}</a>`);
  if (ctx.phone) line.push(`<span style="color:${m}">${esc(ctx.phone)}</span>`);
  if (line.length) bits.push(`<div style="font:400 13px ${f};line-height:1.6;margin-top:2px">${line.join(' &nbsp;·&nbsp; ')}</div>`);
  sigLines(ctx).forEach((l) => bits.push(`<div style="font:400 13px ${f};color:${m};line-height:1.5">${esc(l)}</div>`));
  return bits.join('');
}
// the email body with a given text style
function bodyBox(ctx, o = {}) {
  const f = o.font || FONT; const c = o.color || '#222222';
  return `<div style="font:400 ${o.size || 15}px/1.6 ${f};color:${c}">${String(ctx.body || '').replace(/<a /g, `<a style="color:${o.link || ctx.accent}" `)}</div>`;
}
const outer = (inner, bg, o = {}) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${o.dark ? 'dark' : 'light'}"></head><body style="margin:0;padding:0;background:${bg};-webkit-text-size-adjust:100%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${bg}"><tr><td align="center" style="padding:${o.pad == null ? 24 : o.pad}px 12px">${inner}</td></tr></table></body></html>`;
const box = (inner, o = {}) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${o.w || 600}px;${o.style || ''}"><tr><td style="${o.td || ''}">${inner}</td></tr></table>`;
// "picture + who" side by side
function sigRow(ctx, size, o = {}) {
  const p = pic(ctx, size, o);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${p ? `<td valign="top" style="padding-right:14px">${p}</td>` : ''}<td valign="middle">${who(ctx, o)}</td></tr></table>`;
}

const DESIGNS = [
  { id: 1, name: 'Clean letter', desc: 'White page, your picture and details under the message.', accent: '#2563eb',
    html: (x) => outer(box(`<div style="padding:8px 4px">${bodyBox(x)}</div><div style="padding:22px 4px 4px;border-top:1px solid #ececec;margin-top:14px">${sigRow(x, 52)}</div>`), '#ffffff') },
  { id: 2, name: 'Accent line', desc: 'A thin colour line on top, simple and personal.', accent: '#e11d48',
    html: (x) => outer(box(`<div style="height:4px;background:${x.accent};border-radius:4px"></div><div style="padding:26px 6px 6px">${bodyBox(x)}</div><div style="padding:18px 6px">${sigRow(x, 46)}</div>`), '#ffffff') },
  { id: 3, name: 'Soft card', desc: 'Your message in a white card on a light grey page.', accent: '#0f766e',
    html: (x) => outer(box(`<div style="padding:32px 30px">${bodyBox(x)}<div style="margin-top:24px">${sigRow(x, 48)}</div></div>`, { style: 'background:#ffffff;border-radius:14px;border:1px solid #e7e7e7' }), '#f3f4f6') },
  { id: 4, name: 'Bold header', desc: 'A colour band with your name or logo at the top.', accent: '#7c3aed',
    html: (x) => outer(box(`<div style="background:${x.accent};padding:22px 28px;border-radius:12px 12px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${x.image ? `<td style="padding-right:12px">${pic(x, 40)}</td>` : ''}<td style="font:700 18px ${FONT};color:#ffffff">${esc(x.company || x.name)}</td></tr></table></div><div style="background:#ffffff;padding:28px;border:1px solid #ececec;border-top:0;border-radius:0 0 12px 12px">${bodyBox(x)}<div style="margin-top:22px">${who(x)}</div></div>`), '#f5f5f7') },
  { id: 5, name: 'Photo signature', desc: 'Big round photo next to your details, like a business card.', accent: '#ea580c',
    html: (x) => outer(box(`<div style="padding:6px 4px">${bodyBox(x)}</div><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;border-left:3px solid ${x.accent}"><tr><td style="padding:4px 16px">${sigRow(x, 72, { size: 16 })}</td></tr></table>`), '#ffffff') },
  { id: 6, name: 'Elegant serif', desc: 'Classic serif letters with a calm, premium feel.', accent: '#92400e',
    html: (x) => outer(box(`<div style="padding:34px 34px 10px">${bodyBox(x, { font: SERIF, size: 16, color: '#2b2522' })}</div><div style="padding:6px 34px 34px"><div style="width:40px;height:1px;background:${x.accent};margin:0 0 16px"></div>${sigRow(x, 50, { font: SERIF })}</div>`, { style: 'background:#fffdf9;border:1px solid #efe7dc' }), '#f7f3ee') },
  { id: 7, name: 'Pastel', desc: 'Soft tinted background in your colour.', accent: '#db2777',
    html: (x) => outer(box(`<div style="padding:30px">${bodyBox(x, { color: '#2d2430' })}<div style="margin-top:22px;padding:16px;background:#ffffff;border-radius:12px">${sigRow(x, 46)}</div></div>`, { style: `background:${mix(x.accent, '#ffffff', 0.9)};border-radius:18px` }), '#ffffff') },
  { id: 8, name: 'Dark', desc: 'Dark page with light text and your colour for links.', accent: '#f59e0b',
    html: (x) => outer(box(`<div style="padding:32px 30px">${bodyBox(x, { color: '#e9e9ee' })}<div style="margin-top:24px;border-top:1px solid #2c2c33;padding-top:18px">${sigRow(x, 48, { color: '#ffffff', muted: '#a1a1aa', bg: x.accent, fg: '#111111' })}</div></div>`, { style: 'background:#16161a;border-radius:14px' }), '#0d0d10', { dark: true }) },
  { id: 9, name: 'Corporate', desc: 'Logo or name on top, a clean divider, neat footer.', accent: '#1d4ed8',
    html: (x) => outer(box(`<div style="padding:22px 28px;border-bottom:2px solid ${x.accent}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td>${x.image ? pic(x, 34) : `<span style="font:700 17px ${FONT};color:#111">${esc(x.company || x.name)}</span>`}</td><td align="right" style="font:400 12px ${FONT};color:#777">${esc(siteLabel(x.website))}</td></tr></table></div><div style="padding:28px">${bodyBox(x)}</div><div style="padding:18px 28px;background:#f7f8fa;border-top:1px solid #eceef2">${who(x, { size: 14 })}</div>`, { style: 'background:#ffffff;border:1px solid #e5e7eb' }), '#eef0f3') },
  { id: 10, name: 'Creative studio', desc: 'A big colour block with your picture for a bold first look.', accent: '#16a34a',
    html: (x) => outer(box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${x.accent};padding:30px 28px;border-radius:16px 16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:14px">${pic(x, 58, { bg: '#ffffff', fg: x.accent })}</td><td><div style="font:800 20px ${FONT};color:#ffffff">${esc(x.name || x.company)}</div><div style="font:400 13px ${FONT};color:${mix(x.accent, '#ffffff', 0.75)}">${esc([x.role, x.company].filter(Boolean).join(' · '))}</div></td></tr></table></td></tr><tr><td style="background:#ffffff;padding:28px;border-radius:0 0 16px 16px">${bodyBox(x)}${(x.website || x.phone || sigLines(x).length) ? `<div style="margin-top:20px;font:400 13px ${FONT};color:#666">${[x.website ? `<a href="${esc(siteHref(x.website))}" style="color:${x.accent};text-decoration:none">${esc(siteLabel(x.website))}</a>` : '', esc(x.phone || '')].concat(sigLines(x).map(esc)).filter(Boolean).join('<br>')}</div>` : ''}</td></tr></table>`), '#f1f5f1') },
  { id: 11, name: 'Personal note', desc: 'Feels hand-written: italic sign-off with your name.', accent: '#0369a1',
    html: (x) => outer(box(`<div style="padding:10px 4px">${bodyBox(x, { size: 16 })}<div style="margin-top:18px;font:italic 400 22px ${SERIF};color:${x.accent}">${esc((x.name || '').split(/\s+/)[0] || x.company || '')}</div><div style="margin-top:14px">${sigRow(x, 40, { size: 14 })}</div></div>`), '#ffffff') },
  { id: 12, name: 'Newsletter lite', desc: 'Header, message and a coloured footer bar.', accent: '#0891b2',
    html: (x) => outer(box(`<div style="padding:20px 28px;background:#ffffff;border-radius:12px 12px 0 0;border-bottom:1px solid #eee"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:10px">${pic(x, 32)}</td><td style="font:700 15px ${FONT};color:#111">${esc(x.company || x.name)}</td></tr></table></div><div style="padding:28px;background:#ffffff">${bodyBox(x)}</div><div style="padding:18px 28px;background:${x.accent};border-radius:0 0 12px 12px">${who(x, { color: '#ffffff', muted: mix(x.accent, '#ffffff', 0.8), link: '#ffffff', size: 14 })}</div>`), '#eef3f5') },
  { id: 13, name: 'Gradient top', desc: 'A soft colour fade across the top of the email.', accent: '#9333ea',
    html: (x) => outer(box(`<div style="height:120px;background:${x.accent};background-image:linear-gradient(135deg,${x.accent},${mix(x.accent, '#ffffff', 0.55)});border-radius:16px 16px 0 0"></div><div style="background:#ffffff;padding:0 28px 28px;border-radius:0 0 16px 16px"><div style="margin-top:-36px;margin-bottom:14px">${pic(x, 72, { bg: mix(x.accent, '#000000', 0.15) })}</div>${bodyBox(x)}<div style="margin-top:20px">${who(x)}</div></div>`), '#f4f2f8') },
  { id: 14, name: 'Framed', desc: 'Your message inside a fine border with a side accent.', accent: '#be123c',
    html: (x) => outer(box(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e8e8e8;border-left:5px solid ${x.accent};border-radius:6px;background:#ffffff"><tr><td style="padding:28px">${bodyBox(x)}<div style="margin-top:22px">${sigRow(x, 44)}</div></td></tr></table>`), '#fafafa') },
  { id: 15, name: 'Mono tech', desc: 'Monospace accents for a modern, technical feel.', accent: '#22c55e',
    html: (x) => outer(box(`<div style="padding:26px 28px">${bodyBox(x, { color: '#1f2328' })}<div style="margin-top:24px;padding:14px 16px;background:#0d1117;border-radius:8px">${sigRow(x, 40, { font: MONO, color: '#e6edf3', muted: '#8b949e', bg: x.accent, fg: '#0d1117', size: 14 })}</div></div>`, { style: 'background:#ffffff;border:1px solid #d0d7de;border-radius:10px' }), '#f6f8fa') }
];

function list() { return DESIGNS.map((d) => ({ id: d.id, name: d.name, desc: d.desc, accent: d.accent })); }
function get(id) { return DESIGNS.find((d) => String(d.id) === String(id)) || null; }
function render(id, ctx) {
  const d = get(id); if (!d) return null;
  const x = Object.assign({}, ctx, { accent: hex(ctx.accent, d.accent) });
  return d.html(x);
}
// the plain-text signature that goes under ordinary emails and the text part of designed ones
function textSignature(ctx) {
  const lines = [ctx.name, [ctx.role, ctx.company].filter(Boolean).join(', '), ctx.website ? siteLabel(ctx.website) : '', ctx.phone].concat(sigLines(ctx)).filter(Boolean);
  return lines.length ? '\n\n--\n' + lines.join('\n') : '';
}
module.exports = { list, get, render, textSignature, initials, _esc: esc };
