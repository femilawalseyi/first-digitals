/* First Digitals contracts: shared document, round stamp and signature pad (client portal, admin and the printable page) */
(function () {
  'use strict';
  var SYM = { NGN: '\u20a6', USD: '$', GBP: '\u00a3', EUR: '\u20ac' };
  var NAMES = { NGN: 'Naira', USD: 'US dollars', GBP: 'Pounds', EUR: 'Euros' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(cur, n) {
    n = Number(n) || 0;
    return (SYM[cur] || '') + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function d(iso) { var x = new Date(String(iso || '').length === 10 ? iso + 'T12:00:00' : iso); return isNaN(x) ? null : x; }
  function niceDate(iso) { var x = d(iso); return x ? x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }
  function niceTime(iso) { var x = d(iso); return x ? x.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function addDays(iso, days) { var x = d(String(iso || '').slice(0, 10)); if (!x) return ''; x.setDate(x.getDate() + Math.max(0, (Number(days) || 1) - 1)); return x.toISOString().slice(0, 10); }
  function groups(h) { return String(h || '').replace(/(.{4})/g, '$1 ').trim(); }

  // a draft (admin) becomes the same document shape the server freezes
  function docOf(c) {
    if (c.doc) return c.doc;
    return {
      number: c.number, title: c.title, provider: c.provider || { name: 'First Digitals', email: '' }, client: c.client || { name: '', email: '' },
      currency: c.currency, total: c.total, startDate: c.startDate, days: c.days, endDate: addDays(c.startDate, c.days),
      deliverables: (c.deliverables || []).map(function (x) { return x.text != null ? x.text : x; }),
      sections: (c.sections || []).map(function (x) { return { heading: x.heading, body: x.body }; }),
      issuedAt: c.sentAt || null
    };
  }

  // ---------- the round stamp ----------
  var sid = 0;
  function stampSvg(o) {
    o = o || {};
    var id = 'fdcS' + (++sid);
    var word = o.word || 'SIGNED';
    var ring = 'FIRST DIGITALS \u2605 OFFICIAL STAMP \u2605 ';
    return '<svg class="fdc-stamp" viewBox="0 0 200 200" width="' + (o.size || 150) + '" height="' + (o.size || 150) + '" role="img" aria-label="First Digitals stamp, ' + esc(word.toLowerCase()) + ' ' + esc(o.date || '') + '">' +
      '<defs><path id="' + id + 'p" d="M100,100 m-71,0 a71,71 0 1,1 142,0 a71,71 0 1,1 -142,0"/>' +
      '<filter id="' + id + 'f" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="' + ((o.seed || 7) % 97) + '" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.55" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs>' +
      '<g filter="url(#' + id + 'f)" fill="none" stroke="currentColor">' +
      '<circle cx="100" cy="100" r="94" stroke-width="5"/><circle cx="100" cy="100" r="86" stroke-width="1.6"/><circle cx="100" cy="100" r="55" stroke-width="1.6"/>' +
      '<text fill="currentColor" stroke="none" font-family="Inter,Arial,sans-serif" font-size="15.5" font-weight="800" letter-spacing="2.6"><textPath href="#' + id + 'p" startOffset="0">' + esc(ring) + '</textPath></text>' +
      '<path fill="currentColor" stroke="none" d="M100 52l2.9 6 6.6.8-4.9 4.5 1.3 6.5L100 66.6l-5.9 3.2 1.3-6.5-4.9-4.5 6.6-.8z"/>' +
      '<line x1="52" y1="84" x2="148" y2="84" stroke-width="2"/><line x1="52" y1="114" x2="148" y2="114" stroke-width="2"/>' +
      '<text x="100" y="107" text-anchor="middle" fill="currentColor" stroke="none" font-family="Inter,Arial,sans-serif" font-size="' + (word.length > 7 ? 19 : 23) + '" font-weight="900" letter-spacing="2">' + esc(word) + '</text>' +
      '<text x="100" y="131" text-anchor="middle" fill="currentColor" stroke="none" font-family="Inter,Arial,sans-serif" font-size="10.5" font-weight="700" letter-spacing=".6">' + esc(o.date || '') + '</text>' +
      '<text x="100" y="146" text-anchor="middle" fill="currentColor" stroke="none" font-family="Inter,Arial,sans-serif" font-size="9.5" font-weight="800" letter-spacing="2.2">' + esc(o.number || '') + '</text>' +
      '</g></svg>';
  }

  // ---------- the document ----------
  function sigBlock(g, label, waiting) {
    return '<div class="fdc-sig">' +
      '<small class="fdc-sig__label">' + esc(label) + '</small>' +
      '<div class="fdc-sig__ink">' + (g && g.image ? '<img src="' + esc(g.image) + '" alt="Signature of ' + esc(g.name) + '" />' : '<span class="fdc-sig__wait">' + esc(waiting) + '</span>') + '</div>' +
      '<div class="fdc-sig__who"><strong>' + esc(g ? g.name : '') + '</strong><span>' + (g ? esc((g.role ? g.role + ' · ' : '') + 'Signed ' + niceTime(g.at)) : '&nbsp;') + '</span></div></div>';
  }
  function docHtml(c, opt) {
    opt = opt || {};
    var doc = docOf(c), sg = c.signatures || {}, status = c.status || 'draft';
    var draft = status === 'draft';
    var h = '<article class="fdc-doc' + (draft ? ' is-draft' : '') + (status === 'void' ? ' is-void' : '') + '">';
    if (draft) h += '<div class="fdc-ribbon">Preview · not sent yet</div>';
    if (status === 'void') h += '<div class="fdc-ribbon fdc-ribbon--void">Cancelled · this contract can no longer be signed</div>';
    h += '<header class="fdc-head"><div class="fdc-brand"><img src="/assets/logo.png?v=33" alt="First Digitals" /></div>' +
      '<div class="fdc-no"><small>Contract</small><strong>' + esc(doc.number) + '</strong><small>' + (doc.issuedAt ? 'Issued ' + esc(niceDate(doc.issuedAt)) : 'Draft') + '</small></div></header>' +
      '<h1 class="fdc-title">' + esc(doc.title) + '</h1>' +
      '<div class="fdc-parties"><div><small>Provider</small><strong>' + esc(doc.provider.name) + '</strong><span>' + esc(doc.provider.email || '') + '</span></div>' +
      '<div><small>Client</small><strong>' + esc(doc.client.name) + '</strong><span>' + esc(doc.client.email || '') + '</span></div></div>' +
      '<div class="fdc-facts"><div><small>Project period</small><strong>' + esc(doc.days) + ' days</strong><span>' + esc(niceDate(doc.startDate)) + ' to ' + esc(niceDate(doc.endDate)) + '</span></div>' +
      '<div class="fdc-total"><small>Total cost for the period</small><strong>' + esc(money(doc.currency, doc.total)) + '</strong><span>' + esc(NAMES[doc.currency] || doc.currency) + '</span></div></div>' +
      '<h2 class="fdc-h2">Deliverables</h2><div class="fdc-dl">' + doc.deliverables.map(function (x, i) { return '<div><b>' + (i < 9 ? '0' : '') + (i + 1) + '</b><span>' + esc(x) + '</span></div>'; }).join('') + '</div>' +
      '<h2 class="fdc-h2">Terms and conditions</h2><div class="fdc-terms">' + doc.sections.map(function (x, i) {
        return '<section><h3><b>' + (i + 1) + '.</b>' + esc(x.heading) + '</h3><p>' + esc(x.body).replace(/\n/g, '<br />').replace(/\[([^\]]+)\]/g, '<mark>[$1]</mark>') + '</p></section>';
      }).join('') + '</div>';
    var stampWord = status === 'signed' ? 'SIGNED' : 'OFFICIAL';
    var showStamp = status === 'signed' || status === 'sent';
    h += '<h2 class="fdc-h2">Signatures</h2><div class="fdc-sigs">' +
      '<div class="fdc-sigs__col">' + sigBlock(sg.provider, 'For ' + doc.provider.name, draft ? 'Signs when sending' : 'Waiting for signature') +
      (showStamp ? '<div class="fdc-stampwrap">' + stampSvg({ word: stampWord, date: niceDate(status === 'signed' ? c.signedAt : doc.issuedAt), number: doc.number, seed: String(doc.number).length * 13 }) + '</div>' : '') + '</div>' +
      '<div class="fdc-sigs__col">' + sigBlock(sg.client, 'Client', status === 'void' ? 'Not signed' : 'Waiting for ' + String(doc.client.name).split(/\s+/)[0]) + '</div></div>';
    if (c.hash) {
      h += '<footer class="fdc-foot"><div class="fdc-verify ' + (c.verified === false ? 'is-bad' : 'is-ok') + '">' +
        (c.verified === false ? 'This copy does not match its fingerprint' : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Original, unchanged since it was issued') + '</div>' +
        '<p><small>Fingerprint (SHA 256)</small><code>' + esc(groups(c.hash)) + '</code></p>' +
        (c.finalHash ? '<p><small>Signed record</small><code>' + esc(groups(c.finalHash)) + '</code></p>' : '') +
        '<p class="fdc-foot__note">' + (status === 'signed' ? 'Signed electronically by both parties. This contract is locked and cannot be changed by either party.' : 'Issued and signed by First Digitals. Locked: the wording cannot be changed.') + '</p></footer>';
    }
    return h + '</article>';
  }

  // ---------- signature pad: draw or type ----------
  var FONTS = [
    { id: 'a', label: 'Classic', css: "italic 400 {s}px 'Segoe Script','Snell Roundhand','Apple Chancery','URW Chancery L',cursive" },
    { id: 'b', label: 'Brush', css: "italic 400 {s}px 'Brush Script MT','Brush Script Std','Lucida Handwriting',cursive" },
    { id: 'c', label: 'Hand', css: "italic 500 {s}px 'Bradley Hand','Segoe Print','Lucida Handwriting','Comic Sans MS',cursive" }
  ];
  var INK = '#14213d';
  function signPad(root, opt) {
    opt = opt || {};
    var mode = opt.method === 'type' ? 'type' : 'draw', font = 'a', drawn = false, saved = opt.saved || null, useSaved = !!saved;
    root.classList.add('fdc-pad');
    root.innerHTML =
      (saved ? '<label class="fdc-pad__saved"><input type="checkbox" data-saved checked /> Use my saved signature</label>' : '') +
      '<div data-body>' +
      '<label class="fdc-pad__name">' + esc(opt.nameLabel || 'Full name') + '<input type="text" data-name maxlength="80" autocomplete="name" value="' + esc(opt.name || '') + '" placeholder="Your full name" /></label>' +
      (opt.role != null ? '<label class="fdc-pad__name">Role<input type="text" data-role maxlength="60" value="' + esc(opt.role || '') + '" placeholder="For example Founder" /></label>' : '') +
      '<div class="fdc-pad__tabs" role="tablist"><button type="button" data-m="draw">Draw</button><button type="button" data-m="type">Type</button></div>' +
      '<div class="fdc-pad__draw" data-draw><canvas aria-label="Signature area. Sign with your finger or mouse."></canvas><span class="fdc-pad__hint">Sign here</span><i class="fdc-pad__line"></i>' +
      '<button type="button" class="fdc-pad__clear" data-clear>Clear</button></div>' +
      '<div class="fdc-pad__type" data-type hidden><div class="fdc-pad__fonts">' + FONTS.map(function (f) { return '<button type="button" data-f="' + f.id + '"><span style="font:' + f.css.replace('{s}', 26) + '" data-fprev>' + esc(opt.name || 'Your name') + '</span><small>' + f.label + '</small></button>'; }).join('') + '</div></div>' +
      '</div>' +
      (saved ? '<div class="fdc-pad__savedprev" data-savedprev><img src="' + esc(saved.image) + '" alt="Saved signature" /><span>' + esc(saved.name) + (saved.role ? ' · ' + esc(saved.role) : '') + '</span></div>' : '');
    var $ = function (s) { return root.querySelector(s); };
    var canvas = $('canvas'), ctx = canvas.getContext('2d'), nameIn = $('[data-name]');
    function sizeCanvas() {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      var dpr = Math.min(3, window.devicePixelRatio || 1);
      var keep = drawn ? canvas.toDataURL() : null;
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK;
      if (keep) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, r.width, r.height); }; im.src = keep; }
    }
    var pts = [], down = false;
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); down = true; pts = [pos(e)]; root.classList.add('is-signed'); });
    canvas.addEventListener('pointermove', function (e) {
      if (!down) return; e.preventDefault();
      var p = pos(e), a = pts[pts.length - 1]; pts.push(p);
      var dist = Math.hypot(p.x - a.x, p.y - a.y), v = dist / Math.max(1, p.t - a.t);
      ctx.lineWidth = Math.max(1.4, Math.min(3.4, 3.6 - v * 1.1));
      if (pts.length > 2) { var b = pts[pts.length - 3], m1 = { x: (b.x + a.x) / 2, y: (b.y + a.y) / 2 }, m2 = { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 }; ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.quadraticCurveTo(a.x, a.y, m2.x, m2.y); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      if (dist > 0) drawn = true;
    });
    function up() { if (down && pts.length === 1) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 1.4, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill(); } down = false; }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
    $('[data-clear]').addEventListener('click', function () { ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; root.classList.remove('is-signed'); });
    function setMode(m) {
      mode = m;
      root.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-m') === m); b.setAttribute('aria-selected', b.getAttribute('data-m') === m); });
      $('[data-draw]').hidden = m !== 'draw'; $('[data-type]').hidden = m !== 'type';
      if (m === 'draw') setTimeout(sizeCanvas, 0);
    }
    function setFont(f) { font = f; root.querySelectorAll('[data-f]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-f') === f); }); }
    root.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]'); if (m) setMode(m.getAttribute('data-m'));
      var f = e.target.closest('[data-f]'); if (f) setFont(f.getAttribute('data-f'));
    });
    nameIn.addEventListener('input', function () { root.querySelectorAll('[data-fprev]').forEach(function (s) { s.textContent = nameIn.value.trim() || 'Your name'; }); });
    var sv = $('[data-saved]');
    function syncSaved() { useSaved = !!(sv && sv.checked); $('[data-body]').hidden = useSaved; var p = $('[data-savedprev]'); if (p) p.hidden = !useSaved; if (!useSaved) setTimeout(sizeCanvas, 0); }
    if (sv) { sv.addEventListener('change', syncSaved); syncSaved(); }
    setMode(mode); setFont(font);
    window.addEventListener('resize', function () { if (mode === 'draw' && !$('[data-body]').hidden) sizeCanvas(); });

    function trimmed(src, maxW) {
      var w = src.width, h = src.height, data = src.getContext('2d').getImageData(0, 0, w, h).data;
      var x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      var pad = 12; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      var cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, maxW / cw);
      var out = document.createElement('canvas'); out.width = Math.round(cw * k); out.height = Math.round(ch * k);
      out.getContext('2d').drawImage(src, x0, y0, cw, ch, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    }
    function typedImage(text) {
      var f = FONTS.filter(function (x) { return x.id === font; })[0] || FONTS[0];
      var c = document.createElement('canvas'); c.width = 1400; c.height = 300;
      var x = c.getContext('2d'); x.fillStyle = INK; x.textBaseline = 'middle';
      var size = 120; x.font = f.css.replace('{s}', size);
      while (x.measureText(text).width > 1300 && size > 40) { size -= 6; x.font = f.css.replace('{s}', size); }
      x.fillText(text, 40, 160);
      return trimmed(c, 700);
    }
    return {
      value: function () {
        if (useSaved && saved) return { method: saved.method, name: saved.name, role: saved.role || '', typed: saved.typed || '', image: saved.image };
        var name = nameIn.value.trim().replace(/\s+/g, ' ');
        var role = $('[data-role]') ? $('[data-role]').value.trim() : '';
        if (name.length < 2) return { error: 'Please type your full name.' };
        if (mode === 'type') return { method: 'type', name: name, role: role, typed: name, image: typedImage(name) };
        if (!drawn) return { error: 'Please sign in the box, or switch to Type.' };
        var img = trimmed(canvas, 700);
        return img ? { method: 'draw', name: name, role: role, image: img } : { error: 'Please sign in the box, or switch to Type.' };
      }
    };
  }

  window.FDContract = { money: money, niceDate: niceDate, niceTime: niceTime, addDays: addDays, docOf: docOf, docHtml: docHtml, stampSvg: stampSvg, signPad: signPad, esc: esc, SYM: SYM };
})();
