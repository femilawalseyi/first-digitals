/* Browser as a main admin tab (Task 53) + "Found online" under Leads. Same pattern as Workspaces: the app opens inside the tab. */
(function () {
  'use strict';
  function panelFor(id, src, label) {
    var host = document.querySelector('.dash__tabs'); var sib = document.getElementById('tab_inquiries');
    if (!host || !sib) return null;
    if (document.getElementById('tab_' + id)) return true;
    var panel = document.createElement('div'); panel.id = 'tab_' + id; panel.hidden = true; panel.className = 'br-tabpanel';
    sib.parentNode.insertBefore(panel, sib);
    var btn = document.createElement('button'); btn.className = 'dtab'; btn.type = 'button'; btn.setAttribute('data-tab', id); btn.textContent = label;
    host.appendChild(btn);
    var frame = null;
    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('#dash [id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false;
      if (!frame) { frame = document.createElement('iframe'); frame.title = label; frame.src = src; frame.setAttribute('allow', 'clipboard-write; autoplay; fullscreen' + (id === 'arena' ? '; microphone' : '')); panel.appendChild(frame); }
      else if (id === 'foundleads') { try { frame.contentWindow.location.hash = 'saved'; } catch (_) {} }
    });
    host.addEventListener('click', function (e) { var b = e.target.closest('.dtab'); if (b && b !== btn) panel.hidden = true; });
    return true;
  }
  function build() {
    if (!document.querySelector('.dash__tabs') || !document.getElementById('tab_inquiries')) return false;
    if (!document.getElementById('br-admin-css')) {
      var css = document.createElement('style'); css.id = 'br-admin-css';
      css.textContent = '.br-tabpanel{margin:-6px -4px 0}.br-tabpanel iframe{display:block;width:100%;height:calc(100vh - 150px);min-height:520px;border:1px solid rgba(255,255,255,.08);border-radius:18px;background:#0c0606}' +
        'body.has-fs[data-major="browser"] .dash__main,body.has-fs[data-major="leadsys"] .dash__main,body.has-fs[data-major="arena"] .dash__main{max-width:1480px}' +
        '@media(max-width:760px){.br-tabpanel{margin:-10px -12px 0}.br-tabpanel iframe{height:calc(100dvh - var(--fs-nav-h,64px) - 64px - env(safe-area-inset-top));min-height:0;border:0;border-radius:0}body.has-fs[data-major="browser"] .dash__main,body.has-fs[data-major="leadsys"] .dash__main,body.has-fs[data-major="arena"] .dash__main{padding-bottom:var(--fs-nav-h,64px)}}';
      document.head.appendChild(css);
    }
    panelFor('browser', '/browser/?embed=1#search', 'Browser');
    panelFor('foundleads', '/browser/?embed=1#saved', 'Found online');
    panelFor('leadsys', '/leads-system?embed=1', 'Leads System'); // Task 59
    panelFor('arena', '/arena?embed=1', 'Arena'); // Task 68
    panelFor('skills', '/skills?embed=1', 'Design skills'); // Task 64
    return true;
  }
  if (!build()) { var n = 0; var t = setInterval(function () { if (build() || ++n > 80) clearInterval(t); }, 150); }
  window.FDBrowserAdmin = { build: build };
})();
