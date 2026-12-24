/* FD Look · lets clients and team members choose how their app looks:
   chat colour, chat pattern, bubble shape, message text size, chart colour, chart style,
   Enter-to-send on phones and calm mode. Choices apply at once, are kept on the device,
   and are saved to the person's account so they follow them to other phones and computers. */
(function () {
  'use strict';
  if (window.FDLook) return;
  var me = document.currentScript;
  var APP = (me && me.getAttribute('data-app')) || 'client';
  var KEY = 'fd-look-' + APP;
  var URL_SAVE = APP === 'team' ? '/api/team/look' : '/api/portal/look';
  var DEF = { chat: 'brand', pattern: 'none', shape: 'round', chart: 'brand', cstyle: 'smooth', text: 'md', calm: false, enter: false };
  // key, name, dark stop, bright stop, text colour on the bubble
  var PAL = [
    ['brand', 'Brand', null, null, null],
    ['ocean', 'Ocean', '#1d4ed8', '#3b82f6', '#fff'],
    ['violet', 'Violet', '#5b21b6', '#8b5cf6', '#fff'],
    ['emerald', 'Emerald', '#047857', '#10b981', '#fff'],
    ['teal', 'Teal', '#0f766e', '#2dd4bf', '#fff'],
    ['rose', 'Rose', '#9f1239', '#f43f5e', '#fff'],
    ['pink', 'Pink', '#9d174d', '#ec4899', '#fff'],
    ['sunset', 'Sunset', '#c2410c', '#fb923c', '#fff'],
    ['gold', 'Gold', '#c8900f', '#ffd84a', '#3b2600'],
    ['graphite', 'Graphite', '#334155', '#64748b', '#fff']
  ];
  var PATS = [['none', 'None'], ['dots', 'Dots'], ['grid', 'Grid'], ['diagonal', 'Lines'], ['waves', 'Waves'], ['bubbles', 'Bubbles'], ['confetti', 'Confetti'], ['doodle', 'Doodles'], ['hearts', 'Hearts']];
  var SHAPES = [['round', 'Round', 8], ['soft', 'Soft', 4], ['square', 'Square', 1.5]];
  var CSTY = [['smooth', 'Smooth'], ['solid', 'Solid'], ['striped', 'Striped'], ['glow', 'Glow']];
  var TXT = [['sm', 'Small', 12], ['md', 'Normal', 14], ['lg', 'Large', 16], ['xl', 'Huge', 18]];

  var cur = read();
  var root = null, saveT = 0, loggedIn = false, serverSeen = false;

  function read() { try { return clean(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { return clean({}); } }
  function clean(x) {
    var o = {}; x = x && typeof x === 'object' ? x : {};
    var ok = { chat: PAL, pattern: PATS, shape: SHAPES, chart: PAL, cstyle: CSTY, text: TXT };
    Object.keys(DEF).forEach(function (k) {
      if (ok[k]) o[k] = ok[k].some(function (r) { return r[0] === x[k]; }) ? x[k] : DEF[k];
      else o[k] = typeof x[k] === 'boolean' ? x[k] : DEF[k];
    });
    return o;
  }
  function pal(k) { for (var i = 0; i < PAL.length; i++) if (PAL[i][0] === k) return PAL[i]; return PAL[0]; }
  function name(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return ''; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- apply to the page ----------
  function apply() {
    var h = document.documentElement, st = h.style, c = pal(cur.chat), g = pal(cur.chart);
    if (c[2]) { h.setAttribute('data-lk-chatx', '1'); st.setProperty('--lk-c1', c[2]); st.setProperty('--lk-c2', c[3]); st.setProperty('--lk-ink', c[4]); }
    else { h.removeAttribute('data-lk-chatx'); st.removeProperty('--lk-c1'); st.removeProperty('--lk-c2'); st.removeProperty('--lk-ink'); }
    if (g[2]) { st.setProperty('--lk-x1', g[2]); st.setProperty('--lk-x2', g[3]); } else { st.removeProperty('--lk-x1'); st.removeProperty('--lk-x2'); }
    if (g[2] || cur.cstyle !== 'smooth') h.setAttribute('data-lk-chartx', '1'); else h.removeAttribute('data-lk-chartx');
    h.setAttribute('data-lk-pattern', cur.pattern);
    h.setAttribute('data-lk-shape', cur.shape);
    h.setAttribute('data-lk-text', cur.text);
    h.setAttribute('data-lk-cstyle', cur.cstyle);
    h.classList.toggle('lk-calm', !!cur.calm);
  }

  // ---------- save ----------
  function same(a, b) { return Object.keys(DEF).every(function (k) { return a[k] === b[k]; }); }
  function status(t, ok) { var s = root && root.querySelector('.lk__st'); if (s) { s.textContent = t; s.classList.toggle('is-ok', !!ok); } }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (_) {}
    clearTimeout(saveT); status('Saving…');
    saveT = setTimeout(push, 450);
  }
  function push() {
    if (!loggedIn) { status('Saved on this device', true); return; }
    fetch(URL_SAVE, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ look: cur }) })
      .then(function (r) { status(r.ok ? 'Saved to your account' : 'Saved on this device', true); })
      .catch(function () { status('Saved on this device', true); });
  }
  function set(k, v) { cur[k] = v; apply(); save(); render(); }

  // the app calls this once it knows who is logged in, with the look saved on their account
  function fromAccount(look) {
    loggedIn = true;
    if (serverSeen) return; serverSeen = true;
    if (look && typeof look === 'object' && Object.keys(look).length) {
      var nx = clean(look);
      if (!same(nx, cur)) { cur = nx; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (_) {} apply(); render(); }
    } else if (!same(cur, DEF)) push(); // first time on the account: keep what they picked on this device
  }

  // ---------- the sheet ----------
  var X = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  function swatches(k) {
    return '<div class="lk-sw" role="radiogroup">' + PAL.map(function (p) {
      var bg = p[2] ? 'linear-gradient(135deg,' + p[2] + ',' + p[3] + ')' : (k === 'chat' ? 'var(--lk-me-bg)' : 'linear-gradient(135deg,var(--lk-b1),var(--lk-b2))');
      var ck = p[0] === 'gold' || (p[0] === 'brand' && document.body.classList.contains('is-golden')) ? '#3b2600' : '#fff';
      return '<button type="button" role="radio" aria-checked="' + (cur[k] === p[0]) + '" aria-label="' + p[1] + '" data-lk="' + k + '" data-v="' + p[0] + '" class="' + (cur[k] === p[0] ? 'is-on' : '') + '" style="--sw:' + bg + ';--ck:' + ck + '"><span>' + p[1] + '</span></button>';
    }).join('') + '</div>';
  }
  function seg(k, list, inner) {
    return '<div class="lk-seg" role="radiogroup">' + list.map(function (r) {
      return '<button type="button" role="radio" aria-checked="' + (cur[k] === r[0]) + '" data-lk="' + k + '" data-v="' + r[0] + '" class="' + (cur[k] === r[0] ? 'is-on' : '') + '" title="' + r[1] + '">' + inner(r) + '</button>';
    }).join('') + '</div>';
  }
  function tg(k, title, sub) {
    return '<button type="button" class="lk-tg' + (cur[k] ? ' is-on' : '') + '" role="switch" aria-checked="' + !!cur[k] + '" data-lk="' + k + '" data-v="' + (!cur[k]) + '"><span><b>' + title + '</b><small>' + sub + '</small></span><i></i></button>';
  }
  function body() {
    var shapeCls = 'lk-shape--' + cur.shape;
    return '<div class="lk-pv ' + shapeCls + '">' +
        '<div class="lk-pv__chat lk-pt--' + cur.pattern + '"><div class="lk-pv__b lk-pv__b--them">' + (APP === 'team' ? 'Can you send the first cut by 3pm?' : 'Your first design is ready to view.') + '</div><div class="lk-pv__b lk-pv__b--me">' + (APP === 'team' ? 'Yes, sending it now.' : 'Love it, thank you!') + '</div><span class="lk-pv__t">Just now</span></div>' +
        '<div class="lk-pv__chart"><div class="lk-pv__ring" style="--p:72"><b>72%</b></div><div class="lk-pv__bars"><span><i style="height:40%"></i></span><span><i style="height:65%"></i></span><span><i style="height:50%"></i></span><span><i style="height:88%"></i></span><span><i style="height:72%"></i></span></div></div>' +
      '</div>' +
      '<div class="lk__sec"><h3>Chat colour <em>' + name(PAL, cur.chat) + '</em></h3>' + swatches('chat') + '</div>' +
      '<div class="lk__sec"><h3>Chat pattern <em>' + name(PATS, cur.pattern) + '</em></h3><div class="lk-pats">' + PATS.map(function (p) {
        return '<button type="button" data-lk="pattern" data-v="' + p[0] + '" class="lk-pt--' + p[0] + (cur.pattern === p[0] ? ' is-on' : '') + '" aria-pressed="' + (cur.pattern === p[0]) + '">' + p[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="lk__sec lk__two"><div><h3>Bubble shape</h3>' + seg('shape', SHAPES, function (r) { return '<span class="lk-shp" style="border-radius:' + r[2] + 'px ' + r[2] + 'px ' + (r[0] === 'square' ? 1 : 2) + 'px ' + r[2] + 'px"></span>'; }) + '</div>' +
        '<div><h3>Message text</h3>' + seg('text', TXT, function (r) { return '<span style="font-size:' + r[2] + 'px;font-weight:800">Aa</span>'; }) + '</div></div>' +
      '<div class="lk__sec"><h3>Chart colour <em>' + name(PAL, cur.chart) + '</em></h3>' + swatches('chart') + '</div>' +
      '<div class="lk__sec"><h3>Chart style <em>' + name(CSTY, cur.cstyle) + '</em></h3><div class="lk-cst">' + CSTY.map(function (c) {
        return '<button type="button" data-lk="cstyle" data-v="' + c[0] + '" class="lk-cs--' + c[0] + (cur.cstyle === c[0] ? ' is-on' : '') + '" aria-pressed="' + (cur.cstyle === c[0]) + '"><span class="lk-cs__ring" style="--p:68"></span><span class="lk-cs__bars"><i style="height:45%"></i><i style="height:80%"></i><i style="height:60%"></i><i style="height:100%"></i></span>' + c[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="lk__sec"><h3>More</h3>' +
        tg('enter', 'Enter key sends', 'On phones too. Use Shift + Enter for a new line.') +
        tg('calm', 'Calm mode', 'Fewer animations and movement.') +
      '</div>';
  }
  function render() {
    if (!root || root.hidden) return;
    var b = root.querySelector('.lk__body'), y = b.scrollTop;
    b.innerHTML = body(); b.scrollTop = y;
  }
  function open() {
    if (!root) {
      root = document.createElement('div'); root.className = 'lk'; root.hidden = true;
      root.innerHTML = '<div class="lk__scrim" data-lk-close></div><div class="lk__panel" role="dialog" aria-modal="true" aria-labelledby="lkTitle"><div class="lk__grab"></div>' +
        '<header class="lk__head"><div><h2 id="lkTitle">Appearance</h2><p>Make the app yours. Only you see these choices.</p></div><button type="button" class="lk__x" data-lk-close aria-label="Close">' + X + '</button></header>' +
        '<div class="lk__body"></div>' +
        '<footer class="lk__foot"><button type="button" class="lk__reset" data-lk-reset>Reset</button><span class="lk__st"></span><button type="button" class="lk__done" data-lk-close>Done</button></footer></div>';
      document.body.appendChild(root);
      root.addEventListener('click', function (e) {
        if (e.target.closest('[data-lk-close]')) { close(); return; }
        if (e.target.closest('[data-lk-reset]')) { cur = clean({}); apply(); save(); render(); return; }
        var b = e.target.closest('[data-lk]'); if (!b) return;
        var k = b.getAttribute('data-lk'), v = b.getAttribute('data-v');
        set(k, v === 'true' ? true : v === 'false' ? false : v);
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root && !root.hidden) close(); });
    }
    root.hidden = false; document.documentElement.style.overflow = 'hidden';
    status(loggedIn ? 'Changes save to your account' : 'Changes save on this device');
    render();
    var d = root.querySelector('.lk__done'); if (d) setTimeout(function () { try { d.focus({ preventScroll: true }); } catch (_) {} }, 50);
  }
  function close() { if (!root) return; root.hidden = true; document.documentElement.style.overflow = ''; }

  apply();
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-fd-look]'); if (t) { e.preventDefault(); open(); } });
  window.FDLook = {
    open: open, close: close, fromAccount: fromAccount,
    get: function () { return Object.assign({}, cur); },
    enterSends: function () { return !!cur.enter; }
  };
})();
