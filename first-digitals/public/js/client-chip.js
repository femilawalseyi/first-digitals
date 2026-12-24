// Top right of the website: a "Client login" button for visitors, or the logged in client's name and photo
// plus a "Track my project" button next to "Start a project" once they are logged in.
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
      '.fd-login { display:inline-flex; align-items:center; gap:8px; margin-left:12px; height:44px; padding:0 16px 0 5px; border-radius:999px; text-decoration:none; color:#fff; font-size:13.5px; font-weight:600; white-space:nowrap;',
      '  background:linear-gradient(180deg, rgba(30,28,28,.72), rgba(14,12,12,.72)); border:1px solid rgba(255,255,255,.16); -webkit-backdrop-filter:blur(12px); backdrop-filter:blur(12px); transition:transform .15s ease, border-color .2s ease; flex:none; }',
      '.fd-login:hover { border-color:rgba(255,255,255,.34); }',
      '.fd-login:active { transform:scale(.96); }',
      '.fd-login__ic { width:34px; height:34px; border-radius:50%; display:grid; place-items:center; color:#fff; background:linear-gradient(145deg,#ff2d1e,#c81e1e 52%,#7e1410); transition:background .2s ease, color .2s ease; }',
      '.fd-login:hover .fd-login__ic { background:#fff; color:#c81e1e; }',
      '.fd-login__short { display:none; }',
      '@media (max-width:640px) { .az-orig-nav .fd-login { margin-left:auto; height:40px; padding:0 13px 0 4px; font-size:13px; gap:7px; } .fd-login__ic { width:32px; height:32px; } .fd-login__long { display:none; } .fd-login__short { display:inline; } }',
      '@media (max-width:860px) { .fd-me__name { display:none; } .fd-me { padding:3px; margin-left:10px; } }',
      '@media (max-width:640px) { .az-orig-nav .fd-me { margin-left:auto; } .fd-me__av { width:38px; height:38px; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  // visitors who are not logged in get a "Client login" button in the same spot (top right)
  function showLogin() {
    var nav = document.querySelector('.az-orig-nav');
    if (!nav || nav.querySelector('.fd-login') || nav.querySelector('.fd-me')) return;
    css();
    var a = document.createElement('a');
    a.className = 'fd-login';
    a.href = '/my-project/';
    a.title = 'Log in to track your project';
    a.setAttribute('aria-label', 'Client login: track your project');
    a.innerHTML = '<span class="fd-login__ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg></span>' +
      '<span class="fd-login__long">Client login</span><span class="fd-login__short">Log in</span>';
    var burger = nav.querySelector('.az-mobile-burger');
    if (burger) nav.insertBefore(a, burger); else nav.appendChild(a);
  }
  function hideLogin() { var l = document.querySelector('.az-orig-nav .fd-login'); if (l) l.remove(); }

  async function run(opt) {
    var tries = (opt && opt.retries) || 0;
    var res, d = null;
    for (var i = 0; i <= tries; i++) {
      if (i) await new Promise(function (r) { setTimeout(r, 1500); });
      try { res = await fetch('/api/portal/me', { credentials: 'same-origin', cache: 'no-store' }); } catch (_) { res = null; }
      d = res && res.ok ? await res.json().catch(function () { return null; }) : null;
      if (d && d.client) break;
    }
    if (!d || !d.client) { showLogin(); return; }
    var c = d.client, p = d.project;
    css();
    hideLogin();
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
