'use strict';
// Task 49 (round 4): everyday GIST that hangs together. A worker chats the way people chat: opens a topic, adds details
// that don't repeat the topic word ("I was so shaken"), asks what the AI thinks ("what would you do?"), reacts
// ("lol", "e no easy", "see answer 😂"), then drifts ("speaking of that...", "ehen,", "abeg,") to the next topic.
// This module keeps the thread: it knows the topic of the last few messages, answers questions about THAT topic as
// itself, reacts like a person, answers "where were we?", and steps aside for work, facts, greetings and anything serious.
// gist(q, fx, ctx, now, hist) -> reply | null      (q = as typed, fx = after text-fix)

let Talk = null; const talk = () => Talk || (Talk = require('./team-ai-talk.js'));
let Tp = null; const tp = () => Tp || (Tp = require('./team-ai-topics.js'));
let Mem = null; const mm = () => { if (Mem === null) { try { Mem = require('./team-ai-memory.js'); } catch (_) { Mem = false; } } return Mem || null; };

// ---------- the topics ----------
// rx: words that put a message on this topic; label: how it is named in "where were we?"
// pos / neg / mid: replies to news; plan: replies to "I will / I want to / maybe I..."; ask: [question pattern, answers];
// me: answers to a question about the AI itself or "what do you think?" with no better match
const G = {
  traffic: { label: 'the traffic', rx: /\b(traffic|go-?slow|hold-?up|danfo|keke|okada|brt|bus(es)?|bus stop|conductor|third mainland|bridge|commut\w*|uber|bolt|taxi|cab|fare|trek\w*|road|roads|junction|lane|drive|driving|driver|park(ed)? (my|the) car|car|transport)\b/,
    pos: ['Free road is a blessing 😄 Enjoy it while it lasts, {n}.', 'No traffic? That one na miracle 🙌 Use the extra time well.', 'Lol, a smooth journey is the best way to start the day 🚗', 'Nice! When the road is free, the whole day feels lighter 😄'],
    neg: ['Lagos traffic ehn 😩 Sorry, {n}. That alone can drain you before work starts.', 'Omo, that road wahala is too much 😔 Hope you at least got a seat.', 'Sorry o 😩 Hours on the road is serious stress. Drink water and settle in.', 'That traffic is wicked 😅 Na only patience we dey use survive am.', 'Chai, the road was not smiling today 😩 Well done for reaching.', 'Sorry, {n} 😔 That kind of journey tires the body. Take five minutes before you start.'],
    mid: ['Ah, the daily journey 😅 Every day on that road is a new story.', 'The road always has gist 😂 What happened after?', 'Na Lagos traffic be that 😄 Something new on the road every morning.', 'Haha, the bus stop and the road are a whole movie 😂', 'That traffic gist sounds familiar 😅 Everybody has one.'],
    plan: ['That could work 👍 Leaving earlier beats sitting in traffic.', 'Try it and see 🚌 Sometimes the BRT is calmer than the road.', 'Good idea, {n} 👍 Anything that cuts the traffic time is worth a try.', 'Smart 🙂 Test the new route for a week and see if the traffic is better.'],
    ask: [[/\b(buy a car|get a car|own a car|my own car|a car)\b/, ['I think a car helps if you can afford fuel and maintenance 🚗 But Lagos traffic will still find you 😅', 'I’d say get one if the commute is killing you, but count fuel, repairs and parking first 🚗']], [/\b(ever|better|improve|change)\b/, ['Honestly? I think it gets better slowly, with more BRT lanes and the rail, but not overnight 😅 For now, leaving early is the best weapon against traffic.', 'I hope so 🙏 The rail lines should help, but Lagos traffic has deep roots. Small wins first.']],
      [/\b(what would you|if you were me|what should i|should i)\b/, ['If I were you, I’d try leaving 30 minutes earlier for a week, and test the BRT once. Then keep whichever route is calmer 🙂', 'Me? I’d listen to a podcast or music on the road so the traffic time isn’t wasted, and leave a bit earlier 🎧']],
      [/\b(danfo|keke|okada)\b/, ['Of course I know danfo 😂 Yellow bus, conductor hanging by the door, "Oshodi oya!" Lagos no dey carry last.', 'Danfo is a whole experience 😄 I know it well, even if I’ve never sat in one.']],
      [/\b(car|buy)\b/, ['A car helps with comfort, but the traffic is the same 😅 I’d count fuel and maintenance first before buying one.', 'I think a car is worth it only if the money for fuel and repairs is there. Otherwise BRT plus Bolt is cheaper 🚗']],
      [/\b(survive|cope|manage)\b/, ['I think people survive it with music, podcasts, sleep on the bus, and plenty patience 😅 And by leaving very early.', 'Patience and headphones 🎧 That’s how I see most people handle the traffic.']]],
    me: ['Me? I don’t sit in traffic, I live in the server 😄 But I’d hate it too.', 'I’m an AI, so I skip the traffic 😅 But I think nobody should spend three hours on the road.', 'I don’t commute, but if I did, I’d take the BRT and listen to music the whole way 🎧'] },
  weather: { label: 'the weather', rx: /\b((too|so|very) hot|sun is (too |so |very )?hot|the sun|rain\w*|sunny|sun|hot|heat|cold|weather|harmattan|flood\w*|umbrella|dust\w*|breeze|cloud\w*|wind\w*|thunder|drizzl\w*|humid\w*|sweat\w*|chilly|freez\w*)\b/,
    pos: ['That weather sounds lovely 😌 Perfect for work, or for sleep 😄', 'Nice, cool weather is a gift 🌤️ Enjoy it, {n}.', 'Lol, this kind of weather makes everyone happy 😄'],
    neg: ['This weather is not smiling 😩 Stay dry and drink water, {n}.', 'Omo, that heat is serious 🥵 Drink plenty water today.', 'Harmattan wahala 😅 Use lip balm and cream, and drink water.', 'Sorry o 😔 Rain and flood together is the worst combo. Hope you got home safe.', 'That weather can mess up the whole day 😩 Take it easy.', 'The rain in this city has no mercy 😅 Hope you didn’t get soaked.'],
    mid: ['The weather is doing anyhow these days 😄 One minute sun, next minute rain.', 'Ah, weather gist 😅 It changes every hour here.', 'Haha, Lagos weather and its mood swings 🌦️', 'The weather really decides how the day goes 😄'],
    plan: ['Good idea 👍 An umbrella in the bag saves a lot of stress in this rain.', 'Smart, {n} ☂️ Better to be ready for any weather.', 'That’s wise 🙂 The weather here can change without warning.'],
    ask: [[/\b(where you are|your side|there)\b/, ['Where I am is a server room, so it’s always cool 😄 No rain, no harmattan. I envy nobody 😂', 'My weather is always the same: a cool server room, no rain or sun 😄 How is the weather on your side?']],
      [/\b(harmattan|lips?|skin|dry)\b/, ['For harmattan, I’d say lip balm, shea butter, plenty water and a scarf for the dust 🧣', 'I think the trick is water, Vaseline or shea butter, and keeping the nose and lips moist in this dry weather 🙂']],
      [/\b(flood|rain|umbrella)\b/, ['I think it’s best to leave early or wait it out when the rain is heavy, and avoid flooded roads 🙏', 'I’d keep a small umbrella and a nylon for the phone in the bag in this rainy season ☂️']],
      [/\b(prefer|like|better|hot or cold|rain or sun)\b/, ['If I could choose, I think I’d like cool rainy mornings 🌧️ Perfect for focus.', 'I’d pick harmattan mornings: cool, calm, small dust 😄']]],
    me: ['Me? I don’t feel the weather, I’m an AI 😄 But I think cool weather makes people kinder.', 'I can’t feel rain, but I hear it’s great for sleep 😄', 'I’m always indoors 😄 But I think this rainy season is serious this year.'] },
  power: { label: 'light (NEPA)', rx: /\b(nepa|phcn|disco|(no|the) light|light (came|went|has come|has gone|is back|don come|don go|comes|goes|for (just )?\w+ hours?)|light|power|electricity|generator|gen|fuel|petrol|diesel|solar|inverter|prepaid|meter|band a|tariff|blackout|power outage|outage|candle|rechargeable|lantern)\b/,
    pos: ['Light don come! 😄 Charge everything while it lasts, {n}.', 'Steady light is a blessing 🙌 Enjoy it.', 'Nice! Good light makes everything easier 💡'],
    neg: ['NEPA wahala again 😩 Sorry, {n}. Hope your power bank is full.', 'No light is stressful 😔 Hope the generator has fuel.', 'Omo, that light situation is serious 😩 Charge your phone and laptop anytime it comes.', 'Sorry o 😔 The light bill and no light together is pain.', 'That power situation is bad 😩 Fuel is costly too.'],
    mid: ['Light gist is everybody’s gist 😅 The generator and NEPA are always fighting.', 'Ah, NEPA and their timetable 😂', 'Light in this country is a whole topic 😅', 'The power issue never finishes 😄 What happened next?'],
    plan: ['Solar is a good plan 👍 It costs upfront but saves fuel money later.', 'Good idea 🔋 An inverter or a big power bank helps a lot with light issues.', 'That makes sense, {n} 💡 Anything to beat the light wahala.'],
    ask: [[/\b(solar|inverter)\b/, ['I think solar is worth it if you can afford the setup. It saves fuel money and noise in the long run ☀️ Start small: panels for phone, laptop and fan.', 'I’d say an inverter with a solar panel is the best long-term fix for light. Ask someone who has one about the battery life first 🔋']],
      [/\b(generator|gen|fuel|petrol)\b/, ['I think the generator is good for emergencies, but fuel is now too costly to run it all day ⛽ Use it only for the important hours.', 'I’d keep the generator for work hours and use a rechargeable fan at night to save fuel 💡']],
      [/\b(ever|better|fix|improve|stable)\b/, ['I hope the power situation improves 🙏 Some areas now get better light on band A, but it’s still not steady everywhere.', 'I think the light situation will get better slowly, but for now, a backup is a must 🔋']],
      [/\b(how do you|you)\b/, ['Me? I run on servers with steady power 😄 I’m lucky. I feel for you all.', 'I never see NEPA 😂 The server has backup power. But I know the struggle is real.']]],
    me: ['Me? My server never takes light 😄 I’m lucky.', 'I’m an AI, I don’t need a generator 😂 But I know light issues are real stress.', 'I don’t feel the power cuts, but I think steady light would change everything here 💡'] },
  prices: { label: 'market prices', rx: /\b(like gold|price|prices|pricey|expensive|costly|cost|naira|dollar|inflation|afford\w*|cheap|market|tomato(es)?|bag of rice|garri|onions?|yam|pepper|beans|bread|fuel price|rent|landlord|everything is costly|20k|\d+k)\b/,
    pos: ['Nice, a good bargain 😄 A fair price is a win in this market.', 'Haha, a cheap price these days is a blessing 🙌', 'You found a fair price? Share the market 😄'],
    neg: ['Prices are crazy now 😩 Sorry, {n}. Everybody is feeling it.', 'Omo, the market is no joke these days 😔 Money just disappears.', 'That price is wicked 😩 Everything is costly now.', 'Sorry o 😔 With 20k you can barely buy anything in the market now.', 'This economy and these prices are testing everyone 😩 You’re not alone.', 'The prices are going up every week 😔 E no easy.'],
    mid: ['Market gist is always shocking 😅 Every week a new price.', 'Ah, the prices in the market 😄 Na so we see am.', 'The cost of things is everybody’s gist now 😅', 'Haha, going to the market now requires prayer 🙏😄'],
    plan: ['Cooking at home is smart 👍 It really saves money with these prices.', 'Good plan, {n} 🙂 Buying in bulk with friends also cuts the cost.', 'Nice idea 👍 Every small saving helps with these prices.'],
    ask: [[/\b(cop(e|ing)|surviv\w*|manag\w*)\b/, ['I think people are coping by cutting extras, cooking at home, buying in bulk with friends, and side hustles 😔 These prices are tough for everyone.', 'Honestly, I think many people are just adjusting: smaller portions, cheaper brands, and more side hustles. The prices are hard.']],
      [/\b(come down|reduce|better|stop|ever)\b/, ['I hope prices come down 🙏 I think it depends on the naira and fuel, so it may take time.', 'I’m not sure, but I think things will settle a bit when the naira steadies. Until then, plan your budget well.']],
      [/\b(save|cut|what should|what can|tips?)\b/, ['I’d say: make a market list, buy in bulk with friends, cook at home, and compare prices before buying 🛒', 'I think a simple budget helps: food first, transport next, then the rest 🙂']]],
    me: ['Me? I don’t buy anything 😄 But I hear the market prices every day from the team.', 'I don’t shop, I’m an AI 😅 But I think these prices are hurting everyone.', 'I can’t go to the market, but I know the prices are crazy now 😔'] },
  money: { label: 'saving money', rx: /\b(sav(e|ing|ings)|ajo|esusu|thrift|side ?hustle|hustle|business|invest\w*|piggyvest|cowrywise|crypto|bitcoin|stocks?|income|spend\w*|budget\w*|money|broke|loan|debt|owe|sell\w*|gigs?|freelanc\w*|salary|\d+ ?k|contribut\w*|put \d+\w*)\b/,
    pos: ['Nice one, {n}! 💰 Saving is hard, so well done.', 'That’s smart 👍 A side income is a good cushion.', 'Love that 😄 Money plans are the best plans.'],
    neg: ['Omo, money matter no easy 😔 Sorry, {n}.', 'Sorry o 😩 Money finishing before month end is too common now.', 'That money stress is real 😔 Take it one step at a time.', 'E no easy to save with these prices 😩'],
    mid: ['Money gist 💰 Everybody is looking for extra income now.', 'Ah, a side hustle 😄 Many people are doing one these days.', 'Saving money is a whole discipline 😅', 'Money talk is serious talk 😄 Tell me more.'],
    plan: ['That’s a good plan 👍 Saving first, then spending, works well.', 'Nice idea, {n} 💰 Start small with the money and grow it.', 'Good one 👍 Design gigs on the side can bring real money.', 'Smart 🙂 Talk to someone who has done the business before you put money in.'],
    ask: [[/\b(save|saving)\b/, ['I think the best way to save is to move the money on payday before you spend anything, even 10%. An ajo or a savings app helps 💰', 'I’d say pay yourself first: on salary day, put a fixed amount aside, then spend the rest 🙂']],
      [/\b(ajo|esusu|thrift)\b/, ['I think ajo is a good idea if the people are trusted 🙂 It forces you to save. Just know who is holding the money.', 'I think ajo works for many people 💰 Pick a small, honest group and a clear order of collection.']],
      [/\b(side ?hustle|business|sell|gigs?|freelanc)\b/, ['I think a side hustle is a good idea, as long as it doesn’t eat your rest or your main work 🙂 Start small and test it.', 'I’d say yes to a side hustle that uses your skills, like design or editing gigs. Keep it outside work hours 👍']],
      [/\b(invest|crypto|bitcoin|stocks?)\b/, ['I think investing is good, but only with money you can afford to lose, and after you have some savings 🙂 Crypto is very risky, so go slow.', 'I’m careful with crypto 😅 I’d start with safer savings first, learn, then invest small.']]],
    me: ['Me? I don’t earn salary 😄 But I think saving small every month adds up.', 'I’m an AI, so no money stress for me 😅 But I think a side hustle is smart if it doesn’t kill your rest.', 'I don’t spend money 😂 But I’d save first, then spend.'] },
  food: { label: 'food', rx: /\b(food|eat|eating|ate|eaten|hungry|hunger|jollof|fried rice|rice|amala|eba|fufu|pounded yam|semo|suya|beans|plantain|dodo|chicken|soup|egusi|efo|ogbono|okra|stew|pepper ?soup|cook\w*|chef|recipe|lunch|breakfast|dinner|restaurant|snacks?|small chops|shawarma|meat|fish|bole|moi ?moi|akara|indomie|noodles|bread|tea|garri|swallow|kitchen|portion|meal|pepper|spicy|salt|buka|mama put|pizza|burger)\b/,
    pos: ['Now I’m jealous 😋 That food sounds sweet.', 'Yum 😋 Enjoy it, {n}! Good food fixes the mood.', 'Haha, nice! 🍛 Good food is therapy.', 'That food sounds delicious 😋 You chose well.'],
    neg: ['Please eat something, {n} 🍲 Your brain needs fuel to work.', 'Ah, no food since morning? 😔 Go and find something to eat.', 'Sorry o 😩 A small portion for that price is painful.', 'That food experience was not it 😅 Sorry.', 'Garri alone can’t carry you all day 😅 Find proper food.'],
    mid: ['Food gist is my favourite gist 😋', 'Haha, food is life 🍛 What else?', 'Ah, food 😄 Everybody’s favourite topic.', 'Food talk always makes me “hungry” 😂', 'Rice is the national food 😄 Hard to cut.'],
    plan: ['Good plan 😋 Cooking your own food is healthier and cheaper.', 'Nice, {n}! 🍲 Egusi is worth learning, start with a small pot.', 'Love that 👍 Cutting down on rice small small is a good idea.', 'Go for it 🍳 Practice makes the perfect pot of soup.'],
    ask: [[/\b(goes? (well )?with|eat (it )?with|pair (it )?with)\b/, ['I’d say plantain goes well with beans, eggs or stew 😋 Dodo and beans is a classic food combo.', 'I think beans, eggs or a nice stew 😋 That food combo never fails.']], [/\b(if you could|would you eat|favou?rite|like to eat)\b/, ['If I could eat, I think I’d go for smoky party jollof with fried plantain and chicken 😋', 'Me? I’d pick amala and ewedu with assorted meat 😄 If only I had a mouth.']],
      [/\b(suggest|easy|cook|recipe|what should i (eat|cook))\b/, ['Something easy to cook? I’d say yam and egg sauce, or noodles with veggies and an egg 🍳 Quick and filling.', 'I’d try fried rice with leftover veggies, or beans and plantain 😋 Easy and cheap food.']],
      [/\b(egusi|soup|stew)\b/, ['For egusi, I think the key is to fry the egusi paste in palm oil a bit before adding stock, and don’t rush it 🍲', 'I’d say watch a good recipe video and start with a small pot of soup. Taste as you go 😋']],
      [/\b(healthy|diet|less|lose|cut)\b/, ['I think more vegetables, beans and fish, and smaller rice portions is a good start 🥗', 'I’d say don’t cut food completely, just smaller portions and more water 🙂']]],
    me: ['Me? I’m an AI, I don’t eat 😄 But I love food gist.', 'I can’t taste food 😅 But jollof sounds like the right answer.', 'I don’t eat, but I think a good plate of rice and dodo wins every time 😋'] },
  health: { label: 'your health and sleep', rx: /\b(slept|health\w*|gym|work ?out|exercis\w*|walk\w*|jog\w*|run(ning)?|steps|water bottle|drink (more )?water|sleep\w*|insomnia|awake|wak(e|ing) up at|rest|fit|fitness|weight|diet|aching|ache|sore|body|muscles?|sugar|vitamins?|doctor|checkup|check-up)\b/,
    pos: ['Love that 💪 Taking care of your health makes everything easier, {n}.', 'Well done! 🙌 Small steps every day add up.', 'That’s great 💪 Your body will thank you.', 'Nice one, {n} 😄 Keep up the healthy habits.'],
    neg: ['Sorry, {n} 😔 Poor sleep makes everything harder. Rest when you can.', 'That sounds tiring 😔 Please take it easy and rest well.', 'Sorry o 💛 Hope you feel better soon.', 'Waking up at 3am is tough 😩 Try no phone before bed so you sleep better.'],
    mid: ['Health gist 💪 Small habits make a big difference.', 'Ah, the gym life 😄 The first week is always the hardest.', 'Water and sleep fix half of the body’s problems 😄', 'Your health comes first 💛 Everything else can wait.'],
    plan: ['Good plan 💪 Three days a week is a great start.', 'Nice, {n}! Cutting sugar small small works better for your health than stopping at once 🙂', 'Smart 👍 No phone before bed really helps sleep.', 'Love it 💪 Start slow and stay steady, your body will adjust.'],
    ask: [[/\b(normal|ache|aching|sore)\b/, ['Yes, I think it’s normal for the body to ache after the first gym days 😅 It eases in a week. Stretch, drink water and rest well.', 'I’d say mild ache is normal at first 💪 But if it’s sharp pain, see a doctor.']],
      [/\b(how often|how many|how much)\b/, ['I think 3 to 4 times a week is good for exercise, and about 2 to 3 litres of water a day, more when it’s hot 💧', 'I’d say walk at least 30 minutes most days, and drink water before you feel thirsty 🙂']],
      [/\b(sleep\w*)\b/, ['For better sleep, I’d say: same bedtime every day, no phone 30 minutes before, a cool room, and less coffee in the evening 😴', 'I think a short wind-down helps: dim lights, no screens, maybe a little music 🎶 Then sleep at the same time daily.']],
      [/\b(tired|rest)\b/, ['Me? I’m an AI, I don’t get tired 😄 But I think everyone needs real rest, not just sleep.', 'I don’t get tired, but I know rest is part of good work 💛']]],
    me: ['Me? I don’t have a body to exercise 😄 But I think health comes first.', 'I’m an AI, I don’t sleep 😅 But I think you should get your 7 hours.', 'I don’t get tired, but I think rest and water fix a lot 💧'] },
  family: { label: 'your family', rx: /\b(famil\w*|youngest|eldest|oldest one|first ?born|last ?born|mum|mom|mummy|mother|dad|daddy|father|sister|brother|siblings?|kids?|child|children|son|daughter|parents?|aunt\w*|uncle|cousin|grand(ma|pa|mother|father)|niece|nephew|in-?laws?|my people at home)\b/,
    pos: ['Aww, that’s lovely 💛 Family time is precious, {n}.', 'That’s so nice 💛 Enjoy your family.', 'Love that 😄 Family is everything.'],
    neg: ['Ah, family wahala 😅 Siblings can test patience.', 'Sorry, {n} 💛 Family stress is heavy. Hope it settles soon.', 'Haha, little brothers and their demands 😂 Stay strong.', 'Sorry o 😔 Hope your family is okay.'],
    mid: ['Family gist 💛 Tell me more about them.', 'Aww, the family 😄 Always something happening.', 'Family is a whole world 💛', 'That’s family for you 😄 Love and wahala together.'],
    plan: ['That’s sweet 💛 Calling your mum back will make her day.', 'Good idea, {n} 🙂 Family time is never wasted.', 'Nice 😄 Your family will love that.'],
    ask: [[/\b(do you have|your (own )?family)\b/, ['Me? I’m an AI, so no family of my own 😄 But I like to think of the team as my family 💛', 'I don’t have a family, but I hear all the family gist 😄 Yours sounds lively.']],
      [/\b(get|buy|gift|present)\b/, ['I think a nice gift doesn’t have to be costly 🎁 For a brother or sister, maybe earphones or a game; for your mum or dad, something for the house or a nice wrapper.', 'For family, I’d say ask what they really need, then get something useful 🎁 Or a card with money, nobody says no to that 😄']],
      [/\b(cold|sick|fever|child)\b/, ['For a child with a cold, I think rest, warm fluids, and keeping them comfortable helps. If there’s fever or it lasts, see a doctor 💛', 'I’d keep the child warm and give lots of fluids. And see a doctor if it doesn’t ease in a day or two 🙏']],
      [/\b(balance|time)\b/, ['I think the trick is to protect some family time like a meeting, and switch off work when you’re with them 💛', 'I’d say small, regular time matters more than big plans: a call, a meal together with family 🙂']],
      [/\b(what should i do|what do you think|advice)\b/, ['I think talk to them calmly and listen first 💛 Family issues usually soften when people feel heard.', 'I’d say be patient and honest with them 💛 Family always finds a way back.']]],
    me: ['Me? No family, I’m an AI 😄 But I think family is everything.', 'I don’t have a family, but the team keeps me company 💛', 'I’m an AI, but if I had a family, I’d call them every day 😄'] },
  faith: { label: 'church and prayer', rx: /\b(church|god|pray\w*|sunday service|church service|service (was|is|today|on sunday)|pastor|worship|mosque|jumat|jumu'?ah|salah|faith|vigil on \w+|night vigil|vigil|choir|bible|quran|sermon|blessing|amen|fellowship|crusade|thanksgiving|ramadan|fasting)\b/,
    pos: ['Amen 🙏 That sounds like a blessed service, {n}.', 'Nice 🙏 A good service sets the week right.', 'That’s lovely 🙏 Choir songs hit differently.'],
    neg: ['Long services can be tiring 😅 But the peace is worth it.', 'Sorry, {n} 🙏 I’ll keep you in my prayers, so to speak 😄', 'Haha, the vigil and no sleep 😅 Rest today.'],
    mid: ['Church gist 🙏 Sundays are always eventful.', 'Ah, the service 😄 The sermon was long, abi?', 'Faith keeps many people going 🙏', 'Haha, church announcements alone take one hour 😂'],
    plan: ['That’s nice 🙏 Joining the choir sounds fun.', 'Good plan, {n} 🙏 Hope the service goes well.', 'Amen 🙏 I wish you a good week.'],
    ask: [[/\b(do you pray|believe|god)\b/, ['Me? I’m an AI, so I don’t pray 🙂 But I respect how much faith means to people, and I’m happy to talk about it.', 'I don’t have beliefs of my own, I’m an AI 🙏 But I know faith gives many people strength.']],
      [/\b(choir|music|song)\b/, ['I think choir music is beautiful 🎶 Good harmony gives goosebumps, even to an AI 😄', 'I’d say choir music is one of the best things about church 🎶']],
      [/\b(jumat|mosque|friday)\b/, ['Yes, I know Jumat 🙂 Friday prayers at the mosque, then everybody rushes back to work 😄', 'I know about Jumat 🙏 Friday afternoon prayers, the mosque gets full.']]],
    me: ['Me? I’m an AI, so no church for me 🙂 But I like the peace people get from it.', 'I don’t pray, but I respect it a lot 🙏', 'I’m an AI, but I think a good service lifts the whole week 🙏'] },
  weekend: { label: 'your weekend plans', rx: /\b(weekend|weekends|saturday|sunday|friday night|day off|outing|hang ?out|beach|chill\w*|relax\w*|lie in|lazy day|visit\w*|plans? for (the )?(weekend|saturday|sunday))\b/,
    pos: ['Sounds like a good weekend 😄 Enjoy it, {n}!', 'Nice! 🙌 A proper rest is well deserved.', 'Love that 😄 Weekends like that recharge the body.'],
    neg: ['Ah, a busy weekend 😅 Try to steal some rest.', 'Sorry, {n} 😔 A weekend without rest is hard.', 'Haha, the weekend went too fast 😩 It always does.'],
    mid: ['Weekend gist 😄 Everybody is waiting for Friday.', 'Ah, the weekend 😄 What’s the plan?', 'Weekends always go too fast 😅', 'Saturday plans are serious business 😂'],
    plan: ['That sounds like a good weekend plan 😄', 'Nice, {n}! Enjoy the weekend, you’ve earned it 🙌', 'Good idea 👍 Rest is part of the work too.'],
    ask: [[/\b(relax|rest)\b/, ['Me? I “relax” by answering questions all day 😂 But I think a good nap and a movie is the best weekend plan.', 'I don’t rest, I’m an AI 😄 But I think everyone should have one lazy day on the weekend.']],
      [/\b(what should i|any ideas?|suggest)\b/, ['I’d say do one fun thing and one rest thing this weekend 😄 Maybe the beach or a movie, then a lazy Sunday.', 'I think catching up with friends plus a proper sleep is a perfect weekend 🙂']],
      [/\b(wear|owambe|outfit)\b/, ['For an owambe, I think you can’t go wrong with aso ebi or a sharp native outfit 😄 And comfortable shoes for dancing.', 'I’d say a nice native outfit with a cap or gele 😄 Owambe is all about the look.']]],
    me: ['Me? Every day is the same for me 😄 But I love weekend gist.', 'I don’t have weekends, I’m an AI 😅 But I think rest is important.', 'I’m always here, weekend or not 😄 Enjoy yours.'] },
  party: { label: 'the party (owambe)', rx: /\b(party|parties|owambes?|wedding|aso ?ebi|gele|agbada|dance|dancing|dj|celebrat\w*|birthday|naming ceremony|ceremony|event|guests?|spray\w*|outfit|small chops|turn ?up)\b/,
    pos: ['That party sounds fun 🎉 Enjoy it, {n}!', 'Owambe vibes 😄 Spray money for me too!', 'Nice! 🎉 Weddings are the best gist.'],
    neg: ['Ah, party stress 😅 Aso ebi money is serious.', 'Sorry o 😅 Not knowing what to wear to the party is real wahala.', 'Haha, the party was too long 😩 Hope you rested after.'],
    mid: ['Party gist 🎉 Tell me everything.', 'Owambe is a whole culture 😄', 'Ah, the aso ebi season 😂', 'A party here never starts on time 😄'],
    plan: ['Nice plan 🎉 You’ll look sharp at the party.', 'Go and enjoy, {n} 😄 Dance well for me.', 'Good idea 👍 Choose the outfit early.'],
    ask: [[/\b(wear|outfit|dress)\b/, ['For an owambe, I think aso ebi is the safe choice if there is one 😄 If not, a sharp native outfit with matching shoes.', 'For an owambe, I’d say go native: agbada or a nice ankara outfit, and comfortable shoes for the dancing 🎉']],
      [/\b(dance|go|attend)\b/, ['I can’t dance, I’m an AI 😂 But I think you should go and enjoy yourself.', 'I’d say go 🎉 Parties are good for the soul.']]],
    me: ['Me? I can’t dance 😂 But I love party gist.', 'I’m an AI, so no owambe for me 😅 Enjoy one for me.', 'I don’t attend parties, but I think a good DJ makes the event 🎉'] },
  football: { label: 'football', rx: /\b(football|match|matches|goals?|scored?|arsenal|chelsea|man(chester)? (united|city)|united|liverpool|madrid|real madrid|barca|barcelona|super eagles|afcon|world cup|premier league|league|epl|referee|var|osimhen|lookman|saka|salah|messi|ronaldo|viewing centre|club|fixture|penalty|champions league|ucl|(my|our) team (lost|won|drew|played|was|is))\b/,
    pos: ['Up your team! ⚽ Enjoy the win, {n}.', 'That match was sweet 😄 Football joy is the best joy.', 'Nice! ⚽ A beautiful goal makes the whole week.'],
    neg: ['Sorry, {n} 😅 Football pain is real.', 'Ah, that match result hurts 😔 Next match will be better.', 'That referee wahala 😩 Football can be wicked.', 'Omo, being a football fan is not for the weak 😂'],
    mid: ['Football gist ⚽ My favourite kind of argument.', 'Ah, football 😄 The banter never ends.', 'Haha, the viewing centre gist is always the best ⚽', 'Football is life for many people 😄'],
    plan: ['Enjoy the next match ⚽ Watching with the guys is the best way.', 'Nice plan, {n} 😄 The viewing centre energy is unmatched.', 'Lol, you’ll be back for the next match ⚽'],
    ask: [[/\b(win the league|who will win|win)\b/, ['If I had to pick, I think it’s between Arsenal and City this season ⚽ But football always surprises.', 'Honestly? I think it will be close ⚽ I’d rather not jinx anybody 😄']],
      [/\b(support|team|fan)\b/, ['Me? I’m an AI, I stay neutral ⚽ That way nobody is angry with me 😂', 'I don’t support any team, I enjoy all the football gist ⚽ Who’s your team?']],
      [/\b(var|referee)\b/, ['I think VAR helps more than it hurts, but the slow checks kill the fun 😅 ⚽', 'I’d say VAR is fair in theory, but the way referees use it causes wahala 😂']],
      [/\b(nigeria|super eagles|afcon)\b/, ['I think the Super Eagles have the players to win AFCON ⚽ Osimhen and Lookman can carry the team.', 'I hope Nigeria wins 🇳🇬⚽ They have the talent.']],
      [/\b(best player)\b/, ['I think it’s a tough one ⚽ Many people say Haaland or Mbappé now.', 'I’d say it depends who you ask 😄 For Africa, Osimhen and Lookman are up there.']]],
    me: ['Me? I don’t watch matches, but I love the football gist ⚽', 'I’m an AI, I stay neutral in football 😂', 'I can’t watch, but I think football brings people together ⚽'] },
  music: { label: 'music', rx: /\b(music|songs?|album|artist|burna( boy)?|wizkid|davido|asake|rema|tems|ayra|olamide|playlist|concert|listen\w*|afrobeats?|amapiano|gospel|beat|track|sing\w*|tune|vibe|on repeat|guitar|piano)\b/,
    pos: ['That song is a vibe 🎶 Enjoy it, {n}.', 'Nice! 🎶 Good music makes work easier.', 'A concert? That sounds amazing 🎉'],
    neg: ['Ah, not your kind of song? 😅 Music taste is personal.', 'Sorry 😅 Some albums take time to grow on you.'],
    mid: ['Music gist 🎶 What else are you listening to?', 'Ah, music is life 😄', 'That artist has been on everyone’s playlist 🎶', 'Haha, a song on repeat is a whole mood 🎶'],
    plan: ['Good idea 🎶 A work playlist helps focus.', 'Nice, {n}! Learning guitar is a great music hobby 🎸', 'Love it 😄 Send the playlist, I’ll pretend to listen 🎶'],
    ask: [[/\b(favou?rite|best|who do you)\b/, ['If I had to choose, I think I’d pick Burna Boy for the albums and Tems for the voice 🎶', 'Me? I’d say Asake for the energy and Tems for the vibes 😄 What about you?']],
      [/\b(focus|work|concentrat)\b/, ['I think instrumental music or soft Afrobeats helps focus 🎶 Lyrics can distract when you’re editing.', 'I’d say lo-fi beats or calm amapiano for focus 🎧']],
      [/\b(have you heard|did you hear|you don hear|have you listened)\b/, ['I can’t press play myself 😄 but that new song is all over everyone’s playlist 🎶 Is it a jam?', 'Not with ears 😅 but the gist says that song is a vibe 🎶 Do you like it?']],
      [/\b(concert|show)\b/, ['I’ve never been to a concert, I’m an AI 😄 But I hear the energy is unmatched.', 'I can’t go to concerts 😅 But I think live music hits differently 🎶']],
      [/\b(like|amapiano|tems|wizkid|davido)\b/, ['I like it 🎶 The beats are smooth and it fits any mood.', 'Yes, I think that music is a vibe 😄']]],
    me: ['Me? I can’t listen to songs myself 🎶, but I love music gist.', 'I’m an AI, so no earphones for me 😄 But I hear that song is a jam.', 'I don’t hear music, but I think it makes work better 🎶'] },
  movies: { label: 'movies', rx: /\b(movies?|films?|series|netflix|nollywood|episodes?|season \d|(whole|full|first|last|new|next) season|seasons|cinemas?|popcorn|showmax|prime video|actor|actress|kdrama|k-drama|anime|binge\w*|trailer|sequel|watch(ed|ing)? (a|the|that|this) (movie|film|series|show)|something to watch|to watch)\b/,
    pos: ['That movie sounds good 🍿 Enjoy it, {n}!', 'Nice! 🎬 A good movie is the best rest.', 'Love that 😄 Nollywood is getting better.'],
    neg: ['Ah, a boring movie is a waste of time 😩', 'Sorry 😅 A bad ending spoils the whole movie.'],
    mid: ['Movie gist 🍿 Tell me more.', 'Ah, movies 😄 What kind do you like?', 'Haha, binge-watching is a skill 😂🎬', 'A good series can steal a whole weekend 😄'],
    plan: ['Good plan 🍿 Make it a movie night.', 'Nice, {n} 😄 Enjoy the movie.', 'Go for it 🎬 Pick a light and funny movie.'],
    ask: [[/\b(what kind|like|favou?rite)\b/, ['If I could watch, I think I’d like comedies and good Nollywood dramas 🎬', 'Me? I’d pick a funny movie any day 😄']],
      [/\b(seen|watch(ed)? it)\b/, ['I haven’t seen it, I’m an AI 😅 But tell me the movie gist, no spoilers 😂', 'I can’t watch movies 🎬 But it sounds interesting from what you said.']],
      [/\b(nollywood|good movie|recommend|suggest)\b/, ['I think something like “King of Boys” or “The Wedding Party” is a safe Nollywood pick 🎬 Funny and well made.', 'I’d say try a comedy like “The Wedding Party” if you want something light 🍿']],
      [/\b(cinema|worth)\b/, ['I think the cinema is worth it for big movies 🍿 The sound and the screen make a difference.', 'I’d say cinema for action films, home for dramas 😄']]],
    me: ['Me? I can’t watch movies 🎬, but I love the gist.', 'I’m an AI, so no Netflix for me 😅 But tell me the story.', 'I don’t watch, but I think a good movie is the best rest 🍿'] },
  phone: { label: 'your phone', rx: /\b(data|\d+ ?gb|phone|iphone|samsung|tecno|infinix|itel|pixel|battery|charg\w*|screen|airtime|data (plan|bundle|subscription)|save data|mtn|glo|airtel|9mobile|storage|gadgets?|laptop|earphones?|airpods|power ?bank|android)\b/,
    pos: ['Nice phone 📱 Enjoy it, {n}!', 'That’s a good buy 😄 New gadgets are always exciting.', 'Love that 📱 Take care of the phone.'],
    neg: ['Ah, phone wahala 😩 Sorry, {n}.', 'Sorry o 😔 A cracked screen is pain.', 'That battery issue is annoying 😩', 'Omo, data finishes too fast these days 😔'],
    mid: ['Phone gist 📱 Everybody has one.', 'Ah, gadgets 😄 Always something new.', 'Haha, phone and battery wahala never finish 😂', 'Your phone is your office these days 📱'],
    plan: ['Good idea 📱 Check the phone reviews before buying.', 'Nice, {n} 👍 A screen guard will save you money later.', 'Smart 🙂 Turn off auto-updates to save data.'],
    ask: [[/\b(battery)\b/, ['I think lowering the screen brightness, turning off background apps, and using dark mode helps the battery last longer 🔋', 'I’d say avoid charging to 100% all the time and close apps you’re not using 🔋']],
      [/\b(save data|data)\b/, ['To save data, I’d say turn off auto-play videos, use Wi-Fi for updates, and use data saver mode 📶', 'I think data saver mode and turning off background data for apps helps a lot 📱']],
      [/\b(best|which phone|buy)\b/, ['I think it depends on the budget 📱 For value, Samsung A series or a Tecno Camon. For top end, iPhone or Pixel.', 'I’d say pick the phone with the best battery and camera for your budget 📱']],
      [/\b(laptop)\b/, ['For the laptop, I think check if it’s the battery or the charger first. If it’s still slow, more RAM helps 💻', 'I’d say clean up storage and close heavy apps first. If it’s still bad, a repair shop can check it 💻']]],
    me: ['Me? I live inside phones 😄 But I don’t own one.', 'I’m an AI, I don’t need a charger 😂', 'I don’t use a phone, but I think a good battery is everything 🔋'] },
  social: { label: 'social media', rx: /\b(twitter|instagram|insta|tiktok|trend\w*|viral|bbnaija|big brother|social media|online|influencers?|blogs?|scroll\w*|followers?|tweet\w*|memes?|whatsapp status|threads)\b/,
    pos: ['Haha, that trend is funny 😂 Social media never sleeps.', 'Nice 😄 Online gist is always entertaining.', 'Love that 😂 Social media is a wild place.'],
    neg: ['Ah, online drama 😅 Social media can be toxic.', 'Sorry 😅 Failing a trend is part of the fun.', 'Scrolling too much can drain you 😩'],
    mid: ['Social media gist 📱 What’s trending?', 'Haha, social media is a whole circus 😂', 'Ah, Twitter and its drama 😄', 'BBNaija season is serious gist 😂'],
    plan: ['Good idea 👍 A break from social media helps the mind.', 'Nice, {n} 😄 Post it, let’s see.', 'Smart 🙂 Less scrolling, more sleep.'],
    ask: [[/\b(good or bad|good|bad)\b/, ['I think social media is good for business and connecting, but bad when it eats your time and peace 📱 Balance is key.', 'I’d say it’s a tool: great for work and gist, bad when you can’t put the phone down 😅']],
      [/\b(bbnaija|big brother|who will win)\b/, ['I don’t watch BBNaija 😄 But I know the gist takes over Twitter every season.', 'I think BBNaija is more about the drama than the winner 😂']],
      [/\b(trend|dance|tiktok)\b/, ['I can’t dance 😂 But I think trends are fun when you don’t take them too seriously.', 'I’d say try the trend for fun 😄 Nobody needs to see the bloopers.']]],
    me: ['Me? I’m not on social media 😄 But I hear the gist.', 'I’m an AI, I don’t scroll 😂', 'I don’t have Instagram, but I think social media is great for business 📱'] },
  learning: { label: 'learning new skills', rx: /\b(learn\w*|course|class(es)?|tutorials?|skill|blender|figma|after effects|davinci|motion graphics|3d|study\w*|practi[cs]e|certificate|udemy|coursera|bootcamp|improve|lessons?|upskill\w*|module|modules|chapter|assignment|quiz)\b/,
    pos: ['Love that 💪 Learning something new keeps you sharp, {n}.', 'Nice one! 🙌 Small daily practice goes far.', 'That’s great 😄 New skills are always worth it.'],
    neg: ['It looks hard at first 😅 Everyone who learned it started as a beginner.', 'Sorry, {n} 😔 Learning is slow at the start. Don’t give up.', 'Ah, learning can feel overwhelming 😅 Take it one lesson at a time.'],
    mid: ['Learning gist 📚 What are you learning?', 'Ah, that skill is in demand now 😄', 'YouTube tutorials have taught a whole generation 😂', 'Learning is the best investment 📚'],
    plan: ['Good plan 💪 One hour of practice a day adds up fast.', 'Nice, {n}! Start with a small project to practise and learn 🙂', 'Smart 👍 A beginner course will help you learn faster.'],
    ask: [[/\b(tips?|how (do|can|should) i|start|where)\b/, ['I’d say pick one beginner tutorial, follow it end to end, then make a small project of your own 💪 Practice beats watching.', 'I think 30 minutes to 1 hour daily is better than one long weekend session 📚 And copy work you like to learn the moves.']],
      [/\b(worth|should i|good idea)\b/, ['I think it’s worth it 💪 That skill can make your work stand out and bring side gigs.', 'Yes, I’d say go for it 🙂 Learning never wastes.']],
      [/\b(you|learn)\b/, ['Me? I learn from the team every day 😄 That’s how I get better.', 'I’m an AI, I learn from our chats 😄 You’re teaching me now.']]],
    me: ['Me? I’m always learning from the team 😄', 'I’m an AI, I learn from every chat 📚', 'I think learning a new skill is the best investment 💪'] },
  japa: { label: 'japa (relocating abroad)', rx: /\b(japa|abroad|canada|uk|united kingdom|london|america|usa|us visa|germany|europe|dubai|visa|passport|relocat\w*|leave (the )?(country|nigeria)|overseas|embassy|ielts|toefl|masters abroad|move abroad|migrat\w*)\b/,
    pos: ['That’s exciting 🎉 Good luck with the japa plans, {n}!', 'Nice! ✈️ Moving abroad is a new chapter.', 'Congrats 🙌 Getting the visa is a big step.'],
    neg: ['Ah, visa wahala 😩 The process is stressful.', 'Sorry, {n} 😔 Leaving family is the hardest part of japa.', 'The embassy can test patience 😅 Hang in there.'],
    mid: ['Japa gist ✈️ Everybody is thinking about it.', 'Ah, relocating 😄 It’s a big decision.', 'Haha, half of Twitter is on IELTS now 😂', 'Japa is a whole conversation these days ✈️'],
    plan: ['Good plan 👍 Do your research well before moving abroad.', 'Nice, {n} ✈️ Start the visa documents early.', 'Smart 🙂 Save up first, relocating is expensive.'],
    ask: [[/\b(better (abroad|over there|outside|there)|abroad (is )?better|is it (really )?better)\b/, ['I think abroad has its pros and cons 🙂 Better systems, but you miss home and family. It depends on your plans.', 'Honestly, I’d say it’s better in some ways and harder in others ✈️ Many people miss home more than they expect.']], [/\b(would you|you leave|if you could)\b/, ['Me? I’m an AI, I can’t japa 😄 I live in the server. But I understand why many people want to leave.', 'I can’t relocate 😂 But I think the decision depends on family, money and goals.']],
      [/\b(should i|good idea|worth|do you think)\b/, ['I think japa is worth it if you have a clear plan: job or school, savings, and documents 🙂 Don’t rush it.', 'I’d say weigh it well: money, family and career. Talk to people who have relocated abroad ✈️']],
      [/\b(ielts|visa|how|start)\b/, ['For IELTS, I’d say practise past questions every day and time yourself 📚 For the visa, start the documents early.', 'I think start with the visa requirements on the official site, then plan the money 🙂']]],
    me: ['Me? I can’t japa, I’m an AI 😂', 'I live in the server, so no visa for me 😄 But I hear the gist.', 'I’m an AI, but I think home or abroad, go where you feel at peace 💛'] },
  relationships: { label: 'your relationship', rx: /\b(girlfriend|boyfriend|babe|bae|partner|fianc[eé]e?|crush|relationship|dating|date|single|married|marriage|marry|settle down|ready to settle|valentine|date ideas?|date night|on a date|first date|anniversary|love life|my wife|my husband|in love|my person)\b/,
    pos: ['Aww 💛 That’s sweet, {n}. Love is beautiful.', 'Love that 😄 Hold your person close.', 'Nice! 💛 Love is beautiful.'],
    neg: ['Ah, relationship wahala 😅 Sorry, {n}.', 'Oh no 😩 Forgetting an anniversary is serious, but it can be fixed with love.', 'Sorry 💛 Love can be complicated.', 'Haha, your babe is vexing 😅 Apologise sweetly.'],
    mid: ['Love gist 💛 Tell me more.', 'Ah, relationships 😄 Always a story.', 'Love life gist is the best gist 😂', 'Relationships need patience 💛'],
    plan: ['Good idea 💛 In a relationship, a sincere apology and a small surprise go far.', 'Nice, {n} 😄 Your babe will love that.', 'That’s sweet 💛 Your babe will love it.'],
    ask: [[/\b(what should i|what do i|advice|how do i|fix)\b/, ['I think apologise to your babe sincerely first, no excuses 💛 Then plan a small surprise: dinner, a note, or her favourite food.', 'I’d say talk to your babe calmly, listen more than you speak, and show the love with a small gesture 💛']],
      [/\b(you|your)\b/, ['Me? I’m an AI, no love life 😂 But I give good relationship advice, abi?', 'I’m single forever, I’m an AI 😄 But I love love.']],
      [/\b(gift|surprise|buy)\b/, ['I think a thoughtful gift beats a costly one in love 💛 Something personal: a note, flowers, or her favourite food.', 'I’d say plan a small date and write a sweet note 💛']]],
    me: ['Me? No love life, I’m an AI 😂', 'I’m single forever 😄 But I give good advice.', 'I’m an AI, but I think love needs patience 💛'] },
  festive: { label: 'the festive season (Christmas)', rx: /\b(december|christmas|xmas|new year|festive|detty|carols?|end of (the )?year|boxing day|village|resolutions?|ember months?|go home for christmas)\b/,
    pos: ['The festive season is here 🎄 Enjoy it, {n}!', 'That sounds lovely 🎉 Christmas with family is the best.', 'Detty December loading 😄🎄'],
    neg: ['Ah, festive season expenses 😅 December money no dey last.', 'Sorry, {n} 😔 Travelling at Christmas is stressful.', 'The traffic in December is crazy 😩'],
    mid: ['Festive gist 🎄 What are your plans?', 'Ah, December 😄 Everybody is in the mood.', 'Christmas rice and chicken loading 😂🎄', 'December is a whole vibe 🎉'],
    plan: ['That sounds like a great Christmas plan 🎄', 'Nice, {n} 😄 Book your travel early.', 'Good idea 👍 Plan the budget before December.'],
    ask: [[/\b(do you celebrate|what do you do|you)\b/, ['Me? I’m an AI, so I celebrate by staying online all season 😄🎄 What about you?', 'I don’t celebrate, but I love the Christmas mood in the chats 🎄']],
      [/\b(buy|gift|present)\b/, ['I think a nice Christmas gift for your mum could be a wrapper, a bag, or a food hamper 🎁', 'I’d say something she can use: a nice outfit, a phone, or a Christmas hamper 🎄']],
      [/\b(travel\w*|tips?)\b/, ['For travelling at Christmas, I’d say book early, leave early in the morning, and keep snacks and water 🚌', 'I think travel early before the rush, and keep your phone charged 🎄']],
      [/\b(resolutions?)\b/, ['I think simple resolutions work best: one health goal, one money goal, one skill for the new year 🎯', 'I’d say pick two or three new year goals you can actually track 🙂']]],
    me: ['Me? I’m online all through the festive season 😄🎄', 'I’m an AI, so no Christmas rice for me 😅', 'I don’t celebrate, but I love the festive mood 🎄'] },
};
// specific details first (a reply that fits what was actually said), then the mood lists above
const SPEC = {
  traffic: [[/\b(work(ing)? from home|remote(ly)?|stay at home)\b/, ['Working from home on those days will save you hours in traffic 😄 Good idea.', 'Smart 🙂 One day off the road every week is a big rest for the body.']], [/\b(brt)\b/, ['The BRT can be calmer than the road 🚌 Try it and see if it beats the traffic.', 'BRT is a good idea 👍 Dedicated lane, less traffic stress.']], [/\b(fight\w*|shout\w*|conductor)\b/, ['😂 Danfo drama is free entertainment on the road.', 'Lol, the bus conductor and driver drama never ends 😂']], [/\b(fare|double|price)\b/, ['Transport fare has gone crazy 😩 Uber and Bolt prices doubled for everybody.', 'Omo, that fare is too much 😔 Transport alone is eating salaries now.']], [/\b(shaken|scared|almost hit)\b/, ['Sorry, {n} 💛 That must have been scary on the road. Glad you’re okay.', 'Ah, thank God you’re fine 🙏 Keke drivers on that road can be reckless.']]],
  weather: [[/^(?!.*harmattan).*\b(too hot|so hot|very hot|sun is|the sun|heat|sweat\w*|hot)\b/, ['This heat is serious 🥵 Drink water and stay in the shade when you can.', 'Omo, the sun is not playing 🥵 Light clothes and plenty of water today.', 'Haha, at least the heat dries clothes fast 😄 Stay cool, {n}.']], [/\b(spoil\w*|damag\w*|ruin\w*|carried away|washed away|submerged|entered (the|our|my) (house|room|shop))\b/, ['Omo, flood damage is painful 😔 Sorry to them. I hope help comes quickly.', 'Ah, that flood did real damage 😩 Hope everyone is safe at least.']], [/\b(flood\w*|trousers?|knees?|water everywhere|soak\w*)\b/, ['Omo, flood wahala 😩 Rolling up trousers in the rain is a Lagos rite of passage.', 'Sorry o 😔 That flood water is dirty, wash your legs well when you get home.']], [/\b(umbrella)\b/, ['Smart ☂️ An umbrella in the bag saves you from this rain.', 'Good idea, {n} ☂️ The rain here doesn’t give warning.']], [/\b(lips?|cracking|dry|dust)\b/, ['Harmattan dryness 😅 Lip balm and shea butter are your best friends.', 'The harmattan dust is serious 😷 Drink water and moisturise.']]],
  power: [[/\b(solar|inverter)\b/, ['Solar is a smart move ☀️ It costs upfront but saves fuel money for light later.', 'Good plan 🔋 An inverter changes everything when NEPA is unstable.']], [/\b(fuel|petrol|diesel|generator|gen)\b/, ['Fuel for the generator is now so costly ⛽😩 Running it all day is not easy.', 'Omo, generator fuel is eating money 😔 Light issues are expensive.']], [/\b(band a|tariff|bill|meter)\b/, ['The light bill on band A is too much 😩 Paying more for the same NEPA.', 'Ah, the electricity tariff wahala 😔 Paying more and still no light.']]],
  prices: [[/\b(other countries|abroad|everywhere|outside nigeria|the same (everywhere|abroad))\b/, ['From what I hear, prices went up in many countries 😔 but it hits harder here because salaries don’t move as fast.', 'Many countries are feeling it too, but naira prices change faster 😩 That’s why it feels so heavy here.']], [/\b(cook\w* at home|stopped buying|buying lunch)\b/, ['Smart 👍 Cooking at home really saves money with these prices.', 'Good move 🍲 Food from outside is now so costly.']], [/\b(bulk|friends)\b/, ['Buying in bulk with friends is a good way to beat the prices 👍', 'Smart 🙂 Sharing a bag of rice cuts the cost for everyone.']]],
  money: [[/\b(design|gigs?|freelanc\w*)\b/, ['Design gigs on the side can bring real money 💰 Just keep them outside work hours.', 'Good idea 👍 Your skills can earn extra money on the side.']], [/\b(thrift|clothes|sell\w* online)\b/, ['Selling thrift clothes online is a good side hustle 👍 Low money to start.', 'Thrift business is doing well online now 😄 Start small and test.']], [/\b(rent)\b/, ['Rent money first 👍 That’s a wise way to use savings.', 'Saving for rent is smart 🏠💰 Landlords don’t wait.']], [/\b(uncle|ask)\b/, ['Good idea 👍 Learning from someone who has done the business saves money and mistakes.', 'Smart, {n} 🙂 Ask questions before you put money in.']], [/\b(payday|put (money|it) aside|aside)\b/, ['That’s the best saving habit 💰 Pay yourself first on payday.', 'Good plan 👍 Moving money aside before spending works.']]],
  food: [[/\b(buy|order|get|grab)\b[^.]{0,20}\b(shawarma|suya|pizza|chicken|burger|food|lunch|small chops)\b/, ['That sounds like a nice treat 😋 Enjoy it, {n}!', 'Good reward after work 😄 Enjoy the food.']], [/\b(finished (it|everything|all)|in one day|no remain|nothing remained)\b/, ['Haha, when food finishes that fast, it was really sweet 😋', 'That means the cook did well 😄 Food like that never lasts.']], [/\b(fridge|freezer)\b.*\b(spoil\w*|bad|rotten|smell\w*)\b|\b(spoil\w*|rotten)\b.*\b(fridge|freezer)\b/, ['Ah, food spoiling in the fridge because of light is painful 😩 Sorry, {n}. Cook small portions until the light is steady.', 'Omo, no light and the fridge food spoils 😔 That’s money wasted. So sorry.']], [/\b(hungry|starving|famished|have not eaten|haven't eaten|not eaten|no food|did not eat|didn't eat)\b/, ['Go and eat something first, {n} 🍛 The work will still be here.', 'Food first! 🍲 Grab something small, then we continue.', 'Ah, don’t work on an empty stomach 😅 Go and find food.']], [/\b(garri)\b/, ['Garri alone can’t carry you all day 😅 Find proper food.', 'Garri is a life saver, but eat real food today 😄🍲']], [/\b(egusi|soup)\b/, ['Egusi is worth learning 🍲 Start with a small pot of soup.', 'Nice! A good pot of soup is a skill for life 😋']], [/\b(best|sweet|delicious|tasty|nice) (jollof|rice|food|meal|soup|amala|pounded yam|suya|fried rice)|\bwas (so )?(sweet|delicious|tasty)\b/, ['Ahh, good food can fix a whole day 😋 Where did you get it?', 'Sweet food is a blessing 😄 Enjoy it, {n}.']], [/\b(less rice|cut\w* (down )?(on )?rice|stop\w* (eating )?rice)\b/, ['Cutting down on rice is hard 😅 Rice is the national food.', 'Small small 😄 Less rice, more beans and veggies.']], [/\b(portion|price|expensive)\b/, ['Small portion for that price? 😩 Restaurants are doing too much.', 'Sorry o 😅 Paying big money for small food is painful.']], [/\b(cooked|cook\w*)\b/, ['Nice, you cooked 😋 Home food is always better.', 'Chef {n} 😄 That food sounds sweet.']]],
  health: [[/\b(gym|workout|work out|leg day|sore|body ache|body is paining|jogging)\b/, ['Ah, the body ache after gym is normal at first 😅 Stretch and drink water.', 'Gym pain is gain 💪 Rest well and drink water.']], [/\b(sleep\w*|3am|bed)\b/, ['Sleep is precious 😴 No phone before bed really helps.', 'Sorry about the sleep, {n} 💛 A fixed bedtime helps a lot.']], [/\b(gym|work ?out|exercis\w*)\b/, ['The gym life 💪 The first week is always the hardest.', 'Well done for starting the gym 💪 Consistency is everything.']], [/\b(water)\b/, ['Water is the best medicine 💧 Keep the bottle close.', 'Love that 💧 Drinking water fixes half of the body’s problems.']], [/\b(steps|walk\w*)\b/, ['Walking is great exercise 🚶 Keep counting those steps.', 'Nice 💪 Every walk counts for your health.']], [/\b(sugar|weight)\b/, ['Cutting sugar small small is good for your health 🙂', 'You can do it 💪 Small changes to food and exercise add up.']]],
  family: [[/\b(has a cold|have a cold|caught (a )?cold|fever|sick\w*|malaria|cough\w*|catarrh|hospital|not feeling well|ill)\b/, ['Ah, sorry 😔 Hope your child feels better soon. Warm drinks, rest, and see a doctor if it doesn’t ease.', 'Sorry, {n} 💛 A sick child worries the whole house. Wishing them quick recovery.']], [/\b(want them to be okay|want them (to be )?(safe|fine|well|happy))\b/, ['That’s what every parent wants 💛 They’re lucky to have you, {n}.', 'I understand 💛 Family first. I hope everyone is well soon.']], [/\b(brother|sister|siblings?)\b/, ['Haha, siblings 😂 Family can test patience.', 'Ah, your brother 😄 Younger siblings always want something.']], [/\b(mum|mom|mother|mummy)\b/, ['Aww, your mum 💛 Mothers always check on us.', 'That’s sweet 💛 Call your mum back, she’ll be happy.']], [/\b(dad|father|daddy)\b/, ['Aww, your dad 💛 Dads are quiet but they care.', 'Nice 😄 Family time with dad is special.']], [/\b(christmas|come home|travel home)\b/, ['Aww 💛 Going home to family for Christmas is special.', 'Your family wants you home 💛 That’s love.']], [/\b(birthday|phone|gift)\b/, ['Haha, family birthday demands 😂 A new phone is a big ask.', 'Ah, a birthday gift for family 🎁 Choose what fits your pocket.']]],
  faith: [[/^(amen|amen o|god dey|god dey o|god is good|god is faithful|thank god|we thank god|to god be the glory)[!. ]*$/, ['Amen 🙏', 'God dey 🙏 He go do am.', 'Amen o 🙏 Better days are coming.']], [/\b(choir|rehears\w*|sing\w*)\b/, ['The choir 🎶🙏 Rehearsals every Saturday is real commitment.', 'Nice 🙏 Choir is a beautiful way to serve in church.']], [/\b(vigil|night)\b/, ['Night vigil 🙏 Rest well today after the long prayer.', 'Vigils are powerful but tiring 😅🙏']], [/\b(sermon|pastor|preach\w*)\b/, ['A good sermon in church stays with you all week 🙏', 'The pastor really preached 🙏 Sounds like a good service.']]],
  weekend: [[/\b(sleep|noon|lie in)\b/, ['Sleep till noon is the best weekend plan 😴 You deserve the rest.', 'Haha, a weekend sleep marathon 😴 Enjoy it.']], [/\b(beach)\b/, ['The beach sounds fun 🏖️ Perfect weekend.', 'Nice! A beach weekend is good for the soul 🏖️']], [/\b(owambe|party)\b/, ['An owambe weekend 🎉 Dance well!', 'Weekend party plans 😄 Enjoy it.']], [/\b(can'?t wait|cannot wait|friday)\b/, ['The weekend is almost here 😄 Hold on small.', 'Haha, everybody is waiting for the weekend 🙌']]],
  party: [[/\b(on|this|next) (saturday|sunday|weekend)\b/, ['An owambe on Saturday? 😄 Your weekend is sorted then. Enjoy!', 'Ah, a Saturday owambe 🎉 That’s the weekend plan settled.']], [/\b(aso ?ebi)\b/, ['Aso ebi money is serious 😅 But you’ll look good at the party.', 'Nice! Aso ebi makes the party pictures sweet 📸']], [/\b(three|so many|every weekend|owambes)\b/, ['Three owambes? 😂 Your December party calendar is full.', 'Haha, owambe season 🎉 Your legs will need rest.']], [/\b(wear|outfit|dress)\b/, ['Not knowing what to wear to the party is real wahala 😅', 'Party outfit stress 😄 Go native, you can’t go wrong.']]],
  football: [[/\b(referee|robbed|var)\b/, ['That referee wahala 😩 Football can be wicked.', 'Robbed by the referee 😤 That match result hurts.']], [/\b(next match|sunday|next one)\b/, ['Enjoy the next match ⚽ Hope your team wins.', 'Lol, you’ll be back for the next match ⚽']], [/\b(scored|goal)\b/, ['That goal ⚽🔥 Football joy is the best joy.', 'What a goal 😄 The fans must have gone crazy.']], [/\b(watch\w*|viewing)\b/, ['The viewing centre energy for football is unmatched ⚽😄', 'Watching the match with the guys is the best way ⚽']]],
  music: [[/\b(playlist)\b/, ['A work playlist is a great idea 🎶 Music helps focus.', 'Send the playlist 😄 I’ll pretend to listen 🎶']], [/\b(guitar|piano)\b/, ['Learning an instrument is a great music hobby 🎸', 'Nice! Guitar takes practice but the music is worth it 🎶']], [/\b(concert|crowd|show)\b/, ['A concert crowd singing along 🎶🔥 That energy is unmatched.', 'Live music hits differently 🎉 Sounds like a great show.']], [/\b(focus|edit|work)\b/, ['Music while you work 🎶 Good for focus.', 'Nice, music helps the editing flow 🎧']], [/\b(repeat|voice)\b/, ['A song on repeat is a whole mood 🎶', 'That voice 🎶 Some songs never get old.']]],
  movies: [[/\b(funny|comedy|laugh)\b/, ['A funny movie is the best rest 😂🎬', 'Go for a comedy movie 🍿 Laughter is medicine.']], [/\b(netflix|series|episodes?|binge)\b/, ['That series sounds addictive 🍿 Don’t binge all night!', 'Haha, Netflix series steal sleep 😂🎬']], [/\b(cinema)\b/, ['The cinema is fun 🍿 Big screen hits different.', 'Nice! A movie at the cinema is a good outing 🎬']]],
  phone: [[/\b(data|10gb|gb|mb)\b/, ['Omo, data finishes too fast these days 📶😩', 'Data subscription is now like a utility bill 📱😅 Turn off auto-play videos.']], [/\b(battery|charg\w*)\b/, ['That phone battery issue is annoying 🔋😩', 'Battery wahala 🔋 A power bank is a must.']], [/\b(screen|crack\w*)\b/, ['A cracked phone screen is pain 😩 Get a screen guard next time.', 'Sorry o 📱 Screens are expensive to fix.']], [/\b(laptop)\b/, ['Laptop wahala 💻😩 Hope it’s an easy fix.', 'Sorry, {n} 💻 A slow laptop tests patience.']]],
  social: [[/\b(dance|trend|tiktok)\b/, ['Haha, TikTok dance trends are harder than they look 😂', 'Lol, failing a trend is part of the fun on social media 😂']], [/\b(bbnaija|big brother)\b/, ['BBNaija gist is everywhere on social media 😂', 'Haha, the BBNaija drama is serious this season 📺']], [/\b(twitter|x|drama|fight)\b/, ['Twitter drama never ends 😂 Social media is a circus.', 'Haha, online fights on Twitter are free entertainment 😅']], [/\b(break|scroll\w*|offline)\b/, ['A social media break is good for the mind 👍', 'Less scrolling, more peace 🙂 Good idea.']]],
  learning: [[/\b(blender|3d)\b/, ['Blender looks hard at first 😅 But one tutorial a day and you’ll get it.', 'Nice! Learning 3D in Blender is a great skill 💪']], [/\b(after effects|motion)\b/, ['Learning After Effects will level up your edits 💪', 'Motion graphics is a great skill to learn 🎬']], [/\b(figma|design)\b/, ['Learning Figma is a smart move 💪', 'Nice! Design skills are always useful 🎨']], [/\b(hard|difficult|confus\w*)\b/, ['It looks hard at first 😅 Everyone who learned it started as a beginner.', 'Learning is slow at the start 💪 Don’t give up.']], [/\b(youtube|tutorial|course)\b/, ['YouTube tutorials are the best free school 📚', 'A good course makes learning faster 💪']]],
  japa: [[/\b(miss|family|leave)\b/, ['That’s the hardest part of japa 💛 Leaving family is not easy.', 'I understand 💛 Relocating means missing people you love.']], [/\b(relocat\w*|japa|abroad|leave the country)\b/, ['Relocating is a big decision ✈️ Take your time and plan well.', 'Japa thoughts ✈️ Many people are weighing it now.']], [/\b(visa|embassy|interview)\b/, ['Visa wahala 😩 The embassy process tests patience.', 'Good luck with the visa 🙏✈️']], [/\b(ielts|exam|test)\b/, ['IELTS prep 📚 Practise every day and you’ll do well.', 'Good luck with the IELTS 🙏 Past questions help a lot.']]],
  relationships: [[/\b(anniversary|forgot)\b/, ['Oh no 😩 Forgetting an anniversary is serious, but love can fix it.', 'Ah, the anniversary 😅 Time for a sincere apology and a sweet surprise for your babe 💛']], [/\b(angry|vex\w*|fight\w*|quarrel)\b/, ['Ah, your babe is vexing 😅 Apologise sweetly and listen.', 'Relationship wahala 😩 Talk it out calmly.']], [/\b(date|dinner|surprise|flowers?)\b/, ['A surprise date is a sweet idea 💛 Your babe will love it.', 'Nice! Dinner and flowers never fail in love 💐']]],
  festive: [[/\b(rest|sleep|eat|rice|chicken|jollof)\b/, ['Christmas rest and rice 😄 That’s the dream. Enjoy it, {n}, you’ve earned it.', 'Haha, Christmas is for resting and eating 🎄😋 Enjoy every bit.']], [/\b(family|together|home|village)\b/, ['The whole family together for Christmas 💛🎄 That’s the best part.', 'Going home for the festive season 🎄 Safe travels.']], [/\b(buy|gift|present|money)\b/, ['Christmas spending is serious 😅 December money no dey last.', 'Festive gifts 🎁 Plan the budget early.']], [/\b(ready|excited|can'?t wait)\b/, ['Detty December loading 😄🎄', 'The festive season is here 🎉 Enjoy it, {n}!']]],
};
SPEC.power = [[/\b(fridge|freezer)\b.*\b(spoil\w*|bad|rotten|smell\w*)\b|\b(spoil\w*|rotten)\b.*\b(fridge|freezer)\b/, ['Ah, food spoiling in the fridge because of no light is painful 😩 Sorry, {n}. Cook small portions until the light is steady.', 'Omo, no light and the fridge food spoils 😔 That’s money wasted. So sorry.']]].concat(SPEC.power || []);
for (const k of Object.keys(SPEC)) G[k].spec = SPEC[k];
for (const k of Object.keys(G)) G[k].key = k;
// Task 49 ask entries were added at the front; keep each topic's original first answer as the fallback
for (const k of ['food', 'traffic', 'japa']) if (G[k].ask && G[k].ask.length > 1) G[k].ask.push(G[k].ask.shift());
G.prices.ask.splice(1, 0, [/\b(other countries|abroad|everywhere|outside nigeria)\b/, ['From what I hear, prices went up in many countries 😔 but I think it hits harder here because salaries don’t move as fast.', 'I think many countries are feeling it too, but naira prices change faster 😩 That’s why it feels so heavy here.']]);
// plans: neutral wording (the specific ones are in SPEC)
const PLANS = {
  traffic: ['That could work 👍 Anything that cuts the traffic time is worth a try.', 'Try it for a week and see if the journey is better 🚌', 'Good idea, {n} 👍 Beat the traffic any way you can.', 'Smart 🙂 Test the new route for a week and see if the traffic is better.'],
  music: ['Good idea 🎶 Music makes everything better.', 'Nice, {n}! Enjoy the music 🎶', 'Love it 😄 Music is life.'],
  food: ['Good plan 😋 Home food is healthier and cheaper.', 'Nice, {n}! 🍲 Go for it, good food is worth it.', 'Love that 👍 Small changes to food add up.', 'Go for it 🍳 Practice makes the perfect pot of soup.'],
  health: ['Good plan 💪 Start small and stay steady for your health.', 'Nice, {n}! Your body will thank you 🙂', 'Love it 💪 Start slow and stay steady, your body will adjust.'],
  relationships: ['Good idea 💛 In a relationship, a sincere apology and a small surprise go far.', 'Nice, {n} 😄 Your babe will love that.', 'That’s sweet 💛 Love needs effort like that.'],
  party: ['Nice plan 🎉 You’ll look sharp at the party.', 'Go and enjoy the party, {n} 😄 Dance well for me.', 'Good idea 👍 Sort the party outfit early.'],
  movies: ['Good plan 🍿 Make it a movie night.', 'Nice, {n} 😄 Enjoy the movie.', 'Go for it 🎬 Pick a light and funny movie.'],
  learning: ['Good plan 💪 One hour of practice a day adds up fast.', 'Nice, {n}! Start with a small project to practise and learn 🙂', 'Smart 👍 Learning a new skill is always worth it.'],
};
for (const k of Object.keys(PLANS)) G[k].plan = PLANS[k];
// asked the AI something the topic lists don't cover
G.party.ask.unshift([/\b(can you dance|do you dance)\b/, ['Me? I can’t dance, I’m an AI 😂 But I’d be the best DJ at the party.', 'I have no legs to dance 😂 But I love party gist.']], [/\b(do you like|you like)\b/, ['I think a party is fun 🎉 The music, the food, the dancing. I just watch from the server 😄', 'I like party gist 😄 Owambe is a whole culture.']]);
G.party.ask = G.party.ask.filter(([rx]) => !/\bgo\|attend/.test(rx.source));
G.festive.ask.unshift([/\b(do you celebrate|celebrate)\b/, ['Me? I’m an AI, so I celebrate Christmas by staying online all season 😄🎄', 'I don’t celebrate Christmas myself, but I love the festive mood in the chats 🎄']]);
G.movies.ask = G.movies.ask.map(([rx, a]) => [rx, a.map((x) => /movie|film|series|nollywood|cinema/i.test(x) ? x : x.replace(/ 🍿| 🎬/, ' movie 🎬'))]);
G.football.ask.forEach(([, a]) => a.forEach((x, i) => { if (!/football|match|team|league|goal|player/i.test(x)) a[i] = x.replace(/⚽?$/, ' Football is like that ⚽'); }));
// how the AI keys line up with the older topic module (so its "really?" / "why?" follow-ups keep working)
const KEYS = Object.keys(G);
// topics the older module (team-ai-topics.js) already opens well; gist only takes them in a running story or a question
const OLD = new Set(['traffic', 'food', 'health', 'family', 'faith', 'weekend', 'party', 'football', 'music', 'movies', 'phone', 'prices', 'power', 'festive', 'weather']);

// ---------- reading a message ----------
const BRIDGE = /^\s*(?:(?:anyway|anyways|speaking of (?:that|which|this)|talking of (?:that|which)|that reminds me|on another note|on a different note|by the way|btw|ehen|ehn|abeg|so|meanwhile|before i forget|oh|ohh|omo|chai|lol|okay|ok|guess what|you know what|wait|but|and|then|also|haha|hahaha|honestly|true|yeah|yes|no)\b[\s,!.:;-]*)+/i;
const STRONG_WORK = /\b((the|my|final|this|that|a|each|every) video|loudness|how loud|reels?|youtube video|aspect ratio|dimensions?|resolution|what size|video ?\d|tola|client'?s?|customer|due|deadline|brief|reviews?|submit\w*|task|piece|project|score|rating|bonus|pay ?slip|payday|polic(y|ies)|hr\b|admin|boss|footage|flyer|logo|caption|hashtags?|lufs|fps|dpi|export\w*|bleed|cmyk|thumbnail|render\w*|premiere|capcut|teammates?|coworkers?|colleagues?|ada|grace|work on|next for me|my plan|send it|the team)\b/i;
const SERIOUS = /\b(died|dead|death|passed( away| on)?|burial|funeral|mourn\w*|grie\w*|bereave\w*|rip|hospital|admitted|accident|surgery|operation|kidnap\w*|robbed|robbery|attacked|stabbed|fire outbreak|sick|ill|illness|malaria|typhoid|fever|cough|vomit\w*|pregnan\w*|miscarri\w*|divorce|broke up|break ?up|sacked|fired|depress\w*|suicid\w*|kill myself|end it all|can'?t cope|cannot cope|panic attack|anxiety|abuse\w*|beat me|police)\b/i;
const BLOCKED = /\b(can'?t|cannot|can not|unable|won'?t|not able|stopp?(ed|ing)? me|delay\w*|slow\w* me)\b[^.?!]*\b(work|edit\w*|render\w*|upload\w*|send|finish|export|download|submit)\b|\b(work|edit\w*|render\w*|upload\w*)\b[^.?!]*\b(can'?t|cannot|unable|stopped|not working)\b/i;
const QUESTION = /\?\s*$|^\s*(do|did|does|have|has|had|would|will|can|could|should|shall|is|are|was|were|what|who|whom|which|how|why|where|when|any|which)\b|\b(do you think|what would you|what do you think|your favou?rite|any tips?|any advice|suggest|recommend|what should i|should i|would you|have you (ever )?|do you (ever|even|like|support|have|know|pray|believe|celebrate))\b/i;
const PLANQ = /^\s*(i will|i'll|ill|i want to|i wanna|i am going to|i'm going to|im going to|i'm gonna|i am gonna|maybe i|i might|i may|i am thinking of|i'm thinking of|im thinking of|thinking of|i plan|i'm planning|i am planning|next week|tomorrow i|i need to|i should|let me|i have started|i've started|i started|i am trying|i'm trying)\b/i;
const NEG0 = /\b(lost|pain\w*|terrible|bad|worst|angry|vex\w*|tired|crazy|mad|expensive|costly|failed|fail|hard|headache|cr(y|ied)|stuck|late|broke|scared|fear|annoy\w*|frustrat\w*|wahala|problem|sad|miss|aching|ache|can'?t|cannot|not|never|nothing|too (small|much|long|hot|cold|expensive)|double|shout\w*|fight\w*|almost|forgot|ignor\w*|wasted|stress\w*|robbed|cracked|cracking|finish(ed|es)? (too|so) fast|no light|took light|disappoint\w*|boring|sweat\w*|soaked|flood\w*|harmattan)\b/i;
const NEG = { test: (x) => !/\b(can'?t|cannot) wait\b/.test(x) && NEG0.test(x) };
const POS = /\b(can'?t wait|cannot wait|happy|won|win|beautiful|nice|great|enjoy\w*|love[ds]?|sweet|best|amazing|finally|excited|proud|blessed|fun|delicious|new|bought|smooth|free road|steady|cool weather|congrat\w*|so good|lovely|perfect)\b/i;
const REACT_RX = /^\s*(lol|lmao|lmfao|haha\w*|hehe|😂|🤣|😅|😄|e no easy|no be small thing|na so|na wa|omo|chai|chei|wow|mad o|madness|true( talk)?|honestly|i hear you|i feel you|aww+|okay o|ok o|fair|see answer|you dey whine|you are (funny|not serious|dodging|too much|wise|right)|you no serious|you are a (comedian|clown)|good answer|haha good answer|diplomatic|e be like|exactly|abi|sharp|noted o|thanks love doctor|okay chef|kai|ehen|wahala)\b/i;
const BACKQ = /\b(where were we|where did we stop|what were we (talking|gisting|saying|discussing)( about)?( before)?|what was i saying|where was i|remind me what we were (talking|saying|discussing)( about)?|what were we on|what was the gist|back to (our|the) (gist|talk|story|matter|conversation))\b/i;

const norm = (s) => String(s || '').toLowerCase().replace(/[’`]/g, "'");
const strip = (s) => { let t = norm(s).trim(); for (let i = 0; i < 3; i++) { const u = t.replace(BRIDGE, '').trim(); if (u === t) break; t = u; } return t; };
const WEAK = { weather: /^(hot|heat|sun|sunny)$/, traffic: /\b(road|roads|car|drive|driving|driver)\b/, health: /\b(sleep\w*|rest|body|fit|awake)\b/, faith: /^(blessing)$/, weekend: /\b(visit\w*|chill\w*|saturday|sunday|friday)\b/, party: /\b(celebrat\w*|event|outfit|dance|dancing|guests?)\b/, social: /\b(online|status|ig|youtube|reels?)\b/, learning: /\b(improve|practi[cs]e|study\w*)\b/, money: /\b(money|salary|spend\w*|sell\w*)\b/, prices: /\b(cost|rent|bread|beans|pepper|garri)\b/, phone: /\b(screen|charg\w*)\b/, family: /\b(home)\b/, festive: /\b(village)\b/ };
function score(t) {
  const out = [];
  const parts = String(t).split(' \u0001 ');
  for (const k of KEYS) {
    let best = 0;
    for (const p of parts) { const m = p.match(new RegExp(G[k].rx.source, 'gi')); if (!m) continue; let v = 0; let wk = 0; for (const w of m) { const multi = w.trim().split(/\s+/).length > 1; if (!multi && WEAK[k] && WEAK[k].test(w.toLowerCase())) wk += 0.5; else v += (multi ? 2 : 1); } v += Math.min(wk, 0.5); best = Math.max(best, v); }
    if (best) out.push([k, best]);
  }
  const pos = (k) => { const m = String(t).search(new RegExp(G[k].rx.source, 'i')); return m < 0 ? 1e9 : m; };
  return out.sort((a, b) => b[1] - a[1] || pos(a[0]) - pos(b[0]));
}
const PRON = /^(he|she|they|him|her|them|his|their)\b/;
// topics that naturally run into each other inside one story (no light -> the heat; prices -> cooking at home)
// a detail that belongs to the story already running (no light -> "I slept with the window open because of heat";
// prices -> "I have started cooking at home more"; japa -> "I will miss my family"): [current topic, the other topic, the link]
const NEAR = [['family', 'health', /\b(has a cold|fever|sick\w*|malaria|cough\w*|catarrh|hospital|drugs?|medicine|better|okay|well)\b/], ['family', 'weather', /\b(has a cold|have a cold|caught (a )?cold)\b/], ['health', 'weather', /\b(has a cold|have a cold|caught (a )?cold)\b/], ['festive', 'food', /\b(rice|chicken|jollof|meat|turkey|drinks?)\b/], ['party', 'food', /\b(rice|chicken|ate|so much food|jollof|meat|small chops|drinks?)\b/], ['movies', 'prices', /\b(popcorn|tickets?|expensive|price\w*|cost\w*)\b/], ['movies', 'food', /\b(popcorn|snacks?)\b/], ['family', 'weekend', /\b(visit\w*|see them|go and see|on (saturday|sunday))\b/], ['power', 'food', /\b(fridge|freezer|spoil\w*|melt\w*)\b/], ['health', 'phone', /\b(before bed|at night|screen time|bed)\b/], ['weekend', 'food', /\b(rice|cook\w*|jollof|suya)\b/], ['festive', 'health', /\b(rest)\b/], ['weather', 'traffic', /\b(car|cars)\b/], ['relationships', 'weekend', /\b(take her|take him|where to take)\b/], ['power', 'money', /\b(fuel|diesel|petrol|gen)\b/], ['power', 'phone', /\b(fan)\b/], ['weather', 'phone', /\b(fan)\b/], ['power', 'weather', /\b(heat|hot|window|fan|sweat\w*)\b/], ['prices', 'food', /\b(cook\w* at home|stopped buying|buying (lunch|food)|outside|eat less|cheaper)\b/], ['prices', 'money', /\b(save|saving|budget|side business|side hustle|business|hustle)\b/],
  ['japa', 'family', /\b(miss|leave|leaving)\b/], ['family', 'festive', /\b(come home|home for)\b/], ['festive', 'family', /\b(together|whole family|my people)\b/], ['phone', 'social', /\b(data|online)\b/], ['faith', 'weekend', /\b(saturday|sunday|every week)\b/],
  ['movies', 'weekend', /\b(this weekend|on saturday|tonight)\b/], ['music', 'festive', /\b(december|another one)\b/], ['party', 'festive', /\b(december)\b/], ['traffic', 'weather', /\b(rain\w*|flood\w*)\b/], ['social', 'party', /\b(dance|dancing)\b/], ['health', 'food', /\b(sugar|eat less|portion)\b/], ['money', 'prices', /\b(rent|cost)\b/], ['weather', 'traffic', /\b(road|bus|trek\w*)\b/], ['weekend', 'health', /\b(sleep\w*|rest|lie in|noon)\b/], ['party', 'weekend', /\b(saturday|sunday)\b/], ['family', 'health', /\b(headache|tired)\b/], ['relationships', 'phone', /\b(repl\w*|text\w*|message\w*|call\w*)\b/]];
const near = (a, b, t) => NEAR.some(([x, y, rx]) => x === a && y === b && rx.test(t));
const SHIFT = /^\s*(anyway|anyways|changing topic( small)?|change of topic|different topic|new topic|speaking of|talking of|that reminds me|on another note|on a different note|by the way|btw|ehen|abeg|meanwhile|before i forget|guess what|you know what|okay so|so guess|quick one)\b/i;
const CONT = /^\s*(but|and|because|cos|coz|plus|then|even|na)\b/i;
function topicOf(t, cur, raw) {
  const s = score(t); raw = raw == null ? t : raw;
  if (cur && G[cur] && (PRON.test(t) || /\b(another one|the next one|that one)\b/.test(t))) return cur;
  if (!s.length) return null;
  if (!cur || !G[cur]) return s[0][0];
  if (s.some(([k, c]) => k === cur && c >= s[0][1])) return cur;
  const [bk, bs] = s[0]; const shift = SHIFT.test(raw);
  if (!shift && CONT.test(raw) && bs < 2) return cur;   // "but I will miss my family" (still japa)
  const multi = (String(t).match(new RegExp(G[bk].rx.source, 'gi')) || []).some((w) => /\s/.test(w.trim()));
  if (!shift && near(cur, bk, t) && (bs <= 1.5 || (bs <= 2.5 && !multi))) return cur;   // "I have started cooking at home more" (still prices)
  return bk;
}
function firstOf(ctx) { return String((ctx && ctx.name) || '').split(/\s+/)[0] || 'there'; }

// the topic of the last few worker messages (a work message or a long gap ends it)
const BREAKK = new Set(['greet', 'howareyou', 'thanks', 'bye', 'back', 'away', 'joke', 'repeat', 'confused', 'memory', 'datetime', 'who', 'app', 'newhere', 'done', 'busy', 'sorry', 'praise', 'chat', 'tired', 'sad', 'stressed', 'happy', 'fine', 'personal']);
const ACK = /^(lol |haha |okay |ok )?(ok(ay)?|alright|fair|cool|nice|true|lol|lmao|haha+|hmm+|i see|noted|sure|perfect|makes sense|thanks?|thank you)( o| oo| true| thanks| then)?[!. ]*$/;
const words0 = (q) => String(q || '').trim().split(/\s+/).filter(Boolean).length;
// a gist is running: the last AI reply was gist talk and a topic was set a turn or two ago
const fresh0 = (ctx, hist, now) => { const ci = currentInfo(ctx, hist, now); const m = ctx && ctx.mem; const lt = m && Array.isArray(m.topics) && m.topics[m.topics.length - 1]; return !!(ci.k && ci.age <= 2 && lt && now - lt.at < 15 * 60000); };
// a real work errand or question: a client, brand or task named, a teammate asked to do something, work deadlines
const ERRAND = /\b(target (market|audience)|who are we (speaking|talking) to|brand (guide|colou?rs?|voice|book)|colou?r (palette|codes?)|slogan|tagline|mission|stand for|what does .{2,40} do|how many hours|hours (do i|left|remaining)|by when|when (do|does|must|should) (they|it|we|i)\b.*\b(need|ready|deliver|submit|done)|when do they need|must .{2,30} be ready|raw (footage|files)|carousel|blog (setup|post)|tiktok series|motion graphics|intro video|storyboard|mock ?up|landing page|website|banner|deck|proposal|invoice|contract|meeting (has )?moved|services|(do|does) we (offer|sell|do)|what do i (need|have) to do|what should i (do|work on) (now|next|today|first)|i want to know (what|who|which|how|when|where|if|whether) (?!you\b|u\b)|(our|the|this) company|ceo|founder|on my plate|pending for me|start (with )?first|which one should i|software|keeps? crashing|crash(es|ed|ing)|my system|battery is (dying|low|almost)|laptop (is )?(dying|dead|off)|allowance|offline|(not|never) been paid|(haven't|have not|hasn't|has not) (been )?paid|let (everybody|everyone|the team|all) know|tell (everybody|everyone)|announce\w*|folder|drive link|upload\w*|send (him|her|them)|heading (out )?(for|to) (lunch|break)|going (for|to) (lunch|break)|out for lunch|first digitals|vision|founded|no network|network (is )?(bad|down|off)|(computer|laptop|system|pc|phone) (just |will |would |does |did |is |has )?(not |n't |refuse to |refused to )?(broke|crash\w*|died|dead|working|work|turn(ing)? on|start\w*|boot\w*|charg\w*|stopped|hang\w*|freez\w*)|broke ?down|to-?do( list)?|(inform|remind|tell|notify|update|ping|message|let) (hr|the team|the admin|admin|everyone|everybody|all|my team|the client|the group)|public holiday|on leave|update (their|your|my) (tasks?|status))\b/i;
const NAMECMD = /\b(ping|tell|ask|remind|message|notify|inform|text|dm|let) [A-Z][a-z]+\b/;
function workErrand(q, fx, ctx) {
  const raw = String(q || ''); const both = raw + ' ' + String(fx || '');
  if (ERRAND.test(raw) || ERRAND.test(String(fx || '')) || NAMECMD.test(raw)) return true;
  if (/\b(editing|designing|working on|shooting|finishing|rendering|exporting) (the |my |a |this )?\S+/i.test(raw) && /\b(video|design|flyer|reel|post|carousel|logo|edit|project|ad|campaign)\b/i.test(raw)) return true;
  const names = [...((ctx && ctx.clients) || []).map((c) => c && c.name), ...((ctx && ctx.tasks) || []).map((t) => t && t.client), ...((ctx && ctx.tasks) || []).map((t) => t && t.title), ...((ctx && ctx.clients) || []).map((c) => c && c.brand && c.brand.name)].filter((x) => x && String(x).length >= 4);
  const low = both.toLowerCase();
  if (names.some((n) => low.includes(String(n).toLowerCase()))) return true;
  const team = ((ctx && ctx.team) || []).map((p) => p && String(p.name || '').split(/\s+/)[0]).filter((x) => x && x.length >= 3);
  if (team.some((n) => new RegExp('\\b(ping|tell|ask|remind|message|notify|inform|text|dm|let|call|send|give|forward|share|cc)\\b[^.?!]{0,12}\\b' + n + '\\b', 'i').test(raw))) return true;
  return false;
}
// a general opinion question about the running story
const OPINION = /\b(is it (like this|the same|so)|how (can|do|does|should|would|will) (people|we|they|one|anyone|the government|government|nigerians?|someone)|what (can|should) (people|we|they|one|the government|government) do|why (is|are) (it|things|everything|prices|people)|do you think|what do you think|how do you know|any (\w+ )?(tips|ideas|advice)|worth it|what would you (do|say|advise)|is (it|that|this) (normal|good|bad|wise|okay))\b/;
const OPL = { power: 'the light situation', weather: 'flooding and the weather', prices: 'these prices', traffic: 'traffic', money: 'money matters', japa: 'japa', phone: 'phones and data', social: 'online drama', family: 'family matters', health: 'health', relationships: 'relationships', learning: 'learning something new', food: 'food', festive: 'the festive season', party: 'owambe life', faith: 'faith', weekend: 'weekends', music: 'music', movies: 'movies', football: 'football' };
const opinion = (P) => { P = { ...P, label: OPL[P.key] || P.label }; return [`Honestly, I think ${P.label} is a struggle in many places 😅 People cope with small, steady steps and by helping each other.`, `Hmm 🤔 I think with ${P.label}, it’s about doing what you can control, and not carrying it alone.`, `Good question 🙂 From the gist I hear, ${P.label} is tough for many people. Small plans and patience help.`]; };
function currentInfo(ctx, hist, now) {
  const m = ctx && ctx.mem; const lt = m && m.lastTopic;
  const me = (hist || []).filter((h) => h.from !== 'ai'); const win = [];
  for (let i = me.length - 1; i >= 0 && win.length < 4; i--) {
    const t = strip(me[i].text); if (STRONG_WORK.test(t)) break;
    if (ACK.test(norm(me[i].text))) continue; // "okay o", "lol true", "okay thanks" keep the story going
    let kk = null; try { kk = talk().detect(me[i].text); } catch (_) { kk = null; }
    if (kk && BREAKK.has(kk) && !score(t).length) break;
    win.unshift(me[i].text);
  }
  // replay the last few messages in order, carrying the topic (so "another one in December" stays on the concert)
  let c = null; let hit = -1;
  win.forEach((raw, i) => { const t = strip(raw); const k = topicOf(t, c, norm(raw)); if (k) { c = k; hit = i; } });
  if (c) return { k: c, age: win.length - 1 - hit };
  if (lt && G[lt.k] && now - lt.at < 10 * 60000) return { k: lt.k, age: 3 };
  return { k: null, age: 9 };
}
const current = (ctx, hist, now) => currentInfo(ctx, hist, now).k;

// pick a reply the worker has not seen lately
function pick(list, ctx, hist, seed, n) {
  const first = firstOf(ctx); const fill = (x) => x.replace(/\{n\}/g, first);
  const recent = new Set([...((ctx && ctx.recent) || []).map((r) => String(r.text || '')), ...(hist || []).filter((h) => h.from === 'ai').map((h) => String(h.text || ''))]);
  let said = null; try { const M = mm(); if (M && ctx && ctx.mem) said = M.recentSaid(ctx.mem, 14); } catch (_) { said = null; }
  const H = mm() && mm().hash;
  const ok = list.map(fill).filter((x) => !recent.has(x) && !(said && H && said.has(H(x))));
  const pool = ok.length ? ok : list.map(fill);
  return pool[Math.abs(seed) % pool.length];
}
function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

const REACTS = {
  laugh: ['Haha 😄 I’m here all day.', '😂 I try small.', 'Lol, glad I made you laugh 😄', 'Hehe 😄', '😂😂 You’re enjoying me today.', 'Haha, I have my moments 😄'],
  tease: ['Haha, I have to stay neutral 😄', 'Lol, an AI is allowed to dodge small 😂', 'I’m only being honest 😄', 'Haha, I’m a diplomat at heart 😂', 'Lol, I know my limits 😅', 'Haha, you caught me 😂'],
  agree: ['E no easy at all 😅 But we dey push.', 'Na so we see am 😄', 'True talk 🙂', 'Honestly 😅', 'Omo 😅 Life is a whole movie.', 'Chai 😩', 'Na wa o 😂', 'Exactly 🙂', 'Mad o 😂', 'I feel you 💛', 'You said it 😄', 'Kai 😅 This life sef.'],
  warm: ['💛 Anytime.', 'Aww 💛', 'I’m here for you 💛', 'Glad you think so 😊', 'Anytime, {n} 🙂', 'Thank you 😊 I enjoy our gist.'],
  nice: ['Glad you like it 😊', 'Happy to help 🙂', 'Nice, go for it 😄', 'I thought so too 😄', 'Great 🙌 Let me know how it goes.'],
  ok: ['Okay o 😄', 'Alright 🙂', 'Cool 😄', 'Fair enough 🙂', 'Noted 👍', 'Sure thing 😄'],
};
function reactKind(t) {
  if (/^(lol|lmao|haha|hehe|😂|🤣)/.test(t) && !/\byou\b/.test(t)) return 'laugh';
  if (/\b(you are|you're|you dey|you no|see answer|good answer|diplomatic|dodg\w*|scared to pick|chef|doctor|not serious|funny|comedian)\b/.test(t)) return /\b(thanks|thank|wise|right|good|part of my family|sweet)\b/.test(t) ? 'warm' : 'tease';
  if (/\b(i hear you|aww|thank|thanks|part of my family|love you)\b/.test(t)) return 'warm';
  if (/^(okay|ok|fair|noted|alright|cool|sure)\b/.test(t)) return 'ok';
  if (/\b(nice|good|great|lovely|sweet|perfect|smart) (idea|one|point|plan|advice|suggestion)|sounds (good|nice|great|like a plan)|that'?s (true|a good|nice|smart)|i like (that|it)\b/.test(t)) return 'nice';
  return 'agree';
}

// ---------- a teammate's good news ("Ada helped me with the design today", "she always shares her lunch") ----------
const TEAMBAD = /\b(not replying|no reply|ignor\w*|late|rude|lazy|didn'?t|did not|won'?t|hasn'?t|has not|refus\w*|complain\w*|report\w*|issue|problem|fight\w*|quarrel\w*|insult\w*|shout\w*|vex\w*|angry|steal\w*|stole|blame\w*|wrong|bad|slow|sick|leave|left|quit|resign\w*)\b/;
const TEAMGOOD = /\b(help(ed|s|ing)?|nice|kind|good|great|best|chat(ted)?|talk(ed)?|shared?|shares|showed|taught|teach\w*|said i am doing well|doing well|funny|sweet|lunch|together|each other|love working|amazing|patient|support\w*)\b/;
function teamNews(T2, raw, ctx, hist, now) {
  if (QUESTION.test(raw)) return null;
  const names = ((ctx && ctx.team) || []).map((p) => String((p && p.name) || '').split(/\s+/)[0].toLowerCase()).filter((x) => x.length > 2);
  const nameRx = names.length ? new RegExp('\\b(' + names.join('|') + ')\\b') : null;
  const lastMe = [...(hist || [])].reverse().find((h) => h.from !== 'ai'); const lastT = lastMe ? strip(lastMe.text) : '';
  const about = (x) => (nameRx && nameRx.test(x)) || /\b(the team|my teammates?|my colleagues?|everybody (at|in) (work|the office))\b/.test(x);
  const cont = PRON.test(T2) && lastT && about(lastT) && TEAMGOOD.test(lastT);
  if (!(about(T2) || cont)) return null;
  if (TEAMBAD.test(T2) || /\b(due|deadline|review|video ?\d|client|task|brief|submit|send|assign|pay|score)\b/.test(T2) || !TEAMGOOD.test(T2)) return null;
  const who = (nameRx && (T2.match(nameRx) || lastT.match(nameRx) || [])[1]) || '';
  const Who = who ? who[0].toUpperCase() + who.slice(1) : 'The team';
  const seed = hashStr(raw) + Math.floor(now / 60000);
  return { text: pick([`${Who} is a gem 💛 Good teammates make the work lighter.`, `Love to hear that 😄 ${who ? Who + ' is' : 'The team is'} one of the good ones on the team.`, `That’s the team spirit 🙌 Tell ${who ? Who : 'them'} I said well done.`, `Aww 💛 A helpful teammate is a blessing.`, `Nice! 😄 ${who ? Who + ' really looks out for the team.' : 'Everybody on the team helping each other is the best.'}`, `That’s lovely 💛 Working with good people on the team makes all the difference.`], ctx, hist, seed), talk: 'gist', topic: 'team' };
}
// ---------- a client wearing the worker out ("Tola keeps changing her mind", "this client is stressing me") ----------
function clientFrustration(T2, raw, ctx, hist, now) {
  if (QUESTION.test(raw)) return null;
  const clients = ((ctx && ctx.tasks) || []).map((x) => String(x.client || '').split(/\s+/)[0].toLowerCase()).filter(Boolean);
  const who = new RegExp('\\b(client|customer' + (clients.length ? '|' + clients.join('|') : '') + ')\\b');
  if (!who.test(T2)) return null;
  if (!/\b(keeps? changing|changing (her|his|their) mind|changed (her|his|their) mind( again)?|not easy|stressing|stressful|stress(ed)? me|wahala|difficult|annoying|tiring|frustrat\w*|third time|fourth time|again and again|never satisfied|too demanding|demanding)\b/.test(T2)) return null;
  if (/\b(said|says|wants|asked for|asking for|told me to)\b[^.]*\b(caption|music|colou?r|logo|change|lower|bigger|smaller|shorter|longer)\b/.test(T2) && !/\b(keeps?|again)\b/.test(T2)) return null; // a real request: the work side relays it
  const seed = hashStr(raw) + Math.floor(now / 60000); const first = firstOf(ctx);
  return { text: pick([`I understand, ${first} 😩 Clients changing their minds is tiring. Ask for all the changes in one message, then do them in one go.`, `That’s tough 💛 You’re doing well to stay patient. Put the client’s changes in a list and confirm it before you start.`, `Sorry, ${first} 🙏 Breathe. A short message like “Here’s what I have, please confirm before I continue” saves a lot of back and forth with the client.`, `I hear you 😔 Some clients take time to settle. Keep your replies calm, and tell me if you want help writing to them.`], ctx, hist, seed), talk: 'stressed', topic: 'clientstress' };
}

const TALKOF = (k) => (k === 'weather' || k === 'food' ? k : 'gist'); // the same kinds the everyday talk side uses
// ---------- the reply ----------
// observe's answers gist may replace: only its plain "that's a lot" kind, when the message is clearly everyday gist
const SOFT = new Set(['stress', 'stressed', 'mood', 'feeling', 'tired']);
let K = null; const know = () => { if (K === null) { try { K = require('./team-ai-know.js'); } catch (_) { K = false; } } return K || null; };
const KNOWQ = /\b(size|sizes|ratio|dimensions?|how long should|sites?|where (can|do) i (get|find|download)|free (music|stock|photos?|fonts?|images?|sounds?)|royalty|copyright\w*|best way to (share|send)|tips for (writing|making|editing|shooting)|when should (we|i) post|best time to post|meaning of|what does [a-z ]+ mean|how do i (light|shoot|edit|export|record|mix|grade|design|film)|choppy|lagg\w*|slow and|business video|for (a |my )?(client|business|brand)|ads?\b|roas|engagement|algorithm|captions?)\b/;
const NOTGIST = /\b(not listening|don'?t understand|you('re| are) (wrong|not getting)|that'?s (wrong|not what)|not what i (asked|said|meant)|i (meant|mean)\b|answer (my|the) question|emergency|lost my|i lost (my )?(grand|mum|mom|dad|father|mother|brother|sister|uncle|aunt|friend|cousin|wife|husband|baby|son|daughter)|work again|weekend work|got flagged|lucky me|oh (great|brilliant|wonderful|nice)|just great|(laptop|system|computer|pc|charger|mouse|keyboard|hard ?drive|headphones?|headset|camera|mic|monitor|screen|router|modem|phone)\b[^.]{0,20}\b(spoil\w*|don spoil)|don finish|no dey|no come|not coming|stopped working|not working|can'?t (work|edit|send|upload)|cannot (work|edit|send|upload))\b/;
function gist(q, fx, ctx, now, hist, obs) {
  if (!q || (ctx && (ctx._clause || ctx._noGist)) || process.env.FD_NO_GIST === '1') return null;
  const generalQ = /^(how|what|why) (do|can|does|should|would) (people|nigerians|they|others|everyone|anyone)\b/.test(norm(q));
  if (obs && !(obs.talk && SOFT.has(String(obs.observed || obs.talk))) && !generalQ) return null; // observe found something real (not "how do people work without light?")
  if (NOTGIST.test(norm(q) + ' ' + norm(fx || ''))) return null;
  if (!(/\?|\b(when|how much|how long|what|which|deadline|due|time left|my video|plan|task|client said)\b/.test(norm(q) + ' ' + norm(fx || '')) || obs)) { const raw = norm(q); hist = hist || []; now = now || Date.now();
  if (/\b(tired of|sick of|fed up with|so done with) (these|this|the|all these|all this|my) (revisions?|corrections?|changes|edits|client\w*|work|job|deadlines?)\b/.test(raw)) { const first = firstOf(ctx); return { text: pick([`I get it, ${first} 😔 Revisions on revisions is tiring. Ask for all the changes in one message, then do them in one go.`, `That’s a lot 🙏 You’re doing well to keep going. One round at a time, then rest.`, `I hear you 😩 It’s hard when it keeps coming back. Take a breath; you’ve got this.`], ctx, hist, hashStr(raw) + Math.floor(now / 60000)), talk: 'stressed' }; }
  { const lastMes = [...hist].reverse().filter((h) => h.from !== 'ai').slice(0, 2); const lm = lastMes.map((h) => norm(h.text)).join(' | ');
    if (/\b(tired of|sick of|fed up|frustrat\w*|revisions?|too much work|stress\w*|overwhelm\w*|exhaust\w*|not easy|is hard|so hard|difficult)\b/.test(lm) && /\b(three times|two times|\d+ times|again and again|already|just want to (finish|rest|sleep|go home|be done)|when will (it|this) end|no (strength|energy)|cannot (continue|do this)|can't (continue|do this)|finish and rest|want to rest)\b/.test(raw) && !/\?$/.test(String(q).trim())) {
      const first = firstOf(ctx);
      return { text: pick([`That’s a lot, ${first} 😔 Doing it over and over is tiring. You’re nearly there, then rest properly.`, `I hear you 🙏 Repeating the same thing is draining. Take a short break, then one last push.`, `Ah, that’s tough 😩 You’ve really put in the work. Finish this part and rest, you deserve it.`], ctx, hist, hashStr(raw) + Math.floor(now / 60000)), talk: 'stressed' };
    }
  }
  }
  { // how the worker feels, "how is your side?", "see you in a bit": the everyday talk side (it reads these by meaning too)
    const x = strip(fx || q) || norm(q);
    if (/^(i am|i'm|im|i feel|i'm feeling|i am feeling|feeling|today is|today has been|my day (is|has been)|something (good|bad|nice|funny) happen\w*|not too bad|doing (fine|okay|ok|good|well|great)|all (good|well))\b/.test(x) && x.split(/\s+/).length <= 8 && !/\b(eat|hungry|cook|food|sleep|traffic|rain|light|nepa|church|match|movie|song|music|phone|data|money|price|visa|babe|party|owambe|weekend|christmas)\w*/.test(x) && /\b(great|good|bad|well|okay|ok|fine|alright|mood|tired|sleepy|sad|happy|down|low|unmoti\w*|motivated|weak|sick|stressed|bored|lonely|excited|happen\w*|o)\b/.test(x)) return null;
    if (/^(i am|i'm|am|i have|i've) (just )?(back|returned|come back)\b|^back (from|to|at)\b/.test(x)) return null;
    if (/^(i am|i'm|am|i feel|feeling) (so |very |really |too )?(sleepy|weak|drained|exhausted|unhappy|moody)\b|^i (did not|didn't|could not|couldn't) sleep\b|^i slept (late|badly|poorly|very late|so late)\b|^my body (is|dey) (weak|tired|paining)|^my day is (going )?(bad|badly|rough|terrible)/.test(x)) return null;
    if (/^i (have|got) (a )?(small |slight |bad |terrible |serious )?(headache|stomach ?ache|cold|catarrh|fever|body pain)|my head (is|dey) (aching|banging|spinning|paining)/.test(x)) return null;
    if (/\b(how (is|was) (today|the day|life) treating you|how you dey|how body|how (is|are|was) (your side|things|you|life|your day|everything)|are (you|u) (doing )?(alright|okay|ok|well|fine|good|awake|there)|(just )?checking (on|up on) you|you dey\??$|how far\??$)\b/.test(x)) return null;
    if (/\b(bye|see you|see u|talk later|ttyl|good ?night|catch you later|signing off|logging off|i'?m off|later then)\b/.test(x)) return null;
    if (/^(that is|that's|thats|this is|so|very|too) (funny|hilarious|nice|good|cool|sweet)\b/.test(x)) return null;
  }
  if (/\b(what (s\w*|do|must|can) i (do|work on|start) (now|next|today|first|right now)|what i (need|have) to do (now|next|today)|what to do (now|next|today)|tell me what to do|give me (my )?(tasks?|work|plan))\b/.test(norm(q) + ' ' + norm(fx || ''))) return null; // "I am back from lunch, what should I do now"
  if (/^((i am|i'm|am|i dey) )?(in|at|on|going for|off to|heading to|joining) (a |the |my )?(meeting|call|zoom|class|lecture)\b/.test(norm(q))) return null;
  if (/\b(back soon|brb|be right back|be back|back later|back in a (bit|min\w*|moment|few))\b|^(off to|heading to|heading out|stepping out)\b/.test(norm(q))) return null; // away for a bit
  if (/\b(just (started|joined|resumed) (\w+ing|work\w*|here)|new here|my first (day|week) (here|at work))\b/.test(norm(q) + ' ' + norm(fx || ''))) return null;
  if (/\b(salary|alert|pay)\b.*\b(entered|came|landed|dropped|has come)\b|\bjust got paid\b/.test(norm(q) + ' ' + norm(fx || ''))) return null;
  if (/\b(today'?s? date|date today|what day is (it|today)|what (is )?the (date|time)|wh?at time is it|which day is today)\b/.test(norm(q) + ' ' + norm(fx || '').replace(/\btoday date\b/, "today's date")) || /\b(today|todays) date\b/.test(norm(q))) return null;
  if (words0(q) <= 5 && /\b(thanks?|thank you|thx|got it)\b/.test(norm(q))) return null;
  if (/^(tell|say|give)( me)? (an?\w*|one more|anoda|antoher|anotha)( one| joke)?[!. ]*$|\b(another|antoher|anotha|anoda|one more) joke\b|^(another|antoher|anotha|anoda|one more)( one)?( please| pls| abeg)?[!. ]*$/.test(norm(q))) return null; // another joke
  if (/\b(off for (today|the day|tonight)|i am off\b|i'm off\b|logging off|signing off|calling it a day|done for (today|the day)|closing for (today|the day))/.test(norm(q))) return null; // bye // "got it, thanks"
  if (!fresh0(ctx, hist, now) && /\b(you|your|yourself|u)\b/.test(norm(q)) && /\?|^(do|are|can|have|where|what|how|who|did|will|would) /.test(String(q).trim().toLowerCase()) && !/\b(think|recommend|suggest|advice|advise|tips?|know any|heard)\b/.test(norm(q)) && (!score(strip(q)).length || /^(do you have (a |any )?(family|wife|husband|kids|children|friends|parents|siblings)|where are you from|where do you live|how old are you|are you married|do you (get|feel) (tired|sleepy|hungry|sad|bored)|what do you do\??$)/.test(norm(q)))) return null; // a personal question to the AI with no gist running
  if (/^(are|r) (you|u) (a |an )?(human|real|robot|bot|ai|person|machine|man|woman)\b|^who (are|r) (you|u)\b|^what are you\??$|^what are you (exactly|really)\b/.test(norm(q))) return null;
  if (/\b(when|how much|how long|what|wat|which|where)\b[^.!]*\b(due|deadline|time (do i|left|i have)|have left|my (video|task|work|plan|score)|next for me|left on)\b/.test(norm(q) + ' ' + norm(fx || ''))) return null; // a work question inside the gist
  now = now || Date.now(); hist = hist || [];
  const raw = norm(q); const both = raw + ' ' + norm(fx || '');
  if (both.length > 400) return null;
  const t = strip(q); const tf = strip(fx || q); const T2 = t === tf ? t : t + ' \u0001 ' + tf;
  const ci = currentInfo(ctx, hist, now); const cur0 = ci.k;
  const serious = cur0 === 'football' ? new RegExp(SERIOUS.source.replace('robbed|', ''), 'i') : SERIOUS;
  if (serious.test(both) || BLOCKED.test(both)) return null;
  const cf = clientFrustration(T2, raw, ctx, hist, now); if (cf) return cf;
  if (workErrand(q, fx, ctx)) return null; // "ping Halima...", "Urban Threads target market", "how many hours do I still have for the carousel"
  const tm = teamNews(T2, raw, ctx, hist, now); if (tm) return tm;
  const learning = /\b(learn\w*|course|tutorial|class)\b/.test(T2);
  if (STRONG_WORK.test(T2) && !learning) return null;
  if (learning && /\b(video ?\d|tola|client|due|deadline|brief)\b/.test(T2)) return null;
  // facts ("I live in Ikorodu"), "forget...", "what have we talked about?", "really?/why?" after an older topic: the memory side has them
  let early = null; try { early = tp().early(q, ctx, now, hist); } catch (_) { early = null; }
  const cur = cur0; const seed = hashStr(q) + Math.floor(now / 60000) + hist.length;
  // "where were we?"
  if (BACKQ.test(raw)) return back(ctx, hist, now, seed);
  if (early) return null;
  // greetings, thanks, bye, jokes, "lol", "I am hungry", "I'm tired"...: the everyday talk side has them, unless the
  // message is clearly about a topic ("Arsenal won again, I am so happy")
  let k = null; try { k = talk().detect(q) || (fx && fx !== q ? talk().detect(fx) : null); } catch (_) { k = null; }
  if (k === 'datetime' && /\bdate (ideas?|night|spots?|places?)\b|\b(on a|first|go on a) date\b/.test(t)) k = null;
  const words = t ? t.split(/\s+/).filter(Boolean).length : 0;
  const own = t ? topicOf(T2, null, raw) : null;   // the topic the message names by itself
  const k2 = t ? topicOf(T2, cur, raw) : null;      // the topic, read with the chat so far
  const ownScore = own ? score(T2)[0][1] : 0;
  const curFits = cur && G[cur] && ci.age <= 2 && (G[cur].spec || []).some(([rx]) => rx.test(t));
  if (k === 'done' && own && ownScore >= 1 && !STRONG_WORK.test(t) && !/\b(it|this|that)\b/.test(t)) k = null; // "I finished the first module" (not the work)
  if (k && !(['happy', 'sad', 'tired', 'stressed', 'chat', 'personal', 'food', 'weather'].includes(k) && ((own && ownScore >= 1 && words >= 5 && own !== 'health') || (curFits && words >= 4 && ['tired', 'food', 'weather', 'chat', 'personal'].includes(k) && !(k === 'tired' && cur === 'health'))))) return null;
  if ((/^(another|antoher|anotehr|anohter|one more|again|more|next)\b/.test(t) && words <= 4) || /\b(joke|jokes|tell me (another|anotehr|antoher|anohter|one more))\b/.test(raw)) return null;
  const isQ = QUESTION.test(t) || QUESTION.test(raw);
  if (isQ && !(generalQ && ci.age <= 2 && cur && /^(power|weather|prices|traffic|money|japa)$/.test(cur)) && (KNOWQ.test(T2) || (know() && (() => { try { return know().answer(fx || q, ctx) || know().answer(q, ctx); } catch (_) { return null; } })()))) return null;
  // is the chat in a gist right now? the AI's last reply was on a topic (gist or the older topic module)
  const rec = (ctx && ctx.recent) || []; const lastAt = rec.length ? Date.parse(rec[rec.length - 1].at || 0) : 0;
  const tops = (ctx && ctx.mem && Array.isArray(ctx.mem.topics)) ? ctx.mem.topics : []; const lastTop = tops[tops.length - 1];
  const lastReplyTopic = lastTop && lastAt && Math.abs(lastTop.at - lastAt) < 5000 ? lastTop.k : null;
  const lastAi = [...hist].reverse().find((h) => h.from === 'ai'); const la = String((lastAi && lastAi.text) || '');
  const chatty = !!lastAi && la.length < 800 && !/Here is your plan|This is waiting|is due in|due in \d|didn't quite get|I can help with:|Auto-reply|Video \d|caption for|\bLUFS\b|px\b/i.test(la);
  const fresh = !!(cur && ci.age <= 2 && (lastReplyTopic || chatty));
  // a short reaction the talk side has no word for ("e no easy o", "see answer 😂", "you are not serious") right after gist
  const lt = ctx && ctx.mem && ctx.mem.lastTopic; const live = lastReplyTopic && (fresh ? cur : lastReplyTopic);
  const startsMe = /^(i|i'm|im|i've|i'd|my|we|he|she|they|it|the|everybody|everyone|this|that|our|his|her|there)\b/.test(t);
  if (!isQ && live && ((!own && !startsMe && (words <= 5 || REACT_RX.test(raw) && words <= 7)) || (!t && REACT_RX.test(raw)))) {
    const rk = reactKind(t || raw);
    return { text: pick(REACTS[rk], ctx, hist, seed), talk: 'gist-react', weak: !REACT_RX.test(raw) || words <= 2, story: false, ...(G[live] ? { topic: live } : {}) };
  }
  if (!t) return null;
  // which topic: the message's own (new topics are all ours; the older topic module keeps its openers), or the running one
  let key = null;
  if (own && k2 && k2 !== own && fresh) key = k2;                       // a detail of the running story ("cooking at home" while on prices)
  else if (own && (!OLD.has(own) || (isQ && fresh) || (fresh && own === cur) || ownScore >= 1 || obs || (chatty && lastReplyTopic && ownScore >= 1))) key = own; // an opener: ours once a gist is running
  else if (!own && fresh) key = cur;                                     // no topic word: still the same story ("I was so shaken")
  if (own && !key && OLD.has(own)) return null;
  if (!key && !isQ && chatty && REACT_RX.test(raw) && words0(q) <= 4 && !own) return { text: pick(REACTS[reactKind(t || raw)], ctx, hist, seed), talk: 'gist-react', weak: true, story: false }; // "you are right" after a kind word
  if (key === own && ownScore < 1 && !fresh) return null; // only a weak word ("improve", "online") and no story running
  if (!key) return null;
  if (!own) { // no topic word of our own: if the older topics module hears another topic ("I just adopted a cat"), it answers
    let ot = null; try { ot = require('./team-ai-topics.js').detectTopic(q); } catch (_) { ot = null; }
    if (ot && ot !== key && !(isQ && fresh && OPINION.test(t))) return null;
  }
  const P = G[key];
  if (isQ) {
    if (!own && /\b(now|next|first|work|leave|pay|polic\w*|due|time|date|score|task)\b/.test(t)) return null;
    const aboutYou = /^(what|how) about you\??$|^and you\??$|^you nko\??$|^wetin about you\??$/.test(t);
    for (const [rx, ans] of P.ask) if (!aboutYou && rx.test(t)) return { text: pick(ans, ctx, hist, seed), talk: 'gist-ask', topic: key, weak: !own, story: fresh };
    // no matching answer: only a question about the AI itself, or "what do you think / what should I do" on this topic
    if (key === 'prices' && /\b(how much|price of|cost of|what is the price)\b/.test(t)) return { text: pick(['Omo, it’s far more than last year 😩 Prices change every week now. Everybody is feeling it.', 'Last I heard, the price has almost doubled 😔 Market prices are crazy now.', 'Too much 😩 The cost of food keeps rising. Buying in bulk with friends helps a bit.'], ctx, hist, seed), talk: 'gist-ask', topic: key, weak: false, story: true };
    if (fresh && OPINION.test(t)) return { text: pick(opinion(own && G[own] && own !== key ? G[own] : P), ctx, hist, seed), talk: 'gist-ask', topic: key, weak: false, story: true };
    const mine = /\b(you|your|yourself)\b/.test(t) || (!own && /\b(what should i do|what do i do|what would you do|any (tips|advice|ideas)|do you think)\b/.test(t));
    if (!mine || (!own && /\b(now|next|first|work|leave|pay|polic\w*|due|time|date|score|task)\b/.test(t))) return null;
    return { text: pick(P.me.concat(P.ask.length ? P.ask[0][1] : []), ctx, hist, seed), talk: 'gist-ask', topic: key, weak: !own, story: fresh };
  }
  if (words < 3 && !own) return null;
  // news, details and plans on the topic
  for (const [rx, ans] of (P.spec || [])) if (rx.test(t)) return { text: pick(ans, ctx, hist, seed), talk: TALKOF(key), topic: key, weak: !own, story: fresh };
  const list = PLANQ.test(t) ? P.plan : (NEG.test(t) && !/\b(not bad|no wahala)\b/.test(t)) ? P.neg : POS.test(t) ? P.pos : P.mid;
  return { text: pick(list, ctx, hist, seed), talk: TALKOF(key), topic: key, weak: !own, story: fresh };
}

// "where were we?": the last two things we talked about, newest first
const WORKLABEL = (t, ctx) => {
  const task = ((ctx && ctx.tasks) || []).find((x) => !x.submitted) || {};
  if (/\b(caption|hashtags?|hook|draft|write)\b/.test(t)) return `the caption for ${task.client || 'the client'}`;
  if (/\b(lufs|fps|dpi|export\w*|bleed|cmyk|size|1080|1920|thumbnail)\b/.test(t)) return 'the technical bits (sizes, export settings, LUFS)';
  if (/\b(ada|grace|teammates?|team)\b/.test(t)) return 'your teammates';
  if (/\b(client|tola)\b/.test(t) && /\b(stress|hard|not easy|tired|vex|annoy|difficult)\b/.test(t)) return 'the client stress';
  return `your work (${task.title ? task.title + (task.client ? ' for ' + task.client : '') : 'the video'})`;
};
function back(ctx, hist, now, seed) {
  const seen = []; let anyTopic = false; const add = (l) => { if (l && !seen.includes(l)) seen.push(l); };
  const me = (hist || []).filter((h) => h.from !== 'ai').map((h) => strip(h.text)).filter((x) => x && !BACKQ.test(x));
  for (let i = me.length - 1; i >= 0 && seen.length < 2; i--) {
    const t = me[i]; if (STRONG_WORK.test(t)) { add(WORKLABEL(t, ctx)); continue; }
    let kk = null; try { kk = talk().detect(t); } catch (_) { kk = null; }
    const k = topicOf(t); if (k && !(kk && (BREAKK.has(kk) || kk === 'weather' || kk === 'food'))) { add(G[k].label); anyTopic = true; }
  }
  const m = ctx && ctx.mem;
  if (seen.length < 2 && m && Array.isArray(m.topics)) for (const x of [...m.topics].reverse()) { if (seen.length >= 2) break; if (now - x.at > 6 * 3600e3) break; add((G[x.k] && G[x.k].label) || x.k); anyTopic = true; }
  if (!anyTopic) return null; // only work so far: the chat memory answers
  const first = firstOf(ctx);
  if (!seen.length) return { text: `We were just getting started, ${first} 😄 What’s on your mind?`, talk: 'gist-back' };
  const text = seen.length === 1 ? pick([`We were talking about ${seen[0]} 🙂 Carry on, I’m listening.`, `Last thing was ${seen[0]}, ${first} 😄 Go on.`], ctx, hist, seed)
    : pick([`We were talking about ${seen[0]}, and before that ${seen[1]} 🙂 Where do you want to continue?`, `Last was ${seen[0]}, and before that ${seen[1]}, ${first} 😄 Go on.`, `${seen[0][0].toUpperCase() + seen[0].slice(1)}, and before that ${seen[1]} 🙂 Which one should we continue?`], ctx, hist, seed);
  return { text, talk: 'gist-back' };
}

module.exports = { gist, G, current, topicOf, strip };
