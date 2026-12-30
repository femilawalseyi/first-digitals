// First Digitals — Admin Studio (Behance Portfolio Manager + Intro Video + Settings)
(async function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const TEXT_FIELDS = [
    'agencyName', 'tagline', 'email', 'phone', 'whatsapp', 'address',
    'heroVideoUrl', 'introVideoUrl'
  ];

  let projects = [];
  let editingId = null;     // null = creating new, string = updating existing
  let editingBlocks = [];   // Behance ordered blocks inside composer
  let coachVideos = [];
  let editingCoachVidId = null;
  let programs = [];
  let editingProgId = null;
  let clients = [];
  let inquiries = [];
  let toastTimer = null;

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function isVideoUrl(raw) {
    if (!raw) return false;
    const u = raw.trim();
    return /\.(mp4|webm|ogg|mov|m4v|mkv)(\?.*)?$/i.test(u) || /\/video\/upload\//i.test(u);
  }

  function normalizeVideoUrl(raw) {
    if (!raw) return '';
    const u = raw.trim();
    if (/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(u)) {
      return u.replace(/\.(mov|mkv|avi|wmv|flv)(\?.*)?$/i, '.mp4$2');
    }
    return u;
  }

  function deriveVideoPoster(raw) {
    if (!raw) return '';
    const u = raw.trim();
    const m = u.match(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(?:so_[^/]+\/)?(v\d+\/.+?)\.[a-z0-9]+(\?.*)?$/i);
    if (m) return `${m[1]}so_0/${m[2]}.jpg`;
    return '';
  }

  function getEmbedUrl(raw) {
    if (!raw) return null;
    const u = raw.trim();
    let m = u.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (m) return `https://www.youtube.com/embed/${m[1]}?rel=0`;
    m = u.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}`;
    m = u.match(/drive\.google\.com\/file\/d\/([^/?#]+)/) || u.match(/drive\.google\.com\/open\?id=([^&#]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    return null;
  }

  async function api(path, opts = {}) {
    const headers = opts.body instanceof FormData
      ? (opts.headers || {})
      : { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const res = await fetch(path, { credentials: 'same-origin', ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  function probeFileAspect(file) {
    return new Promise((resolve) => {
      if (!file || typeof URL === 'undefined' || !URL.createObjectURL) return resolve(null);
      const blobUrl = URL.createObjectURL(file);
      const done = (ratio) => {
        try { URL.revokeObjectURL(blobUrl); } catch (_) {}
        resolve(ratio && Number.isFinite(ratio) && ratio > 0 ? Number(ratio.toFixed(4)) : null);
      };
      const timer = setTimeout(() => done(null), 4000);
      if (file.type && file.type.startsWith('video/')) {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.muted = true;
        v.onloadedmetadata = () => { clearTimeout(timer); done(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null); };
        v.onerror = () => { clearTimeout(timer); done(null); };
        v.src = blobUrl;
      } else {
        const img = new Image();
        img.onload = () => { clearTimeout(timer); done(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null); };
        img.onerror = () => { clearTimeout(timer); done(null); };
        img.src = blobUrl;
      }
    });
  }

  async function uploadMediaFile(file, onProgress) {
    const localAspectPromise = probeFileAspect(file);
    let cfg;
    try {
      cfg = await api('/api/upload-sign', { method: 'POST', body: '{}' });
    } catch (err) {
      // Fallback if server is running an older build without /api/upload-sign
      if (/404|Cannot POST/i.test(err.message || '')) {
        throw new Error('Your Vercel site is still running the older server.js — upload the updated server.js & public/ folder from first-digitals-deploy.zip so large videos go straight to Cloudinary!');
      }
      throw err;
    }

    // Large files: offer in-browser compression below the storage limit (keeps quality high)
    const limits = {
      maxVideoMB: Number(cfg.maxVideoMB) || (cfg.mode === 'cloudinary' ? 100 : 200),
      maxImageMB: Number(cfg.maxImageMB) || (cfg.mode === 'cloudinary' ? 10 : 200)
    };
    if (window.FDMedia) {
      file = await window.FDMedia.prepareForUpload(file, limits);
    } else {
      const maxMB = file.type.startsWith('video/') ? limits.maxVideoMB : limits.maxImageMB;
      if (file.size > maxMB * 1024 * 1024) {
        throw new Error(`File is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max is ${maxMB} MB). Compress it or paste a YouTube / Vimeo / Google Drive link!`);
      }
    }

    if (cfg.mode === 'cloudinary' && window.FDMedia && file.size > 20 * 1024 * 1024) {
      const data = await window.FDMedia.cloudinaryUpload(file, cfg, onProgress);
      if (!data || !data.secure_url) throw new Error('Cloudinary did not return a file URL. Please try again.');
      const cldAspect = (data.width > 0 && data.height > 0) ? Number((data.width / data.height).toFixed(4)) : null;
      return { url: normalizeVideoUrl(data.secure_url), name: file.name, aspect: cldAspect || await localAspectPromise };
    }

    if (cfg.mode === 'cloudinary') {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('api_key', cfg.apiKey);
      fd.append('timestamp', String(cfg.timestamp));
      fd.append('folder', cfg.folder);
      fd.append('signature', cfg.signature);

      const uploaded = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/auto/upload`);
        if (xhr.upload && typeof onProgress === 'function') {
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) onProgress(Math.round((ev.loaded / ev.total) * 100));
          };
        }
        xhr.onload = () => {
          let data = {};
          try { data = JSON.parse(xhr.responseText || '{}'); } catch (_) {}
          if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
            const cldAspect = (data.width > 0 && data.height > 0)
              ? Number((data.width / data.height).toFixed(4))
              : null;
            resolve({ url: normalizeVideoUrl(data.secure_url), name: file.name, aspect: cldAspect });
          } else {
            const msg = (data.error && data.error.message) || `Cloudinary error (${xhr.status})`;
            reject(new Error(`${msg} — check CLOUDINARY_CLOUD_NAME ("${cfg.cloudName}"), API_KEY, and API_SECRET in Vercel.`));
          }
        };
        xhr.onerror = () => {
          reject(new Error(`Network error reaching Cloudinary (Cloud Name: "${cfg.cloudName}"). Check your internet connection and verify CLOUDINARY_CLOUD_NAME in Vercel has no typos.`));
        };
        xhr.send(fd);
      });
      if (!uploaded.aspect) uploaded.aspect = await localAspectPromise;
      return uploaded;
    }

    const fd = new FormData();
    fd.append('file', file);
    const localRes = await api('/api/upload', { method: 'POST', body: fd });
    const aspect = await localAspectPromise;
    return { ...localRes, aspect };
  }

  function toast(text, isErr = false) {
    const t = $('#toast');
    if (t) {
      t.textContent = text;
      t.classList.toggle('is-err', isErr);
      t.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { t.hidden = true; }, 3400);
    }
    const msg = $('#msg');
    if (msg) {
      msg.textContent = text;
      msg.classList.toggle('is-err', isErr);
    }
  }

  // ============================================================
  // TABS
  // ============================================================
  $$('.dtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      $$('.dtab').forEach((b) => b.classList.toggle('is-active', b === btn));
      $('#tab_portfolio').hidden = target !== 'portfolio';
      if ($('#tab_coaches')) $('#tab_coaches').hidden = target !== 'coaches';
      $('#tab_programs').hidden = target !== 'programs';
      $('#tab_clients').hidden = target !== 'clients';
      $('#tab_inquiries').hidden = target !== 'inquiries';
      $('#tab_settings').hidden = target !== 'settings';
    });
  });

  // ============================================================
  // BEHANCE PORTFOLIO — PROJECT LIST & REORDERING
  // ============================================================
  function resolveProjectCover(p) {
    if (p.coverUrl && p.coverUrl.trim()) {
      const u = p.coverUrl.trim();
      return { url: u, type: p.coverType || (isVideoUrl(u) ? 'video' : 'image') };
    }
    const blocks = Array.isArray(p.blocks) ? p.blocks : [];
    for (const b of blocks) {
      if ((b.type === 'image' || b.type === 'video') && b.url) {
        return { url: b.url, type: b.type };
      }
      if (b.type === 'grid' && Array.isArray(b.items) && b.items.length && b.items[0].url) {
        return { url: b.items[0].url, type: b.items[0].type || (isVideoUrl(b.items[0].url) ? 'video' : 'image') };
      }
    }
    return null;
  }

  async function persistProjectOrder(successMsg = 'Portfolio order updated!') {
    try {
      projects = await api('/api/projects/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: projects.map((p) => p.id) })
      });
      renderProjectList();
      toast(successMsg);
    } catch (e) {
      toast(e.message || 'Could not reorder projects.', true);
    }
  }

  $('#btnReshuffleProjects')?.addEventListener('click', async () => {
    if (projects.length < 2) {
      toast('Add at least 2 projects to reshuffle their arrangement.');
      return;
    }
    const btn = $('#btnReshuffleProjects');
    const prevIds = projects.map((p) => p.id).join(',');

    // Fisher-Yates shuffle guaranteed to produce a fresh arrangement
    const next = [...projects];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    if (next.map((p) => p.id).join(',') === prevIds) {
      next.push(next.shift());
    }
    projects = next;

    if (btn) {
      btn.disabled = true;
      btn.classList.remove('is-spinning');
      void btn.offsetWidth;
      btn.classList.add('is-spinning');
    }
    try {
      await persistProjectOrder('Portfolio arrangement reshuffled & live on website!');
    } finally {
      if (btn) {
        btn.disabled = false;
        setTimeout(() => btn.classList.remove('is-spinning'), 460);
      }
    }
  });

  function renderProjectList() {
    const list = $('#projList');
    if (!list) return;
    list.innerHTML = '';

    if (!projects.length) {
      const empty = document.createElement('div');
      empty.className = 'plist__empty';
      empty.innerHTML = `
        <strong>No portfolio projects yet</strong>
        Click <em>+ New Project</em> above to build your first Behance-style showcase with images &amp; videos.
      `;
      list.appendChild(empty);
      return;
    }

    let dragFromIdx = null;

    projects.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'prow';
      row.draggable = true;

      row.addEventListener('dragstart', (e) => {
        dragFromIdx = idx;
        row.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
      row.addEventListener('drop', async (e) => {
        e.preventDefault();
        if (dragFromIdx === null || dragFromIdx === idx) return;
        const [moved] = projects.splice(dragFromIdx, 1);
        projects.splice(idx, 0, moved);
        dragFromIdx = null;
        await persistProjectOrder();
      });

      const drag = document.createElement('span');
      drag.className = 'prow__drag';
      drag.title = 'Drag to reorder';
      drag.textContent = '⠿';

      const thumb = document.createElement('div');
      thumb.className = 'prow__thumb';
      const cover = resolveProjectCover(p);
      if (cover && cover.type === 'video') {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'metadata';
        const poster = deriveVideoPoster(cover.url);
        if (poster) v.poster = poster;
        v.src = normalizeVideoUrl(cover.url);
        thumb.appendChild(v);
      } else if (cover && cover.url) {
        const img = document.createElement('img');
        img.src = cover.url;
        img.alt = '';
        thumb.appendChild(img);
      } else {
        thumb.textContent = 'No media';
      }

      const info = document.createElement('div');
      info.className = 'prow__info';
      const title = document.createElement('p');
      title.className = 'prow__title';
      title.textContent = p.title || 'Untitled Project';
      const meta = document.createElement('div');
      meta.className = 'prow__meta';
      const bCount = Array.isArray(p.blocks) ? p.blocks.length : 0;
      meta.textContent = [p.category || 'Uncategorized', p.client, `${bCount} block${bCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
      info.appendChild(title);
      info.appendChild(meta);
      info.addEventListener('click', () => openComposer(p));

      const ctrls = document.createElement('div');
      ctrls.className = 'prow__controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = 'Move up';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', async () => {
        if (idx === 0) return;
        [projects[idx - 1], projects[idx]] = [projects[idx], projects[idx - 1]];
        await persistProjectOrder();
      });

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'icon-btn';
      dnBtn.title = 'Move down';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === projects.length - 1;
      dnBtn.addEventListener('click', async () => {
        if (idx >= projects.length - 1) return;
        [projects[idx + 1], projects[idx]] = [projects[idx], projects[idx + 1]];
        await persistProjectOrder();
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openComposer(p));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete project "${p.title || 'Untitled'}"?`)) return;
        try {
          await api(`/api/projects/${p.id}`, { method: 'DELETE' });
          projects = projects.filter((x) => x.id !== p.id);
          renderProjectList();
          toast('Project deleted.');
        } catch (err) {
          toast(err.message || 'Delete failed.', true);
        }
      });

      ctrls.append(upBtn, dnBtn, editBtn, delBtn);
      row.append(drag, thumb, info, ctrls);
      list.appendChild(row);
    });
  }

  // ============================================================
  // BEHANCE COMPOSER — ADD / REMOVE / REORDER BLOCKS
  // ============================================================
  function renderCoverPreview() {
    const box = $('#pCoverThumb');
    if (!box) return;
    box.innerHTML = '';
    const manual = ($('#p_coverUrl')?.value || '').trim();
    const firstMedia = editingBlocks.find((b) => (b.type === 'image' || b.type === 'video') && b.url);
    const url = manual || firstMedia?.url || '';
    const type = manual ? (isVideoUrl(manual) ? 'video' : 'image') : (firstMedia?.type || 'image');

    if (!url) {
      box.textContent = 'Auto-uses 1st visual';
      return;
    }
    if (type === 'video') {
      const v = document.createElement('video');
      v.src = url;
      v.muted = true;
      v.playsInline = true;
      v.preload = 'metadata';
      box.appendChild(v);
    } else {
      const img = document.createElement('img');
      img.src = url;
      img.alt = 'Cover preview';
      box.appendChild(img);
    }
  }

  function renderBlockCanvas() {
    const canvas = $('#blockCanvas');
    if (!canvas) return;
    canvas.innerHTML = '';

    if (!editingBlocks.length) {
      const empty = document.createElement('div');
      empty.className = 'bcanvas__empty';
      empty.innerHTML = `Your project canvas is empty.<br/>Click <strong>+ Upload Pictures / Videos</strong> above to stack visuals just like Behance.`;
      canvas.appendChild(empty);
      renderCoverPreview();
      return;
    }

    let bDragIdx = null;

    editingBlocks.forEach((b, idx) => {
      const item = document.createElement('div');
      item.className = 'bitem';
      item.draggable = true;

      item.addEventListener('dragstart', (e) => {
        bDragIdx = idx;
        item.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      item.addEventListener('dragend', () => item.classList.remove('is-dragging'));
      item.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        if (bDragIdx === null || bDragIdx === idx) return;
        const [moved] = editingBlocks.splice(bDragIdx, 1);
        editingBlocks.splice(idx, 0, moved);
        bDragIdx = null;
        renderBlockCanvas();
      });

      const head = document.createElement('div');
      head.className = 'bitem__head';

      const left = document.createElement('div');
      left.className = 'bitem__left';
      const drag = document.createElement('span');
      drag.className = 'bitem__drag';
      drag.textContent = '⠿';
      const label = document.createElement('span');
      label.textContent = `#${idx + 1} · ${b.type.toUpperCase()}`;
      left.append(drag, label);

      const actions = document.createElement('div');
      actions.className = 'bitem__actions';

      if (b.type === 'image' || b.type === 'video') {
        const setCov = document.createElement('button');
        setCov.type = 'button';
        setCov.className = 'btn btn--ghost btn--sm';
        const isCov = ($('#p_coverUrl')?.value || '').trim() === b.url;
        setCov.textContent = isCov ? '★ Cover' : 'Set as Cover';
        setCov.addEventListener('click', () => {
          $('#p_coverUrl').value = b.url;
          renderBlockCanvas();
          toast('Set as project cover!');
        });
        actions.appendChild(setCov);
      }

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        if (idx === 0) return;
        [editingBlocks[idx - 1], editingBlocks[idx]] = [editingBlocks[idx], editingBlocks[idx - 1]];
        renderBlockCanvas();
      });

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'icon-btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === editingBlocks.length - 1;
      dnBtn.addEventListener('click', () => {
        if (idx >= editingBlocks.length - 1) return;
        [editingBlocks[idx + 1], editingBlocks[idx]] = [editingBlocks[idx], editingBlocks[idx + 1]];
        renderBlockCanvas();
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn btn--danger btn--sm';
      rmBtn.textContent = '✕ Remove';
      rmBtn.addEventListener('click', () => {
        editingBlocks.splice(idx, 1);
        renderBlockCanvas();
      });

      actions.append(upBtn, dnBtn, rmBtn);
      head.append(left, actions);
      item.appendChild(head);

      if (b.type === 'text') {
        const tWrap = document.createElement('div');
        tWrap.className = 'bitem__text';
        const ta = document.createElement('textarea');
        ta.rows = 3;
        ta.placeholder = 'Write story copy, challenge, or results between visuals…';
        ta.value = b.caption || '';
        ta.addEventListener('input', () => { b.caption = ta.value; });
        tWrap.appendChild(ta);
        item.appendChild(tWrap);
      } else {
        const media = document.createElement('div');
        media.className = 'bitem__media';
        const embed = getEmbedUrl(b.url);
        if (b.type === 'embed' || embed) {
          const f = document.createElement('iframe');
          f.src = embed || b.url;
          f.allowFullscreen = true;
          media.appendChild(f);
        } else if (b.type === 'video' || isVideoUrl(b.url)) {
          const v = document.createElement('video');
          v.src = b.url;
          v.controls = true;
          v.playsInline = true;
          v.preload = 'metadata';
          media.appendChild(v);
        } else {
          const img = document.createElement('img');
          img.src = b.url;
          img.alt = '';
          media.appendChild(img);
        }
        item.appendChild(media);

        const foot = document.createElement('div');
        foot.className = 'bitem__foot';
        const cap = document.createElement('input');
        cap.placeholder = 'Optional caption below this visual…';
        cap.value = b.caption || '';
        cap.addEventListener('input', () => { b.caption = cap.value; });

        const bleedLbl = document.createElement('label');
        bleedLbl.className = 'bitem__bleed';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = b.fullBleed !== false;
        chk.addEventListener('change', () => { b.fullBleed = chk.checked; });
        const span = document.createElement('span');
        span.textContent = 'Seamless full-bleed';
        bleedLbl.append(chk, span);

        foot.append(cap, bleedLbl);
        item.appendChild(foot);
      }

      canvas.appendChild(item);
    });

    renderCoverPreview();
  }

  function closeComposer() {
    const comp = $('#projComposer');
    if (comp) {
      comp.innerHTML = '';
      comp.hidden = true;
    }
    $('#projListView').hidden = false;
    $('.dash__main')?.classList.remove('is-wide');
  }

  function openComposer(proj = null) {
    editingId = proj ? proj.id : null;
    const comp = $('#projComposer');
    if (!comp || !window.BehanceStudio) return;

    $('#projListView').hidden = true;
    comp.hidden = false;
    $('.dash__main')?.classList.add('is-wide');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    window.BehanceStudio.mountEditor(comp, proj, {
      backLabel: '← Back to Projects',
      onCancel: closeComposer,
      onSaved: (saved, wasNew) => {
        const i = projects.findIndex((x) => x.id === saved.id);
        if (i >= 0) projects[i] = saved;
        else projects.push(saved);
        renderProjectList();
        toast(wasNew ? 'Project published to portfolio!' : 'Project updated & live on website!');
      },
      onDeleted: (deletedId) => {
        projects = projects.filter((x) => x.id !== deletedId);
        renderProjectList();
        closeComposer();
        toast('Project deleted.');
      }
    });
  }

  $('#btnNewProject')?.addEventListener('click', () => openComposer(null));

  // ============================================================
  // COACHES PROGRAM RECORDED VIDEOS & CUSTOM THUMBNAIL CHOOSER
  // ============================================================
  function deriveAutoThumb(raw) {
    if (!raw) return '';
    const u = raw.trim();
    const yt = u.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (yt) return `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
    return deriveVideoPoster(u);
  }

  let activeCvVideoEl = null;

  function renderCvVideoStudio() {
    const vidStage = $('#cvVideoPreviewStage');
    const grabBtn = $('#btnGrabCvFrame');
    if (!vidStage) return;

    const rawUrl = ($('#cv_videoUrl')?.value || '').trim();
    vidStage.innerHTML = '';
    activeCvVideoEl = null;
    if (grabBtn) grabBtn.hidden = true;

    if (!rawUrl) {
      vidStage.innerHTML = `<span class="thumb-studio__empty">Upload or paste a video above to preview &amp; scrub frames</span>`;
      return;
    }

    const embed = getEmbedUrl(rawUrl);
    if (embed) {
      const f = document.createElement('iframe');
      f.src = embed;
      f.title = 'Video preview';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      vidStage.appendChild(f);
      return;
    }

    const v = document.createElement('video');
    v.controls = true;
    v.playsInline = true;
    v.preload = 'metadata';
    v.crossOrigin = 'anonymous';
    v.src = normalizeVideoUrl(rawUrl);
    activeCvVideoEl = v;
    if (grabBtn) grabBtn.hidden = false;
    vidStage.appendChild(v);
  }

  function renderCvThumbStudio() {
    const thumbStage = $('#cvThumbPreviewStage');
    if (!thumbStage) return;

    const customThumb = ($('#cv_thumbnailUrl')?.value || '').trim();
    const fallbackThumb = deriveAutoThumb($('#cv_videoUrl')?.value || '');
    const effective = customThumb || fallbackThumb;

    thumbStage.innerHTML = '';
    if (!effective) {
      thumbStage.innerHTML = `<span class="thumb-studio__empty">Upload a custom thumbnail image or scrub the video &amp; click "Use current frame"</span>`;
      return;
    }

    const img = document.createElement('img');
    img.src = effective;
    img.alt = 'Selected video thumbnail preview';
    thumbStage.appendChild(img);
  }

  function resetCoachVideoForm() {
    editingCoachVidId = null;
    if ($('#cvFormHeading')) $('#cvFormHeading').textContent = 'Add Recorded Video';
    if ($('#btnSaveCoachVideo')) $('#btnSaveCoachVideo').textContent = '+ Publish Recorded Video';
    if ($('#btnCancelCoachVideo')) $('#btnCancelCoachVideo').hidden = true;
    if ($('#cv_title')) $('#cv_title').value = '';
    if ($('#cv_caption')) $('#cv_caption').value = '';
    if ($('#cv_videoUrl')) $('#cv_videoUrl').value = '';
    if ($('#cv_thumbnailUrl')) $('#cv_thumbnailUrl').value = '';
    renderCvVideoStudio();
    renderCvThumbStudio();
  }

  function startEditCoachVideo(item) {
    editingCoachVidId = item.id;
    if ($('#cvFormHeading')) $('#cvFormHeading').textContent = `Edit Video — ${item.title || 'Untitled'}`;
    if ($('#btnSaveCoachVideo')) $('#btnSaveCoachVideo').textContent = 'Save Video & Thumbnail Changes';
    if ($('#btnCancelCoachVideo')) $('#btnCancelCoachVideo').hidden = false;
    if ($('#cv_title')) $('#cv_title').value = item.title || '';
    if ($('#cv_caption')) $('#cv_caption').value = item.caption || '';
    if ($('#cv_videoUrl')) $('#cv_videoUrl').value = item.videoUrl || '';
    if ($('#cv_thumbnailUrl')) $('#cv_thumbnailUrl').value = item.thumbnailUrl || '';
    renderCvVideoStudio();
    renderCvThumbStudio();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function swapCoachVideoOrder(idxA, idxB) {
    const a = coachVideos[idxA], b = coachVideos[idxB];
    if (!a || !b) return;
    try {
      await Promise.all([
        api(`/api/coach-videos/${a.id}`, { method: 'PUT', body: JSON.stringify({ order: idxB }) }),
        api(`/api/coach-videos/${b.id}`, { method: 'PUT', body: JSON.stringify({ order: idxA }) })
      ]);
      coachVideos = await api('/api/coach-videos');
      renderCoachVideoList();
      toast('Video order updated!');
    } catch (e) {
      toast(e.message || 'Could not reorder videos.', true);
    }
  }

  function renderCoachVideoList() {
    const list = $('#coachVideoList');
    if (!list) return;
    list.innerHTML = '';

    if (!coachVideos.length) {
      const empty = document.createElement('div');
      empty.className = 'plist__empty';
      empty.innerHTML = `<strong>No recorded Coaches videos yet</strong>Upload or paste a video above and pick your custom thumbnail to publish it directly inside the For Coaches section.`;
      list.appendChild(empty);
      return;
    }

    coachVideos.forEach((vItem, idx) => {
      const row = document.createElement('div');
      row.className = 'prow';

      const thumb = document.createElement('div');
      thumb.className = 'prow__thumb';
      const thumbUrl = (vItem.thumbnailUrl || '').trim() || deriveAutoThumb(vItem.videoUrl || '');
      if (thumbUrl) {
        const img = document.createElement('img');
        img.src = thumbUrl;
        img.alt = '';
        thumb.appendChild(img);
      } else {
        thumb.textContent = 'Video';
      }
      row.appendChild(thumb);

      const info = document.createElement('div');
      info.className = 'prow__info';
      const title = document.createElement('p');
      title.className = 'prow__title';
      title.textContent = vItem.title || 'Untitled Video';
      const meta = document.createElement('div');
      meta.className = 'prow__meta';
      meta.textContent = [
        vItem.thumbnailUrl ? 'Custom thumbnail' : 'Auto thumbnail',
        vItem.caption || vItem.videoUrl
      ].filter(Boolean).join(' · ');
      info.append(title, meta);
      info.addEventListener('click', () => startEditCoachVideo(vItem));

      const ctrls = document.createElement('div');
      ctrls.className = 'prow__controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => swapCoachVideoOrder(idx, idx - 1));

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'icon-btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === coachVideos.length - 1;
      dnBtn.addEventListener('click', () => swapCoachVideoOrder(idx, idx + 1));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => startEditCoachVideo(vItem));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete recorded video "${vItem.title || 'Untitled'}"?`)) return;
        try {
          await api(`/api/coach-videos/${vItem.id}`, { method: 'DELETE' });
          coachVideos = coachVideos.filter((x) => x.id !== vItem.id);
          if (editingCoachVidId === vItem.id) resetCoachVideoForm();
          renderCoachVideoList();
          toast('Video deleted.');
        } catch (err) {
          toast(err.message || 'Delete failed.', true);
        }
      });

      ctrls.append(upBtn, dnBtn, editBtn, delBtn);
      row.append(info, ctrls);
      list.appendChild(row);
    });
  }

  $('#cv_videoUrl')?.addEventListener('input', () => {
    renderCvVideoStudio();
    renderCvThumbStudio();
  });
  $('#cv_thumbnailUrl')?.addEventListener('input', renderCvThumbStudio);

  $('#btnClearCvVideo')?.addEventListener('click', () => {
    if ($('#cv_videoUrl')) $('#cv_videoUrl').value = '';
    renderCvVideoStudio();
    renderCvThumbStudio();
  });
  $('#btnClearCvThumb')?.addEventListener('click', () => {
    if ($('#cv_thumbnailUrl')) $('#cv_thumbnailUrl').value = '';
    renderCvThumbStudio();
  });

  $('#up_cv_video')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lbl = $('#lbl_up_cv_video');
    const orig = lbl ? lbl.textContent : 'Upload video';
    if (lbl) lbl.textContent = 'Uploading…';
    try {
      const out = await uploadMediaFile(f, (pct) => {
        if (lbl) lbl.textContent = `Uploading ${pct}%…`;
      });
      if ($('#cv_videoUrl')) $('#cv_videoUrl').value = out.url;
      renderCvVideoStudio();
      renderCvThumbStudio();
      toast('Recorded video uploaded! Now upload a thumbnail or scrub & grab a frame.');
    } catch (err) {
      toast(err.message || 'Video upload failed.', true);
    } finally {
      if (lbl) lbl.textContent = orig;
      e.target.value = '';
    }
  });

  $('#up_cv_thumb')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lbl = $('#lbl_up_cv_thumb');
    const orig = lbl ? lbl.textContent : 'Upload thumbnail';
    if (lbl) lbl.textContent = 'Uploading…';
    try {
      const out = await uploadMediaFile(f, (pct) => {
        if (lbl) lbl.textContent = `Uploading ${pct}%…`;
      });
      if ($('#cv_thumbnailUrl')) $('#cv_thumbnailUrl').value = out.url;
      renderCvThumbStudio();
      toast('Custom thumbnail uploaded!');
    } catch (err) {
      toast(err.message || 'Thumbnail upload failed.', true);
    } finally {
      if (lbl) lbl.textContent = orig;
      e.target.value = '';
    }
  });

  // One-click frame capture from the recorded video preview
  $('#btnGrabCvFrame')?.addEventListener('click', async () => {
    const v = activeCvVideoEl;
    if (!v || !v.videoWidth || !v.videoHeight) {
      toast('Wait a moment for the video preview to load, scrub to a frame, then click again.', true);
      return;
    }
    const btn = $('#btnGrabCvFrame');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Capturing frame…';
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve, reject) => {
        try {
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode frame.'))), 'image/jpeg', 0.92);
        } catch (secErr) {
          reject(new Error('This external video host blocks frame capture — upload a custom thumbnail image instead!'));
        }
      });

      const frameFile = new File([blob], `video-thumb-${Date.now()}.jpg`, { type: 'image/jpeg' });
      const out = await uploadMediaFile(frameFile, (pct) => {
        btn.textContent = `Saving thumbnail (${pct}%)…`;
      });
      if ($('#cv_thumbnailUrl')) $('#cv_thumbnailUrl').value = out.url;
      renderCvThumbStudio();
      toast('Frame captured & set as your video thumbnail!');
    } catch (err) {
      toast(err.message || 'Could not capture frame — try uploading an image file instead.', true);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  $('#btnSaveCoachVideo')?.addEventListener('click', async () => {
    const title = ($('#cv_title')?.value || '').trim();
    const videoUrl = ($('#cv_videoUrl')?.value || '').trim();
    const thumbnailUrl = ($('#cv_thumbnailUrl')?.value || '').trim();
    const caption = ($('#cv_caption')?.value || '').trim();

    if (!title) {
      toast('Please enter a video title.', true);
      $('#cv_title')?.focus();
      return;
    }
    if (!videoUrl) {
      toast('Please upload a recorded video or paste a video link.', true);
      $('#cv_videoUrl')?.focus();
      return;
    }

    const payload = { title, videoUrl, thumbnailUrl, caption };
    const btn = $('#btnSaveCoachVideo');
    if (btn) btn.disabled = true;
    try {
      if (editingCoachVidId) {
        await api(`/api/coach-videos/${editingCoachVidId}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Video & custom thumbnail updated!');
      } else {
        await api('/api/coach-videos', { method: 'POST', body: JSON.stringify(payload) });
        toast('Recorded video published to For Coaches section!');
      }
      coachVideos = await api('/api/coach-videos');
      resetCoachVideoForm();
      renderCoachVideoList();
    } catch (e) {
      toast(e.message || 'Could not save video.', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#btnCancelCoachVideo')?.addEventListener('click', resetCoachVideoForm);

  // ============================================================
  // PROGRAMS LINKS EDITOR
  // ============================================================
  function resetProgramForm() {
    editingProgId = null;
    $('#progFormHeading').textContent = 'Add Program Link';
    $('#btnSaveProgram').textContent = '+ Add Program Link';
    $('#btnCancelProgram').hidden = true;
    $('#pr_title').value = '';
    $('#pr_url').value = '';
    $('#pr_badge').value = '';
    $('#pr_ctaLabel').value = '';
    $('#pr_description').value = '';
    $('#pr_imageUrl').value = '';
    if ($('#pr_thumbnailUrl')) $('#pr_thumbnailUrl').value = '';
  }

  function startEditProgram(p) {
    editingProgId = p.id;
    $('#progFormHeading').textContent = `Edit Program — ${p.title || 'Untitled'}`;
    $('#btnSaveProgram').textContent = 'Save Program Changes';
    $('#btnCancelProgram').hidden = false;
    $('#pr_title').value = p.title || '';
    $('#pr_url').value = p.url || '';
    $('#pr_badge').value = p.badge || '';
    $('#pr_ctaLabel').value = p.ctaLabel || '';
    $('#pr_description').value = p.description || '';
    $('#pr_imageUrl').value = p.imageUrl || '';
    if ($('#pr_thumbnailUrl')) $('#pr_thumbnailUrl').value = p.thumbnailUrl || '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function swapProgramOrder(idxA, idxB) {
    const a = programs[idxA], b = programs[idxB];
    if (!a || !b) return;
    try {
      await Promise.all([
        api(`/api/programs/${a.id}`, { method: 'PUT', body: JSON.stringify({ order: idxB }) }),
        api(`/api/programs/${b.id}`, { method: 'PUT', body: JSON.stringify({ order: idxA }) })
      ]);
      programs = await api('/api/programs');
      renderProgramList();
      toast('Program order updated!');
    } catch (e) {
      toast(e.message || 'Could not reorder programs.', true);
    }
  }

  function renderProgramList() {
    const list = $('#progList');
    if (!list) return;
    list.innerHTML = '';

    if (!programs.length) {
      const empty = document.createElement('div');
      empty.className = 'plist__empty';
      empty.innerHTML = `<strong>No program links yet</strong>Fill out the form above to publish your first program, cohort, or resource link.`;
      list.appendChild(empty);
      return;
    }

    programs.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'prow';

      if ((p.thumbnailUrl && p.thumbnailUrl.trim()) || (p.imageUrl && p.imageUrl.trim())) {
        const thumb = document.createElement('div');
        thumb.className = 'prow__thumb';
        const previewSrc = (p.thumbnailUrl || '').trim() || deriveAutoThumb(p.imageUrl || '') || (isVideoUrl(p.imageUrl || '') ? '' : (p.imageUrl || '').trim());
        if (previewSrc) {
          const img = document.createElement('img');
          img.src = previewSrc;
          img.alt = '';
          thumb.appendChild(img);
        } else {
          thumb.textContent = 'Video';
        }
        row.appendChild(thumb);
      }

      const info = document.createElement('div');
      info.className = 'prow__info';
      const title = document.createElement('p');
      title.className = 'prow__title';
      title.textContent = p.title || 'Untitled Program';
      const meta = document.createElement('div');
      meta.className = 'prow__meta';
      meta.textContent = [p.badge, p.url].filter(Boolean).join(' · ');
      info.append(title, meta);
      info.addEventListener('click', () => startEditProgram(p));

      const ctrls = document.createElement('div');
      ctrls.className = 'prow__controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => swapProgramOrder(idx, idx - 1));

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'icon-btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === programs.length - 1;
      dnBtn.addEventListener('click', () => swapProgramOrder(idx, idx + 1));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => startEditProgram(p));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete program "${p.title || 'Untitled'}"?`)) return;
        try {
          await api(`/api/programs/${p.id}`, { method: 'DELETE' });
          programs = programs.filter((x) => x.id !== p.id);
          if (editingProgId === p.id) resetProgramForm();
          renderProgramList();
          toast('Program deleted.');
        } catch (err) {
          toast(err.message || 'Delete failed.', true);
        }
      });

      ctrls.append(upBtn, dnBtn, editBtn, delBtn);
      row.append(info, ctrls);
      list.appendChild(row);
    });
  }

  $('#btnSaveProgram')?.addEventListener('click', async () => {
    const title = $('#pr_title').value.trim();
    const url = $('#pr_url').value.trim();
    if (!title) { toast('Please enter a program title.', true); $('#pr_title').focus(); return; }
    if (!url) { toast('Please enter a destination link URL.', true); $('#pr_url').focus(); return; }

    const payload = {
      title,
      url,
      badge: $('#pr_badge').value.trim(),
      ctaLabel: $('#pr_ctaLabel').value.trim(),
      description: $('#pr_description').value.trim(),
      imageUrl: $('#pr_imageUrl').value.trim(),
      thumbnailUrl: ($('#pr_thumbnailUrl')?.value || '').trim()
    };

    $('#btnSaveProgram').disabled = true;
    try {
      if (editingProgId) {
        await api(`/api/programs/${editingProgId}`, { method: 'PUT', body: JSON.stringify(payload) });
        toast('Program updated!');
      } else {
        await api('/api/programs', { method: 'POST', body: JSON.stringify(payload) });
        toast('Program link published!');
      }
      programs = await api('/api/programs');
      resetProgramForm();
      renderProgramList();
    } catch (e) {
      toast(e.message || 'Could not save program.', true);
    } finally {
      $('#btnSaveProgram').disabled = false;
    }
  });

  $('#btnCancelProgram')?.addEventListener('click', resetProgramForm);

  $('#up_prog')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lbl = $('#lbl_up_prog');
    const orig = lbl.textContent;
    lbl.textContent = 'Uploading…';
    try {
      const out = await uploadMediaFile(f);
      $('#pr_imageUrl').value = out.url;
      toast('Banner image uploaded!');
    } catch (err) {
      toast(err.message || 'Upload failed.', true);
    } finally {
      lbl.textContent = orig;
      e.target.value = '';
    }
  });
  $('#btnClearProgImg')?.addEventListener('click', () => { $('#pr_imageUrl').value = ''; });

  $('#up_prog_thumb')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lbl = $('#lbl_up_prog_thumb');
    const orig = lbl ? lbl.textContent : 'Upload thumbnail';
    if (lbl) lbl.textContent = 'Uploading…';
    try {
      const out = await uploadMediaFile(f);
      if ($('#pr_thumbnailUrl')) $('#pr_thumbnailUrl').value = out.url;
      toast('Program thumbnail uploaded!');
    } catch (err) {
      toast(err.message || 'Thumbnail upload failed.', true);
    } finally {
      if (lbl) lbl.textContent = orig;
      e.target.value = '';
    }
  });
  $('#btnClearProgThumb')?.addEventListener('click', () => {
    if ($('#pr_thumbnailUrl')) $('#pr_thumbnailUrl').value = '';
  });

  // ============================================================
  // CLIENT LOGOS EDITOR
  // ============================================================
  async function swapClientOrder(idxA, idxB) {
    const a = clients[idxA], b = clients[idxB];
    if (!a || !b) return;
    try {
      await Promise.all([
        api(`/api/clients/${a.id}`, { method: 'PUT', body: JSON.stringify({ order: idxB }) }),
        api(`/api/clients/${b.id}`, { method: 'PUT', body: JSON.stringify({ order: idxA }) })
      ]);
      clients = await api('/api/clients');
      renderClientList();
      toast('Logo order updated!');
    } catch (e) {
      toast(e.message || 'Could not reorder logos.', true);
    }
  }

  function renderClientList() {
    const list = $('#clientList');
    if (!list) return;
    list.innerHTML = '';

    if (!clients.length) {
      const empty = document.createElement('div');
      empty.className = 'plist__empty';
      empty.innerHTML = `<strong>No client logos uploaded yet</strong>Upload PNG, SVG, or WebP logos above to populate the Trusted By strip.`;
      list.appendChild(empty);
      return;
    }

    clients.forEach((c, idx) => {
      const row = document.createElement('div');
      row.className = 'prow';

      const thumb = document.createElement('div');
      thumb.className = 'prow__thumb';
      thumb.style.padding = '8px';
      if (c.logoUrl && c.logoUrl.trim()) {
        const img = document.createElement('img');
        img.src = c.logoUrl.trim();
        img.alt = c.name || '';
        img.style.objectFit = 'contain';
        thumb.appendChild(img);
      } else {
        thumb.textContent = 'Text';
      }

      const info = document.createElement('div');
      info.className = 'prow__info';
      const title = document.createElement('p');
      title.className = 'prow__title';
      title.textContent = c.name || 'Client Logo';
      const meta = document.createElement('div');
      meta.className = 'prow__meta';
      meta.textContent = c.websiteUrl || 'No website link';
      info.append(title, meta);

      const ctrls = document.createElement('div');
      ctrls.className = 'prow__controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => swapClientOrder(idx, idx - 1));

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'icon-btn';
      dnBtn.textContent = '↓';
      dnBtn.disabled = idx === clients.length - 1;
      dnBtn.addEventListener('click', () => swapClientOrder(idx, idx + 1));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Remove logo "${c.name || 'Client'}"?`)) return;
        try {
          await api(`/api/clients/${c.id}`, { method: 'DELETE' });
          clients = clients.filter((x) => x.id !== c.id);
          renderClientList();
          toast('Logo removed.');
        } catch (err) {
          toast(err.message || 'Delete failed.', true);
        }
      });

      ctrls.append(upBtn, dnBtn, delBtn);
      row.append(thumb, info, ctrls);
      list.appendChild(row);
    });
  }

  $('#up_client')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const lbl = $('#lbl_up_client');
    const orig = lbl.textContent;
    lbl.textContent = 'Uploading…';
    try {
      const out = await uploadMediaFile(f);
      $('#cl_logoUrl').value = out.url;
      toast('Logo file uploaded! Click + Add Logo to publish.');
    } catch (err) {
      toast(err.message || 'Upload failed.', true);
    } finally {
      lbl.textContent = orig;
      e.target.value = '';
    }
  });

  $('#btnAddClient')?.addEventListener('click', async () => {
    const name = $('#cl_name').value.trim();
    const logoUrl = $('#cl_logoUrl').value.trim();
    const websiteUrl = $('#cl_websiteUrl').value.trim();
    if (!name && !logoUrl) {
      toast('Please enter a client name and upload/paste a logo.', true);
      return;
    }
    $('#btnAddClient').disabled = true;
    try {
      await api('/api/clients', {
        method: 'POST',
        body: JSON.stringify({ name: name || 'Partner', logoUrl, websiteUrl })
      });
      clients = await api('/api/clients');
      $('#cl_name').value = '';
      $('#cl_logoUrl').value = '';
      $('#cl_websiteUrl').value = '';
      renderClientList();
      toast('Client logo added!');
    } catch (e) {
      toast(e.message || 'Could not add logo.', true);
    } finally {
      $('#btnAddClient').disabled = false;
    }
  });

  // ============================================================
  // CLIENT INQUIRIES INBOX
  // ============================================================
  function renderInquiryList() {
    const list = $('#inquiryList');
    const tabBtn = $('#tabBtnInquiries');
    if (tabBtn) {
      tabBtn.textContent = inquiries.length ? `Inquiries (${inquiries.length})` : 'Inquiries';
    }
    if (!list) return;
    list.innerHTML = '';

    if (!inquiries.length) {
      const empty = document.createElement('div');
      empty.className = 'plist__empty';
      empty.innerHTML = `<strong>No inquiries yet</strong>When clients submit a project brief in the Contact section, it appears right here.`;
      list.appendChild(empty);
      return;
    }

    inquiries.forEach((inq) => {
      const row = document.createElement('div');
      row.className = 'prow';
      row.style.alignItems = 'flex-start';

      const info = document.createElement('div');
      info.className = 'prow__info';
      info.style.cursor = 'default';

      const title = document.createElement('p');
      title.className = 'prow__title';
      title.style.whiteSpace = 'normal';
      title.textContent = `${inq.name} · ${inq.service || 'General'}`;

      const meta = document.createElement('div');
      meta.className = 'prow__meta';
      const dt = inq.createdAt ? new Date(inq.createdAt).toLocaleString() : '';
      meta.textContent = [inq.email, dt].filter(Boolean).join(' · ');

      const msgP = document.createElement('p');
      msgP.style.margin = '10px 0 0';
      msgP.style.fontSize = '13.5px';
      msgP.style.lineHeight = '1.55';
      msgP.style.color = '#e6dcd9';
      msgP.style.whiteSpace = 'pre-line';
      msgP.textContent = inq.message || '';

      info.append(title, meta, msgP);

      const ctrls = document.createElement('div');
      ctrls.className = 'prow__controls';

      const replyBtn = document.createElement('a');
      replyBtn.className = 'btn btn--ghost btn--sm';
      replyBtn.href = `mailto:${encodeURIComponent(inq.email || '')}?subject=${encodeURIComponent('Re: ' + (inq.service || 'Your First Digitals Inquiry'))}`;
      replyBtn.textContent = 'Reply Email';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn--danger btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete inquiry from "${inq.name}"?`)) return;
        try {
          await api(`/api/inquiries/${inq.id}`, { method: 'DELETE' });
          inquiries = inquiries.filter((x) => x.id !== inq.id);
          renderInquiryList();
          toast('Inquiry deleted.');
        } catch (err) {
          toast(err.message || 'Delete failed.', true);
        }
      });

      // send the project request template (Client Projects) to this person
      const formBtn = document.createElement('button');
      formBtn.type = 'button';
      formBtn.className = 'btn btn--ghost btn--sm';
      formBtn.textContent = inq.requestInvitedAt ? 'Resend request form' : 'Send request form';
      formBtn.title = 'Email them a short form to list what they need and how much time they have';
      formBtn.addEventListener('click', async () => {
        if (!confirm(`Email ${inq.name} the project request form?`)) return;
        formBtn.disabled = true;
        try {
          await api('/api/portal-admin/request-invite', { method: 'POST', body: JSON.stringify({ inquiryId: inq.id }) });
          inq.requestInvitedAt = new Date().toISOString();
          formBtn.textContent = 'Resend request form';
          toast('Request form sent to ' + inq.email + '.');
        } catch (err) {
          toast(err.message || 'Could not send the form.', true);
        }
        formBtn.disabled = false;
      });

      ctrls.append(formBtn, replyBtn, delBtn);
      row.append(info, ctrls);
      list.appendChild(row);
    });
  }

  // ============================================================
  // INTRO VIDEO & SITE SETTINGS
  // ============================================================
  function renderIntroPreview() {
    const box = $('#preview_intro');
    if (!box) return;
    const url = ($('#f_introVideoUrl')?.value || '').trim();
    if (!url) {
      box.innerHTML = `<div class="vid-preview__empty">No introduction video currently active on the About section.</div>`;
      return;
    }
    const embed = getEmbedUrl(url);
    box.innerHTML = '';
    const playerWrap = document.createElement('div');
    playerWrap.className = 'vid-preview__player';
    if (embed) {
      const f = document.createElement('iframe');
      f.src = embed;
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      playerWrap.appendChild(f);
    } else {
      const v = document.createElement('video');
      v.src = url;
      v.controls = true;
      v.playsInline = true;
      v.preload = 'metadata';
      playerWrap.appendChild(v);
    }
    const meta = document.createElement('div');
    meta.className = 'vid-preview__meta';
    const badge = document.createElement('span');
    badge.className = 'vid-preview__badge';
    badge.textContent = '● Live on About section';
    const srcSpan = document.createElement('span');
    srcSpan.textContent = url;
    meta.append(badge, srcSpan);
    box.append(playerWrap, meta);
  }

  function collectSettings() {
    const payload = {};
    TEXT_FIELDS.forEach((k) => {
      const el = $(`#f_${k}`);
      if (el) payload[k] = el.value.trim();
    });
    const hideEl = $('#f_hideEmptyIntro');
    if (hideEl) payload.hideEmptyIntro = !!hideEl.checked;
    const hideCvEl = $('#f_hideEmptyCoachVideos');
    if (hideCvEl) payload.hideEmptyCoachVideos = !!hideCvEl.checked;
    const hideProgEl = $('#f_hideEmptyPrograms');
    if (hideProgEl) payload.hideEmptyPrograms = !!hideProgEl.checked;
    const hideCliEl = $('#f_hideEmptyClients');
    if (hideCliEl) payload.hideEmptyClients = !!hideCliEl.checked;
    return payload;
  }

  async function saveSettings(customNote) {
    const btn = $('#save');
    if (btn) btn.disabled = true;
    try {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify(collectSettings()) });
      renderIntroPreview();
      toast(customNote || 'Saved! Changes are live on the website.');
    } catch (e) {
      toast(e.message || 'Could not save changes.', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ============================================================
  // SESSION & BOOTSTRAP
  // ============================================================
  window.__fdRefreshProjects = async function () {
    projects = await api('/api/projects');
    renderProjectList();
  };

  async function loadDashboard() {
    $('#loginCard').hidden = true;
    document.body.classList.remove('admin-login');
    $('#dash').hidden = false;

    const [s, pList, cvList, prList, clList, inqList, alertCfg] = await Promise.all([
      api('/api/settings'),
      api('/api/projects'),
      api('/api/coach-videos').catch(() => []),
      api('/api/programs'),
      api('/api/clients'),
      api('/api/inquiries').catch(() => []),
      api('/api/alerts').catch(() => null)
    ]);
    TEXT_FIELDS.forEach((k) => {
      const el = $(`#f_${k}`);
      if (el) el.value = s[k] ?? '';
    });
    const hideEl = $('#f_hideEmptyIntro');
    if (hideEl) hideEl.checked = !!s.hideEmptyIntro;
    const hideCvEl = $('#f_hideEmptyCoachVideos');
    if (hideCvEl) hideCvEl.checked = !!s.hideEmptyCoachVideos;
    const hideProgEl = $('#f_hideEmptyPrograms');
    if (hideProgEl) hideProgEl.checked = !!s.hideEmptyPrograms;
    const hideCliEl = $('#f_hideEmptyClients');
    if (hideCliEl) hideCliEl.checked = !!s.hideEmptyClients;
    renderIntroPreview();

    if (alertCfg) populateAlertSettings(alertCfg);

    projects = Array.isArray(pList) ? pList : [];
    renderProjectList();

    coachVideos = Array.isArray(cvList) ? cvList : [];
    renderCoachVideoList();
    renderCvVideoStudio();
    renderCvThumbStudio();

    programs = Array.isArray(prList) ? prList : [];
    renderProgramList();

    clients = Array.isArray(clList) ? clList : [];
    renderClientList();

    inquiries = Array.isArray(inqList) ? inqList : [];
    renderInquiryList();

    if (window.FDApp) setTimeout(() => FDApp.offer(), 3000);
    try {
      const cs = await api('/api/cloud-status');
      if (cs.isVercel && !cs.hasGithubStore) {
        toast('Reminder: Add GITHUB_TOKEN in Vercel Environment Variables so changes save permanently.', true);
      }
    } catch (_) {}
  }

  // Task 60: signing in happens on the server's sign-in page. If this page shows while signed out (an old copy saved by
  // the app, or the session was ended from another device), drop the saved copy and load the address again.
  async function dropSavedCopy() {
    try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.filter((k) => k.indexOf('fd-admin-') === 0).map((k) => caches.delete(k))); } } catch (_) {}
  }
  async function showLogin() {
    $('#dash').hidden = true;
    $('#loginCard').hidden = false;
    document.body.classList.add('admin-login');
    let n = 0; try { const t = JSON.parse(sessionStorage.getItem('fdSignout') || '[]').filter((x) => Date.now() - x < 20000); n = t.length; t.push(Date.now()); sessionStorage.setItem('fdSignout', JSON.stringify(t)); } catch (_) {}
    await dropSavedCopy();
    if (n < 3) location.reload();
    else $('#loginCard').innerHTML = '<h1>First Digitals</h1><p class="muted">You are signed out. <a href="/admin">Sign in again</a></p>';
  }

  try {
    const me = await api('/api/me');
    if (me.admin) await loadDashboard();
    else await showLogin();
  } catch (e) {
    await showLogin();
  }

  $('#logout')?.addEventListener('click', async () => {
    if (!confirm('Log out of the admin on this device? You will need your password to come back in.')) return;
    // stop notifications on this device too: a signed-out phone should not show client messages
    try { const reg = await navigator.serviceWorker.getRegistration('/admin'); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (_) {}
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    await dropSavedCopy();
    location.replace('/admin');
  });

  function wireUpload(inputId, fieldKey, labelId, labelName) {
    const fileInput = $(`#${inputId}`);
    const lbl = $(`#${labelId}`);
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const origText = lbl ? lbl.textContent : 'Upload video';
      if (lbl) lbl.textContent = 'Uploading…';
      toast(`Uploading ${file.name}…`);
      try {
        const out = await uploadMediaFile(file, (pct) => {
          if (lbl) lbl.textContent = `Uploading ${pct}%…`;
        });
        const target = $(`#f_${fieldKey}`);
        if (target) target.value = out.url;
        await saveSettings(`${labelName} uploaded & live on the site!`);
      } catch (err) {
        toast(err.message || 'Upload failed.', true);
      } finally {
        if (lbl) lbl.textContent = origText;
        fileInput.value = '';
      }
    });
  }
  wireUpload('up_intro', 'introVideoUrl', 'lbl_up_intro', 'Introduction video');
  wireUpload('up_hero', 'heroVideoUrl', 'lbl_up_hero', 'Hero video');

  $$('[data-clear]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.getAttribute('data-clear');
      const input = $(`#f_${key}`);
      if (input) input.value = '';
      const label = key === 'introVideoUrl' ? 'Introduction video removed from About section.' : 'Hero video removed.';
      await saveSettings(label);
    });
  });

  // ---- Instant Phone & WhatsApp Alert Controls ----
  function populateAlertSettings(cfg) {
    if (!cfg) return;
    if ($('#al_ntfyEnabled')) $('#al_ntfyEnabled').checked = cfg.ntfyEnabled !== false;
    if ($('#al_ntfyTopic')) $('#al_ntfyTopic').value = cfg.ntfyTopic || '';
    if ($('#al_whatsappPhone')) $('#al_whatsappPhone').value = cfg.whatsappPhone || '+2347026719003';
    if ($('#al_callmebotApiKey')) $('#al_callmebotApiKey').value = cfg.callmebotApiKey || '';
  }

  function collectAlertSettings() {
    return {
      ntfyEnabled: $('#al_ntfyEnabled') ? !!$('#al_ntfyEnabled').checked : true,
      ntfyTopic: ($('#al_ntfyTopic')?.value || '').trim(),
      whatsappPhone: ($('#al_whatsappPhone')?.value || '+2347026719003').trim(),
      callmebotApiKey: ($('#al_callmebotApiKey')?.value || '').trim()
    };
  }

  function showAlertStatus(text, isErr = false) {
    const el = $('#alertStatusMsg');
    if (el) {
      el.textContent = text;
      el.classList.toggle('is-err', isErr);
    }
  }

  $('#btnCopyNtfy')?.addEventListener('click', async () => {
    const val = ($('#al_ntfyTopic')?.value || '').trim();
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      toast('Private phone alert topic copied!');
    } catch (_) {
      $('#al_ntfyTopic')?.select();
      toast('Topic highlighted — press Copy!');
    }
  });

  $('#btnSaveAlerts')?.addEventListener('click', async () => {
    const btn = $('#btnSaveAlerts');
    if (btn) btn.disabled = true;
    showAlertStatus('Saving…');
    try {
      const saved = await api('/api/alerts', {
        method: 'PUT',
        body: JSON.stringify(collectAlertSettings())
      });
      populateAlertSettings(saved);
      showAlertStatus('Saved! Instant inquiry alerts are active.');
      toast('Alert settings saved!');
    } catch (e) {
      showAlertStatus(e.message || 'Could not save alert settings.', true);
      toast(e.message || 'Could not save alert settings.', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#btnTestAlerts')?.addEventListener('click', async () => {
    const btn = $('#btnTestAlerts');
    if (btn) btn.disabled = true;
    showAlertStatus('Sending test alert…');
    try {
      const out = await api('/api/alerts/test', {
        method: 'POST',
        body: JSON.stringify(collectAlertSettings())
      });
      if (out.alerts) populateAlertSettings(out.alerts);
      const r = out.results || {};
      const parts = [];
      if (r.phonePush === 'sent') parts.push('Phone push sent');
      else if (r.phonePush && r.phonePush !== 'skipped') parts.push(`Phone: ${r.phonePush}`);
      if (r.whatsapp === 'sent') parts.push('WhatsApp sent');
      else if (r.whatsapp === 'skipped') parts.push('WhatsApp: add CallMeBot API key to enable');
      else if (r.whatsapp) parts.push(`WhatsApp: ${r.whatsapp}`);

      const summary = parts.join(' · ') || 'Test complete!';
      const hasErr = /error|invalid/i.test(summary);
      showAlertStatus(summary, hasErr);
      toast(summary, hasErr);
    } catch (e) {
      showAlertStatus(e.message || 'Test alert failed.', true);
      toast(e.message || 'Test alert failed.', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#f_introVideoUrl')?.addEventListener('change', () => saveSettings('Introduction video updated!'));
  $('#f_hideEmptyIntro')?.addEventListener('change', () => saveSettings('Display preference saved!'));
  $('#f_hideEmptyCoachVideos')?.addEventListener('change', () => saveSettings('Coaches videos visibility saved!'));
  $('#f_hideEmptyPrograms')?.addEventListener('change', () => saveSettings('Programs visibility saved!'));
  $('#f_hideEmptyClients')?.addEventListener('change', () => saveSettings('Trusted By visibility saved!'));
  $('#save')?.addEventListener('click', () => saveSettings());
})();
