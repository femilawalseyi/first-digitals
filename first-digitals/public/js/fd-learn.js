/* Assistant learning panel (Settings tab). Task 25.
   One switch. While it is on and this app is open, it asks the server to read one small bite at a time.
   It also learns once a day by itself. It stops at 20 MB and switches itself off. */
(function () {
  'use strict';
  var css = '' +
    '.fl-card h2{display:flex;align-items:center;gap:10px}' +
    '.fl-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid var(--line,rgba(255,255,255,.14))}' +
    '.fl-row:first-of-type{border-top:0}' +
    '.fl-row b{display:block;font-weight:600}.fl-row small{display:block;opacity:.65;font-size:12.5px;margin-top:2px;line-height:1.4}' +
    '.fl-sw{position:relative;flex:none;width:50px;height:30px;border-radius:30px;border:0;background:rgba(255,255,255,.16);cursor:pointer;transition:background .2s}' +
    '.fl-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s}' +
    '.fl-sw[aria-checked="true"]{background:var(--red,#c81e1e)}.fl-sw[aria-checked="true"]::after{transform:translateX(20px)}' +
    '.fl-sw:disabled{opacity:.45;cursor:default}' +
    '.fl-bar{position:relative;height:14px;border-radius:14px;background:rgba(255,255,255,.08);overflow:hidden;margin:14px 0 6px}' +
    '.fl-bar i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,var(--red-deep,#7e1410),var(--red,#c81e1e) 70%,#e6c36a);border-radius:14px;transition:width .6s}' +
    '.fl-bar.is-on i{background-size:200% 100%;animation:flmove 2.2s linear infinite;background-image:linear-gradient(90deg,var(--red-deep,#7e1410),var(--red,#c81e1e),#e6c36a,var(--red,#c81e1e),var(--red-deep,#7e1410))}' +
    '@keyframes flmove{to{background-position:-200% 0}}' +
    '.fl-bar--biz{height:8px;margin-top:4px}.fl-bar--biz i{background:#e6c36a}' +
    '.fl-nums{display:flex;justify-content:space-between;font-size:13px;opacity:.8}' +
    '.fl-state{margin-top:10px;font-size:14px;line-height:1.5}' +
    '.fl-safe{display:flex;gap:10px;align-items:flex-start;margin-top:12px;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.05);font-size:13.5px;line-height:1.45}' +
    '.fl-safe svg{flex:none;width:20px;height:20px;margin-top:1px}' +
    '.fl-safe.is-ok svg{color:#4ade80}.fl-safe.is-bad svg{color:#f87171}.fl-safe.is-wait svg{color:#e6c36a}' +
    '.fl-warn{margin-top:12px;padding:12px 14px;border-radius:12px;background:rgba(230,195,106,.12);border:1px solid rgba(230,195,106,.35);font-size:13.5px;line-height:1.45}' +
    '.fl-open{display:flex;align-items:center;gap:10px;margin-top:14px;padding:13px 16px;border-radius:12px;border:1px solid var(--line-strong,rgba(255,255,255,.32));color:inherit;text-decoration:none;font-weight:600}' +
    '.fl-open svg{width:18px;height:18px}.fl-open span{margin-left:auto;opacity:.6;font-weight:400;font-size:12.5px}' +
    '.fl-watch{margin-top:14px;border-top:1px solid var(--line,rgba(255,255,255,.14));padding-top:12px}.fl-watch summary{cursor:pointer;font-weight:600;list-style:none}.fl-watch summary::-webkit-details-marker{display:none}.fl-watch summary small{display:block;font-weight:400;opacity:.65;font-size:12.5px;margin-top:2px}' +
    '.fl-watch textarea{width:100%;min-height:96px;margin-top:10px;border-radius:10px;border:1px solid var(--line,rgba(255,255,255,.14));background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:13.5px;padding:10px}' +
    '.fl-watch .fl-wrow{display:flex;gap:10px;align-items:center;margin-top:8px}.fl-watch button{font:inherit;color:inherit;background:var(--red,#c81e1e);border:0;border-radius:10px;padding:8px 16px;cursor:pointer}.fl-watch .fl-wmsg{font-size:12.5px;opacity:.7}.fl-watch .fl-def{font-size:12.5px;opacity:.6;margin-top:8px;line-height:1.45}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';
  var card = null; var S = null; var stepping = false; var timer = null; var tabId = Math.random().toString(36).slice(2);

  function mb(b) { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : Math.round(b / 1024) + ' KB'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(method, url, body) {
    return fetch(url, { method: method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  }

  function build() {
    var set = document.getElementById('tab_settings'); if (!set) return false;
    if (document.getElementById('fdLearn')) return true;
    card = document.createElement('section'); card.className = 'card fl-card'; card.id = 'fdLearn'; card.style.marginTop = '22px';
    card.innerHTML = '<h2>Assistant learning</h2>' +
      '<p class="muted">Your Assistant studies what similar studios do on YouTube and LinkedIn, and reads about running a business and giving great service (Wikipedia, Wikibooks, Wikiversity, HubSpot, Medium, freelancing Q&amp;A and Hugging Face). Each time you switch it on, it reads up to <span id="flCapTxt">20 MB</span> of new material, then switches itself off.</p>' +
      '<div class="fl-row"><div><b>Learning</b><small id="flSub">Checking…</small></div><button class="fl-sw" id="flOn" role="switch" aria-checked="false" aria-label="Learning on or off" disabled></button></div>' +
      '<div class="fl-bar" id="flBar"><i></i></div><div class="fl-nums"><span id="flBytes">0 KB</span><span id="flCap">20 MB</span></div>' +
      '<div class="fl-nums" style="margin-top:4px;font-size:12px;opacity:.6"><span id="flStored"></span><span id="flRound"></span></div>' +
      '<div class="fl-nums" style="margin-top:10px"><span>Business and service quality</span><span id="flBiz">0 of 5 MB</span></div><div class="fl-bar fl-bar--biz" id="flBizBar"><i></i></div>' +
      '<div class="fl-state" id="flState"></div>' +
      '<div class="fl-safe is-wait" id="flSafe">' + SHIELD + '<div id="flSafeText">Every new thing it learns must pass a safety test before the Assistant uses it.</div></div>' +
      '<div class="fl-warn" id="flWarn" hidden></div>' +
      '<div class="fl-row" style="margin-top:8px"><div><b>Use what it learned</b><small>Turn off to make the Assistant ignore everything it learned, straight away.</small></div><button class="fl-sw" id="flUse" role="switch" aria-checked="true" aria-label="Use what it learned" disabled></button></div>' +
      '<details class="fl-watch" id="flWatch"><summary>Businesses to study<small>Paste YouTube channel or LinkedIn company links of studios you admire, one per line.</small></summary>' +
      '<textarea id="flWatchTx" placeholder="https://www.youtube.com/@somestudio&#10;https://www.linkedin.com/company/some-agency"></textarea>' +
      '<div class="fl-wrow"><button type="button" id="flWatchSave">Save</button><span class="fl-wmsg" id="flWatchMsg"></span></div>' +
      '<div class="fl-def">Already studied every round: YouTube searches for video editing and design studios for coaches (including Nigeria), and the LinkedIn pages of Superside, Frame.io, The Futur, StoryBrand, HoneyBook, Vidyard, Wistia, VaynerMedia, Canva, Envato, Hootsuite, HubSpot, Zendesk, Intercom, Anakle, X3M Ideas and Sorted.</div></details>' +
      '<a class="fl-open" id="flOpen" href="#" target="_blank" rel="noopener noreferrer">' + LOCK + 'Open training data<span>Admin only · 6-digit code</span></a>';
    var acc = document.getElementById('fsAccount');
    if (acc) set.insertBefore(card, acc); else set.appendChild(card);
    card.querySelector('#flOn').addEventListener('click', function () {
      var on = this.getAttribute('aria-checked') !== 'true'; this.disabled = true;
      api('POST', '/api/learn/toggle', { on: on }).then(function (s) { paint(s); if (s.on) loop(); }).catch(function () { paint(S); });
    });
    card.querySelector('#flWatchSave').addEventListener('click', function () {
      var b = this; b.disabled = true; var msg = card.querySelector('#flWatchMsg'); msg.textContent = 'Saving…';
      api('POST', '/api/learn/watch', { text: card.querySelector('#flWatchTx').value }).then(function (s) { paint(s); msg.textContent = s.watch.length ? 'Saved. ' + s.watch.length + ' added. Studied next time it learns.' : 'Saved. No YouTube or LinkedIn links found.'; })
        .catch(function () { msg.textContent = 'Could not save. Try again.'; }).then(function () { b.disabled = false; });
    });
    card.querySelector('#flUse').addEventListener('click', function () {
      var use = this.getAttribute('aria-checked') !== 'true'; this.disabled = true;
      api('POST', '/api/learn/use', { use: use }).then(paint).catch(function () { paint(S); });
    });
    return true;
  }

  function paint(s) {
    if (!s || !card) return; var keepLink = S && S.link; S = s; if (!S.link && keepLink) S.link = keepLink;
    var $ = function (id) { return card.querySelector('#' + id); };
    var on = $('flOn'); on.disabled = false; on.setAttribute('aria-checked', s.on ? 'true' : 'false');
    var use = $('flUse'); use.disabled = false; use.setAttribute('aria-checked', s.use ? 'true' : 'false');
    var pct = Math.min(100, (s.bytes / s.cap) * 100); $('flBar').querySelector('i').style.width = pct.toFixed(1) + '%';
    $('flBar').classList.toggle('is-on', !!s.on);
    $('flCap').textContent = mb(s.cap); $('flCapTxt').textContent = mb(s.cap);
    $('flStored').textContent = 'Stored: ' + mb(s.stored) + ' of ' + mb(s.cap) + (s.rotated ? ' (oldest reading replaced as it grows)' : '');
    $('flRound').textContent = 'Round ' + (s.round || 1);
    var tx = $('flWatchTx'); if (tx && document.activeElement !== tx && !tx.dataset.set) { tx.value = (s.watch || []).map(function (w) { return w.kind === 'linkedin' ? 'https://www.linkedin.com/company/' + w.slug : w.channelId ? 'https://www.youtube.com/channel/' + w.channelId : 'https://www.youtube.com/' + w.handle; }).join('\n'); tx.dataset.set = '1'; }
    $('flBytes').textContent = mb(s.bytes) + ' read this round';
    $('flBiz').textContent = mb(s.bizBytes) + ' of ' + mb(s.bizMin) + (s.bizBytes >= s.bizMin ? ' ✓' : '');
    $('flBizBar').querySelector('i').style.width = Math.min(100, (s.bizBytes / s.bizMin) * 100).toFixed(1) + '%';
    var sub = s.on ? 'On. Learning while this app is open, and once a day by itself.' : s.full ? 'Round ' + s.round + ' done. Switch on any time for another ' + mb(s.cap) + ' of new material.' : s.stopped === 'sources' ? 'Round ' + s.round + ' done (nothing new left for now). Switch on again later.' : s.bytes ? 'Off. Switch on to finish this round.' : 'Off. Switch on and it does the rest.';
    $('flSub').textContent = sub;
    var line = '';
    if (s.model && s.model.testing) line = 'Testing a new version before use: ' + esc(s.model.testing) + ' checks done.';
    else if (s.on && s.lastSource) line = 'Last read: ' + esc(s.lastSource) + '.';
    if (s.total) line += (line ? ' ' : '') + 'Learned so far: ' + Number(s.snippets || 0).toLocaleString() + ' business notes, ' + Number(s.market || 0).toLocaleString() + ' posts and videos from similar businesses, ' + Number(s.rows || 0).toLocaleString() + ' practice phrases.';
    if (s.blocked) line += ' ' + Number(s.blocked).toLocaleString() + ' unsafe lines thrown away.';
    $('flState').innerHTML = line;
    var safe = $('flSafe'); var ex = s.model && s.model.exam;
    safe.className = 'fl-safe ' + (ex ? (ex.passed ? 'is-ok' : 'is-bad') : 'is-wait');
    $('flSafeText').innerHTML = ex ? (ex.passed ? 'Safety test passed: ' + Number(ex.total).toLocaleString() + ' of ' + Number(ex.total).toLocaleString() + ' checks. Nothing it learned changed a studio answer or started an action.' + (s.use ? ' In use now.' : ' Not in use (switched off below).')
      : 'The last safety test failed (' + ex.changed + ' changed, ' + ex.unsafe + ' unsafe), so that version was kept aside. The Assistant keeps using the last safe version.')
      : 'Every new thing it learns must pass a safety test (1,400+ checks) before the Assistant uses it.';
    var warn = $('flWarn');
    if (s.warn === 'temp') { warn.hidden = false; warn.textContent = 'Your host has no lasting storage set up, so learning is kept only in temporary memory. Add GITHUB_TOKEN in Vercel (see the deploy guide) and it is kept safely in your private GitHub.'; }
    else if (s.warn === 'locked') { warn.hidden = false; warn.textContent = 'The learned data is locked with an old key (the admin password or secret changed). Open the training data and enter your 6-digit code to unlock it again.'; }
    else warn.hidden = true;
    if (s.link) $('flOpen').href = s.link;
  }

  function mine() { // only one open tab does the learning
    try { var v = JSON.parse(localStorage.getItem('fdLearnTab') || 'null'); if (v && v.id !== tabId && Date.now() - v.at < 25000) return false; localStorage.setItem('fdLearnTab', JSON.stringify({ id: tabId, at: Date.now() })); } catch (_) {}
    return true;
  }
  function loop() {
    if (stepping) return; clearTimeout(timer);
    if (!S || !S.busy) return;
    if (document.visibilityState !== 'visible' || !mine()) { timer = setTimeout(loop, 15000); return; }
    stepping = true;
    api('POST', '/api/learn/step').then(function (s) { paint(s); stepping = false; timer = setTimeout(loop, 2500); })
      .catch(function () { stepping = false; timer = setTimeout(loop, 30000); });
  }
  function refresh() { return api('GET', '/api/learn/status').then(function (s) { if (build()) { paint(s); loop(); } }).catch(function () { if (!S) setTimeout(refresh, 6000); }); }

  var tries = 0;
  (function wait() {
    if (build()) { refresh(); setInterval(function () { if (!stepping && document.visibilityState === 'visible') refresh(); }, 60000); return; }
    if (++tries < 120) setTimeout(wait, 500);
  })();
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') loop(); });
})();
