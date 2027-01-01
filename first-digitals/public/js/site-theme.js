/* First Digitals website + client space · light / dark version (Task 64)
   Load in <head> (not deferred) so the right look is set before the page paints.
   First visit follows the device setting; the visitor's own choice is remembered on this device.
   Adds a sun / moon switch to the header of the home page and the service pages. */
(function () {
  'use strict';
  var KEY = 'fd-site-theme', root = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function cur() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) { if (!m.dataset.dark) m.dataset.dark = m.getAttribute('content') || '#050202'; m.setAttribute('content', t === 'light' ? '#f4f1ef' : m.dataset.dark); }
    var b = document.querySelectorAll('.st-theme');
    for (var i = 0; i < b.length; i++) { b[i].setAttribute('aria-label', t === 'light' ? 'Switch to dark version' : 'Switch to light version'); b[i].title = t === 'light' ? 'Dark version' : 'Light version'; b[i].setAttribute('aria-pressed', t === 'light' ? 'true' : 'false'); }
  }
  apply(saved() || (mq && mq.matches ? 'light' : 'dark'));
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!saved()) apply(e.matches ? 'light' : 'dark'); });
  window.FDSiteTheme = {
    get: cur,
    set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} root.classList.add('st-switching'); apply(t); setTimeout(function () { root.classList.remove('st-switching'); }, 450); },
    toggle: function () { this.set(cur() === 'light' ? 'dark' : 'light'); }
  };

  var ICONS = '<svg class="st-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' +
    '<svg class="st-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  function button() {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'st-theme'; b.innerHTML = ICONS;
    b.addEventListener('click', function () { window.FDSiteTheme.toggle(); });
    return b;
  }
  function mount() {
    if (document.querySelector('.st-theme')) return;
    var home = document.querySelector('.az-orig-nav');
    if (home) {
      var before = home.querySelector('.fd-login, .fd-me, .az-mobile-burger');
      home.insertBefore(button(), before || null);
    } else if (document.querySelector('.pt-top')) {
      var top = document.querySelector('.pt-top');   // client space + start-a-project page
      top.insertBefore(button(), top.querySelector('.pt-top__right'));
    } else if (document.querySelector('.cv-acts')) {
      var acts = document.querySelector('.cv-acts');  // contract page: next to the logo, before the buttons
      acts.parentNode.insertBefore(button(), acts);
    } else {
      var inner = document.querySelector('.nav .nav__inner');
      if (inner) inner.insertBefore(button(), inner.querySelector('.nav__burger') || null);
    }
    apply(cur());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  // Task 65b: on the service pages the video sits only behind the top section in the light version.
  // Measure that section so the video area ends (and fades) right below it.
  function heroSize() {
    var st = document.querySelector('.stage'), hero = document.getElementById('top');
    if (!st || !hero) return;
    var h = Math.round(hero.getBoundingClientRect().bottom + (window.pageYOffset || 0));
    if (h > 0) root.style.setProperty('--fd-hero-h', h + 'px');
  }
  function watchHero() {
    heroSize();
    window.addEventListener('resize', heroSize);
    window.addEventListener('load', heroSize);
    var hero = document.getElementById('top');
    if (hero && window.ResizeObserver) new ResizeObserver(heroSize).observe(hero);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchHero); else watchHero();
})();
