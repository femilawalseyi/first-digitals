/* First Digitals · WhatsApp-style calls from any chat (Task 56).
   One file for the three apps (admin, team, client):
     FDCall.init({ as: 'admin' | 'worker' | 'client', avatar })   once the person is logged in
     FDCall.buttons({ type: 'client', clientId } | { type: 'team' } | { type: 'dm', with })   the phone and camera buttons for a chat header
     FDCall.note(m, thread)   the bubble for a call note in a chat (missed call, call length, summary link, call back)
   The browsers talk straight to each other (WebRTC). The server only rings people and passes the connection notes.
   Every call is recorded (the sound) by the browser that started it, and the captions feed the AI summary. */
(function () {
  'use strict';
  if (window.FDCall) return;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  var CAN_CALL = !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  var S = { as: '', avatar: '', started: false, me: null, ringing: [], joinable: [], mine: [], dismissed: {}, sysRing: {}, cur: null, ringEl: null, ringId: '', pollT: 0, backoff: 0, pending: '' };

  // a notification tap opens the app at ?call=<id>: remember it and tidy the address bar
  try {
    var q0 = new URLSearchParams(location.search);
    if (q0.get('call')) { S.pending = q0.get('call'); S.pendingAnswer = q0.get('answer') === '1'; q0.delete('call'); q0.delete('answer'); var qs = q0.toString(); history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash); }
  } catch (_) {}

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function url(u) { return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'as=' + encodeURIComponent(S.as); }
  async function api(u, opt) {
    opt = opt || {};
    var r = await fetch(url(u), { method: opt.method || 'GET', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(Object.assign({ as: S.as }, opt.body)) : undefined, credentials: 'same-origin', cache: 'no-store', keepalive: !!opt.keepalive });
    var j = {}; try { j = await r.json(); } catch (_) {}
    if (!r.ok) { var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; e.data = j; throw e; }
    return j;
  }

  var I = {
    phone: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    video: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m16 10.5 6-3.5v10l-6-3.5z"/></svg>',
    videoOff: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L22 7v10M2 2l20 20"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    micOff: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l20 20M9 9v1a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.7M19 10a7 7 0 0 1-1.1 3.8M5 10a7 7 0 0 0 10.9 5.8M12 17v5"/></svg>',
    cc: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10.2a2.5 2.5 0 1 0 0 3.6M17 10.2a2.5 2.5 0 1 0 0 3.6"/></svg>',
    flip: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7h-3l-2-3H9L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M9 13.5a3 3 0 0 0 5.6 1.2M15 12.5a3 3 0 0 0-5.6-1.2M14.6 16.5v-1.8h-1.8M9.4 9.5v1.8h1.8"/></svg>',
    end: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 9c-1.6 0-3.1.3-4.6.7v3.1c0 .4-.2.7-.6.9-1 .5-1.9 1.1-2.7 1.8-.2.2-.4.3-.7.3s-.5-.1-.7-.3L.3 13.1c-.2-.2-.3-.4-.3-.7s.1-.5.3-.7C3.3 8.9 7.4 7.2 12 7.2s8.7 1.7 11.7 4.5c.2.2.3.4.3.7s-.1.5-.3.7l-2.5 2.5c-.2.2-.4.3-.7.3s-.5-.1-.7-.3c-.8-.7-1.7-1.3-2.7-1.8-.3-.2-.6-.5-.6-.9V9.7C15.1 9.3 13.6 9 12 9z"/></svg>',
    answer: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M20 15.5c-1.2 0-2.4-.2-3.6-.6-.3-.1-.7 0-1 .2l-2.2 2.2c-2.8-1.4-5.1-3.8-6.6-6.6l2.2-2.2c.3-.3.4-.7.2-1-.3-1.1-.5-2.3-.5-3.5 0-.6-.4-1-1-1H4c-.6 0-1 .4-1 1 0 9.4 7.6 17 17 17 .6 0 1-.4 1-1v-3.5c0-.6-.4-1-1-1z"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  };

  // ---------- looks ----------
  function css() {
    if (document.getElementById('fdcCss')) return;
    var st = document.createElement('style'); st.id = 'fdcCss';
    st.textContent = [
      '.fdc-btns{display:inline-flex;align-items:center;gap:2px;flex:none}',
      '.fdc-hb{width:38px;height:38px;border-radius:50%;border:0;background:transparent;color:inherit;display:inline-grid;place-items:center;cursor:pointer;opacity:.85;transition:background .15s,opacity .15s}',
      '.fdc-hb:hover{background:rgba(127,127,127,.16);opacity:1}.fdc-hb:active{transform:scale(.94)}.fdc-hb:disabled{opacity:.35;cursor:default}',
      '.fdc-join{height:30px;border-radius:99px;border:0;background:#1fa855;color:#fff;font:600 12.5px/1 inherit;padding:0 12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-right:4px;animation:fdcPulse 1.6s infinite}',
      '.fdc-join[hidden]{display:none}',
      '@media(max-width:560px){.tm-thread__bar .tm-stack{display:none}.fdc-join .fdc-n{display:none}.fdc-hb{width:34px;height:34px}}',
      '@keyframes fdcPulse{0%{box-shadow:0 0 0 0 rgba(31,168,85,.55)}70%{box-shadow:0 0 0 9px rgba(31,168,85,0)}100%{box-shadow:0 0 0 0 rgba(31,168,85,0)}}',
      // the call note in a chat
      '.fdc-note{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:8px auto;max-width:min(92%,440px);background:rgba(127,127,127,.11);border:1px solid rgba(127,127,127,.18);border-radius:14px;padding:9px 12px;font-size:13.5px;line-height:1.4}',
      '.fdc-note__i{width:34px;height:34px;border-radius:50%;flex:none;display:grid;place-items:center;background:rgba(31,168,85,.16);color:#1fa855}.fdc-note.is-missed .fdc-note__i{background:rgba(229,38,29,.14);color:#e5261d}',
      '.fdc-note__t{flex:1 1 170px;min-width:0}.fdc-note__t small{display:block;opacity:.65;font-size:12px;margin-top:1px}',
      '.fdc-note__a{display:flex;gap:6px;flex:none;margin-left:auto}.fdc-note__a a,.fdc-note__a button{font:600 12.5px/1 inherit;border-radius:99px;padding:7px 11px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;text-decoration:none;cursor:pointer;white-space:nowrap}',
      '.fdc-note__a .is-go{background:#1fa855;border-color:#1fa855;color:#fff}',
      // the incoming call card
      '.fdc-ring{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483600;width:min(94vw,400px);background:#141210;color:#f4f0ea;border:1px solid #2c2824;border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.55);padding:16px;display:flex;align-items:center;gap:12px;font:14px/1.4 Inter,system-ui,-apple-system,Segoe UI,sans-serif;animation:fdcIn .25s ease-out}',
      '@keyframes fdcIn{from{opacity:0;transform:translate(-50%,-14px)}to{opacity:1;transform:translate(-50%,0)}}',
      '.fdc-ring__av{width:52px;height:52px;border-radius:50%;flex:none;display:grid;place-items:center;background:#2a2521;font-weight:700;font-size:18px;overflow:hidden;animation:fdcPulse 1.6s infinite}.fdc-ring__av img{width:100%;height:100%;object-fit:cover}',
      '.fdc-ring__t{flex:1;min-width:0}.fdc-ring__t b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fdc-ring__t small{color:#a8a097;font-size:12.5px}',
      '.fdc-rb{width:50px;height:50px;border-radius:50%;border:0;display:grid;place-items:center;color:#fff;cursor:pointer;flex:none}.fdc-rb--no{background:#e5261d}.fdc-rb--yes{background:#1fa855}.fdc-rb:active{transform:scale(.93)}',
      // the call screen
      '.fdc{position:fixed;inset:0;z-index:2147483500;background:radial-gradient(120% 90% at 50% 0%,#2a211c 0%,#0d0b0a 60%);color:#f5f1eb;display:flex;flex-direction:column;font:14px/1.45 Inter,system-ui,-apple-system,Segoe UI,sans-serif;overflow:hidden}',
      '.fdc__top{position:relative;z-index:3;display:flex;align-items:flex-start;gap:10px;padding:max(14px,env(safe-area-inset-top)) 16px 10px}',
      '.fdc__min{width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center;cursor:pointer;flex:none}',
      '.fdc__hd{flex:1;min-width:0;text-align:center;padding-right:40px}.fdc__hd b{display:block;font-size:19px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fdc__hd small{color:#cbc3b9;font-size:13.5px;font-variant-numeric:tabular-nums}',
      '.fdc__rec{display:inline-flex;align-items:center;gap:5px;margin-top:5px;font-size:11.5px;color:#ffb3ad;background:rgba(229,38,29,.16);border-radius:99px;padding:2px 9px}.fdc__rec i{width:7px;height:7px;border-radius:50%;background:#e5261d;animation:fdcBlink 1.2s infinite}',
      '@keyframes fdcBlink{50%{opacity:.25}}',
      '.fdc__stage{position:relative;flex:1;min-height:0;display:grid;gap:8px;padding:0 10px;grid-template-columns:1fr;grid-auto-rows:1fr}',
      '.fdc__stage[data-n="2"]{grid-template-columns:1fr}@media(min-width:700px){.fdc__stage[data-n="2"]{grid-template-columns:1fr 1fr}}',
      '.fdc__stage[data-n="3"],.fdc__stage[data-n="4"]{grid-template-columns:1fr 1fr}.fdc__stage[data-n="5"],.fdc__stage[data-n="6"]{grid-template-columns:1fr 1fr}@media(min-width:900px){.fdc__stage[data-n="5"],.fdc__stage[data-n="6"]{grid-template-columns:1fr 1fr 1fr}}',
      '.fdc__t{position:relative;border-radius:20px;overflow:hidden;background:rgba(255,255,255,.04);display:grid;place-items:center;min-height:0}',
      '.fdc__t video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;background:#000}.fdc__t.has-v video{display:block}.fdc__t.is-me video{transform:scaleX(-1)}.fdc__t.is-me.is-back video{transform:none}',
      '.fdc__face{width:min(34vw,150px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#3a2f28,#211b17);font-size:clamp(26px,8vw,52px);font-weight:700;color:#fff;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.4)}.fdc__face img{width:100%;height:100%;object-fit:cover}',
      '.fdc__stage[data-n="1"] .fdc__t{background:transparent}.fdc__stage:not([data-n="1"]) .fdc__face{width:min(22vw,96px);font-size:clamp(18px,5vw,32px)}',
      '.fdc__t.is-talk .fdc__face{box-shadow:0 0 0 4px rgba(31,168,85,.85),0 10px 40px rgba(0,0,0,.4)}',
      '.fdc__t.has-v .fdc__face{display:none}',
      '.fdc__nm{position:absolute;left:10px;bottom:10px;background:rgba(0,0,0,.45);backdrop-filter:blur(6px);border-radius:99px;padding:3px 10px;font-size:12.5px;display:flex;gap:6px;align-items:center}.fdc__nm em{font-style:normal;color:#ffb3ad}',
      '.fdc__stage[data-n="1"] .fdc__nm{display:none}',
      '.fdc__st{position:absolute;top:10px;right:10px;font-size:11.5px;background:rgba(0,0,0,.45);border-radius:99px;padding:2px 9px}.fdc__st:empty{display:none}',
      '.fdc__pip{position:absolute;right:16px;bottom:calc(118px + env(safe-area-inset-bottom));z-index:4;width:min(28vw,132px);aspect-ratio:3/4;border-radius:16px;overflow:hidden;background:#1b1714;box-shadow:0 10px 30px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.12);display:none}',
      '.fdc__pip.on{display:block}.fdc__pip video{width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}.fdc__pip.is-back video{transform:none}',
      '.fdc__caps{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(112px + env(safe-area-inset-bottom));z-index:4;width:min(92vw,640px);display:flex;flex-direction:column;gap:4px;pointer-events:none}',
      '.fdc__caps div{background:rgba(0,0,0,.62);border-radius:10px;padding:6px 11px;font-size:14.5px;line-height:1.35}.fdc__caps b{color:#ffcf9e;margin-right:6px;font-weight:600}.fdc__caps .is-int{opacity:.7}',
      '.fdc__bar{position:relative;z-index:5;display:flex;justify-content:center;align-items:center;gap:clamp(10px,3.5vw,20px);padding:14px 16px max(22px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(0,0,0,.5))}',
      '.fdc__b{width:56px;height:56px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center;cursor:pointer;transition:background .15s}.fdc__b:hover{background:rgba(255,255,255,.22)}',
      '.fdc__b.is-off{background:#fff;color:#111}.fdc__b.is-on{background:#fff;color:#111}.fdc__b[hidden]{display:none}.fdc__b--end{background:#e5261d;width:64px;height:64px}.fdc__b--end:hover{background:#c91f17}',
      '.fdc__b:active{transform:scale(.93)}',
      '.fdc__tip{position:absolute;left:50%;transform:translateX(-50%);top:calc(84px + env(safe-area-inset-top));z-index:6;background:rgba(0,0,0,.7);border-radius:12px;padding:8px 13px;font-size:13px;max-width:90vw;text-align:center}',
      '.fdc__tip:empty{display:none}',
      // minimised: a small pill so you can keep using the chat
      '.fdc.is-mini{inset:auto 14px calc(84px + env(safe-area-inset-bottom)) auto;width:auto;height:auto;border-radius:99px;background:#1fa855;box-shadow:0 12px 30px rgba(0,0,0,.35);cursor:pointer}',
      '.fdc.is-mini .fdc__stage,.fdc.is-mini .fdc__bar,.fdc.is-mini .fdc__caps,.fdc.is-mini .fdc__pip,.fdc.is-mini .fdc__min,.fdc.is-mini .fdc__rec,.fdc.is-mini .fdc__tip{display:none!important}',
      '.fdc.is-mini .fdc__top{padding:9px 16px 9px 14px}.fdc.is-mini .fdc__hd{padding:0;text-align:left;display:flex;align-items:center;gap:8px}.fdc.is-mini .fdc__hd b{font-size:13.5px;max-width:42vw}.fdc.is-mini .fdc__hd small{color:#eafff1;font-size:12.5px}',
      '.fdc.is-mini .fdc__hd:before{content:"";width:8px;height:8px;border-radius:50%;background:#fff;animation:fdcBlink 1.2s infinite}',
      // the end card
      '.fdc__end{position:absolute;inset:0;z-index:8;display:grid;place-items:center;background:rgba(10,9,8,.86);backdrop-filter:blur(8px);padding:20px}',
      '.fdc__end>div{width:min(92vw,440px);background:#171412;border:1px solid #2c2824;border-radius:22px;padding:22px;text-align:center;max-height:86vh;overflow:auto}',
      '.fdc__end h2{margin:0 0 4px;font-size:20px}.fdc__end p{margin:0;color:#b9b0a6}',
      '.fdc__sum{text-align:left;margin-top:14px;background:#100e0c;border-radius:14px;padding:12px 14px;font-size:13.5px}.fdc__sum h4{margin:8px 0 4px;font-size:11px;letter-spacing:.08em;color:#e5261d}.fdc__sum h4:first-child{margin-top:0}.fdc__sum ul{margin:0;padding-left:18px}',
      '.fdc__eb{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px}.fdc__eb a,.fdc__eb button{font:600 14px/1 inherit;border-radius:99px;padding:12px 18px;border:1px solid #3a342e;background:transparent;color:#fff;cursor:pointer;text-decoration:none}.fdc__eb .is-go{background:#1fa855;border-color:#1fa855}',
      '.fdc-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;background:#141210;color:#f4f0ea;border:1px solid #2c2824;border-radius:99px;padding:9px 16px;font:13px/1.3 Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.4)}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function toast(t, ms) {
    var el = document.createElement('div'); el.className = 'fdc-toast'; el.textContent = t; document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, ms || 3500); return el;
  }
  function face(name, avatar) { return avatar ? '<img src="' + esc(avatar) + '" alt="">' : esc(initials(name)); }

  // ---------- sounds: a ring for incoming calls, a soft tone while yours is ringing ----------
  var AC = null;
  function audioCtx() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume().catch(function () {}); } catch (_) { AC = null; } return AC; }
  document.addEventListener('pointerdown', function () { if (AC && AC.state === 'suspended') AC.resume().catch(function () {}); }, true);
  function tone(pattern) { // pattern: [freq1, freq2, onMs, offMs]
    var ac = audioCtx(); if (!ac) return function () {};
    var stop = false, t = 0;
    function beep() {
      if (stop) return;
      try {
        var g = ac.createGain(); g.gain.value = 0; g.connect(ac.destination);
        [pattern[0], pattern[1]].forEach(function (f) { var o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(); o.stop(ac.currentTime + pattern[2] / 1000); });
        g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(0.12, ac.currentTime + 0.03); g.gain.setValueAtTime(0.12, ac.currentTime + pattern[2] / 1000 - 0.05); g.gain.linearRampToValueAtTime(0, ac.currentTime + pattern[2] / 1000);
      } catch (_) {}
      t = setTimeout(beep, pattern[2] + pattern[3]);
    }
    beep();
    return function () { stop = true; clearTimeout(t); };
  }

  // ============================================================
  // incoming calls
  // ============================================================
  async function poll() {
    clearTimeout(S.pollT);
    if (!S.started) return;
    var next = document.hidden ? 20000 : document.hasFocus() ? 5000 : 10000;
    try {
      var r = await api('/api/calls/incoming');
      S.backoff = 0; S.me = r.me; S.ringing = r.ringing || []; S.joinable = r.joinable || []; S.mine = r.mine || [];
      drawRing(); drawJoins();
      if (S.pending) {
        var id = S.pending; S.pending = '';
        var jc = S.joinable.find(function (c) { return c.id === id; });
        var rc = S.pendingAnswer && S.ringing.find(function (c) { return c.id === id; }); S.pendingAnswer = false;
        if (rc) { answer(rc); } // "Answer" on the phone's notification
        else if (jc && !S.cur) offerJoin(jc);
        else if (!S.ringing.some(function (c) { return c.id === id; }) && !S.mine.some(function (c) { return c.id === id; })) toast('That call has already ended.');
      }
    } catch (e) {
      if (e.status === 401) { S.backoff = Math.min(120000, (S.backoff || 15000) * 2); next = S.backoff; }
    }
    if (S.ringing.length && !document.hidden) next = Math.min(next, 2500);
    S.pollT = setTimeout(poll, next);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.started) poll(); });
  window.addEventListener('focus', function () { if (S.started) { clearTimeout(S.focusT); S.focusT = setTimeout(poll, 150); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.type === 'fd-ring' && S.started) poll();
    // the phone itself is ringing (Task 58): it follows silent / vibrate / normal, so the page stays quiet
    if (d.type === 'fd-ring-shown' && d.call) { S.sysRing[d.call] = Date.now(); if (S.ringId === d.call) quietPage(); }
  });
  // phones ring through the system notification; the page only rings itself if that does not come
  var IS_PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  function phoneRings() { try { return IS_PHONE && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller && window.Notification && Notification.permission === 'granted'; } catch (_) { return false; } }
  function swStop(id) { try { if (id && navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'fd-ring-stop', call: id }); } catch (_) {} }
  function quietPage() { if (stopRing) { stopRing(); stopRing = null; } clearInterval(S.vibT); clearTimeout(S.ringWaitT); try { if (navigator.vibrate) navigator.vibrate(0); } catch (_) {} }
  function pageRing() {
    stopRing = tone([440, 480, 1600, 2400]);
    try { if (navigator.vibrate) { navigator.vibrate([500, 300, 500, 300, 500]); S.vibT = setInterval(function () { navigator.vibrate([500, 300, 500]); }, 4000); } } catch (_) {}
  }
  function answer(c) {
    S.dismissed[c.id] = 1; closeRing(); swStop(c.id);
    var title = c.mode === 'group' ? 'Team call' : c.fromName;
    (S.cur ? S.cur.hangup(true) : Promise.resolve()).then(function () { openCall({ join: c.id, kind: c.kind, title: title, avatar: c.fromAvatar, mode: c.mode }); });
  }

  var stopRing = null;
  function drawRing() {
    var c = S.ringing.find(function (x) { return !S.dismissed[x.id] && (!S.cur || S.cur.id !== x.id); });
    if (!c) { closeRing(); return; }
    if (S.ringId === c.id && S.ringEl) return;
    closeRing(); css();
    S.ringId = c.id;
    var el = document.createElement('div'); el.className = 'fdc-ring'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', 'Incoming call');
    var word = c.kind === 'video' ? 'video call' : 'voice call';
    var sub = c.mode === 'group' ? first(c.fromName) + ' started a team ' + word : 'Incoming ' + word;
    var title = c.mode === 'group' ? 'Team call' : c.fromName;
    el.innerHTML = '<div class="fdc-ring__av">' + (c.mode === 'group' ? I.phone : face(c.fromName, c.fromAvatar)) + '</div>' +
      '<div class="fdc-ring__t"><b>' + esc(title) + '</b><small>' + esc(sub) + (S.cur ? ' · ends your current call' : '') + '</small></div>' +
      '<button type="button" class="fdc-rb fdc-rb--no" data-r="no" aria-label="Decline" title="Decline">' + I.end + '</button>' +
      '<button type="button" class="fdc-rb fdc-rb--yes" data-r="yes" aria-label="Answer" title="Answer">' + (c.kind === 'video' ? I.video : I.answer) + '</button>';
    el.onclick = async function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === 'no') { S.dismissed[c.id] = 1; closeRing(); swStop(c.id); api('/api/calls/' + c.id + '/decline', { method: 'POST', body: {} }).catch(function () {}); return; }
      answer(c);
    };
    document.body.appendChild(el); S.ringEl = el;
    if (!phoneRings()) pageRing();
    else if (!S.sysRing[c.id]) S.ringWaitT = setTimeout(function () { if (S.ringId === c.id && !S.sysRing[c.id] && !stopRing) pageRing(); }, 4500); // no system ring came: ring here
  }
  function closeRing() {
    quietPage();
    if (S.ringEl) { S.ringEl.remove(); S.ringEl = null; } S.ringId = '';
  }
  function offerJoin(c) {
    if (confirm('A team ' + (c.kind === 'video' ? 'video' : 'voice') + ' call is going on. Join it now?')) openCall({ join: c.id, kind: c.kind, title: 'Team call', mode: 'group' });
  }

  // the green "Join call" pill in the team chat header while a team call is on
  function drawJoins() {
    var live = S.joinable.concat(S.ringing).find(function (c) { return c.mode === 'group'; });
    document.querySelectorAll('[data-fdc-join]').forEach(function (b) {
      var inIt = S.cur && live && S.cur.id === live.id;
      if (live && !inIt) { var n = live.peers.filter(function (p) { return p.alive; }).length; b.hidden = false; b.dataset.id = live.id; b.dataset.kind = live.kind; b.innerHTML = I.phone.replace(/width="20" height="20"/, 'width="14" height="14"') + 'Join<span class="fdc-n"> call' + (n ? ' · ' + n : '') + '</span>'; }
      else b.hidden = true;
    });
  }

  // ============================================================
  // buttons and notes for the chat UIs
  // ============================================================
  function threadAttr(t) { return esc(JSON.stringify(t || {})); }
  function buttons(thread, opt) {
    opt = opt || {};
    if (!CAN_CALL) return '';
    css();
    var isTeam = thread && thread.type === 'team';
    return '<span class="fdc-btns" data-fdc-thread="' + threadAttr(thread) + '">' +
      (isTeam ? '<button type="button" class="fdc-join" data-fdc-join hidden></button>' : '') +
      '<button type="button" class="fdc-hb" data-fdc="video" title="' + (isTeam ? 'Team video call' : 'Video call') + '" aria-label="' + (isTeam ? 'Team video call' : 'Video call') + '">' + I.video + '</button>' +
      '<button type="button" class="fdc-hb" data-fdc="voice" title="' + (isTeam ? 'Team voice call' : 'Voice call') + '" aria-label="' + (isTeam ? 'Team voice call' : 'Voice call') + '">' + I.phone + '</button></span>';
  }
  function note(m, thread) {
    var c = m.chatCall || {}; if (!c.id) return '';
    css();
    var text = String(m.text || '').replace(/^[\u{1F4DE}\u{1F4F9}]\s*/u, '');
    var missed = /^(Missed|.* Nobody joined)/.test(text);
    var head = text.split('. ')[0];
    var rest = text.slice(head.length + 2).replace(/\s*Recorded: open it for the recording and the summary\.?$/, '');
    var bits = head.split(' · '); var main = bits.slice(0, 2).join(' · '); var who = bits.slice(2).join(' · ');
    if (who) rest = who + (rest ? ' · ' + rest : '');
    var t = new Date(m.at); var clock = isNaN(t) ? '' : t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    var video = /video call/i.test(text);
    return '<div class="fdc-note' + (missed ? ' is-missed' : '') + '"><span class="fdc-note__i">' + (video ? I.video : I.phone) + '</span>' +
      '<div class="fdc-note__t"><b>' + esc(main) + '</b><small>' + esc((rest ? rest + ' · ' : '') + clock) + '</small></div>' +
      '<div class="fdc-note__a">' + (c.link ? '<a href="' + esc(c.link) + '" target="_blank" rel="noopener">Summary</a>' : '') +
      (CAN_CALL && thread ? '<span data-fdc-thread="' + threadAttr(thread) + '"><button type="button" class="' + (missed ? 'is-go' : '') + '" data-fdc="' + (video ? 'video' : 'voice') + '">Call back</button></span>' : '') + '</div></div>';
  }
  document.addEventListener('click', function (e) {
    var j = e.target.closest && e.target.closest('[data-fdc-join]');
    if (j && j.dataset.id) { e.preventDefault(); if (S.cur) return S.cur.show(); openCall({ join: j.dataset.id, kind: j.dataset.kind, title: 'Team call', mode: 'group' }); return; }
    var b = e.target.closest && e.target.closest('[data-fdc]'); if (!b) return;
    var holder = b.closest('[data-fdc-thread]'); if (!holder) return;
    e.preventDefault(); e.stopPropagation();
    var thread = {}; try { thread = JSON.parse(holder.getAttribute('data-fdc-thread')); } catch (_) {}
    if (S.cur) { S.cur.show(); toast('You are already on a call.'); return; }
    if (!S.started) { toast('Please wait a moment and try again.'); return; }
    openCall({ start: { kind: b.dataset.fdc === 'video' ? 'video' : 'voice', thread: thread } });
  }, true);

  // ============================================================
  // the call itself
  // ============================================================
  function openCall(o) {
    if (S.cur) { S.cur.show(); return; }
    if (!CAN_CALL) { alert('This browser cannot make calls. Please use Chrome, Safari, Edge or Firefox.'); return; }
    css(); closeRing();
    var kind = (o.start ? o.start.kind : o.kind) === 'video' ? 'video' : 'voice';
    var st = { id: o.join || null, me: '', gen: 0, seq: 0, lsince: '', ice: [], call: null, peers: {}, local: null, camTrack: null, mic: true, cam: kind === 'video', back: false,
      cc: !!SR, queue: [], lines: [], interim: '', ended: false, connectedOnce: false, startAt: 0, theirs: [] };
    var el = document.createElement('div'); el.className = 'fdc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Call');
    el.innerHTML = '<div class="fdc__top"><button type="button" class="fdc__min" data-a="min" aria-label="Back to the chat" title="Back to the chat">' + I.down + '</button>' +
      '<div class="fdc__hd"><b class="fdc__title">' + esc(o.title || 'Calling') + '</b><small class="fdc__sub">' + (o.start ? 'Starting…' : 'Connecting…') + '</small>' +
      '<div><span class="fdc__rec" title="This call is recorded and the AI writes a summary">' + '<i></i>Recorded</span></div></div></div>' +
      '<div class="fdc__tip"></div>' +
      '<div class="fdc__stage" data-n="1"></div><div class="fdc__pip"><video autoplay playsinline muted></video></div><div class="fdc__caps" aria-live="polite"></div>' +
      '<div class="fdc__bar">' +
      '<button type="button" class="fdc__b" data-a="cam" aria-label="Camera">' + I.video + '</button>' +
      '<button type="button" class="fdc__b" data-a="flip" aria-label="Switch camera" title="Switch camera" hidden>' + I.flip + '</button>' +
      '<button type="button" class="fdc__b" data-a="mic" aria-label="Mute">' + I.mic + '</button>' +
      '<button type="button" class="fdc__b' + (SR ? ' is-on' : '') + '" data-a="cc" aria-label="Captions" title="Captions">' + I.cc + '</button>' +
      '<button type="button" class="fdc__b fdc__b--end" data-a="end" aria-label="End call" title="End call">' + I.end + '</button></div>';
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    var stage = el.querySelector('.fdc__stage'), pip = el.querySelector('.fdc__pip'), sub = el.querySelector('.fdc__sub'), titleEl = el.querySelector('.fdc__title'), tip = el.querySelector('.fdc__tip');
    var pollT = 0, flushT = 0, clockT = 0, ringback = null, rec = null, srec = null, mixer = null;
    var me = { show: show, hangup: function (quiet) { return hangup(quiet); }, id: null };
    S.cur = me;

    function setTip(t, ms) { tip.textContent = t || ''; clearTimeout(st.tipT); if (t && ms) st.tipT = setTimeout(function () { tip.textContent = ''; }, ms); }
    function show() { el.classList.remove('is-mini'); document.body.style.overflow = 'hidden'; }
    el.addEventListener('click', function (e) { if (el.classList.contains('is-mini')) { e.stopPropagation(); show(); } });

    // ----- tiles -----
    function tile(pid, info, mine) {
      var t = stage.querySelector('[data-pid="' + pid + '"]');
      if (!t) {
        t = document.createElement('div'); t.className = 'fdc__t' + (mine ? ' is-me' : ''); t.dataset.pid = pid;
        t.innerHTML = '<video autoplay playsinline' + (mine ? ' muted' : '') + '></video><div class="fdc__face">' + face(info.name, info.avatar) + '</div>' +
          '<span class="fdc__nm">' + esc(mine ? 'You' : info.name) + (info.role === 'admin' && info.name !== 'Admin' && st.call && st.call.mode === 'group' ? ' <em>ADMIN</em>' : '') + '</span>' + (mine ? '' : '<span class="fdc__st">Connecting…</span>');
        stage.appendChild(t);
      }
      layout(); return t;
    }
    function layout() {
      var group = st.call && st.call.mode === 'group';
      var meT = stage.querySelector('.is-me');
      var remotes = stage.querySelectorAll('.fdc__t:not(.is-me):not(.is-wait)').length;
      if (meT) meT.style.display = group && remotes ? '' : 'none';
      var n = stage.querySelectorAll('.fdc__t').length - (meT && meT.style.display === 'none' ? 1 : 0);
      stage.dataset.n = String(Math.max(1, Math.min(6, n)));
      // one to one: you in the small corner picture; in a group you are a tile like everyone else
      var pipOn = (!group || !remotes) && st.cam && st.camTrack;
      pip.classList.toggle('on', !!pipOn); pip.classList.toggle('is-back', st.back);
      var pv = pip.querySelector('video'); if (pipOn && pv.srcObject !== st.local) pv.srcObject = st.local;
      if (meT) { var mv = meT.querySelector('video'); if (mv.srcObject !== st.local) mv.srcObject = st.local; meT.classList.toggle('has-v', !!(st.cam && st.camTrack)); meT.classList.toggle('is-back', st.back); }
    }
    function waitTile() { // while ringing: the face of the person you are calling
      if (stage.querySelector('.is-wait')) return;
      var t = document.createElement('div'); t.className = 'fdc__t is-wait'; t.innerHTML = '<div class="fdc__face">' + face(titleEl.textContent, o.avatar || '') + '</div>'; stage.appendChild(t); layout();
    }
    function dropWait() { var w = stage.querySelector('.is-wait'); if (w) w.remove(); layout(); }
    function refreshVideo(pid) {
      var p = st.peers[pid]; if (!p) return; var t = p.tile;
      var v = t.querySelector('video'); if (v.srcObject !== p.stream) v.srcObject = p.stream;
      var hasTrack = p.stream.getVideoTracks().some(function (k) { return k.readyState === 'live' && !k.muted; });
      t.classList.toggle('has-v', !!(hasTrack && p.info.cam));
    }

    // ----- the link to each person -----
    function senderOf(pc, kind) {
      var tr = pc.getTransceivers().find(function (x) { return (x.receiver && x.receiver.track && x.receiver.track.kind) === kind; });
      return tr ? tr.sender : null;
    }
    function newPc(pid, info) {
      var old = st.peers[pid]; if (old) { try { old.pc.close(); } catch (_) {} }
      var pc = new RTCPeerConnection({ iceServers: st.ice });
      var t = old ? old.tile : tile(pid, info, false);
      var stream = old ? old.stream : new MediaStream();
      if (old) stream.getTracks().forEach(function (k) { stream.removeTrack(k); });
      var audio = old ? old.audio : document.createElement('audio');
      if (!old) { audio.autoplay = true; audio.setAttribute('playsinline', ''); audio.style.display = 'none'; el.appendChild(audio); }
      pc.ontrack = function (e) {
        var k = e.track; if (!stream.getTracks().includes(k)) stream.addTrack(k);
        if (k.kind === 'audio') { var as = new MediaStream([k]); audio.srcObject = as; audio.play().catch(function () { setTip('Tap the screen to hear the call.', 0); el.addEventListener('pointerdown', function () { audio.play().catch(function () {}); setTip(''); }, { once: true }); }); recAdd(pid, as); talkMeter(pid, as); }
        k.onunmute = function () { refreshVideo(pid); }; k.onmute = function () { refreshVideo(pid); }; k.onended = function () { refreshVideo(pid); };
        refreshVideo(pid);
      };
      pc.onconnectionstatechange = function () {
        var s = t.querySelector('.fdc__st'); var cs = pc.connectionState;
        if (s) s.textContent = cs === 'connected' ? '' : cs === 'failed' || cs === 'disconnected' ? 'Reconnecting…' : 'Connecting…';
        if (cs === 'connected') { if (!st.connectedOnce) { st.connectedOnce = true; st.startAt = st.startAt || Date.now(); } dropWait(); drawSub(); recStart(); }
        if (cs === 'failed' && st.me < pid) setTimeout(function () { if (!st.ended && st.peers[pid] && st.peers[pid].pc === pc) offer(pid, info); }, 1000);
      };
      st.peers[pid] = { pc: pc, info: info, stream: stream, tile: t, audio: audio, since: Date.now() };
      return pc;
    }
    function attachLocal(pc) { // after the offer is read: send our sound and camera on the matching lines
      pc.getTransceivers().forEach(function (tr) {
        var kd = tr.receiver && tr.receiver.track && tr.receiver.track.kind;
        var track = kd === 'audio' ? (st.local && st.local.getAudioTracks()[0]) : kd === 'video' ? st.camTrack : null;
        try { tr.direction = 'sendrecv'; } catch (_) {}
        if (track) tr.sender.replaceTrack(track).catch(function () {});
      });
    }
    function waitIce(pc) {
      return new Promise(function (res) {
        if (pc.iceGatheringState === 'complete') return res();
        var t = setTimeout(res, 2500);
        pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
      });
    }
    async function offer(pid, info) {
      var pc = newPc(pid, info);
      var a = st.local && st.local.getAudioTracks()[0];
      if (a) pc.addTransceiver(a, { direction: 'sendrecv', streams: [st.local] }); else pc.addTransceiver('audio', { direction: 'sendrecv' });
      if (st.camTrack) pc.addTransceiver(st.camTrack, { direction: 'sendrecv', streams: [st.local] }); else pc.addTransceiver('video', { direction: 'sendrecv' });
      var off = await pc.createOffer(); await pc.setLocalDescription(off); await waitIce(pc);
      if (st.ended || !st.peers[pid] || st.peers[pid].pc !== pc) return;
      st.peers[pid].offered = Date.now();
      await api('/api/calls/' + st.id + '/signal', { method: 'POST', body: { to: pid, kind: 'offer', sdp: pc.localDescription.sdp, gen: st.gen } }).catch(function () {});
    }
    async function onSignal(sg, byId) {
      var info = byId[sg.from] || (st.peers[sg.from] || {}).info || { name: 'Guest' };
      if (sg.kind === 'bye') return dropPeer(sg.from);
      if (sg.gen && info.gen && sg.gen < info.gen) return; // from an older visit of theirs
      if (sg.kind === 'offer') {
        var cur = st.peers[sg.from];
        // both sides called each other at the same moment: the one with the "smaller" id keeps theirs
        if (cur && cur.pc.signalingState === 'have-local-offer' && st.me > sg.from) return;
        var pc = newPc(sg.from, info);
        await pc.setRemoteDescription({ type: 'offer', sdp: sg.sdp });
        attachLocal(pc);
        var ans = await pc.createAnswer(); await pc.setLocalDescription(ans); await waitIce(pc);
        await api('/api/calls/' + st.id + '/signal', { method: 'POST', body: { to: sg.from, kind: 'answer', sdp: pc.localDescription.sdp, gen: st.gen } }).catch(function () {});
      } else if (sg.kind === 'answer') {
        var p = st.peers[sg.from];
        if (p && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: sg.sdp }).catch(function () {});
      }
    }
    function dropPeer(pid) {
      var p = st.peers[pid]; if (!p) return;
      try { p.pc.close(); } catch (_) {}
      try { p.audio.srcObject = null; p.audio.remove(); } catch (_) {}
      p.tile.remove(); delete st.peers[pid]; layout();
    }

    // ----- who is talking (the green ring round the face) -----
    function talkMeter(pid, stream) {
      var ac = audioCtx(); if (!ac) return;
      try {
        var an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(stream).connect(an);
        var buf = new Uint8Array(an.frequencyBinCount);
        var iv = setInterval(function () {
          var p = st.peers[pid]; if (st.ended || !p) return clearInterval(iv);
          an.getByteFrequencyData(buf); var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i];
          p.tile.classList.toggle('is-talk', sum / buf.length > 18);
        }, 300);
      } catch (_) {}
    }

    // ----- recording: everyone's sound, mixed in this browser (only the person who started the call records) -----
    function recAdd(pid, stream) {
      if (!mixer) { (st.recPending = st.recPending || []).push(stream); return; }
      try { mixer.ac.createMediaStreamSource(stream).connect(mixer.dest); } catch (_) {}
    }
    function recStart() {
      if (rec || !st.call || st.call.recorder !== st.me || !window.MediaRecorder) return;
      var ac = audioCtx(); if (!ac) return;
      try {
        mixer = { ac: ac, dest: ac.createMediaStreamDestination() };
        if (st.local && st.local.getAudioTracks().length) ac.createMediaStreamSource(new MediaStream([st.local.getAudioTracks()[0]])).connect(mixer.dest);
        (st.recPending || []).forEach(function (s) { try { ac.createMediaStreamSource(s).connect(mixer.dest); } catch (_) {} }); st.recPending = [];
        Object.keys(st.peers).forEach(function (pid) { var a = st.peers[pid].audio && st.peers[pid].audio.srcObject; if (a && !st.peers[pid].mixed) { try { ac.createMediaStreamSource(a).connect(mixer.dest); st.peers[pid].mixed = true; } catch (_) {} } });
        var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];
        var type = types.find(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); }) || '';
        rec = new MediaRecorder(mixer.dest.stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
        rec.chunks = []; rec.t0 = Date.now();
        rec.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
        rec.start(5000);
      } catch (_) { rec = null; }
    }
    function recStop() {
      return new Promise(function (res) {
        if (!rec || rec.state === 'inactive') return res(null);
        var r = rec; r.onstop = function () { res({ blob: new Blob(r.chunks, { type: r.mimeType || 'audio/webm' }), sec: Math.round((Date.now() - r.t0) / 1000) }); };
        try { r.stop(); } catch (_) { res(null); }
      });
    }
    async function recUpload(out, callId) {
      if (!out || !out.blob || out.blob.size < 2000) return;
      var t = toast('Saving the call recording…', 600000);
      try {
        var sg = await api('/api/calls/' + callId + '/rec-sign', { method: 'POST', body: {} }); var link = '';
        if (sg.local) {
          var r = await fetch(url(sg.url), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': out.blob.type || 'audio/webm' }, body: out.blob });
          var j = await r.json(); if (!r.ok) throw new Error(j.error || 'upload'); link = j.url;
        } else {
          var fd = new FormData(); fd.append('file', out.blob, 'call.' + (/mp4|aac/.test(out.blob.type) ? 'm4a' : 'webm'));
          fd.append('api_key', sg.apiKey); fd.append('timestamp', sg.timestamp); fd.append('signature', sg.signature); fd.append('folder', sg.folder); fd.append('public_id', sg.public_id);
          var r2 = await fetch(sg.url, { method: 'POST', body: fd }); var j2 = await r2.json(); if (!r2.ok || !j2.secure_url) throw new Error('upload'); link = j2.secure_url;
        }
        await api('/api/calls/' + callId + '/recording', { method: 'POST', body: { url: link, sec: out.sec } });
        t.textContent = 'Call recording saved.'; setTimeout(function () { t.remove(); }, 2500);
      } catch (_) { t.textContent = 'The call recording could not be saved.'; setTimeout(function () { t.remove(); }, 4000); }
    }

    // ----- captions (what you say; the others' come from their browsers) -----
    function startCaps() {
      if (!SR || srec || !st.cc || !st.mic || st.ended) return;
      try {
        srec = new SR(); srec.continuous = true; srec.interimResults = true; srec.lang = navigator.language || 'en-US';
        srec.onresult = function (e) {
          var interim = '';
          for (var i = e.resultIndex; i < e.results.length; i++) {
            var tx = e.results[i][0].transcript.trim(); if (!tx) continue;
            if (e.results[i].isFinal) { var line = { text: tx, at: new Date().toISOString() }; st.queue.push(line); st.lines.push({ name: 'You', text: tx, at: line.at, me: true }); }
            else interim += ' ' + tx;
          }
          st.interim = interim.trim(); drawCaps();
        };
        srec.onend = function () { srec = null; if (!st.ended && st.cc && st.mic) setTimeout(startCaps, 400); };
        srec.onerror = function (e) { if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) { st.cc = false; var b = el.querySelector('[data-a="cc"]'); if (b) b.classList.remove('is-on'); } };
        srec.start();
      } catch (_) { srec = null; }
    }
    function stopCaps() { var r = srec; srec = null; if (r) { r.onend = null; try { r.stop(); } catch (_) {} } st.interim = ''; drawCaps(); }
    function drawCaps() {
      var box = el.querySelector('.fdc__caps');
      if (!st.cc) { box.innerHTML = ''; return; }
      var recent = st.lines.filter(function (l) { return Date.now() - Date.parse(l.at) < 12000; }).slice(-2);
      box.innerHTML = recent.map(function (l) { return '<div><b>' + esc(l.me ? 'You' : first(l.name)) + '</b>' + esc(l.text) + '</div>'; }).join('') + (st.interim ? '<div class="is-int"><b>You</b>' + esc(st.interim) + '</div>' : '');
    }
    async function flush(keep) { if (!st.queue.length || !st.id) return; var q = st.queue.splice(0, 40); await api('/api/calls/' + st.id + '/lines', { method: 'POST', body: { lines: q }, keepalive: !!keep }).catch(function () { st.queue = q.concat(st.queue); }); }

    // ----- the line under the name: calling…, the clock, reconnecting… -----
    function drawSub() {
      if (st.ended) return;
      var c = st.call; if (!c) return;
      var others = c.peers.filter(function (p) { return p.id !== st.me && p.alive; });
      if (c.status === 'ringing' && st.me === c.from) { sub.textContent = c.mode === 'group' ? 'Calling the team…' : 'Ringing…'; return; }
      if (!st.connectedOnce) { sub.textContent = others.length ? 'Connecting…' : c.mode === 'group' ? 'Waiting for others to join…' : 'Connecting…'; return; }
      var base = c.answeredAt ? Date.parse(c.answeredAt) : st.startAt;
      sub.textContent = mmss((Date.now() - base) / 1000) + (c.mode === 'group' ? ' · ' + (others.length + 1) + ' in the call' : '');
    }

    // ----- camera on/off, switch camera, mute -----
    async function camOn() {
      try {
        var s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: st.back ? 'environment' : 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
        var tr = s.getVideoTracks()[0]; if (st.ended) { tr.stop(); return false; }
        if (!st.local) st.local = new MediaStream();
        if (st.camTrack) { st.local.removeTrack(st.camTrack); st.camTrack.stop(); }
        st.camTrack = tr; st.local.addTrack(tr);
        Object.keys(st.peers).forEach(function (pid) { var snd = senderOf(st.peers[pid].pc, 'video'); if (snd) snd.replaceTrack(tr).catch(function () {}); });
        return true;
      } catch (e) { setTip('The camera could not start. Check that this site may use the camera.', 4000); return false; }
    }
    function camOff() {
      if (st.camTrack) { try { st.local.removeTrack(st.camTrack); } catch (_) {} st.camTrack.stop(); st.camTrack = null; }
      Object.keys(st.peers).forEach(function (pid) { var snd = senderOf(st.peers[pid].pc, 'video'); if (snd) snd.replaceTrack(null).catch(function () {}); });
    }
    function drawBar() {
      var cb = el.querySelector('[data-a="cam"]'); cb.classList.toggle('is-on', !!st.cam); cb.innerHTML = st.cam ? I.video : I.videoOff; cb.title = st.cam ? 'Turn the camera off' : 'Turn the camera on';
      var mb = el.querySelector('[data-a="mic"]'); mb.classList.toggle('is-off', !st.mic); mb.innerHTML = st.mic ? I.mic : I.micOff; mb.title = st.mic ? 'Mute' : 'Unmute';
      el.querySelector('[data-a="flip"]').hidden = !(st.cam && MOBILE);
      layout();
    }
    function sendState() { if (st.id) api('/api/calls/' + st.id + '/state', { method: 'POST', body: { cam: !!st.cam, mic: !!st.mic } }).catch(function () {}); }
    el.querySelector('.fdc__bar').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'end') return hangup(false);
      if (a === 'mic') { st.mic = !st.mic; if (st.local) st.local.getAudioTracks().forEach(function (k) { k.enabled = st.mic; }); if (st.mic) startCaps(); else stopCaps(); drawBar(); sendState(); }
      if (a === 'cam') { if (st.cam) { st.cam = false; camOff(); } else { st.cam = await camOn(); } drawBar(); sendState(); }
      if (a === 'flip') { st.back = !st.back; if (!(await camOn())) st.back = !st.back; drawBar(); }
      if (a === 'cc') { if (!SR) { setTip('Live captions need Chrome, Edge or Safari. The call is still recorded.', 4000); return; } st.cc = !st.cc; b.classList.toggle('is-on', st.cc); if (st.cc) startCaps(); else stopCaps(); }
    });
    el.querySelector('[data-a="min"]').addEventListener('click', function (e) { e.stopPropagation(); el.classList.add('is-mini'); document.body.style.overflow = ''; });

    // ----- news from the server -----
    async function tick() {
      clearTimeout(pollT); if (st.ended) return;
      try {
        var r = await api('/api/calls/' + st.id + '/poll?since=' + st.seq + '&lsince=' + encodeURIComponent(st.lsince));
        st.call = r.call; st.seq = Math.max(st.seq, r.seq || 0);
        var byId = {}; r.call.peers.forEach(function (p) { byId[p.id] = p; });
        titleEl.textContent = r.call.title || titleEl.textContent;
        if (r.call.status === 'ended') return finish(r.call);
        for (var i = 0; i < r.signals.length; i++) { await onSignal(r.signals[i], byId).catch(function () {}); }
        // people who left or vanished
        Object.keys(st.peers).forEach(function (pid) { var p = byId[pid]; if (!p || p.left || !p.alive) dropPeer(pid); else { st.peers[pid].info = p; refreshVideo(pid); } });
        // someone is here but no link yet (their call may have been lost): the "smaller" id calls them
        r.call.peers.forEach(function (p) { if (p.id === st.me || !p.alive || p.left) return; if (!st.peers[p.id]) { st.theirs[p.id] = st.theirs[p.id] || Date.now(); if (Date.now() - st.theirs[p.id] > 6000 && st.me < p.id) { st.theirs[p.id] = Date.now(); offer(p.id, p); } } else st.theirs[p.id] = 0; });
        (r.lines || []).forEach(function (l) { if (l.at > st.lsince) st.lsince = l.at; if (!l.me) st.lines.push({ name: l.name, text: l.text, at: l.at }); });
        if (r.call.status !== 'ringing' && ringback) { ringback(); ringback = null; }
        if (r.call.status === 'ringing' && st.me === r.call.from && r.call.mode !== 'group') waitTile();
        drawSub(); drawCaps();
      } catch (e) { if (e.status === 404 || e.status === 403) return finish(null, e.message); }
      pollT = setTimeout(tick, document.hidden ? 2500 : 1200);
    }

    // ----- hanging up -----
    async function hangup(quiet) {
      if (st.ended) return;
      var id = st.id; var c = null;
      try { if (id) { var r = await api('/api/calls/' + id + '/leave', { method: 'POST', body: {} }); c = r.call; } } catch (_) {}
      return finish(c || st.call, '', quiet);
    }
    async function finish(call, msg, quiet) {
      if (st.ended) return; st.ended = true;
      clearTimeout(pollT); clearInterval(clockT); clearInterval(flushT); if (ringback) { ringback(); ringback = null; }
      stopCaps(); await flush(true);
      var id = st.id; var out = await recStop();
      Object.keys(st.peers).forEach(dropPeer);
      if (st.local) st.local.getTracks().forEach(function (k) { k.stop(); });
      S.cur = null; drawJoins();
      if (out) recUpload(out, id);
      try { window.dispatchEvent(new CustomEvent('fd-call-ended', { detail: { id: id, thread: call && call.thread } })); } catch (_) {}
      if (quiet) { el.remove(); document.body.style.overflow = ''; return; }
      el.classList.remove('is-mini'); document.body.style.overflow = 'hidden';
      var reason = call && call.endReason;
      var answered = !!(call && call.answeredAt);
      var head = msg ? 'Call ended' : !answered && call && call.from === st.me ? (reason === 'declined' ? (call.mode === 'line' ? 'Nobody could take the call' : 'Call declined') : reason === 'cancelled' ? 'Call cancelled' : 'No answer') : 'Call ended';
      var line = msg || (answered ? mmss(call.sec || 0) + ' · ' + (call.mode === 'group' ? 'team call' : call.title) : !answered && call && call.from === st.me && reason !== 'cancelled' ? 'They will see a missed call in the chat.' : '');
      var box = document.createElement('div'); box.className = 'fdc__end';
      box.innerHTML = '<div><h2>' + esc(head) + '</h2><p>' + esc(line) + '</p><div class="fdc__sumbox">' + (answered ? '<p style="margin-top:12px;font-size:13px">The AI is writing the summary…</p>' : '') + '</div>' +
        '<div class="fdc__eb">' + (!answered && call && call.from === st.me && o.start ? '<button type="button" class="is-go" data-e="again">Call again</button>' : '') +
        (answered && call.viewUrl ? '<a href="' + esc(call.viewUrl) + '" target="_blank" rel="noopener">Recording and summary</a>' : '') +
        '<button type="button" data-e="close">Close</button></div></div>';
      el.appendChild(box);
      var closeT = setTimeout(close, answered ? 60000 : 9000);
      function close() { clearTimeout(closeT); el.remove(); document.body.style.overflow = ''; }
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-e]'); if (!b) return;
        close(); if (b.dataset.e === 'again' && o.start) openCall({ start: o.start });
      });
      if (answered && id) setTimeout(function () {
        api('/api/calls/' + id).then(function (r) {
          var sm = r.call && r.call.summary; var sb = box.querySelector('.fdc__sumbox'); if (!sb) return;
          var li = function (a) { return '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
          if (sm && ((sm.actions || []).length || (sm.decisions || []).length || (sm.topics || []).length)) {
            sb.innerHTML = '<div class="fdc__sum">' + ((sm.topics || []).length ? '<h4>TOPICS</h4><p style="margin:0;color:#ddd">' + esc(sm.topics.slice(0, 5).join(' · ')) + '</p>' : '') + ((sm.actions || []).length ? '<h4>TO DO</h4>' + li(sm.actions.slice(0, 5)) : '') + ((sm.decisions || []).length ? '<h4>AGREED</h4>' + li(sm.decisions.slice(0, 5)) : '') + '</div><p style="margin-top:10px;font-size:12.5px">The summary and the recording are in the chat too.</p>';
          } else sb.innerHTML = '<p style="margin-top:12px;font-size:13px">' + (SR ? 'Not enough was picked up for a written summary. The recording is saved in the chat.' : 'Captions need Chrome, Edge or Safari, so there is no written summary. The recording is saved in the chat.') + '</p>';
        }).catch(function () {});
      }, 2500);
    }
    window.addEventListener('pagehide', function () {
      if (st.ended || !st.id) return;
      try { navigator.sendBeacon && navigator.sendBeacon(url('/api/calls/' + st.id + '/leave'), new Blob([JSON.stringify({ as: S.as })], { type: 'application/json' })); } catch (_) {}
    }, { once: true });

    // ----- go -----
    (async function go() {
      audioCtx();
      try {
        try { st.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: st.cam ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false }); }
        catch (e1) { st.cam = false; try { st.local = await navigator.mediaDevices.getUserMedia({ audio: true }); setTip(kind === 'video' ? 'The camera could not start, so this is a voice call.' : '', 4000); } catch (e2) { st.local = null; st.mic = false; setTip('The microphone could not start. You can listen, but they cannot hear you. Check that this site may use the microphone.', 0); } }
        st.camTrack = st.local && st.local.getVideoTracks()[0] || null; if (!st.camTrack) st.cam = false;
        drawBar();
        var r;
        if (o.start) {
          try { r = await api('/api/calls', { method: 'POST', body: { kind: kind, thread: o.start.thread, cam: st.cam } }); }
          catch (e) { if (e.status === 409 && e.data && e.data.joinId) { o.join = e.data.joinId; o.mode = 'group'; r = null; } else throw e; }
        }
        if (!r) r = await api('/api/calls/' + o.join + '/join', { method: 'POST', body: { cam: st.cam } });
        st.id = r.call.id; me.id = st.id; st.me = r.me; st.gen = r.gen; st.seq = r.seq || 0; st.ice = r.ice || []; st.call = r.call;
        titleEl.textContent = r.call.title || titleEl.textContent;
        if (r.call.mode === 'group') tile(st.me, { name: (S.me && S.me.name) || 'You', avatar: S.avatar }, true);
        sendState();
        if (r.call.status === 'ringing' && st.me === r.call.from) { if (r.call.mode !== 'group') waitTile(); ringback = tone([425, 425, 1000, 4000]); }
        var others = r.call.peers.filter(function (p) { return p.id !== st.me && p.alive && !p.left; });
        for (var i = 0; i < others.length; i++) await offer(others[i].id, others[i]);
        drawSub(); layout();
        clockT = setInterval(drawSub, 1000); flushT = setInterval(flush, 3000);
        startCaps(); tick();
      } catch (e) {
        st.ended = true; S.cur = null; if (st.local) st.local.getTracks().forEach(function (k) { k.stop(); }); if (ringback) ringback();
        var box = document.createElement('div'); box.className = 'fdc__end';
        box.innerHTML = '<div><h2>Could not call</h2><p>' + esc(e.message) + '</p><div class="fdc__eb"><button type="button">Close</button></div></div>';
        el.appendChild(box); box.querySelector('button').onclick = function () { el.remove(); document.body.style.overflow = ''; };
      }
    })();
    return me;
  }

  // ============================================================
  function init(o) {
    o = o || {};
    S.as = o.as || S.as; S.avatar = o.avatar || S.avatar;
    if (!S.as || !CAN_CALL) return;
    css();
    if (!S.started) { S.started = true; poll(); }
  }
  function stop() { S.started = false; clearTimeout(S.pollT); closeRing(); }
  function openUrl(u) {
    try { var q = new URL(u, location.href).searchParams, id = q.get('call'); if (!id) return false; S.pending = id; S.pendingAnswer = q.get('answer') === '1'; if (S.started) poll(); return true; } catch (_) { return false; }
  }
  window.FDCall = { init: init, stop: stop, buttons: buttons, note: note, openUrl: openUrl, refresh: function () { drawJoins(); }, supported: CAN_CALL, get active() { return !!S.cur; } };
})();
