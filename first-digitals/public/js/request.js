// Project request template: say what you need and how much time it should take.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var main = $('#rqMain');
  var params = new URLSearchParams(location.search);
  var invite = params.get('i') || '';
  var info = { client: null, prefill: null };
  var days = 30;
  var TYPES = [['video', 'Video'], ['design', 'Design'], ['data', 'Data Analytics'], ['other', 'Something else']];
  var TIMES = [[14, '2 weeks'], [30, '30 days'], [42, '6 weeks'], [56, '8 weeks'], [84, '12 weeks'], [0, 'Other']];

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  async function api(url, opts) {
    opts = opts || {};
    var res = await fetch(url, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: opts.body ? JSON.stringify(opts.body) : undefined });
    var data = null; try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error((data && data.error) || 'Something went wrong. Please try again.');
    return data;
  }
  function row(type, title, qty) {
    return '<div class="rq-row"><select class="rq-sel" data-k="type" aria-label="Type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === type ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      '<input class="rq-in" data-k="title" placeholder="' + (type === 'design' ? 'For example: Instagram carousel' : type === 'data' ? 'For example: Monthly sales dashboard' : type === 'other' ? 'Describe it' : 'For example: Short reel') + '" value="' + esc(title || '') + '" aria-label="What is it" maxlength="90" />' +
      '<div class="rq-qty"><button type="button" data-q="-1" aria-label="Fewer"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12"/></svg></button><input type="number" data-k="qty" min="1" max="50" value="' + (qty || 1) + '" aria-label="How many" /><button type="button" data-q="1" aria-label="More"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12M12 6v12"/></svg></button></div>' +
      '<button class="rq-x" type="button" data-del aria-label="Remove">×</button></div>';
  }

  function render() {
    var c = info.client, pf = info.prefill || {};
    if (c && c.golden) document.body.classList.add('is-golden');
    var who = c
      ? '<div class="rq-me"><div><strong>' + esc(c.name) + '</strong><small>' + esc(c.email) + '</small></div></div>'
      : '<div class="rq-grid"><label class="rq-field">Your name<input class="rq-in" name="name" required maxlength="80" value="' + esc(pf.name || '') + '" autocomplete="name" /></label>' +
        '<label class="rq-field">Email<input class="rq-in" name="email" type="email" required maxlength="160" value="' + esc(pf.email || '') + '" autocomplete="email" /></label>' +
        '<label class="rq-field">WhatsApp (optional)<input class="rq-in" name="whatsapp" maxlength="32" autocomplete="tel" /></label></div>';
    main.innerHTML = '<div class="rq-head"><h1>' + (c ? 'Start a new project, ' + esc(c.firstName || c.name) : 'Tell us what you need') + '</h1>' +
      '<p>List the videos, designs or anything else you need, and how much time you have. We will review it and get back to you.</p></div>' +
      (info.invalidInvite ? '<div class="pt-card rq-sec" style="border-color:rgba(255,138,125,.4)"><p style="margin:0;color:var(--bad)">This invite link has expired, but you can still fill in the form below.</p></div>' : '') +
      '<form id="rqForm" novalidate>' +
      '<section class="pt-card rq-sec"><h2>About you</h2><p>' + (c ? 'We will add this to your project space.' : 'So we know who to get back to.') + '</p>' + who + '</section>' +
      '<section class="pt-card rq-sec"><h2>What do you need?</h2><p>Add one line for each kind of thing, and how many.</p><div id="rqRows">' + row('video', '', 1) + row('design', '', 1) + '</div>' +
      '<button class="pt-btn pt-btn--ghost rq-add" type="button" id="rqAdd">Add another</button></section>' +
      '<section class="pt-card rq-sec"><h2>How much time should it take?</h2><p>From start to the final delivery.</p><div class="rq-chips" id="rqTimes">' +
      TIMES.map(function (t) { return '<button type="button" class="rq-chip' + (t[0] === days ? ' is-on' : '') + '" data-days="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="rq-custom" id="rqCustom" hidden><input class="rq-in" type="number" min="1" max="365" id="rqDays" placeholder="Days" /> days</div>' +
      '<div class="rq-grid" style="margin-top:14px"><label class="rq-field">Preferred start date (optional)<input class="rq-in" type="date" name="startDate" /></label></div></section>' +
      '<section class="pt-card rq-sec"><h2>Anything else?</h2><p>Your goals, style, examples you like, or links to your brand files.</p><textarea class="rq-ta" name="notes" maxlength="3000"></textarea></section>' +
      '<div class="rq-hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off" /></label></div>' +
      '<div class="rq-sum" id="rqSum"></div>' +
      '<button class="pt-btn pt-btn--accent rq-send" type="submit">Send my request</button><div class="rq-err" id="rqErr"></div></form>';
    var f = $('#rqForm');
    $('#rqAdd').addEventListener('click', function () { $('#rqRows').insertAdjacentHTML('beforeend', row('other', '', 1)); var t = $('#rqRows').lastElementChild.querySelector('[data-k="title"]'); t.focus(); summary(); });
    $('#rqRows').addEventListener('click', function (e) {
      var q = e.target.closest('[data-q]'), del = e.target.closest('[data-del]');
      if (q) { var inp = q.parentNode.querySelector('input'); inp.value = Math.min(50, Math.max(1, (parseInt(inp.value, 10) || 1) + Number(q.getAttribute('data-q')))); summary(); }
      if (del) { if ($('#rqRows').children.length > 1) del.closest('.rq-row').remove(); else del.closest('.rq-row').querySelector('[data-k="title"]').value = ''; summary(); }
    });
    $('#rqRows').addEventListener('input', summary);
    $('#rqRows').addEventListener('change', function (e) {
      if (e.target.getAttribute('data-k') === 'type') { var t = e.target.closest('.rq-row').querySelector('[data-k="title"]'); t.placeholder = e.target.value === 'design' ? 'For example: Instagram carousel' : e.target.value === 'data' ? 'For example: Monthly sales dashboard' : e.target.value === 'other' ? 'Describe it' : 'For example: Short reel'; }
      summary();
    });
    $('#rqTimes').addEventListener('click', function (e) {
      var b = e.target.closest('[data-days]'); if (!b) return;
      days = Number(b.getAttribute('data-days'));
      $('#rqTimes').querySelectorAll('.rq-chip').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      $('#rqCustom').hidden = days !== 0; if (days === 0) $('#rqDays').focus();
      summary();
    });
    $('#rqDays').addEventListener('input', summary);
    f.addEventListener('submit', submit);
    summary();
  }
  function items() {
    var out = [];
    main.querySelectorAll('.rq-row').forEach(function (r) {
      var ty = r.querySelector('[data-k="type"]').value;
      var title = r.querySelector('[data-k="title"]').value.trim() || (ty === 'video' ? 'Video' : ty === 'design' ? 'Design' : ty === 'data' ? 'Data Analytics' : '');
      if (!title) return;
      out.push({ type: r.querySelector('[data-k="type"]').value, title: title, qty: Math.min(50, Math.max(1, parseInt(r.querySelector('[data-k="qty"]').value, 10) || 1)) });
    });
    return out;
  }
  function chosenDays() { return days || parseInt(($('#rqDays') || {}).value, 10) || 0; }
  function summary() {
    var list = items(), dd = chosenDays(), el = $('#rqSum'); if (!el) return;
    if (!list.length) { el.innerHTML = 'Your request summary will show here.'; return; }
    var total = list.reduce(function (n, i) { return n + i.qty; }, 0);
    el.innerHTML = '<b>' + total + '</b> ' + (total === 1 ? 'item' : 'items') + ': ' + list.map(function (i) { return i.qty + ' × ' + esc(i.title); }).join(', ') + (dd ? '<br />Time needed: <b>' + dd + '</b> days' : '');
  }
  async function submit(e) {
    e.preventDefault();
    var f = e.target, err = $('#rqErr'), btn = f.querySelector('.rq-send');
    err.textContent = '';
    var list = items();
    if (!info.client) {
      if (!f.name.value.trim()) { err.textContent = 'Please add your name.'; f.name.focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { err.textContent = 'Please add a valid email.'; f.email.focus(); return; }
    }
    if (!list.length) { err.textContent = 'Add at least one thing you need.'; var t = main.querySelector('[data-k="title"]'); if (t) t.focus(); return; }
    if (!chosenDays()) { err.textContent = 'Pick how much time the project should take.'; return; }
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      await api('/api/portal/requests', { method: 'POST', body: {
        name: f.name ? f.name.value : '', email: f.email ? f.email.value : '', whatsapp: f.whatsapp ? f.whatsapp.value : '',
        items: list, days: chosenDays(), startDate: f.startDate.value, notes: f.notes.value, website: f.website.value, i: invite
      } });
      var first = info.client ? (info.client.firstName || info.client.name) : f.name.value.trim().split(/\s+/)[0];
      main.innerHTML = '<div class="pt-card rq-done"><div class="rq-done__ic"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
        '<h1>Thanks ' + esc(first) + ', we have your request</h1><p>We will review it and get back to you. A copy is on its way to your email.</p>' +
        '<a class="pt-btn pt-btn--accent" href="' + (info.client ? '/my-project/' : '/') + '">' + (info.client ? 'Back to my project' : 'Back to website') + '</a></div>';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Send my request'; }
  }

  (async function start() {
    try { info = await api('/api/portal/request-info' + (invite ? '?i=' + encodeURIComponent(invite) : '')); } catch (_) {}
    if (info.client) $('#rqTopRight').innerHTML = '<a class="pt-btn pt-btn--ghost" href="/my-project/" style="padding:9px 14px;font-size:13.5px">My project</a>';
    render();
  })();
})();
