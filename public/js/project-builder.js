/* Simple project builder: 3 short steps. Used in the client tracker (sheet) and on /my-project/request.
   Sends the same request as before: items (type, title, qty), days, start date, notes. */
(function () {
  'use strict';
  if (window.FDBuilder) return;
  var TYPES = [
    { id: 'video', one: 'video', many: 'videos', label: 'Videos', title: 'Video', hint: 'For example: short reels',
      ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor"/></svg>' },
    { id: 'design', one: 'design', many: 'designs', label: 'Designs', title: 'Design', hint: 'For example: Instagram carousels',
      ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M14 7l3 3"/></svg>' },
    { id: 'data', one: 'data analytics piece', many: 'data analytics pieces', label: 'Data Analytics', title: 'Data Analytics', hint: 'For example: monthly sales dashboard',
      ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>' },
    { id: 'other', one: 'other thing', many: 'other things', label: 'Something else', title: '', hint: 'What is it?',
      ic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>' }
  ];
  var TIMES = [[14, '2 weeks'], [30, '30 days'], [42, '6 weeks'], [56, '8 weeks'], [84, '12 weeks'], [0, 'Other']];
  var IC = {
    minus: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 12h12M12 6v12"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>'
  };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function typeOf(id) { for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i]; return TYPES[3]; }

  var cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    var s = document.createElement('style');
    s.textContent = [
      '.pb{display:flex;flex-direction:column;gap:16px;font-family:Inter,system-ui,sans-serif}',
      '.pb__top{display:flex;align-items:center;gap:12px;padding-right:44px}',
      '.pb__steps{display:flex;gap:6px;flex:1}.pb__steps i{flex:1;height:4px;border-radius:4px;background:rgba(255,255,255,.1);transition:background .25s}.pb__steps i.is-on{background:var(--accent-grad)}',
      '.pb__n{font-size:12px;font-weight:700;color:var(--muted);white-space:nowrap}',
      '.pb h2{margin:0;font-size:22px;letter-spacing:-.02em;line-height:1.2}.pb__lead{margin:4px 0 0;color:var(--muted);font-size:14px;line-height:1.5}',
      '.pb-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '.pb-tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:16px;border-radius:16px;border:1.5px solid var(--line);background:var(--panel2);color:var(--text);text-align:left;cursor:pointer;font:inherit;min-height:112px;transition:border-color .15s,background .15s,transform .12s}',
      '.pb-tile:hover{border-color:rgba(255,255,255,.22)}.pb-tile:active{transform:scale(.97)}',
      '.pb-tile.is-on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}',
      '.pb-tile__ic{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.07);color:var(--text)}.pb-tile__ic svg{width:21px;height:21px}',
      '.pb-tile.is-on .pb-tile__ic{background:var(--accent-grad);color:var(--accent-ink)}',
      '.pb-tile b{font-size:15px;font-weight:800}.pb-tile small{font-size:12.5px;color:var(--muted);margin-top:-6px}',
      '.pb-tile__ct{position:absolute;right:12px;top:12px;display:flex;align-items:center;gap:6px}',
      '.pb-tile__n{min-width:30px;height:30px;padding:0 8px;border-radius:15px;display:grid;place-items:center;font-weight:800;font-size:14px;background:var(--accent-grad);color:var(--accent-ink)}',
      '.pb-tile__m{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:1px solid var(--line);background:#15110e;color:var(--text)}',
      '.pb-lines{display:grid;gap:8px}',
      '.pb-lines__h{font-size:12.5px;font-weight:700;color:var(--muted);margin:2px 0 -2px}',
      '.pb-line{display:grid;grid-template-columns:1fr auto 34px;gap:8px;align-items:center}',
      '.pb-in{width:100%;box-sizing:border-box;padding:12px 13px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:500 15px Inter,system-ui,sans-serif;min-width:0}',
      '.pb-in:focus{outline:none;border-color:var(--accent)}.pb-in.is-bad{border-color:var(--bad)}',
      '.pb-line__tag{display:block;font-size:11.5px;font-weight:700;color:var(--muted);margin-bottom:5px}',
      '.pb-step{display:grid;grid-template-columns:34px 38px 34px;align-items:center;border-radius:12px;border:1px solid var(--line);background:var(--panel2);overflow:hidden}',
      '.pb-step button{height:44px;border:0;background:none;color:var(--text);display:grid;place-items:center;cursor:pointer}.pb-step span{text-align:center;font-weight:800;font-size:15px}',
      '.pb-x{width:34px;height:44px;border-radius:12px;border:1px solid var(--line);background:none;color:var(--muted);display:grid;place-items:center;cursor:pointer}.pb-x:hover{color:var(--bad)}',
      '.pb-more{justify-self:start;background:none;border:0;padding:2px 0;color:var(--accent);font:700 13px Inter,system-ui,sans-serif;cursor:pointer}',
      '.pb-chips{display:flex;flex-wrap:wrap;gap:8px}',
      '.pb-chip{padding:11px 16px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);font:700 14px Inter,system-ui,sans-serif;color:var(--text);cursor:pointer}',
      '.pb-chip.is-on{background:var(--accent-grad);color:var(--accent-ink);border-color:transparent}.pb-chip:active{transform:scale(.96)}',
      '.pb-lab{font-size:13px;font-weight:700;color:var(--text);margin:4px 0 8px}',
      '.pb-row{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:14px;color:var(--muted)}.pb-row .pb-in{max-width:200px}',
      '.pb-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pb-grid label,.pb-f{display:flex;flex-direction:column;gap:6px;font-size:12.5px;font-weight:600;color:var(--muted)}',
      '.pb-ta{min-height:96px;resize:vertical;line-height:1.5}',
      '.pb-sum{padding:14px 16px;border-radius:14px;background:var(--panel2);border:1px solid var(--line);font-size:14px;line-height:1.65}',
      '.pb-sum b{color:var(--accent)}.pb-sum__h{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;font-weight:800;color:var(--muted);margin-bottom:4px}',
      '.pb-me{display:flex;flex-direction:column;padding:12px 14px;border-radius:14px;background:var(--panel2);border:1px solid var(--line);font-size:13px;color:var(--muted)}.pb-me strong{color:var(--text);font-size:15px}',
      '.pb__bar{display:flex;gap:10px;position:sticky;bottom:-24px;padding:12px 0 2px;background:linear-gradient(180deg,transparent,#15110e 30%)}',
      '.pb__bar .pt-btn{flex:1;justify-content:center;padding:14px 16px;font-size:15px}.pb__bar .pt-btn--ghost{flex:0 0 auto}',
      '.pb-err{min-height:18px;font-size:13.5px;color:var(--bad);text-align:center;margin-top:-6px}',
      '.pb-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}',
      '.pb-done{text-align:center;padding:10px 4px 4px}.pb-done__ic{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:var(--accent-grad);color:var(--accent-ink)}',
      '.pb-done h2{margin:0 0 8px}.pb-done p{margin:0 auto 18px;max-width:380px;color:var(--muted);line-height:1.6;font-size:14.5px}',
      '.pb--page .pb__bar{position:static;background:none}',
      '@media (max-width:640px){.pb-grid{grid-template-columns:1fr}.pb-tile{min-height:104px;padding:14px}.pb h2{font-size:20px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function mount(el, opts) {
    css();
    opts = opts || {};
    var client = opts.client || null, pf = opts.prefill || {};
    var st = { step: 1, lines: [], days: 30, other: '', start: 'asap', date: '', notes: '', name: pf.name || '', email: pf.email || '', wa: '', err: '' };
    if (pf.service) { var sv = String(pf.service).toLowerCase(); var t0 = /video/.test(sv) ? 'video' : /design|brand|graphic/.test(sv) ? 'design' : /data|analytic/.test(sv) ? 'data' : ''; if (t0) st.lines.push({ type: t0, title: '', qty: 1 }); }

    function count(type) { return st.lines.filter(function (l) { return l.type === type; }).reduce(function (n, l) { return n + l.qty; }, 0); }
    function addOne(type) {
      var ls = st.lines.filter(function (l) { return l.type === type; });
      if (ls.length) ls[ls.length - 1].qty = Math.min(50, ls[ls.length - 1].qty + 1); else st.lines.push({ type: type, title: '', qty: 1 });
    }
    function takeOne(type) {
      for (var i = st.lines.length - 1; i >= 0; i--) if (st.lines[i].type === type) { st.lines[i].qty--; if (st.lines[i].qty <= 0) st.lines.splice(i, 1); return; }
    }
    function chosenDays() { return st.days || parseInt(st.other, 10) || 0; }
    function items() {
      var out = [];
      st.lines.forEach(function (l) {
        var title = (l.title || '').trim() || typeOf(l.type).title;
        if (!title || l.qty < 1) return;
        var same = out.filter(function (o) { return o.type === l.type && o.title.toLowerCase() === title.toLowerCase(); })[0];
        if (same) same.qty = Math.min(50, same.qty + l.qty); else out.push({ type: l.type, title: title.slice(0, 90), qty: l.qty });
      });
      return out;
    }
    function itemsText(list) {
      return list.map(function (i) { return i.qty + ' \u00d7 ' + esc(i.title); }).join(', ');
    }
    function timeText() {
      var dd = chosenDays(); if (!dd) return '';
      var t = TIMES.filter(function (x) { return x[0] === dd; })[0];
      return (t ? t[1] : dd + ' days');
    }
    function startText() {
      if (st.start === 'date' && st.date) { try { return new Date(st.date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (_) { return st.date; } }
      return 'as soon as possible';
    }

    function head(title, lead) {
      return '<div class="pb__top"><div class="pb__steps">' + [1, 2, 3].map(function (n) { return '<i class="' + (n <= st.step ? 'is-on' : '') + '"></i>'; }).join('') + '</div><span class="pb__n">Step ' + st.step + ' of 3</span></div>' +
        '<div><h2 id="ptSheetTitle">' + title + '</h2>' + (lead ? '<p class="pb__lead">' + lead + '</p>' : '') + '</div>';
    }
    function bar(nextLabel, back) {
      return '<div class="pb-err" id="pbErr" role="alert">' + esc(st.err) + '</div><div class="pb__bar">' + (back ? '<button class="pt-btn pt-btn--ghost" type="button" data-pb="back">Back</button>' : '') +
        '<button class="pt-btn pt-btn--accent" type="button" data-pb="next">' + nextLabel + '</button></div>';
    }
    function step1() {
      var h = head(client ? 'What do you need, ' + esc(client.firstName || String(client.name || '').split(' ')[0]) + '?' : 'What do you need?', 'Tap to add. Tap again for more.');
      h += '<div class="pb-tiles">' + TYPES.map(function (t) {
        var n = count(t.id);
        return '<button class="pb-tile' + (n ? ' is-on' : '') + '" type="button" data-add="' + t.id + '" aria-label="Add ' + esc(t.label) + '"><span class="pb-tile__ic">' + t.ic + '</span><b>' + esc(t.label) + '</b>' +
          (n ? '<small>' + n + ' ' + (n === 1 ? t.one : t.many) + '</small><span class="pb-tile__ct"><span class="pb-tile__m" data-take="' + t.id + '" role="button" aria-label="One less">' + IC.minus + '</span><span class="pb-tile__n">' + n + '</span></span>' : '<small>Tap to add</small>') + '</button>';
      }).join('') + '</div>';
      if (st.lines.length) {
        h += '<div class="pb-lines"><div class="pb-lines__h">Name them if you like (optional)</div>';
        TYPES.forEach(function (t) {
          var idx = []; st.lines.forEach(function (l, i) { if (l.type === t.id) idx.push(i); });
          if (!idx.length) return;
          idx.forEach(function (i, k) {
            var l = st.lines[i];
            h += '<div><span class="pb-line__tag">' + esc(t.label) + (idx.length > 1 ? ' ' + (k + 1) : '') + '</span><div class="pb-line">' +
              '<input class="pb-in' + (t.id === 'other' && st.err && !l.title.trim() ? ' is-bad' : '') + '" data-title="' + i + '" maxlength="90" value="' + esc(l.title) + '" placeholder="' + esc(t.id === 'other' ? 'What is it? (needed)' : t.hint) + '" />' +
              '<span class="pb-step"><button type="button" data-q="' + i + ':-1" aria-label="Fewer">' + IC.minus + '</button><span>' + l.qty + '</span><button type="button" data-q="' + i + ':1" aria-label="More">' + IC.plus + '</button></span>' +
              '<button class="pb-x" type="button" data-del="' + i + '" aria-label="Remove">' + IC.x + '</button></div></div>';
          });
          h += '<button class="pb-more" type="button" data-kind="' + t.id + '">+ Another kind of ' + esc(t.id === 'other' ? 'thing' : t.one) + '</button>';
        });
        h += '</div>';
      }
      return h + bar('Next', false);
    }
    function step2() {
      var h = head('How much time do you have?', 'From the start to the final delivery.');
      h += '<div class="pb-chips">' + TIMES.map(function (t) { return '<button class="pb-chip' + (t[0] === st.days ? ' is-on' : '') + '" type="button" data-days="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
      if (st.days === 0) h += '<div class="pb-row"><input class="pb-in" type="number" min="1" max="365" id="pbOther" value="' + esc(st.other) + '" placeholder="Number of days" inputmode="numeric" /> days</div>';
      h += '<div><div class="pb-lab">When should we start?</div><div class="pb-chips"><button class="pb-chip' + (st.start === 'asap' ? ' is-on' : '') + '" type="button" data-start="asap">As soon as possible</button><button class="pb-chip' + (st.start === 'date' ? ' is-on' : '') + '" type="button" data-start="date">Pick a date</button></div>' +
        (st.start === 'date' ? '<div class="pb-row"><input class="pb-in" type="date" id="pbDate" value="' + esc(st.date) + '" /></div>' : '') + '</div>';
      return h + bar('Next', true);
    }
    function step3() {
      var list = items();
      var h = client ? head('Anything else?', 'Optional. Your goals, the style you like, examples or links to your brand files.') : head('Almost done', 'Tell us how to reach you. Notes are optional.');
      if (!client) h += '<div class="pb-grid"><label>Your name<input class="pb-in" id="pbName" maxlength="80" autocomplete="name" value="' + esc(st.name) + '" /></label><label>Email<input class="pb-in" id="pbEmail" type="email" maxlength="160" autocomplete="email" value="' + esc(st.email) + '" /></label><label>WhatsApp (optional)<input class="pb-in" id="pbWa" maxlength="32" autocomplete="tel" value="' + esc(st.wa) + '" /></label></div>';
      h += '<textarea class="pb-in pb-ta" id="pbNotes" maxlength="3000" placeholder="Write anything you want us to know">' + esc(st.notes) + '</textarea>';
      h += '<div class="pb-sum"><div class="pb-sum__h">Your request</div>' + itemsText(list) + '<br />Time: <b>' + esc(timeText()) + '</b>, starting ' + esc(startText()) + '</div>';
      h += '<div class="pb-hp" aria-hidden="true"><label>Website<input id="pbHp" tabindex="-1" autocomplete="off" /></label></div>';
      return h + bar('Send my request', true);
    }
    function done(first) {
      return '<div class="pb-done"><div class="pb-done__ic">' + IC.check + '</div><h2 id="ptSheetTitle">Thanks ' + esc(first) + ', we have your request</h2>' +
        '<p>' + (client ? 'It is in your Messages now. We will review it and reply there and by email.' : 'We opened a private space for you and emailed you the link. Our replies show up there and in your email, so you can answer either way.') + '</p>' +
        '<button class="pt-btn pt-btn--accent" type="button" data-pb="finish">' + (client ? 'Back to my roadmap' : (opts.finishLabel || 'Done')) + '</button></div>';
    }
    function draw() {
      el.innerHTML = '<div class="pb' + (opts.page ? ' pb--page' : '') + '">' + (st.step === 1 ? step1() : st.step === 2 ? step2() : st.step === 3 ? step3() : st.doneHtml) + '</div>';
    }
    function keep() { // read typed values before redrawing
      el.querySelectorAll('[data-title]').forEach(function (i) { var l = st.lines[+i.getAttribute('data-title')]; if (l) l.title = i.value; });
      var o = el.querySelector('#pbOther'); if (o) st.other = o.value;
      var dt = el.querySelector('#pbDate'); if (dt) st.date = dt.value;
      var n = el.querySelector('#pbNotes'); if (n) st.notes = n.value;
      var nm = el.querySelector('#pbName'); if (nm) st.name = nm.value;
      var em = el.querySelector('#pbEmail'); if (em) st.email = em.value;
      var wa = el.querySelector('#pbWa'); if (wa) st.wa = wa.value;
    }
    function fail(msg, focusSel) { st.err = msg; draw(); var f = focusSel && el.querySelector(focusSel); if (f) f.focus(); }
    function top() { var sc = el.closest('.pt-sheet__panel'); if (sc) sc.scrollTop = 0; else if (opts.page) window.scrollTo({ top: 0, behavior: 'smooth' }); }
    async function send(btn) {
      if (!client) {
        if (!st.name.trim()) return fail('Please add your name.', '#pbName');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email.trim())) return fail('Please add a valid email.', '#pbEmail');
      }
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        var res = await fetch('/api/portal/requests', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          name: st.name, email: st.email, whatsapp: st.wa, items: items(), days: chosenDays(), startDate: st.start === 'date' ? st.date : '', notes: st.notes,
          website: (el.querySelector('#pbHp') || {}).value || '', i: opts.invite || '' }) });
        var j = {}; try { j = await res.json(); } catch (_) {}
        if (!res.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
        var first = client ? (client.firstName || String(client.name || '').split(' ')[0]) : st.name.trim().split(/\s+/)[0];
        st.step = 4; st.doneHtml = done(first); st.err = ''; draw(); top();
        if (opts.onSent) opts.onSent();
      } catch (x) { btn.disabled = false; btn.textContent = 'Send my request'; st.err = x.message; var e = el.querySelector('#pbErr'); if (e) e.textContent = x.message; }
    }
    function next(btn) {
      keep(); st.err = '';
      if (st.step === 1) {
        if (!items().length) return fail('Tap at least one thing you need.');
        var bad = st.lines.filter(function (l) { return l.type === 'other' && !l.title.trim(); })[0];
        if (bad) return fail('Tell us what the "something else" is.', '[data-title="' + st.lines.indexOf(bad) + '"]');
        st.step = 2; draw(); top(); return;
      }
      if (st.step === 2) {
        if (!chosenDays()) return fail('Pick how much time you have.', '#pbOther');
        if (st.start === 'date' && !st.date) return fail('Pick a start date, or choose as soon as possible.', '#pbDate');
        st.step = 3; draw(); top(); return;
      }
      if (st.step === 3) return send(btn);
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-take]');
      if (b) { e.stopPropagation(); keep(); takeOne(b.getAttribute('data-take')); st.err = ''; return draw(); }
      b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      var a;
      if ((a = b.getAttribute('data-add'))) { keep(); addOne(a); st.err = ''; return draw(); }
      if ((a = b.getAttribute('data-q'))) { keep(); var p = a.split(':'); var l = st.lines[+p[0]]; if (l) { l.qty = Math.min(50, l.qty + Number(p[1])); if (l.qty <= 0) st.lines.splice(+p[0], 1); } return draw(); }
      if (b.hasAttribute('data-del')) { keep(); st.lines.splice(+b.getAttribute('data-del'), 1); return draw(); }
      if ((a = b.getAttribute('data-kind'))) { keep(); st.lines.push({ type: a, title: '', qty: 1 }); draw(); var ins = el.querySelectorAll('[data-title]'); if (ins.length) ins[ins.length - 1].focus(); return; }
      if (b.hasAttribute('data-days')) { keep(); st.days = Number(b.getAttribute('data-days')); st.err = ''; draw(); if (st.days === 0) { var o = el.querySelector('#pbOther'); if (o) o.focus(); } return; }
      if ((a = b.getAttribute('data-start'))) { keep(); st.start = a; st.err = ''; draw(); if (a === 'date') { var d = el.querySelector('#pbDate'); if (d) d.focus(); } return; }
      var act = b.getAttribute('data-pb');
      if (act === 'back') { keep(); st.err = ''; st.step = Math.max(1, st.step - 1); draw(); top(); return; }
      if (act === 'next') return next(b);
      if (act === 'finish') { if (opts.onClose) opts.onClose(); return; }
    });
    el.addEventListener('input', function () { if (!st.err) return; st.err = ''; var e = el.querySelector('#pbErr'); if (e) e.textContent = ''; el.querySelectorAll('.is-bad').forEach(function (x) { x.classList.remove('is-bad'); }); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.matches('input.pb-in')) { e.preventDefault(); var n = el.querySelector('[data-pb="next"]'); if (n) n.click(); }
    });
    draw();
    return { reset: function () { st.step = 1; draw(); } };
  }
  window.FDBuilder = { mount: mount };
})();
