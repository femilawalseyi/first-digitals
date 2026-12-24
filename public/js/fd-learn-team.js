/* Team sentence learning panel (Settings tab). Task 28.
   A second 20 MB space, separate from the Assistant's. It teaches the team AI to read the tone of full sentences
   (upset, sad, worried, happy) and spot rude lines. One switch; stops at 20 MB and switches itself off. */
(function () {
  'use strict';
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';
  var card = null, S = null, stepping = false, timer = null, tabId = Math.random().toString(36).slice(2);
  function mb(b) { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : Math.round(b / 1024) + ' KB'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(x) { return Math.round((Number(x) || 0) * 100) + '%'; }
  function api(method, url, body) { return fetch(url, { method: method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }); }
  function build() {
    var set = document.getElementById('tab_settings'); if (!set) return false;
    if (document.getElementById('fdLearnTeam')) return true;
    var after = document.getElementById('fdLearn'); if (!after) return false; // wait for the Assistant card (styles come from it)
    card = document.createElement('section'); card.className = 'card fl-card'; card.id = 'fdLearnTeam'; card.style.marginTop = '22px';
    card.innerHTML = '<h2>Team AI: reading full sentences</h2>' +
      '<p class="muted">A second learning space, separate from the Assistant\'s. The team AI already reads every chat sentence by sentence with its own rules. This adds learning from labelled sentences (Hugging Face) so it can also tell when a whole sentence sounds upset, worried or happy, and when it is rude. Up to <span data-cap>20 MB</span> each time you switch it on.</p>' +
      '<div class="fl-row"><div><b>Learning</b><small data-sub>Checking…</small></div><button class="fl-sw" data-on role="switch" aria-checked="false" aria-label="Team learning on or off" disabled></button></div>' +
      '<div class="fl-bar" data-bar><i></i></div><div class="fl-nums"><span data-bytes>0 KB</span><span data-capb>20 MB</span></div>' +
      '<div class="fl-state" data-state></div>' +
      '<div class="fl-state" data-reader></div>' +
      '<div class="fl-safe is-wait" data-safe>' + SHIELD + '<div data-safetx>Each new version must read unseen sentences well, and must never call a polite work sentence rude, before the team AI uses it.</div></div>' +
      '<div class="fl-warn" data-warn hidden></div>' +
      '<div class="fl-row" style="margin-top:8px"><div><b>Use what it learned</b><small>Turn off and the team AI goes back to its rules only, straight away.</small></div><button class="fl-sw" data-use role="switch" aria-checked="true" aria-label="Use team learning" disabled></button></div>' +
      '<a class="fl-open" data-open href="#" target="_blank" rel="noopener noreferrer">' + LOCK + 'Open team training data<span>Admin only · 6-digit code</span></a>';
    after.parentNode.insertBefore(card, after.nextSibling);
    card.querySelector('[data-on]').addEventListener('click', function () { var on = this.getAttribute('aria-checked') !== 'true'; this.disabled = true; api('POST', '/api/learn-team/toggle', { on: on }).then(function (s) { paint(s); if (s.on) loop(); }).catch(function () { paint(S); }); });
    card.querySelector('[data-use]').addEventListener('click', function () { var use = this.getAttribute('aria-checked') !== 'true'; this.disabled = true; api('POST', '/api/learn-team/use', { use: use }).then(paint).catch(function () { paint(S); }); });
    return true;
  }
  function paint(s) {
    if (!s || !card) return; var keep = S && S.link; S = s; if (!S.link && keep) S.link = keep;
    var q = function (k) { return card.querySelector('[data-' + k + ']'); };
    var on = q('on'); on.disabled = false; on.setAttribute('aria-checked', s.on ? 'true' : 'false');
    var use = q('use'); use.disabled = false; use.setAttribute('aria-checked', s.use ? 'true' : 'false');
    q('bar').querySelector('i').style.width = Math.min(100, s.bytes / s.cap * 100).toFixed(1) + '%'; q('bar').classList.toggle('is-on', !!s.on);
    q('cap').textContent = mb(s.cap); q('capb').textContent = mb(s.cap); q('bytes').textContent = mb(s.bytes) + ' read this round · round ' + s.round;
    q('sub').textContent = s.on ? (s.slow ? 'On. The source asked us to slow down; it carries on in a moment.' : 'On. Learning while this app is open, and once a day by itself.') : s.full ? 'Round ' + s.round + ' done. Switch on any time for another ' + mb(s.cap) + '.' : s.stopped === 'sources' ? 'Everything on the allowed list is read. Switch on again later.' : s.bytes ? 'Off. Switch on to finish this round.' : 'Off. Switch on and it does the rest.';
    q('state').innerHTML = s.rows ? 'Read ' + Number(s.rows).toLocaleString() + ' sentences: ' + Number(s.perKind.tone || 0).toLocaleString() + ' for tone, ' + Number(s.perKind.rude || 0).toLocaleString() + ' for rude or not.' + (s.on && s.lastSource ? ' Last: ' + esc(s.lastSource) + '.' : '') : '';
    var rd = s.reader; q('reader').innerHTML = !rd ? '' : '<b>Sentence reader:</b> ' + (rd.ready ? 'ready. Rules, the meaning model and the rude model read every chat sentence together; this learning space adds a small vote.' : rd.disabled ? 'switched off on this server, so rules only.' : rd.error ? 'rules only for now (' + esc(rd.error) + '). It tries again by itself.' : rd.loading ? 'getting its free models ready (about 57 MB, once). Rules cover it meanwhile.' : 'starts with the first chat message. Rules cover it until then.');
    var ex = s.model && s.model.exam; var live = s.model && s.model.state === 'live';
    q('safe').className = 'fl-safe ' + (live ? 'is-ok' : ex ? 'is-bad' : 'is-wait');
    q('safetx').innerHTML = live ? 'Version ' + s.model.version + ' passed: tone ' + pct(ex && ex.kinds.tone.balanced) + ', rudeness ' + pct(ex && ex.kinds.rude.balanced) + ' right on unseen sentences, 0 polite work sentences misread. ' + (s.use ? 'In use now.' : 'Not in use (switched off below).') + (ex && !ex.passed ? ' The latest try was kept aside: ' + esc(ex.why) + '.' : '')
      : ex ? 'Not in use yet: ' + esc(ex.why) + '. It keeps learning and tests again every 2 MB. The team AI uses its rules meanwhile.'
        : 'Each new version must read unseen sentences well, and must never call a polite work sentence rude, before the team AI uses it.';
    var w = q('warn'); if (s.warn === 'temp') { w.hidden = false; w.textContent = 'Your host has no lasting storage set up, so this is kept only in temporary memory. Add GITHUB_TOKEN in Vercel (see the deploy guide).'; } else w.hidden = true;
    if (s.link) q('open').href = s.link;
  }
  function mine() { try { var v = JSON.parse(localStorage.getItem('fdLearnTeamTab') || 'null'); if (v && v.id !== tabId && Date.now() - v.at < 25000) return false; localStorage.setItem('fdLearnTeamTab', JSON.stringify({ id: tabId, at: Date.now() })); } catch (_) {} return true; }
  function loop() {
    if (stepping) return; clearTimeout(timer); if (!S || !S.busy) return;
    if (document.visibilityState !== 'visible' || !mine()) { timer = setTimeout(loop, 15000); return; }
    stepping = true;
    api('POST', '/api/learn-team/step').then(function (s) { paint(s); stepping = false; timer = setTimeout(loop, s.slow ? 30000 : 3000); }).catch(function () { stepping = false; timer = setTimeout(loop, 30000); });
  }
  function refresh() { return api('GET', '/api/learn-team/status').then(function (s) { if (build()) { paint(s); loop(); } }).catch(function () { if (!S) setTimeout(refresh, 8000); }); }
  var tries = 0;
  (function wait() { if (build()) { refresh(); setInterval(function () { if (!stepping && document.visibilityState === 'visible') refresh(); }, 60000); return; } if (++tries < 160) setTimeout(wait, 500); })();
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') loop(); });
})();
