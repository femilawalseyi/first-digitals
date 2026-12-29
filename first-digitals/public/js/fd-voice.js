/* First Digitals · voice notes (Task 57), the same in every chat (admin, team, client).
     FDVoice.attach(form, { upload(file) -> Promise<url>, send(url, sec) -> Promise })
       adds a microphone button to a message box. Tap it to record, tap stop, listen back, then send or delete.
     FDVoice.bubble(url, sec)
       a WhatsApp-style player for a voice note in the chat: play button, waveform, time. */
(function () {
  'use strict';
  if (window.FDVoice) return;
  var MAX = 300; // 5 minutes
  var I = {
    mic: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/></svg>'
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function css() {
    if (document.getElementById('fdvCss')) return;
    var st = document.createElement('style'); st.id = 'fdvCss';
    st.textContent = [
      '.fdv-mic{flex:none;width:42px;height:42px;border-radius:50%;border:0;background:transparent;color:inherit;display:inline-grid;place-items:center;cursor:pointer;opacity:.85;transition:background .15s,opacity .15s,transform .12s}',
      '.fdv-mic:hover{background:rgba(255,255,255,.08);opacity:1}.fdv-mic:active{transform:scale(.92)}',
      '.fdv-host{position:relative}',
      '.fdv-rec{position:absolute;inset:0;z-index:5;display:flex;align-items:center;gap:8px;padding:0 6px;background:var(--fdv-bg,#14100e);border-radius:inherit;animation:fdvIn .18s ease-out}',
      '@keyframes fdvIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}',
      '.fdv-rec__b{flex:none;width:42px;height:42px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;background:rgba(255,255,255,.08);transition:transform .12s,filter .15s}',
      '.fdv-rec__b:active{transform:scale(.92)}.fdv-rec__b--stop{background:#e5261d}.fdv-rec__b--send{background:linear-gradient(135deg,#7e1410 0%,#c81e1e 55%,#ff2d1e 100%)}.fdv-rec__b:hover{filter:brightness(1.1)}.fdv-rec__b[disabled]{opacity:.5;pointer-events:none}',
      '.fdv-rec__mid{flex:1;min-width:0;height:44px;display:flex;align-items:center;gap:10px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);color:#f6f0e7;font:600 14px/1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums}',
      '.fdv-rec__dot{width:10px;height:10px;border-radius:50%;background:#ff3b2f;flex:none;animation:fdvBlink 1s infinite}@keyframes fdvBlink{50%{opacity:.25}}',
      '.fdv-rec__lvl{flex:1;min-width:0;height:26px;display:flex;align-items:center;gap:2px;overflow:hidden;justify-content:flex-end}.fdv-rec__lvl i{flex:none;width:3px;border-radius:2px;background:rgba(255,255,255,.55)}',
      '.fdv-rec__hint{font-weight:500;color:#a89e90;font-size:12.5px;white-space:nowrap}',
      '.fdv-rec__mid .fdv{flex:1;padding:0;background:none;border:0;min-width:0}',
      // the player bubble
      '.fdv{display:flex;align-items:center;gap:10px;min-width:210px;max-width:290px;padding:2px 0;color:inherit;font:600 12px/1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums}',
      '.fdv__p{flex:none;width:36px;height:36px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;background:rgba(255,255,255,.16);color:inherit;transition:transform .12s}.fdv__p:active{transform:scale(.9)}',
      '.fdv__w{flex:1;min-width:0;height:30px;display:flex;align-items:center;gap:2px;cursor:pointer;touch-action:none}',
      '.fdv__w i{flex:1;min-width:2px;max-width:4px;border-radius:2px;background:currentColor;opacity:.35;transition:opacity .1s}.fdv__w i.on{opacity:1}',
      '.fdv__t{flex:none;min-width:30px;text-align:right;opacity:.8}',
      '.fdv.is-loading .fdv__p{animation:fdvBlink 1s infinite}'
    ].join('\n');
    document.head.appendChild(st);
  }

  // ---------- the player ----------
  function bars(seed, n) { // the same "waveform" every time for the same note
    var h = 0, out = []; for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    for (var k = 0; k < n; k++) { h = (h * 1103515245 + 12345) >>> 0; var v = (h >>> 16) / 65535; var env = Math.sin(Math.PI * (k + 0.5) / n) * 0.5 + 0.5; out.push(Math.round(18 + 82 * v * env)); }
    return out;
  }
  function bubble(url, sec) {
    if (!url) return '';
    css();
    return '<div class="fdv" data-fdv="' + esc(url) + '" data-sec="' + (Math.round(sec) || 0) + '"><button type="button" class="fdv__p" aria-label="Play voice note">' + I.play + '</button>' +
      '<div class="fdv__w" aria-hidden="true">' + bars(String(url), 32).map(function (v) { return '<i style="height:' + v + '%"></i>'; }).join('') + '</div><span class="fdv__t">' + (sec ? mmss(sec) : '0:00') + '</span></div>';
  }
  var cur = { el: null, audio: null, raf: 0 };
  function paint(el, frac) { var b = el.querySelectorAll('.fdv__w i'); var on = Math.round(frac * b.length); for (var i = 0; i < b.length; i++) b[i].classList.toggle('on', i < on); }
  function stopCur() {
    if (!cur.el) return;
    try { cur.audio.pause(); } catch (_) {}
    cancelAnimationFrame(cur.raf); var el = cur.el; cur.el = null;
    el.querySelector('.fdv__p').innerHTML = I.play; el.querySelector('.fdv__p').setAttribute('aria-label', 'Play voice note'); el.classList.remove('is-loading');
  }
  function play(el, at) {
    if (cur.el === el && cur.audio && !cur.audio.paused && at == null) { stopCur(); return; }
    if (cur.el !== el) stopCur();
    var a = el._fdvA; if (!a) { a = el._fdvA = new Audio(); a.preload = 'auto'; a.src = el.dataset.fdv; }
    var total = function () { return isFinite(a.duration) && a.duration > 0 ? a.duration : (Number(el.dataset.sec) || 0); };
    var t = el.querySelector('.fdv__t');
    if (at != null) { var go = function () { try { a.currentTime = at * total(); } catch (_) {} }; if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true }); }
    cur.el = el; cur.audio = a; el.classList.add('is-loading');
    var p = el.querySelector('.fdv__p'); p.innerHTML = I.pause; p.setAttribute('aria-label', 'Pause voice note');
    a.onplaying = function () { el.classList.remove('is-loading'); };
    a.onended = function () { paint(el, 0); t.textContent = mmss(total()); stopCur(); };
    a.onerror = function () { el.classList.remove('is-loading'); t.textContent = '!'; stopCur(); };
    var tick = function () { if (cur.el !== el) return; var d = total(); if (d) { paint(el, a.currentTime / d); t.textContent = mmss(a.currentTime || 0); } cur.raf = requestAnimationFrame(tick); };
    a.play().then(tick).catch(function () { stopCur(); });
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('.fdv[data-fdv]'); if (!el) return;
    e.preventDefault(); e.stopPropagation();
    var w = e.target.closest('.fdv__w');
    if (w) { var r = w.getBoundingClientRect(); var f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); paint(el, f); play(el, f); return; }
    play(el);
  }, true);

  // ---------- the recorder ----------
  function attach(form, o) {
    if (!form || form._fdv) return; css();
    var CAN = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    if (!CAN) return;
    form._fdv = true; form.classList.add('fdv-host');
    var mic = document.createElement('button'); mic.type = 'button'; mic.className = 'fdv-mic ' + (o.micClass || ''); mic.setAttribute('aria-label', 'Record a voice note'); mic.title = 'Record a voice note'; mic.innerHTML = I.mic;
    var sendBtn = form.querySelector('[type="submit"]');
    if (o.before) form.insertBefore(mic, o.before); else if (sendBtn) sendBtn.parentNode.insertBefore(mic, sendBtn); else form.appendChild(mic);
    var R = null;
    mic.addEventListener('click', start);
    function ui(html) { var box = form.querySelector('.fdv-rec'); if (!box) { box = document.createElement('div'); box.className = 'fdv-rec'; form.appendChild(box); } box.innerHTML = html; return box; }
    function close() { var box = form.querySelector('.fdv-rec'); if (box) box.remove(); if (R && R.url) URL.revokeObjectURL(R.url); R = null; }
    async function start() {
      if (R) return;
      var stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (_) { (o.toast || alert)('Please allow the microphone to record a voice note.'); return; }
      var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      var mime = types.filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0] || '';
      var mr; try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); } catch (_) { mr = new MediaRecorder(stream); }
      R = { stream: stream, mr: mr, chunks: [], t0: Date.now(), sec: 0, mime: mr.mimeType || mime || 'audio/webm' };
      mr.ondataavailable = function (e) { if (e.data && e.data.size) R.chunks.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); }); clearInterval(R.timer); cancelAnimationFrame(R.raf); try { R.ac && R.ac.close(); } catch (_) {}
        if (R.cancel) { close(); return; }
        R.blob = new Blob(R.chunks, { type: R.mime.split(';')[0] }); R.url = URL.createObjectURL(R.blob);
        var box = ui('<button type="button" class="fdv-rec__b" data-v="del" aria-label="Delete voice note" title="Delete">' + I.trash + '</button>' +
          '<div class="fdv-rec__mid">' + bubble(R.url, R.sec) + '</div>' +
          '<button type="button" class="fdv-rec__b fdv-rec__b--send" data-v="send" aria-label="Send voice note" title="Send">' + I.send + '</button>');
        box.querySelector('[data-v="del"]').onclick = close;
        box.querySelector('[data-v="send"]').onclick = send;
      };
      mr.start(250);
      var box = ui('<button type="button" class="fdv-rec__b" data-v="cancel" aria-label="Cancel" title="Cancel">' + I.trash + '</button>' +
        '<div class="fdv-rec__mid"><span class="fdv-rec__dot"></span><span class="fdv-rec__time">0:00</span><span class="fdv-rec__lvl"></span><span class="fdv-rec__hint">Recording</span></div>' +
        '<button type="button" class="fdv-rec__b fdv-rec__b--stop" data-v="stop" aria-label="Stop recording" title="Stop">' + I.stop + '</button>');
      box.querySelector('[data-v="cancel"]').onclick = function () { R.cancel = true; if (R.mr.state !== 'inactive') R.mr.stop(); };
      box.querySelector('[data-v="stop"]').onclick = function () { if (R.mr.state !== 'inactive') R.mr.stop(); };
      R.timer = setInterval(function () { R.sec = Math.floor((Date.now() - R.t0) / 1000); var t = form.querySelector('.fdv-rec__time'); if (t) t.textContent = mmss(R.sec); if (R.sec >= MAX && R.mr.state !== 'inactive') R.mr.stop(); }, 250);
      // a live level meter, so you can see it is hearing you
      try {
        var ac = R.ac = new (window.AudioContext || window.webkitAudioContext)(); var an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an);
        var buf = new Uint8Array(an.frequencyBinCount), lvl = form.querySelector('.fdv-rec__lvl'), last = 0;
        var draw = function (ts) {
          if (!R || R.blob) return;
          if (ts - last > 90) {
            last = ts; an.getByteTimeDomainData(buf); var m = 0; for (var i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128));
            var b = document.createElement('i'); b.style.height = Math.max(8, Math.min(100, m * 1.6)) + '%'; lvl.appendChild(b); while (lvl.children.length > 60) lvl.removeChild(lvl.firstChild);
          }
          R.raf = requestAnimationFrame(draw);
        };
        R.raf = requestAnimationFrame(draw);
      } catch (_) {}
    }
    async function send() {
      if (!R || !R.blob || R.sending) return;
      R.sending = true; var box = form.querySelector('.fdv-rec'); box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      try {
        var ext = /mp4/.test(R.mime) ? 'm4a' : /ogg/.test(R.mime) ? 'ogg' : 'webm';
        var file = new File([R.blob], 'voice-note.' + ext, { type: R.mime.split(';')[0] });
        var url = await o.upload(file);
        await o.send(url, Math.max(1, R.sec || 1));
        close();
      } catch (err) {
        R.sending = false; box.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
        (o.toast || alert)((err && err.message) || 'The voice note could not be sent. Please try again.');
      }
    }
  }
  window.FDVoice = { attach: attach, bubble: bubble, supported: !!(window.MediaRecorder) };
})();
