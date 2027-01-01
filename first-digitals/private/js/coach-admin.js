// Task 65: Admin → Leads → "Coach link".
// Who opened the coach link, viewed the coaches page, saw the coaches section or the price on the home page,
// clicked a button, claimed a spot or sent a brief.
(function () {
  'use strict';
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  async function api(url, opts) {
    opts = opts || {};
    var res = await fetch(url, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: opts.body ? JSON.stringify(opts.body) : undefined });
    var d = null; try { d = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error((d && d.error) || ('Request failed (' + res.status + ')'));
    return d;
  }
  var FLAGS = {};
  function flag(cc) {
    if (!/^[A-Z]{2}$/.test(cc || '')) return '';
    if (FLAGS[cc]) return FLAGS[cc];
    return (FLAGS[cc] = String.fromCodePoint(0x1f1e6 + cc.charCodeAt(0) - 65, 0x1f1e6 + cc.charCodeAt(1) - 65));
  }
  var NAMES = null;
  function country(cc) {
    if (!cc) return '';
    try { NAMES = NAMES || new Intl.DisplayNames(['en'], { type: 'region' }); return NAMES.of(cc) || cc; } catch (_) { return cc; }
  }
  function ago(iso) {
    var s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago';
    try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch (_) { return iso.slice(0, 10); }
  }
  function when(iso) { try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; } }
  var KIND = { link: 'Opened your coach link', page: 'Viewed the coaches page', home: 'Saw the coaches section (home page)', price: 'Saw the $1,500 price', click: 'Clicked', claim: 'Claimed a spot', brief: 'Sent a brief' };

  function styles() {
    if (document.getElementById('clStyles')) return;
    var st = document.createElement('style');
    st.id = 'clStyles';
    st.textContent = [
      '#tab_coachlink { --cl-line: rgba(255,255,255,.1); --cl-dim: #a99a98; --cl-gold: #ffd34d; }',
      '.cl-share { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 16px; padding: 12px 14px; border-radius: 14px; border: 1px solid rgba(255,211,77,.35); background: linear-gradient(135deg, rgba(255,211,77,.10), rgba(255,211,77,.03)); }',
      '.cl-share code { font-size: 14.5px; font-weight: 700; color: #fff; background: none; padding: 0; word-break: break-all; flex: 1 1 220px; }',
      '.cl-share small { flex-basis: 100%; color: var(--cl-dim); font-size: 12px; line-height: 1.5; }',
      '.cl-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 18px 0 4px; }',
      '.cl-seg { display: inline-flex; padding: 3px; border-radius: 999px; border: 1px solid var(--cl-line); background: rgba(255,255,255,.03); }',
      '.cl-seg button { border: 0; background: none; color: var(--cl-dim); font: inherit; font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 999px; cursor: pointer; }',
      '.cl-seg button.is-on { background: #fff; color: #150d0c; }',
      '.cl-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }',
      '.cl-stat { padding: 14px 14px 12px; border-radius: 14px; border: 1px solid var(--cl-line); background: rgba(255,255,255,.03); }',
      '.cl-stat b { display: block; font-size: 26px; line-height: 1.1; font-weight: 800; color: #fff; letter-spacing: -.02em; }',
      '.cl-stat span { display: block; font-size: 12.5px; color: #e9dedc; margin-top: 4px; font-weight: 600; }',
      '.cl-stat small { display: block; font-size: 11.5px; color: var(--cl-dim); margin-top: 2px; }',
      '.cl-stat--gold { border-color: rgba(255,211,77,.4); background: linear-gradient(160deg, rgba(255,211,77,.13), rgba(255,211,77,.02)); }',
      '.cl-stat--gold b { color: var(--cl-gold); }',
      '.cl-box { margin-top: 14px; padding: 16px; border-radius: 14px; border: 1px solid var(--cl-line); background: rgba(255,255,255,.025); }',
      '.cl-box h3 { margin: 0 0 10px !important; font-size: 14px !important; color: #fff; }',
      '.cl-chart { width: 100%; height: auto; display: block; }',
      '.cl-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--cl-dim); margin-top: 6px; }',
      '.cl-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }',
      '.cl-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }',
      '.cl-rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }',
      '.cl-rank li { position: relative; display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: #eee3e1; padding: 6px 9px; border-radius: 8px; overflow: hidden; }',
      '.cl-rank li em { position: absolute; inset: 0 auto 0 0; background: rgba(255,59,48,.16); border-radius: 8px; z-index: 0; }',
      '.cl-rank li span, .cl-rank li b { position: relative; z-index: 1; }',
      '.cl-rank li b { font-weight: 700; color: #fff; }',
      '.cl-empty { color: var(--cl-dim); font-size: 13px; margin: 0; }',
      '.cl-people { display: flex; flex-direction: column; gap: 8px; }',
      '.cl-p { display: grid; grid-template-columns: 38px 1fr auto; gap: 12px; align-items: start; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--cl-line); background: rgba(255,255,255,.02); }',
      '.cl-p__av { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; font-size: 19px; background: rgba(255,255,255,.07); }',
      '.cl-p__t { min-width: 0; }',
      '.cl-p__t strong { display: block; font-size: 13.5px; color: #fff; }',
      '.cl-p__t small { display: block; font-size: 12px; color: var(--cl-dim); margin-top: 2px; line-height: 1.45; }',
      '.cl-steps { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 7px; }',
      '.cl-step { font-size: 11.5px; font-weight: 600; padding: 3px 8px; border-radius: 999px; background: rgba(255,255,255,.07); color: #e9dedc; }',
      '.cl-step--link { background: rgba(255,211,77,.16); color: #ffd97a; }',
      '.cl-step--win { background: rgba(60,200,120,.16); color: #86e3ae; }',
      '.cl-step--price { background: rgba(255,59,48,.15); color: #ff9a92; }',
      '.cl-p__when { font-size: 11.5px; color: var(--cl-dim); white-space: nowrap; }',
      '.cl-feed { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }',
      '.cl-feed li { display: flex; gap: 10px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--cl-line); font-size: 12.5px; color: #e4d8d6; }',
      '.cl-feed li:last-child { border-bottom: 0; }',
      '.cl-feed time { flex: 0 0 74px; color: var(--cl-dim); font-size: 11.5px; }',
      '.cl-more { margin-top: 10px; }',
      '.cl-foot { margin-top: 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--cl-dim); }',
      '@media (max-width: 640px) { .cl-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .cl-stat b { font-size: 22px; } .cl-p { grid-template-columns: 34px 1fr; } .cl-p__av { width: 34px; height: 34px; font-size: 17px; } .cl-p__when { grid-column: 2; } }'
    ].join('\n');
    document.head.appendChild(st);
  }

  var panel = null, data = null, state = { days: 30, only: '', showAll: false }, loading = false;

  function build() {
    var tabsHost = document.querySelector('.dash__tabs');
    var after = document.getElementById('tab_spots') || document.getElementById('tab_inquiries');
    if (!tabsHost || !after || document.getElementById('tab_coachlink')) return !!document.getElementById('tab_coachlink');
    styles();
    panel = document.createElement('div');
    panel.id = 'tab_coachlink';
    panel.hidden = true;
    after.parentNode.insertBefore(panel, after.nextSibling);
    var btn = document.createElement('button');
    btn.className = 'dtab'; btn.type = 'button';
    btn.setAttribute('data-tab', 'coachlink');
    btn.textContent = 'Coach link';
    var prev = document.querySelector('.dtab[data-tab="spots"]') || document.querySelector('.dtab[data-tab="inquiries"]');
    if (prev && prev.nextSibling) tabsHost.insertBefore(btn, prev.nextSibling); else tabsHost.appendChild(btn);
    btn.addEventListener('click', function () {
      document.querySelectorAll('.dtab').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('[id^="tab_"]').forEach(function (t) { if (t !== panel) t.hidden = true; });
      panel.hidden = false;
      load();
    });
    tabsHost.addEventListener('click', function (e) { var b = e.target.closest('.dtab'); if (b && b !== btn) panel.hidden = true; });
    panel.addEventListener('click', onClick);
    return true;
  }

  async function load() {
    if (!panel || loading) return;
    loading = true;
    if (!data) panel.innerHTML = '<section class="card"><p class="muted">Loading coach link analytics…</p></section>';
    try {
      data = await api('/api/coach-stats?days=' + state.days + '&tz=' + new Date().getTimezoneOffset() + (state.only ? '&only=' + state.only : ''));
      render();
    } catch (err) {
      panel.innerHTML = '<section class="card"><p class="muted">Could not load the analytics: ' + esc(err.message) + '</p><button class="btn btn--ghost btn--sm" type="button" data-act="reload">Try again</button></section>';
    } finally { loading = false; }
  }

  function chart(series) {
    var W = Math.max(300, Math.min(900, ((panel && panel.clientWidth) || 760) - 70)), H = 170, P = 22, n = series.length;
    var max = 1;
    series.forEach(function (d) { max = Math.max(max, d.link, d.page, d.home); });
    var step = (W - P * 2) / n, bw = Math.max(2, Math.min(14, step / 3.6));
    var y = function (v) { return H - 20 - (v / max) * (H - 38); };
    var g = '';
    for (var i = 0; i <= 2; i++) { var yy = y(max * i / 2); g += '<line x1="' + P + '" x2="' + (W - 4) + '" y1="' + yy + '" y2="' + yy + '" stroke="rgba(255,255,255,.08)"/><text x="' + (P - 6) + '" y="' + (yy + 4) + '" fill="#8d7f7d" font-size="10" text-anchor="end">' + Math.round(max * i / 2) + '</text>'; }
    series.forEach(function (d, i) {
      var x = P + i * step + step / 2;
      [['link', '#ffd34d', -bw], ['page', '#ff3b30', 0], ['home', '#8aa4ff', bw]].forEach(function (s) {
        var v = d[s[0]]; if (!v) return;
        g += '<rect x="' + (x + s[2] - bw / 2) + '" y="' + y(v) + '" width="' + bw + '" height="' + (H - 20 - y(v)) + '" rx="2" fill="' + s[1] + '"><title>' + esc(d.day) + ': ' + v + ' ' + s[0] + '</title></rect>';
      });
      var every = n <= 7 ? 1 : Math.max(1, Math.ceil(n / Math.max(3, Math.floor(W / 80))));
      if (i % every === 0 || i === n - 1) {
        var dt = new Date(d.day + 'T12:00:00');
        g += '<text x="' + x + '" y="' + (H - 5) + '" fill="#8d7f7d" font-size="10" text-anchor="middle">' + esc(dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })) + '</text>';
      }
    });
    return '<svg class="cl-chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Visits per day">' + g + '</svg>';
  }
  function rank(list, fmt) {
    if (!list || !list.length) return '<p class="cl-empty">Nothing yet.</p>';
    var max = list[0].count || 1;
    return '<ol class="cl-rank">' + list.map(function (r) {
      return '<li><em style="width:' + Math.max(6, Math.round(r.count / max * 100)) + '%"></em><span>' + (fmt ? fmt(r.name) : esc(r.name)) + '</span><b>' + r.count + '</b></li>';
    }).join('') + '</ol>';
  }
  function place(p) {
    var c = p.country ? country(p.country) : '';
    return p.city && c ? esc(p.city) + ', ' + esc(c) : c ? esc(c) : 'Unknown place';
  }
  function person(p) {
    var steps = '';
    if (p.viaLink || p.link) steps += '<span class="cl-step cl-step--link">Coach link' + (p.link > 1 ? ' ×' + p.link : '') + '</span>';
    if (p.page) steps += '<span class="cl-step">Coaches page' + (p.page > 1 ? ' ×' + p.page : '') + '</span>';
    if (p.home) steps += '<span class="cl-step">Home coaches section</span>';
    if (p.price) steps += '<span class="cl-step cl-step--price">Saw the price</span>';
    (p.clicks || []).forEach(function (c) { steps += '<span class="cl-step">Clicked “' + esc(c) + '”</span>'; });
    if (p.claimed) steps += '<span class="cl-step cl-step--win">Claimed a spot: ' + esc(p.claimed) + '</span>';
    if (p.brief) steps += '<span class="cl-step cl-step--win">Sent a brief: ' + esc(p.brief) + '</span>';
    var title = p.claimed || p.brief ? esc(p.claimed || p.brief) : 'Visitor ' + esc(p.id);
    return '<div class="cl-p"><span class="cl-p__av" aria-hidden="true">' + (flag(p.country) || '👤') + '</span>' +
      '<div class="cl-p__t"><strong>' + title + '</strong><small>' + place(p) + ' · ' + esc(p.device || '') + (p.os && p.os !== 'Other' ? ' (' + esc(p.os) + ')' : '') + ' · ' + esc(p.browser || '') + ' · from ' + esc(p.source || 'unknown') + '</small>' +
      '<div class="cl-steps">' + steps + '</div></div>' +
      '<span class="cl-p__when" title="' + esc(when(p.last)) + '">' + esc(ago(p.last)) + '</span></div>';
  }

  function render() {
    var d = data, t = d.totals;
    var h = '<section class="card">';
    h += '<div class="card__head"><div><h2>Coach link <span class="tag">Analytics</span></h2>' +
      '<p class="muted">Who opened your coach link, viewed the coaches page, saw the coaches section or the price on the home page, and what they clicked. Bots and link previews are not counted.</p></div></div>';
    h += '<div class="cl-share"><code id="clLink">' + esc(d.link) + '</code>' +
      '<button class="btn btn--primary btn--sm" type="button" data-act="copy">Copy link</button>' +
      '<a class="btn btn--ghost btn--sm" href="' + esc(d.link) + '" target="_blank" rel="noopener">Open</a>' +
      '<small>Share this link with coaches. To see where people came from, add a word at the end, for example <b>' + esc(d.link) + '/instagram</b> or <b>' + esc(d.link) + '/email</b>. It opens the coaches page.</small></div>';

    h += '<div class="cl-bar"><div class="cl-seg" role="group" aria-label="Time range">' +
      [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']].map(function (o) { return '<button type="button" data-days="' + o[0] + '" class="' + (state.days === o[0] ? 'is-on' : '') + '">' + o[1] + '</button>'; }).join('') +
      '</div><div class="cl-seg" role="group" aria-label="Who to show">' +
      '<button type="button" data-only="" class="' + (!state.only ? 'is-on' : '') + '">Everyone</button><button type="button" data-only="link" class="' + (state.only === 'link' ? 'is-on' : '') + '">Only from the link</button>' +
      '</div></div>';

    function stat(n, label, sub, gold) { return '<div class="cl-stat' + (gold ? ' cl-stat--gold' : '') + '"><b>' + n + '</b><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
    h += '<div class="cl-stats">' +
      stat(t.linkOpens, 'Link opens', t.linkPeople + ' ' + (t.linkPeople === 1 ? 'person' : 'people'), true) +
      stat(t.people, 'People in total', t.viaLinkPeople + ' came from the link') +
      stat(t.pageViews, 'Coaches page views', t.pagePeople + ' ' + (t.pagePeople === 1 ? 'person' : 'people')) +
      stat(t.homeViews, 'Saw home coaches section', t.homePeople + ' ' + (t.homePeople === 1 ? 'person' : 'people')) +
      stat(t.pricePeople, 'Saw the $1,500 price', 'people') +
      stat(t.clicks, 'Button clicks', t.clickPeople + ' ' + (t.clickPeople === 1 ? 'person' : 'people')) +
      stat(t.claims, 'Spots claimed', t.briefs + ' brief' + (t.briefs === 1 ? '' : 's') + ' sent', t.claims > 0) +
      '</div>';

    h += '<div class="cl-box"><h3>Visits per day</h3>' + chart(d.series) +
      '<div class="cl-legend"><span><i style="background:#ffd34d"></i>Link opens</span><span><i style="background:#ff3b30"></i>Coaches page</span><span><i style="background:#8aa4ff"></i>Home coaches section</span></div></div>';

    h += '<div class="cl-cols">' +
      '<div class="cl-box"><h3>Where they came from</h3>' + rank(d.sources) + '</div>' +
      '<div class="cl-box"><h3>Countries</h3>' + rank(d.countries, function (c) { return (flag(c) ? flag(c) + ' ' : '') + esc(country(c)); }) + '</div>' +
      '<div class="cl-box"><h3>Cities</h3>' + rank(d.cities) + '</div>' +
      '<div class="cl-box"><h3>Devices</h3>' + rank(d.devices) + '<h3 style="margin-top:14px !important">Browsers and apps</h3>' + rank(d.browsers) + '</div>' +
      '<div class="cl-box"><h3>What they clicked</h3>' + rank(d.clicks) + '</div>' +
      '</div>';

    var ppl = d.people || [];
    var shown = state.showAll ? ppl : ppl.slice(0, 12);
    h += '<div class="cl-box"><h3>Who visited (' + ppl.length + (ppl.length >= 150 ? '+' : '') + ')</h3>' +
      (ppl.length ? '<div class="cl-people">' + shown.map(person).join('') + '</div>' : '<p class="cl-empty">No visitors in this time range yet. Share your link and check back.</p>') +
      (ppl.length > shown.length ? '<button class="btn btn--ghost btn--sm cl-more" type="button" data-act="all">Show all ' + ppl.length + '</button>' : '') + '</div>';

    var rec = d.recent || [];
    h += '<div class="cl-box"><h3>Latest activity</h3>' + (rec.length ? '<ul class="cl-feed">' + rec.slice(0, 25).map(function (e) {
      var what = e.k === 'click' ? 'Clicked “' + esc(e.label) + '”' : e.k === 'claim' || e.k === 'brief' ? esc(KIND[e.k]) + ': ' + esc(e.label) : esc(KIND[e.k] || e.k);
      return '<li><time title="' + esc(when(e.t)) + '">' + esc(ago(e.t)) + '</time><span>' + (flag(e.country) ? flag(e.country) + ' ' : '') + what + ' <span style="color:#a99a98">· ' + esc(e.device) + ', ' + esc(e.browser) + (e.viaLink ? ' · via link' : '') + '</span></span></li>';
    }).join('') + '</ul>' : '<p class="cl-empty">Nothing yet.</p>') + '</div>';

    h += '<div class="cl-foot"><span>Keeping the latest ' + d.max.toLocaleString() + ' events (' + d.stored.toLocaleString() + ' saved' + (d.since ? ', counting since ' + esc(when(d.since)) : '') + ').</span>' +
      '<span><button class="btn btn--ghost btn--sm" type="button" data-act="reload">Refresh</button> <button class="btn btn--ghost btn--sm" type="button" data-act="clear">Start counting again</button></span></div>';
    h += '</section>';
    panel.innerHTML = h;
  }

  async function onClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-days')) { state.days = +b.getAttribute('data-days'); state.showAll = false; return load(); }
    if (b.hasAttribute('data-only')) { state.only = b.getAttribute('data-only'); state.showAll = false; return load(); }
    var act = b.getAttribute('data-act');
    if (act === 'reload') return load();
    if (act === 'all') { state.showAll = true; return render(); }
    if (act === 'copy') {
      var link = data && data.link || '';
      try { await navigator.clipboard.writeText(link); } catch (_) {
        var ta = document.createElement('textarea'); ta.value = link; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (__) {} ta.remove();
      }
      b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 1600);
      return;
    }
    if (act === 'clear') {
      if (!confirm('Clear all coach link numbers and start counting from zero? This cannot be undone.')) return;
      b.disabled = true;
      try { await api('/api/coach-stats/clear', { method: 'POST', body: { confirm: 'clear' } }); data = null; load(); } catch (err) { alert(err.message); b.disabled = false; }
    }
  }

  function boot(n) { if (!build() && (n || 0) < 40) setTimeout(function () { boot((n || 0) + 1); }, 250); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(0); }); else boot(0);
  window.FDCoachLink = { reload: load };
})();
