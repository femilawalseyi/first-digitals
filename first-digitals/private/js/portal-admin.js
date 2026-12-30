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
  var TYPES = [['video', 'Video'], ['design', 'Design'], ['data', 'Data Analytics'], ['other', 'Other']];
  var TYPE_NAME = { video: 'Video', design: 'Design', data: 'Data Analytics', other: 'Item' };
  var SEND_IC = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';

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
      '.pa-item { display:grid; grid-template-columns:150px minmax(0,1.4fr) 132px minmax(0,1.3fr) 62px 122px 32px; gap:6px; align-items:center; margin-bottom:6px; }',
      '.pa-item .pa-note { grid-column:2 / 6; }',
      '.pa-item .pa-sent { grid-column:6 / -1; font-size:11.5px; color:#a99997; text-align:right; line-height:1.35; min-width:0; }',
      '.pa-item.is-new { padding:6px; border-radius:10px; background:rgba(255,211,77,.06); box-shadow:inset 0 0 0 1px rgba(255,211,77,.3); }',
      '.pa-send { display:inline-flex; align-items:center; justify-content:center; gap:6px; height:36px; padding:0 12px; border-radius:10px; border:0; cursor:pointer; font:inherit; font-size:12.5px; font-weight:800; white-space:nowrap; color:#2b1c03; background:linear-gradient(135deg,#f7dc8a,#e2ad3a 50%,#b97f10); transition:transform .12s, filter .15s; }',
      '.pa-send:hover { filter:brightness(1.08); }',
      '.pa-send:active { transform:scale(.96); }',
      '.pa-send.is-again { color:#ffe08a; background:rgba(255,211,77,.1); box-shadow:inset 0 0 0 1px rgba(255,211,77,.35); }',
      '.pa-send.is-off { color:#a99997; background:rgba(255,255,255,.05); box-shadow:inset 0 0 0 1px rgba(255,255,255,.12); }',
      '.pa-send:disabled { opacity:.6; cursor:wait; }',
      '.pa-ref { display:inline-flex; align-items:center; gap:5px; margin-bottom:5px; padding:2px 8px; border-radius:6px; font-size:11px; font-weight:700; color:#ffe08a; background:rgba(0,0,0,.25); border:1px solid rgba(255,211,77,.25); cursor:pointer; white-space:nowrap; max-width:100%; overflow:hidden; text-overflow:ellipsis; }',
      '.pa-b--admin .pa-ref { background:rgba(0,0,0,.2); border-color:rgba(255,255,255,.25); color:#fff; }',
      '.pa-sys .pa-ref { margin:0 6px 0 0; }',
      '.pa-about { display:flex; align-items:center; gap:8px; font-size:12.5px; color:#b9a9a7; }',
      '.pa-about select { max-width:320px; }',
      '.pa-chat { margin-top:12px; padding-top:12px; border-top:1px dashed rgba(255,255,255,.12); }',
      '.pa-chat h4 { margin:0 0 6px; font-size:13px; }',
      '.pa-chat ul { margin:6px 0 0; padding:0; list-style:none; display:grid; gap:6px; }',
      '.pa-chat li { padding:8px 11px; border-radius:10px; background:rgba(0,0,0,.2); font-size:13px; line-height:1.5; }',
      '.pa-chat li small { display:block; color:#8f817e; font-size:11px; margin-top:2px; }',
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
      '.pa-live__top { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }',
      '.pa-live__go { display:inline-flex; align-items:center; gap:8px; }',
      '.pa-live__wait { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin:12px 0 0; padding:12px 14px; border-radius:12px; background:rgba(255,59,47,.12); border:1px solid rgba(255,59,47,.4); color:#fff; font-size:13.5px; }',
      '.pa-live__wait strong { flex:1; min-width:200px; }',
      '.pa-live__dot { display:inline-block; width:9px; height:9px; border-radius:50%; background:#ff3b2f; margin-right:8px; animation:paPulse 1.5s infinite; vertical-align:middle; }',
      '@keyframes paPulse { 0% { box-shadow:0 0 0 0 rgba(255,59,47,.6); } 100% { box-shadow:0 0 0 10px rgba(255,59,47,0); } }',
      '.pa-calls { display:grid; gap:10px; margin-top:14px; }',
      '.pa-call { padding:12px 14px; border-radius:12px; border:1px solid rgba(255,255,255,.1); background:rgba(0,0,0,.18); font-size:13.5px; }',
      '.pa-call__h { display:flex; gap:8px; flex-wrap:wrap; align-items:center; justify-content:space-between; }',
      '.pa-call__h strong { font-size:14px; }',
      '.pa-call__h small { color:#a99997; }',
      '.pa-call__sum { margin:8px 0 0; line-height:1.55; color:#e9e0dd; }',
      '.pa-call__k { margin:10px 0 4px; font-size:11.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:#ffcf6b; }',
      '.pa-call ul { margin:0; padding:0; list-style:none; display:grid; gap:5px; }',
      '.pa-call li { padding:7px 10px; border-radius:9px; background:rgba(255,255,255,.04); line-height:1.45; }',
      '.pa-call li small { display:block; color:#a99997; font-size:11.5px; }',
      '.pa-call__recs { display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; }',
      '.pa-call__recs a { display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:999px; background:rgba(255,255,255,.08); color:#fff; text-decoration:none; font-size:12.5px; font-weight:600; }',
      '.pa-call__tx { margin-top:10px; max-height:300px; overflow:auto; display:grid; gap:4px; padding:8px; border-radius:10px; background:rgba(0,0,0,.25); }',
      '.pa-call__tx p { margin:0; font-size:13px; line-height:1.5; }',
      '.pa-call__tx b { color:#ffcf6b; font-weight:600; margin-right:6px; }',
      '.pa-call__tx p.is-me b { color:#ff9b92; }',
      '.pa-callcfg { margin-top:14px; font-size:13px; }',
      '.pa-callcfg summary { cursor:pointer; color:#d9cfcc; font-weight:600; }',
      '.pa-callcfg .pa-grid2 { margin-top:10px; }',
      '.pa-relay { display:inline-block; margin-left:8px; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:700; background:rgba(255,59,47,.16); color:#ff8a80; border:1px solid rgba(255,59,47,.4); }',
      '.pa-relay.is-on { background:rgba(46,204,113,.14); color:#7ee2a8; border-color:rgba(46,204,113,.4); }',
      '.pa-sys a { color:#ffcf6b; font-weight:700; margin-left:6px; }',
      '.pa-wait-banner { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin:0 0 14px; padding:12px 16px; border-radius:14px; background:rgba(255,59,47,.14); border:1px solid rgba(255,59,47,.45); color:#fff; }',
      '.pa-wait-banner strong { flex:1; min-width:200px; }',
      '@media (max-width:900px) { .pa-item { grid-template-columns:1fr 1fr; } .pa-item .pa-note, .pa-item .pa-sent { grid-column:1 / -1; text-align:left; } .pa-send { justify-content:center; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  var panel = null, btn = null, data = null, view = 'list', currentId = null, thread = [], pollT = null;
  var calls = null, callsFor = null, openTx = {}, inCall = null, lastWaiting = '';
  var openAfterLoad = null;
  // open one client's space (from a tapped notification in FD Studio)
  var clientsAt = null;
  var mode = 'chats', ctab = null, reqPanel = null, insOpen = false, chatQuery = '', loadedAt = 0;
  function openClient(id, tab) { openAfterLoad = id; mode = 'clients'; view = 'client'; currentId = id; if (tab) ctab = tab; showMode('clients', true); }
  function openChat(id) { mode = 'chats'; view = 'inbox'; if (id) currentId = id; showMode('chats', true); }
  // the assistant changed one roadmap piece: keep the open screen in step so a later Save does not undo it
  function itemChanged(res, itemId, status) {
    if (res && Array.isArray(res.clients)) data = res;
    var sel = document.querySelector('.pa-item[data-id="' + String(itemId).replace(/"/g, '') + '"] [data-k="status"]');
    if (sel) { sel.value = status; try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {} }
  }
  window.FDPortalAdmin = { open: openClient, openChat: openChat, show: function (m) { showMode(m); }, mode: function () { return mode; }, itemChanged: itemChanged, reload: function () { return load(); } };

  // show one of the three client areas: chats, clients or project requests
  function showMode(m, fresh) {
    var prev = mode;
    if (prev === 'clients' && view === 'client') clientsAt = currentId;
    if (prev === 'clients' && view === 'list') clientsAt = null;
    mode = m || mode;
    if (mode === 'chats' && view !== 'inbox') view = 'inbox';
    if (mode === 'requests') view = 'requests';
    if (mode === 'clients' && (view === 'inbox' || view === 'requests')) {
      if (clientsAt && data && (data.clients || []).some(function (c) { return c.id === clientsAt; })) { currentId = clientsAt; view = 'client'; } else view = 'list';
    }
    if (btn) document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
    var show = mode === 'requests' ? reqPanel : panel;
    document.querySelectorAll('#dash [id^="tab_"]').forEach(function (t) { t.hidden = t !== show; });
    document.body.classList.toggle('pa-in-chats', mode === 'chats');
    if (window.FDShell) FDShell.mark(mode === 'requests' ? 'leads' : mode, mode);
    if (data && !fresh && Date.now() - loadedAt < 15000) { render(); restartPoll(); }
    else load();
  }

  function build() {
    var tabsHost = document.querySelector('.dash__tabs');
    var anchor = document.getElementById('tab_spots') || document.getElementById('tab_inquiries');
    if (!tabsHost || !anchor || document.getElementById('tab_portal')) return;
    injectStyles();
    panel = document.createElement('div');
    panel.id = 'tab_portal';
    panel.hidden = true;
    anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    reqPanel = document.createElement('div');
    reqPanel.id = 'tab_requests';
    reqPanel.hidden = true;
    panel.parentNode.insertBefore(reqPanel, panel.nextSibling);

    btn = document.createElement('button');
    btn.className = 'dtab'; btn.type = 'button';
    btn.setAttribute('data-tab', 'portal');
    btn.innerHTML = 'Client Projects';
    var after = document.querySelector('.dtab[data-tab="spots"]') || document.querySelector('.dtab[data-tab="inquiries"]');
    if (after && after.nextSibling) tabsHost.insertBefore(btn, after.nextSibling); else tabsHost.appendChild(btn);

    btn.addEventListener('click', function () { showMode(mode); });
    tabsHost.addEventListener('click', function (e) {
      var b = e.target.closest('.dtab');
      if (b && b !== btn) { panel.hidden = true; reqPanel.hidden = true; document.body.classList.remove('pa-in-chats', 'pa-chat-open'); }
    });
    [panel, reqPanel].forEach(function (el) {
      el.addEventListener('click', onClick);
      el.addEventListener('submit', onSubmit);
      el.addEventListener('change', onChange);
    });
    panel.addEventListener('input', onInput);
    panel.addEventListener('keydown', onKey);
    var sp = new URLSearchParams(location.search), qp = sp.get('portal'), qc = sp.get('chat');
    if (qp) {
      history.replaceState(null, '', location.pathname + location.hash);
      api('/api/me').then(function (me) { if (me.admin) setTimeout(function () { if (qc) openChat(qp); else openClient(qp); }, 700); }).catch(function () {});
    }
    if (window.FDApp) FDApp.onOpen = function (url) {
      var u = new URL(url, location.href); var id = u.searchParams.get('portal');
      if (id) { if (u.searchParams.get('chat')) openChat(id); else openClient(id); } else location.href = url;
    };
    // keep the unread badge fresh even when the tab is closed
    setTimeout(refreshBadge, 2500);
    setInterval(refreshBadge, 60000);
  }

  async function refreshBadge() {
    try {
      var me = await api('/api/me'); if (!me.admin) return;
      if (window.FDCall) FDCall.init({ as: 'admin' });
      var d = await api('/api/portal-admin');
      if (!data || view === 'list' || view === 'requests') data = d;
      setBadge(d);
    } catch (_) {}
  }
  function setBadge(d) {
    var chatsN = (d.clients || []).reduce(function (a, c) { return a + (c.unread || 0) + (c.callWaiting ? 1 : 0); }, 0);
    var reqN = (d.requests || []).filter(function (r) { return r.status === 'new'; }).length;
    var n = chatsN + reqN;
    var waiting = (d.clients || []).filter(function (c) { return c.callWaiting; }).map(function (c) { return c.callWaiting.id; }).join(',');
    if (waiting && waiting !== lastWaiting) ping();
    lastWaiting = waiting;
    btn.innerHTML = 'Client Projects' + (n ? '<span class="pa-tabdot">' + n + '</span>' : '');
    if (window.FDShell) { FDShell.badge('chats', chatsN); FDShell.badge('requests', reqN); }
  }

  async function load() {
    var host = mode === 'requests' ? reqPanel : panel;
    if (!data) host.innerHTML = '<section class="card"><p class="muted" style="margin:0">Loading…</p></section>';
    try {
      data = await api('/api/portal-admin'); loadedAt = Date.now();
      setBadge(data);
      if (openAfterLoad) { var oid = openAfterLoad; openAfterLoad = null; if ((data.clients || []).some(function (c) { return c.id === oid; })) { currentId = oid; if (mode === 'clients') view = 'client'; } }
      render();
    } catch (e) {
      host.innerHTML = '<section class="card"><p class="muted" style="margin:0">Could not load: ' + esc(e.message) + '</p></section>';
    }
    restartPoll();
  }
  function restartPoll() { clearInterval(pollT); pollT = setInterval(poll, 12000); }
  function busy(el) { var a = document.activeElement; return !!(el && a && a.tagName !== 'BODY' && el.contains(a)); }
  async function pollThread() {
    var t = await api('/api/portal-admin/clients/' + currentId + '/messages');
    if (t.messages.length !== thread.length) {
      var newContractNote = t.messages.slice(thread.length).some(function (m) { return m.kind === 'contract'; });
      thread = t.messages; drawThread(); drawInsight(t.insight);
      if (newContractNote && contractPanel) contractPanel.reload();
      if (document.getElementById('paThread')) api('/api/portal-admin/clients/' + currentId + '/messages/seen', { method: 'POST' }).catch(function () {});
    }
  }
  async function poll() {
    if ((panel.hidden && reqPanel.hidden) || document.hidden) return;
    try {
      if (mode === 'chats') {
        data = await api('/api/portal-admin'); loadedAt = Date.now(); setBadge(data);
        if (currentId && document.getElementById('paThread')) { await pollThread(); var cc = client(); if (cc) cc.unread = 0; }
        drawChatList(); drawChatHead();
        return;
      }
      if (view === 'client' && currentId) {
        if (!inCall) loadCalls();
        if (document.getElementById('paThread')) await pollThread();
      } else {
        data = await api('/api/portal-admin'); loadedAt = Date.now(); setBadge(data);
        if (view === 'list' && !panel.querySelector('form[data-form="new"]:not([hidden])') && !busy(panel)) render();
        if (view === 'requests' && !reqPanel.querySelector('form[data-form="accept"]') && !busy(reqPanel)) render();
      }
    } catch (_) {}
  }

  function flash(id, text) {
    var el = document.getElementById(id);
    if (!el) { var tt = document.getElementById('toast'); if (!tt) return; tt.textContent = text; tt.classList.remove('is-err'); tt.hidden = false; clearTimeout(tt._pa); tt._pa = setTimeout(function () { tt.hidden = true; }, 4000); return; }
    el.textContent = text;
    clearTimeout(el._t);
    el._t = setTimeout(function () { if (el.textContent === text) el.textContent = ''; }, 6000);
  }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); }
  function av(c) { return '<span class="pa-av' + (c.golden ? ' pa-av--gold' : '') + '">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" />' : esc(initials(c.name))) + '</span>'; }
  function stars(c) { var n = c.golden ? 5 : (c.rating || 0); return n ? '<span class="pa-gold">' + new Array(n + 1).join(STAR) + '</span>' : ''; }
  // several projects per client: the one picked in the switcher is "the project" everywhere on this screen
  var projSel = {}, newProjFor = null;
  function client() {
    var c = (data.clients || []).filter(function (x) { return x.id === currentId; })[0];
    var ps = c && c.projects || [];
    if (c && ps.length > 1) {
      var sel = ps.filter(function (x) { return x.id === projSel[c.id]; })[0] || ps.filter(function (x) { return c.project && x.id === c.project.id; })[0] || ps[ps.length - 1];
      c.project = sel; c.report = sel.report; c.continueAnswer = sel.continueAnswer;
    }
    return c;
  }
  function pickNewest(cid) {
    var c = (data.clients || []).filter(function (x) { return x.id === cid; })[0]; var ps = c && c.projects || [];
    if (ps.length) projSel[cid] = ps.slice().sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; }).pop().id;
  }
  function projSwitch(c) {
    var ps = c.projects || [], p = c.project; if (!p) return '';
    var chips = ps.length > 1 ? ps.map(function (x) {
      var on = x.id === p.id && newProjFor !== c.id, ready = (x.items || []).filter(function (i) { return i.status === 'delivered'; }).length;
      return '<button type="button" class="pa-proj' + (on ? ' is-on' : '') + '" data-act="proj" data-id="' + esc(x.id) + '"><strong>' + esc(x.title || 'Project') + '</strong><small>' + (x.confirmedAt ? 'Finished' : x.stats.percent + '% done') + (ready ? ' · ' + ready + ' waiting for ' + esc(first(c)) : '') + '</small></button>';
    }).join('') : '';
    return '<div class="pa-projs">' + chips + '<button type="button" class="pa-proj pa-proj--add' + (newProjFor === c.id ? ' is-on' : '') + '" data-act="proj-new">' + IC_PLUS + 'New project</button></div>';
  }

  var IC_BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var IC_SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l14-7-5 15-3-6z"/><path d="M11 14l8-9"/></svg>';
  var IC_CLIP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>';
  var IC_SEARCH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  var IC_MORE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  var IC_PLUS = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var IC_CHECK2 = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 13l4 4L14 8"/><path d="M10 15l2 2 9-9"/></svg>';
  function first(c) { return String((c && c.name) || '').split(/\s+/)[0]; }
  function clock(iso) { try { return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; } }
  function dayKey(iso) { var d = new Date(iso); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function dayLabel(iso) {
    var d = new Date(iso), now = new Date(), y = new Date(now.getTime() - 864e5);
    if (dayKey(iso) === dayKey(now.toISOString())) return 'Today';
    if (dayKey(iso) === dayKey(y.toISOString())) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  function listTime(iso) {
    if (!iso) return '';
    var d = new Date(iso), now = new Date();
    if (dayKey(iso) === dayKey(now.toISOString())) return clock(iso);
    if (now - d < 6 * 864e5) return d.toLocaleDateString(undefined, { weekday: 'short' });
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function render() {
    if (mode === 'requests') return renderRequests();
    if (mode === 'chats') return renderChats();
    if (view === 'client' && client()) return renderClient();
    view = 'list';
    renderList();
  }

  function waitBanners() {
    return (data.clients || []).filter(function (c) { return c.callWaiting; }).map(function (c) { return '<div class="pa-wait-banner"><span class="pa-live__dot"></span><strong>' + esc(c.name) + ' is waiting for you on a live call · asked ' + esc(when(c.callWaiting.at)) + '</strong><button class="btn btn--primary btn--sm" type="button" data-act="join-waiting" data-id="' + esc(c.id) + '">Join live call</button></div>'; }).join('');
  }

  // ---------- clients: one clean list ----------
  function renderList() {
    var list = (data.clients || []).slice();
    var claimsFree = (data.claims || []).filter(function (c) { return !c.hasSpace; });
    var q = chatQuery.trim().toLowerCase();
    var shown = q ? list.filter(function (c) { return (c.name + ' ' + c.email).toLowerCase().indexOf(q) >= 0; }) : list;
    var h = waitBanners() + '<section class="card pa-card"><div class="pa-top"><h2>Clients <span class="pa-count">' + list.length + '</span></h2>' +
      '<button class="btn btn--primary btn--sm" type="button" data-act="toggle-new">' + IC_PLUS + 'New client</button></div>' +
      (!data.mailReady ? '<p class="pa-note">Gmail is not set up yet, so login links and updates cannot be emailed. Set it up in Leads, Spots.</p>' : '') +
      (data.uploads === 'none' ? '<p class="pa-note">Voice notes and photos need Cloudinary to be connected on Vercel.</p>' : '') +
      newForm(claimsFree) +
      (list.length > 6 ? '<label class="pa-search">' + IC_SEARCH + '<input type="search" data-search="clients" placeholder="Search clients" value="' + esc(chatQuery) + '" /></label>' : '') +
      '<div class="pa-rows">' + (shown.length ? shown.map(function (c) {
        var p = c.project, pct = p ? p.stats.percent : 0, ins = c.insight || {};
        var line = c.callWaiting ? '<em class="is-red"><span class="pa-live__dot"></span>Wants to go live now</em>'
          : ins.needsReply ? '<em class="is-gold">Waiting for your reply · ' + esc(ins.waitingFor) + '</em>'
          : c.selfSignup && !p ? '<em class="is-green">New sign up · no project yet</em>'
          : c.continueAnswer && c.continueAnswer.answer === 'yes' ? '<em class="is-green">Wants to keep working with you</em>'
          : '<em>' + (p ? esc(p.title) + (p.confirmedAt ? ' · complete' : ' · day ' + p.stats.day + ' of ' + p.stats.days) : 'No project yet') + '</em>';
        return '<button class="pa-crow2" type="button" data-act="open" data-id="' + esc(c.id) + '">' + av(c) +
          '<span class="pa-crow2__t"><strong>' + esc(c.name) + (c.golden ? ' <span class="pa-gold">' + STAR + '</span>' : '') + '</strong>' + line + '</span>' +
          (p ? '<span class="pa-crow2__p"><span class="pa-bar' + (c.golden ? ' pa-bar--gold' : '') + '"><i style="width:' + pct + '%"></i></span><small>' + pct + '%</small></span>' : '<span class="pa-crow2__p"></span>') +
          (c.unread ? '<span class="pa-unread">' + c.unread + '</span>' : '<span class="pa-chev">' + IC_BACK.replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7') + '</span>') + '</button>';
      }).join('') : '<div class="pa-empty">' + (q ? 'No client matches that search.' : 'No clients yet. Press New client to make a private space for someone.') + '</div>') + '</div></section>';
    h += avatarSection();
    panel.innerHTML = h;
  }

  // ---------- project requests (Leads) ----------
  function renderRequests() {
    reqPanel.innerHTML = requestsSection();
  }

  // ---------- chats: one inbox for every client ----------
  function chatClients() {
    var q = chatQuery.trim().toLowerCase();
    return (data.clients || []).filter(function (c) { return !q || (c.name + ' ' + c.email).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) {
      var wa = (a.callWaiting ? 2 : 0) + (a.unread ? 1 : 0), wb = (b.callWaiting ? 2 : 0) + (b.unread ? 1 : 0);
      if (wa !== wb) return wb - wa;
      return String(b.lastMessageAt || b.createdAt || '').localeCompare(String(a.lastMessageAt || a.createdAt || ''));
    });
  }
  function previewOf(c) {
    var m = c.lastMessage;
    if (!m) return '<span class="pa-pv is-muted">No messages yet</span>';
    var t = m.text || (m.kind === 'voice' ? 'Voice note' : m.kind === 'file' ? 'File' : '');
    return '<span class="pa-pv' + (c.unread ? ' is-new' : '') + '">' + (m.from === 'admin' ? '<b>' + (m.byName ? esc(String(m.byName).split(' ')[0]) : 'You') + ':</b> ' : '') + esc(t) + '</span>';
  }
  function drawChatList() {
    var box = document.getElementById('paChatList'); if (!box) return;
    var list = chatClients();
    box.innerHTML = list.length ? list.map(function (c) {
      var ins = c.insight || {};
      return '<button class="pa-ci' + (c.id === currentId ? ' is-on' : '') + '" type="button" data-act="chat-open" data-id="' + esc(c.id) + '">' + av(c) +
        '<span class="pa-ci__t"><span class="pa-ci__r"><strong>' + esc(c.name) + '</strong><small>' + esc(listTime(c.lastMessageAt)) + '</small></span>' +
        '<span class="pa-ci__r">' + (c.callWaiting ? '<span class="pa-pv is-red"><span class="pa-live__dot"></span>Waiting on a live call</span>' : previewOf(c)) +
        (c.unread ? '<span class="pa-unread">' + c.unread + '</span>' : (ins.needsReply ? '<span class="pa-dot" title="Waiting for your reply"></span>' : '')) + '</span></span></button>';
    }).join('') : '<div class="pa-empty">' + (chatQuery ? 'No client matches that search.' : 'No clients yet.') + '</div>';
  }
  function renderChats() {
    var c = currentId ? client() : null;
    if (!c) currentId = null;
    var isMob = window.matchMedia('(max-width: 760px)').matches;
    var open = !!c && isMob && mobileChat, showConv = !!c && (!isMob || mobileChat);
    panel.innerHTML = '<div class="pa-inbox' + (showConv ? ' has-chat' : '') + (open ? ' is-open' : '') + '">' +
      '<aside class="pa-inbox__list"><div class="pa-inbox__h"><h2>Chats</h2></div>' +
      '<label class="pa-search">' + IC_SEARCH + '<input type="search" data-search="chats" placeholder="Search" value="' + esc(chatQuery) + '" /></label>' +
      '<div class="pa-inbox__rows" id="paChatList"></div></aside>' +
      '<section class="pa-inbox__conv">' + (showConv ? chatPane(c, true) : '<div class="pa-inbox__empty"><div>' + IC_SEND.replace('width="20" height="20"', 'width="34" height="34"') + '</div><strong>Pick a chat</strong><span>Messages from your clients show here.</span></div>') + '</section></div>';
    document.body.classList.toggle('pa-chat-open', open);
    drawChatList();
    if (showConv) { loadThread(); if (!calls || callsFor !== c.id) loadCalls(); }
  }
  var mobileChat = false;
  function drawChatHead() {
    var c = client(), el = document.getElementById('paMsgLive');
    if (c && el && !el.contains(document.activeElement)) el.innerHTML = msgLiveHtml(c);
  }
  // the conversation itself: used in Chats and in a client's Chat tab
  function chatPane(c, withHead) {
    var p = c.project;
    return '<div class="pa-pane">' +
      (withHead ? '<header class="pa-pane__h"><button class="pa-iconbtn pa-pane__back" type="button" data-act="chat-back" aria-label="Back to chats">' + IC_BACK + '</button>' + av(c) +
        '<div class="pa-pane__who"><strong>' + esc(c.name) + '</strong><small>' + (c.golden ? 'Golden Client · ' : '') + 'last seen ' + esc(when(c.lastSeenAt)) + '</small></div>' +
        '<span id="paMsgLive" class="pa-pane__live">' + msgLiveHtml(c) + '</span>' + (window.FDCall ? FDCall.buttons({ type: 'client', clientId: c.id }) : '') +
        '<button class="pa-iconbtn" type="button" data-act="open" data-id="' + esc(c.id) + '" title="Open project" aria-label="Open project">' + IC_MORE + '</button></header>' : '') +
      '<div id="paInsight"></div>' +
      '<div class="pa-thread" id="paThread"><p class="muted" style="margin:auto">Loading…</p></div>' +
      '<form data-form="reply" class="pa-compose">' +
        '<div class="pa-files" id="paFiles"></div>' +
        '<div class="pa-compose__row">' +
          '<button class="pa-iconbtn" type="button" data-act="attach" title="Attach files" aria-label="Attach files">' + IC_CLIP + '</button><input type="file" id="paFileIn" multiple hidden accept="' + (window.FDFiles ? FDFiles.ACCEPT : '') + '" />' +
          '<textarea class="pa-compose__in" name="text" rows="1" placeholder="Message ' + esc(first(c)) + '"></textarea>' +
          '<button class="pa-sendbtn" type="submit" aria-label="Send">' + IC_SEND + '</button>' +
        '</div>' +
        '<div class="pa-compose__opts">' + (p ? '<label class="pa-about">About <select class="pa-sel" name="about">' + aboutOptions(p) + '</select></label>' : '') +
          '<label class="pa-tick"><input type="checkbox" name="notify" checked /> Email them too</label><span class="pa-msg" id="paReplyMsg"></span></div>' +
      '</form></div>';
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
    var h = '<section class="card pa-card"><div class="pa-head"><div><h2 style="margin:0">Project requests' + (fresh.length ? ' <span class="pa-tag pa-tag--new">' + fresh.length + ' new</span>' : '') + '</h2>' +
      '<p class="pa-help" style="margin:6px 0 0">What people asked for. Accept a request to turn it into a project.</p></div></div>' +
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
    return '<details class="card pa-card pa-avdet"><summary><span>Avatars clients can pick <span class="pa-count">' + avs.length + '</span></span><span class="pa-avdet__chev">' + IC_BACK.replace('M15 5l-7 7 7 7', 'M6 9l6 6 6-6') + '</span></summary>' +
      '<div class="pa-head" style="margin-top:12px"><p class="pa-help" style="margin:0">Clients can upload their own photo, or pick one of these. Square images work best.</p>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="add-avatars">Upload avatars</button></div>' +
      '<input type="file" id="paAvInput" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple hidden />' +
      '<div class="pa-avs">' + avs.map(function (a) {
        return '<div class="pa-avc"><img src="' + esc(a.url) + '" alt="" loading="lazy" />' +
          '<button class="pa-x" type="button" data-act="del-avatar" data-id="' + esc(a.id) + '" aria-label="Remove avatar">&times;</button>' +
          (used[a.url] ? '<small>In use ' + used[a.url] + '</small>' : '') + '</div>';
      }).join('') + '<button class="pa-avadd" type="button" data-act="add-avatars" aria-label="Upload avatars">+</button></div>' +
      '<span class="pa-msg" id="paAvMsg"></span></details>';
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
  function startForm(c, another) {
    var today = new Date().toISOString().slice(0, 10), first = esc(c.name.split(/\s+/)[0]);
    return '<form class="pa-sec" data-form="start" style="padding:16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03)"><h3>' + (another ? 'Start another project' : 'Start a project') + '</h3>' +
      (another ? '<p class="muted" style="font-size:12.5px;margin:0 0 10px">It runs next to ' + first + '\'s current roadmap. Nothing in the current one changes. <button class="pa-link-btn" type="button" data-act="proj-cancel">Cancel</button></p>' : '') +
      (another ? '' : '<p class="muted" style="font-size:12.5px;margin:0 0 10px">' + (c.selfSignup ? first + ' created this account on the login page' + (c.createdAt ? ' on ' + esc(when(c.createdAt)) : '') + '. ' : '') + (c.lead ? 'This space opened when they sent the project request form. Chat with them here; when you accept the request under Leads, their roadmap appears.' : 'There is no project yet. If they sent a project request, you can also accept it under Project requests.') + '</p>') +
      '<div class="pa-grid2"><label>Start date<input class="pa-in" name="startDate" type="date" value="' + today + '" /></label></div>' +
      '<div class="pa-row" style="margin-top:12px"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="golden"' + (c.golden ? ' checked' : '') + ' /> Golden Client (5 stars)</label></div>' +
      '<div class="pa-row" style="margin-top:12px;gap:16px">' +
      '<label class="pa-row" style="font-size:13px;color:#fff"><input type="radio" name="template" value="golden" checked /> Golden sprint: ' + data.golden.videos + ' videos and ' + data.golden.designs + ' designs in ' + data.golden.days + ' days</label>' +
      '<label class="pa-row" style="font-size:13px;color:#fff"><input type="radio" name="template" value="custom" /> Custom deliverables</label></div>' +
      '<div data-custom hidden style="margin-top:12px"><div class="pa-grid2"><label>Project title<input class="pa-in" name="title" placeholder="Project" /></label><label>Weeks<input class="pa-in" name="weeks" type="number" min="1" max="52" value="4" /></label><label>Days<input class="pa-in" name="days" type="number" min="1" max="365" value="28" /></label></div>' +
      '<p class="muted" style="font-size:12.5px;margin:10px 0 6px">Deliverables</p><div data-rows>' + customRow() + customRow() + '</div>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-act="add-row">Add deliverable</button></div>' +
      '<div class="pa-row" style="margin-top:14px"><button class="btn btn--primary btn--sm" type="submit">Start project</button><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" name="emailLink" checked /> Email ' + first + ' that it is ready</label><span class="pa-msg" id="paStartMsg"></span></div></form>';
  }
  function customRow(pre) {
    pre = pre || { type: 'video', title: '', week: 1 };
    return '<div class="pa-crow"><select class="pa-sel" data-k="type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (pre.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in" data-k="title" placeholder="Title, for example Promo video" value="' + esc(pre.title) + '" /><input class="pa-in" data-k="week" type="number" min="1" value="' + (pre.week || 1) + '" title="Week" />' +
      '<button class="pa-x" type="button" data-act="del-row" aria-label="Remove">&times;</button></div>';
  }

  // ---------- one client: header, then small tabs so only one thing shows at a time ----------
  var CTABS = [['chat', 'Chat'], ['roadmap', 'Roadmap'], ['calls', 'Calls'], ['contract', 'Contract'], ['report', 'Report'], ['details', 'Details']];
  var BOX = 'class="pa-box"';
  function renderClient() {
    var c = client(), p = c.project;
    if (callsFor !== currentId) { calls = null; openTx = {}; }
    if (!ctab || ctab._for !== currentId) { ctab = { id: c.unread || c.callWaiting ? 'chat' : (p ? 'roadmap' : 'chat'), _for: currentId }; }
    var t = ctab.id;
    var h = '<div class="pa-client-v">' + waitBanners() +
      '<div class="pa-ch"><button class="pa-iconbtn" type="button" data-act="back" aria-label="All clients" title="All clients">' + IC_BACK + '</button>' + av(c) +
      '<div class="pa-ch__t"><strong>' + esc(c.name) + '</strong><small>' + (c.golden ? '<span class="pa-gold">Golden Client ' + new Array(6).join(STAR) + '</span> · ' : (stars(c) ? stars(c) + ' · ' : '')) + esc(c.email) + '</small></div>' +
      '<span id="paMsgLive" class="pa-ch__live">' + msgLiveHtml(c) + '</span></div>' +
      '<nav class="pa-ctabs" role="tablist">' + CTABS.map(function (x) {
        var dot = x[0] === 'chat' && c.unread ? '<span class="pa-tabdot">' + c.unread + '</span>' : '';
        return '<button type="button" class="pa-ctab' + (x[0] === t ? ' is-on' : '') + '" data-act="ctab" data-tab="' + x[0] + '">' + x[1] + dot + '</button>';
      }).join('') + '</nav><div class="pa-cbody">';

    if (t === 'chat') h += '<div class="pa-pane-wrap">' + chatPane(c, false) + '</div>';

    if (t === 'calls') h += '<div ' + BOX + ' id="paLive">' + liveHtml(c) + '</div>';

    if (t === 'details') {
      h += '<div ' + BOX + '><h3>Login</h3>' +
        '<p class="pa-help">After the first login they stay logged in on that device.</p>' +
        '<div class="pa-row"><button class="btn btn--primary btn--sm" type="button" data-act="email-link">Email login link</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-act="copy-link">Copy login link</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-act="code">' + (c.hasCode ? 'New access code' : 'Create access code') + '</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-act="logout-all">Log out everywhere</button></div>' +
        '<p class="pa-help" style="margin:10px 0 0">Password: ' + (c.hasPassword ? '<strong style="color:#7be3a6">set</strong>' + (c.passwordSetAt ? ' on ' + esc(when(c.passwordSetAt)) : '') + '. ' +
          '<button class="pa-link-btn" type="button" data-act="remove-password">Remove password</button>'
          : '<strong style="color:#ffd36b">not set yet</strong>. They are asked to add one when they log in.') + '</p>' +
        '<div id="paAccessOut" style="margin-top:10px"></div><span class="pa-msg" id="paAccessMsg"></span></div>';
      h += '<form ' + BOX + ' data-form="details"><h3>Details</h3><div class="pa-grid2">' +
        '<label>Name<input class="pa-in" name="name" value="' + esc(c.name) + '" /></label><label>Email<input class="pa-in" name="email" type="email" value="' + esc(c.email) + '" /></label>' +
        '<label>WhatsApp<input class="pa-in" name="whatsapp" value="' + esc(c.whatsapp) + '" /></label>' +
        (p ? '<label>Project title<input class="pa-in" name="title" value="' + esc(p.title) + '" /></label><label>Start date<input class="pa-in" name="startDate" type="date" value="' + esc(p.startDate) + '" /></label>' +
          '<label>Days<input class="pa-in" name="days" type="number" min="1" max="365" value="' + p.days + '" /></label><label>Weeks<input class="pa-in" name="weeks" type="number" min="1" max="52" value="' + p.weeks + '" /></label>' : '') +
        '<label>Rating' + '<select class="pa-sel" name="rating"' + (c.golden ? ' disabled' : '') + '>' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + ((c.golden ? 5 : c.rating) === n ? ' selected' : '') + '>' + (n ? n + ' stars' : 'No stars') + '</option>'; }).join('') + '</select></label></div>' +
        '<label class="pa-tick" style="margin-top:12px"><input type="checkbox" name="golden"' + (c.golden ? ' checked' : '') + ' /> Golden Client (always 5 stars)</label>' +
        '<div class="pa-row" style="margin-top:14px"><button class="btn btn--primary btn--sm" type="submit">Save details</button><span class="pa-msg" id="paDetMsg"></span></div></form>';
      h += '<div ' + BOX + ' style="border-color:rgba(255,142,132,.22)"><h3>Delete</h3><p class="pa-help">Removes the roadmap, messages and reviews. This cannot be undone.</p><button class="btn btn--danger btn--sm" type="button" data-act="delete">Delete client space</button></div>';
    }

    if (t === 'contract') h += '<div ' + BOX + ' id="paContract" style="border-color:rgba(242,201,76,.28)"></div>';

    if (t === 'report') {
      if (p && (c.projects || []).length > 1) h += projSwitch(c).replace(/<button type="button" class="pa-proj pa-proj--add[\s\S]*?<\/button>/, '');
      h += '<div id="paGrowth"></div>';
      if (p && c.report) {
        var r = c.report, onTime = (r.weeks || []).filter(function (w) { return w.total && w.onTime === w.total; }).length, dueWeeks = (r.weeks || []).filter(function (w) { return w.total && w.delivered === w.total; }).length;
        var ca = c.continueAnswer;
        h += '<div ' + BOX + '><h3>Project report</h3>' +
          '<p class="pa-help">' + (p.confirmedAt ? 'Complete. ' + esc(first(c)) + ' confirmed on ' + esc(when(p.confirmedAt)) + '. ' : (p.allApproved ? 'Everything is approved. Waiting for the client to confirm they have everything. ' : 'Builds itself from the roadmap. The client sees the same report.')) +
          (p.confirmedAt ? (ca ? (ca.answer === 'yes' ? '<strong style="color:#7be3a6">They want to keep working with you.</strong>' : 'They picked maybe later.') : 'They have not answered the keep working popup yet.') : '') + '</p>' +
          '<div class="pa-kpis">' +
          '<div class="pa-kpi"><small>Approved</small><strong>' + r.approved + ' / ' + r.total + '</strong></div>' +
          '<div class="pa-kpi"><small>Approved first time</small><strong>' + r.firstTime + '</strong></div>' +
          '<div class="pa-kpi"><small>Revision rounds</small><strong>' + r.revisions + '</strong></div>' +
          '<div class="pa-kpi"><small>Average time to approve</small><strong style="font-size:15px">' + hoursText(r.avgApprovalHours) + '</strong></div>' +
          '<div class="pa-kpi"><small>Weeks on time (only you see this)</small><strong>' + onTime + ' / ' + dueWeeks + '</strong></div>' +
          '<div class="pa-kpi"><small>Files in their library</small><strong>' + (r.library || []).length + '</strong></div></div>' +
          chatReport(r.chat) +
          ((c.pastProjects || []).length ? '<p class="pa-help" style="margin:12px 0 0">Earlier projects: ' + c.pastProjects.map(function (x) { return esc(x.title) + ' (' + x.stats.approved + '/' + x.stats.total + ' approved)'; }).join(', ') + '</p>' : '') + '</div>';
      } else h += '<div ' + BOX + '><h3>Project report</h3><p class="pa-help" style="margin:0">The report starts once there is a project.</p></div>';
      h += '<div ' + BOX + '><h3>Reviews</h3>' +
        ((c.reviews || []).length ? c.reviews.slice().reverse().map(function (rv) {
          return '<div class="pa-rv"><span class="pa-gold">' + new Array(rv.stars + 1).join(STAR) + '</span> <small class="muted">' + (rv.week ? 'Week ' + rv.week : 'Whole project') + ' · ' + esc(when(rv.at)) + '</small>' +
            '<button class="pa-x" type="button" data-act="del-review" data-id="' + esc(rv.id) + '" style="float:right" aria-label="Delete review">&times;</button>' + (rv.text ? '<p>' + esc(rv.text) + '</p>' : '') + '</div>';
        }).join('') : '<p class="pa-help" style="margin:0">No reviews yet.</p>') + '</div>';
    }

    if (t === 'roadmap') {
      if (p) h += projSwitch(c);
      if (!p || newProjFor === c.id) h += startForm(c, !!p);
      else {
        h += '<form ' + BOX + ' data-form="items"><div class="pa-rm-h"><div><h3>Roadmap</h3><p class="pa-help" style="margin:0">' + p.stats.percent + '% done · ' + p.stats.approved + ' of ' + p.stats.total + ' approved</p></div>' +
          '<span class="pa-rm-tip">Paste the Drive link, then press <b>Send</b>. The client is emailed.</span></div>';
        for (var w = 1; w <= p.weeks; w++) {
          var its = p.items.filter(function (i) { return i.week === w; });
          var done = its.filter(function (i) { return i.status === 'approved'; }).length;
          var wn = (p.weekNotes || {})[w] || '';
          h += '<div class="pa-week" data-week="' + w + '"><div class="pa-week__h"><strong>Week ' + w + '</strong><small>' + done + ' of ' + its.length + ' approved</small>' +
            '<button class="pa-link-btn" type="button" data-act="add-item" data-week="' + w + '">' + IC_PLUS + 'Add item</button></div>' +
            '<input class="pa-in pa-wnote" data-weeknote="' + w + '" placeholder="Add a note for this week" value="' + esc(wn) + '" />' +
            '<div data-items>' + its.map(itemRow).join('') + '</div></div>';
        }
        h += '<div class="pa-savebar"><button class="btn btn--primary btn--sm" type="submit">Save roadmap</button>' +
          '<label class="pa-tick"><input type="checkbox" name="notify" checked /> Email them about items set to Delivered</label><span class="pa-msg" id="paItemsMsg"></span></div></form>';
      }
    }
    h += '</div></div>';
    panel.innerHTML = h;
    contractPanel = null;
    var cEl = document.getElementById('paContract');
    if (cEl && window.FDContractAdmin) contractPanel = window.FDContractAdmin.mount(cEl, { clientId: currentId, client: c, api: api, onSent: function () { loadThread(); } });
    // growth tracker: keep the same panel while staying on this client, so typed numbers are not lost
    var gEl = document.getElementById('paGrowth');
    if (gEl && window.FDGrowth) {
      if (!growthBox || growthBox.id !== currentId) { var box = document.createElement('div'); growthBox = { id: currentId, el: box, ctl: window.FDGrowth.mountAdmin(box, { clientId: currentId, clientName: first(c), api: api }) }; }
      gEl.appendChild(growthBox.el);
    }
    if (t === 'chat') loadThread();
    loadCalls();
  }
  var contractPanel = null, growthBox = null;
  // ---------- live calls ----------
  var IC_CAM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>';
  function clockText(sec) { sec = Math.round(sec || 0); var m = Math.floor(sec / 60), x = sec % 60; return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m ? m + ' min' + (x && m < 10 ? ' ' + x + 's' : '') : x + 's'; }
  function msgLiveHtml(c) {
    if (c.callWaiting) return '<span class="pa-row" style="gap:10px"><span style="font-size:13px;color:#ff9b92"><span class="pa-live__dot"></span>' + esc(c.name.split(/\s+/)[0]) + ' is waiting on a live call</span><button class="btn btn--primary btn--sm pa-live__go" type="button" data-act="go-live">' + IC_CAM + 'Join live call</button></span>';
    return '<button class="btn btn--primary btn--sm pa-live__go" type="button" data-act="go-live">' + IC_CAM + 'Go live</button>';
  }
  function liveHtml(c) {
    var first = esc(c.name.split(/\s+/)[0]);
    var ok = window.FDLive && FDLive.supported();
    var cfg = data.callConfig || {};
    var h = '<div class="pa-live__top"><div><h3 style="margin:0">Live call</h3><p class="muted" style="font-size:12.5px;margin:4px 0 0;max-width:640px">Video straight between your browser and ' + first + '\'s. You can share your screen and record. Captions from both sides go to the AI, which writes a summary of what ' + first + ' needs when the call ends.</p></div>' +
      (ok ? '<div class="pa-row"><label class="pa-row" style="font-size:13px;color:#fff"><input type="checkbox" id="paLiveNotify" checked /> Email them a join link</label><button class="btn btn--primary btn--sm pa-live__go" type="button" data-act="go-live">' + IC_CAM + 'Go live</button></div>' : '<p class="pa-msg">This browser cannot make video calls. Use Chrome or Edge on a computer.</p>') + '</div>';
    if (c.callWaiting && ok) h += '<div class="pa-live__wait"><span class="pa-live__dot"></span><strong>' + first + ' asked to go live ' + esc(when(c.callWaiting.at)) + ' and is waiting.</strong><button class="btn btn--primary btn--sm" type="button" data-act="go-live">Join live call</button></div>';
    if (ok && !FDLive.captions) h += '<p class="pa-msg" style="margin-top:10px">Captions (for the AI summary) need Chrome or Edge. Calls still work in this browser.</p>';
    h += '<div class="pa-calls" id="paCalls">' + callsHtml() + '</div>';
    var relayOn = !!(cfg.turnUrl && cfg.turnUser);
    h += '<details class="pa-callcfg"' + (relayOn ? '' : ' open') + '><summary>Live call settings <span class="pa-relay ' + (relayOn ? 'is-on' : '') + '">' + (relayOn ? 'Relay on' : 'Relay off') + '</span></summary><form data-form="callcfg">' +
      '<p class="muted" style="font-size:12.5px;margin:8px 0 0;line-height:1.5">' + (relayOn ? 'Calls try a direct connection first and use your relay when a network blocks it.' : 'Most mobile data in Nigeria and many office WiFi networks block direct calls, so calls need a relay. Get a free one at expressturn.com (free plan: 1000 GB a month), then paste the server, username and password from their dashboard here, press Test relay and save.') + '</p><div class="pa-grid2">' +
      '<label>TURN server (relay)<input class="pa-in" name="turnUrl" value="' + esc(cfg.turnUrl) + '" placeholder="relay1.expressturn.com:3478" autocomplete="off" /></label>' +
      '<label>STUN server (optional)<input class="pa-in" name="stunUrl" value="' + esc(cfg.stunUrl) + '" placeholder="Leave empty for the free default" /></label>' +
      '<label>TURN username<input class="pa-in" name="turnUser" value="' + esc(cfg.turnUser) + '" autocomplete="off" /></label>' +
      '<label>TURN password<input class="pa-in" name="turnPass" type="password" value="' + esc(cfg.turnPass) + '" autocomplete="new-password" /></label></div>' +
      '<div class="pa-row" style="margin-top:10px"><button class="btn btn--ghost btn--sm" type="button" data-act="test-relay">Test relay</button><button class="btn btn--primary btn--sm" type="submit">Save call settings</button><span class="pa-msg" id="paCfgMsg"></span></div></form></details>';
    return h;
  }
  var CALL_ST = { missed: 'Not answered', declined: 'Declined', cancelled: 'Cancelled by client', waiting: 'Waiting for you', ringing: 'Ringing', live: 'Live now' };
  function callsHtml() {
    if (!calls) return '<p class="muted" style="margin:0;font-size:13px">Loading calls…</p>';
    var list = (calls.history || []).filter(function (k) { return k.status !== 'waiting' && k.status !== 'ringing'; });
    if (!list.length) return '<p class="muted" style="margin:0;font-size:13px">No calls yet.</p>';
    return list.map(function (k) {
      var s = k.summary, first = esc((client() || { name: '' }).name.split(/\s+/)[0]);
      var h = '<div class="pa-call"><div class="pa-call__h"><strong>' + esc(new Date(k.startedAt || k.createdAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</strong>' +
        '<small>' + (k.startedAt ? clockText(k.durationSec) : esc(CALL_ST[k.status] || k.status)) + ' · ' + (k.startedBy === 'client' ? first + ' asked to go live' : 'You started it') + (k.status === 'live' ? ' · live now' : '') + '</small></div>';
      if (s) {
        h += '<p class="pa-call__sum"><b style="color:#ffcf6b">AI summary:</b> ' + esc(s.summary) + '</p>';
        if (s.needs && s.needs.length) h += '<p class="pa-call__k">What ' + first + ' needs</p><ul>' + s.needs.map(function (n) { return '<li>' + esc(n.text) + (n.urgent ? ' <span class="pa-chip pa-chip--urgent" style="padding:1px 7px;font-size:10.5px">urgent</span>' : '') + '</li>'; }).join('') + '</ul>';
        if (s.questions && s.questions.length) h += '<p class="pa-call__k">Questions to answer</p><ul>' + s.questions.map(function (n) { return '<li>' + esc(n.text) + '</li>'; }).join('') + '</ul>';
        if (s.concerns && s.concerns.length) h += '<p class="pa-call__k">Concerns</p><ul>' + s.concerns.map(function (n) { return '<li>' + esc(n.text) + '</li>'; }).join('') + '</ul>';
        if (s.keywords && s.keywords.length) h += '<p class="muted" style="font-size:12.5px;margin:10px 0 0">Words they kept using: ' + s.keywords.map(esc).join(', ') + '</p>';
      } else if (k.startedAt && k.status === 'ended') h += '<p class="muted" style="font-size:12.5px;margin:8px 0 0">No captions were captured, so there is no AI summary.</p>';
      if (k.recordings && k.recordings.length) h += '<div class="pa-call__recs">' + k.recordings.map(function (r) { return '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + IC_CAM + 'Recording' + (k.recordings.length > 1 ? ' part ' + r.part : '') + (r.sec ? ' · ' + clockText(r.sec) : '') + '</a>'; }).join('') + '</div>';
      if (k.lines) h += '<div class="pa-row" style="margin-top:10px"><button class="btn btn--ghost btn--sm" type="button" data-act="call-tx" data-id="' + esc(k.id) + '">' + (openTx[k.id] ? 'Hide transcript' : 'Show transcript (' + k.lines + ' lines)') + '</button></div>';
      if (openTx[k.id] && openTx[k.id].length) h += '<div class="pa-call__tx">' + openTx[k.id].map(function (l) { return '<p class="' + (l.who === 'admin' ? 'is-me' : '') + '"><b>' + (l.who === 'admin' ? 'You' : first) + '</b>' + esc(l.text) + '</p>'; }).join('') + '</div>';
      return h + '</div>';
    }).join('');
  }
  async function loadCalls() {
    var id = currentId; if (!id) return;
    try {
      var r = await api('/api/portal-admin/clients/' + id + '/calls');
      if (id !== currentId || view === 'list' || view === 'requests') return;
      calls = r; callsFor = id;
      var c = client(); if (c) c.callWaiting = r.active && r.active.status === 'waiting' ? { id: r.active.id, at: r.active.createdAt } : null;
      var ml = document.getElementById('paMsgLive'); if (ml && c) ml.innerHTML = msgLiveHtml(c);
      var box = document.getElementById('paLive');
      if (box && c && !box.contains(document.activeElement && document.activeElement.tagName !== 'BODY' ? document.activeElement : null) && !box.querySelector('details[open]')) box.innerHTML = liveHtml(c);
      else { var cl = document.getElementById('paCalls'); if (cl) cl.innerHTML = callsHtml(); }
    } catch (_) {}
  }
  async function toggleTranscript(callId) {
    if (openTx[callId]) { delete openTx[callId]; var cl = document.getElementById('paCalls'); if (cl) cl.innerHTML = callsHtml(); return; }
    try { var r = await api('/api/portal-admin/calls/' + encodeURIComponent(callId) + '?full=1'); openTx[callId] = r.call.transcript || []; } catch (e) { alert(e.message); return; }
    var cl2 = document.getElementById('paCalls'); if (cl2) cl2.innerHTML = callsHtml();
  }
  function ping() {
    try {
      var Ac = window.AudioContext || window.webkitAudioContext; if (!Ac) return; var ctx = new Ac();
      [880, 1175].forEach(function (f, i) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.connect(g); g.connect(ctx.destination); var t = ctx.currentTime + i * 0.18; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.start(t); o.stop(t + 0.4); });
      setTimeout(function () { ctx.close(); }, 1200);
    } catch (_) {}
  }
  // recordings go straight to Cloudinary in 6 MB pieces (no size limit from the website host), or to this server when running locally
  async function uploadRecording(blob, name) {
    var sign = await api('/api/upload-sign', { method: 'POST' });
    var max = (sign.maxVideoMB || 100) * 1024 * 1024;
    if (blob.size > max) throw new Error('too big to upload (' + Math.round(blob.size / 1048576) + ' MB), kept on your computer');
    var file = new File([blob], name, { type: blob.type || 'video/webm' });
    if (sign.mode === 'cloudinary') {
      var url = 'https://api.cloudinary.com/v1_1/' + sign.cloudName + '/video/upload';
      var CH = 6 * 1024 * 1024, uid = 'fd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), j = null;
      for (var start = 0; start < file.size; start += CH) {
        var end = Math.min(start + CH, file.size), fd = new FormData();
        fd.append('file', file.slice(start, end), name);
        fd.append('api_key', sign.apiKey); fd.append('timestamp', sign.timestamp); fd.append('folder', sign.folder); fd.append('signature', sign.signature);
        var r = await fetch(url, { method: 'POST', body: fd, headers: { 'X-Unique-Upload-Id': uid, 'Content-Range': 'bytes ' + start + '-' + (end - 1) + '/' + file.size } });
        j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error((j.error && j.error.message) || 'Upload failed.');
      }
      if (!j || !j.secure_url) throw new Error('Upload did not finish.');
      return j.secure_url;
    }
    var fd2 = new FormData(); fd2.append('file', file);
    var r2 = await fetch('/api/upload', { method: 'POST', body: fd2, credentials: 'same-origin' });
    var j2 = await r2.json().catch(function () { return {}; });
    if (!r2.ok || !j2.url) throw new Error(j2.error || 'Upload failed.');
    return j2.url;
  }
  async function startCall() {
    var c = client(); if (!c || inCall) return;
    if (!window.FDLive || !FDLive.supported()) { alert('This browser cannot make video calls. Use Chrome or Edge on a computer.'); return; }
    var clientId = c.id, nb = document.getElementById('paLiveNotify'), notify = nb ? nb.checked : true;
    var ice = (calls && calls.ice) || null;
    if (!ice) { try { var cr = await api('/api/portal-admin/clients/' + clientId + '/calls'); calls = cr; callsFor = clientId; ice = cr.ice; } catch (_) { ice = [{ urls: ['stun:stun.l.google.com:19302'] }]; } }
    var uploads = [];
    inCall = FDLive.open({
      role: 'admin', mode: 'call', ice: ice, canRecord: true,
      selfName: 'First Digitals', peerName: c.name,
      sendOffer: async function (sdp) { var r = await api('/api/portal-admin/clients/' + clientId + '/calls', { method: 'POST', body: { sdp: sdp, notify: notify } }); return { callId: r.call.id, emailed: r.emailed }; },
      pollAnswer: async function (id) { var r = await api('/api/portal-admin/calls/' + encodeURIComponent(id)); return r.call; },
      onRecordingPart: function (x) {
        var p = (async function () {
          var url = await uploadRecording(x.blob, x.name);
          await api('/api/portal-admin/calls/' + encodeURIComponent(x.callId) + '/recording', { method: 'POST', body: { url: url, part: x.part, sec: x.sec } });
          if (!inCall && currentId === clientId) { loadCalls(); loadThread(); }
          return true;
        })();
        uploads.push(p); return p;
      },
      beacon: function (id) { return '/api/portal-admin/calls/' + encodeURIComponent(id) + '/end'; },
      onEnd: async function (x) {
        if (!x.callId) return;
        try { await api('/api/portal-admin/calls/' + encodeURIComponent(x.callId) + '/end', { method: 'POST', body: { lines: x.lines, durationSec: x.durationSec } }); } catch (_) {}
        // the client sends their own captions too; fetch again so the summary includes both
        setTimeout(function () { if (currentId === clientId) loadCalls(); }, 4000);
      },
      onClose: function () { inCall = null; if (currentId === clientId) { loadCalls(); loadThread(); } }
    });
  }
  function shortDay(iso) { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch (_) { return ''; } }
  var newSeq = 0;
  var ST_CLS = { planned: '', working: 'is-working', delivered: 'is-delivered', changes: 'is-changes', approved: 'is-approved' };
  function itemRow(i) {
    i = i || { id: '', type: 'video', title: '', status: 'planned', link: '', note: '', week: 1 };
    var key = i.id || i.key || ('n' + (++newSeq) + Date.now().toString(36));
    var sentBefore = !!(i.id && (i.status === 'delivered' || i.status === 'approved' || i.status === 'changes'));
    var sendBtn = '<button class="pa-send' + (sentBefore ? ' is-again' : '') + (i.link ? '' : ' is-off') + '" type="button" data-act="send-item" title="Save, mark as delivered and email the client">' + SEND_IC + (sentBefore ? 'Again' : 'Send') + '</button>';
    var meta = i.deliveredAt && i.status !== 'planned' && i.status !== 'working' ? 'Sent ' + esc(shortDay(i.deliveredAt)) + (i.status === 'approved' && i.approvedAt ? ' · approved ' + esc(shortDay(i.approvedAt)) : '') : '';
    var hasExtra = !!(i.note && i.note.trim());
    return '<div class="pa-item ' + (ST_CLS[i.status] || '') + (i.id ? '' : ' is-new') + '" data-id="' + esc(i.id) + '" data-key="' + esc(key) + '"' + (i.auto ? ' data-auto="1"' : '') + '>' +
      '<div class="pa-item__main">' +
      '<select class="pa-sel pa-item__type" data-k="type" aria-label="Type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (i.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in pa-item__title" data-k="title" value="' + esc(i.title) + '" placeholder="Title" aria-label="Title" />' +
      '<select class="pa-sel pa-item__st" data-k="status" aria-label="Status">' + STATUS.map(function (s) { return '<option value="' + s[0] + '"' + (i.status === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' +
      '<input class="pa-in pa-item__link" data-k="link" type="url" value="' + esc(i.link) + '" placeholder="Drive link" aria-label="Google Drive link" />' +
      sendBtn +
      '<button class="pa-iconbtn pa-item__more" type="button" data-act="item-more" aria-label="More" title="Week, note, remove">' + IC_MORE + '</button></div>' +
      (meta ? '<span class="pa-sent">' + meta + (i.note ? ' · note added' : '') + '</span>' : '') +
      (i.status === 'changes' && i.changeRequest ? '<div class="pa-chreq"><b>Change request:</b> ' + esc(i.changeRequest.text) + '</div>' : '') +
      '<div class="pa-item__x"' + (hasExtra ? '' : ' hidden') + '>' +
        '<input class="pa-in pa-note" data-k="note" value="' + esc(i.note) + '" placeholder="Note to the client (optional)" />' +
        '<label class="pa-wk">Week <input class="pa-in" data-k="week" type="number" min="1" value="' + (i.week || 1) + '" /></label>' +
        '<button class="pa-link-btn is-red" type="button" data-act="del-item">Remove</button></div></div>';
  }
  // what Chat Insight drew out of this project's messages (for the report)
  function chatReport(ch) {
    if (!ch || !ch.messages) return '<div class="pa-chat"><h4>' + SPARK.replace('<svg', '<svg width="12" height="12" style="color:#ffd36b;margin-right:6px;vertical-align:-1px"') + 'From the chats</h4><p class="muted" style="margin:0;font-size:12.5px">No messages on this project yet. Chat Insight adds what it learns here as you talk.</p></div>';
    var h = '<div class="pa-chat"><h4>' + SPARK.replace('<svg', '<svg width="12" height="12" style="color:#ffd36b;margin-right:6px;vertical-align:-1px"') + 'From the chats</h4>' +
      '<p style="margin:0;font-size:13.5px;line-height:1.6;color:#f1e7e4">' + esc(ch.summary) + '</p>' +
      '<div class="pa-chips">' + (ch.mood ? '<span class="pa-chip pa-chip--' + esc(ch.mood) + '">Mood: ' + esc(MOOD[ch.mood]) + (ch.trend && ch.trend !== 'steady' ? ', ' + esc(ch.trend) : '') + '</span>' : '') +
      (ch.avgReplyHours != null ? '<span class="pa-chip">Your average reply: ' + esc(hoursText(ch.avgReplyHours)) + '</span>' : '') +
      (ch.open ? '<span class="pa-chip pa-chip--wait">' + ch.open + ' without a reply</span>' : '') +
      (ch.filesShared ? '<span class="pa-chip">' + ch.filesShared + ' with files or links</span>' : '') + '</div>';
    if (ch.discussed && ch.discussed.length) h += '<p class="muted" style="font-size:12.5px;margin:10px 0 0">Most discussed: ' + ch.discussed.map(function (d) { return esc(d.title) + ' (' + d.count + ')'; }).join(', ') + '</p>';
    if (ch.asks && ch.asks.length) h += '<ul>' + ch.asks.slice().reverse().map(function (a) { return '<li>' + esc(a.short || a.text) + '<small>' + esc(when(a.at)) + (a.about ? ' · ' + esc(a.about) : '') + (a.answered ? ' · answered' : ' · <span style="color:#ffd36b">waiting</span>') + '</small></li>'; }).join('') + '</ul>';
    if (ch.highlights && ch.highlights.length) h += '<p class="muted" style="font-size:12.5px;margin:10px 0 4px">Kind words</p><ul>' + ch.highlights.map(function (x) { return '<li>“' + esc(x.text) + '”<small>' + esc(when(x.at)) + (x.about ? ' · ' + esc(x.about) : '') + '</small></li>'; }).join('') + '</ul>';
    return h + '</div>';
  }
  // next free title for a type, counting every row on the page (Video 9, Data Analytics 1...)
  function nextTitle(type) {
    var base = TYPE_NAME[type] || 'Item', max = 0, re = new RegExp('^' + base + '\\s+(\\d+)$', 'i');
    panel.querySelectorAll('.pa-item [data-k="title"]').forEach(function (t) { var m = t.value.trim().match(re); if (m) max = Math.max(max, Number(m[1])); });
    return base + ' ' + (max + 1);
  }
  function collectItems(f) {
    var list = [];
    f.querySelectorAll('.pa-item').forEach(function (row) {
      var g = function (k) { var el = row.querySelector('[data-k="' + k + '"]'); return el ? el.value : ''; };
      list.push({ id: row.getAttribute('data-id') || undefined, key: row.getAttribute('data-key'), type: g('type'), title: g('title'), status: g('status'), link: g('link').trim(), note: g('note'), week: g('week') });
    });
    var notes = {};
    f.querySelectorAll('[data-weeknote]').forEach(function (i) { notes[i.getAttribute('data-weeknote')] = i.value; });
    return { items: list, weekNotes: notes };
  }
  async function sendItem(b) {
    var row = b.closest('.pa-item'), f = b.closest('form');
    var title = row.querySelector('[data-k="title"]').value.trim() || 'this item';
    var link = row.querySelector('[data-k="link"]');
    if (!/^https?:\/\//i.test(link.value.trim())) { link.focus(); flash('paItemsMsg', 'Paste the Google Drive link for ' + title + ' first, then press Send.'); return; }
    if (b.classList.contains('is-again') && !confirm('Send ' + title + ' again? The client gets a new email and it goes back to waiting for their approval.')) return;
    b.disabled = true;
    var body = collectItems(f); body.notify = f.notify.checked; body.send = [row.getAttribute('data-key')]; body.projectId = client().project && client().project.id;
    try {
      var res = await api('/api/portal-admin/clients/' + currentId + '/items', { method: 'PUT', body: body });
      data = res; render();
      flash('paItemsMsg', title + ' sent. ' + (res.emailed ? 'The client was emailed.' : (res.mailReady ? 'The email could not be sent, but it shows in their roadmap.' : 'It shows in their roadmap. Set up Gmail in Client Spots to email them too.')));
      var el = document.getElementById('paItemsMsg'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch (e) { b.disabled = false; flash('paItemsMsg', e.message); }
  }
  function refChip(r, mine) {
    if (!r) return '';
    return '<span class="pa-ref" data-act="about" data-item="' + esc(r.itemId || '') + '" title="Reply about this">' + esc(r.itemTitle ? r.itemTitle + ' · ' + r.projectTitle : 'Whole project · ' + r.projectTitle) + '</span><br />';
  }
  function aboutOptions(p) {
    if (!p) return '';
    var h = '<option value="">General</option><option value="project">Whole project: ' + esc(p.title) + '</option>';
    for (var w = 1; w <= p.weeks; w++) {
      var its = p.items.filter(function (i) { return i.week === w; }); if (!its.length) continue;
      h += '<optgroup label="Week ' + w + '">' + its.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.title) + '</option>'; }).join('') + '</optgroup>';
    }
    return h;
  }
  async function loadThread() {
    try {
      var t = await api('/api/portal-admin/clients/' + currentId + '/messages');
      thread = t.messages; drawThread(); drawInsight(t.insight);
      var c = client();
      if (c && c.unread && document.getElementById('paThread')) {
        await api('/api/portal-admin/clients/' + currentId + '/messages/seen', { method: 'POST' });
        c.unread = 0; setBadge(data); drawChatList();
        var dot = panel.querySelector('.pa-ctab[data-tab="chat"] .pa-tabdot'); if (dot) dot.remove();
      }
    } catch (e) { var el = document.getElementById('paThread'); if (el) el.innerHTML = '<p class="muted">' + esc(e.message) + '</p>'; }
  }
  function drawInsight(ins) {
    var el = document.getElementById('paInsight'); if (!el || !ins) return;
    var bits = [];
    if (ins.needsReply) bits.push('<span class="is-gold">Waiting ' + esc(ins.waitingFor) + '</span>');
    bits.push('<span class="pa-mood pa-mood--' + esc(ins.mood) + '">' + esc(MOOD[ins.mood]) + (ins.trend !== 'steady' ? ', ' + esc(ins.trend) : '') + '</span>');
    if (ins.openAsks.length) bits.push(ins.openAsks.length + (ins.openAsks.length === 1 ? ' open ask' : ' open asks'));
    ins.flags.forEach(function (f) { bits.push('<span class="' + (f === 'urgent' ? 'is-red' : '') + '">' + esc(f) + '</span>'); });
    el.innerHTML = '<div class="pa-insbar' + (insOpen ? ' is-open' : '') + '"><button type="button" class="pa-insbar__h" data-act="ins-toggle" aria-expanded="' + insOpen + '">' + SPARK + '<span class="pa-insbar__bits">' + bits.join('<i>·</i>') + '</span><span class="pa-insbar__more">' + (insOpen ? 'Less' : 'More') + '</span></button>' +
      '<div class="pa-insbar__b"' + (insOpen ? '' : ' hidden') + '><p>' + esc(ins.summary) + '</p>' +
      (ins.openAsks.length ? '<ul class="pa-asks">' + ins.openAsks.map(function (a) { return '<li>' + esc(a.text) + (a.urgent ? ' <span class="pa-chip pa-chip--urgent" style="padding:1px 7px;font-size:10.5px">urgent</span>' : '') + '<small>' + esc(when(a.at)) + (a.deadline ? ' · mentions ' + esc(a.deadline) : '') + '</small></li>'; }).join('') + '</ul>' : '') + '</div></div>';
  }
  // voice notes from the admin (Task 57): a microphone in the message box
  function voiceBox() {
    var row = document.querySelector('.pa-compose__row'); if (!row || row._fdv || !window.FDVoice) return;
    var f = row.closest('form');
    FDVoice.attach(row, {
      micClass: 'pa-iconbtn',
      toast: function (m) { flash('paReplyMsg', m); },
      upload: async function (file) { return (await FDFiles.upload(file, { signUrl: '/api/portal-admin/upload-sign', localUrl: '/api/portal-admin/files' })).url; },
      send: async function (url, sec) {
        var ab = f && f.about ? f.about.value : ''; var refB = ab === 'project' ? { project: true } : ab ? { itemId: ab } : null;
        var m = await api('/api/portal-admin/clients/' + currentId + '/messages', { method: 'POST', body: { voiceUrl: url, voiceSec: sec, notify: !!(f && f.notify && f.notify.checked), ref: refB } });
        thread.push(m.message); var tEl = document.getElementById('paThread'); if (tEl) tEl._drawn = false; drawThread();
        var me = client(); if (me) { me.lastMessage = { from: 'admin', text: '', kind: 'voice', at: m.message.at }; me.lastMessageAt = m.message.at; drawChatList(); }
        flash('paReplyMsg', m.emailed ? 'Voice note sent and emailed.' : 'Voice note sent.');
      }
    });
  }
  function drawThread() {
    var el = document.getElementById('paThread'); if (!el) return;
    voiceBox();
    if (!thread.length) { el.innerHTML = '<p class="pa-thread__empty">No messages yet. Say hello.</p>'; return; }
    var list = [];
    thread.forEach(function (m) {
      var prev = list[list.length - 1];
      if (m.from === 'system' && m.kind === 'sent' && prev && prev.from === 'system' && prev.kind === 'sent' && Math.abs(Date.parse(m.at) - Date.parse(prev.at)) < 120000) { prev.names.push(m.ref ? m.ref.itemTitle : m.text.split('. ')[0]); return; }
      list.push(m.kind === 'sent' ? Object.assign({}, m, { names: [m.ref ? m.ref.itemTitle : m.text.split('. ')[0]] }) : m);
    });
    var lastDay = '', prevM = null;
    var nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    el.innerHTML = list.map(function (m) {
      var h = '';
      var dk = dayKey(m.at);
      if (dk !== lastDay) { h += '<div class="pa-day"><span>' + esc(dayLabel(m.at)) + '</span></div>'; lastDay = dk; prevM = null; }
      if (m.chatCall && window.FDCall) { prevM = null; return h + FDCall.note(m, { type: 'client', clientId: currentId }); }
      if (m.from === 'system') {
        prevM = null;
        if (m.kind === 'recording' && m.link) return h + '<div class="pa-sys">' + esc(m.text) + ' · ' + esc(clock(m.at)) + '<a href="' + esc(m.link) + '" target="_blank" rel="noopener">Watch</a></div>';
        return h + '<div class="pa-sys">' + esc(m.kind === 'sent' ? 'Sent to client: ' + (m.names || []).join(', ') : m.text) + ' · ' + esc(clock(m.at)) + '</div>';
      }
      var grouped = prevM && prevM.from === m.from && Date.parse(m.at) - Date.parse(prevM.at) < 5 * 60000;
      prevM = m;
      var ai = m.ai && m.ai.rephrase && m.text && m.text.length > 140 ? '<span class="pa-ai"><b>In short:</b> ' + esc(m.ai.rephrase) + '</span>' : '';
      var tags = m.ai && m.ai.tags && m.ai.tags.length ? m.ai.tags.filter(function (x) { return x !== 'thanks' && x !== 'greeting'; }).slice(0, 2) : [];
      return h + '<div class="pa-m pa-m--' + m.from + (grouped ? ' is-grouped' : '') + '"><div class="pa-b pa-b--' + m.from + '">' + refChip(m.ref) +
        (m.voiceUrl ? (window.FDVoice ? FDVoice.bubble(m.voiceUrl, m.voiceSec) : '<audio controls preload="metadata" src="' + esc(m.voiceUrl) + '"></audio>') : '') + (m.file && window.FDFiles ? FDFiles.bubble(m.file) : '') + (m.kind === 'enquiry' ? '<span class="pa-b__kind">Website contact form</span>' : m.kind === 'request' ? '<span class="pa-b__kind">Request form</span>' : '') +
        (m.text ? '<span class="pa-b__txt">' + esc(m.text) + '</span>' : '') +
        (m.emailFiles ? '<span class="pa-b__att">' + (m.emailFiles === 1 ? '1 attachment' : m.emailFiles + ' attachments') + ' in Gmail</span>' : '') +
        '<span class="pa-b__meta">' + (m.via === 'email' ? '<i class="pa-b__via" title="Came in through Gmail">by email</i>' : '') + (m.from === 'admin' && m.byName ? '<i class="pa-b__via" title="Sent from the team app. The client sees it as First Digitals.">' + esc(m.byName) + '</i>' : '') + tags.map(function (x) { return '<i>' + esc(x) + '</i>'; }).join('') + esc(clock(m.at)) + (m.from === 'admin' ? (m.seenByClient ? '<span class="pa-seen is-seen" title="Seen">' + IC_CHECK2 + '</span>' : '<span class="pa-seen" title="Sent">' + IC_CHECK2 + '</span>') : '') + '</span></div>' + ai + '</div>';
    }).join('');
    if (nearBottom || !el._drawn) el.scrollTop = el.scrollHeight;
    if (nearBottom || !el._drawn) el._stickUntil = Date.now() + 4000;
    if (!el._stickWired) {
      el._stickWired = true;
      // Pictures and videos load after the thread is drawn; keep the newest message in view while they do.
      var stick = function () { if (el._stickUntil && Date.now() < el._stickUntil) el.scrollTop = el.scrollHeight; };
      el.addEventListener('load', stick, true); el.addEventListener('loadedmetadata', stick, true);
      el.addEventListener('wheel', function () { el._stickUntil = 0; }, { passive: true });
      el.addEventListener('touchmove', function () { el._stickUntil = 0; }, { passive: true });
      if (window.MutationObserver) new MutationObserver(stick).observe(el, { childList: true, subtree: true });
    }
    el._drawn = true;
  }
  // ---------- events ----------
  // files waiting to be sent with the next reply
  var paFiles = [];
  function drawPaFiles(upIndex, pct) {
    var box = document.getElementById('paFiles'); if (!box) return;
    box.innerHTML = paFiles.map(function (f, i) { return '<div data-i="' + i + '">' + FDFiles.chip(f, i === upIndex ? pct : (upIndex != null && i < upIndex ? 1 : null)) + '</div>'; }).join('');
  }
  function addPaFiles(list) {
    Array.prototype.slice.call(list || []).forEach(function (f) { var err = FDFiles.check(f); if (err) { flash('paReplyMsg', err); return; } if (paFiles.length < 10) paFiles.push(f); });
    drawPaFiles();
  }
  function onChange(e) {
    if (e.target.id === 'paFileIn') { addPaFiles(e.target.files); e.target.value = ''; return; }
    if (e.target.id === 'paAvInput') {
      var files = e.target.files;
      addAvatars(files).catch(function (err) { flash('paAvMsg', err.message); });
      return;
    }
    var f = e.target.closest('form'); if (!f) return;
    var irow = e.target.closest('.pa-item');
    if (irow && e.target.getAttribute('data-k') === 'type' && irow.getAttribute('data-auto')) {
      var tt = irow.querySelector('[data-k="title"]'); tt.value = ''; tt.value = nextTitle(e.target.value);
    }
    if (irow && e.target.getAttribute('data-k') === 'title') irow.removeAttribute('data-auto');
    if (irow && e.target.getAttribute('data-k') === 'link') { var sb = irow.querySelector('.pa-send'); if (sb) sb.classList.toggle('is-off', !/^https?:\/\//i.test(e.target.value.trim())); }
    if (f.getAttribute('data-form') === 'start' && e.target.name === 'template') f.querySelector('[data-custom]').hidden = f.template.value !== 'custom';
    if (f.getAttribute('data-form') === 'new') {
      if (e.target.name === 'template') f.querySelector('[data-custom]').hidden = f.template.value !== 'custom';
      if (e.target.name === 'claimId') {
        var o = e.target.selectedOptions[0];
        if (o && o.value) { f.name.value = o.getAttribute('data-name'); f.email.value = o.getAttribute('data-email'); f.whatsapp.value = o.getAttribute('data-wa'); f.golden.checked = true; }
      }
    }
  }
  // ask the relay for an address straight from this browser: proves the server, username and password work
  function turnUrlsFrom(v) {
    var out = [];
    String(v || '').split(/[\s,;]+/).filter(Boolean).forEach(function (u) {
      u = u.replace(/^(https?|wss?):\/\//i, '').replace(/\/+$/, '');
      if (!/^turns?:/i.test(u)) u = 'turn:' + u;
      out.push(u); if (/^turn:/i.test(u) && !/\?transport=/i.test(u)) out.push(u + '?transport=tcp');
    });
    return out;
  }
  async function testRelay(f) {
    var el = document.getElementById('paCfgMsg');
    var urls = turnUrlsFrom(f.turnUrl.value);
    if (!urls.length) { el.textContent = 'Paste the TURN server first.'; return; }
    if (!f.turnUser.value.trim() || !f.turnPass.value) { el.textContent = 'Add the username and password too.'; return; }
    clearTimeout(el._t); el.textContent = 'Testing the relay…';
    var pc = null;
    var r = await new Promise(function (resolve) {
      var auth = false, done = false, fin = function (x) { if (!done) { done = true; resolve(x); } };
      try { pc = new RTCPeerConnection({ iceServers: [{ urls: urls, username: f.turnUser.value.trim(), credential: f.turnPass.value }], iceTransportPolicy: 'relay' }); }
      catch (err) { return fin({ ok: false, why: 'That server address is not valid. Paste it like relay1.expressturn.com:3478' }); }
      setTimeout(function () { fin({ ok: false, why: auth ? 'The relay refused the username or password. Copy them again from the relay dashboard.' : 'The relay did not answer. Check the server address, or try again on another network.' }); }, 10000);
      pc.onicecandidate = function (ev) { if (ev.candidate && / typ relay /.test(ev.candidate.candidate)) fin({ ok: true }); };
      pc.onicecandidateerror = function (ev) { if (ev.errorCode === 401) auth = true; };
      pc.createDataChannel('t');
      pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () { fin({ ok: false, why: 'This browser could not run the test.' }); });
    });
    try { pc && pc.close(); } catch (_) {}
    el.textContent = r.ok ? 'The relay works. Press Save call settings and every call can use it.' : r.why;
  }
  function onInput(e) {
    var s = e.target.getAttribute && e.target.getAttribute('data-search');
    if (s) {
      chatQuery = e.target.value;
      if (s === 'chats') drawChatList();
      else { var pos = e.target.selectionStart; renderList(); var ni = panel.querySelector('[data-search="clients"]'); if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} } }
      return;
    }
    if (e.target.classList && e.target.classList.contains('pa-compose__in')) autoGrow(e.target);
  }
  function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; }
  function onKey(e) {
    if (e.key === 'Enter' && !e.shiftKey && e.target.classList && e.target.classList.contains('pa-compose__in') && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      e.preventDefault(); var f = e.target.closest('form'); if (f) { if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
    }
  }
  async function onClick(e) {
    var tr = e.target.closest('[data-act="test-relay"]'); if (tr) { testRelay(tr.closest('form')); return; }
    if (e.target.closest('[data-act="attach"]')) { var fi = document.getElementById('paFileIn'); if (fi) fi.click(); return; }
    var fx = e.target.closest('#paFiles [data-fdf-remove]'); if (fx) { paFiles.splice(Number(fx.closest('[data-i]').getAttribute('data-i')), 1); drawPaFiles(); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.getAttribute('data-act');
    try {
      if (act === 'go-live') { startCall(); return; }
      if (act === 'chat-open') { var nid = b.getAttribute('data-id'); if (nid !== currentId) { thread = []; insOpen = false; calls = null; } currentId = nid; mobileChat = true; renderChats(); return; }
      if (act === 'chat-back') { mobileChat = false; renderChats(); return; }
      if (act === 'proj') { projSel[currentId] = b.getAttribute('data-id'); newProjFor = null; renderClient(); return; }
      if (act === 'proj-new') { newProjFor = newProjFor === currentId ? null : currentId; renderClient(); return; }
      if (act === 'proj-cancel') { newProjFor = null; renderClient(); return; }
      if (act === 'ctab') { ctab = { id: b.getAttribute('data-tab'), _for: currentId }; renderClient(); var ct = panel.querySelector('.pa-ctabs'); if (ct && ct.getBoundingClientRect().top < 0) ct.scrollIntoView({ block: 'start' }); return; }
      if (act === 'ins-toggle') { insOpen = !insOpen; var bar = b.closest('.pa-insbar'); bar.classList.toggle('is-open', insOpen); bar.querySelector('.pa-insbar__b').hidden = !insOpen; b.querySelector('.pa-insbar__more').textContent = insOpen ? 'Less' : 'More'; b.setAttribute('aria-expanded', insOpen); return; }
      if (act === 'item-more') { var xr = b.closest('.pa-item').querySelector('.pa-item__x'); xr.hidden = !xr.hidden; b.classList.toggle('is-on', !xr.hidden); if (!xr.hidden) xr.querySelector('input').focus(); return; }
      if (act === 'join-waiting') { currentId = b.getAttribute('data-id'); calls = null; if (mode === 'chats') { mobileChat = true; renderChats(); } else { view = 'client'; render(); } window.scrollTo(0, 0); startCall(); return; }
      if (act === 'call-tx') { toggleTranscript(b.getAttribute('data-id')); return; }
      if (act === 'toggle-new') { var f = panel.querySelector('form[data-form="new"]'); f.hidden = !f.hidden; if (!f.hidden) { f.name.focus(); f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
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
      else if (act === 'open') {
        var oid2 = b.getAttribute('data-id');
        if (oid2 !== currentId) ctab = null;
        currentId = oid2; view = 'client';
        if (mode !== 'clients') { if (mode === 'chats') ctab = { id: 'roadmap', _for: oid2 }; clientsAt = oid2; document.body.classList.remove('pa-chat-open'); mobileChat = false; mode = 'clients'; showMode('clients'); } else render();
        window.scrollTo(0, 0);
      }
      else if (act === 'back') { view = 'list'; currentId = null; ctab = null; clientsAt = null; render(); window.scrollTo(0, 0); data = await api('/api/portal-admin'); loadedAt = Date.now(); setBadge(data); if (view === 'list') render(); }
      else if (act === 'add-item') {
        var w = Number(b.getAttribute('data-week'));
        var box = b.closest('.pa-week').querySelector('[data-items]');
        var lastRow = box.querySelector('.pa-item:last-child');
        var ty = lastRow ? lastRow.querySelector('[data-k="type"]').value : 'video';
        box.insertAdjacentHTML('beforeend', itemRow({ id: '', type: ty, title: nextTitle(ty), status: 'planned', link: '', note: '', week: w, auto: true }));
        var row = box.lastElementChild, ti = row.querySelector('[data-k="title"]');
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(function () { ti.focus(); ti.select(); }, 250);
        flash('paItemsMsg', 'New item added to week ' + w + '. Paste its link and press Send, or Save roadmap.');
      }
      else if (act === 'send-item') { await sendItem(b); }
      else if (act === 'about') {
        var rf = panel.querySelector('form[data-form="reply"]'); if (!rf || !rf.about) return;
        var iid = b.getAttribute('data-item'); rf.about.value = iid || 'project'; if (rf.about.value !== (iid || 'project')) rf.about.value = '';
        rf.text.focus();
      }
      else if (act === 'del-item') { if (confirm('Remove this item from the roadmap? Click Save roadmap to confirm.')) b.closest('.pa-item').remove(); }
      else if (act === 'remove-password') {
        if (!confirm('Remove this client\'s password? They can still log in with a login link or access code, and set a new password after.')) return;
        await api('/api/portal-admin/clients/' + currentId + '/access', { method: 'POST', body: { action: 'remove-password' } });
        var cc = client(); if (cc) { cc.hasPassword = false; cc.passwordSetAt = null; }
        render(); flash('paAccessMsg', 'Password removed.');
      }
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
    var f = e.target.closest('form'); if (!f || f.hasAttribute('data-g')) return;
    e.preventDefault();
    var kind = f.getAttribute('data-form');
    try {
      if (kind === 'accept') {
        var ai = [];
        f.querySelectorAll('.pa-crow').forEach(function (r) { ai.push({ type: r.querySelector('[data-k="type"]').value, title: r.querySelector('[data-k="title"]').value, week: r.querySelector('[data-k="week"]').value }); });
        var sbA = f.querySelector('button[type="submit"]'); sbA.disabled = true;
        var ar = await api('/api/portal-admin/requests/' + f.getAttribute('data-id') + '/accept', { method: 'POST', body: { title: f.title.value, startDate: f.startDate.value, days: f.days.value, weeks: f.weeks.value, golden: f.golden ? f.golden.checked : false, items: ai, emailLink: f.emailLink.checked } });
        data = ar; currentId = ar.createdId; pickNewest(ar.createdId); newProjFor = null; view = 'client'; ctab = { id: 'details', _for: ar.createdId }; showMode('clients');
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
        data = r; currentId = r.createdId; view = 'client'; ctab = { id: 'details', _for: r.createdId }; render();
        flash('paAccessMsg', 'Client space created. Now send them a login link.');
      } else if (kind === 'start') {
        var sItems = [];
        f.querySelectorAll('.pa-crow').forEach(function (r) { sItems.push({ type: r.querySelector('[data-k="type"]').value, title: r.querySelector('[data-k="title"]').value, week: r.querySelector('[data-k="week"]').value }); });
        var sbS = f.querySelector('button[type="submit"]'); sbS.disabled = true;
        var sr = await api('/api/portal-admin/clients/' + currentId + '/project', { method: 'POST', body: { template: f.template.value, startDate: f.startDate.value, golden: f.golden.checked, title: f.title.value, weeks: f.weeks.value, days: f.days.value, items: sItems, emailLink: f.emailLink.checked } });
        data = sr; newProjFor = null; pickNewest(currentId); render();
        flash('paItemsMsg', sr.emailed ? 'Project started and the client was emailed.' : 'Project started.');
        return;
      } else if (kind === 'callcfg') {
        var cr = await api('/api/portal-admin/call-config', { method: 'PUT', body: { stunUrl: f.stunUrl.value, turnUrl: f.turnUrl.value, turnUser: f.turnUser.value, turnPass: f.turnPass.value } });
        data.callConfig = cr.callConfig; if (calls) calls.ice = cr.ice; flash('paCfgMsg', 'Saved.');
        return;
      } else if (kind === 'details') {
        data = await api('/api/portal-admin/clients/' + currentId, {
          method: 'PUT',
          body: {
            name: f.name.value, email: f.email.value, whatsapp: f.whatsapp.value, golden: f.golden.checked, rating: f.rating.value,
            projectId: client().project && client().project.id, title: f.title ? f.title.value : undefined, startDate: f.startDate ? f.startDate.value : undefined, days: f.days ? f.days.value : undefined, weeks: f.weeks ? f.weeks.value : undefined
          }
        });
        render(); flash('paDetMsg', 'Saved.');
      } else if (kind === 'items') {
        var body = collectItems(f); body.notify = f.notify.checked; body.projectId = client().project && client().project.id;
        var res = await api('/api/portal-admin/clients/' + currentId + '/items', { method: 'PUT', body: body });
        data = res; render();
        flash('paItemsMsg', res.emailed ? 'Saved and the client was emailed.' : 'Saved.');
      } else if (kind === 'reply') {
        var text = f.text.value.trim(); if (!text && !paFiles.length) return;
        var sb = f.querySelector('button[type="submit"]'); sb.disabled = true;
        var ab = f.about ? f.about.value : '';
        var refB = ab === 'project' ? { project: true } : ab ? { itemId: ab } : null;
        var m;
        if (!paFiles.length) {
          m = await api('/api/portal-admin/clients/' + currentId + '/messages', { method: 'POST', body: { text: text, notify: f.notify.checked, ref: refB } });
          thread.push(m.message);
        } else {
          while (paFiles.length) {
            var meta = await FDFiles.upload(paFiles[0], { signUrl: '/api/portal-admin/upload-sign', localUrl: '/api/portal-admin/files', onProgress: function (p) { drawPaFiles(0, p); } });
            // one email for the batch: only the last file emails the client
            m = await api('/api/portal-admin/clients/' + currentId + '/messages', { method: 'POST', body: { text: text, file: meta, notify: f.notify.checked && paFiles.length === 1, ref: refB } });
            thread.push(m.message); drawThread(); text = ''; f.text.value = '';
            paFiles.shift(); drawPaFiles();
          }
        }
        var tEl = document.getElementById('paThread'); if (tEl) tEl._drawn = false;
        drawThread(); f.text.value = ''; f.text.style.height = '';
        sb.disabled = false;
        var me = client(); if (me && m && m.message) { me.lastMessage = { from: 'admin', text: m.message.text || '', kind: m.message.file ? 'file' : '', at: m.message.at }; me.lastMessageAt = m.message.at; drawChatList(); }
        flash('paReplyMsg', m.emailed ? 'Sent and emailed.' : 'Sent.');
      }
    } catch (err) {
      if (kind === 'accept') { var m = f.querySelector('[data-msg]'); if (m) m.textContent = err.message; var sbx = f.querySelector('button[type="submit"]'); if (sbx) sbx.disabled = false; return; }
      var id = kind === 'new' ? 'paNewMsg' : kind === 'details' ? 'paDetMsg' : kind === 'items' ? 'paItemsMsg' : kind === 'callcfg' ? 'paCfgMsg' : kind === 'start' ? 'paStartMsg' : 'paReplyMsg';
      var sb2 = f.querySelector('button[type="submit"]'); if (sb2) sb2.disabled = false;
      flash(id, err.message);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
