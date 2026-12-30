/* Task 60: Settings > Security. Signed-in devices, remembered devices, change password, recent sign-in activity. */
(function () {
  var EV = {
    signed_in: 'Signed in', signed_out: 'Logged out', wrong_password: 'Wrong password', code_sent: 'Sign-in code emailed', wrong_code: 'Wrong sign-in code',
    new_device: 'New device confirmed', signed_out_device: 'A device was signed out', signed_out_others: 'All other devices signed out',
    forgot_device: 'A device was forgotten', forgot_devices: 'All devices forgotten', password_changed: 'Password changed'
  };
  var BAD = { wrong_password: 1, wrong_code: 1 };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ago(t) {
    var s = Math.max(0, (Date.now() - Date.parse(t)) / 1000); if (!isFinite(s)) return '';
    if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + ' days ago';
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function day(t) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  function api(url, body) {
    return fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('Error ' + r.status)); return j; }); });
  }
  var ICON = {
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
    laptop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="11" rx="2"/><path d="M2 19h20"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>'
  };
  function devIcon(name) { return /iPhone|Android|iPad/.test(name) ? ICON.phone : ICON.laptop; }

  var CSS = '' +
    '.sec{margin-bottom:22px}.sec h2{display:flex;align-items:center;gap:10px;flex-wrap:wrap}' +
    '.sec__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px;margin-top:16px}' +
    '.sec__box{border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:16px;background:rgba(255,255,255,.02);min-width:0}' +
    '.sec__box h3{margin:0 0 4px;font-size:15px}.sec__box>p{margin:0 0 12px;font-size:13px;color:#a99997;line-height:1.5}' +
    '.sec__status{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;margin-top:12px;font-size:14px;line-height:1.5}' +
    '.sec__status svg{flex:none;width:22px;height:22px;margin-top:1px}' +
    '.sec__status.on{background:rgba(60,180,100,.09);border:1px solid rgba(60,180,100,.28);color:#cdeed7}.sec__status.on svg{color:#6fd391}' +
    '.sec__status.off{background:rgba(255,170,40,.08);border:1px solid rgba(255,170,40,.3);color:#f6dfb6}.sec__status.off svg{color:#ffb547}' +
    '.sec__row{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid rgba(255,255,255,.06);min-width:0}.sec__row:first-of-type{border-top:0}' +
    '.sec__ic{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.05);color:#ff8e84}.sec__ic svg{width:19px;height:19px}' +
    '.sec__t{flex:1;min-width:0}.sec__t b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sec__t small{display:block;font-size:12.5px;color:#a99997;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.sec__chip{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(200,30,30,.2);color:#ffb1a9;vertical-align:1px}' +
    '.sec__btn{flex:none;height:34px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:none;color:#f1e7e3;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.sec__btn:hover{border-color:rgba(255,80,60,.6);color:#fff}' +
    '.sec__btn--red{border-color:rgba(255,80,60,.45);color:#ffb1a9}.sec__foot{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}' +
    '.sec__form{display:grid;gap:10px}.sec__form input{width:100%;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(0,0,0,.3);color:#fff;font:inherit;padding:0 14px}' +
    '.sec__msg{font-size:13px;min-height:18px;color:#ff8e84}.sec__msg.ok{color:#8fe0a8}' +
    '.sec__log{max-height:300px;overflow:auto}.sec__log .sec__row{padding:8px 0}.sec__dot{flex:none;width:8px;height:8px;border-radius:50%;background:#6fd391}.sec__dot.bad{background:#ff6a5a}' +
    '.sec__empty{font-size:13px;color:#a99997;padding:8px 0}';

  function mount() {
    var tab = document.getElementById('tab_settings'); if (!tab || document.getElementById('secCard')) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var card = document.createElement('section'); card.className = 'card sec'; card.id = 'secCard';
    card.innerHTML = '<h2>Security <span class="tag">Sign-in &amp; devices</span></h2><p class="muted">Who is signed in to this admin, and how new devices get in.</p><div id="secBody"><p class="sec__empty">Loading&hellip;</p></div>';
    tab.insertBefore(card, tab.firstChild);
    // other cards may be added to the top later: keep Security first
    try { new MutationObserver(function () { if (tab.firstElementChild !== card) tab.insertBefore(card, tab.firstChild); }).observe(tab, { childList: true }); } catch (_) {}
    load();
    tab.addEventListener('click', onClick);
  }

  var data = null;
  function load() { api('/api/security').then(function (j) { data = j; render(); }).catch(function (e) { var b = document.getElementById('secBody'); if (b) b.innerHTML = '<p class="sec__empty">' + esc(e.message) + '</p>'; }); }

  function render() {
    var b = document.getElementById('secBody'); if (!b || !data) return;
    var status = data.second_step === 'email'
      ? '<div class="sec__status on">' + ICON.shield + '<div><b>Sign-in code is on.</b> A new phone or computer needs your password <i>and</i> a 6-digit code emailed to <b>' + esc(data.code_to) + '</b>. Devices you have already signed in on stay signed in until you log out.</div></div>'
      : '<div class="sec__status off">' + ICON.warn + '<div><b>Sign-in code is off.</b> ' + (data.second_step === 'off_env' ? 'It was switched off with ADMIN_EMAIL_CODE on the server. Remove that setting to turn it back on.' : 'Gmail is not set up, so codes cannot be emailed. Add your Gmail address and App Password in Client Spots to turn it on.') + '</div></div>';
    var others = data.sessions.filter(function (x) { return !x.current; }).length;
    var sess = data.sessions.map(function (x) {
      return '<div class="sec__row"><span class="sec__ic">' + devIcon(x.device) + '</span><span class="sec__t"><b>' + esc(x.device) + (x.current ? '<span class="sec__chip">This device</span>' : '') + '</b><small>Active ' + esc(ago(x.seen)) + ' · signed in ' + esc(day(x.created)) + (x.ip ? ' · ' + esc(x.ip) : '') + '</small></span>' +
        (x.current ? '' : '<button class="sec__btn" type="button" data-sec="out" data-id="' + esc(x.id) + '">Sign out</button>') + '</div>';
    }).join('') || '<p class="sec__empty">No devices.</p>';
    var devs = data.devices.map(function (x) {
      return '<div class="sec__row"><span class="sec__ic">' + devIcon(x.device) + '</span><span class="sec__t"><b>' + esc(x.device) + (x.current ? '<span class="sec__chip">This device</span>' : '') + '</b><small>Confirmed ' + esc(day(x.created)) + ' · used ' + esc(ago(x.seen)) + '</small></span><button class="sec__btn" type="button" data-sec="forget" data-id="' + esc(x.id) + '">Forget</button></div>';
    }).join('') || '<p class="sec__empty">None yet. A device is remembered after its first emailed code.</p>';
    var log = data.log.slice(0, 25).map(function (e) {
      return '<div class="sec__row"><span class="sec__dot' + (BAD[e.ev] ? ' bad' : '') + '"></span><span class="sec__t"><b>' + esc(EV[e.ev] || e.ev) + '</b><small>' + esc(ago(e.at)) + ' · ' + esc(e.device || '') + (e.ip ? ' · ' + esc(e.ip) : '') + '</small></span></div>';
    }).join('') || '<p class="sec__empty">Nothing yet.</p>';
    b.innerHTML = status +
      '<div class="sec__grid">' +
        '<div class="sec__box"><h3>Signed-in devices</h3><p>Each stays signed in until you log out there, or sign it out here.</p>' + sess +
          (others ? '<div class="sec__foot"><button class="sec__btn sec__btn--red" type="button" data-sec="out-all">Sign out all other devices</button></div>' : '') + '</div>' +
        '<div class="sec__box"><h3>Remembered devices</h3><p>These skip the emailed code (your password is still needed after a log out).</p>' + devs +
          (data.devices.length ? '<div class="sec__foot"><button class="sec__btn" type="button" data-sec="forget-all">Forget all</button></div>' : '') + '</div>' +
        '<div class="sec__box"><h3>Change admin password</h3><p>' + (data.password_source === 'settings' ? 'Last changed ' + esc(day(data.password_changed_at)) + '.' : 'You are using the password set on the server.') + ' Every other device is signed out after a change.</p>' +
          '<form class="sec__form" id="secPw" autocomplete="off"><input type="password" id="secCur" placeholder="Current password" autocomplete="current-password" /><input type="password" id="secNew" placeholder="New password (at least 10 characters)" autocomplete="new-password" /><input type="password" id="secNew2" placeholder="New password again" autocomplete="new-password" />' +
          '<button class="btn btn--primary" type="submit">Change password</button><p class="sec__msg" id="secPwMsg"></p></form></div>' +
        '<div class="sec__box"><h3>Recent activity</h3><p>Sign-ins, wrong tries and changes. Red means a wrong password or code.</p><div class="sec__log">' + log + '</div></div>' +
      '</div>';
    var f = document.getElementById('secPw'); if (f) f.addEventListener('submit', changePw);
  }

  function changePw(e) {
    e.preventDefault(); var m = document.getElementById('secPwMsg'); m.className = 'sec__msg';
    var cur = document.getElementById('secCur').value, n1 = document.getElementById('secNew').value, n2 = document.getElementById('secNew2').value;
    if (!cur || !n1) { m.textContent = 'Fill in your current and new password.'; return; }
    if (n1 !== n2) { m.textContent = 'The two new passwords are not the same.'; return; }
    if (n1.length < 10) { m.textContent = 'Use at least 10 characters.'; return; }
    m.textContent = 'Saving…';
    api('/api/security/password', { current: cur, password: n1 }).then(function (j) {
      data = null; load(); setTimeout(function () { var mm = document.getElementById('secPwMsg'); if (mm) { mm.className = 'sec__msg ok'; mm.textContent = 'Password changed.' + (j.signed_out ? ' ' + j.signed_out + ' other device' + (j.signed_out === 1 ? ' was' : 's were') + ' signed out.' : ''); } }, 400);
    }).catch(function (err) { m.textContent = err.message; });
  }

  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-sec]'); if (!b) return;
    var k = b.getAttribute('data-sec'), id = b.getAttribute('data-id');
    var go = null;
    if (k === 'out') go = api('/api/security/signout', { id: id });
    else if (k === 'out-all') { if (!confirm('Sign out every other phone and computer? They will need your password again.')) return; go = api('/api/security/signout', { all_others: true }); }
    else if (k === 'forget') go = api('/api/security/forget-device', { id: id });
    else if (k === 'forget-all') { if (!confirm('Forget all devices? Each one will need an emailed code at its next sign-in.')) return; go = api('/api/security/signout', { forget_devices: true }); }
    if (!go) return;
    b.disabled = true;
    go.then(load).catch(function (err) { b.disabled = false; alert(err.message); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // the Settings tab can be built later by the admin script
  var tries = 0; var t = setInterval(function () { if (document.getElementById('secCard') || ++tries > 40) return clearInterval(t); mount(); }, 500);
})();
