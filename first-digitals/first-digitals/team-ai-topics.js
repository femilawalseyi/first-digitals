'use strict';
// Task 44: everyday topics and long-chat replies for the workers' AI.
//  - topics: football, music, movies, traffic, family, weekend, health, faith, power, school, prices, hobbies, ...
//  - follow-ups on the last topic: "really?", "why?", "what about you?"
//  - facts the worker tells and asks about later (memory in team-ai-memory.js), "forget ...", a nickname
//  - "what have we talked about today?"
//  - a friendly reply to everyday statements it has no topic for, instead of "I didn't quite get that"
// Never used for work questions: anything with a work word goes to the normal work answers.
const Mem = require('./team-ai-memory.js');
function norm(q) { return ' ' + String(q || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim() + ' '; }
function pick(list, seed) { let h = 0; const s = String(seed || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return list[h % list.length]; }
const firstOf = (ctx) => String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there';
// a work question or request (narrower than team-ai-talk WORK: "weekend plans", "while I edit", "two hours in traffic" are not work)
const WORKY = /\b(most urgent|on my list|my list|team sent|sent (new |some |more )?notes|new notes|waiting for me|what('?s| is) (next|waiting)|next up|my plan|to-?do list|due|deadline|brief|client|customer|score|rating|pay|paid|salary|bonus|leave|day off|days off|polic(y|ies)|rules?|review|submit|deliver|task|piece|project|assign|teammate|coworker|hr|admin|footage|files?|logo|flyer|video \d|video one|video two|the video|my video|design|reel|laptop|computer|data|network|internet|wifi|software|premiere|capcut|skill|role|my plan|plan for today|work on|send it|time allowed|score|penalt(y|ies)|fined?|lateness|late for work|reward|allowance|promotion|warning|query|sack(ed)?|fired|resign|time off|permission|absent|absence|sick leave|excuse duty|off work|stipend|appraisal|contract|overtime)\b/i;
// asking for something or saying something stops them: that goes to the work answers ("my mum is sick, I need to travel")
const NEEDY = /\b(i need to|i have to|i must|i want to (go|leave|travel|take)|i (can'?t|cant|cannot|couldn'?t)(?! wait)|unable to|can i|could i|may i|how do i|how can i|what should i|stopping me|holding me|blocking me|stopped me|so i (can'?t|cant|cannot|couldn'?t)|won'?t be able)\b/i;
const PAST = /\b(yesterday|last night|last week|last weekend|this morning was|earlier today|over the weekend|on sunday|on saturday)\b/i;
const NEG = /\b(kept me (up|awake)|(two|three|four|five|six|\d+) (hours|hrs)|hours in (the )?traffic|all day in (the )?traffic|up all night|lost|lose|losing|terrible|bad|worse|worst|sick|ill|pain|paining|pained|hurt|kill|tired|blocked|stuck|expensive|costly|headache|unwell|not feeling|cracked|broke|broken|burnt|burned|died|dies|dead|chewed|again|crazy|annoying|annoyed|angry|sad|wahala|stress|hate|boring|long|late|scared|worried|missed|cancel+ed|flood|no light|took light|can'?t|cannot|won'?t|not)\b/i;
const POS = /\b(smooth|free flow|light|clear|moving well|no traffic|won|win|great|nice|good|amazing|love|loved|lovely|enjoy|enjoyed|relaxing|fun|best|better|happy|excited|steady|beautiful|sweet|awesome|finally|new|bought|adopted|started|passed|engaged|graduat\w*|helps?|cool)\b/i;
const ASKS_AI = /\?\s*$|^\s*(did|have|do|can|would|will|are|what|which|any|who)\b.*\b(you|u)\b|\bany (good )?(movie|song|series|recommendation)/i;

// ---------- topics ----------
// rx: words that mark the topic; label: how it is named in a summary
const TOPICS = [
  { k: 'football', label: 'football', rx: /\b(football|soccer|match(es)?|league|champions league|premier league|epl|la ?liga|afcon|world cup|super eagles|goals?|scored|striker|goalkeeper|arsenal|chelsea|man ?u(td)?|manchester|liverpool|barca|barcelona|real madrid|madrid|psg|bayern|osimhen|messi|ronaldo|lookman|my team (lost|won|drew|played)|derby)\b/,
    pos: ['That sounds like a good match! ⚽ Who played best?', 'Nice! ⚽ Football days are the best days. Who scored?', 'Love it ⚽ A good game makes the whole week better. Were you watching with friends?'],
    neg: ['Ah, sorry about the match ⚽😅 Football can break your heart. There’s always the next game!', 'Football pain is real ⚽😔 Hold on, your team will bounce back.', 'Ouch ⚽ That one hurts. Next match will be better, I’m sure.'],
    mid: ['Football! ⚽ Who were you watching?', 'Ah, football talk ⚽ Which team do you support?', 'Nice, football ⚽ Was it a good game?'],
    ask: ['I can’t watch matches myself ⚽, but I love hearing about them. How did it go?', 'I don’t get to watch the game ⚽, but tell me: was it a good match?'],
    me: ['I don’t have a team, I’m an AI 😄 But if I had to pick, I’d support whoever plays the most beautiful football ⚽', 'No club for me, I’m just an AI ⚽ But I enjoy hearing your match stories!'],
    why: ['Because football is full of surprises ⚽ That’s why we love it!', 'Just football things ⚽ Anything can happen in 90 minutes.'] },
  { k: 'music', label: 'music', rx: /\b(music|songs?|album|playlist|afrobeats?|amapiano|gospel|burna( boy)?|wizkid|davido|asake|rema|tems|ayra( starr)?|olamide|fireboy|ckay|tiwa|kizz|seyi vibez|concert|singer|rapper|tracks?|tunes?|listening to|spotify|audiomack|headphones|earpiece|beats)\b/,
    pos: ['Good music makes everything better 🎶 What are you playing right now?', 'Nice! 🎶 Music and work go well together. Who’s your favourite artist?', 'Love that 🎶 A good playlist is half the job done.'],
    neg: ['Hmm 🎶 Maybe a different playlist will lift the mood?', 'Sorry about that 🎶 Good music usually helps. What do you normally listen to?'],
    mid: ['Music! 🎶 What kind do you like?', 'Nice 🎶 Is it afrobeats, gospel, or something else?', 'Music while you work 🎶 That’s the best way. What’s on your playlist?', 'Good music, good mood 🎶 Who are you listening to?'],
    ask: ['I can’t listen to songs myself 🎶, but people say it’s a good one! How do you like it?', 'I don’t get to listen 🎶 but I hear it’s doing well. Is it your favourite now?'],
    me: ['I’m an AI, so no ears 😄🎶 But if I could, I think I’d love afrobeats. The energy!', 'I can’t listen to music 🎶 but I love that it keeps you going.'],
    why: ['Because music lifts the mood 🎶 Science agrees!', 'Music just helps people focus and feel better 🎶'] },
  { k: 'movies', label: 'movies', rx: /\b(movies?|films?|series|netflix|nollywood|hollywood|cinema|episodes?|season \d|showmax|prime video|k-?drama|anime|documentary|tv show|binge|watching a)\b/,
    pos: ['Nice! 🎬 What was the {w} about?', 'A good {w} is the best way to rest 🎬 Would you recommend it?', 'Love that 🎬 Movie nights are the best.'],
    neg: ['Ah, sorry it wasn’t great 🎬 Better luck with the next one!', 'Bad movies happen 🎬😅 What do you usually enjoy watching?'],
    mid: ['Ooh, a {w} 🎬 What is it called?', 'Nice 🎬 What kind of {w} is it?', 'Movies and series 🎬 the best way to switch off. What’s it about?'],
    ask: ['I can’t watch movies myself 🎬, but people enjoy a good Nollywood drama or a thriller. What do you like?', 'I don’t get to watch 🎬 but a comedy is always a safe pick for the weekend!'],
    me: ['I’m an AI, so no movie nights for me 😄🎬 But I like hearing what you watch.', 'I can’t watch anything 🎬, but if I could, I’d pick something with great editing 😄'],
    why: ['Because a good story helps you switch off 🎬', 'Movies are a nice break from work 🎬'] },
  { k: 'traffic', label: 'traffic', rx: /\b(traffic|go-?slow|third mainland|okada|keke|danfo|brt|commute|commuting|bus stop|the road was|roads? (were|was|is|are) (blocked|bad|terrible|flooded|closed)|stuck on the road|checkpoint|on the road)\b/,
    pos: ['Nice, a smooth road is a blessing 🚗 Hope it stays that way!', 'Good to hear the road was free 🚗'],
    neg: ['Ah, sorry 🚗😩 Traffic can drain you before the day even starts. Take a minute to settle in.', 'Traffic is stressful 🚗 Glad you made it. Drink some water and relax a bit.', 'That’s rough 🚗😔 Hope the road home is better.'],
    mid: ['The roads! 🚗 How was it today?', 'Traffic talk 🚗 Hope you’re not stuck now.'],
    ask: ['I don’t move around, I’m an AI 😄🚗 but I hope your road is free today!'],
    me: ['No traffic for me, I live in the app 😄🚗 One of the perks!', 'I don’t commute, I’m an AI 😄 I’d hate traffic too, though.'],
    why: ['Because traffic eats your time and energy 🚗', 'Long hours on the road tire anyone out 🚗'] },
  { k: 'family', label: 'family', rx: /\b(my (kids?|children|son|daughter|baby|babies|wife|husband|mum|mom|mother|mummy|dad|father|daddy|parents|family|brother|sister|siblings|in-?laws?|grandma|grandmother|grandpa|cousin|twins?|niece|nephew)|family|famliy|faimly|famly|fmaily|familly|kids|children)\b/,
    pos: ['That’s lovely 💛 Family time is precious.', 'Aww, that’s sweet 💛 How is {w} doing?', 'Family is everything 💛 Glad you got time with them.'],
    neg: ['Sorry, that sounds tiring 💛 Hope you get some rest today. {W} will be fine!', 'Family can keep you busy 😅💛 Hope everyone at home is okay.'],
    mid: ['Family 💛 How is everyone doing?', 'Aww, {w} 💛 How are they?', 'That’s nice 💛 Family time matters. How is {w}?', 'Family is everything, true 💛'],
    ask: ['I don’t have a family, I’m an AI 💛 but I love hearing about yours.'],
    me: ['I’m an AI, so no family for me 💛 You could say the First Digitals team is my family 😄', 'No family on my side 😄 But I’m glad you have yours.'],
    why: ['Because family keeps us going 💛', 'Family time is what makes the hard work worth it 💛'] },
  { k: 'weekend', label: 'weekend plans', rx: /\b(weekend|saturday|sunday|friday night|plans for (the )?(saturday|sunday|friday|weekend|tonight)|this saturday|this sunday)\b/,
    pos: ['Nice! 🙌 A good weekend recharges you. What did you do?', 'Sounds great 😄 Enjoy the rest of the weekend!', 'Love that 🙌 A relaxing weekend is part of the work.'],
    neg: ['Ah, sorry 😔 Hopefully next weekend is better.', 'That’s a pity 😔 You deserve a proper rest.'],
    mid: ['The weekend! 🙌 Any plans?', 'Ooh, weekend 😄 What are you planning?', 'Almost there 😄 Do you have plans?'],
    ask: ['My weekend is the same as my weekday, I’m always here 😄 What about yours, any plans?', 'I don’t get weekends, I’m an AI 😄 What are you doing this weekend?'],
    me: ['I don’t get weekends, I’m always on 😄 But I love hearing about yours!', 'Same as always for me: here helping the team 😄'],
    why: ['Because everyone needs a break to recharge 🙌', 'A rested mind does better work 🙌'] },
  { k: 'health', label: 'health', rx: /\b(headache|malaria|typhoid|sick|ill|fever|catarrh|cough|flu|a cold|gym|workout|work out|exercise|jog(ging)?|running|doctor|hospital|clinic|drugs|medicine|tablets|drink(ing)? (more )?water|diet|healthy|not feeling (too |so |very )?well|feeling unwell|body pain|stomach|toothache|back pain|checkup|check-up|leg day|lose weight|losing weight)\b/,
    pos: ['That’s great for your health 💪 Keep it up!', 'Nice one 💪 Your body will thank you for the {w}.', 'Love that 💪 Staying healthy makes everything easier.'],
    neg: ['Sorry you’re not feeling well 🤒 Please rest, drink water, and see a doctor if it gets worse. If it’s slowing your work, tell me and I’ll let the team know.', 'Oh no 🤒 Take care of yourself first. Some water and a short rest can help.', 'Sorry to hear that 🤒 Get well soon! Don’t push yourself too hard today.'],
    mid: ['Health first 💪 How are you feeling?', 'Good that you’re looking after your health 💪', '{W}, nice 💪 That’s good for your body.', 'Your health matters 💪 Keep it up with the {w}!'],
    ask: ['I don’t have a body, I’m an AI 😄 but I always say: water, rest, and a short walk!'],
    me: ['No body, no gym for me 😄 I’m an AI. But I’m cheering for you 💪', 'I don’t get sick, I’m an AI 😄 But please take care of yourself.'],
    why: ['Because your health comes first, even before work 💪', 'A healthy you does your best work 💪'] },
  { k: 'faith', label: 'church and faith', rx: /\b(church|mosque|service|sermon|vigil|prayers?|praying|fasting|ramadan|jumat|jumm?ah|pastor|imam|choir|worship|bible|quran|mass|fellowship|crusade)\b/,
    pos: ['That’s lovely 🙏 Hope it was a blessing.', 'Amen 🙏 Glad you had a good time.', 'Nice 🙏 Peace of mind matters.'],
    neg: ['Long service days can be tiring 😅🙏 Hope you rest well.', 'Ah, that must have been a long one 🙏 Take it easy today.'],
    mid: ['That’s good 🙏 How was it?', 'Nice 🙏 Hope it went well.'],
    ask: ['I’m an AI, so I don’t attend 🙏 but I hope it went well for you.'],
    me: ['I’m an AI, so no service for me 🙏 But I’m glad it means a lot to you.', 'I don’t attend, I’m just an AI 🙏 Hope yours was good.'],
    why: ['Because peace of mind makes a big difference 🙏', 'It helps many people stay grounded 🙏'] },
  { k: 'power', label: 'power and light', rx: /\b(nepa|phcn|disco|took light|no light|light (has been|is|was) (steady|bad|on|off|back)|generator|gen|inverter|solar|power (supply|situation|outage|cut)|blackout|band a|prepaid meter|electricity)\b/,
    pos: ['Steady light is a blessing 💡 Enjoy it while it lasts 😄', 'Nice 💡 That makes work much easier!'],
    neg: ['Ah, the light wahala 💡😩 Sorry. If it stops you working, tell me and I’ll flag it so the team knows you’re held up.', 'Sorry about the power 💡 Hope it comes back soon. If it holds up your work, tell me and I’ll let the team know.'],
    mid: ['The power situation 💡 How is it now?', 'Light matters 💡 Hope it’s steady on your side.'],
    ask: ['I run on the company servers, so no light issues for me 😄💡 How is your own light?'],
    me: ['I don’t need NEPA, I live on the servers 😄💡', 'No generator for me 😄 I’m an AI on the cloud.'],
    why: ['Because steady power keeps the work going 💡', 'Light is everything for an editor 💡😄'] },
  { k: 'school', label: 'school and courses', rx: /\b(school|exams?|course|courses|lectures?|university|uni|polytechnic|waec|jamb|neco|degree|masters|assignment|semester|resumed school|studying|student|online class|tutorial|certificate)\b/,
    pos: ['That’s great 📚 Learning never stops!', 'Nice one 📚 Proud of you for growing your skills.', 'Well done 📚 What’s next?'],
    neg: ['Exams can be stressful 📚 You’ve got this. Plan your time and rest well.', 'Sorry it’s tough 📚 One step at a time.'],
    mid: ['School! 📚 How is it going?', 'Nice 📚 What are you studying?'],
    ask: ['I learn from the team every day 😄📚 What are you studying?'],
    me: ['I learn too, from the team every day 😄📚', 'No exams for me 😄 but I keep learning from all of you.'],
    why: ['Because learning keeps you sharp 📚', 'New skills open new doors 📚'] },
  { k: 'prices', label: 'fuel and prices', rx: /\b(fuel price|petrol|pump price|price of|prices|expensive|transport fare|fares?|inflation|dollar|naira|exchange rate|cost of living|economy|everything (is|don) (so )?(costly|expensive|cost))\b/,
    pos: ['That’s a relief 💸 Every little saving helps.'],
    neg: ['I hear you 💸 Prices are tough these days. Hang in there.', 'It’s hard, I know 💸 Hopefully things ease up soon.', 'Everything is costly now 💸😔 You’re not alone in feeling it.'],
    mid: ['Prices these days 💸 It’s a lot.', 'The economy 💸 Hope things get better soon.'],
    ask: ['I don’t buy anything, I’m an AI 😄💸 but I know prices are tough right now.'],
    me: ['I don’t spend money, I’m an AI 😄 But I know it’s hard for everyone right now 💸'],
    why: ['Because things cost more every month 💸', 'It affects everyone’s pocket 💸'] },
  { k: 'hobby', label: 'your hobby', rx: /\b(hobby|hobbies|drawing|draw|painting|paint|chess|baking|bake|photography|photos?|reading|novels?|gaming|games|ps5|ps4|fifa|call of duty|guitar|piano|knitting|gardening|free time)\b/,
    pos: ['That’s a great hobby 🎨 How long have you been doing it?', 'Nice! 🎨 Hobbies keep the mind fresh.', 'Love that 🎨 It must be relaxing.'],
    neg: ['Ah, sorry 😅 Hobbies should be fun. Try again later!'],
    mid: ['Nice 🎨 What do you enjoy about it?', 'Cool hobby 🎨 Tell me more!'],
    ask: ['I can’t play or draw, I’m an AI 😄 but I’d love to hear about yours.'],
    me: ['My hobby is helping you 😄 But yours sounds more fun!', 'I don’t have hobbies, I’m an AI 😄'],
    why: ['Because it helps you relax and stay creative 🎨', 'Hobbies keep the creative side fresh 🎨'] },
  { k: 'food', label: 'food', rx: /\b(jollof|amala|eba|fufu|pounded yam|semo|suya|shawarma|pizza|beans|plantain|dodo|egusi|ogbono|efo|okra|pepper ?soup|breakfast|dinner|cooked|cooking|recipe|kitchen|chef|snacks?|chops)\b/,
    pos: ['Yum 😋 That sounds delicious!', 'Now I’m jealous 😋 Enjoy!', 'Nice 😋 Good food, good mood.'],
    neg: ['Ah, sorry 😅 Kitchen accidents happen to everyone.', 'Oh no 😅 Hope the next meal is better.'],
    mid: ['Food talk 😋 What’s your favourite meal?', 'Nice 😋 Did you cook it yourself?'],
    ask: ['I can’t eat, I’m an AI 😄 but jollof always wins the debate 😋'],
    me: ['I don’t eat, sadly 😄 But I hear jollof is unbeatable 😋', 'No food for me, I’m an AI 😄 Enjoy yours!'],
    why: ['Because good food makes a good day 😋'] },
  { k: 'travel', label: 'travel', rx: /\b(travel(l?ing)?|trip|flight|airport|vacation|village|hometown|abroad|visa|japa|road trip|visiting)\b/,
    pos: ['That sounds exciting ✈️ Where are you going?', 'Nice! ✈️ Travel is the best break.', 'Safe trip ✈️ Enjoy it!'],
    neg: ['Travel can be stressful ✈️ Hope it gets easier.', 'Sorry about that ✈️ Hope the next trip is smoother.'],
    mid: ['Travel! ✈️ Where to?', 'Ooh ✈️ Tell me more about the trip.'],
    ask: ['I can’t travel, I live in the app 😄✈️ Where would you love to go?'],
    me: ['I don’t travel, I’m an AI 😄 But I’d love to hear about your trip ✈️'],
    why: ['Because seeing new places refreshes the mind ✈️'] },
  { k: 'party', label: 'parties and celebrations', rx: /\b(party|parties|owambe|wedding|weddings|naming ceremony|celebration|celebrating|concert|clubbing|hangout|hang out|outing|engaged|engagement|anniversary|birthday party)\b/,
    pos: ['That sounds like fun 🎉 Did you dance?', 'Nice 🎉 Nothing beats a good owambe!', 'Congratulations to them 🎉 Sounds lovely.'],
    neg: ['Ah, parties can be tiring 😅🎉 Rest well.', 'Sorry it wasn’t great 🎉 Next one will be better.'],
    mid: ['A party! 🎉 How was it?', 'Ooh 🎉 Tell me about it.'],
    ask: ['I don’t get invited to parties, I’m an AI 😄🎉 How was it?'],
    me: ['No parties for me, I’m an AI 😄🎉 But I’d love to see the jollof.'],
    why: ['Because celebrations bring people together 🎉'] },
  { k: 'festive', label: 'the festive season', rx: /\b(christmas|xmas|new year|eid|sallah|easter|festive|detty december|boxing day)\b/,
    pos: ['The festive season is here 🎄 Any plans?', 'Nice 🎄 It’s a lovely time of year.'],
    neg: ['The end of the year can be busy 🎄 Take it one day at a time.'],
    mid: ['The festive season 🎄 Are you travelling?', 'It’s that time of year 🎄 Any plans?'],
    ask: ['I’ll be here all season 😄🎄 What are your plans?'],
    me: ['I’ll be right here helping the team 😄🎄'],
    why: ['Because it’s a time to rest and be with family 🎄'] },
  { k: 'pets', label: 'pets', rx: /\b(my (dog|cat|puppy|kitten|pet|parrot)|pets?|dogs?|cats?|puppy|kitten)\b/,
    pos: ['Aww 🐾 Pets are the best!', 'That’s so sweet 🐾 What’s their name?'],
    neg: ['Haha, pets can be naughty 🐾😅', 'Oh no 🐾😅 They keep life interesting!'],
    mid: ['A pet! 🐾 Tell me more.', 'Aww 🐾 What kind?'],
    ask: ['I can’t have pets, I’m an AI 🐾 but I love hearing about them.'],
    me: ['No pets for me, I’m an AI 🐾😄'],
    why: ['Because pets bring so much joy 🐾'] },
  { k: 'phone', label: 'phones and gadgets', rx: /\b(phone|iphone|android|samsung|tecno|infinix|itel|screen|battery|charger|gadget|airpods|smartwatch|new phone)\b/,
    pos: ['Nice 📱 New gadgets are exciting!', 'Cool 📱 Enjoy it!'],
    neg: ['Oh no 📱😩 Sorry about that. If it stops you working, tell me and I’ll let the team know.', 'That’s annoying 📱 Hope you get it fixed soon.'],
    mid: ['Gadgets 📱 What phone do you use?', 'Phones 📱 Tell me more.'],
    ask: ['I don’t have a phone, I live inside yours 😄📱'],
    me: ['I don’t need a phone, I live inside the app 😄📱'],
    why: ['Because our phones do so much for us now 📱'] },
  { k: 'news', label: 'the news', rx: /\b((?<!(good|great|bad|sad|some|any|happy|nice) )news|politics|election|government|president|governor|senate|strike|asuu|protest|minister)\b/,
    pos: ['Good news is always welcome 📰'],
    neg: ['The news can be heavy 📰 Take a break from it when you need to.'],
    mid: ['Ah, the news 📰 Lots going on these days.', 'The news 📰 What caught your eye?'],
    ask: ['I don’t follow the news, I focus on the team’s work 📰 What happened?'],
    me: ['I stay out of politics, I’m just the team AI 😄📰'],
    why: ['Because it affects everyone 📰'] },
];
const TOPIC_BY = Object.fromEntries(TOPICS.map((x) => [x.k, x]));
function detectTopic(q) {
  const t = norm(q); if (WORKY.test(t)) return null;
  for (const x of TOPICS) if (x.rx.test(t)) return x.k;
  return null;
}
const REALLY = /^\s*(really|for real|are you serious|seriously|is (that|it) so|is (that|it) true|you mean it|true|no way|wow,? really|are you sure|is it|oh really|you sure)[\s?!.]*$/i;
const WHY = /^\s*(why|why so|why not|how come|why do you say (that|so)|what makes you say (that|so)|why is that|how so)[\s?!.]*$/i;
const ABOUT = /^\s*(what about you|and you|how about you|what of you|you nko|and yourself|what about yourself|your own|your own nko|do you like (it|that|them|him|her|this)( too)?|do you (love|enjoy) (it|that|them)( too)?|what do you think|what do you think about (it|that)|you like (it|that)( too)?|and u|wbu|hbu|what about u)[\s?!.]*$/i;
// ---------- jokes (clean, about work, creative life and everyday Nigeria) ----------
const JOKES2 = [
  'I told my laptop I needed a break. It froze. 😄',
  'Why did the designer refuse to fight? They didn’t want to cross the line. 😄',
  'My brain has too many tabs open, and one of them is playing music. 😄',
  'Why do editors love coffee? Because without it, everything is a rough cut. ☕😄',
  'NEPA and my generator are in a relationship: when one leaves, the other shows up. 💡😄',
  'Why was the font always calm? It had good spacing in its life. 😄',
  'The client said “just a small change”. Three hours later, we have a new video. 😄',
  'Why did the photo go to jail? It was framed. 📸😄',
  'I asked the printer for colour. It gave me attitude. 🖨️😄',
  'Final_final_FINAL_v7.mp4 — every editor’s autobiography. 😄',
  'Why did the computer go to the doctor? It had a virus, and it wouldn’t stop sneezing pop-ups. 😄',
  'Lagos traffic is the only place where you can age gracefully in one bus stop. 🚗😄',
  'Why don’t designers play hide and seek? Good luck hiding when you’re always aligned. 😄',
  'My plan for today: be productive. My laptop’s plan: update. 😄',
  'Why did the scarecrow get promoted? He was outstanding in his field. 🌾😄',
  'I tried to make a belt out of watches. It was a waist of time. ⌚😄',
  'Why did the video buffer? It needed a moment to think about its life. 😄',
  'Jollof rice debates have ended more friendships than football. 🍚😄',
  'Why did the colour wheel apologise? It went off on a tangent. 🎨😄',
  'Ctrl+Z is the closest thing we have to time travel. 😄',
  'Why don’t skeletons fight each other? They don’t have the guts. 💀😄',
  'My phone battery and my energy level have the same graph by 4 pm. 🔋😄',
  'Why was the music editor so calm? They knew when to drop the beat. 🎶😄',
  'What do you call a lazy kangaroo? A pouch potato. 🦘😄',
  'Why did the PDF break up with the Word file? It wanted something that won’t change. 📄😄',
  'I said I’d edit for five minutes. The sun has now set twice. 😄',
  'Why did the camera break up with the tripod? It needed more support than that. 📷😄',
  'Why did the math book look sad? It had too many problems. 📚😄',
  'Every “quick call” is a 45-minute meeting in disguise. 😄',
  'Why did the cookie go to the doctor? It was feeling crummy. 🍪😄',
  'Why do bees hum? They don’t know the words. 🐝😄',
  'I named my Wi-Fi “Loading…” so my neighbours keep waiting. 📶😄',
  'Why did the thumbnail go to therapy? It felt too small for the video. 😄',
  'How do you organise a space party? You planet. 🪐😄',
  'Why did the bicycle fall over? It was two-tired. 🚲😄',
  'Mondays should come with a skip button. ⏭️😄',
  'Why don’t eggs tell jokes? They’d crack each other up. 🥚😄',
  'I asked my generator for one favour: start at first pull. It laughed. 😄',
  'What did one wall say to the other? I’ll meet you at the corner. 😄',
  'Why did the editor bring a ladder? To reach the high-res footage. 🪜😄',
];
// ---------- replies about personal facts ----------
function factReply(f, ctx, seed) {
  const first = firstOf(ctx); const v = f.val;
  if (f.nick) return pick([`Sure, I’ll call you ${v} from now on 🙂`, `${v} it is! 😄 I’ll remember that.`, `Okay, ${v}! 🙂 Noted.`], seed);
  if (f.key === 'team') return pick([`${v}! ⚽ Nice, I’ll remember you support ${v}.`, `Noted: you support ${v} ⚽ Up ${v}!`], seed);
  if (f.key === 'birthday') return pick([`Your birthday is ${/^(next|this|on)\b/i.test(v) ? v : 'on ' + v}? 🎂 I’ll remember that! Happy early birthday, ${first}.`, `Noted 🎂 Birthday ${/^(next|this|on)\b/i.test(v) ? v : 'on ' + v}. Any plans to celebrate?`], seed);
  if (f.key === 'live') return pick([`${v}, nice! 🏠 I’ll remember that.`, `Got it, you live in ${v} 🏠 How is the area?`], seed);
  if (f.key === 'from') return pick([`${v}! Nice 🙂 I’ll remember you’re from ${v}.`, `Oh, ${v} 🙂 Noted!`], seed);
  if (/^name:/.test(f.key)) return pick([`${v} is a lovely name 💛 I’ll remember your ${f.rel} is ${v}.`, `Aww, ${v} 💛 Noted. How is ${v} doing?`], seed);
  if (f.key === 'learning') return pick([`Learning ${v}, that’s great! 📚 I’ll remember. How is it going?`, `Nice, ${v}! 📚 That will help your work a lot. Noted.`], seed);
  if (f.event) return pick([`Oh nice, ${f.rel === 'me' ? 'your ' + f.what : `your ${f.rel}'s ${f.what}`} is ${/^(next|this|tomorrow|today|soon)\b/i.test(v) ? v : 'on ' + v}! 🎉 I’ll remember that.`, `Noted 🎉 ${f.rel === 'me' ? 'Your ' + f.what : `Your ${f.rel}'s ${f.what}`}: ${v}. ${f.rel === 'me' ? 'Good luck!' : 'Congratulations to them!'}`], seed);
  if (f.key === 'car') return pick([`A ${v}, nice 🚗 I’ll remember that.`, `Cool, a ${v} 🚗 Noted!`], seed);
  if (f.key === 'age') return pick([`${v}, noted 🙂 Young and talented!`, `Got it, ${v} 🙂 I’ll remember.`], seed);
  if (/^fav:/.test(f.key)) return pick([`${cap(v)}! 😄 Good choice. I’ll remember that.`, `Noted: ${f.label} is ${v} 🙂 Nice!`], seed);
  return `Noted, I’ll remember that 🙂`;
}
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
function factsFrom(ctx, hist) {
  // the long memory first, then anything told in the last few messages (when there is no memory)
  const out = {}; const m = ctx && ctx.mem ? Mem.norm(ctx.mem) : null;
  if (m) Object.entries(m.facts).forEach(([k, x]) => { out[k] = { val: x.v, label: x.l, at: x.at }; });
  (hist || []).filter((h) => h.from === 'me').forEach((h, i) => { const f = Mem.readFact(h.text); if (f && !f.nick) out[f.key] = { val: f.val, label: f.label, at: Infinity - 1000 + i }; });
  return out;
}
function recallReply(ask, ctx, hist, seed) {
  const first = firstOf(ctx); const F = factsFrom(ctx, hist); const m = ctx && ctx.mem ? Mem.norm(ctx.mem) : null;
  if (ask.all) {
    const lines = Object.entries(F).map(([k, x]) => describe(k, x)).filter(Boolean);
    if (m && m.nick) lines.unshift(`you like to be called ${m.nick}`);
    if (!lines.length) return { text: `You haven’t told me much about yourself yet, ${first} 🙂 I only remember what you choose to share, and you can say “forget that” any time.`, talk: 'memory-fact' };
    return { text: `Here’s what I remember, ${first} 🙂\n\n${lines.slice(-10).map((x) => '• ' + cap(x)).join('\n')}\n\nYou can say “forget that” or “forget everything” any time.`, talk: 'memory-fact' };
  }
  if (ask.key === 'myname') return { text: m && m.nick ? `You’re ${String((ctx && ctx._realName) || ctx.name || '').trim() || first}, and you like to be called ${m.nick} 🙂` : `You’re ${String((ctx && ctx.name) || first)} 🙂`, talk: 'memory-fact' };
  if (ask.when) {
    const w = ask.when.toLowerCase(); const hits = Object.entries(F).filter(([k, x]) => (/^event:/.test(k) || k === 'birthday') && String(x.val).toLowerCase().includes(w.replace(/^this /, '')));
    if (hits.length) return { text: hits.map(([k, x]) => cap(describe(k, x))).join('. ') + (hits.length ? ' 🎉' : ''), talk: 'memory-fact' };
    return { text: `I don’t think you told me about anything on ${cap(ask.when)}, ${first} 🙂 What’s happening?`, talk: 'memory-fact' };
  }
  const keys = [ask.key, ...(ask.alt || [])]; let hit = keys.map((k) => F[k] && [k, F[k]]).find(Boolean);
  if (!hit && ask.event && ask.anyRel) hit = Object.entries(F).find(([k]) => k.startsWith('event:') && k.endsWith(':' + ask.what));
  if (!hit && ask.event && ask.anyRel) return { text: `I don’t think you’ve told me when the ${ask.what} is yet 🙂 When is it?`, talk: 'memory-fact' };
  if (!hit && ask.event) hit = Object.entries(F).find(([k]) => k.startsWith('event:' + ask.rel + ':') && (!ask.what || k.includes(ask.what.split(' ')[0])));
  if (!hit && ask.event) hit = Object.entries(F).find(([k]) => k.startsWith('event:' + ask.rel + ':'));
  if (!hit && /^fav:/.test(ask.key || '')) hit = Object.entries(F).find(([k]) => k.startsWith('fav:') && k.includes(ask.key.slice(4)));
  if (hit) { const d = describe(hit[0], hit[1]); return { text: pick([`${cap(d)} 🙂`, `Of course I remember: ${d} 🙂`, `Yes! ${cap(d)} 😄`], seed), talk: 'memory-fact' }; }
  const what = { team: 'which team you support', birthday: 'when your birthday is', live: 'where you live', from: 'where you’re from', learning: 'what you’re learning', car: 'what car you drive', age: 'how old you are' }[ask.key] || (ask.rel && /^name:/.test(ask.key) ? `your ${ask.rel}’s name` : ask.event ? (ask.rel === 'me' ? `about your ${ask.what}` : `about your ${ask.rel}’s ${ask.what || 'plans'}`) : /^fav:/.test(ask.key || '') ? `your favourite ${ask.key.slice(4)}` : 'that');
  return { text: `Hmm, I don’t think you’ve told me ${what} yet, ${first} 🙂 Tell me and I’ll remember.`, talk: 'memory-fact' };
}
function describe(k, x) {
  const v = x.val;
  if (k === 'team') return `you support ${v} ⚽`;
  if (k === 'birthday') return `your birthday is ${/^(next|this|on|tomorrow|today)\b/i.test(v) ? v : 'on ' + v} 🎂`;
  if (k === 'live') return `you live in ${v}`;
  if (k === 'from') return `you’re from ${v}`;
  if (/^name:/.test(k)) return `your ${k.slice(5)} is called ${v}`;
  if (k === 'learning') return `you’re learning ${v}`;
  if (k === 'car') return `you drive a ${v}`;
  if (k === 'age') return `you’re ${v}`;
  if (/^event:/.test(k)) { const [, rel, what] = k.split(':'); return `${rel === 'me' ? 'your ' + what : `your ${rel}’s ${what}`} is ${/^(next|this|tomorrow|today|soon|in)\b/i.test(v) ? v : 'on ' + v}`; }
  if (/^fav:/.test(k)) { const w = k.slice(4); const lab = { watch: 'you love watching', play: 'you love playing', music: 'you love listening to', book: 'you love reading' }[w]; return lab ? `${lab} ${v}` : `your favourite ${w} is ${v}`; }
  return x.label ? `${x.label}: ${v}` : '';
}
function forgetReply(fg, ctx, hist) {
  const first = firstOf(ctx); const m = ctx && ctx.mem ? Mem.norm(ctx.mem) : { facts: {}, nick: '' };
  if (fg.all) return { text: `Done, ${first}. I’ve forgotten everything you told me about yourself. 🙂`, talk: 'memory-fact', forget: { all: true } };
  if (fg.last) { const lastFact = [...(hist || [])].reverse().find((h) => h.from === 'me' && Mem.readFact(h.text)); const f = lastFact ? Mem.readFact(lastFact.text) : null; const k = f ? (f.nick ? 'nick' : f.key) : Object.entries(m.facts).sort((a, b) => b[1].at - a[1].at).map((e) => e[0])[0];
    return k ? { text: `Okay, forgotten 🙂`, talk: 'memory-fact', forget: { keys: [k] } } : { text: `There’s nothing to forget, ${first} 🙂`, talk: 'memory-fact' }; }
  const w = fg.word.toLowerCase().replace(/'s$/, ''); const keys = Object.keys(m.facts).filter((k) => k.toLowerCase().includes(w.split(' ')[0]) || (m.facts[k].l || '').toLowerCase().includes(w)); if (/nick|name/.test(w) && m.nick) keys.push('nick');
  return keys.length ? { text: `Okay, I’ve forgotten that 🙂`, talk: 'memory-fact', forget: { keys } } : { text: `I don’t have anything saved about your ${w}, ${first} 🙂`, talk: 'memory-fact' };
}
// ---------- "what have we talked about today?" ----------
const SUMMARY = /\b(what (have|did|had) we (been )?(talk(ed|ing)?|discuss(ed|ing)?|chat(ted|ting)?|cover(ed)?) (about )?(today|so far)?|sum(mari[sz]e| up) (our|the|this|today'?s) (chat|conversation|talk)|summari[sz]e (our|the|this) (chat|conversation)( for me)?|(give me )?a summary of (our|the|this|today'?s) (chat|conversation)|remind me what we (discussed|talked about|covered)|what did we discuss|what have we covered)\b/i;
function summaryReply(ctx, hist, now) {
  const first = firstOf(ctx); const m = ctx && ctx.mem ? Mem.norm(ctx.mem) : null; const day = 16 * 3600e3;
  const topics = m ? [...new Set(m.topics.filter((x) => now - x.at < day).map((x) => (TOPIC_BY[x.k] || {}).label || x.k))] : [...new Set((hist || []).filter((h) => h.from === 'me').map((h) => detectTopic(h.text)).filter(Boolean).map((k) => TOPIC_BY[k].label))];
  const asked = m ? [...new Set(m.asked.filter((x) => now - x.at < day).map((x) => x.q))].slice(-4) : [...new Set((hist || []).filter((h) => h.from === 'ai' && h.asked).map((h) => h.asked))].slice(-4);
  const facts = m ? Object.entries(m.facts).filter(([, x]) => now - x.at < day).map(([k, x]) => describe(k, { val: x.v, label: x.l })).slice(-3) : [];
  const jokes = m ? m.jokes.length : 0;
  const lines = [];
  if (topics.length) lines.push(`We chatted about ${list(topics.slice(-6))}`);
  if (asked.length) lines.push(`You asked me: ${asked.map((x) => '“' + clip(x, 50) + '”').join(', ')}`);
  if (facts.length) lines.push(`You told me ${list(facts)}`);
  if (jokes) lines.push(`And I told you ${jokes > 1 ? 'a few jokes' : 'a joke'} 😄`);
  if (!lines.length) return { text: `We’ve only just started, ${first} 🙂 What would you like to talk about?`, talk: 'summary' };
  return { text: `Here’s our chat today, ${first}:\n\n${lines.map((x) => '• ' + x).join('\n')}`, talk: 'summary' };
}
const list = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// ---------- the parts called from team-ai-meaning ----------
// early: facts, recall, forget, summary, and follow-ups on the topic we were just on. Before any other reading.
function early(q, ctx, now, hist) {
  const raw = (ctx && ctx._raw) || q; const t = norm(q); const seed = q + '|' + Math.floor((now || 0) / 60000) + '|' + (hist || []).length + (ctx && ctx._seed ? '|' + ctx._seed : '');
  if (WORKY.test(t) && !/\b(my (wife|husband|son|daughter|kids?)|birthday|favou?rite)\b/.test(t)) return null;
  const fg = Mem.forgetWhat(q); if (fg) return forgetReply(fg, ctx, hist);
  const ask = Mem.askFact(q); if (ask) return recallReply(ask, ctx, hist, seed);
  if (SUMMARY.test(t)) return summaryReply(ctx, hist, now || Date.now());
  const f = Mem.readFact(raw, q); if (f) return { text: factReply(f, f.nick ? { ...ctx, name: f.val } : ctx, seed), talk: 'fact', remember: f };
  return follow(q, ctx, now, hist, seed);
}
function lastTopicOf(ctx, hist, now) {
  const m = ctx && ctx.mem ? Mem.norm(ctx.mem) : null;
  if (m && m.lastTopic && now - m.lastTopic.at < 15 * 60000) return m.lastTopic.k;
  const lastMe = [...(hist || [])].reverse().filter((h) => h.from === 'me').slice(0, 2);
  for (const h of lastMe) { const k = detectTopic(h.text); if (k) return k; }
  return null;
}
function follow(q, ctx, now, hist, seed) {
  const isR = REALLY.test(q), isW = WHY.test(q), isA = ABOUT.test(q); if (!isR && !isW && !isA) return null;
  const lastAi = [...(hist || [])].reverse().find((h) => h.from === 'ai'); if (!lastAi) return null;
  const k = lastTopicOf(ctx, hist, now); const T = k && TOPIC_BY[k]; const first = firstOf(ctx);
  if (T) {
    if (isA) return { text: pick(T.me, seed), talk: 'topic-follow', topic: k };
    if (isW) return { text: pick(T.why, seed), talk: 'topic-follow', topic: k };
    // after bad news ("I am not feeling well" → sorry...), "is that so?" gets a gentle answer, not a laugh
    if (/sorry|😔|😩|🤒|pity|rough|hard|tough|rest|hope/i.test(String(lastAi.text || ''))) return { text: pick([`Yes 💛 I hope it gets better soon, ${first}.`, `I mean it 💛 Take care of yourself, ${first}.`, `Yes, really 💛 Go easy on yourself today.`], seed), talk: 'topic-follow', topic: k };
    return { text: pick([`Yes, really 😄 ${pick(T.mid, seed)}`, `For real 😄 ${pick(T.why, seed)}`], seed), talk: 'topic-follow', topic: k };
  }
  // no topic: answer about the last everyday reply
  const lt = String(lastAi.text || '');
  if (isA) return { text: pick([`I’m doing well, thanks for asking, ${first}! 😊`, `All good on my side 😊 Always happy to chat.`, `I’m great, thank you 😊 Just here helping the team.`], seed), talk: 'topic-follow' };
  if (/😄/.test(lt) && /\?/.test(lt) === false && /joke|here you go|one more|another/i.test(lt + ' ' + lastOf(hist, 'me'))) return { text: isW ? pick(['Because it’s a joke 😄 Not every joke needs a reason!', 'Haha, don’t think too hard about it 😄'], seed) : pick(['Yes, really 😄 Want another one?', 'For real 😄'], seed), talk: 'topic-follow' };
  if (lastAi.asked || /Video \d|due|client|plan/i.test(lt)) return null; // a work answer: let the work side handle "why?"
  return { text: isW ? pick([`Just how I see it, ${first} 🙂 What do you think?`, `Good question 😄 I just say what I notice. What’s your take?`], seed) : pick([`Yes, really 🙂`, `Really 😄`, `For real 🙂`], seed), talk: 'topic-follow' };
}
function lastOf(hist, from) { const l = (hist || []).filter((h) => h.from === from); const x = l[l.length - 1]; return x ? x.text : ''; }
// topic: an everyday topic statement or question ("Lagos traffic will kill me", "did you watch the match")
// a client or brand name in the message ("Afro Beats Studio", "Okra & Pepper Kitchen") means work, not music or food talk
function namesClient(q, ctx) {
  const t = ' ' + String(q || '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ') + ' ';
  const names = [...((ctx && ctx.clients) || []).flatMap((c) => [c.name, c.brand && c.brand.name]), ...((ctx && ctx.tasks) || []).map((x) => x.client)];
  return names.some((n) => { const k = String(n || '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim(); return k.length > 3 && t.includes(' ' + k + ' '); });
}
function topic(q, ctx, now, hist) {
  if (namesClient(q, ctx)) return null;
  const k = detectTopic(q); if (!k) return null; const t0 = norm(q);
  if (NEEDY.test(t0)) return null;
  // leaving or coming back ("off to the mosque, back soon"): the busy / away side answers
  if (/\b(off to|going to|heading to|on my way to|i'?m going|i am going|stepping out|back soon|be back|brb|will be back|back in|signing off|logging off|singing off)\b/.test(t0) && !PAST.test(t0)) return null;
  if (/^\s*(i'?m|i am|im|am|just|i just got|i'?ve just got|i have just got) back( home| now)? from\b/.test(t0) && t0.split(/\s+/).length <= 8) return null;
  // the light / phone / generator is off right now, or they are sick: that can hold up work, so the work side answers
  if (['power', 'phone'].includes(k) && /\b(off|out|down|gone|not working|spoilt|spoiled|broke|broken|dead|died|cracked|stolen|lost|no light|took light|since)\b/.test(t0) && !PAST.test(t0)) return null;
  if (k === 'health' && /\b(sick|ill|malaria|typhoid|hospital|admitted|fever|surgery)\b/.test(t0) && !PAST.test(t0)) return null;
  const T = TOPIC_BY[k]; const t = norm(q); const seed = q + '|' + Math.floor((now || 0) / 60000) + '|' + (hist || []).length + (ctx && ctx._seed ? '|' + ctx._seed : '');
  const asksAi = ASKS_AI.test(String(q).trim()) || /\b(you|u)\b.*\?/.test(t);
  const tn = t.replace(/\b(not bad|no wahala|can'?t wait|cannot wait|cant wait|looking forward)\b/g, ' '); const neg = NEG.test(tn); const pos = (POS.test(t) || /\b(can'?t wait|cannot wait|cant wait|looking forward)\b/.test(t)) && !neg;
  const ahead = /\b(can'?t wait|cannot wait|cant wait|looking forward)\b/.test(t) && !neg;
  const SOON = { weekend: ['Same here 🙌 The weekend is almost here. Any plans?', 'Almost there 😄 Hope you get a proper rest. What’s the plan?', 'I hear you 🙌 A good weekend is coming. Rest well when it comes!'] };
  const list0 = asksAi && T.ask ? T.ask : ahead && SOON[k] ? SOON[k] : neg ? T.neg : pos ? T.pos : T.mid;
  const mw = ((T.rx.exec(t) || [''])[0] || '').trim(); const w = (/^(family|famliy|faimly|famly|fmaily|familly)$/.test(mw) ? 'the family' : mw.replace(/^my /, 'your ')) || (TOPIC_BY[k].label); const W = w.replace(/^./, (c) => c.toUpperCase());
  // only echo the word back when it is a short thing ("the match", "your son"), not a phrase like "drink more water"
  const okW = mw.split(/\s+/).length <= 2 || /^(my|your|the) \w+$/.test(mw); const list1 = okW ? list0 : (list0.filter((x) => !/\{w\}|\{W\}/.test(x)).length ? list0.filter((x) => !/\{w\}|\{W\}/.test(x)) : list0);
  return { text: pick(list1, seed).replace(/\{w\}/g, w).replace(/\{W\}/g, W), talk: 'topic', topic: k };
}
// generic: an everyday statement with no topic and no work in it ("I finally fixed my sink", "my neighbour is loud")
const FIRST_PERSON = /^\s*(i|i'm|im|i've|i'd|i'll|my|we|we're|our|today|yesterday|last night|this morning|guess what|so|omo|chai|wow|haha|lol)\b/i;
function generic(q, ctx, now, hist) {
  if (namesClient(q, ctx)) return null;
  const t = norm(q); if (WORKY.test(t) || NEEDY.test(t)) return null; const raw = String(q || '').trim(); const first = firstOf(ctx);
  const seed = q + '|' + Math.floor((now || 0) / 60000) + '|' + (hist || []).length; const words = raw.split(/\s+/).length;
  if (words < 2 || words > 40) return null;
  let m;
  if ((m = t.match(/^\s*do (you|u) (like|love|enjoy|watch|play|know|eat|drink|sleep|dance|sing|cook|read) ([^?]{2,40})/))) return { text: pick([`I’m an AI, so I don’t really ${m[2]} things myself 😄 But tell me, what do you like about ${clip(m[3].trim(), 30)}?`, `Not really, I’m just an AI 😄 But I’m curious: what about you and ${clip(m[3].trim(), 30)}?`], seed), talk: 'generic' };
  if ((m = t.match(/^\s*what do (you|u) think (about|of) ([^?]{2,40})/))) return { text: pick([`I don’t have strong opinions, I’m an AI 🙂 But I’d love to hear yours. What do you think about ${clip(m[3].trim(), 30)}?`, `Hmm, good question 🙂 What’s your own take on ${clip(m[3].trim(), 30)}?`], seed), talk: 'generic' };
  if ((m = t.match(/^\s*have (you|u) (ever )?(been|seen|tried|heard|watched|played|eaten|visited)\b/))) return { text: pick([`I’m an AI, so I haven’t 😄 Have you? Tell me about it.`, `Not me, I live inside the app 😄 What about you?`], seed), talk: 'generic' };
  if (/\?\s*$/.test(raw) || /^\s*(what|when|where|who|how|which|can|could|should|is|are|will|would|do|does|did)\b/i.test(raw)) return null;
  if (!FIRST_PERSON.test(raw) && words < 4) return null;
  const tn = t.replace(/\b(not bad|no wahala|can'?t wait|cannot wait|cant wait|looking forward)\b/g, ' '); const neg = NEG.test(tn); const pos = (POS.test(t) || /\b(can'?t wait|cannot wait|cant wait|looking forward)\b/.test(t)) && !neg;
  const text = neg ? pick([`Oh no, sorry to hear that, ${first} 😔 Want to tell me more?`, `Ah, that’s not nice 😔 Hope it gets better soon.`, `Sorry about that, ${first}. That sounds frustrating 😔`, `That’s tough 😔 I’m here if you want to talk about it.`], seed)
    : pos ? pick([`That’s great, ${first}! 😄 Tell me more.`, `Nice one! 🙌 How do you feel about it?`, `Love to hear that 😄`, `Wow, that’s nice 🙌`], seed)
      : pick([`Oh okay, ${first} 🙂 How did that go?`, `Interesting 🙂 Tell me more.`, `I see 🙂 And how do you feel about it?`, `Ah, okay 🙂 What happened next?`], seed);
  return { text, talk: 'generic' };
}
function lead(tp, q) {
  const T = TOPIC_BY[tp.topic]; if (!T) return ''; const mw = ((T.rx.exec(norm(q)) || [''])[0] || '').trim(); if (!mw) return '';
  const w = /^my /.test(mw) ? mw.replace(/^my /, 'your ') : /^(the|a|an|your) /.test(mw) ? mw : 'the ' + mw;
  return 'Ah, ' + w + ' 😅 ';
}
module.exports = { lead, TOPICS, detectTopic, early, topic, generic, follow, summaryReply, recallReply, factReply, JOKES2, WORKY, SUMMARY };
