// FD Team group calls: everyone's video in a grid (WebRTC mesh, up to about 6 people),
// live captions from each person's own browser (free, built in; best in Chrome), typed notes for iPhone,
// and the AI meeting summary when it ends. Used by /team (workers, HR) and /admin.
// window.FDTeamCall.open({ base, callId | start: {title,type,invite,urgent}, canEnd, onEnd })
(function () {
  'use strict';
  if (window.FDTeamCall) return;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  var I = {
    share: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4M12 13V8M9.5 10.5 12 8l2.5 2.5"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
    micOff: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m2 2 20 20M9 9v1a3 3 0 0 0 5 2.2M15 9.3V5a3 3 0 0 0-5.7-1.3M19 10a7 7 0 0 1-1.2 3.9M5 10a7 7 0 0 0 11 5.7M12 17v5"/></svg>',
    cam: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3"/></svg>',
    camOff: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m2 2 20 20M16 16v1a1 1 0 0 1-1 1H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2m4 0h5a1 1 0 0 1 1 1v3l6-3v10"/></svg>',
    cc: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10.5a2.5 2.5 0 1 0 0 3M17 10.5a2.5 2.5 0 1 0 0 3"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    end: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 9c-3.2 0-6.2.9-8.7 2.6-.8.5-1.1 1.5-.8 2.4l.7 1.8c.3.8 1.2 1.3 2.1 1.1l3-.7c.8-.2 1.3-.9 1.3-1.7v-1.6c.8-.2 1.6-.3 2.4-.3s1.6.1 2.4.3v1.6c0 .8.5 1.5 1.3 1.7l3 .7c.9.2 1.8-.3 2.1-1.1l.7-1.8c.3-.9 0-1.9-.8-2.4C18.2 9.9 15.2 9 12 9z"/></svg>',
    people: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>'
  };
  function css() {
    if (document.getElementById('tcCss')) return;
    var st = document.createElement('style'); st.id = 'tcCss';
    st.textContent = [
      '.tc{position:fixed;inset:0;z-index:2147483000;background:#070606;color:#fff;font-family:Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column}',
      '.tc *{box-sizing:border-box}',
      '.tc__top{display:flex;align-items:center;gap:10px;padding:14px 18px;padding-top:calc(14px + env(safe-area-inset-top));flex-wrap:wrap}',
      '.tc__title{font-weight:800;font-size:16px;letter-spacing:-.01em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:50vw}',
      '.tc__time{font-variant-numeric:tabular-nums;font-size:13px;color:rgba(255,255,255,.65)}',
      '.tc__tag{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:rgba(255,255,255,.08);color:rgba(255,255,255,.8)}',
      '.tc__tag--cc{background:rgba(255,77,61,.16);color:#ffb3a8}',
      '.tc__tag i{width:7px;height:7px;border-radius:50%;background:#ff4d3d;animation:tcb 1.2s steps(2) infinite}',
      '@keyframes tcb{50%{opacity:.25}}',
      '.tc__grid{flex:1;display:grid;gap:10px;padding:0 14px;min-height:0;grid-auto-rows:1fr}',
      '.tc__grid[data-n="1"]{grid-template-columns:1fr}',
      '.tc__grid[data-n="2"]{grid-template-columns:1fr 1fr}',
      '.tc__grid[data-n="3"],.tc__grid[data-n="4"]{grid-template-columns:1fr 1fr}',
      '.tc__grid[data-n="5"],.tc__grid[data-n="6"]{grid-template-columns:repeat(3,1fr)}',
      '.tc__grid[data-n="7"],.tc__grid[data-n="8"],.tc__grid[data-n="9"]{grid-template-columns:repeat(3,1fr)}',
      '@media (max-width:640px){.tc__grid[data-n="2"]{grid-template-columns:1fr}.tc__grid[data-n="5"],.tc__grid[data-n="6"],.tc__grid[data-n="7"],.tc__grid[data-n="8"],.tc__grid[data-n="9"]{grid-template-columns:1fr 1fr}}',
      '.tc__tile{position:relative;border-radius:18px;overflow:hidden;background:radial-gradient(70% 60% at 50% 40%,#211a17,#0e0b0a);border:1px solid rgba(255,255,255,.07);min-height:0}',
      '.tc__tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:transparent}',
      '.tc__tile.is-me video{transform:scaleX(-1)}',
      '.tc__tile.is-talk{box-shadow:0 0 0 2px #ff4d3d inset}',
      '.tc__ph{position:absolute;inset:0;display:grid;place-items:center}',
      '.tc__ph span{width:76px;height:76px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:26px;background:linear-gradient(135deg,#ff4d3d,#8f0c1f);overflow:hidden}',
      '.tc__ph img{width:100%;height:100%;object-fit:cover}',
      '.tc__tile.has-video .tc__ph{display:none}',
      '.tc__name{position:absolute;left:10px;bottom:10px;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.55);font-size:12.5px;font-weight:600;backdrop-filter:blur(6px)}',
      '.tc__name em{font-style:normal;font-size:10px;font-weight:800;letter-spacing:.06em;padding:1px 6px;border-radius:6px;background:rgba(255,77,61,.3);color:#ffc2b9}',
      '.tc__state{position:absolute;right:10px;top:10px;font-size:11px;padding:3px 8px;border-radius:999px;background:rgba(0,0,0,.5);color:rgba(255,255,255,.75)}',
      '.tc__caps{padding:10px 18px 0;min-height:64px;display:flex;flex-direction:column;align-items:center;gap:5px}',
      '.tc__caps div{max-width:min(760px,100%);padding:6px 12px;border-radius:12px;background:rgba(255,255,255,.07);font-size:14.5px;line-height:1.45;text-align:center}',
      '.tc__caps b{color:#ff8a7a;font-weight:700;margin-right:6px}',
      '.tc__caps .is-interim{opacity:.6}',
      '.tc__note{display:flex;gap:8px;max-width:640px;width:calc(100% - 28px);margin:8px auto 0}',
      '.tc__note[hidden]{display:none}',
      '.tc__note input{flex:1;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;padding:0 14px;font:15px Inter,system-ui,sans-serif;outline:none}',
      '.tc__note button{height:44px;padding:0 16px;border-radius:12px;border:0;background:#c8102e;color:#fff;font-weight:700;cursor:pointer}',
      '.tc__bar{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;padding:14px 14px calc(16px + env(safe-area-inset-bottom))}',
      '.tc__btn{width:52px;height:52px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;background:rgba(255,255,255,.1);transition:transform .12s,background .15s}',
      '.tc__btn:hover{background:rgba(255,255,255,.18)}',
      '.tc__btn:active{transform:scale(.92)}',
      '.tc__btn.is-off{background:#fff;color:#141110}',
      '.tc__btn.is-on{background:linear-gradient(135deg,#ff4d3d,#c8102e)}',
      '.tc__btn--end{width:68px;border-radius:999px;background:#e5261d}',
      '.tc__sharing{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(100% + 8px);padding:6px 12px;border-radius:999px;background:#e5261d;color:#fff;font:600 12px/1.2 system-ui,sans-serif;white-space:nowrap}',
      '.tc__btn--end:hover{background:#ff3b2f}',
      '.tc__endall{height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:none;color:#fff;font-weight:700;font-size:13px;cursor:pointer}',
      '.tc__msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:24px;background:rgba(7,6,6,.92);z-index:3}',
      '.tc__msg h2{margin:0 0 8px;font-size:22px}',
      '.tc__msg p{margin:0 auto 6px;max-width:440px;color:rgba(255,255,255,.7);font-size:14.5px;line-height:1.55}',
      '.tc__sum{max-width:520px;margin:14px auto 0;text-align:left;font-size:14px;line-height:1.5;color:#ddd}',
      '.tc__sum h4{margin:12px 0 4px;font-size:12px;letter-spacing:.1em;color:#ff8a7a}',
      '.tc__sum li{margin:3px 0}',
      '.tc__close{margin-top:18px;height:44px;padding:0 22px;border-radius:999px;border:0;background:#fff;color:#111;font-weight:800;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(st);
  }
  async function api(url, opt) {
    opt = opt || {};
    var r = await fetch(url, { method: opt.method || 'GET', headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined, credentials: 'same-origin', keepalive: !!opt.keepalive });
    var j = {}; try { j = await r.json(); } catch (_) {}
    if (!r.ok) throw new Error(j.error || 'Something went wrong.');
    return j;
  }
  function waitIce(pc) {
    return new Promise(function (res) {
      if (pc.iceGatheringState === 'complete') return res();
      var t = setTimeout(res, 2500);
      pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }

  var canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  function open(o) {
    o = o || {}; css();
    var base = o.base; var st = { id: o.callId || null, me: null, gen: 0, seq: 0, lsince: '', peers: {}, local: null, ice: [], mic: true, cam: true, cc: !!SR, ended: false, t0: Date.now(), queue: [], lines: [], interim: '', call: null };
    var el = document.createElement('div'); el.className = 'tc';
    el.innerHTML = '<div class="tc__top"><span class="tc__title">Connecting…</span><span class="tc__time">0:00</span><span class="tc__tag" data-people>' + I.people + ' 1</span>' +
      '<span class="tc__tag tc__tag--cc"><i></i>Captions on · the AI reads them</span><span style="flex:1"></span><button class="tc__endall" type="button" hidden>End for everyone</button></div>' +
      '<div class="tc__grid" data-n="1"></div><div class="tc__caps"></div>' +
      '<form class="tc__note"' + (SR ? ' hidden' : '') + '><input placeholder="' + (SR ? 'Type a note for the meeting' : 'Captions need Chrome. Type what you say here') + '" maxlength="500" /><button>Add</button></form>' +
      '<div class="tc__bar"><button class="tc__btn" data-a="mic" title="Microphone">' + I.mic + '</button><button class="tc__btn" data-a="cam" title="Camera">' + I.cam + '</button>' +
      '<button class="tc__btn ' + (SR ? 'is-on' : '') + '" data-a="cc" title="Captions">' + I.cc + '</button><button class="tc__btn" data-a="note" title="Type a note">' + I.note + '</button>' +
      (canShare ? '<button class="tc__btn" data-a="share" title="Share your screen">' + I.share + '</button>' : '') + '<div class="tc__sharing" hidden>You are sharing your screen</div>' +
      '<button class="tc__btn tc__btn--end" data-a="leave" title="Leave">' + I.end + '</button></div>';
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    var grid = el.querySelector('.tc__grid'); var caps = el.querySelector('.tc__caps');
    var timer = setInterval(function () { var s = Math.floor((Date.now() - st.t0) / 1000); el.querySelector('.tc__time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 1000);
    var poller = 0; var flusher = 0; var rec = null;

    function tile(pid, name, role, avatar, me) {
      var t = grid.querySelector('[data-pid="' + pid + '"]');
      if (!t) {
        t = document.createElement('div'); t.className = 'tc__tile' + (me ? ' is-me' : ''); t.dataset.pid = pid;
        t.innerHTML = '<video autoplay playsinline' + (me ? ' muted' : '') + '></video><div class="tc__ph"><span>' + (avatar ? '<img src="' + esc(avatar) + '" alt="">' : esc(initials(name))) + '</span></div>' +
          '<span class="tc__name">' + esc(me ? 'You' : name) + (role === 'hr' ? ' <em>HR</em>' : role === 'admin' ? ' <em>ADMIN</em>' : '') + '</span>' + (me ? '' : '<span class="tc__state">Connecting…</span>');
        grid.appendChild(t);
      }
      grid.dataset.n = String(Math.min(9, grid.children.length));
      return t;
    }
    function setVideo(t, stream) { var v = t.querySelector('video'); if (v.srcObject !== stream) v.srcObject = stream; var on = stream && stream.getVideoTracks().some(function (k) { return k.enabled && k.readyState === 'live'; }); t.classList.toggle('has-video', !!on); }
    function dropPeer(pid) { var p = st.peers[pid]; if (p) { try { p.pc.close(); } catch (_) {} delete st.peers[pid]; } var t = grid.querySelector('[data-pid="' + pid + '"]'); if (t) t.remove(); grid.dataset.n = String(Math.max(1, grid.children.length)); }
    function newPc(pid, info) {
      if (st.peers[pid]) { try { st.peers[pid].pc.close(); } catch (_) {} }
      var pc = new RTCPeerConnection({ iceServers: st.ice });
      if (st.local || st.screen) outTracks().forEach(function (x) { pc.addTrack(x[0], x[1]); });
      else { pc.addTransceiver('audio', { direction: 'recvonly' }); pc.addTransceiver('video', { direction: 'recvonly' }); }
      var t = tile(pid, info.name, info.role, info.avatar, false);
      var rs = new MediaStream();
      pc.ontrack = function (e) { (e.streams[0] || rs).getTracks().forEach(function (k) { if (!rs.getTracks().includes(k)) rs.addTrack(k); k.onunmute = function () { setVideo(t, rs); }; }); setVideo(t, rs); };
      pc.onconnectionstatechange = function () {
        var s = t.querySelector('.tc__state'); if (s) { s.textContent = pc.connectionState === 'connected' ? '' : pc.connectionState === 'failed' ? 'Reconnecting…' : 'Connecting…'; s.style.display = pc.connectionState === 'connected' ? 'none' : ''; }
        if (pc.connectionState === 'failed' && st.me < pid) setTimeout(function () { offer(pid, info); }, 800);
      };
      st.peers[pid] = { pc: pc, info: info, stream: rs, added: Date.now() };
      return pc;
    }
    // what we send: our microphone, plus the shared screen (if sharing) or the camera
    function outTracks() {
      var out = []; var ms = st.local || st.screen;
      if (st.local) st.local.getAudioTracks().forEach(function (k) { out.push([k, ms]); });
      if (st.screen) st.screen.getVideoTracks().forEach(function (k) { out.push([k, ms]); });
      else if (st.local) st.local.getVideoTracks().forEach(function (k) { out.push([k, ms]); });
      return out;
    }
    function vSender(pc) { var l = pc.getSenders(); for (var i = 0; i < l.length; i++) if (l[i].track && l[i].track.kind === 'video') return l[i]; return null; }
    async function useVideo(track) { // swap what we send without reconnecting; rebuild the link only where there is no video yet
      var ids = Object.keys(st.peers);
      for (var i = 0; i < ids.length; i++) { var p = st.peers[ids[i]]; var snd = vSender(p.pc); if (snd && track) { try { await snd.replaceTrack(track); continue; } catch (_) {} } await offer(ids[i], p.info).catch(function () {}); }
      var me = grid.querySelector('.is-me'); if (me) setVideo(me, st.screen || st.local);
    }
    async function toggleShare(b) {
      if (st.screen) return stopShare(b);
      try {
        var s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
        st.screen = s; var t = s.getVideoTracks()[0]; t.onended = function () { stopShare(b); };
        b.classList.add('is-on'); el.querySelector('.tc__sharing').hidden = false; await useVideo(t);
        st.queue.push({ text: '(shared their screen)', at: new Date().toISOString(), typed: true });
      } catch (e) { if (e && e.name !== 'NotAllowedError') alert('Could not share the screen on this device.'); }
    }
    async function stopShare(b) {
      if (!st.screen) return; var s = st.screen; st.screen = null; s.getTracks().forEach(function (k) { k.stop(); });
      b.classList.remove('is-on'); el.querySelector('.tc__sharing').hidden = true;
      var cam = st.local && st.local.getVideoTracks()[0]; await useVideo(cam || null);
    }
    async function offer(pid, info) {
      var pc = newPc(pid, info);
      var off = await pc.createOffer(); await pc.setLocalDescription(off); await waitIce(pc);
      await api(base + '/' + st.id + '/signal', { method: 'POST', body: { to: pid, kind: 'offer', sdp: pc.localDescription.sdp, gen: st.gen } }).catch(function () {});
    }
    async function onSignal(sg, peersById) {
      var info = peersById[sg.from] || (st.peers[sg.from] || {}).info || { name: 'Guest' };
      if (sg.kind === 'bye') return dropPeer(sg.from);
      if (sg.kind === 'offer') {
        var pc = newPc(sg.from, info);
        await pc.setRemoteDescription({ type: 'offer', sdp: sg.sdp });
        var ans = await pc.createAnswer(); await pc.setLocalDescription(ans); await waitIce(pc);
        await api(base + '/' + st.id + '/signal', { method: 'POST', body: { to: sg.from, kind: 'answer', sdp: pc.localDescription.sdp, gen: st.gen } }).catch(function () {});
      } else if (sg.kind === 'answer') {
        var p = st.peers[sg.from]; if (p && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: sg.sdp }).catch(function () {});
      }
    }
    function drawCaps() {
      var last = st.lines.slice(-3);
      caps.innerHTML = last.map(function (l) { return '<div><b>' + esc(l.me ? 'You' : String(l.name).split(' ')[0]) + '</b>' + esc(l.text) + '</div>'; }).join('') + (st.interim ? '<div class="is-interim"><b>You</b>' + esc(st.interim) + '</div>' : '');
    }
    async function poll() {
      if (st.ended) return;
      try {
        var r = await api(base + '/' + st.id + '/poll?since=' + st.seq + '&lsince=' + encodeURIComponent(st.lsince));
        st.call = r.call;
        if (r.call.status !== 'live') return finish(null, true);
        var byId = {}; r.call.peers.forEach(function (p) { byId[p.id] = p; });
        el.querySelector('[data-people]').innerHTML = I.people + ' ' + r.call.peers.length;
        for (var i = 0; i < r.signals.length; i++) { await onSignal(r.signals[i], byId).catch(function () {}); }
        st.seq = Math.max(st.seq, r.seq || 0);
        Object.keys(st.peers).forEach(function (pid) { if (!byId[pid] && Date.now() - (st.peers[pid].added || 0) > 15000) dropPeer(pid); });
        (r.lines || []).forEach(function (l) { if (l.at > st.lsince) st.lsince = l.at; if (!st.lines.some(function (x) { return x.at === l.at && x.text === l.text; })) st.lines.push({ name: l.name, text: l.text, at: l.at, me: false }); });
        drawCaps();
      } catch (e) { /* keep trying */ }
    }
    function startCaptions() {
      if (!SR || rec || !st.cc || !st.mic) return;
      try {
        rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = o.lang || 'en-NG';
        rec.onresult = function (e) {
          var interim = '';
          for (var i = e.resultIndex; i < e.results.length; i++) { var t = e.results[i][0].transcript.trim(); if (!t) continue; if (e.results[i].isFinal) { var line = { text: t, at: new Date().toISOString() }; st.queue.push(line); st.lines.push({ name: 'You', text: t, at: line.at, me: true }); } else interim += t + ' '; }
          st.interim = interim.trim(); drawCaps();
        };
        rec.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { st.cc = false; el.querySelector('[data-a="cc"]').classList.remove('is-on'); el.querySelector('.tc__note').hidden = false; } };
        rec.onend = function () { rec = null; if (!st.ended && st.cc && st.mic) setTimeout(startCaptions, 300); };
        rec.start();
      } catch (_) { rec = null; }
    }
    function stopCaptions() { if (rec) { try { rec.onend = null; rec.stop(); } catch (_) {} rec = null; } st.interim = ''; drawCaps(); }
    async function flush() { if (!st.queue.length || !st.id) return; var q = st.queue.splice(0, 40); await api(base + '/' + st.id + '/lines', { method: 'POST', body: { lines: q } }).catch(function () { st.queue = q.concat(st.queue); }); }
    async function finish(meeting, byOthers) {
      if (st.ended) return; st.ended = true;
      clearInterval(poller); clearInterval(timer); clearInterval(flusher); stopCaptions();
      await flush();
      Object.keys(st.peers).forEach(dropPeer);
      if (st.local) st.local.getTracks().forEach(function (k) { k.stop(); });
      if (st.screen) { st.screen.getTracks().forEach(function (k) { k.stop(); }); st.screen = null; }
      var sum = meeting && meeting.summary;
      var box = document.createElement('div'); box.className = 'tc__msg';
      box.innerHTML = '<div><h2>' + (byOthers ? 'The meeting has ended' : meeting ? 'Meeting ended' : 'You left the meeting') + '</h2>' +
        (meeting ? '<p>' + esc(meeting.minutes) + ' min. The AI has the captions and will keep the summary in the app.</p>' : byOthers ? '<p>The host ended the meeting for everyone. The AI keeps the notes in the app.</p>' : '<p>The others can carry on without you.</p>') +
        (sum ? '<div class="tc__sum">' + (sum.actions && sum.actions.length ? '<h4>ACTIONS</h4><ul>' + sum.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') + (sum.decisions && sum.decisions.length ? '<h4>DECISIONS</h4><ul>' + sum.decisions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '') + (sum.topics && sum.topics.length ? '<h4>TOPICS</h4><p style="text-align:left;margin:0">' + esc(sum.topics.join(', ')) + '</p>' : '') + '</div>' : '') +
        '<button class="tc__close" type="button">Close</button></div>';
      el.appendChild(box);
      box.querySelector('.tc__close').onclick = function () { el.remove(); document.body.style.overflow = ''; if (o.onEnd) o.onEnd(meeting); };
    }
    async function leave(endAll) {
      try { var r = await api(base + '/' + st.id + '/leave', { method: 'POST', body: { end: !!endAll } }); finish(r.meeting, false); } catch (_) { finish(null, false); }
    }
    el.querySelector('.tc__bar').onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'leave') return leave(false);
      if (a === 'share') return toggleShare(b);
      if (a === 'mic') { st.mic = !st.mic; if (st.local) st.local.getAudioTracks().forEach(function (k) { k.enabled = st.mic; }); b.classList.toggle('is-off', !st.mic); b.innerHTML = st.mic ? I.mic : I.micOff; if (st.mic) startCaptions(); else stopCaptions(); }
      if (a === 'cam') { st.cam = !st.cam; if (st.local) st.local.getVideoTracks().forEach(function (k) { k.enabled = st.cam; }); b.classList.toggle('is-off', !st.cam); b.innerHTML = st.cam ? I.cam : I.camOff; var me = grid.querySelector('.is-me'); if (me) setVideo(me, st.local); }
      if (a === 'cc') { if (!SR) { el.querySelector('.tc__note').hidden = false; return; } st.cc = !st.cc; b.classList.toggle('is-on', st.cc); if (st.cc) startCaptions(); else stopCaptions(); }
      if (a === 'note') { var f = el.querySelector('.tc__note'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); }
    };
    el.querySelector('.tc__note').onsubmit = function (e) { e.preventDefault(); var i = e.target.querySelector('input'); var t = i.value.trim(); if (!t) return; var line = { text: t, at: new Date().toISOString(), typed: true }; st.queue.push(line); st.lines.push({ name: 'You', text: t, at: line.at, me: true }); i.value = ''; drawCaps(); flush(); };
    el.querySelector('.tc__endall').onclick = function () { if (confirm('End the meeting for everyone?')) leave(true); };
    window.addEventListener('pagehide', function () { if (!st.ended && st.id) { try { navigator.sendBeacon && navigator.sendBeacon(base + '/' + st.id + '/leave', new Blob([JSON.stringify({})], { type: 'application/json' })); } catch (_) {} } }, { once: true });

    (async function go() {
      try {
        try { st.local = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: { ideal: 640 }, height: { ideal: 480 } } }); }
        catch (e1) { try { st.local = await navigator.mediaDevices.getUserMedia({ audio: true }); st.cam = false; } catch (e2) { st.local = null; st.mic = false; st.cam = false; } }
        var r = o.start ? await api(base, { method: 'POST', body: o.start }) : await api(base + '/' + o.callId + '/join', { method: 'POST' });
        st.id = r.call.id; st.me = r.me; st.gen = r.gen; st.seq = r.seq || 0; st.ice = r.ice || []; st.call = r.call;
        el.querySelector('.tc__title').textContent = r.call.title;
        if (o.canEnd || r.call.organizerId === o.myId) el.querySelector('.tc__endall').hidden = false;
        var meT = tile(st.me, 'You', null, o.avatar || '', true); if (st.local) setVideo(meT, st.local);
        var mb = el.querySelector('[data-a="mic"]'); var cb = el.querySelector('[data-a="cam"]');
        if (!st.mic) { mb.classList.add('is-off'); mb.innerHTML = I.micOff; } if (!st.cam) { cb.classList.add('is-off'); cb.innerHTML = I.camOff; }
        for (var i = 0; i < r.call.peers.length; i++) { var p = r.call.peers[i]; if (p.id !== st.me) { await offer(p.id, p); st.peers[p.id].added = Date.now(); } }
        poller = setInterval(poll, 1500); flusher = setInterval(flush, 4000);
        startCaptions();
      } catch (e) {
        var box = document.createElement('div'); box.className = 'tc__msg';
        box.innerHTML = '<div><h2>Could not join</h2><p>' + esc(e.message) + '</p><button class="tc__close" type="button">Close</button></div>';
        el.appendChild(box); box.querySelector('.tc__close').onclick = function () { clearInterval(timer); if (st.local) st.local.getTracks().forEach(function (k) { k.stop(); }); el.remove(); document.body.style.overflow = ''; };
      }
    })();
    return { leave: leave };
  }
  window.FDTeamCall = { open: open, captions: !!SR };
})();
