/* First Digitals Admin: Large File Upload Helper (v1)
 * Runs entirely in the owner's browser. No external libraries, no network calls of its own.
 *  - prepareForUpload(file, { maxVideoMB, maxImageMB }) : returns the file unchanged when it fits,
 *    otherwise opens a dialog offering to compress it below the limit while keeping quality high.
 *  - cloudinaryUpload(file, cfg, onProgress) : sends files to Cloudinary, switching to chunked
 *    upload (20 MB parts) for large files so uploads up to 200 MB work on plans that allow them.
 */
(function () {
  'use strict';

  const MB = 1024 * 1024;
  const fmtMB = (bytes) => (bytes / MB).toFixed(1) + ' MB';
  const fmtTime = (sec) => {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? `${m} min ${s ? s + ' sec' : ''}`.trim() : `${s} sec`;
  };

  // ------------------------------------------------------------
  // Dialog UI
  // ------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('fdMediaStyles')) return;
    const st = document.createElement('style');
    st.id = 'fdMediaStyles';
    st.textContent = `
      .fdm-overlay { position: fixed; inset: 0; z-index: 200000; display: grid; place-items: center;
        background: rgba(6, 3, 3, .72); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
        font-family: Inter, system-ui, sans-serif; padding: 20px; }
      .fdm-box { width: min(520px, 100%); background: #140909; color: #f4eeec; border-radius: 18px;
        border: 1px solid rgba(255,255,255,.1); box-shadow: 0 30px 80px -20px rgba(0,0,0,.8); padding: 26px; }
      .fdm-box h3 { margin: 0 0 8px; font-size: 19px; font-weight: 600; }
      .fdm-box p { margin: 0 0 12px; font-size: 13.5px; line-height: 1.6; color: rgba(244,238,236,.74); }
      .fdm-box p strong { color: #fff; }
      .fdm-opts { display: flex; flex-direction: column; gap: 8px; margin: 14px 0 6px; }
      .fdm-opt { display: flex; gap: 10px; align-items: flex-start; padding: 11px 12px; border-radius: 12px;
        border: 1px solid rgba(255,255,255,.1); cursor: pointer; font-size: 13px; line-height: 1.45; }
      .fdm-opt:has(input:checked) { border-color: #ff2d1e; background: rgba(255,45,30,.08); }
      .fdm-opt input { margin-top: 3px; accent-color: #ff2d1e; }
      .fdm-opt small { display: block; color: rgba(244,238,236,.6); font-size: 12px; }
      .fdm-actions { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; margin-top: 18px; }
      .fdm-btn { border: 0; border-radius: 999px; padding: 11px 18px; font: 600 13px Inter, system-ui, sans-serif;
        cursor: pointer; transition: transform .12s ease; }
      .fdm-btn:active { transform: scale(.95); }
      .fdm-btn--primary { color: #fff; background: linear-gradient(135deg, #7e1410, #c81e1e, #ff2d1e); }
      .fdm-btn--ghost { color: #f4eeec; background: rgba(255,255,255,.08); }
      .fdm-bar { height: 8px; border-radius: 99px; background: rgba(255,255,255,.08); overflow: hidden; margin: 14px 0 8px; }
      .fdm-bar span { display: block; height: 100%; width: 0%; background: linear-gradient(90deg, #7e1410, #c81e1e, #ff2d1e);
        transition: width .25s ease; }
      .fdm-meta { font-size: 12px; color: rgba(244,238,236,.6); }
      .fdm-preview { width: 100%; max-height: 120px; object-fit: contain; border-radius: 10px; background: #000; margin-top: 10px; }
    `;
    document.head.appendChild(st);
  }

  function openDialog(html) {
    injectStyles();
    const ov = document.createElement('div');
    ov.className = 'fdm-overlay';
    ov.innerHTML = `<div class="fdm-box" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(ov);
    return ov;
  }

  // ------------------------------------------------------------
  // Probing
  // ------------------------------------------------------------
  function probeVideo(file) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      const url = URL.createObjectURL(file);
      const done = (info) => { URL.revokeObjectURL(url); resolve(info); };
      const timer = setTimeout(() => done(null), 15000);
      v.preload = 'metadata';
      v.muted = true;
      v.onloadedmetadata = () => {
        clearTimeout(timer);
        done({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
      };
      v.onerror = () => { clearTimeout(timer); done(null); };
      v.src = url;
    });
  }

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    const list = [
      'video/mp4;codecs=avc1.640028,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    for (const m of list) {
      try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) {}
    }
    return '';
  }

  function canCompressVideo() {
    return typeof MediaRecorder !== 'undefined' && !!pickRecorderMime() &&
      !!HTMLCanvasElement.prototype.captureStream;
  }

  // ------------------------------------------------------------
  // Video compression (real time re encode at a calculated bitrate)
  // ------------------------------------------------------------
  function compressVideo(file, targetMB, opts = {}) {
    const { onProgress, isCancelled, maxLongSide = 1920 } = opts;
    return new Promise(async (resolve, reject) => {
      const info = await probeVideo(file);
      if (!info || !isFinite(info.duration) || info.duration <= 0) {
        reject(new Error('Could not read this video in the browser. Try exporting it as MP4 (H.264) first.'));
        return;
      }
      const mime = pickRecorderMime();
      const isMp4 = /mp4/.test(mime);

      // Bitrate budget: aim for 92% of target to leave room for container overhead
      const audioBps = 128000;
      const totalBps = (targetMB * 0.92 * 8 * MB) / info.duration;
      const videoBps = Math.max(500000, Math.min(14000000, Math.floor(totalBps - audioBps)));

      // Keep resolution up to 1080p (long side 1920); downscale only larger sources like 4K
      const scale = Math.min(1, maxLongSide / Math.max(info.width || 1, info.height || 1));
      const outW = Math.max(2, Math.round((info.width * scale) / 2) * 2);
      const outH = Math.max(2, Math.round((info.height * scale) / 2) * 2);

      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.src = url;
      v.playsInline = true;
      v.preload = 'auto';
      v.crossOrigin = 'anonymous';

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { alpha: false });

      let audioCtx = null;
      let finished = false;
      const cleanup = () => {
        finished = true;
        try { v.pause(); } catch (_) {}
        URL.revokeObjectURL(url);
        if (audioCtx) audioCtx.close().catch(() => {});
      };

      try {
        await new Promise((res, rej) => {
          v.onloadeddata = res;
          v.onerror = () => rej(new Error('This video format cannot be decoded by your browser.'));
        });

        const canvasStream = canvas.captureStream(30);
        const tracks = [...canvasStream.getVideoTracks()];

        // Route audio silently (owner does not hear playback) into the recording
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            audioCtx = new AC();
            const src = audioCtx.createMediaElementSource(v);
            const dest = audioCtx.createMediaStreamDestination();
            src.connect(dest);
            dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
          }
        } catch (_) { /* video without audio support: continue silently */ }

        const rec = new MediaRecorder(new MediaStream(tracks), {
          mimeType: mime,
          videoBitsPerSecond: videoBps,
          audioBitsPerSecond: audioBps
        });
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = () => {
          const cancelled = typeof isCancelled === 'function' && isCancelled();
          cleanup();
          if (cancelled) { reject(new Error('Compression cancelled.')); return; }
          const type = isMp4 ? 'video/mp4' : 'video/webm';
          const base = file.name.replace(/\.[^.]+$/, '') || 'video';
          const out = new File(chunks, `${base}-compressed.${isMp4 ? 'mp4' : 'webm'}`, { type });
          resolve(out);
        };

        const draw = () => {
          if (finished) return;
          ctx.drawImage(v, 0, 0, outW, outH);
          if (typeof isCancelled === 'function' && isCancelled()) {
            if (rec.state !== 'inactive') rec.stop();
            return;
          }
          if (typeof onProgress === 'function') {
            onProgress(Math.min(99, Math.round((v.currentTime / info.duration) * 100)), v.currentTime, info.duration);
          }
          if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw);
          else requestAnimationFrame(draw);
        };

        v.onended = () => {
          ctx.drawImage(v, 0, 0, outW, outH);
          setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 120);
        };

        rec.start(1000);
        if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
        await v.play();
        draw();
      } catch (err) {
        cleanup();
        reject(err);
      }
    });
  }

  // ------------------------------------------------------------
  // Image compression (WebP keeps transparency, steps quality down until it fits)
  // ------------------------------------------------------------
  async function compressImage(file, targetMB) {
    if (/gif|svg/i.test(file.type)) throw new Error('GIF and SVG files cannot be compressed here. Please reduce them before uploading.');
    const bmp = await createImageBitmap(file);
    let maxSide = Math.min(4096, Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const supportsWebp = document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
    const type = supportsWebp ? 'image/webp' : 'image/jpeg';
    for (let pass = 0; pass < 8; pass++) {
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      for (const q of [0.92, 0.86, 0.8, 0.72]) {
        const blob = await new Promise((r) => canvas.toBlob(r, type, q));
        if (blob && blob.size <= targetMB * 0.95 * MB) {
          const base = file.name.replace(/\.[^.]+$/, '') || 'image';
          return new File([blob], `${base}.${type === 'image/webp' ? 'webp' : 'jpg'}`, { type });
        }
      }
      maxSide = Math.round(maxSide * 0.8);
    }
    throw new Error('Could not compress this image below the limit.');
  }

  // ------------------------------------------------------------
  // Main entry: offer compression when a file is above the limit
  // ------------------------------------------------------------
  async function prepareForUpload(file, limits = {}) {
    const isVideo = /^video\//.test(file.type);
    const isImage = /^image\//.test(file.type);
    const maxMB = isVideo ? (limits.maxVideoMB || 100) : (limits.maxImageMB || 10);
    if (!file || file.size <= maxMB * MB || (!isVideo && !isImage)) return file;

    if (isImage) {
      return new Promise((resolve, reject) => {
        const ov = openDialog(`
          <h3>Image is larger than ${maxMB} MB</h3>
          <p>This image is <strong>${fmtMB(file.size)}</strong>. Your media storage accepts images up to <strong>${maxMB} MB</strong>.</p>
          <p>Compress it automatically? It keeps full visual quality for the website (up to 4096 px wide).</p>
          <div class="fdm-actions">
            <button class="fdm-btn fdm-btn--ghost" data-act="cancel" type="button">Cancel</button>
            <button class="fdm-btn fdm-btn--primary" data-act="go" type="button">Compress &amp; upload</button>
          </div>`);
        ov.querySelector('[data-act="cancel"]').onclick = () => { ov.remove(); reject(new Error('Upload cancelled.')); };
        ov.querySelector('[data-act="go"]').onclick = async () => {
          ov.querySelector('.fdm-box').innerHTML = '<h3>Compressing image…</h3><p>One moment.</p>';
          try { const out = await compressImage(file, maxMB); ov.remove(); resolve(out); }
          catch (err) { ov.remove(); reject(err); }
        };
      });
    }

    // Video
    const info = await probeVideo(file);
    const duration = info && isFinite(info.duration) ? info.duration : 0;
    const supported = canCompressVideo();
    const target = Math.max(10, Math.floor(maxMB * 0.95));
    const estBps = duration ? Math.min(14000000, (target * 0.92 * 8 * MB) / duration - 128000) : 0;
    const estMbps = estBps > 0 ? (estBps / 1e6).toFixed(1) : '?';
    const qualityNote = estBps >= 5000000
      ? 'Excellent: near original quality at 1080p.'
      : estBps >= 2500000
        ? 'Very good: sharp 1080p, ideal for web playback.'
        : estBps >= 1200000
          ? 'Good: clean for web, slight softness in fast motion.'
          : 'This video is long, so quality will drop noticeably. A YouTube, Vimeo or Google Drive link is recommended instead.';

    return new Promise((resolve, reject) => {
      const ov = openDialog(`
        <h3>Video is larger than ${maxMB} MB</h3>
        <p>This video is <strong>${fmtMB(file.size)}</strong>${duration ? ` and <strong>${fmtTime(duration)}</strong> long` : ''}. Your media storage accepts videos up to <strong>${maxMB} MB</strong>.</p>
        ${supported ? `
        <div class="fdm-opts">
          <label class="fdm-opt"><input type="radio" name="fdmq" value="1920" checked />
            <span><strong>Compress to under ${target} MB (recommended)</strong>
            <small>Keeps up to 1080p at about ${estMbps} Mbps. ${qualityNote}</small></span></label>
          <label class="fdm-opt"><input type="radio" name="fdmq" value="1280" />
            <span><strong>Compress to 720p</strong>
            <small>Smaller frame, more detail per pixel. Good for short clips with lots of motion.</small></span></label>
        </div>
        <p class="fdm-meta">Compression happens in this browser tab and takes about as long as the video (${duration ? fmtTime(duration) : 'its full length'}). Keep this tab open and visible until it finishes.</p>
        ` : `<p>Your browser cannot compress video. Please use Chrome or Edge, export a smaller file, or paste a YouTube, Vimeo or Google Drive link instead.</p>`}
        <div class="fdm-actions">
          <button class="fdm-btn fdm-btn--ghost" data-act="cancel" type="button">Cancel</button>
          ${supported ? '<button class="fdm-btn fdm-btn--primary" data-act="go" type="button">Compress &amp; upload</button>' : ''}
        </div>`);

      ov.querySelector('[data-act="cancel"]').onclick = () => { ov.remove(); reject(new Error('Upload cancelled.')); };
      const goBtn = ov.querySelector('[data-act="go"]');
      if (!goBtn) return;
      goBtn.onclick = async () => {
        const longSide = Number((ov.querySelector('input[name="fdmq"]:checked') || {}).value || 1920);
        let cancelled = false;
        const startedAt = performance.now();
        ov.querySelector('.fdm-box').innerHTML = `
          <h3>Compressing video…</h3>
          <p>Keep this tab open and visible. The upload starts automatically when compression is done.</p>
          <div class="fdm-bar"><span id="fdmBar"></span></div>
          <div class="fdm-meta" id="fdmMeta">Starting…</div>
          <div class="fdm-actions"><button class="fdm-btn fdm-btn--ghost" data-act="stop" type="button">Cancel</button></div>`;
        ov.querySelector('[data-act="stop"]').onclick = () => { cancelled = true; };
        const bar = ov.querySelector('#fdmBar');
        const meta = ov.querySelector('#fdmMeta');
        try {
          const out = await compressVideo(file, target, {
            maxLongSide: longSide,
            isCancelled: () => cancelled,
            onProgress: (pct, cur, dur) => {
              bar.style.width = pct + '%';
              const elapsed = (performance.now() - startedAt) / 1000;
              const remain = cur > 0 ? (elapsed / cur) * (dur - cur) : dur;
              meta.textContent = `${pct}% · about ${fmtTime(remain)} left`;
            }
          });
          if (out.size > maxMB * MB) {
            ov.remove();
            reject(new Error(`Compressed file is still ${fmtMB(out.size)}. Try the 720p option or paste a video link.`));
            return;
          }
          bar.style.width = '100%';
          meta.textContent = `Done: ${fmtMB(file.size)} → ${fmtMB(out.size)}. Uploading…`;
          setTimeout(() => ov.remove(), 700);
          resolve(out);
        } catch (err) {
          ov.remove();
          reject(err);
        }
      };
    });
  }

  // ------------------------------------------------------------
  // Cloudinary upload (single request for small files, 20 MB chunks for large files)
  // ------------------------------------------------------------
  function postToCloudinary(endpoint, fd, headers, onUploadProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint);
      Object.keys(headers || {}).forEach((h) => xhr.setRequestHeader(h, headers[h]));
      if (xhr.upload && onUploadProgress) {
        xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) onUploadProgress(ev.loaded); };
      }
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch (_) {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error((data.error && data.error.message) || `Cloudinary error (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Network error reaching Cloudinary. Check your internet connection.'));
      xhr.send(fd);
    });
  }

  async function cloudinaryUpload(file, cfg, onProgress) {
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/auto/upload`;
    const baseFields = (fd) => {
      fd.append('api_key', cfg.apiKey);
      fd.append('timestamp', String(cfg.timestamp));
      fd.append('folder', cfg.folder);
      fd.append('signature', cfg.signature);
    };
    const report = (loaded) => {
      if (typeof onProgress === 'function') onProgress(Math.min(100, Math.round((loaded / file.size) * 100)));
    };

    const CHUNK = 20 * MB;
    if (file.size <= CHUNK) {
      const fd = new FormData();
      fd.append('file', file);
      baseFields(fd);
      return postToCloudinary(endpoint, fd, null, report);
    }

    const uploadId = 'fd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    let result = null;
    for (let start = 0; start < file.size; start += CHUNK) {
      const end = Math.min(start + CHUNK, file.size);
      const fd = new FormData();
      fd.append('file', file.slice(start, end), file.name);
      baseFields(fd);
      result = await postToCloudinary(endpoint, fd, {
        'X-Unique-Upload-Id': uploadId,
        'Content-Range': `bytes ${start}-${end - 1}/${file.size}`
      }, (loaded) => report(start + loaded));
    }
    return result;
  }

  window.FDMedia = { prepareForUpload, compressVideo, compressImage, cloudinaryUpload, canCompressVideo };
})();
