/* First Digitals installable apps: update pill, install offer (with iPhone steps), notifications on or off.
   Load with data-app="client" (First Digitals, gold) or data-app="admin" (FD Studio, red). */
(function () {
  var me = document.currentScript;
  var APP = me && me.getAttribute('data-app') === 'admin' ? 'admin' : 'client';
  var CFG = APP === 'admin'
    ? { scope: '/admin', name: 'FD Studio', push: '/api/portal-admin/push', theme: 'red', icon: '/app/admin-192.png',
        pitch: 'Get client messages and call requests on this device without opening the website.',
        pushPitch: 'Get a notification when a client sends a message or asks to go live.' }
    : { scope: '/my-project/', name: 'First Digitals', push: '/api/portal/push', theme: 'gold', icon: '/app/client-192.png',
        pitch: 'Follow your project and talk to us from your home screen, without logging in each time.',
        pushPitch: 'Get a notification when First Digitals replies, sends work for review or starts a live call.' };
  var NOTICE = 'This app is only for First Digitals clients. Please do not share it or your login with anyone. The app and everything in it remain the property of First Digitals.';

  var ua = navigator.userAgent;
  var isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  try { if (/[?&]app=1\b/.test(location.search)) sessionStorage.setItem('fdApp', '1'); } catch (_) {}
  var isApp = standalone || (function () { try { return sessionStorage.getItem('fdApp') === '1'; } catch (_) { return false; } })();
  document.documentElement.classList.toggle('is-app', isApp);
  if (/[?&]app=1\b/.test(location.search)) { try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]app=1\b/, '').replace(/^&/, '?') + location.hash); } catch (_) {} }

  var st = { info: null, reg: null, bip: null, updating: false, listeners: [] };
  var LS = { get: function (k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
  function emit() { st.listeners.forEach(function (f) { try { f(); } catch (_) {} }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var IC = {
    up: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>',
    dl: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };

  // ---------- styles ----------
  (function css() {
    var A = CFG.theme === 'gold'
      ? '--fa-grad:linear-gradient(135deg,#ffe27a,#f2b41e 55%,#c98a0c);--fa-ink:#1a1206;--fa-acc:#f2c94c;--fa-soft:rgba(242,201,76,.14);--fa-line:rgba(242,201,76,.38)'
      : '--fa-grad:linear-gradient(135deg,#7e1410,#c81e1e 55%,#ff2d1e);--fa-ink:#fff;--fa-acc:#ff4a3a;--fa-soft:rgba(255,45,30,.14);--fa-line:rgba(255,74,58,.42)';
    var s = document.createElement('style');
    s.textContent = [
      '.fa-root{' + A + ';font-family:Inter,system-ui,sans-serif}',
      '.fa-pill{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 24px);padding:9px 9px 9px 12px;border-radius:999px;background:rgba(16,12,10,.92);color:#fff;border:1px solid var(--fa-line);box-shadow:0 14px 40px rgba(0,0,0,.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);animation:faIn .35s cubic-bezier(.2,.9,.3,1.2)}',
      '.fa-pill__ic{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--fa-grad);color:var(--fa-ink)}',
      '.fa-pill__t{display:grid;line-height:1.25;min-width:0}.fa-pill__t strong{font-size:14px}.fa-pill__t small{font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.fa-btn{flex:none;border:0;cursor:pointer;font:700 13.5px Inter,system-ui,sans-serif;padding:10px 16px;border-radius:999px;background:var(--fa-grad);color:var(--fa-ink);display:inline-flex;align-items:center;gap:7px;transition:transform .12s}',
      '.fa-btn:active{transform:scale(.95)}.fa-btn[disabled]{opacity:.7;cursor:default}',
      '.fa-btn--ghost{background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)}',
      '.fa-spin{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:faSpin .7s linear infinite}',
      '@keyframes faSpin{to{transform:rotate(360deg)}}@keyframes faIn{from{opacity:0;transform:translate(-50%,14px)}}@keyframes faUp{from{opacity:0;transform:translateY(16px)}}',
      '.fa-card{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147482999;width:min(380px,calc(100vw - 24px));padding:16px;border-radius:20px;background:rgba(16,12,10,.96);color:#fff;border:1px solid var(--fa-line);box-shadow:0 18px 50px rgba(0,0,0,.5);animation:faUp .35s ease}',
      '@media (max-width:640px){.fa-card{left:12px;right:12px;width:auto}}',
      '.fa-card__top{display:flex;gap:12px;align-items:flex-start}.fa-card__top img{width:46px;height:46px;border-radius:12px;flex:none}',
      '.fa-card__top h4{margin:2px 0 4px;font-size:15.5px;font-weight:800}.fa-card__top p{margin:0;font-size:13px;line-height:1.45;opacity:.78}',
      '.fa-card__x{margin-left:auto;flex:none;background:none;border:0;color:#fff;opacity:.6;cursor:pointer;padding:2px}',
      '.fa-card__row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}',
      '.fa-notice{display:flex;gap:10px;align-items:flex-start;margin-top:12px;padding:10px 12px;border-radius:12px;background:var(--fa-soft);border:1px solid var(--fa-line);font-size:12px;line-height:1.45;color:#f4e7c6}',
      '.fa-notice svg{flex:none;color:var(--fa-acc);margin-top:1px}',
      '.fa-modal{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:end center;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}',
      '@media (min-width:641px){.fa-modal{place-items:center}}',
      '.fa-sheet{width:min(460px,100vw);max-height:92vh;overflow:auto;padding:20px 18px calc(20px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:#120e0c;color:#fff;border:1px solid rgba(255,255,255,.1);animation:faUp .3s ease}',
      '@media (min-width:641px){.fa-sheet{border-radius:24px}}',
      '.fa-sheet h3{margin:0 0 4px;font-size:19px;font-weight:800;display:flex;align-items:center;gap:10px}.fa-sheet h3 img{width:34px;height:34px;border-radius:9px}',
      '.fa-sheet__head{display:flex;align-items:center;gap:8px;margin-bottom:12px}.fa-sheet__head .fa-card__x{margin-left:auto}',
      '.fa-row{display:flex;align-items:center;gap:12px;padding:14px 0;border-top:1px solid rgba(255,255,255,.08)}',
      '.fa-row__ic{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--fa-soft);color:var(--fa-acc)}',
      '.fa-row__t{flex:1;min-width:0}.fa-row__t strong{display:block;font-size:14.5px}.fa-row__t small{display:block;font-size:12.5px;opacity:.68;line-height:1.4;margin-top:2px}',
      '.fa-sw{flex:none;position:relative;width:50px;height:30px;border-radius:999px;border:0;cursor:pointer;background:rgba(255,255,255,.16);transition:background .2s;padding:0}',
      '.fa-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 2px 6px rgba(0,0,0,.3)}',
      '.fa-sw[aria-checked="true"]{background:var(--fa-grad)}.fa-sw[aria-checked="true"]::after{transform:translateX(20px)}.fa-sw[disabled]{opacity:.45;cursor:default}',
      '.fa-steps{counter-reset:s;display:grid;gap:10px;margin:14px 0 4px;padding:0;list-style:none}',
      '.fa-steps li{counter-increment:s;display:flex;align-items:center;gap:12px;font-size:14px;line-height:1.4}',
      '.fa-steps li::before{content:counter(s);flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:13px;background:var(--fa-grad);color:var(--fa-ink)}',
      '.fa-steps svg{vertical-align:-4px;color:var(--fa-acc)}',
      '.fa-msg{font-size:12.5px;margin-top:6px;color:var(--fa-acc)}',
      'html.is-app [data-site-link]{display:none !important}'
    ].join('\n');
    document.head.appendChild(s);
  })();
  function mount(html, cls) { var d = document.createElement('div'); d.className = 'fa-root'; d.innerHTML = html; document.body.appendChild(d); if (cls) d.firstChild.classList.add(cls); return d; }

  // ---------- version, worker, update pill ----------
  function getInfo() { return fetch('/api/app/version?app=' + APP, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.json(); }); }
  var swUrl = function (v) { return '/fd-sw.js?app=' + APP + '&v=' + encodeURIComponent(v); };
  var pillEl = null;
  function showPill() {
    if (pillEl || st.updating) return;
    pillEl = mount('<div class="fa-pill" role="status" aria-live="polite"><span class="fa-pill__ic">' + IC.up + '</span>' +
      '<span class="fa-pill__t"><strong>Update ready</strong><small>Tap to get the newest version</small></span>' +
      '<button class="fa-btn" type="button" data-fa-update>Update</button></div>');
    pillEl.querySelector('[data-fa-update]').addEventListener('click', applyUpdate);
    emit();
  }
  function applyUpdate() {
    var b = pillEl && pillEl.querySelector('[data-fa-update]');
    if (b) { b.disabled = true; b.innerHTML = '<span class="fa-spin"></span>Updating'; }
    st.updating = true;
    var w = st.reg && st.reg.waiting;
    if (w) w.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
    setTimeout(function () { location.reload(); }, 4000);
  }
  function watch(reg) {
    st.reg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showPill();
    reg.addEventListener('updatefound', function () {
      var w = reg.installing; if (!w) return;
      w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) showPill(); });
    });
  }
  function hasScript(reg, url) { return !!reg && [reg.active, reg.waiting, reg.installing].some(function (w) { return w && w.scriptURL.slice(-url.length) === url; }); }
  async function ensureWorker(v) {
    var url = swUrl(v);
    var reg = await navigator.serviceWorker.getRegistration(CFG.scope);
    if (!hasScript(reg, url)) reg = await navigator.serviceWorker.register(url, { scope: CFG.scope, updateViaCache: 'none' });
    if (reg !== st.reg) watch(reg);
    return reg;
  }
  var loadedVersion = null;
  async function check() {
    try {
      var info = await getInfo();
      var changed = st.info && st.info.version !== info.version;
      st.info = info; if (!loadedVersion) loadedVersion = info.version;
      if ('serviceWorker' in navigator) await ensureWorker(info.version);
      else if (changed || info.version !== loadedVersion) showPill();
      return info;
    } catch (_) { return null; }
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (st.updating) location.reload(); });
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type === 'fd-open' && d.url) { if (typeof FDApp.onOpen === 'function') FDApp.onOpen(d.url); else location.href = d.url; }
    });
  }
  function boot() {
    check().then(function () { syncPush(); });
    setInterval(function () { if (!document.hidden) check(); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  }

  // ---------- install ----------
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); st.bip = e; emit(); });
  window.addEventListener('appinstalled', function () { st.bip = null; closeCard(); emit(); });
  function canInstall() { return !isApp && (!!st.bip || isIOS); }
  async function install() {
    if (st.bip) { var e = st.bip; e.prompt(); var r = await e.userChoice.catch(function () { return {}; }); st.bip = null; emit(); return r && r.outcome; }
    if (isIOS) { iosHelp(); return 'help'; }
    return 'unavailable';
  }
  function iosHelp() {
    openModal('<div class="fa-sheet__head"><h3><img src="' + CFG.icon + '" alt="" />Install ' + esc(CFG.name) + '</h3><button class="fa-card__x" type="button" data-fa-close aria-label="Close">' + IC.x + '</button></div>' +
      '<p style="margin:0;font-size:13.5px;opacity:.78;line-height:1.5">On iPhone and iPad the app is added from the browser in three taps.</p>' +
      '<ol class="fa-steps"><li><span>Tap the Share button ' + IC.share + ' in the browser bar</span></li><li><span>Scroll and choose Add to Home Screen ' + IC.plus + '</span></li><li><span>Tap Add, then open ' + esc(CFG.name) + ' from your home screen</span></li></ol>' +
      (APP === 'client' ? noticeHtml() : '') +
      '<p style="margin:12px 0 0;font-size:12.5px;opacity:.6;line-height:1.45">Notifications on iPhone work once the app is on your home screen. Open it there and turn them on in App and notifications.</p>');
  }

  // ---------- push ----------
  function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function b64ToBytes(s) { var raw = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); var a = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i); return a; }
  async function readyReg() {
    if (!st.info) await check();
    if (!st.reg && st.info) await ensureWorker(st.info.version);
    return navigator.serviceWorker.ready;
  }
  async function pushStatus() {
    if (!pushSupported()) return isIOS && !isApp ? 'install' : 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';
    try {
      var reg = await navigator.serviceWorker.getRegistration(CFG.scope);
      var sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      return sub && Notification.permission === 'granted' && LS.get('fdpush-' + APP) !== 'off' ? 'on' : 'off';
    } catch (_) { return 'off'; }
  }
  function post(url, body) {
    return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j; }); });
  }
  async function enablePush() {
    if (!pushSupported()) throw new Error(isIOS && !isApp ? 'On iPhone, add the app to your home screen first, then turn notifications on from there.' : 'This browser cannot show notifications.');
    var perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications are blocked. Allow them for this app in your phone or browser settings, then try again.' : 'Notifications were not turned on.');
    var reg = await readyReg();
    if (!st.info || !st.info.push) throw new Error('Notifications are not ready on the server yet.');
    var key = b64ToBytes(st.info.push);
    var sub = await reg.pushManager.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey) {
      var old = new Uint8Array(sub.options.applicationServerKey);
      if (old.length !== key.length || old.some(function (b, i) { return b !== key[i]; })) { await sub.unsubscribe().catch(function () {}); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await post(CFG.push, { subscription: sub.toJSON() });
    LS.set('fdpush-' + APP, 'on'); emit();
    return true;
  }
  async function disablePush() {
    LS.set('fdpush-' + APP, 'off');
    try {
      var reg = await navigator.serviceWorker.getRegistration(CFG.scope);
      var sub = reg && await reg.pushManager.getSubscription();
      if (sub) { await post(CFG.push + '/off', { endpoint: sub.endpoint }).catch(function () {}); await sub.unsubscribe().catch(function () {}); }
    } catch (_) {}
    emit();
  }
  // keep the server list right (a reset store, a new login on this phone)
  async function syncPush() {
    if (!pushSupported() || LS.get('fdpush-' + APP) !== 'on' || Notification.permission !== 'granted') return;
    try {
      var reg = await navigator.serviceWorker.getRegistration(CFG.scope);
      var sub = reg && await reg.pushManager.getSubscription();
      if (sub) await post(CFG.push, { subscription: sub.toJSON() });
    } catch (_) {}
  }

  // ---------- offer card (install first, then notifications) ----------
  var cardEl = null;
  function closeCard() { if (cardEl) { cardEl.remove(); cardEl = null; } }
  function noticeHtml() { return '<div class="fa-root"><div class="fa-notice">' + IC.lock + '<span>' + esc(NOTICE) + '</span></div></div>'; }
  function card(title, text, primary, onPrimary, key, extra) {
    closeCard();
    cardEl = mount('<div class="fa-card" role="dialog" aria-label="' + esc(title) + '"><div class="fa-card__top"><img src="' + CFG.icon + '" alt="" /><div><h4>' + esc(title) + '</h4><p>' + esc(text) + '</p></div>' +
      '<button class="fa-card__x" type="button" aria-label="Close" data-fa-later>' + IC.x + '</button></div>' + (extra || '') +
      '<div class="fa-card__row"><button class="fa-btn" type="button" data-fa-go>' + primary + '</button><button class="fa-btn fa-btn--ghost" type="button" data-fa-later>Not now</button></div><div class="fa-msg" data-fa-msg></div></div>');
    cardEl.querySelectorAll('[data-fa-later]').forEach(function (b) { b.addEventListener('click', function () { LS.set(key, String(Date.now())); closeCard(); }); });
    cardEl.querySelector('[data-fa-go]').addEventListener('click', async function () {
      var m = cardEl.querySelector('[data-fa-msg]'); m.textContent = '';
      try { var keep = await onPrimary(); if (!keep) closeCard(); } catch (err) { m.textContent = err.message; }
    });
  }
  var SNOOZE = 10 * 864e5;
  async function offer() {
    if (cardEl || document.querySelector('.fa-modal')) return;
    var dI = 'fdapp-later-install-' + APP, dP = 'fdapp-later-push-' + APP;
    if (canInstall() && Date.now() - Number(LS.get(dI) || 0) > SNOOZE) {
      card('Get the ' + CFG.name + ' app', CFG.pitch, IC.dl + (st.bip ? 'Install' : 'How to install'), async function () { await install(); return false; }, dI, APP === 'client' ? noticeHtml() : '');
      return;
    }
    if ((isApp || !isIOS) && pushSupported() && Notification.permission === 'default' && LS.get('fdpush-' + APP) !== 'off' && Date.now() - Number(LS.get(dP) || 0) > SNOOZE) {
      card('Turn on notifications', CFG.pushPitch, IC.bell + 'Turn on', async function () { await enablePush(); return false; }, dP);
    }
  }

  // ---------- settings sheet ----------
  function openModal(html) {
    var old = document.querySelector('.fa-modal'); if (old) old.parentNode.remove();
    var root = mount('<div class="fa-modal" role="dialog" aria-modal="true"><div class="fa-sheet">' + html + '</div></div>');
    var modal = root.firstChild;
    modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('[data-fa-close]')) root.remove(); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { root.remove(); document.removeEventListener('keydown', k); } });
    return root;
  }
  async function openSettings() {
    var root = openModal('<div class="fa-sheet__head"><h3><img src="' + CFG.icon + '" alt="" />App and notifications</h3><button class="fa-card__x" type="button" data-fa-close aria-label="Close">' + IC.x + '</button></div><div data-fa-body><p style="opacity:.6;font-size:13px">Loading…</p></div>');
    var body = root.querySelector('[data-fa-body]');
    async function draw(msg) {
      var ps = await pushStatus();
      var pushSub = { on: 'On for this device. You can turn it off any time.', off: 'Off for this device.', blocked: 'Blocked in your settings. Allow notifications for this app, then come back.', install: 'On iPhone, add the app to your home screen first, then turn this on from the app.', unsupported: 'This browser cannot show notifications.' }[ps];
      var inst = isApp ? 'Installed and open as an app.' : canInstall() ? 'Add ' + CFG.name + ' to your home screen or desktop.' : 'Open this page in Chrome, Edge or Safari to install it.';
      body.innerHTML =
        '<div class="fa-row"><span class="fa-row__ic">' + IC.dl + '</span><span class="fa-row__t"><strong>Install the app</strong><small>' + esc(inst) + '</small></span>' +
        (!isApp && canInstall() ? '<button class="fa-btn" type="button" data-fa-install>' + (st.bip ? 'Install' : 'How to') + '</button>' : '') + '</div>' +
        '<div class="fa-row"><span class="fa-row__ic">' + IC.bell + '</span><span class="fa-row__t"><strong>Notifications</strong><small>' + esc(pushSub) + '</small></span>' +
        '<button class="fa-sw" type="button" role="switch" aria-label="Notifications" aria-checked="' + (ps === 'on') + '"' + (ps === 'on' || ps === 'off' ? '' : ' disabled') + ' data-fa-push></button></div>' +
        '<div class="fa-row"><span class="fa-row__ic">' + IC.up + '</span><span class="fa-row__t"><strong>Updates</strong><small>' + (pillEl ? 'A new version is ready.' : 'Updates arrive by themselves. When one is ready, an Update button appears.') + ' <span style="opacity:.6">Version ' + esc(st.info ? st.info.version.slice(0, 7) : '') + '</span></small></span>' +
        '<button class="fa-btn ' + (pillEl ? '' : 'fa-btn--ghost') + '" type="button" data-fa-check>' + (pillEl ? 'Update' : 'Check') + '</button></div>' +
        '<div class="fa-msg" data-fa-msg>' + esc(msg || '') + '</div>' +
        (APP === 'client' ? noticeHtml() : '');
      var ib = body.querySelector('[data-fa-install]'); if (ib) ib.addEventListener('click', async function () { root.remove(); await install(); });
      var sw = body.querySelector('[data-fa-push]');
      sw.addEventListener('click', async function () {
        sw.disabled = true;
        try { if (sw.getAttribute('aria-checked') === 'true') { await disablePush(); await draw('Notifications are off for this device.'); } else { await enablePush(); await draw('Notifications are on for this device.'); } }
        catch (err) { await draw(err.message); }
      });
      body.querySelector('[data-fa-check]').addEventListener('click', async function (e) {
        if (pillEl) { root.remove(); applyUpdate(); return; }
        var b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="fa-spin"></span>';
        await check();
        setTimeout(function () { if (document.body.contains(body)) draw(pillEl ? '' : 'You have the latest version.'); }, 1500);
      });
    }
    draw();
  }

  window.FDApp = {
    app: APP, isApp: isApp, isIOS: isIOS, notice: NOTICE, noticeHtml: noticeHtml,
    canInstall: canInstall, install: install, offer: offer, openSettings: openSettings,
    push: { status: pushStatus, enable: enablePush, disable: disablePush, supported: pushSupported },
    check: check, onChange: function (f) { st.listeners.push(f); }, onOpen: null
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
