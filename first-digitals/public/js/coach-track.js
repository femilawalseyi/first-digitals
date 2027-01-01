/* Task 65: tiny first-party analytics for the coaches offer.
   Tells the site owner when someone views the coaches page, sees the coaches section or the price
   on the home page, or clicks a button there. No personal details, no third parties. */
(function () {
  'use strict';
  var path = location.pathname || '/';
  var isCoachPage = /^\/video-editing-for-coaches\/?/.test(path);
  var isHome = path === '/' || path === '/index.html';
  if (!isCoachPage && !isHome) return;
  if (/bot|crawl|spider|headless/i.test(navigator.userAgent || '') || navigator.webdriver) return;

  var q = new URLSearchParams(location.search || '');
  var tag = q.get('s') || q.get('src') || q.get('utm_source') || '';
  var camp = q.get('utm_campaign') || '';

  function send(k, extra) {
    var b = { k: k, p: path, r: document.referrer || '', s: tag, u: camp };
    if (extra) for (var x in extra) b[x] = extra[x];
    var body = JSON.stringify(b);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/coach-track', new Blob([body], { type: 'application/json' }))) return;
    } catch (_) {}
    try { fetch('/api/coach-track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true, credentials: 'same-origin' }); } catch (_) {}
  }

  // seen = at least 35% on screen for about a second, counted once per page load
  function whenSeen(el, k) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { send(k); return; }
    var timer = null, done = false;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (done) return;
        if (en.isIntersecting) { timer = timer || setTimeout(function () { done = true; io.disconnect(); send(k); }, 900); }
        else if (timer) { clearTimeout(timer); timer = null; }
      });
    }, { threshold: [0, 0.35] });
    io.observe(el);
  }

  function labelOf(el) {
    var t = (el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 60);
  }
  // clicks that matter: buttons, calls to action, the brief form, the spot claim
  function watchClicks(scopeTest) {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest && e.target.closest('a, button');
      if (!el || !scopeTest(el)) return;
      if (el.closest('.pt-top, .st-theme, [data-close], [data-claim-close]')) return;
      var href = el.getAttribute('href') || '';
      var isCta = /\b(btn|cta|gold|az-ecard__link|cform|submit)\b/i.test(el.className || '') || el.type === 'submit' || /^#(contact|claim-spot)$/.test(href) || /^mailto:/.test(href);
      if (!isCta) return;
      var l = labelOf(el);
      if (l) send('click', { x: l });
    }, true);
  }

  function start() {
    if (isCoachPage) {
      send('page');
      whenSeen(document.getElementById('pricing'), 'price');
      watchClicks(function () { return true; });
    } else {
      var sec = document.getElementById('for-coaches');
      whenSeen(sec, 'home');
      whenSeen(sec && sec.querySelector('.az-pricing-ink'), 'price');
      watchClicks(function (el) { return !!el.closest('#for-coaches, #azClaim'); });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
