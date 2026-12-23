// Shows a logged in client's name and photo at the top right of the website,
// plus a "Track my project" button next to "Start a project". Nothing shows for other visitors.
(function () {
  'use strict';
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); }

  function css() {
    var st = document.createElement('style');
    st.textContent = [
      '.fd-me { display:inline-flex; align-items:center; gap:9px; margin-left:12px; padding:4px 14px 4px 4px; border-radius:999px; text-decoration:none; color:#fff;',
      '  background:linear-gradient(180deg, rgba(30,28,28,.72), rgba(14,12,12,.72)); border:1px solid rgba(255,255,255,.16); -webkit-backdrop-filter:blur(12px); backdrop-filter:blur(12px); transition:transform .15s ease, border-color .2s ease; flex:none; }',
      '.fd-me:hover { border-color:rgba(255,255,255,.34); }',
      '.fd-me:active { transform:scale(.96); }',
      '.fd-me__av { width:36px; height:36px; border-radius:50%; overflow:hidden; display:grid; place-items:center; font-weight:800; font-size:13px; color:#fff; background:linear-gradient(145deg,#ff2d1e,#c81e1e 52%,#7e1410); }',
      '.fd-me__av img { width:100%; height:100%; object-fit:cover; display:block; }',
      '.fd-me--gold .fd-me__av { color:#3b2600; background:linear-gradient(135deg,#fff6c4,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900); box-shadow:0 0 0 2px rgba(242,201,76,.35), 0 0 16px rgba(242,180,30,.35); }',
      '.fd-me__name { font-size:13.5px; font-weight:600; max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }',
      '.fd-track { display:inline-flex; align-items:center; gap:8px; }',
      '.fd-track__pct { font-size:11.5px; font-weight:800; padding:2px 7px; border-radius:999px; background:rgba(255,255,255,.14); }',
      '.fd-track--gold { border-color:rgba(242,201,76,.6) !important; }',
      '.fd-track--gold .fd-track__pct { background:linear-gradient(135deg,#fff6c4,#ffd84a 40%,#f2a900); color:#3b2600; }',
      '@media (max-width:860px) { .fd-me__name { display:none; } .fd-me { padding:3px; margin-left:10px; } }',
      '@media (max-width:640px) { .az-orig-nav .fd-me { margin-left:auto; } .fd-me__av { width:38px; height:38px; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  async function run() {
    var res;
    try { res = await fetch('/api/portal/me', { credentials: 'same-origin', cache: 'no-store' }); } catch (_) { return; }
    if (!res.ok) return;
    var d = await res.json().catch(function () { return null; });
    if (!d || !d.client) return;
    var c = d.client, p = d.project;
    css();
    var nav = document.querySelector('.az-orig-nav');
    if (nav && !nav.querySelector('.fd-me')) {
      var a = document.createElement('a');
      a.className = 'fd-me' + (c.golden ? ' fd-me--gold' : '');
      a.href = '/my-project/';
      a.title = 'Open my project';
      a.setAttribute('aria-label', 'Open my project, logged in as ' + c.name);
      a.innerHTML = '<span class="fd-me__av">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.name))) + '</span><span class="fd-me__name">' + esc(c.firstName || c.name) + '</span>';
      var burger = nav.querySelector('.az-mobile-burger');
      if (burger) nav.insertBefore(a, burger); else nav.appendChild(a);
    }
    var acts = document.querySelector('.az-hero__actions');
    if (acts && !acts.querySelector('.fd-track')) {
      var b = document.createElement('a');
      b.className = 'btn btn--ghost fd-track' + (c.golden ? ' fd-track--gold' : '');
      b.href = '/my-project/';
      b.innerHTML = 'Track my project' + (p ? '<span class="fd-track__pct">' + Number(p.percent || 0) + '%</span>' : '');
      acts.appendChild(b);
    }
  }
  var styled = false;
  var _css = css; css = function () { if (!styled) { styled = true; _css(); } };
  window.fdClientChip = { refresh: run };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
