'use strict';
// ============================================================
// Workers' AI, Task 46: OBSERVE first, then COMMUNICATE.
// Before answering, the AI looks at what is really going on in the message and the last turns:
//   a death or a family emergency, being sick, a hold-up said loosely or in pidgin, sarcasm, frustration in front of a
//   question, worry about a deadline, "I've asked you three times", the same question again, two questions at once,
//   nobody replying, being stuck because the client has not sent files, a vague "hmm", and "how do I tell the client...".
// Then it answers like a good teammate: the human part first (one short line), every question answered, the next step.
// Free and built in: plain rules over the same context the chat already has. It never sends, approves or punishes
// anything: hold-ups and emergencies are only NOTED for HR (the same 'blocker' note the chat already makes).
// before(): a full reply when the message needs one; after(): small fixes to the normal answer.
// ============================================================
const H = 3600000;
const first = (ctx) => String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there';
const low = (s) => ' ' + String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim() + ' ';
function pick(list, seed) { let h = 0; const s = String(seed || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return list[h % list.length]; }
function A_() { return require('./team-ai.js'); }

// ---------- what to look for ----------
const REL = "mum|mom|mummy|mommy|mother|mama|mumsy|dad|daddy|father|papa|baba|parents?|grand(?:ma|pa|mother|father|mum|dad)|granny|brother|bro|sister|sis|siblings?|son|daughter|child|children|kids?|baby|babies|wife|husband|hubby|spouse|fianc[ée]e?|uncle|aunt|aunty|auntie|cousin|nephew|niece|in-law|mother-in-law|father-in-law|family|friend|best friend|boyfriend|girlfriend|partner";
const RX = {
  grief: new RegExp(`\\b(?:(?:my|our)\\s+(?:\\w+\\s+)?(?:${REL})\\b[^.?!]{0,40}\\b(?:passed away|passed on|passed|died|is dead|don die|has died|is no more|didn'?t make it|did not make it)|(?:lost|losing|buried|burying)\\s+(?:my|our)\\s+(?:\\w+\\s+)?(?:${REL})\\b|bereave\\w*|funeral|burial|wake keeping|condolence\\w*|rest in peace|death in (?:my|the) family|someone (?:in my family )?died)\\b`, 'i'),
  family: new RegExp(`\\b(?:(?:my|our)\\s+(?:\\w+\\s+)?(?:${REL})\\b[^.?!]{0,50}\\b(?:hospital|hospitali[sz]ed|admitted|sick|ill|unwell|not (?:feeling )?well|accident|emergency|clinic|surgery|operation|theatre|labou?r|in pain|rushed|collapsed|fainted|fever|malaria|crisis|icu|seriously)|(?:hospital|clinic)[^.?!]{0,30}\\b(?:with|for) (?:my|our) (?:\\w+\\s+)?(?:${REL})|family emergency|emergency at home|home emergency|something happened at home)\\b`, 'i'),
  sick: /\b(?:i(?:'m| am)? (?:so |very |really |feeling )*(?:sick|ill|unwell|down with|not (?:feeling |too )?(?:well|fine|good|okay|ok)|feverish)\b(?! (?:of|and tired))|(?:feeling|feel) (?:really |very |so |a bit |quite )?(?:sick|ill|unwell|feverish|terrible|awful)\b|i (?:have|got|caught|dey get|get) (?:a |the )?(?:malaria|typhoid|fever|flu|cold|headache|migraine|stomach ?ache|covid|infection|food poisoning|toothache)|(?:malaria|typhoid|fever) (?:dey|is) (?:worry|disturb|catch)\w* me|my body no (?:fine|good|strong)|i dey sick|i no well|i don sick|sick leave)\b/i,
  sarcPos: /\b(?:great|wonderful|perfect|fantastic|brilliant|awesome|lovely|amazing|nice|superb|excellent|yay|yippee|just what i needed|exactly what i needed|love that for me|love how|lucky me|how fun|so fun|what a (?:joy|treat|day)|thanks a lot|thanks for nothing|oh joy)\b/i,
  sarcNeg: /\b(?:another (?:revision|round|change|version|correction|meeting|edit)|again|more (?:work|changes|revisions|notes)|at (?:\d{1,2}(?::\d\d)? ?(?:pm|am)|night|midnight)|weekend|sunday|saturday|late night|overtime|corrupt\w*|crash\w*|deleted|lost (?:it|the|my)|flagged|copyright\w*|ghost\w*|nobody|no one|changed (?:the |their )?(?:brief|mind)|moved (?:forward|up)|(?:third|fourth|fifth|tenth|\d+(?:th|rd)) (?:version|revision|time|round)|extra|unpaid|for free|rejected|no light|no power|power cut|traffic|deadline)\b|🙄|🙃|😒|😑|🫠|😤/i,
  sarcSoft: /\b(?:love that for me|lucky me|just what i needed|exactly what i needed|thanks for nothing|oh joy|how fun|so fun|love how)\b|🙄|🙃|😒|🫠/i,
  frust: /(?:^|\s)(?:ugh+|argh+|smh|kai+|chai+|haba|mtchew+|aswear|wahala|fed up|sick of|tired of|sick and tired|not again|so annoying|annoying|frustrat\w*|rough|draining|exhausting|testing my patience|hates? me|no easy|endless|nonsense|stress(?:ed|ing|ful)?|overwhelmed|burn(?:t|ed) out|under (?:so much )?pressure|so tired|exhausted|too much|i can'?t (?:even|deal|take)|this (?:client|job|project|edit|week|day) (?:again|is killing|na wa|wahala)|na wa|omo|ah ah|ahn ahn|why me|😩|😤|😫|😒|😮‍💨|🤦|😡|😠)(?=[\s,.!?:;]|$)/i,
  worry: /\b(?:worried|worry|scared|afraid|nervous|anxious|panick\w*|i fear|fear say|i don'?t think i (?:can|will|would) (?:make|finish|meet|beat|deliver)|i do not think i (?:can|will) (?:make|finish|meet)|won'?t (?:finish|make it|make the|be ready)|will not (?:finish|make it)|(?:will|might|may|going to|gonna) (?:be late|miss)|miss(?:ing)? the deadline|no go finish|can'?t finish (?:it )?on time|not going to make it|running out of time)\b/i,
  askedBefore: /\b(?:i(?:'ve| have)? (?:already |just )?asked (?:you )?(?:this|that|it|before|earlier|already|again|(?:two|three|four|five|many|several|\d+) times)|asked (?:you )?(?:this|that) (?:before|earlier|already)|for the (?:second|third|fourth|fifth|last|\d+(?:nd|rd|th)) time|i keep asking|i am asking (?:you )?again|asking (?:you )?again|you (?:didn'?t|did not|haven'?t|have not|never|still haven'?t) (?:answer\w*|reply\w*|respond\w*)(?: me| my question| that)?|answer (?:my|the) question|still waiting for (?:an|your) answer|i said|like i said|as i said|i repeat)\b|^\s*again[\s,:!.-]/i,
  vague: /^\s*(?:h+m+|hm+|erm+|um+|uh+m*|eh+|mm+|hmm+\.*|\.{2,}|\?+|…+|o+k*a*y*\?|wait)\s*[.!?…]*\s*$/i,
  aiWrong: /\b(?:that'?s not what i (?:asked|meant|said)|not what i (?:asked|meant)|you(?:'re| are) (?:useless|not (?:listening|helping|helpful)|wrong|confusing me|not making sense)|(?:wrong|bad|useless) answer|that (?:makes no sense|doesn'?t make sense|is wrong|is not right)|this is (?:not helpful|useless)|not helpful|are you (?:even )?(?:reading|listening)|no,? (?:that is|that'?s) not (?:my question|it|what i)|you no dey hear|you (?:no|don'?t) understand)\b/i,
  noReply: /\b(?:(?:nobody|no one|no-one|noone|everyone|everybody|they|people)\b[^.?!]{0,30}\b(?:repl\w*|answer\w*|respond\w*|ignor\w*|getting back|picking|seeing my)|(?:hasn'?t|has not|haven'?t|have not|never|didn'?t|did not|still not|no) (?:replied|reply|answered|responded|gotten back|got back|answer|response)|waiting (?:for|on) (?!(?:the )?(?:client|customer|footage|files?|brief|logo|approval|payment|light|power|data))\w+ (?:for|since) (?:hours|days|morning|long|ages|yesterday)|still nothing|no response|left me on (?:read|seen|blue ticks?)|ghost(?:ed|ing) me|not replying|no dey reply|no gree reply|\w+ (?:has been|have been|is|keeps?|kept) (?:ignoring|avoiding|dodging) (?:me|my)|(?:ignoring|ignored) my (?:messages?|chats?|calls?|texts?))\b/i,
  clientStuck: /\b(?:(?:client|customer)\w*\b[^.?!]{0,30}\b(?:hasn'?t|has not|haven'?t|have not|never|didn'?t|did not|not yet|still not|yet to)\b[^.?!]{0,12}\b(?:sen[dt]|share|given|upload|provided|deliver)\w*|nothing from (?:the )?(?:client|customer)|no (?:footage|files?|brief|assets|logo|raw files?) (?:from|yet)|still no (?:footage|files?|brief|assets|raw)|(?:never|hasn'?t|has not|didn'?t|did not) sen[dt] (?:the |any |anything|me )?(?:raw |)(?:footage|files?|brief|assets|logo|anything)|(?:can(?:'?t|not)|unable to) start\b[^.?!]{0,40}\b(?:client|footage|files?|brief)|on hold because (?:the )?(?:client|customer))/i,
  coachHow: /\b(?:how (?:do|can|should|would|will) i|how to|what (?:do|should|can) i (?:say|tell|write)|what to (?:say|tell)|help me|how best (?:do|can|should) i|best way to|is there a nice way to|word(?:ing)? (?:it|this)|please help)\b/i,
  coachVerb: /\b(?:tell|explain|say|inform|let\b[^.?!]{0,20}\bknow|break (?:it|the news)|say no|refuse|decline|push back|reject|ask(?: for)?|remind|apologi[sz]e|word|write|reply)\b/i,
  coachWho: /\b(?:client|customer|them|they|their)\b/i,
  hypo: /\b(?:what if|what happens if|in case|suppose|supposing|if (?:my|the|i|there)\b|should i do (?:if|when)|how do i (?:report|claim))/i,
  resolved: /\b(?:bought|fixed|restored|sorted|resolved|is back|are back|came back|back now|working now|repaired|charged|has returned|don come back|don return|light don come|is better now|i(?:'m| am) (?:better|fine) now)\b/i
};
// hold-ups said loosely or in pidgin (the strict list in team-hr-ai.js keeps working as before)
const HOLD = [
  { kind: 'power', re: /\b(?:light|power|electricity|nepa|phcn)\b[^.?!]{0,25}\b(?:no dey|no come|never come|don go|has gone|went off|go off|is off|gone|off|out|not (?:on|back|come|there|available|stable)|seize\w*|cut|epileptic|never return|no stable)\b|\b(?:no|without|zero) (?:light|power|electricity)\b|\b(?:took|take|carry|carried) (?:the )?light\b|\bgen(?:erator)? (?:no|don|is|has)\b[^.?!]{0,12}\b(?:fuel|spoil\w*|start|work|bad)/i },
  { kind: 'data', re: /\b(?:data|internet|network|wi-?fi|mb|bundle|subscription|connection)\b[^.?!]{0,25}\b(?:no dey|finish\w*|exhausted|gone|off|down|bad|poor|not working|no work|is out|expired|slow|terrible|no gree)\b|\b(?:no|without|zero) (?:data|internet|network|wi-?fi|connection)\b/i },
  { kind: 'device', re: /\b(?:laptop|computer|pc|system|phone|charger|hard ?drive|ssd|screen|mouse|keyboard|monitor|macbook)\b[^.?!]{0,30}\b(?:don spoil|spoil\w*|is ruined|crash\w*|dead|died|broke\w*|bad|not (?:coming|turning|working|starting|booting|charging)|won'?t (?:come|turn|start|boot|work|charge)|no gree|went off|go off|hang\w*|freez\w*|not on|off and|shut ?down|overheat\w*|stolen|fell)\b/i },
  { kind: 'software', re: /\b(?:premiere(?: pro)?|capcut|after effects|davinci|resolve|photoshop|illustrator|figma|canva|lightroom|software|app|adobe)\b[^.?!]{0,25}\b(?:crash\w*|not (?:opening|working|loading|responding)|won'?t (?:open|load|work|export)|keeps? (?:crashing|closing|freezing)|expired|freez\w*|hang\w*|no gree open|no dey open|is not opening)\b|\b(?:file|project|edit|timeline)s?\b[^.?!]{0,20}\b(?:got |is |was |has been )?(?:corrupt\w*)\b|\blost (?:the|my) (?:edit|project|file|work|timeline)\b/i }
];
function holdups(texts) {
  const out = []; const all = texts.map((t) => String(t || '').toLowerCase().replace(/[’‘`]/g, "'"));
  let strict = []; try { strict = require('./team-hr-ai.js').BLOCKERS; } catch (_) {}
  const label = (k) => { const b = strict.find((x) => x.kind === k); return b ? { kind: k, owner: b.owner, label: b.label } : { kind: k, owner: 'hr', label: 'Something is holding up the work' }; };
  for (const t of all) {
    strict.forEach((b) => { if (b.re.test(t) && !out.some((o) => o.kind === b.kind)) out.push({ kind: b.kind, owner: b.owner, label: b.label }); });
    HOLD.forEach((h) => { if (h.re.test(t) && !out.some((o) => o.kind === h.kind)) out.push(label(h.kind)); });
  }
  return out;
}

// ---------- small helpers ----------
function openTasks(ctx) { return ((ctx && ctx.tasks) || []).filter((x) => !x.submitted); }
function ready(ctx) { return openTasks(ctx).filter((x) => x.briefReady).sort((a, b) => (a.dueAt || 9e15) - (b.dueAt || 9e15)); }
function waiting(ctx) { return openTasks(ctx).filter((x) => !x.briefReady); }
function workLines(ctx, now, max) {
  const A = A_(); const L = [];
  ready(ctx).slice(0, max || 3).forEach((x) => L.push(`• ${x.title}${x.client ? ' for ' + x.client : ''}: ${x.dueAt ? A.dueWords(x.dueAt, now) : 'no due time yet'}${x.stdH ? `, about ${A.fmtH(x.stdH)} of work` : ''}`));
  const inbox = (ctx && ctx.inbox) || []; if (inbox[0]) L.push(`• ${inbox[0].client} is waiting for a reply${inbox[0].need ? ` (${needOf(inbox[0])})` : ''}`);
  waiting(ctx).slice(0, 2).forEach((x) => L.push(`• ${x.title} is waiting for the client to send ${x.missing && x.missing.length ? x.missing.join(', ') : 'the brief'} (no clock yet)`));
  return L;
}
function needOf(r) { const n = String((r && r.need) || ''); const says = n.match(/Says: (.+?)\.?$/); return (says ? says[1] : n.replace(/^To do: /, '')).replace(/\.$/, ''); }
function relWord(q) { const m = String(q).toLowerCase().match(new RegExp(`\\b(?:my|our)\\s+((?:\\w+\\s+)?(?:${REL}))\\b`)); if (!m) return ''; const w = m[1].trim().split(/\s+/); const rel = w[w.length - 1]; return /^(?:in-law|family)$/.test(rel) ? '' : (w.length > 1 && /^(?:little|baby|younger|older|elder|big|small|step|late)$/.test(w[0]) ? w.join(' ') : rel); }
const pron = (rel) => (/^(?:mum|mom|mummy|mommy|mother|mama|sister|sis|daughter|wife|aunt|aunty|auntie|grandma|grandmother|granny|grandmum|niece|girlfriend|fianc[ée]e)$/.test(rel) ? 'her' : /^(?:dad|daddy|father|papa|baba|brother|bro|son|husband|hubby|uncle|grandpa|grandfather|granddad|nephew|boyfriend)$/.test(rel) ? 'him' : 'them');
const blocker = (q, b) => ({ type: 'blocker', kind: b.kind, owner: b.owner, label: b.label, text: String(q || '').slice(0, 600) });
const HEALTH = { kind: 'health', owner: 'self', label: 'Sick or emergency' };
// a question inside the message ("..., when is it due?"): the part to answer as work
function questionPart(q) {
  const parts = String(q).split(/(?<=[,.;:!?—–-])\s+|\s+(?:but|so|and)\s+(?=(?:what|when|how|which|who|where|is|are|do|does|can|could|should|will|by when)\b)/i).map((s) => s.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) if (/^(?:so |but |and |pls |please |abeg )?(?:what|wat|wht|when|wen|how|which|who|where|is|are|do|does|did|can|could|should|will|by when|any)\b/i.test(parts[i]) || /\?\s*$/.test(parts[i])) return parts[i].replace(/^(?:so|but|and|pls|please|abeg)\s+/i, '');
  return '';
}
function isWorkQ(x) { return /\b(?:due|deadline|time|left|submit|deliver|when|what(?:'s| is)? (?:next|left|pending|on my|due)|to do|do now|should i do|my plate|still have|must i|finish|plan|tasks?|work|pending|remaining)\b/i.test(x); }

// ---------- client words: what to send when something is hard to say ----------
function clientOf(q, ctx) {
  const t = low(q); const tasks = openTasks(ctx); const inbox = (ctx && ctx.inbox) || []; const cls = (ctx && ctx.clients) || [];
  const named = [...inbox.map((r) => ({ name: r.client, first: r.clientFirst, id: r.clientId })), ...tasks.map((x) => ({ name: x.client, id: x.clientId })), ...cls.map((c) => ({ name: c.name, id: c.id }))].filter((c) => c.name);
  const hit = named.find((c) => t.includes(' ' + String(c.first || c.name.split(/\s+/)[0]).toLowerCase() + ' ')) || named[0];
  return hit ? { name: hit.name, first: hit.first || hit.name.split(/\s+/)[0], id: hit.id } : { name: 'the client', first: 'there', id: null };
}
function pieceOf(q, ctx) { const t = low(q); const tasks = openTasks(ctx); return tasks.find((x) => x.title && t.includes(' ' + String(x.title).toLowerCase() + ' ')) || ready(ctx)[0] || tasks[0] || null; }
const COACH = [
  // Task 48: telling the client a change is done ("how do I tell Tola the music is now lower?")
  { id: 'done', re: /\b(?:i'?ve|i have|we'?ve|we have) (?:now |already |just )?(?:lowered|fixed|changed|updated|reduced|increased|swapped|replaced|corrected|removed|added|made the changes?|done (?:the|all|her|his|their) (?:changes?|edits?|corrections?))\b|\b(?:is|are) now (?:lower|louder|quieter|fixed|bigger|smaller|shorter|longer|brighter|darker|changed|updated|sorted|corrected|removed|added|in)\b/i,
    draft: (c, p, due, miss, q) => { const m = String(q || '').match(/\b((?:the|her|his|their) [a-z0-9 ]{2,30}? (?:is|are) now [a-z]{2,15}(?: [a-z]{2,10})?|(?:i'?ve|i have|we'?ve|we have) (?:now |already |just )?[a-z]{3,12} [a-z0-9 ]{2,30}?)(?=[?.!,]|$| and | as | for )/i); const ch = m ? m[1].replace(/^i'?ve\b|^i have\b/i, "I've").replace(/^we'?ve\b|^we have\b/i, "we've").replace(/\b(?:her|his|their) /i, 'the ') : 'the changes are done'; return `Hi ${c.first}, quick update on ${p}: ${ch}, as you asked. You can see the new version here: [link]. Let me know if you'd like anything else adjusted!`; },
    tip: 'Say exactly what changed, give the link, and invite any last tweaks in one message.' },
  { id: 'copyright', re: /\b(copyright\w*|licen[cs]\w*|royalt\w*|flagged|muted|taken down|song|music|track|soundtrack|audio)\b/i,
    draft: (c, p) => `Hi ${c.first}, quick note on the music for ${p}: the song you picked is copyrighted, so Instagram, TikTok or YouTube may mute the sound or take the video down. I can swap in a similar royalty-free track that keeps the same feel, or we can license the original song. Which would you prefer?`,
    tip: 'Say why it matters to them (the video could be muted), then give two clear choices.' },
  { id: 'late', re: /\b(more time|extra time|another day|one more day|extension|extend|late|delay\w*|won'?t (?:make|be ready)|push (?:it )?back|need (?:till|until)|reschedul\w*)\b/i,
    draft: (c, p, due) => `Hi ${c.first}, I want ${p} to be right, so I need a little more time on it. I can have it with you by ${due}. Sorry for the change, and thank you for your patience. I'll send it the moment it's ready.`,
    tip: 'Tell them early, give a new time you are sure of, and keep it short. Tell HR as well, so the due time can be looked at.' },
  { id: 'cost', re: /\b(cost|charge\w*|pay (?:more|extra)|extra (?:fee|money|work|changes)|billed?|invoice|price|free revision|another revision|more revisions?|out of scope|scope|beyond the brief|say no to (?:another|more|extra))\b/i,
    draft: (c, p) => `Hi ${c.first}, happy to help with these changes. They go beyond the revisions included for ${p}, so they would be extra work. I'll confirm the cost with the team and share it with you before I start. Shall I go ahead with that?`,
    tip: 'Be warm, say it once and clearly, and let the admin confirm any price before you name a number.' },
  { id: 'quality', re: /\b(blurr\w*|low (?:quality|resolution|res)|pixel\w*|too small|unclear|bad quality|not clear|dark photos?|grainy|compressed|whatsapp)\b/i,
    draft: (c, p) => `Hi ${c.first}, thank you for the photos. A few of them are too blurry to use at full size, so they would look soft in ${p}. Could you send the original files, or clearer ones? Photos sent on WhatsApp get shrunk, so email or a Google Drive link works best.`,
    tip: 'Thank them first, explain what will happen to their work, and tell them exactly how to send better files.' },
  { id: 'idea', re: /\b(idea|won'?t work|will not work|doesn'?t work|not (?:a good|going to work)|bad idea|disagree|not possible|can'?t be done|impossible|suggestion|their (?:request|choice))\b/i,
    draft: (c, p) => `Hi ${c.first}, thank you for the idea. I tried it out for ${p}, and I'm worried it will make the message harder to follow. Here's what I suggest instead: [your idea in one line]. I'm happy to show you both versions so you can compare. What do you think?`,
    tip: 'Thank them, give the reason in terms of their goal, offer an alternative and let them choose.' },
  { id: 'payment', re: /\b(pay(?:ment)?|balance|invoice|outstanding|owe[sd]?|money|deposit|fee)\b/i,
    draft: (c, p) => `Hi ${c.first}, hope you're well! A quick, friendly reminder that the balance for ${p} is still outstanding. Once it's in, we'll ${/\bvideo|reel\b/i.test(p) ? 'send the final files' : 'hand over the final files'} straight away. Please let me know if you need the invoice again. Thank you!`,
    tip: 'Keep it short and friendly, and check the amount with the admin first: payments are usually handled by the admin.' },
  { id: 'mistake', re: /\b(mistake|error|wrong (?:file|version|name|date|price)|messed up|typo|sorry for|apologi[sz]e)\b/i,
    draft: (c, p) => `Hi ${c.first}, I'm sorry: I made a mistake on ${p} (it had [the mistake]). I've fixed it and the corrected version is ready for you. Thank you for your patience, and please tell me if anything else needs a change.`,
    tip: 'Own it in one line, say it is fixed, and do not over-explain.' },
  { id: 'feedback', re: /\b(feedback|approve|approval|sign ?off|thoughts|opinion|review (?:it|the)|what (?:they|she|he) think|happy with)\b/i,
    draft: (c, p) => `Hi ${c.first}, ${p} is ready for you to look at: [link]. Could you share your thoughts by [day/time]? If you're happy with it, just reply "approved" and I'll finalise it. If you'd like changes, list them in one message and I'll do them together.`,
    tip: 'Make it easy: one link, a time to reply by, and tell them exactly how to approve or ask for changes.' },
  { id: 'chase', re: /\b(footage|files?|brief|assets|logo|photos?|send (?:me|us)|haven'?t sent|not sent|remind|follow up|respond|reply)\b/i,
    draft: (c, p, due, miss) => `Hi ${c.first}, hope you're well! To get started on ${p}, I just need ${miss || 'the files and details for it'}. Once they're in, I'll begin straight away and keep you posted. Thank you!`,
    tip: 'Friendly, one clear ask, and say what happens as soon as they send it.' }
];
function coach(q, ctx, now) {
  const t = low(q);
  const mates = ((ctx && ctx.team) || []).map((p) => String(p.name || '').split(/\s+/)[0].toLowerCase()).filter((n) => n.length > 1);
  const topical = COACH.slice(0, 6).some((x) => x.re.test(t)) && /\b(?:revision|changes?|price|cost|copyright\w*|song|music|deadline|late|more time|photos?|files?|blurr\w*|idea|balance|invoice|payment)\b/i.test(t);
  if (!(RX.coachHow.test(t) && RX.coachVerb.test(t) && (RX.coachWho.test(t) || topical || clientOf(q, ctx).name !== 'the client' && t.includes(' ' + clientOf(q, ctx).first.toLowerCase() + ' ')))) return null;
  if ((/\b(?:hr|admin|boss|teammates?|colleagues?|manager)\b/i.test(t) || mates.some((n) => t.includes(' ' + n + ' '))) && !/\bclient|customer\b/i.test(t)) return null;
  if (/\b(?:remind|tell|show|give|let|help) me (?:of|about|the|what|who|when|how much|know)\b/i.test(t) && !/\bhow (?:do|can|should|would) i\b/i.test(t)) return null;
  const c = clientOf(q, ctx); const pc = pieceOf(q, ctx); const p = pc ? pc.title : 'the work';
  const A = A_(); const due = pc && pc.dueAt ? new Date(pc.dueAt + 24 * H).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true }) : 'tomorrow';
  const miss = pc && pc.missing && pc.missing.length ? pc.missing.join(', ') : (waiting(ctx)[0] && waiting(ctx)[0].missing ? waiting(ctx)[0].missing.join(', ') : '');
  const k = COACH.find((x) => x.re.test(t)) || { draft: (cl, pp) => `Hi ${cl.first}, thank you for your patience on ${pp}. I want to be open with you about [the issue in one line]. Here's what I suggest: [your suggestion]. Does that work for you?`, tip: 'Start with thanks, say the problem in one line, offer a way forward and end with a question.' };
  const draft = k.draft(c, p, due, miss, q); void A;
  return { text: `Here's a message you can send ${c.name === 'the client' ? 'the client' : c.first} (change anything you like):\n\n"${draft}"\n\nWhy it works: ${k.tip} It goes out as First Digitals, so send it in their chat (Chats, then ${c.name === 'the client' ? 'the client' : c.name}).`, draft, clientId: c.id, observed: 'client-words', asked: q };
}

// ---------- Task 47: situations ----------
const TOOLS = { 'after effects': 'motion', premiere: 'video', 'premiere pro': 'video', capcut: 'video', davinci: 'video', resolve: 'video', 'final cut': 'video', photoshop: 'design', illustrator: 'design', figma: 'design', canva: 'design', indesign: 'design', lightroom: 'design', blender: 'motion', cinema: 'motion', wordpress: 'web', webflow: 'web', 'meta ads': 'ads', 'ads manager': 'ads' };
const ROLE = { video: /video|editor/i, design: /design|graphic/i, motion: /motion|animat/i, web: /web|developer/i, ads: /ads|media buy|marketing/i };
function mates(ctx) { return ((ctx && ctx.team) || []).map((p) => ({ ...p, first: p.first || String(p.name || '').split(/\s+/)[0] })); }
function mateIn(q, ctx) { const t = ' ' + low(q).replace(/[^a-z0-9' ]/g, ' ') + ' '; return mates(ctx).find((p) => p.first && t.includes(' ' + p.first.toLowerCase() + ' ')) || null; }
function situation(q, qq, ctx, now, nm) {
  const t = low(qq); const A = A_(); const c = clientOf(qq, ctx); const pc = pieceOf(qq, ctx); const p = pc ? pc.title : 'the work';
  const cname = c.name === 'the client' ? 'the client' : c.first;
  const clientWord = new RegExp('\\b(client|customer|' + (c.first && c.first !== 'there' ? c.first.toLowerCase() : 'zzzz') + ')\\b').test(t);
  if (RX.hypo.test(qq)) return null;
  // missed the deadline
  if (/\bdid(?:n'?t|nt| not) (?:finish|complete|submit|deliver|send)\b[^.?!]{0,30}\b(?:yesterday|last night|on time|in time|today|this morning)\b/i.test(qq) || /\b(?:missed (?:the |my )?deadline|i (?:missed|blew) it|(?:is|was|am|i'm) (?:running )?late (?:with|on|for)|is (?:now )?late\b|could(?:n'?t| not) finish (?:it )?(?:in|on) time|did(?:n'?t| not) finish (?:it )?(?:in|on) time|past (?:the )?deadline|it'?s overdue|is overdue|deadline (?:has )?passed)/i.test(qq) && !/\b(?:client|tola|they|she|he) (?:is|was) late\b/i.test(qq)) {
    const draft = `Hi ${c.first}, I'm sorry: ${p} is running late, and that's on us. I'll have it with you by [a time you're sure of]. Thank you for your patience. I'll send it the moment it's ready.`;
    return { text: `Okay, ${nm}, it happens. What matters now is being honest and quick:\n\n1. Tell ${cname} now, before they have to ask, with a new time you're sure you can hit.\n2. If most of it is done, send what you have for a first look, so they see progress.\n3. Finish it, send it for review, and don't take on anything new until it's out.\n4. If something held you up (power, data, files, the client), tell me, and I'll note it so it's counted fairly.\n\nHere's a message for ${cname}:\n\n"${draft}"`, draft, clientId: c.id, observed: 'missed-deadline', asked: q };
  }
  // the brief is unclear
  if (/\b(?:(?:don'?t|do not|can'?t|cannot|didn'?t|did not) (?:really |fully )?(?:understand|get|follow) (?:the |this |her |his |their |what (?:the )?(?:client|they|she|he) (?:want|mean)s?)|brief (?:is|looks|seems) (?:confusing|unclear|not clear|vague)|confus\w* (?:me )?(?:about )?(?:the |this )?brief|brief\b[^.?!]{0,20}\bconfus\w*|unclear brief|vague brief|not sure what (?:the )?(?:client|they|she|he) want)/i.test(qq) && /\b(?:brief|client|want|mean|they|she|he)\b/i.test(qq)) {
    const draft = `Hi ${c.first}, thanks for the brief for ${p}. Before I start, a few quick questions so I get it right first time:\n1. Who is it mainly for, and where will it be posted?\n2. What should people do after seeing it (call, order, visit)?\n3. Is there an example you like, so I can match the style?\n4. Any must-haves: logo, colours, words, music?\nThank you!`;
    return { text: `Good call asking before you start, ${nm}: guessing costs more time later. Write down exactly what's unclear, then ask ${cname} all the questions in one message. Here's one you can send (change it to fit):\n\n"${draft}"\n\nWhile you wait for answers, the clock doesn't count against you for things only the client can answer.`, draft, clientId: c.id, observed: 'brief-unclear', asked: q };
  }
  // an angry or rude client
  if ((clientWord || /\b(?:they|she|he) (?:is|are|keeps?)\b/i.test(qq) && /\bchat\b/i.test(qq)) && /\b(?:angry|furious|shout\w*|yell\w*|insult\w*|rude|abus\w*|threat\w*|curs\w*|swear\w*|vex\w*|disrespect\w*|harass\w*|mad at me|upset with me)\b/i.test(qq)) {
    const draft = `Hi ${c.first}, I'm sorry this has been frustrating, and thank you for telling us. I want to put it right. Here's what I'll do: [the fix], and you'll have it by [time]. If anything else isn't working for you, please list it and I'll handle it in the same round.`;
    return { text: `Sorry you're dealing with that, ${nm}. Take a breath before you reply. Stay calm and don't argue: you're writing as First Digitals.\n\n• Acknowledge the feeling, then move to the fix and a time.\n• Keep it short, and don't take the bait on rude lines.\n• If they insult or threaten you, stop replying and tell the admin: the admin can step in and take over the conversation.\n\nA reply you can send:\n\n"${draft}"`, draft, clientId: c.id, observed: 'angry-client', talk: 'stressed', asked: q };
  }
  // feedback for a teammate
  { const m = mateIn(qq, ctx);
    if (m && /\b(?:how (?:do|can|should|would) i|how to|help me|what (?:do|should) i say|best way to)\b/i.test(qq) && /\b(?:feedback|mistakes?|errors?|wrong|not good|fix|redo|nicely|politely|offend\w*|hurt|criticis\w*|correct (?:her|him|them)|tell (?:her|him|them)|improve)\b/i.test(qq)) {
      const what = (qq.match(/\b(design|flyer|poster|video|edit|logo|reel|post|carousel|banner|thumbnail|copy|caption|work)\b/i) || [])[1] || 'work';
      const draft = `Hi ${m.first}, I had a look at the ${what.toLowerCase()}: [one thing that works well, said specifically]. Before it goes to the client, I noticed a couple of small things: [1] and [2]. What do you think? Happy to jump on a quick call if that's easier.`;
      return { text: `Nice that you want to do it kindly, ${nm}. Start with something specific that works, talk about the ${what.toLowerCase()} not the person, be exact about what to change, and end with a question so it's a conversation. Send it in your private chat with ${m.first} (or leave notes in Reviews):\n\n"${draft}"`, draft, observed: 'teammate-feedback', asked: q };
    } }
  // a refund
  if (/\b(?:refund\w*|money back|chargeback|return (?:her|his|their|the|my) money|pay (?:her|him|them) back)\b/i.test(qq) && !/\bmy (?:salary|pay)\b/i.test(qq)) {
    const draft = `Hi ${c.first}, I'm sorry you're not happy with ${p}. I've passed this to our team, and someone will get back to you today about the next step. So we can put it right, could you tell me what isn't working for you?`;
    return { text: `Don't promise or refuse a refund yourself, ${nm}: refunds and money are decided by the admin. Do two things:\n\n1. Tell the admin now (say "tell the admin Tola wants a refund for ${p}" and I'll write it).\n2. Send ${cname} a calm holding reply, so they know someone is on it:\n\n"${draft}"\n\nOften the client really wants the problem fixed, so find out what's wrong.`.replace('Tola', c.first === 'there' ? 'the client' : c.first), draft, clientId: c.id, observed: 'refund', asked: q };
  }
  // "explain the brief for video 2": what the brief has, and what it is still waiting for
  if (pc && /\b(?:explain|tell me about|summari[sz]e|walk me through|go through|read)\b[^.?!]{0,25}\bbrief\b/i.test(qq) && !/\b(?:unclear|confus\w*|vague|don'?t understand|missing|need\w*|and|also|time|due|left|when)\b/i.test(qq)) {
    if (pc.briefReady === false) {
      const miss = (pc.missing || []).join(', ') || 'a few things';
      return { text: `${pc.title} for ${pc.client || 'the client'} doesn't have a full brief yet, ${nm}: it's still waiting for ${miss} from the client. The clock doesn't run until they send it.\n\nWant me to write a short, friendly message asking for it? Just say "ask ${(pc.client || 'the client').split(' ')[0]} for the ${miss.split(',')[0]}".`, observed: 'brief', asked: q };
    }
    return { text: `The brief for ${pc.title} (${pc.client || 'the client'}) is in Work: open the piece and read it from top to bottom once before you start.\n\nWhile reading, write down: who it's for, where it will be posted, what people should do after seeing it, and the must-haves (logo, colours, words, music). If anything is missing or unclear, tell me "the brief is unclear" and I'll help you write the questions for the client in one message.`, observed: 'brief', asked: q };
  }
  // who is on my team
  if (/^\s*(?:so |and |pls |please )?(?:who(?:'s| is| are| else is)? (?:on|in) my team|who are my (?:team ?mates|colleagues|co-?workers)|(?:list|show) (?:me )?my (?:team|team ?mates|colleagues)|who do i work with|my team ?mates)\b[\s?.!]*$/i.test(qq) && mates(ctx).length) {
    const L = mates(ctx).filter((p) => p.id !== (ctx && ctx.workerId)).map((p) => `• ${p.name || p.first}${(p.roles || []).length ? `: ${p.roles.join(', ')}` : ''}`);
    return { text: `Your team, ${nm}:\n\n${L.join('\n')}\n\nYou can message any of them in a private chat. For leave, warnings or problems, HR is the one to talk to.`, observed: 'team', asked: q };
  }
  // getting the client to approve or give feedback
  if (/\b(?:(?:get|make|convince|push|ask) (?:\w+ ){0,2}to (?:approve|sign off|give (?:me |us )?feedback|reply|review)|get (?:an? )?(?:approval|sign-?off|feedback|response) (?:from|on)|ask (?:\w+ ){0,2}for (?:approval|feedback|sign-?off)|(?:get|chase) (?:the )?(?:client|\w+)'?s? (?:approval|feedback|sign-?off))\b/i.test(qq) && (clientWord || /\b(?:video|design|work|piece|draft|logo|edit|flyer|post)\b/i.test(qq))) {
    const draft = `Hi ${c.first}, ${p} is ready for you to look at: [link]. Could you share your thoughts by [day/time]? If you're happy with it, just reply "approved" and I'll finalise it. If you'd like changes, list them in one message and I'll do them together.`;
    return { text: `Make it easy for ${cname} to say yes, ${nm}: one link, a clear time to reply by, and exactly how to approve or ask for changes. Send it through Messages:\n\n"${draft}"\n\nIf there's no reply by then, send one short friendly nudge. While you wait for the client, the clock doesn't count against you.`, draft, clientId: c.id, observed: 'ask-feedback', asked: q };
  }
  // help with a tool
  { const tool = Object.keys(TOOLS).sort((a, b) => b.length - a.length).find((k) => t.includes(' ' + k)); 
    if (tool && /\b(?:help|stuck|learn|teach|tutorial|struggl\w*|don'?t know how|new to|show me|guide)\b/i.test(qq) && !/\b(?:crash\w*|not (?:opening|working)|won'?t open|expired|lag\w*|slow|freez\w*)\b/i.test(qq)) {
      const sk = TOOLS[tool]; const who = mates(ctx).filter((p) => (p.roles || []).some((r) => ROLE[sk] && ROLE[sk].test(r)) && p.id !== (ctx && ctx.workerId)).map((p) => p.first);
      const name = tool.replace(/\b\w/g, (x) => x.toUpperCase());
      return { text: `Happy to help with ${name}, ${nm}. Ask me the exact thing you're stuck on (for example "how do I export with a transparent background?" or "premiere is lagging"), and I'll give you the steps.\n\n${who.length ? `${who.slice(0, 2).join(' and ')} on the team know${who.length > 1 ? '' : 's'} ${name} well. Ask in your private chat for a 10-minute screen share.` : 'Nobody on the team is listed with that skill yet, so the admin may know who can help.'}\n\nTo learn fast: the official ${name} tutorials (free), plus short YouTube tutorials for one task at a time. Try it on a copy of the project, not the client file.${/\b(?:stuck|can'?t|cannot)\b/i.test(qq) ? ' If it\'s blocking a piece, tell me and I\'ll note it for HR.' : ''}`, observed: 'tool-help', asked: q };
    } }
  // not getting along with a teammate (a conduct complaint goes to the normal HR reader instead)
  { const m = mateIn(qq, ctx);
    if ((m || /\b(?:teammate|colleague|co-?worker)\b/i.test(qq)) && /\b(?:not getting along|don'?t get along|do not get along|clash\w*|fight\w*|argu\w*|beef|(?:have|has) (?:a )?(?:problem|issue) with|keep disagreeing|tension|no longer talk|not talking)\b/i.test(qq)) {
      const a0 = A.answerWorker(qq, ctx, now); if ((a0.actions || []).some((x) => x.type === 'concern')) return null;
      const hr = mates(ctx).filter((p) => (p.roles || []).some((r) => /\bhr\b/i.test(r))).map((p) => p.first)[0];
      const who = m ? m.first : 'them';
      return { text: `Sorry, ${nm}, that's draining, especially when you have to work together. A few things that usually help:\n\n• Talk to ${who} directly in a private chat, about the work, not the person: "I think we see ${pc ? pc.title : 'this project'} differently. Can we agree on how we split it?"\n• Agree in writing who does what and by when, so there's less to argue about.\n• Take a short break before replying to anything that annoys you.\n\nIf it keeps happening, or ${who === 'them' ? 'they are' : who + ' is'} disrespectful, tell HR${hr ? ` (${hr})` : ''}. HR handles it privately. You can also tell me what happened and I'll make sure it's noted.`, observed: 'conflict', talk: 'stressed', asked: q };
    } }
  // too much work
  if (/\b(?:too much (?:work|on my plate|to do)|too many (?:projects|pieces|tasks|jobs|videos|designs|clients|things)|can(?:'?t|not) cope|overwhelm\w*|way too much|drowning (?:in work)?|(?:work ?load|workload) is (?:too )?(?:heavy|much|crazy)|so much (?:work|to do)|swamped|overloaded|burn(?:t|ed|ing) out|burnout)\b/i.test(qq)) {
    const L = workLines(ctx, now, 3);
    return { text: `That's a lot, ${nm}, and it's good you said it. Let's make it smaller. Here's what's actually on you:\n\n${L.length ? L.join('\n') : '• Nothing on the clock right now'}\n\nDo them in that order: the earliest due first, and reply to waiting clients in a 5-minute burst. Close everything else while you work.\n\nIf it's still too much, tell HR today: they can move a piece to a teammate with the same skill before anything goes late. Ask me "what do I need to do now?" any time for the plan.`, observed: 'overload', talk: 'stressed', asked: q };
  }
  return null;
}

// ---------- before: messages that need their own reply ----------
function before(q, ctx, now, hist, fixed) {
  const texts = [q, fixed].filter(Boolean); const any = (re) => texts.some((x) => re.test(x));
  const nm = first(ctx); const lastAi = [...(hist || [])].reverse().find((h) => h.from === 'ai');
  // Task 48: the writing partner (captions, hooks, rewrites...) and follow-ups on the last answer ("why?", "and for youtube?", "make it shorter")
  if (!isErrand(q, ctx)) {
    let W = null; let K = null; try { W = require('./team-ai-write.js'); K = require('./team-ai-know.js'); } catch (_) {}
    if (K && hist && hist.length) { const f = K.follow(fixed || q, ctx, hist) || (fixed && fixed !== q ? K.follow(q, ctx, hist) : null); if (f) return f; }
    if (W) { const w = W.answer(q, ctx, now, hist || [], fixed); if (w) return w; }
    // pidgin "which dpi I suppose use" is not a what-if: answer the craft question
    if (K && any(RX.hypo) && /\b(?:i|we|e|you|una|dem) suppose\b/i.test(fixed || q)) { const k = K.answer(fixed || q, ctx) || K.answer(q, ctx); if (k) return k; }
    if (W && K && hist && hist.length) { const pk = K.prevKnow(hist, ctx); if (pk) { const w2 = W.fromKnow(fixed || q, ctx, hist, pk.e.id); if (w2) return { ...w2, observed: 'write:from-know', asked: q }; } }
  }
  // a vague "hmm" / "?" / "erm"
  if (any(RX.vague) && String(q).trim().length <= 12) {
    const t = lastAi && !/^(?:hi|hello|good|bye)/i.test(lastAi.text || '') && (lastAi.text || '').length > 40
      ? pick([`Does something in that look off, ${nm}? Tell me which part and I'll check it or say it another way.`, `Hmm? 🙂 Is something unclear in what I said? Point me to the part and I'll explain it differently.`, 'Not quite what you expected? Tell me which bit and I\'ll look again.'], q + (lastAi.text || '').length)
      : pick([`Take your time, ${nm} 🙂 What's on your mind?`, 'I\'m here. What are you thinking about?', `Something on your mind, ${nm}? I'm listening.`], q + now);
    return { text: t, talk: 'thinking', observed: 'vague', asked: q };
  }
  // "you're not listening": say sorry, show what it understood, ask what they meant
  if (any(RX.aiWrong) && String(q).split(/\s+/).length <= 12) {
    let k = null; try { k = require('./team-ai-talk.js').detect(q); } catch (_) {}
    if (k !== 'confused') {
      const prev = [...(hist || [])].reverse().find((h) => h.from === 'me' && h.text && !RX.aiWrong.test(h.text));
      return { text: `Sorry, ${nm}, I missed what you meant.${prev ? ` You asked "${String(prev.text).slice(0, 80)}", and I answered the wrong thing.` : ''} Could you tell me in a few words what you need? For example the piece, and what you want to know about it.`, talk: 'confused', observed: 'ai-wrong', asked: q };
    }
  }
  // "who is HR?"
  { const hrA = hrAnswer(fixed || q, ctx); if (hrA && /^\s*(?:so |and |pls |please )?(?:who(?:'s| is| are)|which person is|who handles|who do i (?:talk|speak|go) to (?:in|for|at)) (?:my |the |our )?(?:hr|human resources?|hr (?:person|people|manager|officer))\b[\s?.!]*$/i.test(fixed || q)) return { text: hrA, observed: 'hr', asked: q }; }
  if (any(RX.hypo) && !any(RX.grief)) return null;
  // an errand for a teammate ("tell Grace I will be late", "ask Ada to send the logo"): the errand reader answers it
  if (isErrand(q, ctx)) return null;
  // a death in the family
  if (any(RX.grief)) {
    const rel = relWord(fixed || q); const who = rel ? `your ${rel}` : 'your loved one';
    return { text: `I'm so sorry for your loss, ${nm}. 💛 ${rel ? `Losing ${who} is heavy.` : 'That is heavy news.'} Please take the time you need and don't worry about work right now.\n\nI've quietly noted it for HR (sick or emergency), so none of this time counts against you, and your pieces can go to a teammate with the same skill. HR or the admin can turn on compassionate leave for you; you don't have to ask for anything today.\n\nIf there's anything you want me to tell the team or the client, just say so.`,
      talk: 'sad', observed: 'grief', actions: [blocker(q, HEALTH)], asked: q };
  }
  // good family news ("my sister just gave birth"): congratulate, no emergency
  if (any(/\b(?:gave birth|has given birth|delivered (?:a |her |safely)|welcomed (?:a|our|their) (?:baby|son|daughter)|had (?:a|her|the|our) baby|new ?born|baby (?:boy|girl) (?:arrived|is here)|born (?:this|last|yesterday|today))\b/i) && !/\b(?:complication\w*|emergency|icu|critical|bleeding|died|passed|lost|serious)\b/i.test(fixed || q)) {
    const rel = relWord(fixed || q);
    return { text: `Congratulations${rel ? ` to your ${rel}` : ''}, ${nm}! 🎉 That's wonderful news. Enjoy the moment.\n\nIf you need some time off for it, tell HR (or ask me "how does leave work?"), and they can turn on leave so your work is covered.`, talk: 'happy', observed: 'good-news', asked: q };
  }
  // a family member sick, in hospital, an accident, an emergency at home
  if (any(RX.family)) {
    const rel = relWord(fixed || q); const who = rel ? `your ${rel}` : 'everyone at home'; const pr = rel ? pron(rel) : 'them';
    const slow = /\b(slow|late|delay\w*|might not|may not|can'?t (?:work|finish)|leave|go|offline|away)\b/i.test(q);
    const r0 = ready(ctx)[0]; const A = A_();
    return { text: `I'm sorry, ${nm}. I hope ${who} ${rel && /s$/.test(rel) && !/^(?:boss)$/.test(rel) ? 'are' : 'is'} okay. 💛 Go and be with ${pr}; family comes first.\n\nI've noted it for HR (sick or emergency), so this time won't count against you. If you'll be away more than a few hours, HR can pass ${r0 ? r0.title : 'your work'} to a teammate with the same skill or turn on leave for you (Leave and holidays in the policy).${r0 && r0.dueAt && slow ? ` For when you're back: ${r0.title} is ${A.dueWords(r0.dueAt, now)}, and that can move if it needs to.` : ''}`,
      talk: 'sad', observed: 'family', actions: [blocker(q, HEALTH)], asked: q };
  }
  // the worker is sick
  if (any(RX.sick) && !/\b(?:sick|tired) of\b/i.test(q) && !/\bsick leave\b.*\?|\bhow (?:does|do|can) .*sick leave\b/i.test(q)) {
    const wantsWork = /\b(?:what(?:'s| is)? (?:left|due|pending|next|remaining)|still (?:have|need)|what (?:do|must|should) i|on my plate|finish|keep working|push|continue|try|work)\b/i.test(q);
    const L = workLines(ctx, now, 2);
    const body = wantsWork && L.length ? `Here's what's left, so you can pace yourself:\n\n${L.join('\n')}\n\nPlease don't push too hard.` : 'Please rest and drink plenty of water.';
    return { text: `Sorry you're unwell, ${nm}. 💛 ${body} I've noted it for HR, so the time won't count against you. If you need to stop, HR can pass your pieces to a teammate or turn on sick leave (Leave and holidays in the policy). Feel better soon.`,
      talk: 'sad', observed: 'sick', actions: [blocker(q, HEALTH)], asked: q };
  }
  // Task 47: situations a teammate would handle well
  { const sx = situation(q, fixed || q, ctx, now, nm); if (sx) return sx; }
  // "how do I tell the client ..."
  { const c = coach(fixed || q, ctx, now) || (fixed && fixed !== q ? coach(q, ctx, now) : null); if (c) return c; }
  // nobody is replying
  if (any(RX.noReply) && !/\b(?:sorry|apolog\w*|my bad|forgive)\b/i.test(q) && !/\bi(?:'ve| have)? (?:did not|didn'?t|haven'?t|have not|never|couldn'?t|could not|forgot to|was unable to) (?:repl|answer|respond|get back|see)/i.test(fixed || q) && !any(RX.askedBefore) && !/\byou (?:didn'?t|did not|haven'?t|have not|never)\b/i.test(q) && !any(RX.clientStuck) && !/\b(client|customer)\b/i.test(q)) {
    const W = ((ctx && ctx.dm && ctx.dm.waiting) || []).filter((n) => n.status !== 'done');
    const named = W.filter((n) => new RegExp('\\b' + String(n.withName || '').split(/\s+/)[0] + '\\b', 'i').test(q));
    const list = (named.length ? named : W).slice(0, 3);
    if (list.length) {
      const f0 = String(list[0].withName || '').split(/\s+/)[0]; const thing = (String(list[0].text || '').match(/\bto (.+?)(?: \(|\.|$)/) || [])[1] || 'it';
      return { text: `That's frustrating, ${nm}, waiting with no answer. Here's who you're waiting on:\n\n${list.map((n) => `• ${n.text}`).join('\n')}\n\nWant me to write ${f0} a short, friendly reminder? Say "remind ${f0} to ${thing.replace(/^send\b/, 'send')}" and I'll draft it for you to send. If it's holding up your work, tell me and I'll note it for HR too.`, observed: 'no-reply', asked: q };
    }
    return { text: `That's frustrating, ${nm}. I can't see anyone in your private chats who owes you a reply right now. Who are you waiting on? Say "remind <name> about <what you need>" and I'll write a short message for you to send. If it's holding up your work, say so and I'll note it for HR.`, observed: 'no-reply', asked: q };
  }
  // stuck because the client has not sent what is needed
  if (any(RX.clientStuck) && waiting(ctx).length) {
    const W = waiting(ctx); const t0 = low(fixed || q); const w = W.find((x) => t0.includes(' ' + String(x.title).toLowerCase() + ' ')) || W[0];
    const c = { first: String(w.client || 'the client').split(/\s+/)[0] };
    return { text: `That's not on you, ${nm}. ${w.title} is waiting for ${w.client || 'the client'} to send ${w.missing && w.missing.length ? w.missing.join(', ') : 'the brief'}, so its clock isn't running and the wait won't count against you.\n\nNext step: ask ${c.first} for it. Say "help me ask the client for it" and I'll draft the message, or send it yourself in Chats. Meanwhile you can keep going on ${ready(ctx)[0] ? ready(ctx)[0].title : 'your other work'}.`,
      observed: 'client-stuck', actions: [{ type: 'blocker', kind: 'client', owner: 'client', label: 'Waiting for the client', text: String(q).slice(0, 600) }], asked: q };
  }
  // worried about finishing on time
  if (any(RX.worry) && !any(RX.hypo) && /\b(?:finish|deadline|on time|late|deliver|submit|make it|ready|due|video|flyer|design|edit|piece|work|time)\b/i.test(fixed || q)) {
    const R = ready(ctx); const A = A_(); const t0 = low(fixed || q);
    const r0 = R.find((x) => t0.includes(' ' + String(x.title).toLowerCase() + ' ')) || R[0];
    if (r0 && r0.dueAt) {
      const left = (r0.dueAt - now) / H; const need = r0.stdH || 0; const inbox = ((ctx && ctx.inbox) || []).find((x) => (x.items || []).some((i) => i.title === r0.title));
      const steps = [];
      if (inbox) steps.push(`Reply to ${inbox.clientFirst || inbox.client} about the change first (${needOf(inbox)}), so nothing surprises you later.`);
      steps.push(`Block ${need ? A.fmtH(Math.min(need, 3)) : 'the next 2–3 hours'} now for the main edit, with your phone on silent.`);
      steps.push(`Send it for review a few hours early${left > 6 ? ` (aim for ${Math.max(1, Math.round(left - 4))} h from now)` : ''}, so there's time for fixes.`);
      return { text: `Let's look at it calmly, ${nm}. ${r0.title}${r0.client ? ' for ' + r0.client : ''} is ${A.dueWords(r0.dueAt, now)}${need ? `, and it needs about ${A.fmtH(need)} of work` : ''}. ${need && left > need * 1.5 ? 'That is doable.' : left > 0 ? 'It is tight, but there is a way.' : 'It is already late, so let\'s be honest and quick.'}\n\nA plan:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nIf something is slowing you down (power, data, files, a hold-up), tell me now and I'll note it so the time isn't held against you. If it still looks too tight, tell HR early: a date is much easier to move before it's missed.`,
        observed: 'worry', talk: 'stressed', asked: q };
    }
  }
  // Task 47: craft know-how ("what size is a reel?", "what dpi for print?", "free music sites")
  { let K = null; try { K = require('./team-ai-know.js'); } catch (_) {} const k = K && (K.answer(fixed || q, ctx) || (fixed && fixed !== q ? K.answer(q, ctx) : null)); if (k) return k; }
  // sarcasm: "great, another revision 🙄" is not good news
  // Task 49: "service was so nice on Sunday" is not sarcasm; weekend words only count next to work
  const sarcDayOnly = (() => { const x = low(fixed || q); return /\b(weekend|sunday|saturday)\b/.test(x) && !/\b(work\w*|shift|office|edit\w*|client|deadline|revision|job|overtime|task|video|design|again)\b/.test(x) && !RX.sarcNeg.test(x.replace(/\b(weekend|sunday|saturday)\b/g, ' ')); })();
  if ((any(RX.sarcPos) && any(RX.sarcNeg) && !sarcDayOnly) || any(RX.sarcSoft)) {
    if (/\b(?:approved|loved|happy|paid|won|signed|thank(?:s| you) (?:so much|a lot)|it (?:came out|looks) (?:great|perfect))\b/i.test(q) && !any(RX.sarcSoft)) return null;
    const t = low(fixed || q); let line; let acts = [];
    if (/\b(revision|round|version|change|notes|correction)\b/.test(t)) line = 'Another round of changes is tiring, especially when you thought it was done. If the changes go beyond what the brief allowed, tell me and I\'ll help you word it to the client, or ask "how do I tell the client the extra changes will cost more?"';
    else if (/\b(brief|changed (?:the |their )?mind)\b/.test(t)) line = 'A changed brief is annoying. If it changes the work a lot, tell the admin in Chats so the due time can be looked at again, and I can help you reply to the client.';
    else if (/\b(deadline|moved (?:forward|up)|earlier)\b/.test(t)) line = 'Having less time than you planned is stressful. Ask me "what do I need to do now?" and I\'ll line things up, and if it\'s too tight, tell HR early.';
    else if (/\b(\d{1,2}(?::\d\d)? ?pm|night|midnight|weekend|saturday|sunday|overtime|late)\b/.test(t)) line = 'Working late again is not fun. If the load keeps spilling into your evenings or weekends, say so and I\'ll note it so HR can spread the work better.';
    else if (/\b(corrupt\w*|crash\w*|deleted|lost)\b/.test(t)) { line = 'Losing work hurts. I\'ve noted it as a hold-up, so the time won\'t count against you. Check the app\'s auto-save or backup folder first; it often keeps a recent copy.'; acts = [blocker(q, { kind: 'software', owner: 'hr', label: 'Software or access missing' })]; }
    else if (/\b(flagged|copyright\w*|muted)\b/.test(t)) line = 'Getting the music flagged is a pain. Ask me "how do I tell the client the song is copyrighted?" and I\'ll write the message with a royalty-free option.';
    else if (/\b(ghost\w*|nobody|no one|reads?|repl\w*|ignor\w*)\b/.test(t)) line = 'Being ignored is frustrating. Tell me who you\'re waiting on and I\'ll write a friendly reminder you can send.';
    else line = 'Sounds like that one stings. Want to tell me what happened? If it\'s holding up your work, I\'ll note it for HR.';
    return { text: `Ha, I can hear the sarcasm 😅 I get it. ${line}`, talk: 'stressed', observed: 'sarcasm', actions: acts, asked: q };
  }
  return null;
}

// ---------- after: small fixes to the normal answer ----------
function isErrand(q, ctx) {
  if (/^\s*(?:please |pls |abeg |kindly |can you |could you )?(?:tell|ask|remind|inform|let|message|notify|ping|warn)\s+(?!me\b)(?:the |my |our )?[a-z]+/i.test(q) && !/^\s*(?:please |pls )?(?:tell|let) me\b/i.test(q)) return true;
  if (!/\b(?:tell|ask|remind|inform|let|message|notify|ping|warn|send)\b/i.test(q)) return false;
  try { const people = ((ctx && ctx.team) || []).map((x) => ({ id: x.id, name: x.name, roles: x.roles || [], hr: (x.roles || []).some((r) => /\bhr\b/i.test(r)) || ((ctx && ctx.hrPeople) || []).some((h) => h.id === x.id) }));
    const er = require('./team-errand.js').parse(String(q || ''), people, {});
    if (er && er.unknown) { const cl = clientOf(q, ctx); if (cl.name !== 'the client' && new RegExp('\\b' + String(cl.first).replace(/[^a-z]/gi, '') + '\\b', 'i').test(er.unknown)) return false; }
    return !!(er && (er.messages && er.messages.length || er.needText || er.unknown || er.client)); } catch (_) { return false; }
}
function hrAnswer(q, ctx) {
  if (!/\b(?:hr|human resources?)\b/i.test(q) || !/\bwho\b/i.test(q)) return '';
  const hr = ((ctx && ctx.hrPeople) || []).map((h) => h.name).filter(Boolean); const tm = ((ctx && ctx.team) || []).filter((p) => (p.roles || []).some((r) => /\bhr\b/i.test(r))).map((p) => p.name);
  const names = [...new Set([...hr, ...tm])]; if (!names.length) return '';
  return `${names.length > 1 ? 'HR here is ' + names.slice(0, -1).join(', ') + ' and ' + names.slice(-1) : 'Your HR is ' + names[0]}. ${names.length > 1 ? 'They help' : String(names[0]).split(/\s+/)[0] + ' helps'} with leave, hold-ups, payments and welfare; message ${names.length > 1 ? 'them' : (/^(?:grace|ada|ngozi|amaka|bisi|tola|funke|chioma|kemi|blessing|joy|mary)$/i.test(String(names[0]).split(/\s+/)[0]) ? 'her' : 'them')} in Chats.`;
}
const DUE_IN = /\b(?:due in \d+|due by|overdue|\d+ h (?:allowed|left)|no due time|waiting for the client)/i;
function similar(a, b) { const n = (s) => low(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\b(?:please|pls|abeg|again|now|so|the|a|my|me|you|u|ur|your|is|are|of|for|do|i)\b/g, ' ').replace(/\s+/g, ' ').trim(); return n(a) && n(a) === n(b); }
function after(q, r, ctx, now, hist, fixed) {
  if (!r || r.observed) return r;
  const nm = first(ctx); const qq = fixed || q; let text = String(r.text || ''); let actions = r.actions || []; const A = A_();
  const isWork = !r.talk && !r.unsure && !r.relay;
  // a hold-up said loosely or in pidgin ("light no dey", "data don finish") that the normal rules missed
  if (!(actions || []).some((x) => x.type === 'blocker') && !r.relay && (r.talk || r.unsure || r.policy || /^(?:If something is holding you back|Here is what the policy says)/.test(text)) && !RX.resolved.test(q) && !RX.hypo.test(q) && !/^\s*(?:how|what|when|who|which|why|can|could|should|is|are|do|does)\b/i.test(q)) {
    const bl = holdups([q, fixed]).filter((b) => b.kind !== 'health' && b.kind !== 'client' && b.kind !== 'payment' && b.kind !== 'files');
    if (bl.length) {
      const b = bl[0]; const tip = { power: 'If you can, tell HR roughly when you expect light back, or if you can work from somewhere with power.', data: 'If you can, tell HR how long you\'ll be offline so they can plan around it.', device: 'HR can help with a fix or a spare.', software: 'Save what you can, and tell HR which app it is so they can sort access or a fix.' }[b.kind] || '';
      const qp = questionPart(qq); let extra = '';
      if (qp && isWorkQ(qp)) { const a2 = A.answerWorker(qp, ctx, now, { single: true }); if (!a2.unsure && !(a2.actions || []).length) extra = '\n\n' + a2.text; }
      return { ...r, talk: undefined, text: `Sorry, ${nm}, that's a real hold-up and it's not your fault. I've noted what's holding you back (${b.label.toLowerCase()}), so HR can see it and the time won't count against you. ${tip}${extra}`.trim(), observed: 'holdup', actions: bl.slice(0, 2).map((x) => blocker(q, x)) };
    }
  }
  // a hold-up that is still going on, in front of a real work question ("my internet is gone, by when should I deliver?"): note it, keep the answer
  if (isWork && !(actions || []).some((x) => x.type === 'blocker') && !RX.resolved.test(qq) && !RX.hypo.test(qq) && !/^\s*(?:how|what|wat|when|who|which|why|can|could|should|is|are|do|does)\b/i.test(q)
    && !/\b(?:was|were|had|went off for|for (?:two|three|four|\d+|a few|some|an?|one) (?:hours?|minutes?|mins?)|earlier today|yesterday but|but (?:i|it|now) (?:have|has|is|am|bought|got)|now (?:back|fine|working)|so i want to know)\b/i.test(qq)) {
    const bl = holdups([q, fixed]).filter((b) => b.kind !== 'health' && b.kind !== 'client' && b.kind !== 'payment' && b.kind !== 'files');
    if (bl.length) { const b = bl[0]; return { ...r, text: `Sorry about that, ${nm}: I've noted the hold-up (${b.label.toLowerCase()}), so HR can see it and the time won't count against you.\n\n${text}`, observed: 'holdup', actions: [...(actions || []), ...bl.slice(0, 2).map((x) => blocker(q, x))] }; }
  }
  // a hold-up with a question in it: answer the question too
  if ((actions || []).some((x) => x.type === 'blocker') && !DUE_IN.test(text)) {
    const qp = questionPart(qq); if (qp && isWorkQ(qp)) { const b = A.answerWorker(qp, ctx, now, { single: true }); if (!b.unsure && !(b.actions || []).length && !text.includes(b.text)) text += '\n\n' + b.text; }
  }
  // two questions in one message: answer both
  if (isWork || r.policy) {
    const parts = String(qq).split(/\s*(?:\?|;|,?\s+and\s+(?=(?:what|when|who|how|which|where|is|are|do|does|did|can|any)\b)|,\s*(?=(?:what|when|who|how|which|where|and)\b)|,?\s+also\s+)\s*/i).map((s) => s.replace(/^and\s+/i, '').trim()).filter((s) => s.split(/\s+/).length >= 3 && /^(?:what|when|who|how|which|where|is|are|do|does|did|can|any)\b/i.test(s));
    if (parts.length >= 2) {
      for (const p of parts.slice(0, 3)) {
        const hrA = hrAnswer(p, ctx); const b = hrA ? { text: hrA } : A.answerWorker(p, ctx, now, { single: true }); if (b.unsure || !b.text) continue;
        if (hrA && /^HR and supervision:/.test(text.split('\n\n').pop())) text = text.split('\n\n').slice(0, -1).join('\n\n');
        const key = b.text.split('\n').find((l) => l.trim().length > 12) || b.text;
        if (!text.includes(key.trim()) && !text.includes(b.text.trim())) text += '\n\n' + b.text;
      }
    }
  }
  // "I'm sick of these revisions, how much time is left?": the feeling is not a leave question
  if (r.policy === 'leave' && /\b(?:sick|tired) (?:of|and tired)\b/i.test(qq)) { const m = String(qq).search(/\b(?:how|what|when|which|who|by when|is|are|do|does)\b(?=[^.?!]*\b(?:due|deadline|time|left|submit|deliver|do|next|plan|finish)\b)/i); if (m > 0) { const b = A.answerWorker(String(qq).slice(m), ctx, now, { single: true }); if (!b.unsure) { text = b.text; actions = b.actions || []; r = { ...r, policy: undefined, text: b.text }; } } }
  const isWork2 = isWork || (r.policy === undefined && !r.talk && !r.unsure);
  let pre = '';
  // "I've asked you three times": say sorry, then answer straight
  if (RX.askedBefore.test(q) || (fixed && RX.askedBefore.test(fixed))) {
    const rest = String(qq).replace(RX.askedBefore, ' ').replace(/^[\s,.:;!-]+|[\s,.:;-]+$/g, '').trim();
    if (rest.split(/\s+/).length < 2 || r.unsure) { // nothing else asked: answer their last real question
      const prev = [...(hist || [])].reverse().find((h) => h.from === 'me' && h.text && !RX.askedBefore.test(h.text) && h.text.split(/\s+/).length >= 3);
      if (prev) { const b = A.answerWorker(prev.text, ctx, now); if (!b.unsure) { text = b.text; actions = b.actions || actions; } }
    }
    if (!/\b(sorry|apolog)/i.test(text)) pre = `Sorry, ${nm}, I should have made that clear. `;
  } else if (isWork) {
    // the same question again (twice or more in the last turns)
    const mine = (hist || []).filter((h) => h.from === 'me').slice(-4); const same = mine.filter((h) => similar(h.text, q) || (fixed && similar(h.text, fixed))).length;
    const aiPrev = [...(hist || [])].reverse().find((h) => h.from === 'ai');
    const prevT = String((aiPrev && aiPrev.text) || '').replace(/^(?:Still the same: |Same as before, nothing has changed: )/, '').replace(/\n\nIf something in that is unclear[^]*$/, '').trim();
    if (same >= 1 && prevT && (prevT === text.trim() || text.includes(prevT.split('\n').pop().trim()))) {
      pre = same >= 2 ? 'Same as before, nothing has changed: ' : 'Still the same: ';
      if (same >= 2) text += `\n\nIf something in that is unclear, tell me which part and I'll explain it another way.`;
    }
  }
  // a feeling in front of a work question: one short human line first
  if (!pre && isWork2 && (RX.frust.test(' ' + q + ' ') || (fixed && RX.frust.test(' ' + fixed + ' '))) && !/\b(sorry|frustrat|annoy|tough|rough|long day)\b/i.test(text.slice(0, 80))) {
    const t = low(qq);
    pre = /\b(client|customer)\b/.test(t) ? pick(['That client is a lot today, I get it. ', 'Sounds like this client is testing you, I get it. ', 'Clients like this are tiring, I hear you. '], q)
      : /\b(revision|change|notes|correction|version|edit)\w*/.test(t) ? pick(['So many changes is tiring, I get it. ', 'Endless notes are draining, I hear you. '], q)
      : /\b(week|day|today|morning)\b/.test(t) ? pick(['Sorry it\'s been a rough one. ', 'Sounds like a long day, hang in there. '], q)
      : pick(['I hear you, that sounds frustrating. ', 'Sounds like a long day, I get it. ', 'That\'s annoying, I understand. '], q);
    if (/^Your time:\n\n/.test(text)) { pre += 'Here\'s where you stand:\n\n'; text = text.replace(/^Your time:\n\n/, ''); }
  }
  if (pre && /^Your time:\n\n/.test(text) && !/where you stand/.test(pre)) text = text.replace(/^Your time:\n\n/, pre.startsWith('Sorry') ? 'Here it is:\n\n' : '\n');
  if (!pre && text === r.text && actions === r.actions) return r;
  return { ...r, text: pre + text, actions };
}

module.exports = { before, after, RX, HOLD, holdups, coach, questionPart, workLines };
