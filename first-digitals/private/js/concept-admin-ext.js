// AZENTOS Test — Non-Destructive Admin Studio Extension:
// 1. Portfolio Initial Showcase Selection (Choose which 10 or 11 show first + Shuffle Selected Only)
// 2. Social Media Links (LinkedIn, Instagram, Facebook) with Instant Conditional Icons
// 3. Hero Dedicated Offer Box Titles & Captions
(function () {
  const OFFER_DEFAULTS = {
    offer1Top: 'Dedicated Offer',
    offer1Title: 'Data Analytics',
    offer1Caption: 'For business growth',
    offer1Href: '#contact',
    offer2Top: 'Dedicated Offer',
    offer2Title: 'Coaches',
    offer2Caption: 'Video editing & branded content',
    offer2Href: '#for-coaches'
  };

  const SOCIAL_SVGS = {
    linkedin: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`,
    instagram: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`,
    facebook: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z"/></svg>`
  };

  function injectAdminStyles() {
    if (document.getElementById('azAdminExtStyles')) return;
    const st = document.createElement('style');
    st.id = 'azAdminExtStyles';
    st.textContent = `
      .az-curation-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
        padding: 14px 16px;
        margin-bottom: 16px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.035);
        border: 1px solid rgba(255, 255, 255, 0.1);
      }
      .az-curation-bar__meta {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .az-curation-bar__meta strong {
        font-size: 13.5px;
        color: #fff;
      }
      .az-curation-bar__meta span {
        font-size: 12px;
        color: rgba(244, 238, 236, 0.65);
      }
      .az-curation-bar__actions {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .az-curation-select {
        padding: 7px 11px;
        border-radius: 8px;
        background: #140909;
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #fff;
        font-family: inherit;
        font-size: 12.5px;
      }
      .az-first-btn {
        padding: 5px 10px;
        border-radius: 999px;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.04);
        color: rgba(244, 238, 236, 0.72);
        transition: background .18s ease, border-color .18s ease, color .18s ease, transform .12s ease;
        white-space: nowrap;
      }
      .az-first-btn:hover {
        border-color: rgba(255, 45, 30, 0.65);
        color: #fff;
      }
      .az-first-btn.is-active {
        background: linear-gradient(135deg, #7e1410, #c81e1e, #ff2d1e);
        border-color: transparent;
        color: #fff;
      }
      .az-first-btn:active {
        transform: scale(0.94);
      }
      .az-soc-grid {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-top: 10px;
      }
      .az-soc-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .az-soc-row label {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 12px;
        color: rgba(244, 238, 236, 0.78);
      }
      .az-soc-badge {
        width: 38px;
        height: 38px;
        margin-top: 19px;
        border-radius: 50%;
        display: inline-grid;
        place-items: center;
        background: linear-gradient(135deg, #7e1410, #c81e1e, #ff2d1e);
        color: #fff;
        box-shadow: 0 8px 20px -8px rgba(255, 45, 30, 0.75);
        flex-shrink: 0;
        transition: transform .18s ease;
      }
      .az-soc-badge[hidden] {
        display: none !important;
      }
      .az-soc-badge:hover {
        transform: translateY(-2px) scale(1.05);
      }
      .az-extra-contacts {
        margin-top: 22px;
        padding-top: 18px;
        border-top: 1px solid rgba(255, 255, 255, 0.09);
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .az-extra-group {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .az-extra-group__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .az-extra-group__head strong {
        font-size: 13px;
        color: #fff;
      }
      .az-extra-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .az-extra-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .az-extra-row input {
        flex: 1;
      }
      .az-offer-edit {
        display: grid;
        grid-template-columns: 190px minmax(0, 1fr);
        gap: 22px;
        padding: 18px 0;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
      }
      .az-offer-edit__fields { display: flex; flex-direction: column; gap: 10px; }
      .az-offer-edit__fields label { display: flex; flex-direction: column; gap: 5px; }
      .az-offer-edit__label { display: block; font-size: 11.5px; color: rgba(244,238,236,.6); margin-bottom: 8px; }
      .az-offer-img-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
      .az-offer-prev {
        position: relative;
        border-radius: 10px;
        padding: 15px 13px;
        min-height: 236px;
        background:
          radial-gradient(90% 80% at 80% 15%, rgba(255, 45, 30, .48), transparent 65%),
          linear-gradient(160deg, #250807 0%, #6d120f 58%, #b91c1c 100%);
        background-size: cover;
        background-position: center;
        border: 1px solid rgba(255, 120, 105, .26);
        color: #fff;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .az-offer-prev.has-image { border-color: rgba(255, 255, 255, .18); }
      .az-offer-prev__top { font-size: 10px; color: rgba(255,255,255,.82); }
      .az-offer-prev__bot { text-align: right; }
      .az-offer-prev__bot strong { display: block; font-size: 17px; font-weight: 600; letter-spacing: -0.02em; margin-bottom: 4px; }
      .az-offer-prev__bot span { display: block; font-size: 10.5px; color: rgba(255,255,255,.88); }
      .az-offer-mobile {
        margin-top: 4px;
        padding: 14px;
        border-radius: 12px;
        border: 1px dashed rgba(255, 255, 255, .16);
        background: rgba(255, 255, 255, .02);
      }
      .az-offer-mobile__row { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
      .az-offer-mobile__ctrl { flex: 1 1 220px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
      .az-offer-mframe {
        position: relative;
        flex: 0 0 auto;
        width: 204px;
        height: 134px;
        border-radius: 10px;
        overflow: hidden;
        cursor: grab;
        touch-action: none;
        user-select: none;
        border: 1px solid rgba(255, 120, 105, .3);
        background:
          radial-gradient(90% 80% at 80% 15%, rgba(255, 45, 30, .48), transparent 65%),
          linear-gradient(160deg, #250807 0%, #6d120f 58%, #b91c1c 100%);
      }
      .az-offer-mframe.is-dragging { cursor: grabbing; }
      .az-offer-mframe img {
        position: absolute; inset: 0; width: 100%; height: 100%;
        object-fit: cover; display: block; pointer-events: none;
      }
      .az-offer-mframe__shade {
        position: absolute; inset: 0; pointer-events: none;
        background: linear-gradient(180deg, rgba(8,4,4,.45) 0%, rgba(8,4,4,.05) 38%, rgba(8,4,4,.7) 100%);
      }
      .az-offer-mframe__empty {
        position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: rgba(255,255,255,.8);
      }
      .az-offer-mobile input[type="range"] { width: 100%; accent-color: #ff2d1e; }
      @media (max-width: 720px) {
        .az-offer-edit { grid-template-columns: 1fr; }
        .az-offer-prev { max-width: 220px; }
      }
    `;
    document.head.appendChild(st);
  }

  function showToast(msg, isErr) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' is-error' : '');
    t.hidden = false;
    clearTimeout(window.__azToastTimer);
    window.__azToastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  function normalizeUrl(raw) {
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return 'https://' + s.replace(/^\/+/, '');
  }

  async function apiJson(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  // ============================================================
  // 1. PORTFOLIO INITIAL SHOWCASE (10 OR 11) + SELECTED SHUFFLE
  // ============================================================
  let cachedProjects = [];
  let initialLimit = 10;
  let decorating = false;

  function computeEffectiveFirstIds(projs, limit) {
    const explicit = projs.filter((p) => p.showFirst === true);
    if (explicit.length > 0) {
      return new Set(explicit.slice(0, limit).map((p) => p.id));
    }
    return new Set(projs.slice(0, limit).map((p) => p.id));
  }

  async function syncPortfolioData() {
    try {
      const [s, pList] = await Promise.all([
        apiJson('/api/settings').catch(() => ({})),
        apiJson('/api/projects').catch(() => [])
      ]);
      const lim = Number(s?.portfolioInitialLimit);
      if (lim === 10 || lim === 11) initialLimit = lim;
      const sel = document.getElementById('azInitialLimitSelect');
      if (sel) sel.value = String(initialLimit);
      cachedProjects = Array.isArray(pList) ? pList : [];
      decorateProjectRows();
    } catch (_) {}
  }

  function updateCurationSummary(firstSet) {
    const metaStrong = document.getElementById('azCurCountTitle');
    const metaSub = document.getElementById('azCurCountSub');
    const total = cachedProjects.length;
    const shownCount = Math.min(total, firstSet.size);
    const moreCount = Math.max(0, total - shownCount);
    if (metaStrong) {
      metaStrong.textContent = `Initial Portfolio View: ${shownCount} of ${initialLimit} max shown at first`;
    }
    if (metaSub) {
      metaSub.textContent = moreCount > 0
        ? `${moreCount} remaining project${moreCount === 1 ? '' : 's'} tucked inside the "See more" button on the live site.`
        : `Add more than ${initialLimit} projects (or mark projects as "In See more") to activate the "See more" button.`;
    }
  }

  async function toggleProjectShowFirst(proj) {
    if (!proj) return;
    // Materialize explicit showFirst flags if none were explicitly set yet
    const anyExplicit = cachedProjects.some((p) => typeof p.showFirst === 'boolean');
    if (!anyExplicit) {
      const defaultFirst = new Set(cachedProjects.slice(0, initialLimit).map((p) => p.id));
      for (const p of cachedProjects) {
        p.showFirst = defaultFirst.has(p.id);
      }
    }

    const curSelected = cachedProjects.filter((p) => p.showFirst === true);
    const nextVal = !proj.showFirst;

    if (nextVal && curSelected.length >= initialLimit) {
      showToast(`You already selected ${initialLimit} projects to show first. Unselect one first (or switch max to 11).`, true);
      return;
    }

    try {
      // Persist explicit flags cleanly
      if (!anyExplicit) {
        await Promise.all(
          cachedProjects.map((p) =>
            apiJson(`/api/projects/${p.id}`, {
              method: 'PUT',
              body: JSON.stringify({ showFirst: p.id === proj.id ? nextVal : !!p.showFirst })
            })
          )
        );
      } else {
        await apiJson(`/api/projects/${proj.id}`, {
          method: 'PUT',
          body: JSON.stringify({ showFirst: nextVal })
        });
      }
      proj.showFirst = nextVal;

      // Group all "Shown first" projects at the top so masonry packs them cleanly before "See more"
      const firstGroup = cachedProjects.filter((p) => p.showFirst === true);
      const restGroup = cachedProjects.filter((p) => p.showFirst !== true);
      const orderedIds = [...firstGroup, ...restGroup].map((p) => p.id);
      cachedProjects = await apiJson('/api/projects/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: orderedIds })
      });

      if (typeof window.__fdRefreshProjects === 'function') {
        await window.__fdRefreshProjects();
      }
      decorateProjectRows();
      showToast(nextVal ? 'Added to initial portfolio view!' : 'Moved to "See more" section!');
    } catch (err) {
      showToast(err.message || 'Could not update project visibility', true);
    }
  }

  async function shuffleSelectedFirstOnly() {
    await syncPortfolioData();
    if (cachedProjects.length < 2) {
      showToast('Add at least 2 projects to shuffle their arrangement.');
      return;
    }
    const firstSet = computeEffectiveFirstIds(cachedProjects, initialLimit);
    const firstGroup = cachedProjects.filter((p) => firstSet.has(p.id));
    const restGroup = cachedProjects.filter((p) => !firstSet.has(p.id));

    if (firstGroup.length < 2) {
      showToast('Select at least 2 "Shown first" projects to shuffle them.');
      return;
    }

    const prevKey = firstGroup.map((p) => p.id).join(',');
    const shuffled = [...firstGroup];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.map((p) => p.id).join(',') === prevKey) {
      shuffled.push(shuffled.shift());
    }

    try {
      const nextIds = [...shuffled, ...restGroup].map((p) => p.id);
      cachedProjects = await apiJson('/api/projects/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: nextIds })
      });
      if (typeof window.__fdRefreshProjects === 'function') {
        await window.__fdRefreshProjects();
      }
      decorateProjectRows();
      showToast(`Shuffled the ${shuffled.length} selected "Shown first" projects!`);
    } catch (err) {
      showToast(err.message || 'Could not shuffle selected projects', true);
    }
  }

  function decorateProjectRows() {
    if (decorating) return;
    const listEl = document.getElementById('projList');
    if (!listEl) return;
    decorating = true;
    try {
      const firstSet = computeEffectiveFirstIds(cachedProjects, initialLimit);
      updateCurationSummary(firstSet);

      const rows = Array.from(listEl.querySelectorAll(':scope > .prow'));
      rows.forEach((row, idx) => {
        const proj = cachedProjects[idx];
        const ctrls = row.querySelector('.prow__controls');
        if (!proj || !ctrls) return;

        let btn = ctrls.querySelector('.az-first-btn');
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'az-first-btn';
          ctrls.prepend(btn);
        }
        const isFirst = firstSet.has(proj.id);
        btn.classList.toggle('is-active', isFirst);
        btn.textContent = isFirst ? '★ Shown first' : '+ In See more';
        btn.title = isFirst
          ? 'Shown in the initial portfolio view — click to move into "See more"'
          : 'Hidden under "See more" — click to show at first';
        btn.onclick = (e) => {
          e.stopPropagation();
          toggleProjectShowFirst(proj);
        };
      });
    } finally {
      decorating = false;
    }
  }

  function injectPortfolioCurationUI() {
    const projView = document.getElementById('projListView');
    const projList = document.getElementById('projList');
    if (!projView || !projList || document.getElementById('azCurationBar')) return;

    const bar = document.createElement('div');
    bar.className = 'az-curation-bar';
    bar.id = 'azCurationBar';
    bar.innerHTML = `
      <div class="az-curation-bar__meta">
        <strong id="azCurCountTitle">Initial Portfolio View: 0 of 10 max shown at first</strong>
        <span id="azCurCountSub">Choose which 10 or 11 projects show at first; remaining projects appear under "See more".</span>
      </div>
      <div class="az-curation-bar__actions">
        <select class="az-curation-select" id="azInitialLimitSelect" aria-label="Max initial projects">
          <option value="10">Show up to 10 at first</option>
          <option value="11">Show up to 11 at first</option>
        </select>
        <button class="btn btn--ghost" id="btnShuffleSelectedFirst" type="button" title="Shuffle only the selected 10 or 11 Shown First projects">
          ↻ Shuffle Selected
        </button>
      </div>
    `;
    projView.insertBefore(bar, projList);

    document.getElementById('azInitialLimitSelect')?.addEventListener('change', async (e) => {
      const nextLim = Number(e.target.value) === 11 ? 11 : 10;
      initialLimit = nextLim;
      try {
        await apiJson('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({ portfolioInitialLimit: nextLim })
        });
        decorateProjectRows();
        showToast(`Initial portfolio showcase set to ${nextLim} projects!`);
      } catch (err) {
        showToast(err.message || 'Could not save showcase limit', true);
      }
    });

    document.getElementById('btnShuffleSelectedFirst')?.addEventListener('click', shuffleSelectedFirstOnly);

    // Also upgrade the main Reshuffle button so it shuffles ONLY the 10 or 11 selected "Shown first" projects!
    const origReshuffle = document.getElementById('btnReshuffleProjects');
    if (origReshuffle) {
      origReshuffle.title = 'Shuffle the selected 10 or 11 Shown First projects';
      origReshuffle.addEventListener('click', (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        shuffleSelectedFirstOnly();
      }, true);
    }

    if ('MutationObserver' in window) {
      const mo = new MutationObserver(() => {
        if (!decorating) syncPortfolioData();
      });
      mo.observe(projList, { childList: true });
    }

    syncPortfolioData();
  }

  // ============================================================
  // 2. SOCIAL MEDIA LINKS (LINKEDIN, INSTAGRAM, FACEBOOK) +
  //    3. HERO DEDICATED OFFER BOXES EDITOR
  // ============================================================
  function injectSettingsExtensions() {
    const tabSettings = document.getElementById('tab_settings');
    if (!tabSettings || document.getElementById('azOfferAdminCard')) return;

    // Card A: Social Media Links with Instant Appearing/Hiding Icons
    const socCard = document.createElement('section');
    socCard.className = 'card';
    socCard.id = 'azSocialAdminCard';
    socCard.style.marginBottom = '22px';
    socCard.innerHTML = `
      <div class="card__head">
        <div>
          <h2>Social Media Links <span class="tag">Auto-Showing Icons</span></h2>
          <p class="muted">Paste your LinkedIn, Instagram, or Facebook link below. Each icon appears immediately when its link is pasted — and stays completely hidden when left empty.</p>
        </div>
      </div>

      <div class="az-soc-grid">
        <div class="az-soc-row">
          <label>LinkedIn URL
            <input id="az_linkedinUrl" placeholder="https://www.linkedin.com/company/…" autocomplete="url" />
          </label>
          <a class="az-soc-badge" id="azPrev_linkedinUrl" href="#" target="_blank" rel="noopener noreferrer" title="LinkedIn icon active on website" hidden>${SOCIAL_SVGS.linkedin}</a>
        </div>

        <div class="az-soc-row">
          <label>Instagram URL
            <input id="az_instagramUrl" placeholder="https://www.instagram.com/…" autocomplete="url" />
          </label>
          <a class="az-soc-badge" id="azPrev_instagramUrl" href="#" target="_blank" rel="noopener noreferrer" title="Instagram icon active on website" hidden>${SOCIAL_SVGS.instagram}</a>
        </div>

        <div class="az-soc-row">
          <label>Facebook URL
            <input id="az_facebookUrl" placeholder="https://www.facebook.com/…" autocomplete="url" />
          </label>
          <a class="az-soc-badge" id="azPrev_facebookUrl" href="#" target="_blank" rel="noopener noreferrer" title="Facebook icon active on website" hidden>${SOCIAL_SVGS.facebook}</a>
        </div>
      </div>

      <div class="save-bar" style="margin-top: 16px;">
        <button class="btn btn--primary" id="btnSaveSocialLinks" type="button">Save Social Links</button>
        <span class="msg" id="azSocialMsg"></span>
      </div>
    `;

    // Hero Dedicated Offer Boxes: own admin tab ("Hero Offers") with picture backgrounds
    let tabOffers = document.getElementById('tab_offers');
    if (!tabOffers) {
      tabOffers = document.createElement('div');
      tabOffers.id = 'tab_offers';
      tabOffers.hidden = true;
      tabSettings.parentNode.insertBefore(tabOffers, tabSettings);
      const settingsBtn = document.querySelector('.dtab[data-tab="settings"]');
      if (settingsBtn && !document.querySelector('.dtab[data-tab="offers"]')) {
        const offersBtn = document.createElement('button');
        offersBtn.className = 'dtab';
        offersBtn.type = 'button';
        offersBtn.setAttribute('data-tab', 'offers');
        offersBtn.textContent = 'Hero Offers';
        settingsBtn.parentNode.insertBefore(offersBtn, settingsBtn);
        offersBtn.addEventListener('click', () => {
          document.querySelectorAll('.dtab').forEach((b) => b.classList.toggle('is-active', b === offersBtn));
          document.querySelectorAll('#tab_portfolio, #tab_coaches, #tab_programs, #tab_clients, #tab_inquiries, #tab_settings')
            .forEach((t) => { t.hidden = true; });
          tabOffers.hidden = false;
        });
      }
      document.querySelectorAll('.dtab:not([data-tab="offers"])').forEach((b) => {
        b.addEventListener('click', () => { tabOffers.hidden = true; });
      });
    }

    const offerCard = document.createElement('section');
    offerCard.className = 'card';
    offerCard.id = 'azOfferAdminCard';
    offerCard.innerHTML = `
      <div class="card__head">
        <div>
          <h2>Hero Offer Boxes <span class="tag">Homepage Hero</span></h2>
          <p class="muted">Change the two offer boxes in the Hero section. Upload a picture to replace the red background, and edit the label, title, caption and link to any offer you want.</p>
        </div>
      </div>
      <datalist id="azOfferLinks">
        <option value="#contact">Contact form</option>
        <option value="#for-coaches">Coaches offer section</option>
        <option value="#work">Portfolio</option>
        <option value="#expertise">Expertise</option>
        <option value="#programs">Programs</option>
        <option value="/video-editing-for-coaches/">Coaches landing page</option>
      </datalist>

        <div class="az-offer-edit">
          <div class="az-offer-edit__preview">
            <span class="az-offer-edit__label">Left box: live preview</span>
            <div class="az-offer-prev" id="azOfferPrev1">
              <span class="az-offer-prev__top" data-prev="top"></span>
              <div class="az-offer-prev__bot">
                <strong data-prev="title"></strong>
                <span data-prev="caption"></span>
              </div>
            </div>
          </div>
          <div class="az-offer-edit__fields">
            <div class="az-offer-img-row">
              <button class="btn btn--primary btn--sm" type="button" data-offer-upload="1">Upload picture</button>
              <button class="btn btn--ghost btn--sm" type="button" data-offer-clear="1">Use red background</button>
              <input type="file" accept="image/*" id="az_offer1ImageFile" hidden />
              <span class="msg" id="azOfferImgMsg1"></span>
            </div>
            <label>Or paste a picture link<input id="az_offer1Image" placeholder="https://… (leave empty for the red background)" /></label>
            <div class="az-offer-mobile">
              <span class="az-offer-edit__label">Phone cover (shows on phones only)</span>
              <div class="az-offer-mobile__row">
                <div class="az-offer-mframe" id="azOfferMFrame1" title="Drag to choose which part shows on phones">
                  <img id="azOfferMImg1" alt="" draggable="false" hidden />
                  <span class="az-offer-mframe__shade"></span>
                  <span class="az-offer-mframe__empty" id="azOfferMEmpty1">Red background</span>
                </div>
                <div class="az-offer-mobile__ctrl">
                  <div class="az-offer-img-row">
                    <button class="btn btn--primary btn--sm" type="button" data-offer-mupload="1">Upload phone cover</button>
                    <button class="btn btn--ghost btn--sm" type="button" data-offer-mclear="1">Use main picture</button>
                    <input type="file" accept="image/*" id="az_offer1ImageMobileFile" hidden />
                  </div>
                  <label>Or paste a phone picture link<input id="az_offer1ImageMobile" placeholder="Leave empty to use the main picture" /></label>
                  <label>Crop zoom<input type="range" min="100" max="300" step="1" value="100" id="az_offer1MZoom" /></label>
                  <div class="az-offer-img-row">
                    <button class="btn btn--ghost btn--sm" type="button" data-offer-mreset="1">Reset crop</button>
                    <span class="msg" id="azOfferMMsg1"></span>
                  </div>
                  <input type="hidden" id="az_offer1MX" value="50" />
                  <input type="hidden" id="az_offer1MY" value="50" />
                </div>
              </div>
              <p class="muted" style="margin: 6px 0 0; font-size: 12px;">Drag the picture inside the frame and use the zoom to crop it for phones. This works on your phone cover, or on the main picture when no phone cover is set.</p>
            </div>
            <label>Top label<input id="az_offer1Top" placeholder="Dedicated Offer" /></label>
            <label>Offer title<input id="az_offer1Title" placeholder="Data Analytics" /></label>
            <label>Caption<input id="az_offer1Caption" placeholder="For business growth" /></label>
            <label>Where the box links to<input id="az_offer1Href" list="azOfferLinks" placeholder="#contact" /></label>
          </div>
        </div>
        <div class="az-offer-edit">
          <div class="az-offer-edit__preview">
            <span class="az-offer-edit__label">Right box: live preview</span>
            <div class="az-offer-prev" id="azOfferPrev2">
              <span class="az-offer-prev__top" data-prev="top"></span>
              <div class="az-offer-prev__bot">
                <strong data-prev="title"></strong>
                <span data-prev="caption"></span>
              </div>
            </div>
          </div>
          <div class="az-offer-edit__fields">
            <div class="az-offer-img-row">
              <button class="btn btn--primary btn--sm" type="button" data-offer-upload="2">Upload picture</button>
              <button class="btn btn--ghost btn--sm" type="button" data-offer-clear="2">Use red background</button>
              <input type="file" accept="image/*" id="az_offer2ImageFile" hidden />
              <span class="msg" id="azOfferImgMsg2"></span>
            </div>
            <label>Or paste a picture link<input id="az_offer2Image" placeholder="https://… (leave empty for the red background)" /></label>
            <div class="az-offer-mobile">
              <span class="az-offer-edit__label">Phone cover (shows on phones only)</span>
              <div class="az-offer-mobile__row">
                <div class="az-offer-mframe" id="azOfferMFrame2" title="Drag to choose which part shows on phones">
                  <img id="azOfferMImg2" alt="" draggable="false" hidden />
                  <span class="az-offer-mframe__shade"></span>
                  <span class="az-offer-mframe__empty" id="azOfferMEmpty2">Red background</span>
                </div>
                <div class="az-offer-mobile__ctrl">
                  <div class="az-offer-img-row">
                    <button class="btn btn--primary btn--sm" type="button" data-offer-mupload="2">Upload phone cover</button>
                    <button class="btn btn--ghost btn--sm" type="button" data-offer-mclear="2">Use main picture</button>
                    <input type="file" accept="image/*" id="az_offer2ImageMobileFile" hidden />
                  </div>
                  <label>Or paste a phone picture link<input id="az_offer2ImageMobile" placeholder="Leave empty to use the main picture" /></label>
                  <label>Crop zoom<input type="range" min="100" max="300" step="1" value="100" id="az_offer2MZoom" /></label>
                  <div class="az-offer-img-row">
                    <button class="btn btn--ghost btn--sm" type="button" data-offer-mreset="2">Reset crop</button>
                    <span class="msg" id="azOfferMMsg2"></span>
                  </div>
                  <input type="hidden" id="az_offer2MX" value="50" />
                  <input type="hidden" id="az_offer2MY" value="50" />
                </div>
              </div>
              <p class="muted" style="margin: 6px 0 0; font-size: 12px;">Drag the picture inside the frame and use the zoom to crop it for phones. This works on your phone cover, or on the main picture when no phone cover is set.</p>
            </div>
            <label>Top label<input id="az_offer2Top" placeholder="Dedicated Offer" /></label>
            <label>Offer title<input id="az_offer2Title" placeholder="Coaches" /></label>
            <label>Caption<input id="az_offer2Caption" placeholder="Video editing &amp; branded content" /></label>
            <label>Where the box links to<input id="az_offer2Href" list="azOfferLinks" placeholder="#for-coaches" /></label>
          </div>
        </div>
      <p class="muted" style="margin-top: 14px;">Tip: a box that links to <strong>#contact</strong> pre selects its title as the service in the contact form. Main pictures look best in portrait (about 3:4). On phones the boxes are short and wide, so use the phone cover or crop below. A soft dark shade is added automatically so the text stays readable.</p>
      <div class="save-bar" style="margin-top: 18px;">
        <button class="btn btn--primary" id="btnSaveOfferBoxes" type="button">Save Hero Offers</button>
        <button class="btn btn--ghost" id="btnResetOfferBoxes" type="button">Reset to defaults</button>
        <span class="msg" id="azOfferMsg"></span>
      </div>
    `;
    tabOffers.appendChild(offerCard);
    tabSettings.prepend(socCard);

    // Card C: Additional WhatsApp Numbers, Emails/Gmails & Phone Numbers inside Brand & Contact Details
    const saveBtn = document.getElementById('save');
    const saveBar = saveBtn ? saveBtn.closest('.save-bar') : null;
    if (saveBar && saveBar.parentNode && !document.getElementById('azExtraContactsWrap')) {
      const extraWrap = document.createElement('div');
      extraWrap.className = 'az-extra-contacts';
      extraWrap.id = 'azExtraContactsWrap';
      extraWrap.innerHTML = `
        <div>
          <h3 style="margin: 0 0 4px;">Additional WhatsApp, Email / Gmail &amp; Phone Contacts</h3>
          <p class="muted" style="margin: 0;">Add extra WhatsApp numbers, Gmail / email addresses, or phone numbers to display alongside your primary contacts on the website.</p>
        </div>

        <div class="az-extra-group">
          <div class="az-extra-group__head">
            <strong>Extra WhatsApp Numbers</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-add-extra="extraWhatsapps">+ Add WhatsApp number</button>
          </div>
          <div class="az-extra-list" id="azList_extraWhatsapps"></div>
        </div>

        <div class="az-extra-group">
          <div class="az-extra-group__head">
            <strong>Extra Email / Gmail Addresses</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-add-extra="extraEmails">+ Add Email / Gmail</button>
          </div>
          <div class="az-extra-list" id="azList_extraEmails"></div>
        </div>

        <div class="az-extra-group">
          <div class="az-extra-group__head">
            <strong>Extra Phone Numbers</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-add-extra="extraPhones">+ Add Phone number</button>
          </div>
          <div class="az-extra-list" id="azList_extraPhones"></div>
        </div>
      `;
      saveBar.parentNode.insertBefore(extraWrap, saveBar);
    }

    const EXTRA_META = {
      extraWhatsapps: { type: 'tel', placeholder: 'e.g. +234 800 000 0000' },
      extraEmails: { type: 'email', placeholder: 'e.g. secondname@gmail.com' },
      extraPhones: { type: 'tel', placeholder: 'e.g. +234 800 000 0000' }
    };

    const addExtraContactRow = (key, initialVal = '', focusInput = false) => {
      const list = document.getElementById('azList_' + key);
      const meta = EXTRA_META[key];
      if (!list || !meta) return;
      const row = document.createElement('div');
      row.className = 'az-extra-row';
      const inp = document.createElement('input');
      inp.type = meta.type;
      inp.placeholder = meta.placeholder;
      inp.value = initialVal;
      inp.addEventListener('change', () => saveExtraContacts(false));
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'btn btn--ghost btn--sm';
      rm.textContent = 'Remove';
      rm.addEventListener('click', () => {
        row.remove();
        saveExtraContacts(false);
      });
      row.append(inp, rm);
      list.appendChild(row);
      if (focusInput) inp.focus();
    };

    document.querySelectorAll('[data-add-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        addExtraContactRow(btn.getAttribute('data-add-extra'), '', true);
      });
    });

    const collectExtraContacts = () => {
      const out = {};
      Object.keys(EXTRA_META).forEach((key) => {
        const list = document.getElementById('azList_' + key);
        out[key] = list
          ? Array.from(list.querySelectorAll('input'))
              .map((i) => i.value.trim())
              .filter(Boolean)
          : [];
      });
      return out;
    };

    const saveExtraContacts = async (showNotice = false) => {
      try {
        await apiJson('/api/settings', {
          method: 'PUT',
          body: JSON.stringify(collectExtraContacts())
        });
        if (showNotice) showToast('Additional contact numbers & emails saved!');
      } catch (err) {
        if (showNotice) showToast(err.message || 'Could not save extra contacts', true);
      }
    };

    const socKeys = ['linkedinUrl', 'instagramUrl', 'facebookUrl'];
    const offerKeys = Object.keys(OFFER_DEFAULTS);
    const offerImageKeys = ['offer1Image', 'offer2Image', 'offer1ImageMobile', 'offer2ImageMobile'];

    const safeCssUrl = (u) => String(u || '').trim().replace(/["\\\n\r]/g, '');
    const refreshOfferPreview = (n) => {
      const box = document.getElementById('azOfferPrev' + n);
      if (!box) return;
      const val = (id) => {
        const inp = document.getElementById('az_offer' + n + id);
        return inp ? inp.value.trim() : '';
      };
      box.querySelector('[data-prev="top"]').textContent = val('Top') || OFFER_DEFAULTS['offer' + n + 'Top'];
      box.querySelector('[data-prev="title"]').textContent = val('Title') || OFFER_DEFAULTS['offer' + n + 'Title'];
      box.querySelector('[data-prev="caption"]').textContent = val('Caption') || OFFER_DEFAULTS['offer' + n + 'Caption'];
      const img = safeCssUrl(val('Image'));
      box.classList.toggle('has-image', !!img);
      box.style.backgroundImage = img
        ? `linear-gradient(180deg, rgba(8,4,4,.5) 0%, rgba(8,4,4,.05) 38%, rgba(8,4,4,.78) 100%), url("${img}")`
        : '';
    };
    // ---- Phone cover + crop (focal point & zoom) ----
    const clampN = (v, lo, hi, d) => {
      const x = Number(v);
      return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
    };
    const getCrop = (n) => ({
      x: clampN(document.getElementById('az_offer' + n + 'MX')?.value, 0, 100, 50),
      y: clampN(document.getElementById('az_offer' + n + 'MY')?.value, 0, 100, 50),
      z: clampN(document.getElementById('az_offer' + n + 'MZoom')?.value, 100, 300, 100)
    });
    const setCrop = (n, c) => {
      const mx = document.getElementById('az_offer' + n + 'MX');
      const my = document.getElementById('az_offer' + n + 'MY');
      const mz = document.getElementById('az_offer' + n + 'MZoom');
      if (mx) mx.value = String(Math.round(clampN(c.x, 0, 100, 50) * 10) / 10);
      if (my) my.value = String(Math.round(clampN(c.y, 0, 100, 50) * 10) / 10);
      if (mz) mz.value = String(Math.round(clampN(c.z, 100, 300, 100)));
    };
    const cropPayload = () => {
      const out = {};
      [1, 2].forEach((n) => {
        const c = getCrop(n);
        out['offer' + n + 'MobileX'] = c.x;
        out['offer' + n + 'MobileY'] = c.y;
        out['offer' + n + 'MobileZoom'] = c.z;
      });
      return out;
    };
    const refreshMobileFrame = (n) => {
      const img = document.getElementById('azOfferMImg' + n);
      const empty = document.getElementById('azOfferMEmpty' + n);
      if (!img) return;
      const mob = safeCssUrl(document.getElementById('az_offer' + n + 'ImageMobile')?.value);
      const desk = safeCssUrl(document.getElementById('az_offer' + n + 'Image')?.value);
      const src = mob || desk;
      if (src) {
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        img.hidden = false;
        if (empty) empty.hidden = true;
      } else {
        img.removeAttribute('src');
        img.hidden = true;
        if (empty) empty.hidden = false;
      }
      const c = getCrop(n);
      img.style.objectPosition = c.x + '% ' + c.y + '%';
      img.style.transformOrigin = c.x + '% ' + c.y + '%';
      img.style.transform = 'scale(' + (c.z / 100) + ')';
    };
    const cropSaveTimers = {};
    const queueCropSave = (n) => {
      clearTimeout(cropSaveTimers[n]);
      cropSaveTimers[n] = setTimeout(async () => {
        const msg = document.getElementById('azOfferMMsg' + n);
        try {
          await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify(cropPayload()) });
          if (msg) { msg.textContent = 'Phone crop saved.'; setTimeout(() => { if (msg.textContent === 'Phone crop saved.') msg.textContent = ''; }, 2200); }
        } catch (err) {
          if (msg) msg.textContent = err.message || 'Could not save crop';
        }
      }, 450);
    };
    [1, 2].forEach((n) => {
      const frame = document.getElementById('azOfferMFrame' + n);
      let drag = null;
      frame?.addEventListener('pointerdown', (e) => {
        const img = document.getElementById('azOfferMImg' + n);
        if (!img || img.hidden) return;
        frame.setPointerCapture(e.pointerId);
        frame.classList.add('is-dragging');
        drag = { x: e.clientX, y: e.clientY, start: getCrop(n) };
      });
      frame?.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const r = frame.getBoundingClientRect();
        const k = 1.6 / (drag.start.z / 100);
        setCrop(n, {
          x: drag.start.x - ((e.clientX - drag.x) / r.width) * 100 * k,
          y: drag.start.y - ((e.clientY - drag.y) / r.height) * 100 * k,
          z: drag.start.z
        });
        refreshMobileFrame(n);
      });
      const endDrag = () => {
        if (!drag) return;
        drag = null;
        frame.classList.remove('is-dragging');
        queueCropSave(n);
      };
      frame?.addEventListener('pointerup', endDrag);
      frame?.addEventListener('pointercancel', endDrag);
      document.getElementById('az_offer' + n + 'MZoom')?.addEventListener('input', () => {
        refreshMobileFrame(n);
        queueCropSave(n);
      });
      document.querySelector(`[data-offer-mreset="${n}"]`)?.addEventListener('click', () => {
        setCrop(n, { x: 50, y: 50, z: 100 });
        refreshMobileFrame(n);
        queueCropSave(n);
      });
      document.getElementById('az_offer' + n + 'ImageMobile')?.addEventListener('input', () => refreshMobileFrame(n));
      document.getElementById('az_offer' + n + 'Image')?.addEventListener('input', () => refreshMobileFrame(n));
      document.querySelector(`[data-offer-mclear="${n}"]`)?.addEventListener('click', () => {
        const inp = document.getElementById('az_offer' + n + 'ImageMobile');
        if (inp) inp.value = '';
        refreshMobileFrame(n);
        saveOfferSettings(true);
      });
      const mFile = document.getElementById('az_offer' + n + 'ImageMobileFile');
      document.querySelector(`[data-offer-mupload="${n}"]`)?.addEventListener('click', () => mFile?.click());
      mFile?.addEventListener('change', async () => {
        const f = mFile.files && mFile.files[0];
        mFile.value = '';
        if (!f) return;
        const msg = document.getElementById('azOfferMMsg' + n);
        const uploader = window.BehanceStudio && window.BehanceStudio.uploadMediaFile;
        if (!uploader) { if (msg) msg.textContent = 'Uploader not ready, reload the page.'; return; }
        try {
          if (msg) msg.textContent = 'Uploading…';
          const out = await uploader(f, (pct) => { if (msg) msg.textContent = `Uploading ${pct}%…`; });
          const inp = document.getElementById('az_offer' + n + 'ImageMobile');
          if (inp && out && out.url) inp.value = out.url;
          setCrop(n, { x: 50, y: 50, z: 100 });
          refreshMobileFrame(n);
          await saveOfferSettings(true);
          if (msg) { msg.textContent = 'Phone cover added.'; setTimeout(() => { if (msg.textContent === 'Phone cover added.') msg.textContent = ''; }, 3000); }
        } catch (err) {
          if (msg) msg.textContent = err.message || 'Upload failed';
        }
      });
    });

    [1, 2].forEach((n) => {
      ['Top', 'Title', 'Caption', 'Image'].forEach((f) => {
        document.getElementById('az_offer' + n + f)?.addEventListener('input', () => refreshOfferPreview(n));
      });
      const fileInp = document.getElementById('az_offer' + n + 'ImageFile');
      document.querySelector(`[data-offer-upload="${n}"]`)?.addEventListener('click', () => fileInp?.click());
      document.querySelector(`[data-offer-clear="${n}"]`)?.addEventListener('click', () => {
        const inp = document.getElementById('az_offer' + n + 'Image');
        if (inp) inp.value = '';
        refreshOfferPreview(n);
        refreshMobileFrame(n);
        saveOfferSettings(true);
      });
      fileInp?.addEventListener('change', async () => {
        const f = fileInp.files && fileInp.files[0];
        fileInp.value = '';
        if (!f) return;
        const msg = document.getElementById('azOfferImgMsg' + n);
        const uploader = window.BehanceStudio && window.BehanceStudio.uploadMediaFile;
        if (!uploader) { if (msg) msg.textContent = 'Uploader not ready, reload the page.'; return; }
        try {
          if (msg) msg.textContent = 'Uploading…';
          const out = await uploader(f, (pct) => { if (msg) msg.textContent = `Uploading ${pct}%…`; });
          const inp = document.getElementById('az_offer' + n + 'Image');
          if (inp && out && out.url) inp.value = out.url;
          refreshOfferPreview(n);
          refreshMobileFrame(n);
          if (msg) msg.textContent = 'Picture added.';
          await saveOfferSettings(true);
          setTimeout(() => { if (msg && msg.textContent === 'Picture added.') msg.textContent = ''; }, 3000);
        } catch (err) {
          if (msg) msg.textContent = err.message || 'Upload failed';
        }
      });
    });

    const refreshSocialBadge = (key) => {
      const inp = document.getElementById('az_' + key);
      const badge = document.getElementById('azPrev_' + key);
      if (!inp || !badge) return;
      const clean = normalizeUrl(inp.value);
      if (clean) {
        badge.href = clean;
        badge.hidden = false;
      } else {
        badge.removeAttribute('href');
        badge.hidden = true;
      }
    };

    let autoSaveTimer = null;
    const saveSocials = async (showMsg = true) => {
      const payload = {};
      socKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        payload[k] = normalizeUrl(inp ? inp.value : '');
      });
      const msgEl = document.getElementById('azSocialMsg');
      if (showMsg && msgEl) msgEl.textContent = 'Saving…';
      try {
        await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
        if (msgEl) {
          msgEl.textContent = 'Saved! Active social icons updated on live site.';
          setTimeout(() => { if (msgEl.textContent.startsWith('Saved')) msgEl.textContent = ''; }, 3000);
        }
      } catch (err) {
        if (showMsg && msgEl) msgEl.textContent = err.message || 'Sign in required to save';
      }
    };

    socKeys.forEach((k) => {
      const inp = document.getElementById('az_' + k);
      inp?.addEventListener('input', () => {
        refreshSocialBadge(k);
        clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => saveSocials(false), 500);
      });
    });
    document.getElementById('btnSaveSocialLinks')?.addEventListener('click', () => saveSocials(true));

    const populateAll = (s = {}) => {
      socKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        if (inp) inp.value = typeof s[k] === 'string' ? s[k] : '';
        refreshSocialBadge(k);
      });
      offerKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        if (inp) inp.value = (typeof s[k] === 'string' && s[k].trim()) ? s[k] : OFFER_DEFAULTS[k];
      });
      offerImageKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        if (inp) inp.value = typeof s[k] === 'string' ? s[k] : '';
      });
      refreshOfferPreview(1);
      refreshOfferPreview(2);
      [1, 2].forEach((n) => {
        setCrop(n, { x: s['offer' + n + 'MobileX'], y: s['offer' + n + 'MobileY'], z: s['offer' + n + 'MobileZoom'] });
        refreshMobileFrame(n);
      });
      Object.keys(EXTRA_META).forEach((key) => {
        const list = document.getElementById('azList_' + key);
        if (!list) return;
        list.innerHTML = '';
        if (Array.isArray(s[key])) {
          s[key].forEach((val) => {
            if (typeof val === 'string' && val.trim()) addExtraContactRow(key, val.trim(), false);
          });
        }
      });
    };

    const saveOfferSettings = async (showStatus = true) => {
      const payload = {};
      offerKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        payload[k] = inp && inp.value.trim() ? inp.value.trim() : OFFER_DEFAULTS[k];
      });
      offerImageKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        payload[k] = inp ? safeCssUrl(inp.value) : '';
      });
      Object.assign(payload, cropPayload());
      const msgEl = document.getElementById('azOfferMsg');
      if (showStatus && msgEl) msgEl.textContent = 'Saving…';
      try {
        await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
        if (showStatus && msgEl) {
          msgEl.textContent = 'Saved! Hero offers updated on the live site.';
          setTimeout(() => { if (msgEl.textContent.startsWith('Saved')) msgEl.textContent = ''; }, 3200);
        }
      } catch (err) {
        if (showStatus && msgEl) msgEl.textContent = err.message || 'Could not save';
      }
    };

    document.getElementById('btnSaveOfferBoxes')?.addEventListener('click', () => saveOfferSettings(true));
    document.getElementById('btnResetOfferBoxes')?.addEventListener('click', () => {
      offerKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        if (inp) inp.value = OFFER_DEFAULTS[k];
      });
      offerImageKeys.forEach((k) => {
        const inp = document.getElementById('az_' + k);
        if (inp) inp.value = '';
      });
      refreshOfferPreview(1);
      refreshOfferPreview(2);
      [1, 2].forEach((n) => { setCrop(n, { x: 50, y: 50, z: 100 }); refreshMobileFrame(n); });
      saveOfferSettings(true);
    });

    // Persist extra contacts, socials & offer captions in ONE single atomic PUT /api/settings request on Save
    document.getElementById('save')?.addEventListener('click', () => {
      setTimeout(async () => {
        const merged = { ...collectExtraContacts() };
        socKeys.forEach((k) => {
          const inp = document.getElementById('az_' + k);
          merged[k] = normalizeUrl(inp ? inp.value : '');
        });
        offerKeys.forEach((k) => {
          const inp = document.getElementById('az_' + k);
          merged[k] = inp && inp.value.trim() ? inp.value.trim() : OFFER_DEFAULTS[k];
        });
        offerImageKeys.forEach((k) => {
          const inp = document.getElementById('az_' + k);
          merged[k] = inp ? safeCssUrl(inp.value) : '';
        });
        Object.assign(merged, cropPayload());
        try {
          await apiJson('/api/settings', {
            method: 'PUT',
            body: JSON.stringify(merged)
          });
        } catch (_) {}
      }, 450);
    });

    apiJson('/api/settings').then(populateAll).catch(() => populateAll({}));
  }

  function boot() {
    injectAdminStyles();
    injectPortfolioCurationUI();
    injectSettingsExtensions();
    document.getElementById('loginForm')?.addEventListener('submit', () => {
      setTimeout(() => {
        syncPortfolioData();
        apiJson('/api/settings')
          .then((s) => {
            ['linkedinUrl', 'instagramUrl', 'facebookUrl'].forEach((k) => {
              const inp = document.getElementById('az_' + k);
              if (inp) {
                inp.value = s[k] || '';
                inp.dispatchEvent(new Event('input'));
              }
            });
            ['extraWhatsapps', 'extraEmails', 'extraPhones'].forEach((key) => {
              const list = document.getElementById('azList_' + key);
              if (list && Array.isArray(s[key])) {
                list.innerHTML = '';
                s[key].forEach((v) => {
                  if (typeof v === 'string' && v.trim()) {
                    const addBtn = document.querySelector(`[data-add-extra="${key}"]`);
                    addBtn?.click();
                    const lastInp = list.querySelector('.az-extra-row:last-child input');
                    if (lastInp) lastInp.value = v.trim();
                  }
                });
              }
            });
          })
          .catch(() => {});
      }, 650);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
