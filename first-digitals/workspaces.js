'use strict';
// Workspaces: project homes the admin builds (files in folders, versions, players, a manifest), shared only with the workers the admin picks.
// - Admin: everything. A shared worker: "view" (watch, open, copy links) or "edit" (also add files, notes, narration).
// - Optional private AI link (/w/<token>/): read-only, for another tool to fetch manifest.json and files by URL. Off = gone; "new link" kills the old one.
// - Big files go straight from the browser to Cloudinary (signed here); on a local server they are saved in /uploads/ws/.
// - Every file keeps its old versions; deleting only moves it to "Deleted" (it can be restored).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const EXT_KIND = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
  video: ['mp4', 'mov', 'webm', 'mkv', 'm4v'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'],
  text: ['html', 'htm', 'py', 'js', 'css', 'json', 'md', 'txt', 'csv', 'srt', 'vtt', 'xml', 'yml', 'yaml', 'nojekyll'],
};
const TEXT_TYPES = { html: 'text/html', htm: 'text/html', json: 'application/json', md: 'text/markdown', txt: 'text/plain', py: 'text/x-python', js: 'text/javascript', css: 'text/css', csv: 'text/csv', srt: 'text/plain', vtt: 'text/vtt', xml: 'application/xml', yml: 'text/yaml', yaml: 'text/yaml', nojekyll: 'text/plain' };
const LIMIT_MB = { image: 10, video: 100, audio: 100, raw: 10 }; // Cloudinary Free

const STATUSES = ['', 'approved', 'rejected', 'never-use'];
const STATUS_LABEL = { approved: 'Approved', rejected: 'Rejected (do not use)', 'never-use': 'Never use (watermark / rights)' };

function extOf(p) { const b = String(p || '').split('/').pop(); if (b === '.nojekyll') return 'nojekyll'; const m = /\.([a-z0-9]{1,6})$/i.exec(b); return m ? m[1].toLowerCase() : ''; }
function groupOf(p) { const e = extOf(p); for (const k of Object.keys(EXT_KIND)) if (EXT_KIND[k].includes(e)) return k; return 'other'; }
function cloudType(p) { const g = groupOf(p); return g === 'image' && extOf(p) !== 'svg' ? 'image' : (g === 'video' || g === 'audio') ? 'video' : 'raw'; }
function limitFor(p) { const t = cloudType(p); return t === 'image' ? LIMIT_MB.image : t === 'video' ? (groupOf(p) === 'audio' ? LIMIT_MB.audio : LIMIT_MB.video) : LIMIT_MB.raw; }

// a clean relative path: folders and a file name, no "..", no leading slash
function cleanPath(p, isFolder) {
  const parts = String(p || '').replace(/\\/g, '/').split('/').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const x of parts) {
    if (x === '.' || x === '..') return '';
    const c = x.replace(/[^\w.\- +()&,'@]/g, '-').replace(/\s+/g, ' ').slice(0, 120);
    if (!c || /^\.+$/.test(c)) return '';
    out.push(c);
  }
  if (!out.length || out.length > 8) return '';
  const r = out.join('/');
  if (!isFolder && !/\.[a-z0-9]{1,6}$/i.test(r) && r.split('/').pop() !== '.nojekyll') return '';
  return r;
}
function folderOf(p) { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
function nameOf(p) { return p.split('/').pop(); }

// what a file is, for manifest.json "kind"
function kindOf(p) {
  const f = folderOf(p); const n = nameOf(p).toLowerCase(); const g = groupOf(p);
  if (f.startsWith('mp4') && g === 'video') return /full/.test(n) ? 'mp4-full' : /scene\s*-?\d/.test(n) ? 'mp4-scene' : 'mp4';
  if (f.startsWith('frames')) return g === 'image' ? (extOf(p) === 'png' ? 'frame-png' : 'frame-web') : 'frame-other';
  if (f.startsWith('audio')) return /scene\s*-?\d/.test(n) ? 'narration' : g === 'audio' ? 'music-sfx' : 'audio-other';
  if (f.startsWith('pics/downloaded')) return 'pic-candidate';
  if (f.startsWith('pics')) return 'pic';
  if (f.startsWith('project')) return extOf(p) === 'py' ? 'builder' : /html?/.test(extOf(p)) ? 'player' : 'project';
  return g;
}

function sceneNo(p) { const m = /scene\s*-?_?(\d{1,2})/i.exec(p); return m ? Number(m[1]) : 0; }
function natCmp(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }
function token(n) { return crypto.randomBytes(n || 18).toString('base64url'); }
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function clip(v, n) { return String(v == null ? '' : v).slice(0, n); }

// ---------- data ----------
function normWs(x) {
  x = x && typeof x === 'object' ? x : {};
  return { projects: Array.isArray(x.projects) ? x.projects.filter((p) => p && p.id) : [], learn: Array.isArray(x.learn) ? x.learn : [] };
}
function W(s) { if (!s.workspaces || typeof s.workspaces !== 'object') s.workspaces = normWs(); if (!Array.isArray(s.workspaces.projects)) s.workspaces.projects = []; return s.workspaces; }

const SAME_SCRIPT = {
  name: 'THE SAME SCRIPT',
  subtitle: 'Two-video Vox-style explainer · Nigerian history and the 2027 case for Peter Obi',
  disclaimer: 'Persuasive opinion, not verified news. This explainer argues one side and includes honest counter-arguments. Check facts with official sources before sharing.',
  versions: [
    { key: 'A', name: 'Dark Kinetic', style: '1st style', desc: 'Black ground, huge popping words, count-ups, animated bars and chips timed to the voice. Complete 8-scene player (about 5:50).' },
    { key: 'B', name: 'Vox Collage', style: '2nd style', desc: 'Torn paper, halftone photocopy photos, cream/kraft/newsprint grounds, tape, pins, red string. Shifting mini-scene frames, approved, then hand-animated.' },
  ],
  folders: ['mp4', 'frames', 'frames/scene1', 'frames/scene2', 'frames/scene3', 'frames/scene4', 'frames/scene5', 'frames/scene6', 'frames/scene7', 'frames/scene8', 'audio', 'pics', 'pics/user-supplied', 'pics/downloaded-candidates', 'project'],
  folderNotes: {
    mp4: 'Full renders (A-full.mp4, B-full.mp4) and one MP4 per scene (A-scene1.mp4 … B-scene8.mp4). 1920×1080, 30 fps, H.264 + AAC, voice first, music/SFX bed under it.',
    frames: 'Version B frames: PNG masters 1920×1080 and JPG web 1280 px, one folder per scene.',
    audio: 'Narration scene-1.mp3 … scene-8.mp3, plus every music/SFX bed. Keep the three "vox 5+" beds. The first synth bed was rejected: mark it Rejected, do not use it.',
    'pics/user-supplied': 'Your original pictures, with clear names.',
    'pics/downloaded-candidates': 'Downloaded photos with source notes. Watermarked stock (Getty etc.) must be marked "Never use" and is never used in the edit.',
    project: 'HTML players and the Python builders (build_miniscenes_v5.py, scene2_part.py …), so every frame can be rebuilt. An uploaded watch-a.html, watch-b.html or a-scene4.html replaces the built-in one.',
  },
  scenes: [
    { n: 1, title: 'Hook', start: '0:00', end: '0:38', dur: 38, outline: 'Nigeria has run the same script for 25 years; 2023 almost broke it. Peter Obi (Onitsha, Anambra governor 8 years, 3rd place) is back on the NDC ticket against Tinubu. Can he break the script?' },
    { n: 2, title: 'Arc', start: '0:38', end: '1:12', dur: 34, outline: '1960 independence; 1999 democracy; PDP 1999–2015, then APC since 2015. Every 4 years a page is re-read; Obi is trying to break the loop.' },
    { n: 3, title: 'Numbers', start: '1:12', end: '1:55', dur: 43, outline: 'Turnout about 27% (1 in 4 voted, 4 in 5 gave up). Tinubu 8.8M / 36.6%, Atiku 7.0M / 29.1%, Obi 6.1M / 25.4%, third place. And yet…' },
    { n: 4, title: 'Third Way', start: '1:55', end: '2:45', dur: 50, outline: 'Obi won Lagos and Abuja (the capital), 11 of 36 states, Anambra by a runaway record. PEPC dismissed the petition 6 Sep 2023; Supreme Court upheld Tinubu 26 Oct 2023. Lost formally, but the pattern is shifting.' },
    { n: 5, title: 'Why Now', start: '2:45', end: '3:35', dur: 50, outline: 'Jul 2025 ADC alliance; 31 Dec 2025 LP → ADC; 2 May 2026 resigns ADC, joins NDC; 29 May 2026 ratified, running mate Kwankwaso; 21 Aug 2026 Onitsha launch; 4 Dec 2026 Obasanjo endorsement.' },
    { n: 6, title: 'The Case', start: '3:35', end: '4:35', dur: 60, outline: 'Anambra record 2006–2014; Obidients / Village Movement; pledges (+10,000 MW in 4 years, double health insurance, health ≥10%, half of 30,000 PHCs working, MSMEs, 35M hungry); Kwankwaso ticket for the north.' },
    { n: 7, title: 'The Other Ledger', start: '4:35', end: '5:20', dur: 45, outline: 'Lost 2019 (as VP candidate) and 2023; PDP → LP → ADC → NDC party-hopping criticism; the movement is South / youth / urban-heavy; nothing guarantees a win.' },
    { n: 8, title: 'The Question', start: '5:20', end: '5:50', dur: 30, outline: 'Not "Obi will win": the ballot is the only referee. The 6.1M third-place wave is a trend. Stop writing the same script.' },
  ],
  pictures: ['Tinubu portrait', 'Inked finger', 'Ballot boxes', 'Supreme Court', 'Nigeria map', 'SE roundabout (city unconfirmed: generic label)', 'National Assembly', 'Abuja mosque aerial', 'Lagos waterfront', 'Classroom', 'Obi studio hero', 'Obi laughing, sunglasses', 'Obi stage mic', 'Market woman', 'NYSC register', 'INEC counting (crop the watermark)', 'Obidatti 2023 march ("2023 LP ticket")', 'Obasanjo', 'Kwankwaso (red-white cap)', 'Atiku (blue cap)'],
  checklist: [
    { id: 'a-full', label: 'Version A full MP4', path: 'mp4/A-full.mp4' },
    { id: 'b-full', label: 'Version B full MP4', path: 'mp4/B-full.mp4' },
  ],
};
// Version A scene lengths from the brief (38/34/43/50/50/60/35/40)
[38, 34, 43, 50, 50, 60, 35, 40].forEach((d, i) => { SAME_SCRIPT.scenes[i].dur = d; });

function newProject(kind, name, by) {
  const now = new Date().toISOString();
  const base = { id: 'ws' + token(6).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase(), createdAt: now, updatedAt: now, by: by || 'admin', files: [], share: { workers: {} }, link: { token: '', on: false, at: '' }, activity: [] };
  if (kind === 'same-script') {
    const t = JSON.parse(JSON.stringify(SAME_SCRIPT));
    t.scenes.forEach((s) => { s.narration = ''; s.locked = false; });
    return { ...base, template: 'same-script', ...t, name: clip(name, 80) || t.name, checklist: undefined };
  }
  return { ...base, template: 'blank', name: clip(name, 80) || 'New workspace', subtitle: '', disclaimer: '', versions: [], folders: ['files'], folderNotes: {}, scenes: [], pictures: [] };
}
function liveFiles(p) { return (p.files || []).filter((f) => !f.deleted); }
function fileAt(p, rel) { return liveFiles(p).find((f) => f.path === rel); }
function logAct(p, who, text) { p.activity = [{ at: new Date().toISOString(), who, text: clip(text, 200) }, ...(p.activity || [])].slice(0, 80); p.updatedAt = new Date().toISOString(); }

// ---------- what the players need ----------
function playData(p) {
  const files = liveFiles(p).filter((f) => f.status !== 'rejected' && f.status !== 'never-use');
  const by = (re) => files.filter((f) => re.test(f.path));
  const sceneMp4 = (v) => { const o = {}; by(new RegExp('^mp4/' + v + '[-_ ]?scene', 'i')).forEach((f) => { const n = sceneNo(f.path); if (n) o[n] = f.url; }); return o; };
  const full = (v) => { const f = by(new RegExp('^mp4/' + v + '[-_ ]?full\\.', 'i'))[0]; return f ? f.url : ''; };
  const audio = {}; by(/^audio\/[^/]*scene/i).filter((f) => groupOf(f.path) === 'audio').forEach((f) => { const n = sceneNo(f.path); if (n && !audio[n]) audio[n] = f.url; });
  const frames = {};
  for (let n = 1; n <= 12; n++) {
    const list = by(new RegExp('^frames/scene' + n + '/', 'i')).filter((f) => groupOf(f.path) === 'image');
    const best = {};
    list.forEach((f) => { const key = nameOf(f.path).replace(/\.[a-z0-9]+$/i, '').replace(/[-_ ](web|1280|master|1920)$/i, ''); const isWeb = extOf(f.path) !== 'png'; if (!best[key] || (isWeb && extOf(best[key].path) === 'png')) best[key] = f; });
    const arr = Object.keys(best).sort(natCmp).map((k) => best[k].url);
    if (arr.length) frames[n] = arr;
  }
  return {
    name: p.name, subtitle: p.subtitle || '', disclaimer: p.disclaimer || '',
    versions: p.versions || [], scenes: (p.scenes || []).map((s) => ({ n: s.n, title: s.title, start: s.start, end: s.end, dur: Number(s.dur) || 30, outline: s.outline || '', narration: s.narration || '' })),
    A: { full: full('A'), scenes: sceneMp4('A') }, B: { full: full('B'), scenes: sceneMp4('B') }, audio, frames,
  };
}

// ---------- the project website (index, players, manifest, README) ----------
const PAGE_CSS = `*{box-sizing:border-box}html,body{margin:0}body{font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0707;color:#f5efec;line-height:1.5}a{color:inherit}
.sk{position:absolute;left:-999px;top:8px;background:#fff;color:#000;padding:8px 12px;border-radius:8px;z-index:9}.sk:focus{left:8px}
:focus-visible{outline:3px solid #ffb4a8;outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;
function jsonForScript(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }

function pageIndex(p, d, rel) {
  const has = (v) => d[v].full || Object.keys(d[v].scenes).length;
  const bFrames = Object.keys(d.frames).length;
  const card = (v) => {
    const ver = (d.versions || []).find((x) => x.key === v) || { key: v, name: 'Version ' + v, style: '', desc: '' };
    const href = rel + (v === 'A' ? 'project/watch-a.html' : 'project/watch-b.html');
    const st = v === 'A' ? (d.A.full ? 'Full MP4 ready' : has('A') ? Object.keys(d.A.scenes).length + ' scene MP4s' : 'Player (voice + kinetic words)') : (d.B.full ? 'Full MP4 ready' : bFrames ? 'Frames for ' + bFrames + ' of ' + d.scenes.length + ' scenes' : 'Frames coming');
    return `<a class="card card--${v}" href="${href}"><div class="card__art" aria-hidden="true">${v === 'A' ? '<b>SAME</b><b class="r">SCRIPT</b><i></i><i></i><i></i>' : '<span class="tp tp1"></span><span class="tp tp2"></span><b>THE SAME<br>SCRIPT</b><em>2027</em>'}</div><div class="card__b"><p class="card__k">Version ${esc(v)} · ${esc(ver.style)}</p><h2>${esc(ver.name)}</h2><p>${esc(ver.desc)}</p><p class="chip">${esc(st)}</p><span class="go">Watch ${v === 'A' ? 'Version A' : 'Version B'} →</span></div></a>`;
  };
  const rows = d.scenes.map((s) => `<tr><th scope="row">${s.n}</th><td>${esc(s.start)}–${esc(s.end)}</td><td><b>${esc(s.title)}</b><br><span>${esc(s.outline)}</span></td><td>${d.audio[s.n] ? '✓' : '—'}</td><td>${(d.frames[s.n] || []).length || '—'}</td><td>${d.A.scenes[s.n] ? 'A ' : ''}${d.B.scenes[s.n] ? 'B' : ''}${!d.A.scenes[s.n] && !d.B.scenes[s.n] ? '—' : ''}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(d.name)}</title><style>${PAGE_CSS}
.wrap{max-width:1120px;margin:0 auto;padding:40px 20px 60px}header h1{font-size:clamp(40px,8vw,92px);line-height:.92;letter-spacing:-.03em;margin:0 0 12px;font-weight:900;text-transform:uppercase}header p{color:#cdbfba;max-width:720px;margin:0;font-size:17px}
.dis{margin:22px 0 0;padding:12px 16px;border:1px solid #6b2a22;background:#2a0f0c;border-radius:12px;color:#ffd9d2;font-size:14px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:22px;margin:36px 0}
.card{display:flex;flex-direction:column;border-radius:20px;overflow:hidden;text-decoration:none;border:1px solid rgba(255,255,255,.12);transition:transform .2s}.card:hover{transform:translateY(-3px)}
.card__art{position:relative;aspect-ratio:16/9;display:flex;align-items:center;justify-content:center;flex-direction:column;overflow:hidden}
.card--A .card__art{background:#000}.card--A b{font-size:54px;font-weight:900;letter-spacing:-.02em;line-height:.95}.card--A b.r{color:#ff3b2f}.card--A i{position:absolute;bottom:18px;height:10px;border-radius:4px;background:#ff3b2f;left:24px}.card--A i:nth-of-type(1){width:36%;bottom:46px;background:#666}.card--A i:nth-of-type(2){width:28%;bottom:32px;background:#999}.card--A i:nth-of-type(3){width:25%}
.card--B .card__art{background:radial-gradient(circle at 30% 30%,#efe3c8,#d8c39a);color:#141010}.card--B b{font-family:Georgia,serif;font-size:42px;line-height:1;background:#fff8e6;padding:10px 18px;transform:rotate(-3deg);box-shadow:4px 6px 0 rgba(0,0,0,.25)}.card--B em{position:absolute;right:26px;bottom:20px;font-style:normal;font-weight:900;color:#c81e1e;font-size:34px;transform:rotate(8deg);border:4px solid #c81e1e;padding:0 10px;border-radius:6px}
.tp{position:absolute;width:90px;height:26px;background:rgba(255,240,180,.75)}.tp1{top:22px;left:30px;transform:rotate(-14deg)}.tp2{bottom:30px;left:44%;transform:rotate(10deg)}
.card__b{padding:20px 22px 24px;background:#140c0b;flex:1;display:flex;flex-direction:column;gap:6px}.card__b h2{margin:0;font-size:26px}.card__b p{margin:0;color:#cdbfba}.card__k{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#ff8e84!important;font-weight:700}
.chip{display:inline-block;align-self:flex-start;margin-top:8px!important;padding:4px 10px;border-radius:99px;background:rgba(255,255,255,.08);color:#f5efec!important;font-size:13px}.go{margin-top:auto;padding-top:12px;font-weight:700}
h2.s{font-size:22px;margin:10px 0 12px}.tbl{overflow:auto;border:1px solid rgba(255,255,255,.12);border-radius:14px}table{border-collapse:collapse;width:100%;min-width:640px;font-size:14px}th,td{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);text-align:left;vertical-align:top}thead th{background:#1a100f;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#cdbfba}td span{color:#bfb1ac}
footer{margin-top:28px;color:#9d8f8a;font-size:13px;display:flex;gap:16px;flex-wrap:wrap}</style></head><body><a class="sk" href="#main">Skip to content</a><main id="main" class="wrap"><header><h1>${esc(d.name)}</h1><p>${esc(d.subtitle)}</p>${d.disclaimer ? `<p class="dis" role="note"><b>Disclaimer:</b> ${esc(d.disclaimer)}</p>` : ''}</header>
<section class="cards" aria-label="The two versions">${card('A')}${card('B')}</section>
${d.scenes.length ? `<section aria-labelledby="sg"><h2 class="s" id="sg">Scene guide</h2><div class="tbl"><table><thead><tr><th scope="col">#</th><th scope="col">Time</th><th scope="col">Scene</th><th scope="col">Voice</th><th scope="col">B frames</th><th scope="col">Scene MP4</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : ''}
<footer><a href="${rel}manifest.json">manifest.json</a><a href="${rel}project/a-scene4.html">Version A · Scene 4 preview</a><a href="${rel}README-GITHUB.md">README-GITHUB.md</a><span>Built in First Digitals Workspaces</span></footer></main></body></html>`;
}

function pagePlayerA(p, d, rel, only) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(d.name)} · Version A${only ? ' · Scene ' + only : ''}</title><style>${PAGE_CSS}
body{background:#000}.top{display:flex;align-items:center;gap:14px;padding:14px 18px;flex-wrap:wrap}.top a{color:#bbb;text-decoration:none;font-size:14px}.top h1{font-size:16px;margin:0;font-weight:800;letter-spacing:.02em}.top h1 em{font-style:normal;color:#ff3b2f}
.stage{position:relative;width:min(100vw,calc((100vh - 170px)*16/9));aspect-ratio:16/9;margin:0 auto;background:#000;overflow:hidden;border-top:1px solid #1a1a1a;border-bottom:1px solid #1a1a1a}
.stage video{width:100%;height:100%;display:block;background:#000}
.kin{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;padding:6%;text-align:center}
.w{font-weight:900;letter-spacing:-.03em;line-height:.95;font-size:clamp(28px,8.5vw,132px);animation:pop .38s cubic-bezier(.2,1.6,.4,1) both;text-transform:uppercase}.w.hot{color:#ff3b2f}.w.num{font-variant-numeric:tabular-nums}
@keyframes pop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}
.sc{position:absolute;left:4%;top:5%;font-size:clamp(11px,1.3vw,16px);letter-spacing:.18em;text-transform:uppercase;color:#888;font-weight:700}.sc b{color:#ff3b2f}
.sub{position:absolute;left:6%;right:6%;bottom:7%;color:#9a9a9a;font-size:clamp(12px,1.4vw,18px);text-align:center}
.bars{position:absolute;left:8%;right:8%;bottom:16%;display:grid;gap:8px}.bar{height:clamp(8px,1.4vw,18px);border-radius:6px;background:#333;transform-origin:left;animation:grow 1.2s ease-out both}.bar:last-child{background:#ff3b2f}@keyframes grow{from{transform:scaleX(0)}}
.ctl{display:flex;align-items:center;gap:10px;padding:12px 18px;flex-wrap:wrap;justify-content:center}button{font:inherit;font-weight:700;color:#fff;background:#1d1d1d;border:1px solid #333;border-radius:99px;padding:9px 16px;cursor:pointer}button[aria-pressed=true],button.on{background:#ff3b2f;border-color:#ff3b2f}
.bar2{flex:1 1 260px;max-width:620px;height:8px;background:#222;border-radius:99px;overflow:hidden;cursor:pointer}.bar2 i{display:block;height:100%;width:0;background:#ff3b2f}
.chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;padding:0 18px 22px}.chips button{padding:6px 12px;font-size:13px}.t{font-variant-numeric:tabular-nums;color:#aaa;font-size:13px;min-width:90px;text-align:center}
.note{color:#777;font-size:12.5px;text-align:center;padding:0 16px 18px;max-width:760px;margin:0 auto}</style></head><body>
<div class="top"><a href="${rel}index.html">← Home</a><h1>${esc(d.name)} · <em>Version A</em> Dark Kinetic${only ? ' · Scene ' + only : ''}</h1></div>
<main><div class="stage" id="stage" aria-live="off"></div>
<div class="ctl"><button id="play" aria-label="Play">▶ Play</button><button id="prev" aria-label="Previous scene">⏮</button><button id="next" aria-label="Next scene">⏭</button><div class="bar2" id="seek" role="slider" aria-label="Scene progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><i id="fill"></i></div><span class="t" id="time">0:00</span></div>
<div class="chips" id="chips" role="tablist" aria-label="Scenes"></div>
<p class="note" id="note"></p></main>
<audio id="au" preload="auto"></audio>
<script>const D=${jsonForScript(d)};const ONLY=${only ? Number(only) : 0};
(function(){var st=document.getElementById('stage'),au=document.getElementById('au'),pb=document.getElementById('play'),fill=document.getElementById('fill'),tm=document.getElementById('time'),seek=document.getElementById('seek'),chips=document.getElementById('chips'),note=document.getElementById('note');
var scenes=D.scenes.filter(function(s){return !ONLY||s.n===ONLY});if(!scenes.length)scenes=[{n:ONLY||1,title:'Scene',dur:30,outline:'',narration:''}];
var cur=0,playing=false,t0=0,off=0,raf=0,lastChunk=-1,vid=null;
function fmt(s){s=Math.max(0,Math.floor(s));return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
function chunks(text){var w=String(text||'').replace(/\\s+/g,' ').trim().split(' ').filter(Boolean),out=[],buf=[];w.forEach(function(x){buf.push(x);var end=/[.!?,;:—]$/.test(x)||/\\d/.test(x)||buf.length>=3;if(end){out.push(buf.join(' '));buf=[]}});if(buf.length)out.push(buf.join(' '));return out}
function full(){return D.A.full}
function build(){chips.innerHTML=scenes.map(function(s,i){return '<button role="tab" aria-selected="'+(i===cur)+'" class="'+(i===cur?'on':'')+'" data-i="'+i+'">'+s.n+' · '+esc(s.title)+'</button>'}).join('');chips.querySelectorAll('button').forEach(function(b){b.onclick=function(){go(+b.dataset.i,playing)}})}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function dur(){var s=scenes[cur];return (au.src&&isFinite(au.duration)&&au.duration>0)?au.duration:s.dur}
function now(){return au.src&&!au.paused||au.src&&au.currentTime>0?au.currentTime:(playing?(performance.now()-t0)/1000:off)}
function stopAll(){playing=false;cancelAnimationFrame(raf);try{au.pause()}catch(e){}if(vid){try{vid.pause()}catch(e){}}pb.textContent='▶ Play';pb.setAttribute('aria-label','Play')}
function go(i,auto){stopAll();cur=Math.max(0,Math.min(scenes.length-1,i));off=0;lastChunk=-1;build();var s=scenes[cur];
 var mp4=(full()&&!ONLY)?'':(D.A.scenes[s.n]||'');
 if(full()&&!ONLY){st.innerHTML='<video id="v" controls playsinline preload="metadata" src="'+esc(full())+'"></video>';vid=st.querySelector('video');var start=0;for(var k=0;k<cur;k++)start+=scenes[k].dur;vid.addEventListener('loadedmetadata',function(){vid.currentTime=start},{once:true});note.textContent='Full Version A MP4. Scene buttons jump to each scene.';if(auto)vid.play().catch(function(){});return}
 if(mp4){st.innerHTML='<video controls playsinline preload="metadata" src="'+esc(mp4)+'"></video>';vid=st.querySelector('video');note.textContent='Scene '+s.n+' MP4.';if(auto)vid.play().catch(function(){});vid.onended=function(){if(cur<scenes.length-1)go(cur+1,true)};return}
 vid=null;au.removeAttribute('src');if(D.audio[s.n]){au.src=D.audio[s.n]}au.load&&au.load();
 st.innerHTML='<div class="sc">Scene <b>'+s.n+'</b> · '+esc(s.title)+'</div><div class="kin" id="kin"></div><div class="sub" id="sub"></div>';
 note.textContent=(D.audio[s.n]?'':'No narration audio uploaded for this scene yet. ')+(s.narration?'':'Narration words not added yet: showing the scene title. Paste the exact words in the workspace Script tab.');
 frame(0);if(auto)play()}
function play(){if(vid){vid.play();return}playing=true;pb.textContent='❚❚ Pause';pb.setAttribute('aria-label','Pause');if(au.src){au.play().catch(function(){});}else{t0=performance.now()-off*1000}loop()}
function pause(){off=now();stopAll()}
function frame(t){var s=scenes[cur],d=dur(),kin=document.getElementById('kin');if(!kin)return;var c=chunks(s.narration);fill.style.width=Math.min(100,t/d*100)+'%';seek.setAttribute('aria-valuenow',Math.round(t/d*100));tm.textContent=fmt(t)+' / '+fmt(d);
 if(!c.length){if(lastChunk!==0){lastChunk=0;kin.innerHTML='<div class="w">'+esc(s.title)+'</div>';document.getElementById('sub').textContent=s.outline}return}
 var total=c.reduce(function(a,x){return a+x.length+6},0),acc=0,idx=0;for(var i=0;i<c.length;i++){acc+=c[i].length+6;if(acc/total*d>=t){idx=i;break}idx=i}
 if(idx!==lastChunk){lastChunk=idx;var x=c[idx],m=/(\\d[\\d.,]*)(\\s*)(%|M|m|MW|million|k)?/.exec(x),hot=/\\d|%|!|\\?/.test(x)||/^[A-Z]{3,}/.test(x);kin.innerHTML='<div class="w'+(hot?' hot':'')+(m?' num':'')+'">'+esc(x)+'</div>';if(m){count(kin.firstChild,x,m)}
  if(/%/.test(x)&&s.narration.split('%').length>3){bars(s.narration)}document.getElementById('sub').textContent=''}}
function count(el,x,m){var target=parseFloat(m[1].replace(/,/g,''));if(!isFinite(target)||target>100000)return;var dec=(m[1].split('.')[1]||'').length,st0=performance.now();(function tick(){var k=Math.min(1,(performance.now()-st0)/650),v=(target*k).toFixed(dec);el.textContent=x.replace(m[1],v);if(k<1)requestAnimationFrame(tick)})()}
function bars(text){if(document.querySelector('.bars'))return;var nums=(text.match(/(\\d+(?:\\.\\d+)?)\\s*%/g)||[]).map(parseFloat).filter(function(n){return n<=100}).slice(0,4);if(nums.length<2)return;var mx=Math.max.apply(null,nums),b=document.createElement('div');b.className='bars';b.setAttribute('aria-hidden','true');b.innerHTML=nums.map(function(n,i){return '<div class="bar" style="width:'+(n/mx*100)+'%;animation-delay:'+(i*.25)+'s"></div>'}).join('');st.appendChild(b)}
function loop(){var t=now();frame(t);if(t>=dur()-.05&&(!au.src||au.ended)){if(cur<scenes.length-1){go(cur+1,true)}else{stopAll()}return}raf=requestAnimationFrame(loop)}
pb.onclick=function(){if(vid){vid.paused?vid.play():vid.pause();return}playing?pause():play()};
document.getElementById('prev').onclick=function(){go(cur-1,playing)};document.getElementById('next').onclick=function(){go(cur+1,playing)};
seek.onclick=function(e){var r=seek.getBoundingClientRect(),k=(e.clientX-r.left)/r.width,t=k*dur();if(au.src){au.currentTime=t}else{off=t;t0=performance.now()-t*1000}lastChunk=-1;frame(t)};
seek.onkeydown=function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){var t=Math.max(0,now()+(e.key==='ArrowRight'?5:-5));if(au.src)au.currentTime=t;else{off=t;t0=performance.now()-t*1000}lastChunk=-1;frame(t);e.preventDefault()}};
au.onended=function(){if(cur<scenes.length-1)go(cur+1,true);else stopAll()};
document.addEventListener('keydown',function(e){if(e.target.closest('button,[role=slider]'))return;if(e.code==='Space'){e.preventDefault();pb.click()}});
go(0,false)})();</script></body></html>`;
}

function pagePlayerB(p, d, rel) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(d.name)} · Version B</title><style>${PAGE_CSS}
body{background:#1b1512}.top{display:flex;align-items:center;gap:14px;padding:14px 18px;flex-wrap:wrap}.top a{color:#d9c9b4;text-decoration:none;font-size:14px}.top h1{font-size:16px;margin:0;font-weight:800}.top h1 em{font-style:normal;color:#ffb199}
.tabs{display:flex;gap:6px;flex-wrap:wrap;padding:0 18px 12px;justify-content:center}.tabs button{font:inherit;font-size:13px;font-weight:700;padding:7px 12px;border-radius:8px;border:1px solid #4a3c33;background:#2a211c;color:#efe3d3;cursor:pointer}.tabs button[aria-selected=true]{background:#efe3c8;color:#1b1512;border-color:#efe3c8}.tabs button .n{opacity:.6;font-weight:600}
.stage{position:relative;width:min(100vw,calc((100vh - 200px)*16/9));aspect-ratio:16/9;margin:0 auto;overflow:hidden;background:#d8c39a}
.stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:center;will-change:transform}
.stage .push{animation:push var(--d,6s) linear both}@keyframes push{from{transform:scale(1)}to{transform:scale(1.08)}}
.flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}.flash.go{animation:fl .22s ease-out}@keyframes fl{0%{opacity:.9}100%{opacity:0}}
.cap{position:absolute;left:50%;bottom:5%;transform:translateX(-50%);max-width:86%;background:rgba(10,8,6,.82);color:#fff;padding:8px 14px;border-radius:6px;font-size:clamp(13px,1.8vw,24px);font-weight:600;text-align:center;line-height:1.3}
.empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;padding:8%;color:#2a1f18;background:repeating-linear-gradient(0deg,#efe3c8,#efe3c8 26px,#e3d4b4 27px)}.empty b{font-family:Georgia,serif;font-size:clamp(22px,4vw,54px);background:#fff8e6;padding:8px 16px;transform:rotate(-2deg);box-shadow:4px 5px 0 rgba(0,0,0,.2)}.empty p{max-width:640px;margin-top:18px;font-size:clamp(12px,1.5vw,17px)}
.stage video{position:absolute;inset:0;width:100%;height:100%;background:#000}
.ctl{display:flex;align-items:center;gap:10px;padding:12px 18px;flex-wrap:wrap;justify-content:center}.ctl button{font:inherit;font-weight:700;color:#1b1512;background:#efe3c8;border:0;border-radius:99px;padding:9px 16px;cursor:pointer}.ctl button.ghost{background:transparent;color:#efe3c8;border:1px solid #6b5a4c}.ctl button[aria-pressed=true]{background:#ffb199;color:#1b1512;border-color:#ffb199}
.bar{flex:1 1 260px;max-width:620px;height:8px;background:#3a2e27;border-radius:99px;overflow:hidden;cursor:pointer}.bar i{display:block;height:100%;width:0;background:#ffb199}.t{font-variant-numeric:tabular-nums;color:#d9c9b4;font-size:13px;min-width:96px;text-align:center}
.note{color:#b8a48f;font-size:12.5px;text-align:center;padding:0 16px 18px;max-width:760px;margin:0 auto}</style></head><body>
<div class="top"><a href="${rel}index.html">← Home</a><h1>${esc(d.name)} · <em>Version B</em> Vox Collage</h1></div>
<div class="tabs" id="tabs" role="tablist" aria-label="Scenes"></div>
<main><div class="stage" id="stage"></div>
<div class="ctl"><button id="play">▶ Play</button><button class="ghost" id="pf" aria-label="Previous frame">◀ Frame</button><button class="ghost" id="nf" aria-label="Next frame">Frame ▶</button><button class="ghost" id="cc" aria-pressed="true">Captions</button><button class="ghost" id="mp" hidden aria-pressed="false">Scene MP4</button><div class="bar" id="seek" role="slider" tabindex="0" aria-label="Scene progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="fill"></i></div><span class="t" id="time">0:00</span></div>
<p class="note" id="note"></p></main><audio id="au" preload="auto"></audio>
<script>const D=${jsonForScript(d)};
(function(){var st=document.getElementById('stage'),tabs=document.getElementById('tabs'),au=document.getElementById('au'),pb=document.getElementById('play'),fill=document.getElementById('fill'),tm=document.getElementById('time'),seek=document.getElementById('seek'),note=document.getElementById('note'),cc=document.getElementById('cc'),mp=document.getElementById('mp');
var cur=0,playing=false,t0=0,off=0,raf=0,lastF=-1,lastC=-1,caps=true,useMp4=false;var S=D.scenes.length?D.scenes:[{n:1,title:'Scene 1',dur:30,outline:'',narration:''}];
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function fmt(s){s=Math.max(0,Math.floor(s));return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
function sc(){return S[cur]}function fr(){return D.frames[sc().n]||[]}
function lines(){var t=String(sc().narration||'').trim();if(!t)return[];var L=t.split(/\\n+/).map(function(x){return x.trim()}).filter(Boolean);if(L.length<2)L=t.match(/[^.!?]+[.!?]*["”’]?/g).map(function(x){return x.trim()}).filter(Boolean);return L}
function dur(){return (au.src&&isFinite(au.duration)&&au.duration>0)?au.duration:sc().dur}
function now(){return au.src?au.currentTime:(playing?(performance.now()-t0)/1000:off)}
function tabsDraw(){tabs.innerHTML=S.map(function(s,i){var n=(D.frames[s.n]||[]).length;return '<button role="tab" aria-selected="'+(i===cur)+'" data-i="'+i+'">Scene '+s.n+' <span class="n">· '+(n?n+' frames':'coming')+'</span></button>'}).join('');tabs.querySelectorAll('button').forEach(function(b){b.onclick=function(){go(+b.dataset.i,playing)}})}
function stop(){playing=false;cancelAnimationFrame(raf);try{au.pause()}catch(e){}var v=st.querySelector('video');if(v)v.pause();pb.textContent='▶ Play'}
function go(i,auto){stop();cur=Math.max(0,Math.min(S.length-1,i));off=0;lastF=-1;lastC=-1;tabsDraw();var s=sc(),mp4=D.B.scenes[s.n];mp.hidden=!mp4;mp.setAttribute('aria-pressed',String(useMp4&&!!mp4));
 if(useMp4&&mp4){st.innerHTML='<video controls playsinline src="'+esc(mp4)+'"></video>';note.textContent='Scene '+s.n+' MP4.';if(auto)st.querySelector('video').play().catch(function(){});return}
 au.removeAttribute('src');if(D.audio[s.n])au.src=D.audio[s.n];au.load&&au.load();
 if(!fr().length){st.innerHTML='<div class="empty"><b>Scene '+s.n+': '+esc(s.title)+'</b><p>'+esc(s.outline)+'</p><p><i>Frames for this scene are not uploaded yet.</i></p></div><div class="cap" id="cap" hidden></div>'}
 else{st.innerHTML='<img id="i1" alt=""><img id="i2" alt="" style="opacity:0"><div class="flash" id="fl"></div><div class="cap" id="cap" hidden></div>'}
 note.textContent=(D.audio[s.n]?'Voice: scene-'+s.n+'.mp3. ':'No narration audio for this scene yet. ')+(s.narration?'':'Captions appear once the exact narration is pasted in the workspace.');
 draw(0);if(auto)play()}
function play(){var v=st.querySelector('video');if(v){v.play();return}playing=true;pb.textContent='❚❚ Pause';if(au.src)au.play().catch(function(){});else t0=performance.now()-off*1000;loop()}
function pause(){off=now();stop()}
function draw(t){var d=dur(),F=fr(),L=lines();fill.style.width=Math.min(100,t/d*100)+'%';seek.setAttribute('aria-valuenow',Math.round(t/d*100));tm.textContent=fmt(t)+' / '+fmt(d);
 if(F.length){var per=d/F.length,fi=Math.min(F.length-1,Math.floor(t/per));if(fi!==lastF){var a=document.getElementById(lastF%2===0?'i2':'i1'),b=document.getElementById(lastF%2===0?'i1':'i2');lastF=fi;a.src=F[fi];a.alt='Scene '+sc().n+', frame '+(fi+1)+' of '+F.length;a.style.opacity=1;b.style.opacity=0;a.classList.remove('push');void a.offsetWidth;a.style.setProperty('--d',per+'s');a.classList.add('push');var fl=document.getElementById('fl');fl.classList.remove('go');void fl.offsetWidth;fl.classList.add('go');if(F[fi+1]){var pre=new Image();pre.src=F[fi+1]}}}
 var cap=document.getElementById('cap');if(!cap)return;if(!caps||!L.length){cap.hidden=true;return}
 var ci;if(F.length&&L.length===F.length){ci=Math.min(L.length-1,Math.floor(t/(d/L.length)))}else{var tot=L.reduce(function(a,x){return a+x.length},0),acc=0;ci=L.length-1;for(var i=0;i<L.length;i++){acc+=L[i].length;if(acc/tot*d>=t){ci=i;break}}}
 if(ci!==lastC){lastC=ci;cap.textContent=L[ci];cap.hidden=false}}
function loop(){var t=now();draw(t);if(t>=dur()-.05&&(!au.src||au.ended)){if(cur<S.length-1)go(cur+1,true);else stop();return}raf=requestAnimationFrame(loop)}
function jump(t){t=Math.max(0,Math.min(dur(),t));if(au.src)au.currentTime=t;else{off=t;t0=performance.now()-t*1000}lastF=-1;lastC=-1;draw(t)}
pb.onclick=function(){var v=st.querySelector('video');if(v){v.paused?v.play():v.pause();return}playing?pause():play()};
document.getElementById('pf').onclick=function(){var F=fr();if(!F.length)return;var per=dur()/F.length;jump((Math.max(0,lastF-1))*per+.01)};
document.getElementById('nf').onclick=function(){var F=fr();if(!F.length)return;var per=dur()/F.length;jump(Math.min(F.length-1,lastF+1)*per+.01)};
cc.onclick=function(){caps=!caps;cc.setAttribute('aria-pressed',String(caps));lastC=-1;draw(now())};
mp.onclick=function(){useMp4=!useMp4;go(cur,false)};
seek.onclick=function(e){var r=seek.getBoundingClientRect();jump((e.clientX-r.left)/r.width*dur())};
seek.onkeydown=function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){jump(now()+(e.key==='ArrowRight'?5:-5));e.preventDefault()}};
au.onended=function(){if(cur<S.length-1)go(cur+1,true);else stop()};
document.addEventListener('keydown',function(e){if(e.target.closest('button,[role=slider]'))return;if(e.code==='Space'){e.preventDefault();pb.click()}});
go(0,false)})();</script></body></html>`;
}

function readme(p, base) {
  return `# ${p.name} — deploy guide

This folder is the project website: \`index.html\`, the players in \`project/\`, and \`manifest.json\`.
Big files (MP4s, frames, audio, pictures) stay in First Digitals Workspaces (Cloudinary); the pages and the
manifest point at them by full URL, so the site works on any static host.

## GitHub Pages
1. Create a repository (public), or use an existing one.
2. Upload the CONTENTS of this folder to the repository root (index.html must be at the root). Include \`.nojekyll\`.
3. Settings → Pages → Build and deployment → Source: "Deploy from a branch" → Branch: \`main\` / \`(root)\` → Save.
4. Wait 1–2 minutes. Your site is at \`https://<user>.github.io/<repo>/\`.

## Live copy
${base ? `The always-up-to-date copy is at ${base} (manifest: ${base}manifest.json).` : 'Turn on the AI link in the workspace Share tab to get a live copy URL.'}

No build step, no external libraries.
`;
}

function manifest(p, base) {
  const files = liveFiles(p).slice().sort((a, b) => natCmp(a.path, b.path)).map((f) => ({
    path: f.path, url: base + f.path.split('/').map(encodeURIComponent).join('/'), direct: f.url, kind: kindOf(f.path), size_kb: f.size_kb || 0,
    note: f.note || '', version: f.ver || 1, status: f.status || '', ...(f.source ? { source: f.source } : {}), updated: (f.at || '').slice(0, 10),
  }));
  const has = (x) => !!fileAt(p, x);
  return {
    project: p.name + (p.template === 'same-script' ? ' — two-video Vox explainer' : ''),
    updated: (p.updatedAt || new Date().toISOString()).slice(0, 10),
    base_url: base,
    files,
    mp4_full: { A: 'mp4/A-full.mp4', B: 'mp4/B-full.mp4' },
    mp4_full_ready: { A: has('mp4/A-full.mp4'), B: has('mp4/B-full.mp4') },
    site: 'index.html',
    pages: ['index.html', 'project/watch-a.html', 'project/a-scene4.html', 'project/watch-b.html', 'README-GITHUB.md'],
    folders: p.folders || [],
    scenes: (p.scenes || []).map((s) => ({ n: s.n, title: s.title, start: s.start, end: s.end, dur: s.dur, narration_ready: !!(s.narration || '').trim() })),
    rules: { never_use: files.filter((f) => f.status === 'never-use').map((f) => f.path), rejected: files.filter((f) => f.status === 'rejected').map((f) => f.path) },
    disclaimer: p.disclaimer || '',
    ai: { guide: base + 'AI-README.md', write_enabled: !!(p.link && p.link.write), api: base + 'api/', training_videos: { api: base + 'api/learn', note: 'Example videos from the owner to learn the First Digitals editing style. Study them before editing; POST what you learnt to api/learn/<id>.' },
      video_edits: { api: base + 'api/edits', waiting: (p.edits || []).filter((j) => !j.archived && (j.status === 'waiting' || j.status === 'changes')).length, note: 'Video edit jobs from the owner (clips + instructions). Needs the work key. See AI-README.md → Video edit jobs.', resources: base + 'api/resources?q=<words>&kind=image|video|audio', suggest: 'POST ' + base + 'api/edits/<id>/suggest' } },
  };
}

// built-in pages; an uploaded file with the same path wins (except manifest.json, always generated)
// prefix: the site root as an absolute path (live) or null (zip: relative links)
function builtIn(p, rel, base, prefix) {
  const d = playData(p); const up = prefix == null ? '../' : prefix; const top = prefix == null ? '' : prefix;
  if (rel === '' || rel === 'index.html') return { type: 'text/html', body: pageIndex(p, d, top) };
  if (rel === 'project/watch-a.html') return { type: 'text/html', body: pagePlayerA(p, d, up, 0) };
  if (rel === 'project/a-scene4.html') return { type: 'text/html', body: pagePlayerA(p, d, up, 4) };
  if (rel === 'project/watch-b.html') return { type: 'text/html', body: pagePlayerB(p, d, up) };
  if (rel === 'README-GITHUB.md') return { type: 'text/markdown', body: readme(p, base) };
  if (rel === 'AI-README.md') return { type: 'text/markdown', body: aiReadme(p, base) };
  if (rel === '.nojekyll') return { type: 'text/plain', body: '' };
  return null;
}

// ---------- tiny zip writer (stored, no compression; the pages are small) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(entries) {
  const parts = []; const cen = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'); const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(String(e.data), 'utf8'); const crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, name, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    cen.push(c, name); off += 30 + name.length + data.length;
  }
  const cs = cen.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cs, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, ...cen, end]);
}

const UPLOADER = `#!/usr/bin/env python3
"""Upload files into a First Digitals workspace (standard library only).

  python3 ws_upload.py --key fdk_... LOCAL_FILE DEST_PATH [--note "text"]
  python3 ws_upload.py --key fdk_... --folder LOCAL_DIR DEST_FOLDER      (every file inside, keeps sub-folders)

Key can also come from the WS_KEY environment variable. Same DEST_PATH again = a new version (the old one is kept).
Examples:  mp4/A-full.mp4   mp4/B-scene3.mp4   frames/scene5/s5-f01.png   audio/scene-5.mp3   project/build_miniscenes_v5.py
"""
import json, mimetypes, os, sys, uuid, urllib.request, urllib.error

BASE = "__BASE__"

def call(method, url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=900) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        body = e.read()
        try: return e.code, json.loads(body)
        except Exception: return e.code, {"error": body[:300].decode("utf8", "replace")}

def api(path, payload, key):
    return call("POST", BASE + "api/" + path, json.dumps(payload).encode(), {"Content-Type": "application/json", "X-Workspace-Key": key})

def multipart(fields, filename, content):
    b = "----fd" + uuid.uuid4().hex
    out = []
    for k, v in fields.items():
        out.append(("--%s\\r\\nContent-Disposition: form-data; name=\\"%s\\"\\r\\n\\r\\n%s\\r\\n" % (b, k, v)).encode())
    ct = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    out.append(("--%s\\r\\nContent-Disposition: form-data; name=\\"file\\"; filename=\\"%s\\"\\r\\nContent-Type: %s\\r\\n\\r\\n" % (b, os.path.basename(filename), ct)).encode())
    out.append(content)
    out.append(("\\r\\n--%s--\\r\\n" % b).encode())
    return b"".join(out), "multipart/form-data; boundary=" + b

def upload(local, dest, key, note=""):
    with open(local, "rb") as fh: content = fh.read()
    st, sig = api("sign", {"path": dest, "size": len(content)}, key)
    if st != 200: return False, sig.get("error", sig)
    if sig["mode"] == "cloudinary":
        body, ct = multipart(sig["fields"], local, content)
        st, up = call("POST", sig["upload_url"], body, {"Content-Type": ct})
        if st != 200: return False, (up.get("error") or {}).get("message", up) if isinstance(up.get("error"), dict) else up
        url, nbytes = up["secure_url"], up.get("bytes", len(content))
    else:
        body, ct = multipart({}, local, content)
        st, up = call("POST", sig["url"] + "?path=" + urllib.request.quote(sig["path"]), body, {"Content-Type": ct, "X-Workspace-Key": key})
        if st != 200: return False, up.get("error", up)
        url, nbytes = up["url"], up.get("bytes", len(content))
    st, saved = api("files", {"path": sig["path"], "url": url, "bytes": nbytes, "note": note}, key)
    if st != 200: return False, saved.get("error", saved)
    return True, "%s (version %s) -> %s" % (saved["path"], saved["version"], saved["url"])

def main(argv):
    key = os.environ.get("WS_KEY", ""); note = ""; folder = False; rest = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--key": key = argv[i + 1]; i += 2; continue
        if a == "--note": note = argv[i + 1]; i += 2; continue
        if a == "--folder": folder = True; i += 1; continue
        rest.append(a); i += 1
    if not key or len(rest) != 2:
        print(__doc__); return 2
    jobs = []
    if folder:
        src, dst = rest[0], rest[1].strip("/")
        for root, _, files in os.walk(src):
            for f in sorted(files):
                if f.startswith("."): continue
                full = os.path.join(root, f); rel = os.path.relpath(full, src).replace(os.sep, "/")
                jobs.append((full, dst + "/" + rel))
    else:
        jobs.append((rest[0], rest[1].strip("/")))
    bad = 0
    for local, dest in jobs:
        ok, msg = upload(local, dest, key, note)
        print(("OK   " if ok else "FAIL ") + (msg if ok else "%s: %s" % (dest, msg)))
        bad += 0 if ok else 1
    print("Done: %d uploaded, %d failed. Check %smanifest.json" % (len(jobs) - bad, bad, BASE))
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
`;

function aiReadme(p, base) {
  const w = !!(p.link && p.link.write);
  return `# ${p.name}: how to work in this workspace

This is the permanent storage for the project. Read it, add to it, and keep it up to date.

## Read (no key)
- Manifest (every file: path, direct url, kind, size_kb, note, status, version): ${base}manifest.json
- Site: ${base}  Players: ${base}project/watch-a.html  ${base}project/a-scene4.html  ${base}project/watch-b.html
- Never use any file listed in manifest rules.never_use or rules.rejected.
- Folders: mp4/ (A-full.mp4, B-full.mp4, A-scene1..8.mp4, B-scene1..8.mp4), frames/scene1..8/ (PNG 1920x1080 + JPG 1280),
  audio/ (scene-1..8.mp3 narration + music/SFX beds), pics/user-supplied/, pics/downloaded-candidates/, project/ (players, Python builders).

## Write ${w ? '(switched ON: use the work key you were given)' : '(currently OFF: the owner must switch on "Let the AI work here")'}
Send the key in the header X-Workspace-Key.

Easiest, upload with the ready script:
    curl -s ${base}api/uploader.py -o ws_upload.py
    python3 ws_upload.py --key YOUR_KEY ./A-full.mp4 mp4/A-full.mp4 --note "Version A full, 1080p30 H.264"
    python3 ws_upload.py --key YOUR_KEY --folder ./frames/scene5 frames/scene5

The same path again saves a new version (the old one is kept). Limits: ${LIMIT_MB.video} MB per video or audio file, ${LIMIT_MB.image} MB per image, ${LIMIT_MB.raw} MB other files.

Other calls (JSON body, same header):
    POST ${base}api/note   {"path":"pics/downloaded-candidates/x.jpg","status":"never-use","note":"Getty watermark"}
         status: "" | "approved" | "rejected" | "never-use"
    POST ${base}api/scene  {"n":5,"narration":"exact spoken words","title":"Why Now","start":"2:45","end":"3:35","dur":50}
         (locked scenes cannot be changed)

Upload by hand (3 steps):
    1. POST ${base}api/sign {"path":"mp4/A-full.mp4","size":BYTES}  -> upload_url + fields
    2. POST the file (multipart field "file") together with every key in "fields" to upload_url -> secure_url
    3. POST ${base}api/files {"path":"mp4/A-full.mp4","url":SECURE_URL,"bytes":BYTES,"note":"..."}

After uploading, re-read manifest.json to confirm. Keep the disclaimer: persuasive opinion, not verified news.

## Training videos: learn the First Digitals style first

    GET  ${base}api/learn                 example videos from the owner (shared by every workspace): url, kind, owner_notes, your past lessons
    GET  ${base}api/learn?new=1           only the ones you have not studied yet
    POST ${base}api/learn/<id>  {"learned":"short, concrete lessons"}   (header X-Workspace-Key)

Watch them before you edit. kind "example" = copy this style; "before_after" = see what was cut and added; "tutorial" = a technique;
"avoid" = never do this; "inspiration" = the feel only, never use its footage. Read owner_notes first. Write back what you learnt;
the owner sees it under each video. If an edit job's instructions disagree with the library, the instructions win.

## Video edit jobs (clips the owner uploaded for you to edit)

    GET  ${base}api/edits            (header X-Workspace-Key)  -> jobs: instructions, format, target length, clips + extras with URLs, messages
    GET  ${base}api/edits?status=all  (include approved ones)

1. Take a job with status "waiting" or "changes". Read every message; the newest "changes" message says what to fix.
2. POST ${base}api/edits/<id>  {"status":"working","message":"Starting: my plan ..."}
3. Download the clips and extras (music, logo, references) from their url. Edit following the instructions, format and target length.
4. Upload the finished MP4 to  ai-edits/<id>/final/<name>.mp4  (uploader.py, or api/sign + api/files).
   That marks the job "Ready to review" for the owner. Same path again = a new version (old kept).
5. Optional: POST ${base}api/edits/<id>  {"message":"what you did, anything you need"}
Only the owner can approve or ask for changes. Max 100 MB per video (export H.264 MP4; lower the bitrate if bigger).

### Free resources (b-roll, photos, music, sound effects)
    GET  ${base}api/resources?q=<words>&kind=video|image|audio   free libraries: Pexels, Pixabay, Openverse, Wikimedia Commons (licence + author included)
    GET  ${base}api/resources?q=<words>&mode=pinterest           Pinterest ideas (reference only, never put these pictures in the video)
    POST ${base}api/edits/<id>/suggest  {"items":[item, ...], "why":"for the intro"}
A person approves each suggestion; approved ones appear in the job's extras (free files) or references (ideas).
You may also browse with your own tools and suggest any file: send file (direct URL), page, title, kind, ext, author, licence {name,url,credit}.
Only use files whose licence allows commercial use. If a file's licence says credit is needed (credits_needed in the job), add the credit at the end of the video or tell the owner.
`;
}

module.exports = function mountWorkspaces(app, d) {
  const { readStore, mutateStore, wrap, isAdmin, IS_VERCEL, HAS_CLOUDINARY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, UPLOADS, multer } = d;
  const noStore = (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };
  const uploadMode = () => (HAS_CLOUDINARY ? 'cloudinary' : IS_VERCEL ? 'none' : 'local');

  async function who(req) {
    if (isAdmin(req)) return { admin: true, id: 'admin', name: 'Admin' };
    const cw = app.locals.fdCurrentWorker; if (!cw) return null;
    const { w } = await cw(req);
    if (!w || w.status !== 'active') return null;
    return { admin: false, id: w.id, name: w.name };
  }
  function level(p, u) { if (!u) return ''; if (u.admin) return 'admin'; const l = ((p.share || {}).workers || {})[u.id]; return l === 'edit' || l === 'view' ? l : ''; }
  const canEdit = (l) => l === 'admin' || l === 'edit';

  function publicProject(p, u, l, s) {
    const out = { ...p, files: (p.files || []).slice().sort((a, b) => natCmp(a.path, b.path)), level: l, aiOn: !!(p.link && p.link.on && p.link.write) };
    if (!u.admin) { delete out.link; out.share = { workers: { [u.id]: l } }; out.activity = (p.activity || []).slice(0, 30); }
    else {
      const ws = ((s.team || {}).workers || []);
      out.sharedWith = Object.entries((p.share || {}).workers || {}).filter(([, v]) => v === 'view' || v === 'edit').map(([id, v]) => { const w = ws.find((x) => x.id === id); return w ? { id, name: w.name, level: v } : null; }).filter(Boolean);
    }
    return out;
  }
  function listItem(p, l) {
    const f = liveFiles(p);
    return { id: p.id, name: p.name, subtitle: p.subtitle || '', template: p.template, updatedAt: p.updatedAt, level: l, files: f.length, size_kb: f.reduce((n, x) => n + (x.size_kb || 0), 0), shared: Object.values((p.share || {}).workers || {}).filter((v) => v === 'view' || v === 'edit').length, linkOn: !!(p.link && p.link.on) };
  }

  async function load(req, res, need) {
    const u = await who(req);
    if (!u) { res.status(401).json({ error: 'Please log in.' }); return null; }
    const s = await readStore(); const p = W(s).projects.find((x) => x.id === req.params.id);
    const l = p ? level(p, u) : '';
    if (!p || !l) { res.status(404).json({ error: 'That workspace was not found, or it is not shared with you.' }); return null; }
    if (need === 'edit' && !canEdit(l)) { res.status(403).json({ error: 'You can view this workspace, but not change it. Ask the admin for edit access.' }); return null; }
    if (need === 'admin' && l !== 'admin') { res.status(403).json({ error: 'Only the admin can do that.' }); return null; }
    return { u, s, p, l };
  }
  // change one project inside a store save
  // our own "not allowed" errors are caught inside (nothing is saved) and thrown after, so the database layer never relabels them
  async function change(id, fn) {
    let out = null; let err = null;
    await mutateStore((s) => {
      const p = W(s).projects.find((x) => x.id === id);
      if (!p) { err = Object.assign(new Error('That workspace was not found.'), { status: 404 }); return; }
      const before = JSON.stringify(p);
      try { out = fn(p, s); } catch (e) { err = e; const i = W(s).projects.indexOf(p); W(s).projects[i] = JSON.parse(before); }
    });
    if (err) throw err;
    return out;
  }
  const fail = (res, e) => res.status(e.status || 400).json({ error: e.message || 'Something went wrong.' });

  // ---------- list / create ----------
  app.get('/api/ws', noStore, wrap(async (req, res) => {
    const u = await who(req); if (!u) return res.status(401).json({ error: 'Please log in.' });
    const s = await readStore();
    const projects = W(s).projects.map((p) => [p, level(p, u)]).filter(([, l]) => l).map(([p, l]) => listItem(p, l)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const workers = u.admin ? (((s.team || {}).workers) || []).filter((w) => w.status === 'active').map((w) => ({ id: w.id, name: w.name, avatar: w.avatar || '', skills: w.skills || [] })) : [];
    res.json({ me: u, projects, workers, uploads: uploadMode(), limits: LIMIT_MB, learn: Array.isArray(W(s).learn) ? W(s).learn.length : 0 });
  }));
  app.post('/api/ws', noStore, wrap(async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Only the admin can create workspaces.' });
    const b = req.body || {}; const p = newProject(b.template === 'same-script' ? 'same-script' : 'blank', b.name, 'admin');
    logAct(p, 'Admin', 'Created the workspace');
    await mutateStore((s) => { W(s).projects.unshift(p); return s; });
    res.json({ ok: true, id: p.id });
  }));

  // ---------- one workspace ----------
  app.get('/api/ws/:id', noStore, wrap(async (req, res) => {
    const x = await load(req, res); if (!x) return;
    res.json({ project: publicProject(x.p, x.u, x.l, x.s), me: x.u, uploads: uploadMode(), limits: LIMIT_MB, statuses: STATUS_LABEL });
  }));
  app.patch('/api/ws/:id', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const b = req.body || {}; const admin = x.l === 'admin';
    try {
      await change(x.p.id, (p) => {
        if (admin) {
          if (b.name != null) { const n = clip(String(b.name).trim(), 80); if (!n) throw new Error('Give the workspace a name.'); p.name = n; }
          if (b.subtitle != null) p.subtitle = clip(b.subtitle, 200);
          if (b.disclaimer != null) p.disclaimer = clip(b.disclaimer, 600);
          if (Array.isArray(b.versions)) p.versions = b.versions.slice(0, 6).map((v) => ({ key: clip(v.key, 3), name: clip(v.name, 60), style: clip(v.style, 40), desc: clip(v.desc, 400) }));
          if (b.folderNotes && typeof b.folderNotes === 'object') { p.folderNotes = p.folderNotes || {}; for (const [k, v] of Object.entries(b.folderNotes)) { const f = cleanPath(k, true); if (f) p.folderNotes[f] = clip(v, 400); } }
        }
        if (Array.isArray(b.scenes)) {
          const old = p.scenes || [];
          p.scenes = b.scenes.slice(0, 40).map((s, i) => {
            const o = old.find((z) => z.n === Number(s.n)) || {};
            if (o.locked && !admin) return o; // a locked scene: only the admin can change it
            return { n: Number(s.n) || i + 1, title: clip(s.title, 80), start: clip(s.start, 8), end: clip(s.end, 8), dur: Math.max(1, Math.min(3600, Number(s.dur) || 30)), outline: clip(s.outline, 1200), narration: clip(s.narration, 8000), locked: admin ? !!s.locked : !!o.locked };
          });
          logAct(p, x.u.name, 'Updated the script');
        }
        if (b.name != null || b.disclaimer != null || b.subtitle != null) logAct(p, x.u.name, 'Updated the details');
        p.updatedAt = new Date().toISOString();
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true });
  }));
  app.delete('/api/ws/:id', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'admin'); if (!x) return;
    if ((req.body || {}).confirm !== x.p.name) return res.status(400).json({ error: 'Type the workspace name to delete it.' });
    await mutateStore((s) => { W(s).projects = W(s).projects.filter((p) => p.id !== x.p.id); return s; });
    res.json({ ok: true });
  }));

  // ---------- folders ----------
  app.post('/api/ws/:id/folders', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const f = cleanPath((req.body || {}).path, true); if (!f) return res.status(400).json({ error: 'Use letters, numbers and dashes for the folder name.' });
    await change(x.p.id, (p) => { p.folders = p.folders || []; const parts = f.split('/'); for (let i = 1; i <= parts.length; i++) { const sub = parts.slice(0, i).join('/'); if (!p.folders.includes(sub)) p.folders.push(sub); } p.folders.sort(natCmp); logAct(p, x.u.name, 'Added folder ' + f); });
    res.json({ ok: true, path: f });
  }));
  app.delete('/api/ws/:id/folders', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const f = cleanPath((req.body || {}).path, true); if (!f) return res.status(400).json({ error: 'Pick a folder.' });
    if (liveFiles(x.p).some((z) => z.path.startsWith(f + '/'))) return res.status(400).json({ error: 'That folder still has files. Move or delete them first.' });
    await change(x.p.id, (p) => { p.folders = (p.folders || []).filter((z) => z !== f && !z.startsWith(f + '/')); logAct(p, x.u.name, 'Removed folder ' + f); });
    res.json({ ok: true });
  }));

  // ---------- uploads ----------
  // one upload "ticket" (same rules for admin, workers and the AI): returns [status, json]
  function signUpload(p, b, localUrl) {
    const rel = cleanPath(b.path); if (!rel) return [400, { error: 'That file name or folder is not allowed.' }];
    if (rel === 'manifest.json') return [400, { error: 'manifest.json is made automatically. Upload other files.' }];
    const mb = (Number(b.size) || 0) / 1048576; const lim = limitFor(rel);
    const mode = uploadMode();
    if (mode === 'none') return [400, { error: 'File storage is not connected. Add the Cloudinary keys in Vercel → Settings → Environment Variables.' }];
    if (mode === 'cloudinary' && mb > lim) return [400, { error: `${nameOf(rel)} is ${mb.toFixed(1)} MB. The free storage plan takes up to ${lim} MB for this kind of file. Export it smaller (for an MP4: lower the bitrate, e.g. 6–8 Mbps for 1080p) or split it by scene.`, limit_mb: lim }];
    const cur = fileAt(p, rel); const ver = cur ? (cur.ver || 1) + 1 : 1;
    if (mode === 'local') return [200, { mode, path: rel, ver, url: localUrl }];
    const type = cloudType(rel); const stem = type === 'raw' ? rel : rel.replace(/\.[a-z0-9]+$/i, '');
    const publicId = `fd-workspaces/${p.id}/${stem.replace(/[^\w\-/.]/g, '_')}__v${ver}_${token(4).replace(/[^a-zA-Z0-9]/g, '')}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`).digest('hex');
    const uploadUrl = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${type}/upload`;
    return [200, { mode, path: rel, ver, cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, timestamp, signature, publicId, resourceType: type, uploadUrl,
      upload_url: uploadUrl, fields: { api_key: CLOUDINARY_API_KEY, timestamp: String(timestamp), signature, public_id: publicId } }];
  }
  app.post('/api/ws/:id/sign', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const [st, j] = signUpload(x.p, req.body || {}, `/api/ws/${x.p.id}/local-upload`); res.status(st).json(j);
  }));

  // local server only (no Cloudinary): save into /uploads/ws/<id>/
  let localSave = null;
  if (multer && UPLOADS) {
    const store = multer.diskStorage({
      destination: (req, file, cb) => { const dir = path.join(UPLOADS, 'ws', String(req.params.id).replace(/[^a-z0-9]/gi, '')); fs.mkdirSync(dir, { recursive: true }); cb(null, dir); },
      filename: (req, file, cb) => { const rel = cleanPath(req.query.path) || 'file.bin'; cb(null, rel.replace(/\//g, '__').replace(/(\.[a-z0-9]+)?$/i, (m) => '__' + Date.now().toString(36) + token(3).replace(/[^a-zA-Z0-9]/g, '') + (m || ''))); },
    });
    const up = multer({ storage: store, limits: { fileSize: 300 * 1048576 } });
    localSave = (req, res) => up.single('file')(req, res, (err) => {
        if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That file is too big.' : 'The upload did not work. Please try again.' });
        if (!req.file) return res.status(400).json({ error: 'No file came through.' });
        const rel = path.relative(UPLOADS, req.file.path).split(path.sep).join('/');
        res.json({ url: '/uploads/' + rel, bytes: req.file.size, secure_url: '/uploads/' + rel });
      });
    app.post('/api/ws/:id/local-upload', noStore, async (req, res, next) => {
      if (uploadMode() !== 'local') return res.status(400).json({ error: 'Uploads go to Cloudinary on this server.' });
      const x = await load(req, res, 'edit').catch(() => null); if (!x) return;
      if (!cleanPath(req.query.path)) return res.status(400).json({ error: 'That file name or folder is not allowed.' });
      up.single('file')(req, res, (err) => {
        if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That file is too big.' : 'The upload did not work. Please try again.' });
        if (!req.file) return res.status(400).json({ error: 'No file came through.' });
        const rel = path.relative(UPLOADS, req.file.path).split(path.sep).join('/');
        res.json({ url: '/uploads/' + rel, bytes: req.file.size });
      });
    });
  }

  let editsApi = null; // Task 52: AI video edits (ws-edits.js), mounted after the AI routes
  function okUrl(p, url) {
    url = String(url || '');
    if (HAS_CLOUDINARY && url.startsWith(`https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/`) && url.includes(`/fd-workspaces/${p.id}/`)) return true;
    return uploadMode() === 'local' && url.startsWith(`/uploads/ws/${p.id}/`) && !url.includes('..');
  }
  // record an uploaded file (new file, or the next version of the same path)
  async function saveFile(p0, b, who) {
    const rel = cleanPath(b.path); if (!rel) throw Object.assign(new Error('That file name or folder is not allowed.'), { status: 400 });
    if (rel === 'manifest.json') throw Object.assign(new Error('manifest.json is made automatically. Upload other files.'), { status: 400 });
    if (!okUrl(p0, b.url)) throw Object.assign(new Error('That upload could not be checked. Use the url returned by the storage upload (secure_url).'), { status: 400 });
    const now = new Date().toISOString(); let out = null;
    await change(p0.id, (p) => {
      const folder = folderOf(rel); p.folders = p.folders || [];
      if (folder) { const parts = folder.split('/'); for (let i = 1; i <= parts.length; i++) { const sub = parts.slice(0, i).join('/'); if (!p.folders.includes(sub)) p.folders.push(sub); } p.folders.sort(natCmp); }
      const cur = (p.files || []).find((f) => f.path === rel && !f.deleted);
      const entry = { url: b.url, size_kb: Math.round((Number(b.bytes) || 0) / 1024), mime: clip(b.mime, 80), at: now, by: who, w: Number(b.width) || undefined, h: Number(b.height) || undefined, dur: Number(b.duration) || undefined };
      if (b.res && typeof b.res === 'object' && !Array.isArray(b.res)) entry.res = Object.fromEntries(Object.entries(b.res).filter(([k, v]) => /^(lib|src|licence|licenceUrl|credit|shareAlike|author|page|ref|kind)$/.test(k) && (typeof v === 'string' || typeof v === 'boolean')).map(([k, v]) => [k, typeof v === 'string' ? clip(v, 400) : v])); else if (cur) entry.res = undefined;
      if (cur) {
        cur.history = [{ ver: cur.ver || 1, url: cur.url, size_kb: cur.size_kb, at: cur.at, by: cur.by }, ...(cur.history || [])].slice(0, 30);
        Object.assign(cur, entry, { ver: (cur.ver || 1) + 1 }); if (b.note) cur.note = clip(b.note, 400); if (b.source) cur.source = clip(b.source, 300);
        out = cur; logAct(p, who, `Uploaded ${rel} (version ${cur.ver})`);
      } else {
        const f = { id: 'f' + token(6).replace(/[^a-zA-Z0-9]/g, '').slice(0, 9), path: rel, ver: 1, note: clip(b.note, 400), status: /^pics\/downloaded/.test(rel) && b.watermark ? 'never-use' : '', source: clip(b.source, 300), history: [], ...entry };
        p.files = [...(p.files || []), f]; out = f; logAct(p, who, `Uploaded ${rel}`);
      }
      if (editsApi) editsApi.afterSave(p, rel, who);
    });
    return out;
  }
  app.post('/api/ws/:id/files', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    try { res.json({ ok: true, file: await saveFile(x.p, req.body || {}, x.u.name) }); } catch (e) { fail(res, e); }
  }));
  app.patch('/api/ws/:id/files/:fid', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    const b = req.body || {}; let out = null;
    try {
      await change(x.p.id, (p) => {
        const f = (p.files || []).find((z) => z.id === req.params.fid); if (!f) throw Object.assign(new Error('That file was not found.'), { status: 404 });
        if (b.note != null) f.note = clip(b.note, 400);
        if (b.source != null) f.source = clip(b.source, 300);
        if (b.status != null) { if (!STATUSES.includes(b.status)) throw new Error('Unknown status.'); f.status = b.status; logAct(p, x.u.name, `Marked ${f.path}: ${STATUS_LABEL[b.status] || 'no mark'}`); }
        if (b.path != null && b.path !== f.path) {
          const rel = cleanPath(b.path); if (!rel) throw new Error('That name or folder is not allowed.');
          if (extOf(rel) !== extOf(f.path)) throw new Error('Keep the same file type (.' + extOf(f.path) + ').');
          if (liveFiles(p).some((z) => z.path === rel)) throw new Error('A file with that name is already there.');
          logAct(p, x.u.name, `Moved ${f.path} → ${rel}`); f.path = rel;
          const folder = folderOf(rel); if (folder && !(p.folders || []).includes(folder)) { p.folders = [...(p.folders || []), folder].sort(natCmp); }
        }
        if (b.restoreVer != null) {
          const h = (f.history || []).find((z) => z.ver === Number(b.restoreVer)); if (!h) throw new Error('That version was not found.');
          f.history = [{ ver: f.ver || 1, url: f.url, size_kb: f.size_kb, at: f.at, by: f.by }, ...(f.history || [])].slice(0, 30);
          f.ver = (f.ver || 1) + 1; f.url = h.url; f.size_kb = h.size_kb; f.at = new Date().toISOString(); f.by = x.u.name;
          logAct(p, x.u.name, `Brought back version ${h.ver} of ${f.path} (now version ${f.ver})`);
        }
        if (b.undelete) {
          if (liveFiles(p).some((z) => z.path === f.path)) throw new Error('A file with the same name is there now. Rename it first.');
          delete f.deleted; logAct(p, x.u.name, `Restored ${f.path}`);
        }
        out = f;
      });
    } catch (e) { return fail(res, e); }
    res.json({ ok: true, file: out });
  }));
  app.delete('/api/ws/:id/files/:fid', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'edit'); if (!x) return;
    try { await change(x.p.id, (p) => { const f = (p.files || []).find((z) => z.id === req.params.fid); if (!f) throw Object.assign(new Error('That file was not found.'), { status: 404 }); f.deleted = new Date().toISOString(); logAct(p, x.u.name, `Deleted ${f.path} (it can be restored)`); }); } catch (e) { return fail(res, e); }
    res.json({ ok: true });
  }));

  // ---------- sharing (admin) ----------
  app.post('/api/ws/:id/share', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'admin'); if (!x) return;
    const b = req.body || {}; const lv = ['view', 'edit', 'none'].includes(b.level) ? b.level : 'none';
    const w = (((x.s.team || {}).workers) || []).find((z) => z.id === b.workerId);
    if (!w) return res.status(400).json({ error: 'Pick a worker.' });
    await change(x.p.id, (p) => { p.share = p.share || { workers: {} }; p.share.workers = p.share.workers || {}; if (lv === 'none') delete p.share.workers[w.id]; else p.share.workers[w.id] = lv; logAct(p, 'Admin', lv === 'none' ? `Stopped sharing with ${w.name}` : `Shared with ${w.name} (${lv === 'edit' ? 'can add files' : 'view only'})`); });
    if (lv !== 'none' && d.push) { try { d.push({ workerId: w.id, title: 'A workspace was shared with you', body: x.p.name, url: '/workspaces/#' + x.p.id }); } catch (_) { /* optional */ } }
    res.json({ ok: true });
  }));
  app.post('/api/ws/:id/link', noStore, wrap(async (req, res) => {
    const x = await load(req, res, 'admin'); if (!x) return;
    const b = req.body || {}; let out = null;
    await change(x.p.id, (p) => {
      p.link = p.link || { token: '', on: false };
      if (b.regenerate || (!p.link.token && b.on)) { p.link.token = token(18); p.link.at = new Date().toISOString(); }
      if (b.on != null) p.link.on = !!b.on;
      if (b.write != null) { p.link.write = !!b.write; if (p.link.write && !p.link.key) p.link.key = 'fdk_' + token(24); }
      if (b.newKey) { p.link.key = 'fdk_' + token(24); }
      logAct(p, 'Admin', b.newKey ? 'Made a new AI work key (the old key stopped working)' : b.write != null ? (p.link.write ? 'Let the AI work in the workspace (add files, notes, narration)' : 'AI can only read now') : b.regenerate ? 'Made a new AI link (the old one stopped working)' : p.link.on ? 'Turned the AI link on' : 'Turned the AI link off');
      out = p.link;
    });
    res.json({ ok: true, link: out });
  }));

  // ---------- the AI works in the workspace: /w/<token>/api/... with the work key ----------
  const AIP = (x) => ['/w/:token/api' + x, '/api/ws-site/:token/api' + x];
  function keyOk(p, req) {
    const k = String(req.headers['x-workspace-key'] || req.query.key || (req.body && req.body.key) || '');
    if (!p.link || !p.link.write || !p.link.key || k.length !== p.link.key.length) return false;
    return crypto.timingSafeEqual(Buffer.from(k), Buffer.from(p.link.key));
  }
  async function aiP(req, res, write) {
    const p = await byToken(req.params.token);
    if (!p) { res.status(404).json({ error: 'This link is switched off or wrong.' }); return null; }
    if (write && !keyOk(p, req)) { res.status(403).json({ error: p.link.write ? 'Wrong or missing work key. Send it in the X-Workspace-Key header.' : 'This workspace is read-only for AI right now. The owner can switch on "Let the AI work here" in the Share tab.' }); return null; }
    return p;
  }
  const AI_WHO = 'AI';
  app.get(AIP(''), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, false); if (!p) return;
    const base = baseFor(req, `/w/${req.params.token}/`);
    res.json({ workspace: p.name, read: { manifest: base + 'manifest.json', guide: base + 'AI-README.md', training_videos: base + 'api/learn' }, learn: { list: 'GET ' + base + 'api/learn', lesson: 'POST ' + base + 'api/learn/<id> {"learned":"..."} (X-Workspace-Key)', note: 'Study the owner\'s example videos before editing.' }, write_enabled: !!p.link.write, key_valid: keyOk(p, req),
      write: { header: 'X-Workspace-Key', uploader: base + 'api/uploader.py', sign: 'POST ' + base + 'api/sign {path,size}', save: 'POST ' + base + 'api/files {path,url,bytes,note}', note: 'POST ' + base + 'api/note {path,note,status}', scene: 'POST ' + base + 'api/scene {n,narration,...}' }, limits_mb: LIMIT_MB });
  }));
  app.post(AIP('/sign'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const [st, j] = signUpload(p, req.body || {}, baseFor(req, `/w/${req.params.token}/api/local-upload`));
    if (st === 200) j.next = j.mode === 'cloudinary' ? 'POST the file as multipart field "file" plus every key in "fields" to upload_url, then POST api/files with {path, url: <secure_url from the response>, bytes}.' : 'POST the file as multipart field "file" to url?path=<path> with the X-Workspace-Key header, then POST api/files with {path, url, bytes}.';
    res.status(st).json(j);
  }));
  app.post(AIP('/local-upload'), noStore, async (req, res) => {
    try {
      if (uploadMode() !== 'local' || !localSave) return res.status(400).json({ error: 'Uploads go to Cloudinary on this server: use upload_url from api/sign.' });
      const p = await aiP(req, res, true); if (!p) return;
      if (!cleanPath(req.query.path)) return res.status(400).json({ error: 'That file name or folder is not allowed.' });
      req.params.id = p.id; localSave(req, res);
    } catch (e) { res.status(500).json({ error: 'Upload failed.' }); }
  });
  app.post(AIP('/files'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const b = { ...(req.body || {}) }; if (!b.url && b.secure_url) b.url = b.secure_url;
    try { const f = await saveFile(p, b, AI_WHO); const base = baseFor(req, `/w/${req.params.token}/`); res.json({ ok: true, path: f.path, version: f.ver, url: base + f.path.split('/').map(encodeURIComponent).join('/'), direct: f.url }); } catch (e) { fail(res, e); }
  }));
  app.post(AIP('/note'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const b = req.body || {}; const rel = cleanPath(b.path);
    try {
      const out = await change(p.id, (q) => {
        const f = liveFiles(q).find((z) => z.path === rel); if (!f) throw Object.assign(new Error('No file at that path. Check manifest.json.'), { status: 404 });
        if (b.note != null) f.note = clip(b.note, 400);
        if (b.source != null) f.source = clip(b.source, 300);
        if (b.status != null) { if (!STATUSES.includes(b.status)) throw new Error('status must be one of: "", approved, rejected, never-use'); f.status = b.status; }
        logAct(q, AI_WHO, `Updated ${f.path}${b.status != null ? ': ' + (STATUS_LABEL[b.status] || 'no mark') : ''}`);
        return { path: f.path, note: f.note, status: f.status };
      });
      res.json({ ok: true, file: out });
    } catch (e) { fail(res, e); }
  }));
  app.post(AIP('/scene'), noStore, wrap(async (req, res) => {
    const p = await aiP(req, res, true); if (!p) return;
    const b = req.body || {}; const n = Number(b.n);
    try {
      const out = await change(p.id, (q) => {
        q.scenes = q.scenes || []; let sc = q.scenes.find((z) => z.n === n);
        if (!sc) { if (!(n >= 1 && n <= 40)) throw new Error('n must be the scene number (1–40).'); sc = { n, title: 'Scene ' + n, start: '', end: '', dur: 30, outline: '', narration: '', locked: false }; q.scenes.push(sc); q.scenes.sort((a, c) => a.n - c.n); }
        if (sc.locked) throw Object.assign(new Error('Scene ' + n + ' is locked (approved). Only the owner can change it.'), { status: 403 });
        for (const [k, lim] of [['title', 80], ['start', 8], ['end', 8], ['outline', 1200], ['narration', 8000]]) if (b[k] != null) sc[k] = clip(b[k], lim);
        if (b.dur != null) sc.dur = Math.max(1, Math.min(3600, Number(b.dur) || sc.dur));
        logAct(q, AI_WHO, `Updated scene ${n}`);
        return sc;
      });
      res.json({ ok: true, scene: out });
    } catch (e) { fail(res, e); }
  }));
  editsApi = require('./ws-edits.js')(app, { wrap, noStore, load, change, liveFiles, logAct, token, aiP, AIP, baseFor, AI_WHO, uploadMode, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, signUpload, saveFile, UPLOADS });
  const learnApi = require('./ws-learn.js')(app, { wrap, noStore, who, readStore, mutateStore, W, level, token, aiP, AIP, baseFor, uploadMode, HAS_CLOUDINARY, UPLOADS, multer, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET }); // Task 54: training videos
  app.get(AIP('/uploader.py'), wrap(async (req, res) => {
    const p = await aiP(req, res, false); if (!p) return;
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/x-python; charset=utf-8').send(UPLOADER.replace('__BASE__', baseFor(req, `/w/${req.params.token}/`)));
  }));

  // ---------- the project site: in-app preview (login) and the private AI link ----------
  function baseFor(req, prefix) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    return `${proto}://${host}${prefix}`;
  }
  async function sendSite(req, res, p, rel, base, prefix) {
    rel = decodeURIComponent(String(rel || '')).replace(/^\/+/, '');
    if (rel.endsWith('/')) rel += 'index.html';
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (rel === 'manifest.json') { res.setHeader('Access-Control-Allow-Origin', '*'); return res.type('application/json').send(JSON.stringify(manifest(p, base), null, 2)); }
    const clean = rel === '' ? 'index.html' : cleanPath(rel);
    if (!clean) return res.status(404).type('text/plain').send('Not found');
    const f = fileAt(p, clean);
    if (f) {
      const e = extOf(clean);
      if (TEXT_TYPES[e]) {
        // text files are passed through (so .html players run), always in a sandbox with no access to the site's logins
        let body = '';
        try {
          if (f.url.startsWith('/uploads/')) body = fs.readFileSync(path.join(UPLOADS, f.url.slice('/uploads/'.length)), 'utf8');
          else { const r = await fetch(f.url); if (!r.ok) throw new Error('fetch'); body = await r.text(); }
        } catch (_) { return res.status(502).type('text/plain').send('That file could not be loaded right now.'); }
        res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-popups allow-forms allow-downloads');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.type(TEXT_TYPES[e] + '; charset=utf-8').send(body);
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.redirect(302, f.url);
    }
    const b = builtIn(p, clean, base, prefix);
    if (b) { res.setHeader('Content-Security-Policy', "sandbox allow-scripts allow-popups allow-downloads; default-src 'self' https: data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data: blob: 'self'; media-src https: blob: 'self'; frame-ancestors 'self'"); res.setHeader('Access-Control-Allow-Origin', '*'); return res.type(b.type + '; charset=utf-8').send(b.body); }
    return res.status(404).type('text/plain').send('Not found');
  }
  app.get(['/api/ws/:id/preview', '/api/ws/:id/preview/*'], wrap(async (req, res) => {
    const x = await load(req, res); if (!x) return;
    return sendSite(req, res, x.p, req.params[0] || '', baseFor(req, `/api/ws/${x.p.id}/preview/`), `/api/ws/${x.p.id}/preview/`);
  }));
  async function byToken(t) { if (!t || t.length < 16) return null; const s = await readStore(); const p = W(s).projects.find((z) => z.link && z.link.token === t); return p && p.link.on ? p : null; }
  app.get(['/w/:token', '/w/:token/*', '/api/ws-site/:token', '/api/ws-site/:token/*'], wrap(async (req, res) => {
    const p = await byToken(req.params.token);
    if (!p) return res.status(404).type('text/html').send('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link off</title><body style="font-family:system-ui;background:#0c0606;color:#f4eeec;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center"><div><h1>This link is switched off</h1><p>Ask First Digitals for a new link.</p></div></body>');
    return sendSite(req, res, p, req.params[0] || '', baseFor(req, `/w/${req.params.token}/`), `/w/${req.params.token}/`);
  }));

  // the website as a zip for GitHub Pages (pages + manifest + README; big files stay online and are linked by URL)
  app.get('/api/ws/:id/export.zip', wrap(async (req, res) => {
    const x = await load(req, res); if (!x) return;
    const p = x.p; const base = p.link && p.link.on && p.link.token ? baseFor(req, `/w/${p.link.token}/`) : '';
    const entries = [];
    const add = (name) => { const f = fileAt(p, name); if (f && TEXT_TYPES[extOf(name)]) return; const b = builtIn(p, name, base, null); if (b) entries.push({ name, data: b.body }); };
    ['index.html', 'project/watch-a.html', 'project/a-scene4.html', 'project/watch-b.html', 'README-GITHUB.md', '.nojekyll'].forEach(add);
    // uploaded text files (players, builders, notes) go in as they are
    for (const f of liveFiles(p)) {
      if (!TEXT_TYPES[extOf(f.path)] || (f.size_kb || 0) > 5000) continue;
      try { const body = f.url.startsWith('/uploads/') ? fs.readFileSync(path.join(UPLOADS, f.url.slice(9))) : Buffer.from(await (await fetch(f.url)).arrayBuffer()); entries.push({ name: f.path, data: body }); } catch (_) { /* skip */ }
    }
    const man = manifest(p, base || 'https://YOUR-SITE/');
    man.files = man.files.map((f) => ({ ...f, url: TEXT_TYPES[extOf(f.path)] ? (base || '') + f.path : f.direct }));
    entries.push({ name: 'manifest.json', data: JSON.stringify(man, null, 2) });
    const slug = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}-site.zip"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(zip(entries));
  }));

  // what the worker app shows on Today
  app.get('/api/team/workspaces', noStore, wrap(async (req, res) => {
    const u = await who(req); if (!u || u.admin) return res.json({ projects: [] });
    const s = await readStore();
    res.json({ projects: W(s).projects.map((p) => [p, level(p, u)]).filter(([, l]) => l).map(([p, l]) => listItem(p, l)) });
  }));
};
module.exports.normWs = normWs;
module.exports._t = { cleanPath, kindOf, playData, manifest, builtIn, zip, newProject, crc32, groupOf, cloudType };
