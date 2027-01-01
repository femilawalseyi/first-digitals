/* Design skills (Task 64): drop skill folders, .zip or .skill files; they are kept for the AI that designs the site. */
(function () {
  'use strict';
  var main = document.getElementById('main');
  var D = null; var Q = []; var busyUp = false;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var P = {
    back: '<path d="M15 18l-6-6 6-6"/>', up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>', zip: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M10 7h1M10 10h1M10 13h1M10 16h2v2h-2z"/>',
    spark: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', dl: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
    file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/>', img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>', md: '<path d="M4 6h16v12H4z"/><path d="M7 15V9l2.5 3L12 9v6M16 9v6M14 13l2 2 2-2"/>'
  };
  function ic(n) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; }
  function mb(b) { if (b >= 1073741824) return (b / 1073741824).toFixed(b % 1073741824 ? 1 : 0) + ' GB'; return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'; }
  function ago(t) { var s = (Date.now() - Date.parse(t)) / 1000; if (!(s >= 0)) return ''; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 86400 * 30) return Math.floor(s / 86400) + ' days ago'; return new Date(t).toLocaleDateString(); }
  function say(t) { var l = $('#live'); if (l) l.textContent = t; }
  function toast(t, k) { var o = $('.toast'); if (o) o.remove(); var el = document.createElement('div'); el.className = 'toast ' + (k || ''); el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el); setTimeout(function () { el.remove(); }, 3800); }
  async function api(url, o) {
    o = o || {}; var r = await fetch('/api/skills' + url, { method: o.method || 'GET', headers: o.body ? { 'Content-Type': 'application/json' } : {}, body: o.body ? JSON.stringify(o.body) : undefined, credentials: 'same-origin' });
    var j = {}; try { j = await r.json(); } catch (_) {}
    if (r.status === 401) { location.reload(); throw new Error('Please sign in again.'); }
    if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j;
  }
  function dialog(title, text, buttons) {
    return new Promise(function (done) {
      var s = document.createElement('div'); s.className = 'dscrim'; var d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
      d.innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="row">' + buttons.map(function (b, i) { return '<button class="b' + (b.cls ? ' ' + b.cls : '') + '" data-i="' + i + '">' + esc(b.label) + '</button>'; }).join('') + '</div>';
      document.body.appendChild(s); document.body.appendChild(d);
      var close = function (v) { s.remove(); d.remove(); document.removeEventListener('keydown', key); done(v); };
      var key = function (e) { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', key); s.onclick = function () { close(null); };
      $$('button', d).forEach(function (b) { b.onclick = function () { close(buttons[+b.dataset.i].value); }; });
      var f = $('.b--p', d) || $('button', d); if (f) f.focus();
    });
  }

  // ---------------- page ----------------
  function where() {
    var C = D.cloud || {};
    if (!C.on) return 'Saved in your database';
    if (C.check && C.check.ok === false) return '<span class="bad">Cloudinary is not taking files right now (' + esc(C.check.error || 'no reason given') + '), so new skills are saved in your database for now.</span> <button class="lnk" type="button" id="reCheck">Check again</button>';
    if (moving || C.to_move > 0) return 'Moving older skills to Cloudinary… ' + (C.to_move || 0) + ' piece' + (C.to_move === 1 ? '' : 's') + ' left' + (C.moveErr ? ' <span class="bad">(' + esc(C.moveErr) + ')</span>' : '');
    return 'Kept in Cloudinary (private) · small files in your database';
  }
  var moving = false;
  function redrawWhere() { var w = $('#where'); if (!w) return; w.innerHTML = where(); var rc = $('#reCheck'); if (rc) rc.onclick = async function () { rc.disabled = true; rc.textContent = 'Checking…'; try { D.cloud.check = await api('/cloud-check', { method: 'POST' }); } catch (e) { toast(e.message, 'bad'); } redrawWhere(); afterLoad(); }; }
  async function afterLoad() {
    var C = D && D.cloud; if (!C || !C.on) return; redrawWhere();
    if (!C.check || (C.check.ok === false && Date.now() - Date.parse(C.check.at || 0) > 600000)) { try { C.check = await api('/cloud-check', { method: 'POST' }); } catch (_) {} redrawWhere(); }
    if (C.check && C.check.ok && C.to_move > 0 && !moving) {
      moving = true; redrawWhere();
      try { for (var i = 0; i < 500; i++) { var r = await api('/move', { method: 'POST' }); C.to_move = r.left; D.db_used = r.db_used; redrawWhere(); if (!r.left || !r.moved) break; } C.moveErr = ''; }
      catch (e) { C.moveErr = e.message; }
      moving = false; redrawWhere();
    }
  }
  async function load() { try { D = await api(''); draw(); } catch (e) { main.innerHTML = '<div class="empty"><h3>Could not open your skills</h3><p>' + esc(e.message) + '</p><button class="b" onclick="location.reload()">Try again</button></div>'; } }
  function draw() {
    var L = D.limits; var pct = Math.min(100, 100 * D.used / L.total);
    var on = D.skills.filter(function (s) { return s.on; }).length;
    main.innerHTML =
      '<a class="backb" href="/admin">' + ic('back') + 'Admin</a>' +
      '<div class="hero"><div><h1>Design skills</h1><p>Drop skill folders here. Each one teaches the AI a design style or a way of working, and it uses the skills that are on when it redesigns your website and apps.</p></div>' +
      '<div class="use"><div>' + D.skills.length + ' skill' + (D.skills.length === 1 ? '' : 's') + (D.skills.length ? ' · ' + on + ' on' : '') + ' · ' + mb(D.used) + ' of ' + mb(L.total) + '</div><div class="use__bar"><i style="width:' + pct + '%"></i></div><div class="use__where" id="where">' + where() + '</div></div></div>' +
      '<div class="drop" id="drop"><div class="drop__in"><div class="drop__ic">' + ic('up') + '</div><h2>Drop skill folders here</h2>' +
      '<p>Drop one folder, several folders, or a folder full of skills. A <b>.zip</b> or <b>.skill</b> file works too. A skill is a folder with a SKILL.md and anything it needs: guides, examples, fonts, images.</p>' +
      '<div class="row"><button class="b b--p" id="pickF" type="button">' + ic('folder') + 'Choose a folder</button><button class="b" id="pickZ" type="button">' + ic('zip') + 'Choose .zip files</button></div>' +
      '<small>Big skills are fine (up to ' + mb(D.limits.skill) + '): they go up in ' + mb(D.limits.round) + ' parts, one after another, and carry on where they stopped if the internet drops. Left out: .git, node_modules and system files.</small></div></div>' +
      '<input type="file" id="inF" webkitdirectory directory multiple hidden /><input type="file" id="inZ" accept=".zip,.skill,application/zip" multiple hidden />' +
      '<div class="q" id="q" aria-live="polite"></div>' +
      '<div class="sec"><h2>Your skills</h2></div>' +
      (D.skills.length ? '<div class="grid">' + D.skills.map(card).join('') + '</div>' : '<div class="empty"><h3>No skills yet</h3><p>Drop your first skill folder above.</p></div>') +
      aiCard();
    wire(); drawQ(); redrawWhere();
  }
  function card(s) {
    return '<article class="card' + (s.on ? '' : ' off') + '" data-id="' + s.id + '"><div class="card__h"><span class="card__ic">' + ic('spark') + '</span><div style="min-width:0"><h3>' + esc(s.name) + '</h3><div class="meta">' + s.file_count + ' file' + (s.file_count === 1 ? '' : 's') + ' · ' + mb(s.size) + ' · ' + (s.created_at === s.updated_at ? 'added ' : 'updated ') + ago(s.updated_at) + '</div></div></div>' +
      (s.description ? '<p class="desc">' + esc(s.description) + '</p>' : '<p class="desc" style="font-style:italic">No description in its SKILL.md.</p>') +
      '<div class="foot"><label class="sw" title="The AI only uses skills that are on"><input type="checkbox" data-on ' + (s.on ? 'checked' : '') + ' aria-label="Use ' + esc(s.name) + ' for design" /><i></i>' + (s.on ? 'In use' : 'Off') + '</label>' +
      '<div class="row"><button class="b b--sm" data-act="view">' + ic('eye') + 'Open</button>' + dlHtml(s, 'b--sm b--g') + '<button class="b b--sm b--g b--bad" data-act="del" aria-label="Delete ' + esc(s.name) + '" title="Delete">' + ic('trash') + '</button></div></div></article>';
  }
  function aiCard() {
    var k = D.key; var base = location.origin;
    return '<section class="ai"><h2>' + ic('key') + ' Let the AI read your skills</h2><p>Make a reading key and paste it to the AI in your chat. With it, the AI can download the skills that are on, and nothing else: it cannot change or delete anything.</p>' +
      '<div id="keyBox">' + (k.on ? '<div class="row"><span class="small">A key is on (ends in <b>…' + esc(k.hint) + '</b>, made ' + ago(k.made_at) + ').</span><button class="b b--sm" id="kNew">' + ic('key') + 'Make a new key</button><button class="b b--sm b--bad" id="kOff">Turn key off</button></div><div class="hint">A new key replaces the old one. Keys are shown once only.</div>'
        : '<button class="b b--p" id="kNew">' + ic('key') + 'Make a reading key</button>') + '</div>' +
      '<div class="hint">Where the AI downloads from: <code>' + esc(base) + '/api/skills/ai/zip</code> (send the key as <code>Authorization: Bearer fds_…</code>).</div></section>';
  }
  function wire() {
    var drop = $('#drop'); var depth = 0;
    ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); if (t === 'dragenter') depth++; drop.classList.add('on'); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; }); });
    drop.addEventListener('dragleave', function () { if (--depth <= 0) { depth = 0; drop.classList.remove('on'); } });
    drop.addEventListener('drop', function (e) { e.preventDefault(); depth = 0; drop.classList.remove('on'); fromDrop(e.dataTransfer); });
    $('#pickF').onclick = function () { $('#inF').click(); }; $('#pickZ').onclick = function () { $('#inZ').click(); };
    $('#inF').onchange = function () { fromPicker(this.files); this.value = ''; };
    $('#inZ').onchange = function () { fromZips(Array.prototype.slice.call(this.files)); this.value = ''; };
    $$('.card').forEach(function (c) {
      var s = D.skills.find(function (x) { return x.id === c.dataset.id; });
      $('[data-on]', c).onchange = async function () { var v = this.checked; try { await api('/' + s.id, { method: 'PUT', body: { on: v } }); s.on = v; toast(v ? '"' + s.name + '" is in use' : '"' + s.name + '" is off', 'ok'); draw(); } catch (e) { this.checked = !v; toast(e.message, 'bad'); } };
      $('[data-act="view"]', c).onclick = function () { openSkill(s); };
      var dl = $('[data-act="dl"]', c); if (dl) dl.onclick = async function () { dl.disabled = true; try { await zipInBrowser(s); } catch (e) { toast(e.message, 'bad'); } dl.disabled = false; };
      $('[data-act="del"]', c).onclick = async function () { var ok = await dialog('Delete "' + s.name + '"?', 'Its ' + s.file_count + ' file' + (s.file_count === 1 ? '' : 's') + ' will be removed. You can drop the folder again later.', [{ label: 'Cancel', value: false }, { label: 'Delete skill', value: true, cls: 'b--p' }]); if (!ok) return; try { await api('/' + s.id, { method: 'DELETE' }); toast('Skill deleted', 'ok'); load(); } catch (e) { toast(e.message, 'bad'); } };
    });
    var kn = $('#kNew'); if (kn) kn.onclick = async function () {
      if (D.key.on && !(await dialog('Make a new key?', 'The old key will stop working right away.', [{ label: 'Cancel', value: false }, { label: 'Make new key', value: true, cls: 'b--p' }]))) return;
      try { var r = await api('/key', { method: 'POST' }); D.key = { on: true, hint: r.hint, made_at: new Date().toISOString() };
        $('#keyBox').innerHTML = '<div class="key"><code id="kVal">' + esc(r.key) + '</code><button class="b b--sm" id="kCopy">' + ic('copy') + 'Copy</button></div><div class="hint">Copy it now: it is shown once only. Paste it to the AI in your chat and say the skills are ready.</div>';
        $('#kCopy').onclick = function () { copy(r.key); }; } catch (e) { toast(e.message, 'bad'); }
    };
    var ko = $('#kOff'); if (ko) ko.onclick = async function () { if (!(await dialog('Turn the key off?', 'The AI will not be able to read your skills until you make a new key.', [{ label: 'Cancel', value: false }, { label: 'Turn off', value: true, cls: 'b--p' }]))) return; try { await api('/key', { method: 'DELETE' }); D.key = { on: false }; draw(); toast('Key turned off', 'ok'); } catch (e) { toast(e.message, 'bad'); } };
  }
  function copy(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Copied', 'ok'); }, function () { var r = document.createRange(); var el = $('#kVal'); if (el) { r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } toast('Press Ctrl+C (or Copy) to copy the selected key'); }); }

  // ---------------- reading what was dropped ----------------
  // a "group" = { name, source, files: [{ path, size, get: () => Promise<ArrayBuffer> }] }
  function fileItem(path, f) { var rd = function (b) { return b.arrayBuffer ? b.arrayBuffer() : new Response(b).arrayBuffer(); }; return { path: path, size: f.size, get: function () { return rd(f); }, slice: function (a, b) { return rd(f.slice(a, b)); } }; }
  function readAll(reader) { return new Promise(function (ok, no) { var out = []; (function more() { reader.readEntries(function (b) { if (!b.length) return ok(out); out = out.concat(Array.prototype.slice.call(b)); more(); }, no); })(); }); }
  async function walk(entry, prefix, out) {
    if (entry.isFile) { var f = await new Promise(function (ok, no) { entry.file(ok, no); }); out.push(fileItem(prefix + entry.name, f)); return; }
    if (entry.isDirectory) { if (/^(\.git|node_modules|__MACOSX)$/i.test(entry.name)) return; var kids = await readAll(entry.createReader()); for (var i = 0; i < kids.length; i++) await walk(kids[i], prefix + entry.name + '/', out); }
  }
  async function fromDrop(dt) {
    if (!dt) return; var items = dt.items ? Array.prototype.slice.call(dt.items) : [];
    var entries = items.map(function (it) { return it.webkitGetAsEntry ? it.webkitGetAsEntry() : null; }).filter(Boolean);
    var zips = []; var groups = []; var loose = [];
    if (!entries.length) { Array.prototype.slice.call(dt.files || []).forEach(function (f) { if (/\.(zip|skill)$/i.test(f.name)) zips.push(f); else loose.push(fileItem(f.name, f)); }); }
    say('Reading what you dropped…');
    for (var i = 0; i < entries.length; i++) {
      var en = entries[i];
      if (en.isDirectory) { var files = []; try { await walk(en, '', files); } catch (e) { toast('Could not read the folder "' + en.name + '"', 'bad'); continue; } groups = groups.concat(splitGroup({ name: en.name, source: 'folder', files: files.map(function (x) { x.path = x.path.slice(en.name.length + 1); return x; }) })); }
      else { var f = await new Promise(function (ok, no) { en.file(ok, no); }).catch(function () { return null; }); if (!f) continue; if (/\.(zip|skill)$/i.test(f.name)) zips.push(f); else loose.push(fileItem(f.name, f)); }
    }
    if (loose.length) { var nm = (loose.find(function (x) { return /\.md$/i.test(x.path); }) || loose[0]).path.replace(/\.[^.]+$/, ''); groups.push({ name: nm, source: 'folder', files: loose }); }
    if (zips.length) groups = groups.concat(await unzipAll(zips));
    queue(groups);
  }
  function fromPicker(list) {
    var by = {}; Array.prototype.slice.call(list || []).forEach(function (f) { var rp = f.webkitRelativePath || f.name; var i = rp.indexOf('/'); var root = i > 0 ? rp.slice(0, i) : 'Skill'; (by[root] = by[root] || []).push(fileItem(i > 0 ? rp.slice(i + 1) : rp, f)); });
    var groups = []; Object.keys(by).forEach(function (k) { groups = groups.concat(splitGroup({ name: k, source: 'folder', files: by[k] })); }); queue(groups);
  }
  async function fromZips(files) { queue(await unzipAll(files)); }
  async function unzipAll(files) {
    var out = [];
    for (var i = 0; i < files.length; i++) {
      try { var ents = await unzip(files[i]); var g = { name: files[i].name.replace(/\.(zip|skill)$/i, ''), source: 'zip', files: ents, zipSize: files[i].size };
        // one folder wrapping everything: use it as the skill name
        var tops = {}; g.files.forEach(function (f) { tops[f.path.split('/')[0]] = 1; }); var tk = Object.keys(tops);
        if (tk.length === 1 && g.files.every(function (f) { return f.path.indexOf('/') > 0; })) { g.name = tk[0]; g.files.forEach(function (f) { f.path = f.path.slice(tk[0].length + 1); }); }
        out = out.concat(splitGroup(g));
      } catch (e) { toast('"' + files[i].name + '": ' + e.message, 'bad'); }
    }
    return out;
  }
  // a folder of skills (no SKILL.md at the top, but sub-folders that each have one) becomes one skill per sub-folder
  function splitGroup(g) {
    g.files = g.files.filter(function (f) { return f.path && !junk(f.path); });
    if (g.files.some(function (f) { return /^SKILL\.md$/i.test(f.path); })) return [g];
    var subs = {}; g.files.forEach(function (f) { var m = /^([^/]+)\/SKILL\.md$/i.exec(f.path); if (m) subs[m[1]] = 1; });
    var names = Object.keys(subs); if (!names.length) return [g];
    var out = names.map(function (n) { return { name: n, source: g.source, files: g.files.filter(function (f) { return f.path.indexOf(n + '/') === 0; }).map(function (f) { return Object.assign({}, f, { path: f.path.slice(n.length + 1) }); }) }; });
    var rest = g.files.filter(function (f) { return !names.some(function (n) { return f.path.indexOf(n + '/') === 0; }); });
    if (rest.length) out.push({ name: g.name + ' (shared files)', source: g.source, files: rest });
    return out;
  }
  function junk(p) { return /(^|\/)(\.git|node_modules|__MACOSX|\.svn|\.idea|\.vscode|\.cache)(\/|$)/i.test(p) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(p) || /(^|\/)\._/.test(p); }

  // small .zip reader (stored + deflate). It reads the .zip piece by piece from the disk, so a 200 MB .zip
  // never has to sit in memory; deflated files are unpacked by the browser's own DecompressionStream.
  // small built-in inflate (raw deflate, RFC 1951) for tiny zip entries: much faster than a DecompressionStream each
  var inflateRaw = (function () {
    var LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    var DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577], DE = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    var CL = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    function tree(lens, n) { var cnt = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(n), i; for (i = 0; i < n; i++) cnt[lens[i]]++; cnt[0] = 0; for (i = 1; i < 16; i++) offs[i] = offs[i - 1] + cnt[i - 1]; for (i = 0; i < n; i++) if (lens[i]) sym[offs[lens[i]]++] = i; return { cnt: cnt, sym: sym }; }
    var FL = null, FD = null;
    return function (src, outLen) {
      var out = new Uint8Array(outLen), op = 0, ip = 0, bb = 0, bc = 0;
      function bits(n) { while (bc < n) { if (ip >= src.length) throw new Error('bad'); bb |= src[ip++] << bc; bc += 8; } var v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v; }
      function dec(t) { var code = 0, first = 0, index = 0; for (var len = 1; len < 16; len++) { code |= bits(1); var c = t.cnt[len]; if (code - c < first) return t.sym[index + (code - first)]; index += c; first += c; first <<= 1; code <<= 1; } throw new Error('bad'); }
      if (!FL) { var l = new Uint8Array(288), k; for (k = 0; k < 144; k++) l[k] = 8; for (; k < 256; k++) l[k] = 9; for (; k < 280; k++) l[k] = 7; for (; k < 288; k++) l[k] = 8; FL = tree(l, 288); var d = new Uint8Array(30).fill(5); FD = tree(d, 30); }
      var last = 0;
      while (!last) {
        last = bits(1); var type = bits(2);
        if (type === 0) { bb = 0; bc = 0; if (ip + 4 > src.length) throw new Error('bad'); var len = src[ip] | (src[ip + 1] << 8); ip += 4; if (ip + len > src.length || op + len > outLen) throw new Error('bad'); out.set(src.subarray(ip, ip + len), op); ip += len; op += len; continue; }
        var lt, dt;
        if (type === 1) { lt = FL; dt = FD; }
        else if (type === 2) {
          var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19), i2;
          for (i2 = 0; i2 < hc; i2++) cl[CL[i2]] = bits(3);
          var ct = tree(cl, 19), lens = new Uint8Array(hl + hd), n = 0;
          while (n < hl + hd) { var sy = dec(ct); if (sy < 16) lens[n++] = sy; else { var prev = 0, rep; if (sy === 16) { if (!n) throw new Error('bad'); prev = lens[n - 1]; rep = 3 + bits(2); } else if (sy === 17) rep = 3 + bits(3); else rep = 11 + bits(7); if (n + rep > hl + hd) throw new Error('bad'); while (rep--) lens[n++] = prev; } }
          lt = tree(lens.subarray(0, hl), hl); dt = tree(lens.subarray(hl), hd);
        } else throw new Error('bad');
        for (;;) {
          var s = dec(lt); if (s < 256) { if (op >= outLen) throw new Error('bad'); out[op++] = s; continue; } if (s === 256) break;
          s -= 257; if (s > 28) throw new Error('bad'); var L = LB[s] + bits(LE[s]); var ds = dec(dt); if (ds > 29) throw new Error('bad'); var D = DB[ds] + bits(DE[ds]);
          if (D > op || op + L > outLen) throw new Error('bad'); for (var q = 0; q < L; q++, op++) out[op] = out[op - D];
        }
      }
      if (op !== outLen) throw new Error('bad'); return out;
    };
  })();
  async function unzip(file) {
    var rd = function (a, b) { return file.slice(a, b).arrayBuffer(); };
    if (file.size <= 64 * 1048576) { var mem = await file.arrayBuffer(); file = new Blob([mem]); rd = function (a, b) { return Promise.resolve(mem.slice(a, b)); }; } // small zip: read it once
    var size = file.size; var from = Math.max(0, size - 66000); var tail = new DataView(await rd(from, size)); var e = -1;
    for (var i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('this is not a .zip file we can open. Unzip it and drop the folder instead.');
    var n = tail.getUint16(e + 10, true); var cdSize = tail.getUint32(e + 12, true); var cdOff = tail.getUint32(e + 16, true);
    var u64 = function (dv, o) { return dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296; };
    if (n === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) { // zip64: more than 65,535 files or over 4 GB
      if (e < 20 || tail.getUint32(e - 20, true) !== 0x07064b50) { if (n === 0xffff && cdOff !== 0xffffffff) n = -1; else throw new Error('this .zip looks broken.'); }
      else { var z64 = new DataView(await rd(u64(tail, e - 20 + 8), u64(tail, e - 20 + 8) + 56)); if (z64.getUint32(0, true) !== 0x06064b50) throw new Error('this .zip looks broken.'); n = u64(z64, 32); cdSize = u64(z64, 40); cdOff = u64(z64, 48); }
    }
    var cdBuf = await rd(cdOff, cdOff + cdSize); var v = new DataView(cdBuf); var u8 = new Uint8Array(cdBuf); var off = 0; var out = []; var td = new TextDecoder();
    for (var k = 0; n < 0 ? off < cdBuf.byteLength : k < n; k++) {
      if (v.getUint32(off, true) !== 0x02014b50) throw new Error('the .zip looks broken.');
      var method = v.getUint16(off + 10, true); var csize = v.getUint32(off + 20, true); var usize = v.getUint32(off + 24, true);
      var nl = v.getUint16(off + 28, true); var xl = v.getUint16(off + 30, true); var cl = v.getUint16(off + 32, true); var lho = v.getUint32(off + 42, true);
      var name = td.decode(u8.subarray(off + 46, off + 46 + nl));
      if (usize === 0xffffffff || csize === 0xffffffff || lho === 0xffffffff) { for (var xo = off + 46 + nl, xe = xo + xl; xo + 4 <= xe;) { var xid = v.getUint16(xo, true), xs = v.getUint16(xo + 2, true); if (xid === 1) { var q = xo + 4; if (usize === 0xffffffff) { usize = u64(v, q); q += 8; } if (csize === 0xffffffff) { csize = u64(v, q); q += 8; } if (lho === 0xffffffff) lho = u64(v, q); break; } xo += 4 + xs; } }
      off += 46 + nl + xl + cl;
      if (/\/$/.test(name)) continue;
      (function (name, method, csize, usize, lho) {
        var ds = null; var cache = null;
        var start = async function () { if (ds == null) { var h = new DataView(await rd(lho, lho + 30)); if (h.getUint32(0, true) !== 0x04034b50) throw new Error('the .zip looks broken.'); ds = lho + 30 + h.getUint16(26, true) + h.getUint16(28, true); } return ds; };
        var whole = async function (asBlob) {
          var d0 = await start();
          if (method === 0) return asBlob ? file.slice(d0, d0 + csize) : rd(d0, d0 + csize);
          if (method !== 8) throw new Error(name + ' uses a kind of zip we cannot open.');
          if (usize <= 262144) { var cz0 = new Uint8Array(await rd(d0, d0 + csize)); try { var pl = inflateRaw(cz0, usize); return asBlob ? new Blob([pl]) : pl.buffer; } catch (_) {} }
          if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot open .zip files. Unzip it and drop the folder instead.');
          var out2 = new Response(file.slice(d0, d0 + csize).stream().pipeThrough(new DecompressionStream('deflate-raw'))); return asBlob ? out2.blob() : out2.arrayBuffer();
        };
        // a compressed file is unpacked ONCE (shared by all pieces being sent, kept as a Blob the browser can park on disk), let go when every piece was read
        var dec = function () { return cache || (cache = whole(true).catch(function (e) { cache = null; throw e; })); }; var given = 0;
        out.push({ path: name, size: usize, get: function () { return whole(false); },
          slice: async function (a, b) { if (method === 0) { var d0 = await start(); return rd(d0 + a, d0 + Math.min(b, usize)); } if (usize <= 262144) { var sm = await whole(false); return sm.slice(a, Math.min(b, usize)); } var bl = await dec(); var r = await bl.slice(a, Math.min(b, usize)).arrayBuffer(); given += r.byteLength; if (given >= usize) { cache = null; given = 0; } return r; } });
      })(name, method, csize, usize, lho);
    }
    return out;
  }

  // ---------------- uploading ----------------
  var TEXT = /\.(md|mdx|txt|json|jsonc|ya?ml|toml|ini|cfg|conf|css|scss|sass|less|styl|html?|xml|svg|js|mjs|cjs|jsx|ts|tsx|vue|svelte|astro|py|rb|php|go|rs|java|kt|swift|c|h|cpp|cs|sh|bash|zsh|ps1|bat|sql|csv|tsv|rst|tex|liquid|hbs|ejs|njk|graphql|gql|env|example|lock|gitignore|editorconfig|prettierrc|eslintrc)$/i;
  function asText(path, buf) {
    var u = new Uint8Array(buf); for (var i = 0; i < Math.min(u.length, 8000); i++) if (u[i] === 0) return null;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (_) { return null; }
  }
  // is this file text? small files are looked at; big ones go by their ending
  async function isText(f) { if (f.text !== undefined) return f.text; if (TEXT.test(f.path)) return (f.text = true); if (PACKED.test(f.path) || f.size > 65536) return (f.text = false); try { f.text = asText(f.path, await f.get()) != null; } catch (_) { f.text = false; } return f.text; }
  async function metaOf(g) {
    var m = g.files.find(function (f) { return /^SKILL\.md$/i.test(f.path); }) || g.files.find(function (f) { return /^README\.md$/i.test(f.path); });
    if (!m || m.size > 2097152) return { name: g.name };
    try { var t = asText(m.path, await m.get()) || ''; t = t.replace(/\r\n?/g, '\n'); var fm = /^\uFEFF?---\s*\n([\s\S]*?)\n---/.exec(t); var nm = fm && /^name\s*:\s*(.+)$/m.exec(fm[1]); return { name: nm ? nm[1].replace(/^['"]|['"]$/g, '').trim() || g.name : g.name }; } catch (_) { return { name: g.name }; }
  }
  async function queue(groups) {
    groups = (groups || []).filter(function (g) { return g.files.length; });
    if (!groups.length) { toast('Nothing to add there. Drop a folder, or a .zip / .skill file.', 'bad'); return; }
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i]; var m = await metaOf(g); g.name = m.name;
      var big = g.files.filter(function (f) { return f.size > D.limits.file; }); g.files = g.files.filter(function (f) { return f.size <= D.limits.file; });
      var it = { g: g, state: 'wait', done: 0, total: g.files.reduce(function (a, f) { return a + f.size; }, 0), skipped: big.map(function (f) { return f.path + ' (bigger than ' + mb(D.limits.file) + ')'; }) };
      var same = D.skills.find(function (s) { return s.name.toLowerCase() === g.name.toLowerCase(); });
      if (same) { var c = await dialog('"' + g.name + '" is already here', 'Replace the old one with this folder, or keep both?', [{ label: 'Skip', value: 'skip' }, { label: 'Keep both', value: 'both' }, { label: 'Replace', value: 'rep', cls: 'b--p' }]); if (!c || c === 'skip') continue; if (c === 'rep') it.replace = same.id; }
      if (!g.files.length) { it.state = 'bad'; it.msg = 'Every file is too big'; }
      else if (g.files.length > D.limits.files) { it.state = 'bad'; it.msg = 'This skill has ' + g.files.length.toLocaleString() + ' files. One skill can have up to ' + D.limits.files.toLocaleString() + ': split it into two folders.'; }
      else if (it.total > D.limits.skill) { it.state = 'bad'; it.msg = 'This skill is ' + mb(it.total) + '. One skill can be up to ' + mb(D.limits.skill) + ': split it into two folders.'; }
      Q.push(it);
    }
    drawQ(); run();
  }
  function drawQ() {
    var q = $('#q'); if (!q) return;
    q.innerHTML = Q.map(function (it, k) {
      var p = it.total ? Math.min(100, Math.floor(100 * it.done / it.total)) : 100; var st;
      if (it.state === 'wait') st = 'Waiting…';
      else if (it.state === 'up') st = (it.rounds > 1 ? 'Part ' + Math.min(it.round, it.rounds) + ' of ' + it.rounds + ' · ' : 'Uploading · ') + mb(it.done) + ' of ' + mb(it.total) + ' · ' + p + '%' + (it.retry ? ' · connection dropped, trying again…' : left(it));
      else if (it.state === 'prep') st = it.msg || 'Getting ready…';
      else if (it.state === 'done') st = (it.replace ? 'Replaced ✓' : 'Added ✓') + ' · ' + it.count + ' file' + (it.count === 1 ? '' : 's') + ' · ' + mb(it.total) + (it.rawSent && it.sent && it.rawSent - it.sent > 1048576 ? ' · sent only ' + mb(it.sent) + ' (compressed)' : '');
      else st = it.msg;
      var live = it.state === 'up' || it.state === 'wait' || it.state === 'prep';
      return '<div class="qi"><b>' + esc(it.g.name) + '</b><span class="row" style="gap:8px;flex-wrap:nowrap"><span class="st' + (it.state === 'done' ? ' ok' : it.state === 'bad' ? ' bad' : '') + '">' + esc(st) + '</span>' + (live ? '<button class="b b--sm b--g" data-stop="' + k + '" aria-label="Stop uploading ' + esc(it.g.name) + '" title="Stop">' + ic('x') + '</button>' : '') + '</span>' +
        (live ? '<div class="bar"><i style="width:' + p + '%"></i></div>' : '') + (it.resumed ? '<div class="sk" style="color:var(--ok)">Carrying on: ' + mb(it.resumed) + ' was already saved.</div>' : '') +
        (it.noCloud ? '<div class="sk">Cloudinary did not take these files (' + esc(it.cloudWhy) + '), so they went to your database instead.</div>' : '') +
        (it.skipped.length ? '<div class="sk">Left out: ' + esc(it.skipped.slice(0, 4).join(', ')) + (it.skipped.length > 4 ? ' and ' + (it.skipped.length - 4) + ' more' : '') + '</div>' : '') + '</div>';
    }).join('');
    $$('[data-stop]', q).forEach(function (b) { b.onclick = async function () { var it = Q[+b.dataset.stop]; if (!it) return; var big = it.total > 26214400 && it.state === 'up'; var c = await dialog('Stop uploading "' + it.g.name + '"?', big ? 'Keep what is saved so you can carry on later by dropping the same folder, or throw it away.' : 'The files sent so far will be thrown away.', big ? [{ label: 'Keep going', value: null }, { label: 'Throw away', value: 'drop' }, { label: 'Stop, carry on later', value: 'keep', cls: 'b--p' }] : [{ label: 'Keep going', value: null }, { label: 'Stop', value: 'drop', cls: 'b--p' }]); if (!c) return; it.stop = c; if (it.state === 'wait') { it.state = 'bad'; it.msg = 'Stopped'; drawQ(); } }; });
  }
  window.addEventListener('beforeunload', function (e) { if (busyUp) { e.preventDefault(); e.returnValue = ''; } });
  async function run() {
    if (busyUp) return; busyUp = true;
    try { var it; while ((it = Q.find(function (x) { return x.state === 'wait'; }))) { await upOne(it); drawQ(); } }
    finally { busyUp = false; }
    if (Q.some(function (x) { return x.state === 'done' && !x.seen; })) { Q.forEach(function (x) { x.seen = true; }); var keep = Q.slice(); D = await api('').catch(function () { return D; }); draw(); Q = keep; drawQ(); var n = keep.filter(function (x) { return x.state === 'done'; }).length; say(n + ' skill' + (n === 1 ? '' : 's') + ' saved'); setTimeout(function () { Q = Q.filter(function (x) { return x.state !== 'done' || x.skipped.length; }); drawQ(); }, 6000); }
  }
  var PACKED = /\.(jpe?g|png|gif|webp|avif|heic|heif|mp4|mov|m4v|webm|mkv|avi|mpe?g|mp3|m4a|aac|ogg|oga|opus|flac|zip|skill|gz|tgz|bz2|xz|7z|rar|zst|br|woff2?|pdf|docx|xlsx|pptx|key|numbers|pages|jar|apk|dmg|iso)$/i;
  async function packPiece(it, x) {
    var raw = x.read ? await x.read() : await x.f.slice(x.start, x.start + x.len);
    var out = { buf: raw, z: false };
    if (typeof CompressionStream !== 'undefined' && raw.byteLength >= 4096 && !(x.read ? x.incomp : PACKED.test(x.f.path)) && !x.f.noZip) {
      try { var gz = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); if (gz.byteLength <= raw.byteLength * 0.9) out = { buf: gz, z: true }; else if (x.n === 0 && !x.read) x.f.noZip = true; } catch (_) {}
    }
    it.sent = (it.sent || 0) + out.buf.byteLength; return out;
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // send one request; try again when the internet drops or the server is busy
  async function sendPart(it, id, pcs) {
    var packs = []; for (var i0 = 0; i0 < pcs.length; i0++) packs.push(await packPiece(it, pcs[i0]));
    var head = new TextEncoder().encode(JSON.stringify({ pieces: pcs.map(function (x, k) { return packs[k].z ? { path: x.f.path, n: x.n, len: packs[k].buf.byteLength, z: 1, raw: x.len } : { path: x.f.path, n: x.n, len: x.len }; }) }));
    var hl = new Uint8Array(4); new DataView(hl.buffer).setUint32(0, head.length, true);
    var bufs = packs.map(function (p) { return p.buf; });
    var body = new Blob([hl, head].concat(bufs));
    for (var t = 0; ; t++) {
      if (it.stop) throw new Error('stopped');
      var r = null; try { r = await fetch('/api/skills/upload/' + id + '/part', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: body, credentials: 'same-origin' }); } catch (_) {}
      if (r && r.ok) { it.retry = false; var j = await r.json().catch(function () { return {}; }); (j.skipped || []).forEach(function (s2) { it.skipped.push(s2.path + ' (' + s2.why + ')'); }); return; }
      if (r && r.status === 401) { location.reload(); throw new Error('Please sign in again.'); }
      if (r && r.status < 500 && r.status !== 408 && r.status !== 429) { var e = await r.json().catch(function () { return {}; }); throw new Error(e.error || 'The upload was refused.'); }
      if (t >= 7) throw new Error('lost');
      it.retry = true; drawQ(); await sleep(Math.min(30000, 1500 * Math.pow(2, t)));
    }
  }
  // Cloudinary: big pieces go straight there (the site signs each piece's name), then the site is told they arrived
  async function postJson(it, url, body) {
    for (var t = 0; ; t++) {
      if (it.stop) throw new Error('stopped');
      var r = null; try { r = await fetch('/api/skills' + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }); } catch (_) {}
      if (r && r.ok) { it.retry = false; return r.json(); }
      if (r && r.status === 401) { location.reload(); throw new Error('Please sign in again.'); }
      if (r && r.status < 500 && r.status !== 408 && r.status !== 429) { var e = await r.json().catch(function () { return {}; }); var er = new Error(e.error || 'The upload was refused.'); er.code = r.status; throw er; }
      if (t >= 7) throw new Error('lost');
      it.retry = true; drawQ(); await sleep(Math.min(30000, 1500 * Math.pow(2, t)));
    }
  }
  async function signFor(it, id, list) {
    var j = await postJson(it, '/upload/' + id + '/sign', { pieces: list.map(function (x) { return { path: x.f.path, n: x.n }; }) });
    list.forEach(function (x, i) { x.sig = j.items[i]; x.cl = { url: j.url, api_key: j.api_key, timestamp: j.timestamp }; });
  }
  function cloudOff(it, why) { if (it.noCloud) return; it.noCloud = true; it.cloudWhy = String(why || '').slice(0, 160); drawQ(); fetch('/api/skills/cloud-check', { method: 'POST', credentials: 'same-origin' }).catch(function () {}); }
  async function sendCloud(it, id, x) {
    if (it.noCloud) return sendPart(it, id, [x]);
    try { if (!x.sig || Date.now() / 1000 - x.cl.timestamp > 3000) await signFor(it, id, [x]); } catch (e) { if (e.code === 409) { cloudOff(it, e.message); return sendPart(it, id, [x]); } throw e; }
    if (!x.sig) { cloudOff(it, 'no signature'); return sendPart(it, id, [x]); }
    var pk = await packPiece(it, x); var blob = new Blob([pk.buf]);
    for (var t = 0; ; t++) {
      if (it.stop) throw new Error('stopped');
      if (it.noCloud) return sendPart(it, id, [x]);
      var fd = new FormData(); fd.append('file', blob, 'piece'); fd.append('api_key', x.cl.api_key); fd.append('timestamp', String(x.cl.timestamp)); fd.append('public_id', x.sig.public_id); fd.append('type', 'authenticated'); fd.append('signature', x.sig.signature);
      var r = null; try { r = await fetch(x.cl.url, { method: 'POST', body: fd }); } catch (_) {}
      if (r && r.ok) {
        var j = await r.json().catch(function () { return {}; });
        if (!j.version) { cloudOff(it, 'Cloudinary gave an odd answer'); return sendPart(it, id, [x]); }
        it.retry = false; it.cloudOk = true;
        (it.gotQ || (it.gotQ = [])).push(pk.z ? { path: x.f.path, n: x.n, public_id: j.public_id, version: j.version, signature: j.signature, bytes: j.bytes, z: 1, raw: x.len } : { path: x.f.path, n: x.n, public_id: j.public_id, version: j.version, signature: j.signature, bytes: j.bytes });
        if (!it.gotBusy) flushGot(it, id).catch(function () {});
        return;
      }
      if (r && r.status < 500 && r.status !== 408 && r.status !== 420 && r.status !== 429) {
        var e = await r.json().catch(function () { return {}; }); var msg = (e.error && e.error.message) || ('HTTP ' + r.status);
        if (/stale|expired/i.test(msg) && t < 2) { await signFor(it, id, [x]); continue; }
        cloudOff(it, msg); return sendPart(it, id, [x]);
      }
      // nothing back from Cloudinary: if the site itself answers, Cloudinary is the problem, so use the database
      if (!r && !it.cloudOk && t >= 2) { var site = await fetch('/api/skills', { credentials: 'same-origin' }).then(function (q) { return q.ok; }, function () { return false; }); if (site) { cloudOff(it, 'could not reach Cloudinary'); return sendPart(it, id, [x]); } }
      if (t >= 7) throw new Error('lost');
      it.retry = true; drawQ(); await sleep(Math.min(30000, 1500 * Math.pow(2, t)));
    }
  }
  function tick(it) {
    var t = Date.now(); it.round = Math.min(it.rounds, Math.floor(it.done / ROUND_B) + 1);
    var sm = it.samples || (it.samples = []); sm.push([t, it.done]); while (sm.length > 2 && t - sm[0][0] > 20000) sm.shift();
    var dt = (t - sm[0][0]) / 1000; if (dt >= 2) { it.speed = (it.done - sm[0][1]) / dt; }
  }
  var ROUND_B = 26214400;
  function left0(todo) { return todo.reduce(function (a, x) { return a + x.len; }, 0); }
  function left(it) {
    if (!it.speed || it.speed < 1) return ''; var s = (it.total - it.done) / it.speed;
    return ' · ' + mb(it.speed) + '/s · ' + (s < 60 ? 'under a minute left' : 'about ' + Math.ceil(s / 60) + ' min left');
  }
  // tell the site which pieces reached Cloudinary: in batches, in the background, so sending never waits for it
  function flushGot(it, id, all) {
    if (it.gotBusy) return all ? it.gotBusy.then(function () { return flushGot(it, id, true); }) : it.gotBusy;
    if (!it.gotQ || !it.gotQ.length) return Promise.resolve();
    var batch = it.gotQ.splice(0, 200);
    it.gotBusy = postJson(it, '/upload/' + id + '/got', { pieces: batch }).then(function (g) {
      if (g && g.refused && g.refused.length) cloudOff(it, 'the site could not confirm ' + g.refused.length + ' piece' + (g.refused.length === 1 ? '' : 's'));
    }, function (e) { it.gotQ = batch.concat(it.gotQ || []); throw e; }).finally(function () { it.gotBusy = null; });
    return it.gotBusy.then(function () { return (all || (it.gotQ && it.gotQ.length >= 5)) ? flushGot(it, id, all) : null; });
  }
  function saveKey(it) { return 'fdsk:' + it.g.name + ':' + it.total + ':' + it.g.files.length; }
  async function upOne(it) {
    var P = D.limits.piece, ROUND = D.limits.round; var id = null;
    // every file end to end, sorted by name, cut into 3.5 MB packs: thousands of small files become a few packs
    var seenP = {}; var files = it.g.files.filter(function (f) { if (seenP[f.path]) return false; seenP[f.path] = 1; return true; });
    files.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
    var off = 0; files.forEach(function (f) { f.off = off; off += f.size; }); var total = off; var K = Math.max(1, Math.ceil(total / P)); it.total = total;
    var key = 'fdsk2:' + it.g.name + ':' + total + ':' + files.length;
    var C = D.cloud || {}; var dbRoom = Math.max(0, (C.db_room || 0) - (D.db_used || 0));
    var useCloud = !!(C.on && !(C.check && C.check.ok === false)) && (total > (C.small_skill || 8388608) || total > dbRoom);
    var PF = { path: '@pack' };
    var pack = function (k) { var x = { f: PF, n: k, start: k * P, len: Math.max(0, Math.min(P, total - k * P)) }; x.read = function () { return packBytes(files, x.start, x.start + x.len, x); }; return x; };
    it.state = 'prep'; it.msg = 'Getting ready… ' + files.length.toLocaleString() + ' files'; drawQ();
    try {
      var missing = null; var old = null; try { old = localStorage.getItem(key); } catch (_) {}
      if (old) { try { var ck = await api('/upload/' + old + '/check', { method: 'POST', body: { files: [{ path: '@pack', of: K }] } }); id = old; missing = ck.missing; it.resumed = ck.saved; } catch (_) { id = null; } }
      if (!id) { id = (await api('/upload', { method: 'POST', body: { name: it.g.name, total: total, replace_id: it.replace || undefined } })).upload_id; try { localStorage.setItem(key, id); } catch (_) {} }
      var todo = missing ? missing.map(function (m) { return pack(m[1]); }) : Array.from({ length: K }, function (_, k) { return pack(k); });
      it.done = Math.max(0, total - left0(todo)); it.rounds = Math.max(1, Math.ceil(total / ROUND)); it.round = Math.floor(it.done / ROUND) + 1; it.state = 'up'; drawQ();
      if (useCloud && todo.length && !it.noCloud) { try { for (var sg = 0; sg < todo.length; sg += 200) await signFor(it, id, todo.slice(sg, sg + 200)); } catch (e) { if (e.code === 409) cloudOff(it, e.message); else throw e; } }
      it.samples = [[Date.now(), it.done]]; it.gotQ = []; it.gotBusy = null; it.t0 = Date.now(); it.sent = 0; it.rawSent = left0(todo); it.usedCloud = useCloud && !it.noCloud;
      var next = 0;
      var worker = async function () {
        while (next < todo.length) {
          var x = todo[next++];
          if (useCloud) await sendCloud(it, id, x); else await sendPart(it, id, [x]);
          it.done += x.len; tick(it); drawQ();
        }
      };
      var ws = []; for (var w = 0; w < (useCloud && !it.noCloud ? 5 : 3); w++) ws.push(worker());
      await Promise.all(ws); await flushGot(it, id, true);
      it.state = 'prep'; it.msg = 'Putting it together… ' + files.length.toLocaleString() + ' files'; drawQ();
      for (var i = 0; i < files.length; i++) { await isText(files[i]); if (i % 500 === 499) await sleep(0); }
      var chunks = Math.max(1, Math.ceil(files.length / 2000));
      var sendList = async function () { for (var c = 0; c < chunks; c++) await postJson(it, '/upload/' + id + '/files', { i: c, files: files.slice(c * 2000, (c + 1) * 2000).map(function (f) { return { path: f.path, size: f.size, text: !!f.text }; }) }); };
      await sendList();
      var body = { fmt: 2, total: total, packs: K, chunks: chunks, name: it.g.name, source: it.g.source, replace_id: it.replace || undefined, stats: { secs: Math.round((Date.now() - (it.t0 || Date.now())) / 1000), sent: it.sent || 0, cloud: !!it.usedCloud && !it.noCloud, resumed: it.resumed || 0, zip: it.g.zipSize || undefined, agent: (navigator.userAgent || '').slice(0, 120) } };
      var fin = null;
      for (var tries = 0; tries < 3 && !fin; tries++) {
        await flushGot(it, id, true);
        var res = await fetch('/api/skills/upload/' + id + '/finish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        var j = await res.json().catch(function () { return {}; });
        if (res.ok) { fin = j; break; }
        if (res.status !== 409) throw new Error(j.error || 'Could not save the skill.');
        if (j.list_missing) { await sendList(); continue; }
        var ck2 = await api('/upload/' + id + '/check', { method: 'POST', body: { files: [{ path: '@pack', of: K }] } });
        it.state = 'up'; for (var q2 = 0; q2 < ck2.missing.length; q2++) { var x2 = pack(ck2.missing[q2][1]); if (useCloud && !it.noCloud) await sendCloud(it, id, x2); else await sendPart(it, id, [x2]); }
      }
      if (!fin) throw new Error('Some files did not arrive. Drop the same folder again to carry on.');
      (fin.skipped || []).forEach(function (s2) { it.skipped.push(s2.path + ' (' + s2.why + ')'); });
      try { localStorage.removeItem(key); } catch (_) {}
      it.state = 'done'; it.count = fin.skill.file_count; it.done = it.total;
    } catch (e) {
      it.state = 'bad';
      if (it.stop === 'drop' || (!id && e.message === 'stopped')) { it.msg = 'Stopped and thrown away'; if (id) api('/upload/' + id, { method: 'DELETE' }).catch(function () {}); try { localStorage.removeItem(key); } catch (_) {} }
      else if (it.stop === 'keep') it.msg = 'Stopped at ' + mb(it.done) + ' of ' + mb(it.total) + '. Drop the same folder again to carry on.';
      else if (e.message === 'lost') it.msg = 'The internet dropped at ' + mb(it.done) + ' of ' + mb(it.total) + '. Drop the same folder again to carry on from there.';
      else { it.msg = e.message; if (id && it.total <= 26214400) { api('/upload/' + id, { method: 'DELETE' }).catch(function () {}); try { localStorage.removeItem(key); } catch (_) {} } }
    }
  }
  // the bytes of one pack: slices of every file that falls in [a, b)
  async function packBytes(files, a, b, x) {
    var lo = 0, hi = files.length - 1, first = files.length;
    while (lo <= hi) { var m = (lo + hi) >> 1; if (files[m].off + files[m].size > a) { first = m; hi = m - 1; } else lo = m + 1; }
    var want = []; var packed = 0;
    for (var i = first; i < files.length && files[i].off < b; i++) {
      var f = files[i]; if (!f.size) continue;
      var s0 = Math.max(0, a - f.off), e0 = Math.min(f.size, b - f.off); if (e0 <= s0) continue;
      want.push([f, s0, e0]); if (PACKED.test(f.path)) packed += e0 - s0;
    }
    // many small files: read 48 at a time instead of one after another
    var parts = new Array(want.length); var nx = 0;
    var rdr = async function () { while (nx < want.length) { var j = nx++; parts[j] = await want[j][0].slice(want[j][1], want[j][2]); } };
    var rs = []; for (var r = 0; r < Math.min(48, want.length); r++) rs.push(rdr()); await Promise.all(rs);
    x.incomp = packed > 0.8 * (b - a);
    return new Blob(parts).arrayBuffer();
  }


  // big skills are put into a .zip right here in the browser, file by file (the host sends up to 4 MB at a time)
  async function fileBlob(s, f, onBytes) {
    var base = '/api/skills/' + s.id + '/file?path=' + encodeURIComponent(f.path); var parts = f.parts || 1; var out = [];
    for (var n = 0; n < parts; n++) { var r = await fetch(base + (parts > 1 ? '&part=' + n : ''), { credentials: 'same-origin' }); if (!r.ok) throw new Error('Could not get ' + f.path); var b = await r.arrayBuffer(); out.push(b); if (onBytes) onBytes(b.byteLength); }
    return new Blob(out);
  }
  var CRCT = (function () { var t = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
  function crc32(u, c) { c = c == null ? -1 : c; for (var i = 0; i < u.length; i++) c = CRCT[(c ^ u[i]) & 255] ^ (c >>> 8); return c; }
  async function filesOf(s) {
    if (s.files) return s.files;
    var out = []; for (var pg = 0, pages = 1; pg < pages; pg++) { var j = await api('/' + s.id + '/files?page=' + pg); pages = j.pages; out = out.concat(j.files); }
    s.files = out; return out;
  }
  async function zipInBrowser(s) { await filesOf(s);
    var parts = []; var cen = []; var off = 0; var got = 0; var te = new TextEncoder();
    var note = function () { toast('Preparing "' + s.name + '"… ' + Math.floor(100 * got / Math.max(1, s.size)) + '%'); };
    note(); var lastNote = Date.now();
    // packed skills: fetch the packs once, cut the files out of them
    var stream = null;
    if (s.packed) { var pk = []; for (var k = 0; k < s.packed.packs; k++) { var r0 = await fetch('/api/skills/' + s.id + '/pack/' + k, { credentials: 'same-origin' }); if (!r0.ok) throw new Error('Could not get part ' + (k + 1) + ' of ' + s.packed.packs); var b0 = await r0.blob(); pk.push(b0); got += b0.size; if (Date.now() - lastNote > 700) { note(); lastNote = Date.now(); } } stream = new Blob(pk); }
    for (var i = 0; i < s.files.length; i++) {
      var f = s.files[i]; var blob = stream && f.off !== undefined ? stream.slice(f.off, f.off + f.size) : await fileBlob(s, f, function (n) { got += n; }); var u = new Uint8Array(await blob.arrayBuffer()); var crc = (crc32(u) ^ -1) >>> 0; var name = te.encode(f.path);
      var lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint32(14, crc, true); lh.setUint32(18, u.length, true); lh.setUint32(22, u.length, true); lh.setUint16(26, name.length, true);
      parts.push(lh.buffer, name, blob);
      var ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, crc, true); ch.setUint32(20, u.length, true); ch.setUint32(24, u.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      cen.push(ch.buffer, name); off += 30 + name.length + u.length; if (!stream && Date.now() - lastNote > 700) { note(); lastNote = Date.now(); }
    }
    var cs = cen.reduce(function (a, b) { return a + b.byteLength; }, 0);
    var nf = s.files.length; var tailParts = [];
    if (nf > 65535) { // more entries than a plain zip can count: add the zip64 end records
      var z = new DataView(new ArrayBuffer(56)); z.setUint32(0, 0x06064b50, true); z.setUint32(4, 44, true); z.setUint16(12, 45, true); z.setUint16(14, 45, true); z.setUint32(24, nf, true); z.setUint32(32, nf, true); z.setUint32(40, cs, true); z.setUint32(48, off, true);
      var lc = new DataView(new ArrayBuffer(20)); lc.setUint32(0, 0x07064b50, true); lc.setUint32(8, off + cs, true); lc.setUint32(16, 1, true); tailParts.push(z.buffer, lc.buffer);
    }
    var end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, Math.min(nf, 0xffff), true); end.setUint16(10, Math.min(nf, 0xffff), true); end.setUint32(12, cs, true); end.setUint32(16, off, true);
    var url = URL.createObjectURL(new Blob(parts.concat(cen, tailParts, [end.buffer]), { type: 'application/zip' }));
    var a = document.createElement('a'); a.href = url; a.download = (s.name.replace(/[^\w.-]+/g, '-') || 'skill') + '.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    toast('Downloaded "' + s.name + '"', 'ok');
  }
  function dlHtml(s, cls) { return s.size > D.limits.send ? '<button class="b ' + cls + '" data-act="dl" aria-label="Download ' + esc(s.name) + ' as .zip" title="Download .zip">' + ic('dl') + (cls.indexOf('b--g') < 0 ? 'Download' : '') + '</button>' : '<a class="b ' + cls + '" href="/api/skills/' + s.id + '/zip" download aria-label="Download ' + esc(s.name) + ' as .zip" title="Download .zip">' + ic('dl') + (cls.indexOf('b--g') < 0 ? 'Download' : '') + '</a>'; }

  // ---------------- looking inside a skill ----------------
  function kind(p) { return /\.(png|jpe?g|gif|webp|avif|ico|svg)$/i.test(p) ? 'img' : /\.mdx?$/i.test(p) ? 'md' : 'file'; }
  async function openSkill(s) {
    if (!s.files) { try { await filesOf(s); } catch (e) { toast(e.message, 'bad'); return; } }
    var last = document.activeElement;
    var scrim = document.createElement('div'); scrim.className = 'scrim'; var sh = document.createElement('aside'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', s.name);
    var files = s.files.slice().sort(function (a, b) { var A = /^SKILL\.md$/i.test(a.path) ? 0 : a.path.indexOf('/') < 0 ? 1 : 2; var B = /^SKILL\.md$/i.test(b.path) ? 0 : b.path.indexOf('/') < 0 ? 1 : 2; return A - B || a.path.localeCompare(b.path); });
    sh.innerHTML = '<div class="sheet__h"><h2>' + esc(s.name) + '</h2>' + dlHtml(s, 'b--sm') + '<button class="b b--sm b--g" id="shX" aria-label="Close">' + ic('x') + '</button></div>' +
      '<div class="sheet__b"><nav class="tree" aria-label="Files">' + (files.length > 600 ? '<input class="tfind" type="search" placeholder="Find a file (' + files.length.toLocaleString() + ' files)" aria-label="Find a file" />' : '') + '<div class="tlist"></div></nav><div class="pv" id="pv"></div></div>';
    document.body.appendChild(scrim); document.body.appendChild(sh); document.body.style.overflow = 'hidden';
    var close = function () { scrim.remove(); sh.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); if (last) last.focus(); };
    var key = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key); scrim.onclick = close; $('#shX', sh).onclick = close; $('#shX', sh).focus();
    var sdl = $('[data-act="dl"]', sh); if (sdl) sdl.onclick = async function () { sdl.disabled = true; try { await zipInBrowser(s); } catch (e) { toast(e.message, 'bad'); } sdl.disabled = false; };
    var curF = null;
    sh.addEventListener('click', async function (e) { var b = e.target.closest('#fDl'); if (!b || !curF) return; b.disabled = true; try { var bl = await fileBlob(s, curF); var u = URL.createObjectURL(bl); var a = document.createElement('a'); a.href = u; a.download = curF.path.split('/').pop(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); } catch (err) { toast(err.message, 'bad'); } b.disabled = false; });
    var show = async function (i) {
      var f = files[i]; curF = f; $$('.tree button', sh).forEach(function (b) { b.classList.toggle('on', +b.dataset.i === i); });
      var pv = $('#pv', sh); var url = '/api/skills/' + s.id + '/file?path=' + encodeURIComponent(f.path);
      var head = '<div class="pvh"><span>' + esc(f.path) + ' · ' + mb(f.size) + '</span>' + ((f.parts || 1) > 1 ? '<button class="b b--sm b--g" id="fDl">' + ic('dl') + 'File</button>' : '<a class="b b--sm b--g" href="' + url + '&download=1">' + ic('dl') + 'File</a>') + '</div>';
      if (kind(f.path) === 'img') { if ((f.parts || 1) === 1) { pv.innerHTML = head + '<img alt="' + esc(f.path) + '" src="' + url + '" />'; return; } pv.innerHTML = head + '<div class="loading">Loading ' + mb(f.size) + '…</div>'; try { var bl = await fileBlob(s, f); var im = document.createElement('img'); im.alt = f.path; im.src = URL.createObjectURL(bl); pv.innerHTML = head; pv.appendChild(im); } catch (e) { pv.innerHTML = head + '<div class="empty"><p>' + esc(e.message) + '</p></div>'; } return; }
      if (f.enc === 'b64') { pv.innerHTML = head + '<div class="empty"><p>This file can’t be shown here. Use “File” to download it.</p></div>'; return; }
      pv.innerHTML = head + '<div class="loading">Loading…</div>';
      var cut = (f.parts || 1) > 1 || f.size > D.limits.send; if (cut) url += '&part=0';
      try { var r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error('Could not open this file.'); var t = await r.text(); if (cut) head += '<p class="hint" style="margin:-4px 0 12px">This file is big: showing the first ' + mb(D.limits.piece) + '. Download it to see all of it.</p>'; pv.innerHTML = head + (kind(f.path) === 'md' ? '<div class="md">' + md(t) + '</div>' : '<pre>' + esc(t) + '</pre>'); }
      catch (e) { pv.innerHTML = head + '<div class="empty"><p>' + esc(e.message) + '</p></div>'; }
    };
    // long lists: show 600 at a time, the search box finds the rest
    var drawTree = function (q) { q = (q || '').toLowerCase(); var h = []; var more = 0; for (var i = 0; i < files.length; i++) { if (q && files[i].path.toLowerCase().indexOf(q) < 0) continue; if (h.length >= 600) { more++; continue; } var f = files[i]; h.push('<button data-i="' + i + '" title="' + esc(f.path) + '">' + ic(kind(f.path)) + '<span>' + esc(f.path) + '</span><em>' + mb(f.size) + '</em></button>'); } $('.tlist', sh).innerHTML = h.join('') + (more ? '<p class="hint" style="padding:8px">' + more.toLocaleString() + ' more: type to find them</p>' : ''); $$('.tree button', sh).forEach(function (b) { b.onclick = function () { show(+b.dataset.i); }; }); };
    drawTree(''); var tf = $('.tfind', sh); if (tf) { var tt = null; tf.oninput = function () { clearTimeout(tt); tt = setTimeout(function () { drawTree(tf.value.trim()); }, 150); }; }
    if (files.length) show(0);
  }
  // safe, small markdown: everything is escaped first
  function md(src) {
    src = String(src).replace(/\r\n?/g, '\n'); var fm = '';
    var m = /^\uFEFF?---\n([\s\S]*?)\n---\n?/.exec(src); if (m) { fm = '<div class="fm">' + esc(m[1]).replace(/\n/g, '<br>') + '</div>'; src = src.slice(m[0].length); }
    var blocks = []; src = src.replace(/```[^\n]*\n([\s\S]*?)```/g, function (_, c) { blocks.push('<pre><code>' + esc(c.replace(/\n$/, '')) + '</code></pre>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    var inline = function (t) { return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'); };
    var out = []; var list = null;
    src.split('\n').forEach(function (line) {
      var h = /^(#{1,4})\s+(.*)$/.exec(line); var li = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(line); var cb = /^\u0000(\d+)\u0000$/.exec(line.trim());
      if (!li && list) { out.push('</' + list + '>'); list = null; }
      if (cb) out.push(blocks[+cb[1]]);
      else if (h) out.push('<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>');
      else if (li) { var t = /^\s*\d+\./.test(line) ? 'ol' : 'ul'; if (!list) { list = t; out.push('<' + t + '>'); } out.push('<li>' + inline(li[1]) + '</li>'); }
      else if (/^\s*>\s?/.test(line)) out.push('<p style="border-left:3px solid rgba(255,255,255,.15);padding-left:10px;color:var(--mut)">' + inline(line.replace(/^\s*>\s?/, '')) + '</p>');
      else if (line.trim()) out.push('<p>' + inline(line) + '</p>');
    });
    if (list) out.push('</' + list + '>');
    return fm + out.join('').replace(/\u0000(\d+)\u0000/g, function (_, i) { return blocks[+i]; });
  }

  // stop the browser opening a file dropped outside the box
  ['dragover', 'drop'].forEach(function (t) { window.addEventListener(t, function (e) { if (!e.target.closest || !e.target.closest('#drop')) e.preventDefault(); }); });
  try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('fdsk:') === 0) { var v = localStorage.getItem(k); localStorage.removeItem(k); if (/^[a-f0-9]{18}$/.test(v || '')) fetch('/api/skills/upload/' + v, { method: 'DELETE', credentials: 'same-origin' }).catch(function () {}); } }); } catch (_) {}
  load().then(afterLoad);
})();
