/* Browser (Task 53): search the web, Google Maps businesses, images, Pinterest and free media; read pages safely;
   find leads (the AI checks each business website, scores the fit and drafts a first message — you approve); keep saved leads. */
(function () {
  'use strict';
  const main = document.getElementById('brMain');
  const EMBED = /[?&]embed=1/.test(location.search) || window.top !== window;
  if (EMBED) document.documentElement.classList.add('embed');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    map: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5L5 20"/>',
    pin: '<path d="M12 2a7 7 0 0 0-2.6 13.5L8 22l4-3 4 3-1.4-6.5A7 7 0 0 0 12 2z"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M17 9.5h4M3 14.5h4M17 14.5h4"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', back: '<path d="M15 6l-6 6 6 6"/>', fwd: '<path d="M9 6l6 6-6 6"/>', reload: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', down: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>', alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    ig: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>', play: '<path d="M7 5l12 7-12 7z"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  };
  const ic = (n, cls) => `<svg class="${cls || 'ic'}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    let j = {}; try { j = await r.json(); } catch (_) {}
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong (' + r.status + ').'), { status: r.status });
    return j;
  }
  function toast(msg, bad) { const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; $('#wsToasts').appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 3200); }
  async function act(fn, ok) { try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); return null; } }
  function dlg(html, cls) {
    const d = document.createElement('dialog'); if (cls) d.className = cls; d.innerHTML = html; document.body.appendChild(d);
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    $$('[data-close]', d).forEach((b) => { b.onclick = () => d.close(); }); d.showModal(); return d;
  }
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const fav = (u) => { const h = host(u); return h ? `https://icons.duckduckgo.com/ip3/${h}.ico` : ''; };
  const isUrl = (s) => /^https?:\/\//i.test(s) || (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s) && !/\s/.test(s));
  const dur = (s) => { s = Math.round(Number(s) || 0); if (!s) return ''; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const waNum = (p) => { let d = String(p || '').replace(/[^\d]/g, ''); if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1); return d.length >= 10 ? d : ''; };
  const ago = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };

  const S = { view: 'search', st: null, mode: 'web', kind: 'video', q: '', res: null, busy: false, sel: -1, rd: { hist: [], i: -1, data: null, busy: false }, find: { q: '', list: [], busy: false, done: 0, total: 0, picked: {} }, leads: null, lf: 'all', lq: '' };
  const MODES = [['web', 'Web', 'globe'], ['places', 'Businesses', 'map'], ['images', 'Images', 'img'], ['pinterest', 'Pinterest', 'pin'], ['free', 'Free media', 'film']];
  const STATUS = { new: 'New', contacted: 'Contacted', replied: 'Replied', meeting: 'Meeting', won: 'Won', no: 'Not interested' };

  // ---------------- shell ----------------
  function nav() {
    const n = S.leads ? S.leads.length : (S.st ? S.st.leads : 0);
    $('#brNav').innerHTML = [['search', 'Search', 'search'], ['find', 'Find leads', 'target'], ['saved', 'Saved leads', 'list']].map(([k, l, i]) => `<button data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span>${k === 'saved' && n ? `<span class="br-n">${n}</span>` : ''}</button>`).join('');
    $$('#brNav [data-v]').forEach((b) => { b.onclick = () => go(b.dataset.v); });
    $('#brRight').innerHTML = S.st ? `${S.st.me.admin ? `<button class="b b--sm br-aibtn" id="brAi" title="Give your AI a key to surf with this Browser">${ic('bot')}<span class="br-hide">Connect your AI</span></button><button class="b b--sm" id="brSet">${ic('cog')}<span class="br-hide">Settings</span></button>` : `<span class="ws-me">${esc(S.st.me.name)}</span>`}` : '';
    const sb = $('#brSet'); if (sb) sb.onclick = settings; const ab = $('#brAi'); if (ab) ab.onclick = connectAi;
  }
  function go(v) { if (location.hash !== '#' + v) location.hash = v; else route(); }
  function route() { const h = (location.hash || '#search').slice(1); S.view = ['search', 'find', 'saved'].includes(h) ? h : 'search'; nav(); draw(); }
  window.addEventListener('hashchange', route);
  function draw() { if (S.view === 'find') return drawFind(); if (S.view === 'saved') return drawSaved(); return drawSearch(); }
  const hasSearch = () => S.st && (S.st.search.serper.on || S.st.search.tavily.on);
  const setupCard = (what) => `<div class="setup">${ic('alert')}<div><b>${what} needs a free search key.</b><p class="small mut" style="margin:4px 0 10px">Google blocks robots, so the Browser uses a search service. <b>Serper</b> gives real Google results (2,500 free searches, no card) and Google Maps businesses with phone numbers. <b>Tavily</b> gives 1,000 free searches every month. Paste a key once and it works for everyone with access.</p>${S.st && S.st.me.admin ? `<button class="b b--sm b--p" data-setup>${ic('cog')}Add a key</button>` : '<span class="small mut">Ask the admin to add one.</span>'}</div></div>`;
  function bindSetup(r) { $$('[data-setup]', r || main).forEach((b) => { b.onclick = settings; }); }

  // ---------------- search ----------------
  function drawSearch() {
    const r = S.res; const reading = !!S.rd.data || S.rd.busy;
    const needsKey = ['web', 'places', 'images', 'pinterest'].includes(S.mode) && !hasSearch();
    main.innerHTML = `
      <form class="omni" id="omni" role="search">
        <div class="omni__nav"><button type="button" class="b b--ic" id="rBack" aria-label="Back" ${S.rd.i > 0 ? '' : 'disabled'}>${ic('back')}</button><button type="button" class="b b--ic" id="rFwd" aria-label="Forward" ${S.rd.i < S.rd.hist.length - 1 ? '' : 'disabled'}>${ic('fwd')}</button></div>
        <label class="omni__box">${ic(S.mode === 'places' ? 'map' : 'search')}<input id="q" name="q" autocomplete="off" value="${esc(S.q)}" placeholder="${S.mode === 'places' ? 'e.g. real estate companies in Abuja' : S.mode === 'pinterest' ? 'e.g. luxury real estate reel ideas · or paste a Pin link' : S.mode === 'free' ? 'e.g. Lagos skyline at night' : 'Search, or type a web address'}" aria-label="Search or web address"></label>
        <button class="b b--p" type="submit">${ic('search')}<span class="br-hide">Go</span></button>
      </form>
      <div class="modes" role="group" aria-label="Search in">${MODES.map(([k, l, i]) => `<button type="button" class="mode" data-mode="${k}" aria-pressed="${S.mode === k}">${ic(i)}${l}</button>`).join('')}
        ${S.mode === 'free' ? `<span style="width:8px"></span>${[['video', 'Videos'], ['image', 'Photos'], ['audio', 'Music & sounds']].map(([k, l]) => `<button type="button" class="mode" data-kind="${k}" aria-pressed="${S.kind === k}">${l}</button>`).join('')}` : ''}</div>
      ${needsKey ? setupCard(S.mode === 'places' ? 'Business search' : 'Web search') : ''}
      <div class="br-split ${reading ? 'reading' : ''} ${['images', 'pinterest', 'free', 'places'].includes(S.mode) && !reading ? 'solo' : ''}">
        <div class="br-col br-col--res" id="resCol">${resultsHtml(r)}</div>
        ${['images', 'pinterest', 'free', 'places'].includes(S.mode) && !reading ? '' : `<div class="br-col br-col--read">${readerHtml()}</div>`}
      </div>`;
    bindSetup();
    const f = $('#omni'); f.onsubmit = (e) => { e.preventDefault(); const q = f.q.value.trim(); if (!q) return; if (isUrl(q) && S.mode !== 'pinterest') { S.q = q; open(q); } else search(q); };
    $$('[data-mode]').forEach((b) => { b.onclick = () => { S.mode = b.dataset.mode; S.res = null; S.sel = -1; const q = $('#q').value.trim(); if (q && !isUrl(q)) search(q); else drawSearch(); }; });
    $$('[data-kind]').forEach((b) => { b.onclick = () => { S.kind = b.dataset.kind; const q = $('#q').value.trim(); if (q) search(q); else drawSearch(); }; });
    $('#rBack').onclick = () => hist(-1); $('#rFwd').onclick = () => hist(1);
    bindResults(); bindReader();
    if (!S.q && !reading) setTimeout(() => $('#q') && $('#q').focus(), 30);
  }
  async function search(q) {
    S.q = q; S.busy = true; S.res = null; S.sel = -1; S.rd.data = null; drawSearch();
    try {
      const qs = new URLSearchParams({ q, mode: S.mode, kind: S.kind });
      S.res = await api('GET', '/api/web/search?' + qs);
    } catch (e) { S.res = { error: e.message, status: e.status }; }
    S.busy = false; drawSearch();
  }
  function resultsHtml(r) {
    if (S.busy) return '<div class="empty2"><span class="ws-spin"></span> Searching…</div>';
    if (!r) return `<div class="empty2">${ic(S.mode === 'places' ? 'map' : S.mode === 'pinterest' ? 'pin' : S.mode === 'free' ? 'film' : 'globe', 'ic')}<p style="margin:8px 0 0">${S.mode === 'places' ? 'Find businesses on Google Maps with their phone number, website and reviews.' : S.mode === 'pinterest' ? 'Find ideas on Pinterest and send them to a video edit as references.' : S.mode === 'free' ? 'Free videos, photos, music and sound effects you can use in client work.' : 'Search the web, or type a web address to read a page here.'}</p></div>`;
    if (r.error) return r.status === 412 ? '' : `<div class="empty2">${ic('alert')}<p>${esc(r.error)}</p></div>`;
    const items = r.results || r.items || [];
    if (!items.length) return `<div class="empty2">Nothing found for “${esc(r.q)}”. Try other words.${(r.notes || []).length ? '<br><small>' + esc(r.notes.join(' ')) + '</small>' : ''}</div>`;
    if (S.mode === 'places' && r.mode === 'places') return `<p class="small mut" style="margin:4px 0">${items.length} businesses · ${esc(r.engine)}</p><div class="lgrid">${items.map((p, i) => placeCard(p, i)).join('')}</div>`;
    if (r.mode === 'images' || r.mode === 'pinterest') return `<p class="small mut" style="margin:4px 0">${esc(r.engine || '')}${r.mode === 'pinterest' ? ' · ideas only: other people own these pictures' : ''}</p><div class="igrid">${items.filter((x) => x.thumb || x.image).map((x, i) => `<button class="icard" data-img="${i}"><img src="${esc(x.thumb || x.image)}" alt="${esc(x.title || '')}" loading="lazy" referrerpolicy="no-referrer"><span>${esc(x.title || x.source || '')}</span></button>`).join('')}</div>`;
    if (r.mode === 'free') return `${(r.notes || []).length ? `<p class="small mut">${esc(r.notes.join(' '))}</p>` : ''}<div class="rs-grid" style="margin-top:10px">${items.map((x, i) => mediaCard(x, i)).join('')}</div>`;
    return `<p class="small mut" style="margin:4px 0">${esc(r.engine || '')} results</p><div class="res">${items.map((x, i) => `<button class="res__i ${S.sel === i ? 'on' : ''}" data-res="${i}"><span class="res__d"><img src="${esc(fav(x.url))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">${esc(host(x.url))}${x.date ? ' · ' + esc(x.date) : ''}</span><span class="res__t">${esc(x.title)}</span><span class="res__s">${esc(x.snippet)}</span></button>`).join('')}</div>
      ${(r.related || []).length ? `<div class="related" aria-label="Related searches">${r.related.map((x) => `<button data-rel="${esc(x)}">${ic('search')} ${esc(x)}</button>`).join('')}</div>` : ''}`;
  }
  const mediaCard = (x, i) => `<article class="rs-card ${x.kind}"><div class="rs-art">${x.kind === 'video' ? `<video src="${esc(x.preview || x.file)}" poster="${esc(x.thumb || '')}" muted loop playsinline preload="none"></video><span class="rs-dur">${ic('play')}${dur(x.dur)}</span>` : x.kind === 'audio' ? `<div class="rs-audio">${ic('music', 'ic rs-audio__ic')}<audio src="${esc(x.preview || x.file)}" controls preload="none"></audio></div>` : `<img src="${esc(x.thumb || x.file)}" alt="" loading="lazy" referrerpolicy="no-referrer">`}</div>
    <div class="rs-b"><b class="rs-t" title="${esc(x.title)}">${esc(x.title || 'Untitled')}</b><span class="small mut rs-src">${esc(x.src)}${x.author ? ' · ' + esc(x.author) : ''}</span>
    <div class="row rs-act" style="display:flex"><span class="chip ${x.licence && x.licence.credit ? 'chip--warn' : 'chip--ok'} rs-chip" title="${esc((x.licence || {}).name || '')}">${x.licence && x.licence.credit ? 'Credit needed' : 'Free to use'}</span><span class="grow"></span>${x.page ? `<a class="b b--ic b--sm" href="${esc(x.page)}" target="_blank" rel="noopener noreferrer" aria-label="Source page">${ic('ext')}</a>` : ''}<button class="b b--sm b--p" data-send="${i}">${ic('send')}Use</button></div></div></article>`;
  function placeCard(p, i) {
    const L = p.lead;
    return `<article class="lcard ${L ? '' : ''}" data-pc="${i}"><div class="lcard__h">${L ? ring(L.score) : `<span class="ring" style="--v:0"><span>${ic('map')}</span></span>`}<div style="min-width:0"><div class="lcard__n">${esc(p.name)}</div><div class="lcard__sub">${[p.category, p.rating ? `${p.rating}★ (${p.ratingCount})` : ''].filter(Boolean).map(esc).join(' · ')}</div><div class="lcard__sub">${esc(p.address)}</div></div></div>
      <div class="lcard__c">${p.phone ? `<a class="cpill" href="tel:${esc(p.phone.replace(/\s/g, ''))}">${ic('phone')}${esc(p.phone)}</a>` : ''}${p.website ? `<a class="cpill" href="#" data-read="${esc(p.website)}">${ic('globe')}${esc(host(p.website))}</a>` : '<span class="chip chip--warn">No website</span>'}${p.maps ? `<a class="cpill" href="${esc(p.maps)}" target="_blank" rel="noopener noreferrer">${ic('map')}Maps</a>` : ''}</div>
      ${L ? leadBits(L) : ''}
      <div class="lcard__f">${L ? '' : `<button class="b b--sm" data-insp="${i}">${ic('wand')}Check this business</button>`}${L ? `<button class="b b--sm" data-msg="${i}">${ic('chat')}Message</button>` : ''}<button class="b b--sm b--p" data-savep="${i}">${ic('plus')}Save lead</button></div></article>`;
  }
  const ring = (v) => `<span class="ring" style="--v:${v};--c:${v >= 70 ? '#35c47a' : v >= 50 ? '#f0b43c' : '#8d7c78'}" title="Fit score ${v}/100"><span>${v}</span></span>`;
  const contactPills = (L) => [...(L.phones || []).slice(0, 2).map((p) => `<a class="cpill" href="tel:${esc(p)}">${ic('phone')}${esc(p)}</a>`), ...(L.whatsapp || []).slice(0, 1).map((w) => waNum(w) ? `<a class="cpill" href="https://wa.me/${waNum(w)}" target="_blank" rel="noopener noreferrer">${ic('chat')}WhatsApp</a>` : ''), ...(L.emails || []).slice(0, 2).map((e) => `<a class="cpill" href="mailto:${esc(e)}">${ic('mail')}${esc(e)}</a>`), ...Object.entries(L.socials || {}).slice(0, 4).map(([k, u]) => `<a class="cpill" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ic(k === 'instagram' ? 'ig' : 'link')}${esc(k)}</a>`)].join('');
  const leadBits = (L) => `<ul class="why">${(L.why || []).slice(0, 5).map((w) => `<li class="${/^No email|could not|No website on/.test(w) ? 'neg' : ''}">${esc(w)}</li>`).join('')}</ul><div class="lcard__c">${contactPills(L)}</div>${L.error ? `<span class="small mut">${esc(L.error)}</span>` : ''}`;
  function bindResults() {
    const r = S.res; if (!r) return; const items = r.results || r.items || [];
    $$('[data-res]').forEach((b) => { b.onclick = () => { S.sel = Number(b.dataset.res); open(items[S.sel].url); }; });
    $$('[data-rel]').forEach((b) => { b.onclick = () => search(b.dataset.rel); });
    $$('[data-img]').forEach((b) => { b.onclick = () => lightbox(items.filter((x) => x.thumb || x.image)[Number(b.dataset.img)], r.mode); });
    $$('[data-send]').forEach((b) => { b.onclick = () => sendToEdit(items[Number(b.dataset.send)], false); });
    $$('.rs-card.video').forEach((c) => { const v = $('video', c); c.onmouseenter = () => v.play().catch(() => {}); c.onmouseleave = () => v.pause(); });
    $$('[data-read]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); open(a.dataset.read); }; });
    $$('[data-insp]').forEach((b) => { b.onclick = async () => { const p = items[Number(b.dataset.insp)]; b.disabled = true; b.innerHTML = '<span class="ws-spin"></span>Checking'; const j = await act(() => api('POST', '/api/web/inspect', { url: p.website, place: p })); if (j) p.lead = j.lead; drawSearch(); }; });
    $$('[data-msg]').forEach((b) => { b.onclick = () => message(items[Number(b.dataset.msg)].lead); });
    $$('[data-savep]').forEach((b) => { b.onclick = async () => { const p = items[Number(b.dataset.savep)]; b.disabled = true; let L = p.lead; if (!L) { const j = await act(() => api('POST', '/api/web/inspect', { url: p.website, place: p })); if (!j) { b.disabled = false; return; } L = p.lead = j.lead; } await saveLeads([Object.assign({ search: S.q }, L)]); drawSearch(); }; });
  }
  // reader
  async function open(url, fromHist) {
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    S.rd.busy = true; S.rd.err = ''; if (!fromHist) { S.rd.hist = S.rd.hist.slice(0, S.rd.i + 1); S.rd.hist.push(url); S.rd.i = S.rd.hist.length - 1; }
    if (S.view !== 'search') { S.view = 'search'; location.hash = 'search'; }
    drawSearch();
    try { S.rd.data = await api('GET', '/api/web/read?url=' + encodeURIComponent(url)); } catch (e) { S.rd.data = { url, error: e.message }; }
    S.rd.busy = false; drawSearch();
    const b = $('.reader__body'); if (b) b.scrollTop = 0;
    if (window.innerWidth < 980) window.scrollTo({ top: 0 });
  }
  function hist(d) { const i = S.rd.i + d; if (i < 0 || i >= S.rd.hist.length) return; S.rd.i = i; open(S.rd.hist[i], true); }
  function readerHtml() {
    const d = S.rd.data;
    if (S.rd.busy) return `<div class="reader"><div class="reader__bar"><span class="reader__url">${esc(S.rd.hist[S.rd.i] || '')}</span></div><div class="reader__empty"><span class="ws-spin"></span> Opening the page…</div></div>`;
    if (!d) return `<div class="reader"><div class="reader__empty">${ic('globe')}<p><b>Pages open here.</b><br>Clean and safe: no pop-ups, no trackers. Contacts on the page (email, phone, WhatsApp, socials) show at the top.</p></div></div>`;
    const c = d.contacts || {}; const hasC = (c.emails || []).length + (c.phones || []).length + (c.whatsapp || []).length + Object.keys(c.socials || {}).length;
    const part = (pt) => pt.a ? `<a data-go="${esc(pt.a)}">${esc(pt.text)}</a>` : esc(pt.text);
    const block = (b) => b.t === 'h' ? `<h${b.l + 1} class="rb-h rb-h${b.l}">${b.parts.map(part).join('')}</h${b.l + 1}>` : b.t === 'img' ? `<img class="rb-img" src="${esc(b.src)}" alt="${esc(b.alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : b.t === 'li' ? `<div class="rb-li">${b.parts.map(part).join('')}</div>` : b.t === 'q' ? `<blockquote class="rb-q">${b.parts.map(part).join('')}</blockquote>` : b.t === 'pre' ? `<pre class="rb-pre">${b.parts.map((p) => esc(p.text)).join('')}</pre>` : `<p class="rb-p">${b.parts.map(part).join('')}</p>`;
    return `<div class="reader">
      <div class="reader__bar"><button class="b b--ic b--sm br-mback" id="rClose" aria-label="Back to results">${ic('back')}</button><span class="reader__url"><img src="${esc(fav(d.url))}" alt="" onerror="this.style.display='none'">${esc(d.url)}</span>
        <button class="b b--ic b--sm" id="rReload" aria-label="Reload">${ic('reload')}</button>${d.kind === 'html' && !d.pin ? `<button class="b b--sm" id="rInsp">${ic('wand')}<span class="br-hide">Check business</span></button>` : ''}${d.pin ? `<button class="b b--sm b--p" id="rPin">${ic('send')}Send to an edit</button>` : ''}<a class="b b--ic b--sm" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open the real site">${ic('ext')}</a></div>
      ${hasC ? `<div class="contacts"><b>Contacts</b>${contactPills({ phones: c.phones, whatsapp: c.whatsapp, emails: c.emails, socials: c.socials })}</div>` : ''}
      <div class="reader__body">
        ${d.error ? `<div class="reader__empty">${ic('alert')}<p>${esc(d.error)}</p><a class="b" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${ic('ext')}Open the real site</a></div>` : `
        <h1>${esc(d.title || host(d.url))}</h1>${d.description ? `<p class="reader__desc">${esc(d.description)}</p>` : ''}
        ${d.image && !(d.blocks || []).some((b) => b.src === d.image) ? `<img class="reader__hero" src="${esc(d.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
        ${d.thin ? `<p class="small mut">${ic('alert')} This site builds its page with scripts, so little text came through. Use “Open the real site” to see it fully.</p>` : ''}
        ${(d.blocks || []).map(block).join('')}
        ${d.kind === 'video' ? `<video src="${esc(d.url)}" controls style="width:100%;border-radius:12px"></video>` : ''}
        ${(d.links || []).length ? `<details class="br-links"><summary>Links on this page (${d.links.length})</summary><ul>${d.links.slice(0, 200).map((l) => `<li><a data-go="${esc(l.u)}">${esc(l.t || l.u)}</a> <span class="small mut">${esc(host(l.u))}</span></li>`).join('')}</ul></details>` : ''}`}
      </div></div>`;
  }
  function bindReader() {
    $$('[data-go]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const u = a.dataset.go; if (/^https?:/.test(u)) open(u); }; });
    const rc = $('#rClose'); if (rc) rc.onclick = () => { S.rd.data = null; drawSearch(); };
    const rr = $('#rReload'); if (rr) rr.onclick = () => open(S.rd.hist[S.rd.i], true);
    const ri = $('#rInsp'); if (ri) ri.onclick = async () => { ri.disabled = true; ri.innerHTML = '<span class="ws-spin"></span>Checking'; const j = await act(() => api('POST', '/api/web/inspect', { url: S.rd.data.url })); ri.disabled = false; ri.innerHTML = ic('wand') + '<span class="br-hide">Check business</span>'; if (j) leadDialog(j.lead); };
    const rp = $('#rPin'); if (rp) rp.onclick = () => sendToEdit(Object.assign({ file: S.rd.data.pin.image, kind: 'image', ext: 'jpg', ref: true, page: S.rd.data.pin.url }, S.rd.data.pin), true);
  }
  function lightbox(x, mode) {
    const d = dlg(`<div class="dlg__h"><h2 class="grow" style="font-size:16px;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.title || x.source || 'Picture')}</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b lightbox"><img src="${esc(x.image || x.thumb)}" alt="${esc(x.title || '')}" referrerpolicy="no-referrer">${mode === 'pinterest' ? `<p class="small mut" style="margin:0">${ic('alert')} Someone else owns this picture. Use it as an idea for the look, not in the video.</p>` : `<p class="small mut" style="margin:0">From ${esc(x.source || host(x.url))}. Pictures from Google may be copyrighted; use them as references, or search <b>Free media</b> for pictures you can use.</p>`}</div>
      <div class="dlg__f">${x.url ? `<button class="b" data-rd>${ic('eye')}Read the page</button><a class="b" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${ic('ext')}Open</a>` : ''}<button class="b b--p" data-sd>${ic('send')}Send to an edit</button></div>`, 'wide');
    const rd = $('[data-rd]', d); if (rd) rd.onclick = () => { d.close(); S.mode = S.mode === 'pinterest' ? 'pinterest' : S.mode; open(x.url); };
    $('[data-sd]', d).onclick = () => { d.close(); sendToEdit(Object.assign({ file: x.image, kind: 'image', ext: ((x.image || '').match(/\.(png|jpe?g|webp|gif)/i) || [0, 'jpg'])[1].toLowerCase().replace('jpeg', 'jpg'), ref: true, page: x.url, src: mode === 'pinterest' ? 'Pinterest' : (x.source || host(x.url)) }, x), true); };
  }
  // send a picture / free file to a workspace video edit
  async function sendToEdit(item, asRef) {
    let list; try { list = (await api('GET', '/api/ws')).projects.filter((p) => p.level === 'admin' || p.level === 'edit'); } catch (e) { return toast(e.message, true); }
    if (!list.length) return toast('No workspace you can edit yet. Make one in Workspaces first.', true);
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">Send to a video edit</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><p class="small mut" style="margin:0">${asRef ? 'It goes to <b>References</b>: an idea for the look, never used in the video.' : `It goes to <b>Extras</b> with its licence (${esc((item.licence || {}).name || 'free')}).`}</p>
      <label class="lab">Workspace<select class="in" name="ws">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
      <label class="lab">Edit<select class="in" name="ed"><option>Loading…</option></select></label></div>
      <div class="dlg__f"><button class="b" type="button" data-close>Cancel</button><button class="b b--p" type="submit">${ic('send')}Send</button></div></form>`);
    const f = $('form', d);
    const loadEd = async () => { f.ed.innerHTML = '<option>Loading…</option>'; try { const j = await api('GET', '/api/ws/' + f.ws.value); const eds = (j.project.edits || []).filter((x) => !x.archived); f.ed.innerHTML = eds.length ? eds.map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('') : '<option value="">No edits yet: open the AI edit tab to make one</option>'; } catch (e) { f.ed.innerHTML = `<option value="">${esc(e.message)}</option>`; } };
    f.ws.onchange = loadEd; loadEd();
    f.onsubmit = async (e) => { e.preventDefault(); if (!f.ed.value) return toast('Pick an edit, or make one in the AI edit tab first.', true); const btn = $('[type=submit]', f); btn.disabled = true; btn.innerHTML = '<span class="ws-spin"></span>Sending';
      const r = await act(() => api('POST', `/api/ws/${f.ws.value}/edits/${f.ed.value}/resources`, { item, as: asRef ? 'ref' : 'extra' }), asRef ? 'Saved to References' : 'Added to Extras'); if (r) d.close(); else { btn.disabled = false; btn.innerHTML = ic('send') + 'Send'; } };
  }

  // ---------------- lead finder ----------------
  const EXAMPLES = ['real estate companies in Abuja', 'restaurants in Lekki', 'private schools in Abuja', 'fashion brands in Lagos', 'hotels in Port Harcourt', 'law firms in Abuja', 'gyms in Ikeja', 'churches in Abuja'];
  function drawFind() {
    const F = S.find; const pickedN = Object.values(F.picked).filter(Boolean).length;
    const list = F.list.slice().sort((a, b) => (b.lead ? b.lead.score : -1) - (a.lead ? a.lead.score : -1));
    main.innerHTML = `
      <div class="hero"><span class="hero__ic">${ic('target')}</span><div><h1>Find leads</h1><p>Say what kind of businesses you want. The AI searches Google and Google Maps, opens each website, finds their contacts, scores how well they fit First Digitals and drafts a first message. You choose who to save and contact.</p></div></div>
      ${!hasSearch() ? setupCard('The lead finder') : ''}
      <form class="omni" id="findF"><label class="omni__box">${ic('target')}<input name="q" value="${esc(F.q)}" placeholder="e.g. real estate companies in Abuja" autocomplete="off" aria-label="What businesses to find"></label><button class="b b--p" type="submit" ${F.busy || !hasSearch() ? 'disabled' : ''}>${F.busy ? '<span class="ws-spin"></span>Working' : ic('wand') + 'Find leads'}</button></form>
      ${!F.list.length && !F.busy ? `<div class="examples">${EXAMPLES.map((x) => `<button data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      ${F.total ? `<div class="prog" aria-hidden="true"><i style="width:${Math.round(F.done / F.total * 100)}%"></i></div><p class="small mut" style="margin:0">${F.busy ? `Checking websites… ${F.done} of ${F.total}` : `Checked ${F.total} businesses for “${esc(F.q)}”. Best fit first.`}${(F.notes || []).length ? ' · ' + esc(F.notes.join(' ')) : ''}</p>` : F.busy ? '<p class="small mut"><span class="ws-spin"></span> Searching Google and Google Maps…</p>' : ''}
      ${F.list.length ? `<div class="bar" style="margin-top:12px"><button class="b b--sm" id="fAll">${ic('check')}Select good fits (60+)</button><span class="grow"></span><button class="b b--p" id="fSave" ${pickedN ? '' : 'disabled'}>${ic('plus')}Save ${pickedN || ''} lead${pickedN === 1 ? '' : 's'}</button></div>` : ''}
      <div class="lgrid">${list.map((c) => findCard(c, F.list.indexOf(c))).join('')}</div>`;
    bindSetup();
    const f = $('#findF'); f.onsubmit = (e) => { e.preventDefault(); const q = f.q.value.trim(); if (q) findRun(q); };
    $$('[data-ex]').forEach((b) => { b.onclick = () => { f.q.value = b.dataset.ex; findRun(b.dataset.ex); }; });
    $$('[data-pick]').forEach((x) => { x.onchange = () => { F.picked[x.dataset.pick] = x.checked; drawFind(); }; });
    $$('[data-fmsg]').forEach((b) => { b.onclick = () => message(F.list[Number(b.dataset.fmsg)].lead); });
    $$('[data-fread]').forEach((b) => { b.onclick = () => open(b.dataset.fread); });
    const all = $('#fAll'); if (all) all.onclick = () => { F.list.forEach((c, i) => { if (c.lead && c.lead.score >= 60 && !c.lead.known) F.picked[i] = true; }); drawFind(); };
    const sv = $('#fSave'); if (sv) sv.onclick = async () => { const ls = F.list.filter((c, i) => F.picked[i] && c.lead).map((c) => Object.assign({ search: F.q }, c.lead)); sv.disabled = true; const r = await saveLeads(ls); if (r) { F.list.forEach((c, i) => { if (F.picked[i] && c.lead) c.lead.known = true; }); F.picked = {}; } drawFind(); };
  }
  function findCard(c, i) {
    const L = c.lead; const F = S.find;
    if (!L) return `<article class="lcard wait"><div class="lcard__h"><span class="ring" style="--v:0"><span><span class="ws-spin"></span></span></span><div style="min-width:0"><div class="lcard__n">${esc(c.name || c.title || host(c.website))}</div><div class="lcard__sub">${esc(c.website ? host(c.website) : (c.place || {}).address || '')} · ${esc(c.from)}</div></div></div><p class="small mut" style="margin:0">Checking…</p></article>`;
    return `<article class="lcard has-check ${F.picked[i] ? 'sel' : ''}">${L.known ? '' : `<input type="checkbox" class="lcheck" data-pick="${i}" ${F.picked[i] ? 'checked' : ''} aria-label="Select ${esc(L.name)}">`}
      <div class="lcard__h">${ring(L.score)}<div style="min-width:0"><div class="lcard__n">${esc(L.name || host(L.website))}</div><div class="lcard__sub">${[L.category, L.rating ? `${L.rating}★ (${L.ratingCount})` : '', c.from].filter(Boolean).map(esc).join(' · ')}</div>${L.website ? `<div class="lcard__sub">${esc(host(L.website))}</div>` : ''}</div></div>
      ${L.known ? '<span class="chip chip--ok" style="align-self:flex-start">Saved</span>' : ''}
      ${leadBits(L)}
      <div class="lcard__f"><button class="b b--sm" data-fmsg="${i}">${ic('chat')}Draft message</button>${L.website ? `<button class="b b--sm" data-fread="${esc(L.website)}">${ic('eye')}Read site</button>` : ''}</div></article>`;
  }
  async function findRun(q) {
    const F = S.find; F.q = q; F.busy = true; F.list = []; F.picked = {}; F.done = 0; F.total = 0; F.notes = []; drawFind();
    let j; try { j = await api('POST', '/api/web/find', { q }); } catch (e) { F.busy = false; toast(e.message, true); return drawFind(); }
    F.list = j.candidates.map((c) => Object.assign({}, c)); F.total = F.list.length; F.notes = j.notes || []; drawFind();
    if (!F.total) { F.busy = false; toast('Nothing found. Try other words or another city.', true); return drawFind(); }
    let next = 0; let last = 0;
    const work = async () => { while (next < F.list.length) { const c = F.list[next++]; try { const r = await api('POST', '/api/web/inspect', { url: c.website, place: c.place }); c.lead = r.lead; if (!c.lead.name && c.title) c.lead.name = c.title.split(/\s[|\-–—:]\s/)[0]; } catch (e) { c.lead = { name: c.name || c.title || host(c.website), website: c.website, score: 0, why: [e.message], emails: [], phones: [], whatsapp: [], socials: {}, pitch: [], message: '' }; } F.done++; if (Date.now() - last > 600 && S.view === 'find') { last = Date.now(); drawFind(); } } };
    await Promise.all([work(), work(), work(), work()]);
    F.busy = false; if (S.view === 'find') drawFind();
  }
  async function saveLeads(ls) {
    const r = await act(() => api('POST', '/api/web/leads', { leads: ls }));
    if (!r) return null;
    toast(r.added.length ? `Saved ${r.added.length} lead${r.added.length === 1 ? '' : 's'}${r.skipped.length ? ` (${r.skipped.length} already saved)` : ''}` : 'Already saved');
    S.leads = null; loadLeads(); return r;
  }
  function leadDialog(L) {
    const d = dlg(`<div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">${esc(L.name || host(L.website))}</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><div class="lcard__h">${ring(L.score)}<div><div class="lcard__sub">${esc(host(L.website))}</div><div class="small mut">Fit score: how much First Digitals can help them, and whether you can reach them.</div></div></div>${leadBits(L)}${L.description ? `<p class="small mut" style="margin:0">${esc(L.description)}</p>` : ''}</div>
      <div class="dlg__f"><button class="b" data-m>${ic('chat')}Draft message</button><button class="b b--p" data-s ${L.known ? 'disabled' : ''}>${ic('plus')}${L.known ? 'Already saved' : 'Save lead'}</button></div>`);
    $('[data-m]', d).onclick = () => { d.close(); message(L); };
    $('[data-s]', d).onclick = async () => { const r = await saveLeads([Object.assign({ search: S.q }, L)]); if (r) d.close(); };
  }
  // the drafted first message: you edit it, then send by WhatsApp, email or copy
  function message(L, saved) {
    const wa = waNum((L.whatsapp || [])[0]) || waNum((L.phones || [])[0]); const em = (L.emails || [])[0];
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">Message to ${esc(L.name || 'this business')}</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><p class="small mut" style="margin:0">The AI wrote this from what it found on their website. Read it and change anything before you send.</p>
      <label class="lab">Message<textarea class="in" name="m" rows="11" maxlength="3000">${esc(L.message || '')}</textarea></label>
      ${!wa && !em ? `<p class="small" style="margin:0;color:var(--warn)">${ic('alert')} No WhatsApp number or email found. Copy the message and send it on their social page.</p>` : ''}</div>
      <div class="dlg__f"><button class="b" type="button" data-copy>${ic('copy')}Copy</button>${em ? `<button class="b" type="button" data-em>${ic('mail')}Email</button>` : ''}${wa ? `<button class="b b--p" type="button" data-wa>${ic('chat')}WhatsApp</button>` : ''}</div></form>`, 'wide');
    const m = () => $('textarea', d).value.trim();
    const mark = async (how) => { if (saved && L.id) { await act(() => api('PATCH', '/api/web/leads/' + L.id, { message: m(), contacted: how })); S.leads = null; loadLeads(); } };
    $('[data-copy]', d).onclick = async () => { try { await navigator.clipboard.writeText(m()); toast('Copied'); } catch (_) { $('textarea', d).select(); toast('Selected: press Copy'); } mark('copied'); };
    const e = $('[data-em]', d); if (e) e.onclick = () => { window.open(`mailto:${encodeURIComponent(em)}?subject=${encodeURIComponent('Quick idea for ' + (L.name || 'your business'))}&body=${encodeURIComponent(m())}`, '_blank'); mark('email'); };
    const w = $('[data-wa]', d); if (w) w.onclick = () => { window.open(`https://wa.me/${wa}?text=${encodeURIComponent(m())}`, '_blank', 'noopener'); mark('WhatsApp'); };
    $('form', d).onsubmit = (ev) => ev.preventDefault();
    if (saved && L.id) $('textarea', d).onchange = () => act(() => api('PATCH', '/api/web/leads/' + L.id, { message: m() }));
  }

  // ---------------- saved leads ----------------
  async function loadLeads() { try { const j = await api('GET', '/api/web/leads'); S.leads = j.leads; } catch (e) { S.leads = []; toast(e.message, true); } nav(); if (S.view === 'saved') drawSaved(); }
  function drawSaved() {
    if (!S.leads) { main.innerHTML = '<div class="ws-loading"><span class="ws-spin"></span> Loading…</div>'; loadLeads(); return; }
    const all = S.leads; const cnt = (k) => all.filter((l) => l.status === k).length;
    const q = S.lq.toLowerCase();
    const aiN = all.filter((l) => l.review).length;
    const list = all.filter((l) => (S.lf === 'all' || (S.lf === 'ai' ? l.review : l.status === S.lf)) && (!q || [l.name, l.website, l.address, l.category, l.notes, (l.emails || []).join(' ')].join(' ').toLowerCase().includes(q)));
    main.innerHTML = `<div class="hero"><span class="hero__ic">${ic('list')}</span><div><h1>Saved leads</h1><p>Businesses you saved from the Browser. Track who you contacted and who replied.</p></div></div>
      <div class="pipe" role="group" aria-label="Filter by status"><button data-lf="all" aria-pressed="${S.lf === 'all'}"><b>${all.length}</b>All</button>${aiN ? `<button data-lf="ai" aria-pressed="${S.lf === 'ai'}" class="pipe__ai"><b>${aiN}</b>From your AI · check</button>` : ''}${Object.entries(STATUS).map(([k, l]) => `<button data-lf="${k}" aria-pressed="${S.lf === k}"><b>${cnt(k)}</b>${l}</button>`).join('')}</div>
      <div class="bar"><label class="omni__box" style="flex:1;max-width:420px">${ic('search')}<input id="lq" value="${esc(S.lq)}" placeholder="Search saved leads" aria-label="Search saved leads"></label><span class="grow"></span><a class="b b--sm" href="/api/web/leads.csv" download>${ic('down')}Download CSV</a><button class="b b--sm b--p" data-v2="find">${ic('target')}Find more</button></div>
      <div class="ltable" style="margin-top:12px">${list.length ? list.map((l) => `<div class="lrow"><span>${ring(l.score)}</span>
        <div style="min-width:0"><button class="b-link lrow__n" data-ld="${esc(l.id)}" style="all:unset;cursor:pointer;font-weight:750;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.name || host(l.website))}</button>${l.review ? `<span class="aibadge">${ic('bot')}From your AI · check</span>` : ''}<div class="small mut" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc([host(l.website), l.category, l.address].filter(Boolean).join(' · '))}</div></div>
        <div class="lrow__c lcard__c" style="min-width:0">${contactPills(l)}</div>
        <div class="lrow__s"><select class="in" data-ls="${esc(l.id)}" aria-label="Status of ${esc(l.name)}" style="min-height:0;padding:7px 9px">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select><div class="small mut" style="margin-top:3px">${l.lastContact ? 'Contacted ' + ago(l.lastContact) : 'Saved ' + ago(l.at)}</div></div>
        <div class="lrow__a bar" style="justify-content:flex-end">${l.review ? `<button class="b b--sm b--p" data-keep="${esc(l.id)}" title="You checked it: keep this lead">${ic('check')}Keep</button>` : ''}<button class="b b--sm" data-lm="${esc(l.id)}">${ic('chat')}Message</button><button class="b b--ic b--sm" data-ld="${esc(l.id)}" aria-label="Details">${ic('eye')}</button></div></div>`).join('') : `<div class="empty2">${all.length ? 'No leads match.' : 'No saved leads yet. Use <b>Find leads</b> or the <b>Businesses</b> search, then save the good ones.'}</div>`}</div>`;
    $$('[data-lf]').forEach((b) => { b.onclick = () => { S.lf = b.dataset.lf; drawSaved(); }; });
    const lq = $('#lq'); lq.oninput = () => { S.lq = lq.value; const pos = lq.selectionStart; drawSaved(); const n = $('#lq'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('[data-v2]').forEach((b) => { b.onclick = () => go(b.dataset.v2); });
    $$('[data-ls]').forEach((x) => { x.onchange = async () => { const r = await act(() => api('PATCH', '/api/web/leads/' + x.dataset.ls, { status: x.value }), 'Updated'); if (r) { Object.assign(S.leads.find((l) => l.id === x.dataset.ls), r.lead); drawSaved(); } }; });
    $$('[data-lm]').forEach((b) => { b.onclick = () => message(S.leads.find((l) => l.id === b.dataset.lm), true); });
    $$('[data-keep]').forEach((b) => { b.onclick = async () => { const r = await act(() => api('PATCH', '/api/web/leads/' + b.dataset.keep, { approve: true }), 'Kept'); if (r) { Object.assign(S.leads.find((l) => l.id === b.dataset.keep), r.lead); drawSaved(); } }; });
    $$('[data-ld]').forEach((b) => { b.onclick = () => savedDialog(S.leads.find((l) => l.id === b.dataset.ld)); });
  }
  function savedDialog(l) {
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">${esc(l.name || host(l.website))}</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><div class="lcard__h">${ring(l.score)}<div><div class="small">${l.website ? `<a href="${esc(l.website)}" target="_blank" rel="noopener noreferrer">${esc(host(l.website))}</a>` : 'No website'}${l.maps ? ` · <a href="${esc(l.maps)}" target="_blank" rel="noopener noreferrer">Google Maps</a>` : ''}</div><div class="small mut">${esc([l.category, l.address, l.rating ? `${l.rating}★ (${l.ratingCount})` : ''].filter(Boolean).join(' · '))}</div></div></div>
      ${leadBits(l)}
      <label class="lab">Status<select class="in" name="status" style="min-height:0">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="lab">Notes<textarea class="in" name="notes" rows="3" maxlength="3000" placeholder="e.g. Spoke to Mrs Ada, call back Monday">${esc(l.notes || '')}</textarea></label>
      <details><summary class="small mut" style="cursor:pointer">History (${(l.log || []).length})</summary><ul class="why" style="margin-top:8px">${(l.log || []).map((g) => `<li>${esc(g.text)} · ${esc(g.by)} · ${ago(g.at)}</li>`).join('')}</ul></details></div>
      <div class="dlg__f"><button class="b b--d" type="button" data-del>${ic('trash')}Delete</button><span class="grow"></span><button class="b" type="button" data-m>${ic('chat')}Message</button><button class="b b--p" type="submit">${ic('check')}Save</button></div></form>`, 'wide');
    const f = $('form', d);
    f.onsubmit = async (e) => { e.preventDefault(); const r = await act(() => api('PATCH', '/api/web/leads/' + l.id, { status: f.status.value, notes: f.notes.value }), 'Saved'); if (r) { Object.assign(l, r.lead); d.close(); drawSaved(); } };
    $('[data-m]', d).onclick = () => { d.close(); message(l, true); };
    $('[data-del]', d).onclick = async () => { if (!confirm('Delete this lead?')) return; if (await act(() => api('DELETE', '/api/web/leads/' + l.id), 'Deleted')) { S.leads = S.leads.filter((x) => x.id !== l.id); d.close(); nav(); drawSaved(); } };
  }

  // ---------------- settings (admin) ----------------
  function settings() {
    const st = S.st; const u = st.usage || {};
    const K = [
      ['serper', 'Serper (Google results + Google Maps businesses)', 'https://serper.dev/signup', '2,500 free searches when you sign up, no card. Best for leads: phone numbers, websites and reviews from Google Maps.', st.search.serper],
      ['tavily', 'Tavily (web search)', 'https://app.tavily.com/sign-in', '1,000 free searches every month, no card. Used when Serper is not set or runs out.', st.search.tavily],
      ['pexels', 'Pexels (free videos + photos)', 'https://www.pexels.com/api/', 'Free. Sign up, then “Your API key”. Huge library of free stock videos.', st.media.pexels],
      ['pixabay', 'Pixabay (free videos + photos)', 'https://pixabay.com/api/docs/', 'Free. Log in and your key is shown on that page under “Parameters”.', st.media.pixabay],
    ];
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">${ic('cog')} Browser settings</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><p class="small mut" style="margin:0">Keys are kept on the server and never shown to workers. Leave a box empty to keep the saved key. Keys set in Vercel also work.</p>
      <div class="keys">${K.map(([k, t, href, note, s]) => `<div class="key"><div class="key__h"><b>${t}</b>${s.on ? `<span class="chip chip--ok">${ic('check')}On${s.from === 'vercel' ? ' (Vercel)' : ''}</span>` : '<span class="chip">Off</span>'}${u[k] ? `<span class="chip">${u[k].month} this month · ${u[k].total} total</span>` : ''}<span class="grow"></span><a class="b b--sm" href="${href}" target="_blank" rel="noopener noreferrer">${ic('ext')}Get a free key</a></div><p>${note}</p><div class="bar"><input class="in" name="${k}" placeholder="${s.on ? 'Saved: ' + esc(s.masked) + ' · paste a new key to replace' : 'Paste the key'}" autocomplete="off" spellcheck="false" style="flex:1">${s.from === 'settings' ? `<button class="b b--sm" type="button" data-rm="${k}">Remove</button>` : ''}</div><span class="small" data-t="${k}"></span></div>`).join('')}
        <details class="key"><summary style="cursor:pointer;font-weight:700">Openverse (optional: more free photos + music)</summary><p>Openverse allows 10 searches a day without a key. For more, register a free app at <a href="https://api.openverse.org/v1/#tag/auth" target="_blank" rel="noopener noreferrer">api.openverse.org</a> and paste the client ID and secret.</p><div class="bar"><input class="in" name="openverseId" placeholder="${st.media.openverse.on ? 'Saved · paste to replace' : 'Client ID'}" autocomplete="off" style="flex:1"><input class="in" name="openverseSecret" placeholder="Client secret" autocomplete="off" style="flex:1"></div></details></div>
      ${st.workers ? `<div><h3 style="margin:6px 0 4px;font-size:15px">${ic('users')} Who else can use the Browser</h3><p class="small mut" style="margin:0 0 8px">Workers you switch on can search, find and save leads at <b>/browser</b>. They cannot see or change keys.</p>
        <div class="keys">${st.workers.length ? st.workers.map((w) => `<label class="key" style="display:flex;gap:10px;align-items:center;padding:9px 12px;cursor:pointer"><input type="checkbox" data-allow="${esc(w.id)}" ${st.allow.includes(w.id) ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--red2)"><span class="grow"><b>${esc(w.name)}</b> <span class="small mut">${esc(w.role)}</span></span></label>`).join('') : '<p class="small mut">No active workers yet.</p>'}</div></div>` : ''}
      </div>
      <div class="dlg__f"><button class="b" type="button" data-close>Close</button><button class="b b--p" type="submit">${ic('check')}Save and test keys</button></div></form>`, 'wide');
    const f = $('form', d);
    f.onsubmit = async (e) => { e.preventDefault(); const body = {}; ['serper', 'tavily', 'pexels', 'pixabay', 'openverseId', 'openverseSecret'].forEach((k) => { const v = f[k].value.trim(); if (v) body[k] = v; }); if (!Object.keys(body).length) return toast('Paste a key first.', true);
      const btn = $('[type=submit]', f); btn.disabled = true; btn.innerHTML = '<span class="ws-spin"></span>Testing';
      const r = await act(() => api('POST', '/api/web/keys', body)); btn.disabled = false; btn.innerHTML = ic('check') + 'Save and test keys';
      if (r) { S.st = Object.assign(S.st, r); const bad = Object.entries(r.tests || {}).filter(([, v]) => v !== 'ok' && v !== 'saved'); toast(bad.length ? bad.map(([k, v]) => `${k}: ${v}`).join(' · ') : 'Saved. Every key works.', !!bad.length); d.close(); nav(); draw(); } };
    $$('[data-rm]', d).forEach((b) => { b.onclick = async () => { const r = await act(() => api('POST', '/api/web/keys', { [b.dataset.rm]: '' }), 'Removed'); if (r) { S.st = Object.assign(S.st, r); d.close(); settings(); draw(); } }; });
    $$('[data-allow]', d).forEach((x) => { x.onchange = async () => { const r = await act(() => api('POST', '/api/web/allow', { workerId: x.dataset.allow, on: x.checked }), x.checked ? 'Access given' : 'Access removed'); if (r) S.st = Object.assign(S.st, r); else x.checked = !x.checked; }; });
  }

  // ---------------- Connect your AI (Task 54b) ----------------
  Object.assign(P, { bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01M9 17h6"/><circle cx="12" cy="3.5" r="1"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3M15 8l2 2"/>' });
  const aiMsg = (base, k) => `You can use my First Digitals Browser to search Google and Google Maps, read websites and find leads.
Read the guide first: ${base}/api/web-ai/guide.md?key=${k}

Then open links like these (change the words after q= or url=):
- Google search: ${base}/api/web-ai/search?key=${k}&mode=web&q=best+video+editors+in+Lagos
- Google Maps businesses: ${base}/api/web-ai/search?key=${k}&mode=places&q=real+estate+companies+in+Abuja
- Read a page: ${base}/api/web-ai/read?key=${k}&url=https://example.com
- Check a business: ${base}/api/web-ai/inspect?key=${k}&url=https://example.com
- Find leads: ${base}/api/web-ai/find?key=${k}&q=restaurants+in+Abuja
- Save a lead for me to check: ${base}/api/web-ai/save?key=${k}&name=...&website=...&phone=...&why=...

Rules: never invent contact details; don't contact anyone yourself; save good leads with a short reason and I will check them. Keep this key private.`;
  let AI = null;
  async function connectAi() {
    try { AI = await api('GET', '/api/web/ai-keys'); } catch (e) { return toast(e.message, true); }
    const d = dlg('<div class="aik"></div>', 'wide'); drawAi(d);
  }
  function drawAi(d) {
    const box = $('.aik', d); const B = AI.base; const mask = (k) => k.slice(0, 8) + '••••••••' + k.slice(-4);
    box.innerHTML = `<div class="dlg__h"><h2 class="grow" style="margin:0;font-size:17px">${ic('bot')} Connect your AI</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b">
        <p style="margin:0">Give your AI (ChatGPT, Claude, Gemini or an agent) a key so it can <b>search Google and Google Maps, read websites, check businesses and find leads</b> through this Browser. It uses your Serper / Tavily keys. Leads it saves are marked <b>From your AI</b> so you check them first.</p>
        ${AI.search ? '' : `<div class="setup" style="margin:0">${ic('alert')}<div><b>Add a free search key first.</b><p class="small mut" style="margin:4px 0 8px">Without Serper or Tavily, your AI can read pages but cannot search Google.</p><button class="b b--sm b--p" type="button" data-setup2>${ic('cog')}Add a key</button></div></div>`}
        ${AI.keys.map((k) => `<div class="aik__k ${k.on ? '' : 'is-off'}" data-k="${esc(k.id)}">
          <div class="aik__h"><span class="aik__ic">${ic('key')}</span><input class="in aik__name" value="${esc(k.name)}" aria-label="Key name" maxlength="40"><span class="small ${k.on ? '' : 'mut'}" style="font-weight:700">${k.on ? 'On' : 'Off'}</span><label class="sw"><input type="checkbox" data-on aria-label="Key switched on" ${k.on ? 'checked' : ''}><span></span></label></div>
          <div class="aik__key"><code data-code>${esc(mask(k.key))}</code><button class="b b--sm" type="button" data-show>${ic('eye')}Show</button><button class="b b--sm" type="button" data-copy="key">${ic('copy')}Copy key</button></div>
          <button class="b b--p aik__msg" type="button" data-copy="msg">${ic('copy')}Copy the message for your AI</button>
          <p class="small mut" style="margin:0">Paste that message into your AI chat. It has the links with your key, so the AI can just open them.</p>
          <div class="aik__row"><label class="small">Searches a day <input class="in" type="number" min="1" max="2000" data-perday value="${k.perDay}" style="width:90px;min-height:0;padding:6px 8px"></label>
            <span class="aik__use"><b>${k.today}</b> / ${k.perDay} used today · ${k.total} total${k.lastUsed ? ' · last used ' + ago(k.lastUsed) : ' · not used yet'}</span></div>
          <div class="aik__row"><label class="chk"><input type="checkbox" data-cansave ${k.canSave ? 'checked' : ''}> Can save leads (you check them)</label><label class="chk"><input type="checkbox" data-canleads ${k.canLeads ? 'checked' : ''}> Can see saved leads</label></div>
          <div class="aik__row" style="justify-content:flex-end"><button class="b b--sm" type="button" data-regen>${ic('reload')}Make a new key</button><button class="b b--sm b--d" type="button" data-delk>${ic('trash')}Delete</button></div>
        </div>`).join('')}
        <form class="aik__new"><input class="in" name="name" placeholder="${AI.keys.length ? 'Another AI, e.g. Claude' : 'Name it, e.g. ChatGPT'}" maxlength="40" style="flex:1"><button class="b ${AI.keys.length ? '' : 'b--p'}" type="submit">${ic('plus')}${AI.keys.length ? 'Add another key' : 'Make a key for my AI'}</button></form>
        <details class="key"><summary style="cursor:pointer;font-weight:700">Other ways to connect</summary>
          <p><b>ChatGPT custom GPT:</b> Create a GPT → Configure → Actions → <i>Import from URL</i>: <code>${esc(B)}/api/web-ai/openapi.json</code>. Authentication: <i>API Key</i>, type <i>Custom</i>, header name <code>X-Browser-Key</code>, and paste your key.</p>
          <p><b>Agents and code:</b> send the header <code>X-Browser-Key: fdb_…</code> on any <code>${esc(B)}/api/web-ai/…</code> link. Guide: <code>${esc(B)}/api/web-ai</code>.</p>
          <p class="small mut">Searches use your free credits: a search counts 1, checking a business 1, finding leads 3. Reading pages and saving leads are free.</p></details>
        <div><h3 style="margin:4px 0 6px;font-size:15px">What your AI did</h3>${AI.log.length ? `<div class="aik__log">${AI.log.slice(0, 30).map((x) => `<div><span class="chip">${esc(x.what)}</span><span class="grow" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.detail)}</span><span class="small mut">${esc(x.name)} · ${ago(x.at)}</span></div>`).join('')}</div>` : '<p class="small mut" style="margin:0">Nothing yet. Every search, page read and saved lead shows here.</p>'}</div>
      </div>
      <div class="dlg__f"><button class="b" type="button" data-close>Done</button></div>`;
    $$('[data-close]', box).forEach((b) => { b.onclick = () => d.close(); });
    const s2 = $('[data-setup2]', box); if (s2) s2.onclick = () => { d.close(); settings(); };
    const patch = async (id, body, ok) => { const r = await act(() => api('PATCH', '/api/web/ai-keys/' + id, body), ok); if (r) { const i = AI.keys.findIndex((x) => x.id === id); AI.keys[i] = r.key; drawAi(d); } };
    $$('[data-k]', box).forEach((el) => {
      const id = el.dataset.k; const k = AI.keys.find((x) => x.id === id);
      $('[data-on]', el).onchange = (e) => patch(id, { on: e.target.checked }, e.target.checked ? 'Key switched on' : 'Key switched off: your AI cannot use it now');
      $('.aik__name', el).onchange = (e) => patch(id, { name: e.target.value }, 'Renamed');
      $('[data-perday]', el).onchange = (e) => patch(id, { perDay: Number(e.target.value) }, 'Daily limit saved');
      $('[data-cansave]', el).onchange = (e) => patch(id, { canSave: e.target.checked }, 'Saved');
      $('[data-canleads]', el).onchange = (e) => patch(id, { canLeads: e.target.checked }, 'Saved');
      $('[data-show]', el).onclick = (e) => { const c = $('[data-code]', el); const sh = c.textContent.includes('•'); c.textContent = sh ? k.key : mask(k.key); e.currentTarget.innerHTML = ic('eye') + (sh ? 'Hide' : 'Show'); };
      $$('[data-copy]', el).forEach((b) => { b.onclick = () => { const t = b.dataset.copy === 'key' ? k.key : aiMsg(B, k.key); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(b.dataset.copy === 'key' ? 'Key copied' : 'Copied. Paste it into your AI chat.'), () => prompt('Copy this', t)); }; });
      $('[data-regen]', el).onclick = async () => { if (confirm('Make a new key? The old key stops working at once, so give your AI the new message.')) patch(id, { regenerate: true }, 'New key made. Copy the new message for your AI.'); };
      $('[data-delk]', el).onclick = async () => { if (!confirm(`Delete the key "${k.name}"? Your AI will no longer be able to use the Browser with it.`)) return; if (await act(() => api('DELETE', '/api/web/ai-keys/' + id), 'Deleted')) { AI.keys = AI.keys.filter((x) => x.id !== id); drawAi(d); } };
    });
    $('.aik__new', box).onsubmit = async (e) => { e.preventDefault(); const r = await act(() => api('POST', '/api/web/ai-keys', { name: e.target.name.value }), 'Key made. Now copy the message for your AI.'); if (r) { AI.keys.push(r.key); drawAi(d); } };
  }

  // ---------------- start ----------------
  (async () => {
    try { S.st = await api('GET', '/api/web/status'); }
    catch (e) { main.innerHTML = `<div class="empty2" style="margin-top:40px">${ic('alert')}<p>${esc(e.message)}</p><a class="b b--p" href="/admin">Log in</a></div>`; return; }
    route();
  })();
})();
