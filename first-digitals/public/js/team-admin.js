/* FD Studio · Team tab: approve signups, invite links, who works on what, time allowed, reviews, the AI routing feed, team chat */
(function () {
  'use strict';
  if (window.FDTeamAdmin) return;
  var panel = null, data = null, view = 'overview', openProj = {}, loading = false;
  var chatSel = 'team', dmData = null, dmTimer = 0;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function av(name, url, cls) { return '<span class="ta-av ' + (cls || '') + '">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" />' : esc(initials(name))) + '</span>'; }
  function ago(iso) { var t = Date.parse(iso); if (!t) return 'never'; var s = Math.round((Date.now() - t) / 1000); if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; if (s < 604800) return Math.round(s / 86400) + ' d ago'; return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function fmtH(h) { if (h == null) return '—'; if (h < 36) return (Math.round(h * 10) / 10) + ' h'; return (Math.round(h / 24 * 10) / 10) + ' d'; }
  function when(ms) { if (!ms) return '—'; var d = new Date(ms); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  async function api(url, opt) {
    opt = opt || {};
    var r = await fetch(url, { method: opt.method || 'GET', credentials: 'same-origin', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || 'Something went wrong.');
    return j;
  }
  function toast(m, bad) {
    var t = $('#taToast'); if (!t) { t = document.createElement('div'); t.id = 'taToast'; t.className = 'ta-toast'; document.body.appendChild(t); }
    t.textContent = m; t.classList.toggle('is-bad', !!bad); t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 3200);
  }
  async function act(url, opt, okMsg) {
    try { var r = await api(url, opt); if (r.workers) { data = r; } if (okMsg) toast(okMsg); draw(); return r; }
    catch (e) { toast(e.message, true); return null; }
  }
  function copy(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast('Copied'); }, function () { prompt('Copy this link', text); }); }
  var IC = {
    link: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    ai: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>'
  };
  function svg(d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; }
  var GI = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.8 2.7 2.5 3 5.2"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7M3 12.5h18"/>',
    talk: '<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>',
    hr: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6z"/>',
    inbox: '<path d="M3 13.5 5.5 5h13l2.5 8.5V19H3z"/><path d="M3 13.5h5l1.5 2.5h5l1.5-2.5h5"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>',
    chat: '<path d="M4 5.5h16v10H9l-5 4z"/>',
    ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    arrow: '<path d="m9 6 6 6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };

  // ---------- styles ----------
  function injectStyles() {
    if ($('#taStyles')) return;
    var s = document.createElement('style'); s.id = 'taStyles';
    s.textContent = [
      '#tab_team{--ta-p:rgba(255,255,255,.035);--ta-p2:rgba(255,255,255,.07);--ta-l:rgba(255,255,255,.1);--ta-m:#b3a5a2;--ta-ok:#5fd896;--ta-w:#ffcf5c;--ta-b:#ff8a7d;--ta-bl:#7fb2ff}',
      '.ta-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.ta-head h2{margin:0;font-size:26px;font-weight:800;letter-spacing:-.02em}.ta-head p{margin:4px 0 0;color:var(--ta-m);font-size:14px}',
      '.ta-seg{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 18px;padding:5px;border-radius:14px;background:var(--ta-p);border:1px solid var(--ta-l);width:max-content;max-width:100%}.ta-seg::-webkit-scrollbar{display:none}',
      '.ta-seg button{flex:none;border:0;background:none;color:var(--ta-m);font:700 13.5px var(--font);padding:9px 14px;border-radius:10px;cursor:pointer;display:inline-flex;gap:7px;align-items:center}.ta-seg button.is-on{background:linear-gradient(120deg,var(--red-deep),var(--red) 50%,var(--red-bright));color:#fff}',
      '.ta-dot{min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--red-bright);color:#fff;font-size:10.5px;display:inline-grid;place-items:center}',
      '.ta-card{border:1px solid var(--ta-l);border-radius:18px;background:var(--ta-p);padding:18px;margin-bottom:14px}.ta-card h3{margin:0 0 4px;font-size:16px;font-weight:800;display:flex;align-items:center;gap:8px}.ta-card .ta-sub{color:var(--ta-m);font-size:13px;margin:0 0 12px;line-height:1.5}',
      '.ta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}.ta-stat{padding:14px;border-radius:16px;background:var(--ta-p);border:1px solid var(--ta-l)}.ta-stat b{display:block;font-size:24px;font-weight:800;letter-spacing:-.02em}.ta-stat span{font-size:12px;color:var(--ta-m);font-weight:600}',
      '.ta-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:900px){.ta-two{grid-template-columns:1fr}}',
      '.ta-av{--s:38px;width:var(--s);height:var(--s);border-radius:50%;display:grid;place-items:center;overflow:hidden;flex:none;font-weight:800;font-size:calc(var(--s)*.35);background:linear-gradient(135deg,var(--red-deep),var(--red-bright));color:#fff}.ta-av img{width:100%;height:100%;object-fit:cover}.ta-av--sm{--s:26px}.ta-av--lg{--s:54px}.ta-av--c{background:linear-gradient(135deg,#3b3536,#5a5051)}',
      '.ta-row{display:flex;align-items:center;gap:10px}.ta-grow{flex:1;min-width:0}.ta-ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ta-m{color:var(--ta-m);font-size:12.5px}',
      '.ta-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700;background:var(--ta-p2);color:var(--ta-m);white-space:nowrap}.ta-chip--ok{background:rgba(95,216,150,.13);color:var(--ta-ok)}.ta-chip--w{background:rgba(255,207,92,.13);color:var(--ta-w)}.ta-chip--b{background:rgba(255,110,95,.14);color:var(--ta-b)}.ta-chip--bl{background:rgba(127,178,255,.13);color:var(--ta-bl)}.ta-chip--r{background:rgba(255,45,30,.14);color:#ff9a90}',
      '.ta-list>*+*{border-top:1px solid rgba(255,255,255,.06)}.ta-li{padding:12px 0;display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}',
      '.ta-in{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--ta-l);background:rgba(255,255,255,.04);color:inherit;font:14px var(--font);outline:none}.ta-in:focus{border-color:var(--red-bright)}select.ta-in option{background:#1a1112}',
      '.ta-lab{display:block;font-size:12px;font-weight:700;color:var(--ta-m);margin:10px 0 6px}',
      '.ta-sk{display:flex;flex-wrap:wrap;gap:6px}.ta-sk button{border:1px solid var(--ta-l);background:var(--ta-p);color:var(--ta-m);font:600 12.5px var(--font);padding:7px 11px;border-radius:999px;cursor:pointer}.ta-sk button.is-on{background:rgba(255,45,30,.16);border-color:rgba(255,45,30,.5);color:#fff}',
      '.ta-linkbox{display:flex;gap:8px;align-items:center;padding:8px 8px 8px 12px;border-radius:12px;background:rgba(0,0,0,.25);border:1px solid var(--ta-l);font-size:13px}.ta-linkbox code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#ffd2cc}',
      '.ta-pc{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}.ta-person{border:1px solid var(--ta-l);border-radius:18px;background:var(--ta-p);padding:16px;display:grid;gap:12px}',
      '.ta-ring{--p:0;--c:var(--ta-ok);width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),rgba(255,255,255,.08) 0);position:relative;flex:none}.ta-ring::before{content:"";position:absolute;inset:5px;border-radius:50%;background:#1a1213}.ta-ring b{position:relative;font-size:16px;font-weight:800}',
      '.ta-mini{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.ta-mini div{padding:8px;border-radius:10px;background:rgba(0,0,0,.2);text-align:center}.ta-mini b{display:block;font-size:15px}.ta-mini span{font-size:10.5px;color:var(--ta-m)}',
      '.ta-proj{border:1px solid var(--ta-l);border-radius:18px;background:var(--ta-p);margin-bottom:12px;overflow:hidden}.ta-proj__h{display:flex;gap:12px;align-items:center;padding:14px 16px;cursor:pointer}.ta-proj__h:hover{background:rgba(255,255,255,.02)}.ta-proj__b{border-top:1px solid var(--ta-l);padding:14px 16px}',
      '.ta-skrow{display:grid;grid-template-columns:170px 1fr;gap:12px;padding:12px 0;align-items:start}.ta-skrow+.ta-skrow{border-top:1px solid rgba(255,255,255,.06)}@media(max-width:700px){.ta-skrow{grid-template-columns:1fr}}',
      '.ta-who{display:flex;flex-wrap:wrap;gap:6px}.ta-who button{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--ta-l);background:var(--ta-p);color:var(--ta-m);font:600 12.5px var(--font);padding:4px 10px 4px 4px;border-radius:999px;cursor:pointer}.ta-who button.is-on{background:rgba(255,45,30,.16);border-color:rgba(255,45,30,.5);color:#fff}.ta-who .ta-av{--s:22px;font-size:9px}',
      '.ta-tbl{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}.ta-tbl th{text-align:left;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ta-m);padding:6px 8px;font-weight:700}.ta-tbl td{padding:7px 8px;border-top:1px solid rgba(255,255,255,.06);vertical-align:middle}.ta-tbl input,.ta-tbl select{padding:6px 8px;font-size:12.5px;border-radius:8px;width:100%;min-width:70px}',
      '.ta-scroll{overflow-x:auto}',
      '.ta-feed{display:grid;gap:10px}.ta-fi{padding:12px 14px;border-radius:14px;background:rgba(0,0,0,.18);border:1px solid var(--ta-l);border-left:3px solid var(--red-bright)}.ta-fi--up{border-left-color:var(--ta-b)}.ta-fi--ok{border-left-color:var(--ta-ok)}.ta-fi--in{border-left-color:var(--ta-bl)}.ta-fi__n{font-size:14px;line-height:1.5;margin:6px 0}.ta-fi__n b{color:#ff9a90}.ta-fi--in .ta-fi__n b{color:var(--ta-bl)}.ta-fi--ok .ta-fi__n b{color:var(--ta-ok)}',
      '.ta-chats{display:grid;grid-template-columns:300px 1fr;gap:14px;align-items:stretch}@media(max-width:860px){.ta-chats{grid-template-columns:1fr}}',
      '.ta-clist{padding:8px;max-height:70vh;overflow-y:auto;margin:0}.ta-cpane{padding:0;overflow:hidden;display:flex;flex-direction:column;min-height:420px;max-height:76vh;margin:0}',
      '.ta-ci{display:flex;gap:10px;align-items:center;width:100%;padding:10px;border:0;border-radius:12px;background:none;color:inherit;text-align:left;cursor:pointer;font:inherit}.ta-ci:hover{background:var(--ta-p)}.ta-ci.is-on{background:var(--ta-p2)}.ta-ci b{font-size:14px;display:block}.ta-ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ta-ci__ai{flex:none;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(127,178,255,.14);color:var(--ta-bl)}.ta-clabel{font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--ta-m);padding:12px 10px 4px}',
      '.ta-cbar{display:flex;gap:10px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--ta-l)}.ta-cbar .ta-m{font-size:12px}.ta-cnote{font-size:12px;padding:8px 16px;background:rgba(127,178,255,.1);color:#cfe0ff;border-bottom:1px solid var(--ta-l)}',
      '.ta-cmsgs{flex:1;overflow-y:auto;padding:12px 16px;min-height:200px}.ta-cform{padding:12px;border-top:1px solid var(--ta-l)}.ta-msg--me{flex-direction:row-reverse;text-align:right}.ta-msg--me .ta-msg__b{background:rgba(232,50,42,.12);border:1px solid rgba(232,50,42,.3);padding:8px 12px;border-radius:14px}',
      '.ta-needs{padding:10px 16px;border-bottom:1px solid var(--ta-l);background:rgba(127,178,255,.05);display:grid;gap:7px}.ta-needs__h{font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--ta-bl)}',
      '.ta-need{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;line-height:1.45;padding:8px 10px;border-radius:12px;border:1px solid var(--ta-l);background:var(--ta-p);margin-top:6px}.ta-need>b{flex:none;min-width:56px;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ta-ok);margin-top:2px}.ta-need.is-wait>b{color:var(--ta-bl)}.ta-need.is-late{border-color:rgba(255,207,92,.45);background:rgba(255,207,92,.08)}.ta-need.is-late>b{color:var(--ta-w)}.ta-need .ta-m{font-size:12px;margin-top:2px}',
      '.ta-msg{display:flex;gap:10px;padding:8px 0}.ta-msg__b{font-size:14px;line-height:1.5;white-space:pre-wrap}.ta-msg--sys{color:var(--ta-m);font-size:12.5px;justify-content:center}',
      '.ta-pol details{border:1px solid var(--ta-l);border-radius:14px;background:var(--ta-p);margin-bottom:8px}.ta-pol summary{cursor:pointer;padding:13px 16px;font-weight:700}.ta-pol p{margin:0 16px 10px;color:#d8cdca;font-size:14px;line-height:1.6}',
      '.ta-empty{color:var(--ta-m);text-align:center;padding:24px;font-size:14px}',
      '.ta-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:999;padding:11px 16px;border-radius:12px;background:#f5efe8;color:#161213;font:700 14px var(--font);box-shadow:0 14px 40px rgba(0,0,0,.5)}.ta-toast.is-bad{background:#ff8a7d}',
      '.ta-modal{position:fixed;inset:0;z-index:900;display:grid;place-items:center;background:rgba(0,0,0,.6);backdrop-filter:blur(4px)}.ta-modal__p{width:min(520px,calc(100% - 24px));max-height:calc(100vh - 40px);overflow-y:auto;background:#1a1213;border:1px solid var(--ta-l);border-radius:20px;padding:22px;position:relative}.ta-modal__p h3{margin:0 0 6px;font-size:19px}.ta-x{position:absolute;right:12px;top:12px;width:34px;height:34px;border-radius:50%;border:0;background:var(--ta-p2);color:#fff;cursor:pointer;font-size:18px}',
      '@media(max-width:640px){.ta-card{padding:14px}.ta-head h2{font-size:22px}}',
      /* phone fit: nothing may push past the screen edge */
      '.ta-two>*,.ta-grid>*,.ta-pc>*,.ta-chats>*,.ta-skrow>*,.ta-card,.ta-person{min-width:0}.ta-in{min-width:0;max-width:100%}',
      '.ta-pc{grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))}',
      '.ta-linkbox{min-width:0}.ta-linkbox code{flex:1;min-width:0;overflow-wrap:anywhere;word-break:break-all}',
      '@media(max-width:640px){.ta-body,.ta-card{overflow-wrap:anywhere}.ta-row{min-width:0}.ta-body img,.ta-body video,.ta-body iframe{max-width:100%}.ta-body pre,.ta-body table{max-width:100%;overflow-x:auto}}',
      '#tab_team{--ta-p:rgba(255,255,255,.032);--ta-p2:rgba(255,255,255,.07);--ta-l:rgba(255,255,255,.085)}',
      '.ta-grid--old{display:none!important}',
      '.ta-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 0 14px}',
      '.ta-top h2{margin:0;font-size:28px;font-weight:800;letter-spacing:-.03em;line-height:1.1}',
      '.ta-pulse{margin:6px 0 0;display:flex;align-items:center;gap:8px;color:var(--ta-m);font-size:13px;font-weight:600}',
      '.ta-pulse i{width:8px;height:8px;border-radius:50%;background:var(--ta-ok);box-shadow:0 0 0 4px rgba(95,216,150,.15);flex:none}',
      '.ta-pulse.is-wait i{background:var(--ta-w);box-shadow:0 0 0 4px rgba(255,207,92,.15)}',
      '.ta-pulse.is-late i{background:var(--ta-b);box-shadow:0 0 0 4px rgba(255,110,95,.18);animation:taBeat 1.6s ease-in-out infinite}',
      '@keyframes taBeat{50%{box-shadow:0 0 0 7px rgba(255,110,95,0)}}',
      '.ta-top__a{display:flex;gap:8px;flex:none}',
      '.ta-ibtn{height:40px;min-width:40px;padding:0 11px;border-radius:12px;border:1px solid var(--ta-l);background:var(--ta-p);color:#f1e6e3;display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;font:700 13px var(--font);text-decoration:none;transition:background .15s,border-color .15s}',
      '.ta-ibtn:hover{background:var(--ta-p2);border-color:rgba(255,255,255,.16)}',
      '.ta-ibtn.is-spin svg{animation:taSpin .8s linear infinite}@keyframes taSpin{to{transform:rotate(360deg)}}',
      '.ta-nav{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:5px;border-radius:18px;background:rgba(255,255,255,.028);border:1px solid var(--ta-l);margin:0 0 12px;max-width:760px}',
      '.ta-nav button{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;min-width:0;padding:11px 6px;border:0;border-radius:13px;background:none;color:var(--ta-m);font:700 13.5px var(--font);cursor:pointer;transition:color .15s,background .15s}',
      '.ta-nav button:hover{color:#fff;background:rgba(255,255,255,.04)}',
      '.ta-nav button.is-on{color:#fff;background:linear-gradient(135deg,var(--red-deep),var(--red) 55%,var(--red-bright));box-shadow:0 10px 24px -12px rgba(255,45,30,.8),inset 0 1px 0 rgba(255,255,255,.18)}',
      '.ta-nav button svg{flex:none}',
      '.ta-nav__n{font-style:normal;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--red-bright);color:#fff;font-size:10.5px;font-weight:800;display:inline-grid;place-items:center;box-shadow:0 0 0 2px #120a0b}',
      '.ta-nav button.is-on .ta-nav__n{background:#fff;color:var(--red-deep)}',
      '.ta-sk--fold button[data-sk]:not(.is-on){display:none}.ta-sk .ta-skmore{border:1px dashed var(--ta-l);background:none;color:var(--ta-t,#fff);font:700 12px var(--font);padding:7px 12px;border-radius:999px;cursor:pointer}.ta-sk .ta-skmore:hover{border-color:rgba(255,45,30,.6)}',
      '.ta-acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px;margin-top:12px}.ta-acts .btn{min-height:40px;justify-content:center;border-radius:12px;font-size:13px}',
      '.ta-sendbtn{white-space:nowrap;flex:none;min-width:64px}.ta-cform .ta-in{min-width:0;flex:1}',
      '.ta-attach{flex:none;width:40px;height:40px;border-radius:12px;border:1px solid var(--ta-l);background:rgba(255,255,255,.04);color:inherit;display:grid;place-items:center;cursor:pointer}.ta-attach:hover,.ta-attach[aria-expanded=true]{border-color:rgba(255,80,60,.6);color:#ff8a7e}',
      '.ta-chip:empty{display:none}.ta-chip{padding:8px 12px 0}.ta-chip .fdf-chip{max-width:420px}',
      '.ta-gav{position:relative;border:0;background:none;padding:0;cursor:pointer;flex:none;border-radius:50%}.ta-gav i{position:absolute;right:-3px;bottom:-3px;width:17px;height:17px;border-radius:50%;background:#e8322a;color:#fff;display:grid;place-items:center;border:2px solid #1a0f0f}.ta-gav:hover .ta-av{box-shadow:0 0 0 2px rgba(255,80,60,.7)}',
      '.ta-av img{width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block}',
      '.ta-cbar .btn--sm{flex:none;padding:6px 10px;font-size:12px}@media (max-width:560px){.ta-cbar [data-gavx],.ta-cbar .btn[data-gav]{display:none}}',
      '.ta-pc{grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))!important}.ta-person>.ta-row:first-child{flex-wrap:nowrap;align-items:flex-start}.ta-person .ta-grow{min-width:0}.ta-person .ta-grow .ta-row{flex-wrap:wrap;gap:6px}.ta-person .ta-ring{flex:none}',
      '.ta-subnav{display:flex;gap:2px;margin:0 0 16px;border-bottom:1px solid var(--ta-l);overflow-x:auto;scrollbar-width:none}',
      '.ta-subnav::-webkit-scrollbar{display:none}',
      '.ta-subnav button{flex:none;display:inline-flex;align-items:center;gap:7px;border:0;background:none;color:var(--ta-m);font:700 13.5px var(--font);padding:10px 14px 11px;border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer}',
      '.ta-subnav button:hover{color:#fff}',
      '.ta-subnav button.is-on{color:#fff;border-bottom-color:var(--red-bright)}',
      '.ta-card{border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.018));box-shadow:0 1px 0 rgba(255,255,255,.03) inset}',
      '.ta-card h3{font-size:16.5px;letter-spacing:-.01em}',
      '.ta-hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;padding:24px;border-radius:24px;margin-bottom:14px;border:1px solid rgba(255,80,60,.2);background:radial-gradient(120% 150% at 0% 0%,rgba(190,25,35,.32),transparent 55%),radial-gradient(80% 120% at 100% 100%,rgba(255,120,60,.08),transparent 60%),linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));position:relative;overflow:hidden}',
      '.ta-hero__l{display:flex;flex-direction:column;justify-content:center;min-width:0}',
      '.ta-kick{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ff9a90}',
      '.ta-hero h3{margin:6px 0 8px;font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.025em}',
      '.ta-hero p{margin:0;color:#cdbfbc;font-size:14px;line-height:1.55}',
      '.ta-hero__act{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}',
      '.ta-pill{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border-radius:999px;border:0;background:#fff;color:#1a0f10;font:800 13px var(--font);cursor:pointer;transition:transform .15s}',
      '.ta-pill:hover{transform:translateY(-1px)}',
      '.ta-pill--g{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--ta-l)}',
      '.ta-kpis{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:center}',
      '.ta-kpi{padding:14px;border-radius:16px;background:rgba(0,0,0,.28);border:1px solid var(--ta-l);display:grid;gap:3px;min-width:0}',
      '.ta-kpi i{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 16%,transparent);color:var(--c);margin-bottom:6px}',
      '.ta-kpi b{font-size:26px;font-weight:800;letter-spacing:-.03em;line-height:1}',
      '.ta-kpi span{font-size:12px;color:var(--ta-m);font-weight:600}',
      '.ta-kpi__bar{height:4px;border-radius:9px;background:rgba(255,255,255,.07);margin-top:8px;overflow:hidden}',
      '.ta-kpi__bar em{display:block;height:100%;border-radius:9px;background:var(--c);transition:width .6s ease}',
      '.ta-two--home{margin-bottom:0}',
      '.ta-todo{display:grid;gap:8px;margin-top:10px}',
      '.ta-todo__i{display:flex;align-items:center;gap:12px;width:100%;padding:12px;border-radius:14px;background:rgba(0,0,0,.22);border:1px solid var(--ta-l);color:inherit;text-align:left;font:inherit;cursor:pointer;transition:border-color .15s,background .15s}',
      '.ta-todo__i:hover{border-color:color-mix(in srgb,var(--c) 55%,transparent);background:color-mix(in srgb,var(--c) 7%,rgba(0,0,0,.22))}',
      '.ta-todo__i>i{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--c) 15%,transparent);color:var(--c)}',
      '.ta-todo__i b{display:block;font-size:14px}.ta-todo__i small{display:block;color:var(--ta-m);font-size:12px;margin-top:2px}',
      '.ta-todo__i>svg{color:var(--ta-m);flex:none}',
      '.ta-allok{display:grid;justify-items:center;text-align:center;gap:6px;padding:22px 10px;color:var(--ta-ok)}',
      '.ta-allok b{color:#fff;font-size:15px}.ta-allok span{color:var(--ta-m);font-size:13px}',
      '.ta-strip{display:flex;gap:10px;overflow-x:auto;padding:12px 2px 4px;scrollbar-width:none}',
      '.ta-strip::-webkit-scrollbar{display:none}',
      '.ta-strip button{flex:none;width:76px;display:grid;justify-items:center;gap:3px;padding:8px 2px;border:0;border-radius:14px;background:none;color:inherit;cursor:pointer;font:inherit}',
      '.ta-strip button:hover{background:rgba(255,255,255,.04)}',
      '.ta-strip b{font-size:13px;max-width:72px;margin-top:4px}.ta-strip small{font-size:11px;color:var(--ta-m)}',
      '.ta-sav{position:relative;width:60px;height:60px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),rgba(255,255,255,.08) 0)}',
      '.ta-sav .ta-av{--s:52px;box-shadow:0 0 0 3px #150c0d}',
      '.ta-sav>i{position:absolute;right:2px;bottom:2px;width:13px;height:13px;border-radius:50%;background:var(--ta-ok);box-shadow:0 0 0 3px #150c0d}',
      '.ta-sav>i.is-away{background:var(--ta-bl)}.ta-sav>i.is-late{background:var(--ta-b)}',
      '.ta-flash{animation:taFlash 1.4s ease}@keyframes taFlash{0%,60%{box-shadow:0 0 0 2px var(--red-bright)}100%{box-shadow:0 0 0 0 transparent}}',
      '.ta-person{border-radius:20px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.018));transition:border-color .15s,transform .15s}',
      '.ta-person:hover{border-color:rgba(255,255,255,.16)}',
      '.ta-mini div{background:rgba(0,0,0,.26);border-radius:12px}',
      '.ta-proj{border-radius:20px}',
      '.ta-stat{border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015))}',
      '@media(max-width:900px){.ta-hero{grid-template-columns:1fr}}',
      '.ta-wsl{display:flex;flex-direction:column;gap:8px;margin-top:10px}.ta-ws{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);text-decoration:none;color:inherit}.ta-ws:hover{border-color:rgba(255,45,30,.45)}.ta-ws__art{width:64px;height:40px;border-radius:9px;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:.9;flex:none}.ta-ws__art b{font-size:11px;font-weight:900}.ta-ws__art b+b{color:#ff2d1e}.ta-ws__art.is-blank{background:#241514;color:#ff9a90}.ta-ws__t{flex:1;min-width:0;display:flex;flex-direction:column}.ta-ws__t small{opacity:.65}',
      '@media(max-width:640px){',
      ' .ta-top h2{font-size:24px}',
      ' .ta-ibtn--txt span{display:none}',
      ' .ta-nav{gap:2px;padding:4px;border-radius:16px;margin-bottom:10px}',
      ' .ta-nav button{flex-direction:column;gap:4px;padding:9px 2px 8px;font-size:11px;border-radius:12px}',
      ' .ta-nav__n{position:absolute;top:2px;left:calc(50% + 6px);min-width:16px;height:16px;font-size:9.5px}',
      ' .ta-subnav button{padding:9px 12px 10px;font-size:13px}',
      ' .ta-hero{padding:18px;gap:16px;border-radius:20px}',
      ' .ta-hero h3{font-size:23px}',
      ' .ta-kpi{padding:12px}.ta-kpi b{font-size:22px}',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------- build the panel ----------
  function build() {
    if ($('#tab_team')) return;
    var host = document.querySelector('.dash__tabs'); var sib = document.getElementById('tab_inquiries');
    if (!host || !sib) return;
    injectStyles();
    panel = document.createElement('div'); panel.id = 'tab_team'; panel.hidden = true;
    sib.parentNode.insertBefore(panel, sib);
    var btn = document.createElement('button'); btn.className = 'dtab'; btn.type = 'button'; btn.setAttribute('data-tab', 'team'); btn.textContent = 'Team';
    host.appendChild(btn);
    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('#dash [id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false; load();
    });
    host.addEventListener('click', function (e) { var b = e.target.closest('.dtab'); if (b && b !== btn) panel.hidden = true; });
    panel.addEventListener('click', onClick);
    panel.addEventListener('submit', onSubmit);
    panel.addEventListener('change', onChange);
    var q = new URLSearchParams(location.search).get('team');
    if (q) { view = q === 'people' ? 'overview' : q; setTimeout(function () { if (window.FDShell) FDShell.go('team'); }, 300); }
    badgeLoop();
  }
  async function load() {
    if (loading) return; loading = true;
    if (!data) panel.innerHTML = '<div class="ta-card"><p class="ta-m">Loading the team…</p></div>';
    try { data = await api('/api/team-admin'); draw(); }
    catch (e) { panel.innerHTML = '<div class="ta-card"><p class="ta-m">' + esc(e.message) + '</p></div>'; }
    loading = false;
  }
  async function badgeLoop() {
    var tick = async function () {
      try {
        if (!document.getElementById('dash') || document.getElementById('dash').hidden) return;
        var d = await api('/api/team-admin'); var n = (d.hrDrafts || 0) + d.workers.filter(function (w) { return w.status === 'pending'; }).length + d.reviews.filter(function (r) { return r.status === 'open'; }).length;
        if (window.FDShell && FDShell.badge) FDShell.badge('team', n);
        if (panel && !panel.hidden && !panel.contains(document.activeElement)) { data = d; draw(); } else if (!data) data = d;
      } catch (_) {}
    };
    setTimeout(tick, 2500); setInterval(function () { if (!document.hidden) tick(); }, 60000);
  }

  var VIEWS = [['overview', 'Overview'], ['people', 'People'], ['projects', 'Projects'], ['reviews', 'Reviews'], ['feed', 'AI routing'], ['workspaces', 'Workspaces'], ['chat', 'Chats'], ['hr', 'HR and pay'], ['meet', 'Meetings'], ['lab', 'Test lab'], ['policy', 'Policy']];
  // five clear sections; each remembers the sub view you were last on
  var GROUPS = [['home', 'Home', ['overview']], ['people', 'People', ['people']], ['work', 'Work', ['projects', 'reviews', 'feed', 'workspaces']], ['talk', 'Talk', ['chat', 'meet']], ['hr', 'HR', ['hr', 'policy', 'lab']]];
  var lastSub = {};
  function groupOf(v) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][2].indexOf(v) >= 0) return GROUPS[i]; return GROUPS[0]; }
  function viewLabel(v) { for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i][0] === v) return VIEWS[i][1]; return v; }
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function draw() {
    if (!panel || !data) return;
    var pend = data.workers.filter(function (w) { return w.status === 'pending'; }).length;
    var openRv = data.reviews.filter(function (r) { return r.status === 'open'; }).length;
    var dots = { overview: pend, reviews: openRv, feed: data.unassigned, hr: data.hrDrafts || 0, meet: data.liveCalls || 0, chat: data.dm ? (data.dm.unread || 0) + (data.dm.mine || []).length : 0 };
    var sc = panel.querySelector('.ta-body') ? window.scrollY : 0;
    var g = groupOf(view); lastSub[g[0]] = view;
    var actN = data.workers.filter(function (w) { return w.status === 'active'; });
    var lateN = actN.reduce(function (n, w) { return n + (w.late || 0); }, 0);
    var pulse = lateN ? 'is-late' : pend || openRv || data.hrDrafts ? 'is-wait' : 'is-ok';
    panel.innerHTML = '<div class="ta-top"><div class="ta-top__t"><h2>Team</h2><p class="ta-pulse ' + pulse + '"><i></i>' + actN.length + ' active' + (pend ? ' · ' + pend + ' waiting' : '') + ' · ' + (lateN ? lateN + ' late' : 'nothing late') + '</p></div>' +
      '<div class="ta-top__a"><button type="button" class="ta-ibtn" data-refresh title="Refresh" aria-label="Refresh">' + svg(GI.refresh, 17) + '</button><a class="ta-ibtn ta-ibtn--txt" href="/team/" target="_blank" rel="noopener">' + svg(GI.ext, 16) + '<span>Team app</span></a></div></div>' +
      '<nav class="ta-nav" aria-label="Team sections">' + GROUPS.map(function (G) {
        var n = G[2].reduce(function (t, v) { return t + (dots[v] || 0); }, 0);
        return '<button type="button" data-group="' + G[0] + '" class="' + (G === g ? 'is-on' : '') + '">' + svg(GI[G[0]], 19) + '<span>' + G[1] + '</span>' + (n ? '<em class="ta-nav__n">' + n + '</em>' : '') + '</button>';
      }).join('') + '</nav>' +
      (g[2].length > 1 ? '<div class="ta-subnav">' + g[2].map(function (v) { return '<button type="button" data-view="' + v + '" class="' + (view === v ? 'is-on' : '') + '">' + viewLabel(v) + (dots[v] ? '<span class="ta-dot">' + dots[v] + '</span>' : '') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="ta-body">' +
      (view === 'overview' ? vOverview() : view === 'people' ? vPeople() : view === 'projects' ? vProjects() : view === 'reviews' ? vReviews() : view === 'feed' ? vFeed() : view === 'workspaces' ? '<div id="taWs"><div class="ta-card"><p class="ta-sub">Loading workspaces…</p></div></div>' : view === 'chat' ? vChat() : (view === 'hr' || view === 'meet' || view === 'lab') ? '<div id="taHr"></div>' : vPolicy()) + '</div>';
    if (sc) window.scrollTo(0, sc);
    if (view === 'workspaces') drawWs($('#taWs', panel));
    if (view === 'chat' && window.FDCall) FDCall.refresh();
    if (view === 'chat') { var l = $('#taChatList', panel); if (l) l.scrollTop = l.scrollHeight; var dl = $('#taDmList', panel); if (dl) dl.scrollTop = dl.scrollHeight; voiceForms(); }
    if (view !== 'chat' && dmTimer) { clearInterval(dmTimer); dmTimer = 0; }
    if ((view === 'hr' || view === 'meet' || view === 'lab') && window.FDTeamAdminHR) FDTeamAdminHR.render(view, $('#taHr', panel), { api: api, toast: toast, modal: modal, data: data, reload: function () { api('/api/team-admin').then(function (d) { data = d; }).catch(function () {}); } });
  }
  // voice notes from the admin in Team chats (Task 57)
  function voiceForms() {
    if (!window.FDVoice) return;
    var up = async function (f) { return (await FDFiles.upload(f, { signUrl: '/api/portal-admin/upload-sign', localUrl: '/api/portal-admin/files' })).url; };
    var tf = panel.querySelector('form[data-form="chat"]');
    if (tf) FDVoice.attach(tf, { micClass: 'ta-mic', toast: function (m) { toast(m, true); }, upload: up, send: async function (url, sec) {
      var r = await api('/api/team-admin/thread/team', { method: 'POST', body: { voiceUrl: url, voiceSec: sec } }); toast('Voice note sent'); if (r && r.workers) { data = r; draw(); } else await load();
    } });
    var df = panel.querySelector('form[data-form="dm"]');
    if (df && dmData) FDVoice.attach(df, { micClass: 'ta-mic', toast: function (m) { toast(m, true); }, upload: up, send: async function (url, sec) {
      var r = await api('/api/team-admin/dm/' + encodeURIComponent(dmData.person.id), { method: 'POST', body: { voiceUrl: url, voiceSec: sec } });
      dmData.messages.push(r.message); dmData.needs = r.needs; var pp = ((data.dm && data.dm.people) || []).find(function (p) { return p.id === dmData.person.id; }); if (pp) { pp.last = { mine: true, text: 'Voice note' }; pp.lastAt = r.message.at; }
      draw(); toast('Voice note sent');
    } });
  }
  function skillName(id) { var s = data.skills.find(function (k) { return k.id === id; }); return s ? s.name : id; }
  function roleName(id) { var s = data.skills.find(function (k) { return k.id === id; }); return s ? s.role : id; }
  function worker(id) { return data.workers.find(function (w) { return w.id === id; }) || { name: '?', skills: [] }; }

  // ---------- overview ----------
  function vOverview() {
    var act = data.workers.filter(function (w) { return w.status === 'active'; });
    var pend = data.workers.filter(function (w) { return w.status === 'pending'; });
    var openP = act.reduce(function (n, w) { return n + w.open; }, 0), late = act.reduce(function (n, w) { return n + w.late; }, 0);
    var today = data.routed.filter(function (r) { return Date.now() - Date.parse(r.at) < 86400000; }).length;
    var away = act.filter(function (w) { return w.away; }).length;
    var openRv = data.reviews.filter(function (r) { return r.status === 'open'; }).length;
    var dmN = data.dm ? (data.dm.unread || 0) : 0;
    var todo = [];
    if (pend.length) todo.push(['user', 'var(--ta-w)', pend.length + (pend.length === 1 ? ' person is' : ' people are') + ' waiting for approval', 'Check their skills and approve', 'data-jump="taApprove"']);
    if (late) todo.push(['clock', 'var(--ta-b)', late + (late === 1 ? ' piece is' : ' pieces are') + ' late', 'See who is on what', 'data-view="projects"']);
    if (openRv) todo.push(['star', 'var(--ta-bl)', openRv + (openRv === 1 ? ' review is' : ' reviews are') + ' open', 'Work checked before the client sees it', 'data-view="reviews"']);
    if (data.hrDrafts) todo.push(['shield', 'var(--ta-w)', data.hrDrafts + ' HR ' + (data.hrDrafts === 1 ? 'draft' : 'drafts') + ' to approve', 'Nothing is sent until you approve', 'data-view="hr"']);
    if (data.unassigned) todo.push(['inbox', '#ff9a90', data.unassigned + ' client ' + (data.unassigned === 1 ? 'message has' : 'messages have') + ' no one on it', 'Pick who handles it', 'data-view="feed"']);
    if (data.liveCalls) todo.push(['video', 'var(--ta-ok)', 'A team meeting is live', 'Join or read the captions', 'data-view="meet"']);
    if (dmN) todo.push(['chat', 'var(--ta-bl)', dmN + ' unread in team chats', 'Private and team chats', 'data-view="chat"']);
    var headline = late ? late + (late === 1 ? ' piece is running late' : ' pieces are running late') : todo.length ? todo.length + (todo.length === 1 ? ' thing needs you' : ' things need you') : 'Everything is on track';
    var maxOpen = Math.max(openP, 1);
    var kpi = function (ic, c, n, label, pct) { return '<div class="ta-kpi" style="--c:' + c + '"><i>' + svg(GI[ic], 16) + '</i><b>' + n + '</b><span>' + label + '</span><div class="ta-kpi__bar"><em style="width:' + Math.max(4, Math.min(100, pct)) + '%"></em></div></div>'; };
    var team = act.slice().sort(function (a, b) { return ((b.score && b.score.score) || 0) - ((a.score && a.score.score) || 0); });
    var top = '<div class="ta-hero"><div class="ta-hero__l"><span class="ta-kick">' + greet() + '</span><h3>' + headline + '</h3><p>' + act.length + (act.length === 1 ? ' person' : ' people') + ' active' + (away ? ', ' + away + ' away today' : '') + '. ' + openP + ' open ' + (openP === 1 ? 'piece' : 'pieces') + ', ' + today + ' client ' + (today === 1 ? 'message' : 'messages') + ' routed in the last 24 hours.</p>' +
      '<div class="ta-hero__act"><button type="button" class="ta-pill" data-jump="taInvite">' + svg(GI.plus, 15) + 'Invite someone</button><button type="button" class="ta-pill ta-pill--g" data-view="people">' + svg(GI.people, 15) + 'See people</button></div></div>' +
      '<div class="ta-kpis">' + kpi('people', 'var(--ta-ok)', act.length, 'Active people', act.length ? 100 * (act.length - away) / act.length : 0) + kpi('layers', 'var(--ta-bl)', openP, 'Open pieces', 100 * openP / Math.max(maxOpen, 30)) + kpi('clock', late ? 'var(--ta-b)' : 'var(--ta-ok)', late, 'Late pieces', openP ? 100 * late / openP : 0) + kpi('spark', '#ff9a90', today, 'Routed today', 100 * today / Math.max(today, 10)) + '</div></div>' +
      '<div class="ta-two ta-two--home"><div class="ta-card"><h3>Needs you</h3>' + (todo.length ? '<div class="ta-todo">' + todo.map(function (t) { return '<button type="button" class="ta-todo__i" ' + t[4] + ' style="--c:' + t[1] + '"><i>' + svg(GI[t[0]], 17) + '</i><span class="ta-grow"><b>' + t[2] + '</b><small>' + t[3] + '</small></span>' + svg(GI.arrow, 16) + '</button>'; }).join('') + '</div>' : '<div class="ta-allok">' + svg(GI.ok, 30) + '<b>Nothing needs you right now</b><span>The AI routes client messages and the team is on time.</span></div>') + '</div>' +
      '<div class="ta-card"><h3>The team</h3>' + (team.length ? '<div class="ta-strip">' + team.map(function (w) { var v = w.score && w.score.score != null ? w.score.score : null; var c = v == null ? 'rgba(255,255,255,.18)' : v >= 85 ? 'var(--ta-ok)' : v >= 65 ? 'var(--ta-w)' : 'var(--ta-b)'; return '<button type="button" data-view="people" title="' + esc(w.name) + '"><span class="ta-sav" style="--p:' + (v || 0) + ';--c:' + c + '">' + av(w.name, w.avatar) + (w.away ? '<i class="is-away"></i>' : w.late ? '<i class="is-late"></i>' : '<i></i>') + '</span><b class="ta-ell">' + esc(String(w.name).split(' ')[0]) + '</b><small>' + (v == null ? 'new' : v + ' score') + '</small></button>'; }).join('') + '</div>' : '<p class="ta-m">No one active yet. Invite someone to get started.</p>') + '</div></div>';
    return top + '<div class="ta-grid ta-grid--old"><div class="ta-stat"><b>' + act.length + '</b><span>Active people</span></div><div class="ta-stat"><b style="color:' + (pend.length ? 'var(--ta-w)' : 'inherit') + '">' + pend.length + '</b><span>Waiting for approval</span></div><div class="ta-stat"><b>' + openP + '</b><span>Open pieces</span></div><div class="ta-stat"><b style="color:' + (late ? 'var(--ta-b)' : 'inherit') + '">' + late + '</b><span>Late pieces</span></div><div class="ta-stat"><b>' + today + '</b><span>Messages routed today</span></div><div class="ta-stat"><b>' + away + '</b><span>Away today</span></div></div>' +
      (pend.length ? '<div class="ta-card" id="taApprove"><h3>Waiting for approval <span class="ta-dot">' + pend.length + '</span></h3><p class="ta-sub">They signed up with the team link. Check their skills, then approve.</p><div class="ta-list">' + pend.map(function (w) {
        return '<div class="ta-li">' + av(w.name, w.avatar) + '<div class="ta-grow" style="min-width:180px"><b>' + esc(w.name) + '</b><div class="ta-m">' + esc(w.email) + (w.phone ? ' · ' + esc(w.phone) : '') + ' · ' + ago(w.createdAt) + '</div><div class="ta-sk ta-sk--fold" style="margin-top:8px" data-skfor="' + w.id + '">' + data.skills.map(function (k) { return '<button type="button" data-sk="' + k.id + '" class="' + (w.skills.indexOf(k.id) >= 0 ? 'is-on' : '') + '">' + esc(k.role) + '</button>'; }).join('') + '<button type="button" class="ta-skmore" data-skmore>' + (w.skills.length ? 'Change skills' : 'Pick skills') + '</button></div></div>' +
          '<div class="ta-row"><button class="btn btn--primary btn--sm" data-approve="' + w.id + '">Approve</button><button class="btn btn--danger btn--sm" data-decline="' + w.id + '">Decline</button></div></div>';
      }).join('') + '</div></div>' : '') +
      '<div class="ta-two"><div class="ta-card"><h3>' + IC.link + ' Team link</h3><p class="ta-sub">Share this anywhere. People who join with it wait for your approval.</p><div class="ta-linkbox"><code>' + esc(data.joinUrl) + '</code><button class="btn btn--ghost btn--sm" data-copy="' + esc(data.joinUrl) + '">Copy</button></div><div class="ta-row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn btn--ghost btn--sm" data-newkey>Make a new link</button><span class="ta-m">The old link stops working.</span></div></div>' +
      '<div class="ta-card" id="taInvite"><h3>Personal invite</h3><p class="ta-sub">A one-person link. They join straight away, no approval needed. Works for 14 days.</p><form data-form="invite"><div class="ta-two" style="gap:8px"><input class="ta-in" name="name" placeholder="Name" required /><input class="ta-in" name="email" type="email" placeholder="Email (optional)" /></div><span class="ta-lab">Role</span><div class="ta-sk" id="taInvSk">' + data.skills.map(function (k) { return '<button type="button" data-sk="' + k.id + '">' + esc(k.role) + '</button>'; }).join('') + '</div>' +
      '<div class="ta-row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn btn--primary btn--sm" type="submit" name="send" value="0">Create link</button><button class="btn btn--ghost btn--sm" type="submit" name="send" value="1">Create and email it</button></div></form><div id="taInvOut"></div>' +
      (data.invites.length ? '<div class="ta-list" style="margin-top:12px">' + data.invites.map(function (i) { return '<div class="ta-li"><div class="ta-grow"><b>' + esc(i.name) + '</b> <span class="ta-m">' + esc(i.email || '') + ' · ' + esc(i.skills.map(roleName).join(', ') || 'any role') + ' · expires ' + ago(i.expiresAt).replace(' ago', '') + '</span></div><button class="btn btn--ghost btn--sm" data-delinv="' + i.id + '">Cancel</button></div>'; }).join('') + '</div>' : '') + '</div></div>' +
      '<div class="ta-card"><h3>' + IC.ai + ' Latest from the AI</h3><p class="ta-sub">Client messages it passed to the team, and who has acted on them.</p>' + feedList(data.routed.slice(0, 5)) + (data.routed.length > 5 ? '<button class="btn btn--ghost btn--sm" data-view="feed" style="margin-top:10px">See all</button>' : '') + '</div>';
  }

  // ---------- people ----------
  function ring(s) { var v = s && s.score != null ? s.score : null; var c = v == null ? 'rgba(255,255,255,.2)' : v >= 85 ? 'var(--ta-ok)' : v >= 65 ? 'var(--ta-w)' : 'var(--ta-b)'; return '<div class="ta-ring" style="--p:' + (v || 0) + ';--c:' + c + '"><b>' + (v == null ? '—' : v) + '</b></div>'; }
  function vPeople() {
    var list = data.workers.filter(function (w) { return w.status !== 'pending'; }).sort(function (a, b) { return (a.status === 'gone') - (b.status === 'gone') || ((b.score && b.score.score) || 0) - ((a.score && a.score.score) || 0); });
    if (!list.length) return '<div class="ta-card ta-empty">No one on the team yet. Share the team link or create a personal invite in Overview.</div>';
    return '<div class="ta-pc">' + list.map(function (w) {
      var s = w.score || {};
      var st = w.status === 'off' ? '<span class="ta-chip ta-chip--b">Paused</span>' : w.status === 'gone' ? '<span class="ta-chip">Left</span>' : w.away ? '<span class="ta-chip ta-chip--bl">' + esc(w.away.kind) + ' until ' + esc(w.away.until) + '</span>' : '<span class="ta-chip ta-chip--ok">Active</span>';
      return '<div class="ta-person"><div class="ta-row">' + av(w.name, w.avatar, 'ta-av--lg') + '<div class="ta-grow"><b style="font-size:15.5px">' + esc(w.name) + '</b><div class="ta-m ta-ell">' + esc(w.roles.join(' · ')) + '</div><div style="margin-top:5px" class="ta-row">' + st + (s.rank ? '<span class="ta-chip">#' + s.rank + ' of ' + s.of + '</span>' : '') + '</div></div>' + ring(s) + '</div>' +
        '<div class="ta-mini"><div><b>' + w.open + '</b><span>Open</span></div><div><b style="color:' + (w.late ? 'var(--ta-b)' : 'inherit') + '">' + w.late + '</b><span>Late</span></div><div><b>' + (s.points || 0) + '</b><span>Points</span></div><div><b>' + (s.done ? Math.round(100 * s.onTime / s.done) + '%' : '—') + '</b><span>On time</span></div></div>' +
        (s.parts ? '<div class="ta-m">Speed ' + s.parts.speed + ' · Quality ' + s.parts.quality + ' · Replies ' + s.parts.response + ' · Reliability ' + s.parts.reliability + '</div>' : '') +
        '<div class="ta-m">Last seen ' + ago(w.lastSeenAt) + ' · ' + (w.push ? w.push + ' device' + (w.push > 1 ? 's' : '') + ' with notifications' : 'no notifications yet') + (w.salary ? ' · salary ' + Number(w.salary).toLocaleString() + ' ' + esc(w.currency) : '') + '</div>' +
        (w.status !== 'gone' ? '<div class="ta-acts"><button class="btn btn--ghost btn--sm" data-edit="' + w.id + '">Edit</button>' + (w.status === 'active' ? '<button class="btn btn--ghost btn--sm" data-leave="' + w.id + '">Set leave</button>' : '') + '<button class="btn btn--ghost btn--sm" data-reset="' + w.id + '">Login link</button></div>' : '') + '</div>';
    }).join('') + '</div>' + leavesCard();
  }
  function leavesCard() {
    return '<div class="ta-card" style="margin-top:14px"><h3>Leave and holidays</h3><p class="ta-sub">Someone away is covered by a teammate with the same skill. Their clock and score pause.</p>' +
      (data.leaves.length ? '<div class="ta-list">' + data.leaves.map(function (l) { return '<div class="ta-li"><div class="ta-grow"><b>' + esc(l.name) + '</b> · ' + esc(l.kind) + ' <span class="ta-m">' + esc(l.from) + ' to ' + esc(l.until) + ' · set by ' + esc(l.by) + '</span><div class="ta-m">Cover: ' + esc(l.cover.map(function (c) { return c.name + ' for ' + c.skillName; }).join(', ') || 'no one with the same skill is free') + '</div></div><button class="btn btn--ghost btn--sm" data-unleave="' + l.id + '">Cancel</button></div>'; }).join('') + '</div>' : '<div class="ta-empty">No one is away.</div>') + '</div>';
  }

  // ---------- projects ----------
  function vProjects() {
    if (!data.projects.length) return '<div class="ta-card ta-empty">No live client projects. They show here once a client has a roadmap.</div>';
    var act = data.workers.filter(function (w) { return w.status === 'active'; });
    return '<p class="ta-m" style="margin:0 0 12px">Pick who works on each skill. One person can be on many projects, and many people can share one. Times come from the work itself (20 designs and 2 long videos get fair time); change any piece if you need to.</p>' +
      data.projects.map(function (p) {
        var open = !!openProj[p.id];
        var unassigned = p.skills.filter(function (s) { return !s.workers.length; }).length;
        var late = p.items.filter(function (i) { return i.late; }).length;
        return '<div class="ta-proj"><div class="ta-proj__h" data-proj="' + p.id + '">' + av(p.client, p.avatar, 'ta-av--c') + '<div class="ta-grow"><b>' + esc(p.client) + '</b> <span class="ta-m">· ' + esc(p.title) + '</span><div class="ta-row" style="margin-top:5px;flex-wrap:wrap;gap:5px">' +
          p.skills.map(function (s) { return '<span class="ta-chip ' + (s.workers.length ? (s.brief.ready ? 'ta-chip--ok' : 'ta-chip--w') : 'ta-chip--b') + '">' + esc(s.name) + ' · ' + (s.workers.length ? s.workers.map(function (id) { return worker(id).name.split(' ')[0]; }).join(', ') : 'no one') + '</span>'; }).join('') + (late ? '<span class="ta-chip ta-chip--b">' + late + ' late</span>' : '') + '</div></div>' +
          (unassigned ? '<span class="ta-chip ta-chip--b">' + unassigned + ' to assign</span>' : '') + '<span style="transform:rotate(' + (open ? 180 : 0) + 'deg);transition:transform .2s;color:var(--ta-m)">' + IC.chev + '</span></div>' +
          (open ? '<div class="ta-proj__b">' + p.skills.map(function (s) {
            var pool = act.filter(function (w) { return w.skills.indexOf(s.skill) >= 0; }); var others = act.filter(function (w) { return w.skills.indexOf(s.skill) < 0 && s.workers.indexOf(w.id) >= 0; });
            return '<div class="ta-skrow"><div><b>' + esc(s.name) + '</b><div class="ta-m">' + s.count + ' piece' + (s.count > 1 ? 's' : '') + '</div></div><div>' +
              '<div class="ta-who" data-assign="' + p.id + '" data-skill="' + s.skill + '">' + (pool.concat(others).length ? pool.concat(others).map(function (w) { return '<button type="button" data-w="' + w.id + '" class="' + (s.workers.indexOf(w.id) >= 0 ? 'is-on' : '') + '">' + av(w.name, w.avatar) + esc(w.name.split(' ')[0]) + (w.away ? ' (away)' : '') + '</button>'; }).join('') : '<span class="ta-m">No one on the team has this skill yet.</span>') + '</div>' +
              '<div style="margin-top:8px" class="ta-m">' + (s.brief.ready ? '<span class="ta-chip ta-chip--ok">' + IC.check + ' Brief complete</span> ' + (s.brief.manual ? 'marked by you · <button class="btn btn--ghost btn--sm" data-brief="' + p.id + '" data-skill="' + s.skill + '" data-ready="0">Undo</button>' : s.brief.readyAt ? 'since ' + ago(s.brief.readyAt) : 'from the request form')
                : '<span class="ta-chip ta-chip--w">Brief missing</span> ' + esc(s.brief.missing.join(', ')) + ' · <button class="btn btn--ghost btn--sm" data-brief="' + p.id + '" data-skill="' + s.skill + '" data-ready="1">Mark complete</button>') + '</div></div></div>';
          }).join('') +
            '<details style="margin-top:10px"><summary class="ta-m" style="cursor:pointer;font-weight:700">Pieces, people and time (' + p.items.length + ')</summary><div class="ta-scroll"><table class="ta-tbl"><thead><tr><th>Piece</th><th>Skill</th><th>Who (only this piece)</th><th>Effort h</th><th>Time allowed h</th><th>Due</th><th></th></tr></thead><tbody>' +
            p.items.map(function (i) {
              return '<tr data-item="' + i.id + '"><td><b>' + esc(i.title) + '</b><div class="ta-m">wk ' + i.week + ' · ' + esc(i.status) + '</div></td>' +
                '<td><select class="ta-in" data-f="skill"><option value="">Auto (' + esc(i.skillSet ? skillName(i.skillSet) : i.skillName) + ')</option>' + data.skills.map(function (k) { return '<option value="' + k.id + '"' + (i.skillSet === k.id ? ' selected' : '') + '>' + esc(k.name) + '</option>'; }).join('') + '</select></td>' +
                '<td><select class="ta-in" data-f="assignees"><option value="">Same as the skill</option>' + act.map(function (w) { return '<option value="' + w.id + '"' + (i.assignees.indexOf(w.id) >= 0 ? ' selected' : '') + '>' + esc(w.name) + '</option>'; }).join('') + '</select><div class="ta-m">' + esc(i.doers.map(function (id) { return worker(id).name.split(' ')[0]; }).join(', ') || 'no one') + '</div></td>' +
                '<td><input class="ta-in" data-f="stdH" type="number" min="0" step="0.5" placeholder="' + i.stdH + '" value="' + (i.stdSet || '') + '" /></td>' +
                '<td><input class="ta-in" data-f="allowH" type="number" min="0" step="1" placeholder="' + (i.allowedH || '') + '" value="' + (i.allowH || '') + '" /></td>' +
                '<td class="ta-m" style="white-space:nowrap">' + (i.submitAt ? '<span class="ta-chip ta-chip--ok">sent ' + ago(new Date(i.submitAt).toISOString()) + '</span>' : i.dueAt ? (i.late ? '<span class="ta-chip ta-chip--b">late</span> ' : '') + when(i.dueAt) : (i.briefReady ? '—' : 'waits for brief')) + '</td>' +
                '<td><button class="btn btn--ghost btn--sm" data-saveitem="' + i.id + '">Save</button></td></tr>';
            }).join('') + '</tbody></table></div><p class="ta-m">Leave a box empty to use the AI\'s time. A working day counts as ' + data.dayHours + ' hours of work.</p></details></div>' : '') + '</div>';
      }).join('');
  }

  // ---------- reviews ----------
  function vReviews() {
    var list = data.reviews;
    if (!list.length) return '<div class="ta-card ta-empty">No work in review. Workers send pieces here before they go to the client.</div>';
    return list.map(function (r) {
      var w = worker(r.by);
      return '<div class="ta-card"><div class="ta-row">' + av(r.byName, w.avatar) + '<div class="ta-grow"><b>' + esc(r.title) + '</b>' + (r.version > 1 ? ' <span class="ta-chip">v' + r.version + '</span>' : '') + '<div class="ta-m">' + esc(r.byName) + ' · ' + esc(r.client) + ' · ' + esc(r.skillName) + ' · ' + ago(r.at) + '</div></div>' + (r.status === 'open' ? '<span class="ta-chip ta-chip--r">In review</span>' : r.status === 'sent' ? '<span class="ta-chip ta-chip--ok">Sent by ' + esc(r.sentByName) + '</span>' : '<span class="ta-chip">' + esc(r.status) + '</span>') + '</div>' +
        (r.note ? '<p style="margin:10px 0;font-size:14px;line-height:1.5">' + linkify(r.note) + '</p>' : '') +
        '<div style="margin:10px 0;display:grid;gap:8px">' + (r.file && window.FDFiles ? FDFiles.bubble(r.file) : '') + (r.link ? '<a class="btn btn--ghost btn--sm" style="width:max-content" href="' + esc(r.link) + '" target="_blank" rel="noopener">' + IC.link + ' Open the work</a>' : '') + '</div>' +
        (r.comments.length ? '<div class="ta-list">' + r.comments.map(function (c) { return '<div class="ta-msg">' + (c.admin ? '<span class="ta-av ta-av--sm">FD</span>' : av(c.byName, worker(c.by).avatar, 'ta-av--sm')) + '<div class="ta-msg__b"><b>' + esc(c.admin ? 'You' : c.byName) + '</b>' + (c.hr ? ' <span class="ta-chip">HR · suggestion</span>' : '') + (c.ok ? ' <span class="ta-chip ta-chip--ok">' + IC.check + '</span>' : '') + ' ' + linkify(c.text) + ' <span class="ta-m">' + ago(c.at) + '</span></div></div>'; }).join('') + '</div>' : '') +
        (r.status === 'open' ? '<form data-form="rvc" data-id="' + r.id + '" class="ta-row" style="margin-top:10px"><input class="ta-in" name="text" placeholder="Comment as the admin" /><button class="btn btn--ghost btn--sm" type="submit">Comment</button></form><div class="ta-row" style="margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn btn--primary btn--sm" data-rvsend="' + r.id + '">Send to client now</button><span class="ta-m">You have the final say. Normally the maker sends it.</span></div>' : '') + '</div>';
    }).join('');
  }

  // ---------- AI routing feed ----------
  function feedList(list) {
    if (!list.length) return '<div class="ta-empty">Nothing yet. When a client writes, the AI works out which service and person it is for and passes it on.</div>';
    return '<div class="ta-feed">' + list.map(function (r) {
      var mood = /^Client is unhappy/.test(r.need) || r.mood === 'upset' ? 'up' : /^(Client is pleased|Good news)/.test(r.need) ? 'ok' : /^Client sent details/.test(r.need) ? 'in' : '';
      var m = String(r.need).match(/^([^:]{3,60}:)\s*([\s\S]*)$/);
      return '<div class="ta-fi' + (mood ? ' ta-fi--' + mood : '') + '"><div class="ta-row" style="flex-wrap:wrap;gap:6px"><b>' + esc(r.client) + '</b><span class="ta-m">· ' + esc(r.skillName) + (r.items.length ? ' · ' + esc(r.items.map(function (i) { return i.title; }).join(', ')) : '') + ' · ' + ago(r.at) + '</span>' + (r.urgent ? '<span class="ta-chip ta-chip--b">Urgent</span>' : '') + '</div>' +
        '<div class="ta-fi__n">' + (m ? '<b>' + esc(m[1]) + '</b> ' + linkify(m[2]) : linkify(r.need)) + '</div>' +
        '<div class="ta-row" style="flex-wrap:wrap;gap:6px">' + (r.targets.length ? r.targets.map(function (t) { return '<span class="ta-chip ' + (t.done ? 'ta-chip--ok' : 'ta-chip--w') + '">' + esc(t.name) + (t.done ? ' · ' + esc(t.how || 'done') : ' · waiting') + '</span>'; }).join('') : '<span class="ta-chip ta-chip--b">No one assigned for this</span>') +
        '<span class="ta-m" title="' + esc(r.why || '') + '">' + esc(r.why ? 'Why: ' + r.why : '') + '</span><select class="ta-in" data-reroute="' + r.id + '" style="width:auto;padding:5px 8px;font-size:12px;margin-left:auto"><option value="">Also send to…</option>' + data.workers.filter(function (w) { return w.status === 'active'; }).map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + '</option>'; }).join('') + '</select></div></div>';
    }).join('') + '</div>';
  }
  // ---------- workspaces (Task 45): project homes shared with chosen workers; full app at /workspaces/ ----------
  function drawWs(box) {
    if (!box) return;
    fetch('/api/ws', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!box.isConnected) return;
      var list = j.projects || [];
      var rows = list.map(function (p) {
        return '<a class="ta-ws" href="/workspaces/#' + esc(p.id) + '"><span class="ta-ws__art' + (p.template === 'same-script' ? '' : ' is-blank') + '" aria-hidden="true">' + (p.template === 'same-script' ? '<b>SAME</b><b>SCRIPT</b>' : svg(GI.layers, 20)) + '</span><span class="ta-ws__t"><b>' + esc(p.name) + '</b><small>' + p.files + ' files · ' + (p.shared ? 'shared with ' + p.shared + (p.shared === 1 ? ' person' : ' people') : 'only you') + (p.linkOn ? ' · AI link on' : '') + '</small></span>' + svg(GI.ext, 16) + '</a>';
      }).join('');
      box.innerHTML = '<div class="ta-card"><h3>' + svg(GI.layers, 18) + ' Workspaces</h3><p class="ta-sub">Project homes with folders, file versions, video players and a manifest. Only you can see them, plus the workers you pick in each one\'s Share tab.</p>' +
        (rows ? '<div class="ta-wsl">' + rows + '</div>' : '<p class="ta-sub">No workspaces yet.</p>') +
        '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><a class="ta-pill" href="/workspaces/">' + svg(GI.plus, 15) + (rows ? 'Open Workspaces' : 'Create the first workspace') + '</a></div></div>';
    }).catch(function () { box.innerHTML = '<div class="ta-card"><p class="ta-sub">Could not load workspaces. <a href="/workspaces/">Open Workspaces</a></p></div>'; });
  }
  function vFeed() { return '<div class="ta-card"><h3>' + IC.ai + ' AI routing</h3><p class="ta-sub">Every client message is read, split by service, and sent to the right person\'s own list with a clear "what is needed" line. You don\'t need to step in; use "Also send to" if it picked the wrong person.</p>' + feedList(data.routed) + '</div>'; }

  // ---------- team chat ----------
  // ---------- chats: the team chat plus private chats with anyone ----------
  // Task 54: group picture + files in the admin chats
  var cFile = null, cFor = '', cBusy = false;
  function groupAv(cls) { return data.groupAvatar ? '<span class="ta-av ' + (cls || '') + '"><img src="' + esc(data.groupAvatar) + '" alt="" loading="lazy" /></span>' : '<span class="ta-av ' + (cls || '') + '" style="background:linear-gradient(135deg,#e8322a,#8f1d17)">&#9673;</span>'; }
  function chipHtml(pct) { return cFile && cFor === chatSel && window.FDFiles ? FDFiles.chip(cFile, pct) : ''; }
  var ATT = '<button type="button" class="ta-attach" data-attach title="Send a document, photo or video" aria-label="Attach a document, photo or video"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg></button>';
  function pAv(p, cls) { return p.admin ? '<span class="ta-av ' + (cls || '') + '">FD</span>' : av(p.name, p.avatar, cls); }
  function vChat() {
    var dm = data.dm || { people: [], mine: [], waiting: [] };
    var teamUnread = 0;
    var list = '<button type="button" class="ta-ci' + (chatSel === 'team' ? ' is-on' : '') + '" data-dmsel="team">' + groupAv() + '<div class="ta-grow" style="min-width:0"><b>Team chat</b><div class="ta-m ta-ell">Everyone on the team</div></div></button>' +
      '<div class="ta-clabel">Private chats</div>' + dm.people.map(function (p) {
        var sub = p.last ? (p.last.mine ? 'You: ' : '') + p.last.text : (p.hr ? 'HR' : (p.roles || []).map(roleName).join(', '));
        return '<button type="button" class="ta-ci' + (chatSel === p.id ? ' is-on' : '') + '" data-dmsel="' + esc(p.id) + '">' + pAv(p) + '<div class="ta-grow" style="min-width:0"><b class="ta-ell">' + esc(p.name) + (p.hr ? ' <span class="ta-chip" style="padding:1px 6px;font-size:10px">HR</span>' : '') + (p.active ? '' : ' <span class="ta-m">(left)</span>') + '</b><div class="ta-m ta-ell">' + esc(sub || '') + '</div></div>' +
          (p.needs ? '<span class="ta-ci__ai" title="The AI found something you need to do">AI ' + p.needs + '</span>' : '') + (p.unread ? '<span class="ta-dot">' + p.unread + '</span>' : '') + '</button>';
      }).join('');
    var pane = chatSel === 'team' ? teamPane() : dmPane();
    var todo = (dm.mine || []).length ? '<div class="ta-card ta-dmtodo"><h3>From your private chats</h3><p class="ta-sub">The AI read your private chats. This is what people are waiting on you for.</p>' + dm.mine.slice(0, 5).map(function (n) { return '<div class="ta-need' + (n.late ? ' is-late' : '') + '"><b>For you</b><div class="ta-grow">' + esc(n.text) + '<div class="ta-m">' + esc(n.withName.split(' ')[0]) + ' · ' + esc(n.ago) + (n.tip ? ' · ' + esc(n.tip) : '') + '</div></div><button type="button" class="btn btn--ghost btn--sm" data-dmsel="' + esc(n.with) + '">Open</button></div>'; }).join('') + '</div>' : '';
    return todo + '<div class="ta-chats"><div class="ta-card ta-clist">' + list + '</div><div class="ta-card ta-cpane">' + pane + '</div></div>';
  }
  function teamPane() {
    return '<div class="ta-cbar">' + '<button type="button" class="ta-gav" data-gav title="Change the group picture" aria-label="Change the group picture">' + groupAv('ta-av--sm') + '<i aria-hidden="true"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></i></button><div class="ta-grow" style="min-width:0"><b>Team chat</b><div class="ta-m">Everyone on the team sees this</div></div><button type="button" class="btn btn--ghost btn--sm" data-gav>' + (data.groupAvatar ? 'Change picture' : 'Add group picture') + '</button>' + (data.groupAvatar ? '<button type="button" class="btn btn--ghost btn--sm" data-gavx title="Use the default picture">Remove</button>' : '') + (window.FDCall ? FDCall.buttons({ type: 'team' }) : '') + '</div><div id="taChatList" class="ta-cmsgs">' + (data.teamChat.length ? data.teamChat.map(function (m) {
      if (m.chatCall && window.FDCall) return FDCall.note(m, { type: 'team' });
      if (!m.who) return '<div class="ta-msg ta-msg--sys">' + esc(m.text) + ' · ' + ago(m.at) + '</div>';
      var w = worker(m.from);
      return '<div class="ta-msg">' + (m.from === 'admin' ? '<span class="ta-av ta-av--sm">FD</span>' : av(m.who, w.avatar, 'ta-av--sm')) + '<div class="ta-msg__b"><b>' + esc(m.from === 'admin' ? 'You (admin)' : m.who) + '</b> <span class="ta-m">' + ago(m.at) + '</span><br />' + linkify(m.text) + (m.file && window.FDFiles ? '<div style="margin-top:6px">' + FDFiles.bubble(m.file) + '</div>' : '') + (m.voiceUrl ? '<div style="margin-top:6px">' + (window.FDVoice ? FDVoice.bubble(m.voiceUrl, m.voiceSec) : '<audio controls preload="none" src="' + esc(m.voiceUrl) + '" style="height:34px;max-width:100%"></audio>') + '</div>' : '') + '</div></div>';
    }).join('') : '<div class="ta-empty">No messages yet.</div>') + '</div><div class="ta-chip" id="taChip">' + chipHtml() + '</div><form data-form="chat" class="ta-row ta-cform">' + ATT + '<input class="ta-in" name="text" placeholder="Message the whole team" autocomplete="off" /><button class="btn btn--primary btn--sm ta-sendbtn" type="submit">Send</button></form>';
  }
  function needBlock(nd) {
    if (!nd || (!nd.mine.length && !nd.waiting.length)) return '';
    return '<div class="ta-needs"><div class="ta-needs__h">What is needed</div>' + nd.mine.slice(0, 4).map(function (n) { return '<div class="ta-need' + (n.late ? ' is-late' : '') + '"><b>For you</b><div class="ta-grow">' + esc(n.text) + (n.tip ? '<div class="ta-m">' + esc(n.tip) + '</div>' : '') + '</div></div>'; }).join('') +
      nd.waiting.slice(0, 3).map(function (n) { return '<div class="ta-need is-wait' + (n.status === 'stuck' ? ' is-late' : '') + '"><b>' + (n.status === 'stuck' ? 'Stuck' : 'Waiting') + '</b><div class="ta-grow">' + esc(n.text) + (n.tip ? '<div class="ta-m">' + esc(n.tip) + '</div>' : '') + '</div></div>'; }).join('') + '</div>';
  }
  function dmPane() {
    var pp = ((data.dm && data.dm.people) || []).find(function (p) { return p.id === chatSel; }) || { name: '…' };
    if (!dmData || dmData.person.id !== chatSel) { loadDm(chatSel); return '<div class="ta-cbar">' + pAv(pp, 'ta-av--sm') + '<b>' + esc(pp.name) + '</b></div><div class="ta-cmsgs"><div class="ta-empty">Loading…</div></div>'; }
    var P = dmData.person;
    return '<div class="ta-cbar">' + pAv(P, 'ta-av--sm') + '<div class="ta-grow" style="min-width:0"><b>' + esc(P.name) + (P.hr ? ' <span class="ta-chip" style="padding:1px 6px;font-size:10px">HR</span>' : '') + '</b><div class="ta-m">&#128274; Private chat</div></div>' + (window.FDCall && P.active !== false ? FDCall.buttons({ type: 'dm', with: P.id }) : '') + '</div>' +
      '<div class="ta-cnote">Only you and ' + esc(P.name.split(' ')[0]) + ' see this chat. The FD AI reads it to help the work along and keep things respectful.</div>' + needBlock(dmData.needs) +
      '<div id="taDmList" class="ta-cmsgs">' + (dmData.messages.length ? dmData.messages.map(function (m) {
        if (m.chatCall && window.FDCall) return FDCall.note(m, { type: 'dm', with: P.id });
        return '<div class="ta-msg' + (m.mine ? ' ta-msg--me' : '') + '">' + (m.mine ? '' : pAv({ admin: m.admin, name: m.who, avatar: m.avatar }, 'ta-av--sm')) + '<div class="ta-msg__b"><b>' + esc(m.mine ? 'You' : m.who) + '</b> <span class="ta-m">' + ago(m.at) + '</span><br />' + linkify(m.text) + (m.file && window.FDFiles ? '<div style="margin-top:6px">' + FDFiles.bubble(m.file) + '</div>' : '') + (m.voiceUrl ? '<div style="margin-top:6px">' + (window.FDVoice ? FDVoice.bubble(m.voiceUrl, m.voiceSec) : '<audio controls preload="none" src="' + esc(m.voiceUrl) + '" style="height:34px;max-width:100%"></audio>') + '</div>' : '') + '</div></div>';
      }).join('') : '<div class="ta-empty">No messages yet. Say hello to ' + esc(P.name.split(' ')[0]) + '.</div>') + '</div>' +
      (P.active ? '<div class="ta-chip" id="taChip">' + chipHtml() + '</div><form data-form="dm" class="ta-row ta-cform">' + ATT + '<input class="ta-in" name="text" placeholder="Message ' + esc(P.name.split(' ')[0]) + '" autocomplete="off" /><button class="btn btn--primary btn--sm" type="submit">Send</button></form>' : '<div class="ta-cform ta-m">' + esc(P.name.split(' ')[0]) + ' is no longer on the team.</div>');
  }
  async function loadDm(pid, quiet) {
    try {
      var r = await api('/api/team-admin/dm/' + encodeURIComponent(pid));
      if (chatSel !== pid) return;
      var changed = !dmData || dmData.person.id !== pid || JSON.stringify(r.messages.map(function (m) { return m.id; })) !== JSON.stringify(dmData.messages.map(function (m) { return m.id; })) || JSON.stringify(r.needs) !== JSON.stringify(dmData.needs);
      dmData = r;
      var pp = ((data.dm && data.dm.people) || []).find(function (p) { return p.id === pid; }); if (pp && pp.unread) { data.dm.unread = Math.max(0, (data.dm.unread || 0) - pp.unread); pp.unread = 0; changed = true; }
      if (changed && !(quiet && panel.contains(document.activeElement) && document.activeElement.name === 'text' && document.activeElement.value)) { if (view === 'chat') draw(); }
      if (!dmTimer) dmTimer = setInterval(function () { if (!document.hidden && view === 'chat' && chatSel !== 'team') loadDm(chatSel, true); }, 8000);
    } catch (x) { if (!quiet) toast(x.message, true); }
  }
  function vPolicy() {
    return '<div class="ta-card"><h3>Employee policy</h3><p class="ta-sub">Version ' + esc(data.policy.version) + '. Every worker sees this in the app, and the AI answers questions from it.</p><div class="ta-pol">' + data.policy.sections.map(function (s, i) { return '<details' + (i === 0 ? ' open' : '') + '><summary>' + (i + 1) + '. ' + esc(s.title) + '</summary>' + s.body.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</details>'; }).join('') + '</div></div>';
  }

  // ---------- modals ----------
  function modal(html) {
    var m = document.createElement('div'); m.className = 'ta-modal'; m.innerHTML = '<div class="ta-modal__p"><button class="ta-x" type="button" data-x>&times;</button>' + html + '</div>';
    document.body.appendChild(m); m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-x]')) m.remove(); });
    return m;
  }
  function editWorker(id) {
    var w = worker(id), sel = w.skills.slice();
    var m = modal('<h3>' + esc(w.name) + '</h3><p class="ta-m">' + esc(w.email) + '</p><span class="ta-lab">Skills</span><div class="ta-sk" id="taEsk">' + data.skills.map(function (k) { return '<button type="button" data-sk="' + k.id + '" class="' + (sel.indexOf(k.id) >= 0 ? 'is-on' : '') + '">' + esc(k.role) + '</button>'; }).join('') + '</div>' +
      '<div class="ta-two" style="gap:8px"><div><span class="ta-lab">Monthly salary</span><input class="ta-in" id="taEsal" type="number" min="0" value="' + (w.salary || '') + '" placeholder="0" /></div><div><span class="ta-lab">Currency</span><select class="ta-in" id="taEcur">' + ['NGN', 'USD', 'GBP', 'EUR', 'AED'].map(function (c) { return '<option' + (w.currency === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></div></div>' +
      '<p class="ta-m" style="margin-top:8px">Salary is used for bonuses and raises later. Workers do not see other people\'s pay.</p>' +
      '<div class="ta-row" style="margin-top:16px;gap:8px;flex-wrap:wrap"><button class="btn btn--primary" id="taEsave">Save</button>' + (w.status === 'active' ? '<button class="btn btn--danger" id="taEoff">Pause account</button>' : w.status === 'off' ? '<button class="btn btn--ghost" id="taEon">Turn back on</button>' : '') + '</div>');
    $('#taEsk', m).onclick = function (e) { var b = e.target.closest('[data-sk]'); if (!b) return; var i = sel.indexOf(b.dataset.sk); if (i >= 0) sel.splice(i, 1); else sel.push(b.dataset.sk); b.classList.toggle('is-on', i < 0); };
    $('#taEsave', m).onclick = async function () { var r = await act('/api/team-admin/workers/' + id, { method: 'PUT', body: { skills: sel, salary: $('#taEsal', m).value, currency: $('#taEcur', m).value } }, 'Saved'); if (r) m.remove(); };
    var off = $('#taEoff', m); if (off) off.onclick = async function () { if (!confirm('Pause ' + w.name + '? They are logged out and cannot use the app until you turn them back on.')) return; var r = await act('/api/team-admin/workers/' + id, { method: 'PUT', body: { status: 'off' } }, 'Paused'); if (r) m.remove(); };
    var on = $('#taEon', m); if (on) on.onclick = async function () { var r = await act('/api/team-admin/workers/' + id, { method: 'PUT', body: { status: 'active' } }, 'Back on'); if (r) m.remove(); };
  }
  function leaveFor(id) {
    var w = worker(id); var today = new Date().toISOString().slice(0, 10);
    var m = modal('<h3>Leave for ' + esc(w.name) + '</h3><p class="ta-m">A teammate with the same skill and the lightest load covers their work. Their clock and score pause.</p>' +
      '<div class="ta-two" style="gap:8px"><div><span class="ta-lab">From</span><input class="ta-in" id="taLf" type="date" value="' + today + '" /></div><div><span class="ta-lab">Days</span><input class="ta-in" id="taLd" type="number" min="1" max="120" value="1" /></div></div>' +
      '<span class="ta-lab">Type</span><select class="ta-in" id="taLk"><option value="leave">Leave</option><option value="holiday">Holiday</option><option value="sick">Sick leave</option></select>' +
      '<span class="ta-lab">Note (optional)</span><input class="ta-in" id="taLn" /><div class="ta-row" style="margin-top:16px"><button class="btn btn--primary" id="taLs">Save and assign cover</button></div>');
    $('#taLs', m).onclick = async function () { var r = await act('/api/team-admin/leave', { method: 'POST', body: { workerId: id, from: $('#taLf', m).value, days: $('#taLd', m).value, kind: $('#taLk', m).value, note: $('#taLn', m).value } }, 'Leave saved'); if (r) { m.remove(); var l = r.leaves.find(function (x) { return x.workerId === id; }); if (l) toast(w.name.split(' ')[0] + ' is away until ' + l.until + '. Cover: ' + (l.cover.map(function (c) { return c.name; }).join(', ') || 'no one free')); } };
  }

  // ---------- events ----------
  async function onClick(e) {
    var b;
    if ((b = e.target.closest('[data-group]'))) { var G = GROUPS.filter(function (x) { return x[0] === b.dataset.group; })[0]; if (G) { view = lastSub[G[0]] || G[2][0]; draw(); window.scrollTo(0, 0); } return; }
    if ((b = e.target.closest('[data-refresh]'))) { b.classList.add('is-spin'); api('/api/team-admin').then(function (d) { data = d; draw(); toast('Up to date'); }).catch(function (er) { toast(er.message, true); }); return; }
    if ((b = e.target.closest('[data-jump]'))) { var el = document.getElementById(b.dataset.jump); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('ta-flash'); setTimeout(function () { el.classList.remove('ta-flash'); }, 1400); } return; }
    if ((b = e.target.closest('[data-view]'))) { view = b.dataset.view; draw(); window.scrollTo(0, 0); return; }
    if ((b = e.target.closest('[data-attach]'))) { if (!window.FDFiles || cBusy) return; FDFiles.pick(b, function (f) { cFile = f; cFor = chatSel; var cb = $('#taChip', panel); if (cb) cb.innerHTML = chipHtml(); var inp = panel.querySelector('.ta-cform .ta-in'); if (inp) inp.focus(); }, { onError: function (m) { toast(m, true); } }); return; }
    if (e.target.closest('[data-fdf-remove]')) { cFile = null; var cb2 = $('#taChip', panel); if (cb2) cb2.innerHTML = ''; return; }
    if ((b = e.target.closest('[data-gav]'))) {
      var gi = document.createElement('input'); gi.type = 'file'; gi.accept = 'image/png,image/jpeg,image/webp';
      gi.onchange = async function () {
        var f = gi.files && gi.files[0]; if (!f) return;
        if (!/\.(jpe?g|png|webp)$/i.test(f.name) && !/^image\/(png|jpeg|webp)$/.test(f.type)) return toast('Use a JPG, PNG or WEBP picture.', true);
        if (f.size > 10 * 1048576) return toast('That picture is over 10 MB. Use a smaller one.', true);
        toast('Uploading the group picture…');
        try { var up = await FDFiles.upload(f, { signUrl: '/api/portal-admin/upload-sign', localUrl: '/api/portal-admin/files' }); await act('/api/team-admin/group-avatar', { method: 'POST', body: { avatar: up.url } }, 'Group picture changed. The team sees it now.'); }
        catch (x) { toast(x.message, true); }
      };
      gi.click(); return;
    }
    if ((b = e.target.closest('[data-gavx]'))) { act('/api/team-admin/group-avatar', { method: 'POST', body: { avatar: '' } }, 'Group picture removed'); return; }
    if ((b = e.target.closest('[data-dmsel]'))) { chatSel = b.dataset.dmsel; if (!dmData || dmData.person.id !== chatSel) dmData = null; draw(); return; }
    if ((b = e.target.closest('[data-copy]'))) return copy(b.dataset.copy);
    if ((b = e.target.closest('[data-newkey]'))) { if (confirm('Make a new team link? The old one stops working.')) act('/api/team-admin/join-key', { method: 'POST' }, 'New link ready'); return; }
    if ((b = e.target.closest('.ta-sk [data-sk]')) && !e.target.closest('.ta-modal')) {
      b.classList.toggle('is-on'); return;
    }
    if ((b = e.target.closest('[data-approve]'))) { var box = panel.querySelector('[data-skfor="' + b.dataset.approve + '"]'); var sk = box ? Array.prototype.map.call(box.querySelectorAll('.is-on'), function (x) { return x.dataset.sk; }) : undefined; act('/api/team-admin/workers/' + b.dataset.approve + '/approve', { method: 'POST', body: { skills: sk } }, 'Approved. They can start now.'); return; }
    if ((b = e.target.closest('[data-decline]'))) { if (confirm('Decline this signup?')) act('/api/team-admin/workers/' + b.dataset.decline + '/decline', { method: 'POST' }, 'Declined'); return; }
    if ((b = e.target.closest('[data-delinv]'))) { act('/api/team-admin/invites/' + b.dataset.delinv, { method: 'DELETE' }, 'Invite cancelled'); return; }
    if ((b = e.target.closest('[data-edit]'))) return editWorker(b.dataset.edit);
    if ((b = e.target.closest('[data-leave]'))) return leaveFor(b.dataset.leave);
    if ((b = e.target.closest('[data-unleave]'))) { if (confirm('Cancel this leave?')) act('/api/team-admin/leave/' + b.dataset.unleave, { method: 'DELETE' }, 'Leave cancelled'); return; }
    if ((b = e.target.closest('[data-skmore]'))) { var fold = b.parentNode.classList.toggle('ta-sk--fold'); b.textContent = fold ? 'Change skills' : 'Done'; return; }
    if ((b = e.target.closest('[data-reset]'))) { try { var r = await api('/api/team-admin/workers/' + b.dataset.reset + '/reset-link', { method: 'POST' }); modal('<h3>Login link</h3><p class="ta-m">Send this to them. It lets them set a new password and works for 24 hours.</p><div class="ta-linkbox"><code>' + esc(r.url) + '</code><button class="btn btn--ghost btn--sm" data-copy2="' + esc(r.url) + '">Copy</button></div>').addEventListener('click', function (ev) { var c = ev.target.closest('[data-copy2]'); if (c) copy(c.dataset.copy2); }); } catch (x) { toast(x.message, true); } return; }
    if ((b = e.target.closest('[data-proj]'))) { openProj[b.dataset.proj] = !openProj[b.dataset.proj]; draw(); return; }
    if ((b = e.target.closest('.ta-who [data-w]'))) {
      var wrap = b.closest('[data-assign]'); b.classList.toggle('is-on');
      var ids = Array.prototype.map.call(wrap.querySelectorAll('.is-on'), function (x) { return x.dataset.w; });
      act('/api/team-admin/projects/' + wrap.dataset.assign + '/assign', { method: 'PUT', body: { skill: wrap.dataset.skill, workers: ids } }, ids.length ? 'Saved. They are told in the app.' : 'Saved');
      return;
    }
    if ((b = e.target.closest('[data-brief]'))) { act('/api/team-admin/projects/' + b.dataset.brief + '/brief', { method: 'POST', body: { skill: b.dataset.skill, ready: b.dataset.ready === '1' } }, b.dataset.ready === '1' ? 'Brief marked complete. The clock starts now.' : 'Undone'); return; }
    if ((b = e.target.closest('[data-saveitem]'))) {
      var tr = b.closest('tr'); var g = function (f) { return tr.querySelector('[data-f="' + f + '"]').value; };
      act('/api/team-admin/items/' + b.dataset.saveitem, { method: 'PUT', body: { skill: g('skill'), assignees: g('assignees') ? [g('assignees')] : [], stdH: g('stdH') || 0, allowH: g('allowH') || 0 } }, 'Saved');
      return;
    }
    if ((b = e.target.closest('[data-rvsend]'))) { if (confirm('Send this to the client now?')) act('/api/team-admin/reviews/' + b.dataset.rvsend + '/send', { method: 'POST' }, 'Sent to the client').then(load); return; }
  }
  function onChange(e) {
    var s = e.target.closest('[data-reroute]'); if (!s || !s.value) return;
    act('/api/team-admin/routed/' + s.dataset.reroute + '/reroute', { method: 'POST', body: { workers: [s.value] } }, 'Sent to ' + worker(s.value).name.split(' ')[0]);
  }
  async function onSubmit(e) {
    var f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
    var kind = f.dataset.form;
    if (kind === 'invite') {
      var send = e.submitter && e.submitter.value === '1';
      var sk = Array.prototype.map.call(f.querySelectorAll('#taInvSk .is-on'), function (x) { return x.dataset.sk; });
      try {
        var r = await api('/api/team-admin/invite', { method: 'POST', body: { name: f.name.value, email: f.email.value, skills: sk, send: send } });
        data = r; draw();
        var out = $('#taInvOut', panel); if (out) out.innerHTML = '<div class="ta-linkbox" style="margin-top:12px"><code>' + esc(r.url) + '</code><button class="btn btn--ghost btn--sm" data-copy="' + esc(r.url) + '">Copy</button></div><p class="ta-m" style="margin-top:6px">' + (send ? (r.emailed ? 'Emailed to them. ' : 'Could not email it, so copy the link and send it yourself. ') : '') + 'The link is shown once. Send it to them on WhatsApp or email.</p>';
      } catch (x) { toast(x.message, true); }
    }
    if (kind === 'rvc') { var t = f.text.value.trim(); if (t) act('/api/team-admin/reviews/' + f.dataset.id + '/comment', { method: 'POST', body: { text: t } }, 'Comment sent'); }
    if ((kind === 'chat' || kind === 'dm') && cBusy) return;
    var cf = cFile && cFor === chatSel ? cFile : null, up = null;
    var upFile = async function () {
      if (!cf) return null; cBusy = true;
      try { return await FDFiles.upload(cf, { signUrl: '/api/portal-admin/upload-sign', localUrl: '/api/portal-admin/files', onProgress: function (p) { var cb = $('#taChip', panel); if (cb) cb.innerHTML = chipHtml(p); } }); }
      finally { cBusy = false; }
    };
    if (kind === 'chat') {
      var c = f.text.value.trim(); if (!c && !cf) return; var sb = f.querySelector('[type=submit]'); sb.disabled = true;
      try { up = await upFile(); } catch (x) { toast(x.message, true); sb.disabled = false; return; }
      if (cf) cFile = null;
      if (await act('/api/team-admin/thread/team', { method: 'POST', body: { text: c, file: up } })) { var lc = $('#taChatList', panel); if (lc) lc.scrollTop = lc.scrollHeight; }
      else { if (cf) { cFile = cf; cFor = chatSel; var cb3 = $('#taChip', panel); if (cb3) cb3.innerHTML = chipHtml(); } var sb2 = panel.querySelector('[data-form=chat] [type=submit]'); if (sb2) sb2.disabled = false; }
    }
    if (kind === 'dm') {
      var t2 = f.text.value.trim(); if ((!t2 && !cf) || !dmData) return; var btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try { up = await upFile(); } catch (x) { toast(x.message, true); btn.disabled = false; return; }
      try { var r2 = await api('/api/team-admin/dm/' + encodeURIComponent(dmData.person.id), { method: 'POST', body: { text: t2, file: up } }); if (cf) cFile = null; dmData.messages.push(r2.message); dmData.needs = r2.needs; var pp = ((data.dm && data.dm.people) || []).find(function (p) { return p.id === dmData.person.id; }); if (pp) { pp.last = { mine: true, text: (t2 || (up ? 'Sent ' + (up.kind === 'image' ? 'a photo' : up.kind === 'video' ? 'a video' : 'a document') : '')).slice(0, 110) }; pp.lastAt = r2.message.at; } draw(); var inp = panel.querySelector('form[data-form="dm"] input'); if (inp) inp.focus(); }
      catch (x) { toast(x.message, true); btn.disabled = false; }
    }
  }

  window.FDTeamAdmin = { build: build, load: load, show: function (v) { if (v) view = v; build(); var b = document.querySelector('.dtab[data-tab="team"]'); if (b) b.click(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
