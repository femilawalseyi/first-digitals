/* ============================================================
   First Digitals — Behance Case Study Viewer & Live WYSIWYG Builder
   Exposes window.BehanceStudio for both Portfolio Modal & Admin Studio
   ============================================================ */
(function () {
  'use strict';

  const CATEGORIES = [
    'Video Editing',
    'Graphic Design',
    'Branding',
    'Motion Design',
    'Social Media Management',
    'Websites',
    'UI/UX Design',
    'Ads Expertise',
    'Data Analytics'
  ];

  const BG_SWATCHES = [
    { hex: '#090404', label: 'Obsidian (Default)' },
    { hex: '#000000', label: 'Pitch Black' },
    { hex: '#141418', label: 'Studio Slate' },
    { hex: '#1b0808', label: 'Deep Crimson' },
    { hex: '#ffffff', label: 'Pure White' },
    { hex: '#f4f1ec', label: 'Warm Editorial Paper' }
  ];

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function isVideoUrl(url) {
    if (!url) return false;
    return /\.(mp4|webm|ogg|mov|m4v|mkv)(\?|#|$)/i.test(url) || /\/video\/upload\//i.test(url);
  }

  function normalizeVideoUrl(url) {
    if (!url) return '';
    const u = String(url).trim();
    if (/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(u)) {
      return u.replace(/\.(mov|mkv|avi|wmv|flv)(\?.*)?$/i, '.mp4$2');
    }
    return u;
  }

  function toH264FallbackUrl(raw) {
    if (!raw) return '';
    const u = String(raw).trim();
    const m = u.match(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(?:[^/]+\/)*?(v\d+\/.+?)\.[a-z0-9]+(\?.*)?$/i);
    if (m) return `${m[1]}vc_h264,ac_aac/${m[2]}.mp4${m[3] || ''}`;
    return '';
  }

  function attachVideoCompatibilityGuard(v, rawUrl) {
    if (!v || !rawUrl) return;
    const tryFallback = () => {
      if (v.dataset.h264Fallback === '1') return;
      const h264 = toH264FallbackUrl(rawUrl);
      if (!h264 || h264 === v.currentSrc || h264 === v.src) return;
      v.dataset.h264Fallback = '1';
      const wantsPlay = !v.paused || v.dataset.wantsPlay === '1';
      const savedTime = v.currentTime || 0;
      v.src = h264;
      v.load();
      if (savedTime > 0.2) {
        v.addEventListener('loadedmetadata', () => {
          try { v.currentTime = savedTime; } catch (_) {}
        }, { once: true });
      }
      if (wantsPlay) v.play().catch(() => {});
    };

    v.addEventListener('loadedmetadata', () => {
      if (v.videoWidth === 0 || v.videoHeight === 0) tryFallback();
    });
    v.addEventListener('timeupdate', () => {
      if (v.currentTime > 0.15 && (v.videoWidth === 0 || v.videoHeight === 0)) tryFallback();
    });
    v.addEventListener('error', tryFallback);
  }

  function deriveVideoPoster(url) {
    if (!url || !/res\.cloudinary\.com\/[^/]+\/video\/upload\//i.test(url)) return '';
    return url
      .replace(/\/video\/upload\/(?:[^/]+\/)*?(v\d+\/)/i, '/video/upload/so_0/$1')
      .replace(/\.(mp4|mov|webm|ogg)(\?.*)?$/i, '.jpg');
  }

  function getEmbedUrl(raw) {
    if (!raw) return null;
    const u = String(raw).trim();
    let m = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (m) return `https://www.youtube.com/embed/${m[1]}?rel=0`;
    m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}`;
    m = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    m = u.match(/loom\.com\/share\/([A-Za-z0-9]+)/);
    if (m) return `https://www.loom.com/embed/${m[1]}`;
    if (/figma\.com\/(file|design|proto)\//i.test(u)) {
      return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(u)}`;
    }
    return null;
  }

  function isLightHex(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 3 && clean.length !== 6) return false;
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return false;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.58;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Strict allowlist sanitizer for Behance rich text blocks
  function sanitizeRichHtml(dirty) {
    if (!dirty) return '';
    if (typeof DOMParser === 'undefined') return escapeHtml(dirty);
    const doc = new DOMParser().parseFromString(`<div>${dirty}</div>`, 'text/html');
    const root = doc.body.firstChild;
    if (!root) return '';

    const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'A', 'SPAN']);

    function cleanNode(node) {
      if (node.nodeType === 3) {
        return escapeHtml(node.nodeValue || '');
      }
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toUpperCase();
      if (tag === 'BR') return '<br>';

      let inner = '';
      node.childNodes.forEach((ch) => { inner += cleanNode(ch); });

      if (tag === 'DIV' || tag === 'P') {
        return inner ? `${inner}<br>` : '';
      }
      if (!ALLOWED.has(tag)) {
        return inner;
      }
      if (tag === 'A') {
        const href = (node.getAttribute('href') || '').trim();
        if (/^(https?:\/\/|mailto:|tel:|#)/i.test(href)) {
          return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
        }
        return inner;
      }
      if (tag === 'SPAN') {
        const style = node.getAttribute('style') || '';
        const cm = style.match(/color\s*:\s*(#[0-9a-fA-F]{3,6}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))/i);
        if (cm) return `<span style="color:${cm[1]}">${inner}</span>`;
        return inner;
      }
      const low = tag.toLowerCase();
      return `<${low}>${inner}</${low}>`;
    }

    let out = '';
    root.childNodes.forEach((n) => { out += cleanNode(n); });
    return out.replace(/(?:<br>\s*){3,}/gi, '<br><br>').replace(/(?:<br>)+$/i, '');
  }

  function htmlToPlainText(html) {
    if (!html) return '';
    const tmp = document.createElement('div');
    tmp.innerHTML = sanitizeRichHtml(html).replace(/<br\s*\/?>/gi, '\n');
    return (tmp.textContent || '').trim();
  }

  function normalizeStyle(p) {
    const raw = (p && p.style) || {};
    return {
      bgColor: /^#[0-9a-fA-F]{3,6}$/.test(raw.bgColor || '') ? raw.bgColor : '#090404',
      blockGap: Number.isFinite(Number(raw.blockGap)) ? Math.max(0, Math.min(96, Number(raw.blockGap))) : 0,
      showIntro: raw.showIntro !== false
    };
  }

  function normalizeBlock(b) {
    const id = b.id || uid();
    const widthMode = b.widthMode || (b.fullBleed === false ? 'framed' : 'bleed');

    if (b.type === 'grid') {
      const items = Array.isArray(b.items)
        ? b.items.filter((it) => it && it.url).map((it) => ({
            id: it.id || uid(),
            type: it.type || (isVideoUrl(it.url) ? 'video' : 'image'),
            url: it.url,
            aspect: Number(it.aspect) > 0 ? Number(it.aspect) : 1
          }))
        : [];
      return {
        id,
        type: 'grid',
        items,
        layout: b.layout || 'auto',
        gap: Number.isFinite(Number(b.gap)) ? Number(b.gap) : 12,
        widthMode,
        caption: b.caption || ''
      };
    }

    if (b.type === 'text') {
      const rawHtml = b.html
        ? sanitizeRichHtml(b.html)
        : (b.caption ? escapeHtml(b.caption).replace(/\n/g, '<br>') : '');
      return {
        id,
        type: 'text',
        preset: ['h1', 'h2', 'h3', 'body', 'quote'].includes(b.preset) ? b.preset : 'body',
        align: ['left', 'center', 'right'].includes(b.align) ? b.align : 'left',
        color: /^#[0-9a-fA-F]{3,6}$/.test(b.color || '') ? b.color : '',
        html: rawHtml,
        caption: b.caption || htmlToPlainText(rawHtml)
      };
    }

    if (b.type === 'spacer') {
      const hasLine = b.line !== undefined ? !!b.line : b.lineStyle !== 'none';
      const lineStyle = !hasLine
        ? 'none'
        : (b.lineStyle === 'accent' ? 'accent' : 'subtle');
      return {
        id,
        type: 'spacer',
        height: Number.isFinite(Number(b.height)) ? Math.max(16, Math.min(180, Number(b.height))) : 56,
        line: lineStyle !== 'none',
        lineStyle
      };
    }

    const inferredType = b.type === 'embed' || getEmbedUrl(b.url)
      ? 'embed'
      : ((b.type === 'video' || isVideoUrl(b.url)) ? 'video' : 'image');

    return {
      id,
      type: inferredType,
      url: b.url || '',
      aspect: Number(b.aspect) > 0 ? Number(b.aspect) : null,
      widthMode,
      fullBleed: widthMode === 'bleed',
      loopVideo: !!b.loopVideo,
      caption: b.caption || ''
    };
  }

  function normalizeBlocks(p) {
    if (Array.isArray(p?.blocks) && p.blocks.length) {
      return p.blocks.map(normalizeBlock);
    }
    if (p?.coverUrl) {
      return [normalizeBlock({
        id: uid(),
        type: p.coverType || (isVideoUrl(p.coverUrl) ? 'video' : 'image'),
        url: p.coverUrl,
        aspect: p.coverAspect || null,
        widthMode: 'bleed'
      })];
    }
    return [];
  }

  // ---- API & Direct Cloudinary Media Upload ----
  async function apiJson(path, opts = {}) {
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
    const cfg = await apiJson('/api/upload-sign', { method: 'POST', body: '{}' });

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
        throw new Error(`File is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max is ${maxMB} MB).`);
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
            reject(new Error(msg));
          }
        };
        xhr.onerror = () => reject(new Error('Network error reaching Cloudinary.'));
        xhr.send(fd);
      });
      if (!uploaded.aspect) uploaded.aspect = await localAspectPromise;
      return uploaded;
    }

    const fd = new FormData();
    fd.append('file', file);
    const localRes = await apiJson('/api/upload', { method: 'POST', body: fd });
    const aspect = await localAspectPromise;
    return { ...localRes, aspect };
  }

  // ============================================================
  // 1. PUBLIC CASE STUDY RENDERER (Visitor & Preview Mode)
  // ============================================================
  function renderCaseStudy(container, project) {
    if (!container) return;
    container.innerHTML = '';

    const style = normalizeStyle(project);
    const blocks = normalizeBlocks(project);

    const stage = document.createElement('div');
    stage.className = 'bh-stage' + (isLightHex(style.bgColor) ? ' is-light-canvas' : '');
    stage.style.setProperty('--bh-bg', style.bgColor);
    stage.style.setProperty('--bh-gap', `${style.blockGap}px`);

    // Optional Intro Summary + Tags
    const hasSummary = !!(project?.summary && project.summary.trim());
    const hasTags = Array.isArray(project?.tags) && project.tags.length > 0;
    if (style.showIntro && (hasSummary || hasTags)) {
      const intro = document.createElement('div');
      intro.className = 'bh-intro';
      if (hasSummary) {
        const p = document.createElement('p');
        p.className = 'bh-intro__summary';
        p.textContent = project.summary.trim();
        intro.appendChild(p);
      }
      if (hasTags) {
        const tg = document.createElement('div');
        tg.className = 'bh-intro__tags';
        project.tags.forEach((t) => {
          const sp = document.createElement('span');
          sp.textContent = t;
          tg.appendChild(sp);
        });
        intro.appendChild(tg);
      }
      stage.appendChild(intro);
    }

    const stream = document.createElement('div');
    stream.className = 'bh-stream';
    let firstPlayableAutostarted = false;

    blocks.forEach((b) => {
      if (b.type === 'spacer') {
        const sp = document.createElement('div');
        sp.className = 'bh-mod bh-spacer';
        sp.style.setProperty('--sp-h', `${b.height}px`);
        if (b.line && b.lineStyle !== 'none') {
          const ln = document.createElement('div');
          ln.className = 'bh-spacer__line' + (b.lineStyle === 'accent' ? ' bh-spacer__line--accent' : '');
          sp.appendChild(ln);
        }
        stream.appendChild(sp);
        return;
      }

      if (b.type === 'text') {
        const cleanHtml = sanitizeRichHtml(b.html || '');
        if (!cleanHtml && !b.caption) return;
        const wrap = document.createElement('div');
        wrap.className = `bh-mod bh-text bh-text--${b.preset || 'body'} bh-text--${b.align || 'left'}`;
        const inner = document.createElement('div');
        inner.className = 'bh-text__inner';
        if (b.color) inner.style.color = b.color;
        inner.innerHTML = cleanHtml || escapeHtml(b.caption);
        wrap.appendChild(inner);
        stream.appendChild(wrap);
        return;
      }

      if (b.type === 'grid') {
        if (!b.items.length) return;
        const wrap = document.createElement('div');
        wrap.className = `bh-mod bh-mod--${b.widthMode || 'bleed'}`;
        const grid = document.createElement('div');
        const isWrap = b.layout === '2col' || b.layout === '3col';
        grid.className = 'bh-grid' + (isWrap ? ' bh-grid--wrap' : '');
        grid.style.setProperty('--grid-gap', `${b.gap}px`);
        if (isWrap) grid.style.setProperty('--grid-cols', b.layout === '3col' ? '3' : '2');

        b.items.forEach((it) => {
          const cell = document.createElement('div');
          cell.className = 'bh-grid__cell';
          cell.style.setProperty('--cell-aspect', String(it.aspect || 1));

          if (it.type === 'video' || isVideoUrl(it.url)) {
            const v = document.createElement('video');
            v.muted = true;
            v.defaultMuted = true;
            v.loop = true;
            v.autoplay = true;
            v.playsInline = true;
            v.setAttribute('muted', '');
            v.setAttribute('playsinline', '');
            v.setAttribute('webkit-playsinline', '');
            const poster = deriveVideoPoster(it.url);
            if (poster) v.poster = poster;
            v.src = normalizeVideoUrl(it.url);
            attachVideoCompatibilityGuard(v, it.url);
            v.addEventListener('playing', () => v.removeAttribute('poster'), { once: true });
            v.addEventListener('loadedmetadata', () => {
              if (v.videoWidth && v.videoHeight) {
                cell.style.setProperty('--cell-aspect', String(v.videoWidth / v.videoHeight));
              }
            });
            cell.appendChild(v);
            v.play().catch(() => {});
          } else {
            const img = document.createElement('img');
            img.loading = 'lazy';
            img.alt = project?.title || 'Project visual';
            img.addEventListener('load', () => {
              if (img.naturalWidth && img.naturalHeight) {
                cell.style.setProperty('--cell-aspect', String(img.naturalWidth / img.naturalHeight));
              }
            });
            img.src = it.url;
            cell.appendChild(img);
          }
          grid.appendChild(cell);
        });
        wrap.appendChild(grid);

        if (b.caption && b.caption.trim()) {
          const cap = document.createElement('div');
          cap.className = 'bh-caption';
          cap.textContent = b.caption.trim();
          wrap.appendChild(cap);
        }
        stream.appendChild(wrap);
        return;
      }

      // Single media: image / video / embed
      const wrap = document.createElement('div');
      wrap.className = `bh-mod bh-mod--${b.widthMode || 'bleed'}`;
      const embedUrl = getEmbedUrl(b.url);

      if (b.type === 'embed' || embedUrl) {
        const eb = document.createElement('div');
        eb.className = 'bh-embed';
        const f = document.createElement('iframe');
        f.src = embedUrl || b.url;
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        eb.appendChild(f);
        wrap.appendChild(eb);
      } else if (b.type === 'video' || isVideoUrl(b.url)) {
        const media = document.createElement('div');
        media.className = 'bh-media' + (b.loopVideo ? ' bh-media--loop' : '');
        const v = document.createElement('video');
        v.playsInline = true;
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        const poster = deriveVideoPoster(b.url);
        if (poster) v.poster = poster;
        v.src = normalizeVideoUrl(b.url);
        attachVideoCompatibilityGuard(v, b.url);
        v.addEventListener('playing', () => v.removeAttribute('poster'), { once: true });

        if (b.loopVideo) {
          v.muted = true;
          v.defaultMuted = true;
          v.loop = true;
          v.autoplay = true;
          v.setAttribute('muted', '');
          v.play().catch(() => {});
        } else {
          v.controls = true;
          v.preload = 'metadata';
          if (!firstPlayableAutostarted) {
            firstPlayableAutostarted = true;
            v.dataset.wantsPlay = '1';
            v.play().catch(() => {});
          }
        }
        media.appendChild(v);
        wrap.appendChild(media);
      } else if (b.url) {
        const media = document.createElement('div');
        media.className = 'bh-media';
        const img = document.createElement('img');
        img.src = b.url;
        img.alt = b.caption || project?.title || 'Project visual';
        img.loading = 'lazy';
        media.appendChild(img);
        wrap.appendChild(media);
      }

      if (b.caption && b.caption.trim()) {
        const cap = document.createElement('div');
        cap.className = 'bh-caption';
        cap.textContent = b.caption.trim();
        wrap.appendChild(cap);
      }
      stream.appendChild(wrap);
    });

    stage.appendChild(stream);
    container.appendChild(stage);
  }

  // ============================================================
  // 2. LIVE BEHANCE IN-PROJECT WYSIWYG EDITOR
  // ============================================================
  function mountEditor(container, initialProject, callbacks = {}) {
    if (!container) return;
    container.innerHTML = '';

    const isExisting = !!(initialProject && initialProject.id);
    const state = {
      id: initialProject?.id || null,
      title: initialProject?.title || '',
      category: initialProject?.category || 'Video Editing',
      client: initialProject?.client || '',
      year: initialProject?.year || '',
      externalUrl: initialProject?.externalUrl || '',
      tagsStr: Array.isArray(initialProject?.tags) ? initialProject.tags.join(', ') : '',
      summary: initialProject?.summary || '',
      coverUrl: initialProject?.coverUrl || '',
      coverType: initialProject?.coverType || '',
      coverAspect: Number(initialProject?.coverAspect) > 0 ? Number(initialProject.coverAspect) : null,
      style: normalizeStyle(initialProject),
      blocks: normalizeBlocks(initialProject),
      activeDockTab: 'add',
      previewMode: false,
      openInsertIdx: null,
      embedTargetIdx: null,
      selectedBlockId: null
    };

    const root = document.createElement('div');
    root.className = 'bhe';

    // ---- Top Sticky Bar ----
    const topbar = document.createElement('div');
    topbar.className = 'bhe__topbar';

    const topLeft = document.createElement('div');
    topLeft.className = 'bhe__topbar-left';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn--ghost';
    backBtn.style.padding = '8px 14px';
    backBtn.style.fontSize = '13px';
    backBtn.textContent = callbacks.backLabel || '← Back';
    backBtn.addEventListener('click', () => {
      if (typeof callbacks.onCancel === 'function') callbacks.onCancel();
    });

    const titleInp = document.createElement('input');
    titleInp.className = 'bhe__title-inp';
    titleInp.placeholder = 'Project title (e.g. Lumina Brand Identity & Launch Film) *';
    titleInp.value = state.title;
    titleInp.addEventListener('input', () => {
      state.title = titleInp.value;
      const dockTitle = root.querySelector('[data-dock-title]');
      if (dockTitle && dockTitle !== document.activeElement) dockTitle.value = state.title;
    });

    topLeft.append(backBtn, titleInp);

    const topRight = document.createElement('div');
    topRight.className = 'bhe__topbar-right';

    const statusEl = document.createElement('span');
    statusEl.className = 'bhe__status';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'btn btn--ghost';
    previewBtn.style.padding = '8px 15px';
    previewBtn.style.fontSize = '13px';
    previewBtn.textContent = 'Preview';
    previewBtn.addEventListener('click', () => {
      state.previewMode = !state.previewMode;
      root.classList.toggle('is-preview-mode', state.previewMode);
      previewBtn.textContent = state.previewMode ? '✎ Back to Editing' : 'Preview';
      renderStage();
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn--primary';
    saveBtn.style.padding = '9px 18px';
    saveBtn.style.fontSize = '13.5px';
    saveBtn.textContent = isExisting ? 'Save & Update Project' : 'Publish Project';
    saveBtn.addEventListener('click', saveProject);

    topRight.append(statusEl, previewBtn, saveBtn);
    topbar.append(topLeft, topRight);

    // ---- Two-Pane Workspace ----
    const workspace = document.createElement('div');
    workspace.className = 'bhe__workspace';

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'bhe__canvas-wrap';

    const dock = document.createElement('aside');
    dock.className = 'bhe__dock';

    workspace.append(canvasWrap, dock);
    root.append(topbar, workspace);
    container.appendChild(root);

    function setStatus(msg, kind = 'ok') {
      statusEl.textContent = msg;
      statusEl.classList.toggle('is-busy', kind === 'busy');
      statusEl.classList.toggle('is-err', kind === 'err');
    }

    function resolveFirstMedia() {
      for (const b of state.blocks) {
        if ((b.type === 'image' || b.type === 'video') && b.url) {
          return { url: b.url, type: b.type, aspect: b.aspect || null };
        }
        if (b.type === 'grid' && b.items && b.items.length) {
          const f = b.items[0];
          return { url: f.url, type: f.type, aspect: f.aspect || null };
        }
      }
      return null;
    }

    async function handleUploadMediaAt(files, insertIdx, asGrid = false) {
      const list = Array.from(files || []);
      if (!list.length) return;
      try {
        const uploadedItems = [];
        for (let i = 0; i < list.length; i++) {
          const f = list[i];
          setStatus(`Uploading ${i + 1}/${list.length}…`, 'busy');
          const out = await uploadMediaFile(f, (pct) => {
            setStatus(`Uploading ${i + 1}/${list.length} (${pct}%)…`, 'busy');
          });
          uploadedItems.push({
            id: uid(),
            type: f.type.startsWith('video/') || isVideoUrl(out.url) ? 'video' : 'image',
            url: out.url,
            aspect: out.aspect || 1
          });
        }

        if (asGrid || (uploadedItems.length >= 2 && asGrid)) {
          const gridBlock = normalizeBlock({
            id: uid(),
            type: 'grid',
            items: uploadedItems,
            layout: 'auto',
            gap: 12,
            widthMode: 'bleed'
          });
          state.blocks.splice(insertIdx, 0, gridBlock);
        } else {
          const newBlocks = uploadedItems.map((it) => normalizeBlock({
            id: it.id,
            type: it.type,
            url: it.url,
            aspect: it.aspect,
            widthMode: 'bleed',
            loopVideo: false
          }));
          state.blocks.splice(insertIdx, 0, ...newBlocks);
        }
        state.openInsertIdx = null;
        setStatus(`Added ${uploadedItems.length} visual${uploadedItems.length > 1 ? 's' : ''}!`);
        renderStage();
        renderDockCoverPreview();
      } catch (err) {
        setStatus(err.message || 'Upload failed.', 'err');
      }
    }

    function insertTextAt(idx, preset = 'body') {
      const nb = normalizeBlock({
        id: uid(),
        type: 'text',
        preset,
        align: 'left',
        html: ''
      });
      state.blocks.splice(idx, 0, nb);
      state.openInsertIdx = null;
      renderStage();
      requestAnimationFrame(() => {
        const el = canvasWrap.querySelector(`[data-text-id="${nb.id}"]`);
        if (el) el.focus();
      });
    }

    function insertSpacerAt(idx) {
      const targetIdx = Number.isInteger(idx) ? idx : state.blocks.length;
      const nb = normalizeBlock({ id: uid(), type: 'spacer', height: 56, line: true, lineStyle: 'subtle' });
      state.blocks.splice(targetIdx, 0, nb);
      state.openInsertIdx = null;
      state.selectedBlockId = nb.id;
      setStatus('Added Spacer / Line ✓');
      renderStage();
      requestAnimationFrame(() => {
        const el = canvasWrap.querySelector(`[data-block-id="${nb.id}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }

    function promptEmbedAt(idx) {
      state.embedTargetIdx = idx;
      state.activeDockTab = 'add';
      renderDock();
      const box = dock.querySelector('[data-embed-box]');
      const inp = dock.querySelector('[data-embed-inp]');
      if (box) box.hidden = false;
      if (inp) inp.focus();
    }

    // ---- Between-Modules "+ Insert Here" Strip ----
    function buildInsertStrip(insertIdx, isEdge = false) {
      const wrap = document.createElement('div');
      const isOpen = state.openInsertIdx === insertIdx;
      wrap.className = 'bhe-insert' + (isEdge ? ' bhe-insert--edge' : '') + (isOpen ? ' is-open' : '');

      if (!isOpen) {
        const trig = document.createElement('button');
        trig.type = 'button';
        trig.className = 'bhe-insert__trigger';
        trig.title = 'Insert content here';
        trig.textContent = '+';
        trig.addEventListener('click', () => {
          state.openInsertIdx = insertIdx;
          renderStage();
        });
        wrap.appendChild(trig);
      } else {
        const menu = document.createElement('div');
        menu.className = 'bhe-insert__menu';

        // 1. Image / Video
        const mediaLbl = document.createElement('label');
        mediaLbl.className = 'bhe-insert__chip';
        mediaLbl.innerHTML = '🖼 Image / Video';
        const mediaInp = document.createElement('input');
        mediaInp.type = 'file';
        mediaInp.accept = 'image/*,video/*';
        mediaInp.multiple = true;
        mediaInp.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, insertIdx, false));
        mediaLbl.appendChild(mediaInp);

        // 2. Photo / Video Grid
        const gridLbl = document.createElement('label');
        gridLbl.className = 'bhe-insert__chip';
        gridLbl.innerHTML = '⊞ Photo Grid';
        const gridInp = document.createElement('input');
        gridInp.type = 'file';
        gridInp.accept = 'image/*,video/*';
        gridInp.multiple = true;
        gridInp.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, insertIdx, true));
        gridLbl.appendChild(gridInp);

        // 3. Heading
        const hBtn = document.createElement('button');
        hBtn.type = 'button';
        hBtn.className = 'bhe-insert__chip';
        hBtn.textContent = 'H Heading';
        hBtn.addEventListener('click', () => insertTextAt(insertIdx, 'h2'));

        // 4. Paragraph
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'bhe-insert__chip';
        tBtn.textContent = 'T Text';
        tBtn.addEventListener('click', () => insertTextAt(insertIdx, 'body'));

        // 5. Embed
        const eBtn = document.createElement('button');
        eBtn.type = 'button';
        eBtn.className = 'bhe-insert__chip';
        eBtn.textContent = '</> Embed';
        eBtn.addEventListener('click', () => promptEmbedAt(insertIdx));

        // 6. Spacer
        const sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'bhe-insert__chip';
        sBtn.textContent = '↕ Spacer';
        sBtn.addEventListener('click', () => insertSpacerAt(insertIdx));

        // Close
        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'bhe-insert__chip';
        xBtn.textContent = '✕';
        xBtn.addEventListener('click', () => {
          state.openInsertIdx = null;
          renderStage();
        });

        menu.append(mediaLbl, gridLbl, hBtn, tBtn, eBtn, sBtn, xBtn);
        wrap.appendChild(menu);
      }
      return wrap;
    }

    function buildCommonOrderButtons(idx) {
      const frag = document.createDocumentFragment();

      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'bhe-tbtn';
      up.textContent = '↑';
      up.title = 'Move up';
      up.disabled = idx === 0;
      up.addEventListener('click', () => {
        if (idx <= 0) return;
        [state.blocks[idx - 1], state.blocks[idx]] = [state.blocks[idx], state.blocks[idx - 1]];
        renderStage();
        renderDockCoverPreview();
      });

      const dn = document.createElement('button');
      dn.type = 'button';
      dn.className = 'bhe-tbtn';
      dn.textContent = '↓';
      dn.title = 'Move down';
      dn.disabled = idx === state.blocks.length - 1;
      dn.addEventListener('click', () => {
        if (idx >= state.blocks.length - 1) return;
        [state.blocks[idx + 1], state.blocks[idx]] = [state.blocks[idx], state.blocks[idx + 1]];
        renderStage();
        renderDockCoverPreview();
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'bhe-tbtn bhe-tbtn--danger';
      del.textContent = '🗑';
      del.title = 'Delete module';
      del.addEventListener('click', () => {
        state.blocks.splice(idx, 1);
        renderStage();
        renderDockCoverPreview();
      });

      frag.append(up, dn, del);
      return frag;
    }

    function buildWidthButtons(b) {
      const frag = document.createDocumentFragment();
      [
        { k: 'bleed', lbl: 'Full Width' },
        { k: 'framed', lbl: 'Framed' },
        { k: 'compact', lbl: 'Centered' }
      ].forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bhe-tbtn' + ((b.widthMode || 'bleed') === m.k ? ' is-active' : '');
        btn.textContent = m.lbl;
        btn.addEventListener('click', () => {
          b.widthMode = m.k;
          b.fullBleed = m.k === 'bleed';
          renderStage();
        });
        frag.appendChild(btn);
      });
      return frag;
    }

    // ---- Render Live WYSIWYG Stage ----
    function renderStage() {
      if (state.previewMode) {
        const previewProj = buildPayload();
        renderCaseStudy(canvasWrap, previewProj);
        return;
      }

      canvasWrap.innerHTML = '';
      const stage = document.createElement('div');
      stage.className = 'bh-stage' + (isLightHex(state.style.bgColor) ? ' is-light-canvas' : '');
      stage.style.setProperty('--bh-bg', state.style.bgColor);
      stage.style.setProperty('--bh-gap', `${state.style.blockGap}px`);

      // Optional Intro Preview on Stage
      const tagsArr = state.tagsStr.split(',').map((t) => t.trim()).filter(Boolean);
      if (state.style.showIntro && (state.summary.trim() || tagsArr.length)) {
        const intro = document.createElement('div');
        intro.className = 'bh-intro';
        if (state.summary.trim()) {
          const p = document.createElement('p');
          p.className = 'bh-intro__summary';
          p.textContent = state.summary.trim();
          intro.appendChild(p);
        }
        if (tagsArr.length) {
          const tg = document.createElement('div');
          tg.className = 'bh-intro__tags';
          tagsArr.forEach((t) => {
            const sp = document.createElement('span');
            sp.textContent = t;
            tg.appendChild(sp);
          });
          intro.appendChild(tg);
        }
        stage.appendChild(intro);
      }

      if (!state.blocks.length) {
        const empty = document.createElement('div');
        empty.className = 'bhe-empty';
        empty.innerHTML = `
          <h4>Start building your Behance case study</h4>
          <p>Stack full-bleed visuals, side-by-side Photo Grids, rich headlines &amp; story copy, or looping motion videos — exactly how clients will experience it.</p>
        `;
        const btns = document.createElement('div');
        btns.className = 'bhe-empty__btns';

        const upLbl = document.createElement('label');
        upLbl.className = 'btn btn--primary';
        upLbl.style.position = 'relative';
        upLbl.style.overflow = 'hidden';
        upLbl.textContent = '+ Upload Images / Videos';
        const upInp = document.createElement('input');
        upInp.type = 'file';
        upInp.accept = 'image/*,video/*';
        upInp.multiple = true;
        upInp.style.cssText = 'position:absolute;inset:0;opacity:0;cursor:pointer;';
        upInp.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, 0, false));
        upLbl.appendChild(upInp);

        const grdLbl = document.createElement('label');
        grdLbl.className = 'btn btn--ghost';
        grdLbl.style.position = 'relative';
        grdLbl.style.overflow = 'hidden';
        grdLbl.textContent = '⊞ Add Photo Grid';
        const grdInp = document.createElement('input');
        grdInp.type = 'file';
        grdInp.accept = 'image/*,video/*';
        grdInp.multiple = true;
        grdInp.style.cssText = 'position:absolute;inset:0;opacity:0;cursor:pointer;';
        grdInp.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, 0, true));
        grdLbl.appendChild(grdInp);

        const txtBtn = document.createElement('button');
        txtBtn.type = 'button';
        txtBtn.className = 'btn btn--ghost';
        txtBtn.textContent = 'T Add Heading / Text';
        txtBtn.addEventListener('click', () => insertTextAt(0, 'h2'));

        const spcBtn = document.createElement('button');
        spcBtn.type = 'button';
        spcBtn.className = 'btn btn--ghost';
        spcBtn.textContent = '↕ Add Spacer / Line';
        spcBtn.addEventListener('click', () => insertSpacerAt(0));

        btns.append(upLbl, grdLbl, txtBtn, spcBtn);
        empty.appendChild(btns);
        stage.appendChild(empty);
        canvasWrap.appendChild(stage);
        return;
      }

      const stream = document.createElement('div');
      stream.className = 'bh-stream';

      const bindSelectableModule = (el, blockId) => {
        el.dataset.blockId = blockId;
        if (state.selectedBlockId === blockId) el.classList.add('is-selected');
        el.addEventListener('click', (ev) => {
          if (ev.target.closest('button, input, select, label, a, [contenteditable="true"]')) return;
          const wasSelected = state.selectedBlockId === blockId;
          state.selectedBlockId = wasSelected ? null : blockId;
          stream.querySelectorAll('.bh-mod.is-selected').forEach((n) => n.classList.remove('is-selected'));
          if (!wasSelected) el.classList.add('is-selected');
        });
      };

      // Top insert bar (index 0)
      stream.appendChild(buildInsertStrip(0, true));

      state.blocks.forEach((b, idx) => {
        // ---- SPACER MODULE ----
        if (b.type === 'spacer') {
          const sp = document.createElement('div');
          sp.className = 'bh-mod bh-spacer';
          sp.style.setProperty('--sp-h', `${b.height}px`);
          bindSelectableModule(sp, b.id);

          const tag = document.createElement('span');
          tag.className = 'bhe-spacer-tag';
          const modeName = (!b.line || b.lineStyle === 'none')
            ? 'Blank Space'
            : (b.lineStyle === 'accent' ? 'Red Line' : 'Divider Line');
          tag.textContent = `↕ ${modeName} · ${b.height}px`;
          sp.appendChild(tag);

          const bar = document.createElement('div');
          bar.className = 'bhe-modbar';
          bar.addEventListener('click', (ev) => ev.stopPropagation());

          [24, 56, 96, 140].forEach((h) => {
            const hb = document.createElement('button');
            hb.type = 'button';
            hb.className = 'bhe-tbtn' + (b.height === h ? ' is-active' : '');
            hb.textContent = `${h}px`;
            hb.addEventListener('click', () => {
              b.height = h;
              state.selectedBlockId = b.id;
              renderStage();
            });
            bar.appendChild(hb);
          });

          const hSlider = document.createElement('input');
          hSlider.type = 'range';
          hSlider.className = 'bhe-spacer-range';
          hSlider.min = '16';
          hSlider.max = '180';
          hSlider.step = '4';
          hSlider.value = String(b.height);
          hSlider.title = 'Drag to adjust spacer height';
          hSlider.addEventListener('input', () => {
            b.height = Number(hSlider.value);
            sp.style.setProperty('--sp-h', `${b.height}px`);
            const mName = (!b.line || b.lineStyle === 'none')
              ? 'Blank Space'
              : (b.lineStyle === 'accent' ? 'Red Line' : 'Divider Line');
            tag.textContent = `↕ ${mName} · ${b.height}px`;
            bar.querySelectorAll('[data-sp-preset]').forEach((btn) => {
              btn.classList.toggle('is-active', Number(btn.dataset.spPreset) === b.height);
            });
          });
          // mark preset buttons so slider syncs active highlight without full re-render
          Array.from(bar.children).forEach((btn, i) => {
            const vals = [24, 56, 96, 140];
            if (vals[i]) btn.dataset.spPreset = String(vals[i]);
          });
          bar.appendChild(hSlider);

          [
            { k: 'subtle', lbl: 'Line' },
            { k: 'accent', lbl: 'Red Line' },
            { k: 'none', lbl: 'Space Only' }
          ].forEach((stOpt) => {
            const curStyle = (!b.line || b.lineStyle === 'none') ? 'none' : (b.lineStyle === 'accent' ? 'accent' : 'subtle');
            const sb = document.createElement('button');
            sb.type = 'button';
            sb.className = 'bhe-tbtn' + (curStyle === stOpt.k ? ' is-active' : '');
            sb.textContent = stOpt.lbl;
            sb.addEventListener('click', () => {
              b.lineStyle = stOpt.k;
              b.line = stOpt.k !== 'none';
              state.selectedBlockId = b.id;
              renderStage();
            });
            bar.appendChild(sb);
          });

          bar.appendChild(buildCommonOrderButtons(idx));
          sp.appendChild(bar);

          if (b.line && b.lineStyle !== 'none') {
            const ln = document.createElement('div');
            ln.className = 'bh-spacer__line' + (b.lineStyle === 'accent' ? ' bh-spacer__line--accent' : '');
            sp.appendChild(ln);
          }
          stream.appendChild(sp);
          stream.appendChild(buildInsertStrip(idx + 1, idx === state.blocks.length - 1));
          return;
        }

        // ---- RICH TEXT MODULE ----
        if (b.type === 'text') {
          const wrap = document.createElement('div');
          wrap.className = `bh-mod bh-text bh-text--${b.preset || 'body'} bh-text--${b.align || 'left'}`;
          bindSelectableModule(wrap, b.id);

          const modbar = document.createElement('div');
          modbar.className = 'bhe-modbar';
          modbar.appendChild(buildCommonOrderButtons(idx));
          wrap.appendChild(modbar);

          // Inline Behance Typography Toolbar
          const txtbar = document.createElement('div');
          txtbar.className = 'bhe-txtbar';

          const presetSel = document.createElement('select');
          [
            { v: 'h1', l: 'Title (H1)' },
            { v: 'h2', l: 'Heading (H2)' },
            { v: 'h3', l: 'Subhead (H3)' },
            { v: 'body', l: 'Paragraph' },
            { v: 'quote', l: 'Quote Callout' }
          ].forEach((opt) => {
            const o = document.createElement('option');
            o.value = opt.v;
            o.textContent = opt.l;
            if (b.preset === opt.v) o.selected = true;
            presetSel.appendChild(o);
          });
          presetSel.addEventListener('change', () => {
            b.preset = presetSel.value;
            wrap.className = `bh-mod bh-text bh-text--${b.preset} bh-text--${b.align || 'left'}`;
          });
          txtbar.appendChild(presetSel);

          // Bold / Italic / Underline / Link
          [
            { cmd: 'bold', lbl: 'B', st: 'font-weight:800' },
            { cmd: 'italic', lbl: 'I', st: 'font-style:italic' },
            { cmd: 'underline', lbl: 'U', st: 'text-decoration:underline' }
          ].forEach((f) => {
            const fb = document.createElement('button');
            fb.type = 'button';
            fb.className = 'bhe-tbtn';
            fb.style.cssText = f.st;
            fb.textContent = f.lbl;
            fb.addEventListener('mousedown', (e) => {
              e.preventDefault();
              document.execCommand(f.cmd, false, null);
            });
            txtbar.appendChild(fb);
          });

          const linkBtn = document.createElement('button');
          linkBtn.type = 'button';
          linkBtn.className = 'bhe-tbtn';
          linkBtn.textContent = '🔗';
          linkBtn.title = 'Insert link on selected text';
          linkBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const u = prompt('Enter URL (https://...):', 'https://');
            if (u && /^https?:\/\//i.test(u.trim())) {
              document.execCommand('createLink', false, u.trim());
            }
          });
          txtbar.appendChild(linkBtn);

          // Alignment
          [
            { a: 'left', l: '⬅' },
            { a: 'center', l: '⬌' },
            { a: 'right', l: '➡' }
          ].forEach((al) => {
            const ab = document.createElement('button');
            ab.type = 'button';
            ab.className = 'bhe-tbtn' + (b.align === al.a ? ' is-active' : '');
            ab.textContent = al.l;
            ab.title = `Align ${al.a}`;
            ab.addEventListener('click', () => {
              b.align = al.a;
              renderStage();
            });
            txtbar.appendChild(ab);
          });

          // Block Text Color Picker
          const colInp = document.createElement('input');
          colInp.type = 'color';
          colInp.title = 'Text color';
          colInp.value = b.color || (isLightHex(state.style.bgColor) ? '#151518' : '#f4eeec');
          colInp.addEventListener('input', () => {
            b.color = colInp.value;
            editable.style.color = b.color;
          });
          txtbar.appendChild(colInp);

          wrap.appendChild(txtbar);

          const editable = document.createElement('div');
          editable.className = 'bh-text__inner bh-text__editable';
          editable.contentEditable = 'true';
          editable.dataset.textId = b.id;
          editable.dataset.placeholder = b.preset === 'h1' || b.preset === 'h2'
            ? 'Type section headline…'
            : 'Write project story, creative direction, or results…';
          if (b.color) editable.style.color = b.color;
          editable.innerHTML = sanitizeRichHtml(b.html || '');

          editable.addEventListener('input', () => {
            b.html = sanitizeRichHtml(editable.innerHTML);
            b.caption = htmlToPlainText(b.html);
          });

          wrap.appendChild(editable);
          stream.appendChild(wrap);
          stream.appendChild(buildInsertStrip(idx + 1, idx === state.blocks.length - 1));
          return;
        }

        // ---- PHOTO / VIDEO GRID MODULE ----
        if (b.type === 'grid') {
          const wrap = document.createElement('div');
          wrap.className = `bh-mod bh-mod--${b.widthMode || 'bleed'}`;
          bindSelectableModule(wrap, b.id);

          const bar = document.createElement('div');
          bar.className = 'bhe-modbar';

          const addMoreLbl = document.createElement('label');
          addMoreLbl.className = 'bhe-tbtn is-active';
          addMoreLbl.textContent = '+ Add to Grid';
          const addMoreInp = document.createElement('input');
          addMoreInp.type = 'file';
          addMoreInp.accept = 'image/*,video/*';
          addMoreInp.multiple = true;
          addMoreInp.addEventListener('change', async (e) => {
            const files = Array.from(e.target.files || []);
            if (!files.length) return;
            try {
              for (let i = 0; i < files.length; i++) {
                const f = files[i];
                setStatus(`Uploading ${i + 1}/${files.length}…`, 'busy');
                const out = await uploadMediaFile(f, (pct) => setStatus(`Uploading ${pct}%…`, 'busy'));
                b.items.push({
                  id: uid(),
                  type: f.type.startsWith('video/') || isVideoUrl(out.url) ? 'video' : 'image',
                  url: out.url,
                  aspect: out.aspect || 1
                });
              }
              setStatus('Added to Photo Grid!');
              renderStage();
            } catch (err) {
              setStatus(err.message || 'Upload failed.', 'err');
            }
          });
          addMoreLbl.appendChild(addMoreInp);
          bar.appendChild(addMoreLbl);

          // Layout mode
          [
            { k: 'auto', l: 'Auto Row' },
            { k: '2col', l: '2 Col' },
            { k: '3col', l: '3 Col' }
          ].forEach((ly) => {
            const lb = document.createElement('button');
            lb.type = 'button';
            lb.className = 'bhe-tbtn' + (b.layout === ly.k ? ' is-active' : '');
            lb.textContent = ly.l;
            lb.addEventListener('click', () => { b.layout = ly.k; renderStage(); });
            bar.appendChild(lb);
          });

          // Grid gap
          [0, 12, 24].forEach((g) => {
            const gb = document.createElement('button');
            gb.type = 'button';
            gb.className = 'bhe-tbtn' + (b.gap === g ? ' is-active' : '');
            gb.textContent = g === 0 ? '0px' : `${g}px`;
            gb.addEventListener('click', () => { b.gap = g; renderStage(); });
            bar.appendChild(gb);
          });

          bar.appendChild(buildWidthButtons(b));
          bar.appendChild(buildCommonOrderButtons(idx));
          wrap.appendChild(bar);

          const grid = document.createElement('div');
          const isWrap = b.layout === '2col' || b.layout === '3col';
          grid.className = 'bh-grid' + (isWrap ? ' bh-grid--wrap' : '');
          grid.style.setProperty('--grid-gap', `${b.gap}px`);
          if (isWrap) grid.style.setProperty('--grid-cols', b.layout === '3col' ? '3' : '2');

          b.items.forEach((it, cIdx) => {
            const cell = document.createElement('div');
            cell.className = 'bh-grid__cell';
            cell.style.setProperty('--cell-aspect', String(it.aspect || 1));

            if (it.type === 'video' || isVideoUrl(it.url)) {
              const v = document.createElement('video');
              v.muted = true;
              v.loop = true;
              v.autoplay = true;
              v.playsInline = true;
              const poster = deriveVideoPoster(it.url);
              if (poster) v.poster = poster;
              v.src = normalizeVideoUrl(it.url);
              cell.appendChild(v);
              v.play().catch(() => {});
            } else {
              const img = document.createElement('img');
              img.src = it.url;
              img.alt = '';
              cell.appendChild(img);
            }

            const cbar = document.createElement('div');
            cbar.className = 'bhe-cellbar';

            const leftGrp = document.createElement('div');
            leftGrp.style.display = 'flex';
            leftGrp.style.gap = '4px';

            if (cIdx > 0) {
              const ml = document.createElement('button');
              ml.type = 'button';
              ml.className = 'bhe-tbtn';
              ml.textContent = '←';
              ml.addEventListener('click', () => {
                [b.items[cIdx - 1], b.items[cIdx]] = [b.items[cIdx], b.items[cIdx - 1]];
                renderStage();
              });
              leftGrp.appendChild(ml);
            }
            if (cIdx < b.items.length - 1) {
              const mr = document.createElement('button');
              mr.type = 'button';
              mr.className = 'bhe-tbtn';
              mr.textContent = '→';
              mr.addEventListener('click', () => {
                [b.items[cIdx + 1], b.items[cIdx]] = [b.items[cIdx], b.items[cIdx + 1]];
                renderStage();
              });
              leftGrp.appendChild(mr);
            }

            const covBtn = document.createElement('button');
            covBtn.type = 'button';
            covBtn.className = 'bhe-tbtn' + (state.coverUrl === it.url ? ' is-active' : '');
            covBtn.textContent = state.coverUrl === it.url ? '★ Cover' : 'Set Cover';
            covBtn.addEventListener('click', () => {
              state.coverUrl = it.url;
              state.coverType = it.type;
              state.coverAspect = it.aspect || null;
              renderStage();
              renderDockCoverPreview();
              setStatus('Project cover updated!');
            });
            leftGrp.appendChild(covBtn);

            const rmCell = document.createElement('button');
            rmCell.type = 'button';
            rmCell.className = 'bhe-tbtn bhe-tbtn--danger';
            rmCell.textContent = '✕';
            rmCell.addEventListener('click', () => {
              b.items.splice(cIdx, 1);
              if (!b.items.length) state.blocks.splice(idx, 1);
              renderStage();
              renderDockCoverPreview();
            });

            cbar.append(leftGrp, rmCell);
            cell.appendChild(cbar);
            grid.appendChild(cell);
          });

          wrap.appendChild(grid);

          const capInp = document.createElement('input');
          capInp.className = 'bhe-cap-inp';
          capInp.placeholder = 'Optional grid caption…';
          capInp.value = b.caption || '';
          capInp.addEventListener('input', () => { b.caption = capInp.value; });
          wrap.appendChild(capInp);

          stream.appendChild(wrap);
          stream.appendChild(buildInsertStrip(idx + 1, idx === state.blocks.length - 1));
          return;
        }

        // ---- SINGLE VISUAL: IMAGE / VIDEO / EMBED ----
        const wrap = document.createElement('div');
        wrap.className = `bh-mod bh-mod--${b.widthMode || 'bleed'}`;
        bindSelectableModule(wrap, b.id);

        const bar = document.createElement('div');
        bar.className = 'bhe-modbar';

        if (b.type === 'image' || b.type === 'video') {
          const isCov = state.coverUrl === b.url;
          const covBtn = document.createElement('button');
          covBtn.type = 'button';
          covBtn.className = 'bhe-tbtn' + (isCov ? ' is-active' : '');
          covBtn.textContent = isCov ? '★ Cover' : 'Set Cover';
          covBtn.addEventListener('click', () => {
            state.coverUrl = b.url;
            state.coverType = b.type;
            state.coverAspect = b.aspect || null;
            renderStage();
            renderDockCoverPreview();
            setStatus('Set as project cover!');
          });
          bar.appendChild(covBtn);

          const repLbl = document.createElement('label');
          repLbl.className = 'bhe-tbtn';
          repLbl.textContent = '↻ Replace';
          const repInp = document.createElement('input');
          repInp.type = 'file';
          repInp.accept = 'image/*,video/*';
          repInp.addEventListener('change', async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              setStatus('Replacing media…', 'busy');
              const out = await uploadMediaFile(f, (pct) => setStatus(`Uploading ${pct}%…`, 'busy'));
              b.url = out.url;
              b.type = f.type.startsWith('video/') || isVideoUrl(out.url) ? 'video' : 'image';
              b.aspect = out.aspect || null;
              setStatus('Media replaced!');
              renderStage();
              renderDockCoverPreview();
            } catch (err) {
              setStatus(err.message || 'Replace failed.', 'err');
            }
          });
          repLbl.appendChild(repInp);
          bar.appendChild(repLbl);
        }

        if (b.type === 'video') {
          const loopBtn = document.createElement('button');
          loopBtn.type = 'button';
          loopBtn.className = 'bhe-tbtn' + (b.loopVideo ? ' is-active' : '');
          loopBtn.textContent = b.loopVideo ? '∞ Loop Motion' : '🎬 Player Controls';
          loopBtn.title = 'Switch between sound player controls vs seamless muted motion loop';
          loopBtn.addEventListener('click', () => {
            b.loopVideo = !b.loopVideo;
            renderStage();
          });
          bar.appendChild(loopBtn);
        }

        bar.appendChild(buildWidthButtons(b));
        bar.appendChild(buildCommonOrderButtons(idx));
        wrap.appendChild(bar);

        const embedUrl = getEmbedUrl(b.url);
        if (b.type === 'embed' || embedUrl) {
          const eb = document.createElement('div');
          eb.className = 'bh-embed';
          const f = document.createElement('iframe');
          f.src = embedUrl || b.url;
          f.allowFullscreen = true;
          eb.appendChild(f);
          wrap.appendChild(eb);
        } else if (b.type === 'video' || isVideoUrl(b.url)) {
          const media = document.createElement('div');
          media.className = 'bh-media' + (b.loopVideo ? ' bh-media--loop' : '');
          const v = document.createElement('video');
          v.playsInline = true;
          v.setAttribute('playsinline', '');
          v.setAttribute('webkit-playsinline', '');
          const poster = deriveVideoPoster(b.url);
          if (poster) v.poster = poster;
          v.src = normalizeVideoUrl(b.url);
          attachVideoCompatibilityGuard(v, b.url);
          v.addEventListener('playing', () => v.removeAttribute('poster'), { once: true });
          if (b.loopVideo) {
            v.muted = true;
            v.loop = true;
            v.autoplay = true;
            v.play().catch(() => {});
          } else {
            v.controls = true;
            v.preload = 'metadata';
          }
          media.appendChild(v);
          wrap.appendChild(media);
        } else {
          const media = document.createElement('div');
          media.className = 'bh-media';
          const img = document.createElement('img');
          img.src = b.url;
          img.alt = b.caption || state.title || '';
          media.appendChild(img);
          wrap.appendChild(media);
        }

        const capInp = document.createElement('input');
        capInp.className = 'bhe-cap-inp';
        capInp.placeholder = 'Click to add caption (optional)…';
        capInp.value = b.caption || '';
        capInp.addEventListener('input', () => { b.caption = capInp.value; });
        wrap.appendChild(capInp);

        stream.appendChild(wrap);
        stream.appendChild(buildInsertStrip(idx + 1, idx === state.blocks.length - 1));
      });

      stage.appendChild(stream);
      canvasWrap.appendChild(stage);
    }

    // ---- Render Right Sticky Behance Dock ----
    function renderDockCoverPreview() {
      const box = dock.querySelector('[data-cover-preview]');
      if (!box) return;
      box.innerHTML = '';
      const first = resolveFirstMedia();
      const url = state.coverUrl || first?.url || '';
      const type = state.coverUrl ? (state.coverType || (isVideoUrl(state.coverUrl) ? 'video' : 'image')) : (first?.type || 'image');
      if (!url) {
        box.textContent = 'Auto-uses 1st visual';
        return;
      }
      if (type === 'video' || isVideoUrl(url)) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        const poster = deriveVideoPoster(url);
        if (poster) v.poster = poster;
        v.src = normalizeVideoUrl(url);
        box.appendChild(v);
      } else {
        const img = document.createElement('img');
        img.src = url;
        img.alt = 'Cover';
        box.appendChild(img);
      }
    }

    function renderDock() {
      dock.innerHTML = '';

      const tabs = document.createElement('div');
      tabs.className = 'bhe__dtabs';
      [
        { k: 'add', l: '+ Content' },
        { k: 'styles', l: 'Styles' },
        { k: 'settings', l: 'Settings' }
      ].forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bhe__dtab' + (state.activeDockTab === t.k ? ' is-active' : '');
        b.textContent = t.l;
        b.addEventListener('click', () => {
          state.activeDockTab = t.k;
          renderDock();
        });
        tabs.appendChild(b);
      });
      dock.appendChild(tabs);

      // ---- TAB 1: ADD CONTENT ----
      const pAdd = document.createElement('div');
      pAdd.className = 'bhe__dpanel';
      pAdd.hidden = state.activeDockTab !== 'add';

      const lblAdd = document.createElement('div');
      lblAdd.className = 'bhe__dlabel';
      lblAdd.textContent = 'Add Module to Canvas';
      pAdd.appendChild(lblAdd);

      const tiles = document.createElement('div');
      tiles.className = 'bhe-tiles';

      // Tile: Image / Video
      const tMedia = document.createElement('label');
      tMedia.className = 'bhe-tile';
      tMedia.innerHTML = `<span class="bhe-tile__ico">🖼</span><span>Image / Video</span>`;
      const inpMedia = document.createElement('input');
      inpMedia.type = 'file';
      inpMedia.accept = 'image/*,video/*';
      inpMedia.multiple = true;
      inpMedia.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, state.blocks.length, false));
      tMedia.appendChild(inpMedia);

      // Tile: Photo Grid
      const tGrid = document.createElement('label');
      tGrid.className = 'bhe-tile';
      tGrid.innerHTML = `<span class="bhe-tile__ico">⊞</span><span>Photo Grid</span>`;
      const inpGrid = document.createElement('input');
      inpGrid.type = 'file';
      inpGrid.accept = 'image/*,video/*';
      inpGrid.multiple = true;
      inpGrid.addEventListener('change', (e) => handleUploadMediaAt(e.target.files, state.blocks.length, true));
      tGrid.appendChild(inpGrid);

      // Tile: Heading
      const tHead = document.createElement('button');
      tHead.type = 'button';
      tHead.className = 'bhe-tile';
      tHead.innerHTML = `<span class="bhe-tile__ico">H</span><span>Heading</span>`;
      tHead.addEventListener('click', () => insertTextAt(state.blocks.length, 'h2'));

      // Tile: Rich Text
      const tText = document.createElement('button');
      tText.type = 'button';
      tText.className = 'bhe-tile';
      tText.innerHTML = `<span class="bhe-tile__ico">T</span><span>Paragraph</span>`;
      tText.addEventListener('click', () => insertTextAt(state.blocks.length, 'body'));

      // Tile: Embed
      const tEmb = document.createElement('button');
      tEmb.type = 'button';
      tEmb.className = 'bhe-tile';
      tEmb.innerHTML = `<span class="bhe-tile__ico">&lt;/&gt;</span><span>Embed / Link</span>`;
      tEmb.addEventListener('click', () => {
        state.embedTargetIdx = state.blocks.length;
        embedBox.hidden = false;
        embedInp.focus();
      });

      // Tile: Spacer
      const tSpc = document.createElement('button');
      tSpc.type = 'button';
      tSpc.className = 'bhe-tile';
      tSpc.innerHTML = `<span class="bhe-tile__ico">↕</span><span>Spacer / Line</span>`;
      tSpc.addEventListener('click', () => {
        const selIdx = state.selectedBlockId
          ? state.blocks.findIndex((blk) => blk.id === state.selectedBlockId)
          : -1;
        insertSpacerAt(selIdx >= 0 ? selIdx + 1 : state.blocks.length);
      });

      tiles.append(tMedia, tGrid, tHead, tText, tEmb, tSpc);
      pAdd.appendChild(tiles);

      // Embed URL Adder Popbox
      const embedBox = document.createElement('div');
      embedBox.className = 'bhe-popbox';
      embedBox.dataset.embedBox = '1';
      embedBox.hidden = state.embedTargetIdx === null;

      const embedInp = document.createElement('input');
      embedInp.dataset.embedInp = '1';
      embedInp.placeholder = 'Paste YouTube, Vimeo, Figma, Loom, MP4, or image URL…';

      const embedBtns = document.createElement('div');
      embedBtns.style.cssText = 'display:flex;gap:6px;';
      const addUrlBtn = document.createElement('button');
      addUrlBtn.type = 'button';
      addUrlBtn.className = 'btn btn--primary';
      addUrlBtn.style.cssText = 'padding:7px 13px;font-size:12px;flex:1;';
      addUrlBtn.textContent = 'Insert URL';
      addUrlBtn.addEventListener('click', () => {
        const u = embedInp.value.trim();
        if (!u) return;
        const type = getEmbedUrl(u) ? 'embed' : (isVideoUrl(u) ? 'video' : 'image');
        const idx = state.embedTargetIdx !== null ? state.embedTargetIdx : state.blocks.length;
        state.blocks.splice(idx, 0, normalizeBlock({ id: uid(), type, url: u, widthMode: 'bleed' }));
        embedInp.value = '';
        state.embedTargetIdx = null;
        state.openInsertIdx = null;
        embedBox.hidden = true;
        renderStage();
      });
      const cancelUrlBtn = document.createElement('button');
      cancelUrlBtn.type = 'button';
      cancelUrlBtn.className = 'btn btn--ghost';
      cancelUrlBtn.style.cssText = 'padding:7px 12px;font-size:12px;';
      cancelUrlBtn.textContent = 'Cancel';
      cancelUrlBtn.addEventListener('click', () => {
        state.embedTargetIdx = null;
        embedBox.hidden = true;
      });
      embedBtns.append(addUrlBtn, cancelUrlBtn);
      embedBox.append(embedInp, embedBtns);
      pAdd.appendChild(embedBox);

      const tip = document.createElement('p');
      tip.style.cssText = 'margin:4px 0 0;font-size:12px;line-height:1.55;color:rgba(244,238,236,.52);';
      tip.innerHTML = 'Tip: Hover <strong>between any two blocks</strong> on the canvas to click <strong>+</strong> and insert content right in that exact spot.';
      pAdd.appendChild(tip);

      // ---- TAB 2: STYLES (Behance Background & Spacing) ----
      const pStyles = document.createElement('div');
      pStyles.className = 'bhe__dpanel';
      pStyles.hidden = state.activeDockTab !== 'styles';

      const bgLbl = document.createElement('div');
      bgLbl.className = 'bhe__dlabel';
      bgLbl.textContent = 'Canvas Background Color';
      pStyles.appendChild(bgLbl);

      const swatches = document.createElement('div');
      swatches.className = 'bhe-swatches';
      BG_SWATCHES.forEach((sw) => {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'bhe-swatch' + (state.style.bgColor.toLowerCase() === sw.hex.toLowerCase() ? ' is-active' : '');
        sb.style.background = sw.hex;
        sb.title = sw.label;
        sb.addEventListener('click', () => {
          state.style.bgColor = sw.hex;
          renderDock();
          renderStage();
        });
        swatches.appendChild(sb);
      });

      const customColor = document.createElement('input');
      customColor.type = 'color';
      customColor.className = 'bhe-color-pick';
      customColor.title = 'Custom hex background';
      customColor.value = state.style.bgColor;
      customColor.addEventListener('input', () => {
        state.style.bgColor = customColor.value;
        renderStage();
      });
      swatches.appendChild(customColor);
      pStyles.appendChild(swatches);

      // Spacing Slider (0px seamless stitch -> 80px)
      const gapRow = document.createElement('div');
      gapRow.className = 'bhe-range-row';
      gapRow.style.marginTop = '8px';
      const gapHead = document.createElement('div');
      gapHead.className = 'bhe-range-head';
      const gapVal = document.createElement('strong');
      gapVal.textContent = state.style.blockGap === 0 ? '0px (Seamless Stitch)' : `${state.style.blockGap}px`;
      gapHead.innerHTML = '<span>Module Spacing</span>';
      gapHead.appendChild(gapVal);

      const gapRange = document.createElement('input');
      gapRange.type = 'range';
      gapRange.min = '0';
      gapRange.max = '80';
      gapRange.step = '4';
      gapRange.value = String(state.style.blockGap);
      gapRange.addEventListener('input', () => {
        state.style.blockGap = Number(gapRange.value);
        gapVal.textContent = state.style.blockGap === 0 ? '0px (Seamless Stitch)' : `${state.style.blockGap}px`;
        const stg = canvasWrap.querySelector('.bh-stage');
        if (stg) stg.style.setProperty('--bh-gap', `${state.style.blockGap}px`);
      });
      gapRow.append(gapHead, gapRange);
      pStyles.appendChild(gapRow);

      // Show Intro Toggle
      const introChkLbl = document.createElement('label');
      introChkLbl.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:12.5px;color:#d6c9c7;cursor:pointer;margin-top:6px;';
      const introChk = document.createElement('input');
      introChk.type = 'checkbox';
      introChk.checked = state.style.showIntro;
      introChk.style.accentColor = '#ff2d1e';
      introChk.addEventListener('change', () => {
        state.style.showIntro = introChk.checked;
        renderStage();
      });
      introChkLbl.append(introChk, document.createTextNode('Show summary & tags banner above visuals'));
      pStyles.appendChild(introChkLbl);

      // ---- TAB 3: PROJECT SETTINGS & COVER ----
      const pSet = document.createElement('div');
      pSet.className = 'bhe__dpanel';
      pSet.hidden = state.activeDockTab !== 'settings';

      // Cover Card
      const covCard = document.createElement('div');
      covCard.className = 'bhe-cover-card';
      const covHead = document.createElement('div');
      covHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;color:#fff;';
      covHead.textContent = 'Portfolio Cover (Retains True Ratio)';
      const covPrev = document.createElement('div');
      covPrev.className = 'bhe-cover-preview';
      covPrev.dataset.coverPreview = '1';

      const covBtns = document.createElement('div');
      covBtns.style.cssText = 'display:flex;gap:6px;';
      const upCovLbl = document.createElement('label');
      upCovLbl.className = 'bhe-tbtn is-active';
      upCovLbl.style.flex = '1';
      upCovLbl.style.textAlign = 'center';
      upCovLbl.textContent = 'Upload Custom Cover';
      const upCovInp = document.createElement('input');
      upCovInp.type = 'file';
      upCovInp.accept = 'image/*,video/*';
      upCovInp.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          setStatus('Uploading cover…', 'busy');
          const out = await uploadMediaFile(f, (pct) => setStatus(`Cover ${pct}%…`, 'busy'));
          state.coverUrl = out.url;
          state.coverType = f.type.startsWith('video/') || isVideoUrl(out.url) ? 'video' : 'image';
          state.coverAspect = out.aspect || null;
          setStatus('Custom cover uploaded!');
          renderDockCoverPreview();
          renderStage();
        } catch (err) {
          setStatus(err.message || 'Cover upload failed.', 'err');
        }
      });
      upCovLbl.appendChild(upCovInp);

      const autoCovBtn = document.createElement('button');
      autoCovBtn.type = 'button';
      autoCovBtn.className = 'bhe-tbtn';
      autoCovBtn.textContent = 'Auto (1st)';
      autoCovBtn.addEventListener('click', () => {
        state.coverUrl = '';
        state.coverType = '';
        state.coverAspect = null;
        renderDockCoverPreview();
        renderStage();
      });
      covBtns.append(upCovLbl, autoCovBtn);
      covCard.append(covHead, covPrev, covBtns);
      pSet.appendChild(covCard);

      const mkField = (label, el) => {
        const l = document.createElement('label');
        l.className = 'bhe-field';
        l.textContent = label;
        l.appendChild(el);
        pSet.appendChild(l);
      };

      const fTitle = document.createElement('input');
      fTitle.dataset.dockTitle = '1';
      fTitle.value = state.title;
      fTitle.addEventListener('input', () => {
        state.title = fTitle.value;
        titleInp.value = state.title;
      });
      mkField('Project Title *', fTitle);

      const fCat = document.createElement('select');
      if (state.category === 'Data Analysis') state.category = 'Data Analytics';
      CATEGORIES.forEach((c) => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c;
        if (state.category === c) o.selected = true;
        fCat.appendChild(o);
      });
      fCat.addEventListener('change', () => { state.category = fCat.value; });
      mkField('Service Category', fCat);

      const fClient = document.createElement('input');
      fClient.value = state.client;
      fClient.placeholder = 'e.g. Kolade Foundation';
      fClient.addEventListener('input', () => { state.client = fClient.value; });
      mkField('Client / Brand (optional)', fClient);

      const fYear = document.createElement('input');
      fYear.value = state.year;
      fYear.placeholder = 'e.g. 2026';
      fYear.addEventListener('input', () => { state.year = fYear.value; });
      mkField('Year (optional)', fYear);

      const fSummary = document.createElement('textarea');
      fSummary.rows = 3;
      fSummary.value = state.summary;
      fSummary.placeholder = 'Short project overview…';
      fSummary.addEventListener('input', () => {
        state.summary = fSummary.value;
        renderStage();
      });
      mkField('Overview Summary (optional)', fSummary);

      const fTags = document.createElement('input');
      fTags.value = state.tagsStr;
      fTags.placeholder = 'Identity, Motion, Strategy';
      fTags.addEventListener('input', () => {
        state.tagsStr = fTags.value;
        renderStage();
      });
      mkField('Tags (comma-separated)', fTags);

      const fExt = document.createElement('input');
      fExt.value = state.externalUrl;
      fExt.placeholder = 'https://…';
      fExt.addEventListener('input', () => { state.externalUrl = fExt.value; });
      mkField('Live Project URL (optional)', fExt);

      if (isExisting) {
        const delProjBtn = document.createElement('button');
        delProjBtn.type = 'button';
        delProjBtn.className = 'bhe-tbtn bhe-tbtn--danger';
        delProjBtn.style.cssText = 'padding:10px;margin-top:8px;text-align:center;';
        delProjBtn.textContent = '🗑 Delete Entire Project';
        delProjBtn.addEventListener('click', async () => {
          if (!confirm(`Delete project "${state.title || 'Untitled'}" permanently?`)) return;
          try {
            await apiJson(`/api/projects/${state.id}`, { method: 'DELETE' });
            if (typeof callbacks.onDeleted === 'function') callbacks.onDeleted(state.id);
          } catch (err) {
            setStatus(err.message || 'Delete failed.', 'err');
          }
        });
        pSet.appendChild(delProjBtn);
      }

      dock.append(pAdd, pStyles, pSet);
      renderDockCoverPreview();
    }

    function buildPayload() {
      const first = resolveFirstMedia();
      const coverUrl = state.coverUrl.trim() || first?.url || '';
      const coverType = state.coverUrl.trim()
        ? (state.coverType || (isVideoUrl(coverUrl) ? 'video' : 'image'))
        : (first?.type || 'image');

      let coverAspect = state.coverAspect;
      if (!state.coverUrl.trim() && first?.aspect) {
        coverAspect = first.aspect;
      }

      return {
        title: state.title.trim(),
        category: state.category,
        client: state.client.trim(),
        year: state.year.trim(),
        externalUrl: state.externalUrl.trim(),
        tags: state.tagsStr.split(',').map((t) => t.trim()).filter(Boolean),
        summary: state.summary.trim(),
        coverUrl,
        coverType,
        coverAspect: coverAspect || null,
        style: { ...state.style },
        blocks: state.blocks
      };
    }

    async function saveProject() {
      if (!state.title.trim()) {
        setStatus('Please enter a project title first.', 'err');
        titleInp.focus();
        return;
      }
      const payload = buildPayload();
      saveBtn.disabled = true;
      setStatus('Saving to live site…', 'busy');
      try {
        let saved;
        if (state.id) {
          saved = await apiJson(`/api/projects/${state.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
        } else {
          saved = await apiJson('/api/projects', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          state.id = saved.id;
        }
        setStatus('Saved & Live ✓');
        if (typeof callbacks.onSaved === 'function') {
          callbacks.onSaved(saved, !isExisting);
        }
      } catch (err) {
        setStatus(err.message || 'Save failed.', 'err');
      } finally {
        saveBtn.disabled = false;
      }
    }

    renderDock();
    renderStage();
  }

  window.BehanceStudio = {
    renderCaseStudy,
    mountEditor,
    uploadMediaFile,
    probeFileAspect
  };
})();
