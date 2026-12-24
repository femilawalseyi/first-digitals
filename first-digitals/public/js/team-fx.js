// FD Team animations: a happy one when work reaches the client (with your position),
// bonus/Dubai celebrations, and a gentle sad one with the reason when someone has to go.
// window.FDTeamFX.celebrate({ title, line, rank, of, kind }) / farewell({ title, line, letter, onClose })
(function () {
  'use strict';
  if (window.FDTeamFX) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css() {
    if (document.getElementById('fxCss')) return;
    var st = document.createElement('style'); st.id = 'fxCss';
    st.textContent = [
      '.fx{position:fixed;inset:0;z-index:2147483100;display:grid;place-items:center;padding:24px;font-family:Inter,system-ui,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}',
      '.fx canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
      '.fx--joy{background:radial-gradient(80% 70% at 50% 40%,rgba(120,10,20,.82),rgba(8,4,4,.92));animation:fxIn .35s ease-out}',
      '.fx--sad{background:linear-gradient(180deg,#14161a,#07080a);animation:fxIn 1.2s ease-out}',
      '@keyframes fxIn{from{opacity:0}to{opacity:1}}',
      '.fx__card{position:relative;z-index:2;width:min(420px,100%);text-align:center}',
      '.fx__medal{width:150px;height:150px;margin:0 auto 22px;position:relative;display:grid;place-items:center;animation:fxPop .9s cubic-bezier(.2,1.6,.4,1) both}',
      '@keyframes fxPop{0%{transform:scale(.2) rotate(-25deg);opacity:0}100%{transform:none;opacity:1}}',
      '.fx__medal::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,#ffd76a,#ff9b3d,#ff4d3d,#ffd76a);animation:fxSpin 6s linear infinite;filter:blur(.5px)}',
      '.fx__medal::after{content:"";position:absolute;inset:10px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#3a0a10,#160406)}',
      '@keyframes fxSpin{to{transform:rotate(360deg)}}',
      '.fx__medal b{position:relative;z-index:2;font-size:52px;font-weight:900;letter-spacing:-.04em;background:linear-gradient(180deg,#fff3c4,#ffc14d);-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.fx__medal small{position:absolute;z-index:2;bottom:30px;left:0;right:0;font-size:11px;font-weight:800;letter-spacing:.14em;color:#ffcf73}',
      '.fx__medal svg{position:relative;z-index:2}',
      '.fx__rays{position:absolute;inset:-60px;border-radius:50%;background:repeating-conic-gradient(rgba(255,210,110,.16) 0 8deg,transparent 8deg 22deg);animation:fxSpin 18s linear infinite;z-index:-1;mask:radial-gradient(circle,#000 30%,transparent 70%);-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%)}',
      '.fx h2{margin:0 0 8px;font-size:26px;line-height:1.2;letter-spacing:-.02em;animation:fxUp .6s .25s both}',
      '.fx p{margin:0 auto;max-width:360px;font-size:15.5px;line-height:1.55;color:rgba(255,255,255,.8);animation:fxUp .6s .4s both}',
      '.fx__rank{display:inline-flex;align-items:center;gap:8px;margin-top:16px;padding:9px 16px;border-radius:999px;background:rgba(255,207,115,.14);border:1px solid rgba(255,207,115,.35);color:#ffdf9a;font-weight:800;font-size:14px;animation:fxUp .6s .55s both}',
      '@keyframes fxUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
      '.fx__btn{margin-top:24px;height:46px;padding:0 26px;border-radius:999px;border:0;font:700 15px Inter,system-ui,sans-serif;cursor:pointer;animation:fxUp .6s .7s both}',
      '.fx--joy .fx__btn{background:linear-gradient(135deg,#ff4d3d,#c8102e);color:#fff;box-shadow:0 10px 30px rgba(200,16,46,.45)}',
      '.fx--sad .fx__btn{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.18)}',
      '.fx__sadface{width:120px;height:120px;margin:0 auto 24px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#2b3038,#16191e);display:grid;place-items:center;box-shadow:0 0 0 1px rgba(255,255,255,.06),0 30px 60px rgba(0,0,0,.5);animation:fxSink 2.4s ease-in-out infinite alternate}',
      '@keyframes fxSink{from{transform:translateY(-4px)}to{transform:translateY(6px)}}',
      '.fx__tear{animation:fxTear 2.6s ease-in infinite}',
      '@keyframes fxTear{0%,40%{transform:translateY(0);opacity:0}50%{opacity:1}100%{transform:translateY(26px);opacity:0}}',
      '.fx--sad h2{color:#e8ebf0;animation:fxUp 1s .5s both}',
      '.fx--sad p{color:rgba(225,230,238,.7);animation:fxUp 1s .9s both}',
      '.fx__reason{margin:18px auto 0;max-width:380px;text-align:left;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font-size:14px;line-height:1.55;color:#cfd5de;animation:fxUp 1s 1.2s both}',
      '.fx__reason b{display:block;font-size:11px;letter-spacing:.12em;color:#8b95a5;margin-bottom:6px}',
      '.fx__letter{margin-top:12px;max-height:30vh;overflow:auto;text-align:left;white-space:pre-wrap;font-size:13px;line-height:1.55;color:#aab3c0;padding:12px 14px;border-radius:12px;background:rgba(0,0,0,.25)}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function close(el, cb) { el.style.transition = 'opacity .35s'; el.style.opacity = '0'; setTimeout(function () { el.remove(); if (cb) cb(); }, 360); }

  // confetti + sparkles
  function burst(canvas, colors, count, gravity) {
    if (reduce) return function () {};
    var ctx = canvas.getContext('2d'); var dpr = Math.min(2, window.devicePixelRatio || 1);
    function size() { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
    size(); window.addEventListener('resize', size);
    var P = []; var W = function () { return canvas.width; }; var Hh = function () { return canvas.height; };
    function add(n, fromTop) {
      for (var i = 0; i < n; i++) {
        var a = fromTop ? Math.PI / 2 + (Math.random() - .5) * .6 : -Math.PI / 2 + (Math.random() - .5) * 1.6;
        var sp = (fromTop ? 2 + Math.random() * 3 : 9 + Math.random() * 10) * dpr;
        P.push({ x: fromTop ? Math.random() * W() : W() / 2 + (Math.random() - .5) * 120 * dpr, y: fromTop ? -20 : Hh() * .55, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (4 + Math.random() * 6) * dpr, rot: Math.random() * 6, vr: (Math.random() - .5) * .3, c: colors[i % colors.length], shape: Math.random() < .3 ? 1 : 0, life: 0 });
      }
    }
    add(count, false); var t0 = performance.now(); var raf;
    function tick(t) {
      ctx.clearRect(0, 0, W(), Hh());
      if (t - t0 < 2400 && Math.random() < .35) add(3, true);
      P.forEach(function (p) { p.vy += gravity * dpr; p.vx *= .99; p.vy *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life++;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - p.life / 260);
        if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.r * .55, 0, 7); ctx.fill(); } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore(); });
      P = P.filter(function (p) { return p.y < Hh() + 40 && p.life < 260; });
      if (P.length || t - t0 < 2400) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return function () { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }
  // slow grey leaves / rain for goodbyes
  function drift(canvas) {
    if (reduce) return function () {};
    var ctx = canvas.getContext('2d'); var dpr = Math.min(2, window.devicePixelRatio || 1);
    function size() { canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; }
    size(); window.addEventListener('resize', size);
    var P = []; for (var i = 0; i < 46; i++) P.push({ x: Math.random(), y: Math.random(), s: .4 + Math.random() * .9, sw: Math.random() * 6, rain: Math.random() < .55 });
    var raf;
    function tick(t) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      P.forEach(function (p) {
        p.y += (p.rain ? .006 : .0016) * p.s; if (p.y > 1.05) { p.y = -.05; p.x = Math.random(); }
        var x = (p.x + (p.rain ? 0 : Math.sin(t / 1400 + p.sw) * .02)) * canvas.width; var y = p.y * canvas.height;
        ctx.globalAlpha = p.rain ? .22 : .35;
        if (p.rain) { ctx.strokeStyle = '#8fa0b8'; ctx.lineWidth = 1.2 * dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2 * dpr, y + 14 * dpr * p.s); ctx.stroke(); }
        else { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t / 900 + p.sw)); ctx.fillStyle = '#6c7686'; ctx.beginPath(); ctx.ellipse(0, 0, 7 * dpr * p.s, 3.2 * dpr * p.s, 0, 0, 7); ctx.fill(); ctx.restore(); }
      });
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return function () { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (_) {} }

  function celebrate(o) {
    o = o || {}; css();
    var kind = o.kind || 'done';
    var el = document.createElement('div'); el.className = 'fx fx--joy'; el.setAttribute('role', 'dialog');
    var medal = kind === 'dubai'
      ? '<svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="#ffd76a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg><small>DUBAI</small>'
      : kind === 'bonus' ? '<b>%</b><small>REWARD</small>'
        : o.rank ? '<b>#' + esc(o.rank) + '</b><small>OF ' + esc(o.of || '') + '</small>'
          : '<svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="#ffd76a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    el.innerHTML = '<canvas></canvas><div class="fx__card"><div class="fx__medal"><span class="fx__rays"></span>' + medal + '</div>' +
      '<h2>' + esc(o.title || 'Well done!') + '</h2><p>' + esc(o.line || '') + '</p>' +
      (o.rank && kind === 'done' ? '<div class="fx__rank">You are #' + esc(o.rank) + ' of ' + esc(o.of) + ' this month</div>' : '') +
      '<div><button class="fx__btn" type="button">' + esc(o.button || 'Keep going') + '</button></div></div>';
    document.body.appendChild(el);
    var stop = burst(el.querySelector('canvas'), kind === 'dubai' ? ['#ffd76a', '#ffffff', '#ff9b3d', '#5ad1ff'] : ['#ff4d3d', '#ffd76a', '#ffffff', '#ff9b3d', '#c8102e'], kind === 'dubai' ? 220 : 150, .18);
    vibrate([30, 40, 30]);
    var done = function () { stop(); close(el, o.onClose); };
    el.querySelector('.fx__btn').onclick = done;
    el.addEventListener('click', function (e) { if (e.target === el) done(); });
    if (o.auto) setTimeout(done, o.auto);
    return el;
  }
  function farewell(o) {
    o = o || {}; css();
    var el = document.createElement('div'); el.className = 'fx fx--sad'; el.setAttribute('role', 'dialog');
    el.innerHTML = '<canvas></canvas><div class="fx__card"><div class="fx__sadface"><svg viewBox="0 0 64 64" width="74" height="74" fill="none" stroke="#c3cad5" stroke-width="2.6" stroke-linecap="round"><circle cx="22" cy="26" r="2.6" fill="#c3cad5"/><circle cx="42" cy="26" r="2.6" fill="#c3cad5"/><path d="M20 46c3.6-4.4 7.6-6.4 12-6.4S40.4 41.6 44 46"/><path class="fx__tear" d="M22 32c-1.6 2.6-2.4 4.2-2.4 5.2a2.4 2.4 0 0 0 4.8 0c0-1-.8-2.6-2.4-5.2z" fill="#7fb2ff" stroke="none"/></svg></div>' +
      '<h2>' + esc(o.title || 'Goodbye') + '</h2><p>' + esc(o.sub || 'Your time with the First Digitals team has ended.') + '</p>' +
      (o.line ? '<div class="fx__reason"><b>THE REASON</b>' + esc(o.line) + '</div>' : '') +
      (o.letter ? '<div class="fx__letter">' + esc(o.letter) + '</div>' : '') +
      '<div><button class="fx__btn" type="button">' + esc(o.button || 'Close') + '</button></div></div>';
    document.body.appendChild(el);
    var stop = drift(el.querySelector('canvas'));
    vibrate(120);
    el.querySelector('.fx__btn').onclick = function () { stop(); close(el, o.onClose); };
    return el;
  }
  window.FDTeamFX = { celebrate: celebrate, farewell: farewell };
})();
