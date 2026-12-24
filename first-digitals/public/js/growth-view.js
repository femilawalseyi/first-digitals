/* Growth report: shared view for the client report and the admin report, plus the admin tracker panel. */
(function () {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nice(v) {
    if (v == null || !isFinite(v)) return '–';
    var a = Math.abs(v), s = v < 0 ? '-' : '';
    function t(x) { return String(x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100); }
    if (a >= 1e9) return s + t(a / 1e9) + 'B'; if (a >= 1e6) return s + t(a / 1e6) + 'M'; if (a >= 1e4) return s + t(a / 1e3) + 'K';
    return s + Math.round(a).toLocaleString('en-US');
  }
  function pctTxt(p) { if (p == null || !isFinite(p)) return ''; return (p > 0 ? '+' : '') + (Math.abs(p) >= 10 ? Math.round(p) : Math.round(p * 10) / 10) + '%'; }
  function day(d) { try { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch (_) { return d; } }
  function ago(iso) {
    if (!iso) return 'not yet'; var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var dd = Math.round(h / 24); return dd + (dd === 1 ? ' day ago' : ' days ago');
  }
  var LOGO = {
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="5" width="21" height="14" rx="4.5" fill="#ff0033"/><path d="M10 9v6l5.2-3z" fill="#fff"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#111"/><path d="M15.6 5.5c.5 1.6 1.6 2.6 3.2 2.8v2.5c-1.2 0-2.3-.4-3.2-1v4.6a4.3 4.3 0 1 1-4.3-4.3h.4v2.6a1.8 1.8 0 1 0 1.3 1.7V5.5z" fill="#fff"/><path d="M15.6 5.5c.5 1.6 1.6 2.6 3.2 2.8" stroke="#25f4ee" stroke-width=".9" fill="none"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#0a66c2"/><path d="M7 10h2.4v7.5H7zM8.2 6.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8M11 10h2.3v1c.4-.7 1.3-1.2 2.5-1.2 2.4 0 2.8 1.6 2.8 3.6v4.1h-2.4v-3.6c0-.9 0-2-1.2-2s-1.5 1-1.5 2v3.7H11z" fill="#fff"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="gvig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".65" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect width="24" height="24" rx="6.5" fill="url(#gvig)"/><rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="16" cy="8" r="1" fill="#fff"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1877f2"/><path d="M13.3 20v-6h2l.3-2.4h-2.3v-1.5c0-.7.2-1.2 1.2-1.2h1.2V6.8a16 16 0 0 0-1.8-.1c-1.8 0-3 1.1-3 3.1v1.8h-2V14h2v6z" fill="#fff"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#000" stroke="#333"/><path d="M6 6h3.3l2.9 4 3.4-4h1.6l-4.3 5 4.9 7h-3.3l-3.1-4.4L7.6 18H6l4.6-5.3z" fill="#fff"/></svg>',
    fbads: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#0866ff"/><path d="M5 15.5c0-3.6 1.8-7 4-7 1.4 0 2.4 1.3 3 2.4.6-1.1 1.6-2.4 3-2.4 2.2 0 4 3.4 4 7 0 1.5-.6 2.3-1.6 2.3-1.3 0-2.2-1.8-3.4-4.4l-2 3.4c-.9 1.4-1.7 1-2.4-.1L8.4 13c-1 2.6-1.6 4.8-2.6 4.8-.6 0-.8-.9-.8-2.3z" fill="#fff"/></svg>',
    web: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#f9ab00"/><path d="M7 17V12M12 17V8M17 17V5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };
  var TONE_IC = { win: '▲', watch: '●', info: '•' };

  function spark(series, h) {
    if (!series || series.length < 2) return '';
    var w = 260; h = h || 54;
    var vals = series.map(function (p) { return p[1]; }), min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = max - min || Math.max(1, max * 0.02), t0 = Date.parse(series[0][0]), t1 = Date.parse(series[series.length - 1][0]) || t0 + 1;
    var pts = series.map(function (p) { var x = (Date.parse(p[0]) - t0) / Math.max(1, t1 - t0) * (w - 8) + 4; var y = h - 6 - (p[1] - min) / span * (h - 14); return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
    var up = vals[vals.length - 1] >= vals[0];
    var last = pts[pts.length - 1];
    return '<svg class="gv-spark ' + (up ? 'is-up' : 'is-down') + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="gv-spark__a" d="' + d + ' L' + last[0] + ' ' + h + ' L' + pts[0][0] + ' ' + h + ' Z"/><path class="gv-spark__l" d="' + d + '"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="3"/></svg>';
  }
  function bars(series, money) {
    if (!series || series.length < 2) return '';
    var max = Math.max.apply(null, series.map(function (p) { return p[1]; })) || 1;
    return '<div class="gv-bars" aria-hidden="true">' + series.map(function (p) { return '<span title="' + esc(day(p[0]) + ': ' + nice(p[1])) + '"><i style="height:' + Math.max(4, Math.round(p[1] / max * 100)) + '%"></i></span>'; }).join('') + '</div>';
  }
  function chip(c, label) { if (!c || c.abs == null) return ''; return '<span class="gv-chip ' + (c.abs > 0 ? 'is-up' : c.abs < 0 ? 'is-down' : '') + '"><b>' + (c.abs > 0 ? '+' : '') + nice(c.abs) + '</b> ' + label + '</span>'; }
  function statsHtml(st) {
    return '<div class="gv-stats">' + st.map(function (s) {
      var sub = s.sub && typeof s.sub === 'object' ? '<em class="' + (s.sub.good ? 'is-good' : 'is-bad') + '">' + esc(s.sub.text) + '</em>' : (s.sub ? '<em>' + esc(s.sub) + '</em>' : '');
      return '<div class="gv-stat"><small>' + esc(s.label) + '</small><strong>' + esc(s.value) + '</strong>' + sub + '</div>';
    }).join('') + '</div>';
  }
  function insightsHtml(list) { return list.length ? '<ul class="gv-ins">' + list.map(function (i) { return '<li class="is-' + i.tone + '"><span>' + TONE_IC[i.tone] + '</span>' + esc(i.text) + '</li>'; }).join('') + '</ul>' : ''; }

  var DSHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var PNAMES = ['Morning', 'Afternoon', 'Evening', 'Night'];
  function relChip(r, young) {
    if (young) return '<span class="gv-rel">new</span>';
    if (r == null) return '';
    return '<span class="gv-rel ' + (r >= 1.25 ? 'is-up' : r <= 0.75 ? 'is-down' : '') + '">' + (r >= 10 ? Math.round(r) : Math.round(r * 10) / 10) + '×</span>';
  }
  function timingHtml(t, platform) {
    if (!t) return '';
    var unit = t.metric === 'views' ? 'views' : t.metric === 'reach' ? 'reach' : 'reactions';
    var h = '<div class="gv-time"><div class="gv-time__h"><small>When posts go out</small><span>' + esc(t.tz || '') + '</span></div>';
    h += '<ul class="gv-ins gv-ins--time">' + t.insights.map(function (i) { return '<li class="is-' + i.tone + '"><span>' + TONE_IC[i.tone] + '</span>' + esc(i.text) + '</li>'; }).join('') + '</ul>';
    var any = (t.grid || []).some(function (r) { return r.some(Boolean); });
    if (any) {
      // Monday first
      var order = [1, 2, 3, 4, 5, 6, 0];
      h += '<div class="gv-heat" role="table" aria-label="Posts by day and time of day"><div class="gv-heat__r gv-heat__hd"><span></span>' + PNAMES.map(function (p) { return '<span>' + p + '</span>'; }).join('') + '</div>' +
        order.map(function (d) {
          return '<div class="gv-heat__r"><span>' + DSHORT[d] + '</span>' + t.grid[d].map(function (c) {
            if (!c) return '<i></i>';
            var cls = c.lift >= 1.25 ? 'is-hi' : c.lift <= 0.75 ? 'is-lo' : 'is-mid';
            return '<i class="' + cls + '" title="' + c.n + (c.n === 1 ? ' post' : ' posts') + ', ' + c.lift + '× the usual ' + unit + '">' + c.n + '</i>';
          }).join('') + '</div>';
        }).join('') +
        '<p class="gv-heat__k"><i class="is-hi"></i>does better <i class="is-mid"></i>about usual <i class="is-lo"></i>does worse · the number is how many posts</p></div>';
    }
    if (t.list && t.list.length) {
      h += '<div class="gv-plist"><small class="gv-plist__h">Each post, when it went out and how it did (1× is usual)</small>' + t.list.map(function (p) {
        var tag = p.url ? 'a href="' + esc(p.url) + '" target="_blank" rel="noopener"' : 'div';
        return '<' + tag + ' class="gv-post"><span class="gv-post__t">' + esc(p.title || (platform === 'youtube' ? 'Video' : 'Post')) + (p.short ? ' <i>Short</i>' : '') + '</span>' + relChip(p.rel, p.young) +
          '<span class="gv-post__m"><b>' + esc(p.when) + '</b>' + (p.value ? ' · ' + nice(p.value) + ' ' + unit : '') + '</span></' + tag.split(' ')[0] + '>';
      }).join('') + '</div>';
    }
    return h + '</div>';
  }
  function partHtml(x, admin) {
    var head = '<div class="gv-part__h"><span class="gv-logo">' + (LOGO[x.platform] || '') + '</span><div class="gv-part__t"><strong>' + esc(x.label) + '</strong>' +
      '<small>' + esc(x.kind === 'audience' ? (x.name && x.name !== x.label ? x.name : x.handle || '') : (x.range ? day(x.range.from) + ' to ' + day(x.range.to) : 'No numbers yet')) +
      (x.kind === 'audience' && x.status ? ' · ' + (x.status.auto ? 'checked daily, last ' + esc(ago(x.status.lastOkAt)) : 'updated by hand' + (x.lastDay ? ', last ' + day(x.lastDay) : '')) : '') + '</small></div>' +
      (x.url ? '<a class="gv-open gv-noprint" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open</a>' : '') + '</div>';
    var h = '<section class="gv-part gv-part--' + x.kind + '">' + head;
    if (x.kind === 'audience') {
      if (x.current != null) {
        h += '<div class="gv-hero"><div><span class="gv-big">' + nice(x.current) + '</span><span class="gv-big__l">' + esc(x.primaryLabel.toLowerCase()) + '</span>' +
          '<div class="gv-chips">' + chip(x.changes.d1, 'today') + chip(x.changes.d7, 'this week') + chip(x.changes.d30, '30 days') + (!x.changes.d30 && x.changes.all && x.changes.all.days > 7 ? chip(x.changes.all, 'since ' + day(x.changes.all.from)) : '') + '</div></div>' +
          '<div class="gv-hero__c">' + spark(x.series) + (x.trend ? '<small class="gv-trend">' + esc(x.trend[0].toUpperCase() + x.trend.slice(1)) + '</small>' : '') + '</div></div>';
      }
      if (x.stats.length > 1) h += statsHtml(x.stats.slice(1));
    } else {
      if (x.stats.length) h += statsHtml(x.stats);
      if (x.series && x.series.length > 1) h += '<div class="gv-barsw"><small>' + (x.kind === 'ads' ? 'Results per period' : 'Visitors per period') + '</small>' + bars(x.series) + '</div>';
    }
    if (x.status && x.status.error && admin) h += '<p class="gv-err">Last check: ' + esc(x.status.error) + '</p>';
    h += insightsHtml(x.insights.filter(function (i) { return !i.timing; }));
    h += timingHtml(x.timing, x.platform);
    if (x.recent && x.recent.length) {
      h += '<div class="gv-vids"><small>Latest videos</small>' + x.recent.map(function (v) {
        return '<a href="' + esc(v.url) + '" target="_blank" rel="noopener"><span class="gv-vids__t">' + esc(v.title) + (v.short ? ' <i>Short</i>' : '') + '</span><span class="gv-vids__n">' + nice(v.views) + ' views' + (v.likes ? ' · ' + nice(v.likes) + ' likes' : '') + '</span></a>';
      }).join('') + '</div>';
    }
    if (x.tips.length) h += '<div class="gv-tips"><small>What to do next</small><ul>' + x.tips.slice(0, 3).map(function (t) { return '<li>' + esc(t.text) + '</li>'; }).join('') + '</ul></div>';
    return h + '</section>';
  }

  // the full growth report
  function render(rep, opts) {
    opts = opts || {};
    if (!rep || !rep.hasData) return opts.empty || '';
    var t = rep.totals;
    var h = '<div class="gv' + (opts.admin ? ' gv--admin' : '') + '">';
    h += '<div class="gv-top"><div class="gv-top__k"><span class="gv-spk">✦</span>Growth report<span class="gv-top__d">' + (rep.generatedAt ? 'Updated ' + esc(new Date(rep.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) : '') + '</span></div>' +
      (rep.headline ? '<p class="gv-headline">' + esc(rep.headline) + '</p>' : '') + (rep.work ? '<p class="gv-work">' + esc(rep.work) + '</p>' : '');
    if (t && t.platforms) {
      h += '<div class="gv-totals"><div><small>Total audience</small><strong>' + nice(t.audience) + '</strong></div>' +
        (t.days ? '<div><small>New in ' + t.days + (t.days === 1 ? ' day' : ' days') + '</small><strong class="' + (t.gain >= 0 ? 'is-up' : 'is-down') + '">' + (t.gain > 0 ? '+' : '') + nice(t.gain) + '</strong></div><div><small>Growth</small><strong>' + (pctTxt(t.pct) || '–') + '</strong></div>' : '') +
        '<div><small>Platforms</small><strong>' + t.platforms + '</strong></div></div>';
    }
    h += '</div>';
    // wins, watch-outs, next steps
    var col = function (title, list, cls) { return list.length ? '<div class="gv-col gv-col--' + cls + '"><h4>' + title + '</h4><ul>' + list.map(function (w) { return '<li><b>' + esc(w.label) + '</b>' + esc(w.text) + '</li>'; }).join('') + '</ul></div>' : ''; };
    if (rep.bestTimes && rep.bestTimes.length) {
      h += '<div class="gv-best"><h4>Best times to post <span>' + esc(rep.tz || '') + ', from the last month</span></h4><div class="gv-best__l">' + rep.bestTimes.map(function (b) {
        return '<div class="gv-best__i"><span class="gv-logo">' + (LOGO[b.platform] || '') + '</span><div><small>' + esc(b.label) + '</small><strong>' + esc(b.when) + '</strong><em>' + esc([b.range, b.lift ? (Math.round(b.lift * 10) / 10) + '× other times' : '', b.byDay ? 'by day' : ''].filter(Boolean).join(' · ')) + '</em></div></div>';
      }).join('') + '</div></div>';
    }
    var cols = col('Wins', rep.wins, 'win') + col('Keep an eye on', rep.watch, 'watch') + col('Next steps', rep.next, 'next');
    if (cols) h += '<div class="gv-cols">' + cols + '</div>';
    h += '<div class="gv-parts">' + rep.parts.map(function (x) { return partHtml(x, opts.admin); }).join('') + '</div>';
    h += '<p class="gv-foot">Public numbers are read from each profile once a day. Ads and website numbers come from Ads Manager and Google Analytics. Written automatically from the numbers.</p>';
    return h + '</div>';
  }

  // ============================================================
  // Admin: the tracker panel (paste links, type numbers, see the report)
  // ============================================================
  var PICK = [['link', 'Profile link'], ['fbads', 'Facebook and Instagram Ads'], ['web', 'Website and data analytics']];
  function mountAdmin(el, o) {
    var state = { data: null, open: null, msg: '', busy: false, adding: 'link' };
    var base = '/api/portal-admin/clients/' + encodeURIComponent(o.clientId) + '/growth';
    function today() { return state.data ? state.data.today : new Date().toISOString().slice(0, 10); }
    function minus(d, n) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); }
    function draw() {
      var d = state.data;
      if (!d) { el.innerHTML = '<div class="gv-adm"><p class="gv-help">Loading growth…</p></div>'; return; }
      var h = '<div class="gv-adm"><div class="gv-adm__h"><div><h3>Growth tracker</h3><p class="gv-help">Paste ' + esc(o.clientName ? o.clientName + '’s' : 'their') + ' profile links. YouTube, TikTok and LinkedIn are read by themselves every day. Instagram, Facebook and X hide their numbers, so type those in about once a week, along with ads and website numbers. Use Log a post to record when posts go out, so the report can find the best times. The client sees the report in their Report tab.</p></div></div>';
      h += '<form class="gv-add" data-g="add"><div class="gv-seg" role="tablist">' + PICK.map(function (p) { return '<button type="button" class="' + (state.adding === p[0] ? 'is-on' : '') + '" data-g="pick" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>';
      if (state.adding === 'link') h += '<div class="gv-add__row"><input class="pa-in" name="url" placeholder="https://www.youtube.com/@channel  ·  tiktok.com/@name  ·  linkedin.com/company/name" autocomplete="off" /><button class="btn btn--primary btn--sm" type="submit">' + (state.busy ? 'Reading…' : 'Track') + '</button></div>';
      else h += '<div class="gv-add__row"><input class="pa-in" name="name" placeholder="' + (state.adding === 'fbads' ? 'Name, e.g. Christmas campaign' : 'Website, e.g. adacooks.com') + '" />' + (state.adding === 'fbads' ? '<input class="pa-in gv-cur" name="currency" value="₦" maxlength="4" aria-label="Currency" />' : '<input class="pa-in" name="url" placeholder="Website link (optional)" />') + '<button class="btn btn--primary btn--sm" type="submit">Add</button></div>';
      h += '<span class="pa-msg gv-msg">' + esc(state.msg) + '</span></form>';
      if (d.accounts.length) {
        h += '<div class="gv-acc">' + d.accounts.map(function (a) {
          var last = a.last, kind = a.kind, isOpen = state.open === a.id;
          var line = kind === 'audience' ? (last && last.m.followers != null ? nice(last.m.followers) + ' ' + (a.platform === 'youtube' ? 'subscribers' : 'followers') + ' · ' + a.days + (a.days === 1 ? ' day' : ' days') + ' tracked' : 'No numbers yet')
            : (a.periods.length ? a.periods.length + (a.periods.length === 1 ? ' period' : ' periods') + ' · latest ' + day(a.periods[0].from) + ' to ' + day(a.periods[0].to) : 'No numbers yet');
          var status = kind !== 'audience' ? '<span class="gv-tag">Typed in</span>' : a.auto ? (a.error ? '<span class="gv-tag is-bad" title="' + esc(a.error) + '">Check failed</span>' : '<span class="gv-tag is-ok">Daily · ' + esc(ago(a.lastOkAt)) + '</span>') : '<span class="gv-tag">Typed in</span>';
          var r = '<div class="gv-acc__i' + (isOpen ? ' is-open' : '') + '"><div class="gv-acc__r"><span class="gv-logo">' + (LOGO[a.platform] || '') + '</span><div class="gv-acc__t"><strong>' + esc(a.name || a.handle || a.label) + '</strong><small>' + esc(a.label) + ' · ' + esc(line) + '</small></div>' + status +
            '<div class="gv-acc__b">' + (a.auto ? '<button type="button" class="pa-link-btn" data-g="check" data-id="' + esc(a.id) + '">Check now</button>' : '') +
            (canLog(a) ? '<button type="button" class="pa-link-btn" data-g="log" data-id="' + esc(a.id) + '">' + (state.log === a.id ? 'Close' : 'Log a post') + '</button>' : '') +
            '<button type="button" class="pa-link-btn" data-g="open" data-id="' + esc(a.id) + '">' + (isOpen ? 'Close' : 'Add numbers') + '</button>' +
            '<button type="button" class="pa-x" data-g="del" data-id="' + esc(a.id) + '" aria-label="Stop tracking">&times;</button></div></div>';
          if (a.error && a.auto) r += '<p class="gv-err">' + esc(a.error) + '</p>';
          if (isOpen) r += numbersForm(a, d.fields[a.platform] || []);
          if (state.log === a.id) r += logForm(a);
          return r + '</div>';
        }).join('') + '</div>';
      }
      h += '</div><div class="gv-adm__rep">' + render(d.report, { admin: true, empty: '' }) + '</div>';
      el.innerHTML = h;
    }
    function canLog(a) { return a.kind === 'audience' && (['instagram', 'facebook', 'x', 'tiktok'].indexOf(a.platform) >= 0 || (a.platform === 'linkedin' && !a.autoPosts)); }
    function nowLocal() { return new Date(Date.now() + ((state.data && state.data.tzMin) || 60) * 60000).toISOString().slice(0, 16); }
    function logForm(a) {
      var h = '<form class="gv-num" data-g="post" data-id="' + esc(a.id) + '"><p class="gv-help">Type when it went out (' + (((state.data && state.data.tzMin) || 60) === 60 ? 'Lagos time' : 'local time') + ') and its numbers from the app’s insights. After about 5 posts the report shows the best day and time to post.</p><div class="gv-num__g">' +
        '<label>Posted on<input class="pa-in" type="datetime-local" name="when" value="' + nowLocal() + '" max="' + nowLocal() + '" /></label>' +
        '<label>' + (a.platform === 'tiktok' ? 'Views' : 'Views or reach') + '<input class="pa-in" name="views" inputmode="numeric" placeholder="0" /></label>' +
        '<label>Likes<input class="pa-in" name="likes" inputmode="numeric" placeholder="0" /></label>' +
        '<label>Comments<input class="pa-in" name="comments" inputmode="numeric" placeholder="0" /></label>' +
        '<label>Link (optional)<input class="pa-in" name="url" placeholder="https://" /></label>' +
        '<label>What it was (optional)<input class="pa-in" name="title" placeholder="e.g. Recipe reel" /></label></div>' +
        '<div class="pa-row"><button class="btn btn--primary btn--sm" type="submit">Save post</button></div>';
      if ((a.logged || []).length) h += '<div class="gv-hist"><small>Logged posts</small>' + a.logged.map(function (p) {
        var d = new Date(Date.parse(p.at) + ((state.data && state.data.tzMin) || 60) * 60000);
        var w = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).toLowerCase();
        return '<div><b>' + esc(w) + '</b><span>' + esc([p.t, p.h[1] ? nice(p.h[1]) + ' views' : '', p.h[2] ? nice(p.h[2]) + ' likes' : '', p.h[3] ? nice(p.h[3]) + ' comments' : ''].filter(Boolean).join(' · ')) + '</span><button type="button" class="pa-x" data-g="delpost" data-id="' + esc(a.id) + '" data-key="' + esc(p.id) + '" aria-label="Delete">&times;</button></div>';
      }).join('') + '</div>';
      return h + '</form>';
    }
    function numbersForm(a, fields) {
      var audience = a.kind === 'audience';
      var h = '<form class="gv-num" data-g="num" data-id="' + esc(a.id) + '"><p class="gv-help">' + (audience ? (a.auto ? 'Add the numbers only you can see (from the app’s insights). The daily check fills in the public ones.' : 'Type today’s numbers from the profile or its insights. Once a week is enough.') :
        a.platform === 'fbads' ? 'From Ads Manager: pick the date range, then copy the totals. Cost per result, click rate, cost per click and return are worked out for you.' : 'From Google Analytics (Reports, then Acquisition or Engagement): pick the date range and copy the totals.') + '</p>';
      h += '<div class="gv-num__g">' + (audience ? '<label>Date<input class="pa-in" type="date" name="date" value="' + today() + '" max="' + today() + '" /></label>'
        : '<label>From<input class="pa-in" type="date" name="from" value="' + minus(today(), 7) + '" /></label><label>To<input class="pa-in" type="date" name="to" value="' + minus(today(), 1) + '" /></label>');
      fields.forEach(function (f) { h += '<label>' + esc(f[1]) + '<input class="pa-in" name="m_' + f[0] + '" inputmode="decimal" placeholder="' + (f[0] === 'spend' || f[0] === 'revenue' ? (a.currency || '₦') : '0') + '" /></label>'; });
      if (a.platform === 'web') h += '<label>Top traffic source (optional)<input class="pa-in" name="note" placeholder="e.g. Instagram, Google search" /></label>';
      h += '</div><div class="pa-row"><button class="btn btn--primary btn--sm" type="submit">Save numbers</button></div>';
      var rows = audience ? (a.manual || []).map(function (s) { return { key: s.d, label: day(s.d), m: s.m }; }) : (a.periods || []).map(function (p) { return { key: p.id, label: day(p.from) + ' to ' + day(p.to), m: p.m }; });
      if (rows.length) {
        var names = {}; fields.forEach(function (f) { names[f[0]] = f[1]; });
        h += '<div class="gv-hist"><small>Saved</small>' + rows.map(function (r) {
          return '<div><b>' + esc(r.label) + '</b><span>' + Object.keys(r.m).filter(function (k) { return names[k]; }).map(function (k) { return esc(names[k]) + ': ' + nice(r.m[k]); }).join(' · ') + '</span><button type="button" class="pa-x" data-g="delnum" data-id="' + esc(a.id) + '" data-key="' + esc(r.key) + '" aria-label="Delete">&times;</button></div>';
        }).join('') + '</div>';
      }
      return h + '</form>';
    }
    async function call(url, opts, keepOpen) {
      try { var d = await o.api(url, opts); state.data = d; state.msg = d.message || ''; if (!keepOpen) state.open = state.open; }
      catch (e) { state.msg = e.message; }
      state.busy = false; draw();
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b || b.tagName === 'FORM') return;
      var g = b.getAttribute('data-g'), id = b.getAttribute('data-id');
      if (g === 'pick') { state.adding = b.getAttribute('data-v'); state.msg = ''; draw(); var i = el.querySelector('.gv-add input'); if (i) i.focus(); }
      if (g === 'open') { state.open = state.open === id ? null : id; state.log = null; draw(); }
      if (g === 'log') { state.log = state.log === id ? null : id; state.open = null; draw(); }
      if (g === 'delpost') { call(base + '/accounts/' + id + '/posts/' + encodeURIComponent(b.getAttribute('data-key')), { method: 'DELETE' }); }
      if (g === 'check') { b.textContent = 'Checking…'; b.disabled = true; call(base + '/accounts/' + id + '/check', { method: 'POST' }); }
      if (g === 'del') { if (confirm('Stop tracking this and delete its history?')) call(base + '/accounts/' + id, { method: 'DELETE' }); }
      if (g === 'delnum') { call(base + '/accounts/' + id + '/numbers/' + encodeURIComponent(b.getAttribute('data-key')), { method: 'DELETE' }); }
    });
    el.addEventListener('submit', function (e) {
      var f = e.target.closest('form[data-g]'); if (!f) return; e.preventDefault();
      var fd = new FormData(f), g = f.getAttribute('data-g');
      if (g === 'add') {
        if (state.busy) return;
        var body = state.adding === 'link' ? { url: fd.get('url') } : { platform: state.adding, name: fd.get('name'), currency: fd.get('currency'), url: fd.get('url') };
        if (state.adding === 'link' && !String(body.url || '').trim()) { state.msg = 'Paste a profile link first.'; draw(); return; }
        state.busy = true; state.msg = state.adding === 'link' ? 'Reading the profile…' : ''; draw();
        o.api(base + '/accounts', { method: 'POST', body: body }).then(function (d) {
          state.data = d; state.msg = d.message || ''; state.busy = false;
          var added = d.accounts[d.accounts.length - 1];
          if (added && (added.kind !== 'audience' || !added.auto)) state.open = added.id;
          draw();
        }).catch(function (err) { state.busy = false; state.msg = err.message; draw(); });
      }
      if (g === 'post') {
        call(base + '/accounts/' + f.getAttribute('data-id') + '/posts', { method: 'POST', body: { when: fd.get('when'), views: fd.get('views'), likes: fd.get('likes'), comments: fd.get('comments'), url: fd.get('url'), title: fd.get('title') } });
      }
      if (g === 'num') {
        var m = {}; fd.forEach(function (v, k) { if (k.indexOf('m_') === 0 && String(v).trim() !== '') m[k.slice(2)] = String(v).trim(); });
        call(base + '/accounts/' + f.getAttribute('data-id') + '/numbers', { method: 'POST', body: { m: m, date: fd.get('date'), from: fd.get('from'), to: fd.get('to'), note: fd.get('note') } });
      }
    });
    draw();
    o.api(base).then(function (d) { state.data = d; draw(); }).catch(function (e) { el.innerHTML = '<div class="gv-adm"><p class="gv-err">' + esc(e.message) + '</p></div>'; });
    return { reload: function () { o.api(base).then(function (d) { state.data = d; draw(); }); } };
  }

  window.FDGrowth = { render: render, mountAdmin: mountAdmin, nice: nice };
})();
