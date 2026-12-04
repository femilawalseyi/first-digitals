// First Digitals — consumer site behavior
(async function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function isVideoUrl(raw) {
    if (!raw) return false;
    return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(raw.trim());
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
    const box = $('#aboutVideo');
    const status = $('#aboutVideoStatus');
    if (!box || !wrap) return;

    const clean = (url || '').trim();
    if (!clean) {
      if (hideWhenEmpty) {
        wrap.hidden = true;
        inner?.classList.add('is-no-video');
      } else {
        wrap.hidden = false;
        inner?.classList.remove('is-no-video');
        if (status) status.textContent = 'Awaiting video';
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
      f.title = 'First Digitals — Introduction Video';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      box.appendChild(f);
      return;
    }

    const v = document.createElement('video');
    v.src = clean;
    v.controls = true;
    v.playsInline = true;
    v.preload = 'metadata';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'about__play-overlay';
    btn.setAttribute('aria-label', 'Play introduction video');
    btn.innerHTML = `
      <span class="about__play-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>
      </span>
      <span class="about__play-label">Play introduction</span>
    `;
    btn.addEventListener('click', () => {
      btn.classList.add('is-playing');
      v.play().catch(() => {});
    });
    v.addEventListener('play', () => btn.classList.add('is-playing'));
    v.addEventListener('ended', () => btn.classList.remove('is-playing'));

    box.appendChild(v);
    box.appendChild(btn);
  }

  // ---- load settings (tagline, video, contact) ----
  let siteSettings = {};
  try {
    const res = await fetch('/api/settings');
    const s = await res.json();
    siteSettings = s || {};
    if (s.agencyName && s.tagline) document.title = `${s.agencyName} — ${s.tagline}`.trim();
    if (s.heroVideoUrl) {
      const v = $('#heroVideo');
      v.muted = true;
      v.defaultMuted = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.src = s.heroVideoUrl;
      v.addEventListener('loadeddata', () => v.classList.add('is-ready'), { once: true });
      v.play().catch(() => {});
    }
    renderIntroVideo(s.introVideoUrl, !!s.hideEmptyIntro);

    // Sync contact channels from settings
    if (s.whatsapp) {
      const waDigits = s.whatsapp.replace(/[^\d]/g, '');
      const waEl = $('#chanWhatsapp');
      const waVal = $('#valWhatsapp');
      if (waEl && waDigits) waEl.href = `https://wa.me/${waDigits}`;
      if (waVal) waVal.textContent = s.whatsapp;
    }
    if (s.email) {
      const emEl = $('#chanEmail');
      const emVal = $('#valEmail');
      if (emEl) emEl.href = `mailto:${s.email}`;
      if (emVal) emVal.textContent = s.email;
    }
    if (s.phone) {
      const phEl = $('#chanPhone');
      const phVal = $('#valPhone');
      if (phEl) phEl.href = `tel:${s.phone.replace(/\s+/g, '')}`;
      if (phVal) phVal.textContent = s.phone;
    }
    if (s.address && s.address.trim()) {
      const adEl = $('#chanAddress');
      const adVal = $('#valAddress');
      if (adVal) adVal.textContent = s.address.trim();
      if (adEl) adEl.hidden = false;
    }
  } catch (e) { /* settings optional */ }

  // ---- Portfolio / Work feed + Behance Case Study Lightbox ----
  let allProjects = [];
  let activeCategory = 'All';
  let currentProjectIndex = -1;

  function resolveCover(p) {
    if (p.coverUrl && p.coverUrl.trim()) {
      const u = p.coverUrl.trim();
      return { url: u, type: p.coverType || (isVideoUrl(u) ? 'video' : 'image') };
    }
    const blocks = Array.isArray(p.blocks) ? p.blocks : [];
    const media = blocks.find((b) => (b.type === 'image' || b.type === 'video') && b.url);
    if (media) return { url: media.url, type: media.type };
    return null;
  }

  function getFilteredProjects() {
    if (activeCategory === 'All') return allProjects;
    return allProjects.filter((p) => p.category === activeCategory || (Array.isArray(p.tags) && p.tags.includes(activeCategory)));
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
      if (p.category) cats.add(p.category);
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

  function renderWorkGrid() {
    const grid = $('#workGrid');
    if (!grid) return;
    grid.innerHTML = '';

    if (!allProjects.length) {
      const empty = document.createElement('div');
      empty.className = 'work__empty';
      empty.innerHTML = `
        <div class="work__empty-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="18" height="18" rx="3"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <path d="M21 15l-5-5L5 21"></path>
          </svg>
        </div>
        <h3>Portfolio ready for your projects</h3>
        <p>Open the Admin Studio to publish, reorder, and compose Behance-style projects with images, videos, and captions.</p>
        <a class="btn btn--ghost" href="/admin">Open Admin Studio</a>
      `;
      grid.appendChild(empty);
      return;
    }

    const list = getFilteredProjects();
    list.forEach((p) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pcard';
      card.setAttribute('aria-label', `Open project ${p.title || 'Untitled'}`);

      const stage = document.createElement('div');
      stage.className = 'pcard__stage';

      const cover = resolveCover(p);
      if (cover && cover.type === 'video') {
        const v = document.createElement('video');
        v.src = cover.url;
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.autoplay = true;
        v.preload = 'metadata';
        stage.appendChild(v);
        v.play().catch(() => {});
      } else if (cover && cover.url) {
        const img = document.createElement('img');
        img.src = cover.url;
        img.alt = p.title || 'Project cover';
        img.loading = 'lazy';
        stage.appendChild(img);
      } else {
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
        pill.textContent = p.category;
        badges.appendChild(pill);
      } else {
        badges.appendChild(document.createElement('span'));
      }

      const mediaCount = Array.isArray(p.blocks) ? p.blocks.filter((b) => b.type !== 'text').length : 0;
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
      grid.appendChild(card);
    });
  }

  function openProjectModal(id) {
    const idx = allProjects.findIndex((x) => x.id === id);
    if (idx < 0) return;
    currentProjectIndex = idx;
    const p = allProjects[idx];

    const modal = $('#projectModal');
    if (!modal) return;

    $('#pmCat').textContent = p.category || 'Project';
    $('#pmTitle').textContent = p.title || 'Untitled Project';
    const subParts = [p.client, p.year].filter(Boolean);
    $('#pmClient').textContent = subParts.length ? `— ${subParts.join(' · ')}` : '';

    const ext = $('#pmExt');
    if (p.externalUrl && p.externalUrl.trim()) {
      ext.href = p.externalUrl.trim();
      ext.hidden = false;
    } else {
      ext.hidden = true;
    }

    const intro = $('#pmIntro');
    intro.innerHTML = '';
    if (p.summary && p.summary.trim()) {
      const para = document.createElement('p');
      para.className = 'pmodal__summary';
      para.textContent = p.summary.trim();
      intro.appendChild(para);
    }
    if (Array.isArray(p.tags) && p.tags.length) {
      const tags = document.createElement('div');
      tags.className = 'pmodal__tags';
      p.tags.forEach((t) => {
        const s = document.createElement('span');
        s.textContent = t;
        tags.appendChild(s);
      });
      intro.appendChild(tags);
    }

    const stream = $('#pmStream');
    stream.innerHTML = '';
    const blocks = Array.isArray(p.blocks) && p.blocks.length
      ? p.blocks
      : (p.coverUrl ? [{ type: isVideoUrl(p.coverUrl) ? 'video' : 'image', url: p.coverUrl, fullBleed: true }] : []);

    blocks.forEach((b) => {
      if (b.type === 'text') {
        if (!b.caption) return;
        const wrap = document.createElement('div');
        wrap.className = 'pmblock pmblock--text';
        const para = document.createElement('p');
        para.textContent = b.caption;
        wrap.appendChild(para);
        stream.appendChild(wrap);
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'pmblock ' + (b.fullBleed === false ? 'pmblock--framed' : 'pmblock--bleed');
      const embed = getEmbedUrl(b.url);

      if (b.type === 'embed' || embed) {
        const eb = document.createElement('div');
        eb.className = 'pmblock__embed';
        const f = document.createElement('iframe');
        f.src = embed || b.url;
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        eb.appendChild(f);
        wrap.appendChild(eb);
      } else if (b.type === 'video' || isVideoUrl(b.url)) {
        const v = document.createElement('video');
        v.src = b.url;
        v.controls = true;
        v.playsInline = true;
        v.preload = 'metadata';
        wrap.appendChild(v);
      } else if (b.url) {
        const img = document.createElement('img');
        img.src = b.url;
        img.alt = b.caption || p.title || 'Project visual';
        img.loading = 'lazy';
        wrap.appendChild(img);
      }

      if (b.caption && b.caption.trim()) {
        const cap = document.createElement('div');
        cap.className = 'pmblock__caption';
        cap.textContent = b.caption.trim();
        wrap.appendChild(cap);
      }
      stream.appendChild(wrap);
    });

    const nextBtn = $('#pmNext');
    if (allProjects.length > 1) {
      const nextP = allProjects[(idx + 1) % allProjects.length];
      nextBtn.textContent = `Next: ${nextP.title || 'Project'} →`;
      nextBtn.hidden = false;
    } else {
      nextBtn.hidden = true;
    }

    modal.hidden = false;
    document.body.classList.add('modal-open');
    modal.scrollTop = 0;
  }

  function closeProjectModal() {
    const modal = $('#projectModal');
    if (!modal || modal.hidden) return;
    $('#pmStream').innerHTML = ''; // stop any playing video/iframe
    modal.hidden = true;
    document.body.classList.remove('modal-open');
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
    if (Array.isArray(list)) allProjects = list;
  } catch (e) { /* empty fallback */ }
  renderWorkFilters();
  renderWorkGrid();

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
      box.href = '/admin';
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
      if (mediaUrl) {
        const vp = document.createElement('div');
        vp.className = 'ios-viewport';
        const embed = getEmbedUrl(mediaUrl);
        if (embed) {
          const f = document.createElement('iframe');
          f.src = embed;
          f.title = prog.title || 'Program preview';
          f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
          vp.appendChild(f);
        } else if (isVideoUrl(mediaUrl)) {
          const v = document.createElement('video');
          v.src = mediaUrl;
          v.muted = true;
          v.loop = true;
          v.playsInline = true;
          v.autoplay = true;
          v.preload = 'metadata';
          vp.appendChild(v);
          v.play().catch(() => {});
        } else {
          const img = document.createElement('img');
          img.src = mediaUrl;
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
      arr.textContent = '→';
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
        <span>Client &amp; partner logos will appear here once uploaded in the Admin Studio.</span>
        <a class="btn btn--ghost" href="/admin">Upload logos</a>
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

  if (contactCard && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    contactCard.addEventListener('pointermove', (e) => {
      const r = contactCard.getBoundingClientRect();
      contactCard.style.setProperty('--px', (e.clientX - r.left) + 'px');
      contactCard.style.setProperty('--py', (e.clientY - r.top) + 'px');
    });
  }

  cForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (cfStatus) cfStatus.hidden = true;
    const payload = {
      name: $('#cfName').value.trim(),
      email: $('#cfEmail').value.trim(),
      service: $('#contactService').value,
      message: $('#cfMessage').value.trim()
    };
    if (cfSubmit) cfSubmit.disabled = true;
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Could not send inquiry.');

      const waDigits = (siteSettings.whatsapp || '+2347026719003').replace(/[^\d]/g, '');
      const waText = encodeURIComponent(
        `Hi First Digitals! I'm ${payload.name} (${payload.email}).\nService: ${payload.service}\n\n${payload.message}`
      );
      const waBtn = $('#cfWaQuick');
      if (waBtn && waDigits) waBtn.href = `https://wa.me/${waDigits}?text=${waText}`;

      cForm.hidden = true;
      if (cfDone) cfDone.hidden = false;
    } catch (err) {
      if (cfStatus) {
        cfStatus.textContent = err.message || 'Something went wrong. Please message us on WhatsApp or email.';
        cfStatus.hidden = false;
      }
    } finally {
      if (cfSubmit) cfSubmit.disabled = false;
    }
  });

  $('#cfReset')?.addEventListener('click', () => {
    cForm.reset();
    if (cfDone) cfDone.hidden = true;
    cForm.hidden = false;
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

  if (!reduce) {
    let mx = 0, my = 0, cx = 0, cy = 0;
    let tsx = 50, tsy = 42, sx = 50, sy = 42;
    let sp = 0, scp = 0;
    let lit = false;

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (!lit) { document.body.classList.add('is-lit'); lit = true; }
      const vw = window.innerWidth, vh = window.innerHeight;
      tsx = (e.clientX / vw) * 100;
      tsy = (e.clientY / vh) * 100;
      if (hero) {
        const r = hero.getBoundingClientRect();
        mx = (e.clientX - r.left) / r.width - 0.5;
        my = (e.clientY - r.top) / r.height - 0.5;
      }
      if (title) {
        const tr = title.getBoundingClientRect();
        title.style.setProperty('--tx', ((e.clientX - tr.left) / tr.width) * 100 + '%');
        title.style.setProperty('--ty', ((e.clientY - tr.top) / tr.height) * 100 + '%');
      }
    });

    window.addEventListener('scroll', () => {
      sp = Math.min(window.scrollY / (hero ? hero.offsetHeight : window.innerHeight), 1);
    }, { passive: true });

    function loop() {
      cx += (mx - cx) * 0.08;
      cy += (my - cy) * 0.08;
      sx += (tsx - sx) * 0.12;
      sy += (tsy - sy) * 0.12;
      scp += (sp - scp) * 0.1;
      const t = performance.now() / 1000;
      const idleX = Math.sin(t * 0.3) * 22;
      const idleY = Math.cos(t * 0.25) * 16;
      if (spotlight) { spotlight.style.setProperty('--mx', sx + '%'); spotlight.style.setProperty('--my', sy + '%'); }
      if (title) title.style.transform = `translate(${cx * 24}px, ${cy * 16}px)`;
      if (inner) inner.style.transform = `translateY(${-scp * 130}px) scale(${1 - scp * 0.1})`;
      if (glow) glow.style.transform = `translate(${idleX}px, ${idleY}px)`;
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }
})();
