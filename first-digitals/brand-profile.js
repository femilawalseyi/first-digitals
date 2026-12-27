'use strict';
// Brand knowledge (free, built in):
//  1. each CLIENT's brand: name, what they do, mission, audience, colours, tone — read from their request notes and their own messages
//  2. FIRST DIGITALS itself: name, tagline, mission, founder, services — specific answers instead of one long paragraph
// Nothing here calls an outside service.

const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 300);
const cap1 = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const first = (n) => String(n || '').split(/\s+/)[0];
const poss = (n) => (/s$/i.test(String(n || '')) ? `${n}'` : `${n}'s`);
const NOT_NAME = /^(a|an|the|very|so|just|now|here|there|ready|done|happy|excited|looking|trying|working|based|new|small|big|growing|currently|still|also|really|not|in|on|at|from|into|interested|planning|hoping|glad|sorry|thinking|available|okay|ok|fine|good|great|busy|launching|starting|building|going|about|your|my|our|their|this|that|we|i|it|you)\b/i;
const NAME = "([A-Za-z0-9][\\w&'\\-]*(?:\\s+(?:(?:&|and|of|n)\\s+)?[A-Za-z0-9][\\w&'\\-]*){0,4})";
const RX = {
  name: [
    new RegExp("\\b(?:our|my) (?:brand|company|business|startup|label|shop|store|restaurant|church|ministry|school|agency|organi[sz]ation|ngo|foundation|clinic|salon|bakery|firm|channel|podcast|page)(?:'s)? (?:name )?(?:is|is called|is named|name is|called|named)\\s+" + NAME, 'i'),
    new RegExp("\\b(?:brand|business|company) name(?: is)?\\s*[:\\-]?\\s*" + NAME, 'i'),
    new RegExp("\\bwe(?:'re| are) " + NAME + "(?=\\s*[,.(!;-]|\\s+(?:and|a|an|the)\\b)", ''),
    new RegExp("\\b[Ii] (?:run|own|founded|started|manage) " + NAME, ''),
    new RegExp("\\b(?:the|its|their) (?:brand |business |company |shop |store )?name is\\s+" + NAME, 'i'),
    new RegExp("\\b(?:i am|i'm) the (?:founder|ceo|owner|co-?founder|md|director|manager) of " + NAME, 'i'),
    new RegExp("(?:^|[.!?]\\s+)" + NAME + " is an? (?:[\\w-]+ ){0,4}(?:brand|company|business|startup|label|shop|store|restaurant|church|ministry|school|agency|platform|app|ngo|foundation|clinic|salon|bakery|firm|channel|podcast)\\b", ''),
    new RegExp("\\bfor (?:my|our) (?:brand|company|business),? " + NAME, ''),
  ],
  mission: [
    /\b(?:our|my|the brand's|the company's) (?:mission|purpose)(?: statement)? (?:is|:)\s*(?:to )?([^.!?\n]{8,220})/i,
    /\bmission\s*[:\-]\s*([^.!?\n]{8,220})/i,
    /\bwe exist to ([^.!?\n]{8,220})/i,
    /\b(?:our|my) (?:vision|goal|aim) (?:is|:)\s*(?:to )?([^.!?\n]{8,220})/i,
    /\bwe(?:'re| are) on a mission to ([^.!?\n]{8,220})/i,
    /\bwe want to (help [^.!?\n]{8,200}|make [^.!?\n]{8,200}|give [^.!?\n]{8,200}|bring [^.!?\n]{8,200}|change [^.!?\n]{8,200})/i,
  ],
  about: [
    /\b[A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,3},\s+an? ((?:[\w-]+ ){0,5}(?:brand|company|business|startup|label|shop|store|restaurant|church|ministry|school|agency|platform|app|ngo|foundation|clinic|salon|bakery|firm|channel|podcast|gym|studio|charity|chain|pharmac\w*|hospital|hotel|boutique|cafe|kitchen|academy|farm|hub|cent(?:er|re)|service|organi[sz]ation|bank|marketplace|club|practice|lab|factory|brewery|outlet)s?(?: (?:that|which|for|in|of|with|known for|selling|offering|teaching|based in|and) [^.!?\n]{3,120})?)/,
    /\bwe(?:'re| are) an? ((?:[\w-]+ ){0,5}(?:brand|company|business|startup|label|shop|store|restaurant|church|ministry|school|agency|platform|app|ngo|foundation|clinic|salon|bakery|firm|channel|podcast|gym|studio|charity|chain|pharmac\w*|hospital|hotel|boutique|cafe|kitchen|academy|farm|hub|cent(?:er|re)|service|organi[sz]ation|bank|marketplace|club|practice|lab|factory|brewery|outlet)s?(?: (?:that|which|for|in|of|with|known for|selling|offering|teaching|based in|and) [^.!?\n]{3,120})?)/i,
    /\bis an? ((?:[\w-]+ ){0,5}(?:brand|company|business|startup|label|shop|store|restaurant|church|ministry|school|agency|platform|app|ngo|foundation|clinic|salon|bakery|firm|channel|podcast|gym|studio|charity|chain|pharmac\w*|hospital|hotel|boutique|cafe|kitchen|academy|farm|hub|cent(?:er|re)|service|organi[sz]ation|bank|marketplace|club|practice|lab|factory|brewery|outlet)s?(?: (?:that|which|for|in|of|with|known for|selling|offering|teaching|based in|and) [^.!?\n]{3,120})?)/i,
    /\bwe (sell|make|produce|bake|cook|design|build|teach|offer|provide|run|import|export|manufacture|deliver|distribute|host|create) ([^.!?\n]{4,160})/i,
    /\bwe help ([^.!?\n]{6,180})/i,
  ],
  audience: [
    /\b(?:our|my|the) (?:target )?(?:audience|customers|market|clients|buyers|followers)(?: is| are|:)\s*([^.!?\n]{4,160})/i,
    /\b(?:we )?target(?:ing)? ([^.!?\n]{4,140})/i,
    /\b(?:it is|it's|this is|we're|we are|we(?:'re| are) built|made|built) for ((?!(?:the|a|an|my|our|your|this|that|me|us|you)\b)[a-z][^.!?\n]{3,140})/i,
    /\bwe serve ([^.!?\n]{4,140})/i,
    /\b(?:it is|it's|this is) for ((?:young|busy|working|single|new|nigerian|african|lagos|abuja|small|female|male|women|men|students|mothers|mums|moms|parents|teens|gen z|millennials)[^.!?\n]{0,140})/i,
  ],
  colours: [
    /\b(?:our|my|the|brand) colou?rs?(?:\s+(?:are|is)|\s*:)\s*([^.!?\n]{3,120})/i,
    /\buse (?:only )?(?:our )?colou?rs? ([^.!?\n]{3,100})/i,
  ],
  tone: [
    /\b(?:our|my|the) (?:tone|voice|vibe|style|feel)(?: of voice)? (?:is|should be|must be|:)\s*([^.!?\n]{3,120})/i,
    /\b(?:keep|make) it ((?!(?:up|going|coming|safe|short|brief|quick|in|on|for|to|by|there|here)\b)[a-z]+(?:(?:,|,? and| and) [a-z-]+){0,3})(?=[.!?,\n]|$)/i,
    /\b(?:keep|make) it ((?:fun|playful|premium|luxur\w*|classy|bold|minimal|clean|corporate|warm|friendly|serious|young|elegant|simple|calm|vibrant)(?:[ ,]+(?:and )?(?:fun|playful|premium|luxur\w*|classy|bold|minimal|clean|corporate|warm|friendly|serious|young|elegant|simple|calm|vibrant))*)\b/i,
  ],
};
function trimTail(s) { return clean(String(s || '').replace(/\s+(?:but|because|please|pls|kindly|thanks?|so that we)\b.*$/i, '').replace(/,?\s+and (?:we|our|i|my|please|also|the (?:tone|colou?rs?|brand|logo|name|audience|vibe|voice|feel|style|mood|look|mission|target))\b.*$/i, '').replace(/[,;:\-–]+$/, ''), 220); }
function nameOk(n) {
  // keep the leading capitalised words only ("Zara Couture and the tone" -> "Zara Couture"; "Crumbs and Co" stays)
  const ws = clean(n, 80).split(' '); const keep = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (/^[A-Z0-9]/.test(w)) { keep.push(w); continue; }
    if (/^(&|and|of|n)$/i.test(w) && keep.length && ws[i + 1] && /^[A-Z0-9]/.test(ws[i + 1])) { keep.push(w); continue; }
    break;
  }
  n = keep.join(' ').replace(/[.,!?;:]+$/, '');
  if (!n || n.length < 2 || NOT_NAME.test(n)) return '';
  if (/^(?:I|We|You|Hi|Hello|Good|Please|Thanks|Thank|Yes|No|Ok|Okay|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Today|Tomorrow)$/i.test(n)) return '';
  return n;
}
// read one text for brand facts
function extract(text) {
  const t = String(text || '').replace(/\r/g, ''); const out = {};
  for (const r of RX.name) { const m = t.match(r); if (m && nameOk(m[1])) { out.name = nameOk(m[1]); break; } }
  for (const r of RX.mission) { const m = t.match(r); if (m) { out.mission = cap1(trimTail(m[1]).replace(/^to\s+/i, '')); break; } }
  for (const r of RX.about) { const m = t.match(r); if (m) { out.about = trimTail(m[2] ? `${m[1]} ${m[2]}` : m[1]); if (/^(sell|make|produce|bake|cook|design|build|teach|offer|provide|run|import|export|manufacture|deliver|distribute|host|create)\b/i.test(out.about)) out.about = 'They ' + out.about; else if (/^help\b/i.test(m[0].replace(/^we /i, ''))) out.about = 'They help ' + out.about; break; } }
  for (const r of RX.audience) { const m = t.match(r); if (m) { out.audience = trimTail(m[1]); break; } }
  for (const r of RX.colours) { const m = t.match(r); if (m) { out.colours = trimTail(m[1]); break; } }
  for (const r of RX.tone) { const m = t.match(r); if (m) { out.tone = trimTail(m[1]); break; } }
  return out;
}
// add what a new message says to the saved profile (newer facts replace older ones; each keeps its source line)
function merge(profile, text, at) {
  const p = profile && typeof profile === 'object' ? { ...profile } : {}; const x = extract(text); let changed = false;
  Object.entries(x).forEach(([k, v]) => { if (v && p[k] !== v && !(p.locked || []).includes(k)) { p[k] = v; p.src = { ...(p.src || {}), [k]: clean(text, 200) }; changed = true; } });
  if (changed) p.updatedAt = at || new Date().toISOString();
  return changed ? p : null;
}
function fromThread(messages) { // build a profile from a whole conversation (client lines only)
  let p = {}; (messages || []).filter((m) => m && (m.from === 'client' || m.kind === 'request' || m.kind === 'enquiry')).forEach((m) => { const n = merge(p, m.text, m.at); if (n) p = n; });
  return p;
}
const has = (p) => p && (p.name || p.mission || p.about || p.audience || p.colours || p.tone);

// ---------- questions about a client's brand ----------
const CLIENT_Q = /\b(client'?s?|customer'?s?|their|they|them|this brand|the brand|brand name|brand'?s)\b/;
const ASPECT = [
  ['mission', /\b(mission|purpose|vision|why (do|does) they exist|what (are|is) they (trying|about)|goal|aim)\b/],
  ['audience', /\b(audience|target\w*|customers?|who (do|does) (they|it|[a-z0-9&' ]{2,40}) (sell|speak|talk|market) to|(speaking|talking|selling|marketing) to|market|demographic|who is it for|who are they for|who is [a-z0-9&' ]{2,40} for|for whom)\b/],
  ['colours', /\b(colou?rs?|palette|hex)\b/],
  ['tone', /\b(tone|voice|vibe|style|feel)\b/],
  ['about', /\b(background|overview|profile|brief me on|summary of|what (do|does) [a-z0-9&' ]{2,40} (do|sell|make|offer)|what business is|what is [a-z0-9&' ]{2,40}$|what (do|does) (they|the client|the brand|it) (do|sell|make|offer)|what kind of (business|brand|company)|about (the |this )?(client|brand)|tell me about|who (are|is) (they|the client|this client)|what is .{2,40} about|industry|business)\b/],
  ['name', /\b(name|called|what is the client|which client|who is the client)\b/],
];
function findClient(q, clients, tasks) {
  const t = String(q || '').toLowerCase();
  const byName = (clients || []).find((c) => (c.brand && c.brand.name && t.includes(c.brand.name.toLowerCase())) || (c.name && (t.includes(c.name.toLowerCase()) || new RegExp('\\b' + first(c.name).toLowerCase() + '\\b').test(t))));
  if (byName) return byName;
  const open = (tasks || []).filter((x) => !x.submitted).sort((a, b) => (a.dueAt || 9e15) - (b.dueAt || 9e15));
  if (open[0]) { const c = (clients || []).find((k) => k.name === open[0].client || k.id === open[0].clientId); if (c) return c; }
  return (clients || []).length === 1 ? clients[0] : null;
}
function isClientBrandQ(q, clients) {
  const t = String(q || '').toLowerCase();
  if (!(clients || []).length) return false; // not on any client's work: "the brand" means First Digitals
  if (/\bbrand (you|we|i) (are|am|work) (in|for|with|at)\b|\b(our|this) (brand|company|agency)\b|\bthe (company|agency|brand) (we|i|you) work for\b/.test(t)) return false;
  const brandNamed = (clients || []).some((c) => c.brand && c.brand.name && c.brand.name.length > 2 && t.includes(c.brand.name.toLowerCase()));
  if (/\b(our|we|us|first digitals|this company|the company we|our company|our agency)\b/.test(t) && !CLIENT_Q.test(t) && !brandNamed) return false;
  // "how much time is left on the Kuda Bites reel?": a work question that only names the brand
  if (/\b(due|deadline|time (do i have|is left|left)|hours? (do i|left|allowed)|submit|ready|finish(ed)?|work on|next|urgent|plan|late|overdue|files?|footage|draft|approved?|review)\b/.test(t) && !/\b(mission|vision|audience|target|colou?rs?|palette|tone|voice|brand (name|guide|story|values?|personality)|about|background|stand for|what (do|does) .{2,40} (do|sell|make)|who are|exist|achieve|kind of business|customers)\b/.test(t)) return false;
  const named = (clients || []).some((c) => (c.brand && c.brand.name && t.includes(c.brand.name.toLowerCase())) || (c.name && /\b(brand|mission|business|company|audience|colou?rs?|tone)\b/.test(t) && (t.includes(c.name.toLowerCase()) || new RegExp('\\b' + first(c.name).toLowerCase() + "('s)?\\b").test(t))));
  const brandWord = /\b(brand|mission|vision|audience|target market|colou?rs?|tone of voice|what (do|does) (they|the client) (do|sell|make)|who (are|is) (they|the client)|about the client|client'?s? (business|company|name|brand)|name of (the|this|my) client|which client)\b/.test(t);
  return (named && /\b(mission|brand|about|do|sell|audience|colou?rs?|palette|tone|who|what|background|overview|profile|target\w*|market|purpose|vision|explain|describe|business|company|kind of)\b/.test(t)) || (brandWord && (CLIENT_Q.test(t) || named || /\bclient\b/.test(t)));
}
function answerClientBrand(q, clients, tasks) {
  const t = String(q || '').toLowerCase(); const c = findClient(q, clients, tasks);
  if (!c) return (clients || []).length ? `Which client do you mean? You work with ${clients.slice(0, 6).map((k) => (k.brand && k.brand.name) || k.name).join(', ')}.` : 'You are not on any client\'s work yet, so I have no client brand to tell you about.';
  const b = c.brand || {}; const bn = b.name || c.name; let asks = ASPECT.filter(([, r]) => r.test(t)).map(([k]) => k); if (asks.length > 1) asks = asks.filter((k) => k !== 'name'); const want = asks.length ? asks : ['all'];
  const lines = [];
  const add = (k) => {
    if (k === 'name') lines.push(b.name ? `The client is ${c.name}, and the brand is ${b.name}.` : `The client is ${c.name}. They haven't told us a separate brand name yet, so the work goes out under ${c.name}.`);
    if (k === 'mission') lines.push(b.mission ? `${poss(bn)} mission: ${b.mission}.` : `${bn} hasn't told us their mission yet. It wasn't in their request or messages. Ask the admin, or ask for it in the brief.`);
    if (k === 'about') lines.push(b.about ? `${bn}: ${cap1(b.about)}.` : `I don't have a description of what ${bn} does yet. Check the brief, or ask the admin.`);
    if (k === 'audience') lines.push(b.audience ? `${poss(bn)} audience: ${b.audience}.` : `${bn} hasn't said who their audience is yet. Ask for it in the brief.`);
    if (k === 'colours') lines.push(b.colours ? `${poss(bn)} colours: ${b.colours}.` : `${bn} hasn't given brand colours yet. Ask for their brand guide before you design.`);
    if (k === 'tone') lines.push(b.tone ? `${poss(bn)} tone: ${b.tone}.` : `${bn} hasn't described their tone yet. Keep it clean and professional until they do.`);
  };
  if (want[0] === 'all') {
    if (!has(b)) return `${c.name} hasn't told us much about the brand yet. Nothing about their name, mission or audience is in their request or messages so far. Ask for it in the brief before you start, so the work fits them.`;
    lines.push(`${b.name ? `${b.name} (client: ${c.name})` : c.name}${b.about ? `: ${cap1(b.about)}` : ''}.`);
    if (b.mission) lines.push(`Mission: ${b.mission}.`); if (b.audience) lines.push(`Audience: ${b.audience}.`); if (b.colours) lines.push(`Colours: ${b.colours}.`); if (b.tone) lines.push(`Tone: ${b.tone}.`);
    lines.push('Keep this in mind in every piece, so the work feels like them.');
  } else want.forEach(add);
  return lines.join('\n');
}

// ---------- questions about First Digitals itself ----------
const DEFAULT_MISSION = 'to help ambitious brands, founders and institutions grow with great video, design, branding and digital work, and to go above and beyond on every piece';
function companyFacts(st) {
  st = st || {};
  return { name: st.agencyName || 'First Digitals', tagline: st.tagline || 'We go Above and Beyond', mission: clean(st.mission, 300) || DEFAULT_MISSION, owner: clean(st.ownerName || st.founderName, 80), email: st.email || '', phone: st.phone || '', whatsapp: st.whatsapp || '', address: st.address || '' };
}
// returns a short specific answer, or '' if the question is not one of these
function answerCompany(q, co, services) {
  const t = String(q || '').toLowerCase().replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim(); co = co || companyFacts({}); const nm = co.name || 'First Digitals';
  const ours = /\b(our|we|us|this company|the company|our company|the agency|our agency|the business|this place|here|first digitals|f1rst digitals|fd)\b/.test(t);
  const boss = /^(who is|who's|whos) (the )?(ceo|owner|founder|boss|md|managing director|chairman|oga)\b/.test(t) && !/\bclient|customer|their|brand\b/.test(t);
  if (!ours && !boss && !/\bfirst digitals\b/.test(t)) return '';
  if (/\b(name|called)\b/.test(t) && /\b(company|agency|business|brand|we|our|firm|organi[sz]ation)\b/.test(t) && !/\bclient/.test(t)) return `Our company is ${nm}. Clients see every reply from the team as "${nm}".`;
  if (/\b(who (owns|runs|founded|started|created|leads|heads)|owner|founder|ceo|boss|md|managing director|chairman|who is in charge)\b/.test(t)) return co.owner ? `${nm} was founded by ${co.owner}, who runs it and is the admin in this app.` : `${nm} is run by its founder, who is the admin in this app. The admin approves pay, reviews and any big decision.`;
  if (/\b(mission|purpose|vision|why (do )?we exist|what (are|do) we stand for|goal)\b/.test(t)) return `${poss(nm)} mission is ${co.mission}. Our promise: "${co.tagline}".`;
  if (/\b(tagline|slogan|motto|promise)\b/.test(t)) return `Our tagline is "${co.tagline}".`;
  if (/\b(values|culture|how do we work|how we work|standard)\b/.test(t)) return `How ${nm} works: the person doing the work is the expert on it; every piece is reviewed before the client sees it; we reply politely, clearly and fast; and we go above and beyond ("${co.tagline}").`;
  if (/\b(contact|email|phone|number|whatsapp|address|located|location|office|where are we)\b/.test(t)) return `${nm}: ${[co.email && 'email ' + co.email, co.phone && 'phone ' + co.phone, co.whatsapp && co.whatsapp !== co.phone && 'WhatsApp ' + co.whatsapp, co.address && 'address ' + co.address].filter(Boolean).join(', ') || 'WhatsApp and phone +234 702 671 9003, email femilawalseyi@gmail.com'}.`;
  if (/\b(services?|offer|disciplines|what (do|can) we (do|offer|make)|what we do)\b/.test(t) && services && services.length) return `${nm} offers ${services.length} services: ${services.join(', ')}.`;
  if (/^(what|who) (is|are) (first digitals|we|our company|the company|this company)\b|\babout (first digitals|our company|the company|this company|us)\b|\bwhat do we do\b|\bwhat (does|is) (first digitals|the company|our company|this company|the agency|our agency|the business) (do|about|into)\b|\bwhat kind of (company|agency|business) (is this|are we|is first digitals)\b/.test(t)) return `${nm} is a creative agency: ${(services || []).slice(0, 6).join(', ')}${services && services.length > 6 ? ' and more' : ''}. Our mission is ${co.mission}. Our promise: "${co.tagline}".`;
  return '';
}

module.exports = { extract, merge, fromThread, has, findClient, isClientBrandQ, answerClientBrand, companyFacts, answerCompany, DEFAULT_MISSION };
