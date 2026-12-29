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
    var res = await fetch(SHELL, { cache: 'reload', credentials: 'same-origin' });
    if (!res.ok) throw new Error('shell ' + res.status);
    var html = await res.clone().text();
    await c.put(SHELL, res);
    var urls = {};
    html.replace(/(?:src|href)="(\/(?:js|css|assets|app)\/[^"#]+)"/g, function (m, u) { urls[u] = 1; return m; });
    ['/app/' + APP + '-192.png', '/app/badge.png'].forEach(function (u) { urls[u] = 1; });
    await Promise.all(Object.keys(urls).map(function (u) {
      return fetch(u, { cache: 'reload' }).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
    }));
    // the very first install has nothing to replace, so it can start at once; later ones wait for Update
    if (!self.registration.active) self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k.indexOf('fd-' + APP + '-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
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

// ---------- push notifications ----------
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || (APP === 'admin' ? 'FD Studio' : APP === 'team' ? 'FD Team' : 'First Digitals');
  // a call: an app that is open on screen rings by itself, so no notification is needed there
  if (d.call) {
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      var seen = false;
      list.forEach(function (w) { try { w.postMessage({ type: 'fd-ring', call: d.call }); } catch (_) {} if (w.visibilityState === 'visible') seen = true; });
      if (seen) return;
      return self.registration.showNotification(title, { body: d.body || '', icon: '/app/' + APP + '-192.png', badge: '/app/badge.png', tag: d.tag || 'fd-call', renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 200, 400], data: { url: d.url || SHELL } });
    }));
    return;
  }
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
