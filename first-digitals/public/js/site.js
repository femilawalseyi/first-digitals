// First Digitals — consumer site behavior
(async function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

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

  function toH264FallbackUrl(raw) {
    if (!raw) return '';
    const u = raw.trim();
    const m = u.match(/^(https?:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(?:[^/]+\/)*?(v\d+\/.+?)\.[a-z0-9]+(\?.*)?$/i);
    if (m) return `${m[1]}vc_h264,ac_aac/${m[2]}.mp4${m[3] || ''}`;
    return '';
  }

  // Automatically switches to universal 8-bit H.264 MP4 on mobile if an uploaded
  // HEVC / 10-bit / .mov video decodes audio-only (videoWidth === 0) or errors.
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
      if (wantsPlay) {
        v.play().catch(() => {});
      }
    };

    v.addEventListener('loadedmetadata', () => {
      if (v.videoWidth === 0 || v.videoHeight === 0) tryFallback();
    });
    v.addEventListener('timeupdate', () => {
      if (v.currentTime > 0.15 && (v.videoWidth === 0 || v.videoHeight === 0)) tryFallback();
    });
    v.addEventListener('error', tryFallback);
  }

  // Manage background loop videos so mobile hardware video decoders are never exhausted
  const visibleLoopVideos = new Set();
  const loopVideoObserver = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((entries) => {
        entries.forEach((ent) => {
          const vid = ent.target;
          if (ent.isIntersecting) {
            visibleLoopVideos.add(vid);
            if (!isForegroundVideoActive()) vid.play().catch(() => {});
          } else {
            visibleLoopVideos.delete(vid);
            try { vid.pause(); } catch (_) {}
          }
        });
      }, { rootMargin: '120px 0px' })
    : null;

  function observeLoopVideo(v) {
    if (!v) return;
    if (loopVideoObserver) loopVideoObserver.observe(v);
    else visibleLoopVideos.add(v);
  }

  function isForegroundVideoActive() {
    if (document.body.classList.contains('modal-open')) return true;
    return $$('video').some((v) => !v.muted && !v.paused && !v.ended);
  }

  function pauseAmbientForSoundVideo(activeVideo) {
    $$('video').forEach((other) => {
      if (other !== activeVideo) {
        try { other.pause(); } catch (_) {}
      }
    });
  }

  function resumeAmbientVideosIfIdle() {
    if (isForegroundVideoActive()) return;
    const hv = $('#heroVideo');
    if (hv && hv.src) hv.play().catch(() => {});
    visibleLoopVideos.forEach((lv) => {
      if (lv.isConnected) lv.play().catch(() => {});
    });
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

  function renderIntroVideo(url, hideWhenEmpty) {
    const wrap = $('#aboutMediaWrap');
    const inner = $('.about__inner');
    const mediaBox = wrap?.querySelector('.about__media');
    const box = $('#aboutVideo');
    const status = $('#aboutVideoStatus');
    if (!box || !wrap) return;

    box.classList.remove('is-playing');
    mediaBox?.classList.remove('has-playing-video');

    const clean = (url || '').trim();
    if (!clean) {
      if (hideWhenEmpty) {
        wrap.hidden = true;
        inner?.classList.add('is-no-video');
      } else {
        wrap.hidden = false;
        inner?.classList.remove('is-no-video');
        if (status) status.textContent = 'Brand reel';
      }
      return;
    }

    wrap.hidden = false;
    inner?.classList.remove('is-no-video');
    if (status) status.textContent = 'Watch with sound';
    box.innerHTML = '';

    const embed = getEmbedUrl(clean);
    if (embed) {
      const f = document.createElement('iframe');
      f.src = embed;
      f.title = 'First Digitals Introduction Video';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      box.appendChild(f);
      return;
    }

    const v = document.createElement('video');
    v.controls = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.preload = 'metadata';
    v.src = normalizeVideoUrl(clean);
    attachVideoCompatibilityGuard(v, clean);

    const poster = deriveVideoPoster(clean);
    let posterImg = null;
    if (poster) {
      posterImg = document.createElement('img');
      posterImg.className = 'about__video-poster';
      posterImg.src = poster;
      posterImg.alt = 'Introduction video thumbnail';
      posterImg.loading = 'lazy';
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'about__play-overlay';
    btn.setAttribute('aria-label', 'Play introduction video');
    btn.innerHTML = `
      <span class="about__play-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
      </span>
    `;

    const activatePlayback = () => {
      v.dataset.wantsPlay = '1';
      pauseAmbientForSoundVideo(v);
      mediaBox?.classList.add('has-playing-video');
      box.classList.add('is-playing');
      btn.classList.add('is-playing');
      btn.hidden = true;
      if (posterImg) posterImg.hidden = true;
    };

    btn.addEventListener('click', () => {
      activatePlayback();
      v.play().catch(() => {});
    });
    v.addEventListener('play', activatePlayback);
    v.addEventListener('pause', () => {
      setTimeout(resumeAmbientVideosIfIdle, 80);
    });
    v.addEventListener('ended', () => {
      v.dataset.wantsPlay = '0';
      box.classList.remove('is-playing');
      btn.classList.remove('is-playing');
      btn.hidden = false;
      if (posterImg) posterImg.hidden = false;
      mediaBox?.classList.remove('has-playing-video');
      resumeAmbientVideosIfIdle();
    });

    box.appendChild(v);
    if (posterImg) box.appendChild(posterImg);
    box.appendChild(btn);
  }

  // ---- load settings (tagline, video, contact) ----
  let siteSettings = {};
  try {
    const res = await fetch('/api/settings');
    const s = await res.json();
    siteSettings = s || {};
    if (s.agencyName && s.tagline && document.body?.dataset.keepTitle !== 'true') {
      document.title = `${s.agencyName} | ${s.tagline}`.trim();
    }
    if (s.heroVideoUrl) {
      const v = $('#heroVideo');
      if (v) {
        const markReady = () => v.classList.add('is-ready');
        v.muted = true;
        v.defaultMuted = true;
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        ['loadedmetadata', 'loadeddata', 'canplay', 'playing'].forEach((ev) => {
          v.addEventListener(ev, markReady, { once: true });
        });
        let heroSrc = normalizeVideoUrl(s.heroVideoUrl);
        if (/^\/uploads\/hero\.mp4(\?.*)?$/i.test(heroSrc)) {
          heroSrc = '/uploads/hero.mp4?v=44';
          v.classList.remove('hero__video--ext-crop');
        } else {
          v.classList.add('hero__video--ext-crop');
        }
        v.src = heroSrc;
        v.load();
        v.play().catch(() => {});
      }
    }
        renderIntroVideo(s.introVideoUrl, true);

    // Sync contact channels from settings (including multiple WhatsApp, Email/Gmail & Phone entries)
    document.querySelectorAll('.cchan--extra').forEach((el) => el.remove());

    const insertAfterAnchor = (anchor, newEl) => {
      if (!anchor || !anchor.parentNode) return newEl;
      anchor.parentNode.insertBefore(newEl, anchor.nextSibling);
      return newEl;
    };

    if (s.whatsapp) {
      const waDigits = s.whatsapp.replace(/[^\d]/g, '');
      const waEl = $('#chanWhatsapp');
      const waVal = $('#valWhatsapp');
      if (waEl && waDigits) waEl.href = `https://wa.me/${waDigits}`;
      if (waVal) waVal.textContent = s.whatsapp;
    }
    if (Array.isArray(s.extraWhatsapps)) {
      let anchor = $('#chanWhatsapp');
      s.extraWhatsapps.forEach((raw) => {
        const val = typeof raw === 'string' ? raw.trim() : '';
        const digits = val.replace(/[^\d]/g, '');
        if (!val || !digits || !anchor) return;
        const a = document.createElement('a');
        a.className = 'cchan cchan--extra';
        a.href = `https://wa.me/${digits}`;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const lbl = document.createElement('span');
        lbl.className = 'cchan__label';
        lbl.textContent = 'WhatsApp';
        const vSpan = document.createElement('span');
        vSpan.className = 'cchan__val';
        vSpan.textContent = `${val} ↗`;
        a.append(lbl, vSpan);
        anchor = insertAfterAnchor(anchor, a);
      });
    }

    if (s.email) {
      const emEl = $('#chanEmail');
      const emVal = $('#valEmail');
      if (emEl) emEl.href = `mailto:${s.email}`;
      if (emVal) emVal.textContent = s.email;
    }
    if (Array.isArray(s.extraEmails)) {
      let anchor = $('#chanEmail');
      s.extraEmails.forEach((raw) => {
        const val = typeof raw === 'string' ? raw.trim() : '';
        if (!val || !anchor) return;
        const a = document.createElement('a');
        a.className = 'cchan cchan--extra';
        a.href = `mailto:${val}`;
        const lbl = document.createElement('span');
        lbl.className = 'cchan__label';
        lbl.textContent = 'Email';
        const vSpan = document.createElement('span');
        vSpan.className = 'cchan__val';
        vSpan.textContent = val;
        a.append(lbl, vSpan);
        anchor = insertAfterAnchor(anchor, a);
      });
    }

    if (s.phone) {
      const phEl = $('#chanPhone');
      const phVal = $('#valPhone');
      if (phEl) phEl.href = `tel:${s.phone.replace(/\s+/g, '')}`;
      if (phVal) phVal.textContent = s.phone;
    }
    if (Array.isArray(s.extraPhones)) {
      let anchor = $('#chanPhone');
      s.extraPhones.forEach((raw) => {
        const val = typeof raw === 'string' ? raw.trim() : '';
        if (!val || !anchor) return;
        const a = document.createElement('a');
        a.className = 'cchan cchan--extra';
        a.href = `tel:${val.replace(/\s+/g, '')}`;
        const lbl = document.createElement('span');
        lbl.className = 'cchan__label';
        lbl.textContent = 'Phone';
        const vSpan = document.createElement('span');
        vSpan.className = 'cchan__val';
        vSpan.textContent = val;
        a.append(lbl, vSpan);
        anchor = insertAfterAnchor(anchor, a);
      });
    }

    if (s.address && s.address.trim()) {
      const adEl = $('#chanAddress');
      const adVal = $('#valAddress');
      if (adVal) adVal.textContent = s.address.trim();
      if (adEl) adEl.hidden = false;
    }
  } catch (e) { /* settings optional */ }

  // ---- Portfolio / Work feed (Adaptive Aspect-Ratio Masonry) + Behance Lightbox ----
  let allProjects = [];
  let activeCategory = 'All';
  let currentProjectIndex = -1;
  const coverAspects = new Map();
  let activeCardMap = new Map();
  let masonryPackTimer = 0;

  function resolveCover(p) {
    if (p.coverUrl && p.coverUrl.trim()) {
      const u = p.coverUrl.trim();
      return {
        url: u,
        type: p.coverType || (isVideoUrl(u) ? 'video' : 'image'),
        aspect: Number(p.coverAspect) > 0 ? Number(p.coverAspect) : null
      };
    }
    const blocks = Array.isArray(p.blocks) ? p.blocks : [];
    for (const b of blocks) {
      if ((b.type === 'image' || b.type === 'video') && b.url) {
        return {
          url: b.url,
          type: b.type,
          aspect: Number(b.aspect) > 0 ? Number(b.aspect) : (Number(p.coverAspect) > 0 ? Number(p.coverAspect) : null)
        };
      }
      if (b.type === 'grid' && Array.isArray(b.items) && b.items.length && b.items[0].url) {
        const it = b.items[0];
        return {
          url: it.url,
          type: it.type || (isVideoUrl(it.url) ? 'video' : 'image'),
          aspect: Number(it.aspect) > 0 ? Number(it.aspect) : (Number(p.coverAspect) > 0 ? Number(p.coverAspect) : null)
        };
      }
    }
    return null;
  }

  function normalizeCategoryName(cat) {
    const c = String(cat || '').trim();
    if (/^data\s+analysis$/i.test(c)) return 'Data Analytics';
    return c;
  }

  function getFilteredProjects() {
    if (activeCategory === 'All') return allProjects;
    const target = normalizeCategoryName(activeCategory).toLowerCase();
    return allProjects.filter((p) => {
      if (normalizeCategoryName(p.category).toLowerCase() === target) return true;
      if (Array.isArray(p.tags)) {
        return p.tags.some((t) => normalizeCategoryName(t).toLowerCase() === target);
      }
      return false;
    });
  }

  function renderWorkFilters() {
    const bar = $('#workFilters');
    if (!bar) return;
    if (!allProjects.length) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    const cats = new Set();
    allProjects.forEach((p) => {
      const norm = normalizeCategoryName(p.category);
      if (norm) cats.add(norm);
    });
    if (cats.size <= 1 && allProjects.length < 2) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.innerHTML = '';
    ['All', ...cats].forEach((cat) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wfilter' + (cat === activeCategory ? ' is-active' : '');
      b.textContent = cat;
      b.addEventListener('click', () => {
        activeCategory = cat;
        renderWorkFilters();
        renderWorkGrid();
      });
      bar.appendChild(b);
    });
  }

  function getMasonryColCount(itemCount) {
    const w = window.innerWidth || 1200;
    if (itemCount <= 1) return 1;
    // Phones & tablets: two projects per row so the portfolio doesn't take excessive space
    if (w < 980 || itemCount === 2) return 2;
    return 3;
  }

  window.__fdRepackWork = () => scheduleMasonryPack();

  function scheduleMasonryPack() {
    if (masonryPackTimer) return;
    masonryPackTimer = requestAnimationFrame(() => {
      masonryPackTimer = 0;
      packWorkMasonry();
    });
  }

  function recordAspect(projId, w, h, stageEl, clearPlaceholder) {
    if (!(w > 0 && h > 0)) return;
    const ratio = w / h;
    const prev = coverAspects.get(projId);
    coverAspects.set(projId, ratio);
    if (stageEl) {
      stageEl.style.aspectRatio = clearPlaceholder ? '' : String(ratio);
    }
    if (!prev || Math.abs(prev - ratio) > 0.025) {
      scheduleMasonryPack();
    }
  }

  function buildProjectCard(p) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'pcard';
    card.dataset.pid = p.id;
    card.setAttribute('aria-label', `Open project ${p.title || 'Untitled'}`);

    const stage = document.createElement('div');
    stage.className = 'pcard__stage';

    const cover = resolveCover(p);
    const initialAspect = coverAspects.get(p.id) || cover?.aspect || null;
    if (initialAspect) {
      coverAspects.set(p.id, initialAspect);
      stage.style.aspectRatio = String(initialAspect);
    } else if (cover) {
      stage.style.aspectRatio = '4 / 5';
    }

    if (cover && cover.type === 'video') {
      const v = document.createElement('video');
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      v.preload = 'metadata';
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      const poster = deriveVideoPoster(cover.url);
      if (poster) {
        v.poster = poster;
        if (!initialAspect) {
          const probe = new Image();
          probe.onload = () => {
            if (!v.videoWidth) recordAspect(p.id, probe.naturalWidth, probe.naturalHeight, stage, false);
          };
          probe.src = poster;
        }
      }
      v.addEventListener('loadedmetadata', () => {
        recordAspect(p.id, v.videoWidth, v.videoHeight, stage, true);
      });
      v.src = normalizeVideoUrl(cover.url);
      attachVideoCompatibilityGuard(v, cover.url);
      stage.appendChild(v);

      observeLoopVideo(v);
    } else if (cover && cover.url) {
      const img = document.createElement('img');
      img.alt = p.title || 'Project cover';
      img.loading = 'lazy';
      img.addEventListener('load', () => {
        recordAspect(p.id, img.naturalWidth, img.naturalHeight, stage, true);
      });
      img.src = cover.url;
      if (img.complete && img.naturalWidth > 0) {
        recordAspect(p.id, img.naturalWidth, img.naturalHeight, stage, true);
      }
      stage.appendChild(img);
    } else {
      stage.style.aspectRatio = '';
      const fb = document.createElement('div');
      fb.className = 'pcard__fallback';
      fb.textContent = p.title || 'First Digitals';
      stage.appendChild(fb);
    }

    const badges = document.createElement('div');
    badges.className = 'pcard__badges';
    if (p.category) {
      const pill = document.createElement('span');
      pill.className = 'pcard__pill';
      pill.textContent = normalizeCategoryName(p.category);
      badges.appendChild(pill);
    } else {
      badges.appendChild(document.createElement('span'));
    }

    const mediaCount = Array.isArray(p.blocks) ? p.blocks.filter((b) => b.type !== 'text' && b.type !== 'spacer').length : 0;
    if (mediaCount > 1) {
      const cnt = document.createElement('span');
      cnt.className = 'pcard__count';
      cnt.textContent = `${mediaCount} visuals`;
      badges.appendChild(cnt);
    } else if (cover?.type === 'video') {
      const cnt = document.createElement('span');
      cnt.className = 'pcard__count';
      cnt.textContent = 'Video';
      badges.appendChild(cnt);
    }
    stage.appendChild(badges);

    const info = document.createElement('div');
    info.className = 'pcard__info';
    const meta = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'pcard__title';
    h3.textContent = p.title || 'Untitled Project';
    meta.appendChild(h3);

    const subParts = [p.client, p.year].filter(Boolean);
    if (subParts.length || p.summary) {
      const sub = document.createElement('p');
      sub.className = 'pcard__sub';
      sub.textContent = subParts.length ? subParts.join(' · ') : p.summary;
      meta.appendChild(sub);
    }

    const arrow = document.createElement('span');
    arrow.className = 'pcard__arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg>`;

    info.appendChild(meta);
    info.appendChild(arrow);

    card.appendChild(stage);
    card.appendChild(info);
    card.addEventListener('click', () => openProjectModal(p.id));
    return card;
  }

  function packWorkMasonry() {
    const grid = $('#workGrid');
    if (!grid || !activeCardMap.size) return;

    const list = getFilteredProjects();
    if (!list.length) return;

    const colCount = getMasonryColCount(list.length);
    grid.classList.toggle('work__grid--solo', list.length === 1);
    grid.classList.toggle('work__grid--duo', list.length === 2 && colCount === 2);

    if (list.length === 1 && (window.innerWidth || 1200) >= 640) {
      const r = coverAspects.get(list[0].id) || resolveCover(list[0])?.aspect || 1;
      grid.style.maxWidth = r < 0.92 ? '460px' : (r <= 1.18 ? '560px' : '820px');
    } else {
      grid.style.maxWidth = '';
    }

    // Ensure exact number of column containers
    let cols = Array.from(grid.querySelectorAll(':scope > .work__col'));
    while (cols.length < colCount) {
      const c = document.createElement('div');
      c.className = 'work__col';
      grid.appendChild(c);
      cols.push(c);
    }
    while (cols.length > colCount) {
      const extra = cols.pop();
      extra.remove();
    }

    // Shortest-column balanced assignment using true cover aspect ratios
    const colHeights = new Array(colCount).fill(0);
    const targetBuckets = Array.from({ length: colCount }, () => []);

    // Balance the VISIBLE cards first; cards tucked behind "See more" are appended afterwards,
    // so hidden cards never leave one column visibly shorter than the other.
    const isHiddenCard = (p) => {
      const c = activeCardMap.get(p.id);
      return !!(c && c.classList.contains('pcard--extra-hidden'));
    };
    const orderedList = list.filter((p) => !isHiddenCard(p)).concat(list.filter(isHiddenCard));

    orderedList.forEach((p) => {
      const card = activeCardMap.get(p.id);
      if (!card) return;

      let bestCol = 0;
      for (let c = 1; c < colCount; c++) {
        if (colHeights[c] < colHeights[bestCol] - 0.03) {
          bestCol = c;
        }
      }

      const rawAspect = coverAspects.get(p.id) || resolveCover(p)?.aspect || 1;
      const clampedAspect = Math.max(0.36, Math.min(3.0, rawAspect));
      colHeights[bestCol] += (1 / clampedAspect) + 0.24;
      targetBuckets[bestCol].push(card);
    });

    // Reconcile DOM cleanly without restarting video covers unless moved
    targetBuckets.forEach((bucket, colIdx) => {
      const colEl = cols[colIdx];
      bucket.forEach((card, posIdx) => {
        const currentAtPos = colEl.children[posIdx];
        if (currentAtPos !== card) {
          colEl.insertBefore(card, currentAtPos || null);
          const vid = card.querySelector('video');
          if (vid && vid.paused) vid.play().catch(() => {});
        }
      });
    });
  }

  function renderWorkGrid() {
    const grid = $('#workGrid');
    if (!grid) return;
    grid.innerHTML = '';
    grid.style.maxWidth = '';
    grid.classList.remove('work__grid--solo', 'work__grid--duo');
    activeCardMap = new Map();

    if (!allProjects.length) {
      const empty = document.createElement('div');
      empty.className = 'work__empty';
      const badge = document.createElement('div');
      badge.className = 'work__empty-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="3" width="18" height="18" rx="3"></rect>
          <circle cx="8.5" cy="8.5" r="1.5"></circle>
          <path d="M21 15l-5-5L5 21"></path>
        </svg>
      `;
      const h3 = document.createElement('h3');
      h3.textContent = grid.dataset.emptyHeading || 'Selected work curating soon';
      const p = document.createElement('p');
      p.textContent = grid.dataset.emptyBody || 'We are preparing our latest brand, motion, and digital case studies. Reach out below to request our private reel.';
      const a = document.createElement('a');
      a.className = 'btn btn--ghost';
      a.href = '#contact';
      a.textContent = grid.dataset.emptyCta || 'Request our reel';
      empty.append(badge, h3, p, a);
      grid.appendChild(empty);
      return;
    }

    const list = getFilteredProjects();
    list.forEach((p) => {
      activeCardMap.set(p.id, buildProjectCard(p));
    });
    packWorkMasonry();
  }

  function openProjectModal(id) {
    const idx = allProjects.findIndex((x) => x.id === id);
    if (idx < 0) return;
    currentProjectIndex = idx;
    const p = allProjects[idx];

    const modal = $('#projectModal');
    if (!modal) return;

    $('#pmCat').textContent = normalizeCategoryName(p.category) || 'Project';
    $('#pmTitle').textContent = p.title || 'Untitled Project';
    const subParts = [p.client, p.year].filter(Boolean);
    $('#pmClient').textContent = subParts.length ? `· ${subParts.join(' · ')}` : '';

    const ext = $('#pmExt');
    if (p.externalUrl && p.externalUrl.trim()) {
      ext.href = p.externalUrl.trim();
      ext.hidden = false;
    } else {
      ext.hidden = true;
    }

    const stream = $('#pmStream');
    stream.innerHTML = '';
    if (window.BehanceStudio) {
      window.BehanceStudio.renderCaseStudy(stream, p);
    }

    const nextBtn = $('#pmNext');
    if (allProjects.length > 1) {
      const nextP = allProjects[(idx + 1) % allProjects.length];
      nextBtn.textContent = `Next: ${nextP.title || 'Project'} `;
      nextBtn.insertAdjacentHTML('beforeend', '<span class="btn__arr" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg></span>');
      nextBtn.hidden = false;
    } else {
      nextBtn.hidden = true;
    }

    modal.hidden = false;
    document.body.classList.add('modal-open');
    pauseAmbientForSoundVideo($('#pmStream video'));
    modal.scrollTop = 0;
  }

  function closeProjectModal() {
    const modal = $('#projectModal');
    if (!modal || modal.hidden) return;
    $('#pmStream').innerHTML = ''; // stop any playing video/iframe
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    resumeAmbientVideosIfIdle();
  }

  $('#pmClose')?.addEventListener('click', closeProjectModal);
  $$('[data-close-modal]').forEach((el) => el.addEventListener('click', closeProjectModal));
  $('#pmNext')?.addEventListener('click', () => {
    if (!allProjects.length) return;
    const next = allProjects[(currentProjectIndex + 1) % allProjects.length];
    if (next) openProjectModal(next.id);
  });
  $('#pmCta')?.addEventListener('click', () => closeProjectModal());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProjectModal();
  });

  try {
    const res = await fetch('/api/projects');
    const list = await res.json();
    if (Array.isArray(list)) {
      const workGridNode = $('#workGrid');
      const relAttr = workGridNode?.dataset.relevantCategories || '';
      if (relAttr.trim()) {
        const allowed = new Set(relAttr.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
        allProjects = list.filter((p) => {
          const cat = String(p.category || '').trim().toLowerCase();
          if (allowed.has(cat)) return true;
          if (Array.isArray(p.tags)) {
            return p.tags.some((t) => allowed.has(String(t || '').trim().toLowerCase()));
          }
          return false;
        });
      } else {
        allProjects = list;
      }
    }
  } catch (e) { /* empty fallback */ }
  renderWorkFilters();
  renderWorkGrid();

  function deriveEmbedThumbnail(raw) {
    if (!raw) return '';
    const u = raw.trim();
    const yt = u.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (yt) return `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
    return deriveVideoPoster(u);
  }

  function getAutoplayEmbedUrl(embedUrl) {
    if (!embedUrl) return '';
    if (/youtube\.com\/embed\/|player\.vimeo\.com\/video\//i.test(embedUrl)) {
      return embedUrl + (embedUrl.includes('?') ? '&' : '?') + 'autoplay=1';
    }
    return embedUrl;
  }

  // ---- Recorded Coaches Program Videos (with Custom Thumbnails) ----
  let allCoachVideos = [];
  function renderCoachVideos() {
    const block = $('#coachVideosBlock');
    const grid = $('#coachVideosGrid');
    if (!block || !grid) return;

    if (!allCoachVideos.length && siteSettings.hideEmptyCoachVideos) {
      block.hidden = true;
      return;
    }
    block.hidden = false;
    grid.innerHTML = '';
    grid.classList.remove('cvideo-grid--solo', 'cvideo-grid--multi');

    if (!allCoachVideos.length) {
      const empty = document.createElement('div');
      empty.className = 'cvideo-empty';
      empty.innerHTML = `
        <span class="about__play-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
        </span>
        <span class="cvideo-empty__title">Recorded Program Videos</span>
        <span class="cvideo-empty__sub">Program walkthroughs and recorded breakdowns from First Digitals appear here.</span>
      `;
      grid.appendChild(empty);
      return;
    }

    grid.classList.add(allCoachVideos.length === 1 ? 'cvideo-grid--solo' : 'cvideo-grid--multi');

    allCoachVideos.forEach((item) => {
      const vidUrl = (item.videoUrl || '').trim();
      if (!vidUrl) return;

      const card = document.createElement('article');
      card.className = 'cvideo';

      const stage = document.createElement('div');
      stage.className = 'cvideo__stage';

      const thumbSrc = (item.thumbnailUrl || '').trim() || deriveEmbedThumbnail(vidUrl);
      const embedUrl = getEmbedUrl(vidUrl);

      let directVideoEl = null;
      let posterImg = null;
      if (!embedUrl) {
        directVideoEl = document.createElement('video');
        directVideoEl.controls = true;
        directVideoEl.playsInline = true;
        directVideoEl.setAttribute('playsinline', '');
        directVideoEl.setAttribute('webkit-playsinline', '');
        directVideoEl.preload = 'metadata';
        directVideoEl.src = normalizeVideoUrl(vidUrl);
        attachVideoCompatibilityGuard(directVideoEl, vidUrl);
        stage.appendChild(directVideoEl);
      }

      if (thumbSrc) {
        posterImg = document.createElement('img');
        posterImg.className = 'cvideo__poster';
        posterImg.src = thumbSrc;
        posterImg.alt = item.title ? `Thumbnail for ${item.title}` : 'Program video thumbnail';
        posterImg.loading = 'lazy';
        stage.appendChild(posterImg);
      }

      const overlay = document.createElement('button');
      overlay.type = 'button';
      overlay.className = 'cvideo__overlay';
      overlay.setAttribute('aria-label', `Play video: ${item.title || 'Program video'}`);
      overlay.innerHTML = `
        <span class="cvideo__play" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
        </span>
      `;

      const markStagePlaying = () => {
        if (directVideoEl) directVideoEl.dataset.wantsPlay = '1';
        pauseAmbientForSoundVideo(directVideoEl);
        block.classList.add('has-playing-video');
        stage.classList.add('is-playing');
        overlay.hidden = true;
        if (posterImg) posterImg.hidden = true;
      };

      overlay.addEventListener('click', () => {
        markStagePlaying();
        if (embedUrl) {
          if (!stage.querySelector('iframe')) {
            const f = document.createElement('iframe');
            f.src = getAutoplayEmbedUrl(embedUrl);
            f.title = item.title || 'Recorded program video';
            f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
            f.allowFullscreen = true;
            stage.insertBefore(f, stage.firstChild);
          }
        } else if (directVideoEl) {
          directVideoEl.play().catch(() => {});
        }
      });

      if (directVideoEl) {
        directVideoEl.addEventListener('play', markStagePlaying);
        directVideoEl.addEventListener('pause', () => {
          setTimeout(resumeAmbientVideosIfIdle, 80);
        });
        directVideoEl.addEventListener('ended', () => {
          directVideoEl.dataset.wantsPlay = '0';
          stage.classList.remove('is-playing');
          overlay.hidden = false;
          if (posterImg) posterImg.hidden = false;
          if (!block.querySelector('.cvideo__stage.is-playing')) {
            block.classList.remove('has-playing-video');
          }
          resumeAmbientVideosIfIdle();
        });
      }

      stage.appendChild(overlay);
      card.appendChild(stage);

      if ((item.title && item.title.trim()) || (item.caption && item.caption.trim())) {
        const meta = document.createElement('div');
        meta.className = 'cvideo__meta';
        if (item.title && item.title.trim()) {
          const h4 = document.createElement('h4');
          h4.className = 'cvideo__title';
          h4.textContent = item.title.trim();
          meta.appendChild(h4);
        }
        if (item.caption && item.caption.trim()) {
          const p = document.createElement('p');
          p.className = 'cvideo__caption';
          p.textContent = item.caption.trim();
          meta.appendChild(p);
        }
        card.appendChild(meta);
      }

      grid.appendChild(card);
    });
  }

  try {
    const res = await fetch('/api/coach-videos');
    const list = await res.json();
    if (Array.isArray(list)) allCoachVideos = list;
  } catch (e) { /* empty fallback */ }
  renderCoachVideos();

  // ---- Programs links landing section ----
  let allPrograms = [];
  function renderPrograms() {
    const sec = $('#programs');
    const grid = $('#programsGrid');
    const navLink = $('.nav__links a[href="#programs"]');
    if (!sec || !grid) return;

    if (!allPrograms.length && siteSettings.hideEmptyPrograms) {
      sec.hidden = true;
      if (navLink) navLink.style.display = 'none';
      return;
    }
    sec.hidden = false;
    if (navLink) navLink.style.display = '';
    grid.innerHTML = '';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bindGlassHover = (el) => {
      if (reduceMotion) return;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--px', (e.clientX - r.left) + 'px');
        el.style.setProperty('--py', (e.clientY - r.top) + 'px');
      });
    };

    if (!allPrograms.length) {
      const box = document.createElement('a');
      box.className = 'prog-solo ios-glass';
      box.href = '#contact';
      box.setAttribute('aria-label', 'Video previews, cohorts and featured links');
      box.innerHTML = `
        <span class="prog-showcase__play" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
        </span>
        <span class="prog-showcase__hint">Video previews, cohorts &amp; featured links</span>
      `;
      bindGlassHover(box);
      grid.appendChild(box);
      return;
    }

    allPrograms.forEach((prog) => {
      const a = document.createElement('a');
      a.className = 'progcard ios-glass';
      const rawUrl = (prog.url || '#').trim();
      a.href = rawUrl;
      if (/^https?:\/\//i.test(rawUrl)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }

      const bar = document.createElement('div');
      bar.className = 'ios-bar';
      const cap = document.createElement('span');
      cap.className = 'ios-capsule';
      const dot = document.createElement('span');
      dot.className = 'ios-dot';
      cap.appendChild(dot);
      cap.appendChild(document.createTextNode((prog.badge || '').trim() || 'Program'));
      bar.appendChild(cap);

      const orb = document.createElement('span');
      orb.className = 'ios-orb';
      orb.setAttribute('aria-hidden', 'true');
      orb.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8"/></svg>`;
      bar.appendChild(orb);
      a.appendChild(bar);

      const mediaUrl = (prog.imageUrl || '').trim();
      const customThumb = (prog.thumbnailUrl || '').trim();
      if (mediaUrl) {
        const vp = document.createElement('div');
        vp.className = 'ios-viewport';
        const embed = getEmbedUrl(mediaUrl);
        if (embed && !customThumb) {
          const f = document.createElement('iframe');
          f.src = embed;
          f.title = prog.title || 'Program preview';
          f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
          vp.appendChild(f);
        } else if (isVideoUrl(mediaUrl) && !customThumb) {
          const v = document.createElement('video');
          v.src = normalizeVideoUrl(mediaUrl);
          attachVideoCompatibilityGuard(v, mediaUrl);
          const autoPoster = deriveVideoPoster(mediaUrl);
          if (autoPoster) v.poster = autoPoster;
          v.muted = true;
          v.defaultMuted = true;
          v.loop = true;
          v.playsInline = true;
          v.setAttribute('muted', '');
          v.setAttribute('playsinline', '');
          v.setAttribute('webkit-playsinline', '');
          v.autoplay = true;
          v.preload = 'metadata';
          vp.appendChild(v);
          observeLoopVideo(v);
        } else {
          const img = document.createElement('img');
          img.src = customThumb || mediaUrl;
          img.alt = prog.title || 'Program preview';
          img.loading = 'lazy';
          vp.appendChild(img);
        }
        a.appendChild(vp);
      }

      const body = document.createElement('div');
      body.className = 'progcard__body';

      const h3 = document.createElement('h3');
      h3.className = 'progcard__title';
      h3.textContent = prog.title || 'Untitled Program';
      body.appendChild(h3);

      if (prog.description && prog.description.trim()) {
        const p = document.createElement('p');
        p.className = 'progcard__desc';
        p.textContent = prog.description.trim();
        body.appendChild(p);
      }

      const cta = document.createElement('span');
      cta.className = 'progcard__cta';
      const ctaText = (prog.ctaLabel || '').trim() || 'Explore program';
      cta.textContent = ctaText + ' ';
      const arr = document.createElement('span');
      arr.className = 'progcard__arr';
      arr.setAttribute('aria-hidden', 'true');
      arr.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>';
      cta.appendChild(arr);
      body.appendChild(cta);

      a.appendChild(body);
      bindGlassHover(a);
      grid.appendChild(a);
    });
  }

  try {
    const res = await fetch('/api/programs');
    const list = await res.json();
    if (Array.isArray(list)) allPrograms = list;
  } catch (e) { /* empty fallback */ }
  renderPrograms();

  // ---- Client Logos / Trusted By ----
  let allClients = [];
  function renderClients() {
    const sec = $('#clients');
    const wrap = $('#clientsWrap');
    if (!sec || !wrap) return;

    if (!allClients.length && siteSettings.hideEmptyClients) {
      sec.hidden = true;
      return;
    }
    sec.hidden = false;
    wrap.innerHTML = '';

    if (!allClients.length) {
      const empty = document.createElement('div');
      empty.className = 'clients__empty';
      empty.innerHTML = `
        <span>Partnering with ambitious brands, founders, and institutions.</span>
        <a class="btn btn--ghost" href="#contact">Work with us</a>
      `;
      wrap.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'clients__grid';
    allClients.forEach((c) => {
      const el = document.createElement(c.websiteUrl ? 'a' : 'div');
      el.className = 'clogo';
      if (c.websiteUrl) {
        el.href = c.websiteUrl.trim();
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      }
      if (c.logoUrl && c.logoUrl.trim()) {
        const img = document.createElement('img');
        img.src = c.logoUrl.trim();
        img.alt = c.name || 'Client logo';
        img.loading = 'lazy';
        el.appendChild(img);
      } else {
        const span = document.createElement('span');
        span.className = 'clogo__name';
        span.textContent = c.name || 'Client';
        el.appendChild(span);
      }
      grid.appendChild(el);
    });
    wrap.appendChild(grid);
  }

  try {
    const res = await fetch('/api/clients');
    const list = await res.json();
    if (Array.isArray(list)) allClients = list;
  } catch (e) { /* empty fallback */ }
  renderClients();

  // ---- Contact Brief Form ----
  const cForm = $('#contactForm');
  const cfStatus = $('#cfStatus');
  const cfDone = $('#cfDone');
  const cfSubmit = $('#cfSubmit');
  const contactCard = $('#contactCard');

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $$('#contactCard, .coach-quote.ios-glass').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--px', (e.clientX - r.left) + 'px');
        card.style.setProperty('--py', (e.clientY - r.top) + 'px');
      });
    });
  }

  const cfNameEl = $('#cfName');
  const cfEmailEl = $('#cfEmail');
  const cfServiceEl = $('#contactService');
  const cfMsgEl = $('#cfMessage');

  [cfNameEl, cfEmailEl, cfMsgEl].forEach((field) => {
    field?.addEventListener('input', () => {
      if (field.getAttribute('aria-invalid') === 'true') {
        field.removeAttribute('aria-invalid');
      }
      if (cfStatus && !cfStatus.hidden) {
        cfStatus.hidden = true;
      }
    });
  });

  function showFormError(msg, invalidField) {
    if (invalidField) {
      invalidField.setAttribute('aria-invalid', 'true');
      invalidField.focus();
    }
    if (cfStatus) {
      cfStatus.textContent = msg;
      cfStatus.hidden = false;
    }
  }

  cForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (cfStatus) {
      cfStatus.hidden = true;
      cfStatus.textContent = '';
    }
    [cfNameEl, cfEmailEl, cfMsgEl].forEach((el) => el?.removeAttribute('aria-invalid'));

    const nameVal = (cfNameEl?.value || '').trim();
    const emailVal = (cfEmailEl?.value || '').trim();
    const serviceVal = cfServiceEl?.value || 'General Inquiry';
    const messageVal = (cfMsgEl?.value || '').trim();

    if (!nameVal) {
      showFormError('Please enter your name.', cfNameEl);
      return;
    }
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      showFormError('Please enter a valid email address.', cfEmailEl);
      return;
    }
    if (!messageVal) {
      showFormError('Please share a few details about your project.', cfMsgEl);
      return;
    }

    const payload = {
      name: nameVal,
      email: emailVal,
      service: serviceVal,
      message: messageVal
    };

    if (cfSubmit) {
      cfSubmit.disabled = true;
      cfSubmit.setAttribute('aria-busy', 'true');
    }
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out || out.ok !== true) {
        throw new Error(out.error || 'Could not send inquiry. Please try again or email us at femilawalseyi@gmail.com.');
      }

      const waDigits = (siteSettings.whatsapp || '').replace(/[^\d]/g, '');
      const waText = encodeURIComponent(
        `Hi First Digitals! I'm ${payload.name} (${payload.email}).\nService: ${payload.service}\n\n${payload.message}`
      );
      const waBtn = $('#cfWaQuick');
      if (waBtn && waDigits) waBtn.href = `https://wa.me/${waDigits}?text=${waText}`;

      cForm.hidden = true;
      if (cfDone) {
        cfDone.hidden = false;
        cfDone.focus({ preventScroll: true });
      }

      // Non-PII measurement hook — fires ONLY after confirmed backend submission
      const nonPiiDetail = {
        page_path: window.location.pathname || '/',
        form_id: cForm.id || 'contactForm'
      };
      window.dispatchEvent(new CustomEvent('lead_form_success', { detail: nonPiiDetail }));
      if (Array.isArray(window.dataLayer)) {
        window.dataLayer.push({ event: 'lead_form_success', ...nonPiiDetail });
      }
      if (typeof window.onLeadFormSuccess === 'function') {
        try { window.onLeadFormSuccess(nonPiiDetail); } catch (_) { /* ignore hook errors */ }
      }
    } catch (err) {
      if (cfStatus) {
        cfStatus.textContent = err.message || 'Something went wrong. Please try again or email us at femilawalseyi@gmail.com.';
        cfStatus.hidden = false;
      }
    } finally {
      if (cfSubmit) {
        cfSubmit.disabled = false;
        cfSubmit.removeAttribute('aria-busy');
      }
    }
  });

  $('#cfReset')?.addEventListener('click', () => {
    cForm.reset();
    [cfNameEl, cfEmailEl, cfMsgEl].forEach((el) => el?.removeAttribute('aria-invalid'));
    if (cfStatus) {
      cfStatus.hidden = true;
      cfStatus.textContent = '';
    }
    if (cfDone) cfDone.hidden = true;
    cForm.hidden = false;
    cfNameEl?.focus();
  });

  // ---- nav scroll state ----
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---- mobile menu ----
  const burger = $('#burger');
  burger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = nav.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', String(open));
  });
  document.querySelectorAll('.nav__links a').forEach(a =>
    a.addEventListener('click', () => {
      nav.classList.remove('is-open');
      burger?.setAttribute('aria-expanded', 'false');
    })
  );
  document.addEventListener('click', (e) => {
    if (nav.classList.contains('is-open') && !nav.contains(e.target)) {
      nav.classList.remove('is-open');
      burger?.setAttribute('aria-expanded', 'false');
    }
  });

  // ---- reactivity: shared stage video, site-wide cursor spotlight + soft parallax ----
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spotlight = $('#siteSpotlight') || $('.hero__spotlight');
  const hero = $('.hero');
  const inner = $('.hero__inner');
  const marquee = $('.hero__marquee');
  const title = $('.hero__title');
  const glow = $('.hero__glow');

  if (!reduce) {
    $$('[data-dual-title]').forEach((dt) => {
      const updatePos = (e) => {
        const r = dt.getBoundingClientRect();
        dt.style.setProperty('--wx', (e.clientX - r.left) + 'px');
        dt.style.setProperty('--wy', (e.clientY - r.top) + 'px');
      };
      dt.addEventListener('pointerenter', (e) => { dt.classList.add('is-hovered'); updatePos(e); });
      dt.addEventListener('pointermove', (e) => { dt.classList.add('is-hovered'); updatePos(e); });
      dt.addEventListener('pointerleave', () => { dt.classList.remove('is-hovered'); });
    });

    $$('.ecard').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--ex', (e.clientX - r.left) + 'px');
        card.style.setProperty('--ey', (e.clientY - r.top) + 'px');
      });
    });
  }

  $$('[data-pick-service]').forEach((a) => {
    a.addEventListener('click', () => {
      const svc = a.getAttribute('data-pick-service');
      window.__fdPickedService = svc;
      const sel = $('#contactService');
      if (sel) sel.value = svc;
    });
  });

  $$('[data-filter-work]').forEach((a) => {
    a.addEventListener('click', () => {
      const candidates = (a.getAttribute('data-filter-work') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!candidates.length || !allProjects.length) return;
      const matchCat = candidates.find((cat) => allProjects.some((p) => p.category === cat));
      activeCategory = matchCat || 'All';
      renderWorkFilters();
      renderWorkGrid();
    });
  });

  if (!reduce) {
    let mx = 0, my = 0, cx = 0, cy = 0;
    let tsx = 50, tsy = 42, sx = 50, sy = 42;
    let sp = 0, scp = 0;
    let lit = false;
    let heroLoopActive = false;
    let cachedHeroRect = null;
    let cachedTitleRect = null;
    let pendingTxPct = null;
    let pendingTyPct = null;

    const refreshHeroRects = () => {
      cachedHeroRect = hero ? hero.getBoundingClientRect() : null;
      cachedTitleRect = title ? title.getBoundingClientRect() : null;
    };
    refreshHeroRects();
    window.addEventListener('resize', refreshHeroRects, { passive: true });

    const wakeHeroLoop = () => {
      if (!heroLoopActive) {
        heroLoopActive = true;
        requestAnimationFrame(loop);
      }
    };

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!lit) { document.body.classList.add('is-lit'); lit = true; }
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      tsx = (e.clientX / vw) * 100;
      tsy = (e.clientY / vh) * 100;
      if (cachedHeroRect && cachedHeroRect.bottom > 0 && cachedHeroRect.width > 0) {
        mx = (e.clientX - cachedHeroRect.left) / cachedHeroRect.width - 0.5;
        my = (e.clientY - cachedHeroRect.top) / cachedHeroRect.height - 0.5;
      }
      if (cachedTitleRect && cachedHeroRect && cachedHeroRect.bottom > 0 && cachedTitleRect.width > 0) {
        pendingTxPct = ((e.clientX - cachedTitleRect.left) / cachedTitleRect.width) * 100;
        pendingTyPct = ((e.clientY - cachedTitleRect.top) / cachedTitleRect.height) * 100;
      }
      wakeHeroLoop();
    }, { passive: true });

    window.addEventListener('scroll', () => {
      refreshHeroRects();
      sp = Math.min(window.scrollY / (hero ? hero.offsetHeight : window.innerHeight), 1);
      wakeHeroLoop();
    }, { passive: true });

    function loop() {
      cx += (mx - cx) * 0.1;
      cy += (my - cy) * 0.1;
      sx += (tsx - sx) * 0.16;
      sy += (tsy - sy) * 0.16;
      scp += (sp - scp) * 0.12;

      if (title && pendingTxPct !== null) {
        title.style.setProperty('--tx', pendingTxPct.toFixed(1) + '%');
        title.style.setProperty('--ty', pendingTyPct.toFixed(1) + '%');
        pendingTxPct = null;
        pendingTyPct = null;
      }
      if (spotlight) {
        // Follows the cursor on EVERY section. The gradient is drawn once on a fixed size layer and
        // only moved with a GPU transform, so it never repaints the whole screen.
        const vw = window.innerWidth || 1200;
        const vh = window.innerHeight || 800;
        const half = Math.max(vw, vh) * 0.3;
        spotlight.style.transform = 'translate3d(' + ((sx / 100) * vw - half).toFixed(1) + 'px,' + ((sy / 100) * vh - half).toFixed(1) + 'px,0)';
      }
      if (title && cachedHeroRect && cachedHeroRect.bottom > 0) {
        title.style.transform = `translate3d(${(cx * 24).toFixed(1)}px, ${(cy * 16).toFixed(1)}px, 0)`;
      }
      if (inner) inner.style.transform = `translate3d(0, ${(-scp * 130).toFixed(1)}px, 0) scale(${(1 - scp * 0.1).toFixed(3)})`;
      if (marquee) marquee.style.transform = `translate3d(0, ${(-scp * 75).toFixed(1)}px, 0)`;

      const stillMoving =
        Math.abs(mx - cx) > 0.002 ||
        Math.abs(my - cy) > 0.002 ||
        Math.abs(tsx - sx) > 0.08 ||
        Math.abs(tsy - sy) > 0.08 ||
        Math.abs(sp - scp) > 0.002;

      if (stillMoving) {
        requestAnimationFrame(loop);
      } else {
        heroLoopActive = false;
      }
    }
    wakeHeroLoop();
  }

  // ---- Site-wide scroll-scrubbed entry & exit across ALL sections ----
  const SCROLL_SELECTORS = [
    '#about .work__head',
    '#about .about__lede',
    '#what-we-do .work__head',
    '#what-we-do .about__services',
    '#aboutMediaWrap .work__head',
    '#aboutMediaWrap .about__media',
    '#work .work__head',
    '#work #workFilters',
    '#work .pcard',
    '#work .work__empty',
    '#expertise .expertise__head',
    '#expertise .ecard',
    '#for-coaches .coaches__intro',
    '#for-coaches #coachVideosBlock',
    '#for-coaches .coaches__subhead',
    '#for-coaches .coach-fit',
    '#for-coaches .ecard',
    '#for-coaches .coach-steps',
    '#for-coaches .coach-work-bar',
    '#for-coaches .coach-quote',
    '#for-coaches .faq-list',
    '#programs .programs__head',
    '#programs .programs__grid',
    '#clients .clients__head',
    '#clients .clients__wrap',
    '#contact .contact__left .work__title',
    '#contact .contact__lede',
    '#contact .contact__channels',
    '#contact .contact__card'
  ].join(', ');

  const aboutSec = $('#about');
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smoothstep = (v) => {
    const x = clamp01(v);
    return x * x * (3 - 2 * x);
  };

  const stateMap = new WeakMap();
  let scrollTargets = [];
  let scrollRaf = false;

  function computeTargetState(el, st, vh, atPageBottom) {
    const r = el.getBoundingClientRect();
    // Subtract our own current translate offset so layout measurement never feedbacks
    const rawTop = r.top - st.curY;
    const rawBot = r.bottom - st.curY;
    const topRatio = rawTop / vh;
    const botRatio = rawBot / vh;

    // Fade in smoothly as top enters from 96% -> 64% of viewport height
    let inP = smoothstep((0.96 - topRatio) / 0.32);
    if (atPageBottom && topRatio < 0.92) {
      inP = Math.max(inP, smoothstep((0.98 - topRatio) / 0.20));
    }

    // Reveal once: content never fades back out (scrolling up or down keeps it readable).
    // Anything already above the viewport (anchor jumps, reloads mid-page) is fully revealed (inP = 1).
    st.seen = Math.max(st.seen || 0, inP);
    const p = st.seen;

    st.tgtA = p;
    st.tgtY = (1 - p) * 28;
    st.tgtS = 1 - (1 - p) * 0.02;
  }

  function applyState(el, st) {
    if (el.classList.contains('has-playing-video')) {
      el.style.opacity = '1';
      el.style.translate = 'none';
      el.style.scale = 'none';
      return;
    }
    el.style.opacity = st.curA.toFixed(3);
    el.style.translate = `0px ${st.curY.toFixed(2)}px`;
    el.style.scale = st.curS.toFixed(4);
  }

  function syncScrollTargets(snapImmediate) {
    const vh = window.innerHeight || 800;
    const docGap = document.documentElement.scrollHeight - (window.scrollY + vh);
    const atPageBottom = docGap < 32;

    scrollTargets = $$(SCROLL_SELECTORS).filter((el) => {
      if (el.hidden) return false;
      const parentSec = el.closest('section');
      if (parentSec && parentSec.hidden) return false;
      return true;
    });

    scrollTargets.forEach((el) => {
      let st = stateMap.get(el);
      const isNew = !st;
      if (isNew) {
        el.setAttribute('data-scroll-fx', '');
        st = { curA: 1, curY: 0, curS: 1, tgtA: 1, tgtY: 0, tgtS: 1 };
        stateMap.set(el, st);
      }
      computeTargetState(el, st, vh, atPageBottom);
      if (isNew || snapImmediate || reduce) {
        st.curA = st.tgtA;
        st.curY = st.tgtY;
        st.curS = st.tgtS;
        applyState(el, st);
      }
    });

    if (aboutSec) {
      const ah = $('#about .work__head');
      const al = $('#about .about__lede');
      const a1 = ah && stateMap.get(ah) ? stateMap.get(ah).curA : 1;
      const a2 = al && stateMap.get(al) ? stateMap.get(al).curA : 1;
      aboutSec.style.setProperty('--about-alpha', Math.max(a1, a2).toFixed(3));
    }
  }

  function tickScrollScene() {
    const vh = window.innerHeight || 800;
    const docGap = document.documentElement.scrollHeight - (window.scrollY + vh);
    const atPageBottom = docGap < 32;
    let keepGoing = false;

    for (let i = 0; i < scrollTargets.length; i++) {
      const el = scrollTargets[i];
      const st = stateMap.get(el);
      if (!st) continue;
      computeTargetState(el, st, vh, atPageBottom);

      if (reduce) {
        st.curA = st.tgtA;
        st.curY = st.tgtY;
        st.curS = st.tgtS;
      } else {
        st.curA += (st.tgtA - st.curA) * 0.15;
        st.curY += (st.tgtY - st.curY) * 0.15;
        st.curS += (st.tgtS - st.curS) * 0.15;
        if (
          Math.abs(st.tgtA - st.curA) > 0.002 ||
          Math.abs(st.tgtY - st.curY) > 0.08
        ) {
          keepGoing = true;
        } else {
          st.curA = st.tgtA;
          st.curY = st.tgtY;
          st.curS = st.tgtS;
        }
      }
      applyState(el, st);
    }

    if (aboutSec) {
      const ah = $('#about .work__head');
      const al = $('#about .about__lede');
      const a1 = ah && stateMap.get(ah) ? stateMap.get(ah).curA : 1;
      const a2 = al && stateMap.get(al) ? stateMap.get(al).curA : 1;
      aboutSec.style.setProperty('--about-alpha', Math.max(a1, a2).toFixed(3));
    }

    if (keepGoing) {
      requestAnimationFrame(tickScrollScene);
    } else {
      scrollRaf = false;
    }
  }

  function wakeScrollScene() {
    if (!scrollRaf) {
      scrollRaf = true;
      requestAnimationFrame(tickScrollScene);
    }
  }

  syncScrollTargets(true);
  window.addEventListener('scroll', wakeScrollScene, { passive: true });
  // images and fonts shift the layout after first paint: re-measure once everything has loaded
  window.addEventListener('load', () => { syncScrollTargets(false); wakeScrollScene(); });
  // safety net: nothing stays hidden if the visitor lands deep in the page or the tab was in the background
  window.addEventListener('hashchange', () => { setTimeout(() => { syncScrollTargets(false); wakeScrollScene(); }, 60); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncScrollTargets(false); wakeScrollScene(); } });
  window.addEventListener('resize', () => {
    packWorkMasonry();
    syncScrollTargets(false);
    wakeScrollScene();
  }, { passive: true });

  // Re-bind automatically if portfolio filter pills or masonry columns update #workGrid
  const workGridEl = $('#workGrid');
  if (workGridEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => { syncScrollTargets(false); wakeScrollScene(); })
      .observe(workGridEl, { childList: true, subtree: true });
  }

  // Keep scroll-fx geometry in sync when FAQ accordions expand/collapse
  $$('.faq-item').forEach((det) => {
    det.addEventListener('toggle', () => {
      syncScrollTargets(false);
      wakeScrollScene();
    });
  });

  // ---- Universal tactile press-shrink feedback for all buttons & clickable links ----
  const PRESS_SELECTOR = [
    '.btn',
    '.ios-pill-btn',
    '.progcard__cta',
    '.wfilter',
    '.pmodal__close',
    '.nav__burger',
    '.nav__brand',
    '.footer__brand-wrap',
    '.nav__links a',
    '.footer__links a',
    '.about__video-empty-sub a',
    '.about__play-overlay',
    '.cvideo__overlay',
    '.ecard__link',
    '.faq-item summary',
    '.coach-inline-link',
    'a.cchan',
    'a.clogo',
    '.pcard',
    'a.progcard',
    'a.prog-solo'
  ].join(', ');

  document.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest(PRESS_SELECTOR) : null;
    if (!target) return;

    const downAt = performance.now();
    target.classList.add('is-pressed');

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const elapsed = performance.now() - downAt;
      const remain = Math.max(0, 145 - elapsed);
      setTimeout(() => target.classList.remove('is-pressed'), remain);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };

    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
  }, { passive: true });
})();
