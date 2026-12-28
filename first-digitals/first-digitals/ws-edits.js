'use strict';
// AI video edits inside a workspace (Task 52).
// - Admin or a worker with edit access opens an "edit": clips + instructions (+ music, logo, references).
// - Full edit: the outside AI (workspace link + work key) reads the job, edits, uploads the finished MP4 to ai-edits/<id>/final/ → "Ready to review".
// - Quick automatic edit: built here from Cloudinary video transformations (order, trim, vertical/square/landscape with smart crop, logo, fades, mute, speed).
// - Files live in the normal workspace file list (versions, soft delete, downloads all work the same).
const crypto = require('crypto');

const STATUSES = ['waiting', 'working', 'review', 'changes', 'approved'];
const LABEL = { waiting: 'Waiting for the AI', working: 'Being edited', review: 'Ready to review', changes: 'Changes asked', approved: 'Approved' };
const FORMATS = {
  vertical: { w: 1080, h: 1920, label: 'Vertical 9:16 (Reels, TikTok, Shorts)' },
  square: { w: 1080, h: 1080, label: 'Square 1:1 (feed posts)' },
  landscape: { w: 1920, h: 1080, label: 'Landscape 16:9 (YouTube, website)' },
  any: { label: 'Let the AI choose' },
};
const SPEEDS = { '0.5': -50, '1': 0, '1.25': 25, '1.5': 50, '2': 100 };
const MAX_CLIPS = 12;

function clip(v, n) { return String(v == null ? '' : v).slice(0, n); }
const pre = (eid) => `ai-edits/${eid}/`;
const isVideo = (p) => /\.(mp4|mov|webm|mkv|m4v)$/i.test(p);
const isImage = (p) => /\.(png|jpe?g|webp|gif)$/i.test(p);
const natCmp = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const secs = (v) => { if (v === '' || v == null) return null; const s = String(v).trim(); const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(s); if (!m) return NaN; return (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]); };
const r2 = (n) => Math.round(n * 100) / 100;

// "https://res.cloudinary.com/<cloud>/video/upload/v123/fd-workspaces/<pid>/ai-edits/<eid>/clips/a__v1_xx.mp4" -> "fd-workspaces/.../a__v1_xx"
function publicIdOf(url, cloud) {
  const m = new RegExp(`^https://res\\.cloudinary\\.com/${cloud}/(video|image)/upload/(?:v\\d+/)?(fd-workspaces/[^?#]+)$`).exec(String(url || ''));
  if (!m) return null;
  return { type: m[1], id: m[2].replace(/\.[a-z0-9]{2,5}$/i, '') };
}
const layerId = (id) => id.replace(/\//g, ':');

// the Cloudinary transformation for a quick edit. clips: [{id, start, end, w, h}] in order
function buildRecipe(o) {
  const clips = o.clips; const fmt = FORMATS[o.format] && o.format !== 'any' ? o.format : 'original';
  let W; let H; let finalCrop = '';
  const landscapeSrc = clips.every((c) => (c.w || 16) > (c.h || 9));
  if (fmt === 'original') {
    const c0 = clips[0]; const w0 = c0.w || 1920; const h0 = c0.h || 1080; const k = Math.min(1, 1920 / Math.max(w0, h0));
    W = even(w0 * k); H = even(h0 * k);
  } else { W = FORMATS[fmt].w; H = FORMATS[fmt].h; }
  // Cloudinary allows one smart crop (g_auto) per video: one clip -> crop it directly; landscape clips going vertical/square -> join wide, then smart-crop the whole thing once
  let size; const multi = clips.length > 1;
  if (fmt === 'original') size = (i) => `w_${W},h_${H},${i === 0 ? 'c_fill' : 'c_pad,b_black'}`;
  else if (!multi) size = () => `w_${W},h_${H},c_fill,g_auto`;
  else if (fmt !== 'landscape' && landscapeSrc) { size = () => 'w_1920,h_1080,c_fill'; finalCrop = `w_${W},h_${H},c_fill,g_auto`; }
  else size = () => `w_${W},h_${H},c_fill`;
  const trim = (c) => [c.start != null ? `so_${r2(c.start)}` : '', c.end != null ? `eo_${r2(c.end)}` : ''].filter(Boolean).join(',');
  const parts = [size(0)];
  const t0 = trim(clips[0]); if (t0) parts.push(t0);
  clips.slice(1).forEach((c, i) => {
    const t = trim(c);
    parts.push(`l_video:${layerId(c.id)},fl_splice,${size(i + 1)}${t ? ',' + t : ''}`);
    parts.push('fl_layer_apply');
  });
  if (finalCrop) parts.push(finalCrop);
  if (o.logo) { const lw = even(Math.min(W, H) * 0.16); const m = even(Math.min(W, H) * 0.04); parts.push(`l_${layerId(o.logo)},g_north_east,w_${lw},x_${m},y_${m},o_90`); }
  const sp = SPEEDS[String(o.speed || '1')] || 0; if (sp) parts.push(`e_accelerate:${sp}`);
  if (o.fade) { parts.push('e_fade:500'); parts.push('e_fade:-500'); }
  if (o.mute) parts.push('ac_none');
  parts.push('q_auto');
  return { t: parts.join('/'), w: W, h: H, format: fmt };
}

module.exports = function mountEdits(app, c) {
  const { wrap, noStore, load, change, liveFiles, logAct, token, aiP, AIP, baseFor, AI_WHO, uploadMode, CLOUDINARY_CLOUD_NAME: CLOUD, CLOUDINARY_API_KEY: KEY, CLOUDINARY_API_SECRET: SECRET } = c;
  const fail = (res, e) => res.status(e.status || 400).json({ error: e.message || 'Something went wrong.' });
  const err = (m, status) => Object.assign(new Error(m), { status: status || 400 });
  const edits = (p) => (p.edits = Array.isArray(p.edits) ? p.edits : []);
  const findEdit = (p, eid) => { const j = edits(p).find((z) => z.id === eid); if (!j) throw err('That edit was not found.', 404); return j; };
  const say = (j, by, text, kind) => { j.thread = [...(j.thread || []), { at: new Date().toISOString(), by, text: clip(text, 4000), kind: kind || 'msg' }].slice(-200); j.updatedAt = new Date().toISOString(); };
  const filesOf = (p, eid, sub) => liveFiles(p).filter((f) => f.path.startsWith(pre(eid) + sub + '/')).sort((a, b) => natCmp(a.path, b.path));

  // ---------- login (admin + workers with edit access) ----------
  app.post('/api/ws/:id/edits', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const b = req.body || {}; const mode = b.mode === 'auto' ? 'auto' : 'ai';
    const brief = clip(b.brief, 6000).trim();
    if (mode === 'ai' && brief.length < 8) return res.status(400).json({ error: 'Tell the AI what you want: the story, the style, what to cut, music, captions, length.' });
    let out = null;
    try {
      out = await change(x.p.id, (p) => {
        const n = edits(p).length + 1;
        const j = { id: 'e' + token(9).replace(/[^a-zA-Z0-9]/g, '').slice(0, 9), title: clip(b.title, 100).trim() || `Video edit ${n}`, brief, format: FORMATS[b.format] ? b.format : 'any',
          length: clip(b.length, 60).trim(), mode, status: mode === 'ai' ? 'waiting' : 'working', createdBy: x.u.name, createdAt: new Date().toISOString(), thread: [] };
        say(j, x.u.name, mode === 'ai' ? 'Sent to the AI.' : 'Started a quick automatic edit.', 'event');
        p.edits = [j, ...edits(p)]; logAct(p, x.u.name, `New video edit: ${j.title}`);
        return j;
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true, edit: out, folder: pre(out.id) });
  }));

  app.patch('/api/ws/:id/edits/:eid', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const b = req.body || {}; let out = null;
    try {
      out = await change(x.p.id, (p) => {
        const j = findEdit(p, req.params.eid);
        if (b.title != null) j.title = clip(b.title, 100).trim() || j.title;
        if (b.brief != null) j.brief = clip(b.brief, 6000).trim();
        if (b.format != null && FORMATS[b.format]) j.format = b.format;
        if (b.length != null) j.length = clip(b.length, 60).trim();
        if (b.archived != null) { j.archived = !!b.archived; logAct(p, x.u.name, `${j.archived ? 'Archived' : 'Restored'} video edit: ${j.title}`); }
        if (b.status === 'approved') {
          if (x.l !== 'admin') throw err('Only the admin can approve the final video.', 403);
          if (!filesOf(p, j.id, 'final').some((f) => !f.pending && !f.error)) throw err('There is no finished video to approve yet.');
          j.status = 'approved'; say(j, x.u.name, 'Approved the video.', 'event'); logAct(p, x.u.name, `Approved video edit: ${j.title}`);
        } else if (b.status === 'changes') {
          const m = clip(b.message, 4000).trim(); if (m.length < 3) throw err('Say what should change.');
          j.status = 'changes'; j.mode = 'ai'; say(j, x.u.name, m, 'changes'); logAct(p, x.u.name, `Asked for changes: ${j.title}`);
        } else if (b.status === 'waiting') {
          j.status = 'waiting'; j.mode = 'ai'; say(j, x.u.name, clip(b.message, 4000).trim() || 'Sent to the AI.', b.message ? 'msg' : 'event'); logAct(p, x.u.name, `Sent to the AI: ${j.title}`);
        } else if (b.message != null) {
          const m = clip(b.message, 4000).trim(); if (!m) throw err('Write a message first.'); say(j, x.u.name, m, 'msg');
        }
        j.updatedAt = new Date().toISOString();
        return j;
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true, edit: out });
  }));

  // quick automatic edit (Cloudinary only)
  async function eager(pid, t) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const params = { eager: `${t}/mp4|${t}/fl_attachment/mp4`, eager_async: 'true', public_id: pid, timestamp, type: 'upload' };
    const signature = crypto.createHash('sha1').update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&') + SECRET).digest('hex');
    const body = new URLSearchParams({ ...params, api_key: KEY, signature });
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/video/explicit`, { method: 'POST', body, signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { ok: true } : { ok: false, error: (j.error && j.error.message) || 'Cloudinary said no (' + r.status + ').' };
    } catch (e) { return { ok: false, error: 'Cloudinary did not answer in time.' }; } finally { clearTimeout(tm); }
  }
  app.post('/api/ws/:id/edits/:eid/auto', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    if (uploadMode() !== 'cloudinary') return res.status(400).json({ error: 'Quick automatic edits use Cloudinary, so they work on the live site (not on this test server). Send it to your AI instead, or try on the live site.' });
    const b = req.body || {}; let j0;
    try { j0 = findEdit(x.p, req.params.eid); } catch (e) { return fail(res, e); }
    const avail = filesOf(x.p, j0.id, 'clips').filter((f) => isVideo(f.path));
    const pick = (Array.isArray(b.clips) ? b.clips : []).slice(0, MAX_CLIPS);
    if (!pick.length) return res.status(400).json({ error: 'Pick at least one clip.' });
    const clips = [];
    for (const cI of pick) {
      const f = avail.find((z) => z.path === cI.path); if (!f) return res.status(400).json({ error: 'One of the clips is no longer there. Refresh and try again.' });
      const pid = publicIdOf(f.url, CLOUD); if (!pid || pid.type !== 'video') return res.status(400).json({ error: `${f.path.split('/').pop()} cannot be edited automatically.` });
      const s = secs(cI.start); const e = secs(cI.end); const name = f.path.split('/').pop();
      if (Number.isNaN(s) || Number.isNaN(e)) return res.status(400).json({ error: `Write times like 5 or 1:20 for ${name}.` });
      if (s != null && e != null && e <= s) return res.status(400).json({ error: `For ${name}, the end must be after the start.` });
      if (f.dur && s != null && s >= f.dur) return res.status(400).json({ error: `${name} is only ${Math.floor(f.dur)} seconds long.` });
      clips.push({ id: pid.id, start: s, end: e != null && f.dur ? Math.min(e, f.dur) : e, w: f.w, h: f.h, name });
    }
    let logo = null;
    if (b.logo) {
      const lf = filesOf(x.p, j0.id, 'extras').find((z) => z.path === b.logo && isImage(z.path));
      const lp = lf && publicIdOf(lf.url, CLOUD); if (!lp || lp.type !== 'image') return res.status(400).json({ error: 'Pick a logo picture from this edit (PNG or JPG in Extras).' });
      logo = lp.id;
    }
    const rec = buildRecipe({ clips, format: b.format, logo, mute: !!b.mute, fade: !!b.fade, speed: b.speed });
    const ev = await eager(clips[0].id, rec.t);
    if (!ev.ok && /signature|api key|authoriz/i.test(ev.error || '')) return res.status(502).json({ error: 'Cloudinary refused the request: ' + ev.error });
    const url = `https://res.cloudinary.com/${CLOUD}/video/upload/${rec.t}/${clips[0].id}.mp4`;
    const dl = `https://res.cloudinary.com/${CLOUD}/video/upload/${rec.t}/fl_attachment/${clips[0].id}.mp4`;
    const summary = `${clips.length} clip${clips.length > 1 ? 's' : ''} · ${rec.format === 'original' ? 'original shape' : FORMATS[rec.format].label.split(' (')[0]}${logo ? ' · logo' : ''}${b.fade ? ' · fades' : ''}${b.mute ? ' · no sound' : ''}${SPEEDS[String(b.speed || '1')] ? ' · speed ' + b.speed + 'x' : ''}`;
    let out = null;
    try {
      out = await change(x.p.id, (p) => {
        const j = findEdit(p, j0.id);
        const n = filesOf(p, j.id, 'final').filter((f) => f.auto).length + 1;
        const rel = `${pre(j.id)}final/quick-edit-${n}.mp4`; const now = new Date().toISOString();
        p.folders = p.folders || []; ['ai-edits', `ai-edits/${j.id}`, `ai-edits/${j.id}/final`].forEach((d) => { if (!p.folders.includes(d)) p.folders.push(d); }); p.folders.sort(natCmp);
        const f = { id: 'f' + token(6).replace(/[^a-zA-Z0-9]/g, '').slice(0, 9), path: rel, ver: 1, note: 'Quick automatic edit: ' + summary, status: '', source: '', history: [], url, dl, auto: true, pending: true, recipe: { clips: clips.map((z) => ({ name: z.name, start: z.start, end: z.end })), format: rec.format, logo: !!logo, mute: !!b.mute, fade: !!b.fade, speed: String(b.speed || '1') }, size_kb: 0, mime: 'video/mp4', at: now, by: x.u.name, w: rec.w, h: rec.h };
        p.files = [...(p.files || []), f];
        if (j.status !== 'approved') j.status = 'working';
        say(j, x.u.name, `Quick automatic edit started (${summary}).${ev.ok ? '' : ' Note: ' + ev.error}`, 'event');
        logAct(p, x.u.name, `Started a quick automatic edit: ${j.title}`);
        return f;
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true, file: out, queued: ev.ok });
  }));

  // is a quick edit ready? (Cloudinary answers 423 while it is still working)
  async function probe(url) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(url, { method: 'HEAD', signal: ctl.signal });
      if (r.status === 200) return { ready: true, bytes: Number(r.headers.get('content-length')) || 0 };
      if (r.status === 423 || r.status === 420 || r.status >= 500) return { ready: false };
      return { error: r.headers.get('x-cld-error') || 'Cloudinary could not make this video (' + r.status + ').' };
    } catch (_) { return { ready: false }; } finally { clearTimeout(tm); }
  }
  app.get('/api/ws/:id/edits/:eid/check', noStore, wrap(async (req, res) => {
    const x = await load(req, res); if (!x) return;
    let j0; try { j0 = findEdit(x.p, req.params.eid); } catch (e) { return fail(res, e); }
    const pend = filesOf(x.p, j0.id, 'final').filter((f) => f.auto && f.pending);
    if (!pend.length) return res.json({ ok: true, pending: 0, changed: false });
    const results = await Promise.all(pend.map(async (f) => [f.id, await probe(f.url)]));
    const done = results.filter(([, r]) => r.ready || r.error);
    if (done.length) {
      await change(x.p.id, (p) => {
        const j = findEdit(p, j0.id);
        for (const [fid, r] of done) {
          const f = (p.files || []).find((z) => z.id === fid); if (!f || !f.pending) continue;
          f.pending = false;
          if (r.error) { f.error = clip(r.error, 300); say(j, 'Workspace', `The quick edit ${f.path.split('/').pop()} did not work: ${f.error}`, 'event'); } else { f.size_kb = Math.round(r.bytes / 1024); say(j, 'Workspace', `${f.path.split('/').pop()} is ready.`, 'event'); }
        }
        if (j.status === 'working' && !filesOf(p, j.id, 'final').some((f) => f.pending) && filesOf(p, j.id, 'final').some((f) => !f.error)) j.status = 'review';
      });
    }
    res.json({ ok: true, pending: pend.length - done.length, changed: done.length > 0 });
  }));

  // ---------- the outside AI: /w/<token>/api/edits (work key) ----------
  function jobForAI(p, j, base) {
    const fileOut = (f) => ({ path: f.path, url: f.url, size_kb: f.size_kb || 0, duration: f.dur || null, width: f.w || null, height: f.h || null, version: f.ver || 1, note: f.note || '', added_by: f.by || '' });
    return {
      id: j.id, title: j.title, status: j.status, status_label: LABEL[j.status], instructions: j.brief, format: j.format, format_label: FORMATS[j.format] ? FORMATS[j.format].label : '', target_length: j.length || '',
      created: j.createdAt, updated: j.updatedAt, by: j.createdBy,
      clips: filesOf(p, j.id, 'clips').map(fileOut), extras: filesOf(p, j.id, 'extras').map(fileOut),
      finished: filesOf(p, j.id, 'final').filter((f) => !f.error && !f.pending).map(fileOut),
      messages: (j.thread || []).map((m) => ({ at: m.at, by: m.by, text: m.text, kind: m.kind })),
      upload_finished_to: `${pre(j.id)}final/<name>.mp4`,
      tell_status: `POST ${base}api/edits/${j.id} {"status":"working","message":"..."}`,
    };
  }
  app.get(AIP('/edits'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const base = baseFor(req, `/w/${req.params.token}/`);
    const all = edits(p).filter((j) => !j.archived);
    const want = String(req.query.status || '');
    const list = (want === 'all' ? all : want ? all.filter((j) => j.status === want) : all.filter((j) => j.status !== 'approved'));
    res.json({ workspace: p.name, todo: all.filter((j) => j.status === 'waiting' || j.status === 'changes').map((j) => j.id),
      how: ['Pick a job whose status is "waiting" or "changes" (read every message: the newest "changes" message says what to fix).',
        `Tell the owner you started: POST ${base}api/edits/<id> {"status":"working","message":"Starting: plan ..."}`,
        'Download the clips (and extras: music, logo, references) from their url and edit following the instructions, format and target length.',
        `Upload the finished MP4 to ai-edits/<id>/final/<name>.mp4 (uploader.py or api/sign + api/files, header X-Workspace-Key). That marks the job "Ready to review" automatically. Same path again = a new version.`,
        `Optional: POST ${base}api/edits/<id> {"message":"what you did / questions"}. Max ${100} MB per video.`],
      jobs: list.map((j) => jobForAI(p, j, base)) });
  }));
  app.post(AIP('/edits/:eid'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const b = req.body || {}; let out = null;
    try {
      out = await change(p.id, (q) => {
        const j = findEdit(q, req.params.eid);
        if (j.archived) throw err('This edit was archived by the owner.');
        if (b.status != null) {
          if (!['working', 'review'].includes(b.status)) throw err('status must be "working" or "review" (the owner approves or asks for changes).');
          if (j.status === 'approved') throw err('This edit is already approved. Ask the owner before changing it.', 409);
          if (b.status === 'review' && !filesOf(q, j.id, 'final').length) throw err(`Upload the finished video to ${pre(j.id)}final/ first.`);
          j.status = b.status; logAct(q, AI_WHO, `${b.status === 'working' ? 'Started editing' : 'Finished'}: ${j.title}`);
        }
        const m = clip(b.message, 4000).trim();
        if (m) say(j, AI_WHO, m, 'msg'); else if (b.status) say(j, AI_WHO, b.status === 'working' ? 'Started editing.' : 'The video is ready to review.', 'event');
        if (!m && b.status == null) throw err('Send a status ("working" or "review") or a message.');
        return { id: j.id, status: j.status, status_label: LABEL[j.status] };
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true, edit: out });
  }));

  // called inside saveFile's store change: a finished video landed in ai-edits/<id>/final/
  function afterSave(p, rel, who) {
    const m = /^ai-edits\/([A-Za-z0-9]+)\/final\/[^/]+$/.exec(rel); if (!m || !isVideo(rel)) return;
    const j = edits(p).find((z) => z.id === m[1]); if (!j || j.archived) return;
    j.status = 'review';
    say(j, who, `Delivered ${rel.split('/').pop()}. Ready to review.`, 'event');
  }
  return { afterSave };
};
module.exports._t = { buildRecipe, publicIdOf, secs, FORMATS, LABEL, STATUSES };
