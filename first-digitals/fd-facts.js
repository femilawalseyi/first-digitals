'use strict';
// Task 50: what the team AI knows about First Digitals itself — the website, the offers, how clients start,
// pricing, contact, the client portal, approvals — plus what the business brain learnt from the chats
// (competitive edge, what customers want, client problems, trends, the team and why people leave).
// answer(q, ctx) returns { text, fd: topic } or null. It only answers clear questions about the company.

const SITE = {
  name: 'First Digitals', alt: 'F1rst Digitals', tagline: 'We go Above and Beyond', url: 'first-digitals.vercel.app',
  intro: 'a creative and digital team focused on practical brand growth',
  pitch: 'From visual identity, video and websites to social media management, paid campaigns and performance tracking, First Digitals gives a business everything it needs to stand out and convert customers.',
  disciplines: [
    ['Video Editing', 'story-driven cuts, pacing, sound design and colour grading built to hold attention from the first frame'],
    ['Graphic Design', 'sharp key visuals, campaign creative, pitch decks and digital collateral'],
    ['Branding', 'complete identity systems: positioning, marks, typography, colour palettes and guidelines'],
    ['Motion Design', 'kinetic typography, 2D/3D animation, logo reveals and product explainers'],
    ['Social Media Management', 'content direction, publishing calendars and social creative that grows loyal communities'],
    ['Websites', 'fast, responsive, custom-built websites designed to command authority and turn visitors into clients'],
    ['UI/UX Design', 'user journeys, wireframes, design systems and interfaces for web and mobile products'],
    ['Ads Expertise', 'high-performing paid creative and targeted campaigns built for measurable reach and return'],
    ['Data Analytics', 'clear reporting, funnel diagnostics and audience insights that turn numbers into growth decisions'],
  ],
  whatsapp: '+234 702 671 9003', phone: '+234 702 671 9003', email: 'femilawalseyi@gmail.com',
  spots: 5, claimed: 0,
};
const LOWER = (s) => String(s || '').toLowerCase();
const list = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mName = (mk) => { const m = /^(\d{4})-(\d{2})$/.exec(String(mk || '')); return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : String(mk || ''); };
const REASON = { pay: 'pay', burnout: 'burnout and workload', japa: 'relocating abroad (japa)', school: 'going back to school', business: 'starting their own business', career: 'a career change', conduct: 'conduct', performance: 'performance', absent: 'repeated absence', warning: 'HR warnings', other: 'other reasons' };
const KIND = { quit: 'quit', fired: 'were let go', other: 'left for other interests' };

function facts(ctx) {
  const co = (ctx && (ctx.company || ctx.co)) || {};
  const ph = String(co.whatsapp || co.phone || '').replace(/\D/g, '');
  const real = ph.length >= 10 && !/^0*(1234|5555)/.test(ph);
  return { ...SITE, whatsapp: real && co.whatsapp ? co.whatsapp : SITE.whatsapp, phone: real && co.phone ? co.phone : SITE.phone, email: /@/.test(co.email || '') && !/example\.|test\./.test(co.email) ? co.email : SITE.email, spots: Number.isFinite(+co.coachSpots) && co.coachSpots !== undefined ? +co.coachSpots : SITE.spots, claimed: Number.isFinite(+co.coachClaimed) && co.coachClaimed !== undefined ? +co.coachClaimed : SITE.claimed };
}

// ---- the brain (what was learnt from the chats); ctx.brain is business-brain summary() output ----
function brainOf(ctx) { const b = ctx && ctx.brain; return b && b.report ? b : null; }
function exitStats(b) {
  const gone = (b.people || []).filter((p) => p.left);
  const by = {}; const kind = {};
  gone.forEach((p) => { const d = p.reason === 'fired' ? p.detail || 'other' : p.detail || p.reason; by[d] = (by[d] || 0) + 1; kind[p.reason] = (kind[p.reason] || 0) + 1; });
  return { gone, by: Object.entries(by).sort((x, y) => y[1] - x[1]), kind };
}

const TOPICS = [];
const T = (id, test, say) => TOPICS.push({ id, test, say });

// ---------- our other name / do we offer X ----------
T('alias', (t) => /\bf1rst digitals\b/.test(t) || /\b(other|alternate|alternative|short) name\b/.test(t) && /\b(we|our|first digitals|company)\b/.test(t),
(t, f) => `F1rst Digitals is just another way of writing First Digitals, our name. We're ${f.intro}: nine disciplines from video editing and design to websites, ads and data analytics. Our tagline is "${f.tagline}".`);
const OFFER = [
  [/\b(video edit\w*|editing videos?|edit videos?)\b/, 0], [/\b(graphic design|graphics|flyers?|banners?|posters?|pitch decks?)\b/, 1], [/\b(brand(ing)?|brand identity|logos?|logo design)\b/, 2],
  [/\b(motion( design| graphics)?|animations?|animate|explainers?|logo reveals?)\b/, 3], [/\b(social media( management)?|manage (our |their )?(social|instagram|tiktok|pages?)|content calendars?)\b/, 4],
  [/\b(websites?|web design|landing pages?)\b/, 5], [/\b(ui ?\/? ?ux|app design|user experience|wireframes?)\b/, 6], [/\b(ads|adverts?|advertising|paid (ads|campaigns?)|facebook ads|google ads|meta ads)\b/, 7], [/\b(analytics|data analysis|reporting|insights|tracking)\b/, 8],
];
const NOT_OFFERED = /\b(drone( shots?| footage)?|photography|photoshoots?|photo shoots?|printing|print(ed)? (flyers|materials)|merch\w*|t-?shirts?|voice ?overs?|copywriting|seo|podcasts?|music production|mobile apps?|app development|coding)\b/;
T('offer', (t) => /^(do|does|can|could) (we|you guys|first digitals|fd|the company|our company) (do|offer|make|handle|provide|create|sell|build)\b|^(we dey|una dey) (do|build|make)\b|^is (\w+ ){1,3}(one of )?(our|a) services?\b/.test(t) && (OFFER.some(([r]) => r.test(t)) || NOT_OFFERED.test(t)),
(t, f, b) => {
  const hit = OFFER.find(([r]) => r.test(t));
  if (hit) { const [n, d] = f.disciplines[hit[1]]; return `Yes, we do. ${n} is one of our nine disciplines (${d}). It's priced by custom quote once we see the brief.`.replace('Websites is one', 'Websites are one'); }
  const m = t.match(NOT_OFFERED)[0]; const un = b && (b.report.unmet || []).find((x) => LOWER(x.label).includes(m.split(' ')[0]));
  return `No, ${m} ${/s$/.test(m) ? "aren't" : "isn't"} one of our nine disciplines, so we don't sell ${/s$/.test(m) ? 'them' : 'it'} on ${/s$/.test(m) ? 'their' : 'its'} own.${un ? ` Clients have asked for it ${un.n} time${un.n === 1 ? '' : 's'} recently, so I've flagged it in the monthly study.` : ''} If a client needs it as part of a bigger project, check with the admin; we may be able to arrange it.`;
});

// ---------- prices ----------
T('price', (t) => (/\b(how much|price|prices|pricing|price list|cost|costs|charge|charges|rate|rates|fee|fees|budget|quote|quotation|naira|dollars?)\b/.test(t) || /\bhow much\b.*\bpackages?\b/.test(t))
  && !/\b(coach(es)?|spots?)\b/.test(t) && !/\bwhat happens after\b/.test(t)
  && !/\b(salary|salaries|paid me|my pay|pay me|payday|pay day|payslip|stipend|allowance|bonus|how much time|how many|data plan|transport|fuel|rent|food|bread|rice)\b/.test(t)
  && /\b(we|our|us|first digitals|fd|client|clients|customer|customers|video|videos|reel|reels|logo|website|websites|design|flyer|edit|editing|branding|project|projects|service|services|coaches|coach|ad|ads|package|packages|thumbnail|animation|you guys|it)\b/.test(t),
(t, f) => `We price by custom quote, with one fixed price: the coaches offer is $1,500 per month. For everything else: the client sends a brief, we review it and agree the formats and deliverables, then the admin sends a clear quote that says what is included before any work starts. So apart from the coaches offer, please don't give a client a figure yourself; if a client asks, tell them we'll quote once we've seen the brief, and pass it to the admin.`);

// ---------- how clients start ----------
T('start', (t) => /\bwhat happens (after|when|once) (a |the )?(new )?(client|customer|coach|someone|they) (sends?|submits?|fills?) (a |the |in )?(brief|form|request)\b/.test(t) || /\b(how (do|does|can|should|would|will) (a |new |the )?(clients?|customers?|people|someone|brands?|coach(es)?|they|we onboard|we take on)|get started|getting started|onboard\w*|start (a|their|the|working with|with) |new client|sign up|request (a |the )?(project|quote)|send (a |the )?brief|hire (us|first digitals|fd)|work with us|become a client)\b/.test(t)
  && /\b(start|started|begin|onboard\w*|sign up|request|brief|hire|work with us|become|get|join|new client)\b/.test(t)
  && !/\b(my (task|piece|video|reel|work)|start (my|the) (day|edit|task|video))\b/.test(t) || /\bwhat happens (after|when|once)\b.*\b(brief|form|request)\b/.test(t) && /\b(client|customer|coach|someone|they)\b/.test(t),
(t, f) => `How a new client starts with First Digitals:\n1. Send a project brief: on the website (Start a project) they share what they're building or recording, links to their channel or site, and which services they want.\n2. Review and scope: we review the brief and follow up to agree the format and the right mix of deliverables.\n3. Quote and next steps: the admin sends a clear quote and what's included. Nothing is committed until the deliverables are agreed.\nOnce the brief comes back, their chat and their project portal open, and they can follow everything there. They can also reach us on WhatsApp ${f.whatsapp} or email ${f.email}.`);

// ---------- websites ----------
T('websites', (t) => !/^(do|does|can|could) (we|you guys|first digitals|fd) (do|offer|make|build) (ads|logos?)\b/.test(t) && /\b(websites?|web ?sites?|web design|web dev\w*|landing pages?|e-?commerce sites?|online stores?|wordpress|shopify)\b/.test(t) && /\b(do we|can we|we do|we build|we make|we offer|first digitals|fd|our|does (the company|first digitals|fd)|is (web|website))\b/.test(t) && !/\b(our website (is|says|shows|has)|update (the|our) website|on (the|our) website)\b/.test(t),
(t, f) => `Yes. Websites are one of our nine disciplines: fast, responsive, custom-built websites designed to command authority and turn visitors into clients. We pair them with UI/UX design, branding and analytics when a client needs the full picture. Like everything else, a website is priced by custom quote after we see the brief.`);

// ---------- coaches offer / spots ----------
T('spots', (t) => /\b(spots?|slots?|places?|seats?)\b/.test(t) && /\b(coach(es)?|offer|available|left|claimed|remaining|how many|open)\b/.test(t),
(t, f) => `The coaches offer has ${f.spots} spots and ${f.claimed} ${f.claimed === 1 ? 'has' : 'have'} been claimed so far, so ${Math.max(0, f.spots - f.claimed)} ${f.spots - f.claimed === 1 ? 'is' : 'are'} still open. A coach claims one with the "Claim your spot" button on the website (name, email, optional WhatsApp); they get a confirmation email and a password to their account.`);
T('coaches', (t) => /\b(coach(es|ing)?|course creators?|educators?)\b/.test(t) && /\b(offer|package|service|deal|what|tell|explain|about|page|do we|for)\b/.test(t) && !/\b(my coach|football|life coach me)\b/.test(t),
(t, f) => `${/\b(how much|price|pricing|cost|costs|charge|fee|rate)\b/.test(t) ? 'The coaches offer costs $1,500 per month. ' : ''}The coaches offer is "Video editing and branded content for coaches". It's for coaches, educators and course creators who record spoken videos, lessons or talks. It can include:\n1. Video editing: spoken recordings, course modules and short clips cut from longer sessions, with clean pacing, audio and captions.\n2. Brand and visual consistency: thumbnail style, caption treatments, lower thirds, typography and colours, so everything looks like one brand.\n3. Social content and design: carousels, quote cards, topic graphics and launch visuals.\nIt costs $1,500 per month, the exact deliverables are agreed after the brief, and it has ${f.spots} spots (${f.claimed} claimed). The page is ${f.url}/video-editing-for-coaches.`);

// ---------- contact ----------
T('contact', (t) => /\b(whatsapp|phone|number|email|e-mail|mail|contact|call (us|the company)|reach (us|the company|first digitals))\b/.test(t) && /\b(our|we|us|company|first digitals|fd|business|agency|office|official)\b/.test(t) && !/\b(client's|customer's|clients' (number|phone|email)|(the|this|that|a) client'?s? (number|phone|email|whatsapp)|my (number|phone|email)|his|her|their) ?(number|phone|email|whatsapp)?\b/.test(t.replace(/\b(clients|customers) (whatsapp|call|email|reach|contact|message|text)\b/g, 'people $2')),
(t, f) => /whatsapp/.test(t) ? `Our WhatsApp number is ${f.whatsapp}. The same number takes calls, and the email is ${f.email}.` : /e-?mail|mail/.test(t) && !/phone|number/.test(t) ? `Our email is ${f.email}. WhatsApp and phone: ${f.whatsapp}.` : `First Digitals: WhatsApp and phone ${f.whatsapp}, email ${f.email}. Clients can also send a brief from the website.`);

// ---------- approvals ----------
T('approve', (t) => /\b(approv\w*|sign[- ]?off|request changes|ask for changes|accept (the|a) (video|piece|work))\b/.test(t) && /\b(client|clients|customer|customers|they|how)\b/.test(t) && !/\b(hr|warning|leave|pay|salary|my (leave|request))\b/.test(t),
(t, f) => `Clients approve in their portal. When a piece is delivered it shows in their Roadmap and Reviews; they open it, watch or view it, then tap Approve, or Request changes and write what they want changed. They can approve several pieces at once. If they ask for changes, the piece comes back to us marked "changes", we fix it, and it goes through review again before they see it. The client never sees worker names; every reply shows as First Digitals.`);

// ---------- portal ----------
T('portal', (t) => (/\b(portal|client app|my project|my-project|client area|client dashboard|roadmap)\b/.test(t) && /\b(what|how|for|explain|tell|about|does|is|use)\b/.test(t)) || /\bwhere (do|does|can|will) (the |a |our )?(clients?|customers?) (see|check|follow|track|view)\b/.test(t),
(t, f) => `The portal is the client's own app (My project). It opens once their brief comes back, and has four parts they can swipe between:\n1. Roadmap: every piece and its status (planned, working, delivered, changes, approved).\n2. Messages: their chat with us; replies show as First Digitals.\n3. Reviews: where they approve a piece or ask for changes.\n4. Report: a free progress report.\nSo the client always knows where the work is without having to ask.`);

// ---------- disciplines / intro film / programs / who we serve ----------
T('disciplines', (t) => /\b(nine|9) (disciplines|services)\b|\bdisciplines\b|\bfull list of (our )?services\b|\b(services|disciplines) on (the|our) (website|site)\b/.test(t),
(t, f) => `Our nine disciplines, one standard:\n${f.disciplines.map(([n, d], i) => `${i + 1}. ${n}: ${d}.`).join('\n')}`);
T('film', (t) => /\b(intro(duction)? (film|video)|agency (film|video)|about us video|company video)\b/.test(t),
(t, f) => `Our agency introduction film is coming soon. The About section on the website will show it once it's uploaded.`);
T('programs', (t) => /\b(programs?|programmes?|cohorts?|training programs?)\b/.test(t) && /\b(do we (have|run|offer)|our (programs?|programmes?|cohorts?)|first digitals (programs?|programmes?)|programs? (section|page|on the website))\b/.test(t) && !/\b(brand|colou?rs?|logo|video|brief)\b/.test(t),
(t, f) => `The website has a Programs section, "Learn, build and grow with First Digitals". The programs themselves aren't published yet; the admin will announce them.`);
T('who', (t) => /\b(who (are|is) our (clients|customers|target|market|audience)|who do we (serve|work with|help)|our (target )?(market|audience|customers|clients) (is|are)|what kind of clients)\b/.test(t),
(t, f) => `We work with ambitious brands, founders and institutions that want to grow, and we have a dedicated offer for coaches and course creators. Most clients come for video, design and social content, then add branding, websites, ads or analytics.`);
T('unsure_terms', (t) => /\b(turnaround|delivery time|how long (does|do|will) (a|the|it|projects?|videos?)|revision rounds?|how many revisions|refunds?|cancel\w*|source files?|who owns the files)\b/.test(t) && /\b(we|our|client|clients|first digitals|fd|policy|usually|normally|standard|take)\b/.test(t),
(t, f) => `That isn't fixed yet. Turnaround, revision rounds, source-file handover and refunds are agreed per project in the quote, so the admin confirms them with each client. If a client asks, tell them it will be in their quote, and check with the admin.`);

// ---------- what the brain learnt ----------
T('edge', (t) => /\b(competitive (edge|advantage)|our (edge|advantage|strength|strengths|selling point|usp)|why (do )?(clients|customers|people) (choose|pick|come to|stay with|like) us|what makes us (different|special|better|stand out)|what are we (good|best|known) (at|for)|why us|(our|the company'?s|first digitals'?) (biggest|main|greatest|top|real) (strength|edge|advantage)|what (do|does) (clients|customers) (love|like|praise) (about|in) us)\b/.test(t),
(t, f, b) => {
  if (b) {
    const r = b.report; const top = (r.edges || []).map((e) => LOWER(e.label));
    const hist = (b.edgeHistory || []); const first = hist[0];
    if (/\b(change[ds]?|changing|over time|history|before|used to|evolv\w*)\b/.test(t) && hist.length > 1) return `Yes. How our competitive edge moved, from the client chats:\n${hist.slice(-8).map((h) => `• ${mName(h.month)}: ${list(h.edges.map(LOWER))}`).join('\n')}\nRight now it's ${list(top)}. I only change my mind when a new edge stays clearly ahead, so a single good or bad month doesn't flip it.`; const changes = hist.filter((h, i) => i && h.edges.join() !== hist[i - 1].edges.join()).length;
    return `From ${b.months} months of client chats (${(b.totals.messages || 0).toLocaleString('en-US')} messages), our competitive edge right now is ${list(top)}. That's what clients praise most, and what they say when they compare us with other providers.${first ? ` It has changed: in ${mName(first.month)} it was ${list(first.edges.map(LOWER))}. I changed my mind ${changes} time${changes === 1 ? '' : 's'} as the chats changed.` : ''}`;
  }
  return `What sets First Digitals apart: one team for nine disciplines (video, design, branding, motion, social, websites, UI/UX, ads and analytics), every piece reviewed before the client sees it, and full transparency, because clients follow their work in the portal and get free reports. I'll get sharper on this as I read more client chats; each month I'll report what clients actually praise.`;
});
T('want', (t) => /\b(what (are|do) (our )?(clients|customers) (want|looking for|asking for|ask for|need)|what do (clients|customers) ask (for|about)( most)?|most requested|what should we (offer|add|build)|features? (to|we should) (add|build)|what (new )?services should we)\b/.test(t),
(t, f, b) => {
  if (!b) return `I don't have the monthly study loaded yet. Once it runs, I'll list what clients ask for most, what we turn down, and the features worth building.`;
  const r = b.report; const w = (r.customersWant || []).slice(0, 3).map((x) => LOWER(x.label)); const un = (r.unmet || []).slice(0, 2).map((x) => `${LOWER(x.label)} (${x.n})`); const fe = (r.features || []).slice(0, 3).map((x) => `${x.label}: ${x.why}`);
  return `This month clients asked most for ${list(w)}.${un.length ? ` We turned down requests for ${list(un)}.` : ''}${(r.newAsks || []).length ? ` New things they've started asking for: ${list(r.newAsks.slice(0, 4).map((x) => `${x.label} (since ${mName(x.since)})`))}.` : ''}\nWhat I'd build next:\n${fe.map((x, i) => `${i + 1}. ${x}`).join('\n')}`;
});
T('problems', (t) => /\b((client|customer)s?'? (problems?|issues|complaints|pain points|struggles)|what (problems|issues) do (our )?(clients|customers) (have|face|go through)|what do (clients|customers) complain about|biggest (problem|issue|complaint))\b/.test(t),
(t, f, b) => {
  if (!b) return `I'll know this properly once the monthly study runs over the client chats.`;
  const p = (b.report.problems || []).slice(0, 4);
  return `The client problems that cost us most this month (ranked by how often they come up and how much they hurt):\n${p.map((x, i) => `${i + 1}. ${x.label}: ${x.per100} per 100 clients${x.change ? ` (${x.change > 0 ? 'up' : 'down'} ${Math.abs(x.change)}% on last month)` : ''}`).join('\n')}`;
});
T('trends', (t) => (/\b(trends?|trending|new asks?|what'?s new (with|among) (clients|customers)|discover\w*)\b/.test(t) || /\bwhat new (things|services|stuff)\b.*\b(clients|customers)\b.*\b(ask|asking|want|wanting|request\w*)\b/.test(t)) && /\b(clients|customers|business|we|our|market|found|seen|notice\w*|asking)\b/.test(t),
(t, f, b) => {
  if (!b || !(b.discovered || []).length) return `I haven't spotted any new trends in the client chats yet.`;
  return `New things I noticed clients asking for, before we offered them:\n${b.discovered.map((d, i) => `${i + 1}. ${d.label}: first heard ${mName(d.first)}${d.offered ? `, we started offering it ${mName(d.offered)}` : ', not offered yet'}`).join('\n')}`;
});
T('teamsize', (t) => !/\b(left|leave|quit|resigned|fired|sacked)\b/.test(t) && /\b(how many (workers|staff|people|employees|team members|editors|designers)|team size|size of (the|our) team|how big is (the|our) team|headcount)\b/.test(t) && !/\bclient/.test(t),
(t, f, b, ctx) => {
  if (b) { const tt = b.totals; return `We have ${b.report.numbers.workers} people on the team now. We started with ${tt.startTeam} in ${mName(b.since)}, and ${tt.workersEver} people have worked here in total; ${tt.workersLeft} of them have left. The most we've had at once is ${tt.maxTeam}.`; }
  const n = ((ctx && ctx.team) || []).length; return n ? `There are ${n} people on the team right now. The Team tab has the live list.` : '';
});
T('leave', (t) => /\b(why (do|did|are|have) (our |the )?(workers|staff|people|employees|team members|editors|designers) (leave|leaving|left|quit|quitting|resign\w*)|why (people|workers|staff) (leave|quit)|staff turnover|turnover|attrition|reasons? (for|why) (workers|people|staff) (leave|left|quit)|how many (workers|staff|people|employees|team members) (have |has )?(left|quit|resigned|been fired|been let go))\b/.test(t),
(t, f, b) => {
  if (!b || !(b.people || []).length) return `I don't have the team history loaded, so I can't say for sure. From what workers say most often: pay, burnout from heavy weeks, relocating abroad, school and starting their own business.`;
  const s = exitStats(b); const n = s.gone.length;
  const kinds = Object.entries(s.kind).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${v} ${KIND[k] || k}`);
  return `${n} people have left in ${b.months} months: ${list(kinds)}. The main reasons:\n${s.by.slice(0, 5).map(([k, v], i) => `${i + 1}. ${REASON[k] || k}: ${v} (${pct(v, n)}%)`).join('\n')}${(() => { const fix = s.by.filter(([k]) => ['pay', 'burnout'].includes(k)); const q = s.gone.filter((p) => p.reason === 'quit' && p.detail); const warned = q.filter((p) => (p.signals || []).includes(p.detail)).length; const nm = fix.map(([k], i) => (k === 'pay' ? (i ? 'pay' : 'Pay') : (i ? 'burnout' : 'Burnout'))); return (fix.length ? `\n${nm.join(' and ')} ${fix.length > 1 ? 'are' : 'is'} the part we can fix ourselves (${fix.reduce((n, x) => n + x[1], 0)} of ${n} exits).` : '') + (q.length ? `\n${warned} of the ${q.length} people who quit had raised that same reason in the chats before they left${warned / q.length >= 0.5 ? ', so the warning signs are usually there.' : warned ? ', so the signs are sometimes there; regular check-ins catch the rest.' : '. They rarely say it first, so ask in regular check-ins.'}` : ''); })()}`;
});
T('risk', (t) => /\b(who (is|might|may|could) (likely to )?(leave|quit|resign)|at risk|flight risk|which (workers|clients|customers) (might|may|could) (leave|quit|go))\b/.test(t),
(t, f, b, ctx) => {
  if (!b) return `I need the monthly study loaded to say who is at risk.`;
  const c = (b.report.clientsAtRisk || []).slice(0, 5); const w = ((b.report.team || {}).atRisk || []).slice(0, 5);
  const who = (x) => `${x.name || x.id}${x.role ? ' (' + x.role + ')' : ''}: ${x.p}%${(x.why || []).length ? ', ' + list(x.why) : ''}`;
  const ad = ctx && ctx.isAdmin; const onlyClients = /\b(clients?|customers?)\b/.test(t) && !/\b(workers?|staff|team|employees|people)\b/.test(t);
  if (!ad && /\b(workers?|staff|team|who)\b/.test(t) && !/\bclients?|customers?\b/.test(t)) return `That's for the admin to see; I don't share who might leave.`;
  return `${c.length ? `Clients who might leave in the next 2 months:\n${c.map((x, i) => `${i + 1}. ${who(x)}`).join('\n')}` : 'No clients are clearly at risk this month.'}${ad && !onlyClients ? (w.length ? `\nTeam members who might leave:\n${w.map((x, i) => `${i + 1}. ${who(x)}`).join('\n')}` : '\nNo one on the team is clearly at risk this month.') : ''}\nThese are warnings, not certainties; a quick check-in usually tells you more.`;
});
T('report', (t) => /\b(monthly report|this month'?s report|business report|how (is|was) (the )?business( doing)?|how did (we|the business) do|summary of (the )?(month|business))\b/.test(t),
(t, f, b) => {
  if (!b) return `The monthly business report isn't available yet; it runs at the end of each month.`;
  const n = b.report.numbers; return `${b.report.title}: ${b.report.summary || ''}\nNumbers: ${n.activeClients} active clients (${n.newClients} new, ${n.clientsLost} lost), ${n.workers} on the team (${n.joined} joined, ${n.left} left), ${(n.messages || 0).toLocaleString('en-US')} messages.`;
});
T('judge', (t) => /\b(how (accurate|good|right) (are|were|is) (you|your (predictions|calls|judgement))|your (track record|accuracy)|do you learn from (your )?mistakes)\b/.test(t),
(t, f, b) => {
  if (!b || !b.judge) return `I check my own calls every month once the study runs; I don't have a record yet.`;
  const j = b.judge; const p = (x) => (x && x.n ? `${pct(x.hit, x.n)}% of ${x.n}` : 'not enough yet'); const au = ((b.report || {}).judgement || {}).auc || {};
  const rank = (v) => (v ? `${Math.round(v * 100)}% of the time` : 'not measured yet');
  return `I check every call I make once it comes due. Most clients and workers don't leave, so plain "right" rates look better than they are; the fairer test is whether the people I flag really are the ones who leave. My team-leaving warnings rank a leaver above a stayer ${rank(au.wexit)}, my client-leaving warnings ${rank(au.churn)}. Trend calls were right ${p(j.trend)}, competitive-edge calls ${p(j.edge)}. When a feature I suggested gets built, I measure what it really changed, and I now scale my expectations by ${j.shrink} to match.`;
});

// ---------- one person (admin only) ----------
function personQ(t, raw, b, ctx) {
  if (!b || !(b.people || []).length) return null;
  const ask = /\b(why did|when did|tell me about|who is|what happened (to|with)|how (was|is)|is .* still (here|with us|working)|did .* (quit|leave|resign|get fired|get sacked))\b/.test(t);
  if (!ask) return null;
  const p = b.people.find((x) => { const full = LOWER(x.name); const [fn, ln] = full.split(' '); return t.includes(full) || (fn && fn.length > 2 && new RegExp(`\\b${fn}\\b`).test(t) && (!ln || t.includes(ln) || b.people.filter((y) => LOWER(y.name).split(' ')[0] === fn).length === 1)); });
  if (!p) return null;
  if (!(ctx && ctx.isAdmin)) return { text: `I keep what I know about individual team members for the admin. You can ask ${p.name.split(' ')[0]} directly, or HR if it's about their role.`, fd: 'person' };
  const bits = [`${p.name}, ${p.role}, joined in ${mName(p.joined)}.`];
  if (/\bstill (here|with us|working|on the team|around)\b/.test(t)) bits.unshift(p.left ? 'No.' : 'Yes.');
  if (p.left) bits.push(`${p.reason === 'fired' ? 'They were let go' : p.reason === 'quit' ? 'They quit' : 'They left for other interests'} in ${mName(p.left)}${p.detail ? `, ${p.reason === 'fired' ? 'for ' : 'because of '}${REASON[p.detail] || p.detail}` : ''}.`);
  else bits.push('They are still on the team.');
  bits.push(`In the chats: praised ${p.praised || 0} time${p.praised === 1 ? '' : 's'}, ${p.complaints || 0} complaint${p.complaints === 1 ? '' : 's'} about their work.`);
  if ((p.signals || []).length) bits.push(`What came up from them most: ${list(p.signals.map((s) => REASON[s] || s))}.`);
  return { text: bits.join(' '), fd: 'person' };
}

function answer(q, ctx) {
  const raw = String(q || ''); const t = LOWER(raw).replace(/[’']/g, "'").replace(/[?!.,;:()"]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 220) return null;
  // a real question or request, not a statement ("our client wants a website" is work, not a question about us)
  const isQ = /\?\s*$/.test(raw) || /^(what|whats|what's|how|why|who|when|where|which|do|does|did|is|are|can|could|should|tell me|explain|list|give me|show me|any idea|i want to know|i'd like to know|remind me)\b/.test(t);
  if (!isQ) return null;
  // a question about one task or one client's piece goes to the normal work answer
  if (/\b(my (task|tasks|piece|video|reel|deadline|work|leave|pay|salary|shift)|due|deadline|this piece|the brief for)\b/.test(t) && !/\b(clients?|customers?) (start|approve)|coach/.test(t)) return null;
  // the worker wants words for a client ("how do I tell the client...", "how can I get Tola to approve...") or know-how
  if (/\bhow (do|can|should|would|will|could) (i|we) (tell|say|explain|word|write|phrase|ask|get|convince|remind|chase|push|break|let)\b/.test(t) && !/\b(tell|ask) (the )?(admin|hr)\b/.test(t) && !/\bhow (do|can) i (contact|reach) (first digitals|fd|the company|us)\b/.test(t)) return null;
  // one named client's matter is work, not a question about the company
  const names = [...((ctx && ctx.clients) || []).map((c) => c && c.name), ...((ctx && ctx.tasks) || []).map((x) => x && x.client)].filter(Boolean).map(LOWER);
  if (names.some((n) => n.length > 2 && (t.includes(n) || t.includes(n.split(' ')[0] + ' ')))) return null;
  const f = facts(ctx); const b = brainOf(ctx);
  const per = personQ(t, raw, b, ctx); if (per) return per;
  for (const tp of TOPICS) {
    if (!tp.test(t)) continue;
    const text = tp.say(t, f, b, ctx);
    if (text) return { text, fd: tp.id };
  }
  return null;
}

module.exports = { answer, SITE, TOPICS: TOPICS.map((x) => x.id) };
