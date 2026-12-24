// First Digitals live call: video straight between two browsers (WebRTC).
// Shared by /admin (you) and /my-project (your client).
// Screen sharing, recording (saved to your computer and uploaded), live captions for the AI summary.
(function () {
  'use strict';
  if (window.FDLive) return;

  var PART_MS = 10 * 60 * 1000; // recordings are cut into 10 minute parts so each file stays under the 100 MB upload limit
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  var I = {
    mic: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    micOff: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 9.3V5a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5M5 10a7 7 0 0 0 11.4 5.4M19 10a7 7 0 0 1-.6 2.8M12 17v5M3 3l18 18"/></svg>',
    cam: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>',
    camOff: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16v1a1 1 0 0 1-1 1H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2m4 0h5a1 1 0 0 1 1 1v3.3l6-3.3v10M3 3l18 18"/></svg>',
    screen: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2.5"/><path d="M8 21h8M12 17v4M9 10.5l3-3 3 3M12 7.5v6"/></svg>',
    cc: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10.2a2.5 2.5 0 1 0 0 3.6M17 10.2a2.5 2.5 0 1 0 0 3.6"/></svg>',
    rec: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/></svg>',
    notes: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c.6 4.6 2.4 7.4 8 8-5.6.6-7.4 3.4-8 8-.6-4.6-2.4-7.4-8-8 5.6-.6 7.4-3.4 8-8z"/></svg>',
    end: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 9c-3.2 0-6.2.9-8.7 2.6-.8.5-1.1 1.5-.8 2.4l.7 1.8c.3.8 1.2 1.3 2.1 1.1l3-.7c.8-.2 1.3-.9 1.3-1.7v-1.6c.8-.2 1.6-.3 2.4-.3s1.6.1 2.4.3v1.6c0 .8.5 1.5 1.3 1.7l3 .7c.9.2 1.8-.3 2.1-1.1l.7-1.8c.3-.9 0-1.9-.8-2.4C18.2 9.9 15.2 9 12 9z"/></svg>'
  };

  function css() {
    if (document.getElementById('fdlCss')) return;
    var st = document.createElement('style'); st.id = 'fdlCss';
    st.textContent = [
      '.fdl{position:fixed;inset:0;z-index:2147483000;background:#070606;color:#fff;font-family:Inter,system-ui,sans-serif;overflow:hidden;-webkit-font-smoothing:antialiased}',
      '.fdl *{box-sizing:border-box}',
      '.fdl__stage{position:absolute;inset:0;background:radial-gradient(70% 60% at 50% 40%,#1a1512,#070606)}',
      '.fdl__remote{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:transparent}',
      '.fdl__remote.is-screen{object-fit:contain;background:#000}',
      '.fdl__remote.is-hidden{opacity:0}',
      '.fdl__self{position:absolute;right:20px;bottom:108px;width:min(24vw,250px);aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#1b1714;box-shadow:0 18px 50px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.12);z-index:4}',
      '.fdl__self video{width:100%;height:100%;object-fit:cover;transform:scaleX(-1);display:block}',
      '.fdl__self .fdl__ph{position:absolute;inset:0}',
      '.fdl__ph{display:grid;place-items:center}',
      '.fdl__ph span{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:22px;background:var(--fdl-grad);color:var(--fdl-ink)}',
      '.fdl__self .fdl__ph span{width:44px;height:44px;font-size:15px}',
      '.fdl__peerph{position:absolute;inset:0;z-index:1}',
      '.fdl__peerph span{width:120px;height:120px;font-size:40px}',
      '.fdl__top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:16px 20px 34px;background:linear-gradient(rgba(0,0,0,.7),rgba(0,0,0,0));z-index:5;flex-wrap:wrap}',
      '.fdl__who{font-weight:800;font-size:16px;letter-spacing:-.01em}',
      '.fdl__time{font-variant-numeric:tabular-nums;font-size:13.5px;color:rgba(255,255,255,.7)}',
      '.fdl__tag{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:800;letter-spacing:.04em;background:rgba(255,255,255,.1)}',
      '.fdl__tag--rec{background:#e5261d}',
      '.fdl__tag--rec i{width:7px;height:7px;border-radius:50%;background:#fff;animation:fdlb 1s steps(2) infinite}',
      '@keyframes fdlb{50%{opacity:.25}}',
      '.fdl__tag[hidden]{display:none}',
      '.fdl__status{position:absolute;inset:0;display:grid;place-items:center;text-align:center;z-index:3;padding:24px}',
      '.fdl__status[hidden]{display:none}',
      '.fdl__ring{width:132px;height:132px;margin:0 auto 22px;border-radius:50%;display:grid;place-items:center;position:relative}',
      '.fdl__ring::before,.fdl__ring::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid var(--fdl-acc);opacity:0;animation:fdlr 2.2s ease-out infinite}',
      '.fdl__ring::after{animation-delay:1.1s}',
      '@keyframes fdlr{0%{transform:scale(.8);opacity:.7}100%{transform:scale(1.5);opacity:0}}',
      '.fdl__ring span{width:104px;height:104px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:34px;background:var(--fdl-grad);color:var(--fdl-ink)}',
      '.fdl__status h2{margin:0 0 8px;font-size:24px;letter-spacing:-.02em}',
      '.fdl__status p{margin:0 auto;max-width:420px;color:rgba(255,255,255,.7);font-size:14.5px;line-height:1.55}',
      '.fdl__caps{position:absolute;left:50%;bottom:112px;transform:translateX(-50%);width:min(760px,92vw);display:flex;flex-direction:column;align-items:center;gap:6px;z-index:4;pointer-events:none}',
      '.fdl__caps div{max-width:100%;padding:7px 13px;border-radius:12px;background:rgba(0,0,0,.66);font-size:15px;line-height:1.45;text-align:center;backdrop-filter:blur(6px)}',
      '.fdl__caps b{color:var(--fdl-acc);font-weight:700;margin-right:6px}',
      '.fdl__caps .is-interim{opacity:.7}',
      '.fdl__bar{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:10px;border-radius:999px;background:rgba(22,19,17,.74);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);z-index:6}',
      '.fdl__btn{width:52px;height:52px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;background:rgba(255,255,255,.1);transition:transform .12s,background .15s;position:relative}',
      '.fdl__btn:hover{background:rgba(255,255,255,.18)}',
      '.fdl__btn:active{transform:scale(.92)}',
      '.fdl__btn.is-off{background:#fff;color:#141110}',
      '.fdl__btn.is-on{background:var(--fdl-grad);color:var(--fdl-ink)}',
      '.fdl__btn.is-rec{background:#e5261d;color:#fff}',
      '.fdl__btn[hidden]{display:none}',
      '.fdl__btn--end{width:66px;background:#e5261d}',
      '.fdl__btn--end:hover{background:#ff3b2f}',
      '.fdl__btn span{position:absolute;bottom:calc(100% + 10px);left:50%;transform:translateX(-50%);white-space:nowrap;font-size:12px;font-weight:600;padding:5px 9px;border-radius:8px;background:#000;opacity:0;pointer-events:none;transition:opacity .15s}',
      '.fdl__btn:hover span{opacity:1}',
      '.fdl__panel{position:absolute;right:0;top:0;bottom:0;width:360px;max-width:100%;padding:72px 16px 110px;background:rgba(12,11,10,.96);border-left:1px solid rgba(255,255,255,.1);overflow-y:auto;z-index:5;transform:translateX(100%);transition:transform .25s ease}',
      '.fdl__panel.is-open{transform:none}',
      '.fdl__panel h3{margin:0 0 4px;font-size:15px}',
      '.fdl__panel>p{margin:0 0 12px;font-size:12.5px;color:rgba(255,255,255,.55);line-height:1.5}',
      '.fdl__line{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.05);font-size:13.5px;line-height:1.5;margin-bottom:6px}',
      '.fdl__line small{display:block;font-size:11px;color:rgba(255,255,255,.5)}',
      '.fdl__line.is-client{border-left:2px solid var(--fdl-acc)}',
      '.fdl__toast{position:absolute;left:50%;top:70px;transform:translateX(-50%);padding:9px 14px;border-radius:12px;background:rgba(0,0,0,.8);font-size:13.5px;font-weight:600;z-index:7;max-width:90vw;text-align:center}',
      '.fdl__endcard{position:absolute;inset:0;display:grid;place-items:center;z-index:8;background:rgba(7,6,6,.92);padding:20px}',
      '.fdl__endcard>div{width:min(440px,100%);padding:26px;border-radius:22px;background:#141110;border:1px solid rgba(255,255,255,.1);text-align:center}',
      '.fdl__endcard h2{margin:0 0 6px;font-size:22px}',
      '.fdl__endcard p{margin:0 0 6px;color:rgba(255,255,255,.7);font-size:14px;line-height:1.5}',
      '.fdl__endcard ul{list-style:none;margin:14px 0;padding:0;text-align:left;display:grid;gap:6px}',
      '.fdl__endcard li{padding:9px 12px;border-radius:10px;background:rgba(255,255,255,.05);font-size:13.5px}',
      '.fdl__close{margin-top:10px;height:46px;padding:0 22px;border:0;border-radius:12px;font:inherit;font-weight:800;cursor:pointer;background:var(--fdl-grad);color:var(--fdl-ink)}',
      '.fdl__hidden{position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none}',
      '@media (max-width:640px){',
      ' .fdl__self{top:74px;bottom:auto;right:12px;width:30vw;aspect-ratio:3/4;border-radius:14px}',
      ' .fdl__bar{gap:7px;padding:8px;bottom:max(16px,env(safe-area-inset-bottom))}',
      ' .fdl__btn{width:46px;height:46px}',
      ' .fdl__btn--end{width:56px}',
      ' .fdl__btn span{display:none}',
      ' .fdl__caps{bottom:94px}',
      ' .fdl__top{padding:12px 14px 30px}',
      ' .fdl__panel{width:100%}',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return ((p[0] || '')[0] || '').toUpperCase() + ((p[1] || '')[0] || '').toUpperCase(); }
  function clock(sec) { sec = Math.max(0, Math.floor(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function gather(pc, ms) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === 'complete') return resolve();
      var done = false, finish = function () { if (!done) { done = true; resolve(); } };
      pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') finish(); });
      setTimeout(finish, ms || 3500);
    });
  }
  function pickMime() {
    var list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'];
    if (!window.MediaRecorder) return '';
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    return '';
  }

  function supported() { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  function open(o) {
    css();
    var role = o.role, me = o.selfName || 'You', peer = o.peerName || 'Guest';
    var hasRelay = (o.ice || []).some(function (s) { return [].concat(s.urls || []).some(function (u) { return /^turns?:/i.test(u); }); });
    var canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    var canRec = !!o.canRecord && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
    var root = document.createElement('div');
    root.className = 'fdl';
    root.style.setProperty('--fdl-acc', o.accent || '#ff2d1e');
    root.style.setProperty('--fdl-grad', o.accentGrad || 'linear-gradient(135deg,#7e1410,#c81e1e,#ff2d1e)');
    root.style.setProperty('--fdl-ink', o.accentInk || '#fff');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Live call with ' + peer);
    root.innerHTML =
      '<div class="fdl__stage"><div class="fdl__ph fdl__peerph" hidden><span>' + esc(initials(peer)) + '</span></div><video class="fdl__remote is-hidden" autoplay playsinline></video></div>' +
      '<div class="fdl__top"><span class="fdl__who">' + esc(peer) + '</span><span class="fdl__time" data-time></span>' +
      '<span class="fdl__tag fdl__tag--rec" data-rectag hidden><i></i>REC</span><span class="fdl__tag" data-sharetag hidden>Screen shared</span><span class="fdl__tag" data-cctag hidden>Captions on</span></div>' +
      '<div class="fdl__status" data-status><div><div class="fdl__ring"><span>' + esc(initials(peer)) + '</span></div><h2 data-st1>Starting your camera</h2><p data-st2>Allow camera and microphone when your browser asks.</p></div></div>' +
      '<div class="fdl__self"><video autoplay playsinline muted></video><div class="fdl__ph" hidden><span>' + esc(initials(me)) + '</span></div></div>' +
      '<div class="fdl__caps" data-caps aria-live="polite"></div>' +
      (role === 'admin' ? '<aside class="fdl__panel" data-panel><h3>Live notes</h3><p>Captions from both of you collect here. When the call ends, the AI turns them into a summary of what ' + esc(peer.split(/\s+/)[0]) + ' needs.</p><div data-lines></div></aside>' : '') +
      '<div class="fdl__bar">' +
      '<button class="fdl__btn" type="button" data-act="mic" aria-label="Mute">' + I.mic + '<span>Mute</span></button>' +
      '<button class="fdl__btn" type="button" data-act="cam" aria-label="Turn camera off">' + I.cam + '<span>Camera</span></button>' +
      (canShare ? '<button class="fdl__btn" type="button" data-act="share" aria-label="Share screen">' + I.screen + '<span>Share screen</span></button>' : '') +
      (SR ? '<button class="fdl__btn is-on" type="button" data-act="cc" aria-label="Captions">' + I.cc + '<span>Captions</span></button>' : '') +
      (canRec ? '<button class="fdl__btn" type="button" data-act="rec" aria-label="Record">' + I.rec + '<span>Record</span></button>' : '') +
      (role === 'admin' ? '<button class="fdl__btn" type="button" data-act="notes" aria-label="Live notes">' + I.notes + '<span>Live notes</span></button>' : '') +
      '<button class="fdl__btn fdl__btn--end" type="button" data-act="end" aria-label="End call">' + I.end + '<span>End call</span></button>' +
      '</div>';
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';

    var q = function (s) { return root.querySelector(s); };
    var remoteV = q('.fdl__remote'), selfV = q('.fdl__self video'), selfPh = q('.fdl__self .fdl__ph'), peerPh = q('.fdl__peerph');
    var st = {
      pc: null, dc: null, local: null, cam: null, mic: null, screen: null, remote: new MediaStream(), callId: o.callId || null,
      connected: false, startedAt: 0, ended: false, lines: [], capOn: !!SR, micOn: true, camOn: true, peerSharing: false, peerCam: true,
      rec: null, parts: [], saves: [], timer: null, sr: null, interim: '', capQueue: []
    };
    remoteV.srcObject = st.remote;

    function status(t1, t2) { var s = q('[data-status]'); if (!t1) { s.hidden = true; return; } s.hidden = false; q('[data-st1]').textContent = t1; q('[data-st2]').textContent = t2 || ''; }
    function toast(t) { var x = document.createElement('div'); x.className = 'fdl__toast'; x.textContent = t; root.appendChild(x); setTimeout(function () { x.remove(); }, 3600); }
    function send(obj) { try { if (st.dc && st.dc.readyState === 'open') st.dc.send(JSON.stringify(obj)); } catch (_) {} }
    function setBtn(act, on, offCls) { var b = q('[data-act="' + act + '"]'); if (b) b.classList.toggle(offCls || 'is-off', on); return b; }

    // ---------- captions ----------
    function addLine(l, mine) {
      st.lines.push(l);
      if (st.lines.length > 3000) st.lines.shift();
      var box = q('[data-lines]');
      if (box) {
        var d = document.createElement('div'); d.className = 'fdl__line' + (l.who === 'client' ? ' is-client' : '');
        d.innerHTML = '<small>' + esc(l.who === role ? 'You' : peer) + ' · ' + new Date(l.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</small>' + esc(l.text);
        box.appendChild(d); var pn = q('[data-panel]'); if (pn) pn.scrollTop = pn.scrollHeight;
      }
      st.capQueue.push({ name: mine ? 'You' : peer.split(/\s+/)[0], text: l.text, until: Date.now() + 6000 });
      if (st.capQueue.length > 2) st.capQueue.shift();
      drawCaps();
    }
    function drawCaps() {
      var now = Date.now();
      st.capQueue = st.capQueue.filter(function (c) { return c.until > now; });
      var h = st.capQueue.map(function (c) { return '<div><b>' + esc(c.name) + '</b>' + esc(c.text) + '</div>'; }).join('');
      if (st.interim && st.capOn) h += '<div class="is-interim"><b>You</b>' + esc(st.interim) + '</div>';
      q('[data-caps]').innerHTML = st.capOn ? h : '';
    }
    setInterval(function () { if (!st.ended) drawCaps(); }, 1500);
    function startCaps() {
      if (!SR || !st.capOn || !st.micOn || st.sr || st.ended || !st.connected) return;
      var r = new SR();
      r.continuous = true; r.interimResults = true;
      r.lang = o.lang || navigator.language || 'en-US';
      r.onresult = function (e) {
        var interim = '';
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var t = (e.results[i][0] || {}).transcript || '';
          if (e.results[i].isFinal) {
            t = t.trim(); if (!t) continue;
            var l = { who: role, text: t.charAt(0).toUpperCase() + t.slice(1), at: new Date().toISOString() };
            addLine(l, true); send({ t: 'cap', line: l });
          } else interim += t;
        }
        st.interim = interim.trim(); drawCaps();
      };
      r.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { st.capOn = false; setBtn('cc', false, 'is-on'); q('[data-cctag]').hidden = true; toast('Captions are blocked in this browser.'); } };
      r.onend = function () { st.sr = null; st.interim = ''; if (!st.ended && st.capOn && st.micOn) setTimeout(startCaps, 350); };
      try { r.start(); st.sr = r; } catch (_) { st.sr = null; }
      q('[data-cctag]').hidden = !st.capOn;
    }
    function stopCaps() { if (st.sr) { var r = st.sr; st.sr = null; r.onend = null; try { r.stop(); } catch (_) {} } st.interim = ''; drawCaps(); }

    // ---------- media ----------
    async function getMedia() {
      try {
        st.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } });
      } catch (e) {
        try { st.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); toast('No camera found, joining with sound only.'); }
        catch (e2) { throw new Error('Your browser did not allow the microphone. Allow it in the address bar, then try again.'); }
      }
      st.cam = st.local.getVideoTracks()[0] || null;
      st.mic = st.local.getAudioTracks()[0] || null;
      selfV.srcObject = st.cam ? new MediaStream([st.cam]) : null;
      if (!st.cam) { st.camOn = false; selfPh.hidden = false; setBtn('cam', true); }
    }
    function buildPc() {
      var pc = new RTCPeerConnection({ iceServers: o.ice || [], iceCandidatePoolSize: 2 });
      st.pc = pc;
      if (st.mic) pc.addTrack(st.mic, st.local);
      if (st.cam) pc.addTrack(st.cam, st.local);
      pc.ontrack = function (e) {
        if (st.remote.getTracks().indexOf(e.track) < 0) st.remote.addTrack(e.track);
        remoteV.classList.remove('is-hidden');
        remoteV.play && remoteV.play().catch(function () {});
      };
      pc.onconnectionstatechange = function () {
        var s = pc.connectionState;
        if (s === 'connected') onConnected();
        else if (s === 'disconnected' && st.connected) { status('Reconnecting', 'The connection dropped for a moment.'); setTimeout(function () { if (pc.connectionState === 'disconnected' && !st.ended) hangup('lost'); }, 12000); }
        else if (s === 'failed') {
          if (!st.connected) {
            var why = role === 'admin'
              ? (hasRelay ? 'Even the relay could not connect. Open Live call settings and press Test relay to check it.' : 'Your two networks blocked a direct connection. Add a free relay in Live call settings, then call again.')
              : 'The network blocked the call. Try again, or switch between WiFi and mobile data.';
            status('Could not connect', why); setTimeout(function () { if (!st.ended) hangup('failed'); }, 8000);
          }
          else hangup('lost');
        }
      };
      return pc;
    }
    function wireDc(dc) {
      st.dc = dc;
      dc.onopen = function () { send({ t: 'hello', cam: st.camOn, share: !!st.screen, rec: !!st.rec }); };
      dc.onmessage = function (e) {
        var m = {}; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'cap' && m.line && m.line.text) addLine({ who: role === 'admin' ? 'client' : 'admin', text: String(m.line.text).slice(0, 500), at: m.line.at || new Date().toISOString() }, false);
        else if (m.t === 'end') hangup('peer');
        else if (m.t === 'share') { st.peerSharing = !!m.on; remoteV.classList.toggle('is-screen', st.peerSharing); peerView(); }
        else if (m.t === 'cam' || m.t === 'hello') { if (m.cam !== undefined) { st.peerCam = !!m.cam; peerView(); } if (m.share !== undefined) { st.peerSharing = !!m.share; remoteV.classList.toggle('is-screen', st.peerSharing); } if (m.rec) q('[data-rectag]').hidden = false; }
        else if (m.t === 'rec') { q('[data-rectag]').hidden = !m.on; if (role !== 'admin') toast(m.on ? 'This call is being recorded.' : 'Recording stopped.'); }
      };
    }
    function peerView() { peerPh.hidden = st.peerCam || st.peerSharing; remoteV.style.visibility = (st.peerCam || st.peerSharing) ? 'visible' : 'hidden'; }
    function onConnected() {
      if (st.connected) { status(''); return; }
      st.connected = true; st.startedAt = Date.now();
      status('');
      st.timer = setInterval(function () { q('[data-time]').textContent = clock((Date.now() - st.startedAt) / 1000); }, 1000);
      startCaps();
      if (o.onConnected) try { o.onConnected({ callId: st.callId }); } catch (_) {}
    }

    // ---------- controls ----------
    function toggleMic() {
      if (!st.mic) return;
      st.micOn = !st.micOn; st.mic.enabled = st.micOn; var b = setBtn('mic', !st.micOn); b.innerHTML = (st.micOn ? I.mic : I.micOff) + '<span>' + (st.micOn ? 'Mute' : 'Unmute') + '</span>';
      if (st.micOn) startCaps(); else stopCaps();
    }
    function toggleCam() {
      if (!st.cam) { toast('No camera found on this device.'); return; }
      st.camOn = !st.camOn; st.cam.enabled = st.camOn; var b = setBtn('cam', !st.camOn); b.innerHTML = (st.camOn ? I.cam : I.camOff) + '<span>Camera</span>';
      selfPh.hidden = st.camOn; send({ t: 'cam', cam: st.camOn });
    }
    function videoSender() { var l = st.pc ? st.pc.getTransceivers() : []; for (var i = 0; i < l.length; i++) if (l[i].receiver && l[i].receiver.track && l[i].receiver.track.kind === 'video') return l[i].sender; return null; }
    async function toggleShare() {
      if (st.screen) return stopShare();
      try {
        var s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
        var t = s.getVideoTracks()[0]; var snd = videoSender(); if (!snd) { s.getTracks().forEach(function (x) { x.stop(); }); toast('Screen sharing is not available on this call.'); return; }
        await snd.replaceTrack(t); st.screen = s;
        st.screenV = document.createElement('video'); st.screenV.className = 'fdl__hidden'; st.screenV.muted = true; st.screenV.playsInline = true; st.screenV.srcObject = s; root.appendChild(st.screenV); st.screenV.play().catch(function () {});
        t.onended = stopShare;
        setBtn('share', true, 'is-on'); q('[data-sharetag]').hidden = false; send({ t: 'share', on: true }); toast('You are sharing your screen.');
      } catch (e) { if (e && e.name !== 'NotAllowedError') toast('Could not share the screen.'); }
    }
    async function stopShare() {
      if (!st.screen) return;
      var snd = videoSender(); try { if (snd) await snd.replaceTrack(st.cam || null); } catch (_) {}
      st.screen.getTracks().forEach(function (x) { x.stop(); }); st.screen = null; if (st.screenV) { st.screenV.remove(); st.screenV = null; }
      setBtn('share', false, 'is-on'); q('[data-sharetag]').hidden = true; send({ t: 'share', on: false });
    }
    function toggleCaps() {
      st.capOn = !st.capOn; setBtn('cc', st.capOn, 'is-on'); q('[data-cctag]').hidden = !st.capOn;
      if (st.capOn) startCaps(); else stopCaps();
      toast(st.capOn ? 'Captions on.' : 'Captions off. The AI summary only uses captions.');
    }

    // ---------- recording: both cameras (and a shared screen) drawn on one canvas, both voices mixed ----------
    function drawFit(ctx, v, x, y, w, h, cover) {
      if (!v || !v.videoWidth) return false;
      var r = v.videoWidth / v.videoHeight, R = w / h, dw, dh;
      if (cover ? r > R : r < R) { dh = h; dw = h * r; } else { dw = w; dh = w / r; }
      ctx.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); return true;
    }
    function roundClip(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function startRec() {
      var W = 1280, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var ctx = cv.getContext('2d');
      var Ac = window.AudioContext || window.webkitAudioContext, ac = Ac ? new Ac() : null, dest = ac ? ac.createMediaStreamDestination() : null;
      if (ac) {
        try { if (st.mic) ac.createMediaStreamSource(new MediaStream([st.mic])).connect(dest); } catch (_) {}
        try { var ra = st.remote.getAudioTracks(); if (ra.length) ac.createMediaStreamSource(new MediaStream(ra)).connect(dest); } catch (_) {}
      }
      var draw = function () {
        ctx.fillStyle = '#0b0a09'; ctx.fillRect(0, 0, W, H);
        var big = st.screen ? st.screenV : remoteV, pips = [];
        var bigOk = big === remoteV ? (st.peerCam || st.peerSharing) && drawFit(ctx, big, 0, 0, W, H, !st.peerSharing) : drawFit(ctx, big, 0, 0, W, H, false);
        if (!bigOk) { ctx.fillStyle = '#e8e2da'; ctx.font = '700 44px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(big === remoteV ? peer : me, W / 2, H / 2); }
        if (st.screen && st.peerCam) pips.push(remoteV);
        if (st.camOn && st.cam) pips.push(selfV);
        var pw = 256, ph = 144, x = W - pw - 20;
        pips.forEach(function (v) { ctx.save(); roundClip(ctx, x, H - ph - 20, pw, ph, 14); ctx.clip(); ctx.fillStyle = '#1b1714'; ctx.fillRect(x, H - ph - 20, pw, ph); if (v === selfV) { ctx.translate(x * 2 + pw, 0); ctx.scale(-1, 1); } drawFit(ctx, v, x, H - ph - 20, pw, ph, true); ctx.restore(); x -= pw + 12; });
      };
      // a worker clock keeps drawing even when this tab is in the background (for example while you share another window)
      var wk = null;
      try { wk = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},42)'], { type: 'text/javascript' }))); wk.onmessage = draw; } catch (_) { wk = { iv: setInterval(draw, 42), terminate: function () { clearInterval(this.iv); } }; }
      draw();
      var stream = cv.captureStream(24);
      if (dest) dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
      var mime = pickMime();
      var r = { cv: cv, ac: ac, wk: wk, stream: stream, mime: mime, part: 0, mr: null, t0: 0, cut: null };
      st.rec = r;
      function newPart() {
        var mr; try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 900000, audioBitsPerSecond: 64000 } : undefined); } catch (e) { mr = new MediaRecorder(stream); }
        var chunks = [], t0 = Date.now(), part = ++r.part;
        mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = function () { finishPart(new Blob(chunks, { type: (mr.mimeType || mime || 'video/webm').split(';')[0] }), part, Math.round((Date.now() - t0) / 1000)); };
        mr.start(1000); r.mr = mr; r.t0 = t0;
        r.cut = setTimeout(function () { if (st.rec === r && mr.state !== 'inactive') { mr.stop(); newPart(); } }, PART_MS);
      }
      newPart();
      setBtn('rec', true, 'is-rec'); q('[data-rectag]').hidden = false; send({ t: 'rec', on: true });
      toast('Recording. ' + peer.split(/\s+/)[0] + ' can see it is on.');
    }
    function stopRec() {
      var r = st.rec; if (!r) return; st.rec = null;
      clearTimeout(r.cut); try { if (r.mr && r.mr.state !== 'inactive') r.mr.stop(); } catch (_) {}
      setTimeout(function () { try { r.wk.terminate(); } catch (_) {} try { r.ac && r.ac.close(); } catch (_) {} r.stream.getTracks().forEach(function (t) { if (t.kind === 'video') t.stop(); }); }, 1500);
      setBtn('rec', false, 'is-rec'); q('[data-rectag]').hidden = true; send({ t: 'rec', on: false });
    }
    function finishPart(blob, part, sec) {
      if (!blob.size) return;
      var ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
      var name = 'call-' + peer.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + new Date().toISOString().slice(0, 10) + '-part' + part + '.' + ext;
      // 1) save to this computer
      try { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 60000); } catch (_) {}
      var item = { part: part, sec: sec, size: blob.size, state: 'Saved to your computer', name: name };
      st.parts.push(item);
      // 2) upload a copy
      if (o.onRecordingPart) {
        item.state = 'Saved to your computer · uploading';
        var pr = Promise.resolve(o.onRecordingPart({ blob: blob, part: part, sec: sec, name: name, callId: st.callId }))
          .then(function (ok) { item.state = ok === false ? 'Saved to your computer · not uploaded' : 'Saved to your computer · uploaded'; })
          .catch(function (e) { item.state = 'Saved to your computer · upload failed: ' + (e && e.message ? e.message : 'error'); })
          .then(drawEnd);
        st.saves.push(pr);
      }
      if (!st.ended) toast('Recording part ' + part + ' saved.');
      drawEnd();
    }

    // ---------- end ----------
    var endCard = null;
    function drawEnd() {
      if (!endCard) return;
      var dur = st.startedAt ? Math.round((st.endedAt - st.startedAt) / 1000) : 0;
      endCard.innerHTML = '<div><h2>' + (st.connected ? 'Call ended' : st.endText || 'Call cancelled') + '</h2>' +
        (dur ? '<p>' + esc(peer) + ' · ' + clock(dur) + '</p>' : '') +
        (st.parts.length ? '<ul>' + st.parts.map(function (p) { return '<li>Recording part ' + p.part + ' (' + clock(p.sec) + ')<br /><small style="color:rgba(255,255,255,.6)">' + esc(p.state) + '</small></li>'; }).join('') + '</ul>' : '') +
        (role === 'admin' && st.connected ? '<p>' + (st.lines.length ? 'The AI summary is in the Live calls section for this client.' : 'No captions were captured, so there is no AI summary for this call.') + '</p>' : '') +
        '<button class="fdl__close" type="button" data-act="close">Close</button></div>';
    }
    function cleanup() {
      clearInterval(st.timer); stopCaps(); stopRec(); stopShare();
      if (st.local) st.local.getTracks().forEach(function (t) { t.stop(); });
      try { st.pc && st.pc.close(); } catch (_) {}
      window.removeEventListener('pagehide', onHide);
    }
    async function hangup(reason) {
      if (st.ended) return; st.ended = true; st.endedAt = Date.now();
      if (reason !== 'peer') send({ t: 'end' });
      cleanup();
      st.endText = reason === 'declined' ? peer.split(/\s+/)[0] + ' declined' : reason === 'missed' ? 'No answer' : reason === 'failed' ? 'Could not connect' : '';
      endCard = document.createElement('div'); endCard.className = 'fdl__endcard'; root.appendChild(endCard); drawEnd();
      try { if (o.onEnd) await o.onEnd({ callId: st.callId, reason: reason, lines: st.lines.slice(), durationSec: st.startedAt ? Math.round((st.endedAt - st.startedAt) / 1000) : 0, connected: st.connected }); } catch (_) {}
    }
    function close() {
      if (!st.ended) { hangup('me'); return; }
      root.remove(); document.documentElement.style.overflow = '';
      if (o.onClose) o.onClose();
    }
    function onHide() { if (!st.ended && o.beacon) { try { navigator.sendBeacon(o.beacon(st.callId), new Blob([JSON.stringify({ lines: st.lines, durationSec: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : 0 })], { type: 'application/json' })); } catch (_) {} } }
    window.addEventListener('pagehide', onHide);

    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'mic') toggleMic();
      else if (a === 'cam') toggleCam();
      else if (a === 'share') toggleShare();
      else if (a === 'cc') toggleCaps();
      else if (a === 'rec') { if (st.rec) stopRec(); else if (!st.connected) toast('Recording starts once you are connected.'); else startRec(); }
      else if (a === 'notes') { var p = q('[data-panel]'); p.classList.toggle('is-open'); setBtn('notes', p.classList.contains('is-open'), 'is-on'); }
      else if (a === 'end') { if (st.connected && !confirm('End the call for both of you?')) return; hangup('me'); }
      else if (a === 'close') close();
    });

    // ---------- connect ----------
    (async function run() {
      try {
        await getMedia();
        var pc = buildPc();
        if (o.mode === 'call') {
          if (!st.cam) pc.addTransceiver('video', { direction: 'sendrecv' });
          wireDc(pc.createDataChannel('fd'));
          status('Calling ' + peer.split(/\s+/)[0], 'Getting the line ready.');
          await pc.setLocalDescription(await pc.createOffer());
          await gather(pc, hasRelay ? 6000 : 3500);
          var r = await o.sendOffer(pc.localDescription.sdp);
          st.callId = r.callId;
          status('Calling ' + peer.split(/\s+/)[0], r.emailed ? 'We emailed them a join link. They can also join from their project page.' : 'They will see a Join live call button on their project page.');
          var t0 = Date.now();
          while (!st.ended && Date.now() - t0 < 15 * 60 * 1000) {
            await sleep(2000);
            if (st.ended) return;
            var a = null; try { a = await o.pollAnswer(st.callId); } catch (_) { continue; }
            if (a && a.answer) { status('Connecting', 'Almost there.'); await pc.setRemoteDescription({ type: 'answer', sdp: a.answer }); return; }
            if (a && ['declined', 'cancelled', 'missed', 'ended'].indexOf(a.status) >= 0) { hangup(a.status === 'declined' ? 'declined' : 'missed'); return; }
          }
          if (!st.ended) hangup('missed');
        } else {
          pc.ondatachannel = function (e) { wireDc(e.channel); };
          status('Joining', 'Connecting you to ' + peer + '.');
          await pc.setRemoteDescription({ type: 'offer', sdp: o.offer });
          pc.getTransceivers().forEach(function (t) { try { t.direction = 'sendrecv'; } catch (_) {} });
          await pc.setLocalDescription(await pc.createAnswer());
          await gather(pc, hasRelay ? 6000 : 3500);
          await o.sendAnswer(pc.localDescription.sdp);
          status('Connecting', 'Almost there.');
          setTimeout(function () { if (!st.connected && !st.ended) status('Still connecting', 'If this takes long, end the call and join again.'); }, 15000);
        }
      } catch (e) {
        status('Could not start the call', (e && e.message) || 'Please try again.');
        setTimeout(function () { if (!st.ended) hangup('failed'); }, 4000);
      }
    })();

    return { end: function () { hangup('me'); }, close: close, state: st };
  }

  window.FDLive = { open: open, supported: supported, captions: !!SR };
})();
