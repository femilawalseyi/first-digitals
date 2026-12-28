'use strict';
// Task 44: the workers' AI remembers a long chat.
// The live chat only shows the AI the last 8 messages, so on its own it forgets anything said earlier.
// This keeps a small memory per worker (a few KB, saved with the team data under team.aiMem[workerId]):
//   facts   things the worker chose to tell ("I support Arsenal", "my daughter is called Ife"), newest wins
//   nick    what they asked to be called
//   said    short fingerprints of the last everyday replies (so the AI doesn't keep saying the same thing)
//   jokes   which jokes were told lately
//   topics  everyday topics talked about (football, music, traffic, ...)
//   asked   the last real questions answered
// The worker can say "forget what I told you" / "forget my birthday" at any time. Only this worker's AI chat uses it.
const CAP = { facts: 40, said: 40, jokes: 60, topics: 40, asked: 20 };
const empty = () => ({ v: 1, facts: {}, nick: '', said: [], jokes: [], topics: [], asked: [], workAt: 0, at: 0 });
function norm(m) {
  const x = m && typeof m === 'object' ? m : {}; const arr = (v) => (Array.isArray(v) ? v : []);
  return { v: 1, facts: x.facts && typeof x.facts === 'object' && !Array.isArray(x.facts) ? x.facts : {}, nick: String(x.nick || '').slice(0, 24), said: arr(x.said), jokes: arr(x.jokes), topics: arr(x.topics), asked: arr(x.asked), workAt: Number(x.workAt) || 0, at: Number(x.at) || 0, lastTopic: x.lastTopic && x.lastTopic.k ? { k: String(x.lastTopic.k).slice(0, 20), at: Number(x.lastTopic.at) || 0 } : null };
}
function hash(s) { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

// ---------- reading facts the worker tells ----------
const REL = 'daughter|son|wife|husband|mum|mom|mother|mummy|dad|father|daddy|brother|sister|baby|kid|child|boss|friend|best friend|bestie|dog|cat|girlfriend|boyfriend|fiancee|fiancée|fiance|partner|cousin|twin|niece|nephew|grandma|grandmother|grandpa|grandfather|uncle|aunt|aunty|auntie|landlord|neighbour|neighbor|pastor|imam|puppy|kitten';
const REL_RX = new RegExp('^(?:' + REL + ')$', 'i');
const CARS = /\b(toyota|honda|lexus|benz|mercedes|bmw|kia|hyundai|nissan|ford|peugeot|volkswagen|vw|mazda|mitsubishi|suzuki|chevrolet|jeep|range rover|land rover|audi|tesla|innoson|camry|corolla|venza|highlander|rav4|sienna|accord|civic|crv|cr-v|pilot|elantra|sonata|tucson|sportage|rio|picanto|golf|jetta|keke|okada|bike|motorcycle|bus|danfo|wagon)\b/i;
const FAV = { food: 'food', meal: 'food', dish: 'food', soup: 'soup', drink: 'drink', colour: 'colour', color: 'colour', artist: 'artist', singer: 'artist', musician: 'artist', rapper: 'artist', song: 'song', track: 'song', movie: 'movie', film: 'movie', series: 'series', show: 'series', book: 'book', game: 'game', sport: 'sport', player: 'player', footballer: 'player', actor: 'actor', actress: 'actor', place: 'place', city: 'city', snack: 'snack', fruit: 'fruit', animal: 'animal', team: 'team', club: 'team', day: 'day', holiday: 'season', season: 'season', app: 'app', subject: 'subject', car: 'car' };
const VERB_FAV = { eating: 'food', eat: 'food', drinking: 'drink', drink: 'drink', watching: 'watch', watch: 'watch', playing: 'play', play: 'play', 'listening to': 'music', reading: 'book', read: 'book' };
const STOP_VAL = /^(you|u|it|that|this|them|him|her|me|us|the team|my team|a lot|so much|too much|work|working|the work|nothing|anything|everything|something|well|fine|good|okay|ok|here|there|it too|one|tired|busy|sad|happy)$/i;
const clean = (v) => String(v || '').replace(/^\s*(?:the|a|an)\s+/i, (m) => (/^\s*the\s+/i.test(m) ? '' : m)).replace(/\s+(?:o+|too|also|now|sha|oo+|abeg|please|pls|fc|by the way|btw|lol|haha)\s*$/i, '').replace(/[\s.,!?;:)]+$/g, '').replace(/^[\s,(]+/, '').trim();
const cap1 = (v) => String(v || '').replace(/\b([a-z])([a-z']*)/g, (m, a, b) => (/^(and|of|in|on|at|the|a|an|to|for|with|next|this|last|by)$/.test(m) ? m : a.toUpperCase() + b));
const PRE = /^\s*(?:(?:oh|ah|so|and|also|well|actually|anyway|btw|by the way|fun fact|guess what|just so you know|for your information|fyi|you know what|ehen|ehn|hey|hi|hello|ok(?:ay)?|now)[\s,.:!-]+)+/i;
function readFact(raw, fixed) {
  const tries = [String(raw || ''), String(fixed || '')].filter(Boolean);
  for (const t0 of tries) {
    if (/\?\s*$/.test(t0) || /^\s*(what|which|when|where|who|how|do|does|did|can|could|is|are|will|would|should)\b/i.test(t0)) continue;
    const t = t0.replace(PRE, '').trim(); let m;
    if ((m = t.match(/^(?:please |pls |abeg )?(?:you can |u can |just |from now on,? )?call me ([A-Za-z][\w'-]{0,19})(?: from now on| please| pls| abeg)?[\s.!]*$/i)) || (m = t.match(/\b(?:my (?:friends|people|guys) call me|my nickname is|everyone calls me) ([A-Za-z][\w'-]{0,19})[\s.!]*$/i))) {
      if (!STOP_VAL.test(m[1])) return { key: 'nick', val: cap1(m[1]).replace(/^([a-z])/, (c) => c.toUpperCase()), nick: true };
    }
    if ((m = t.match(/\bi (?:now |also |still |really )?support ([A-Za-z][\w .'-]{1,24}?)(?: fc| football club)?[\s.!]*$/i)) || (m = t.match(/\bi(?:'m| am| be) (?:now )?(?:a |an )?(?:big |huge |die-?hard |true |loyal |proud )?([A-Z][\w'-]+(?: [A-Z][\w'-]+)?|[a-z]{3,}(?: [a-z]{3,})?) (?:fan|supporter)\b/i)) || (m = t.match(/\bi(?:'m| am) (?:a )?(?:big |huge )?fan of ([A-Za-z][\w .'-]{1,24}?)[\s.!]*$/i)) || (m = t.match(/\bmy (?:football |favou?rite )?(?:team|club) is ([A-Za-z][\w .'-]{1,24}?)[\s.!]*$/i))) {
      const v = clean(m[1]); if (v && !STOP_VAL.test(v) && !/^(music|football|afrobeats?|movies?|god|jesus|work|you)$/i.test(v)) return { key: 'team', val: cap1(v), label: 'the team you support' };
    }
    if ((m = t.match(/\bmy (?:favou?rite|fav|best|most loved) ([a-z]+(?: [a-z]+)?) (?:is|na|be|are) ([^.,!?]{2,40})/i))) {
      const k = FAV[m[1].toLowerCase()] || FAV[m[1].toLowerCase().split(' ').pop()] || m[1].toLowerCase(); const v = clean(m[2]);
      if (v && !STOP_VAL.test(v)) return { key: k === 'team' ? 'team' : 'fav:' + k, val: v, label: k === 'team' ? 'the team you support' : 'your favourite ' + k };
    }
    if ((m = t.match(/\bi (?:really |just |so )?(?:love|like|enjoy|fancy) (eating|eat|drinking|drink|watching|watch|playing|play|listening to|reading|read) ([^.,!?]{2,40})/i))) {
      const k = VERB_FAV[m[1].toLowerCase()]; const v = clean(m[2]); if (v && !STOP_VAL.test(v)) return { key: 'fav:' + k, val: v, label: { food: 'the food you love', drink: 'the drink you love', watch: 'what you love watching', play: 'what you love playing', music: 'the music you love', book: 'what you love reading' }[k] };
    }
    if ((m = t.match(/\bmy (?:birthday|bday|b-day|birth day) (?:is|na|falls on|will be) ([^.,!?]{2,30})/i))) { const v = clean(m[1]).replace(/^on\s+/i, ''); if (v) return { key: 'birthday', val: v, label: 'your birthday' }; }
    if ((m = t.match(/\bi (?:now |currently |still |also )?(?:live|stay|reside|dey stay|dey live)(?: now)? (?:in|at|around|for) ([^.,!?]{2,30})/i)) || (m = t.match(/\bi (?:just |have |recently )?moved (?:to|into) ([^.,!?]{2,30})/i))) { const v = clean(m[1]).replace(/^(?:a place in|the area of)\s+/i, ''); if (v && !STOP_VAL.test(v)) return { key: 'live', val: cap1(v), label: 'where you live' }; }
    if ((m = t.match(/\bi(?:'m| am) (?:originally )?from ([A-Za-z][^.,!?]{1,25})/i))) { const v = clean(m[1]); if (v && !STOP_VAL.test(v) && !/^(work|home|the office|church|lunch)$/i.test(v)) return { key: 'from', val: cap1(v), label: 'where you are from' }; }
    if ((m = t.match(new RegExp('\\bmy (' + REL + ')(?:\'s| s)? name is ([A-Za-z][\\w\'-]{1,20})', 'i'))) || (m = t.match(new RegExp('\\bmy (' + REL + ') is (?:called|named) ([A-Za-z][\\w\'-]{1,20})', 'i'))) || (m = t.match(new RegExp('\\bmy (' + REL + '),? ([A-Z][a-z\'-]{1,20}),? (?:is|was|just|has|turned|started|got)\\b')))) {
      const rel = m[1].toLowerCase().replace(/^(mom|mummy|mother)$/, 'mum').replace(/^(daddy|father)$/, 'dad').replace(/^bestie$/, 'best friend').replace(/^(aunty|auntie)$/, 'aunt').replace(/^neighbor$/, 'neighbour');
      if (!STOP_VAL.test(m[2])) return { key: 'name:' + rel, val: cap1(m[2]), label: 'your ' + rel + "'s name", rel };
    }
    if ((m = t.match(/\bi(?:'m| am| have been| started| just started| began) (?:currently |now |also |still )?(?:learning|studying|taking (?:a course|classes|lessons|a class) (?:in|on)|doing a course (?:in|on)) ([^.,!?]{2,40})/i))) { const v = clean(m[1]); if (v && !STOP_VAL.test(v)) return { key: 'learning', val: v, label: 'what you are learning' }; }
    if ((m = t.match(new RegExp('\\bmy (' + REL + ') (is getting married|is getting engaged|graduates|is graduating|will graduate|is having (?:a |her |his )?([a-z ]{3,20}?)|is coming|is visiting|arrives|is travelling|is traveling) (on |this |next |tomorrow|today|in )?([^.,!?]{0,25})', 'i')))) {
      const what = /married/i.test(m[2]) ? 'wedding' : /engaged/i.test(m[2]) ? 'engagement' : /graduat/i.test(m[2]) ? 'graduation' : /coming|visiting|arrives/i.test(m[2]) ? 'visit' : /travel/i.test(m[2]) ? 'trip' : (m[3] || 'event').trim();
      const when = clean(((m[4] || '').trim() === 'tomorrow' || (m[4] || '').trim() === 'today' ? m[4] : '') + ' ' + (m[5] || '')).replace(/^(on|in)\s+/i, '') || 'soon';
      const rel = m[1].toLowerCase(); return { key: 'event:' + rel + ':' + what, val: when, label: `your ${rel}'s ${what}`, rel, what, event: true };
    }
    if ((m = t.match(new RegExp('\\bmy (' + REL + ')(?:\'s| s) (wedding|graduation|birthday|party|naming ceremony|naming|send-?off|burial|introduction|engagement|convocation|housewarming) (?:is|will be|na) (?:on |this |next )?([^.,!?]{2,25})', 'i')))) {
      const rel = m[1].toLowerCase(); const what = m[2].toLowerCase(); return { key: 'event:' + rel + ':' + what, val: clean(m[3]), label: `your ${rel}'s ${what}`, rel, what, event: true };
    }
    if ((m = t.match(/\bi (?:have|got) (?:a|an|my) ([a-z ]{3,25}?) (?:on|this|next|tomorrow|today|in) ?([^.,!?]{0,25})/i)) && /exam|interview|appointment|test|presentation|wedding|party|trip|flight|match|date|meeting with my|class|lecture|surgery|check-?up/i.test(m[1]) && !/client|team|hr|admin|boss/i.test(m[1])) {
      const what = clean(m[1]).toLowerCase(); const when = clean((/(tomorrow|today)/i.exec(t0) || [''])[0] + ' ' + m[2]).replace(/^(on|in)\s+/i, '') || 'soon'; return { key: 'event:me:' + what, val: when, label: `your ${what}`, rel: 'me', what, event: true };
    }
    if ((m = t.match(/\bi (?:drive|have|own|bought|got|use) (?:a |an |my )?(?:new |old |small |black |white |red |silver |blue )?([A-Za-z0-9][\w-]+(?: [A-Za-z0-9][\w-]+){0,2})(?: car)?[\s.!]*$/i)) && CARS.test(m[1]) || (m = t.match(/\bmy car is (?:a |an )?([^.,!?]{2,30})/i))) { const v = clean(m[1]); if (v) return { key: 'car', val: cap1(v), label: 'your car' }; }
    if ((m = t.match(/\bi(?:'m| am| just turned| turned) (\d{2})(?: years old| years| yrs)?[\s.!]*$/i))) { const n = Number(m[1]); if (n >= 15 && n <= 80) return { key: 'age', val: String(n), label: 'your age' }; }
  }
  return null;
}

// ---------- questions about what they told ----------
function askFact(q) {
  const t = ' ' + String(q || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim() + ' '; let m;
  if (/\b(what|wetin) do you (know|remember) about me\b|\bwhat have i told you( about me(self)?)?\b|\btell me what you (know|remember) about me\b|\bdo you (know|remember) (anything|things|stuff) about me\b|\bwhat things do you remember\b/.test(t)) return { all: true };
  if (/\b(what('?s| is) my name|do you (know|remember) my name|who am i(?! (designing|making|working|editing|writing|shooting|doing|creating|building|talking|chatting|speaking|meant|supposed|to|for|on|with|reporting))\b)/.test(t) && !/\bwho am i\b.*\b(for|on)\b/.test(t)) return { key: 'myname' };
  if (/\b(which|what) (football )?(team|club)\b.*\b(i|me)\b|\bwho do i support\b|\bteam am i a fan of\b|\bremember my (football )?(team|club)\b|\bmy (football )?(team|club)\b.*\?|\bwhat (team|club) (do|am) i\b/.test(t)) return { key: 'team' };
  if ((m = t.match(/\b(?:what|which|wetin)(?:'s| is)? my (?:favou?rite|fav|best) ([a-z]+(?: [a-z]+)?)\b/)) || (m = t.match(/\bremember my (?:favou?rite|fav|best) ([a-z]+)\b/)) || (m = t.match(/\b(?:what|which) ([a-z]+) do i (?:love|like|enjoy|prefer)\b/)) || (m = t.match(/\bremember (?:the|my|which|what) ([a-z]+) i (?:love|like|enjoy)\b/))) {
    const w = m[1].trim(); const k = FAV[w] || FAV[w.split(' ').pop()] || w; return { key: k === 'team' ? 'team' : 'fav:' + k, alt: k === 'food' ? ['fav:food', 'fav:soup', 'fav:snack'] : null };
  }
  if (/\bwhat do i (love|like) (eating|to eat)\b/.test(t)) return { key: 'fav:food' };
  if (/\bwhen('?s| is| did i say| was)? my (birthday|bday|b-day)\b|\bremember (when )?my (birthday|bday)\b|\bmy birthday\b.*\?|\bwhen (am i|i) (celebrating|celebrate)\b/.test(t)) return { key: 'birthday' };
  if (/\bwhere do i (live|stay)\b|\b(which|what) (area|place|city|part of (town|lagos)|estate|street) do i (live|stay)\b|\bremember where i (live|stay)\b|\bwhere (did i say i|i) (live|stay)\b|\bwhere i dey stay\b/.test(t)) return { key: 'live' };
  if (/\bwhere am i from\b|\bwhere (did i say i'?m|do i come) from\b/.test(t)) return { key: 'from' };
  if ((m = t.match(new RegExp("\\bwhat(?:'s| is)? my (" + REL + ")(?:'s| s)? name\\b|\\bwhat is my (" + REL + ") called\\b|\\bwhat(?:'s| is) the name of my (" + REL + ")\\b|\\bremember my (" + REL + ")(?:'s name)?\\b|\\bwho is my (" + REL + ")\\b|\\bmy (" + REL + ")(?:'s)? name\\b.*\\?")))) {
    const rel = (m[1] || m[2] || m[3] || m[4] || m[5] || m[6]).replace(/^(mom|mummy|mother)$/, 'mum').replace(/^(daddy|father)$/, 'dad').replace(/^bestie$/, 'best friend').replace(/^(aunty|auntie)$/, 'aunt'); return { key: 'name:' + rel, rel };
  }
  if (/\bwhat (am i|i'?m|was i) (learning|studying)\b|\bremember what i('?m| am) (learning|studying)\b|\bwhat course am i (taking|doing)\b/.test(t)) return { key: 'learning' };
  if ((m = t.match(new RegExp("\\bwhen(?: is|'s| does| will| did)? my (" + REL + ")(?:'s)? (wedding|graduation|graduate|get married|getting married|birthday|party|naming|send-?off|engagement|visit|come|arrive|trip|travel)")))) { const what = m[2].replace(/^graduate$/, 'graduation').replace(/^(get married|getting married)$/, 'wedding').replace(/^(come|arrive)$/, 'visit').replace(/^travel$/, 'trip'); return { key: 'event:' + m[1] + ':' + what, rel: m[1], what, event: true }; }
  // Task 49: "do you remember when the wedding is?" / "when is the wedding again?" (no "my": whoever's it was)
  if ((m = t.match(/\b(?:remember when|when(?: is|'s| will)?) the (wedding|graduation|birthday|party|naming|send-?off|engagement|visit|trip|burial|exam|interview)\b/))) { const what = m[1].replace(/-/g, ''); return { key: 'event:any:' + what, event: true, anyRel: true, rel: '', what }; }
  if ((m = t.match(/\bwhen(?: is|'s)? my ([a-z ]{3,20}?)\b(?:\?|$| again| exactly)/)) && /exam|interview|appointment|test|presentation|trip|flight|class|lecture|check-?up/.test(m[1])) return { key: 'event:me:' + m[1].trim(), event: true, what: m[1].trim(), rel: 'me' };
  if ((m = t.match(/\bwhat(?:'s| is)? (?:happening|going on|on) (?:on |this |next )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|weekend|this weekend)\b/))) return { when: m[1] };
  if (/\bwhat (car|vehicle|motor|ride) do i (drive|have|own|use)\b|\bremember my (car|ride|motor)\b/.test(t)) return { key: 'car' };
  if (/\bhow old am i\b|\bremember my age\b/.test(t)) return { key: 'age' };
  return null;
}
function forgetWhat(q) {
  const t = String(q || '').toLowerCase().trim(); let m;
  if (/\bforget (everything|all)( (you know|i told you|i said))?( about me)?\b|\b(clear|delete|wipe|erase) (your|my|the) memory\b|\bforget (all )?(about )?me\b/.test(t)) return { all: true };
  if (/\bforget (what i (just )?(told you|said)|that|it|what i just said)\b/.test(t)) return { last: true };
  if ((m = t.match(/\bforget (?:about )?my ([a-z' ]{3,30}?)[\s.!]*$/))) return { word: m[1].trim() };
  return null;
}
// ---------- what was said in a reply (saved after each answer) ----------
function learn(mem, q, a, now) {
  const m = norm(mem); now = now || Date.now(); const text = String((a && a.text) || '');
  if (a && a.remember) { const f = a.remember; if (f.nick) m.nick = f.val; else m.facts[f.key] = { v: String(f.val).slice(0, 60), l: String(f.label || '').slice(0, 60), at: now }; const ks = Object.keys(m.facts); if (ks.length > CAP.facts) { ks.sort((x, y) => m.facts[x].at - m.facts[y].at).slice(0, ks.length - CAP.facts).forEach((k) => delete m.facts[k]); } }
  if (a && a.forget) { const f = a.forget; if (f.all) { m.facts = {}; m.nick = ''; } else (f.keys || []).forEach((k) => { if (k === 'nick') m.nick = ''; else delete m.facts[k]; }); }
  if (a && a.talk && text) { m.said.push(hash(text)); if (m.said.length > CAP.said) m.said.splice(0, m.said.length - CAP.said); }
  if (a && a.jokeId != null) { m.jokes.push(a.jokeId); if (m.jokes.length > CAP.jokes) m.jokes.splice(0, m.jokes.length - CAP.jokes); }
  if (a && a.topic) { m.topics.push({ k: a.topic, at: now }); if (m.topics.length > CAP.topics) m.topics.splice(0, m.topics.length - CAP.topics); }
  if (a && !a.talk && !a.unsure && (a.asked || q)) { m.asked.push({ q: String(a.asked || q).slice(0, 120), at: now }); if (m.asked.length > CAP.asked) m.asked.splice(0, m.asked.length - CAP.asked); }
  if (/next up is|waiting for you/.test(text)) m.workAt = now;
  m.lastTopic = a && a.topic ? { k: a.topic, at: now } : (a && a.talk === 'topic-follow' ? m.lastTopic : (m.lastTopic && now - m.lastTopic.at < 10 * 60000 && !(a && !a.talk) ? m.lastTopic : null));
  m.at = now; return m;
}
const recentSaid = (mem, n) => new Set(norm(mem).said.slice(-(n || 10)));
module.exports = { empty, norm, learn, readFact, askFact, forgetWhat, hash, recentSaid, REL };
