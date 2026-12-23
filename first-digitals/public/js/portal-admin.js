// Admin Studio: "Client Projects" tab
// Create a private space per client, update their roadmap, reply to messages and see reviews.
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function when(iso) {
    if (!iso) return 'never';
    try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; }
  }
  async function api(url, opts) {
    opts = opts || {};
    var res = await fetch(url, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
    return data;
  }
  var STAR = '&#9733;';
  var SPARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 4.6 2.4 7.4 8 8-5.6.6-7.4 3.4-8 8-.6-4.6-2.4-7.4-8-8 5.6-.6 7.4-3.4 8-8z"/></svg>';
  var MOOD = { happy: 'Happy', neutral: 'Calm', concerned: 'A little concerned', upset: 'Upset' };
  function hoursText(h) {
    if (h == null) return 'Not yet';
    if (h < 1) return 'Under an hour';
    if (h < 24) return 'About ' + Math.round(h) + ' h';
    return 'About ' + (Math.round(h / 24 * 10) / 10) + ' days';
  }

  var STATUS = [['planned', 'Planned'], ['working', 'In progress'], ['delivered', 'Delivered'], ['changes', 'Changes asked'], ['approved', 'Approved']];
  var TYPES = [['video', 'Video'], ['design', 'Design'], ['other', 'Other']];

  function injectStyles() {
    if (document.getElementById('ptAdminStyles')) return;
    var st = document.createElement('style');
    st.id = 'ptAdminStyles';
    st.textContent = [
      '.pa-head { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }',
      '.pa-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:12px; margin-top:16px; }',
      '.pa-client { text-align:left; display:grid; grid-template-columns:auto 1fr auto; gap:12px; align-items:center; padding:14px; border-radius:14px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.03); color:#fff; cursor:pointer; }',
      '.pa-client:hover { border-color:rgba(255,255,255,.25); }',
      '.pa-av { width:44px; height:44px; border-radius:50%; display:grid; place-items:center; overflow:hidden; font-weight:800; font-size:14px; background:linear-gradient(135deg,#7e1410,#c81e1e,#ff2d1e); color:#fff; }',
      '.pa-av--gold { background:linear-gradient(135deg,#fff6c4,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900); color:#3b2600; }',
      '.pa-av img { width:100%; height:100%; object-fit:cover; }',
      '.pa-client strong { display:block; font-size:15px; }',
      '.pa-client small { display:block; font-size:12px; color:#b9a9a7; margin-top:2px; }',
      '.pa-gold { color:#ffd84a; font-size:12px; letter-spacing:1px; }',
      '.pa-bar { height:6px; border-radius:6px; background:rgba(255,255,255,.08); margin-top:8px; overflow:hidden; }',
      '.pa-bar i { display:block; height:100%; background:linear-gradient(90deg,#c81e1e,#ff2d1e); }',
      '.pa-bar--gold i { background:linear-gradient(90deg,#f2a900,#ffd84a); }',
      '.pa-unread { min-width:22px; height:22px; padding:0 6px; border-radius:11px; display:grid; place-items:center; background:#ff3b2f; color:#fff; font-size:12px; font-weight:800; }',
      '.pa-tabdot { margin-left:6px; min-width:18px; height:18px; padding:0 5px; border-radius:9px; display:inline-grid; place-items:center; background:#ff3b2f; color:#fff; font-size:11px; font-weight:800; vertical-align:middle; }',
      '.pa-grid2 { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; }',
      '.pa-grid2 label, .pa-field { display:flex; flex-direction:column; gap:5px; font-size:12px; color:#b9a9a7; }',
      '.pa-in, .pa-ta, .pa-sel { padding:9px 11px; border-radius:10px; border:1px solid rgba(255,255,255,.14); background:rgba(255,255,255,.05); color:#fff; font:inherit; font-size:13.5px; min-width:0; }',
      '.pa-sel option { background:#180b0b; color:#fff; }',
      '.pa-ta { min-height:70px; resize:vertical; width:100%; }',
      '.pa-in:focus, .pa-ta:focus, .pa-sel:focus { outline:none; border-color:#ffd34d; }',
      '.pa-row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }',
      '.pa-msg { font-size:12.5px; color:#ffd36b; }',
      '.pa-sec { margin-top:16px; }',
      '.pa-sec h3 { margin:0 0 10px !important; font-size:15px !important; }',
      '.pa-week { padding:12px; border-radius:14px; border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.02); margin-bottom:10px; }',
      '.pa-week__h { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap; }',
      '.pa-week__h strong { font-size:14px; }',
      '.pa-item { display:grid; grid-template-columns:110px 1.3fr 140px 1.4fr 70px auto; gap:6px; align-items:center; margin-bottom:6px; }',
      '.pa-item .pa-note { grid-column:2 / -1; }',
      '.pa-item.is-changes { padding:6px; border-radius:10px; background:rgba(255,120,100,.08); }',
      '.pa-req { grid-column:1 / -1; font-size:12.5px; color:#ffb3a8; white-space:pre-wrap; }',
      '.pa-x { width:32px; height:32px; border-radius:8px; border:1px solid rgba(255,255,255,.14); background:none; color:#ff8e84; cursor:pointer; }',
      '.pa-thread { max-height:420px; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding:12px; border-radius:14px; border:1px solid rgba(255,255,255,.1); background:rgba(0,0,0,.2); }',
      '.pa-b { max-width:80%; padding:9px 12px; border-radius:14px; font-size:13.5px; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; }',
      '.pa-b--client { align-self:flex-start; background:rgba(255,255,255,.07); }',
      '.pa-b--admin { align-self:flex-end; background:linear-gradient(135deg,#7e1410,#c81e1e); }',
      '.pa-b small { display:block; font-size:10.5px; opacity:.65; margin-top:4px; }',
      '.pa-b audio { width:240px; max-width:100%; height:34px; display:block; }',
      '.pa-code { font-family:ui-monospace,Menlo,monospace; font-size:20px; letter-spacing:.12em; padding:8px 14px; border-radius:10px; background:rgba(255,216,74,.12); color:#ffe08a; display:inline-block; }',
      '.pa-link { width:100%; font-size:12px; }',
      '.pa-rv { padding:12px; border-radius:12px; background:rgba(255,255,255,.04); margin-bottom:8px; }',
      '.pa-rv p { margin:6px 0 0; font-size:13.5px; white-space:pre-wrap; }',
      '.pa-crow { display:grid; grid-template-columns:110px 1fr 80px auto; gap:6px; margin-bottom:6px; }',
      '.pa-avs { display:grid; grid-template-columns:repeat(auto-fill,minmax(78px,1fr)); gap:12px; margin-top:12px; }',
      '.pa-avc { position:relative; aspect-ratio:1; border-radius:50%; overflow:visible; }',
      '.pa-avc img { width:100%; height:100%; object-fit:cover; border-radius:50%; display:block; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.12); }',
      '.pa-avc .pa-x { position:absolute; top:-4px; right:-4px; width:26px; height:26px; border-radius:50%; background:#1b0f0f; display:grid; place-items:center; padding:0; font-size:15px; }',
      '.pa-avc small { position:absolute; left:50%; bottom:-6px; transform:translateX(-50%); font-size:10px; padding:1px 6px; border-radius:8px; background:#1b0f0f; color:#ffd36b; white-space:nowrap; border:1px solid rgba(255,255,255,.12); }',
      '.pa-avadd { aspect-ratio:1; border-radius:50%; border:1.5px dashed rgba(255,255,255,.28); background:none; color:#fff; font-size:26px; cursor:pointer; }',
      '.pa-avadd:hover { border-color:#ffd34d; color:#ffd34d; }',
      '.pa-ins { border-color:rgba(255,211,77,.28) !important; background:linear-gradient(135deg,rgba(255,211,77,.07),rgba(255,255,255,.02)) !important; }',
      '.pa-ins__h { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }',
      '.pa-ins__badge { display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; color:#ffd36b; background:rgba(255,211,77,.12); border:1px solid rgba(255,211,77,.3); }',
      '.pa-ins__badge svg { width:12px; height:12px; }',
      '.pa-ins__sum { margin:10px 0 0; font-size:14px; line-height:1.6; color:#f1e7e4; }',
      '.pa-ins__priv { margin:10px 0 0; font-size:11.5px; color:#8f817e; }',
      '.pa-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:10px; }',
      '.pa-chip { padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); color:#e9dedb; }',
      '.pa-chip--happy { color:#7be3a6; border-color:rgba(123,227,166,.35); }',
      '.pa-chip--neutral { color:#d9cfcc; }',
      '.pa-chip--concerned { color:#ffcf5c; border-color:rgba(255,207,92,.4); }',
      '.pa-chip--upset, .pa-chip--urgent { color:#ff8e84; border-color:rgba(255,142,132,.45); }',
      '.pa-chip--wait { color:#ffd36b; border-color:rgba(255,211,77,.35); }',
      '.pa-asks { margin:12px 0 0; padding:0; list-style:none; display:grid; gap:6px; }',
      '.pa-asks li { padding:9px 12px; border-radius:10px; background:rgba(0,0,0,.22); border:1px solid rgba(255,255,255,.08); font-size:13.5px; line-height:1.5; }',
      '.pa-asks li small { display:block; font-size:11px; color:#8f817e; margin-top:2px; }',
      '.pa-wait { display:grid; grid-template-columns:auto 1fr auto; gap:12px; align-items:center; width:100%; text-align:left; padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,.1); background:rgba(0,0,0,.2); color:#fff; cursor:pointer; margin-top:8px; }',
      '.pa-wait:hover { border-color:rgba(255,255,255,.25); }',
      '.pa-wait strong { font-size:14px; }',
      '.pa-wait p { margin:3px 0 0; font-size:13px; color:#d9cfcc; line-height:1.45; }',
      '.pa-ai { display:block; margin-top:6px; padding-top:6px; border-top:1px dashed rgba(255,255,255,.14); font-size:12px; color:#ffe2a0; white-space:normal; }',
      '.pa-ai b { font-weight:700; color:#ffd36b; }',
      '.pa-ai i { font-style:normal; display:inline-block; margin:4px 4px 0 0; padding:1px 7px; border-radius:999px; font-size:10.5px; background:rgba(255,255,255,.08); color:#e9dedb; }',
      '.pa-sys { align-self:center; padding:6px 12px; border-radius:999px; font-size:12px; font-weight:700; color:#ffd36b; background:rgba(255,211,77,.1); border:1px solid rgba(255,211,77,.3); text-align:center; }',
      '.pa-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:8px; }',
      '.pa-kpi { padding:10px 12px; border-radius:12px; background:rgba(0,0,0,.2); border:1px solid rgba(255,255,255,.08); }',
      '.pa-kpi small { display:block; font-size:11.5px; color:#a99997; }',
      '.pa-kpi strong { font-size:18px; }',
      '.pa-req { padding:14px; border-radius:14px; border:1px solid rgba(255,255,255,.12); background:rgba(255,255,255,.03); margin-top:10px; }',
      '.pa-req__h { display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; align-items:flex-start; }',
      '.pa-req__h strong { font-size:15px; }',
      '.pa-req__h small { display:block; color:#a99997; font-size:12.5px; margin-top:2px; }',
      '.pa-tag { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:800; background:rgba(255,255,255,.07); color:#e9dedb; margin-left:6px; vertical-align:middle; }',
      '.pa-tag--new { background:rgba(255,59,47,.18); color:#ff9b92; }',
      '.pa-req ul { margin:10px 0 0; padding-left:0; list-style:none; font-size:13.5px; line-height:1.7; }',
      '.pa-req__notes { margin:8px 0 0; font-size:13px; color:#d9cfcc; white-space:pre-wrap; }',
      '.pa-old { margin-top:10px; font-size:13px; color:#a99997; }',
      '@media (max-width:900px) { .pa-item { grid-template-columns:1fr 1fr; } .pa-item .pa-note { grid-column:1 / -1; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  var panel = null, btn = null, data = null, view = 'list', currentId = null, thread = [], pollT = null;

  function build() {
    var tabsHost = document.querySelector('.dash__tabs');
    var anchor = document.getElementById('tab_spots') || document.getElementById('tab_inquiries');
    if (!tabsHost || !anchor || document.getElementById('tab_portal')) return;
    injectStyles();
    panel = document.createElement('div');
    panel.id = 'tab_portal';
    panel.hidden = true;
    anchor.parentNode.insertBefore(panel, anchor.nextSibling);

    btn = document.createElement('button');
    btn.className = 'dtab'; btn.type = 'button';
    btn.setAttribute('data-tab', 'portal');
    btn.innerHTML = 'Client Projects';
    var after = document.querySelector('.dtab[data-tab="spots"]') || document.querySelector('.dtab[data-tab="inquiries"]');
    if (after && after.nextSibling) tabsHost.insertBefore(btn, after.nextSibling); else tabsHost.appendChild(btn);

    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('[id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false;
      load();
    });
    tabsHost.addEventListener('click', function (e) {
      var b = e.target.closest('.dtab');
      if (b && b !== btn) panel.hidden = true;
    });
    panel.addEventListener('click', onClick);
    panel.addEventListener('submit', onSubmit);
    panel.addEventListener('change', onChange);
    // keep the unread badge fresh even when the tab is closed
    setTimeout(refreshBadge, 2500);
    setInterval(refreshBadge, 60000);
  }

  async function refreshBadge() {
    try {
      var me = await api('/api/me'); if (!me.admin) return;
      var d = await api('/api/portal-admin');
      if (!data || view === 'list') data = d;
      setBadge(d);
    } catch (_) {}
  }
  function setBadge(d) {
    var n = (d.clients || []).reduce(function (a, c) { return a + (c.unread || 0); }, 0) + (d.requests || []).filter(function (r) { return r.status === 'new'; }).length;
    btn.innerHTML = 'Client Projects' + (n ? '<span class="pa-tabdot">' + n + '</span>' : '');
  }

  async function load() {
    if (!data) panel.innerHTML = '<section class="card"><p class="muted">Loading client projects…</p></section>';
    try {
      data = await api('/api/portal-admin');
      setBadge(data);
      render();
    } catch (e) {
      panel.innerHTML = '<section class="card"><p class="muted">Could not load client projects: ' + esc(e.message) + '</p></section>';
    }
    clearInterval(pollT);
    pollT = setInterval(poll, 20000);
  }
  async function poll() {
    if (panel.hidden || document.hidden) return;
    try {
      if (view === 'client' && currentId) {
        var t = await api('/api/portal-admin/clients/' + currentId + '/messages');
        if (t.messages.length !== thread.length) {
          thread = t.messages; drawThread(); drawInsight(t.insight);
          api('/api/portal-admin/clients/' + currentId + '/messages/seen', { method: 'POST' }).catch(function () {});
        }
      } else {
        data = await api('/api/portal-admin'); setBadge(data);
        if (view === 'list' && !panel.querySelector('form[data-form="new"]:not([hidden])') && !panel.querySelector('form[data-form="accept"]') && !panel.contains(document.activeElement && document.activeElement.tagName !== 'BODY' ? document.activeElement : null)) render();
      }
    } catch (_) {}
  }

  function flash(id, text) {
    var el = document.getElementById(id); if (!el) return;
    el.textContent = text;
    clearTimeout(el._t);
    el._t = setTimeout(function () { if (el.textContent === text) el.textContent = ''; }, 6000);
  }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); }
  function av(c) { return '<span class="pa-av' + (c.golden ? ' pa-av--gold' : '') + '">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.name))) + '</span>'; }
  function stars(c) { var n = c.golden ? 5 : (c.rating || 0); return n ? '<span class="pa-gold">' + new Array(n + 1).join(STAR) + '</span>' : ''; }
  function client() { return (data.clients || []).filter(function (c) { return c.id === currentId; })[0]; }

  function render() {
    if (view === 'client' && client()) return renderClient();
    view = 'list';
    var list = data.clients || [];
    var claimsFree = (data.claims || []).filter(function (c) { return !c.hasSpace; });
    var h = '<section class="card"><div class="pa-head"><div><h2 style="margin:0">Client Projects</h2>' +
      '<p class="muted" style="margin:6px 0 0">Each client gets a private space at <strong>/my-project</strong>: roadmap, approvals, messages, voice notes and reviews. It is not linked anywhere on the main page.</p></div>' +
      '<button class="btn btn--primary btn--sm" type="button" data-act="toggle-new">New client space</button></div>' +
      (!data.mailReady ? '<p class="pa-msg" style="margin-top:10px">Tip: set up Gmail in Client Spots so login links and updates can be emailed.</p>' : '') +
      (data.uploads === 'none' ? '<p class="pa-msg">Voice notes and photos need Cloudinary to be connected on Vercel.</p>' : '') +
      newForm(claimsFree) +
      '<div class="pa-list">' + (list.length ? list.map(function (c) {
        var p = c.project, pct = p ? p.stats.percent : 0;
        var ins = c.insight || {};
        return '<button class="pa-client" type="button" data-act="open" data-id="' + esc(c.id) + '">' + av(c) +
          '<span><strong>' + esc(c.name) + '</strong><small>' + (c.golden ? 'Golden Client ' : '') + stars(c) + '</small>' +
          '<small>' + (p ? esc(p.title) + (p.confirmedAt ? ' · complete' : ' · day ' + p.stats.day + ' of ' + p.stats.days) + ' · ' + pct + '%' : 'No project') + '</small>' +
          (ins.needsReply ? '<small style="color:#ffd36b">Waiting for your reply · ' + esc(ins.waitingFor) + '</small>' : '') +
          (c.continueAnswer && c.continueAnswer.answer === 'yes' ? '<small style="color:#7be3a6">Wants to keep working with you</small>' : '') +
          '<span class="pa-bar' + (c.golden ? ' pa-bar--gold' : '') + '"><i style="width:' + pct + '%"></i></span></span>' +
          (c.unread ? '<span class="pa-unread">' + c.unread + '</span>' : '<span></span>') + '</button>';
      }).join('') : '<div class="sp-empty" style="grid-column:1/-1;padding:18px;border-radius:14px;border:1px dashed rgba(255,255,255,.16);color:#b9a9a7;text-align:center">No client spaces yet. Create one for each client who claimed a spot.</div>') + '</div></section>';
    h += requestsSection();
    h += avatarSection();
    panel.innerHTML = insightDigest() + h;
  }

  // ---------- Chat Insight: who needs you, in plain words ----------
  function insightDigest() {
    var list = (data.clients || []).filter(function (c) { return c.insight && c.insight.needsReply; });
    var rank = function (c) { var i = c.insight; return (i.flags.indexOf('urgent') >= 0 ? 0 : 10) + ({ upset: 0, concerned: 1, neutral: 3, happy: 4 }[i.mood] || 3) - (new Date(i.waitingSince).getTime() / 1e13); };
    list.sort(function (a, b) { return rank(a) - rank(b); });
    var h = '<section class="card pa-ins" style="margin-bottom:18px"><div class="pa-ins__h"><span class="pa-ins__badge">' + SPARK + 'Chat Insight</span>' +
      '<strong style="font-size:15px">' + (list.length ? list.length + (list.length === 1 ? ' client is' : ' clients are') + ' waiting for your reply' : 'Everyone has a reply. You are up to date.') + '</strong></div>';
    h += list.map(function (c) {
      var i = c.insight, main = i.openAsks.length ? (i.openAsks.find(function (a) { return a.urgent; }) || i.openAsks[0]).text : '';
      return '<button class="pa-wait" type="button" data-act="open" data-id="' + esc(c.id) + '">' + av(c) +
        '<span><strong>' + esc(c.name) + '</strong>' + (main ? '<p>' + esc(main) + '</p>' : '') +
        '<span class="pa-chips" style="margin-top:6px"><span class="pa-chip pa-chip--wait">' + esc(i.waitingFor) + '</span><span class="pa-chip pa-chip--' + esc(i.mood) + '">' + esc(MOOD[i.mood]) + '</span>' +
        i.flags.map(function (f) { return '<span class="pa-chip' + (f === 'urgent' ? ' pa-chip--urgent' : '') + '">' + esc(f) + '</span>'; }).join('') + '</span></span>' +
        '<span class="pa-unread">' + (c.unread || i.pending) + '</span></button>';
    }).join('');
    h += '<p class="pa-ins__priv">Chat Insight is built into your site. It only reads client chats, rewrites them in plain words for you and sorts who needs you first. It has no access to anything else, and clients never see it or talk to it. Voice notes are flagged for you to listen to.</p></section>';
    return h;
  }

  // ---------- project requests ----------
  function requestsSection() {
    var reqs = data.requests || [];
    var fresh = reqs.filter(function (r) { return r.status === 'new'; });
    var old = reqs.filter(function (r) { return r.status !== 'new'; });
    var inq = (data.inquiries || []).filter(function (q) { return !q.requested; });
    var h = '<section class="card" style="margin-top:18px"><div class="pa-head"><div><h2 style="margin:0">Project requests' + (fresh.length ? ' <span class="pa-tag pa-tag--new">' + fresh.length + ' new</span>' : '') + '</h2>' +
      '<p class="muted" style="margin:6px 0 0">People list what they need and how much time they have. Accept a request to turn it into a project, or create one yourself above.</p></div></div>' +
      '<div class="pa-grid2" style="margin-top:14px"><div class="pa-field">Private request link (not shown on your website)<div class="pa-row" style="flex-wrap:nowrap"><input class="pa-in" readonly value="' + esc(location.origin + data.requestLink) + '" style="flex:1" /><button class="btn btn--ghost btn--sm" type="button" data-act="copy-req-link">Copy</button></div></div>' +
      '<div class="pa-field">Send the form to someone who contacted you<div class="pa-row" style="flex-wrap:nowrap"><select class="pa-sel" id="paInvite" style="flex:1"><option value="">' + (inq.length ? 'Pick an inquiry' : 'No inquiries waiting') + '</option>' +
      inq.map(function (q) { return '<option value="' + esc(q.id) + '">' + esc(q.name) + ' · ' + esc(q.email) + (q.invitedAt ? ' (sent)' : '') + '</option>'; }).join('') + '</select>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="invite">Send</button></div></div></div><span class="pa-msg" id="paReqMsg"></span>';
    h += fresh.length ? fresh.map(reqCard).join('') : '<p class="muted" style="margin:14px 0 0;font-size:13.5px">No new requests.</p>';
    if (old.length) {
      h += '<details class="pa-old"><summary style="cursor:pointer">Earlier requests (' + old.length + ')</summary>' + old.map(reqCard).join('') + '</details>';
    }
    return h + '</section>';
  }
  var SOURCE = { client: 'Existing client', link: 'Private link', inquiry: 'From an inquiry' };
  function reqCard(r) {
    var total = r.items.reduce(function (n, i) { return n + i.qty; }, 0);
    return '<div class="pa-req" data-req="' + esc(r.id) + '"><div class="pa-req__h"><div><strong>' + esc(r.name) + '</strong><span class="pa-tag">' + esc(SOURCE[r.source] || r.source) + '</span>' +
      (r.status !== 'new' ? '<span class="pa-tag">' + (r.status === 'accepted' ? 'Accepted' : 'Declined') + '</span>' : '') +
      '<small>' + esc(r.email) + (r.whatsapp ? ' · ' + esc(r.whatsapp) : '') + ' · ' + esc(when(r.createdAt)) + '</small></div>' +
      '<div class="pa-row">' + (r.status === 'new' ? '<button class="btn btn--primary btn--sm" type="button" data-act="accept-open" data-id="' + esc(r.id) + '">Review and accept</button><button class="btn btn--ghost btn--sm" type="button" data-act="decline" data-id="' + esc(r.id) + '">Decline</button>' : '') +
      '<button class="pa-x" type="button" data-act="del-request" data-id="' + esc(r.id) + '" aria-label="Delete request">&times;</button></div></div>' +
      '<ul>' + r.items.map(function (i) { return '<li>' + i.qty + ' × ' + esc(i.title) + ' <span class="muted">(' + esc(i.type) + ')</span></li>'; }).join('') + '</ul>' +
      '<p class="muted" style="margin:6px 0 0;font-size:13px">' + total + ' items · ' + r.days + ' days' + (r.startDate ? ' · preferred start ' + esc(r.startDate) : '') + (r.existingClientId ? ' · already has a client space' : '') + '</p>' +
      (r.notes ? '<p class="pa-req__notes">' + esc(r.notes) + '</p>' : '') + '<div data-accept-slot></div></div>';
  }
  function expandItems(items, weeks) {
    var out = [];
    items.forEach(function (it) {
      for (var k = 1; k <= it.qty; k++) out.push({ type: it.type, title: it.qty > 1 ? it.title + ' ' + k : it.title, week: Math.min(weeks, Math.floor((k - 1) * weeks / it.qty) + 1) });
    });
    return out;
  }
  function acceptForm(r) {
    var weeks = Math.max(1, Math.round(r.days / 7));
    var today = new Date().toISOString().slice(0, 10);
    var rows = expandItems(r.items, weeks);
    return '<form data-form="accept" data-id="' + esc(r.id) + '" style="margin-top:14px;padding:14px;border-radius:12px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.08)">' +
      '<div class="pa-grid2"><label>Project title<input class="pa-in" name="title" value="' + esc(r.items.length === 1 && r.items[0].qty === 1 ? r.items[0].title : r.days + ' day project') + '" /></label>' +
      '<label>Start date<input class="pa-in" name="startDate" type="date" value="' + esc(r.startDate || today) + '" /></label>' +
      '<label>Days<input class="pa-in" name="days" type="number" min="1" max="365" value="' + r.days + '" /></label>' +
      '<label>Weeks<input class="pa-in" name="weeks" type="number" min="1" max="52" value="' + weeks + '" /></label></div>' +
      (!r.existingClientId ? '<div class="pa-row" style="margin-top:10px"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="golden" /> Golden Client (5 stars)</label></div>' : '') +
      '<p class="muted" style="font-size:12.5px;margin:12px 0 6px">Deliverables, spread across the weeks. Adjust anything before you accept.</p><div data-rows>' +
      rows.map(function (i) { return customRow(i); }).join('') + '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="add-row">Add deliverable</button>' +
      '<div class="pa-row" style="margin-top:12px"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="emailLink" checked /> Email them a login link</label></div>' +
      '<div class="pa-row" style="margin-top:12px"><button class="btn btn--primary btn--sm" type="submit">' + (r.existingClientId ? 'Accept and start their new project' : 'Accept and create their space') + '</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="accept-cancel">Cancel</button><span class="pa-msg" data-msg></span></div></form>';
  }

  function avatarSection() {
    var avs = data.avatars || [];
    var used = {};
    (data.clients || []).forEach(function (c) { if (c.avatar) used[c.avatar] = (used[c.avatar] || 0) + 1; });
    return '<section class="card" style="margin-top:18px"><div class="pa-head"><div><h2 style="margin:0">Avatars for clients</h2>' +
      '<p class="muted" style="margin:6px 0 0">Clients can upload their own photo, or pick one of these as their picture. Square images work best. You can select many at once.</p></div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="add-avatars">Upload avatars</button></div>' +
      '<input type="file" id="paAvInput" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple hidden />' +
      '<div class="pa-avs">' + avs.map(function (a) {
        return '<div class="pa-avc"><img src="' + esc(a.url) + '" alt="" loading="lazy" />' +
          '<button class="pa-x" type="button" data-act="del-avatar" data-id="' + esc(a.id) + '" aria-label="Remove avatar">&times;</button>' +
          (used[a.url] ? '<small>In use ' + used[a.url] + '</small>' : '') + '</div>';
      }).join('') + '<button class="pa-avadd" type="button" data-act="add-avatars" aria-label="Upload avatars">+</button></div>' +
      '<span class="pa-msg" id="paAvMsg"></span></section>';
  }
  // crop raster images to a centred square (max 512px); SVG and GIF go up as they are
  function squareImage(file) {
    return new Promise(function (resolve) {
      if (!/image\/(png|jpe?g|webp)/.test(file.type)) return resolve(file);
      var img = new Image();
      img.onload = function () {
        var side = Math.min(img.width, img.height), out = Math.min(512, side);
        var cv = document.createElement('canvas'); cv.width = cv.height = out;
        cv.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
        var png = file.type === 'image/png';
        cv.toBlob(function (b) { URL.revokeObjectURL(img.src); resolve(b ? new File([b], png ? 'avatar.png' : 'avatar.jpg', { type: png ? 'image/png' : 'image/jpeg' }) : file); }, png ? 'image/png' : 'image/jpeg', 0.9);
      };
      img.onerror = function () { resolve(file); };
      img.src = URL.createObjectURL(file);
    });
  }
  async function uploadAdminImage(file) {
    var sign = await api('/api/upload-sign', { method: 'POST' });
    var fd = new FormData();
    fd.append('file', file);
    if (sign.mode === 'cloudinary') {
      fd.append('api_key', sign.apiKey); fd.append('timestamp', sign.timestamp); fd.append('folder', sign.folder); fd.append('signature', sign.signature);
      var r = await fetch('https://api.cloudinary.com/v1_1/' + sign.cloudName + '/image/upload', { method: 'POST', body: fd });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.secure_url) throw new Error((j.error && j.error.message) || 'Upload failed.');
      return j.secure_url;
    }
    var r2 = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'same-origin' });
    var j2 = await r2.json().catch(function () { return {}; });
    if (!r2.ok || !j2.url) throw new Error(j2.error || 'Upload failed.');
    return j2.url;
  }
  async function addAvatars(files) {
    files = Array.prototype.slice.call(files || []).slice(0, 30);
    if (!files.length) return;
    var urls = [];
    for (var i = 0; i < files.length; i++) {
      flash('paAvMsg', 'Uploading ' + (i + 1) + ' of ' + files.length + '…');
      urls.push(await uploadAdminImage(await squareImage(files[i])));
    }
    data = await api('/api/portal-admin/avatars', { method: 'POST', body: { urls: urls } });
    render();
    flash('paAvMsg', urls.length === 1 ? 'Avatar added.' : urls.length + ' avatars added.');
  }

  function newForm(claimsFree) {
    var today = new Date().toISOString().slice(0, 10);
    return '<form data-form="new" hidden style="margin-top:16px;padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.02)">' +
      (claimsFree.length ? '<label class="pa-field" style="margin-bottom:10px">Start from a claimed spot<select class="pa-sel" name="claimId"><option value="">Pick a client (optional)</option>' +
        claimsFree.map(function (c) { return '<option value="' + esc(c.id) + '" data-name="' + esc(c.name) + '" data-email="' + esc(c.email) + '" data-wa="' + esc(c.whatsapp) + '">' + esc(c.name) + ' · ' + esc(c.email) + '</option>'; }).join('') + '</select></label>' : '') +
      '<div class="pa-grid2"><label>Name<input class="pa-in" name="name" required /></label><label>Email<input class="pa-in" name="email" type="email" required /></label>' +
      '<label>WhatsApp<input class="pa-in" name="whatsapp" /></label><label>Start date<input class="pa-in" name="startDate" type="date" value="' + today + '" /></label></div>' +
      '<div class="pa-row" style="margin-top:12px"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="golden" checked /> Golden Client (5 stars)</label></div>' +
      '<div class="pa-row" style="margin-top:12px;gap:16px">' +
      '<label class="pa-row" style="font-size:13px;color:#fff"><input type="radio" name="template" value="golden" checked /> Golden sprint: ' + data.golden.videos + ' videos and ' + data.golden.designs + ' designs in ' + data.golden.days + ' days (' + data.golden.videosPerWeek + ' videos and ' + data.golden.designsPerWeek + ' designs a week)</label>' +
      '<label class="pa-row" style="font-size:13px;color:#fff"><input type="radio" name="template" value="custom" /> Custom deliverables</label></div>' +
      '<div data-custom hidden style="margin-top:12px"><div class="pa-grid2"><label>Project title<input class="pa-in" name="title" placeholder="Project" /></label><label>Weeks<input class="pa-in" name="weeks" type="number" min="1" max="52" value="4" /></label><label>Days<input class="pa-in" name="days" type="number" min="1" max="365" value="28" /></label><label>Client rating<select class="pa-sel" name="rating"><option value="0">No stars</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label></div>' +
      '<p class="muted" style="font-size:12.5px;margin:10px 0 6px">Deliverables</p><div data-rows>' + customRow() + customRow() + '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="add-row">Add deliverable</button></div>' +
      '<div class="pa-row" style="margin-top:14px"><button class="btn btn--primary btn--sm" type="submit">Create client space</button><span class="pa-msg" id="paNewMsg"></span></div></form>';
  }
  function customRow(pre) {
    pre = pre || { type: 'video', title: '', week: 1 };
    return '<div class="pa-crow"><select class="pa-sel" data-k="type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (pre.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in" data-k="title" placeholder="Title, for example Promo video" value="' + esc(pre.title) + '" /><input class="pa-in" data-k="week" type="number" min="1" value="' + (pre.week || 1) + '" title="Week" />' +
      '<button class="pa-x" type="button" data-act="del-row" aria-label="Remove">&times;</button></div>';
  }

  // ---------- one client ----------
  function renderClient() {
    var c = client(), p = c.project;
    var h = '<section class="card"><div class="pa-head"><div class="pa-row" style="gap:14px">' + av(c) +
      '<div><h2 style="margin:0">' + esc(c.name) + '</h2><p class="muted" style="margin:4px 0 0;font-size:13px">' + esc(c.email) + (c.whatsapp ? ' · ' + esc(c.whatsapp) : '') +
      ' · last seen ' + esc(when(c.lastSeenAt)) + '</p><div style="margin-top:4px">' + (c.golden ? '<span class="pa-gold">Golden Client ' + new Array(6).join(STAR) + '</span>' : stars(c)) + '</div></div></div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="back">Back to all clients</button></div>';

    // access
    h += '<div class="pa-sec sp-box" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>Login</h3>' +
      '<p class="muted" style="font-size:12.5px;margin:0 0 10px">After the first login they stay logged in on that device, and see their name and photo at the top of your website with a Track my project button.</p>' +
      '<div class="pa-row"><button class="btn btn--primary btn--sm" type="button" data-act="email-link">Email login link</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="copy-link">Copy login link</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="code">' + (c.hasCode ? 'New access code' : 'Create access code') + '</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="logout-all">Log out everywhere</button></div>' +
      '<div id="paAccessOut" style="margin-top:10px"></div><span class="pa-msg" id="paAccessMsg"></span></div>';

    // details
    h += '<form class="pa-sec" data-form="details" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>Details</h3><div class="pa-grid2">' +
      '<label>Name<input class="pa-in" name="name" value="' + esc(c.name) + '" /></label><label>Email<input class="pa-in" name="email" type="email" value="' + esc(c.email) + '" /></label>' +
      '<label>WhatsApp<input class="pa-in" name="whatsapp" value="' + esc(c.whatsapp) + '" /></label>' +
      (p ? '<label>Project title<input class="pa-in" name="title" value="' + esc(p.title) + '" /></label><label>Start date<input class="pa-in" name="startDate" type="date" value="' + esc(p.startDate) + '" /></label>' +
        '<label>Days<input class="pa-in" name="days" type="number" min="1" max="365" value="' + p.days + '" /></label><label>Weeks<input class="pa-in" name="weeks" type="number" min="1" max="52" value="' + p.weeks + '" /></label>' : '') +
      '<label>Rating' + '<select class="pa-sel" name="rating"' + (c.golden ? ' disabled' : '') + '>' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + ((c.golden ? 5 : c.rating) === n ? ' selected' : '') + '>' + (n ? n + ' stars' : 'No stars') + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="pa-row" style="margin-top:10px"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="golden"' + (c.golden ? ' checked' : '') + ' /> Golden Client (always 5 stars)</label></div>' +
      '<div class="pa-row" style="margin-top:12px"><button class="btn btn--primary btn--sm" type="submit">Save details</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="delete" style="color:#ff8e84">Delete client space</button><span class="pa-msg" id="paDetMsg"></span></div></form>';

    // report (collected automatically)
    if (p && c.report) {
      var r = c.report, onTime = (r.weeks || []).filter(function (w) { return w.total && w.onTime === w.total; }).length, dueWeeks = (r.weeks || []).filter(function (w) { return w.total && w.delivered === w.total; }).length;
      var ca = c.continueAnswer;
      h += '<div class="pa-sec" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>Project report</h3>' +
        '<p class="muted" style="font-size:12.5px;margin:0 0 10px">' + (p.confirmedAt ? 'Complete. ' + esc(c.name.split(/\s+/)[0]) + ' confirmed on ' + esc(when(p.confirmedAt)) + '. ' : (p.allApproved ? 'Everything is approved. Waiting for the client to confirm they have everything. ' : 'Builds itself from the roadmap. The client sees the same report in their Report tab. ')) +
        (p.confirmedAt ? (ca ? (ca.answer === 'yes' ? '<strong style="color:#7be3a6">They want to keep working with you.</strong>' : 'They picked maybe later.') : 'They have not answered the keep working popup yet.') : '') + '</p>' +
        '<div class="pa-kpis">' +
        '<div class="pa-kpi"><small>Approved</small><strong>' + r.approved + ' / ' + r.total + '</strong></div>' +
        '<div class="pa-kpi"><small>Approved first time</small><strong>' + r.firstTime + '</strong></div>' +
        '<div class="pa-kpi"><small>Revision rounds</small><strong>' + r.revisions + '</strong></div>' +
        '<div class="pa-kpi"><small>Average time to approve</small><strong style="font-size:15px">' + hoursText(r.avgApprovalHours) + '</strong></div>' +
        '<div class="pa-kpi"><small>Weeks delivered on time (only you see this)</small><strong>' + onTime + ' / ' + dueWeeks + '</strong></div>' +
        '<div class="pa-kpi"><small>Files in their library</small><strong>' + (r.library || []).length + '</strong></div></div>' +
        ((c.pastProjects || []).length ? '<p class="muted" style="font-size:12.5px;margin:12px 0 0">Earlier projects: ' + c.pastProjects.map(function (x) { return esc(x.title) + ' (' + x.stats.approved + '/' + x.stats.total + ' approved)'; }).join(', ') + '</p>' : '') + '</div>';
    }

    // roadmap
    if (p) {
      h += '<form class="pa-sec" data-form="items" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)">' +
        '<div class="pa-head"><h3 style="margin:0 !important">Roadmap · ' + p.stats.percent + '% done · ' + p.stats.approved + ' approved</h3></div>' +
        '<p class="muted" style="font-size:12.5px;margin:6px 0 12px">Set an item to Delivered and add its link (Google Drive, Frame.io, YouTube and so on). The client can then approve it or ask for changes.</p>';
      for (var w = 1; w <= p.weeks; w++) {
        var its = p.items.filter(function (i) { return i.week === w; });
        h += '<div class="pa-week" data-week="' + w + '"><div class="pa-week__h"><strong>Week ' + w + '</strong>' +
          '<input class="pa-in" data-weeknote="' + w + '" placeholder="Note for this week (optional)" value="' + esc((p.weekNotes || {})[w] || '') + '" style="flex:1;max-width:420px" />' +
          '<button class="btn btn--ghost btn--sm" type="button" data-act="add-item" data-week="' + w + '">Add item</button></div>' +
          '<div data-items>' + its.map(itemRow).join('') + '</div></div>';
      }
      h += '<div class="pa-row" style="margin-top:6px"><button class="btn btn--primary btn--sm" type="submit">Save roadmap</button>' +
        '<label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="notify" checked /> Email the client about new deliveries</label><span class="pa-msg" id="paItemsMsg"></span></div></form>';
    }

    // messages
    h += '<div class="pa-sec" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>Messages</h3>' +
      '<div id="paInsight"></div>' +
      '<div class="pa-thread" id="paThread"><p class="muted">Loading…</p></div>' +
      '<form data-form="reply" style="margin-top:10px;display:grid;gap:8px"><textarea class="pa-ta" name="text" placeholder="Reply to ' + esc(c.name.split(/\s+/)[0]) + '"></textarea>' +
      '<div class="pa-row"><button class="btn btn--primary btn--sm" type="submit">Send</button><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="notify" checked /> Also email them</label><span class="pa-msg" id="paReplyMsg"></span></div></form></div>';

    // reviews
    h += '<div class="pa-sec" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>Reviews</h3>' +
      ((c.reviews || []).length ? c.reviews.slice().reverse().map(function (r) {
        return '<div class="pa-rv"><span class="pa-gold">' + new Array(r.stars + 1).join(STAR) + '</span> <small class="muted">' + (r.week ? 'Week ' + r.week : 'Whole project') + ' · ' + esc(when(r.at)) + '</small>' +
          '<button class="pa-x" type="button" data-act="del-review" data-id="' + esc(r.id) + '" style="float:right" aria-label="Delete review">&times;</button>' + (r.text ? '<p>' + esc(r.text) + '</p>' : '') + '</div>';
      }).join('') : '<p class="muted" style="margin:0">No reviews yet.</p>') + '</div>';
    h += '</section>';
    panel.innerHTML = h;
    loadThread();
  }
  function itemRow(i) {
    i = i || { id: '', type: 'video', title: '', status: 'planned', link: '', note: '', week: 1 };
    return '<div class="pa-item' + (i.status === 'changes' ? ' is-changes' : '') + '" data-id="' + esc(i.id) + '">' +
      '<select class="pa-sel" data-k="type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (i.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in" data-k="title" value="' + esc(i.title) + '" placeholder="Title" />' +
      '<select class="pa-sel" data-k="status">' + STATUS.map(function (s) { return '<option value="' + s[0] + '"' + (i.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in" data-k="link" value="' + esc(i.link) + '" placeholder="Link to the work" />' +
      '<input class="pa-in" data-k="week" type="number" min="1" value="' + (i.week || 1) + '" title="Week" />' +
      '<button class="pa-x" type="button" data-act="del-item" aria-label="Remove">&times;</button>' +
      '<input class="pa-in pa-note" data-k="note" value="' + esc(i.note) + '" placeholder="Note to the client (optional)" />' +
      (i.status === 'changes' && i.changeRequest ? '<div class="pa-req">Change request: ' + esc(i.changeRequest.text) + '</div>' : '') + '</div>';
  }
  async function loadThread() {
    try {
      var t = await api('/api/portal-admin/clients/' + currentId + '/messages');
      thread = t.messages; drawThread(); drawInsight(t.insight);
      var c = client();
      if (c && c.unread) {
        await api('/api/portal-admin/clients/' + currentId + '/messages/seen', { method: 'POST' });
        c.unread = 0; setBadge(data);
      }
    } catch (e) { var el = document.getElementById('paThread'); if (el) el.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; }
  }
  function drawInsight(ins) {
    var el = document.getElementById('paInsight'); if (!el || !ins) return;
    el.innerHTML = '<div class="pa-ins" style="padding:14px;border-radius:12px;border:1px solid;margin-bottom:10px"><div class="pa-ins__h"><span class="pa-ins__badge">' + SPARK + 'Chat Insight</span></div>' +
      '<p class="pa-ins__sum">' + esc(ins.summary) + '</p>' +
      '<div class="pa-chips">' + (ins.needsReply ? '<span class="pa-chip pa-chip--wait">Waiting ' + esc(ins.waitingFor) + '</span>' : '') +
      '<span class="pa-chip pa-chip--' + esc(ins.mood) + '">Mood: ' + esc(MOOD[ins.mood]) + (ins.trend !== 'steady' ? ', ' + esc(ins.trend) : '') + '</span>' +
      ins.flags.map(function (f) { return '<span class="pa-chip' + (f === 'urgent' ? ' pa-chip--urgent' : '') + '">' + esc(f) + '</span>'; }).join('') + '</div>' +
      (ins.openAsks.length ? '<ul class="pa-asks">' + ins.openAsks.map(function (a) { return '<li>' + esc(a.text) + (a.urgent ? ' <span class="pa-chip pa-chip--urgent" style="padding:1px 7px;font-size:10.5px">urgent</span>' : '') + '<small>' + esc(when(a.at)) + (a.deadline ? ' · mentions ' + esc(a.deadline) : '') + '</small></li>'; }).join('') + '</ul>' : '') + '</div>';
  }
  function drawThread() {
    var el = document.getElementById('paThread'); if (!el) return;
    if (!thread.length) { el.innerHTML = '<p class="muted" style="margin:auto">No messages yet.</p>'; return; }
    el.innerHTML = thread.map(function (m) {
      if (m.from === 'system') return '<div class="pa-sys">' + esc(m.text) + ' · ' + esc(when(m.at)) + '</div>';
      return '<div class="pa-b pa-b--' + m.from + '">' + (m.voiceUrl ? '<audio controls preload="metadata" src="' + esc(m.voiceUrl) + '"></audio>' : '') + (m.text ? esc(m.text) : '') +
        '<small>' + (m.from === 'admin' ? 'You' : 'Client') + ' · ' + esc(when(m.at)) + (m.from === 'admin' ? (m.seenByClient ? ' · seen' : '') : '') + '</small>' +
        (m.ai && m.ai.rephrase ? '<span class="pa-ai"><b>In short:</b> ' + esc(m.ai.rephrase) + (m.ai.tags.length ? '<br />' + m.ai.tags.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') : '') + '</span>' : '') + '</div>';
    }).join('');
    el.scrollTop = el.scrollHeight;
  }

  // ---------- events ----------
  function onChange(e) {
    if (e.target.id === 'paAvInput') {
      var files = e.target.files;
      addAvatars(files).catch(function (err) { flash('paAvMsg', err.message); });
      return;
    }
    var f = e.target.closest('form'); if (!f) return;
    if (f.getAttribute('data-form') === 'new') {
      if (e.target.name === 'template') f.querySelector('[data-custom]').hidden = f.template.value !== 'custom';
      if (e.target.name === 'claimId') {
        var o = e.target.selectedOptions[0];
        if (o && o.value) { f.name.value = o.getAttribute('data-name'); f.email.value = o.getAttribute('data-email'); f.whatsapp.value = o.getAttribute('data-wa'); f.golden.checked = true; }
      }
    }
  }
  async function onClick(e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.getAttribute('data-act');
    try {
      if (act === 'toggle-new') { var f = panel.querySelector('form[data-form="new"]'); f.hidden = !f.hidden; if (!f.hidden) f.name.focus(); }
      else if (act === 'add-row') (b.closest('form') || panel).querySelector('[data-rows]').insertAdjacentHTML('beforeend', customRow());
      else if (act === 'del-row') b.closest('.pa-crow').remove();
      else if (act === 'add-avatars') document.getElementById('paAvInput').click();
      else if (act === 'copy-req-link') {
        var link = location.origin + data.requestLink;
        try { await navigator.clipboard.writeText(link); flash('paReqMsg', 'Link copied.'); } catch (_) { flash('paReqMsg', link); }
      }
      else if (act === 'invite') {
        var sel = document.getElementById('paInvite'); if (!sel || !sel.value) { flash('paReqMsg', 'Pick an inquiry first.'); return; }
        b.disabled = true;
        try { var ir = await api('/api/portal-admin/request-invite', { method: 'POST', body: { inquiryId: sel.value } }); data = ir.clients ? ir : data; render(); flash('paReqMsg', 'Request form emailed.'); }
        catch (e2) { flash('paReqMsg', e2.message); }
        b.disabled = false;
      }
      else if (act === 'accept-open') {
        var rq = (data.requests || []).filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
        var slot = b.closest('.pa-req').querySelector('[data-accept-slot]');
        if (rq && slot) { slot.innerHTML = acceptForm(rq); b.hidden = true; }
      }
      else if (act === 'accept-cancel') { var card = b.closest('.pa-req'); card.querySelector('[data-accept-slot]').innerHTML = ''; var ob = card.querySelector('[data-act="accept-open"]'); if (ob) ob.hidden = false; }
      else if (act === 'decline') { if (!confirm('Decline this request? It moves to earlier requests. No email is sent.')) return; data = await api('/api/portal-admin/requests/' + b.getAttribute('data-id') + '/decline', { method: 'POST' }); render(); }
      else if (act === 'del-request') { if (!confirm('Delete this request?')) return; data = await api('/api/portal-admin/requests/' + b.getAttribute('data-id'), { method: 'DELETE' }); render(); }
      else if (act === 'del-avatar') {
        if (!confirm('Remove this avatar from the choices? Clients already using it keep it.')) return;
        data = await api('/api/portal-admin/avatars/' + b.getAttribute('data-id'), { method: 'DELETE' });
        render();
      }
      else if (act === 'open') { currentId = b.getAttribute('data-id'); view = 'client'; render(); window.scrollTo({ top: panel.offsetTop - 20, behavior: 'smooth' }); }
      else if (act === 'back') { view = 'list'; currentId = null; data = await api('/api/portal-admin'); setBadge(data); render(); }
      else if (act === 'add-item') {
        var w = Number(b.getAttribute('data-week'));
        b.closest('.pa-week').querySelector('[data-items]').insertAdjacentHTML('beforeend', itemRow({ id: '', type: 'video', title: '', status: 'planned', link: '', note: '', week: w }));
      }
      else if (act === 'del-item') { if (confirm('Remove this item from the roadmap? Click Save roadmap to confirm.')) b.closest('.pa-item').remove(); }
      else if (act === 'email-link' || act === 'copy-link' || act === 'code' || act === 'logout-all') {
        if (act === 'logout-all' && !confirm('Log this client out on every device? Old login links stop working too.')) return;
        if (act === 'code' && client().hasCode && !confirm('Make a new access code? The old one stops working.')) return;
        var r = await api('/api/portal-admin/clients/' + currentId + '/access', { method: 'POST', body: { action: act === 'copy-link' ? 'link' : act } });
        var out = document.getElementById('paAccessOut');
        if (act === 'email-link') flash('paAccessMsg', 'Login link emailed to ' + client().email + '.');
        if (act === 'copy-link') {
          out.innerHTML = '<input class="pa-in pa-link" readonly value="' + esc(r.link) + '" /><p class="muted" style="font-size:12px;margin:6px 0 0">Works for 7 days. Send it on WhatsApp if you like.</p>';
          try { await navigator.clipboard.writeText(r.link); flash('paAccessMsg', 'Copied.'); } catch (_) { out.querySelector('input').select(); }
        }
        if (act === 'code') {
          out.innerHTML = '<div class="pa-row"><span class="pa-code">' + esc(r.code) + '</span></div><p class="muted" style="font-size:12px;margin:6px 0 0">Copy it now, it will not be shown again. They log in at /my-project with their email and this code.</p>';
          client().hasCode = true;
        }
        if (act === 'logout-all') flash('paAccessMsg', 'Done. They need a new link or code to log in.');
      }
      else if (act === 'delete') {
        if (!confirm('Delete this client space, including roadmap, messages and reviews? This cannot be undone.')) return;
        data = await api('/api/portal-admin/clients/' + currentId, { method: 'DELETE' });
        view = 'list'; currentId = null; render();
      }
      else if (act === 'del-review') {
        if (!confirm('Delete this review?')) return;
        data = await api('/api/portal-admin/reviews/' + b.getAttribute('data-id'), { method: 'DELETE' });
        render();
      }
    } catch (err) { flash(view === 'client' ? 'paAccessMsg' : (act.indexOf('avatar') >= 0 ? 'paAvMsg' : 'paNewMsg'), err.message); }
  }
  async function onSubmit(e) {
    var f = e.target.closest('form'); if (!f) return;
    e.preventDefault();
    var kind = f.getAttribute('data-form');
    try {
      if (kind === 'accept') {
        var ai = [];
        f.querySelectorAll('.pa-crow').forEach(function (r) { ai.push({ type: r.querySelector('[data-k="type"]').value, title: r.querySelector('[data-k="title"]').value, week: r.querySelector('[data-k="week"]').value }); });
        var sbA = f.querySelector('button[type="submit"]'); sbA.disabled = true;
        var ar = await api('/api/portal-admin/requests/' + f.getAttribute('data-id') + '/accept', { method: 'POST', body: { title: f.title.value, startDate: f.startDate.value, days: f.days.value, weeks: f.weeks.value, golden: f.golden ? f.golden.checked : false, items: ai, emailLink: f.emailLink.checked } });
        data = ar; currentId = ar.createdId; view = 'client'; render();
        flash('paAccessMsg', ar.emailed ? 'Project created and login link emailed.' : 'Project created.');
        return;
      }
      if (kind === 'new') {
        var items = [];
        f.querySelectorAll('.pa-crow').forEach(function (r) {
          items.push({ type: r.querySelector('[data-k="type"]').value, title: r.querySelector('[data-k="title"]').value, week: r.querySelector('[data-k="week"]').value });
        });
        var r = await api('/api/portal-admin/clients', {
          method: 'POST',
          body: {
            claimId: f.claimId ? f.claimId.value : '', name: f.name.value, email: f.email.value, whatsapp: f.whatsapp.value, startDate: f.startDate.value,
            golden: f.golden.checked, template: f.template.value, title: f.title.value, weeks: f.weeks.value, days: f.days.value, rating: f.rating.value, items: items
          }
        });
        data = r; currentId = r.createdId; view = 'client'; render();
        flash('paAccessMsg', 'Client space created. Now send them a login link.');
      } else if (kind === 'details') {
        data = await api('/api/portal-admin/clients/' + currentId, {
          method: 'PUT',
          body: {
            name: f.name.value, email: f.email.value, whatsapp: f.whatsapp.value, golden: f.golden.checked, rating: f.rating.value,
            title: f.title ? f.title.value : undefined, startDate: f.startDate ? f.startDate.value : undefined, days: f.days ? f.days.value : undefined, weeks: f.weeks ? f.weeks.value : undefined
          }
        });
        render(); flash('paDetMsg', 'Saved.');
      } else if (kind === 'items') {
        var list = [];
        f.querySelectorAll('.pa-item').forEach(function (row) {
          var g = function (k) { var el = row.querySelector('[data-k="' + k + '"]'); return el ? el.value : ''; };
          list.push({ id: row.getAttribute('data-id') || undefined, type: g('type'), title: g('title'), status: g('status'), link: g('link'), note: g('note'), week: g('week') });
        });
        var notes = {};
        f.querySelectorAll('[data-weeknote]').forEach(function (i) { notes[i.getAttribute('data-weeknote')] = i.value; });
        var res = await api('/api/portal-admin/clients/' + currentId + '/items', { method: 'PUT', body: { items: list, weekNotes: notes, notify: f.notify.checked } });
        data = res; render();
        flash('paItemsMsg', res.emailed ? 'Saved and the client was emailed.' : 'Saved.');
      } else if (kind === 'reply') {
        var text = f.text.value.trim(); if (!text) return;
        var sb = f.querySelector('button[type="submit"]'); sb.disabled = true;
        var m = await api('/api/portal-admin/clients/' + currentId + '/messages', { method: 'POST', body: { text: text, notify: f.notify.checked } });
        thread.push(m.message); drawThread(); f.text.value = '';
        sb.disabled = false;
        flash('paReplyMsg', m.emailed ? 'Sent and emailed.' : 'Sent.');
      }
    } catch (err) {
      if (kind === 'accept') { var m = f.querySelector('[data-msg]'); if (m) m.textContent = err.message; var sbx = f.querySelector('button[type="submit"]'); if (sbx) sbx.disabled = false; return; }
      var id = kind === 'new' ? 'paNewMsg' : kind === 'details' ? 'paDetMsg' : kind === 'items' ? 'paItemsMsg' : 'paReplyMsg';
      var sb2 = f.querySelector('button[type="submit"]'); if (sb2) sb2.disabled = false;
      flash(id, err.message);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
