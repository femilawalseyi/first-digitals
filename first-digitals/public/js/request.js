// Start a project page: uses the same simple 3 step builder as the client tracker.
(function () {
  'use strict';
  var main = document.getElementById('rqMain');
  var invite = new URLSearchParams(location.search).get('i') || '';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  (async function start() {
    var info = {};
    try { var r = await fetch('/api/portal/request-info' + (invite ? '?i=' + encodeURIComponent(invite) : ''), { credentials: 'same-origin' }); if (r.ok) info = await r.json(); } catch (_) {}
    var c = info.client || null;
    if (c && c.golden) document.body.classList.add('is-golden');
    if (c) document.getElementById('rqTopRight').innerHTML = '<a class="pt-btn pt-btn--ghost" href="/my-project/" style="padding:9px 14px;font-size:13.5px">My project</a>';
    main.innerHTML = '<div class="rq-head"><h1>' + (c ? 'Start a new project' : 'Start a project') + '</h1><p>Three quick steps. We will review it and get back to you.</p></div>' +
      (info.invalidInvite ? '<div class="pt-card rq-sec" style="border-color:rgba(255,138,125,.4)"><p style="margin:0;color:var(--bad)">This invite link has expired, but you can still send your request below.</p></div>' : '') +
      (c ? '<div class="rq-me" style="margin-bottom:14px"><div><strong>' + esc(c.name) + '</strong><small>' + esc(c.email) + '</small></div></div>' : '') +
      '<div class="pt-card rq-sec" id="rqBuilder"></div>';
    window.FDBuilder.mount(document.getElementById('rqBuilder'), {
      client: c, prefill: info.prefill || {}, invite: invite, page: true, finishLabel: 'Back to website',
      onClose: function () { location.href = c ? '/my-project/' : '/'; },
      onSent: function () { var h = main.querySelector('.rq-head'); if (h) h.hidden = true; var me = main.querySelector('.rq-me'); if (me) me.hidden = true; }
    });
  })();
})();
