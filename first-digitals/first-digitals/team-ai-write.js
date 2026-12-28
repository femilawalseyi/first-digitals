'use strict';
// ============================================================
// Workers' AI, Task 48 (training round 3): a WRITING PARTNER. Free, built in, no API.
//  • captions, hooks, hashtags, short ad scripts, video titles, profile bios, content ideas (incl. holidays)
//  • client messages: thank-you, welcome, "it's ready"
//  • rewrite a message: more polite, shorter, more formal / friendlier / firmer, proofread a quick text
//  • follow-ups on the last thing it wrote: "make it shorter", "another one", "more", "make it more formal"
// It uses the client's saved brand profile (name, what they do, audience, colours, tone) when it has one,
// and says so when it doesn't. Everything it writes is a starting point the worker edits and sends.
// ============================================================

const low = (s) => ' ' + String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim() + ' ';
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const uniq = (a) => [...new Set(a)];
const tagify = (s) => String(s || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(cap).join('');

// ---------- what kind of business ----------
const IND = {
  agency: { re: /$^/, noun: 'videos, designs and ads', one: 'project', emoji: '🎬', place: 'Creatives', want: 'more customers online', moment: 'launches, campaigns and everyday posts',
    tags: ['#CreativeAgency', '#{City}Creatives', '#NaijaCreatives', '#BrandingNG', '#VideoProductionNG', '#DigitalMarketingNG'],
    hooks: ['This is what your brand could look like in 30 days 👀', 'Before and after: a {city} brand, rebranded', '3 signs your business needs a new video', 'POV: your ad finally brings in customers', 'We turned a plain product photo into this', 'Your competitors are already doing this. Are you?'],
    ideas: ['Before-and-after of a client project', 'Behind the scenes of a shoot', 'A 30-second tip for small businesses', 'Client testimonial video', 'Meet the team: one creative at a time'],
    fest: ['Year-in-review of client work', 'Festive "brand glow-up" offer', 'Christmas greeting video from the team', 'Holiday posting tips for businesses', 'Thank-you post to every client this year'] },
  drinks: { re: /\b(drinks?|juices?|smoothies?|brews?|brewery|beer|wine|zobo|coffee|tea|beverages?|water|cocktails?|mocktails?)\b/,
    noun: 'drinks', one: 'drink', emoji: '🥤', place: 'Drinks', want: 'something refreshing', moment: 'hot afternoons, parties and chill evenings',
    tags: ['#{City}Drinks', '#NaijaDrinks', '#MadeInNigeria', '#{City}Foodie', '#Refreshing', '#DrinkLocal'],
    hooks: ['POV: the first sip on a hot {city} afternoon 😮‍💨', 'Watch this go from fresh fruit to bottle in 15 seconds', 'The flavour our customers keep ordering (and why)', 'Rate this flavour from 1 to 10 👇', 'Ice cold. Do we need to say more? 🧊', 'If you only try one drink from {name} this year, make it this'],
    ideas: ['Slow-motion pour reels', 'Flavour poll in Stories', 'Behind the scenes: how a batch is made', 'Customer first-sip reactions', 'Pairing ideas: which food goes with which flavour'],
    fest: ['Christmas party drink packs', 'Festive flavour or limited edition reveal', 'Order-before date reminder for parties', 'Mocktail recipes for the holidays', 'Behind the scenes of the festive rush'] },
  food: { re: /\b(cakes?|bak\w*|pastr\w*|cupcakes?|bread|doughnuts?|cookies|pies?)\b/,
    noun: 'cakes and treats', one: 'cake', emoji: '🎂', place: 'Bakery', want: 'something sweet', moment: 'birthdays, weddings and lazy Sundays',
    tags: ['#NaijaFoodie', '#BirthdayCakes', '#CakesIn{City}', '#{City}Foodie', '#Pastries', '#CelebrationCakes'],
    hooks: ['POV: you just cut into the softest {one} in {city} 😮‍💨', 'Watch this go from flour to {one} in 15 seconds ⏱️', 'Nobody believes this was made by hand 👀', 'The {one} our customers order again and again (and why)', 'If you only try one thing from {name} this year, make it this', 'Stop scrolling: this {one} is worth the calories', 'This is what a birthday surprise should look like 🎉', 'We asked a customer to taste it blind. Her face says everything 😂'],
    ideas: ['A slow-motion "first slice" reel of your best seller', 'Behind the scenes: 5 a.m. in the kitchen', 'Customer reaction videos when they open the box', 'Flavour poll in Stories: which should we bake this weekend?', 'Packing an order from start to delivery'],
    fest: ['A Christmas {one} reveal: decorate one live on Reels', '"12 days of treats": a festive item or offer each day', 'Pre-order reminder: "order your Christmas {noun} before the 20th"', 'Family gift boxes: show what\'s inside and the price', 'Behind the scenes of the busiest week of the year'] },
  meals: { re: /\b(food|restaurant|small chops|chops|kitchen|cater\w*|caf[eé]|meals?|snacks?|pizza|suya|grill|shawarma|chef|jollof|eatery|buka)\b/,
    noun: 'meals', one: 'plate', emoji: '🍲', place: 'Food', want: 'something delicious', moment: 'lunch breaks, parties and family dinners',
    tags: ['#{City}Food', '#NaijaFoodie', '#{City}Foodie', '#FoodInLagos', '#Jollof', '#SmallChops'],
    hooks: ['POV: your lunch break just got better 😮‍💨', 'Watch this plate come together in 15 seconds', 'The dish our customers order again and again (and why)', 'Stop scrolling: you need to see this plate', 'Rate this plate from 1 to 10 👇', 'If you only try one thing from {name} this year, make it this'],
    ideas: ['Close-up "food porn" reels of the best seller', 'Behind the scenes in the kitchen', 'Customer first-bite reactions', 'Menu carousel with prices', 'Delivery from kitchen to door'],
    fest: ['Christmas party trays and small chops packs', 'Festive menu reveal', 'Order-before date for Christmas and New Year', 'Family feast boxes', 'Behind the scenes of the festive rush'] },
  fashion: { re: /\b(cloth\w*|fashion|wears?|fabrics?|tailor\w*|ankara|aso ?ebi|shoes?|bags?|boutique|outfits?|dress\w*|styl\w*|thrift)\b/,
    noun: 'outfits', one: 'outfit', emoji: '👗', place: 'Fashion', want: 'a new look', moment: 'owambe, office days and date nights',
    tags: ['#NaijaFashion', '#{City}Fashion', '#AsoEbi', '#OOTD', '#MadeInNigeria', '#StyleInspo'],
    hooks: ['3 ways to style one piece from {name} 👀', 'POV: you walked into the owambe and everyone turned', 'This fabric is going to sell out. Here\'s why', 'From fabric to finished {one} in 20 seconds', 'Your sign to stop wearing the same outfit to every event', 'Rate this look from 1 to 10 👇'],
    ideas: ['"Style it 3 ways" reels with one piece', 'Fabric-to-finish time-lapse', 'Customer try-on and reactions', 'Fit guide: how to choose your size', 'New arrivals carousel with prices'],
    fest: ['Christmas and New Year party looks lookbook', 'Matching family outfits for Christmas Day', 'Last-day-to-order countdown for the festive season', 'Gift guide: pieces under a budget', 'Behind the scenes: festive rush in the studio'] },
  beauty: { re: /\b(hair|beauty|salon|make-?up|skin\w*|spa|nails?|wigs?|lashes|brows?|barb\w*|cosmetic\w*|glow)\b/,
    noun: 'beauty services', one: 'look', emoji: '💄', place: 'Beauty', want: 'a glow-up', moment: 'weddings, birthdays and big days',
    tags: ['#{City}MUA', '#NaijaBeauty', '#{City}Hair', '#GlowUp', '#BeautyTips', '#SelfCare'],
    hooks: ['Before and after: wait for it 😮', 'The 30-second trick our clients ask about every day', 'POV: your stylist actually listened 💅', 'Stop doing this to your hair (we see it every week)', 'This {one} took 2 hours. Worth it?', 'Rate this glow-up from 1 to 10 👇'],
    ideas: ['Before-and-after transformations', 'Quick tips: one problem, one fix', 'Client stories and reviews', 'Price list carousel', 'A day at the salon behind the scenes'],
    fest: ['Festive party-ready looks', 'Christmas booking countdown: "slots left this week"', 'Gift vouchers for the holidays', 'New Year glow-up offers', 'Team Christmas behind the scenes'] },
  tech: { re: /\b(app|software|tech|fintech|payments?|digital|saas|platform|gadgets?|phones?|laptops?|it services|website)\b/,
    noun: 'product', one: 'feature', emoji: '📱', place: 'Tech', want: 'an easier way', moment: 'busy workdays',
    tags: ['#TechInNigeria', '#{City}Tech', '#Fintech', '#NaijaStartups', '#ProductivityTips', '#SmallBusinessNG'],
    hooks: ['You\'re still doing this the hard way? Watch this 👀', 'This takes 10 seconds with {name}', '3 things you didn\'t know {name} can do', 'POV: you finally stopped wasting hours on this', 'Here\'s how {city} businesses save time every week', 'The one setting everyone should turn on today'],
    ideas: ['Quick "how to" tutorials of one feature', 'Customer success stories', 'Myth vs fact posts', 'Product updates and new features', 'Team and culture behind the scenes'],
    fest: ['Year-in-review: your best numbers and milestones', 'Holiday tips for using the product while travelling', 'Festive offer or free trial extension', 'Thank-you post to customers for the year', 'Team Christmas behind the scenes'] },
  realestate: { re: /\b(propert\w*|real estate|homes?|houses?|apartments?|land|estates?|rent\w*|realtor|shortlet\w*|interior\w*)\b/,
    noun: 'homes', one: 'home', emoji: '🏡', place: 'Homes', want: 'a better place to live', moment: 'every step of buying or renting',
    tags: ['#{City}RealEstate', '#{City}Homes', '#NaijaRealEstate', '#PropertyInvestment', '#HouseHunting', '#Shortlet'],
    hooks: ['Inside a {city} home you won\'t believe the price of 👀', 'POV: you finally get the keys 🔑', '3 questions to ask before you pay for any land', 'This view. That\'s it, that\'s the post', 'Swipe to see the kitchen (trust us)', 'What your rent gets you in {city} right now'],
    ideas: ['Property walk-through reels', 'Buying or renting tips', 'Client key-handover moments', 'Neighbourhood guides', 'Before-and-after renovations'],
    fest: ['"Home for Christmas" listing showcase', 'Festive shortlet offers for visitors', 'Year-end investment tips', 'Thank-you post to clients who got keys this year', 'Team Christmas behind the scenes'] },
  church: { re: /\b(church|ministry|gospel|worship|fellowship|parish|pastor|sermon|choir|mosque)\b/,
    noun: 'services', one: 'service', emoji: '🙏', place: 'Church', want: 'a place to belong', moment: 'every week',
    tags: ['#{City}Church', '#Worship', '#Faith', '#SundayService', '#Gospel', '#ChurchFamily'],
    hooks: ['If you need hope this week, watch this 🙏', 'One line from Sunday\'s message that changed everything', 'POV: your first Sunday with us', 'This moment in worship 🥹', 'You\'re invited. Here\'s what to expect', '60 seconds of joy from Sunday service'],
    ideas: ['Sermon highlight clips', 'Testimonies', 'Meet the team / volunteers', 'Event and programme announcements', 'Worship moments'],
    fest: ['Carol service invitation video', 'Christmas Day service times graphic', 'A message of hope for the season', 'Outreach and giving moments', 'Choir rehearsal behind the scenes'] },
  events: { re: /\b(events?|weddings?|part(?:y|ies)|decor\w*|planner|planning|rentals?|mc|dj|photograph\w*|videograph\w*)\b/,
    noun: 'events', one: 'event', emoji: '🎉', place: 'Events', want: 'an unforgettable day', moment: 'weddings, birthdays and launches',
    tags: ['#{City}Events', '#{City}Weddings', '#NaijaWedding', '#EventPlanner', '#EventDecor', '#Owambe'],
    hooks: ['From empty hall to this in 30 seconds 🤯', 'POV: the bride walks in and sees the decor', 'What a dream wedding in {city} really looks like', '3 mistakes couples make when planning (avoid #2)', 'Swipe to see the before 👀', 'This is what "stress-free" looks like'],
    ideas: ['Setup time-lapses', 'Couple and client reactions', 'Planning tips', 'Event recap reels', 'Vendor shout-outs'],
    fest: ['Christmas party setups', 'End-of-year event recap', 'Festive booking reminder for December dates', 'New Year\'s Eve party ideas', 'Team behind the scenes'] },
  health: { re: /\b(clinic|hospital|health\w*|pharma\w*|fitness|gym|wellness|dental|doctor|nutrition|diet)\b/,
    noun: 'care', one: 'visit', emoji: '💪', place: 'Health', want: 'to feel better', moment: 'every day',
    tags: ['#{City}Health', '#HealthyLiving', '#WellnessNG', '#FitnessMotivation', '#HealthTips', '#SelfCare'],
    hooks: ['Most people get this wrong about their health 👀', '30 seconds that could save you a hospital visit', 'POV: your first visit with us', 'Myth or fact? 👇', 'Do this every morning for a week', 'The question our doctors hear most'],
    ideas: ['Myth vs fact', 'Quick health tips', 'Meet the team', 'Patient or member stories (with permission)', 'What to expect on your first visit'],
    fest: ['Healthy festive eating tips', 'Holiday opening hours', 'New Year health goals challenge', 'Thank-you to patients and members', 'Team Christmas moment'] },
  education: { re: /\b(school|academy|tutor\w*|courses?|class\w*|lessons?|training|learn\w*|students?|bootcamp)\b/,
    noun: 'classes', one: 'class', emoji: '📚', place: 'Learning', want: 'a new skill', moment: 'every term',
    tags: ['#{City}School', '#LearnWithUs', '#EducationNG', '#StudentLife', '#SkillsUp', '#Tutoring'],
    hooks: ['Learn this in 30 seconds 👀', 'What our students can do after 4 weeks', 'POV: you finally understand it', '3 study tricks nobody teaches you', 'Parents always ask us this', 'Before vs after one term with {name}'],
    ideas: ['Mini lessons', 'Student wins', 'Tutor introductions', 'Study tips', 'Class behind the scenes'],
    fest: ['Christmas holiday class or bootcamp', 'End-of-term highlights', 'New Year learning goals', 'Thank-you to parents and students', 'Festive fun in class'] },
  finance: { re: /\b(bank\w*|loans?|invest\w*|insurance|finance|savings?|money|accounting|tax)\b/,
    noun: 'services', one: 'plan', emoji: '💰', place: 'Finance', want: 'more control of your money', moment: 'every month',
    tags: ['#MoneyTips', '#PersonalFinanceNG', '#{City}Business', '#Savings', '#Investing', '#FinancialFreedom'],
    hooks: ['Stop doing this with your salary 👀', 'Here\'s where your money goes every month', '3 money habits that changed everything', 'POV: payday and you\'re not stressed', 'Myth or fact? 👇', 'What {₦10,000} a week becomes in a year'],
    ideas: ['Money tips', 'Myth vs fact', 'Customer stories', 'Simple explainers', 'Product how-tos'],
    fest: ['Festive spending tips', 'Year-end savings challenge', 'New Year money goals', 'Holiday opening hours', 'Thank-you to customers'] },
  generic: { re: /$^/, noun: 'products and services', one: 'product', emoji: '✨', place: 'Business', want: 'something better', moment: 'every day',
    tags: ['#{City}Business', '#SmallBusinessNG', '#SupportLocal', '#MadeInNigeria', '#NaijaBusiness', '#ShopLocal'],
    hooks: ['You need to see this 👀', 'Here\'s what makes {name} different', 'POV: you finally found the right place', '3 things you didn\'t know about {name}', 'Wait for the end 😮', 'Our customers keep asking about this'],
    ideas: ['Behind the scenes', 'Customer reviews', 'Product or service showcase', 'Tips related to what you sell', 'Meet the team'],
    fest: ['Festive offer announcement', 'Christmas greeting from the team', 'Holiday opening hours', 'Year-in-review highlights', 'Thank-you post to customers'] }
};
const CITIES = [['lekki', 'Lekki', 'Lagos'], ['ikeja', 'Ikeja', 'Lagos'], ['yaba', 'Yaba', 'Lagos'], ['surulere', 'Surulere', 'Lagos'], ['ajah', 'Ajah', 'Lagos'], ['victoria island', 'VI', 'Lagos'], ['ikoyi', 'Ikoyi', 'Lagos'], ['lagos', 'Lagos', 'Lagos'], ['wuse', 'Wuse', 'Abuja'], ['maitama', 'Maitama', 'Abuja'], ['garki', 'Garki', 'Abuja'], ['gwarinpa', 'Gwarinpa', 'Abuja'], ['abuja', 'Abuja', 'Abuja'], ['port harcourt', 'PH', 'Port Harcourt'], ['ibadan', 'Ibadan', 'Ibadan'], ['kano', 'Kano', 'Kano'], ['enugu', 'Enugu', 'Enugu'], ['benin', 'Benin', 'Benin'], ['kaduna', 'Kaduna', 'Kaduna'], ['owerri', 'Owerri', 'Owerri'], ['uyo', 'Uyo', 'Uyo'], ['calabar', 'Calabar', 'Calabar'], ['abeokuta', 'Abeokuta', 'Abeokuta'], ['jos', 'Jos', 'Jos'], ['ilorin', 'Ilorin', 'Ilorin'], ['warri', 'Warri', 'Warri'], ['asaba', 'Asaba', 'Asaba'], ['onitsha', 'Onitsha', 'Onitsha']];

// the client this is for: named ("for Tola", "Tola Bakes"), or the client of a named piece, or the only client
function clientFor(q, ctx) {
  const t = low(q); const cl = (ctx && ctx.clients) || []; const tasks = (ctx && ctx.tasks) || [];
  const hit = (n) => n && n.length > 2 && (t.includes(' ' + n.toLowerCase() + ' ') || t.includes(' ' + n.toLowerCase() + "'") || t.includes(' ' + n.toLowerCase() + ','));
  let c = cl.find((k) => hit(k.brand && k.brand.name) || hit(k.name) || hit(first(k.name)));
  if (!c) { const tk = tasks.find((x) => x.title && hit(x.title)); if (tk) c = cl.find((k) => k.name === tk.client || (tk.clientId && k.id === tk.clientId)) || { name: tk.client }; }
  if (!c) { const names = uniq([...cl.map((k) => k.name), ...tasks.map((x) => x.client)].filter(Boolean)); if (names.length === 1) c = cl.find((k) => k.name === names[0]) || { name: names[0] }; }
  return c || null;
}
// not a client: our own company, the worker's own page, or "a fashion brand in Abuja"
function adhoc(q, ctx) {
  const t = low(q); const co = (ctx && ctx.company && ctx.company.name) || 'First Digitals';
  if (t.includes(' ' + co.toLowerCase() + ' ') || /\b(?:our (?:own )?(?:company|agency|page|brand)|for us)\b/.test(t)) return { kind: 'co', name: co, about: 'creates videos, designs, websites and ads for businesses', audience: 'businesses that want to grow online', tone: 'confident and friendly' };
  if (/\bmy (?:own )?(?:page|instagram|ig|account|business|brand|channel|tiktok|profile|shop)\b/.test(t)) return { kind: 'own', name: 'your brand', about: '' };
  const m = t.match(/\bfor (?:a|an|some|one) ([a-z][a-z &'-]{2,40}?)(?: (?:in|at|based in|from) ([a-z ]{3,20}?))?(?:[?.!,]| please| abeg| $)/);
  if (m && !/\b(video|post|reel|caption|client|project|piece|minute|second)\b/.test(m[1])) return { kind: 'adhoc', name: 'the brand', about: '', desc: m[1].trim(), where: (m[2] || '').trim() };
  return null;
}
function profile(q, ctx) {
  const ah = adhoc(q, ctx); const c = ah ? null : clientFor(q, ctx); const b = ah || (c && c.brand) || {};
  const name = b.name || (c && c.name) || 'the brand'; const about = String(b.about || '');
  const all = (about + ' ' + (b.desc || '') + ' ' + (b.where || '') + ' ' + (b.audience || '') + ' ' + name).toLowerCase();
  let ind = 'generic'; for (const [k, v] of Object.entries(IND)) if (k !== 'generic' && v.re.test(all)) { ind = k; break; }
  if (b.kind === 'co') ind = 'agency';
  const cy = CITIES.find(([k]) => all.includes(k)) || null;
  const I = IND[ind];
  let noun = (about.match(/\b(?:sells?|makes?|bakes?|offers?|provides?|designs?|builds?|teaches|runs?|does|do|creates?)\s+(.{3,40}?)(?:\s+(?:in|at|for|to|across|around)\b|[,.]|$)/i) || [])[1] || I.noun;
  if (b.kind === 'adhoc' && ind === 'generic') noun = b.desc.replace(/\b(brand|business|company|shop|store|page)\b/g, '').trim() || I.noun;
  const tone = String(b.tone || ''); const playful = /playful|fun|warm|friendly|casual|young/i.test(tone) || !/formal|corporate|serious|professional|luxur/i.test(tone);
  const label = b.kind === 'adhoc' ? `a ${b.desc}${b.where ? ' in ' + b.where.replace(/\b\w/g, (x) => x.toUpperCase()) : ''}` : name;
  return { label, c, b, kind: b.kind || (c ? 'client' : 'none'), known: !!(about || (b.name && c)) || b.kind === 'co', name, first: first((c && c.name) || ''), ind, I, noun: String(noun).trim(), one: I.one, area: cy ? cy[1] : '', city: cy ? cy[2] : '', audience: String(b.audience || ''), colours: String(b.colours || ''), playful };
}
function fill(s, P) { return String(s).replace(/\{name\}/g, P.kind === 'adhoc' || P.kind === 'own' ? 'us' : P.name).replace(/\{one\}/g, P.one).replace(/\{noun\}/g, P.noun).replace(/\{city\}/g, P.area || P.city || 'town').replace(/\{City\}/g, tagify(P.city || 'Naija')).replace(/\{₦10,000\}/g, '₦10,000'); }
// "sells cakes and pastries in Lekki" -> "we sell cakes and pastries in Lekki"
function weDo(about) {
  const a = String(about || '').trim().replace(/[.]+$/, ''); if (!a) return '';
  const m = a.match(/^(\w+)(.*)$/); if (!m) return a; let v = m[1].toLowerCase();
  const IRR = { does: 'do', is: 'are', has: 'have', goes: 'go' };
  if (IRR[v]) v = IRR[v]; else if (/(ch|sh|ss|x)es$/.test(v)) v = v.slice(0, -2); else if (/ies$/.test(v)) v = v.slice(0, -3) + 'y'; else if (/s$/.test(v) && !/ss$/.test(v)) v = v.slice(0, -1);
  return 'we ' + v + m[2];
}
function seen(hist) { return ((hist || []).filter((h) => h.from === 'ai').map((h) => String(h.text || '')).join('\n')).toLowerCase(); }
function fresh(list, hist, n, P) { const s = seen(hist); const L = uniq(list.map((x) => fill(x, P))); const a = L.filter((x) => !s.includes(x.toLowerCase().slice(0, 30))); const b = L.filter((x) => s.includes(x.toLowerCase().slice(0, 30))); return a.concat(b).slice(0, n); }
const numbered = (L) => L.map((x, i) => `${i + 1}. ${x}`).join('\n');
const noBrand = (P) => (P.known ? '' : P.kind === 'own' ? `\n\n(Tell me what your page is about, where you are and who it's for, and I'll make it fit you.)` : P.kind === 'adhoc' ? `\n\n(Tell me the brand name, what makes them different and who they sell to, and I'll make it more specific.)` : `\n\n(I don't have ${P.c && P.c.name ? P.c.name + "'s" : 'the client\'s'} brand details yet, so this is general. Tell me what they sell, where, and who for, and I'll make it fit.)`);

// ---------- generators ----------
const GEN_HOOKS = ['Wait for the end 👀', 'You\'ve been doing this wrong', 'Here\'s what nobody tells you about {noun}', 'POV: you finally found {name}', '3 reasons people keep coming back to {name}', 'Don\'t scroll past this if you love {noun}', 'This took us 3 hours. Was it worth it?', 'Save this for later 📌', 'The secret behind our best seller', 'Tag someone who needs to see this'];
function hashtags(P, n) {
  const own = (P.kind === 'client' || P.kind === 'co') && tagify(P.name) ? ['#' + tagify(P.name)] : [];
  const local = P.area && P.area !== P.city ? ['#' + tagify(P.area) + tagify(P.I.place)] : [];
  const city = P.city ? ['#' + tagify(P.city) + tagify(P.I.place)] : [];
  return uniq([...own, ...city, ...local, ...P.I.tags.map((x) => fill(x, P))]).filter((x) => !/#Naija(?:Bakery|Business)$/.test(x) || !P.city).slice(0, n);
}
function caption(P, v, short) {
  const hook = cap(fill(P.I.hooks[v % P.I.hooks.length], P).replace(/^POV: /, ''));
  const what = P.b.about ? cap(weDo(P.b.about)) : P.kind === 'client' ? `At ${P.name}, we make ${P.noun} people love` : `${cap(P.noun)} people love`;
  const who = P.audience ? ` for ${P.audience}` : '';
  const ctas = [`Send us a DM or tap the link in bio to order ${P.I.emoji}`, `Order on WhatsApp: link in bio 👆`, `Tag someone you'd share this with 👇`, `Book yours today, link in bio ✨`];
  const named = P.kind === 'client' || P.kind === 'co';
  const good = P.ind === 'food' ? 'taste as good as they look' : 'look as good as they feel';
  const bodies = [`${what}${who}, made for ${P.I.moment}${P.area && !what.includes(P.area) ? ` in ${P.area}` : ''}.`, named ? `Made with love by ${P.name}: ${P.noun}${who} that ${good}.` : `${cap(P.noun)}${who} that ${good}.`, `${named ? P.name + ': ' : ''}${P.noun} made for ${P.I.moment}${P.area ? ` in ${P.area}` : ''}.`.replace(/^./, (x) => x.toUpperCase())];
  const H = hashtags(P, short ? 2 : 5).join(' ');
  return short ? `${hook}\n${ctas[v % ctas.length]}\n${H}` : `${hook}\n\n${bodies[v % bodies.length]}\n\n${ctas[v % ctas.length]}\n\n${H}`;
}
function script(P, secs, v) {
  const S = secs || 30; const at = (f) => Math.round(S * f);
  const b = [[0, at(0.1)], [at(0.1), at(0.3)], [at(0.3), at(0.6)], [at(0.6), at(0.83)], [at(0.83), S]];
  const hook = fill(P.I.hooks[v % P.I.hooks.length], P);
  return `${S}-second ${/\bintro\b/i.test(P.qq || '') ? 'intro' : 'ad'} for ${P.name}${P.area ? ` (${P.area})` : ''}\n\n` +
    `${b[0][0]}–${b[0][1]}s · HOOK\nVisual: the best-looking ${P.one} up close, moving.\nText on screen: "${hook}"\n\n` +
    `${b[1][0]}–${b[1][1]}s · THE NEED\nVisual: a real moment (${P.I.moment.split(',')[0]}).\nVoice-over: "Looking for ${P.I.want}?"\n\n` +
    `${b[2][0]}–${b[2][1]}s · SHOW IT\nVisual: quick cuts of the ${P.noun} being made, packed and enjoyed.\nVoice-over: "${P.b.about ? cap(weDo(P.b.about)) : `At ${P.name}, we make ${P.noun}`}${P.audience ? `, made for ${P.audience}` : ''}."\n\n` +
    `${b[3][0]}–${b[3][1]}s · PROOF\nVisual: a happy customer, or a short review on screen ("Best ${P.one} in ${P.area || P.city || 'town'}! ⭐⭐⭐⭐⭐").\n\n` +
    `${b[4][0]}–${b[4][1]}s · CALL TO ACTION\nVisual: logo${P.colours ? ` on ${P.colours}` : ''}, phone or handle.\nVoice-over: "Order today. Send us a message on WhatsApp."\n\n` +
    `Tips: captions on (most people watch muted), logo in the first 3 seconds, music under the voice.`;
}
function titles(P, v) {
  const L = [`How We Make ${cap(P.noun)} at ${P.name} (Behind the Scenes)`, `${P.name}: A Day in the Life${P.area ? ` in ${P.area}` : ''}`, `5 Things You Didn't Know About ${cap(P.noun)}`, `We Tried Our Best Seller on Strangers in ${P.city || 'Lagos'} 😮`, `The Best ${cap(P.one)} in ${P.area || P.city || 'Town'}? Honest Review`, `From Start to Finish: Our Most Requested ${cap(P.one)}`, `Is It Worth It? ${P.name} Explained in 5 Minutes`, `What Nobody Tells You About ${cap(P.noun)}`];
  return L.slice(v % 3).concat(L.slice(0, v % 3));
}
function bio(P, v) {
  const L = [`${P.I.emoji} ${cap(P.noun)}${P.area ? ` in ${P.area}` : ''}\n${P.audience ? `Made for ${P.audience}` : `Made for ${P.I.moment}`}\n📦 Order via WhatsApp 👇`,
    `${P.name} ${P.I.emoji}\n${cap(P.noun)} made with love${P.area ? ` · ${P.area}` : ''}\nDM to order 👇`,
    `${cap(P.noun)} for ${P.I.moment.split(',')[0]} ${P.I.emoji}\n📍 ${P.area || P.city || 'Nigeria'} · Delivery available\nTap to order 👇`];
  return L[v % L.length].slice(0, 150);
}
function occasion(t) {
  const O = [['christmas', /\b(christmas|xmas|festive|yuletide|december)\b/], ['new year', /\bnew year\b/], ['valentine', /\bval(?:entine)?'?s?\b/], ['easter', /\beaster\b/], ['sallah', /\b(sallah|eid|ramadan)\b/], ['independence', /\b(independence|october 1|1st october)\b/], ['mother\'s day', /\bmother'?s day\b/], ['father\'s day', /\bfather'?s day\b/], ['black friday', /\bblack friday\b/]];
  const o = O.find(([, re]) => re.test(t)); return o ? o[0] : '';
}
function ideasFor(P, occ, v, hist) {
  if (occ === 'christmas') return fresh(P.I.fest.concat(['A festive giveaway: tag a friend to win', 'Christmas greeting video from the team', 'Holiday opening hours and last order dates']), hist, 6, P);
  if (occ) {
    const G = { 'new year': ['New Year offer: "new year, new {one}"', 'Year-in-review: your best moments', 'Customer favourites of the year', 'Goals for the new year from the team'], valentine: ['Valentine\'s gift boxes or bundles', '"Tag your person" giveaway', 'Couples or friends using your {noun}', 'Last day to order countdown'], easter: ['Easter specials or opening hours', 'Family moments with your {noun}', 'An Easter greeting from the team', 'Giveaway for the long weekend'], sallah: ['Sallah greeting from the team', 'Sallah specials or gift boxes', 'Family celebration moments', 'Opening hours over the holiday'], independence: ['Green-white-green themed post', 'Proudly Nigerian: made-in-Nigeria story', 'Independence Day offer', 'Celebrating your Nigerian customers'], "mother's day": ['Gifts for mum', 'Customers thank their mothers', 'Mother\'s Day offer', 'Stories of the mums on your team'], "father's day": ['Gifts for dad', 'Dad jokes reel with your product', 'Father\'s Day offer', 'Stories of the dads on your team'], 'black friday': ['Countdown to the Black Friday deal', 'Deal reveal reel', 'Limited stock reminders', 'Last chance post'] }[occ] || [];
    return fresh(G, hist, 5, P);
  }
  return fresh(P.I.ideas.concat(['A customer review or testimonial post', 'A poll or question sticker in Stories', 'A "meet the team" introduction', 'Your price list as a clean carousel', 'Answer a question customers ask a lot']), hist, 7, P);
}
function hooksFor(P, hist, n) { return fresh(P.I.hooks.concat(GEN_HOOKS), hist, n || 5, P); }

// ---------- rewriting a message ----------
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu;
function sentences(s) { return String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean); }
function greetName(s, P) { const m = String(s).match(/^\s*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening|day))[\s,]+([A-Z][a-z]+)/i); return m ? cap(m[1]) : ''; }
function stripGreeting(s) { return String(s).replace(/^\s*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening|day))(?:[\s,]+[A-Z][a-z]+)?[\s,!.]*/i, ''); }
function expandShort(s) { return String(s || '').replace(/\b[A-Za-z0-9']+\b/g, (w) => { const lw = w.toLowerCase(); return SHORT[lw] && !/^(?:ok|k|n|im|ill|wont|cant|dont|didnt|isnt|thats|whats|ive)$/.test(lw) ? SHORT[lw] : w; }); }
function polite(text, who) {
  let body = expandShort(stripGreeting(text)).replace(/[,.\s]*\b(?:thanks|thank you|thx|tnx)\b[.!]*\s*$/i, '').replace(/!{2,}/g, '!').trim();
  if (body === body.toUpperCase() && /[A-Z]/.test(body)) body = body.toLowerCase();
  const out = sentences(body).flatMap((x) => x.split(/,\s+(?=(?:you|we|i|it|this|they|that)\b)/i)).map((s0) => {
    let s = s0.replace(/[.!?]+$/, '').trim(); if (!s) return '';
    if (/\byou(?:'re| are)? (?:delaying|holding|slowing) (?:us|me|the project|everything)|\byou(?:'re| are) (?:late|slow|wasting)|\bthis is (?:taking )?too long\b/i.test(s)) return 'It would really help us keep the project on schedule.';
    s = s.replace(/\b(?:right now|immediately|asap|now)\b/gi, 'when you get a chance').replace(/\btoday\b/i, 'by the end of today');
    let m;
    if ((m = s.match(/^(?:i|we) (?:need|want|must have|require)\s+(.+)$/i))) return `Could you please send ${m[1]}?`;
    if ((m = s.match(/^(send|give|share|upload|forward|bring)\s+(.+)$/i))) return `Could you please ${m[1].toLowerCase()} ${m[2]}?`;
    if ((m = s.match(/^(fix|change|update|check|reply|call|do|finish|complete|approve|review|confirm|pay|tell)\b(.*)$/i))) return `Could you please ${m[1].toLowerCase()}${m[2]}?`;
    if ((m = s.match(/^why (?:have|haven't|didn't|did|are|is) you\b(.*)$/i))) return `Just checking in on this${m[1] ? ':' + m[1].replace(/^\s*not\s+/i, ' ') : ''}. Is there anything you need from us?`;
    return cap(s) + '.';
  }).filter(Boolean);
  return `Hi ${who || 'there'}, ${out.join(' ').replace(/^./, (x) => x.toLowerCase()).replace(/^could/, 'could')} Thank you!`.replace(/^Hi (\S+), could/, 'Hi $1, could').replace(/\s+/g, ' ');
}
const FILLER = [/\bi hope (?:you are|you're|this finds you) (?:doing )?(?:very |really )?well(?: today)?(?: and that[^.,]*)?[.,]?/gi, /\bi trust you are (?:keeping )?well[.,]?/gi, /\bi (?:just )?wanted to (?:quickly |just )?(?:let you know|say|inform you|tell you)(?: that)?/gi, /\bi am writing to (?:let you know|inform you)(?: that)?/gi, /\bplease (?:note|be informed) that\b/gi, /\band that your (?:week|day) is going (?:great|well)\b/gi, /\bwhenever you have (?:some )?(?:free )?time\b/gi, /\bat your earliest convenience\b/gi, /\b(?:just|really|very|quickly|actually|basically|kindly note that)\b/gi, /\bthank you so much\b/gi, /\bnow\b(?= (?:ready|finished|done))/gi];
function shorter(text) {
  let s = String(text || ''); const g = (s.match(/^\s*((?:hi|hello|hey|dear|good (?:morning|afternoon|evening|day))(?:[\s,]+[A-Z][a-z]+)?)/i) || [])[1] || '';
  s = stripGreeting(s); FILLER.forEach((re, i) => { s = s.replace(re, i === 9 ? 'thanks' : ''); });
  s = s.replace(/\bfor you to (?:look at|review|check)\b/i, 'for you to look at').replace(/\bwe have (?:now )?finished the edit and it is ready\b/i, 'the edit is ready').replace(/\s+([,.!?])/g, '$1').replace(/,\s*,/g, ',').replace(/^[\s,.]+/, '').replace(/\s{2,}/g, ' ').replace(/,\s*$/, '').trim();
  s = s.replace(/,?\s*thanks$/i, '. Thanks!');
  if (!/[.!?]$/.test(s)) s += '.';
  return (g ? cap(g.replace(/[\s,]+$/, '')) + ', ' : '') + s.replace(/^./, (x) => (g ? x.toLowerCase() : x.toUpperCase()));
}
function styled(text, style, who) {
  let s = String(text || '');
  if (/formal|professional|serious/.test(style)) {
    const n = greetName(s) || who || '';
    s = stripGreeting(s).replace(EMO, '').replace(/\bI'll\b/g, 'I will').replace(/\bwe'll\b/gi, 'we will').replace(/\bcan't\b/gi, 'cannot').replace(/\bdon't\b/gi, 'do not').replace(/\bwon't\b/gi, 'will not').replace(/\bI'm\b/g, 'I am').replace(/\bit's\b/gi, 'it is').replace(/\bwe'd\b/gi, 'we would').replace(/\bI'd\b/g, 'I would').replace(/\blet's\b/gi, 'let us')
      .replace(/\bwhen you get a chance\b/gi, 'at your earliest convenience').replace(/\bThanks!?|\bThank you!/g, '').replace(/\bjust\b\s*/gi, '').replace(/!/g, '.').replace(/\s+/g, ' ').trim();
    return `Dear ${n || 'Sir/Madam'},\n\n${cap(s)}\n\nThank you.\nKind regards,\nFirst Digitals`;
  }
  if (/friend|casual|warm|fun|playful|nicer|softer/.test(style)) { const n = greetName(s) || who || 'there'; s = stripGreeting(s).replace(/\bat your earliest convenience\b/gi, 'when you get a chance').replace(/\bKind regards,?\s*First Digitals\b/i, '').replace(/\bThank you\.?$/i, '').trim(); return `Hi ${n}! ${cap(s)} Thanks so much 😊`.replace(/\s+/g, ' '); }
  if (/firm|strong|direct/.test(style)) { s = s.replace(/\bwhen you get a chance\b|\bat your earliest convenience\b/gi, 'by [day/time]'); return s.replace(/(Thank you[.!]?|Thanks[.!]?)\s*$/i, '') .trim() + ' This will help us keep to the agreed timeline. Thank you.'; }
  if (/polite/.test(style)) return polite(s, greetName(s) || who);
  if (/emoji/.test(style) && /\b(no|remove|without|drop)\b/.test(style)) return s.replace(EMO, '').replace(/\s{2,}/g, ' ').trim();
  if (/emoji/.test(style)) return s.replace(/([.!])\s*$/, '$1 😊');
  if (/simple|simpler|clear/.test(style)) return shorter(s);
  return s;
}

// ---------- proofreading a quick text ----------
const SHORT = { u: 'you', ur: 'your', r: 'are', d: 'the', da: 'the', dis: 'this', dat: 'that', dem: 'them', hav: 'have', hv: 'have', kno: 'know', knw: 'know', wat: 'what', wht: 'what', redy: 'ready', rdy: 'ready', chek: 'check', chk: 'check', helo: 'hello', hllo: 'hello', pls: 'please', plz: 'please', pliz: 'please', thx: 'thanks', tnx: 'thanks', thnks: 'thanks', msg: 'message', tmrw: 'tomorrow', tmr: 'tomorrow', '2moro': 'tomorrow', '2day': 'today', tdy: 'today', n: 'and', nd: 'and', wit: 'with', wiv: 'with', k: 'okay', ok: 'okay', gud: 'good', cos: 'because', coz: 'because', bcos: 'because', abt: 'about', b4: 'before', gonna: 'going to', wanna: 'want to', gimme: 'give me', lemme: 'let me', sumtin: 'something', smth: 'something', nt: 'not', dnt: "don't", cnt: "can't", wont: "won't", im: "I'm", ive: "I've", ill: "I'll", didnt: "didn't", dont: "don't", cant: "can't", isnt: "isn't", thats: "that's", whats: "what's", ya: 'your', yr: 'your', wen: 'when', wer: 'where', y: 'why', bt: 'but', fyl: 'file', fyls: 'files', vid: 'video', vidz: 'videos', pic: 'picture', pics: 'pictures', approv: 'approve', reciev: 'receive', recieved: 'received', sendin: 'sending', comin: 'coming', doin: 'doing', workin: 'working' };
const COMMON = 'the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us video file files message sent send ready check hello please thanks thank tomorrow today morning evening afternoon finished done edit edits review approve approved changes change logo design flyer poster music sound audio footage brief client draft link attached upload uploaded let know like love hope week soon later again sorry late time minutes hours update final version colour color font text caption post reel story team call meeting deadline payment invoice'.split(' ');
const CSET = new Set(COMMON);
function edits1(w) { const A = 'abcdefghijklmnopqrstuvwxyz'; const out = new Set(); for (let i = 0; i <= w.length; i++) { const a = w.slice(0, i); const b = w.slice(i); if (b) out.add(a + b.slice(1)); if (b.length > 1) out.add(a + b[1] + b[0] + b.slice(2)); for (const ch of A) { if (b) out.add(a + ch + b.slice(1)); out.add(a + ch + b); } } return out; }
let KNOWN = null; function known(w) { if (!KNOWN) { KNOWN = new Set(); try { require('./text-fix-words.json').words.forEach((x) => KNOWN.add(x)); } catch (_) {} } return KNOWN.has(w); }
function proofread(text, ctx) {
  const names = uniq([...((ctx && ctx.clients) || []).flatMap((c) => [c.name, c.brand && c.brand.name]), ...((ctx && ctx.team) || []).map((p) => p.name), (ctx && ctx.name) || ''].filter(Boolean).flatMap((n) => String(n).split(/\s+/)));
  const NM = new Map(names.map((n) => [n.toLowerCase(), cap(n)]));
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  s = s.replace(/[A-Za-z0-9']+/g, (w) => {
    const lw = w.toLowerCase(); if (NM.has(lw)) return NM.get(lw); if (SHORT[lw]) return SHORT[lw]; if (lw === 'i') return 'I';
    if (CSET.has(lw) || lw.length < 3 || /\d/.test(lw)) return w;
    const cands = [...edits1(lw)].filter((x) => CSET.has(x)); if (cands.length === 1 && !(known(lw) && lw.length > 4)) return cands[0];
    return w;
  });
  s = s.replace(/^((?:hi|hello|hey|dear|good (?:morning|afternoon|evening))(?: [A-Z][a-z]+)?)\s+(?![,])/i, '$1, ').replace(/\s+([,.!?])/g, '$1').replace(/,(\S)/g, ', $1');
  s = s.split(/(?<=[.!?])\s+/).map((x) => cap(x)).join(' ').replace(/,\s+([a-z])/g, (m, c) => ', ' + c);
  s = s.replace(/^(hi|hello|hey|dear|good (?:morning|afternoon|evening))\b/i, (g) => cap(g.toLowerCase()));
  if (!/[.!?]$/.test(s)) s += /(?:^|[,.] )(?:what|how|when|why|who|where|can|could|do|does|did|is|are|will|would|should|have you|has)\b[^,.]*$/i.test(s) ? '?' : '.';
  // after a greeting, the next words start a sentence: "Hi Tola, the video is ready, please check it."
  return s;
}

// ---------- reading the request ----------
const ASK = /\b(write|draft|create|compose|give me|suggest|come up with|help me (?:write|with|draft|tell)|can you (?:write|draft|make|give|suggest)|generate|brainstorm|need (?:a|some|an)|ideas?|recommend|list|abeg write|make (?:a|me a|one))\b/;
const HOWTO = /\b(how (?:do|can|should|to|would) (?:i |we |you )?(?:write|make|create|do)|tips (?:for|on)|what makes a good|best way to write|how many)\b/;
function payloadOf(q) { const s = String(q || ''); const m = s.match(/:\s*([\s\S]{3,})$/) || s.match(/["“]([^"”]{3,})["”]/); return m ? m[1].trim() : ''; }
function lastDraft(hist) { const la = [...(hist || [])].reverse().find((h) => h.from === 'ai'); if (!la) return ''; const L = (String(la.text || '').match(/[“"]([^"”]{20,})[”"]/g) || []).map((x) => x.slice(1, -1)); return L.sort((a, b) => b.length - a.length)[0] || ''; }
function prevAsk(hist) { const la = [...(hist || [])].reverse().find((h) => h.from === 'ai'); const lm = [...(hist || [])].reverse().find((h) => h.from === 'me'); return String((la && la.asked) || (lm && lm.text) || ''); }

function kindOf(q, ctx) {
  const t = low(q); const named = !!clientFor(q, { ...ctx, clients: (ctx && ctx.clients) || [], tasks: ((ctx && ctx.tasks) || []) }) && /\bfor\b|'s\b|\bto\b/.test(t);
  const pay = payloadOf(q);
  // a teammate named and no client: that's an errand or a team message, not client writing
  const mate = ((ctx && ctx.team) || []).some((p) => { const f = first(p.first || p.name).toLowerCase(); return f.length > 1 && t.includes(' ' + f + ' '); });
  if (mate && !pay && !((ctx && ctx.clients) || []).some((c) => [c.name, first(c.name), c.brand && c.brand.name].filter(Boolean).some((n) => t.includes(' ' + String(n).toLowerCase())))) return null;
  if (/^ (?:re-?write|rephrase|reword|polish|soften|improve|make (?:this|it|my message|the message) (?:sound )?(?:more |a bit |a little )?(?:polite|nicer|friendlier|kinder|softer|better|professional|formal|firmer|warmer|clearer))\b/.test(t) && pay) {
    const st = (t.match(/\b(polite|nicer|friendl\w*|kinder|softer|professional|formal|firmer|warmer|clearer|better)\b/) || [])[1] || 'polite'; return { kind: 'rewrite', style: st, pay };
  }
  if (/\b(make (?:this|it) shorter|shorten (?:this|it)|shorten (?:my|the|this) (?:message|text)|cut (?:this|it) down|summari[sz]e this|make (?:this|it) brief\w*)\b/.test(t) && pay) return { kind: 'shorten', pay };
  if ((/\b(check|correct|proofread|proof read|fix|spell ?check|edit|clean up)\b[^:]{0,30}\b(message|text|this|spelling|grammar|it|draft|caption)\b/.test(t) || /^ (?:pls |please |can you )?(?:proofread|proof read|spell ?check|correct|corr\w{2,4}t|check|fix|edit|clean up)(?: (?:this|my|the|it)(?: \w+){0,4})?\s*:/.test(t)) && pay) return { kind: 'proofread', pay };
  if (HOWTO.test(t) && !named) return null;
  // due times and the worker's own pieces ("when is the caption pack due", "send the hooks for Afro Beats") stay with the work answers
  const explicit = /\b(write|draft|compose|create|come up with|generate|brainstorm|suggest)\b/.test(t);
  if (/\b(due|deadline|by when|how (?:long|much time)|time (?:do i have|left)|left on|ready by|be ready|late|submit|deliver\w*|upload\w*|sent|send (?:the|it)|status|progress|done with|finish\w*|approved?|feedback on|revisions?)\b/.test(t) && !explicit) return null;
  if (((ctx && ctx.tasks) || []).some((x) => x.title && x.title.length > 3 && t.includes(' ' + String(x.title).toLowerCase() + ' ') && /\b(captions?|hashtags?|hooks?|scripts?|bio|titles?|ideas?)\b/i.test(x.title)) && !explicit) return null;
  if (!ASK.test(t) && !/^ (?:some |good |nice |more |new |a few )?(?:captions?|hashtags?|hooks?|bio|titles?|scripts?|post ideas|content ideas) (?:for|about)\b/.test(t) && !/\b(abeg|pls|please)\b.*\b(caption|hashtags?|hooks?|script|bio)\b/.test(t) && !/\bwhat (?:hashtags|can \w+(?: \w+)? post|should \w+(?: \w+)? post|kind of (?:posts?|content))\b/.test(t)) return null;
  if (/\bscript\b/.test(t)) { const s = Number((t.match(/\b(15|20|30|45|60|90)[ -]?(?:s|sec|secs|second|seconds)\b/) || [])[1]) || (/\bminute\b/.test(t) ? 60 : 30); return { kind: 'script', secs: s }; }
  if (/\bcaptions?\b/.test(t)) return { kind: 'caption' };
  if (/\b(hooks?|opening lines?|first (?:3|three|few) seconds|grab (?:people'?s )?attention|intro lines?)\b/.test(t)) return { kind: 'hooks' };
  if (/\bhashtags?\b/.test(t)) return { kind: 'hashtags' };
  if (/\b(bio|profile (?:bio|description|text)|about (?:section|us text))\b/.test(t)) return { kind: 'bio' };
  if (/\b(titles?|headlines?|names? for the (?:video|post|reel))\b/.test(t)) return { kind: 'titles' };
  if (/\b(reminders?|follow[- ]?up|nudge|chase|chaser)\b/.test(t) && !/\bremind me\b/.test(t)) return { kind: 'reminder' };
  if (/\b(thank(?:s|ing| you)?|appreciat\w*)\b/.test(t) && /\b(message|note|email|text|reply|thanking|thank you)\b/.test(t)) return { kind: 'thanks' };
  if (/\b(welcom\w*|greet\w*|onboard\w*)\b/.test(t) && /\b(client|customer|message|note)\b/.test(t)) return { kind: 'welcome' };
  if (/\b(ready|done|finished|completed)\b/.test(t) && /\b(tell|inform|let \w+ know|message|notify)\b/.test(t)) return { kind: 'ready' };
  const occ = occasion(t);
  if (/\b(ideas?|what (?:can|should) \w+(?: \w+)? (?:post|share)|kind of (?:posts?|content)|what to post|content (?:plan|calendar)|posts? to make|post about)\b/.test(t) && (occ || /\b(post|posts|content|instagram|social|tiktok|reels?|page|feed|share)\b/.test(t))) return { kind: 'ideas', occ };
  return null;
}

function write(kind, q, ctx, hist, opt) {
  const o = opt || {}; const P = profile(q, ctx); P.qq = q; const v = o.v || 0; const nm = first((ctx && ctx.name) || '') || 'there';
  const who = P.first || 'there';
  switch (kind.kind) {
    case 'caption': {
      let d = ''; for (let i = v; i < v + 6; i++) { d = caption(P, i, o.short); if (!seen(hist).includes(d.slice(0, 40).toLowerCase())) break; }
      return { text: `Here's a caption for ${P.label}${o.short ? ' (short version)' : ''}:\n\n"${d}"\n\nChange anything you like. Want it shorter, or another one? Just say.${noBrand(P)}`, draft: d };
    }
    case 'hooks': { const L = hooksFor(P, hist, o.more ? 5 : 5); return { text: `Hooks for the first 3 seconds${P.known ? ` (${P.name})` : ''}:\n\n${numbered(L)}\n\nShow it on screen as text too: many people watch muted. Say "more" for others.${noBrand(P)}` }; }
    case 'hashtags': { const H = hashtags(P, 8); return { text: `Hashtags for ${P.label}:\n\n${H.join(' ')}\n\nPick 3–5 per post: ${P.kind === 'client' || P.kind === 'co' ? `one brand tag (${H[0]})` : "the brand's own tag (like #BrandName)"}, one or two local ones, and one or two about the post itself. Change them now and then, and check each one shows real posts.${noBrand(P)}` }; }
    case 'script': { const d = script(P, kind.secs, v); return { text: `Here's a script you can shoot from:\n\n${d}${noBrand(P)}`, draft: d }; }
    case 'titles': { const L = titles(P, v + (o.more ? 3 : 0)).slice(0, 5); return { text: `Title ideas:\n\n${numbered(L)}\n\nKeep titles under about 60 characters, put the main keyword near the start, and make the thumbnail say something different from the title.${noBrand(P)}` }; }
    case 'bio': { let d = bio(P, v); for (let i = v; i < v + 3 && seen(hist).includes(d.slice(0, 25).toLowerCase()); i++) d = bio(P, i + 1); return { text: `An Instagram bio for ${P.name} (under 150 characters):\n\n"${d}"\n\nPut the WhatsApp or shop link in the link field, and use the name field for a keyword (for example "${P.name} | ${cap(P.one)}s${P.area ? ' ' + P.area : ''}").${noBrand(P)}`, draft: d }; }
    case 'thanks': { const L = [`Hi ${who}, thank you so much for working with First Digitals on ${o.piece || 'this project'}. It was a pleasure bringing your ideas to life. If you need anything else, or a few tweaks later on, just send us a message. We'd love to work with you again!`, `Hi ${who}, a big thank you for trusting us with ${o.piece || 'your project'}. We really enjoyed it. If you're happy with the result, a short review would mean a lot to us. Here whenever you need us next!`]; const d = L[v % 2]; return { text: `Here's a thank-you you can send ${who === 'there' ? 'the client' : who}:\n\n"${d}"`, draft: d, clientId: P.c && P.c.id }; }
    case 'reminder': {
      const T = (ctx && ctx.tasks) || []; const wait = T.find((x) => x.briefReady === false && (x.missing || []).length);
      const asksFb = /\b(feedback|approv\w*|review|reply|respond|thoughts)\b/i.test(q); const pc = T.find((x) => x.title && low(q).includes(' ' + x.title.toLowerCase() + ' '));
      let d;
      if (wait && !asksFb && (!pc || pc === wait)) d = `Hi ${who}, just a friendly reminder: to get started on ${wait.title}, we still need the ${wait.missing.join(' and ')}. Could you send ${wait.missing.length > 1 ? 'them' : 'it'} when you get a chance? As soon as ${wait.missing.length > 1 ? 'they arrive' : 'it arrives'}, we'll get going. Thank you!`;
      else { const p = (pc || T.find((x) => x.briefReady !== false) || {}).title || 'the work we sent'; d = `Hi ${who}, just checking in on ${p}: have you had a chance to look at it? Any feedback by [day] will help us keep everything on schedule. If you're happy with it, a quick "approved" is all we need. Thank you!`; }
      return { text: `Here's a friendly reminder for ${who === 'there' ? 'the client' : who}:\n\n"${d}"\n\nKeep reminders short and kind, one at a time, and leave a day or two between them. While you wait for the client, the clock doesn't count against you.`, draft: d, clientId: P.c && P.c.id };
    }
    case 'welcome': { const who = /\b(new|a) (client|customer)\b/i.test(q) || P.first === '' ? '[name]' : (P.first || '[name]'); const L = [`Hi ${who}, welcome to First Digitals! We're excited to work with you. Here's what happens next: we'll go through your brief, ask any questions in one message, and share a first draft by [date]. You can message us here any time. Looking forward to it!`, `Hi ${who}, thank you for choosing First Digitals, and welcome! To get started, please share your brief, logo and any examples you like. We'll keep you updated at every step.`]; const d = L[v % 2]; return { text: `A welcome message for a new client:\n\n"${d}"`, draft: d }; }
    case 'ready': { const pc = ((ctx && ctx.tasks) || []).find((x) => x.title && low(q).includes(' ' + x.title.toLowerCase() + ' ')) || ((ctx && ctx.tasks) || []).find((x) => x.briefReady !== false); const p = pc ? pc.title : 'your piece'; const L = [`Hi ${who}, good news: ${p} is ready! You can watch it here: [link]. Let us know what you think by [day]. If you're happy, just reply "approved", and if you'd like any changes, list them in one message and we'll handle them together.`, `Hi ${who}, ${p} is done and ready for you to view: [link]. We'd love your feedback by [day]. Thank you!`]; const d = L[v % 2]; return { text: `Here's a message for ${who === 'there' ? 'the client' : who}:\n\n"${d}"\n\nSend it from the piece in Work, so the link and the review are in one place.`, draft: d, clientId: P.c && P.c.id }; }
    case 'ideas': { const L = ideasFor(P, kind.occ, v, hist); return { text: `${kind.occ ? cap(kind.occ) + ' ' : 'Content '}ideas for ${P.label}:\n\n${numbered(L)}\n\nMix them through the week: one reel, one carousel, Stories most days. Say "more" for other ideas.${noBrand(P)}` }; }
    case 'rewrite': { const d = /polite|nicer|kinder|softer|better/.test(kind.style) ? polite(kind.pay, greetName(kind.pay) || P.first || '') : styled(polite(kind.pay, greetName(kind.pay) || P.first || ''), kind.style, P.first); return { text: `Here's a ${kind.style === 'polite' ? 'more polite' : kind.style} way to say it:\n\n"${d}"\n\nSame point, but it asks instead of orders, and it keeps the relationship good.`, draft: d }; }
    case 'shorten': { const d = shorter(kind.pay); return { text: `Shorter:\n\n"${d}"\n\n(${kind.pay.length} → ${d.length} characters)`, draft: d }; }
    case 'proofread': { const d = proofread(kind.pay, ctx); return { text: `Here it is, cleaned up:\n\n"${d}"\n\nClients see messages as First Digitals, so full words read better than shorthand.`, draft: d }; }
    default: return null;
  }
}

// ---------- follow-ups on the last thing written ----------
const FU = {
  shorter: /^ (?:(?:pls |please |can you |could you )?(?:make (?:it|this|that) (?:a bit |a little )?shorter|shorter(?: please)?|shorten (?:it|this|that)|cut it down|less words)|(?:it'?s |that'?s )?too long(?:[, ]+(?:shorten it|make it shorter|cut it))?)\W*$/,
  another: /^ (?:(?:give me |can i (?:get|have) |write |try )?(?:another(?: one| option| version)?|a different one|different one|one more|a new one|new one|something else|again)(?: please)?|try again)\W*$/,
  more: /^ (?:(?:give me |any |some |i want |show me |can i (?:get|have) )?more(?: ideas| options| hooks| please| of them)?(?: please)?|more\W*)\W*$/,
  style: /^ (?:(?:pls |please |can you |could you )?(?:make (?:it|this|that) (?:sound )?|more |sound |a bit |a little )?(?:more |a bit |a little )?(formal|professional|friendl\w*|casual|polite|nicer|warmer|firmer|stronger|softer|simpler|serious|playful|fun)(?: please)?(?: with emojis?)?|(?:add|with|put|use) (?:some )?emojis?|(?:no|remove|without|drop)(?: the)? emojis?)\W*$/
};
function followUp(q, ctx, hist) {
  const t = low(q); if (t.trim().split(/\s+/).length > 9) return null;
  const pa = prevAsk(hist); const k0 = pa ? kindOf(pa, ctx) : null; const dr = lastDraft(hist);
  const which = Object.keys(FU).find((k) => FU[k].test(t)); if (!which) return null;
  if (!k0 && !dr) return null;
  if (which === 'style') { if (!dr) return null; const st = (t.match(/\b(formal|professional|friendl\w*|casual|polite|nicer|warmer|firmer|stronger|softer|simpler|serious|playful|fun|emojis?)\b/) || [])[1]; const style = /emoji/.test(st) ? t : st; const d = styled(dr, style, clientFor(pa, ctx) ? first(clientFor(pa, ctx).name) : ''); return { text: `Here it is, ${/formal|professional|serious/.test(st) ? 'more formal' : /friend|casual|warm|playful|fun|nicer|softer/.test(st) ? 'friendlier' : /firm|strong/.test(st) ? 'firmer' : 'changed'}:\n\n"${d}"`, draft: d, followed: which }; }
  if (which === 'shorter') {
    if (k0 && k0.kind === 'caption') { const r = write(k0, pa, ctx, [], { short: true }); return { ...r, followed: which }; }
    if (dr) { const d = shorter(dr); return { text: `Shorter:\n\n"${d}"`, draft: d, followed: which }; }
    return null;
  }
  if (!k0) return null;
  const r = write(k0, pa, ctx, hist, { v: 1 + ((hist || []).filter((h) => h.from === 'ai' && h.asked === pa).length), more: which === 'more' });
  return r ? { ...r, followed: which } : null;
}

// "give me some for Tola" right after asking how many hashtags / about captions / hooks
function fromKnow(q, ctx, hist, knowId) {
  const t = low(q); if (t.trim().split(/\s+/).length > 10) return null;
  const MAP = { hashtags: 'hashtags', caption: 'caption', hook: 'hooks', 'content-pillars': 'ideas', 'youtube-seo': 'titles' };
  const k = MAP[knowId]; if (!k) return null;
  if (!/^ (?:(?:can you |pls |please |abeg )?(?:give me|suggest|write|show me|list|share|any|got any|make|do)\b.{0,30}|(?:some|a few|examples?|an example|one) (?:for\b.{0,25}|please)?|for [a-z].{0,25}|examples?)\W*$/.test(t)) return null;
  return write({ kind: k }, q + ' ' + prevAsk(hist), ctx, hist, {});
}

function answer(q, ctx, now, hist, fixed) {
  const qq = fixed || q;
  const fu = followUp(qq, ctx, hist); if (fu) return { ...fu, observed: 'write:' + fu.followed, asked: q };
  const k = kindOf(qq, ctx) || (fixed && fixed !== q ? kindOf(q, ctx) : null);
  if (!k) {
    const t = low(qq); const dr = lastDraft(hist);
    const verb = t.match(/^ (?:pls |please |can you |could you |abeg )?(re-?write|rephrase|reword|proofread|proof read|polish|shorten|check|correct|make (?:this|it) (?:more |sound )?(polite|nicer|shorter|formal|professional|friendl\w*|firmer|warmer))\b/);
    if (verb && !payloadOf(qq) && t.trim().split(/\s+/).length <= 8) {
      if (dr) { const st = verb[2] || verb[1]; const d = /shorten|shorter/.test(st) ? shorter(dr) : /proof|check|correct/.test(st) ? proofread(dr, ctx) : /re-?write|rephrase|reword|polish/.test(st) ? polite(dr, greetName(dr)) : styled(dr, st, greetName(dr)); return { text: `Here it is:\n\n"${d}"`, draft: d, observed: 'write:redo', asked: q }; }
      return { text: `Sure! Paste the text after a colon, like this:\n\n"${verb[1]}: send me the footage now"\n\nand I'll send back a cleaner version.`, observed: 'write:need-text', asked: q };
    }
    if (/\b(check|proofread|correct|look (?:at|over)|review|improve|fix)\b.{0,25}\b(it|this|mine)\b/.test(t) && /\b(wrote|written|my (?:caption|message|text|draft|copy)|this (?:caption|message|text))\b/.test(t) && !/\bfrom (?:the )?client\b|\bclient said\b/.test(t)) {
      return { text: `Happy to! Paste it here after "check this:" (for example "check this: hi tola d video is redy"), and I'll fix the spelling, shorthand and tone, and tell you if anything is unclear.`, observed: 'write:need-text', asked: q };
    }
    return null;
  }
  // payload kinds keep the worker's own words (no spelling "fixes" on the text being rewritten)
  if (k.pay) { const k2 = kindOf(q, ctx); if (k2 && k2.pay) k.pay = k2.pay; }
  const r = write(k, qq, ctx, hist, {}); return r ? { ...r, observed: 'write:' + k.kind, asked: q } : null;
}
module.exports = { answer, kindOf, write, followUp, fromKnow, polite, shorter, styled, proofread, profile, hashtags };
