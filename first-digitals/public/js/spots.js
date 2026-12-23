/* First Digitals: coaching offer client spots
   - Live "spots left" counter in a golden circle
   - "Claim your spot" opens the inner claim section (#claim-spot)
   - On claim: congratulations animation + golden badge with the client's name and number */
(function () {
  'use strict';
  var widget = document.getElementById('azSpots');
  var modal = document.getElementById('azClaim');
  if (!widget || !modal) return;

  var numEl = document.getElementById('azSpotsNum');
  var headEl = document.getElementById('azSpotsHead');
  var leftEl = document.getElementById('azSpotsLeft');
  var btn = document.getElementById('azSpotsBtn');
  var formView = document.getElementById('azClaimForm');
  var doneView = document.getElementById('azClaimDone');
  var form = document.getElementById('azClaimFormEl');
  var errEl = document.getElementById('azClaimErr');
  var submit = document.getElementById('azClaimSubmit');
  var claimNum = document.getElementById('azClaimNum');
  var claimSub = document.getElementById('azClaimSub');

  var WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  var state = { total: 5, left: 5, open: true };
  var lastFocus = null;

  function setText(el, t) { if (el) el.textContent = t; }

  function render() {
    var full = state.left <= 0;
    var closed = !state.open;
    widget.classList.toggle('is-full', full || closed);
    setText(numEl, String(state.left));
    setText(claimNum, String(state.left));
    var claimed = Math.max(0, state.total - state.left);
    var availText = full ? 'No spots available' : state.left + (state.left === 1 ? ' spot' : ' spots') + ' available';
    setText(headEl, availText);
    setText(leftEl, claimed + ' claimed');
    setText(claimSub, availText + ', ' + claimed + ' claimed');
    if (btn) {
      var label = btn.querySelector('span');
      if (full) setText(label, 'All spots claimed');
      else if (closed) setText(label, 'Claiming is closed');
      else setText(label, 'Claim your spot');
      btn.setAttribute('aria-disabled', full || closed ? 'true' : 'false');
    }
    widget.setAttribute('data-total', state.total);
    widget.setAttribute('data-left', state.left);
  }

  function bump() {
    if (!numEl) return;
    numEl.classList.remove('is-bump');
    void numEl.offsetWidth;
    numEl.classList.add('is-bump');
  }

  function load() {
    return fetch('/api/spots', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        var changed = d.left !== state.left;
        state.total = Number(d.total) || 5;
        state.left = Math.max(0, Number(d.left) || 0);
        state.open = d.open !== false;
        render();
        if (changed) bump();
      })
      .catch(function () {});
  }

  /* ---------- open / close the inner claim section ---------- */
  function openClaim() {
    if (state.left <= 0 || !state.open) {
      widget.classList.remove('is-shake');
      void widget.offsetWidth;
      widget.classList.add('is-shake');
      return;
    }
    lastFocus = document.activeElement;
    formView.hidden = false;
    doneView.hidden = true;
    errEl.textContent = '';
    modal.hidden = false;
    document.documentElement.classList.add('az-claim-open');
    requestAnimationFrame(function () { modal.classList.add('is-in'); });
    setTimeout(function () {
      var n = document.getElementById('azClaimName');
      if (n) n.focus({ preventScroll: true });
    }, 260);
  }
  function closeClaim() {
    modal.classList.remove('is-in');
    document.documentElement.classList.remove('az-claim-open');
    stopConfetti();
    setTimeout(function () { modal.hidden = true; }, 260);
    if (location.hash === '#claim-spot') {
      history.replaceState(null, '', location.pathname + location.search + '#for-coaches');
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  if (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (state.left > 0 && state.open) history.pushState(null, '', '#claim-spot');
      openClaim();
    });
  }
  modal.addEventListener('click', function (e) {
    if (e.target.closest('[data-claim-close]')) closeClaim();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) closeClaim();
  });
  window.addEventListener('popstate', function () {
    if (location.hash === '#claim-spot') { if (modal.hidden) openClaim(); }
    else if (!modal.hidden) closeClaim();
  });
  window.addEventListener('hashchange', function () {
    if (location.hash === '#claim-spot' && modal.hidden) openClaim();
  });

  /* ---------- submit ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errEl.textContent = '';
    var fd = new FormData(form);
    var payload = {
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      whatsapp: String(fd.get('whatsapp') || '').trim(),
      message: String(fd.get('message') || '').trim(),
      website: String(fd.get('website') || '')
    };
    if (!payload.name) { errEl.textContent = 'Please add your name.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) { errEl.textContent = 'Please add a valid email address.'; return; }

    submit.disabled = true;
    submit.classList.add('is-loading');
    setText(submit.querySelector('span'), 'Claiming…');

    fetch('/api/spots/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) {
          errEl.textContent = (res.d && res.d.error) || 'Something went wrong. Please try again.';
          load();
          return;
        }
        state.left = Math.max(0, Number(res.d.left) || 0);
        state.total = Number(res.d.total) || state.total;
        render();
        bump();
        form.reset();
        res.d.email = payload.email;
        showDone(res.d);
        // their client space was just created: show their name, photo and "Track my project" on the page
        // (retries: the new account can take a few seconds to reach every server)
        if (res.d && res.d.space && window.fdClientChip) window.fdClientChip.refresh({ retries: 6 });
      })
      .catch(function () {
        errEl.textContent = 'Network problem. Please check your connection and try again.';
      })
      .then(function () {
        submit.disabled = false;
        submit.classList.remove('is-loading');
        setText(submit.querySelector('span'), 'Claim');
      });
  });

  /* ---------- success: badge + confetti ---------- */
  function showDone(d) {
    var pos = Number(d.position) || 1;
    setText(document.getElementById('azBadgeNum'), d.ordinal || (pos + 'th'));
    setText(document.getElementById('azBadgeName'), d.name || '');
    setText(document.getElementById('azClaimRank'), 'You are our ' + (d.ordinalWord || WORDS[pos - 1] || (pos + 'th')) + ' client.');
    var mailNote = document.getElementById('azClaimMail');
    if (mailNote) {
      mailNote.hidden = !d.emailSent;
      var to = d.email ? ' to ' + d.email : '';
      setText(document.getElementById('azClaimMailTx'), d.accountEmailSent
        ? 'We sent your confirmation and the password to your account' + to + '.'
        : 'We sent your confirmation' + to + '.');
    }
    formView.hidden = true;
    doneView.hidden = false;
    doneView.classList.remove('is-play');
    void doneView.offsetWidth;
    doneView.classList.add('is-play');
    var ok = doneView.querySelector('.az-claim__ok');
    setTimeout(function () { if (ok) ok.focus({ preventScroll: true }); }, 900);
    startConfetti();
  }

  var confettiRaf = 0;
  function stopConfetti() {
    cancelAnimationFrame(confettiRaf);
    confettiRaf = 0;
    var c = document.getElementById('azClaimConfetti');
    if (c) { var x = c.getContext('2d'); x && x.clearRect(0, 0, c.width, c.height); }
  }
  function startConfetti() {
    var c = document.getElementById('azClaimConfetti');
    if (!c || !c.getContext) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    stopConfetti();
    var ctx = c.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var rect = c.getBoundingClientRect();
    var W = Math.max(1, rect.width), H = Math.max(1, rect.height);
    c.width = W * dpr; c.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colors = ['#ffd34d', '#f5b301', '#fff1a6', '#e9a400', '#ff2d1e', '#c81e1e', '#ffffff'];
    var parts = [];
    for (var i = 0; i < 150; i++) {
      var ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
      var sp = 6 + Math.random() * 9;
      parts.push({
        x: W / 2 + (Math.random() - 0.5) * 40, y: H * 0.42,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        w: 5 + Math.random() * 6, h: 3 + Math.random() * 5,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        c: colors[(Math.random() * colors.length) | 0], life: 0
      });
    }
    var t0 = performance.now();
    (function frame(now) {
      var el = now - t0;
      ctx.clearRect(0, 0, W, H);
      var alive = false;
      for (var k = 0; k < parts.length; k++) {
        var p = parts[k];
        p.vy += 0.26; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        var a = Math.max(0, 1 - el / 3200);
        if (p.y < H + 20 && a > 0) alive = true;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
        ctx.restore();
      }
      if (alive) confettiRaf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  render();
  load();
  /* keep the count fresh when people come back to the tab */
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  if (location.hash === '#claim-spot') {
    load().then(function () { openClaim(); });
  }
})();
