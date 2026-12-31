'use strict';
// Task 62: each Leads System's own audience + "personalize verified leads".
//  - Who you target (ICP): niche, place, offer, tone, notes. Research starts from it; personal lines use it.
//  - Saved audiences: live filters (email check, list, words, place, a field) a campaign can send to.
//  - Your own fields: extra lead columns you can use in emails as {{field}}.
//  - Personalize verified leads: a built-in writer (free, no key) or your own AI through MCP (personalize_verified).
module.exports = function audience(d) {
  const { app, gate, readStore, mutateStore, G, W, uid, iso, str, slug, bad, act, filterLeads, leadView, vStatus, B } = d;
  const TONES = ['friendly', 'professional', 'direct', 'warm'];
  const VERDICTS = ['safe', 'catch_all', 'risky', 'invalid', 'dangerous', 'disposable', 'unknown', 'unchecked'];
  const ALIASES = ['good', 'bad', 'sendable', 'checked'];
  const RESERVED = new Set(['first_name', 'last_name', 'full_name', 'email', 'company', 'title', 'sender_name', 'sender_first_name', 'sender_email', 'unsubscribe_link']);
  const A = (F) => { const a = F.audience && typeof F.audience === 'object' ? F.audience : {}; return { icp: a.icp || {}, fields: Array.isArray(a.fields) ? a.fields : [], segments: Array.isArray(a.segments) ? a.segments : [], ai_request: a.ai_request || null }; };
  const WA = (F) => { if (!F.audience || typeof F.audience !== 'object' || Array.isArray(F.audience)) F.audience = {}; const a = F.audience; if (!a.icp || typeof a.icp !== 'object') a.icp = {}; if (!Array.isArray(a.fields)) a.fields = []; if (!Array.isArray(a.segments)) a.segments = []; return a; };

  function cleanIcp(b, prev) {
    const o = Object.assign({}, prev || {});
    ['niche', 'location', 'offer', 'notes', 'sender_role'].forEach((k) => { if (b[k] != null) o[k] = str(b[k], k === 'notes' ? 800 : 200); });
    if (b.tone != null) o.tone = TONES.includes(String(b.tone)) ? String(b.tone) : 'friendly';
    if (b.min_followers != null) { const n = Math.round(Number(b.min_followers)); o.min_followers = Number.isFinite(n) && n >= 0 ? Math.min(n, 10000000) : 0; }
    o.updated_at = iso();
    return o;
  }
  function cleanFilters(f) {
    f = f && typeof f === 'object' ? f : {};
    const o = {};
    const vs = (Array.isArray(f.verify) ? f.verify : String(f.verify || '').split(',')).map((x) => String(x).trim()).filter((x) => VERDICTS.includes(x) || ALIASES.includes(x));
    if (vs.length) o.verify = [...new Set(vs)].join(',');
    ['list', 'q', 'location', 'status', 'campaign'].forEach((k) => { if (f[k] != null && String(f[k]).trim()) o[k] = str(f[k], 120); });
    if (f.field && slug(f.field)) { o.field = slug(f.field); o.value = str(f.value == null ? '*' : f.value, 120) || '*'; }
    if (['yes', 'no'].includes(f.personalized)) o.personalized = f.personalized;
    return o;
  }
  function segView(F, sg) { const L = filterLeads(F, sg.filters || {}); const v = { safe: 0, catch_all: 0, risky: 0, invalid: 0, dangerous: 0, disposable: 0, unknown: 0, unchecked: 0 }; L.forEach((l) => { const k = vStatus(l); v[k] = (v[k] || 0) + 1; }); return Object.assign({}, sg, { count: L.length, verification: v }); }
  function fieldsView(F) {
    const a = A(F); const filled = {};
    a.fields.forEach((f) => { filled[f.key] = 0; });
    F.leads.forEach((l) => a.fields.forEach((f) => { if (String((l.custom || {})[f.key] || '').trim()) filled[f.key]++; }));
    return a.fields.map((f) => Object.assign({}, f, { filled: filled[f.key] || 0, merge: '{{' + f.key + '}}' }));
  }
  function verdictCounts(F) {
    const c = { safe: 0, catch_all: 0, risky: 0, invalid: 0, dangerous: 0, disposable: 0, unknown: 0, unchecked: 0 };
    F.leads.forEach((l) => { const v = vStatus(l); c[v] = (c[v] || 0) + 1; });
    return c;
  }

  app.get(B + '/audience', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const a = A(F);
    res.json({ icp: Object.assign({ niche: '', location: '', offer: '', tone: 'friendly', notes: '', min_followers: 0 }, a.icp), tones: TONES, fields: fieldsView(F), segments: a.segments.map((x) => segView(F, x)), verification: verdictCounts(F), total: F.leads.length, ai_request: a.ai_request });
  }));
  app.put(B + '/audience/icp', gate(async (req, res, u) => {
    let out = null;
    await mutateStore((st) => { const F = W(st); const a = WA(F); a.icp = cleanIcp(req.body || {}, a.icp); act(F, u, 'updated who they target'); out = a.icp; });
    res.json({ ok: true, icp: out });
  }, { human: true, mine: true }));
  app.put(B + '/audience/fields', gate(async (req, res, u) => {
    const list = Array.isArray((req.body || {}).fields) ? req.body.fields : null;
    if (!list) return bad(res, 'Send fields: [{key, label, default}].');
    const seen = new Set(); const out = [];
    for (const f of list.slice(0, 30)) {
      const key = slug(f && (f.key || f.label)); if (!key) continue;
      if (RESERVED.has(key)) return bad(res, `"${key}" is already a built-in field. Pick another name.`);
      if (seen.has(key)) continue; seen.add(key);
      out.push({ key, label: str(f.label || key.replace(/_/g, ' '), 60), default: str(f.default, 200), created_at: f.created_at || iso() });
    }
    await mutateStore((st) => { const F = W(st); WA(F).fields = out; act(F, u, `saved ${out.length} custom field${out.length === 1 ? '' : 's'}`); });
    const s = await readStore(); res.json({ ok: true, fields: fieldsView(G(s)) });
  }, { human: true, mine: true }));
  app.get(B + '/segments', gate(async (req, res) => { const s = await readStore(); const F = G(s); res.json({ segments: A(F).segments.map((x) => segView(F, x)) }); }));
  app.post(B + '/segments', gate(async (req, res, u) => {
    const b = req.body || {}; const name = str(b.name, 80); if (!name) return bad(res, 'Give the audience a name.');
    let out = null; let err = '';
    await mutateStore((st) => { const F = W(st); const a = WA(F); if (a.segments.length >= 40) { err = 'You have 40 saved audiences. Delete one first.'; return; } const sg = { id: uid(), name, filters: cleanFilters(b.filters || b), created_at: iso(), updated_at: iso() }; a.segments.push(sg); act(F, u, `saved the audience "${name}"`); out = segView(F, sg); });
    if (err) return bad(res, err);
    res.json({ ok: true, segment: out });
  }));
  app.put(B + '/segments/:id', gate(async (req, res, u) => {
    const b = req.body || {}; let out = null;
    await mutateStore((st) => { const F = W(st); const sg = WA(F).segments.find((x) => x.id === req.params.id); if (!sg) return; if (b.name != null && str(b.name, 80)) sg.name = str(b.name, 80); if (b.filters) sg.filters = cleanFilters(b.filters); sg.updated_at = iso(); act(F, u, `changed the audience "${sg.name}"`); out = segView(F, sg); });
    if (!out) return bad(res, 'Audience not found.', 404); res.json({ ok: true, segment: out });
  }));
  app.delete(B + '/segments/:id', gate(async (req, res, u) => {
    let ok = false;
    await mutateStore((st) => { const F = W(st); const a = WA(F); const sg = a.segments.find((x) => x.id === req.params.id); if (!sg) return; ok = true; a.segments = a.segments.filter((x) => x.id !== sg.id); F.campaigns.forEach((c) => { if (c.segment_id === sg.id) c.segment_id = ''; }); act(F, u, `deleted the audience "${sg.name}"`); });
    if (!ok) return bad(res, 'Audience not found.', 404); res.json({ ok: true });
  }, { human: true }));
  app.post(B + '/segments/preview', gate(async (req, res) => { // count + a few leads for filters that are not saved yet
    const s = await readStore(); const F = G(s); const L = filterLeads(F, cleanFilters((req.body || {}).filters || req.body)); res.json({ count: L.length, leads: L.slice(-8).reverse().map((l) => leadView(F, l)) });
  }));

  // ---------- personal first lines ----------
  const h = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
  const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n));
  const cityOf = (loc) => String(loc || '').split(',')[0].trim().replace(/\b\w/g, (m) => m.toUpperCase());
  const domainOf = (w) => String(w || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();
  function nicheOf(l, icp) {
    const c = l.custom || {};
    let n = String(c.niche || c.coaching_type || icp.niche || l.title || '').split(/[,;/|]/)[0].trim().toLowerCase();
    n = n.replace(/\b(certified|best|top|professional)\b/g, '').replace(/\s+/g, ' ').trim();
    return n.length > 40 ? '' : n;
  }
  const art = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ');
  function writeFirstLine(l, icp, salt) {
    const c = l.custom || {}; const tone = TONES.includes(icp.tone) ? icp.tone : 'friendly';
    const niche = nicheOf(l, icp); const work = niche ? niche.replace(/\b(coach|consultant|trainer|therapist|mentor)s?$/i, '$1ing').replace(/coaching$/i, 'coaching') : '';
    const city = cityOf(c.location || icp.location);
    const fol = Number(String(c.instagram_followers || '').replace(/[^\d]/g, '')) || 0;
    const ig = !!(c.instagram || c.instagram_url); const site = domainOf(c.website);
    const page = ig ? 'your Instagram' : site ? site : (l.company ? l.company : 'your work');
    const what = work && work !== niche ? `your ${work} content` : niche ? `your ${niche} content` : 'what you share';
    const folLine = fol >= 10000 ? `${fmtN(fol)} people follow you for a reason` : fol >= 1000 ? `${fmtN(fol)} followers is a real community` : '';
    const pick = (arr) => { const a = arr.filter(Boolean); return a[h(l.id + (salt || '')) % a.length]; };
    let s = '';
    if (tone === 'professional') s = pick([
      `I came across ${page}${city ? ` while looking at ${niche || 'coaches'} in ${city}` : ''} and was impressed by how clearly you present ${what.replace(/^your /, 'your ')}.`,
      `I've been looking at ${what} on ${page === 'your Instagram' ? 'Instagram' : page}, and it stands out for how clear and consistent it is.`,
      site && `I spent a few minutes on ${site} and liked how clearly you explain what you offer${niche ? ` as ${art(niche)}${niche}` : ''}.`,
      folLine && `${folLine.charAt(0).toUpperCase() + folLine.slice(1)}, and I can see why after looking at ${page}.`
    ]);
    else if (tone === 'direct') s = pick([
      `Saw ${page}${city ? ` (${city})` : ''}, and ${what} is genuinely good.`,
      `Quick note: I found you through ${page === 'your Instagram' ? 'Instagram' : page} and liked ${what}.`,
      folLine && `${folLine.charAt(0).toUpperCase() + folLine.slice(1)}; ${what} clearly works.`
    ]);
    else if (tone === 'warm') s = pick([
      `I came across ${page} this week and honestly loved the care you put into ${what}.`,
      city && `It's lovely to find ${art(niche || 'coach')}${niche || 'coach'} in ${city} who shares so openly. ${page === 'your Instagram' ? 'Your Instagram' : page.charAt(0).toUpperCase() + page.slice(1)} made my day.`,
      folLine && `I can see why ${folLine.replace(/ is a real community$/, ' feel at home with you').replace(/ people follow you for a reason$/, ' people follow you')}; ${what} feels so genuine.`,
      site && `I spent some time on ${site} and could really feel how much you care about the people you help.`
    ]);
    else s = pick([
      `I came across ${page}${city ? ` while looking at ${niche || 'coaches'} in ${city}` : ''} and really liked ${what}.`,
      `${what.charAt(0).toUpperCase() + what.slice(1)} on ${page === 'your Instagram' ? 'Instagram' : page} caught my eye${folLine ? `, and ${folLine}` : ''}.`,
      site && `I had a look at ${site} and loved how clearly you explain what you do${niche ? ` as ${art(niche)}${niche}` : ''}.`,
      folLine && `${folLine.charAt(0).toUpperCase() + folLine.slice(1)}, and after scrolling ${page} I can see why.`
    ]);
    return String(s || `I came across ${page} and really liked ${what}.`).replace(/\s+/g, ' ').replace(/ ,/g, ',').trim().slice(0, 240);
  }
  function writeOfferLine(l, icp) {
    const offer = String(icp.offer || '').trim().replace(/\.$/, ''); if (!offer) return '';
    const niche = nicheOf(l, icp); const role = String(icp.sender_role || '').trim();
    const who = niche ? (/s$/.test(niche) ? niche : /(ch|sh|x|z)$/.test(niche) ? niche + 'es' : /[^aeiou]y$/.test(niche) ? niche.slice(0, -1) + 'ies' : niche + 's') : 'people like you';
    return (role ? `I'm ${art(role)}${role} and I help ${who} ` : `I help ${who} `) + offer.replace(/^(i |we )?(help|helps)( you)?\s*/i, '').replace(/^to /i, '') + '.';
  }
  // which leads count as "verified" for personalizing
  function targets(F, b) {
    const verdicts = (Array.isArray(b.verdicts) ? b.verdicts : String(b.verdicts || b.verify || 'safe').split(',')).map((x) => String(x).trim()).filter((x) => VERDICTS.includes(x));
    if (b.include_catch_all && !verdicts.includes('catch_all')) verdicts.push('catch_all');
    const q = { verify: (verdicts.length ? verdicts : ['safe']).join(',') };
    if (b.segment_id) q.segment = String(b.segment_id); if (b.list_id) q.list = String(b.list_id);
    let L = filterLeads(F, q);
    if (Array.isArray(b.lead_ids) && b.lead_ids.length) { const set = new Set(b.lead_ids); L = L.filter((l) => set.has(l.id)); }
    const field = slug(b.field || 'first_line') || 'first_line';
    if (!b.overwrite) L = L.filter((l) => !String((l.custom || {})[field] || '').trim());
    return { L, field, verdicts: q.verify.split(',') };
  }
  // the built-in writer (button) — free, no key
  app.post(B + '/personalize/verified', gate(async (req, res, u) => {
    const b = req.body || {}; const s = await readStore(); const F0 = G(s); const icp = A(F0).icp;
    const { L, field, verdicts } = targets(F0, b);
    if (b.mode === 'ai') { // leave a note for the owner's AI: it sees it in personalize_verified
      await mutateStore((st) => { const F = W(st); WA(F).ai_request = { at: iso(), by: u.name, verdicts, field, count: L.length, segment_id: b.segment_id || '', list_id: b.list_id || '' }; act(F, u, `asked their AI to personalize ${L.length} verified lead${L.length === 1 ? '' : 's'}`); });
      return res.json({ ok: true, queued: true, count: L.length, prompt: `Personalize my verified leads in the Leads System: call the personalize_verified tool${verdicts.join(',') !== 'safe' ? ` with verdicts "${verdicts.join(',')}"` : ''}, write one short, specific first line for each lead from their research notes (no flattery clichés, no placeholders), then save them with leads_personalize as custom field "${field}".` });
    }
    const limit = Math.min(Math.max(Number(b.limit) || 500, 1), 2000);
    const pickL = L.slice(0, limit); const lines = new Map();
    pickL.forEach((l) => { const o = { [field]: writeFirstLine(l, icp, b.variant || '') }; const off = writeOfferLine(l, icp); if (off && b.offer_line !== false) o.offer_line = off; lines.set(l.id, o); });
    let written = 0;
    if (!b.dry_run && lines.size) await mutateStore((st) => { const F = W(st); F.leads.forEach((l) => { const o = lines.get(l.id); if (!o) return; l.custom = Object.assign({}, l.custom || {}, o); l.updated_at = iso(); written++; }); act(F, u, `wrote personal first lines for ${written} verified lead${written === 1 ? '' : 's'}`); });
    res.json({ ok: true, written: b.dry_run ? 0 : written, matched: L.length, field, verdicts, samples: pickL.slice(0, 5).map((l) => ({ lead_id: l.id, email: l.email, name: [l.first_name, l.last_name].filter(Boolean).join(' '), [field]: lines.get(l.id)[field], offer_line: lines.get(l.id).offer_line || '' })), merge: `{{${field}}}`, note: L.length ? '' : 'No verified leads need a first line. Check emails first, or tick "write again".' });
  }));
  // for the owner's AI (MCP: personalize_verified): the verified leads with everything known about them
  app.get(B + '/personalize/verified', gate(async (req, res) => {
    const s = await readStore(); const F = G(s); const a = A(F); const q = req.query || {};
    const { L, field, verdicts } = targets(F, { verdicts: q.verdicts || q.verify, include_catch_all: q.include_catch_all === 'true' || q.include_catch_all === '1', segment_id: q.segment_id, list_id: q.list_id, overwrite: q.overwrite === 'true' || q.overwrite === '1', field: q.field });
    const per = Math.min(Math.max(Number(q.limit) || 25, 1), 100);
    res.json({
      field, verdicts, total: L.length, icp: a.icp, ai_request: a.ai_request,
      instructions: `For each lead write ONE short first line (max ~25 words) that shows you looked at them: use research_notes, niche, location, followers, website. No placeholders, no "I hope this finds you well", no made-up facts. Then save all of them in one call: leads_personalize {leads:[{lead_id, custom_fields:{"${field}": "..."}}]}. Emails use it as {{${field}}}.${a.icp.offer ? ` What we offer: ${a.icp.offer}.` : ''}${a.icp.tone ? ` Tone: ${a.icp.tone}.` : ''}`,
      leads: L.slice(0, per).map((l) => { const c = l.custom || {}; return { lead_id: l.id, email: l.email, first_name: l.first_name, last_name: l.last_name, company: l.company, title: l.title, verdict: vStatus(l), research: { niche: c.niche || '', location: c.location || '', instagram: c.instagram || '', followers: c.instagram_followers || '', posts: c.instagram_posts || '', website: c.website || '', linkedin: c.linkedin || '', notes: String(c.research_notes || '').slice(0, 900) }, current: { [field]: c[field] || '', opener: c.opener || '' } }; })
    });
  }));
  app.post(B + '/personalize/done', gate(async (req, res, u) => { await mutateStore((st) => { const F = W(st); WA(F).ai_request = null; }); res.json({ ok: true }); }));

  return { A, cleanFilters, writeFirstLine, writeOfferLine, verdictCounts, fieldMap: (F) => { const m = { first_line: '', offer_line: '' }; A(F).fields.forEach((f) => { m[f.key] = f.default || ''; }); return m; } };
};
