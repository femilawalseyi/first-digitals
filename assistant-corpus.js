'use strict';
// Training sentences for the assistant's language model (built in, no outside AI).
// Each line is a pattern: (a|b|) picks one option, {c} is a client name. Patterns expand into many sentences.
// The test sentences in assistant-tests/ are written separately and never copied here.

const C = {
  // ---------- brand knowledge ----------
  brand_about: [
    'remind me (of|) (our|my|the) (company|brand) (tagline|tag line|slogan|name|motto)', '(what|which) kind of business (do i|do we|am i) (run|own|have|running)', 'first digitals is what (exactly|again|)',
    'i (forgot|cant remember|do not remember|dont remember) (our|my|the) (slogan|tagline|brand name|company name|motto)', '(what|which) (name|slogan) (did we|do we) (choose|use|go with)',
    '(give me|write|what is) a (one line|short|quick|brief) (description|summary|intro|introduction) of (the|my|our) (business|brand|company|agency)', 'explain (our|my) (agency|brand|company|business) to (me|a new client|someone|a stranger)', '(how do|how would) (i|we) (introduce|describe|pitch) (our|my|the) (agency|brand|company|business|studio)', 'what (do|does) (we|first digitals|our company|our agency) (stand for|believe in|focus on)', '(is|what is) (the|my|our) (brand|company|business) (name|called) (first digitals|)', 'remind me (of|) (what|the name) (my|our) (company|brand|business|agency) (is|is called|)',
    '(what is|whats|what\'s) (the name of|) (my|our) (brand|business|company|agency|studio) (called|name|)',
    '(do you know|tell me|remind me) (the name of|) (my|our) (brand|business|company|agency|studio)',
    '(what|who) (is|are) (first digitals|my brand|our brand|my company|our agency)',
    '(tell me|talk) about (my|our) (brand|business|company|agency|studio)',
    '(what does|what do) (first digitals|my business|our company|we|our agency) do',
    '(what is|whats) (our|my) (tagline|slogan|motto|catchphrase|brand line)',
    '(describe|summarise|explain) (my|our) (brand|business|agency|company) (in a sentence|in one line|briefly|)',
    '(what|which) (kind|type) of (agency|business|company|studio) (are we|is this|do i run|is first digitals)',
    'who are we (as a brand|as a company|)', 'what is my brand', 'what is the brand', 'brand name', 'my brand name', 'company name please',
    '(what is|whats) (our|my) (mission|story|about us|pitch|elevator pitch)', 'how would you describe first digitals', 'do you know my brand',
    'do you even know (my|the) (brand|company) name', 'what is this business'
  ],
  brand_services: [
    'do we (do|offer|handle|provide) (printing|photography|seo|music|podcasts|copywriting|hosting|voiceovers|translation|merch)',
    '(which|what) services (can|should|could) (i|we) (sell|offer|pitch|recommend|propose) to (a new client|new clients|a client|someone|a coach|a business|them)', 'what (can|should) (i|we) (sell|offer|pitch) (to a new client|to new clients|to clients|to a lead)',
    'what (does|is in|comes with) (our|the) (coaches|coaching|coach) (package|offer|deal|service) (include|cover|come with|)', '(tell me about|explain) (the|our) (data analytics|coaches) offer',
    'what can (we|i|first digitals) (do|make|build|deliver) for (a|the|) (coach|coaches|business|businesses|brand|startup|client)', '(are|is) (motion graphics|animation|logo design|web design|video editing|ads|branding) (something|a service) (we|first digitals) (offer|do|sell)', 'do (we|you guys|first digitals) (design|make|create|build|edit|run|manage) (logos|flyers|websites|apps|videos|reels|ads|instagram pages|thumbnails)', '(what|which) (kind of|type of|) (work|jobs|projects) (do|can) (we|first digitals) (take on|handle|accept)',
    '(what|which) services do (we|i|first digitals) (offer|provide|sell|have|do)',
    '(list|show|tell me) (all|) (the|our|my) services', '(list|tell me) everything (we|first digitals) (do|offer) (for clients|)',
    'do (we|you guys|first digitals) (do|offer|provide|handle) (websites|branding|motion design|video editing|graphic design|ui ux|ads|data analytics|social media management|logo design|animation)',
    'can (we|first digitals) (handle|do|take on|manage) (a website|branding|social media|ads|motion graphics|data analytics|video editing) for (a client|someone|them|{c})',
    '(what do we offer|what is our offer|what package do we have|what do we have) for coaches', '(tell me about|explain) (the|our) coaches (offer|package|service)',
    'how many services (do we have|do we offer|are there)', '(what|which) disciplines do we cover', 'what are our services', 'our services',
    'what can we (make|build|create|do) for (clients|a client|people)', 'is (video editing|branding|web design|seo|photography) (one of our services|something we do|on our list)',
    'what are we good at', 'what do we specialise in', 'what is our expertise'
  ],
  brand_contact: [
    'do we have (an|a) (office|studio|business) (address|location)',
    'where is (our|my|the) (office|studio|business|company) (located|based|address|)', '(what|where) is (our|the) (studio|office|business) (address|location)', '(how|where) (do|can) (people|clients|leads|customers) (get in touch|find us|message us|call us|text us)', '(which|what) (email|number|whatsapp) (do|should) (we|i) (give|share with|send to) (clients|people|leads)',
    '(what is|whats) (our|my|the) (business|studio|agency|official|) (email|email address|phone number|number|whatsapp|whatsapp number|address|contact)',
    '(what|which) (number|email|whatsapp) is on (the|our|my) (website|site|page)',
    'how (can|do|should) (clients|people|customers|leads) (reach|contact|call|email|find) (us|me|the studio)',
    '(give me|share|send me|show me) (our|my|the studio) (contact details|contacts|contact info|number|email)',
    '(what|which) (phone number|number|line) do (clients|people) (call|use|text)', 'where are we located', 'what is our office address',
    'contact info', 'our whatsapp', 'studio email', 'what email do clients write to'
  ],
  brand_pricing: [
    '(what is|whats|what are) (our|my|the) (rate|rates|price|prices|fee|fees|charge) for (branding|a logo|videos|a website|editing|reels|motion design|social media|ads|a coach|10 reels)', 'how much (should|do|would) (i|we) (charge|bill|quote) (for|a client for) (10 reels|5 videos|a flyer|a logo|a full brand|a month of social media)',
    '(are there|do we have|do we offer|do we sell) (any|) (fixed|set|standard|price|pricing|monthly|) (packages|bundles|plans|price plans|tiers)', '(what|which) (packages|plans|bundles|tiers) do we (have|sell|offer)', 'is (our|the) pricing (fixed|per project|custom|negotiable)',
    '(what|how much) (do|should|would) (we|i) (charge|bill|quote) (for|a client for) (a logo|a website|a video|branding|social media management|an ad campaign|a project|editing)', 'how much (is|does|would) (a logo|a website|a video|a reel|branding|motion design|social media management) (cost|be|go for) (with us|from us|at first digitals|)', '(how should|how do) (i|we) (price|quote|charge for) (this|a new|the) (project|job|client|request)', 'do we (give|send|share) (quotes|a quote|a price list|discounts)',
    'how much do (we|i|first digitals) (charge|bill|cost)', '(what are|tell me) (our|my) (prices|rates|fees|pricing)',
    'how do (we|i) (price|quote|charge for) (a project|projects|our work|jobs)', 'do (we|i) have (fixed|set|standard) (packages|prices|rates)',
    'what is our pricing (model|approach|like)', 'how much is (a video|a logo|a website|branding|the coaches package) (with us|from us|)',
    'how do quotes work', 'what should i tell people about price', 'our price list', 'are our prices fixed'
  ],
  brand_process: [
    'how do (new clients|clients|people|leads|customers) (get started|start|begin|sign up) with us', 'how (can|does) (someone|a client|a business) get started with (us|first digitals)',
    '(explain|describe|tell me about) (our|the|my) (onboarding|client onboarding|project|work) (process|steps|flow)', 'how do (we|i) (start|begin|kick off) (a project|work|working) with (someone|a new client|a client|new people)', 'what (happens|do we do) (after|when|once) (a lead|someone|a client|a person) (fills|submits|sends) (the form|a brief|the contact form|an inquiry) (on our site|on the website|)', 'what (is|are) the (first|next) (step|steps) (with|for) (a new lead|new clients|a new client|a new project)',
    'how does (our|the|my) (process|workflow|onboarding) work', 'what happens (after|when) (someone|a client|a lead) (sends|submits|fills) (a brief|the form|an inquiry|a request)',
    '(walk me through|explain|describe) how (we|i) (onboard|work with|start with|take on) (a client|clients|new clients)',
    'what are the steps (for|to onboard|with) (a new client|new clients|a project)', 'what is our process', 'how do we work with clients',
    'how does a project start', 'what is the client journey', 'from inquiry to project how does it go'
  ],
  // ---------- talking with the assistant ----------
  how_are_you: [
    'are you (tired|okay|ok|bored|awake|sleeping|busy|alright|fine) (today|now|)', 'do you (ever|) (get tired|sleep|rest)',
    'how was your (weekend|day|night|morning|holiday|break|week)', 'did you have a (good|nice) (weekend|day|night|week)', 'how (has|was) your (day|week) (been|going|)',
    'how are things (with you|going|today|)', 'how (is|are) (things|life) (on your end|with you|)',
    '(hey|hi|hello|yo) how (are|r) (you|u) (doing|today|)',
    '(hi|hey|hello|good morning) (how are you|how are you doing|how is your day|how have you been)', 'hope (you are|youre|your|ur|u are) (doing|) (well|good|fine|great|okay)', 'how (is|has) (life|your day|everything|your morning) (been|going|treating you)', 'are you doing (okay|good|well) (today|)',
    'how are you', 'how are you (doing|today|doing today|holding up)', 'how (is|was) your day', 'how is your day going', 'hope you are (good|well|fine|doing well)',
    'how do you do', 'how have you been', 'are you (okay|ok|good|well)', 'how you dey', 'you good?', 'how is it going', 'how are things with you', 'whats up with you'
  ],
  creator: [
    '(did|was it) (openai|google|chatgpt|meta|microsoft|apple) (make|build|create|train) you', 'are you (from|made by|built by|powered by) (openai|google|chatgpt|meta|microsoft)', 'who (owns|runs|controls) you', '(which|what) (ai|model|company) (are you|powers you|is behind you)',
    '(who|which company) (made|built|created|designed|programmed|coded|developed) (you|this assistant|this bot|this ai|this)',
    'who is your (creator|maker|developer|owner)', 'where did you come from', 'who trained you', 'are you made by openai', 'who designed this ai'
  ],
  identity: [
    'do you (use|need|go on) the internet', 'can (clients|my clients|customers) (see|talk to|use) you', '(where|how) do you (get|find) your (information|answers|data)', 'do you (store|save|keep|share) my (data|messages|chats)',
    'do you have a (name|nickname)', '(what|how) (should|do|can) i (call|address) you', 'what are you called', 'tell me (about yourself|who you are|your name)', 'are you (a|an) (assistant|chatbot|program|computer)',
    'what are you', 'who are you', 'are you a (robot|bot|human|person|real person|machine|ai)', 'are you (chatgpt|gpt|google|siri|alexa|gemini)',
    'what is your name', 'do you have a name', 'introduce yourself', 'what should i call you', 'are you real', 'are you an ai'
  ],
  compliment: [
    'you are (so|very|really|) (funny|hilarious|witty)', 'you (crack|cracked) me up',
    'you did (well|great|good|amazing|a good job)', '(omo|wow|chai|ah) you (sabi|too much|try|are good|dey try)', 'you (sabi|too much|try well|dey try)', '(this|that) (is|was) (brilliant|excellent|spot on|perfect|exactly right)', '(love|like) (it|that|this answer)', 'you are getting (smarter|better|good)',
    'you are a (genius|legend|star|lifesaver|great assistant|good bot)', '(great|good|amazing|excellent|fantastic) (work|job|answer|stuff|response)', 'i (really|) (love|like) (this assistant|you|how you work)', '(wow|nice|cool) (that is|thats|) (exactly what i needed|smart|clever|impressive)',
    'you are (so|very|really|) (smart|clever|great|helpful|amazing|good|brilliant|the best)', '(good|great|nice) (job|work|one)', 'well done',
    '(nice|great|perfect) (one|stuff|answer)(,|) (that was|) (helpful|useful|)', 'i (love|like) (you|this|this assistant)', 'you are (a lifesaver|awesome|a star)',
    'that (helped|was useful|was perfect|is exactly it)', 'thanks that was (great|helpful|perfect)', 'impressive', 'you nailed it'
  ],
  complaint: [
    '(rubbish|nonsense|useless|wrong|incorrect|terrible|trash)', '(that|this) is (rubbish|nonsense|trash|terrible|stupid|garbage|bad)', 'no(,|) (i|that) (did not|didnt) (ask|mean|want) (for|) (that|this)', '(you no|you dont|you do not) (dey|) (understand|hear|listen)', '(so|very) (annoying|frustrating|bad)',
    '(stop|quit) (giving me|sending|saying) (wrong|useless|the same) (answers|replies|things|stuff)', '(you|this assistant|this bot) (do not|dont|never) (get it|understand|listen|help)', '(that|this) is not what i (meant|asked for|wanted|said)', 'you (misunderstood|got it wrong|are confused|are not getting it)', '(why|how) (are you|is this assistant) so (bad|dumb|useless|confused)',
    'you are (so|very|really|) (dumb|stupid|useless|slow|not smart|annoying|wrong)', '(that|this) is (wrong|not right|not what i (asked|meant|wanted)|incorrect|nonsense)',
    'that is not what i asked', 'you are not (helpful|listening|understanding me|making sense)', 'why (are you|do you) (so slow|not understand|keep getting it wrong|not get it)',
    'you (got it|have it) wrong', 'no that is wrong', 'wrong answer', 'you dont understand', 'you do not understand me', 'that makes no sense', 'are you even listening',
    'this ai is (dumb|useless|bad)', 'you keep saying you dont understand', 'useless', 'nonsense', 'not helpful'
  ],
  joke: [
    '(joke|jokes) (please|pls|abeg|)', '(a|one) joke', 'make (i|me) laugh (small|a bit|abeg|)', '(something|anything) funny (please|abeg|)', '(entertain|amuse) me',
    'do you know (a|any) (good|funny|) (joke|jokes)', 'i need a (laugh|joke|good laugh)', '(tell|give) me (a|one|another) (joke|funny one|pun)', 'say something to make me (laugh|smile)', '(be|act) funny','tell me a joke', '(tell me|say) something funny', 'make me (laugh|smile)', 'do you know any jokes', 'cheer me up', 'got any jokes'],
  market: [
    'what are (similar|other) (businesses|agencies|studios|companies) doing', 'what are (my|our) competitors doing', 'what is the competition doing', 'what are other video editing agencies doing',
    'what is working for other (agencies|studios|editors)', 'industry trends', 'market trends', 'what are similar studios posting', 'what do other agencies offer',
    'how are other studios (getting clients|growing|improving)', 'what are top agencies doing (right now|lately|)', 'show me what competitors are doing', 'what is trending in (video editing|design|our industry)',
    'what are other creative agencies doing to improve their service', 'competitor research', 'spy on the competition'
  ],
  improve: [
    '(how|what) can we (improve|do better|grow|get better)', 'how can (i|we) improve (our|my|the) (service|services|business|studio|quality|work)', 'what should (we|i|first digitals) (improve|change|do better)',
    '(give me|any) (business|growth|improvement) (advice|tips|ideas|suggestions)', 'how do we get more clients', 'tips to (grow|improve) (the|our|my) (business|studio|agency)', 'what are we doing wrong',
    'how can first digitals (improve|grow|do better)', 'ideas to improve (our|the) (service|business|quality)', 'how (do|can) we (level up|scale|grow) (the business|the studio|)', 'improve (our|the) (service|business) quality',
    'what can we do to (improve|be better|grow|get more clients)', 'business advice', 'how to improve the quality of our service'
  ],
  out_of_scope: [
    'what time (is|does) the (match|game|movie|show|flight|concert) (tonight|today|start|begin|)', 'help me (with|do|solve) my (maths|math|chemistry|physics|school) (homework|assignment|exam|question)', '(what is|whats|tell me) the (latest|breaking|world|today|todays) news (in nigeria|in the world|today|)', '(what|who) is trending (on twitter|on x|in nigeria|today)', '(explain|teach me|what is) (bitcoin|crypto|blockchain|ai|machine learning|nft|forex)', '(how do i|can you) (fix|repair|reset) my (phone|laptop|car|tv|router|generator)', '(where|how) can i (buy|get|find) (a car|land|a house|cheap data|food|gas)', '(what|which) (is|are) the best (bank|school|phone|laptop|restaurant) (in abuja|in lagos|in nigeria|)',
    'how (do|can) i (make|cook|prepare|bake) (fried rice|jollof|egusi|cake|pasta|eba)', '(who is|who was|tell me about) (the president|the governor|messi|ronaldo|burna boy|davido|elon musk) (of nigeria|)', '(what is|whats) the (dollar|naira|exchange|bitcoin) (rate|price) (today|now|)', '(who will|who is going to) win the (world cup|premier league|champions league|election)', '(explain|what is) (quantum physics|photosynthesis|gravity|black holes|inflation|the stock market)', '(write|code|build) (me|) (a python script|an essay|a cover letter|a poem|a story) (about|for) (anything|school|me|work|)', '(how|where) (do|can) i (lose weight|get a visa|book a flight|learn french|invest money)', '(what|which) (movie|song|book|phone|laptop) should i (watch|listen to|read|buy)', 'how (old|tall|rich) is (davido|wizkid|messi|the earth|obama)', 'what is (2 plus 2|the square root of 16|10 times 5|the population of lagos)',
    '(what is|whats|how is) the weather (like|today|in lagos|)', 'will it rain (today|tomorrow)', 'who won the (match|game|election) (yesterday|last night|)',
    '(what is|whats) the (price|value) of (bitcoin|gold|the dollar|oil)', 'write me a (poem|song|story|essay) (about|on) (love|life|anything|nigeria)',
    'what is the capital of (france|nigeria|ghana)', 'translate this to french', 'solve this maths problem', 'what is the news today', 'who is the president of (nigeria|america)',
    'recommend a movie', 'what should i eat today', 'how do i cook jollof rice', 'what is the meaning of life', 'play some music'
  ],
  are_you_there: [
    '(anybody|anyone|somebody) (home|around|there|here)', '(helloo|hellooo|hellooooo|heyyy)',
    'is (anyone|anybody|someone) (there|here|home|listening)', '(are|r) you still (there|here|around|awake)', '(hello|hey) (are you there|anybody|is anyone there)', 'helloooo', 'are you alive', 'you dey','are you there', 'hello (are you there|anyone there|anybody)', 'you there', 'are you awake', 'are you working', 'can you hear me', 'is this thing on', 'yo are you there'],
  feeling: [
    'i am (burnt out|burned out|drained|stressed out|tired of everything|so done)', '(today|this week|yesterday) was (hard|tough|rough|long|crazy|stressful)', 'i need (a break|rest|a holiday|a vacation|sleep) (honestly|seriously|abeg|)',
    '(this|the) (week|day|month|morning) (has been|was|is) (crazy|hectic|hard|long|stressful|rough|exhausting)', 'i am (so|really|very) (tired|stressed|exhausted|drained|worn out|frustrated|overwhelmed) (today|this week|right now|)', '(clients|work|everything) (is|are) (stressing|draining|tiring) me (out|)', 'i (did not|didnt) sleep (well|last night)',
    'i am (so|very|really|) (tired|exhausted|stressed|overwhelmed|busy|sad|frustrated|burnt out|sleepy)', 'today (has been|was|is) (stressful|long|hard|crazy|rough)',
    'i feel (overwhelmed|tired|stressed|lost|down) (with work|today|)', 'i have too much work', 'work is (crazy|too much|stressful)', 'long day', 'i need a break'
  ],
  help: [
    '(what|which) (kind of|sort of|) (stuff|things|topics|questions) (do you know|can you answer|can you handle) (about|)', '(show|list|give) me (your|the) (commands|features|options|abilities|skills)', 'what are you (good at|for|able to help with)',
    'what can you do', 'how can you help (me|)', 'what (kind of|) (things|questions) can i ask (you|)', '(show me|tell me) what you (can do|are capable of)',
    'help', 'i need help', 'how do i use you', 'what are your features', 'what do you know', 'how does this assistant work', 'what are you able to do', 'commands'
  ],
  greet: ['(nice|pleased|good|lovely) to meet you', '(hi|hello|hey|hiya|yo|howdy|good morning|good afternoon|good evening|morning)', '(hi|hello|hey) there', 'hey assistant', 'hello friend', 'good day'],
  thanks: ['cheers (mate|bro|boss|man|guys)', 'thanks (boss|bro|mate|man|dear|chief|sir)', '(thanks|thank you|thank u|thx|cheers)', 'thank you so much', 'thanks a lot', 'many thanks', 'much appreciated', 'i appreciate it', 'thanks for the help'],
  bye: [
    'good night', '(goodnight|night night|sleep well|nite)', '(ok|okay|alright) bye','(bye|goodbye|see you|later|good night)', 'talk to you later', 'see you (later|tomorrow|soon)', 'bye for now', 'i am done for today', 'that is all for now', 'catch you later'],
  date: [
    'what is today', '(what|which) day (is it|is today) (today|again|)', 'today is what (day|date)','(what is|whats) the date (today|now|please)', '(what|which) (date|day) is it (today|now)', 'tell me (the date|todays date|the time)', 'what (day|date) is (it|today)', '(what is|whats) (the date|today\'s date|the time)', 'what time is it', 'which day is today'],

  okay: [
    '(ok|okay|alright|alrighty|cool|fine|noted|got it|i see|understood|sure|right|okay then|ok then|alright then)', '(ok|okay|alright) (cool|great|nice|good|fine|noted|then|thanks)',
    '(hmm|hmmm|hmm ok|mmm|ah ok|oh ok|oh okay|oh i see|ahh|ehen|ehn|wow|wow ok|oh wow|interesting|makes sense|ok makes sense|fair enough|true|that makes sense)',
    '(ok|alright|okay) (back to work|lets continue|lets move on|moving on|next)', '(nothing|nothing for now|not really|no thanks|nah im good|i am good|im good|all good|no worries|never mind|nevermind)',
    '(sorry|my bad|oops|sorry my bad|sorry about that) (i meant something else|typo|wrong chat|)', '(no|nope|nah)', '(yes|yeah|yep|sure)', '(k|kk|okk|oki|okie)', 'thumbs up', 'sounds good', 'that is fine', 'no problem'
  ],
  laugh: ['(lol|lool|lmao|lmfao|haha|hahaha|hehe|rofl|kmt|lolz)', '(lol|haha|lmao) (thats funny|that is funny|nice one|good one|)', '(that is|thats|so) (funny|hilarious)', 'i am laughing', 'you made me laugh', 'hahaha (good one|nice)'],
  chitchat: [
    'brb', 'be right back', 'back in (5|five|10|ten) (mins|minutes)', '(getting|grabbing|going to get|let me get|let me grab) (food|lunch|something to eat|coffee|tea|water)', 'brb (getting|grabbing) (food|lunch|coffee)', 'i (am|m) (back|here again)', 'give me a (sec|second|minute|moment)', 'hold on (a sec|a second|a minute|)',
    'i (just|) (finished|had|ate|took) (lunch|breakfast|dinner|my food|a nap|a shower|my coffee)', '(jollof|the food|lunch|breakfast|the coffee|the rice|suya|amala) (was|is) (sweet|nice|good|great|amazing|bad)',
    'i am (eating|having|drinking) (lunch|breakfast|dinner|jollof|rice|coffee|tea|something)', '(coffee|food|lunch|tea) first', 'i (just|) woke up', 'i (am|just got) (back|home|in the office|at the office|outside|on my way|in traffic)',
    'i am going (for|to) (a meeting|church|the gym|the mosque|the market|lunch|a walk|bed|sleep|the bank|an event)', 'i (have|got) a (meeting|shoot|call|presentation|appointment|event) (with a new client|later|today|tomorrow|soon|at 3)',
    'i will be back (in an hour|soon|later|in 30 minutes|tomorrow)', '(it is|its) (so|very|really|) (hot|cold|rainy|sunny) (in abuja|in lagos|today|here|outside|)', '(the weather|nepa|light|power|the network|my internet|traffic) (is|has been) (bad|crazy|terrible|annoying|slow|off|back)',
    'i am (fine|good|great|okay|well) (too|thank you|thanks|)', '(my day|today|the morning) (is|was|has been) (good|great|fine|productive|okay)', 'i (watched|saw) (a movie|the match|a video) (yesterday|last night|today)',
    '(i just|just) (got|bought|made) (a new laptop|a new phone|coffee|some food)', 'my (laptop|phone|internet|camera) is (slow|dead|acting up|charging)', 'i am (at home|in the studio|working from home|editing a video)',
    'the (client|shoot|meeting|presentation) went (well|great|badly|fine)', 'i (love|like|hate) (mondays|fridays|this weather|editing)', 'it is (friday|monday|the weekend) (finally|again|)', 'happy (friday|weekend|monday|new month)'
  ],
  confused: [
    '(what|wetin) do you mean', '(huh|what|eh|sorry|pardon|come again)', 'i (do not|dont|did not|didnt) (understand|get) (that|it|you|what you said|)', '(explain|say) (that|it) (again|better|simply|differently)',
    'what (does|did) (that|this) mean', 'i am (confused|lost)', 'can you (explain|clarify|rephrase) (that|it|)', 'what are you (talking about|saying)', 'meaning'
  ],
  client_news: [
    '{c} (just|) (joined|signed up|came on board|registered|logged in) (today|now|)',
    'we (missed|are late on|delayed|pushed) {c} (deadline|delivery|shoot)', '{c} (launched|opened) (her|his|their|a|the) (shop|store|business|brand|website|page)', '{c} (is|was) (travelling|traveling|sick|away|busy) (this week|today|)',
    '{c} (just|) (called|texted|emailed|messaged|rang|visited|replied) (me|us|) (today|now|this morning|earlier|)', '{c} (just|) (paid|sent the payment|made payment|transferred the money|paid the balance) (today|now|this morning|)',
    '{c} (said|says|told me) (she|he|they) (love|loves|like|likes|hate|hates|want|wants) (the video|the logo|the designs|our work|it)', '(she|he|they) (said|says|told me) (she|he|they) (love|loves|like|likes|is happy with|wants) (the video|the logo|the designs|it|more)',
    '{c} (is|was) (happy|excited|upset|angry|impressed) (with the video|about the logo|today|)', '{c} (approved|liked|rejected|loved) (the|her|his|their) (video|logo|design|draft|edit)', '{c} (will|wants to) (pay|send the files|call|come) (tomorrow|next week|later|on friday)',
    'i (just|) (spoke|talked) (to|with) {c}', 'i (met|saw) {c} (today|yesterday|at the event)', '{c} (has|just) (sent|uploaded) (the files|the footage|her logo|his logo|the brief)'
  ],
  // ---------- studio ----------
  overview: [
    'wetin i (get to|go|suppose|need to|for|wan) do (today|now|)', 'wetin (dey|remain) for me (today|to do|)',
    'what is the (one|main|first|most important|next) thing i should (do|handle|work on|look at) (now|today|first|)', 'what (do|should) i (do|handle) (first|next)',
    'what should i be (working on|doing|focusing on|looking at) (now|today|this morning|)', '(where|what) should i (start|begin) (today|with|from|)', '(so|okay so|ok) what (is|has been) (going on|happening) (today|this week|)', '(any|anything) (important|urgent|new) (today|i should know|going on|)',
    'what (should|do) i (focus on|work on|do|look at) (today|first|now|)', '(give me|i want) a (quick|short|full|) (summary|rundown|overview|recap) (of everything|of the studio|of today|)',
    'what is (going on|happening) (in the studio|today|with my clients|)', 'anything i (need|should) (to know|know|look at)', '(catch|fill) me up (on what i missed|on everything|)',
    'what needs my attention (right now|today|)', 'where do things stand', 'is there anything urgent', 'what is new', 'brief me', 'morning report', 'status of everything',
    'how is (business|the studio|everything) (going|doing|)', 'what did i miss', 'any updates', 'what is on my plate', 'what is the situation'
  ],
  unread: [
    'who (has|have) (messaged|texted|written to|replied to) me', 'do i have (any|) (new|unread) (messages|chats|texts)', 'who is (still|) waiting for (me to reply|my reply|a reply|me)',
    'which clients have i not (replied|answered|responded) to', 'have any clients (written|messaged|replied) (to me|) (today|yet|)', 'any (unread|new|unanswered) (chats|messages)',
    'who did i not reply', 'messages i have not answered', 'who needs a reply', 'is anyone waiting on me', 'new messages?', 'inbox'
  ],
  list_clients: [
    'how many clients do i have', '(list|show me|show) (all|every|) (my|the|) clients', 'who are (all|) my clients', 'show me every client', 'client list',
    'how many active clients', 'who am i working with', 'all my customers', 'names of my clients'
  ],
  joined: [
    'who is the (newest|latest|most recent) (one|client|person|)', 'who (joined|signed up|came on board|came in) (last|most recently|latest)', 'who are the (newest|latest|recent) (ones|clients|people)','who joined (recently|this week|today|lately)', 'any new clients (this week|this month|today|)', 'newest clients', 'who signed up (recently|this week)', 'latest clients'],
  quiet: ['which clients have gone quiet', 'who has not logged in (for a while|lately|recently)', 'who has been inactive', 'clients that went silent', 'who stopped responding', 'who never logs in'],
  mood_all: ['is anyone (unhappy|upset|angry|frustrated)', 'how are my clients feeling', 'are (my|the) clients happy (overall|)', 'any unhappy clients', 'client mood', 'who is not happy'],
  approvals_all: ['what is waiting for (client|their) approval', 'which (deliveries|pieces|items) have not been approved', 'what still needs approval', 'pending approvals', 'what have clients not approved yet', 'any change requests'],
  behind_all: ['which projects are (running late|behind|delayed)', 'is any project behind (schedule|)', 'who is behind', 'late projects', 'are we behind on anything', 'which roadmap is slow'],
  deadlines: ['any deadlines (coming up|this week|soon)', 'what is due (soon|this week|tomorrow)', 'upcoming deadlines', 'when is the next deadline', 'what deadlines did clients mention'],
  contracts_all: ['which contracts are (unsigned|pending|waiting)', 'show me (all|) contracts', 'who has not signed (their contract|)', 'contracts status', 'any contracts waiting for signature'],
  calls_all: ['any recent calls', 'show me my (recent|last) calls', 'call history', 'who did i call (recently|this week)', 'recent recordings'],
  spots: ['how many spots are (left|remaining|available)', 'how many (coaching|) spots have been (claimed|taken)', 'spots status', 'are the spots full', 'who claimed a spot'],
  site_content: ['what is on my website', 'how many (portfolio projects|videos|programs|logos) are on (the|my) (site|website)', 'what does my website show', 'website content', 'is my intro video up'],
  inquiries: ['any new (inquiries|enquiries|leads)', 'did anyone (contact|reach) us (through|on|via) the (website|site|contact form)', 'who filled the contact form', 'new leads', 'show me (the|) inquiries', 'who wrote through the website'],
  requests_all: [
    'any (new|fresh|) (briefs|orders|requests|project requests)', '(new|pending|open) (briefs|orders)','are there (any|) project requests (waiting|pending|)', 'show me (pending|waiting|new) requests', 'did anyone send the request form back', 'any new orders', 'which requests need a decision', 'requests waiting'],
  email_replies: ['did anyone reply by email', 'show me email replies (from clients|)', 'who replied (through|by|via) (gmail|email|mail)', 'replies that came by email', 'any email responses'],
  mail_status: [
    '(sync|refresh|check|pull) (it|them|my email|gmail|mail) (now|again|please|)','is (gmail|my email|email) (working|connected|set up)', 'check my (gmail|email|inbox)', 'sync (my|the) (email|gmail|inbox)', 'gmail status', 'is the email sync on'],
  reminders: ['what are my reminders', 'do i have any reminders', 'show (me|) my reminders', 'list reminders', 'what did you remind me about', 'pending reminders'],
  reminder_add: ['remind me to (call|email|message|pay) {c} (tomorrow|on friday|at 9am|next week|later)', 'set a reminder (for|on) (friday|tomorrow|monday) to (send the invoice|call {c}|post the video)', 'remind me (in 2 hours|tonight|tomorrow morning) to (check my email|reply {c})', 'dont let me forget to (pay|call|email) {c}'],
  search: ['find messages about (the invoice|payment|the logo|the deadline|music)', 'search (the chats|messages|my chats) for (invoice|logo|payment)', 'did anyone mention (the logo|payment|music|the invoice)', 'look for (messages|chats) about (the shoot|pricing)', 'who talked about (the invoice|pricing)'],
  // ---------- one client ----------
  client_status: [
    'how is {c} (doing|going|getting on)', '(give me|i want) an update on {c}', 'where are we with {c}(s|) project', '(what is|whats) the status of {c}', 'tell me about {c}',
    'how far along is {c}(s|) project', 'how far with {c}', 'update me on {c}', 'what is happening with {c}', 'any news on {c}', '{c} update', 'how is {c} project going', 'status {c}', 'progress for {c}'
  ],
  client_messages: [
    'what did {c} say', 'show me (my|the) (conversation|chat|messages) with {c}', 'what was the last thing {c} said', 'read me {c}(s|) last message', 'what has {c} been saying',
    'what did {c} (write|send|text) (yesterday|today|last|)', 'any message from {c}', 'latest from {c}', 'chat with {c}', 'what is {c} asking', '{c} messages', 'did {c} reply'
  ],
  draft_reply: [
    'help me (reply|respond|answer) (to|) {c}', 'what should i (say|reply|tell|write) (to|) {c}', 'can you (write|draft|suggest|prepare) a (reply|response|message|answer) (for|to) {c}',
    '(answer|reply|respond to) {c} for me', '(draft|write|compose) a (response|reply) to {c}', 'how (do|should) i (respond|reply) to {c}', 'suggest a reply for {c}',
    '(respond|reply|answer) to (the|this|my) client', '(answer|reply) the client', 'write back to {c}', 'help me answer {c}', 'what do i tell {c}', 'reply {c}'
  ],
  send: [
    '(thank|appreciate) {c} (for|) (the quick feedback|the payment|the files|being patient|the referral|choosing us|everything)', '(congratulate|congrats|congratulations to) {c} (on|for) (the launch|her launch|his launch|the new baby|the wedding|hitting 10k|the award)', '(apologise|apologize|say sorry) to {c} (for|about) (the delay|the mistake|the late delivery|the wrong file|missing the call)', '(follow up|check back) with {c} (about|on|regarding) (the contract|the invoice|the payment|the brief|the files|the feedback)', 'check in (with|on) {c}', 'welcome {c} (to first digitals|on board|aboard|)', '(nudge|chase|poke) {c} (to|for|about) (approve the designs|her logo files|his logo files|the payment|the feedback|sign the contract)', '(email|mail) {c} (that|saying) (the draft is ready|we start monday|the invoice is attached)', '(remind|tell|ask) (him|her|them) to (sign it|check the email|approve the video|send the files|pay)', '(thank|congratulate|welcome) (him|her|them) (for me|please|)',
    '(tell|inform|let) {c} (know|) (that|) (the video is ready|we start on monday|i will call tomorrow|the design is done|payment received)',
    'let {c} know (that|) (i will call (him|her) tomorrow|we are on it|the files are up)', 'send {c} a message (saying|that says|) (welcome aboard|good morning|thanks)',
    '(message|text|email) {c} (that|saying|) (we are starting on monday|the draft is ready|thank you)', 'say (good morning|hello|thank you) to {c}', 'remind {c} (to|about) (send the logo|the payment|the meeting)',
    'ask {c} (if|whether|for|to) (they like the video|the brand colours|send the files)', 'wish {c} (a happy birthday|happy new year|good luck)'
  ],
  client_mood: ['is {c} happy (with our work|with the project|)', 'how does {c} feel (about the project|about us|)', 'is {c} (upset|angry|satisfied|pleased|okay)', '{c} mood', 'is {c} enjoying working with us'],
  client_contact: ['(what is|whats) {c}(s|) (email|phone number|number|whatsapp|contact)', 'how (can|do) i (contact|reach|call|email) {c}', '{c} contact (details|info)', 'give me {c}(s|) number', 'send me {c} email address'],
  client_work: ['what is left (to do|) for {c}', 'what is pending on {c}(s|) roadmap', 'which pieces are waiting for {c} to approve', 'what work is (left|remaining|outstanding) for {c}', '{c} deliverables', 'what have we delivered to {c}', 'what is next for {c}'],
  client_contract: ['has {c} signed (the|her|his|their) contract', '(what is|whats) the status of {c}(s|) (agreement|contract)', 'did {c} sign', '{c} contract', 'how much is {c} paying', 'is {c} contract signed'],
  client_calls: ['what happened on (my|the) last call with {c}', '(summarise|summarize|recap) (my|the) call with {c}', 'when did i last call {c}', '{c} call (summary|notes|recording)', 'what did we discuss on the call with {c}'],
  client_growth: ['how is {c} growing (on social media|online|on youtube|)', 'when should {c} post', 'best time to post for {c}', '{c} growth (report|numbers|)', 'how many followers does {c} have', 'is {c} growing'],
  growth_all: ['who is growing (the fastest|the most|)', 'which clients are growing (on social media|)', 'growth across all clients', 'best performing clients online', 'who has the most followers'],
  client_access: [
    '{c} (cant|cannot|can not|is unable to|could not) (get into|open|access|enter) (his|her|their) (account|space|dashboard|portal)', '{c} (forgot|lost) (his|her|their) (password|login|code)', 'help {c} (log in|get in|sign in|get back in)','send {c} a login link', '{c} (cannot|can\'t|cant) log in(, help (him|her|them)|)', 'reset {c}(s|) (login|password|access)', 'give {c} access (to their space|)', '{c} is locked out', 'email {c} a new login link'],
  open_client: ['open {c}', 'take me to {c}(s|) (page|space|profile)', 'go to {c}', 'show me {c}(s|) space', 'open {c} profile'],
  call_start: ['call {c}', 'start a (video|) call with {c}', 'ring {c}', 'video call {c}', 'go live with {c}', 'lets call {c}'],
  client_request: ['what did {c} ask for', 'what does {c} want (us to do|from us|)', '{c}(s|) (request|order|brief)', 'what is in {c}(s|) request', 'what did {c} order'],
  request_accept: ['accept {c}(s|) request', '(go ahead and|) (approve|accept) the request from {c}', 'take on {c}(s|) project', 'start {c}(s|) project', 'say yes to {c}', 'accept the request'],
  request_decline: ['decline {c}(s|) request', '(reject|turn down|decline) the request from {c}', 'say no to {c}', 'we cannot take {c}(s|) project', 'decline the request'],
  invite_send: ['send {c} the request form', '(email|send) the (project|request) form to {c}', 'invite {c} to fill the form', 'resend the form to {c}', 'send the form'],
  contract_edit: [
    '(remove|delete|drop|take out) the (confidentiality|payment|late payment|termination|revision) clause (from|in) {c} contract', '(add|include|put) a (clause|section|line) (about|on|for) (late payment|revisions|ownership|confidentiality) (to|in) {c} (contract|agreement)', '(change|set|make|update) the (total|price|amount|fee) (in|on|of) {c} contract to (500k|200000|1 million|300k)', 'in {c} contract (add|remove|change) (the|a) (clause|deliverable|term) (about|on) (payment|revisions|timeline)', '(make|set|change) {c} contract (60 days|3 months|in dollars|start on monday)'
  ],
  item_status: ['mark {c}(s|) (logo|design 2|video 3|intro video) as (approved|delivered|done|in progress)', '{c}(s|) (logo|video|design) is (done|ready|finished)', 'set week 2 (video|design) for {c} to (in progress|delivered)', 'i (finished|delivered) {c}(s|) (logo|video)', '{c} (logo|video) don finish']
};

// a few everyday ways people wrap a question
const WRAP = ['', '', '', 'please ', 'can you ', 'could you tell me ', 'hey, ', 'quick question, ', 'i want to know ', 'do you know ', 'abeg ', 'ok so ', 'tell me, '];
const TAIL = ['', '', '', '', '?', ' please', ' thanks', ' for me', ' now'];
const NAMES = ['Bisi', 'Chidi', 'Sarah', 'Michael', 'Ngozi', 'Yemi', 'Grace', 'David', 'Amaka', 'Tobi', 'Zainab', 'Emeka'];

function expand(pattern, cap) {
  let out = [''];
  const re = /\(([^()]*)\)/g; let last = 0; let m; const parts = [];
  while ((m = re.exec(pattern))) { parts.push([pattern.slice(last, m.index)]); parts.push(m[1].split('|')); last = re.lastIndex; }
  parts.push([pattern.slice(last)]);
  parts.forEach((opts) => { const next = []; out.forEach((o) => opts.forEach((x) => next.push(o + x))); out = next.length > 4000 ? next.filter((_, i) => i % Math.ceil(next.length / 4000) === 0) : next; });
  out = out.map((x) => x.replace(/\s+/g, ' ').replace(/\s+([?,.])/g, '$1').trim()).filter(Boolean);
  if (out.length > cap) { const step = out.length / cap; out = Array.from({ length: cap }, (_, i) => out[Math.floor(i * step)]); }
  return out;
}
// deterministic, so the model is the same every time the server starts
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function build() {
  const R = rng(20261204); const rows = [];
  Object.keys(C).forEach((intent) => {
    C[intent].forEach((pat) => {
      let vs = expand(pat, 90);
      // short one-line patterns get a few copies (each wrapped differently) so they count as much as the big ones
      if (vs.length < 6) { const base = vs; vs = []; for (let r = 0; r < Math.ceil(6 / base.length); r++) vs = vs.concat(base); }
      vs.forEach((s, i) => {
        let t = s;
        if (/\{c\}/.test(t)) t = t.replace(/\{c\}/g, () => NAMES[Math.floor(R() * NAMES.length)] + (R() < 0.15 ? ' ' + ['Ade', 'Okafor', 'Cole', 'Bello'][Math.floor(R() * 4)] : ''));
        t = t.replace(/(\w)\(s\|\)/g, '$1');
        if (i % 3 === 0 || (vs.length <= 6 && i % 2 === 1)) t = WRAP[Math.floor(R() * WRAP.length)] + t + TAIL[Math.floor(R() * TAIL.length)];
        rows.push([t.trim(), intent]);
      });
    });
  });
  return rows;
}
module.exports = { build, NAMES, PATTERNS: C };
