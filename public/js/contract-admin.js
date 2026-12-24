/* /admin · client space · Contract: draft, edit (by hand or with the in house AI commands), sign and send, cancel, view */
(function () {
  'use strict';
  var K = window.FDContract;
  var esc = K.esc;
  var STATUS = { draft: 'Draft', sent: 'Waiting for the client to sign', signed: 'Signed by both · locked', void: 'Cancelled' };
  var EXAMPLES = ['set total to 450000', 'currency dollars', 'make it 60 days', 'start date 2027-01-05', 'add deliverable: 4 thumbnails', 'remove deliverable 2',
    'rename clause 4 to Revisions', 'change clause 2 to: Payment is made in two parts.', 'add clause Meetings: We meet once a week on a live call.', 'remove clause Confidentiality', 'move clause 9 to top', 'replace "client portal" with "portal"'];
  var IC = {
    doc: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 4.6 2.4 7.4 8 8-5.6.6-7.4 3.4-8 8-.6-4.6-2.4-7.4-8-8 5.6-.6 7.4-3.4 8-8z"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    tick: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    pen: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>'
  };

  var styled = false;
  function styles() {
    if (styled) return; styled = true;
    var s = document.createElement('style');
    s.textContent = [
      '.fdca h3{margin:0}',
      '.fdca-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}',
      '.fdca-card{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);margin-top:10px}',
      '.fdca-card__ic{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:rgba(242,201,76,.12);color:#f2c94c}',
      '.fdca-card__t{flex:1;min-width:180px;display:grid;gap:2px}.fdca-card__t strong{font-size:14.5px}.fdca-card__t small{font-size:12.5px;color:rgba(255,255,255,.6)}',
      '.fdca-st{font-weight:700}.fdca-st--draft{color:#ffd36b}.fdca-st--sent{color:#8fc7ff}.fdca-st--signed{color:#7be3a6}.fdca-st--void{color:#ff8e84}',
      '.fdca-acts{display:flex;gap:6px;flex-wrap:wrap}',
      '.fdca-ed{margin-top:14px;padding:16px;border-radius:14px;border:1px solid rgba(242,201,76,.35);background:rgba(242,201,76,.04);display:grid;gap:16px}',
      '.fdca-note{padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,rgba(255,216,74,.14),rgba(242,169,0,.06));border:1px solid rgba(242,201,76,.4);font-size:13px;line-height:1.5;color:#f6ead0}',
      '.fdca-grid{display:grid;grid-template-columns:2fr 1fr 1.3fr 1.2fr .8fr;gap:10px}.fdca-grid label,.fdca-sec label{display:grid;gap:5px;font-size:12.5px;color:rgba(255,255,255,.75)}',
      '.fdca-h{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#f2c94c;font-weight:800;margin:0 0 8px}',
      '.fdca-dl{display:grid;gap:6px}.fdca-dl__r{display:flex;gap:6px;align-items:center}.fdca-dl__r b{width:24px;color:#f2c94c;font-size:12px}.fdca-dl__r .pa-in{flex:1}',
      '.fdca-secs{display:grid;gap:10px}.fdca-sec{padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.18);display:grid;gap:8px}',
      '.fdca-sec__h{display:flex;gap:6px;align-items:center}.fdca-sec__h b{color:#f2c94c;width:22px;font-size:13px}.fdca-sec__h .pa-in{flex:1;font-weight:700}',
      '.fdca-sec textarea{min-height:84px}.fdca-sec.has-ph{border-color:rgba(255,211,107,.6)}',
      '.fdca-ib{width:32px;height:32px;flex:none;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#fff;display:grid;place-items:center;cursor:pointer;font-size:16px;line-height:1}',
      '.fdca-ai{padding:14px;border-radius:12px;border:1px solid rgba(160,140,255,.35);background:rgba(120,100,255,.06);display:grid;gap:8px}',
      '.fdca-ai__h{display:flex;align-items:center;gap:8px;font-weight:800;font-size:13.5px;color:#d5ccff}',
      '.fdca-ex{display:flex;flex-wrap:wrap;gap:6px}.fdca-ex button{height:28px;padding:0 10px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:rgba(255,255,255,.8);font:inherit;font-size:12px;cursor:pointer}',
      '.fdca-res{display:grid;gap:4px;font-size:13px}.fdca-res .ok{color:#7be3a6;display:flex;gap:6px;align-items:center}.fdca-res .bad{color:#ffb4ab}',
      '.fdca-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.fdca-gold{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 16px;border-radius:11px;border:0;cursor:pointer;font:inherit;font-size:13.5px;font-weight:800;color:#3b2600;background:linear-gradient(135deg,#fff6c4 0%,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900 100%)}',
      '.fdca-gold:disabled{opacity:.6;cursor:default}',
      '.fdca-modal{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:16px}.fdca-modal[hidden]{display:none}',
      '.fdca-modal__scrim{position:absolute;inset:0;background:rgba(0,0,0,.7);backdrop-filter:blur(4px)}',
      '.fdca-modal__p{position:relative;width:min(860px,100%);max-height:92vh;overflow:auto;padding:22px;border-radius:20px;background:#15110e;border:1px solid rgba(255,255,255,.12);color:#f4eeec}',
      '.fdca-modal__p--sm{width:min(560px,100%)}',
      '.fdca-modal__x{position:sticky;top:0;float:right;z-index:3;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:#221c17;color:#fff;cursor:pointer;font-size:20px;line-height:1}',
      '.fdca-modal h2{margin:0 0 6px;font-size:20px}',
      '.fdca-check{display:flex;gap:9px;align-items:flex-start;font-size:13.5px;line-height:1.45;color:#fff;margin:4px 0}',
      '.fdca-err{color:#ffb4ab;font-size:13px;min-height:1em}',
      '@media(max-width:760px){.fdca-grid{grid-template-columns:1fr 1fr}.fdca-grid label:first-child{grid-column:1/-1}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function modal(html, small) {
    var m = document.getElementById('fdcaModal');
    if (!m) {
      m = document.createElement('div'); m.className = 'fdca-modal'; m.id = 'fdcaModal'; m.hidden = true;
      m.innerHTML = '<div class="fdca-modal__scrim" data-mclose></div><div class="fdca-modal__p" role="dialog" aria-modal="true"><button class="fdca-modal__x" type="button" data-mclose aria-label="Close">&times;</button><div data-mbody></div></div>';
      document.body.appendChild(m);
      m.addEventListener('click', function (e) { if (e.target.closest('[data-mclose]')) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !m.hidden) closeModal(); });
    }
    m.querySelector('.fdca-modal__p').classList.toggle('fdca-modal__p--sm', !!small);
    m.querySelector('[data-mbody]').innerHTML = html;
    m.hidden = false; document.body.style.overflow = 'hidden';
    return m.querySelector('[data-mbody]');
  }
  function closeModal() { var m = document.getElementById('fdcaModal'); if (m) { m.hidden = true; document.body.style.overflow = ''; } }

  function mount(el, ctx) {
    styles();
    var api = ctx.api, clientId = ctx.clientId, first = String(ctx.client.name || '').split(/\s+/)[0];
    var st = { list: null, saved: null, open: null, result: null, msg: '' };
    el.classList.add('fdca');

    async function load() {
      try {
        var r = await api('/api/portal-admin/clients/' + clientId + '/contracts');
        st.list = r.contracts; st.saved = r.savedSignature;
        if (st.open == null) { var dr = st.list.filter(function (c) { return c.status === 'draft'; })[0]; st.open = dr ? dr.id : ''; }
        draw();
      } catch (e) { el.innerHTML = '<h3>Contract</h3><p class="muted">' + esc(e.message) + '</p>'; }
    }
    function byId(id) { return (st.list || []).filter(function (c) { return c.id === id; })[0]; }
    function replace(c) { st.list = st.list.map(function (x) { return x.id === c.id ? c : x; }); }

    function card(c) {
      var acts = '';
      if (c.status === 'draft') acts = (st.open === c.id ? '' : '<button class="btn btn--ghost btn--sm" type="button" data-c="edit" data-id="' + c.id + '">Edit</button>') + '<button class="btn btn--ghost btn--sm" type="button" data-c="delete" data-id="' + c.id + '" style="color:#ff8e84">Delete draft</button>';
      if (c.status === 'sent') acts = '<button class="btn btn--ghost btn--sm" type="button" data-c="view" data-id="' + c.id + '">View</button><button class="btn btn--ghost btn--sm" type="button" data-c="void" data-id="' + c.id + '" style="color:#ff8e84">Cancel contract</button>';
      if (c.status === 'signed') acts = '<button class="btn btn--ghost btn--sm" type="button" data-c="view" data-id="' + c.id + '">View</button><a class="btn btn--ghost btn--sm" href="' + esc(c.viewPath) + '" target="_blank" rel="noopener">Printable original</a><button class="btn btn--ghost btn--sm" type="button" data-c="resend" data-id="' + c.id + '">Email copies again</button>';
      if (c.status === 'void') acts = '<button class="btn btn--ghost btn--sm" type="button" data-c="view" data-id="' + c.id + '">View</button><button class="btn btn--ghost btn--sm" type="button" data-c="copy" data-id="' + c.id + '">Make a new version</button>';
      var when = c.status === 'signed' ? 'signed ' + K.niceTime(c.signedAt) : c.status === 'sent' ? 'sent ' + K.niceTime(c.sentAt) : c.status === 'void' ? 'cancelled ' + K.niceTime(c.voidedAt) : 'edited ' + K.niceTime(c.updatedAt);
      return '<div class="fdca-card"><span class="fdca-card__ic">' + IC.doc + '</span><div class="fdca-card__t"><strong>' + esc(c.number) + ' · ' + esc(c.title) + '</strong>' +
        '<small><span class="fdca-st fdca-st--' + c.status + '">' + STATUS[c.status] + '</span> · ' + esc(K.money(c.currency, c.total)) + ' · ' + c.days + ' days · ' + esc(when) + '</small></div><div class="fdca-acts">' + acts + '</div></div>';
    }

    function editor(c) {
      var ph = /\[[^\]]+\]/;
      var h = '<div class="fdca-ed" data-ed="' + c.id + '">';
      if (c.starter) h += '<div class="fdca-note"><strong>Starter draft.</strong> Read every clause and change it to fit this client. Parts in [square brackets] must be filled in before you can send it.</div>';
      h += '<div class="fdca-grid">' +
        '<label>Title<input class="pa-in" data-f="title" value="' + esc(c.title) + '" maxlength="90" /></label>' +
        '<label>Currency<select class="pa-sel" data-f="currency">' + ['NGN', 'USD', 'GBP', 'EUR'].map(function (k) { return '<option value="' + k + '"' + (c.currency === k ? ' selected' : '') + '>' + K.SYM[k] + ' ' + k + '</option>'; }).join('') + '</select></label>' +
        '<label>Total cost<input class="pa-in" data-f="total" inputmode="decimal" value="' + (c.total ? c.total : '') + '" placeholder="0" /></label>' +
        '<label>Start date<input class="pa-in" type="date" data-f="startDate" value="' + esc(c.startDate) + '" /></label>' +
        '<label>Days<input class="pa-in" type="number" min="1" max="730" data-f="days" value="' + c.days + '" /></label></div>';
      h += '<div><p class="fdca-h">Deliverables</p><div class="fdca-dl" data-dl>' + c.deliverables.map(function (x, i) {
        return '<div class="fdca-dl__r" data-id="' + esc(x.id) + '"><b>' + (i + 1) + '</b><input class="pa-in" data-dtext value="' + esc(x.text) + '" maxlength="200"' + (ph.test(x.text) ? ' style="border-color:rgba(255,211,107,.7)"' : '') + ' /><button class="fdca-ib" type="button" data-c="del-d" aria-label="Remove deliverable">&times;</button></div>';
      }).join('') + '</div><button class="btn btn--ghost btn--sm" type="button" data-c="add-d" style="margin-top:8px">Add deliverable</button></div>';
      h += '<div><p class="fdca-h">Terms and conditions</p><div class="fdca-secs" data-secs>' + c.sections.map(function (x, i) {
        return '<div class="fdca-sec' + (ph.test(x.heading + x.body) ? ' has-ph' : '') + '" data-id="' + esc(x.id) + '"><div class="fdca-sec__h"><b>' + (i + 1) + '.</b><input class="pa-in" data-sh value="' + esc(x.heading) + '" maxlength="90" placeholder="Clause heading" />' +
          '<button class="fdca-ib" type="button" data-c="up" aria-label="Move up">' + IC.up + '</button><button class="fdca-ib" type="button" data-c="down" aria-label="Move down">' + IC.down + '</button><button class="fdca-ib" type="button" data-c="del-s" aria-label="Remove clause">&times;</button></div>' +
          '<textarea class="pa-ta" data-sb maxlength="4000" placeholder="Clause text">' + esc(x.body) + '</textarea></div>';
      }).join('') + '</div><button class="btn btn--ghost btn--sm" type="button" data-c="add-s" style="margin-top:8px">Add clause</button></div>';
      h += '<div class="fdca-ai"><div class="fdca-ai__h">' + IC.spark + 'Tell the AI what to change</div>' +
        '<textarea class="pa-ta" data-ai rows="2" placeholder="One change per line, for example: set total to 450000"></textarea>' +
        '<div class="fdca-ex">' + EXAMPLES.map(function (x) { return '<button type="button" data-ex="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
        '<div class="fdca-bar"><button class="btn btn--primary btn--sm" type="button" data-c="ai">Apply</button><button class="btn btn--ghost btn--sm" type="button" data-c="undo"' + (c.canUndo ? '' : ' disabled') + '>Undo last change</button></div>' +
        '<div class="fdca-res" data-res>' + (st.result ? resultHtml(st.result) : '') + '</div></div>';
      h += '<div class="fdca-bar"><button class="btn btn--ghost btn--sm" type="button" data-c="save">Save draft</button><button class="btn btn--ghost btn--sm" type="button" data-c="preview">Preview</button>' +
        '<button class="fdca-gold" type="button" data-c="sign">' + IC.pen + 'Sign and send</button><span class="pa-msg" data-msg>' + esc(st.msg) + '</span></div>';
      return h + '</div>';
    }
    function resultHtml(r) {
      return (r.applied || []).map(function (x) { return '<div class="ok">' + IC.tick + esc(x) + '</div>'; }).join('') +
        (r.failed || []).map(function (x) { return '<div class="bad">' + esc(x) + (/Try:/.test(x) ? '' : ' Try one of the examples above.') + '</div>'; }).join('') +
        (r.undone ? '<div class="ok">' + IC.tick + 'Undone: ' + esc(r.undone) + '</div>' : '');
    }

    function draw() {
      var hasDraft = st.list.some(function (c) { return c.status === 'draft'; });
      var waiting = st.list.some(function (c) { return c.status === 'sent'; });
      var h = '<div class="fdca-head"><h3>Contract</h3>' + (hasDraft ? '' : '<button class="btn btn--primary btn--sm" type="button" data-c="new">New contract</button>') + '</div>' +
        '<p class="muted" style="font-size:12.5px;margin:0">Write the contract, sign it and send it. ' + esc(first) + ' reads and signs it in their Messages. Once both of you sign, it is stamped, locked for good and the signed original is emailed to both of you.' + (waiting ? ' A sent contract can only be cancelled, never edited.' : '') + '</p>';
      if (!st.list.length) h += '<p class="muted" style="margin:12px 0 0;font-size:13px">No contract yet.</p>';
      st.list.forEach(function (c) { h += card(c); if (c.id === st.open && c.status === 'draft') h += editor(c); });
      el.innerHTML = h;
    }

    // read the form back into a draft
    function collect(c) {
      var ed = el.querySelector('[data-ed="' + c.id + '"]'); if (!ed) return c;
      var v = function (f) { var x = ed.querySelector('[data-f="' + f + '"]'); return x ? x.value : ''; };
      return {
        title: v('title'), currency: v('currency'), total: v('total') || 0, startDate: v('startDate'), days: v('days'),
        deliverables: Array.prototype.map.call(ed.querySelectorAll('.fdca-dl__r'), function (r) { return { id: r.getAttribute('data-id'), text: r.querySelector('[data-dtext]').value }; }),
        sections: Array.prototype.map.call(ed.querySelectorAll('.fdca-sec'), function (r) { return { id: r.getAttribute('data-id'), heading: r.querySelector('[data-sh]').value, body: r.querySelector('[data-sb]').value }; })
      };
    }
    function local(c) { var d = collect(c); Object.keys(d).forEach(function (k) { c[k] = d[k]; }); c.total = Number(String(c.total).replace(/[^0-9.]/g, '')) || 0; c.days = parseInt(c.days, 10) || 1; c.endDate = K.addDays(c.startDate, c.days); return c; }
    var dirty = false;
    el.addEventListener('input', function (e) { if (e.target.closest('.fdca-ed') && !e.target.matches('[data-ai]')) { dirty = true; setMsg('Not saved yet'); } });
    function setMsg(t) { st.msg = t; var m = el.querySelector('[data-msg]'); if (m) m.textContent = t; }
    async function save(c, quiet) {
      var body = collect(c);
      var r = await api('/api/portal-admin/contracts/' + c.id, { method: 'PUT', body: body });
      replace(r.contract); dirty = false;
      if (!quiet) { st.msg = 'Saved'; draw(); }
      return r.contract;
    }

    el.addEventListener('click', async function (e) {
      var ex = e.target.closest('[data-ex]');
      if (ex) { var ta = el.querySelector('[data-ai]'); if (ta) { ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + ex.getAttribute('data-ex'); ta.focus(); } return; }
      var b = e.target.closest('[data-c]'); if (!b) return;
      var act = b.getAttribute('data-c'), id = b.getAttribute('data-id') || (b.closest('[data-ed]') && b.closest('[data-ed]').getAttribute('data-ed'));
      var c = byId(id);
      try {
        if (act === 'new' || act === 'copy') {
          b.disabled = true;
          var n = await api('/api/portal-admin/clients/' + clientId + '/contracts', { method: 'POST', body: act === 'copy' ? { fromId: id } : {} });
          st.list.unshift(n.contract); st.open = n.contract.id; st.result = null; st.msg = ''; draw();
          var ed = el.querySelector('.fdca-ed'); if (ed) ed.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        if (act === 'edit') { st.open = id; st.result = null; st.msg = ''; draw(); return; }
        if (act === 'delete') { if (!confirm('Delete this draft?')) return; await api('/api/portal-admin/contracts/' + id, { method: 'DELETE' }); st.list = st.list.filter(function (x) { return x.id !== id; }); if (st.open === id) st.open = ''; draw(); return; }
        if (act === 'view') { modal(K.docHtml(c) + (c.signatures.client ? '<p class="muted" style="font-size:12px;margin:12px 0 0">Signed from ' + esc(c.signatures.client.ip || 'unknown address') + ' · ' + esc((c.signatures.client.ua || '').slice(0, 90)) + '</p>' : '')); return; }
        if (act === 'void') {
          if (!confirm('Cancel contract ' + c.number + '? ' + first + ' will no longer be able to sign it. This cannot be undone.')) return;
          var v = await api('/api/portal-admin/contracts/' + id + '/void', { method: 'POST' }); replace(v.contract); draw(); return;
        }
        if (act === 'resend') { b.disabled = true; var rs = await api('/api/portal-admin/contracts/' + id + '/resend', { method: 'POST' }); b.textContent = rs.mail.client === 'sent' ? 'Emailed again' : 'Email failed'; return; }
        // editor actions
        if (!c || c.status !== 'draft') return;
        if (act === 'add-d') { local(c); c.deliverables.push({ id: 'n' + Date.now(), text: '' }); draw(); var ins = el.querySelectorAll('[data-dtext]'); ins[ins.length - 1].focus(); dirty = true; return; }
        if (act === 'del-d') { local(c); var rid = b.closest('.fdca-dl__r').getAttribute('data-id'); c.deliverables = c.deliverables.filter(function (x) { return x.id !== rid; }); dirty = true; draw(); setMsg('Not saved yet'); return; }
        if (act === 'add-s') { local(c); c.sections.push({ id: 'n' + Date.now(), heading: '', body: '' }); draw(); var hs = el.querySelectorAll('[data-sh]'); hs[hs.length - 1].focus(); dirty = true; return; }
        if (act === 'del-s' || act === 'up' || act === 'down') {
          local(c); var sid = b.closest('.fdca-sec').getAttribute('data-id'), i = c.sections.findIndex(function (x) { return x.id === sid; });
          if (act === 'del-s') { if (!confirm('Remove clause "' + (c.sections[i].heading || 'untitled') + '"?')) return; c.sections.splice(i, 1); }
          else { var j = act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= c.sections.length) return; var t = c.sections[i]; c.sections[i] = c.sections[j]; c.sections[j] = t; }
          dirty = true; draw(); setMsg('Not saved yet'); return;
        }
        if (act === 'save') { b.disabled = true; await save(c); return; }
        if (act === 'ai') {
          var cmd = el.querySelector('[data-ai]').value.trim(); if (!cmd) { el.querySelector('[data-ai]').focus(); return; }
          b.disabled = true;
          if (dirty) await save(c, true);
          var r = await api('/api/portal-admin/contracts/' + id + '/ai', { method: 'POST', body: { command: cmd } });
          replace(r.contract); st.result = { applied: r.applied, failed: r.failed }; st.msg = r.applied.length ? 'Saved' : '';
          draw();
          if (!r.failed.length) { var ta2 = el.querySelector('[data-ai]'); if (ta2) ta2.value = ''; } else { el.querySelector('[data-ai]').value = cmd; }
          return;
        }
        if (act === 'undo') { b.disabled = true; var u = await api('/api/portal-admin/contracts/' + id + '/undo', { method: 'POST' }); replace(u.contract); st.result = { undone: u.undone }; st.msg = 'Saved'; dirty = false; draw(); return; }
        if (act === 'preview') { if (dirty) c = await save(c, true); modal(K.docHtml(local(Object.assign({}, byId(id))))); draw(); return; }
        if (act === 'sign') { if (dirty) c = await save(c, true); draw(); openSign(byId(id)); return; }
      } catch (err) { setMsg(err.message); b.disabled = false; }
    });

    function openSign(c) {
      var body = modal('<h2>Sign and send ' + esc(c.number) + '</h2>' +
        '<p class="muted" style="font-size:13px;margin:0 0 12px">' + esc(K.money(c.currency, c.total)) + ' for ' + c.days + ' days · ' + c.deliverables.length + ' deliverables · ' + c.sections.length + ' clauses. Once sent, the wording is locked. You can only cancel it and make a new version.</p>' +
        '<label class="fdca-check"><input type="checkbox" data-read /> I have read every clause and this contract is ready to send.</label>' +
        '<div data-pad style="margin:12px 0"></div>' +
        '<label class="fdca-check"><input type="checkbox" data-savesig' + (st.saved ? '' : ' checked') + ' /> Save my signature for next time</label>' +
        '<label class="fdca-check"><input type="checkbox" data-notify checked /> Email ' + esc(first) + ' that the contract is ready to sign</label>' +
        '<div class="fdca-err" data-err></div>' +
        '<div class="fdca-bar" style="margin-top:8px"><button class="fdca-gold" type="button" data-send>' + IC.pen + 'Sign and send</button><button class="btn btn--ghost btn--sm" type="button" data-mclose>Not yet</button></div>', true);
      var pad = K.signPad(body.querySelector('[data-pad]'), { saved: st.saved, name: st.saved ? st.saved.name : '', role: st.saved ? st.saved.role : '', nameLabel: 'Your full name' });
      body.querySelector('[data-send]').addEventListener('click', async function () {
        var err = body.querySelector('[data-err]'); err.textContent = '';
        if (!body.querySelector('[data-read]').checked) { err.textContent = 'Please tick the box to confirm you have read every clause.'; return; }
        var sig = pad.value(); if (sig.error) { err.textContent = sig.error; return; }
        var btn = this; btn.disabled = true; btn.lastChild.textContent = 'Sending…';
        try {
          var r = await api('/api/portal-admin/contracts/' + c.id + '/send', { method: 'POST', body: { signature: sig, saveSignature: body.querySelector('[data-savesig]').checked, notify: body.querySelector('[data-notify]').checked } });
          replace(r.contract); if (body.querySelector('[data-savesig]').checked) st.saved = { name: sig.name, role: sig.role, method: sig.method, typed: sig.typed, image: sig.image };
          st.open = ''; st.result = null; st.msg = '';
          closeModal(); draw();
          if (ctx.onSent) ctx.onSent(r);
          var m = el.querySelector('.fdca-head'); if (m) { var n = document.createElement('span'); n.className = 'pa-msg'; n.style.color = '#7be3a6'; n.textContent = r.mailed === 'sent' ? 'Sent. ' + first + ' got an email to sign it.' : 'Sent to their portal.' + (r.mailed === 'failed' ? ' The email could not be sent.' : ''); m.appendChild(n); }
        } catch (e2) { err.textContent = e2.message; btn.disabled = false; btn.lastChild.textContent = 'Sign and send'; }
      });
    }

    el.innerHTML = '<h3>Contract</h3><p class="muted">Loading…</p>';
    load();
    return { reload: load };
  }

  window.FDContractAdmin = { mount: mount };
})();
