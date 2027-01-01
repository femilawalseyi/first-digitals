/* FD Team · liquid metal (Task 64 redesign)
   1) Light / dark switch (remembered on this device; first visit follows the phone's own setting).
   2) A live liquid-chrome surface (WebGL2, recipe from the uploaded "webgl-liquid-metal" skill, tinted brand red)
      inside the greeting card and behind the sign-in card. One canvas is reused and moved between screens.
      Pauses when the page is hidden or the card is off-screen, draws one still frame under Reduce Motion,
      and falls back to a plain brushed-chrome gradient when WebGL2 isn't there. */
(function () {
  'use strict';
  var KEY = 'fd-team-theme';
  var root = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#eef0f3' : '#0c0c0e');
    var b = document.getElementById('lmTheme'); if (b) { b.setAttribute('aria-label', t === 'light' ? 'Switch to dark look' : 'Switch to light look'); b.title = t === 'light' ? 'Dark look' : 'Light look'; }
    if (gl) { drawOnce = true; kick(); }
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
  var canvas, gl, prog, uRes, uT, uLight, raf = 0, visible = true, drawOnce = true, t0 = performance.now(), frozenT = 18.0;
  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;out vec4 o;uniform vec2 res;uniform float t;uniform float light;' +
    'float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}' +
    'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}' +
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*ns(p);p=p*2.02+3.1;a*=.5;}return v;}' +
    'float height(vec2 uv){float tt=t*.08;vec2 q=vec2(fbm(uv*1.5+tt),fbm(uv*1.5-tt+7.3));return fbm(uv*1.8+2.*q+vec2(0.,tt));}' +
    'void main(){vec2 uv=(gl_FragCoord.xy-.5*res)/res.y;float e=.0016;float h=height(uv),hx=height(uv+vec2(e,0)),hy=height(uv+vec2(0,e));' +
    'vec3 n=normalize(vec3((h-hx)/e,(h-hy)/e,1.));vec3 ld=normalize(vec3(.6*sin(t*.3),.5,.9));vec3 hv=normalize(ld+vec3(0,0,1));' +
    'float diff=clamp(dot(n,ld),0.,1.);float spec=pow(max(dot(n,hv),0.),80.);float fres=pow(1.-n.z,4.);' +
    'vec3 lo=mix(vec3(.05,.055,.07),vec3(.60,.63,.68),light);vec3 hi=mix(vec3(.55,.58,.66),vec3(.98,.98,1.),light);' +
    'vec3 chrome=mix(lo,hi,diff);' +
    'vec3 irid=.55+.45*cos(6.283*(h*1.4+fres*.6+t*.02+vec3(0.,.33,.66)));' +
    'vec3 col=chrome+irid*(fres*.6+.12)*mix(.55,.35,light)+spec*mix(1.,.8,light);' +
    'float hot=smoothstep(.55,1.,spec+fres*.5);col=mix(col,vec3(1.,.23,.16),hot*.45);' +
    'o=vec4(pow(clamp(col,0.,1.),vec3(.9)),1.);}';

  function setup() {
    canvas = document.createElement('canvas'); canvas.className = 'lm-canvas'; canvas.setAttribute('aria-hidden', 'true');
    try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    } catch (e) { gl = null; return false; }
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uRes = gl.getUniformLocation(prog, 'res'); uT = gl.getUniformLocation(prog, 't'); uLight = gl.getUniformLocation(prog, 'light');
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) { visible = es[0] && es[0].isIntersecting; kick(); });
    }
    document.addEventListener('visibilitychange', kick);
    return true;
  }
  var io = null;
  function frame(now) {
    raf = 0;
    if (!canvas.isConnected) return;
    var host = canvas.parentNode.classList.contains('tm-hero');
    var scale = Math.min(window.devicePixelRatio || 1, host ? 1.5 : 1) * (host ? 1 : .5); /* the full-screen one renders at half size */
    var w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uT, reduce ? frozenT : frozenT + (now - t0) / 1000);
    gl.uniform1f(uLight, current() === 'light' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawOnce = false;
    if (!reduce) kick();
  }
  function kick() {
    if (!gl || raf || !canvas || !canvas.isConnected) return;
    if (document.hidden || (!visible && !drawOnce)) return;
    if (reduce && !drawOnce) return;
    raf = requestAnimationFrame(frame);
  }
  function mount(host, cls) {
    if (!host) return;
    if (host.querySelector(':scope > .lm-canvas, :scope > .lm-static')) return;
    var veil = null;
    if (host.classList.contains('tm-hero')) { veil = document.createElement('div'); veil.className = 'lm-veil'; veil.setAttribute('aria-hidden', 'true'); }
    if (gl === undefined) { if (!setup()) gl = null; }
    if (!gl) {
      var st = document.createElement('div'); st.className = 'lm-canvas lm-static'; st.setAttribute('aria-hidden', 'true');
      host.insertBefore(st, host.firstChild); if (veil) host.insertBefore(veil, st.nextSibling); return;
    }
    host.insertBefore(canvas, host.firstChild); if (veil) host.insertBefore(veil, canvas.nextSibling);
    if (io) { io.disconnect(); io.observe(canvas); }
    visible = true; drawOnce = true; kick();
  }
  gl = undefined;
  function scan() {
    addButton();
    var hero = document.querySelector('#tmMain .tm-hero');
    var auth = document.querySelector('#tmMain .tm-auth');
    document.body.classList.toggle('lm-auth', !!auth && !hero);
    if (hero) mount(hero);
    else if (auth) mount(document.querySelector('.tm-bg'));
    else { /* another tab: take the full-screen backdrop away */
      var left = document.querySelector('.tm-bg > .lm-canvas'); if (left) left.parentNode.removeChild(left);
    }
  }
  function start() {
    scan();
    var main = document.getElementById('tmMain');
    if (main && 'MutationObserver' in window) new MutationObserver(scan).observe(main, { childList: true });
    window.addEventListener('resize', function () { drawOnce = true; kick(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
