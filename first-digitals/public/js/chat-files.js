/* First Digitals · files in Messages (client portal and admin): check, upload with progress, show in the chat */
(function () {
  'use strict';
  var MB = 1024 * 1024;
  var EXT = {
    image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'],
    video: ['mp4', 'mov', 'webm', 'm4v'],
    audio: ['mp3', 'm4a', 'wav', 'aac', 'ogg'],
    pdf: ['pdf'],
    doc: ['doc', 'docx', 'txt', 'rtf', 'odt'],
    sheet: ['xls', 'xlsx', 'csv', 'ods'],
    slides: ['ppt', 'pptx', 'key', 'odp'],
    zip: ['zip', 'rar', '7z'],
    design: ['psd', 'ai', 'eps', 'svg', 'fig', 'xd', 'indd']
  };
  var ACCEPT = Object.keys(EXT).map(function (k) { return EXT[k].map(function (e) { return '.' + e; }).join(','); }).join(',') + ',image/*,video/*,audio/*';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function extOf(name) { var m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,5})$/); return m ? m[1] : ''; }
  function kindOf(f) {
    var e = extOf(f.name), t = String(f.type || '');
    for (var k in EXT) if (EXT[k].indexOf(e) >= 0) return k;
    if (/^image\//.test(t)) return 'image';
    if (/^video\//.test(t)) return 'video';
    if (/^audio\//.test(t)) return 'audio';
    return '';
  }
  function size(n) { n = Number(n) || 0; return n >= MB ? (n / MB).toFixed(n >= 10 * MB ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function check(f) {
    var k = kindOf(f);
    if (!k) return 'This type of file cannot be sent. Try a photo, video, PDF, Word, Excel, PowerPoint, zip or audio file.';
    var max = k === 'video' ? 100 * MB : 10 * MB;
    if (f.size > max) return f.name + ' is ' + size(f.size) + '. ' + (k === 'video' ? 'Videos' : 'Files') + ' can be up to ' + (max / MB) + ' MB. For bigger files, share a Google Drive link.';
    if (!f.size) return f.name + ' is empty.';
    return '';
  }

  var IC = {
    image: '<path d="M4 5h16v14H4z"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-5 4 4 2.5-2.5L20 17"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    audio: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 15.5h1.2a1.3 1.3 0 0 0 0-2.6H8.5V17M13 12.9V17h1a2 2 0 0 0 0-4.1zM17.5 12.9H16V17M16 15h1.3"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M8.5 12.5h7M8.5 15.5h7M8.5 18.5h4"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
    slides: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8M7 12l3-3 2 2 4-4"/>',
    zip: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M10 4v1.5M10 7.5V9M10 11v1.5M9 14h2v3H9z"/>',
    design: '<path d="M12 19l7-7 3 3-7 7z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z"/><circle cx="11" cy="11" r="2"/>',
    clip: '<path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'
  };
  function icon(k, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || IC.doc) + '</svg>'; }

  // ---------- upload ----------
  function xhrPost(url, fd, headers, onProgress) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('POST', url); x.withCredentials = url.charAt(0) === '/';
      Object.keys(headers || {}).forEach(function (h) { x.setRequestHeader(h, headers[h]); });
      x.upload.onprogress = function (e) { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (_) {} if (x.status >= 200 && x.status < 300) resolve(j); else reject(new Error((j.error && (j.error.message || j.error)) || 'Upload failed (' + x.status + ').')); };
      x.onerror = function () { reject(new Error('Network problem while uploading. Please try again.')); };
      x.send(fd);
    });
  }
  // o: { signUrl, localUrl, onProgress(0..1) }
  async function upload(file, o) {
    var err = check(file); if (err) throw new Error(err);
    var k = kindOf(file), prog = o.onProgress || function () {};
    var sr = await fetch(o.signUrl, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } });
    var sign = await sr.json().catch(function () { return {}; });
    if (!sr.ok) throw new Error(sign.error || 'Uploads are not switched on yet.');
    var meta = { name: String(file.name || 'file').slice(0, 140), size: file.size, type: String(file.type || '').slice(0, 100), kind: k };
    if (sign.mode === 'cloudinary') {
      var rtype = k === 'image' && extOf(file.name) !== 'heic' && extOf(file.name) !== 'heif' ? 'image' : (k === 'video' || k === 'audio') ? 'video' : 'raw';
      var url = 'https://api.cloudinary.com/v1_1/' + sign.cloudName + '/' + rtype + '/upload';
      var base = function (fd) { fd.append('api_key', sign.apiKey); fd.append('timestamp', sign.timestamp); fd.append('folder', sign.folder); fd.append('signature', sign.signature); return fd; };
      var j;
      if (file.size > 20 * MB) {
        // big videos go up in 6 MB pieces (Cloudinary chunked upload)
        var CH = 6 * MB, uid = 'fdf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        for (var start = 0; start < file.size; start += CH) {
          var end = Math.min(start + CH, file.size), fd = base(new FormData());
          fd.append('file', file.slice(start, end), file.name);
          j = await xhrPost(url, fd, { 'X-Unique-Upload-Id': uid, 'Content-Range': 'bytes ' + start + '-' + (end - 1) + '/' + file.size }, function (l) { prog((start + l) / file.size); });
        }
      } else {
        var fd1 = base(new FormData()); fd1.append('file', file, file.name);
        j = await xhrPost(url, fd1, null, function (l, t) { prog(l / t); });
      }
      if (!j || !j.secure_url) throw new Error('Upload did not finish.');
      prog(1);
      meta.url = j.secure_url;
      return meta;
    }
    var fd2 = new FormData(); fd2.append('file', file, file.name);
    var r = await xhrPost(o.localUrl, fd2, null, function (l, t) { prog(l / t); });
    if (!r.url) throw new Error('Upload failed.');
    prog(1);
    meta.url = r.url;
    return meta;
  }

  // ---------- show a file inside a chat bubble ----------
  function thumb(url) { return /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url) ? url.replace('/image/upload/', '/image/upload/w_720,c_limit,q_auto,f_auto/') : url; }
  function bubble(f) {
    if (!f || !f.url) return '';
    var k = f.kind || kindOf({ name: f.name, type: f.type }) || 'doc', url = esc(f.url);
    if (k === 'image') return '<a class="fdf-img" href="' + url + '" target="_blank" rel="noopener" title="Open ' + esc(f.name) + '"><img src="' + esc(thumb(f.url)) + '" alt="' + esc(f.name) + '" loading="lazy" /></a>';
    if (k === 'video') return '<div class="fdf-vid"><video controls preload="metadata" playsinline src="' + url + '"></video><a class="fdf-meta" href="' + url + '" target="_blank" rel="noopener">' + esc(f.name) + ' · ' + size(f.size) + '</a></div>';
    var label = { pdf: 'PDF', doc: 'Document', sheet: 'Spreadsheet', slides: 'Presentation', zip: 'Zip file', design: 'Design file', audio: 'Audio' }[k] || 'File';
    return '<a class="fdf-file fdf-file--' + k + '" href="' + url + '" target="_blank" rel="noopener" download="' + esc(f.name) + '"><span class="fdf-file__ic">' + icon(k, 20) + '</span>' +
      '<span class="fdf-file__t"><strong>' + esc(f.name) + '</strong><small>' + label + ' · ' + size(f.size) + '</small></span><span class="fdf-file__dl" aria-hidden="true">' + icon('down', 17) + '</span></a>' +
      (k === 'audio' ? '<audio class="fdf-aud" controls preload="none" src="' + url + '"></audio>' : '');
  }
  // the chip above the composer while a file waits to be sent
  function chip(f, pct) {
    var k = kindOf(f);
    return '<div class="fdf-chip' + (pct != null ? ' is-up' : '') + '"><span class="fdf-chip__ic">' + icon(k, 18) + '</span><span class="fdf-chip__t"><strong>' + esc(f.name) + '</strong><small>' +
      (pct != null ? 'Uploading ' + Math.round(pct * 100) + '%' : size(f.size)) + '</small></span>' +
      (pct != null ? '<i class="fdf-chip__bar" style="width:' + Math.round(pct * 100) + '%"></i>' : '<button type="button" class="fdf-chip__x" data-fdf-remove aria-label="Remove file">&times;</button>') + '</div>';
  }
  function label(f) { var k = f && (f.kind || kindOf(f)); return k === 'image' ? 'Photo' : k === 'video' ? 'Video' : 'File'; }

  // Task 54: a clear attach menu: "Document" opens the file manager straight away (phones otherwise jump to the photo gallery)
  var DOC_ACCEPT = ['pdf', 'doc', 'sheet', 'slides', 'zip', 'design'].map(function (k) { return EXT[k].map(function (e) { return '.' + e; }).join(','); }).join(',') + ',.mp3,.m4a,.wav,.aac,.ogg' +
    ',application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv,application/zip';
  var MEDIA_ACCEPT = 'image/*,video/*,.heic,.heif,.mp4,.mov,.webm,.m4v';
  var openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey, true); } }
  function outside(e) { if (openMenu && !openMenu.contains(e.target) && !(openMenu._btn && openMenu._btn.contains(e.target))) closeMenu(); }
  function onKey(e) { if (e.key === 'Escape') { var b = openMenu && openMenu._btn; closeMenu(); if (b) b.focus(); } }
  // pick(button, onFile(file), {input}) -> shows the menu above the button; onFile gets a checked File (errors go to o.onError or alert)
  function pick(btn, onFile, o) {
    o = o || {};
    if (openMenu && openMenu._btn === btn) return closeMenu();
    closeMenu();
    var inp = o.input || document.createElement('input'); inp.type = 'file'; if (!o.input) { inp.hidden = true; document.body.appendChild(inp); }
    var go = function (acc) {
      closeMenu(); inp.accept = acc; inp.value = '';
      inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; var e = check(f); if (e) { (o.onError || alert)(e); return; } onFile(f); };
      inp.click();
    };
    var m = document.createElement('div'); m.className = 'fdf-menu'; m.setAttribute('role', 'menu'); m._btn = btn;
    m.innerHTML = '<button type="button" role="menuitem" data-k="doc"><span class="fdf-menu__ic fdf-menu__ic--doc">' + icon('doc', 19) + '</span><span><strong>Document</strong><small>PDF, Word, Excel, PowerPoint, zip · up to 10 MB</small></span></button>' +
      '<button type="button" role="menuitem" data-k="media"><span class="fdf-menu__ic fdf-menu__ic--media">' + icon('image', 19) + '</span><span><strong>Photo or video</strong><small>Photos up to 10 MB · videos up to 100 MB</small></span></button>';
    document.body.appendChild(m); openMenu = m;
    var r = btn.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8)), top = r.top - mh - 8; if (top < 8) top = r.bottom + 8;
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.querySelector('[data-k="doc"]').onclick = function () { go(DOC_ACCEPT); };
    m.querySelector('[data-k="media"]').onclick = function () { go(MEDIA_ACCEPT); };
    m.querySelector('button').focus();
    setTimeout(function () { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey, true); }, 0);
  }

  window.FDFiles = { ACCEPT: ACCEPT, DOC_ACCEPT: DOC_ACCEPT, kindOf: kindOf, check: check, size: size, upload: upload, bubble: bubble, chip: chip, icon: icon, label: label, pick: pick };
})();
