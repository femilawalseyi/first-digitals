/* Workspaces (Task 45): admin builds project homes, shares them with chosen workers. */
(function () {
  'use strict';
  const main = document.getElementById('wsMain');
  const EMBED = /[?&]embed=1/.test(location.search) || window.top !== window;
  if (EMBED) document.documentElement.classList.add('embed');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = { // icons (stroke)
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    up: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    play: '<path d="M7 5l12 7-12 7z"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>', file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    down: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    check: '<path d="M5 12l5 5 9-10"/>', alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    script: '<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h4"/>', zip: '<path d="M6 3h9l5 5v13H6z"/><path d="M11 6h2M11 9h2M11 12h2M11 15v3h2v-3z"/>',
  };
  Object.assign(P, { search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', pin: '<path d="M12 2a7 7 0 0 0-2.6 13.5L8 22l4-3 4 3-1.4-6.5A7 7 0 0 0 12 2z"/>' });
  Object.assign(P, { wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5"/>', back: '<path d="M15 6l-6 6 6 6"/>', chevup: '<path d="M6 15l6-6 6 6"/>', chevdn: '<path d="M6 9l6 6 6-6"/>' });
  const ic = (n, cls) => `<svg class="${cls || 'ic'}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
  const S = { me: null, list: [], workers: [], uploads: 'none', limits: {}, p: null, statuses: {}, tab: 'overview', folder: '', dirty: false };

  // ---------- helpers ----------
  async function api(method, url, body) {
    const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch (_) { /* empty */ }
    if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
    return j;
  }
  function toast(msg, bad) {
    const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    $('#wsToasts').appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 3200);
  }
  async function act(fn, ok) { try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); return null; } }
  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); toast((what || 'Link') + ' copied'); }
    catch (_) { window.prompt('Copy this:', text); }
  }
  const ext = (p) => { const m = /\.([a-z0-9]{1,6})$/i.exec(p || ''); return m ? m[1].toLowerCase() : ''; };
  const group = (p) => { const e = ext(p); if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(e)) return 'image'; if (['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(e)) return 'video'; if (['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'].includes(e)) return 'audio'; if (['html', 'htm', 'py', 'js', 'css', 'json', 'md', 'txt', 'csv', 'srt', 'vtt', 'xml', 'yml', 'yaml'].includes(e)) return 'text'; return 'other'; };
  const gIcon = { image: 'img', video: 'film', audio: 'music', text: 'code', other: 'file' };
  const kb = (n) => { n = Number(n) || 0; return n >= 1024 ? (n / 1024).toFixed(n >= 10240 ? 0 : 1) + ' MB' : n + ' KB'; };
  const when = (iso) => { if (!iso) return ''; const d = new Date(iso); const s = (Date.now() - d) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 86400 * 6) return Math.floor(s / 86400) + ' d ago'; return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  const isAdmin = () => S.me && S.me.admin;
  const canEdit = () => S.p && (S.p.level === 'admin' || S.p.level === 'edit');
  const live = () => (S.p.files || []).filter((f) => !f.deleted);
  const thumb = (url, w) => /res\.cloudinary\.com\/.+\/image\/upload\//.test(url) && !/\.svg$/i.test(url) ? url.replace('/image/upload/', `/image/upload/c_fill,w_${w || 360},h_${Math.round((w || 360) * 0.625)},q_auto,f_auto/`) : url;
  // a real download (named file) for Cloudinary pictures, videos and audio; other files open as they are
  const dl = (url, path) => { const m = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload\/)(.*)$/.exec(url || ''); if (!m) return url; const nm = String(path || '').split('/').pop().replace(/\.[^.]+$/, '').replace(/[^\w-]/g, '_').slice(0, 80) || 'file'; return m[1] + 'fl_attachment:' + nm + '/' + m[2]; };
  const statusChip = (st) => st === 'approved' ? `<span class="chip chip--ok">${ic('check')}Approved</span>` : st === 'rejected' ? `<span class="chip chip--bad">${ic('x')}Rejected</span>` : st === 'never-use' ? `<span class="chip chip--bad">${ic('alert')}Never use</span>` : '';
  function dlg(html, cls) {
    const d = document.createElement('dialog'); if (cls) d.className = cls; d.innerHTML = html; document.body.appendChild(d);
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    $$('[data-close]', d).forEach((b) => { b.onclick = () => d.close(); });
    d.showModal(); return d;
  }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise((res) => {
      const d = dlg(`<div class="dlg__h"><h2>${esc(title)}</h2></div><div class="dlg__b"><p style="margin:0">${text}</p></div><div class="dlg__f"><button class="b" data-close>Cancel</button><button class="b ${danger ? 'b--d' : 'b--p'}" data-ok>${esc(okLabel || 'OK')}</button></div>`);
      let ok = false; $('[data-ok]', d).onclick = () => { ok = true; d.close(); }; d.addEventListener('close', () => res(ok));
    });
  }

  // ---------- routing ----------
  function parseHash() { const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')); const [id, tab] = h.split('/'); return { id: id || '', tab: tab || '' }; }
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  async function route() {
    const { id, tab } = parseHash();
    if (!id) { S.p = null; return loadList(); }
    if (id === 'learn') { S.p = null; return loadLearn(); }
    if (!S.p || S.p.id !== id) { S.folder = ''; await loadProject(id); } else if (tab && tab !== S.tab) { S.tab = tab; draw(); }
  }
  function go(id, tab) { const h = id ? '#' + id + (tab && tab !== 'overview' ? '/' + tab : '') : '#'; if (location.hash !== h) location.hash = h; else route(); }

  // ---------- top bar ----------
  function drawMe() {
    const back = $('#wsBack');
    back.href = isAdmin() ? '/admin' : '/team/'; back.setAttribute('aria-label', isAdmin() ? 'Back to admin' : 'Back to the team app');
    $('#wsMe').innerHTML = S.me ? `<span class="ws-me">${isAdmin() ? '<span class="chip chip--red">Admin</span>' : `Signed in as <b>${esc(S.me.name)}</b>`}</span>` : '';
  }
  function loginScreen() {
    main.innerHTML = `<div class="empty" style="max-width:520px;margin:40px auto"><h3>Please log in</h3><p>Workspaces are private. Log in as the admin, or in the team app if the admin shared a workspace with you.</p><div class="row" style="justify-content:center;margin-top:14px"><a class="b b--p" href="/admin">Admin login</a><a class="b" href="/team/">Team app</a></div></div>`;
  }

  // ---------- list ----------
  async function loadList() {
    try {
      const j = await api('GET', '/api/ws');
      Object.assign(S, { me: j.me, list: j.projects, workers: j.workers, uploads: j.uploads, limits: j.limits, learnN: j.learn || 0 });
    } catch (e) { if (e.status === 401) { S.me = null; drawMe(); return loginScreen(); } main.innerHTML = `<div class="empty"><h3>Could not load</h3><p>${esc(e.message)}</p></div>`; return; }
    drawMe(); drawList();
  }
  function drawList() {
    document.title = 'Workspaces | First Digitals';
    const cards = S.list.map((p) => `<a class="ws-card" href="#${esc(p.id)}">
      <div class="ws-card__art ${p.template === 'same-script' ? '' : 'blank'}" aria-hidden="true">${p.template === 'same-script' ? '<b>Same <i>script</i></b><span class="paper"></span>' : ic('folder', 'ic')}</div>
      <h2>${esc(p.name)}</h2>${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ''}
      <div class="ws-card__meta"><span class="chip">${ic('file')}${p.files} files · ${kb(p.size_kb)}</span>${isAdmin() ? `<span class="chip">${ic('users')}${p.shared ? 'Shared with ' + p.shared : 'Only you'}</span>${p.linkOn ? `<span class="chip chip--warn">${ic('link')}AI link on</span>` : ''}` : `<span class="chip ${p.level === 'edit' ? 'chip--ok' : ''}">${p.level === 'edit' ? ic('edit') + 'Can add files' : ic('eye') + 'View only'}</span>`}<span class="chip">${ic('clock')}${when(p.updatedAt)}</span></div></a>`).join('');
    main.innerHTML = `${S.list.length || isAdmin() ? seg('ws') : ''}<div class="ws-hero"><div class="grow"><h1>Workspaces</h1><p>${isAdmin() ? 'Project homes with folders, versions, players and a manifest. Only you can see them, plus the workers you share each one with.' : 'Workspaces the admin shared with you.'}</p></div></div>
      <div class="ws-grid">${cards}${isAdmin() ? `<button class="ws-card ws-new" id="wsNew"><span class="plus">${ic('plus')}</span><b>New workspace</b><span class="small">Start from the two-video template or blank</span></button>` : ''}</div>
      ${!S.list.length && !isAdmin() ? '<div class="empty"><h3>Nothing shared with you yet</h3><p>When the admin shares a workspace with you, it shows up here.</p></div>' : ''}`;
    const nb = $('#wsNew'); if (nb) nb.onclick = newDialog;
  }
  // Workspaces / Training videos switch (Task 57)
  function seg(on) {
    const nW = S.list && S.list.length != null && S.me ? S.list.length : null; const nL = LR.items ? LR.items.length : S.learnN;
    return `<div class="ws-seg" role="tablist" aria-label="Workspaces or training videos">
      <a role="tab" href="#" class="${on === 'ws' ? 'is-on' : ''}" aria-selected="${on === 'ws'}">${ic('folder')}<span>Workspaces</span>${nW != null ? `<em>${nW}</em>` : ''}</a>
      <a role="tab" href="#learn" class="${on === 'learn' ? 'is-on' : ''}" aria-selected="${on === 'learn'}">${ic('cap')}<span>Training videos</span>${nL ? `<em>${nL}</em>` : ''}</a><i class="ws-seg__pill" aria-hidden="true"></i></div>`;
  }
  function newDialog() {
    const hasSS = S.list.some((p) => p.template === 'same-script');
    const d = dlg(`<form method="dialog"><div class="dlg__h"><h2>New workspace</h2><button type="button" class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><div class="tpl" role="radiogroup" aria-label="Template">
        <label><input type="radio" name="t" value="same-script" ${hasSS ? '' : 'checked'}><div><b>THE SAME SCRIPT: two-video explainer</b><span>Version A (Dark Kinetic) + Version B (Vox Collage). Folders mp4 / frames / audio / pics / project, the 8 scenes with timings, both players, the disclaimer and manifest.json, ready for your files.</span></div></label>
        <label><input type="radio" name="t" value="blank" ${hasSS ? 'checked' : ''}><div><b>Blank workspace</b><span>Just folders and files, with versions, sharing and a manifest.</span></div></label></div>
        <label class="f">Name<input class="in" name="n" placeholder="${hasSS ? 'e.g. Client brand video' : 'THE SAME SCRIPT'}" maxlength="80"></label></div>
      <div class="dlg__f"><button type="button" class="b" data-close>Cancel</button><button class="b b--p" type="submit">Create</button></div></form>`);
    $('form', d).onsubmit = async (e) => {
      e.preventDefault(); const t = $('input[name=t]:checked', d).value; const n = $('input[name=n]', d).value.trim();
      const r = await act(() => api('POST', '/api/ws', { template: t, name: n }), 'Workspace created'); if (r) { d.close(); go(r.id); }
    };
  }

  // ---------- Training videos (Task 54): one library for all work; the outside AI studies them and writes back what it learnt ----------
  Object.assign(P, { cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1.4"/>' });
  const LR = { items: null, kinds: {}, filter: 'all', q: '', canUpload: false, aiLinks: 0 };
  const LR_CHIP = { example: 'chip--ok', before_after: '', tutorial: '', avoid: 'chip--bad', inspiration: 'chip--warn' };
  const lrThumb = (it) => it.thumb ? `<img src="${esc(it.thumb)}" alt="" loading="lazy">` : it.type === 'image' ? `<img src="${esc(it.url)}" alt="" loading="lazy">` : it.type === 'video' ? `<video src="${esc(it.url)}#t=1" muted playsinline preload="metadata"></video>` : `<span class="lr-art__ic">${ic(it.type === 'audio' ? 'music' : 'film')}</span>`;
  async function loadLearn() {
    document.title = 'Training videos | Workspaces';
    if (LR.items == null) main.innerHTML = '<div class="ws-loading" role="status"><span class="ws-spin"></span> Loading…</div>';
    try {
      const j = await api('GET', '/api/ws-learn');
      Object.assign(LR, { items: j.items, kinds: j.kinds, canUpload: j.canUpload, aiLinks: j.aiLinks, limits: j.limits }); S.me = j.me; S.uploads = j.uploads;
    } catch (e) { if (e.status === 401) { S.me = null; drawMe(); return loginScreen(); } main.innerHTML = `<div class="empty"><h3>Could not load</h3><p>${esc(e.message)}</p><a class="b" href="#">Back to Workspaces</a></div>`; return; }
    drawMe(); drawLearn();
  }
  function drawLearn() {
    const all = LR.items; const q = LR.q.toLowerCase();
    const list = all.filter((it) => (LR.filter === 'all' || (LR.filter === 'new' ? !(it.ai || []).length : it.kind === LR.filter)) && (!q || [it.title, it.notes, (it.tags || []).join(' '), it.by].join(' ').toLowerCase().includes(q)));
    const studied = all.filter((it) => (it.ai || []).length).length;
    const n = (k) => all.filter((it) => it.kind === k).length;
    main.innerHTML = `${seg('learn')}
      <div class="lr-hero"><span class="lr-hero__ic">${ic('cap')}</span><div class="grow"><h1>Training videos</h1>
        <p>Your outside AI watches these to learn how First Digitals edits. Every workspace's AI link can see this library. After it studies a video, it writes what it learnt under it.</p>
        <div class="row" style="gap:6px;margin-top:10px"><span class="chip">${ic('film')}${all.length} item${all.length === 1 ? '' : 's'}</span><span class="chip ${studied ? 'chip--ok' : ''}">${ic('check')}${studied} studied by the AI</span>${all.length - studied ? `<span class="chip chip--warn">${ic('clock')}${all.length - studied} waiting</span>` : ''}</div></div>
        ${LR.canUpload ? `<button class="b b--p" id="lrAdd">${ic('up')}Add videos</button>` : ''}</div>
      ${isAdmin() && LR.aiLinks === 0 ? `<div class="lr-note">${ic('alert')}<span>Your AI reaches this library through a workspace AI link. Open any workspace → <b>Share</b> → switch on the AI link, then send your AI the link.</span></div>` : ''}
      ${LR.canUpload ? `<div class="lr-drop" id="lrDrop" tabindex="0" role="button" aria-label="Add training videos">${ic('up')}<div><b>Drop videos here</b> or choose files<small>MP4, MOV or WEBM up to ${(LR.limits || {}).video || 100} MB · pictures and audio work too. You add a note on what to learn before it uploads.</small></div></div>` : ''}
      <div class="lr-bar"><div class="seg lr-seg" role="group" aria-label="Show">${[['all', 'All', all.length], ['new', 'Not studied yet', all.length - studied], ...Object.entries(LR.kinds).map(([k, l]) => [k, l.replace(/:.*$/, ''), n(k)])].map(([k, l, c]) => `<button type="button" data-lf="${k}" aria-pressed="${LR.filter === k}">${esc(l)} <span class="lr-n">${c}</span></button>`).join('')}</div>
        <label class="lr-search">${ic('search')}<input id="lrQ" value="${esc(LR.q)}" placeholder="Search notes, tags, titles" aria-label="Search training videos"></label></div>
      <div class="lr-grid">${list.length ? list.map((it) => `<button type="button" class="lr-card" data-lr="${esc(it.id)}">
          <span class="lr-art">${lrThumb(it)}${it.dur ? `<span class="lr-dur">${ic('play')}${dur(it.dur)}</span>` : ''}</span>
          <span class="lr-b"><span class="chip ${LR_CHIP[it.kind] || ''} lr-kind">${esc(it.kindLabel)}</span><b class="lr-t">${esc(it.title)}</b>
          ${it.notes ? `<span class="lr-notes">${esc(it.notes)}</span>` : '<span class="lr-notes lr-notes--empty">No note yet: say what the AI should learn from it.</span>'}
          ${(it.tags || []).length ? `<span class="lr-tags">${it.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</span>` : ''}
          <span class="lr-f">${(it.ai || []).length ? `<span class="lr-ai is-on">${ic('check')}AI studied · ${it.ai.length} lesson${it.ai.length === 1 ? '' : 's'}</span>` : `<span class="lr-ai">${ic('clock')}Not studied yet</span>`}<span class="grow"></span><span class="small mut">${esc(it.by)}</span></span></span></button>`).join('')
        : `<div class="empty" style="grid-column:1/-1"><h3>${all.length ? 'Nothing matches' : 'No training videos yet'}</h3><p>${all.length ? 'Try another filter or search.' : LR.canUpload ? 'Add finished edits you are proud of, before-and-after pairs, tutorials, and examples of what not to do. Write what the AI should learn from each one.' : 'The admin has not added any yet.'}</p></div>`}</div>`;
    $$('[data-lf]').forEach((b) => { b.onclick = () => { LR.filter = b.dataset.lf; drawLearn(); }; });
    const qi = $('#lrQ'); qi.oninput = () => { LR.q = qi.value; const pos = qi.selectionStart; drawLearn(); const n2 = $('#lrQ'); n2.focus(); n2.setSelectionRange(pos, pos); };
    $$('[data-lr]').forEach((b) => { b.onclick = () => lrDetail(LR.items.find((x) => x.id === b.dataset.lr)); });
    $$('.lr-card video').forEach((v) => { const c = v.closest('.lr-card'); c.onmouseenter = () => { v.currentTime = 0; v.play().catch(() => {}); }; c.onmouseleave = () => v.pause(); });
    const pick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'video/*,.mp4,.mov,.webm,.m4v,image/*,audio/*'; inp.onchange = () => { if (inp.files.length) lrAddDialog(Array.from(inp.files)); }; inp.click(); };
    const ab = $('#lrAdd'); if (ab) ab.onclick = pick;
    const dz = $('#lrDrop'); if (dz) {
      dz.onclick = pick; dz.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('on'); }; dz.ondragleave = () => dz.classList.remove('on');
      dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('on'); const fs = Array.from(e.dataTransfer.files || []); if (fs.length) lrAddDialog(fs); };
    }
  }
  const lrType = (f) => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name) ? 'video' : /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name) ? 'image' : /^audio\//.test(f.type) || /\.(mp3|m4a|wav|aac)$/i.test(f.name) ? 'audio' : '';
  const probe = (f) => new Promise((res) => { if (lrType(f) !== 'video') return res({}); const v = document.createElement('video'); const u = URL.createObjectURL(f); let done = false; const fin = (o) => { if (done) return; done = true; URL.revokeObjectURL(u); res(o); }; v.preload = 'metadata'; v.onloadedmetadata = () => fin({ duration: v.duration, width: v.videoWidth, height: v.videoHeight }); v.onerror = () => fin({}); setTimeout(() => fin({}), 4000); v.src = u; });
  function lrAddDialog(files) {
    const lim = LR.limits || { video: 100, image: 10, audio: 100 };
    const rows = files.map((f) => { const t = lrType(f); const mb = f.size / 1048576; return { f, t, bad: !t ? 'Not a video, picture or audio file' : mb > (lim[t] || 100) ? `${mb.toFixed(0)} MB: over ${lim[t]} MB, export it smaller` : '' }; });
    const ok = rows.filter((r) => !r.bad);
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow">${ic('cap')} Add ${files.length} training ${files.length === 1 ? 'video' : 'files'}</h2><button type="button" class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b">
        <div class="lr-files">${rows.map((r, i) => `<div class="lr-file ${r.bad ? 'bad' : ''}" data-i="${i}"><span class="lr-file__ic">${ic(r.t === 'image' ? 'img' : r.t === 'audio' ? 'music' : 'film')}</span><span class="grow" style="min-width:0"><b>${esc(r.f.name)}</b><small>${r.bad ? esc(r.bad) : (r.f.size / 1048576).toFixed(1) + ' MB'}</small><i class="lr-file__bar"></i></span><span class="lr-file__st"></span></div>`).join('')}</div>
        <label class="f">What is it?<select class="in" name="kind">${Object.entries(LR.kinds).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label class="f">What should the AI learn from ${ok.length > 1 ? 'these' : 'it'}?<textarea class="in" name="notes" rows="4" maxlength="3000" placeholder="e.g. Our real estate reel style: hook in the first 2 seconds, cuts on the beat, white bold captions in the bottom third, logo only at the end, 30–45 seconds."></textarea></label>
        <label class="f">Tags <span class="small mut">(optional, comma separated)</span><input class="in" name="tags" maxlength="200" placeholder="e.g. reels, real estate, captions"></label>
        ${ok.length === 1 ? `<label class="f">Title<input class="in" name="title" maxlength="120" value="${esc(ok[0].f.name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_-]+/g, ' '))}"></label>` : ''}
      </div>
      <div class="dlg__f"><button type="button" class="b" data-close>Cancel</button><button class="b b--p" type="submit" ${ok.length ? '' : 'disabled'}>${ic('up')}Upload ${ok.length || ''}</button></div></form>`, 'wide');
    const f = $('form', d); let busy = false;
    d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
    f.onsubmit = async (e) => {
      e.preventDefault(); if (busy) return; busy = true;
      const btn = $('[type=submit]', f); btn.disabled = true; btn.innerHTML = '<span class="ws-spin"></span>Uploading'; $$('[data-close]', d).forEach((b) => { b.disabled = true; });
      const meta = { kind: f.kind.value, notes: f.notes.value, tags: f.tags.value, ...(f.title ? { title: f.title.value } : {}) };
      let good = 0;
      for (const r of rows) {
        if (r.bad) continue;
        const el = $(`.lr-file[data-i="${rows.indexOf(r)}"]`, d); const bar = $('.lr-file__bar', el); const st = $('.lr-file__st', el);
        try {
          const pm = await probe(r.f);
          const sig = await api('POST', '/api/ws-learn/sign', { name: r.f.name, size: r.f.size });
          const fd = new FormData(); fd.append('file', r.f); let up;
          if (sig.mode === 'cloudinary') { Object.entries(sig.fields).forEach(([k, v]) => fd.append(k, v)); const x = await xhr(sig.uploadUrl, fd, (pc) => { bar.style.width = pc + '%'; }); up = { url: x.secure_url, bytes: x.bytes, width: x.width, height: x.height, duration: x.duration }; }
          else { const x = await xhr(sig.url, fd, (pc) => { bar.style.width = pc + '%'; }); up = { url: x.url, bytes: x.bytes }; }
          await api('POST', '/api/ws-learn', { name: r.f.name, ...pm, ...up, ...meta });
          bar.style.width = '100%'; el.classList.add('ok'); st.innerHTML = ic('check'); good++;
        } catch (er) { el.classList.add('bad'); $('small', el).textContent = er.message; st.innerHTML = ic('alert'); }
      }
      busy = false; $$('[data-close]', d).forEach((b) => { b.disabled = false; });
      toast(good ? `Added ${good} training ${good === 1 ? 'item' : 'items'}. Your AI can study ${good === 1 ? 'it' : 'them'} now.` : 'Nothing was added.', !good);
      if (good === rows.filter((r) => !r.bad).length) d.close(); else { btn.innerHTML = 'Done'; btn.disabled = false; f.onsubmit = (ev) => { ev.preventDefault(); d.close(); }; }
      loadLearn();
    };
  }
  function lrDetail(it) {
    if (!it) return; const can = it.canEdit;
    const player = it.type === 'video' ? `<video src="${esc(it.url)}" controls playsinline preload="metadata" poster="${esc(it.thumb || '')}"></video>` : it.type === 'image' ? `<img src="${esc(it.url)}" alt="">` : `<div class="lr-audio">${ic('music')}<audio src="${esc(it.url)}" controls preload="none"></audio></div>`;
    const d = dlg(`<form><div class="dlg__h"><h2 class="grow" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.title)}</h2><button type="button" class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><div class="lr-player">${player}</div>
        <div class="row small mut" style="gap:10px;flex-wrap:wrap">${it.dur ? `<span>${ic('clock')} ${dur(it.dur)}</span>` : ''}${it.w ? `<span>${it.w}×${it.h}</span>` : ''}${it.bytes ? `<span>${(it.bytes / 1048576).toFixed(1)} MB</span>` : ''}<span>Added by ${esc(it.by)} · ${new Date(it.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span><a href="${esc(it.url)}" target="_blank" rel="noopener" download>${ic('down')} Download</a></div>
        ${can ? `<label class="f">Title<input class="in" name="title" maxlength="120" value="${esc(it.title)}"></label>
        <label class="f">What is it?<select class="in" name="kind">${Object.entries(LR.kinds).map(([k, l]) => `<option value="${k}" ${it.kind === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="f">What should the AI learn from it?<textarea class="in" name="notes" rows="4" maxlength="3000">${esc(it.notes || '')}</textarea></label>
        <label class="f">Tags<input class="in" name="tags" maxlength="200" value="${esc((it.tags || []).join(', '))}"></label>`
        : `<div><span class="chip ${LR_CHIP[it.kind] || ''}">${esc(it.kindLabel)}</span></div>${it.notes ? `<p style="margin:0;white-space:pre-wrap">${esc(it.notes)}</p>` : ''}`}
        <div class="lr-learnt"><h3>${ic('cap')} What the AI learnt</h3>${(it.ai || []).length ? it.ai.slice().reverse().map((a) => `<div class="lr-lesson"><p>${esc(a.text)}</p><small>${new Date(a.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}${a.ws ? ' · via ' + esc(a.ws) : ''}</small></div>`).join('') : '<p class="small mut" style="margin:0">Not studied yet. When your AI studies this video it writes its lessons here, so you can check it understood.</p>'}</div>
      </div>
      <div class="dlg__f">${can ? `<button type="button" class="b b--d" data-del>${ic('trash')}Delete</button><span class="grow"></span>${isAdmin() && (it.ai || []).length ? '<button type="button" class="b" data-clear>Clear lessons</button>' : ''}<button class="b b--p" type="submit">${ic('check')}Save</button>` : '<button type="button" class="b" data-close>Close</button>'}</div></form>`, 'wide');
    const f = $('form', d);
    f.onsubmit = async (e) => { e.preventDefault(); if (!can) return d.close(); const r = await act(() => api('PATCH', '/api/ws-learn/' + it.id, { title: f.title.value, kind: f.kind.value, notes: f.notes.value, tags: f.tags.value }), 'Saved'); if (r) { d.close(); loadLearn(); } };
    const del = $('[data-del]', d); if (del) del.onclick = async () => { if (!(await confirmBox('Delete this training video?', `“${esc(it.title)}” and the AI's lessons for it will be removed.`, 'Delete', true))) return; if (await act(() => api('DELETE', '/api/ws-learn/' + it.id), 'Deleted')) { d.close(); loadLearn(); } };
    const cl = $('[data-clear]', d); if (cl) cl.onclick = async () => { if (await act(() => api('PATCH', '/api/ws-learn/' + it.id, { clearAi: true }), 'Lessons cleared. The AI will study it again.')) { d.close(); loadLearn(); } };
  }

  // ---------- one workspace ----------
  async function loadProject(id, keepTab) {
    if (!keepTab) main.innerHTML = '<div class="ws-loading" role="status"><span class="ws-spin"></span> Loading…</div>';
    try {
      const j = await api('GET', '/api/ws/' + encodeURIComponent(id));
      Object.assign(S, { p: j.project, me: j.me, uploads: j.uploads, limits: j.limits, statuses: j.statuses });
      if (isAdmin() && !S.workers.length) { try { const l = await api('GET', '/api/ws'); S.workers = l.workers; } catch (_) { /* ok */ } }
    } catch (e) { if (e.status === 401) { S.me = null; drawMe(); return loginScreen(); } main.innerHTML = `<div class="empty"><h3>Not available</h3><p>${esc(e.message)}</p><a class="b" href="#">All workspaces</a></div>`; return; }
    const t = parseHash().tab; S.tab = keepTab ? S.tab : (t || 'overview'); S.dirty = false;
    drawMe(); draw();
  }
  async function refresh() { if (S.p) await loadProject(S.p.id, true); }

  function tabsFor() {
    const t = [['overview', 'Overview', 'grid'], ['edit', 'AI edit', 'wand'], ['files', 'Files', 'folder'], ['script', 'Script', 'script'], ['watch', 'Watch', 'play']];
    if (isAdmin()) t.push(['share', 'Share', 'users'], ['settings', 'Settings', 'cog']);
    t.push(['activity', 'Activity', 'clock']);
    return t;
  }
  function draw() {
    const p = S.p; document.title = p.name + ' | Workspaces';
    if (!tabsFor().some((t) => t[0] === S.tab)) S.tab = 'overview';
    const nFiles = live().length; const nReview = (p.edits || []).filter((j) => !j.archived && j.status === 'review').length;
    main.innerHTML = `<div class="pj-head"><div class="grow"><h1>${esc(p.name)}</h1>${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ''}</div>
      <div class="row">${!isAdmin() ? `<span class="chip ${p.level === 'edit' ? 'chip--ok' : ''}">${p.level === 'edit' ? ic('edit') + 'You can add files' : ic('eye') + 'View only'}</span>` : `<span class="chip">${ic('users')}${(p.sharedWith || []).length ? 'Shared with ' + p.sharedWith.map((w) => esc(w.name.split(' ')[0])).join(', ') : 'Only you'}</span>`}
      <button class="b" data-go="watch">${ic('play')}Watch</button></div></div>
      ${p.disclaimer ? `<div class="pj-dis" role="note">${ic('alert')}<div><b>Disclaimer:</b> ${esc(p.disclaimer)}</div></div>` : ''}
      <div class="tabs" role="tablist" aria-label="Workspace sections">${tabsFor().map(([k, l, i]) => `<button class="tab" role="tab" id="tab-${k}" aria-controls="pane" aria-selected="${S.tab === k}" data-tab="${k}">${ic(i)}${l}${k === 'files' ? `<span class="n">${nFiles}</span>` : ''}${k === 'edit' && nReview ? `<span class="n n--hot" title="Ready to review">${nReview}</span>` : ''}</button>`).join('')}</div>
      <section id="pane" role="tabpanel" aria-labelledby="tab-${S.tab}"></section>`;
    $$('.tab', main).forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });
    $('.tabs', main).onkeydown = (e) => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; const ts = $$('.tab', main); const i = ts.findIndex((x) => x.dataset.tab === S.tab); const n = ts[(i + (e.key === 'ArrowRight' ? 1 : -1) + ts.length) % ts.length]; switchTab(n.dataset.tab); $('#tab-' + n.dataset.tab).focus(); };
    $$('[data-go]', main).forEach((b) => { b.onclick = () => switchTab(b.dataset.go); });
    const pane = $('#pane');
    if (S.tab !== 'edit') edStop();
    ({ overview: paneOverview, edit: paneEdit, files: paneFiles, script: paneScript, watch: paneWatch, share: paneShare, settings: paneSettings, activity: paneActivity }[S.tab])(pane);
  }
  async function switchTab(t) {
    if (S.dirty && !(await confirmBox('Leave without saving?', 'You have script changes that are not saved yet.', 'Leave', true))) return;
    S.dirty = false; S.tab = t; history.replaceState(null, '', '#' + S.p.id + (t !== 'overview' ? '/' + t : '')); draw();
  }

  // ---------- progress (what is done, what is still needed) ----------
  function progress() {
    const f = live().filter((x) => x.status !== 'rejected' && x.status !== 'never-use'); const has = (re) => f.some((x) => re.test(x.path));
    const sc = (S.p.scenes || []).map((s) => s.n); const N = sc.length || 8;
    const cnt = (fn) => sc.filter(fn).length;
    const r = {
      aFull: has(/^mp4\/A[-_ ]?full\./i), bFull: has(/^mp4\/B[-_ ]?full\./i),
      aSc: cnt((n) => has(new RegExp('^mp4/A[-_ ]?scene' + n + '\\.', 'i'))), bSc: cnt((n) => has(new RegExp('^mp4/B[-_ ]?scene' + n + '\\.', 'i'))),
      vo: cnt((n) => f.some((x) => new RegExp('^audio/[^/]*scene[-_ ]?' + n + '\\.', 'i').test(x.path) && group(x.path) === 'audio')),
      fr: cnt((n) => f.some((x) => new RegExp('^frames/scene' + n + '/', 'i').test(x.path) && group(x.path) === 'image')),
      words: (S.p.scenes || []).filter((s) => (s.narration || '').trim()).length,
      beds: f.filter((x) => /^audio\//i.test(x.path) && group(x.path) === 'audio' && !/scene[-_ ]?\d/i.test(x.path)).length,
      pics: f.filter((x) => /^pics\/user/i.test(x.path)).length, cands: live().filter((x) => /^pics\/downloaded/i.test(x.path)).length,
      never: live().filter((x) => x.status === 'never-use').length,
      py: f.filter((x) => /^project\/.*\.py$/i.test(x.path)).length, N,
    };
    return r;
  }

  function paneOverview(pane) {
    const p = S.p; const ss = p.template === 'same-script'; const g = progress(); const N = g.N;
    const tile = (n, of, label) => `<div class="prog__i ${of && n >= of ? 'done' : ''}"><b>${n}${of ? `<span class="mut" style="font-size:14px"> / ${of}</span>` : ''}</b><span>${label}</span>${of ? `<div class="prog__bar"><i style="width:${Math.min(100, (n / of) * 100)}%"></i></div>` : ''}</div>`;
    const need = [];
    if (ss) {
      need.push([g.words === N, `Exact narration words in the Script tab (${g.words}/${N} scenes)`, 'script']);
      need.push([g.vo === N, `Narration audio audio/scene-1.mp3 … scene-${N}.mp3 (${g.vo}/${N})`, 'files:audio']);
      need.push([g.beds >= 3, `Music / SFX beds, incl. the three "vox 5+" beds (${g.beds} uploaded)`, 'files:audio']);
      need.push([g.aFull, 'Version A full render: mp4/A-full.mp4', 'files:mp4']);
      need.push([g.aSc === N, `Version A scene MP4s: mp4/A-scene1 … A-scene${N} (${g.aSc}/${N})`, 'files:mp4']);
      need.push([g.fr === N, `Version B frames, one folder per scene (${g.fr}/${N} scenes)`, 'files:frames']);
      need.push([g.bSc === N, `Version B scene MP4s (${g.bSc}/${N})`, 'files:mp4']);
      need.push([g.bFull, 'Version B full render: mp4/B-full.mp4', 'files:mp4']);
      need.push([g.pics > 0, `Your pictures in pics/user-supplied (${g.pics})`, 'files:pics/user-supplied']);
      need.push([g.py > 0, `Python builders in project/ so frames can be rebuilt (${g.py})`, 'files:project']);
    }
    const linkOn = isAdmin() && p.link && p.link.on;
    const vids = live().filter((x) => group(x.path) === 'video').sort((a, b) => { const r = (x) => (/full/i.test(x.path) ? 0 : 1); return r(a) - r(b) || nat(a.path, b.path); });
    const vrow = (f) => { const nm = f.path.split('/').pop(); return `<div class="vrow"><button class="vrow__play" data-file="${esc(f.id)}" aria-label="Play ${esc(nm)}">${ic('play')}</button><span class="grow" style="min-width:0"><b>${esc(nm)}</b><br><span class="small mut">${kb(f.size_kb)}${(f.ver || 1) > 1 ? ' · version ' + f.ver : ''} · ${when(f.at)}${f.status ? ' · ' + esc((S.statuses || {})[f.status] || f.status) : ''}</span></span><a class="b b--sm b--p" href="${esc(dl(f.url, f.path))}" download="${esc(nm)}">${ic('down')}Download</a></div>`; };
    const want = ss ? ['mp4/A-full.mp4', 'mp4/B-full.mp4'].filter((x) => !vids.some((v) => v.path.toLowerCase() === x.toLowerCase())) : [];
    const videosPanel = `<div class="panel"><div class="row"><h2 class="grow">Videos</h2>${vids.length ? `<span class="chip">${vids.length} ready</span>` : ''}</div><p class="mut">${vids.length ? 'Tap Download to save a video to this device.' : 'No videos yet.'} ${canEdit() ? 'When the videos are ready, put them in <b>Files → mp4</b>' + (ss ? ' named A-full.mp4, B-full.mp4, A-scene1.mp4 …' : '') + ' and they show up here.' : ''}</p>
      <div class="vlist">${vids.slice(0, 6).map(vrow).join('')}${want.map((x) => `<div class="vrow is-empty"><span class="vrow__play" aria-hidden="true">${ic('film')}</span><span class="grow"><b>${esc(x.split('/').pop())}</b><br><span class="small mut">Not uploaded yet</span></span>${canEdit() ? `<button class="b b--sm" data-up="mp4">${ic('up')}Upload</button>` : ''}</div>`).join('')}</div>
      ${vids.length > 6 ? `<button class="b b--sm" data-to="files:mp4" style="margin-top:10px">See all ${vids.length} videos</button>` : ''}</div>`;
    pane.innerHTML = `<div class="cols"><div class="stack">
      ${videosPanel}
      ${ss ? `<div class="panel"><h2>The two versions</h2><p class="mut">Same script, two styles. Players work now and get better as you add files.</p><div class="vcards">
        ${(p.versions || []).map((v) => `<button class="vcard vcard--${esc(v.key)}" data-watch="${v.key === 'A' ? 'project/watch-a.html' : 'project/watch-b.html'}"><div class="vcard__art" aria-hidden="true">${v.key === 'A' ? '<b>Same</b><b>Script</b>' : '<b>The Same Script</b>'}</div><div class="vcard__b"><small>Version ${esc(v.key)} · ${esc(v.style)}</small><h4>${esc(v.name)}</h4><p class="small mut" style="margin:4px 0 0">${esc(v.desc)}</p></div></button>`).join('')}</div></div>
      <div class="panel"><h2>Progress</h2><div class="prog">${tile(g.words, N, 'Scenes with narration words')}${tile(g.vo, N, 'Narration audio')}${tile(g.aSc, N, 'Version A scene MP4s')}${tile(g.fr, N, 'Version B frame sets')}${tile(g.bSc, N, 'Version B scene MP4s')}${tile((g.aFull ? 1 : 0) + (g.bFull ? 1 : 0), 2, 'Full MP4s (A + B)')}</div></div>` :
      `<div class="panel"><h2>Files</h2><div class="prog">${tile(live().length, 0, 'Files')}${tile((p.folders || []).length, 0, 'Folders')}</div></div>`}
      ${ss ? `<div class="panel"><h2>Still needed</h2><p class="mut">Tap a line to go there.</p><ul class="need">${need.map(([ok, t, to]) => `<li class="${ok ? 'ok' : ''}"><span class="dot">${ok ? ic('check') : ''}</span><button class="b b--sm" style="all:unset;cursor:pointer;flex:1" data-to="${esc(to)}">${esc(t)}</button></li>`).join('')}</ul>
        ${g.never ? `<p class="small mut" style="margin:10px 0 0">${ic('alert')} ${g.never} file(s) marked "Never use" are left out of the players and flagged in the manifest.</p>` : ''}</div>` : ''}
    </div><div class="stack">
      <div class="panel"><h2>Open</h2><div class="links">
        <button class="b" data-watch="index.html">${ic('play')}Project home page</button>
        ${ss ? `<button class="b" data-watch="project/watch-a.html">${ic('film')}Version A player</button><button class="b" data-watch="project/a-scene4.html">${ic('film')}Version A · Scene 4</button><button class="b" data-watch="project/watch-b.html">${ic('img')}Version B player</button>` : ''}
        <a class="b" href="/api/ws/${esc(p.id)}/preview/manifest.json" target="_blank" rel="noopener">${ic('code')}manifest.json</a>
        <a class="b" href="/api/ws/${esc(p.id)}/export.zip">${ic('zip')}Download the site (zip for GitHub Pages)</a></div></div>
      ${isAdmin() ? `<div class="panel"><h2>Sharing</h2><p class="mut">${(p.sharedWith || []).length ? 'Shared with ' + p.sharedWith.map((w) => `<b>${esc(w.name)}</b> (${w.level === 'edit' ? 'can add files' : 'view only'})`).join(', ') + '.' : 'Only you can see this workspace.'} ${linkOn ? 'The AI link is <b>on</b>.' : 'The AI link is off.'}</p><button class="b" data-go2="share">${ic('users')}Manage sharing</button></div>` : ''}
      <div class="panel"><h2>Latest</h2><ul class="act">${(p.activity || []).slice(0, 5).map((a) => `<li><time datetime="${esc(a.at)}">${when(a.at)}</time><span><b>${esc(a.who)}</b> · ${esc(a.text)}</span></li>`).join('') || '<li class="mut">Nothing yet.</li>'}</ul></div>
    </div></div>`;
    $$('[data-watch]', pane).forEach((b) => { b.onclick = () => { S.watchPage = b.dataset.watch; switchTab('watch'); }; });
    $$('[data-to]', pane).forEach((b) => { b.onclick = () => { const [t, f] = b.dataset.to.split(':'); if (f != null) S.folder = f; switchTab(t); }; });
    $$('[data-go2]', pane).forEach((b) => { b.onclick = () => switchTab(b.dataset.go2); });
    $$('[data-file]', pane).forEach((b) => { b.onclick = () => fileDialog(b.dataset.file); });
    $$('[data-up]', pane).forEach((b) => { b.onclick = () => { S.folder = b.dataset.up; switchTab('files'); setTimeout(() => { const u = $('#fUp'); if (u) u.click(); }, 60); }; });
  }

  // ---------- files ----------
  function paneFiles(pane) {
    const p = S.p; const edit = canEdit();
    const folders = Array.from(new Set([...(p.folders || []), ...live().map((f) => f.path.split('/').slice(0, -1).join('/')).filter(Boolean)])).sort(nat);
    const deleted = (p.files || []).filter((f) => f.deleted);
    const inDeleted = S.folder === '__deleted';
    if (!inDeleted && S.folder && !folders.includes(S.folder)) S.folder = '';
    const countIn = (fo) => live().filter((f) => f.path.startsWith(fo + '/')).length;
    const tree = `<nav class="tree" aria-label="Folders"><button class="fold" aria-current="${S.folder === ''}" data-f="">${ic('grid')}All folders<span class="n">${live().length}</span></button>
      ${folders.map((fo) => { const d = fo.split('/').length - 1; return `<button class="fold" style="padding-left:${10 + d * 16}px" aria-current="${S.folder === fo}" data-f="${esc(fo)}">${ic('folder')}${esc(fo.split('/').pop())}<span class="n">${countIn(fo) || ''}</span></button>`; }).join('')}
      ${deleted.length ? `<button class="fold" aria-current="${inDeleted}" data-f="__deleted">${ic('trash')}Deleted<span class="n">${deleted.length}</span></button>` : ''}</nav>`;
    let body = '';
    if (inDeleted) {
      body = `<div class="fbar"><div class="crumbs">Deleted files</div></div><p class="mut small">Deleted files are kept so you can bring them back.</p><div class="files">${deleted.map((f) => fileCard(f, true)).join('')}</div>`;
    } else {
      const here = live().filter((f) => f.path.split('/').slice(0, -1).join('/') === S.folder).sort((a, b) => nat(a.path, b.path));
      const subs = folders.filter((fo) => fo.split('/').slice(0, -1).join('/') === S.folder);
      const parts = S.folder ? S.folder.split('/') : [];
      const crumbs = `<div class="crumbs"><button data-f="">Files</button>${parts.map((x, i) => `<span>/</span><button data-f="${esc(parts.slice(0, i + 1).join('/'))}">${esc(x)}</button>`).join('')}</div>`;
      const note = (p.folderNotes || {})[S.folder] || (S.folder.startsWith('frames/') ? (p.folderNotes || {}).frames : '') || '';
      body = `<div class="fbar">${crumbs}<span class="grow"></span>
        ${edit ? `<button class="b b--sm" id="fNewFolder">${ic('plus')}Folder</button><button class="b b--sm" id="fUpDir">${ic('folder')}Upload a folder</button><button class="b b--p b--sm" id="fUp">${ic('up')}Upload files</button>` : ''}</div>
        ${note ? `<div class="fnote">${ic('alert')}<span>${esc(note)}</span></div>` : ''}
        ${edit ? `<div class="drop" id="fDrop">Drop files or folders here to upload into <b>/${esc(S.folder || '')}</b>${S.uploads === 'cloudinary' ? `<br><span class="small">Up to ${S.limits.video || 100} MB per video or audio file, ${S.limits.image || 10} MB per picture, ${S.limits.raw || 10} MB for other files. Same name = new version (the old one is kept).</span>` : S.uploads === 'none' ? '<br><span class="small">File storage is not connected.</span>' : ''}</div>` : ''}
        ${subs.length ? `<div class="subs">${subs.map((fo) => `<button class="sub" data-f="${esc(fo)}">${ic('folder')}<span class="grow"><b>${esc(fo.split('/').pop())}</b><br><span class="small mut">${countIn(fo)} files</span></span></button>`).join('')}</div>` : ''}
        ${here.length ? `<div class="files">${here.map((f) => fileCard(f)).join('')}</div>` : (!subs.length ? `<div class="empty"><h3>No files here yet</h3><p>${edit ? 'Upload files, or drop them on the box above.' : 'Nothing has been uploaded to this folder yet.'}</p></div>` : '')}
        <input type="file" id="fIn" multiple hidden><input type="file" id="fInDir" webkitdirectory multiple hidden>`;
    }
    pane.innerHTML = `<div class="fx">${tree}<div>${body}</div></div>`;
    $$('[data-f]', pane).forEach((b) => { b.onclick = () => { S.folder = b.dataset.f; paneFiles(pane); }; });
    $$('[data-file]', pane).forEach((b) => { b.onclick = () => fileDialog(b.dataset.file); });
    $$('[data-undel]', pane).forEach((b) => { b.onclick = async () => { if (await act(() => api('PATCH', `/api/ws/${p.id}/files/${b.dataset.undel}`, { undelete: true }), 'Restored')) refresh(); }; });
    if (!edit || inDeleted) return;
    const fin = $('#fIn'); const fdir = $('#fInDir');
    $('#fUp').onclick = () => fin.click(); $('#fUpDir').onclick = () => fdir.click();
    fin.onchange = () => { queue(Array.from(fin.files).map((f) => ({ file: f, rel: f.name }))); fin.value = ''; };
    fdir.onchange = () => { queue(Array.from(fdir.files).map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }))); fdir.value = ''; };
    $('#fNewFolder').onclick = async () => {
      const d = dlg(`<form method="dialog"><div class="dlg__h"><h2>New folder</h2></div><div class="dlg__b"><label class="f">Name${S.folder ? ` (inside /${esc(S.folder)})` : ''}<input class="in" name="n" required maxlength="60" placeholder="e.g. scene9"></label></div><div class="dlg__f"><button type="button" class="b" data-close>Cancel</button><button class="b b--p">Create</button></div></form>`);
      $('form', d).onsubmit = async (e) => { e.preventDefault(); const n = $('input', d).value.trim(); const r = await act(() => api('POST', `/api/ws/${p.id}/folders`, { path: (S.folder ? S.folder + '/' : '') + n })); if (r) { d.close(); S.folder = r.path; refresh(); } };
    };
    const drop = $('#fDrop');
    ['dragenter', 'dragover'].forEach((ev) => pane.addEventListener(ev, (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); drop.classList.add('on'); } }));
    ['dragleave', 'drop'].forEach((ev) => pane.addEventListener(ev, (e) => { if (ev === 'dragleave' && pane.contains(e.relatedTarget)) return; drop.classList.remove('on'); }));
    pane.addEventListener('drop', async (e) => {
      e.preventDefault(); const items = Array.from(e.dataTransfer.items || []); const out = [];
      const walk = (entry, pre) => new Promise((res) => {
        if (entry.isFile) entry.file((f) => { out.push({ file: f, rel: pre + f.name }); res(); }, () => res());
        else if (entry.isDirectory) { const rd = entry.createReader(); const all = []; const read = () => rd.readEntries(async (es) => { if (!es.length) { for (const x of all) await walk(x, pre + entry.name + '/'); res(); } else { all.push(...es); read(); } }, () => res()); read(); } else res();
      });
      const entries = items.map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
      if (entries.length) { for (const en of entries) await walk(en, ''); } else Array.from(e.dataTransfer.files).forEach((f) => out.push({ file: f, rel: f.name }));
      queue(out);
    });
  }
  function fileCard(f, del) {
    const g = group(f.path); const name = f.path.split('/').pop();
    const th = g === 'image' ? `<img src="${esc(thumb(f.url))}" alt="" loading="lazy">` : g === 'video' && /res\.cloudinary\.com/.test(f.url) ? `<img src="${esc(f.url.replace('/video/upload/', '/video/upload/so_1,c_fill,w_360,h_225/').replace(/\.[a-z0-9]+$/i, '.jpg'))}" alt="" loading="lazy" onerror="this.remove()">` : ic(gIcon[g], 'big');
    return `<div class="file ${f.status === 'never-use' ? 'never' : ''}"><button class="file__th" ${del ? '' : `data-file="${esc(f.id)}"`} aria-label="Open ${esc(name)}">${th}<span class="ext">${esc(ext(f.path) || 'file')}</span><span class="st">${statusChip(f.status)}</span></button>
      <div class="file__b"><div style="min-width:0"><div class="file__n">${esc(name)}</div><div class="file__m">${del ? esc(f.path) + ' · deleted ' + when(f.deleted) : `${kb(f.size_kb)}${(f.ver || 1) > 1 ? ' · v' + f.ver : ''} · ${when(f.at)}`}</div>${f.note && !del ? `<div class="file__m" title="${esc(f.note)}">${esc(f.note.slice(0, 60))}${f.note.length > 60 ? '…' : ''}</div>` : ''}</div>
      ${del ? (canEdit() ? `<button class="b b--sm" data-undel="${esc(f.id)}">${ic('undo')}Restore</button>` : '') : `${g === 'video' || g === 'audio' ? `<a class="b b--ic b--sm" href="${esc(dl(f.url, f.path))}" download="${esc(name)}" aria-label="Download ${esc(name)}" title="Download">${ic('down')}</a>` : ''}<button class="b b--ic b--sm" data-file="${esc(f.id)}" aria-label="Details for ${esc(name)}"${g === 'video' || g === 'audio' ? ' style="margin-left:4px"' : ''}>${ic('more')}</button>`}</div></div>`;
  }
  function fileDialog(id) {
    const p = S.p; const f = (p.files || []).find((x) => x.id === id); if (!f) return;
    const g = group(f.path); const edit = canEdit(); const name = f.path.split('/').pop();
    const site = `/api/ws/${p.id}/preview/${f.path.split('/').map(encodeURIComponent).join('/')}`;
    const pv = g === 'image' ? `<img src="${esc(f.url)}" alt="${esc(name)}">` : g === 'video' ? `<video src="${esc(f.url)}" controls playsinline preload="metadata"></video>` : g === 'audio' ? `<audio src="${esc(f.url)}" controls preload="metadata"></audio>` : `<div style="padding:30px;text-align:center" class="mut">${ic(gIcon[g], 'big')}<p>${esc(ext(f.path).toUpperCase())} file · ${kb(f.size_kb)}</p></div>`;
    const st = f.status || '';
    const d = dlg(`<div class="dlg__h"><h2>${esc(name)}</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b"><div class="pv">${pv}</div>
        <div class="row small mut"><span>${esc(f.path)}</span><span>·</span><span>${kb(f.size_kb)}</span><span>·</span><span>Version ${f.ver || 1}</span><span>·</span><span>${esc(f.by || '')} ${when(f.at)}</span></div>
        <div class="row"><a class="b b--sm" href="${esc(group(f.path) === 'text' ? site : f.url)}" target="_blank" rel="noopener">${ic('ext')}Open</a><button class="b b--sm" data-copy>${ic('copy')}Copy link</button><a class="b b--sm b--p" href="${esc(dl(f.url, f.path))}" download="${esc(name)}">${ic('down')}Download</a></div>
        ${edit ? `<label class="f">Name and folder<input class="in" data-path value="${esc(f.path)}"></label>
        <label class="f">Note<textarea class="in" data-note rows="2" placeholder="e.g. Rejected first synth bed, or crop the watermark">${esc(f.note || '')}</textarea></label>
        ${/^pics\//.test(f.path) ? `<label class="f">Source (where it came from)<input class="in" data-src value="${esc(f.source || '')}" placeholder="URL or credit"></label>` : ''}
        <div class="f"><span class="small" style="font-weight:650;color:var(--mut)">Mark</span><div class="seg" role="group" aria-label="Mark this file">${[['', 'No mark'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['never-use', 'Never use']].map(([k, l]) => `<button type="button" data-st="${k}" aria-pressed="${st === k}">${l}</button>`).join('')}</div><span class="small mut">Rejected and Never-use files are left out of the players and flagged in manifest.json (use Never use for watermarked or unlicensed pictures).</span></div>`
        : `${f.note ? `<p style="margin:0"><b>Note:</b> ${esc(f.note)}</p>` : ''}${st ? `<p style="margin:0">${statusChip(st)}</p>` : ''}`}
        ${(f.history || []).length ? `<div><b class="small">Earlier versions</b><div class="hist" style="margin-top:6px">${f.history.map((h) => `<div><span class="grow">Version ${h.ver} · ${kb(h.size_kb)} · ${esc(h.by || '')} ${when(h.at)}</span><a class="b b--sm" href="${esc(dl(h.url, f.path))}" download>${ic('down')}</a>${edit ? `<button class="b b--sm" data-restore="${h.ver}">${ic('undo')}Bring back</button>` : ''}</div>`).join('')}</div></div>` : ''}
      </div>
      <div class="dlg__f">${edit ? `<button class="b b--d" data-del style="margin-right:auto">${ic('trash')}Delete</button><button class="b" data-close>Cancel</button><button class="b b--p" data-save>Save</button>` : '<button class="b" data-close>Close</button>'}</div>`, 'wide');
    $('[data-copy]', d).onclick = () => copy(f.url);
    if (!edit) return;
    let status = st;
    $$('[data-st]', d).forEach((b) => { b.onclick = () => { status = b.dataset.st; $$('[data-st]', d).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; });
    $('[data-save]', d).onclick = async () => {
      const body = {}; const np = $('[data-path]', d).value.trim(); const nn = $('[data-note]', d).value; const src = $('[data-src]', d);
      if (np !== f.path) body.path = np; if (nn !== (f.note || '')) body.note = nn; if (src && src.value !== (f.source || '')) body.source = src.value; if (status !== st) body.status = status;
      if (!Object.keys(body).length) return d.close();
      if (await act(() => api('PATCH', `/api/ws/${p.id}/files/${f.id}`, body), 'Saved')) { d.close(); if (body.path) S.folder = body.path.split('/').slice(0, -1).join('/'); refresh(); }
    };
    $$('[data-restore]', d).forEach((b) => { b.onclick = async () => { if (await act(() => api('PATCH', `/api/ws/${p.id}/files/${f.id}`, { restoreVer: Number(b.dataset.restore) }), 'Brought back')) { d.close(); refresh(); } }; });
    $('[data-del]', d).onclick = async () => { if (!(await confirmBox('Delete this file?', `<b>${esc(name)}</b> moves to Deleted. You can bring it back later.`, 'Delete', true))) return; if (await act(() => api('DELETE', `/api/ws/${p.id}/files/${f.id}`), 'Deleted')) { d.close(); refresh(); } };
  }

  // ---------- uploads ----------
  const Q = { items: [], running: 0, el: null };
  function queue(list, baseOverride) {
    list = list.filter((x) => x.file && x.file.size >= 0 && !/^(\.ds_store|thumbs\.db|desktop\.ini)$/i.test(x.file.name));
    if (!list.length) return;
    if (S.uploads === 'none') return toast('File storage is not connected. Add the Cloudinary keys in Vercel first.', true);
    const pid = S.p.id; const base = baseOverride != null ? baseOverride : S.folder;
    for (const x of list) Q.items.push({ pid, file: x.file, path: (base ? base + '/' : '') + x.rel.replace(/^\/+/, ''), pct: 0, state: 'wait', msg: '' });
    drawQ(); pump();
  }
  function drawQ() {
    const el = $('#wsUploads'); if (!Q.items.length) { el.hidden = true; return; }
    el.hidden = false;
    const done = Q.items.filter((x) => x.state === 'ok').length; const bad = Q.items.filter((x) => x.state === 'bad').length; const all = done + bad === Q.items.length;
    el.innerHTML = `<div class="upl__h">${all ? ic('check') : '<span class="ws-spin"></span>'}<span class="grow">${all ? `Uploaded ${done} of ${Q.items.length}` : `Uploading ${done + bad + 1} of ${Q.items.length}…`}</span>${all ? `<button class="b b--ic b--sm" id="qClose" aria-label="Close">${ic('x')}</button>` : ''}</div>
      <div class="upl__l">${Q.items.slice().reverse().slice(0, 60).map((x) => `<div class="upl__i ${x.state}"><div class="nm"><span>${esc(x.path)}</span><span>${x.state === 'ok' ? '✓' : x.state === 'bad' ? '!' : x.state === 'wait' ? '' : x.pct + '%'}</span></div>${x.msg ? `<div>${esc(x.msg)}</div>` : ''}<div class="upl__bar"><i style="width:${x.state === 'ok' ? 100 : x.pct}%"></i></div></div>`).join('')}</div>`;
    const c = $('#qClose'); if (c) c.onclick = () => { Q.items = []; drawQ(); };
  }
  function xhr(url, form, onp) {
    return new Promise((res, rej) => {
      const r = new XMLHttpRequest(); r.open('POST', url); r.withCredentials = url.startsWith('/');
      r.upload.onprogress = (e) => { if (e.lengthComputable) onp(Math.round((e.loaded / e.total) * 100)); };
      r.onload = () => { let j = {}; try { j = JSON.parse(r.responseText); } catch (_) { /* */ } if (r.status >= 200 && r.status < 300) res(j); else rej(new Error((j.error && (j.error.message || j.error)) || 'The upload did not work (' + r.status + ').')); };
      r.onerror = () => rej(new Error('Network problem. Check your connection and try again.'));
      r.send(form);
    });
  }
  async function pump() {
    while (Q.running < 3) {
      const it = Q.items.find((x) => x.state === 'wait'); if (!it) break;
      it.state = 'up'; Q.running++; drawQ();
      (async () => {
        try {
          const sig = await api('POST', `/api/ws/${it.pid}/sign`, { path: it.path, size: it.file.size });
          it.path = sig.path; let up;
          if (sig.mode === 'cloudinary') {
            const fd = new FormData(); fd.append('file', it.file); fd.append('api_key', sig.apiKey); fd.append('timestamp', sig.timestamp); fd.append('signature', sig.signature); fd.append('public_id', sig.publicId);
            const r = await xhr(sig.uploadUrl, fd, (pc) => { it.pct = pc; drawQ(); });
            up = { url: r.secure_url, bytes: r.bytes, width: r.width, height: r.height, duration: r.duration };
          } else {
            const fd = new FormData(); fd.append('file', it.file);
            const r = await xhr(sig.url + '?path=' + encodeURIComponent(sig.path), fd, (pc) => { it.pct = pc; drawQ(); });
            up = { url: r.url, bytes: r.bytes };
          }
          await api('POST', `/api/ws/${it.pid}/files`, { path: sig.path, mime: it.file.type, ...up });
          it.state = 'ok'; if (sig.ver > 1) it.msg = 'Saved as version ' + sig.ver;
        } catch (e) { it.state = 'bad'; it.msg = e.message; }
        Q.running--; drawQ();
        if (!Q.items.some((x) => x.state === 'wait' || x.state === 'up')) { if (S.p && Q.items.some((x) => x.pid === S.p.id && x.state === 'ok')) refresh(); const bad = Q.items.filter((x) => x.state === 'bad').length; if (!bad) setTimeout(() => { if (!Q.items.some((x) => x.state !== 'ok')) { Q.items = []; drawQ(); } }, 5000); }
        pump();
      })();
    }
  }

  // ---------- AI edit (Task 52): upload clips, the AI edits them, approve or ask for changes; or a quick automatic edit ----------
  const ED = { filter: 'active', timer: null, form: {} };
  const ED_LABEL = { waiting: 'Waiting for the AI', working: 'Being edited', review: 'Ready to review', changes: 'Changes asked', approved: 'Approved' };
  const ED_CHIP = { waiting: 'chip--warn', working: 'chip--warn', review: 'chip--red', changes: 'chip--warn', approved: 'chip--ok' };
  const ED_FMT = [['any', 'Let the AI choose'], ['vertical', 'Vertical 9:16 · Reels, TikTok, Shorts'], ['square', 'Square 1:1 · feed posts'], ['landscape', 'Landscape 16:9 · YouTube, website']];
  const edits = () => (S.p.edits || []);
  const edFiles = (eid, sub) => live().filter((f) => f.path.startsWith(`ai-edits/${eid}/${sub}/`)).sort((a, b) => nat(a.path, b.path));
  const edFinal = (eid) => edFiles(eid, 'final').sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const vthumb = (url, w) => /res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(url || '') ? url.replace('/video/upload/', `/video/upload/so_1,w_${w || 480},h_${Math.round((w || 480) * 0.5625)},c_fill,q_auto/`).replace(/\.[a-z0-9]{2,5}$/i, '.jpg') : '';
  const dur = (s) => { s = Number(s) || 0; if (!s) return ''; const m = Math.floor(s / 60); const r = Math.round(s % 60); return m + ':' + String(r).padStart(2, '0'); };
  const edChip = (st) => `<span class="chip ${ED_CHIP[st] || ''}">${st === 'approved' ? ic('check') : st === 'review' ? ic('play') : ic('clock')}${esc(ED_LABEL[st] || st)}</span>`;
  const aiReady = () => !!(S.p.aiOn || (S.p.link && S.p.link.on && S.p.link.write));
  function edStop() { if (ED.timer) { clearInterval(ED.timer); ED.timer = null; } }

  function paneEdit(pane) {
    edStop();
    if (S.edit && !edits().some((j) => j.id === S.edit)) S.edit = null;
    return S.edit ? edDetail(pane, edits().find((j) => j.id === S.edit)) : edList(pane);
  }
  function edAiBox() {
    if (aiReady()) return `<div class="ed-ai ok">${ic('check')}<span class="grow"><b>Your AI is connected.</b> It picks up new edits from this workspace and uploads the finished video here.</span>${isAdmin() ? `<button class="b b--sm" id="edMsg">${ic('copy')}Message for the AI</button>` : ''}</div>`;
    return isAdmin()
      ? `<div class="ed-ai">${ic('alert')}<span class="grow"><b>Connect your AI first.</b> This turns on the private link and work key for this workspace, so your AI can download the clips and upload the edit. Quick automatic edits work without it.</span><button class="b b--sm b--p" id="edConnect">${ic('link')}Connect my AI</button></div>`
      : `<div class="ed-ai">${ic('alert')}<span class="grow">The admin has not connected the AI to this workspace yet. You can still upload clips and make quick automatic edits.</span></div>`;
  }
  function edBindAi(pane) {
    const c = $('#edConnect', pane); if (c) c.onclick = async () => {
      c.disabled = true;
      const ok = await act(async () => { if (!(S.p.link && S.p.link.on)) await api('POST', `/api/ws/${S.p.id}/link`, { on: true }); return api('POST', `/api/ws/${S.p.id}/link`, { write: true }); }, 'Your AI can now work here');
      if (ok) { await refresh(); edAiDialog(); } else c.disabled = false;
    };
    const m = $('#edMsg', pane); if (m) m.onclick = edAiDialog;
  }
  function edAiDialog() {
    const link = S.p.link || {}; const url = link.token ? `${location.origin}/w/${link.token}/` : '';
    const msg = aiMessage(S.p, url, link);
    const d = dlg(`<div class="dlg__h"><h2>Message for your AI</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div><div class="dlg__b"><p class="small mut" style="margin:0">Paste this once to the AI you use for editing. It has the link, the work key and how to pick up video edits. Only give it to that AI.</p><textarea class="in" readonly rows="14" style="font-family:ui-monospace,Menlo,monospace;font-size:12.5px" aria-label="Message for the AI">${esc(msg)}</textarea></div><div class="dlg__f"><button class="b" data-close>Close</button><button class="b b--p" data-cpy>${ic('copy')}Copy</button></div>`);
    const ta = $('textarea', d);
    $('[data-cpy]', d).onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Message copied'); d.close(); } catch (_) { ta.focus(); ta.select(); toast('Selected: press Copy on your keyboard or menu'); } };
  }

  function edList(pane) {
    const all = edits();
    const groups = { active: all.filter((j) => !j.archived && j.status !== 'approved'), approved: all.filter((j) => !j.archived && j.status === 'approved'), archived: all.filter((j) => j.archived) };
    const rank = { review: 0, changes: 1, working: 2, waiting: 3, approved: 4 };
    const list = (groups[ED.filter] || groups.active).slice().sort((x, y) => (ED.filter === 'active' || !ED.filter ? (rank[x.status] ?? 5) - (rank[y.status] ?? 5) : 0) || String(y.updatedAt || y.createdAt || '').localeCompare(String(x.updatedAt || x.createdAt || '')));
    const review = groups.active.filter((j) => j.status === 'review').length;
    const card = (j) => {
      const clips = edFiles(j.id, 'clips').filter((f) => group(f.path) === 'video'); const fin = edFinal(j.id).find((f) => !f.pending && !f.error);
      const th = vthumb((fin || clips[0] || {}).url, 480); const last = (j.thread || []).slice(-1)[0];
      return `<button class="ed-card" data-ed="${esc(j.id)}"><div class="ed-card__art">${th ? `<img src="${esc(th)}" alt="" loading="lazy">` : ic('film', 'ic ed-card__ic')}${fin ? `<span class="ed-card__badge">${ic('play')}Finished</span>` : ''}</div>
        <div class="ed-card__b"><div class="row" style="gap:8px;flex-wrap:wrap">${edChip(j.status)}</div><h3>${esc(j.title)}</h3><p class="small mut">${clips.length} clip${clips.length === 1 ? '' : 's'} · ${j.mode === 'auto' ? 'quick edit' : 'full edit by AI'} · ${when(j.updatedAt || j.createdAt)}</p>${last ? `<p class="ed-card__last"><b>${esc(last.by)}:</b> ${esc(last.text)}</p>` : ''}</div></button>`;
    };
    pane.innerHTML = `<div class="stack">
      <div class="panel ed-hero"><div class="row" style="align-items:flex-start;gap:14px"><span class="ed-hero__ic" aria-hidden="true">${ic('wand')}</span><div class="grow"><h2>AI video editing</h2><p class="mut" style="margin:0">Upload your clips and say what you want. Your AI edits them and sends the finished video back here, so you can watch it, download it, approve it or ask for changes. For simple jobs, make a quick automatic edit yourself.</p></div>
        ${canEdit() ? `<button class="b b--p" id="edNew">${ic('plus')}New edit</button>` : ''}</div>${edAiBox()}</div>
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px"><div class="seg" role="group" aria-label="Show edits">${[['active', 'In progress', groups.active.length], ['approved', 'Approved', groups.approved.length], ['archived', 'Archived', groups.archived.length]].map(([k, l, n]) => `<button data-f="${k}" aria-pressed="${ED.filter === k}">${l} <span class="mut">${n}</span></button>`).join('')}</div>${review ? `<span class="chip chip--red">${ic('play')}${review} ready to review</span>` : ''}</div>
      ${list.length ? `<div class="ed-grid">${list.map(card).join('')}</div>` : `<div class="empty ed-empty">${ic('film', 'ic ed-empty__ic')}<h3>${ED.filter === 'active' ? 'No edits in progress' : ED.filter === 'approved' ? 'Nothing approved yet' : 'Nothing archived'}</h3><p class="mut">${ED.filter === 'active' ? (canEdit() ? 'Tap <b>New edit</b>, add your clips and tell the AI what you want.' : 'Edits shared with you will show up here.') : ''}</p>${ED.filter === 'active' && canEdit() ? `<button class="b b--p" id="edNew2">${ic('plus')}New edit</button>` : ''}</div>`}
    </div>`;
    $$('[data-f]', pane).forEach((b) => { b.onclick = () => { ED.filter = b.dataset.f; paneEdit(pane); }; });
    $$('[data-ed]', pane).forEach((b) => { b.onclick = () => { S.edit = b.dataset.ed; paneEdit(pane); window.scrollTo({ top: 0 }); }; });
    [$('#edNew', pane), $('#edNew2', pane)].forEach((b) => { if (b) b.onclick = edNewDialog; });
    edBindAi(pane);
  }

  function edNewDialog() {
    const d = dlg(`<form class="ed-form" novalidate><div class="dlg__h"><h2>New video edit</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b">
        <label class="lab">Name<input class="in" name="title" maxlength="100" placeholder="e.g. Launch reel for Kolade Foundation" autocomplete="off"></label>
        <fieldset class="ed-who"><legend class="lab">Who edits it?</legend>
          <label class="ed-opt"><input type="radio" name="mode" value="ai" checked><span><b>My AI: full edit</b><small>Story, cuts, pacing, music, captions, following your instructions.</small></span></label>
          <label class="ed-opt"><input type="radio" name="mode" value="auto"><span><b>Quick automatic edit</b><small>Join and trim clips, make it vertical, add your logo, fades. Ready in minutes.</small></span></label>
        </fieldset>
        <label class="lab" id="edBriefLab">What should the AI do?<textarea class="in" name="brief" rows="6" maxlength="6000" placeholder="e.g. Make a 45-second Instagram reel from these clips. Open with the crowd cheering, cut out the long pauses, add upbeat Afrobeat music under the speech, captions in white bold text, end with our logo and 'Book a free call'."></textarea></label>
        <div class="g2"><label class="lab">Shape<select class="in" name="format">${ED_FMT.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label class="lab">Length<input class="in" name="length" maxlength="60" placeholder="e.g. 30–60 seconds"></label></div>
        <label class="lab">Clips<span class="drop ed-drop" id="edDrop">${ic('up')} <span><b>Choose videos</b> or drop them here<br><small class="mut">MP4, MOV or WEBM, up to ${S.limits.video || 100} MB each. Upload them in the order you want.</small></span><input type="file" name="clips" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" multiple class="sr"></span></label>
        <div class="ed-picked" id="edPicked"></div>
        <label class="lab">Extras <span class="mut" style="font-weight:500">(optional: music, logo, a reference video or picture)</span><input class="in" type="file" name="extras" multiple accept="video/*,audio/*,image/*"></label>
      </div>
      <div class="dlg__f"><button class="b" type="button" data-close>Cancel</button><button class="b b--p" type="submit">${ic('wand')}Create edit</button></div></form>`, 'wide');
    const f = $('form', d); const drop = $('#edDrop', d); const inp = f.clips; let picked = [];
    const show = () => { $('#edPicked', d).innerHTML = picked.map((x, i) => `<div class="ed-pk"><span>${i + 1}.</span><b>${esc(x.name)}</b><span class="mut">${kb(Math.round(x.size / 1024))}</span>${x.size > (S.limits.video || 100) * 1048576 ? '<span class="chip chip--bad">too big</span>' : ''}<button type="button" class="b b--ic b--sm" data-rm="${i}" aria-label="Remove ${esc(x.name)}">${ic('x')}</button></div>`).join(''); $$('[data-rm]', d).forEach((b) => { b.onclick = () => { picked.splice(Number(b.dataset.rm), 1); show(); }; }); };
    const add = (files) => { picked = picked.concat(Array.from(files).filter((x) => /^video\//.test(x.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(x.name))); show(); };
    drop.onclick = (e) => { if (e.target !== inp) inp.click(); };
    inp.onchange = () => { add(inp.files); inp.value = ''; };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); add(e.dataTransfer.files); };
    const syncMode = () => { const auto = f.mode.value === 'auto'; $('#edBriefLab', d).firstChild.textContent = auto ? 'Notes (optional)' : 'What should the AI do?'; };
    $$('input[name=mode]', d).forEach((r) => { r.onchange = syncMode; });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const mode = f.mode.value; const big = picked.find((x) => x.size > (S.limits.video || 100) * 1048576);
      if (big) return toast(`${big.name} is over ${S.limits.video || 100} MB. Export it smaller first.`, true);
      if (mode === 'ai' && f.brief.value.trim().length < 8) { f.brief.focus(); return toast('Tell the AI what you want first.', true); }
      if (!picked.length && !(await confirmBox('No clips yet?', 'You can add clips later from the edit page.', 'Create anyway'))) return;
      const btn = $('[type=submit]', f); btn.disabled = true;
      const r = await act(() => api('POST', `/api/ws/${S.p.id}/edits`, { title: f.title.value, brief: f.brief.value, format: f.format.value, length: f.length.value, mode }));
      if (!r) { btn.disabled = false; return; }
      const extras = Array.from(f.extras.files || []);
      d.close(); S.edit = r.edit.id; await refresh();
      if (picked.length) queue(picked.map((x, i) => ({ file: x, rel: (picked.length > 1 ? String(i + 1).padStart(2, '0') + '-' : '') + x.name })), `ai-edits/${r.edit.id}/clips`);
      if (extras.length) queue(extras.map((x) => ({ file: x, rel: x.name })), `ai-edits/${r.edit.id}/extras`);
      toast(picked.length ? 'Edit created. Uploading your clips…' : 'Edit created');
    };
  }

  // ---- Find resources (Task 53): free libraries -> Extras, Pinterest -> References ----
  const RS = { q: '', kind: 'video', src: '', items: [], busy: false, added: {}, note: '', sources: null };
  const RS_KINDS = [['video', 'Videos', 'film'], ['image', 'Photos', 'img'], ['audio', 'Music & sounds', 'music'], ['pinterest', 'Pinterest ideas', 'pin']];
  const RS_SRC = [['', 'All free libraries'], ['pexels', 'Pexels'], ['pixabay', 'Pixabay'], ['openverse', 'Openverse'], ['wikimedia', 'Wikimedia Commons']];
  function edFind(j) {
    const edit = canEdit();
    const d = dlg(`<div class="dlg__h"><h2>${ic('search')} Find resources</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="dlg__b rs">
        <form class="rs-bar" id="rsForm" role="search"><input class="in" name="q" maxlength="300" autocomplete="off" placeholder="e.g. Lagos traffic at night · upbeat afrobeat · light leak · or paste a Pinterest link" value="${esc(RS.q)}" aria-label="Search for resources">
          <select class="in" name="src" aria-label="Library">${RS_SRC.map(([k, l]) => `<option value="${k}" ${RS.src === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button class="b b--p" type="submit">${ic('search')}Search</button></form>
        <div class="seg rs-kinds" role="group" aria-label="What to find">${RS_KINDS.map(([k, l, i]) => `<button type="button" data-rk="${k}" aria-pressed="${RS.kind === k}">${ic(i)}${l}</button>`).join('')}</div>
        <p class="small rs-hint" id="rsHint"></p>
        <div class="rs-grid" id="rsGrid" aria-live="polite"></div>
      </div>`, 'wide rs-dlg');
    const form = $('#rsForm', d); const grid = $('#rsGrid', d); const hint = $('#rsHint', d);
    const lic = (x) => x.ref ? '<span class="chip chip--warn rs-chip">Idea only</span>' : x.licence ? `<span class="chip ${x.licence.credit ? 'chip--warn' : 'chip--ok'} rs-chip" title="${esc(x.licence.name)}">${x.licence.credit ? 'Credit needed' : 'Free to use'}</span>` : '';
    const art = (x) => x.kind === 'video' ? `<video src="${esc(x.preview || x.file)}" poster="${esc(x.thumb || '')}" muted loop playsinline preload="none"></video><span class="rs-dur">${ic('play')}${x.dur ? dur(x.dur) : ''}</span>`
      : x.kind === 'audio' ? `<div class="rs-audio">${ic('music', 'ic rs-audio__ic')}<audio src="${esc(x.preview || x.file)}" controls preload="none"></audio></div>`
      : `<img src="${esc(x.thumb || x.image || x.file)}" alt="${esc(x.title || '')}" loading="lazy" referrerpolicy="no-referrer">`;
    const draw = () => {
      $$('[data-rk]', d).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rk === RS.kind)));
      form.src.disabled = RS.kind === 'pinterest';
      const s = RS.sources || {};
      hint.innerHTML = RS.kind === 'pinterest' ? `${ic('alert')} Pinterest pictures belong to other people. They are saved to <b>References</b> as ideas for the look and style, and never go into the video.`
        : `${ic('check')} Free to use in client videos. The licence and the author are saved with each file${RS.kind === 'video' && s.pexels === false && s.pixabay === false ? '. <b>Tip:</b> add the free Pexels and Pixabay keys (Browser tab → Settings) for far more videos.' : '.'}`;
      if (RS.busy) { grid.innerHTML = '<div class="rs-empty"><span class="ws-spin"></span> Searching…</div>'; return; }
      if (!RS.items.length) { grid.innerHTML = `<div class="rs-empty">${RS.note ? esc(RS.note) : RS.q ? 'Nothing found. Try other words.' : 'Search for b-roll, photos, music, sound effects or Pinterest ideas.'}</div>`; return; }
      grid.innerHTML = (RS.note ? `<p class="small mut rs-note">${esc(RS.note)}</p>` : '') + RS.items.map((x, i) => `<article class="rs-card ${x.kind}">
        <div class="rs-art">${art(x)}</div>
        <div class="rs-b"><b class="rs-t" title="${esc(x.title || '')}">${esc(x.title || 'Untitled')}</b>
          <span class="small mut rs-src">${esc(x.src || x.source || '')}${x.author ? ' · ' + esc(x.author) : ''}${x.w ? ` · ${x.w}×${x.h}` : ''}</span>
          <div class="row rs-act">${lic(x)}<span class="grow"></span>${x.page || x.url ? `<a class="b b--ic b--sm" href="${esc(x.page || x.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open source page">${ic('ext')}</a>` : ''}
          ${edit ? (RS.added[x.file] ? `<span class="chip chip--ok">${ic('check')}Added</span>` : `<button class="b b--sm b--p" data-add="${i}">${ic('plus')}Add</button>`) : ''}</div></div></article>`).join('');
      $$('[data-add]', grid).forEach((b) => { b.onclick = async () => {
        const x = RS.items[Number(b.dataset.add)]; b.disabled = true; b.innerHTML = '<span class="ws-spin"></span>Adding';
        const r = await act(() => api('POST', `/api/ws/${S.p.id}/edits/${j.id}/resources`, { item: x, as: x.ref ? 'ref' : 'extra' }), x.ref ? 'Saved to References' : 'Added to Extras');
        if (r) { RS.added[x.file] = true; draw(); refresh(); } else { b.disabled = false; b.innerHTML = ic('plus') + 'Add'; }
      }; });
      $$('.rs-card.video', grid).forEach((c) => { const v = $('video', c); c.onmouseenter = () => v.play().catch(() => {}); c.onmouseleave = () => { v.pause(); }; $('.rs-art', c).onclick = () => (v.paused ? v.play().catch(() => {}) : v.pause()); });
    };
    const run = async () => {
      RS.q = form.q.value.trim(); RS.src = form.src.value; if (!RS.q) { form.q.focus(); return; }
      RS.busy = true; RS.note = ''; draw();
      try {
        const qs = new URLSearchParams({ q: RS.q, kind: RS.kind === 'pinterest' ? 'image' : RS.kind, src: RS.src, mode: RS.kind === 'pinterest' ? 'pinterest' : 'free' });
        const r = await api('GET', `/api/ws/${S.p.id}/resources?${qs}`);
        RS.items = r.items || []; RS.sources = r.sources || RS.sources; RS.note = (r.notes || []).join(' ');
      } catch (e) { RS.items = []; RS.note = e.message; }
      RS.busy = false; draw();
    };
    form.onsubmit = (e) => { e.preventDefault(); run(); };
    $$('[data-rk]', d).forEach((b) => { b.onclick = () => { RS.kind = b.dataset.rk; RS.items = []; draw(); if (form.q.value.trim()) run(); }; });
    draw(); setTimeout(() => form.q.focus(), 50);
    if (RS.q && !RS.items.length) run();
  }

  function edDetail(pane, j) {
    const p = S.p; const clips = edFiles(j.id, 'clips'); const vclips = clips.filter((f) => group(f.path) === 'video');
    const extras = edFiles(j.id, 'extras'); const refs = edFiles(j.id, 'refs'); const sugg = (j.suggest || []).filter((x) => x.status === 'pending'); const fin = edFinal(j.id); const best = fin.find((f) => !f.pending && !f.error);
    const pending = fin.filter((f) => f.pending); const edit = canEdit();
    const stepIdx = { waiting: 1, working: 1, changes: 1, review: 2, approved: 3 }[j.status] || 0;
    const steps = ['Clips', j.mode === 'auto' ? 'Editing' : 'With the AI', 'Review', 'Approved'];
    const outRow = (f) => `<div class="vrow ${f.pending ? 'is-wait' : ''}">${f.pending ? '<span class="vrow__play"><span class="ws-spin"></span></span>' : f.error ? `<span class="vrow__play">${ic('alert')}</span>` : `<button class="vrow__play" data-play="${esc(f.id)}" aria-label="Play ${esc(f.path.split('/').pop())}">${ic('play')}</button>`}
      <span class="grow" style="min-width:0"><b class="ed-fn" title="${esc(f.path.split('/').pop())}">${esc(f.path.split('/').pop())}</b>${f === best ? ' <span class="chip chip--ok" style="font-size:11px">Latest</span>' : ''}<br><span class="small mut">${f.pending ? 'Making it… usually 1–5 minutes. This page checks by itself.' : f.error ? esc(f.error) : `${f.size_kb ? kb(f.size_kb) + ' · ' : ''}${(f.ver || 1) > 1 ? 'version ' + f.ver + ' · ' : ''}by ${esc(f.by || '')} · ${when(f.at)}`}${f.note && !f.pending ? '<br>' + esc(f.note) : ''}</span></span>
      ${!f.pending && !f.error ? `<a class="b b--sm b--p" href="${esc(f.dl || dl(f.url, f.path))}" download aria-label="Download ${esc(f.path.split('/').pop())}">${ic('down')}<span class="ed-dlt">Download</span></a>` : ''}</div>`;
    const clipCard = (f, i) => `<div class="ed-clip"><div class="ed-clip__v">${group(f.path) === 'video' ? `<video src="${esc(f.url)}#t=0.5" preload="metadata" muted playsinline controls></video>` : group(f.path) === 'image' ? `<img src="${esc(thumb(f.url, 360))}" alt="">` : `<span class="ed-clip__ic">${ic(gIcon[group(f.path)] || 'file')}</span>`}</div>
      <div class="ed-clip__b"><b title="${esc(f.path.split('/').pop())}">${i != null ? (i + 1) + '. ' : ''}${esc(f.path.split('/').pop())}</b><span class="small mut">${[dur(f.dur), kb(f.size_kb)].filter(Boolean).join(' · ')}</span>${f.res ? `<span class="ed-lic ${f.res.ref ? 'ref' : f.res.credit ? 'cr' : 'ok'}" title="${esc([f.res.licence, f.res.author && 'by ' + f.res.author].filter(Boolean).join(' · '))}">${f.res.ref ? 'Idea only' : f.res.credit ? 'Credit: ' + esc(f.res.author || 'author') : 'Free · ' + esc(f.res.src || f.res.lib || '')}</span>` : ''}</div></div>`;
    const thread = (j.thread || []).slice().reverse();
    const autoOK = S.uploads === 'cloudinary';
    const logos = extras.filter((f) => group(f.path) === 'image' && !/\.svg$/i.test(f.path));
    const F = ED.form[j.id] || (ED.form[j.id] = { order: vclips.map((f) => f.path), on: {}, start: {}, end: {}, format: j.format === 'any' ? 'vertical' : j.format, logo: '', fade: true, mute: false, speed: '1' });
    vclips.forEach((f) => { if (!F.order.includes(f.path)) { F.order.push(f.path); } if (F.on[f.path] == null) F.on[f.path] = true; });
    F.order = F.order.filter((x) => vclips.some((f) => f.path === x));
    pane.innerHTML = `<div class="stack">
      <div class="row ed-top"><button class="b b--sm" id="edBack">${ic('back')}All edits</button><span class="grow"></span>${edit ? `<button class="b b--sm" id="edArch">${ic(j.archived ? 'undo' : 'zip')}${j.archived ? 'Restore' : 'Archive'}</button>` : ''}</div>
      <div class="panel ed-head"><div class="row" style="flex-wrap:wrap;gap:10px;align-items:flex-start"><div class="grow" style="min-width:0"><h2 class="ed-title">${esc(j.title)}</h2><p class="small mut" style="margin:2px 0 0">${j.mode === 'auto' ? 'Quick automatic edit' : 'Full edit by your AI'} · started by ${esc(j.createdBy || '')} ${when(j.createdAt)}</p></div>${edChip(j.status)}</div>
        <ol class="ed-steps" aria-label="Progress">${steps.map((s, i) => `<li class="${i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}"><span>${i < stepIdx ? ic('check') : i + 1}</span>${s}</li>`).join('')}</ol></div>
      <div class="cols"><div class="stack">
        <div class="panel"><div class="row"><h2 class="grow">Finished video</h2>${fin.length ? `<span class="chip">${fin.length} version${fin.length === 1 ? '' : 's'}</span>` : ''}</div>
          ${best ? `<div class="ed-player ${best.h > best.w ? 'is-tall' : ''}"><video id="edVideo" src="${esc(best.url)}" controls playsinline preload="metadata"></video></div>` : pending.length ? '' : `<div class="ed-wait">${ic(j.mode === 'auto' ? 'wand' : 'clock', 'ic ed-wait__ic')}<p>${j.mode === 'auto' ? 'Set up your quick edit on the right and press <b>Make quick edit</b>.' : aiReady() ? 'Your AI uploads the finished video here. You will see it as soon as it lands.' : 'Connect your AI so it can pick this up, or make a quick automatic edit.'}</p></div>`}
          ${fin.length ? `<div class="vlist" style="margin-top:12px">${fin.map(outRow).join('')}</div>` : ''}
          ${best && j.status !== 'approved' ? `<div class="row ed-decide">${isAdmin() ? `<button class="b b--p" id="edApprove">${ic('check')}Approve</button>` : ''}${edit ? `<button class="b" id="edChanges">${ic('edit')}Ask for changes</button>` : ''}</div>` : ''}
          ${j.status === 'approved' ? `<p class="small ed-ok">${ic('check')} Approved. Download it above.</p>` : ''}</div>
        <div class="panel"><div class="row"><h2 class="grow">Clips <span class="mut" style="font-weight:600">${vclips.length}</span></h2>${edit ? `<button class="b b--sm" id="edAddClips">${ic('up')}Add clips</button>` : ''}</div>
          ${edit ? `<div class="drop ed-drop2" id="edDrop2">${ic('up')} Drop more videos here · up to ${S.limits.video || 100} MB each</div>` : ''}
          ${vclips.length ? `<div class="ed-clips">${vclips.map((f, i) => clipCard(f, i)).join('')}</div>` : '<p class="mut small" style="margin:0">No clips yet.</p>'}
          <input type="file" id="edClipIn" accept="video/*,.mp4,.mov,.webm,.m4v,.mkv" multiple hidden></div>
        <div class="panel"><div class="row"><h2 class="grow">Extras <span class="mut" style="font-weight:600">${extras.length}</span></h2><button class="b b--sm b--p" id="edFind">${ic('search')}Find free resources</button>${edit ? `<button class="b b--sm" id="edAddEx">${ic('up')}Upload</button>` : ''}</div><p class="mut">Music, your logo, b-roll, sound effects. Search free libraries or upload your own.</p>
          ${extras.length ? `<div class="ed-clips">${extras.map((f) => clipCard(f)).join('')}</div>` : ''}<input type="file" id="edExIn" multiple accept="video/*,audio/*,image/*" hidden></div>
        ${sugg.length ? `<div class="panel ed-sugg"><div class="row"><h2 class="grow">${ic('wand')} Suggested by your AI <span class="mut" style="font-weight:600">${sugg.length}</span></h2></div><p class="mut">Your AI found these. Add the ones you like; nothing is used until you say so.</p>
          <div class="ed-sg">${sugg.map((x) => `<div class="ed-sg__i"><div class="ed-sg__a">${x.item.kind === 'video' ? `<video src="${esc(x.item.file)}" muted playsinline preload="metadata" controls></video>` : x.item.kind === 'audio' ? `<audio src="${esc(x.item.file)}" controls preload="none"></audio>` : `<img src="${esc(x.item.file)}" alt="" loading="lazy" referrerpolicy="no-referrer">`}</div>
            <div class="ed-sg__b"><b>${esc(x.item.title || 'Resource')}</b><span class="small mut">${esc(x.item.src || '')}${x.item.licence ? ' · ' + esc(x.item.licence.name) : ''}${x.item.author ? ' · ' + esc(x.item.author) : ''}</span>${x.why ? `<span class="small">${esc(x.why)}</span>` : ''}<span class="small ${x.as === 'ref' ? 'ed-lic ref' : 'ed-lic ok'}">${x.as === 'ref' ? 'Goes to References (idea only)' : 'Goes to Extras'}</span>
            ${edit ? `<div class="row" style="gap:8px;margin-top:6px"><button class="b b--sm b--p" data-sug="${esc(x.id)}" data-ok="1">${ic('check')}Add</button><button class="b b--sm" data-sug="${esc(x.id)}" data-ok="0">${ic('x')}No thanks</button>${x.item.page ? `<a class="b b--sm b--ic" href="${esc(x.item.page)}" target="_blank" rel="noopener noreferrer" aria-label="Open source">${ic('ext')}</a>` : ''}</div>` : ''}</div></div>`).join('')}</div></div>` : ''}
        ${refs.length ? `<div class="panel"><div class="row"><h2 class="grow">References <span class="mut" style="font-weight:600">${refs.length}</span></h2></div><p class="mut">Ideas for the look and style (from Pinterest or the web). Your AI copies the feel, not the picture.</p>
          <div class="ed-clips">${refs.map((f) => clipCard(f)).join('')}</div></div>` : ''}
      </div><div class="stack">
        <div class="panel"><div class="row"><h2 class="grow">Instructions</h2>${edit ? `<button class="b b--sm" id="edEditBrief">${ic('edit')}Edit</button>` : ''}</div>
          <div class="ed-brief">${j.brief ? esc(j.brief) : '<span class="mut">No instructions.</span>'}</div>
          <div class="ed-meta"><span>${ic('film')}${esc((ED_FMT.find((x) => x[0] === j.format) || ED_FMT[0])[1])}</span>${j.length ? `<span>${ic('clock')}${esc(j.length)}</span>` : ''}</div>
          ${edit && (j.mode === 'auto' || j.status === 'approved') ? `<button class="b" id="edSendAI" style="margin-top:12px">${ic('wand')}${j.status === 'approved' ? 'Send to the AI again' : 'Send to my AI for a full edit'}</button>` : ''}</div>
        ${edit ? `<div class="panel ed-auto"><h2>Quick automatic edit</h2><p class="mut">Joins and trims your clips, reshapes with smart cropping that follows the action, adds your logo and fades. Made by the storage service in a few minutes; no AI needed.</p>
          ${!autoOK ? `<p class="small ed-note">${ic('alert')} This works on the live site (it uses Cloudinary). On this test server it is switched off.</p>` : ''}
          ${vclips.length ? `<div class="ed-seq" role="list">${F.order.map((path, i) => { const f = vclips.find((z) => z.path === path); return `<div class="ed-seq__i" role="listitem"><label class="ed-chk"><input type="checkbox" data-on="${esc(path)}" ${F.on[path] ? 'checked' : ''}><span><b>${esc(path.split('/').pop())}</b><small class="mut">${dur(f.dur) || 'length unknown'}</small></span></label>
            <div class="ed-seq__t"><label>From<input class="in" data-st="${esc(path)}" value="${esc(F.start[path] || '')}" placeholder="0:00" inputmode="decimal"></label><label>To<input class="in" data-en="${esc(path)}" value="${esc(F.end[path] || '')}" placeholder="${esc(dur(f.dur) || 'end')}" inputmode="decimal"></label></div>
            <div class="ed-seq__mv"><button class="b b--ic b--sm" data-up2="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${ic('chevup')}</button><button class="b b--ic b--sm" data-dn2="${i}" ${i === F.order.length - 1 ? 'disabled' : ''} aria-label="Move down">${ic('chevdn')}</button></div></div>`; }).join('')}</div>` : '<p class="mut small">Add clips first.</p>'}
          <div class="g2"><label class="lab">Shape<select class="in" id="qaFmt">${ED_FMT.slice(1).map(([k, l]) => `<option value="${k}" ${F.format === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="any" ${F.format === 'any' ? 'selected' : ''}>Keep the first clip's shape</option></select></label>
          <label class="lab">Speed<select class="in" id="qaSpeed">${[['0.5', 'Slow 0.5x'], ['1', 'Normal'], ['1.25', '1.25x'], ['1.5', '1.5x'], ['2', '2x']].map(([k, l]) => `<option value="${k}" ${F.speed === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
          <label class="lab">Logo<select class="in" id="qaLogo"><option value="">No logo</option>${logos.map((f) => `<option value="${esc(f.path)}" ${F.logo === f.path ? 'selected' : ''}>${esc(f.path.split('/').pop())}</option>`).join('')}</select>${logos.length ? '' : '<small class="mut">Add a PNG logo in Extras to use it.</small>'}</label>
          <div class="ed-tg"><label class="ed-chk"><input type="checkbox" id="qaFade" ${F.fade ? 'checked' : ''}><span>Fade in and out</span></label><label class="ed-chk"><input type="checkbox" id="qaMute" ${F.mute ? 'checked' : ''}><span>Remove the sound</span></label></div>
          <button class="b b--p" id="qaGo" ${!autoOK || !vclips.length ? 'disabled' : ''}>${ic('wand')}Make quick edit</button></div>` : ''}
        <div class="panel"><h2>Messages</h2><p class="mut">Talk to your AI and the team about this edit. The AI reads these.</p>
          ${edit ? `<form class="ed-say" id="edSay"><textarea class="in" rows="2" maxlength="4000" placeholder="e.g. Use the second take of the intro" aria-label="Message"></textarea><button class="b b--p" type="submit">Send</button></form>` : ''}
          <ul class="ed-thread">${thread.map((m) => `<li class="${m.by === 'AI' ? 'ai' : ''} ${m.kind}"><div class="ed-thread__h"><b>${esc(m.by)}</b><time datetime="${esc(m.at)}">${when(m.at)}</time></div>${m.kind === 'changes' ? '<span class="chip chip--warn" style="font-size:11px;margin-bottom:4px">Changes asked</span><br>' : ''}<span>${esc(m.text)}</span></li>`).join('') || '<li class="mut">No messages yet.</li>'}</ul></div>
      </div></div></div>`;
    const P2 = (body, ok) => act(() => api('PATCH', `/api/ws/${p.id}/edits/${j.id}`, body), ok);
    $('#edBack', pane).onclick = () => { S.edit = null; edStop(); paneEdit(pane); };
    const ar = $('#edArch', pane); if (ar) ar.onclick = async () => { if (await P2({ archived: !j.archived }, j.archived ? 'Restored' : 'Archived')) { if (!j.archived) S.edit = null; refresh(); } };
    $$('[data-play]', pane).forEach((b) => { b.onclick = () => { const f = fin.find((z) => z.id === b.dataset.play); const v = $('#edVideo', pane); if (v && f) { v.src = f.url; v.play().catch(() => {}); v.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }; });
    const apv = $('#edApprove', pane); if (apv) apv.onclick = async () => { if (await P2({ status: 'approved' }, 'Approved')) refresh(); };
    const chg = $('#edChanges', pane); if (chg) chg.onclick = () => {
      const d = dlg(`<form><div class="dlg__h"><h2>What should change?</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div><div class="dlg__b"><p class="small mut" style="margin:0">Be specific: times, what to cut, what to add. ${j.mode === 'auto' ? 'This sends the edit to your AI.' : 'Your AI gets this and uploads a new version.'}</p><textarea class="in" rows="6" maxlength="4000" required placeholder="e.g. At 0:12 the music is too loud. Cut the part where I cough (0:31). Make the captions bigger."></textarea></div><div class="dlg__f"><button class="b" type="button" data-close>Cancel</button><button class="b b--p" type="submit">Send to the AI</button></div></form>`);
      $('form', d).onsubmit = async (e) => { e.preventDefault(); const t = $('textarea', d).value.trim(); if (t.length < 3) return toast('Say what should change.', true); if (await P2({ status: 'changes', message: t }, 'Sent to the AI')) { d.close(); refresh(); } };
    };
    const eb = $('#edEditBrief', pane); if (eb) eb.onclick = () => {
      const d = dlg(`<form><div class="dlg__h"><h2>Edit instructions</h2><button class="b b--ic" type="button" data-close aria-label="Close">${ic('x')}</button></div><div class="dlg__b"><label class="lab">Name<input class="in" name="title" maxlength="100" value="${esc(j.title)}"></label><label class="lab">What should the AI do?<textarea class="in" name="brief" rows="7" maxlength="6000">${esc(j.brief || '')}</textarea></label><div class="g2"><label class="lab">Shape<select class="in" name="format">${ED_FMT.map(([k, l]) => `<option value="${k}" ${j.format === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label class="lab">Length<input class="in" name="length" maxlength="60" value="${esc(j.length || '')}"></label></div></div><div class="dlg__f"><button class="b" type="button" data-close>Cancel</button><button class="b b--p" type="submit">Save</button></div></form>`);
      const f = $('form', d); f.onsubmit = async (e) => { e.preventDefault(); if (await P2({ title: f.title.value, brief: f.brief.value, format: f.format.value, length: f.length.value }, 'Saved')) { d.close(); refresh(); } };
    };
    const sa = $('#edSendAI', pane); if (sa) sa.onclick = async () => { if (!(j.brief || '').trim()) { toast('Add instructions for the AI first.', true); if (eb) eb.click(); return; } if (await P2({ status: 'waiting' }, 'Sent to your AI')) refresh(); };
    const up = (inp, sub) => { inp.onchange = () => { const fs = Array.from(inp.files || []); inp.value = ''; if (fs.length) queue(fs.map((x) => ({ file: x, rel: x.name })), `ai-edits/${j.id}/${sub}`); }; inp.click(); };
    const ac = $('#edAddClips', pane); if (ac) ac.onclick = () => up($('#edClipIn', pane), 'clips');
    const ae = $('#edAddEx', pane); if (ae) ae.onclick = () => up($('#edExIn', pane), 'extras');
    const fr = $('#edFind', pane); if (fr) fr.onclick = () => edFind(j);
    $$('[data-sug]', pane).forEach((b) => { b.onclick = async () => { const ok = b.dataset.ok === '1'; $$('[data-sug="' + b.dataset.sug + '"]', pane).forEach((z) => { z.disabled = true; }); if (ok) b.innerHTML = '<span class="ws-spin"></span>Adding'; if (await act(() => api('POST', `/api/ws/${p.id}/edits/${j.id}/suggest/${b.dataset.sug}`, { ok }), ok ? 'Added' : 'Turned down')) refresh(); else $$('[data-sug="' + b.dataset.sug + '"]', pane).forEach((z) => { z.disabled = false; }); }; });
    const d2 = $('#edDrop2', pane); if (d2) { d2.onclick = () => up($('#edClipIn', pane), 'clips'); d2.ondragover = (e) => { e.preventDefault(); d2.classList.add('on'); }; d2.ondragleave = () => d2.classList.remove('on'); d2.ondrop = (e) => { e.preventDefault(); d2.classList.remove('on'); const fs = Array.from(e.dataTransfer.files).filter((x) => /^video\//.test(x.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(x.name)); if (fs.length) queue(fs.map((x) => ({ file: x, rel: x.name })), `ai-edits/${j.id}/clips`); }; }
    // quick edit form state survives redraws
    $$('[data-on]', pane).forEach((x) => { x.onchange = () => { F.on[x.dataset.on] = x.checked; }; });
    $$('[data-st]', pane).forEach((x) => { x.oninput = () => { F.start[x.dataset.st] = x.value; }; });
    $$('[data-en]', pane).forEach((x) => { x.oninput = () => { F.end[x.dataset.en] = x.value; }; });
    const mv = (i, dlt) => { const o = F.order; const k = i + dlt; if (k < 0 || k >= o.length) return; [o[i], o[k]] = [o[k], o[i]]; paneEdit(pane); };
    $$('[data-up2]', pane).forEach((b) => { b.onclick = () => mv(Number(b.dataset.up2), -1); });
    $$('[data-dn2]', pane).forEach((b) => { b.onclick = () => mv(Number(b.dataset.dn2), 1); });
    const bindSel = (id, k, chk) => { const el = $(id, pane); if (el) el.onchange = () => { F[k] = chk ? el.checked : el.value; }; };
    bindSel('#qaFmt', 'format'); bindSel('#qaSpeed', 'speed'); bindSel('#qaLogo', 'logo'); bindSel('#qaFade', 'fade', true); bindSel('#qaMute', 'mute', true);
    const go = $('#qaGo', pane); if (go) go.onclick = async () => {
      const list = F.order.filter((x) => F.on[x]).map((x) => ({ path: x, start: (F.start[x] || '').trim(), end: (F.end[x] || '').trim() }));
      if (!list.length) return toast('Tick at least one clip.', true);
      go.disabled = true; go.innerHTML = '<span class="ws-spin"></span> Starting…';
      const r = await act(() => api('POST', `/api/ws/${p.id}/edits/${j.id}/auto`, { clips: list, format: F.format, speed: F.speed, logo: F.logo, fade: F.fade, mute: F.mute }), 'Quick edit started. It takes a few minutes.');
      if (r) refresh(); else { go.disabled = false; go.innerHTML = ic('wand') + 'Make quick edit'; }
    };
    const say = $('#edSay', pane); if (say) say.onsubmit = async (e) => { e.preventDefault(); const t = $('textarea', say).value.trim(); if (!t) return; if (await P2({ message: t }, 'Sent')) refresh(); };
    // watch quick edits until they are ready; check for the AI's delivery now and then
    if (pending.length) {
      ED.timer = setInterval(async () => {
        if (S.tab !== 'edit' || S.edit !== j.id) return edStop();
        try { const r = await api('GET', `/api/ws/${p.id}/edits/${j.id}/check`); if (r.changed) { edStop(); refresh(); } } catch (_) { /* try again */ }
      }, 7000);
    } else if (['waiting', 'working', 'changes'].includes(j.status)) {
      ED.timer = setInterval(() => { if (S.tab !== 'edit' || S.edit !== j.id || document.hidden || Q.items.length || document.querySelector('dialog[open]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) return; refresh(); }, 30000);
    }
  }

  // ---------- script ----------
  function paneScript(pane) {
    const p = S.p; const edit = canEdit(); const admin = isAdmin();
    const scenes = JSON.parse(JSON.stringify(p.scenes || []));
    const total = scenes.reduce((n, s) => n + (Number(s.dur) || 0), 0);
    const draw1 = () => {
      pane.innerHTML = `<div class="panel" style="margin-bottom:14px"><h2>Script and scenes</h2><p class="mut" style="margin:0">${scenes.length} scenes · about ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}. Paste the <b>exact narration words</b> for each scene: Version A turns them into big kinetic words, Version B shows them as captions (one line per frame works best).${!admin ? ' Locked scenes can only be changed by the admin.' : ''}</p></div>
        <div class="scn">${scenes.map((s, i) => { const ro = !edit || (s.locked && !admin); return `<details class="scene" ${i === 0 ? 'open' : ''}><summary><span class="scene__n">${s.n}</span><span class="grow"><span class="scene__t">${esc(s.title || 'Scene ' + s.n)}</span><br><span class="scene__s">${esc(s.start || '')}–${esc(s.end || '')} · ${s.dur || 0}s ${(s.narration || '').trim() ? '· narration ready' : '· no narration words yet'}</span></span>${s.locked ? `<span class="chip">${ic('lock')}Locked</span>` : ''}</summary>
          <div class="scene__body"><div class="g4"><label class="f">Title<input class="in" data-k="title" data-i="${i}" value="${esc(s.title)}" ${ro ? 'readonly' : ''}></label><label class="f">Starts<input class="in" data-k="start" data-i="${i}" value="${esc(s.start)}" ${ro ? 'readonly' : ''}></label><label class="f">Ends<input class="in" data-k="end" data-i="${i}" value="${esc(s.end)}" ${ro ? 'readonly' : ''}></label><label class="f">Seconds<input class="in" type="number" min="1" data-k="dur" data-i="${i}" value="${esc(s.dur)}" ${ro ? 'readonly' : ''}></label></div>
          <label class="f">What happens (outline)<textarea class="in" rows="3" data-k="outline" data-i="${i}" ${ro ? 'readonly' : ''}>${esc(s.outline)}</textarea></label>
          <label class="f">Exact narration words<textarea class="in" rows="5" data-k="narration" data-i="${i}" placeholder="Paste the words exactly as they are spoken in scene-${s.n}.mp3" ${ro ? 'readonly' : ''}>${esc(s.narration)}</textarea></label>
          ${admin ? `<div class="row"><label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" data-k="locked" data-i="${i}" ${s.locked ? 'checked' : ''} style="accent-color:#ff2d1e;width:17px;height:17px"> Lock this scene (approved, workers cannot change it)</label><span class="grow"></span><button class="b b--d b--sm" data-rm="${i}">${ic('trash')}Remove scene</button></div>` : ''}</div></details>`; }).join('')}</div>
        ${admin ? `<div class="row" style="margin-top:12px"><button class="b" id="scAdd">${ic('plus')}Add a scene</button></div>` : ''}
        ${edit ? `<div class="savebar" id="scBar" hidden><span class="grow small">You have unsaved changes.</span><button class="b" id="scUndo">Undo</button><button class="b b--p" id="scSave">Save script</button></div>` : ''}`;
      $$('[data-k]', pane).forEach((el) => { el.addEventListener('input', () => { const s = scenes[+el.dataset.i]; const k = el.dataset.k; s[k] = el.type === 'checkbox' ? el.checked : k === 'dur' ? Number(el.value) : el.value; S.dirty = true; $('#scBar').hidden = false; }); });
      $$('[data-rm]', pane).forEach((b) => { b.onclick = async () => { if (!(await confirmBox('Remove this scene?', 'Its words and outline go when you save.', 'Remove', true))) return; scenes.splice(+b.dataset.rm, 1); S.dirty = true; draw1(); $('#scBar').hidden = false; }; });
      const add = $('#scAdd'); if (add) add.onclick = () => { const n = scenes.reduce((m, s) => Math.max(m, s.n), 0) + 1; scenes.push({ n, title: 'Scene ' + n, start: '', end: '', dur: 30, outline: '', narration: '', locked: false }); S.dirty = true; draw1(); $('#scBar').hidden = false; };
      if (!edit) return;
      $('#scUndo').onclick = () => { S.dirty = false; paneScript(pane); };
      $('#scSave').onclick = async () => { const b = $('#scSave'); b.disabled = true; if (await act(() => api('PATCH', '/api/ws/' + p.id, { scenes }), 'Script saved')) { S.dirty = false; refresh(); } b.disabled = false; };
      if (S.dirty) $('#scBar').hidden = false;
    };
    draw1();
  }

  // ---------- watch ----------
  function paneWatch(pane) {
    const p = S.p; const ss = p.template === 'same-script';
    const pages = [['index.html', 'Home'], ...(ss ? [['project/watch-a.html', 'Version A'], ['project/a-scene4.html', 'A · Scene 4'], ['project/watch-b.html', 'Version B']] : [])];
    const cur = S.watchPage && pages.some((x) => x[0] === S.watchPage) ? S.watchPage : (ss ? 'project/watch-a.html' : 'index.html');
    const src = `/api/ws/${p.id}/preview/${cur}`;
    pane.innerHTML = `<div class="watch"><div class="row"><div class="seg" role="group" aria-label="Page">${pages.map(([k, l]) => `<button data-pg="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div><span class="grow"></span><a class="b b--sm" href="${src}" target="_blank" rel="noopener">${ic('ext')}Open full screen</a></div>
      <iframe src="${src}" title="${esc(p.name)}: ${esc(pages.find((x) => x[0] === cur)[1])}" allow="autoplay; fullscreen" allowfullscreen></iframe>
      <p class="small mut" style="margin:0">Players use the files in this workspace: scene MP4s when they exist, otherwise the narration audio with kinetic words (A) or the frames with captions (B). Space plays and pauses.</p></div>`;
    $$('[data-pg]', pane).forEach((b) => { b.onclick = () => { S.watchPage = b.dataset.pg; paneWatch(pane); }; });
  }

  // ---------- share (admin) ----------
  function paneShare(pane) {
    const p = S.p; const sh = (p.share && p.share.workers) || {}; const link = p.link || {};
    const url = link.token ? `${location.origin}/w/${link.token}/` : '';
    pane.innerHTML = `<div class="cols"><div class="panel"><h2>Workers</h2><p class="mut">Pick who can see this workspace. <b>View</b>: watch, open and download. <b>Edit</b>: also upload files, mark them and edit the script. Everyone else cannot see it at all.</p>
      <div class="people">${S.workers.length ? S.workers.map((w) => { const lv = sh[w.id] || 'none'; return `<div class="person"><span class="av">${w.avatar ? `<img src="${esc(w.avatar)}" alt="">` : esc((w.name || '?')[0])}</span><span class="grow"><span class="person__n">${esc(w.name)}</span><br><span class="person__s">${esc((w.skills || []).join(', '))}</span></span><div class="seg" role="group" aria-label="Access for ${esc(w.name)}">${[['none', 'No access'], ['view', 'View'], ['edit', 'Edit']].map(([k, l]) => `<button data-w="${esc(w.id)}" data-lv="${k}" aria-pressed="${lv === k}">${l}</button>`).join('')}</div></div>`; }).join('') : '<div class="empty"><p>No active workers yet. Invite workers in the Team tab first.</p></div>'}</div></div>
      <div class="stack"><div class="panel"><div class="row"><h2 class="grow">AI / direct link</h2><label class="sw" title="AI link on or off"><input type="checkbox" id="lkOn" ${link.on ? 'checked' : ''} aria-label="AI link on"><span></span></label></div>
        <p class="mut">A private link for the other AI. With it, the AI reads the project site and <b>manifest.json</b> (every file by URL). Switch on <b>Let the AI work here</b> so it can also save its work. Anyone with the link can view, so only give it to the AI you use. Turn it off any time.</p>
        ${link.on && url ? `<div class="stack" style="gap:8px"><div class="linkbox"><code>${esc(url)}</code><button class="b b--sm" data-cp="${esc(url)}">${ic('copy')}Copy</button></div><div class="linkbox"><code>${esc(url)}manifest.json</code><button class="b b--sm" data-cp="${esc(url)}manifest.json">${ic('copy')}Copy</button></div>
          <div class="row"><a class="b b--sm" href="${esc(url)}" target="_blank" rel="noopener">${ic('ext')}Open</a><button class="b b--sm b--d" id="lkNew">${ic('undo')}Make a new link</button></div><p class="small mut" style="margin:0">A new link stops the old one at once.</p>
          <div class="aiw"><div class="row"><span class="grow"><b>Let the AI work here</b><br><span class="small mut">With the work key it can upload videos, frames, audio and scripts (new versions, nothing is deleted), mark files and fill in scene narration.</span></span><label class="sw"><input type="checkbox" id="lkW" ${link.write ? 'checked' : ''} aria-label="Let the AI work here"><span></span></label></div>
          ${link.write && link.key ? `<div class="linkbox"><code>${esc(link.key)}</code><button class="b b--sm" data-cp="${esc(link.key)}">${ic('copy')}Copy key</button></div><div class="row"><button class="b b--sm b--d" id="lkNewKey">${ic('undo')}Make a new key</button></div>` : ''}</div>
          <button class="b b--p" id="lkMsg">${ic('copy')}Copy message for the AI</button><p class="small mut" style="margin:0">Paste it to the other AI. It has the link${link.write ? ', the work key' : ''} and exactly how to use them.</p></div>` : '<p class="small mut" style="margin:0">The link is off: nobody outside can open the site or manifest.</p>'}</div>
        <div class="panel"><h2>Put it on GitHub Pages</h2><p class="mut">Download the site (home page, both players, manifest.json, README-GITHUB.md). Big files stay here and are linked by URL.</p><a class="b" href="/api/ws/${esc(p.id)}/export.zip">${ic('zip')}Download site zip</a></div></div></div>`;
    $$('[data-lv]', pane).forEach((b) => { b.onclick = async () => { if (b.getAttribute('aria-pressed') === 'true') return; const w = S.workers.find((x) => x.id === b.dataset.w); if (await act(() => api('POST', `/api/ws/${p.id}/share`, { workerId: b.dataset.w, level: b.dataset.lv }), b.dataset.lv === 'none' ? `${w.name} no longer has access` : `Shared with ${w.name}`)) refresh(); }; });
    $$('[data-cp]', pane).forEach((b) => { b.onclick = () => copy(b.dataset.cp); });
    $('#lkOn').onchange = async (e) => { if (await act(() => api('POST', `/api/ws/${p.id}/link`, { on: e.target.checked }), e.target.checked ? 'AI link is on' : 'AI link is off')) refresh(); else e.target.checked = !e.target.checked; };
    const lw = $('#lkW'); if (lw) lw.onchange = async (e) => { if (await act(() => api('POST', `/api/ws/${p.id}/link`, { write: e.target.checked }), e.target.checked ? 'The AI can now work here' : 'The AI can only read now')) refresh(); else e.target.checked = !e.target.checked; };
    const nk = $('#lkNewKey'); if (nk) nk.onclick = async () => { if (!(await confirmBox('Make a new key?', 'The current key stops working straight away. Give the AI the new message.', 'Make new key', true))) return; if (await act(() => api('POST', `/api/ws/${p.id}/link`, { newKey: true }), 'New key made')) refresh(); };
    const lm = $('#lkMsg'); if (lm) lm.onclick = () => {
      const msg = aiMessage(p, url, link);
      const d = dlg(`<div class="dlg__h"><h2>Message for the AI</h2><button class="b b--ic" data-close aria-label="Close">${ic('x')}</button></div><div class="dlg__b"><p class="small mut" style="margin:0">Copy this and paste it to the other AI.${link.write ? ' It contains the work key: only give it to that AI.' : ''}</p><textarea class="in" readonly rows="14" style="font-family:ui-monospace,Menlo,monospace;font-size:12.5px" aria-label="Message for the AI">${esc(msg)}</textarea></div><div class="dlg__f"><button class="b" data-close>Close</button><button class="b b--p" data-cpy>${ic('copy')}Copy message</button></div>`, 'wide');
      const ta = $('textarea', d);
      $('[data-cpy]', d).onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Message copied'); d.close(); } catch (_) { ta.focus(); ta.select(); toast('Selected: press Copy on your keyboard or menu'); } };
    };
    const nl = $('#lkNew'); if (nl) nl.onclick = async () => { if (!(await confirmBox('Make a new link?', 'The current link stops working straight away. Tools using it will need the new one.', 'Make new link', true))) return; if (await act(() => api('POST', `/api/ws/${p.id}/link`, { regenerate: true, on: true }), 'New link made')) refresh(); };
  }

  function aiMessage(p, base, link) {
    const L = [];
    L.push(`You have a permanent workspace for "${p.name}". Use it as your storage while you work, and keep it up to date.`, '');
    L.push('READ (no key needed)');
    L.push(`- Manifest, every file with its direct URL, kind, size, note and status: ${base}manifest.json`);
    L.push(`- Full guide: ${base}AI-README.md`);
    L.push(`- Site: ${base}   Players: ${base}project/watch-a.html , ${base}project/watch-b.html`);
    L.push('- Never use files listed in the manifest under rules.never_use or rules.rejected.');
    if (link.write && link.key) {
      L.push('', `WRITE (work key: ${link.key} , send it in the header X-Workspace-Key)`);
      L.push('Upload with the ready script (Python 3, no extra installs):');
      L.push(`  curl -s ${base}api/uploader.py -o ws_upload.py`);
      L.push(`  python3 ws_upload.py --key ${link.key} ./A-full.mp4 mp4/A-full.mp4 --note "Version A full, 1080p30"`);
      L.push(`  python3 ws_upload.py --key ${link.key} --folder ./frames/scene5 frames/scene5`);
      L.push('Folders: mp4/ (A-full.mp4, B-full.mp4, A-scene1..8.mp4, B-scene1..8.mp4), frames/sceneN/, audio/ (scene-1..8.mp3 + music/SFX beds), pics/user-supplied/, pics/downloaded-candidates/, project/ (players, Python builders).');
      L.push(`Same path again = a new version (the old one is kept). Limits: ${S.limits.video || 100} MB per video or audio file, ${S.limits.image || 10} MB per image, ${S.limits.raw || 10} MB for other files.`);
      L.push(`Mark a file: POST ${base}api/note {"path":"...","status":"never-use","note":"Getty watermark"}`);
      L.push(`Scene narration: POST ${base}api/scene {"n":5,"narration":"exact spoken words"}`);
      L.push('After each upload, re-read manifest.json to confirm.');
      L.push('', 'VIDEO EDITS (the owner uploads clips + instructions in the "AI edit" tab)');
      L.push(`- Check for work: GET ${base}api/edits  (same X-Workspace-Key header). Jobs with status "waiting" or "changes" are for you.`);
      L.push(`- Say you started: POST ${base}api/edits/<id> {"status":"working","message":"your plan"}`);
      L.push('- Download the clips and extras from their url, edit following the instructions, shape and length. Read every message; the newest "changes" message says what to fix.');
      L.push(`- Upload the finished MP4 to ai-edits/<id>/final/<name>.mp4, e.g.  python3 ws_upload.py --key ${link.key} ./final.mp4 ai-edits/<id>/final/reel-v1.mp4  . That marks it "Ready to review". The owner approves or asks for changes.`);
      L.push(`- Need b-roll, photos, music or sound effects? GET ${base}api/resources?q=<words>&kind=video|image|audio (free libraries with licence). Pinterest ideas: add &mode=pinterest (reference only). Suggest what fits: POST ${base}api/edits/<id>/suggest {"items":[...]} and the owner approves. You can also browse with your own tools and suggest any file with its licence.`);
    } else {
      L.push('', 'You can read only. Send finished files to the owner, who will upload them.');
    }
    if (p.disclaimer) L.push('', 'Keep the disclaimer on everything: ' + p.disclaimer);
    return L.join('\n');
  }

  // ---------- settings (admin) ----------
  function paneSettings(pane) {
    const p = S.p;
    pane.innerHTML = `<div class="cols"><div class="panel"><h2>Details</h2><p class="mut">Shown on the project home page and in manifest.json.</p><form id="stF" class="stack" style="gap:12px">
      <label class="f">Name<input class="in" name="name" value="${esc(p.name)}" maxlength="80" required></label>
      <label class="f">Subtitle<input class="in" name="subtitle" value="${esc(p.subtitle || '')}" maxlength="200"></label>
      <label class="f">Disclaimer (shown on every page)<textarea class="in" name="disclaimer" rows="3" maxlength="600">${esc(p.disclaimer || '')}</textarea></label>
      ${(p.versions || []).map((v, i) => `<fieldset style="border:1px solid var(--line);border-radius:12px;padding:12px;display:grid;gap:10px"><legend class="small" style="padding:0 6px;font-weight:700">Version ${esc(v.key)}</legend><label class="f">Name<input class="in" name="v${i}name" value="${esc(v.name)}" maxlength="60"></label><label class="f">Description<textarea class="in" name="v${i}desc" rows="2" maxlength="400">${esc(v.desc)}</textarea></label></fieldset>`).join('')}
      <div><button class="b b--p">Save details</button></div></form></div>
      <div class="panel" style="align-self:start"><h2>Delete workspace</h2><p class="mut">Removes the workspace, its file list and sharing. Workers lose access straight away.</p><button class="b b--d" id="stDel">${ic('trash')}Delete workspace</button></div></div>`;
    $('#stF').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const versions = (p.versions || []).map((v, i) => ({ ...v, name: f['v' + i + 'name'].value, desc: f['v' + i + 'desc'].value }));
      if (await act(() => api('PATCH', '/api/ws/' + p.id, { name: f.name.value, subtitle: f.subtitle.value, disclaimer: f.disclaimer.value, versions }), 'Saved')) refresh();
    };
    $('#stDel').onclick = () => {
      const d = dlg(`<form method="dialog"><div class="dlg__h"><h2>Delete "${esc(p.name)}"?</h2></div><div class="dlg__b"><p style="margin:0">This cannot be undone. Type the name to confirm.</p><input class="in" required aria-label="Workspace name"></div><div class="dlg__f"><button type="button" class="b" data-close>Cancel</button><button class="b b--d">Delete</button></div></form>`);
      $('form', d).onsubmit = async (e) => { e.preventDefault(); if (await act(() => api('DELETE', '/api/ws/' + p.id, { confirm: $('input', d).value }), 'Workspace deleted')) { d.close(); S.p = null; go(''); } };
    };
  }

  function paneActivity(pane) {
    pane.innerHTML = `<div class="panel"><h2>Activity</h2><ul class="act">${(S.p.activity || []).map((a) => `<li><time datetime="${esc(a.at)}" title="${esc(new Date(a.at).toLocaleString())}">${when(a.at)}</time><span><b>${esc(a.who)}</b> · ${esc(a.text)}</span></li>`).join('') || '<li class="mut">Nothing yet.</li>'}</ul></div>`;
  }

  route();
})();
