/* FD Team · liquid metal (Task 64 redesign)
   1) Light / dark switch (remembered on this device; first visit follows the phone's own setting).
   2) Live liquid-chrome surfaces (WebGL2, recipe from the uploaded "webgl-liquid-metal" skill, tinted brand red):
      - the greeting card on Today, and behind the sign-in card (one canvas, moved between the two)
      - the phone tab bar (Today, Work, Chats, Reviews, AI): the whole bar is liquid metal, the chosen tab is a
        polished chrome drop. The app redraws the bar on every tab change, so the metal re-attaches itself.
      Each surface pauses when the page is hidden or it is off-screen / not shown, draws one still frame under
      Reduce Motion, and falls back to a plain brushed-chrome gradient when WebGL2 isn't there. */
(function () {
  'use strict';
  var KEY = 'fd-team-theme';
  var root = document.documentElement;
  var metals = [];
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#eef0f3' : '#0c0c0e');
    var b = document.getElementById('lmTheme'); if (b) { b.setAttribute('aria-label', t === 'light' ? 'Switch to dark look' : 'Switch to light look'); b.title = t === 'light' ? 'Dark look' : 'Light look'; }
    metals.forEach(function (x) { x.once = true; x.kick(); });
  }
  apply(saved() || (mq && mq.matches ? 'light' : 'dark'));
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!saved()) apply(e.matches ? 'light' : 'dark'); });
  window.FDTheme = { get: current, set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); }, toggle: function () { this.set(current() === 'light' ? 'dark' : 'light'); } };

  function addButton() {
    var top = document.querySelector('.tm-top'), right = document.getElementById('tmTopRight');
    if (!top || document.getElementById('lmTheme')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'lmTheme'; b.className = 'lm-theme';
    b.innerHTML = '<svg class="lm-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' +
      '<svg class="lm-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    b.onclick = function () { window.FDTheme.toggle(); };
    top.insertBefore(b, right);
    apply(current());
  }

  /* ---------------- liquid metal ---------------- */
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t0 = performance.now(), FROZEN = 18.0;
  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  /* zoom: size of the ripples. calm: 0 = full shine (greeting card), 1 = softer shine so tab labels stay readable */
  var FS = '#version 300 es\nprecision highp float;out vec4 o;uniform vec2 res;uniform float t;uniform float light;uniform float zoom;uniform float calm;' +
    'float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}' +
    'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}' +
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*ns(p);p=p*2.02+3.1;a*=mix(.5,.24,calm);}return v;}' +
    'float height(vec2 uv){float tt=t*.08;vec2 q=vec2(fbm(uv*1.5+tt),fbm(uv*1.5-tt+7.3));return fbm(uv*1.8+2.*q+vec2(0.,tt));}' +
    'void main(){vec2 uv=zoom*(gl_FragCoord.xy-.5*res)/res.y;float e=.0016;float h=height(uv),hx=height(uv+vec2(e,0)),hy=height(uv+vec2(0,e));' +
    'vec3 n=normalize(vec3((h-hx)/e,(h-hy)/e,1.));vec3 ld=normalize(vec3(.6*sin(t*.3),.5,.9));vec3 hv=normalize(ld+vec3(0,0,1));' +
    'float diff=clamp(dot(n,ld),0.,1.);diff=mix(diff,.5+.32*diff,calm*.7);float spec=pow(max(dot(n,hv),0.),mix(80.,18.,calm));float fres=pow(1.-n.z,4.);' +
    'vec3 lo=mix(vec3(.05,.055,.07),vec3(.60,.63,.68),light);vec3 hi=mix(vec3(.55,.58,.66),vec3(.98,.98,1.),light);' +
    'vec3 chrome=mix(lo,hi,diff);' +
    'vec3 irid=.55+.45*cos(6.283*(h*1.4+fres*.6+t*.02+vec3(0.,.33,.66)));' +
    'vec3 col=chrome+irid*(fres*.6+.12)*mix(.55,.35,light)*mix(1.,.55,calm)+spec*mix(1.,.8,light)*mix(1.,.28,calm);' +
    'float hot=smoothstep(.55,1.,spec+fres*.5);col=mix(col,vec3(1.,.23,.16),hot*mix(.45,0.,calm));' +
    'o=vec4(pow(clamp(col,0.,1.),vec3(.9)),1.);}';

  /* one independent metal surface. opts: cls, zoom, calm, scale(host) -> render scale */
  function Metal(opts) {
    var c = document.createElement('canvas'); c.className = opts.cls; c.setAttribute('aria-hidden', 'true');
    var g = null;
    try { g = c.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) { g = null; }
    if (!g) return null;
    function sh(type, src) { var s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; }
    var prog;
    try {
      prog = g.createProgram(); g.attachShader(prog, sh(g.VERTEX_SHADER, VS)); g.attachShader(prog, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error('link');
    } catch (e) { return null; }
    g.useProgram(prog);
    var buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    var loc = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    var u = { res: g.getUniformLocation(prog, 'res'), t: g.getUniformLocation(prog, 't'), light: g.getUniformLocation(prog, 'light'), zoom: g.getUniformLocation(prog, 'zoom'), calm: g.getUniformLocation(prog, 'calm') };
    var M = { canvas: c, raf: 0, vis: true, once: true, lost: false };
    c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); M.lost = true; cancelAnimationFrame(M.raf); M.raf = 0; });
    c.addEventListener('webglcontextrestored', function () { M.lost = false; M.once = true; M.kick(); });
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { M.vis = !!(es[0] && es[0].isIntersecting); M.kick(); }) : null;
    function frame(now) {
      M.raf = 0;
      if (!c.isConnected || M.lost) return;
      var scale = opts.scale(c.parentNode);
      var w = Math.max(1, Math.round(c.clientWidth * scale)), h = Math.max(1, Math.round(c.clientHeight * scale));
      if (w < 2 || h < 2) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      g.viewport(0, 0, w, h);
      g.uniform2f(u.res, w, h);
      g.uniform1f(u.t, reduce ? FROZEN : FROZEN + (now - t0) / 1000);
      g.uniform1f(u.light, current() === 'light' ? 1 : 0);
      g.uniform1f(u.zoom, opts.zoom);
      g.uniform1f(u.calm, opts.calm);
      g.drawArrays(g.TRIANGLES, 0, 3);
      M.once = false;
      if (!reduce) M.kick();
    }
    M.kick = function () {
      if (M.raf || M.lost || !c.isConnected) return;
      if (document.hidden || (!M.vis && !M.once)) return;
      if (reduce && !M.once) return;
      M.raf = requestAnimationFrame(frame);
    };
    M.place = function (host, before) {
      if (c.parentNode !== host) host.insertBefore(c, before || host.firstChild);
      if (io) { io.disconnect(); io.observe(c); }
      M.vis = true; M.once = true; M.kick();
    };
    metals.push(M);
    return M;
  }
  document.addEventListener('visibilitychange', function () { metals.forEach(function (m) { m.kick(); }); });
  window.addEventListener('resize', function () { metals.forEach(function (m) { m.once = true; m.kick(); }); });

  var dpr = function (cap) { return Math.min(window.devicePixelRatio || 1, cap); };
  var heroMetal, barMetal; /* undefined = not tried yet, null = no WebGL2 */
  function staticLayer(cls) { var d = document.createElement('div'); d.className = cls + ' lm-static'; d.setAttribute('aria-hidden', 'true'); return d; }

  /* greeting card / sign-in backdrop */
  function mountHero(host) {
    if (!host || host.querySelector(':scope > .lm-canvas')) return;
    var veil = null;
    if (host.classList.contains('tm-hero')) { veil = document.createElement('div'); veil.className = 'lm-veil'; veil.setAttribute('aria-hidden', 'true'); }
    if (heroMetal === undefined) heroMetal = Metal({ cls: 'lm-canvas', zoom: 1, calm: 0, scale: function (p) { return p && p.classList.contains('tm-hero') ? dpr(1.5) : .5; } });
    var layer;
    if (heroMetal) { heroMetal.place(host); layer = heroMetal.canvas; }
    else { layer = staticLayer('lm-canvas'); host.insertBefore(layer, host.firstChild); }
    if (veil) host.insertBefore(veil, layer.nextSibling);
  }

  /* phone tab bar: whole bar is liquid metal; re-attached after every redraw of the bar */
  function mountBar() {
    var bar = document.getElementById('tmBar');
    if (!bar || bar.hidden || !bar.querySelector('[data-tab]')) return;
    if (bar.querySelector(':scope > .lm-barmetal') && bar.querySelector(':scope > .lm-barveil')) return;
    if (barMetal === undefined) barMetal = Metal({ cls: 'lm-barmetal', zoom: .34, calm: 1, scale: function () { return .5; } });
    var layer = bar.querySelector(':scope > .lm-barmetal');
    if (!layer) {
      if (barMetal) { barMetal.place(bar); layer = barMetal.canvas; }
      else { layer = staticLayer('lm-barmetal'); bar.insertBefore(layer, bar.firstChild); }
    }
    if (!bar.querySelector(':scope > .lm-barveil')) { var v = document.createElement('div'); v.className = 'lm-barveil'; v.setAttribute('aria-hidden', 'true'); bar.insertBefore(v, layer.nextSibling); }
    bar.classList.add('lm-metalbar');
  }

  function scan() {
    addButton();
    var hero = document.querySelector('#tmMain .tm-hero');
    var auth = document.querySelector('#tmMain .tm-auth');
    document.body.classList.toggle('lm-auth', !!auth && !hero);
    if (hero) mountHero(hero);
    else if (auth) mountHero(document.querySelector('.tm-bg'));
    else { /* another tab: take the full-screen backdrop away */
      var left = document.querySelector('.tm-bg > .lm-canvas'); if (left) left.parentNode.removeChild(left);
    }
  }
  function start() {
    scan(); mountBar();
    var main = document.getElementById('tmMain'), bar = document.getElementById('tmBar');
    if ('MutationObserver' in window) {
      if (main) new MutationObserver(scan).observe(main, { childList: true });
      if (bar) new MutationObserver(mountBar).observe(bar, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
