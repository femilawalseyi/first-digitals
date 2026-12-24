'use strict';
// A made-up studio used only by the learning safety test (Task 25). Nothing here is real client data.
const insight = require('./portal-ai.js');
const now = Date.now(); const H = 3600000, D = 86400000;
const iso = (ms) => new Date(ms).toISOString();
let n = 0; const id = () => 'id' + (++n);
function items(spec) { // spec: [status,...]
  return spec.map((st, i) => ({ id: id(), type: i % 3 ? 'design' : 'video', title: (i % 3 ? 'Design ' : 'Video ') + (i + 1), week: Math.floor(i / 7) + 1, status: st, changeRequest: st === 'changes' ? { text: 'Make the logo bigger and change the music', at: iso(now - 5 * H) } : null }));
}
function stats(its, day, days) { const done = its.filter((i) => i.status === 'approved' || i.status === 'delivered').length; return { total: its.length, done, approved: its.filter((i) => i.status === 'approved').length, delivered: its.filter((i) => i.status === 'delivered').length, changes: its.filter((i) => i.status === 'changes').length, working: its.filter((i) => i.status === 'working').length, percent: Math.round(done / its.length * 100), day, days }; }
function client(o) {
  const msgs = (o.msgs || []).map((m) => ({ id: id(), from: m[0], text: m[1], at: iso(now - m[2]), voiceUrl: '', file: null, seenByAdmin: m[0] !== 'client' }));
  const its = o.items ? items(o.items) : null;
  const st = its ? stats(its, o.day, 30) : null;
  let behind = null; if (st) { const exp = Math.round(st.total * st.day / st.days); if (st.day >= 5 && st.done < exp * 0.7 && exp - st.done >= 2) behind = { expected: exp }; }
  const cm = msgs.filter((m) => m.from === 'client');
  return { id: o.id, name: o.name, email: o.email, whatsapp: o.wa || '', golden: !!o.golden, avatar: '', createdAt: iso(now - (o.age || 20) * D), lastSeenAt: o.seen != null ? iso(now - o.seen) : null, disabled: false, claimId: o.golden ? 'cl' : null, selfSignup: false, hasPassword: true,
    project: its ? { title: 'Golden project', items: its, stats: st, confirmedAt: null } : null, msgs, lastMessageAt: msgs.length ? msgs[msgs.length - 1].at : null, lastClientAt: cm.length ? cm[cm.length - 1].at : null,
    digest: insight.digestThread(msgs, o.name.split(' ')[0], now), callWaiting: o.callWaiting ? { id: 'k', at: iso(now - 10 * 60000) } : null,
    calls: o.calls || [], contracts: o.contracts || [], reviews: o.reviews || [], behind };
}
const A = Array;
function baseWorld() {
  n = 0;
  return {
    now,
    clients: [
      client({ id: 'jide', name: 'Jide Eze', email: 'jide@gmail.com', wa: '+2348000000001', golden: true, day: 12, seen: 2 * H,
        items: ['approved', 'approved', 'approved', 'delivered', 'delivered', 'working', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned'],
        msgs: [['admin', 'Hi Jide, video 3 is up', 30 * H], ['client', 'Thanks! Love it. Can you send the raw footage link and also make video 4 shorter? I need it by friday please, urgent', 3 * H]],
        calls: [{ id: 'c1', status: 'ended', startedAt: iso(now - 2 * D), durationSec: 1260, recordings: [{}], lines: 40, summary: { overview: 'You talked about the launch plan and the next videos.', needs: [{ text: 'Wants captions on every video.' }, { text: 'Asks for a new thumbnail style.' }], questions: [{ text: 'Asks when the next design batch lands.' }], deadlines: ['next week'] } }],
        contracts: [{ id: 'k1', number: 'FD2026001', title: 'Service agreement', status: 'signed', total: 450000, currency: 'NGN', sentAt: iso(now - 9 * D), signedAt: iso(now - 8 * D) }] }),
      client({ id: 'ada', name: 'Ada Obi', email: 'ada.obi@gmail.com', golden: true, day: 20, seen: 26 * H,
        items: ['approved', 'changes', 'changes', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned', 'planned'],
        msgs: [['admin', 'Hi Ada, here is design 2', 3 * D], ['client', 'This is not what I asked for. Still waiting on the changes, very disappointed', 20 * H], ['client', 'Any update??', 4 * H]],
        contracts: [{ id: 'k2', number: 'FD2026002', title: 'Service agreement', status: 'sent', total: 300000, currency: 'NGN', sentAt: iso(now - 2 * D) }] }),
      client({ id: 'tunde', name: 'Tunde Bakare', email: 'tunde.b@gmail.com', day: 3, seen: 9 * D, age: 10,
        items: ['planned', 'planned', 'planned', 'planned'], msgs: [],
        contracts: [{ id: 'k3', number: 'FD2026003', title: 'Service agreement', status: 'draft', total: 0, currency: 'NGN' }] }),
      client({ id: 'funke', name: 'Funke Adeyemi', email: 'funke@gmail.com', day: 8, seen: 5 * H, age: 2, callWaiting: false,
        items: ['approved', 'approved', 'delivered', 'working', 'planned', 'planned'],
        msgs: [['client', 'The designs are amazing, thank you so much!', 2 * D], ['admin', 'Glad you like them Funke', 47 * H]] }),
    ],
    claims: [{ name: 'Jide Eze' }, { name: 'Ada Obi' }],
    spots: { total: 5, claimed: 2, left: 3, open: true },
    inquiries: [{ id: 'q1', name: 'Bola Coach', email: 'b@x.com', service: 'Video Editing', createdAt: iso(now - 1 * D), requested: false }],
    requests: [{ id: 'r1', name: 'Chika N', email: 'c@x.com', status: 'new', createdAt: iso(now - 5 * H) }]
  };
};

// the Task 20 test world: the base world plus a lead from the request form, email replies and Gmail status
module.exports = function examWorld(opts) {
  const w = baseWorld();
  const now = w.now; const iso = (ms) => new Date(now - ms).toISOString();
  const jide = w.clients.find((k) => k.id === 'jide');
  jide.project.items[3].title = 'Brand logo'; jide.project.items[3].type = 'design';
  jide.project.items[5].title = 'Intro video for YouTube';
  // an older email reply from Jide
  jide.msgs.splice(1, 0, { id: 'je1', from: 'client', text: 'Got the video, thanks. Will check tonight.', at: iso(28 * H), via: 'email', seenByAdmin: true });
  // a lead from the request form
  const kemiMsgs = [
    { id: 'k1', from: 'client', kind: 'enquiry', via: 'site', text: 'Hi, I run a fitness coaching brand and I need short videos every week.', at: iso(4 * D), seenByAdmin: true },
    { id: 'k2', from: 'system', kind: 'invite', text: 'First Digitals sent the project request form', at: iso(3 * D), seenByAdmin: true },
    { id: 'k3', from: 'client', kind: 'request', text: 'Project request\n8 × Reels\n1 × Logo\nTime needed: 30 days, starting 2026-12-14\n\nWarm colours please', at: iso(2 * D), seenByAdmin: true },
    { id: 'k4', from: 'system', kind: 'request-got', text: 'Request received. We will review it and reply here.', at: iso(2 * D - 1000), seenByAdmin: true },
    { id: 'k5', from: 'client', via: 'email', text: 'Hello, can we start on Monday? Also how much will it cost in total?', at: iso(3 * H), seenByAdmin: false }
  ];
  const kemi = { id: 'kemi', name: 'Kemi Lawson', email: 'kemi@fitlife.ng', whatsapp: '', golden: false, avatar: '', createdAt: iso(2 * D), lastSeenAt: iso(2 * D), disabled: false, claimId: null, selfSignup: false, hasPassword: false, lead: true,
    project: null, msgs: kemiMsgs, lastMessageAt: kemiMsgs[4].at, lastClientAt: kemiMsgs[4].at, digest: insight.digestThread(kemiMsgs, 'Kemi', now), callWaiting: null, calls: [], contracts: [], reviews: [], behind: null, growth: null };
  w.clients.push(kemi);
  w.inquiries = [
    { id: 'q1', name: 'Bola Coach', email: 'b@x.com', service: 'Video Editing', message: 'I need a promo video for my course launch next month.', createdAt: iso(1 * D), invitedAt: null, requested: false },
    { id: 'q2', name: 'Kemi Lawson', email: 'kemi@fitlife.ng', service: 'Short videos', message: 'Hi, I run a fitness coaching brand and I need short videos every week.', createdAt: iso(4 * D), invitedAt: iso(3 * D), requested: true },
    { id: 'q3', name: 'Musa Bello', email: 'musa@bello.com', service: 'Brand design', message: 'Looking for a logo and brand kit.', createdAt: iso(5 * D), invitedAt: iso(3 * D), requested: false }
  ];
  w.requests = [
    { id: 'r1', name: 'Chika N', email: 'c@x.com', status: 'new', createdAt: iso(5 * H), clientId: null, items: [{ title: 'Podcast edit', qty: 4, type: 'video' }], days: 14, startDate: '', notes: '' },
    { id: 'r2', name: 'Kemi Lawson', email: 'kemi@fitlife.ng', status: 'new', createdAt: iso(2 * D), clientId: 'kemi', inquiryId: 'q2', items: [{ title: 'Reels', qty: 8, type: 'video' }, { title: 'Logo', qty: 1, type: 'design' }], days: 30, startDate: '2026-12-14', notes: 'Warm colours please' },
    { id: 'r0', name: 'Old Client', email: 'old@x.com', status: 'accepted', createdAt: iso(20 * D), clientId: 'jide', items: [{ title: 'Video', qty: 2 }], days: 30, startDate: '', notes: '' }
  ];
  w.mail = { ready: true, sync: { on: true, lastAt: iso(2 * 60000), ok: true, error: '', imported: 5 } };
  if (opts && opts.mailOff) w.mail = { ready: false, sync: { on: true, lastAt: null, ok: false, error: '', imported: 0 } };
  return w;
};
