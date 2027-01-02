/* FD Studio navigation: 8 big tabs (Chats, Clients, Team, Workspaces, Browser, Leads, Website, Settings).
   Desktop: tabs in the top bar. Phone and app: a bottom bar, and you swipe left or right to move between them.
   The old section buttons stay in the page (hidden) so every existing screen keeps working. */
(function () {
  'use strict';
  if (window.FDShell) return;
  var KEY = 'fdShell.v1';
  var I = {
    chats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/></svg>',
    clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/></svg>',
    leads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/></svg>',
    website: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
    workspaces: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5v5l4-2.5z"/></svg>',
    browser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    leadsys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>',
    arena: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="17" r="2.2"/><circle cx="19" cy="17" r="2.2"/><path d="M12 7.2v3.6M10.4 12.9 6.6 15.4M13.6 12.9l3.8 2.5"/><circle cx="12" cy="12.4" r="1.6"/></svg>',
    site: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>'
  };
  var MAJORS = [
    { id: 'chats', label: 'Chats', portal: 'chats' },
    { id: 'clients', label: 'Clients', portal: 'clients' },
    { id: 'team', label: 'Team', tab: 'team' },
    { id: 'workspaces', label: 'Workspaces', tab: 'workspaces' },
    { id: 'browser', label: 'Browser', tab: 'browser' },
    { id: 'leads', label: 'Leads', subs: [['requests', 'Requests', 'portal:requests'], ['spots', 'Spots', 'spots'], ['coachlink', 'Coach link', 'coachlink'], ['inquiries', 'Inquiries', 'inquiries'], ['found', 'Found online', 'foundleads']] },
    { id: 'leadsys', label: 'Leads System', tab: 'leadsys' },
    { id: 'arena', label: 'Arena', tab: 'arena' },
    { id: 'website', label: 'Website', subs: [['portfolio', 'Portfolio', 'portfolio'], ['coaches', 'Coaches videos', 'coaches'], ['programs', 'Programs', 'programs'], ['logos', 'Logos', 'clients'], ['offers', 'Hero offers', 'offers'], ['skills', 'Design skills', 'skills']] },
    { id: 'settings', label: 'Settings', tab: 'settings' }
  ];
  // which big tab an old section button belongs to
  var OF_TAB = { spots: ['leads', 'spots'], coachlink: ['leads', 'coachlink'], inquiries: ['leads', 'inquiries'], foundleads: ['leads', 'found'], browser: ['browser', ''], leadsys: ['leadsys', null], arena: ['arena', null], portfolio: ['website', 'portfolio'], coaches: ['website', 'coaches'], programs: ['website', 'programs'], clients: ['website', 'logos'], offers: ['website', 'offers'], skills: ['website', 'skills'], settings: ['settings', null], team: ['team', null], workspaces: ['workspaces', null] };

  var st = { major: 'chats', subs: { leads: 'requests', website: 'portfolio' } };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved && saved.major) { st.major = saved.major; st.subs = Object.assign(st.subs, saved.subs || {}); } } catch (_) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {} }
  var badges = {};
  var nav, sub, built = false, clicking = false;

  function majorOf(id) { for (var i = 0; i < MAJORS.length; i++) if (MAJORS[i].id === id) return MAJORS[i]; return MAJORS[0]; }
  function hidePanels() { document.querySelectorAll('#dash [id^="tab_"]').forEach(function (t) { t.hidden = true; }); document.body.classList.remove('pa-in-chats', 'pa-chat-open'); }
  function clickTab(name) {
    var b = document.querySelector('.dtab[data-tab="' + name + '"]');
    if (!b) return false;
    hidePanels(); clicking = true; try { b.click(); } finally { clicking = false; }
    return true;
  }

  function go(majorId, subId, dir) {
    var m = majorOf(majorId);
    st.major = m.id;
    if (m.subs) { if (subId) st.subs[m.id] = subId; subId = st.subs[m.id] || m.subs[0][0]; }
    save();
    if (m.portal) { if (window.FDPortalAdmin) { hidePanels(); FDPortalAdmin.show(m.portal); } }
    else if (m.tab) clickTab(m.tab);
    else {
      var s = m.subs.filter(function (x) { return x[0] === subId; })[0] || m.subs[0];
      if (s[2].indexOf('portal:') === 0) { if (window.FDPortalAdmin) { hidePanels(); FDPortalAdmin.show(s[2].slice(7)); } }
      else clickTab(s[2]);
    }
    draw();
    if (dir) slide(dir);
    window.scrollTo(0, 0);
  }
  function mark(majorId, subId) {
    var m = majorOf(majorId);
    st.major = m.id;
    if (m.subs && subId && m.subs.some(function (x) { return x[0] === subId; })) st.subs[m.id] = subId;
    save(); draw();
  }
  function badge(id, n) {
    badges[id] = n || 0;
    if (id === 'requests') badges.leads = badges.requests;
    draw();
  }

  function draw() {
    if (!built) return;
    nav.innerHTML = MAJORS.map(function (m) {
      var n = badges[m.id] || 0;
      return '<button type="button" class="fs-tab' + (m.id === st.major ? ' is-on' : '') + '" data-major="' + m.id + '" aria-label="' + m.label + '" title="' + m.label + '">' +
        '<span class="fs-tab__ic">' + I[m.id] + (n ? '<span class="fs-dot">' + (n > 99 ? '99+' : n) + '</span>' : '') + '</span><span class="fs-tab__l">' + m.label + '</span></button>';
    }).join('') + moreBtn();
    if (more && !more.hidden) drawMore();
    var m = majorOf(st.major);
    if (m.subs) {
      var cur = st.subs[m.id] || m.subs[0][0];
      sub.hidden = false;
      sub.innerHTML = '<div class="fs-sub__in">' + m.subs.map(function (s) {
        var n = badges[s[0]] || 0;
        return '<button type="button" class="fs-subtab' + (s[0] === cur ? ' is-on' : '') + '" data-sub="' + s[0] + '">' + s[1] + (n ? '<span class="fs-dot fs-dot--in">' + n + '</span>' : '') + '</button>';
      }).join('') + '</div>';
      var on = sub.querySelector('.is-on'); if (on && on.scrollIntoView) { var r = on.getBoundingClientRect(), pr = sub.getBoundingClientRect(); if (r.right > pr.right || r.left < pr.left) sub.firstChild.scrollLeft += r.left - pr.left - 16; }
    } else { sub.hidden = true; sub.innerHTML = ''; }
    document.body.setAttribute('data-major', st.major);
  }

  // ---------- phone: 4 main tabs + "More" (Task 57: the 8 labels no longer squeeze into one bar) ----------
  var EXTRA = ['browser', 'leads', 'arena', 'website', 'settings'], more = null;
  I.more = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
  function moreBtn() {
    var n = EXTRA.reduce(function (t, id) { return t + (badges[id] || 0); }, 0);
    return '<button type="button" class="fs-tab fs-more' + (EXTRA.indexOf(st.major) >= 0 ? ' is-on' : '') + '" data-more aria-label="More sections" aria-haspopup="dialog">' +
      '<span class="fs-tab__ic">' + I.more + (n ? '<span class="fs-dot">' + (n > 99 ? '99+' : n) + '</span>' : '') + '</span><span class="fs-tab__l">' + (EXTRA.indexOf(st.major) >= 0 ? majorOf(st.major).label : 'More') + '</span></button>';
  }
  var MORE_SUB = { browser: 'Search the web for leads and media', leads: 'Requests, spots, coach link, inquiries, found online', leadsys: 'Cold email: leads, inboxes, campaigns, replies', arena: 'AI agent teams that research and rank leads', website: 'Portfolio, programs, logos, offers, design skills', settings: 'Your details, alerts, app and log out' };
  function drawMore() {
    more.innerHTML = '<div class="fs-more__bg" data-close></div><div class="fs-more__sheet" role="dialog" aria-label="More sections"><i class="fs-more__grab"></i>' +
      EXTRA.map(function (id) {
        var m = majorOf(id), n = badges[id] || 0;
        return '<button type="button" class="fs-more__row' + (st.major === id ? ' is-on' : '') + '" data-go="' + id + '"><span class="fs-more__ic">' + I[id] + '</span><span class="fs-more__t"><b>' + m.label + '</b><small>' + MORE_SUB[id] + '</small></span>' + (n ? '<span class="fs-dot fs-dot--in">' + (n > 99 ? '99+' : n) + '</span>' : '') + '</button>';
      }).join('') +
      '<a class="fs-more__row" href="/#work" target="_blank" rel="noopener"><span class="fs-more__ic">' + I.website + '</span><span class="fs-more__t"><b>View live site</b><small>Opens in a new tab</small></span></a></div>';
  }
  function openMore() {
    if (!more) {
      more = document.createElement('div'); more.className = 'fs-more-wrap'; more.hidden = true; document.body.appendChild(more);
      more.addEventListener('click', function (e) {
        var g = e.target.closest('[data-go]');
        if (g) { closeMore(); var from = idx(); go(g.getAttribute('data-go'), null, null); var to = idx(); if (to !== from) slide(to > from ? 1 : -1); return; }
        if (e.target.closest('[data-close]') || e.target.closest('a')) closeMore();
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && more && !more.hidden) closeMore(); });
    }
    drawMore(); more.hidden = false; requestAnimationFrame(function () { more.classList.add('is-open'); });
  }
  function closeMore() { if (!more) return; more.classList.remove('is-open'); setTimeout(function () { more.hidden = true; }, 200); }

  function slide(dir) {
    var main = document.querySelector('.dash__main'); if (!main) return;
    main.classList.remove('fs-in-l', 'fs-in-r'); void main.offsetWidth;
    main.classList.add(dir > 0 ? 'fs-in-l' : 'fs-in-r');
    setTimeout(function () { main.classList.remove('fs-in-l', 'fs-in-r'); }, 320);
  }

  // ---------- settings page: everything about the site and the app in one place ----------
  function buildSettings() {
    var set = document.getElementById('tab_settings'); if (!set || set.querySelector('#fsAccount')) return;
    var al = document.getElementById('btnSaveAlerts'); var alCard = al && al.closest('section');
    if (alCard) { alCard.style.marginTop = '22px'; set.appendChild(alCard); }
    var acc = document.createElement('section');
    acc.className = 'card'; acc.id = 'fsAccount'; acc.style.marginTop = '22px';
    acc.innerHTML = '<h2>App and account</h2><p class="muted">FD Studio on your phone, notifications, and signing out.</p>' +
      '<div class="fs-acc">' +
      '<button class="fs-acc__row" type="button" data-fs="app"><span>' + I.settings + '</span><b>App and notifications</b><i>' + I.site + '</i></button>' +
      '<a class="fs-acc__row" href="/#work" target="_blank" rel="noopener"><span>' + I.website + '</span><b>View live site</b><i>' + I.site + '</i></a>' +
      '<button class="fs-acc__row is-red" type="button" data-fs="logout"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg></span><b>Log out</b></button></div>';
    set.appendChild(acc);
    acc.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fs]'); if (!b) return;
      if (b.getAttribute('data-fs') === 'app') { if (window.FDApp) FDApp.openSettings(); else { var ab = document.getElementById('fdAppBtn'); if (ab) ab.click(); } }
      if (b.getAttribute('data-fs') === 'logout') { var lo = document.getElementById('logout'); if (lo) lo.click(); }
    });
  }

  // ---------- swipe between the big tabs (touch screens) ----------
  function blocked(t) {
    if (document.body.style.overflow === 'hidden') return true;
    if (document.querySelector('.fda:not([hidden])')) return true;
    if (document.querySelector('.dash__main.is-wide')) return true;
    var main = document.querySelector('.dash__main');
    if (!main || !main.contains(t)) return true;
    if (t.closest('input, textarea, select, audio, video, iframe, canvas, [contenteditable="true"], [data-noswipe], .pa-ctabs, .pa-item, .thumb-studio, .bhe, .plist [draggable="true"]')) return true;
    for (var el = t; el && el !== main; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 4) { var ox = getComputedStyle(el).overflowX; if (ox === 'auto' || ox === 'scroll') return true; }
    }
    return false;
  }
  function initSwipe() {
    var sx = 0, sy = 0, t0 = 0, lock = '', active = false, main = null;
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || !built) { active = false; return; }
      var t = e.target;
      var chatOpen = document.body.classList.contains('pa-chat-open');
      if (!chatOpen && blocked(t)) { active = false; return; }
      if (chatOpen && t.closest('input, textarea, select, audio, video, .pa-compose')) { active = false; return; }
      active = true; lock = ''; sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now();
      main = chatOpen ? document.querySelector('.pa-inbox__conv') : document.querySelector('.dash__main');
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!active) return;
      var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (!lock) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) lock = 'h'; else if (Math.abs(dy) > 10) { lock = 'v'; active = false; return; } }
      if (lock === 'h' && main) {
        var chatOpen = document.body.classList.contains('pa-chat-open');
        if (chatOpen && dx < 0) return;
        var edge = !chatOpen && ((dx > 0 && idx() === 0) || (dx < 0 && idx() === MAJORS.length - 1));
        main.style.transition = 'none';
        main.style.transform = 'translateX(' + (dx * (edge ? 0.12 : chatOpen ? 1 : 0.35)) + 'px)';
      }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!active) return; active = false;
      var dx = (e.changedTouches[0] || {}).clientX - sx, dy = (e.changedTouches[0] || {}).clientY - sy, dt = Date.now() - t0;
      var chatOpen = document.body.classList.contains('pa-chat-open');
      if (main) { main.style.transition = 'transform .22s ease'; main.style.transform = ''; var mm = main; setTimeout(function () { mm.style.transition = ''; }, 240); }
      if (lock !== 'h') return;
      var far = Math.abs(dx) > 70 || (Math.abs(dx) > 40 && dt < 250);
      if (!far || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (chatOpen) { if (dx > 0) { var bk = document.querySelector('[data-act="chat-back"]'); if (bk) bk.click(); } return; }
      var i = idx() + (dx < 0 ? 1 : -1);
      if (i < 0 || i >= MAJORS.length) return;
      go(MAJORS[i].id, null, dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('touchcancel', function () { active = false; if (main) main.style.transform = ''; }, { passive: true });
  }
  function idx() { for (var i = 0; i < MAJORS.length; i++) if (MAJORS[i].id === st.major) return i; return 0; }

  function build() {
    if (built) return;
    var bar = document.querySelector('.dash__bar'), mainEl = document.querySelector('.dash__main');
    if (!bar || !mainEl || !document.querySelector('.dtab[data-tab="portal"]')) return false;
    built = true;
    document.body.classList.add('has-fs');
    nav = document.createElement('nav');
    nav.className = 'fs-nav'; nav.setAttribute('aria-label', 'Studio sections');
    var brand = bar.querySelector('.dash__brand');
    brand.insertAdjacentElement('afterend', nav);
    var site = document.createElement('a');
    site.className = 'fs-site'; site.href = '/#work'; site.target = '_blank'; site.rel = 'noopener';
    site.innerHTML = '<span>View site</span>' + I.site;
    bar.appendChild(site);
    sub = document.createElement('div');
    sub.className = 'fs-sub'; sub.hidden = true;
    mainEl.insertBefore(sub, mainEl.firstChild);
    nav.addEventListener('click', function (e) {
      if (e.target.closest('[data-more]')) { if (more && !more.hidden) closeMore(); else openMore(); return; }
      var b = e.target.closest('[data-major]'); if (!b) return;
      var id = b.getAttribute('data-major');
      var from = idx(); go(id, null, null);
      var to = idx(); if (to !== from) slide(to > from ? 1 : -1);
    });
    sub.addEventListener('click', function (e) { var b = e.target.closest('[data-sub]'); if (b) go(st.major, b.getAttribute('data-sub')); });
    // other parts of the studio (the assistant, notifications) still press the old section buttons: follow them
    document.querySelector('.dash__tabs').addEventListener('click', function (e) {
      if (clicking) return;
      var b = e.target.closest('.dtab'); if (!b) return;
      var name = b.getAttribute('data-tab');
      if (name === 'portal') return; // the client area reports its own place
      var m = OF_TAB[name]; if (m) mark(m[0], m[1]);
    }, true);
    buildSettings();
    draw();
    initSwipe();
    go(st.major, null, null);
    return true;
  }
  function tryBuild() {
    var dash = document.getElementById('dash');
    if (!dash || dash.hidden) return;
    if (build() === false) return;
  }
  var iv = setInterval(function () { tryBuild(); if (built) clearInterval(iv); }, 200);
  window.FDShell = { go: go, mark: mark, badge: badge, current: function () { return st.major; } };
})();
