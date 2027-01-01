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
  function mb(b) { return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'; }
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
  async function load() { try { D = await api(''); draw(); } catch (e) { main.innerHTML = '<div class="empty"><h3>Could not open your skills</h3><p>' + esc(e.message) + '</p><button class="b" onclick="location.reload()">Try again</button></div>'; } }
  function draw() {
    var L = D.limits; var pct = Math.min(100, 100 * D.used / L.total);
    var on = D.skills.filter(function (s) { return s.on; }).length;
    main.innerHTML =
      '<a class="backb" href="/admin">' + ic('back') + 'Admin</a>' +
      '<div class="hero"><div><h1>Design skills</h1><p>Drop skill folders here. Each one teaches the AI a design style or a way of working, and it uses the skills that are on when it redesigns your website and apps.</p></div>' +
      '<div class="use"><div>' + D.skills.length + ' skill' + (D.skills.length === 1 ? '' : 's') + (D.skills.length ? ' · ' + on + ' on' : '') + ' · ' + mb(D.used) + ' of ' + mb(L.total) + '</div><div class="use__bar"><i style="width:' + pct + '%"></i></div></div></div>' +
      '<div class="drop" id="drop"><div class="drop__in"><div class="drop__ic">' + ic('up') + '</div><h2>Drop skill folders here</h2>' +
      '<p>Drop one folder, several folders, or a folder full of skills. A <b>.zip</b> or <b>.skill</b> file works too. A skill is a folder with a SKILL.md and anything it needs: guides, examples, fonts, images.</p>' +
      '<div class="row"><button class="b b--p" id="pickF" type="button">' + ic('folder') + 'Choose a folder</button><button class="b" id="pickZ" type="button">' + ic('zip') + 'Choose .zip files</button></div>' +
      '<small>Up to 2.5 MB a file and 25 MB a skill. Left out: .git, node_modules and system files.</small></div></div>' +
      '<input type="file" id="inF" webkitdirectory directory multiple hidden /><input type="file" id="inZ" accept=".zip,.skill,application/zip" multiple hidden />' +
      '<div class="q" id="q" aria-live="polite"></div>' +
      '<div class="sec"><h2>Your skills</h2></div>' +
      (D.skills.length ? '<div class="grid">' + D.skills.map(card).join('') + '</div>' : '<div class="empty"><h3>No skills yet</h3><p>Drop your first skill folder above.</p></div>') +
      aiCard();
    wire(); drawQ();
  }
  function card(s) {
    return '<article class="card' + (s.on ? '' : ' off') + '" data-id="' + s.id + '"><div class="card__h"><span class="card__ic">' + ic('spark') + '</span><div style="min-width:0"><h3>' + esc(s.name) + '</h3><div class="meta">' + s.file_count + ' file' + (s.file_count === 1 ? '' : 's') + ' · ' + mb(s.size) + ' · ' + (s.created_at === s.updated_at ? 'added ' : 'updated ') + ago(s.updated_at) + '</div></div></div>' +
      (s.description ? '<p class="desc">' + esc(s.description) + '</p>' : '<p class="desc" style="font-style:italic">No description in its SKILL.md.</p>') +
      '<div class="foot"><label class="sw" title="The AI only uses skills that are on"><input type="checkbox" data-on ' + (s.on ? 'checked' : '') + ' aria-label="Use ' + esc(s.name) + ' for design" /><i></i>' + (s.on ? 'In use' : 'Off') + '</label>' +
      '<div class="row"><button class="b b--sm" data-act="view">' + ic('eye') + 'Open</button><a class="b b--sm b--g" href="/api/skills/' + s.id + '/zip" download aria-label="Download ' + esc(s.name) + ' as .zip" title="Download .zip">' + ic('dl') + '</a><button class="b b--sm b--g b--bad" data-act="del" aria-label="Delete ' + esc(s.name) + '" title="Delete">' + ic('trash') + '</button></div></div></article>';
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
  function fileItem(path, f) { return { path: path, size: f.size, get: function () { return f.arrayBuffer ? f.arrayBuffer() : new Response(f).arrayBuffer(); } }; }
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
      try { var ents = await unzip(await files[i].arrayBuffer()); var g = { name: files[i].name.replace(/\.(zip|skill)$/i, ''), source: 'zip', files: ents };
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
    var out = names.map(function (n) { return { name: n, source: g.source, files: g.files.filter(function (f) { return f.path.indexOf(n + '/') === 0; }).map(function (f) { return { path: f.path.slice(n.length + 1), size: f.size, get: f.get }; }) }; });
    var rest = g.files.filter(function (f) { return !names.some(function (n) { return f.path.indexOf(n + '/') === 0; }); });
    if (rest.length) out.push({ name: g.name + ' (shared files)', source: g.source, files: rest });
    return out;
  }
  function junk(p) { return /(^|\/)(\.git|node_modules|__MACOSX|\.svn|\.idea|\.vscode|\.cache)(\/|$)/i.test(p) || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(p) || /(^|\/)\._/.test(p); }

  // small .zip reader (stored + deflate) using the browser's own DecompressionStream
  async function unzip(buf) {
    var v = new DataView(buf); var u8 = new Uint8Array(buf); var e = -1;
    for (var i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('this is not a .zip file we can open. Unzip it and drop the folder instead.');
    var n = v.getUint16(e + 10, true); var off = v.getUint32(e + 16, true); var out = []; var td = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (v.getUint32(off, true) !== 0x02014b50) throw new Error('the .zip looks broken.');
      var method = v.getUint16(off + 10, true); var csize = v.getUint32(off + 20, true); var usize = v.getUint32(off + 24, true);
      var nl = v.getUint16(off + 28, true); var xl = v.getUint16(off + 30, true); var cl = v.getUint16(off + 32, true); var lho = v.getUint32(off + 42, true);
      var name = td.decode(u8.subarray(off + 46, off + 46 + nl)); off += 46 + nl + xl + cl;
      if (/\/$/.test(name)) continue;
      var ds = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true); var raw = u8.slice(ds, ds + csize);
      (function (name, method, raw, usize) {
        out.push({ path: name, size: usize, get: async function () {
          if (method === 0) return raw.buffer;
          if (method !== 8) throw new Error(name + ' uses a kind of zip we cannot open.');
          if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot open .zip files. Unzip it and drop the folder instead.');
          return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
        } });
      })(name, method, raw, usize);
    }
    return out;
  }

  // ---------------- uploading ----------------
  var TEXT = /\.(md|mdx|txt|json|jsonc|ya?ml|toml|ini|cfg|conf|css|scss|sass|less|styl|html?|xml|svg|js|mjs|cjs|jsx|ts|tsx|vue|svelte|astro|py|rb|php|go|rs|java|kt|swift|c|h|cpp|cs|sh|bash|zsh|ps1|bat|sql|csv|tsv|rst|tex|liquid|hbs|ejs|njk|graphql|gql|env|example|lock|gitignore|editorconfig|prettierrc|eslintrc)$/i;
  function b64(buf) { var u = new Uint8Array(buf); var s = ''; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function asText(path, buf) {
    if (!TEXT.test(path) && buf.byteLength > 1048576) return null;
    var u = new Uint8Array(buf); for (var i = 0; i < Math.min(u.length, 8000); i++) if (u[i] === 0) return null;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (_) { return null; }
  }
  async function metaOf(g) {
    var m = g.files.find(function (f) { return /^SKILL\.md$/i.test(f.path); }) || g.files.find(function (f) { return /^README\.md$/i.test(f.path); });
    if (!m) return { name: g.name };
    try { var t = asText(m.path, await m.get()) || ''; t = t.replace(/\r\n?/g, '\n'); var fm = /^\uFEFF?---\s*\n([\s\S]*?)\n---/.exec(t); var nm = fm && /^name\s*:\s*(.+)$/m.exec(fm[1]); return { name: nm ? nm[1].replace(/^['"]|['"]$/g, '').trim() || g.name : g.name }; } catch (_) { return { name: g.name }; }
  }
  async function queue(groups) {
    groups = (groups || []).filter(function (g) { return g.files.length; });
    if (!groups.length) { toast('Nothing to add there. Drop a folder, or a .zip / .skill file.', 'bad'); return; }
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i]; var m = await metaOf(g); g.name = m.name;
      var big = g.files.filter(function (f) { return f.size > D.limits.file; }); g.files = g.files.filter(function (f) { return f.size <= D.limits.file; });
      var it = { g: g, state: 'wait', done: 0, total: g.files.reduce(function (a, f) { return a + f.size; }, 0), skipped: big.map(function (f) { return f.path + ' (bigger than 2.5 MB)'; }) };
      var same = D.skills.find(function (s) { return s.name.toLowerCase() === g.name.toLowerCase(); }) || Q.find(function (q) { return q.state !== 'done' && q.state !== 'bad' && q.g.name.toLowerCase() === g.name.toLowerCase(); });
      if (same && same.id) { var c = await dialog('"' + g.name + '" is already here', 'Replace the old one with this folder, or keep both?', [{ label: 'Skip', value: 'skip' }, { label: 'Keep both', value: 'both' }, { label: 'Replace', value: 'rep', cls: 'b--p' }]); if (!c || c === 'skip') continue; if (c === 'rep') it.replace = same.id; }
      if (!g.files.length) { it.state = 'bad'; it.msg = 'Every file is too big'; }
      Q.push(it);
    }
    drawQ(); run();
  }
  function drawQ() {
    var q = $('#q'); if (!q) return;
    q.innerHTML = Q.map(function (it) { var p = it.total ? Math.round(100 * it.done / it.total) : 100; var st = it.state === 'wait' ? 'Waiting…' : it.state === 'up' ? 'Uploading ' + p + '% · ' + mb(it.done) + ' of ' + mb(it.total) : it.state === 'done' ? (it.replace ? 'Replaced ✓' : 'Added ✓') + ' · ' + it.count + ' file' + (it.count === 1 ? '' : 's') : it.msg;
      return '<div class="qi"><b>' + esc(it.g.name) + '</b><span class="st' + (it.state === 'done' ? ' ok' : it.state === 'bad' ? ' bad' : '') + '">' + esc(st) + '</span>' + (it.state === 'up' || it.state === 'wait' ? '<div class="bar"><i style="width:' + p + '%"></i></div>' : '') + (it.skipped.length ? '<div class="sk">Left out: ' + esc(it.skipped.slice(0, 4).join(', ')) + (it.skipped.length > 4 ? ' and ' + (it.skipped.length - 4) + ' more' : '') + '</div>' : '') + '</div>'; }).join('');
  }
  async function run() {
    if (busyUp) return; busyUp = true;
    try {
      var it; while ((it = Q.find(function (x) { return x.state === 'wait'; }))) { await upOne(it); drawQ(); }
    } finally { busyUp = false; }
    if (Q.some(function (x) { return x.state === 'done' && !x.seen; })) { Q.forEach(function (x) { x.seen = true; }); var keep = Q.slice(); D = await api('').catch(function () { return D; }); draw(); Q = keep; drawQ(); var n = keep.filter(function (x) { return x.state === 'done'; }).length; say(n + ' skill' + (n === 1 ? '' : 's') + ' saved'); setTimeout(function () { Q = Q.filter(function (x) { return x.state !== 'done' || x.skipped.length; }); drawQ(); }, 6000); }
  }
  async function upOne(it) {
    it.state = 'up'; drawQ(); var id = null;
    try {
      id = (await api('/upload', { method: 'POST', body: { name: it.g.name } })).upload_id;
      var batch = []; var size = 0;
      var send = async function () { if (!batch.length) return; var r = await api('/upload/' + id + '/files', { method: 'POST', body: { files: batch } }); (r.skipped || []).forEach(function (s) { it.skipped.push(s.path + ' (' + s.why + ')'); }); batch = []; size = 0; };
      for (var i = 0; i < it.g.files.length; i++) {
        var f = it.g.files[i]; var buf = await f.get(); var t = asText(f.path, buf);
        var item = t != null ? { path: f.path, enc: 'utf8', data: t } : { path: f.path, enc: 'b64', data: b64(buf) };
        var sz = item.data.length * (t != null ? 1.1 : 1) + f.path.length + 40;
        if (size + sz > 2.8e6) await send();
        batch.push(item); size += sz; it.done += f.size; drawQ();
      }
      await send();
      var fin = await api('/upload/' + id + '/finish', { method: 'POST', body: { name: it.g.name, source: it.g.source, replace_id: it.replace || undefined } });
      it.state = 'done'; it.count = fin.skill.file_count;
    } catch (e) { it.state = 'bad'; it.msg = e.message; if (id) api('/upload/' + id, { method: 'DELETE' }).catch(function () {}); }
  }

  // ---------------- looking inside a skill ----------------
  function kind(p) { return /\.(png|jpe?g|gif|webp|avif|ico|svg)$/i.test(p) ? 'img' : /\.mdx?$/i.test(p) ? 'md' : 'file'; }
  function openSkill(s) {
    var last = document.activeElement;
    var scrim = document.createElement('div'); scrim.className = 'scrim'; var sh = document.createElement('aside'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', s.name);
    var files = s.files.slice().sort(function (a, b) { var A = /^SKILL\.md$/i.test(a.path) ? 0 : a.path.indexOf('/') < 0 ? 1 : 2; var B = /^SKILL\.md$/i.test(b.path) ? 0 : b.path.indexOf('/') < 0 ? 1 : 2; return A - B || a.path.localeCompare(b.path); });
    sh.innerHTML = '<div class="sheet__h"><h2>' + esc(s.name) + '</h2><a class="b b--sm" href="/api/skills/' + s.id + '/zip" download>' + ic('dl') + 'Download</a><button class="b b--sm b--g" id="shX" aria-label="Close">' + ic('x') + '</button></div>' +
      '<div class="sheet__b"><nav class="tree" aria-label="Files">' + files.map(function (f, i) { return '<button data-i="' + i + '" title="' + esc(f.path) + '">' + ic(kind(f.path)) + '<span>' + esc(f.path) + '</span><em>' + mb(f.size) + '</em></button>'; }).join('') + '</nav><div class="pv" id="pv"></div></div>';
    document.body.appendChild(scrim); document.body.appendChild(sh); document.body.style.overflow = 'hidden';
    var close = function () { scrim.remove(); sh.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); if (last) last.focus(); };
    var key = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key); scrim.onclick = close; $('#shX', sh).onclick = close; $('#shX', sh).focus();
    var show = async function (i) {
      var f = files[i]; $$('.tree button', sh).forEach(function (b) { b.classList.toggle('on', +b.dataset.i === i); });
      var pv = $('#pv', sh); var url = '/api/skills/' + s.id + '/file?path=' + encodeURIComponent(f.path);
      var head = '<div class="pvh"><span>' + esc(f.path) + ' · ' + mb(f.size) + '</span><a class="b b--sm b--g" href="' + url + '&download=1">' + ic('dl') + 'File</a></div>';
      if (kind(f.path) === 'img') { pv.innerHTML = head + '<img alt="' + esc(f.path) + '" src="' + url + '" />'; return; }
      if (f.enc === 'b64') { pv.innerHTML = head + '<div class="empty"><p>This file can’t be shown here. Use “File” to download it.</p></div>'; return; }
      pv.innerHTML = head + '<div class="loading">Loading…</div>';
      try { var r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error('Could not open this file.'); var t = await r.text(); pv.innerHTML = head + (kind(f.path) === 'md' ? '<div class="md">' + md(t) + '</div>' : '<pre>' + esc(t) + '</pre>'); }
      catch (e) { pv.innerHTML = head + '<div class="empty"><p>' + esc(e.message) + '</p></div>'; }
    };
    $$('.tree button', sh).forEach(function (b) { b.onclick = function () { show(+b.dataset.i); }; });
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
  load();
})();
