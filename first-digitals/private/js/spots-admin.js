// Admin Studio: "Client Spots" tab (coaching offer)
// See who claimed a spot, edit them, move them up or down, release them,
// change the number of spots, and send emails straight from your Gmail.
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ord(n) {
    var v = n % 100;
    if (v >= 11 && v <= 13) return n + 'th';
    return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  }
  function when(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; }
  }
  async function api(url, opts) {
    opts = opts || {};
    var res = await fetch(url, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
    return data;
  }

  function injectStyles() {
    if (document.getElementById('azSpotsAdminStyles')) return;
    var st = document.createElement('style');
    st.id = 'azSpotsAdminStyles';
    st.textContent = [
      '.sp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-top: 18px; }',
      '.sp-box { padding: 16px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.03); }',
      '.sp-box h3 { margin: 0 0 8px !important; font-size: 14px !important; }',
      '.sp-box p { margin: 0 0 10px; font-size: 12.5px; color: #b9a9a7; line-height: 1.5; }',
      '.sp-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }',
      '.sp-input, .sp-ta { padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05); color: #fff; font: inherit; font-size: 13.5px; }',
      '.sp-input:focus, .sp-ta:focus { outline: none; border-color: #ffd34d; }',
      '.sp-input--num { width: 90px; }',
      'select.sp-input option { background: #180b0b; color: #fff; }',
      '.sp-ta { width: 100%; min-height: 70px; resize: vertical; }',
      '.sp-count { display: inline-grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; font-weight: 800; font-size: 20px; color: #3b2600; background: linear-gradient(135deg,#fff6c4,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900); }',
      '.sp-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; padding: 4px 10px; border-radius: 999px; }',
      '.sp-status--ok { background: rgba(60,200,120,.14); color: #7ee0a8; }',
      '.sp-status--warn { background: rgba(255,190,0,.14); color: #ffd36b; }',
      '.sp-status--bad { background: rgba(255,45,30,.14); color: #ff8e84; }',
      '.sp-list { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }',
      '.sp-item { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: start; padding: 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.03); }',
      '.sp-item--released { opacity: .75; }',
      '.sp-pos { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 15px; color: #3b2600; background: linear-gradient(135deg,#fff6c4,#ffd84a 25%,#ffbf00 50%,#ffe680 70%,#f2a900); }',
      '.sp-item--released .sp-pos { background: rgba(255,255,255,.08); color: #b9a9a7; }',
      '.sp-meta strong { display: block; font-size: 15px; color: #fff; margin-bottom: 2px; }',
      '.sp-meta span, .sp-meta small { display: block; font-size: 12.5px; color: #b9a9a7; line-height: 1.5; overflow-wrap: anywhere; }',
      '.sp-meta .sp-note { margin-top: 6px; color: #e9dcd9; white-space: pre-wrap; }',
      '.sp-meta .sp-flag { color: #ffd36b; }',
      '.sp-actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-width: 260px; }',
      '.sp-edit { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; padding-top: 6px; }',
      '.sp-edit label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: #b9a9a7; }',
      '.sp-edit .sp-full { grid-column: 1 / -1; }',
      '.sp-empty { padding: 18px; border-radius: 14px; border: 1px dashed rgba(255,255,255,.16); color: #b9a9a7; font-size: 13px; text-align: center; }',
      '.sp-msg { font-size: 12.5px; color: #ffd36b; }',
      '@media (max-width: 720px) { .sp-item { grid-template-columns: auto 1fr; } .sp-actions { grid-column: 1 / -1; justify-content: flex-start; max-width: none; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  var panel = null;
  var data = null;
  var editing = null;

  function build() {
    var tabsHost = document.querySelector('.dash__tabs');
    var inq = document.getElementById('tab_inquiries');
    if (!tabsHost || !inq || document.getElementById('tab_spots')) return;
    injectStyles();

    panel = document.createElement('div');
    panel.id = 'tab_spots';
    panel.hidden = true;
    inq.parentNode.insertBefore(panel, inq.nextSibling);

    var btn = document.createElement('button');
    btn.className = 'dtab';
    btn.type = 'button';
    btn.setAttribute('data-tab', 'spots');
    btn.textContent = 'Client Spots';
    var inqBtn = document.querySelector('.dtab[data-tab="inquiries"]');
    if (inqBtn && inqBtn.nextSibling) tabsHost.insertBefore(btn, inqBtn.nextSibling); else tabsHost.appendChild(btn);

    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('[id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false;
      load();
    });
    tabsHost.addEventListener('click', function (e) {
      var b = e.target.closest('.dtab');
      if (b && b !== btn) panel.hidden = true;
    });

    panel.addEventListener('click', onClick);
    panel.addEventListener('submit', onSubmit);
  }

  async function load() {
    if (!panel) return;
    if (!data) panel.innerHTML = '<section class="card"><p class="muted">Loading client spots…</p></section>';
    try {
      data = await api('/api/spot-claims');
      render();
    } catch (e) {
      panel.innerHTML = '<section class="card"><p class="muted">Could not load client spots: ' + esc(e.message) + '</p></section>';
    }
  }

  function flash(id, text) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    clearTimeout(el._t);
    el._t = setTimeout(function () { if (el.textContent === text) el.textContent = ''; }, 4500);
  }

  function itemHtml(c) {
    var released = c.status === 'released';
    var changed = !released && c.notifiedNumber && c.position && c.notifiedNumber !== c.position;
    var mail = c.mail || {};
    var mailLine = mail.confirmation === 'sent' ? 'Confirmation email sent'
      : mail.confirmation === 'failed' ? 'Confirmation email failed' + (mail.error ? ': ' + mail.error : '')
      : (c.addedByAdmin ? 'Added by you, no email sent yet' : 'No confirmation email sent');
    var h = '<div class="sp-item' + (released ? ' sp-item--released' : '') + '" data-id="' + esc(c.id) + '">';
    h += '<span class="sp-pos">' + (released ? 'Out' : esc(ord(c.position))) + '</span>';
    h += '<div class="sp-meta"><strong>' + esc(c.name) + '</strong>';
    h += '<span>' + esc(c.email) + (c.whatsapp ? ' · WhatsApp ' + esc(c.whatsapp) : '') + '</span>';
    h += '<small>Claimed ' + esc(when(c.claimedAt)) + (c.firstNumber ? ' as ' + esc(ord(c.firstNumber)) : '') + (released ? ' · Released ' + esc(when(c.releasedAt)) : '') + '</small>';
    if (!released) h += '<small>' + esc(mailLine) + '</small>';
    if (changed) h += '<small class="sp-flag">Number changed: they were told ' + esc(ord(c.notifiedNumber)) + ', now ' + esc(ord(c.position)) + ' (not told yet)</small>';
    if (c.message) h += '<span class="sp-note">“' + esc(c.message) + '”</span>';
    if (c.adminNote) h += '<span class="sp-note">Your note: ' + esc(c.adminNote) + '</span>';
    h += '</div><div class="sp-actions">';
    if (!released) {
      h += '<button class="btn btn--ghost btn--sm" type="button" data-act="edit">Edit</button>';
      h += '<button class="btn btn--ghost btn--sm" type="button" data-act="up" title="Move up">↑</button>';
      h += '<button class="btn btn--ghost btn--sm" type="button" data-act="down" title="Move down">↓</button>';
      h += '<button class="btn btn--ghost btn--sm" type="button" data-act="resend">' + (mail.confirmation === 'sent' ? 'Resend email' : 'Send email') + '</button>';
      h += '<button class="btn btn--danger btn--sm" type="button" data-act="release">Release spot</button>';
    } else {
      h += '<button class="btn btn--ghost btn--sm" type="button" data-act="restore">Give spot back</button>';
      h += '<button class="btn btn--danger btn--sm" type="button" data-act="delete">Delete forever</button>';
    }
    h += '</div>';
    if (editing === c.id) {
      h += '<form class="sp-edit" data-form="edit">' +
        '<label>Name<input class="sp-input" name="name" value="' + esc(c.name) + '" required /></label>' +
        '<label>Email<input class="sp-input" name="email" type="email" value="' + esc(c.email) + '" required /></label>' +
        '<label>WhatsApp<input class="sp-input" name="whatsapp" value="' + esc(c.whatsapp || '') + '" /></label>' +
        '<label class="sp-full">Their message<textarea class="sp-ta" name="message">' + esc(c.message || '') + '</textarea></label>' +
        '<label class="sp-full">Private note (only you see this)<textarea class="sp-ta" name="adminNote">' + esc(c.adminNote || '') + '</textarea></label>' +
        '<div class="sp-row sp-full"><button class="btn btn--primary btn--sm" type="submit">Save changes</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-act="cancel">Cancel</button></div>' +
        '</form>';
    }
    h += '</div>';
    return h;
  }

  function render() {
    if (!panel || !data) return;
    var claims = data.claims || [];
    var actives = claims.filter(function (c) { return c.status !== 'released'; })
      .sort(function (a, b) { return a.position - b.position; });
    var released = claims.filter(function (c) { return c.status === 'released'; });
    var changedCount = actives.filter(function (c) { return c.notifiedNumber && c.notifiedNumber !== c.position; }).length;
    var mail = data.mail || {};

    var h = '<section class="card">';
    h += '<div class="card__head"><div><h2>Client Spots <span class="tag">Coaching offer</span></h2>' +
      '<p class="muted">People who clicked “Claim your spot” in the coaches section. Release a spot if it is not the right fit after your call; everyone below moves up one number and the counter on the website goes back up.</p></div>' +
      '<div class="card__head-actions"><span class="sp-count">' + esc(data.left) + '</span><div><strong style="display:block">' + esc(data.claimed) + ' of ' + esc(data.total) + ' claimed</strong><span class="muted-sm">' + esc(data.left) + ' left on the website</span></div></div></div>';

    h += '<div class="sp-grid">';
    // spots settings
    h += '<form class="sp-box" data-form="settings"><h3>Spots on the website</h3>' +
      '<p>How many spots to offer, and whether people can claim right now.</p>' +
      '<div class="sp-row"><label class="sp-row" style="gap:8px;font-size:13px;color:#b9a9a7">Number of spots <input class="sp-input sp-input--num" type="number" min="1" max="100" name="total" value="' + esc(data.total) + '" /></label></div>' +
      '<div class="sp-row" style="margin-top:10px"><label class="sp-row" style="gap:8px;font-size:13px;color:#b9a9a7"><input type="checkbox" name="open" ' + (data.open ? 'checked' : '') + ' style="width:16px;height:16px;accent-color:#ff2d1e" /> Claiming is open</label></div>' +
      '<div class="sp-row" style="margin-top:10px"><label style="display:flex;flex-direction:column;gap:5px;font-size:13px;color:#b9a9a7;width:100%">Email design' +
      '<select class="sp-input" name="emailDesign">' +
      [['folder', 'Sample 1: Gold folder'], ['envelope', 'Sample 2: Glowing envelope'], ['hand', 'Sample 3: Hand holding the glowing envelope'], ['glow', 'Sample 4: Glowing envelope, full glow']].map(function (o) {
        return '<option value="' + o[0] + '"' + ((data.emailDesign || 'folder') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') +
      '</select></label></div>' +
      '<div class="sp-row" style="margin-top:12px"><button class="btn btn--primary btn--sm" type="submit">Save</button><span class="sp-msg" id="spSetMsg"></span></div></form>';
    // gmail
    h += '<form class="sp-box" data-form="mail"><h3>Emails from your Gmail</h3>';
    if (mail.ready) {
      h += '<p><span class="sp-status sp-status--ok">● Ready</span> Sending from ' + esc(mail.user) + '. Each new client gets a confirmation email, and you get a copy of every claim.</p>';
    } else if (mail.savedPasswordUnreadable) {
      h += '<p><span class="sp-status sp-status--bad">● Enter your App Password again</span> Your admin password was changed, so the saved App Password can no longer be read.</p>';
    } else {
      h += '<p><span class="sp-status sp-status--warn">● Not set up yet</span> Claims still work, but no emails go out until you add your Gmail details here.</p>';
    }
    if (mail.source === 'env') {
      h += '<p>Using the Gmail details from your hosting settings.</p>';
    } else {
      h += '<label style="display:flex;flex-direction:column;gap:5px;font-size:12px;color:#b9a9a7;margin-bottom:8px">Gmail address' +
        '<input class="sp-input" name="user" type="email" autocomplete="off" placeholder="you@gmail.com" value="' + esc(mail.savedUser || '') + '" /></label>' +
        '<label style="display:flex;flex-direction:column;gap:5px;font-size:12px;color:#b9a9a7;margin-bottom:6px">App Password' +
        '<input class="sp-input" name="appPassword" type="password" autocomplete="new-password" placeholder="' + (mail.hasSavedPassword && !mail.savedPasswordUnreadable ? 'Saved. Type a new one to replace it' : '16 letters from Google') + '" /></label>' +
        '<details style="margin:0 0 10px"><summary style="cursor:pointer;font-size:12px;color:#ffd36b">How do I get an App Password?</summary>' +
        '<ol style="margin:8px 0 0;padding-left:18px;font-size:12px;color:#b9a9a7;line-height:1.6">' +
        '<li>Open <strong>myaccount.google.com</strong> and sign in to the Gmail you want to send from.</li>' +
        '<li>Go to <strong>Security</strong> and turn on <strong>2 Step Verification</strong> if it is off.</li>' +
        '<li>Search for <strong>App passwords</strong> at the top of your Google Account page.</li>' +
        '<li>Type a name like <strong>First Digitals website</strong> and click <strong>Create</strong>.</li>' +
        '<li>Copy the 16 letters Google shows you and paste them above. Your normal Gmail password will not work.</li>' +
        '</ol></details>' +
        '<div class="sp-row"><button class="btn btn--primary btn--sm" type="submit">Save Gmail details</button>' +
        (mail.hasSavedPassword ? '<button class="btn btn--ghost btn--sm" type="button" data-act="mailclear">Remove</button>' : '') + '</div>';
    }
    if (mail.ready) h += '<div class="sp-row" style="margin-top:10px"><button class="btn btn--ghost btn--sm" type="button" data-act="test">Send me a test email</button></div>';
    if (mail.ready && mail.sync && mail.sync.on) {
      var sy = mail.sync, ago = sy.lastAt ? Math.max(0, Math.round((Date.now() - Date.parse(sy.lastAt)) / 60000)) : null;
      h += '<div class="sp-sync" style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)"><p style="margin:0 0 6px"><strong>Email replies in the chats</strong></p>' +
        '<p style="margin:0 0 8px">' + (sy.lastAt ? (sy.ok ? '<span class="sp-status sp-status--ok">● On</span> ' : '<span class="sp-status sp-status--warn">● Problem</span> ') : '<span class="sp-status">● Waiting</span> ') +
        'When a client answers one of our emails, or you reply to a client from this Gmail, it shows up in their chat with a small "by email" mark. ' +
        (sy.lastAt ? 'Last checked ' + (ago < 1 ? 'just now' : ago === 1 ? '1 minute ago' : ago < 120 ? ago + ' minutes ago' : Math.round(ago / 60) + ' hours ago') + '.' : 'First check runs in a moment.') +
        (sy.error ? ' <span style="color:#ffb4a8">' + esc(sy.error) + '</span>' : '') + '</p>' +
        '<div class="sp-row"><button class="btn btn--ghost btn--sm" type="button" data-act="mailsync">Check Gmail now</button><span class="sp-msg" id="spSyncMsg"></span></div></div>';
    }
    h += '<p class="sp-msg" id="spMailMsg" style="margin:8px 0 0"></p>';
    h += '<p style="margin:8px 0 0;font-size:11.5px">Your App Password is stored encrypted and never shown on the website.</p>';
    h += '</form>';
    // notify
    h += '<div class="sp-box"><h3>End of campaign update</h3>' +
      '<p>When someone is released, the others move up but are not told straight away. When the campaign ends, send everyone whose number changed an email with their new number.</p>' +
      '<div class="sp-row"><button class="btn btn--ghost btn--sm" type="button" data-act="notify" ' + (changedCount && mail.ready ? '' : 'disabled') + '>Email ' + changedCount + ' client' + (changedCount === 1 ? '' : 's') + ' their new number</button><span class="sp-msg" id="spNotifyMsg"></span></div></div>';
    h += '</div>';

    // active list
    h += '<h3>Holding a spot (' + actives.length + ')</h3>';
    h += actives.length ? '<div class="sp-list">' + actives.map(itemHtml).join('') + '</div>'
      : '<div class="sp-empty">No one has claimed a spot yet.</div>';

    // manual add
    h += '<details style="margin-top:16px"><summary style="cursor:pointer;color:#b9a9a7;font-size:13px">Add a client yourself</summary>' +
      '<form class="sp-edit" data-form="add" style="margin-top:10px">' +
      '<label>Name<input class="sp-input" name="name" required /></label>' +
      '<label>Email<input class="sp-input" name="email" type="email" required /></label>' +
      '<label>WhatsApp<input class="sp-input" name="whatsapp" /></label>' +
      '<label class="sp-full">Note<textarea class="sp-ta" name="message"></textarea></label>' +
      '<div class="sp-row sp-full"><button class="btn btn--primary btn--sm" type="submit">Add client</button><span class="sp-msg" id="spAddMsg"></span></div>' +
      '</form></details>';

    // released
    if (released.length) {
      h += '<h3>Released (' + released.length + ')</h3><div class="sp-list">' + released.map(itemHtml).join('') + '</div>';
    }
    h += '<p class="sp-msg" id="spListMsg" style="margin-top:12px"></p>';
    h += '</section>';
    panel.innerHTML = h;
  }

  async function onClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b || !panel.contains(b)) return;
    var act = b.getAttribute('data-act');
    var item = b.closest('.sp-item');
    var id = item ? item.getAttribute('data-id') : null;
    var c = id ? (data.claims || []).find(function (x) { return x.id === id; }) : null;
    try {
      if (act === 'edit') { editing = id; render(); return; }
      if (act === 'cancel') { editing = null; render(); return; }
      if (act === 'up' || act === 'down') {
        data = await api('/api/spot-claims/' + id, { method: 'PUT', body: { move: act } });
        render();
        return;
      }
      if (act === 'release') {
        if (!confirm('Release ' + (c ? c.name : 'this client') + ' from their spot? Everyone below moves up one number. They are not emailed about this.')) return;
        b.disabled = true;
        data = await api('/api/spot-claims/' + id, { method: 'PUT', body: { status: 'released' } });
        render();
        flash('spListMsg', 'Spot released. The website counter has gone up by one.');
        return;
      }
      if (act === 'restore') {
        data = await api('/api/spot-claims/' + id, { method: 'PUT', body: { status: 'active' } });
        render();
        flash('spListMsg', 'Spot given back. They are at the end of the list.');
        return;
      }
      if (act === 'delete') {
        if (!confirm('Delete ' + (c ? c.name : 'this client') + ' forever? This cannot be undone.')) return;
        data = await api('/api/spot-claims/' + id, { method: 'DELETE' });
        render();
        return;
      }
      if (act === 'resend') {
        b.disabled = true;
        b.textContent = 'Sending…';
        data = await api('/api/spot-claims/' + id + '/resend', { method: 'POST' });
        render();
        flash('spListMsg', 'Confirmation email sent to ' + (c ? c.email : 'the client') + '.');
        return;
      }
      if (act === 'mailclear') {
        if (!confirm('Remove your saved Gmail details? Emails will stop until you add them again.')) return;
        data = await api('/api/mail-config', { method: 'DELETE' });
        render();
        flash('spMailMsg', 'Gmail details removed.');
        return;
      }
      if (act === 'test') {
        b.disabled = true;
        b.textContent = 'Sending…';
        var r = await api('/api/mail/test', { method: 'POST' });
        b.disabled = false;
        b.textContent = 'Send me a test email';
        flash('spMailMsg', 'Sent to ' + r.to + '. Check your inbox (and Spam, the first time).');
        return;
      }
      if (act === 'mailsync') {
        b.disabled = true; b.textContent = 'Checking…';
        try {
          var sr = await api('/api/portal-admin/mail-sync', { method: 'POST' });
          flash('spSyncMsg', sr.error ? sr.status.error || sr.error : sr.imported ? sr.imported + ' new email' + (sr.imported === 1 ? '' : 's') + ' added to the chats.' : 'All caught up.');
        } finally { b.disabled = false; b.textContent = 'Check Gmail now'; }
        return;
      }
      if (act === 'notify') {
        if (!confirm('Email every client whose number changed with their new number?')) return;
        b.disabled = true;
        var out = await api('/api/spot-claims/notify-positions', { method: 'POST' });
        data = out;
        render();
        flash('spNotifyMsg', 'Sent ' + out.sentCount + ' email' + (out.sentCount === 1 ? '' : 's') + (out.failed && out.failed.length ? ', ' + out.failed.length + ' failed' : '') + '.');
        return;
      }
    } catch (err) {
      b.disabled = false;
      render();
      flash(act === 'test' ? 'spMailMsg' : act === 'notify' ? 'spNotifyMsg' : 'spListMsg', err.message);
    }
  }

  async function onSubmit(e) {
    var f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    var kind = f.getAttribute('data-form');
    var fd = new FormData(f);
    try {
      if (kind === 'settings') {
        var total = Math.max(1, Math.min(100, parseInt(fd.get('total'), 10) || 5));
        await api('/api/settings', { method: 'PUT', body: { spotsTotal: total, spotsOpen: !!fd.get('open'), emailDesign: ['folder', 'envelope', 'hand', 'glow'].indexOf(fd.get('emailDesign')) >= 0 ? fd.get('emailDesign') : 'folder' } });
        data = await api('/api/spot-claims');
        render();
        flash('spSetMsg', 'Saved. The website shows ' + data.left + ' left.');
      } else if (kind === 'mail') {
        var sb = f.querySelector('button[type="submit"]');
        if (sb) { sb.disabled = true; sb.textContent = 'Saving…'; }
        data = await api('/api/mail-config', { method: 'PUT', body: { user: fd.get('user'), appPassword: fd.get('appPassword') } });
        render();
        flash('spMailMsg', 'Saved. Click “Send me a test email” to check it works.');
      } else if (kind === 'edit') {
        var item = f.closest('.sp-item');
        data = await api('/api/spot-claims/' + item.getAttribute('data-id'), {
          method: 'PUT',
          body: {
            name: fd.get('name'), email: fd.get('email'), whatsapp: fd.get('whatsapp'),
            message: fd.get('message'), adminNote: fd.get('adminNote')
          }
        });
        editing = null;
        render();
        flash('spListMsg', 'Changes saved.');
      } else if (kind === 'add') {
        data = await api('/api/spot-claims', {
          method: 'POST',
          body: { name: fd.get('name'), email: fd.get('email'), whatsapp: fd.get('whatsapp'), message: fd.get('message') }
        });
        render();
        flash('spListMsg', 'Client added.');
      }
    } catch (err) {
      var id = kind === 'settings' ? 'spSetMsg' : kind === 'add' ? 'spAddMsg' : kind === 'mail' ? 'spMailMsg' : 'spListMsg';
      if (kind === 'mail') { var sb2 = f.querySelector('button[type="submit"]'); if (sb2) { sb2.disabled = false; sb2.textContent = 'Save Gmail details'; } }
      flash(id, err.message);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
