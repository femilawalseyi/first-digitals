/* First Digitals app worker (client app "First Digitals" at /my-project/, admin app "FD Studio" at /admin).
   It keeps the version you have until you press Update, so a half updated app never happens,
   and it shows the push notifications. Messages and project data always come live from the server. */
var Q = new URL(self.location.href).searchParams;
var APP = Q.get('app') === 'admin' ? 'admin' : Q.get('app') === 'team' ? 'team' : 'client';
var VERSION = Q.get('v') || '0';
var CACHE = 'fd-' + APP + '-' + VERSION;
var SHELL = APP === 'admin' ? '/admin' : APP === 'team' ? '/team/' : '/my-project/';
var SHELL_PATHS = APP === 'admin' ? ['/admin', '/admin/', '/admin.html'] : APP === 'team' ? ['/team', '/team/', '/team/index.html'] : ['/my-project', '/my-project/', '/my-project/index.html'];
var ASSET = /^\/(js|css|assets|app)\//;

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    var c = await caches.open(CACHE);
    // Task 60: an admin page saved before the secure sign-in (no data-sec="2") is replaced at once, and its open
    // windows reload, so nobody is left on the old sign-in box
    if (APP === 'admin') {
      var old = await caches.keys();
      for (var i = 0; i < old.length; i++) {
        if (old[i].indexOf('fd-admin-') !== 0 || old[i] === CACHE) continue;
        var hit = await (await caches.open(old[i])).match(SHELL);
        if (hit && (await hit.text()).indexOf('data-sec="2"') < 0) self.__fdLegacy = true;
      }
    }
    var res = await fetch(SHELL, { cache: 'reload', credentials: 'same-origin' });
    if (!res.ok) throw new Error('shell ' + res.status);
    // signed out: the server sent the sign-in page. Save nothing (pages then come fresh from the server).
    if (res.headers.get('X-FD-Signin')) { if (!self.registration.active || self.__fdLegacy) self.skipWaiting(); return; }
    var html = await res.clone().text();
    await c.put(SHELL, res);
    var urls = {};
    html.replace(/(?:src|href)="(\/(?:js|css|assets|app)\/[^"#]+)"/g, function (m, u) { urls[u] = 1; return m; });
    ['/app/' + APP + '-192.png', '/app/badge.png'].forEach(function (u) { urls[u] = 1; });
    await Promise.all(Object.keys(urls).map(function (u) {
      return fetch(u, { cache: 'reload' }).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
    }));
    // the very first install has nothing to replace, so it can start at once; later ones wait for Update
    if (!self.registration.active || self.__fdLegacy) self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k.indexOf('fd-' + APP + '-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
    if (self.__fdLegacy) { self.__fdLegacy = false; var wins = await self.clients.matchAll({ type: 'window' }); wins.forEach(function (w) { try { w.navigate(w.url); } catch (_) {} }); }
  })());
});

self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  if (d.type === 'VERSION' && e.source) e.source.postMessage({ type: 'VERSION', version: VERSION });
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/uploads/') === 0) return;
  if (req.mode === 'navigate') {
    if (SHELL_PATHS.indexOf(url.pathname) < 0) return;
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match(SHELL); })
      .then(function (r) { return r || fetch(req); })
      .catch(function () { return fetch(req); }));
    return;
  }
  if (!ASSET.test(url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; });
    });
  }));
});

// ---------- calls ring like a phone call (Task 58) ----------
var RING = { handled: {}, active: {} };
var AS = APP === 'admin' ? 'admin' : APP === 'team' ? 'worker' : 'client';
var IS_PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test((self.navigator && self.navigator.userAgent) || '');
var RING_GAP = 3000, RING_MAX = 45000;
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function tellPages(msg) { return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) { list.forEach(function (w) { try { w.postMessage(msg); } catch (_) {} }); return list; }); }
function closeTag(tag) { return self.registration.getNotifications({ tag: tag }).then(function (ns) { ns.forEach(function (n) { n.close(); }); }).catch(function () {}); }
// true = still ringing for me, false = answered, declined, hung up or over, null = cannot tell (offline): keep ringing
function stillRinging(id) {
  return fetch('/api/calls/incoming?as=' + AS, { credentials: 'include', cache: 'no-store' }).then(function (r) {
    if (r.status === 401) return false; if (!r.ok) return null;
    return r.json().then(function (j) { return (j.ringing || []).some(function (c) { return c.id === id; }); });
  }).catch(function () { return null; });
}
async function ringCall(d) {
  var id = String(d.call), tag = d.tag || 'fd-call-' + id;
  if (RING.active[id]) return; // already ringing from an earlier push (the server repeats it in case this worker was asleep)
  var h = RING.handled[id];
  if (id === 'test' || h === 'over' || h === 'timeout') { delete RING.handled[id]; h = ''; } // the server says it is still ringing: ring again
  if (h === 'dismissed') { // swiped away: keep it quiet, but still show who is calling
    return self.registration.showNotification(d.title, { body: d.body || '', icon: '/app/' + APP + '-192.png', badge: '/app/badge.png', tag: tag, silent: true, renotify: false, data: { url: d.url || SHELL, call: id, kind: d.kind || 'voice' } });
  }
  if (h) return;
  RING.active[id] = 1;
  try {
    var list = await tellPages({ type: 'fd-ring', call: id });
    // on a computer an open app rings by itself; on a phone the phone rings
    if (!IS_PHONE && list.some(function (w) { return w.visibilityState === 'visible'; })) return;
    var t0 = Date.now(), max = id === 'test' ? 3 * RING_GAP : RING_MAX;
    while (!RING.handled[id] && Date.now() - t0 < max) {
      await closeTag(tag); // a fresh notification each time, so every ring really alerts
      await self.registration.showNotification(d.title, {
        body: d.body || '', icon: '/app/' + APP + '-192.png', badge: '/app/badge.png', tag: tag,
        renotify: true, requireInteraction: true, silent: false, vibrate: [800, 400, 800, 400, 800],
        actions: [{ action: 'decline', title: 'Decline' }, { action: 'answer', title: d.kind === 'video' ? 'Answer video' : 'Answer' }],
        data: { url: d.url || SHELL, call: id, kind: d.kind || 'voice' }
      });
      tellPages({ type: 'fd-ring-shown', call: id });
      await sleep(RING_GAP);
      if (RING.handled[id]) break;
      if (id !== 'test' && (await stillRinging(id)) === false) { RING.handled[id] = 'over'; break; }
    }
    // the missed-call notice uses the same tag: never close that one
    if (RING.handled[id] !== 'missed' && RING.handled[id] !== 'answered') await closeTag(tag);
    if (!RING.handled[id] && id !== 'test') RING.handled[id] = 'timeout';
  } finally { delete RING.active[id]; }
}
// swiping the ringing notification away stops the ringing on this phone (it does not decline)
self.addEventListener('notificationclose', function (e) { var nd = e.notification.data || {}; if (nd.call && !RING.handled[nd.call]) RING.handled[nd.call] = 'dismissed'; });
// the open app answered, declined or closed the call card
self.addEventListener('message', function (e) {
  var m = e.data || {};
  if (m.type === 'fd-ring-stop' && m.call) { RING.handled[m.call] = RING.handled[m.call] || 'page'; e.waitUntil(closeTag('fd-call-' + m.call)); }
});

// ---------- push notifications ----------
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || (APP === 'admin' ? 'FD Studio' : APP === 'team' ? 'FD Team' : 'First Digitals');
  // a call: the PHONE rings (Task 58), again and again until it is answered, declined or over.
  // Each ring is a system notification, so the phone's own mode decides: silent stays silent, vibrate vibrates, normal plays the sound.
  if (d.call && !d.missed) { d.title = title; e.waitUntil(ringCall(d)); return; }
  if (d.missed && d.call) RING.handled[d.call] = 'missed';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: '/app/' + APP + '-192.png',
    badge: '/app/badge.png',
    tag: d.tag || 'fd-' + APP,
    renotify: true,
    requireInteraction: !!d.urgent,
    data: { url: d.url || SHELL }
  }));
});

self.addEventListener('notificationclick', function (e) {
  var nd = e.notification.data || {};
  if (nd.call) {
    RING.handled[nd.call] = e.action === 'decline' ? 'declined' : 'answered';
    e.notification.close();
    if (nd.call === 'test') return;
    if (e.action === 'decline') {
      e.waitUntil(fetch('/api/calls/' + encodeURIComponent(nd.call) + '/decline', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ as: AS }) }).catch(function () {}));
      return;
    }
    if (e.action === 'answer') { var au = new URL(nd.url || SHELL, self.location.origin); au.searchParams.set('answer', '1'); nd.url = au.pathname + au.search + au.hash; e.notification.data.url = nd.url; }
  }
  e.notification.close();
  var target = new URL((e.notification.data && e.notification.data.url) || SHELL, self.location.origin).href;
  var scope = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (w.url.indexOf(scope) === 0 || (APP === 'admin' && /\/admin(\.html)?([?#]|$)/.test(new URL(w.url).pathname + new URL(w.url).search))) {
        w.postMessage({ type: 'fd-open', url: target });
        return w.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});

// the push service changed our address: subscribe again with the same key and tell the server
self.addEventListener('pushsubscriptionchange', function (e) {
  e.waitUntil((async function () {
    var info = await fetch('/api/app/version?app=' + APP, { cache: 'no-store' }).then(function (r) { return r.json(); });
    if (!info.push) return;
    var raw = atob(info.push.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((info.push.length + 3) % 4));
    var key = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);
    var sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await fetch(APP === 'admin' ? '/api/portal-admin/push' : APP === 'team' ? '/api/team/push' : '/api/portal/push', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON(), old: e.oldSubscription ? e.oldSubscription.endpoint : '' })
    });
  })().catch(function () {}));
});
