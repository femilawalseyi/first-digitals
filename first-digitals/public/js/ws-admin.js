/* Workspaces as a main admin tab (Task 45b): the full Workspaces app opens inside the tab. */
(function () {
  'use strict';
  var panel, frame;
  function build() {
    if (document.getElementById('tab_workspaces')) return true;
    var host = document.querySelector('.dash__tabs'); var sib = document.getElementById('tab_inquiries');
    if (!host || !sib) return false;
    var css = document.createElement('style');
    css.textContent = '#tab_workspaces{margin:-6px -4px 0}#tab_workspaces iframe{display:block;width:100%;height:calc(100vh - 150px);min-height:520px;border:1px solid rgba(255,255,255,.08);border-radius:18px;background:#0c0606}' +
      'body.has-fs[data-major="workspaces"] .dash__main{max-width:1320px}' +
      '@media(max-width:760px){#tab_workspaces{margin:-10px -12px 0}#tab_workspaces iframe{height:calc(100dvh - var(--fs-nav-h,64px) - 64px - env(safe-area-inset-top));min-height:0;border:0;border-radius:0}body.has-fs[data-major="workspaces"] .dash__main{padding-bottom:var(--fs-nav-h,64px)}}';
    document.head.appendChild(css);
    panel = document.createElement('div'); panel.id = 'tab_workspaces'; panel.hidden = true;
    sib.parentNode.insertBefore(panel, sib);
    var btn = document.createElement('button'); btn.className = 'dtab'; btn.type = 'button'; btn.setAttribute('data-tab', 'workspaces'); btn.textContent = 'Workspaces';
    host.appendChild(btn);
    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('#dash [id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false;
      if (!frame) { // load once; it keeps running (uploads continue) while you visit other tabs
        frame = document.createElement('iframe');
        frame.title = 'Workspaces'; frame.src = '/workspaces/?embed=1'; frame.setAttribute('allow', 'autoplay; fullscreen; clipboard-write');
        panel.appendChild(frame);
      }
    });
    host.addEventListener('click', function (e) { var b = e.target.closest('.dtab'); if (b && b !== btn) panel.hidden = true; });
    return true;
  }
  if (!build()) { var n = 0; var t = setInterval(function () { if (build() || ++n > 80) clearInterval(t); }, 150); }
  window.FDWorkspacesAdmin = { build: build };
})();
