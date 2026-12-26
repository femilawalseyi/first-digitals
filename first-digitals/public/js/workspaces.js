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
      Object.assign(S, { me: j.me, list: j.projects, workers: j.workers, uploads: j.uploads, limits: j.limits });
    } catch (e) { if (e.status === 401) { S.me = null; drawMe(); return loginScreen(); } main.innerHTML = `<div class="empty"><h3>Could not load</h3><p>${esc(e.message)}</p></div>`; return; }
    drawMe(); drawList();
  }
  function drawList() {
    document.title = 'Workspaces | First Digitals';
    const cards = S.list.map((p) => `<a class="ws-card" href="#${esc(p.id)}">
      <div class="ws-card__art ${p.template === 'same-script' ? '' : 'blank'}" aria-hidden="true">${p.template === 'same-script' ? '<b>Same <i>script</i></b><span class="paper"></span>' : ic('folder', 'ic')}</div>
      <h2>${esc(p.name)}</h2>${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ''}
      <div class="ws-card__meta"><span class="chip">${ic('file')}${p.files} files · ${kb(p.size_kb)}</span>${isAdmin() ? `<span class="chip">${ic('users')}${p.shared ? 'Shared with ' + p.shared : 'Only you'}</span>${p.linkOn ? `<span class="chip chip--warn">${ic('link')}AI link on</span>` : ''}` : `<span class="chip ${p.level === 'edit' ? 'chip--ok' : ''}">${p.level === 'edit' ? ic('edit') + 'Can add files' : ic('eye') + 'View only'}</span>`}<span class="chip">${ic('clock')}${when(p.updatedAt)}</span></div></a>`).join('');
    main.innerHTML = `<div class="ws-hero"><div class="grow"><h1>Workspaces</h1><p>${isAdmin() ? 'Project homes with folders, versions, players and a manifest. Only you can see them, plus the workers you share each one with.' : 'Workspaces the admin shared with you.'}</p></div></div>
      <div class="ws-grid">${cards}${isAdmin() ? `<button class="ws-card ws-new" id="wsNew"><span class="plus">${ic('plus')}</span><b>New workspace</b><span class="small">Start from the two-video template or blank</span></button>` : ''}</div>
      ${!S.list.length && !isAdmin() ? '<div class="empty"><h3>Nothing shared with you yet</h3><p>When the admin shares a workspace with you, it shows up here.</p></div>' : ''}`;
    const nb = $('#wsNew'); if (nb) nb.onclick = newDialog;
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
    const t = [['overview', 'Overview', 'grid'], ['files', 'Files', 'folder'], ['script', 'Script', 'script'], ['watch', 'Watch', 'play']];
    if (isAdmin()) t.push(['share', 'Share', 'users'], ['settings', 'Settings', 'cog']);
    t.push(['activity', 'Activity', 'clock']);
    return t;
  }
  function draw() {
    const p = S.p; document.title = p.name + ' | Workspaces';
    if (!tabsFor().some((t) => t[0] === S.tab)) S.tab = 'overview';
    const nFiles = live().length;
    main.innerHTML = `<div class="pj-head"><div class="grow"><h1>${esc(p.name)}</h1>${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ''}</div>
      <div class="row">${!isAdmin() ? `<span class="chip ${p.level === 'edit' ? 'chip--ok' : ''}">${p.level === 'edit' ? ic('edit') + 'You can add files' : ic('eye') + 'View only'}</span>` : `<span class="chip">${ic('users')}${(p.sharedWith || []).length ? 'Shared with ' + p.sharedWith.map((w) => esc(w.name.split(' ')[0])).join(', ') : 'Only you'}</span>`}
      <button class="b" data-go="watch">${ic('play')}Watch</button></div></div>
      ${p.disclaimer ? `<div class="pj-dis" role="note">${ic('alert')}<div><b>Disclaimer:</b> ${esc(p.disclaimer)}</div></div>` : ''}
      <div class="tabs" role="tablist" aria-label="Workspace sections">${tabsFor().map(([k, l, i]) => `<button class="tab" role="tab" id="tab-${k}" aria-controls="pane" aria-selected="${S.tab === k}" data-tab="${k}">${ic(i)}${l}${k === 'files' ? `<span class="n">${nFiles}</span>` : ''}</button>`).join('')}</div>
      <section id="pane" role="tabpanel" aria-labelledby="tab-${S.tab}"></section>`;
    $$('.tab', main).forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });
    $('.tabs', main).onkeydown = (e) => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; const ts = $$('.tab', main); const i = ts.findIndex((x) => x.dataset.tab === S.tab); const n = ts[(i + (e.key === 'ArrowRight' ? 1 : -1) + ts.length) % ts.length]; switchTab(n.dataset.tab); $('#tab-' + n.dataset.tab).focus(); };
    $$('[data-go]', main).forEach((b) => { b.onclick = () => switchTab(b.dataset.go); });
    const pane = $('#pane');
    ({ overview: paneOverview, files: paneFiles, script: paneScript, watch: paneWatch, share: paneShare, settings: paneSettings, activity: paneActivity }[S.tab])(pane);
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
  function queue(list) {
    list = list.filter((x) => x.file && x.file.size >= 0 && !/^(\.ds_store|thumbs\.db|desktop\.ini)$/i.test(x.file.name));
    if (!list.length) return;
    if (S.uploads === 'none') return toast('File storage is not connected. Add the Cloudinary keys in Vercel first.', true);
    const pid = S.p.id; const base = S.folder;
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
