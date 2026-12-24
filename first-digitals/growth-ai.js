'use strict';
// ============================================================
// Growth report writer (in house, no network, no outside AI).
// Turns the daily snapshots and typed-in numbers into a plain-language report:
// what changed, how fast, what worked, what to watch and what to do next.
// Each rule is written from common social media, YouTube, ads and analytics practice.
// ============================================================
const { PLATFORMS, TZ_MIN } = require('./growth.js');
const DAY = 86400000;

// ---------- small helpers ----------
const ms = (d) => Date.parse(d + 'T00:00:00Z');
const dayKey = (t) => new Date((t || Date.now()) + 3600000).toISOString().slice(0, 10);
const round = (v, n) => { const p = Math.pow(10, n || 0); return Math.round(v * p) / p; };
function nice(v) {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  if (a >= 1e9) return s + trim(a / 1e9) + 'B';
  if (a >= 1e6) return s + trim(a / 1e6) + 'M';
  if (a >= 1e4) return s + trim(a / 1e3) + 'K';
  return s + Math.round(a).toLocaleString('en-US');
}
function trim(x) { return (x >= 100 ? Math.round(x) : x >= 10 ? round(x, 1) : round(x, 2)).toString(); }
const plus = (v) => (v > 0 ? '+' : '') + nice(v);
const pctTxt = (p) => (p == null ? '' : (p > 0 ? '+' : '') + (Math.abs(p) >= 10 ? Math.round(p) : round(p, 1)) + '%');
const pct = (a, b) => (b ? ((a - b) / b) * 100 : null);
const pctAbs = (p) => pctTxt(Math.abs(p)).replace('+', '');
function fmtDay(d) { return new Date(ms(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
function money(v, cur) { if (v == null || !isFinite(v)) return '–'; const c = cur || '₦'; return c + (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-US') : round(v, 2).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0 })); }
const MILESTONES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1e6, 2.5e6, 5e6, 1e7, 2.5e7, 5e7, 1e8, 2.5e8, 5e8, 1e9];
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// what counts as strong and healthy monthly growth (%) depends on account size
function bands(size) { const n = size || 0; return n < 10000 ? [10, 3] : n < 100000 ? [6, 2] : n < 1e6 ? [3, 1] : [1.5, 0.5]; }
const monthlyPct = (x) => { const c = x.changes.d30 || x.changes.all; return c && c.pct != null ? c.pct * 30 / Math.max(c.days, 1) : null; };
const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

// value of a metric on or before a day (the closest earlier snapshot)
function at(series, day) { let v = null; for (const p of series) { if (p.d <= day) v = p; else break; } return v; }
function change(series, key, days, nowDay) {
  const last = series.length ? series[series.length - 1] : null; if (!last || last.m[key] == null) return null;
  const target = dayKey(ms(nowDay || last.d) - days * DAY + 3600000 - 3600000);
  let base = at(series.filter((p) => p.m[key] != null), target);
  if (!base) return null;
  if (base.d === last.d) return null;
  const abs = last.m[key] - base.m[key];
  return { abs, pct: pct(last.m[key], base.m[key]), from: base.d, days: daysBetween(base.d, last.d) };
}
function changeSince(series, key, day) {
  const pts = series.filter((p) => p.m[key] != null); if (pts.length < 2) return null;
  const last = pts[pts.length - 1]; const base = pts.find((p) => p.d >= day) || null;
  if (!base || base.d === last.d) return null;
  return { abs: last.m[key] - base.m[key], pct: pct(last.m[key], base.m[key]), from: base.d, days: daysBetween(base.d, last.d) };
}
// daily gains between snapshots that are 1 to 3 days apart (spread evenly over the gap)
function dailyGains(series, key) {
  const pts = series.filter((p) => p.m[key] != null); const out = [];
  for (let i = 1; i < pts.length; i++) {
    const gap = daysBetween(pts[i - 1].d, pts[i].d); if (gap < 1 || gap > 3) continue;
    out.push({ d: pts[i].d, v: (pts[i].m[key] - pts[i - 1].m[key]) / gap });
  }
  return out;
}

// ---------- one audience platform (YouTube, TikTok, LinkedIn, Instagram, Facebook, X) ----------
function audience(acc, snaps, recent, ctx) {
  const P = PLATFORMS[acc.platform] || { label: acc.platform, primary: 'Followers' };
  const series = snaps.slice().sort((a, b) => (a.d < b.d ? -1 : 1));
  const word = P.primary.toLowerCase();
  const out = {
    id: acc.id, platform: acc.platform, kind: 'audience', label: P.label, primaryLabel: P.primary, name: acc.name || acc.handle || P.label, handle: acc.handle || '', url: acc.url || '', avatar: acc.avatar || '',
    status: { auto: !!acc.auto, lastOkAt: acc.lastOkAt || null, lastCheckAt: acc.lastCheckAt || null, error: acc.error || '' },
    current: null, firstDay: series[0] ? series[0].d : null, lastDay: series.length ? series[series.length - 1].d : null,
    changes: {}, stats: [], insights: [], tips: [], series: [], recent: []
  };
  if (!series.length) {
    out.insights.push({ tone: 'info', text: acc.auto ? 'The first reading is on its way. Numbers appear after the first daily check.' : 'Add the first numbers to start tracking.' });
    return out;
  }
  const last = series[series.length - 1];
  out.current = last.m.followers != null ? last.m.followers : null;
  out.series = series.filter((p) => p.m.followers != null).slice(-90).map((p) => [p.d, p.m.followers]);
  const c1 = change(series, 'followers', 1), c7 = change(series, 'followers', 7), c30 = change(series, 'followers', 30);
  const call = changeSince(series, 'followers', series[0].d);
  const cproj = ctx.projectStart && ctx.projectStart > series[0].d ? changeSince(series, 'followers', ctx.projectStart) : null;
  out.changes = { d1: c1, d7: c7, d30: c30, all: call, project: cproj };
  const span = call ? call.days : 0;
  const main = c30 || call; // the change used for the story

  // pace and trend
  const gains = dailyGains(series, 'followers');
  const g7 = gains.filter((x) => x.d > dayKey(ms(last.d) - 7 * DAY)).map((x) => x.v);
  const g14 = gains.filter((x) => x.d > dayKey(ms(last.d) - 14 * DAY) && x.d <= dayKey(ms(last.d) - 7 * DAY)).map((x) => x.v);
  const perDay = main && main.days ? main.abs / main.days : null;
  out.perDay = perDay;
  let trend = null;
  if (g7.length >= 4 && g14.length >= 4) {
    const a = median(g7), b = median(g14); // the middle day, so one viral day does not decide it
    if (a < 0 && a < b) trend = 'dropping';
    else if (b > 0 && a > b * 1.25) trend = 'speeding up';
    else if (b > 0 && a < b * 0.75) trend = 'slowing down';
    else if (b <= 0 && a > 0) trend = 'picking up';
    else trend = 'steady';
  }
  out.trend = trend;
  const best = gains.filter((x) => x.d > dayKey(ms(last.d) - 30 * DAY)).sort((a, b) => b.v - a.v)[0];
  if (best && best.v > 0 && gains.length >= 5) out.best = { day: best.d, gain: Math.round(best.v) };

  // next milestone
  if (out.current != null && perDay > 0 && main && main.days >= 7) {
    const target = MILESTONES.find((x) => x > out.current);
    if (target) { const days = Math.ceil((target - out.current) / perDay); if (days <= 730) out.milestone = { target, days, day: dayKey(Date.now() + days * DAY) }; }
  }

  // the story
  const ins = out.insights, tips = out.tips;
  if (!main) {
    ins.push({ tone: 'info', text: `Tracking started on ${fmtDay(series[0].d)} with ${nice(out.current)} ${word}. The first change shows after the next daily check.` });
  } else {
    const monthly = main.pct != null ? main.pct * (30 / Math.max(main.days, 1)) : null;
    const period = c30 ? 'in the last 30 days' : `since ${fmtDay(main.from)} (${main.days} ${main.days === 1 ? 'day' : 'days'})`;
    if (main.days < 7) {
      ins.push({ tone: 'info', text: `${P.label}: ${main.abs >= 0 ? plus(main.abs) : nice(main.abs)} ${word} since ${fmtDay(main.from)} (${main.days} ${main.days === 1 ? 'day' : 'days'} of readings). A clear trend shows after a full week.` });
    } else if (main.abs > 0) {
      const [strong, healthy] = bands(out.current);
      const tone = monthly >= healthy ? 'win' : 'info';
      ins.push({ tone, text: `${P.label} grew by ${nice(main.abs)} ${word} ${period} (${pctTxt(main.pct)}), about ${nice(Math.max(1, Math.round(perDay)))} a day.` + (monthly >= strong ? ' That is strong growth for an account this size.' : monthly >= healthy ? ' That is healthy growth.' : ' Growth is slow, so there is room to push.') });
    } else if (main.abs === 0) ins.push({ tone: 'watch', text: `${P.label} ${word} stayed the same ${period}. The account needs a push to start growing again.` });
    else ins.push({ tone: 'watch', text: `${P.label} lost ${nice(-main.abs)} ${word} ${period} (${pctTxt(main.pct)}). Check what changed in what was posted, and when.` });
    if (trend === 'speeding up') ins.push({ tone: 'win', text: 'Growth is speeding up: this week brought more new ' + word + ' a day than the week before.' });
    if (trend === 'picking up') ins.push({ tone: 'win', text: 'Growth has started again this week after a flat spell.' });
    if (trend === 'slowing down') ins.push({ tone: 'watch', text: 'Growth slowed this week compared with the week before.' });
    if (trend === 'dropping') ins.push({ tone: 'watch', text: 'The account lost ' + word + ' this week. Look at the last few posts: topic, length and posting times.' });
    if (out.best) ins.push({ tone: 'info', text: `Biggest growth day: ${fmtDay(out.best.day)}, with about ${nice(out.best.gain)} new ${word}. Whatever went out that day or the day before is worth repeating.` });
    if (cproj && cproj.abs > 0 && cproj.days >= 3) ins.push({ tone: 'win', text: `Since the project started on ${fmtDay(ctx.projectStart)}: ${plus(cproj.abs)} ${word} (${pctTxt(cproj.pct)}).` });
    if (out.milestone) ins.push({ tone: 'info', text: `At this pace, ${P.label} reaches ${nice(out.milestone.target)} ${word} around ${fmtDay(out.milestone.day)}.` });
  }

  // platform details
  const st = out.stats;
  st.push({ label: P.primary, value: nice(out.current), sub: c7 ? pctTxt(c7.pct) + ' this week' : '' });
  if (acc.platform === 'youtube') youtube(out, series, recent || [], st, ins, tips, last);
  else if (acc.platform === 'tiktok') tiktok(out, series, st, ins, tips, last);
  else social(out, acc.platform, series, st, ins, tips, last);
  // posting times
  const tm = timing(ctx.posts, acc.platform);
  if (tm) {
    out.timing = tm;
    if (acc.platform === 'youtube') {
      out.recent = [];
      // count uploads from the full list of videos seen, not only today's reading
      const n30 = (ctx.posts || []).filter((p) => !p.repost && Date.now() - Date.parse(p.at) <= 30 * DAY).length;
      const stU = out.stats.find((x) => x.label === 'Uploads (30 days)'); if (stU && n30 > Number(stU.value)) stU.value = String(n30);
    }
  }
  if (acc.platform === 'tiktok' && (!tm || tm.n < 5)) { const pd = postDays(series); if (pd) { out.postDays = pd; if (!tm) out.timing = { metric: 'followers', tz: TZ_LABEL, byDay: true, insights: pd.insights, tips: pd.tips, best: pd.best ? { label: pd.best.label, day: pd.best.day, part: null, range: '', n: pd.best.n } : null, list: [], grid: [] }; } }
  if (span < 7 && main) tips.push({ p: 1, text: `Give it a full week of daily readings for a fair picture of ${P.label}.` });
  return out;
}

function youtube(out, series, recent, st, ins, tips, last) {
  const v7 = change(series, 'views', 7), v30 = change(series, 'views', 30) || changeSince(series, 'views', series[0].d);
  const vid30 = change(series, 'videos', 30) || changeSince(series, 'videos', series[0].d);
  if (last.m.views != null) st.push({ label: 'Total views', value: nice(last.m.views), sub: v7 ? plus(v7.abs) + ' this week' : '' });
  if (last.m.videos != null) st.push({ label: 'Videos', value: nice(last.m.videos), sub: vid30 && vid30.abs > 0 ? plus(vid30.abs) + ' new' : '' });
  if (last.m.watchHours != null) st.push({ label: 'Watch hours (28 days)', value: nice(last.m.watchHours), sub: last.m.followers >= 1000 ? (last.m.watchHours >= 4000 ? 'Meets the 4,000 hours for ads' : nice(4000 - last.m.watchHours) + ' to go for ads') : '' });
  if (v30 && v30.abs > 0) ins.push({ tone: 'win', text: `The channel picked up ${nice(v30.abs)} views ${v30.days >= 28 ? 'in the last 30 days' : `in ${v30.days} days`}.` + (out.changes.d30 && out.changes.d30.abs > 0 && v30.abs > 0 ? ` That is about one new subscriber for every ${nice(Math.max(1, Math.round(v30.abs / out.changes.d30.abs)))} views.` : '') });
  // YouTube Partner Program check
  if (last.m.followers != null && last.m.followers < 1000) tips.push({ p: 2, text: `${nice(1000 - last.m.followers)} more subscribers to reach 1,000, the first step to earning from YouTube ads.` });
  if (!recent.length) return;
  const now = Date.now();
  const vids = recent.map((r) => ({ ...r, t0: Date.parse(r.at), short: /\/shorts\//.test(r.u) })).filter((r) => isFinite(r.t0)).sort((a, b) => b.t0 - a.t0);
  const last30 = vids.filter((r) => now - r.t0 <= 30 * DAY);
  const gapDays = vids[0] ? Math.floor((now - vids[0].t0) / DAY) : null;
  out.recent = vids.slice(0, 6).map((r) => ({ title: r.t, url: r.u, at: r.at, views: r.v, likes: r.l, short: r.short }));
  st.push({ label: 'Uploads (30 days)', value: String(last30.length), sub: gapDays != null ? (gapDays === 0 ? 'Last one today' : `Last one ${gapDays} ${gapDays === 1 ? 'day' : 'days'} ago`) : '' });
  // compare like for like: videos older than 2 days, so new uploads are not judged too early
  const settled = vids.filter((r) => now - r.t0 > 2 * DAY);
  const med = median(settled.map((r) => r.v));
  if (settled.length >= 4 && med > 0) {
    const top = settled.slice().sort((a, b) => b.v - a.v)[0];
    if (top.v >= med * 2) ins.push({ tone: 'win', text: `“${top.t}” got ${nice(top.v)} views, ${round(top.v / med, 1)}× a usual video. Its topic, title and thumbnail are worth repeating.` });
    const weak = settled.filter((r) => r.v < med * 0.4);
    if (weak.length >= 2) tips.push({ p: 3, text: `${weak.length} recent videos got under half the usual views. Compare their titles and thumbnails with the best ones and test new versions.` });
    const sh = settled.filter((r) => r.short), lf = settled.filter((r) => !r.short);
    if (sh.length >= 2 && lf.length >= 2) {
      const ms2 = median(sh.map((r) => r.v)), ml = median(lf.map((r) => r.v));
      if (ms2 > ml * 1.5) tips.push({ p: 3, text: `Shorts get ${round(ms2 / Math.max(ml, 1), 1)}× the views of longer videos here. Keep Shorts coming and use them to point people to the longer videos.` });
      else if (ml > ms2 * 1.5) tips.push({ p: 3, text: `Longer videos get ${round(ml / Math.max(ms2, 1), 1)}× the views of Shorts here. They are the main engine; use Shorts as trailers for them.` });
    }
  }
  const likeRate = (() => { const l = settled.filter((r) => r.v >= 100); if (l.length < 3 || !l.some((r) => r.l > 0)) return null; return l.reduce((n, r) => n + r.l, 0) / l.reduce((n, r) => n + r.v, 0) * 100; })();
  if (likeRate != null) {
    st.push({ label: 'Like rate', value: round(likeRate, 1) + '%', sub: likeRate >= 4 ? 'Very good' : likeRate >= 2 ? 'Normal' : 'Low' });
    if (likeRate < 2) tips.push({ p: 2, text: `Only ${round(likeRate, 1)}% of viewers like the videos (2 to 4% is normal). Ask for the like at a high point in the video, not only at the end.` });
    else if (likeRate >= 4) ins.push({ tone: 'win', text: `${round(likeRate, 1)}% of viewers like the videos, well above the usual 2 to 4%. People enjoy the content.` });
  }
  if (gapDays != null && gapDays > 14) tips.unshift({ p: 1, text: `No new video for ${gapDays} days. Channels that post every week grow faster; plan the next upload this week.` });
  else if (last30.length > 0 && last30.length < 4) tips.push({ p: 2, text: `${last30.length} ${last30.length === 1 ? 'upload' : 'uploads'} in 30 days. Aim for at least one a week, on the same day, so viewers know when to come back.` });
  else if (last30.length >= 8) ins.push({ tone: 'win', text: `${last30.length} uploads in the last 30 days. A steady posting rhythm like this is what YouTube rewards.` });
}

function tiktok(out, series, st, ins, tips, last) {
  const vid7 = change(series, 'videos', 7), vid30 = change(series, 'videos', 30) || changeSince(series, 'videos', series[0].d);
  const l30 = change(series, 'likes', 30) || changeSince(series, 'likes', series[0].d);
  if (last.m.likes != null) st.push({ label: 'Total likes', value: nice(last.m.likes), sub: l30 && l30.abs > 0 ? plus(l30.abs) : '' });
  if (last.m.videos != null) st.push({ label: 'Videos', value: nice(last.m.videos), sub: vid30 && vid30.abs > 0 ? plus(vid30.abs) + ' new' : '' });
  if (last.m.videos && last.m.likes != null) st.push({ label: 'Likes per video', value: nice(last.m.likes / last.m.videos), sub: '' });
  if (last.m.reach7 != null) st.push({ label: 'Video views (7 days)', value: nice(last.m.reach7), sub: '' });
  const f30 = out.changes.d30 || out.changes.all;
  if (vid30 && vid30.abs > 0 && f30 && f30.abs > 0) ins.push({ tone: 'win', text: `Each new video brought about ${nice(Math.round(f30.abs / vid30.abs))} new followers on average.` });
  if (l30 && l30.abs > 0 && vid30 && vid30.abs > 0) ins.push({ tone: 'info', text: `New videos collected about ${nice(Math.round(l30.abs / vid30.abs))} likes each.` });
  if (vid7 && vid7.days >= 6 && vid7.abs === 0) tips.unshift({ p: 1, text: 'No new TikTok this week. TikTok rewards posting often: 3 to 5 videos a week keeps the account in front of people.' });
  else if (vid30 && vid30.days >= 20 && vid30.abs < 8) tips.push({ p: 2, text: `${vid30.abs} new TikToks in ${vid30.days} days. Posting 3 to 5 a week usually lifts reach quickly.` });
  if (last.m.followers > 0 && last.m.likes != null && last.m.videos > 10) {
    const ratio = last.m.likes / last.m.followers;
    if (ratio < 3) tips.push({ p: 3, text: 'Likes are low compared with followers. Start each video with the payoff in the first 2 seconds and use trending sounds.' });
  }
}

function social(out, platform, series, st, ins, tips, last) {
  const P = PLATFORMS[platform];
  if (last.m.posts != null) st.push({ label: 'Posts', value: nice(last.m.posts), sub: '' });
  if (last.m.reach7 != null) st.push({ label: platform === 'instagram' || platform === 'facebook' ? 'Reach (7 days)' : 'Impressions (7 days)', value: nice(last.m.reach7), sub: '' });
  const er = last.m.reach7 > 0 && last.m.eng7 != null ? last.m.eng7 / last.m.reach7 * 100 : null;
  if (er != null) {
    const good = platform === 'linkedin' ? [2, 4] : platform === 'x' ? [1, 3] : [3, 6];
    st.push({ label: 'Engagement rate', value: round(er, 1) + '%', sub: er >= good[1] ? 'Excellent' : er >= good[0] ? 'Good' : 'Below average' });
    if (er >= good[1]) ins.push({ tone: 'win', text: `${round(er, 1)}% of people who saw the posts reacted, commented or shared. That is excellent for ${P.label} (above ${good[1]}%).` });
    else if (er < good[0]) tips.push({ p: 2, text: `Engagement is ${round(er, 1)}% (good is ${good[0]}% or more on ${P.label}). End posts with a question and reply to every comment in the first hour.` });
    // reach compared with last week
    const prev = series.filter((p) => p.m.reach7 != null); if (prev.length >= 2) {
      const a = prev[prev.length - 1], b = prev[prev.length - 2];
      if (daysBetween(b.d, a.d) >= 5 && b.m.reach7 > 0) { const ch = pct(a.m.reach7, b.m.reach7); if (Math.abs(ch) >= 15) ins.push({ tone: ch > 0 ? 'win' : 'watch', text: `Weekly ${platform === 'instagram' || platform === 'facebook' ? 'reach' : 'impressions'} ${ch > 0 ? 'rose' : 'fell'} ${pctAbs(ch)} compared with the week before.` }); }
    }
  } else if (!out.status.auto) tips.push({ p: 4, text: `Add weekly ${platform === 'instagram' || platform === 'facebook' ? 'reach' : 'impressions'} and engagement for ${P.label} to see how well posts land, not only follower numbers.` });
  if (platform === 'linkedin') tips.push({ p: 4, text: 'On LinkedIn, posting 2 to 3 times a week and asking the team to reshare in the first hour gives the biggest lift.' });
  if (platform === 'instagram') tips.push({ p: 4, text: 'On Instagram, Reels reach the most new people; carousels get the most saves. Mix both each week.' });
}

// ---------- posting times: when each post went out, and which days and times do best ----------
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PARTS = [['morning', 'Morning', '6 am to 12 pm'], ['afternoon', 'Afternoon', '12 to 5 pm'], ['evening', 'Evening', '5 to 9 pm'], ['night', 'Night', '9 pm to 6 am']];
const TZ_LABEL = TZ_MIN === 60 ? 'Lagos time' : 'UTC' + (TZ_MIN >= 0 ? '+' : '') + (TZ_MIN / 60);
function local(at) { const d = new Date(Date.parse(at) + TZ_MIN * 60000); return { day: d.getUTCDay(), hour: d.getUTCHours(), min: d.getUTCMinutes(), date: d }; }
function partOf(h) { return h >= 6 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 21 ? 2 : 3; }
function hourTxt(h, m) { const ap = h >= 12 ? 'pm' : 'am'; const hh = h % 12 || 12; return m == null ? hh + ' ' + ap : hh + ':' + String(m).padStart(2, '0') + ' ' + ap; }
function whenTxt(at) { const l = local(at); return DAYS[l.day].slice(0, 3) + ' ' + l.date.getUTCDate() + ' ' + l.date.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) + ', ' + hourTxt(l.hour, l.min); }
const times = (x) => (x >= 10 ? Math.round(x) : round(x, 1)) + '×';

function timing(posts, platform) {
  const now = Date.now();
  const own = (posts || []).filter((p) => !p.repost && p.at && Date.parse(p.at) <= now);
  if (!own.length) return null;
  const hasViews = own.some((p) => p.h && p.h.some((r) => r[1] > 0));
  const metric = hasViews ? (platform === 'youtube' || platform === 'tiktok' ? 'views' : 'reach') : 'reactions';
  // the post's number about a week after it went out (fair for old and new posts alike)
  function value(p) {
    const t0 = Date.parse(p.at); const rows = (p.h || []).map((r) => ({ age: (ms(r[0]) + 12 * 3600000 - t0) / DAY, v: hasViews ? r[1] : r[2] + 2 * (r[3] || 0) }));
    let ok = rows.filter((r) => r.age >= 2);
    if (!ok.length && p.manual && rows.length) ok = rows;
    if (!ok.length) return null;
    ok.sort((a, b) => Math.abs(a.age - 7) - Math.abs(b.age - 7));
    return ok[0].v > 0 ? ok[0].v : null;
  }
  let windowDays = 30;
  let inWin = own.filter((p) => now - Date.parse(p.at) <= 30 * DAY);
  const settled = (l) => l.filter((p) => value(p) != null);
  if (settled(inWin).length < 6) { windowDays = 60; inWin = own.filter((p) => now - Date.parse(p.at) <= 60 * DAY); }
  const scored = inWin.filter((p) => !p.approx).map((p) => ({ p, v: value(p), l: local(p.at), g: p.manual ? 'm' : p.short ? 's' : 'l' })).filter((x) => x.v != null);
  // compare each post with others of the same kind (Shorts with Shorts, long videos with long videos)
  const allMed = median(scored.map((x) => x.v));
  const groupMed = {}; ['m', 's', 'l'].forEach((g) => { const l = scored.filter((x) => x.g === g).map((x) => x.v); groupMed[g] = l.length >= 3 ? median(l) : allMed; });
  scored.forEach((x) => { x.rel = groupMed[x.g] ? x.v / groupMed[x.g] : 1; });
  const relOf = new Map(scored.map((x) => [x.p, x.rel]));

  // habits: when posts actually go out
  const out = { metric, tz: TZ_LABEL, windowDays, posted: inWin.length, n: scored.length, insights: [], tips: [], grid: [], list: [] };
  const timed = inWin.filter((p) => !p.approx);
  const cnt = (f) => { const c = {}; timed.forEach((p) => { const k = f(local(p.at)); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  const dayCnt = cnt((l) => l.day), partCnt = cnt((l) => partOf(l.hour)), hourCnt = cnt((l) => l.hour);
  out.habit = {
    day: dayCnt[0] && dayCnt[0][1] >= 2 && dayCnt[0][1] / Math.max(1, timed.length) >= 0.3 ? Number(dayCnt[0][0]) : null,
    part: partCnt[0] && partCnt[0][1] >= 2 && partCnt[0][1] / Math.max(1, timed.length) >= 0.4 ? Number(partCnt[0][0]) : null,
    hour: hourCnt[0] && hourCnt[0][1] >= 2 ? Number(hourCnt[0][0]) : null,
    partsUsed: partCnt.length
  };
  const sortedAt = inWin.map((p) => Date.parse(p.at)).sort((a, b) => a - b);
  const gaps = sortedAt.slice(1).map((t, i) => (t - sortedAt[i]) / DAY);
  out.gap = gaps.length ? { usual: round(median(gaps), 1), longest: Math.round(Math.max(...gaps)) } : null;

  // performance by day, by time of day, and both
  const bucket = (f) => { const b = {}; scored.forEach((x) => { const k = f(x); (b[k] = b[k] || []).push(x.rel); }); return b; };
  const byDay = bucket((x) => x.l.day), byPart = bucket((x) => partOf(x.l.hour)), bySlot = bucket((x) => x.l.day + '-' + partOf(x.l.hour));
  // compare each slot with all the other posts (not with itself)
  const rank = (b, min) => Object.entries(b).filter(([, l]) => l.length >= min && scored.length - l.length >= 2).map(([k, l]) => {
    const others = Object.entries(b).filter(([k2]) => k2 !== k).reduce((a, [, l2]) => a.concat(l2), []);
    const mo = median(others); return { k, n: l.length, lift: mo ? median(l) / mo : 1 };
  }).sort((a, b2) => b2.lift - a.lift);
  const enough = scored.length >= 5;
  for (let d = 0; d < 7; d++) out.grid.push(PARTS.map((_, p) => { const l = bySlot[d + '-' + p] || []; return l.length ? { n: l.length, lift: round(median(l), 2) } : null; }));
  out.days = DAYS.map((name, d) => ({ name: name.slice(0, 3), n: (byDay[d] || []).length, lift: (byDay[d] || []).length ? round(median(byDay[d]), 2) : null }));
  out.parts = PARTS.map((p, i) => ({ name: p[1], range: p[2], n: (byPart[i] || []).length, lift: (byPart[i] || []).length ? round(median(byPart[i]), 2) : null }));
  const word = metric === 'views' ? 'views' : metric === 'reach' ? 'reach' : 'reactions and comments';
  const thing = platform === 'youtube' || platform === 'tiktok' ? 'videos' : 'posts';
  const ins = out.insights, tips = out.tips;

  // 1. what was noticed about posting times
  let habitTxt = `${inWin.length} ${inWin.length === 1 ? thing.slice(0, -1) : thing} went out in the last ${windowDays} days`;
  if (out.habit.day != null || out.habit.part != null || out.habit.hour != null) {
    const inPart = (p) => (p === 3 ? 'at night' : 'in the ' + PARTS[p][0]);
    const hourOk = out.habit.hour != null && (out.habit.part == null || partOf(out.habit.hour) === out.habit.part);
    habitTxt += ', mostly' + (out.habit.day != null ? ` on ${DAYS[out.habit.day]}s` : '') + (out.habit.part != null ? `${out.habit.day != null ? ' and' : ''} ${inPart(out.habit.part)}` : '') +
      (hourOk ? `${out.habit.day != null || out.habit.part != null ? ',' : ''} around ${hourTxt(out.habit.hour)}` : '');
  }
  habitTxt += ` (${TZ_LABEL}).` + (out.gap && inWin.length >= 3 ? ` A new one about every ${out.gap.usual <= 1 ? 'day' : out.gap.usual + ' days'}.` : '');
  ins.push({ tone: 'info', text: habitTxt });

  if (!enough) {
    ins.push({ tone: 'info', text: `${scored.length} ${scored.length === 1 ? 'post has' : 'posts have'} been out long enough to judge. The best day and time show after about 5.` });
  } else {
    const slots = rank(bySlot, 2), days = rank(byDay, 2), parts = rank(byPart, 2);
    const slot = slots[0] && slots[0].lift >= 1.25 ? slots[0] : null;
    const day = days[0] && days[0].lift >= 1.2 ? days[0] : null;
    const part = parts[0] && parts[0].lift >= 1.2 ? parts[0] : null;
    if (slot) {
      const [d, p] = slot.k.split('-').map(Number);
      out.best = { day: d, part: p, label: `${DAYS[d]} ${PARTS[p][0]}`, range: PARTS[p][2], lift: round(slot.lift, 2), n: slot.n };
      ins.push({ tone: 'win', text: `Best timing: ${DAYS[d]} ${PARTS[p][0]} (${PARTS[p][2]}). Those ${slot.n} ${thing} got ${times(slot.lift)} the ${word} of ${thing} at other times.` });
    } else if (day || part) {
      out.best = { day: day ? Number(day.k) : null, part: part ? Number(part.k) : null, label: day && part ? `${DAYS[day.k]}s, ${PARTS[part.k][0]}` : day ? DAYS[day.k] + 's' : PARTS[part.k][1] + 's', range: part ? PARTS[part.k][2] : '', lift: round(Math.max(day ? day.lift : 0, part ? part.lift : 0), 2), n: day ? day.n : part.n };
    }
    if (day && !(slot && Number(slot.k.split('-')[0]) === Number(day.k))) ins.push({ tone: 'win', text: `Best day: ${DAYS[day.k]}. ${thing[0].toUpperCase() + thing.slice(1)} that went out then got ${times(day.lift)} the ${word} of other days (${day.n} ${thing}).` });
    if (part && !(slot && Number(slot.k.split('-')[1]) === Number(part.k))) ins.push({ tone: 'win', text: `Best time of day: ${PARTS[part.k][0].toLowerCase()} (${PARTS[part.k][2]}), with ${times(part.lift)} the ${word} of other times.` });
    const worstDay = days.length >= 2 ? days[days.length - 1] : null;
    if (worstDay && worstDay.lift <= 0.7) ins.push({ tone: 'watch', text: `${DAYS[worstDay.k]} is the weakest day: ${thing} that went out then got about ${Math.round(worstDay.lift * 100)}% of the ${word} of other days.` });
    const worstPart = parts.length >= 2 ? parts[parts.length - 1] : null;
    if (worstPart && worstPart.lift <= 0.7 && (!worstDay || worstDay.lift > 0.7)) ins.push({ tone: 'watch', text: `${PARTS[worstPart.k][1]} posts (${PARTS[worstPart.k][2]}) do worst, at about ${Math.round(worstPart.lift * 100)}% of the ${word} of other times.` });
    const hasWorst = (worstDay && worstDay.lift <= 0.7) || (worstPart && worstPart.lift <= 0.7);
    if (!slot && !day && !part && hasWorst) tips.push({ p: 2, text: `Avoid ${worstDay && worstDay.lift <= 0.7 ? DAYS[worstDay.k] + 's' : PARTS[worstPart.k][0] + 's'} for important ${thing}; other times do clearly better.` });
    if (!slot && !day && !part && !hasWorst) ins.push({ tone: 'info', text: `No day or time stands out yet: ${thing} do about the same whenever they go out. The content matters more than the timing here.` });
    // advice
    const habitDay = out.habit.day, habitPart = out.habit.part;
    if (out.best && out.best.day != null && habitDay != null && habitDay !== out.best.day) tips.push({ p: 2, text: `Most ${thing} go out on ${DAYS[habitDay]}s, but ${DAYS[out.best.day]}s do better. Schedule the next 2 or 3 for ${DAYS[out.best.day]}${out.best.range ? ' between ' + out.best.range : ''} and compare.` });
    else if (out.best && out.best.part != null && habitPart != null && habitPart !== out.best.part) tips.push({ p: 2, text: `Most ${thing} go out ${habitPart === 3 ? 'at night' : 'in the ' + PARTS[habitPart][0]}, but the ${PARTS[out.best.part][0]} (${PARTS[out.best.part][2]}) does better. Try moving the next few.` });
    else if (out.best && out.best.label) tips.push({ p: 3, text: `Keep posting ${out.best.day != null && out.best.part != null && !/,/.test(out.best.label) ? 'on ' : 'in the slot '}${out.best.label}${out.best.range ? ' (' + out.best.range + ')' : ''}. It is the strongest slot right now.` });
  }
  if (out.habit.partsUsed === 1 && inWin.length >= 4) {
    const only = Number(partCnt[0][0]); const tryP = only === 2 ? 0 : 2;
    tips.push({ p: 3, text: `Every ${thing.slice(0, -1)} went out ${only === 3 ? 'at night' : 'in the ' + PARTS[only][0]}. Try 2 in the ${PARTS[tryP][0]} (${PARTS[tryP][2]}) to see if they do better.` });
  }
  if (out.gap && out.gap.longest >= 10 && inWin.length >= 2) ins.push({ tone: 'watch', text: `The longest break between ${thing} was ${out.gap.longest} days. Steady gaps help ${platform === 'youtube' ? 'YouTube' : 'the app'} keep showing them.` });

  // every post with its time and how it did
  out.list = own.slice(0, 10).map((p) => {
    const rel = relOf.get(p); const last = (p.h || [])[p.h.length - 1] || [];
    return { title: p.t || '', url: p.u || '', at: p.at, when: whenTxt(p.at), value: hasViews ? last[1] || 0 : (last[2] || 0), comments: last[3] || 0, rel: rel != null ? round(rel, 2) : null, young: rel == null && now - Date.parse(p.at) < 2 * DAY, short: !!p.short, manual: !!p.manual };
  });
  return out;
}

// TikTok hides posting times from websites, so new videos are noticed from the daily video count
function postDays(series) {
  const rows = [];
  for (let i = 1; i < series.length; i++) {
    const a = series[i - 1], b = series[i]; if (daysBetween(a.d, b.d) !== 1) continue;
    if (a.m.videos == null || b.m.videos == null || a.m.followers == null || b.m.followers == null) continue;
    rows.push({ d: b.d, posted: b.m.videos > a.m.videos, n: Math.max(0, b.m.videos - a.m.videos), gain: b.m.followers - a.m.followers });
  }
  const recent = rows.filter((r) => r.d >= dayKey(Date.now() - 30 * DAY));
  const on = recent.filter((r) => r.posted), off = recent.filter((r) => !r.posted);
  if (recent.length < 5) return null;
  const out = { days: recent.length, postDays: on.length, insights: [], tips: [] };
  const dow = {}; on.forEach((r) => { const k = new Date(ms(r.d)).getUTCDay(); (dow[k] = dow[k] || []).push(r.gain); });
  const top = Object.entries(dow).sort((a, b) => b[1].length - a[1].length)[0];
  out.insights.push({ tone: 'info', text: `New videos were noticed on ${on.length} of the last ${recent.length} days` + (top && top[1].length >= 2 ? `, most often on ${DAYS[top[0]]}s` : '') + '.' });
  if (on.length >= 2 && off.length >= 2) {
    const a = median(on.map((r) => r.gain)), b = median(off.map((r) => r.gain));
    if (a > 0 && b > 0 && a / b >= 1.3) out.insights.push({ tone: 'win', text: `Days with a new video brought ${times(a / b)} the new followers of days without one. Posting itself drives growth here.` });
    else if (a > 0 && b <= 0) out.insights.push({ tone: 'win', text: 'Followers only grew on days with a new video. Posting is what keeps this account growing.' });
  }
  const best = Object.entries(dow).filter(([, l]) => l.length >= 2).map(([k, l]) => ({ k, g: median(l), n: l.length })).sort((a, b) => b.g - a.g);
  if (best.length >= 2 && best[0].g > 0 && best[0].g >= best[best.length - 1].g * 1.3) { out.best = { day: Number(best[0].k), label: DAYS[best[0].k], n: best[0].n }; out.insights.push({ tone: 'win', text: `Best posting day: ${DAYS[best[0].k]}. Videos that went out then brought the most new followers.` }); }
  return out;
}

// ---------- Facebook and Instagram ads ----------
function adsKpis(m) {
  const k = { spend: m.spend, impressions: m.impressions, reach: m.reach, clicks: m.clicks, results: m.results, revenue: m.revenue };
  k.ctr = m.impressions ? m.clicks / m.impressions * 100 : null;
  k.cpc = m.clicks ? m.spend / m.clicks : null;
  k.cpm = m.impressions ? m.spend / m.impressions * 1000 : null;
  k.cpr = m.results ? m.spend / m.results : null;
  k.roas = m.spend && m.revenue ? m.revenue / m.spend : null;
  k.freq = m.reach ? m.impressions / m.reach : null;
  k.cvr = m.clicks && m.results != null ? m.results / m.clicks * 100 : null;
  return k;
}
function ads(acc, periods) {
  const cur = acc.currency || '₦';
  const list = periods.slice().sort((a, b) => (a.to < b.to ? -1 : 1));
  const out = { id: acc.id, platform: 'fbads', kind: 'ads', label: acc.name || PLATFORMS.fbads.label, currency: cur, periods: list.length, stats: [], insights: [], tips: [], series: [] };
  if (!list.length) { out.insights.push({ tone: 'info', text: 'Add the numbers from Ads Manager for a week or a month to see how the ads perform.' }); return out; }
  const L = list[list.length - 1], Pv = list.length > 1 ? list[list.length - 2] : null;
  const k = adsKpis(L.m), p = Pv ? adsKpis(Pv.m) : null;
  out.range = { from: L.from, to: L.to };
  out.series = list.slice(-12).map((x) => [x.to, x.m.results || 0, x.m.spend || 0]);
  const ch = (a, b) => (p && b != null && a != null && b ? pct(a, b) : null);
  const sub = (a, b, goodUp) => { const c = ch(a, b); if (c == null) return ''; return { text: pctTxt(c) + ' vs before', good: goodUp ? c >= 0 : c <= 0 }; };
  out.stats.push({ label: 'Spent', value: money(k.spend, cur), sub: sub(k.spend, p && p.spend, true).text || '' });
  if (k.results != null) out.stats.push({ label: 'Results', value: nice(k.results), sub: sub(k.results, p && p.results, true) });
  if (k.cpr != null) out.stats.push({ label: 'Cost per result', value: money(k.cpr, cur), sub: sub(k.cpr, p && p.cpr, false) });
  if (k.ctr != null) out.stats.push({ label: 'Click rate (CTR)', value: round(k.ctr, 2) + '%', sub: sub(k.ctr, p && p.ctr, true) });
  if (k.cpc != null) out.stats.push({ label: 'Cost per click', value: money(k.cpc, cur), sub: sub(k.cpc, p && p.cpc, false) });
  if (k.cpm != null) out.stats.push({ label: 'Cost per 1,000 views', value: money(k.cpm, cur), sub: sub(k.cpm, p && p.cpm, false) });
  if (k.roas != null) out.stats.push({ label: 'Return on ad spend', value: round(k.roas, 2) + '×', sub: sub(k.roas, p && p.roas, true) });
  if (k.freq != null) out.stats.push({ label: 'Times each person saw it', value: round(k.freq, 1), sub: '' });
  const ins = out.insights, tips = out.tips;
  const when = `${fmtDay(L.from)} to ${fmtDay(L.to)}`;
  ins.push({ tone: 'info', text: `${when}: ${money(k.spend, cur)} spent` + (k.results != null ? `, ${nice(k.results)} results` + (k.cpr != null ? ` at ${money(k.cpr, cur)} each` : '') : '') + (k.reach ? `, reaching ${nice(k.reach)} people` : '') + '.' });
  if (p && k.cpr != null && p.cpr != null) {
    const c = pct(k.cpr, p.cpr);
    if (c <= -10) ins.push({ tone: 'win', text: `Each result now costs ${pctAbs(c)} less than the period before (${money(p.cpr, cur)} → ${money(k.cpr, cur)}).` });
    else if (c >= 20) ins.push({ tone: 'watch', text: `Each result costs ${pctAbs(c)} more than the period before (${money(p.cpr, cur)} → ${money(k.cpr, cur)}).` });
  }
  if (k.ctr != null) {
    if (k.ctr >= 1.5) ins.push({ tone: 'win', text: `${round(k.ctr, 2)}% of people who saw the ads clicked. That is strong (around 1% is typical), so the creative is catching attention.` });
    else if (k.ctr < 0.8) tips.push({ p: 1, text: `Only ${round(k.ctr, 2)}% clicked (around 1% is typical). Test 2 to 3 new hooks: a bold first 3 seconds, a clear offer and a face on screen.` });
  }
  if (k.freq != null && k.freq > 3.5) tips.push({ p: 1, text: `People saw the same ads ${round(k.freq, 1)} times on average. Above 3 they start to tune out; add fresh creative or widen the audience.` });
  if (k.roas != null) {
    if (k.roas < 1) tips.unshift({ p: 0, text: `The ads brought back ${round(k.roas, 2)}× what they cost, so they are losing money. Pause the weakest ads and move budget to the best one.` });
    else if (k.roas >= 3) ins.push({ tone: 'win', text: `Every ${money(1, cur)} spent brought back ${money(k.roas, cur)} in sales. That is a healthy return; budget can grow by about 20% every few days while it holds.` });
    else ins.push({ tone: 'info', text: `Return on ad spend is ${round(k.roas, 2)}×. Profitable, with room to improve the offer or landing page.` });
  }
  if (k.ctr >= 1 && k.cvr != null && k.cvr < 2 && k.clicks >= 50) tips.push({ p: 2, text: `Plenty of clicks, but only ${round(k.cvr, 1)}% turn into results. The landing page or form is the weak point: make it faster, shorter and match the ad’s promise.` });
  if (p && k.cpm != null && p.cpm && pct(k.cpm, p.cpm) > 30) tips.push({ p: 3, text: `Showing the ads got ${pctAbs(pct(k.cpm, p.cpm))} more expensive. That often happens in busy seasons; a broader audience can bring it down.` });
  const tot = list.reduce((a, x) => ({ spend: a.spend + (x.m.spend || 0), results: a.results + (x.m.results || 0), revenue: a.revenue + (x.m.revenue || 0) }), { spend: 0, results: 0, revenue: 0 });
  if (list.length > 1) ins.push({ tone: 'info', text: `Across all ${list.length} periods: ${money(tot.spend, cur)} spent, ${nice(tot.results)} results` + (tot.results ? ` (${money(tot.spend / tot.results, cur)} each on average)` : '') + (tot.revenue ? `, ${money(tot.revenue, cur)} in sales` : '') + '.' });
  out.kpis = k; out.totals = tot;
  return out;
}

// ---------- website and data analytics ----------
function web(acc, periods) {
  const list = periods.slice().sort((a, b) => (a.to < b.to ? -1 : 1));
  const out = { id: acc.id, platform: 'web', kind: 'web', label: acc.name || PLATFORMS.web.label, url: acc.url || '', periods: list.length, stats: [], insights: [], tips: [], series: [] };
  if (!list.length) { out.insights.push({ tone: 'info', text: 'Add visitors and conversions from Google Analytics for a week or a month.' }); return out; }
  const L = list[list.length - 1], Pv = list.length > 1 ? list[list.length - 2] : null, m = L.m, p = Pv ? Pv.m : null;
  out.range = { from: L.from, to: L.to };
  out.series = list.slice(-12).map((x) => [x.to, x.m.users || x.m.sessions || 0]);
  const cr = m.sessions && m.conversions != null ? m.conversions / m.sessions * 100 : null;
  const pcr = p && p.sessions && p.conversions != null ? p.conversions / p.sessions * 100 : null;
  const pps = m.sessions && m.views ? m.views / m.sessions : null;
  const sub = (a, b, up) => (b ? { text: pctTxt(pct(a, b)) + ' vs before', good: up ? a >= b : a <= b } : '');
  if (m.users != null) out.stats.push({ label: 'Visitors', value: nice(m.users), sub: sub(m.users, p && p.users, true) });
  if (m.sessions != null) out.stats.push({ label: 'Visits', value: nice(m.sessions), sub: sub(m.sessions, p && p.sessions, true) });
  if (m.views != null) out.stats.push({ label: 'Page views', value: nice(m.views), sub: '' });
  if (pps != null) out.stats.push({ label: 'Pages per visit', value: round(pps, 1), sub: pps >= 2 ? 'Good' : 'Low' });
  if (m.conversions != null) out.stats.push({ label: 'Conversions', value: nice(m.conversions), sub: sub(m.conversions, p && p.conversions, true) });
  if (cr != null) out.stats.push({ label: 'Conversion rate', value: round(cr, 2) + '%', sub: cr >= 3 ? 'Strong' : cr >= 1 ? 'Normal' : 'Low' });
  const ins = out.insights, tips = out.tips;
  ins.push({ tone: 'info', text: `${fmtDay(L.from)} to ${fmtDay(L.to)}: ${nice(m.users || m.sessions)} ${m.users != null ? 'visitors' : 'visits'}` + (m.conversions != null ? ` and ${nice(m.conversions)} conversions` : '') + (cr != null ? ` (${round(cr, 2)}% of visits)` : '') + '.' });
  if (p && m.users != null && p.users) { const c = pct(m.users, p.users); if (Math.abs(c) >= 10) ins.push({ tone: c > 0 ? 'win' : 'watch', text: `Visitors ${c > 0 ? 'went up' : 'went down'} ${pctAbs(c)} compared with the period before.` }); }
  if (cr != null && pcr != null && Math.abs(cr - pcr) >= 0.3) ins.push({ tone: cr > pcr ? 'win' : 'watch', text: `Conversion rate ${cr > pcr ? 'improved' : 'dropped'} from ${round(pcr, 2)}% to ${round(cr, 2)}%.` });
  if (cr != null && cr < 1) tips.push({ p: 1, text: `Only ${round(cr, 2)}% of visits convert (1 to 3% is normal). Put one clear call to action at the top of key pages and cut form fields.` });
  if (pps != null && pps < 1.6) tips.push({ p: 3, text: 'Most visitors see one page and leave. Link to related pages and make the next step obvious.' });
  if (L.note) ins.push({ tone: 'info', text: `Top source: ${L.note}.` });
  return out;
}

// ---------- the whole report ----------
function report(g, opts) {
  opts = opts || {};
  const ctx = { projectStart: opts.projectStart || null };
  const accounts = (g && g.accounts) || [];
  const parts = accounts.map((acc) => {
    const P = PLATFORMS[acc.platform]; if (!P) return null;
    if (P.kind === 'audience') return audience(acc, g.snaps.filter((s) => s.a === acc.id), (g.recent || {})[acc.id], { ...ctx, posts: (g.posts || {})[acc.id] || [] });
    const per = g.periods.filter((x) => x.a === acc.id);
    return P.kind === 'ads' ? ads(acc, per) : web(acc, per);
  }).filter(Boolean);
  const aud = parts.filter((x) => x.kind === 'audience' && x.current != null);
  const out = { generatedAt: new Date().toISOString(), hasData: parts.length > 0, parts, wins: [], watch: [], next: [], totals: null, headline: '' };
  if (!parts.length) return out;

  // totals across the audience platforms
  const audience30 = aud.reduce((n, x) => n + ((x.changes.d30 || x.changes.all || {}).abs || 0), 0);
  const base30 = aud.reduce((n, x) => n + (x.current - ((x.changes.d30 || x.changes.all || {}).abs || 0)), 0);
  const total = aud.reduce((n, x) => n + x.current, 0);
  const longest = Math.max(0, ...aud.map((x) => (x.changes.d30 || x.changes.all || {}).days || 0));
  out.totals = { audience: total, gain: audience30, pct: base30 ? pct(total, base30) : null, days: Math.min(30, longest), platforms: aud.length };
  const growing = aud.filter((x) => (x.changes.d30 || x.changes.all) && (x.changes.d30 || x.changes.all).pct != null && (x.changes.d30 || x.changes.all).days >= 7).sort((a, b) => (b.changes.d30 || b.changes.all).pct - (a.changes.d30 || a.changes.all).pct);
  const leader = growing[0] && (growing[0].changes.d30 || growing[0].changes.all).abs > 0 ? growing[0] : null;
  // biggest number of new people, for the headline
  const byAbs = growing.slice().sort((a, b) => (b.changes.d30 || b.changes.all).abs - (a.changes.d30 || a.changes.all).abs);
  const topAbs = byAbs[0] && (byAbs[0].changes.d30 || byAbs[0].changes.all).abs > 0 ? byAbs[0] : null;

  // headline
  const adsP = parts.find((x) => x.kind === 'ads' && x.kpis), webP = parts.find((x) => x.kind === 'web' && x.periods);
  const bits = [];
  if (aud.length && longest > 0) {
    bits.push(audience30 >= 0
      ? `Your audience grew by ${nice(audience30)} people${out.totals.pct != null ? ` (${pctTxt(out.totals.pct)})` : ''} ${longest >= 28 ? 'in the last 30 days' : `in the last ${longest} ${longest === 1 ? 'day' : 'days'}`}${topAbs && aud.length > 1 ? `, most of it on ${topAbs.label}` : ''}, to ${nice(total)} in total.`
      : `Your audience is down ${nice(-audience30)} people ${longest >= 28 ? 'over the last 30 days' : `over ${longest} days`}, now ${nice(total)} in total.`);
  } else if (aud.length) bits.push(`Tracking ${aud.length} ${aud.length === 1 ? 'account' : 'accounts'} with ${nice(total)} followers in total. Growth shows after the next daily check.`);
  if (adsP) bits.push(`Ads: ${adsP.kpis.results != null ? nice(adsP.kpis.results) + ' results' : money(adsP.kpis.spend, adsP.currency) + ' spent'}${adsP.kpis.cpr != null ? ` at ${money(adsP.kpis.cpr, adsP.currency)} each` : ''}${adsP.kpis.roas != null ? `, ${round(adsP.kpis.roas, 2)}× return` : ''}.`);
  if (webP && webP.stats.length) { const v = webP.stats.find((s) => s.label === 'Visitors') || webP.stats[0]; bits.push(`Website: ${v.value} ${v.label.toLowerCase()} in the latest period.`); }
  out.headline = bits.join(' ');

  // the work alongside the growth (never claims it caused it)
  if (opts.items && aud.length && longest >= 7) {
    const since = Date.now() - Math.min(30, longest) * DAY;
    const done = opts.items.filter((i) => { const t = Date.parse(i.firstDeliveredAt || i.deliveredAt || ''); return isFinite(t) && t >= since; });
    const v = done.filter((i) => i.type === 'video').length, d = done.filter((i) => i.type === 'design').length;
    if (v + d > 0) out.work = `Over the same ${Math.min(30, longest)} days we delivered ${[v ? `${v} ${v === 1 ? 'video' : 'videos'}` : '', d ? `${d} ${d === 1 ? 'design' : 'designs'}` : ''].filter(Boolean).join(' and ')}${audience30 > 0 ? `, and your audience grew by ${nice(audience30)}` : ''}.`;
  }

  // wins, watch-outs and next steps, best first
  // best times to post, per platform
  out.bestTimes = parts.filter((x) => x.timing && x.timing.best && x.timing.best.label).map((x) => ({ label: x.label, platform: x.platform, when: x.timing.best.label, range: x.timing.best.range || '', lift: x.timing.best.lift || null, n: x.timing.best.n, byDay: !!x.timing.byDay }));
  out.tz = TZ_LABEL;
  parts.forEach((x) => { if (x.timing) { x.timing.insights.forEach((i) => { if (i.tone !== 'info') x.insights.push({ ...i, timing: true }); }); x.timing.tips.forEach((t) => x.tips.push(t)); } });
  // take turns between platforms so one busy account does not fill the whole list
  const pick = (tone, max) => { const lists = parts.map((x) => x.insights.filter((i) => i.tone === tone).map((i) => ({ label: x.label, text: i.text }))); const res = []; for (let r = 0; res.length < max && lists.some((l) => l.length > r); r++) lists.forEach((l) => { if (l[r] && res.length < max) res.push(l[r]); }); return res; };
  out.wins = pick('win', 6); out.watch = pick('watch', 5);
  const tips = [];
  parts.forEach((x) => x.tips.forEach((t) => tips.push({ label: x.label, text: t.text, p: t.p == null ? 3 : t.p })));
  if (aud.length >= 2 && leader) {
    const lag = growing[growing.length - 1];
    if (lag && lag !== leader && monthlyPct(lag) < bands(lag.current)[1] && monthlyPct(leader) >= bands(leader.current)[1]) tips.push({ label: 'All platforms', p: 2, text: `${leader.label} is growing fastest. Reuse its best content on ${lag.label}, cut to fit, so the same work grows both.` });
  }
  if (!adsP && aud.length) tips.push({ label: 'All platforms', p: 5, text: 'Once a post does well on its own, a small ad budget behind it is the cheapest way to reach more of the same people.' });
  const seen = new Set();
  out.next = tips.sort((a, b) => a.p - b.p).filter((t) => (seen.has(t.text) ? false : seen.add(t.text))).slice(0, 6);
  return out;
}

module.exports = { report, _t: { audience, ads, web, nice, pct } };
