# First Digitals — Step-by-Step Guide to Hosting 100% FREE ($0/Month)

Your project is now upgraded and pre-wired for the **#1 Best Free Hosting Setup** — **Vercel + GitHub + Cloudinary**:
- **$0 / month** (no credit card needed on any of the three!).
- **Opens instantly** for clients anywhere in Nigeria or worldwide (never goes to sleep for 60 seconds like Render Free).
- **Never pauses after 7 days** (unlike Supabase Free).
- **Permanent storage** for your projects, client inquiries, programs, logos, and HD portfolio videos (up to **100 MB per video** and **10 MB per image** on Cloudinary's free plan, plus unlimited YouTube/Vimeo/Google Drive embeds).

---

## Step 1 — Download & Unzip Your Project
1. Download **`first-digitals-deploy.zip`** from this workspace's file panel to your laptop/computer.
2. Unzip it into a folder named `first-digitals`.

---

## Step 2 — Create Your Free GitHub Account & Upload the Code (3 mins)
*(GitHub holds your website code AND stores your Admin Studio database privately for free!)*

1. Go to **[github.com](https://github.com)** and sign up for a free account.
2. Click the **`+`** icon (top-right) → **New repository**:
   - **Repository name:** `first-digitals`
   - Choose **Private**
   - Click **Create repository**.
3. On the next screen, click the link **uploading an existing file**, drag **all files and folders** from inside your unzipped `first-digitals` folder into the box, and click **Commit changes**. *(Tip: if your browser complains about nested folders, install free **GitHub Desktop** — it uploads the whole folder in 2 clicks!)*
4. **Create 1 Free GitHub Key (`GITHUB_TOKEN`) so your Admin Studio can save edits:**
   - Click your profile picture (top-right on GitHub) → **Settings** → scroll to the very bottom of the left sidebar → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
   - **Note:** `First Digitals CMS`
   - **Expiration:** `No expiration`
   - Tick ONLY the **`gist`** checkbox!
   - Click **Generate token** at the bottom and **copy that `ghp_...` code** somewhere safe. *(Your site will automatically create a private secret database file in your GitHub Gists the first time it runs!)*

---

## Step 3 — Create Your Free Cloudinary Account for Videos & Photos (2 mins)
*(Cloudinary hosts your uploaded portfolio videos, covers, and logos on a fast global CDN for $0 — no card needed!)*

1. Sign up free at **[cloudinary.com](https://cloudinary.com)** (choose **Developer / Programmable Media** if asked).
2. On your Cloudinary Dashboard (or click **Settings ⚙️ → API Keys** on the bottom-left), copy these **3 values**:
   - **Cloud Name** *(e.g. `dxyz1234`)*
   - **API Key** *(numbers, e.g. `8492019384...`)*
   - **API Secret** *(click the eye icon to reveal and copy it)*

---

## Step 4 — Publish Live on Vercel for $0 (2 mins)
1. Go to **[vercel.com](https://vercel.com)** → click **Sign Up** → choose **Continue with GitHub** (Hobby / Free plan).
2. Click **Add New… → Project** → find your `first-digitals` repository and click **Import**.
3. Before clicking Deploy, click **Environment Variables** to expand it, and add these **5 items** (copy-paste name & value):

   | Name | Value |
   | :--- | :--- |
   | `ADMIN_PASSWORD` | *Choose your own strong secret password for `/admin`* |
   | `GITHUB_TOKEN` | *Paste the `ghp_...` token from Step 2* |
   | `CLOUDINARY_CLOUD_NAME` | *Paste your Cloud Name from Step 3* |
   | `CLOUDINARY_API_KEY` | *Paste your API Key from Step 3* |
   | `CLOUDINARY_API_SECRET` | *Paste your API Secret from Step 3* |

4. Click **Deploy**!
5. In ~45 seconds, Vercel gives you your live `https://first-digitals.vercel.app` website!
   - Visit `https://your-link.vercel.app` to see your live public website.
   - Visit `https://your-link.vercel.app/admin` and enter your `ADMIN_PASSWORD` to upload your intro video, Behance portfolio projects, program links, and client logos!

---

## Step 5 — Connect Your Custom Domain Name (Optional, Whenever Ready)
Vercel connects custom domains (like `firstdigitals.com` or `firstdigitals.ng`) for **free** (you only buy the domain name itself from Namecheap, Cloudflare, Whogohost, etc.):
1. Open your project on Vercel → **Settings** → **Domains**.
2. Type your domain (e.g. `firstdigitals.com`) and click **Add**.
3. Vercel shows you **1 A-record** (`76.76.21.21`) and **1 CNAME record** (`cname.vercel-dns.com`). Copy those into your domain registrar's DNS settings — Vercel activates free `https://` SSL automatically within minutes!

---

*(Note: If you ever move to a paid VPS, Railway, or Render later, the exact same codebase works out of the box too — no code changes needed!)*

## Large uploads (v19)
- Files above your storage limit open a **Compress & upload** dialog in `/admin`. Compression runs in your browser (Chrome or Edge recommended), keeps up to 1080p, and takes about as long as the video plays. Keep the tab open and visible.
- Cloudinary Free accepts videos up to **100 MB** and images up to **10 MB**. On a paid plan you can raise the limit with Vercel environment variables, e.g. `CLOUDINARY_MAX_VIDEO_MB=200` and `CLOUDINARY_MAX_IMAGE_MB=20`. Files over 20 MB are sent in chunks automatically.


## Client spot emails (Gmail)

When someone claims a coaching spot, the website emails them a confirmation and sends you a copy, straight from your Gmail.

1. Turn on **2 Step Verification** in your Google Account (myaccount.google.com → Security).
2. Search for **App passwords** in your Google Account, create one called `First Digitals website`, and copy the 16 letters.
3. In `/admin` → **Client Spots** → **Emails from your Gmail**, type your Gmail address, paste the App Password, and click **Save Gmail details**.
4. Click **Send me a test email**.

Your normal Gmail password will not work here, only an App Password. The App Password is stored encrypted and never shown on the website. If you change your admin password later, enter the App Password again.

(Optional, for advanced setups: `GMAIL_USER` and `GMAIL_APP_PASSWORD` environment variables in Vercel take priority over the admin details.)

## The two apps (First Digitals and FD Studio)

Nothing to set up. Once the site is live on https, both apps work on their own.

**Clients (First Digitals, gold icon):** they open `yourdomain.com/my-project` and log in once. A card offers **Install**. On Android and computers that is one tap; on iPhone it shows the three steps (Share, Add to Home Screen, Add). The app opens straight into their project space, and only that, with the note that it is only for First Digitals clients, must not be shared, and remains the property of First Digitals.

**You (FD Studio, red icon):** open `yourdomain.com/admin`, log in, press **App** at the top and install it. Turn on Notifications there to get client messages and live call requests on that phone or computer.

**Updates:** every time you publish a new version on Vercel, both apps show an **Update ready** pill. Pressing **Update** loads the new version straight away. Nobody downloads anything again.

**Notifications:** each person can switch them on or off in App and notifications. On iPhone they work from the installed app (iOS 16.4 or newer). They are sent for new messages both ways, live calls, new deliveries and contracts to sign.

## Video calls that say "Could not connect"

Most mobile data in Nigeria and many office WiFi networks block direct video calls. A relay fixes it, and ExpressTURN gives one free (1000 GB a month).

1. Go to expressturn.com and create a free account.
2. In their dashboard, copy the TURN server (it looks like relay1.expressturn.com:3478), the username and the password.
3. In admin, open Client Projects, open any client, and open Live call settings.
4. Paste the three details, press **Test relay**. When it says "The relay works", press **Save call settings**. The label turns to **Relay on**.

That is all. Every call tries a direct connection first and uses the relay only when a network blocks it.

**Already done for you:** the studio's ExpressTURN relay (free.expressturn.com) is built in, so calls use it from the first deploy with nothing to type. Entering other details in Live call settings replaces it.

## More than one project per client

When you accept a new request (or press **New project** above a client's roadmap), the new roadmap runs next to the one they already have. Nothing in the earlier roadmap is closed or lost. The client switches between their projects at the top of their Roadmap and Report tabs, and a small number shows how many pieces are waiting for them in the other project. You switch the same way above the roadmap in /admin. A project moves to Earlier projects only after it is fully approved and the client confirms they have everything.

## The Assistant in /admin

The round red star button at the bottom right of /admin (and the FD Studio app) opens your studio assistant. Talk to it in your own words. Short forms, typos and pidgin are fine.

Things you can ask or tell it:

"What needs my attention?" "Who is waiting for my reply?" "How far with Jide?" "What did Ada say yesterday?" "Is anyone unhappy?" "Which projects are behind?" "Has Ada signed the contract?" "How many spots are left?" "Any new inquiries?"

"Tell Jide the video will be ready tomorrow" "Remind Tunde to send his logo" "Help me reply to Ada" (it always shows you the message first and only sends when you press Send or say yes)

"In Tunde's contract, add a clause about late payment and set the total to 450k" "Call Ada" "Open Jide" "Send Ada a login link"

Follow ups work: "what about Ada", "is she happy", "more", "change it to ...", "send it".

**Requests and email:** "Which requests are waiting?" "What did Kemi ask for?" "Accept Kemi's request" (or just "accept it" right after) "Decline Chika" "Send the request form to Bola" "Who replied by email?" "Is Gmail connected?" "Check Gmail now". Accepting builds the roadmap the same way the Leads screen does, and asks you to confirm first.

**Roadmap in one go:** "Mark Ada's week 2 as done" or "mark all Jide's videos as delivered" updates every piece after one tap, and sends the client a single message. Pidgin works too: "Jide logo don finish".

**Replies in your own style:** "Help me reply to Ada" reads the messages you have sent before and copies your way of writing: how you greet ("Hey Ada" or just "Ada,"), emoji, sign off and short forms. Then say "warmer", "shorter", "more formal", "add an emoji" or "another version". It changes what is in the box, including your own edits, and nothing is sent until you press Send.

**Teaching it:** if it gets something wrong, tap "Not what I meant" under the answer and pick what you wanted. It remembers that phrase from then on, for every client. You can also type: When I say gist me, I mean what needs my attention. The book button at the top shows everything it has learned, and you can remove any of it.

**It knows your brand:** "What is my brand called?" "What is our tagline?" "What services do we offer?" "Do we do websites?" "What is our coaches offer?" "What is our WhatsApp number?" "How do we price projects?" "How does our process work?". The name, tagline, email, phone, WhatsApp and address come from Settings, so if you change them there, the Assistant changes too. The services, the coaches offer, the custom-quote pricing and the 3-step process come from the website text.

**Everyday talk:** it also handles normal chat: "how are you", "who made you", "you are so smart", "that is wrong" (it then shows you what else you might have meant, and one tap teaches it), "tell me a joke", "I am tired today", "are you there?". If you ask about something outside your studio, like the weather or the news, it says so plainly instead of guessing.

**How it understands you:** besides its word rules it has a small built-in language model. It learns from about 9,000 example sentences, which are in assistant-corpus.js, and its saved weights are in assistant-model.json. If you ever add example sentences to assistant-corpus.js, it retrains itself in about 2 seconds the next time the server starts. It is still free, with no API key.

**Two people with the same name:** if two clients share a name, the "which one?" buttons show their email addresses, and one tap is final. Client spaces that use the same email are joined into one space by themselves, with the chat, projects, requests and contracts kept. Gmail addresses count as the same even with dots or a +tag.

It runs inside your own site. Nothing you type is sent to any outside AI service, it only works for you when you are logged in to /admin, and clients can never see or talk to it.

The contract box ("Tell the AI what to change") also understands everyday wording now, for example "get rid of the confidentiality part", "the price is 450k", "we start next monday", "the project should last 6 weeks".

## Growth report (client Report tab)

In /admin open a client, then **Report**. Under **Growth tracker** paste their profile links.

- **YouTube, TikTok and LinkedIn** are read by themselves once a day. Nothing else to do.
- **Instagram, Facebook and X** hide their numbers from websites. Press **Add numbers** and type them in, about once a week.
- **Facebook and Instagram Ads** and **Website and data analytics**: add one, then type the totals for a week or a month from Ads Manager or Google Analytics.

The report writes itself from the numbers, for free. It shows wins, things to watch and next steps. The client sees the same report in their Report tab and can save it as a PDF.

**Posting times.** The report notices when each post went out (shown in Lagos time) and works out the best day and time of day over the last month:
- **YouTube and LinkedIn:** found by themselves from the profile.
- **TikTok:** TikTok hides exact times, so new videos are noticed by day from the daily check. For exact times, use **Log a post**.
- **Instagram, Facebook and X:** press **Log a post** and type the day and time, plus views (or reach) and likes.
After about 5 posts it shows the best day, the best time of day and the weakest slot, and suggests when to post next.

How the daily check runs (nothing to set up):
- **Render or your own computer:** the server checks every hour and reads any account older than a day.
- **Vercel:** `vercel.json` already has a daily job (6am Lagos time). It works with no settings. Opening a report also refreshes numbers older than a day.
- YouTube shows rounded subscriber numbers (for example 21.5M) to everyone, including through Google's official tools, so there is no key to add. Views and video counts are exact.

## Email replies in the chats

Once your Gmail and App Password are saved (Settings → Client Spots → Emails from your Gmail), the site also *reads* that Gmail:

- When a client answers one of the site's emails, their reply appears in their chat with a small "by email" mark.
- When you reply to a client from that same Gmail, your reply is copied into their chat too.
- Nothing in Gmail is changed, marked read, moved or deleted. Only mail from or to people who have a client space is copied. Old mail from before you switched this on is left alone.

On Render or your own computer it checks every minute. On Vercel it checks whenever you open the admin, a chat, or when a client opens their space (and with the daily cron). Use "Check Gmail now" in the Gmail box to check straight away. To switch it off, add `MAIL_SYNC=0` to your hosting settings.

## Update: the Assistant holds real conversations (Task 24)

- **Fewer buttons.** Buttons now show only when the Assistant needs you to pick: which client, which piece, or when to set a reminder. Normal answers come as plain text.
- **Small talk works.** It handles "lol", "hmm", "ok cool", "brb", "how was your weekend", "where were we", "good night" and emoji-only messages naturally, without jumping to a client.
- **About 1,000 errands.** Some examples:
  - telling, asking, reminding, chasing and nudging clients;
  - thanking, congratulating, apologising, welcoming and checking in;
  - birthday and holiday wishes;
  - reminders for yourself ("remember to…", "note to self…", "ping me tomorrow to…");
  - calls, login links, sending contracts and ticking off roadmap pieces;
  - accepting or declining requests and sending the form.
- **Editing a draft before it goes out.** You can say:
  - "make it more formal", "make it polite", "warmer", "add an emoji", "remove the emoji", "shorter", "longer";
  - "say it differently";
  - "add that I will call her tomorrow";
  - "actually make it Friday".

  Nothing is sent until you say yes. A question in between ("what's the weather?") does not lose the draft.
- **Follow-ups.** For example:
  - "reply the first one", then "what about the second one" after a list;
  - "what about Ada" after a contracts list;
  - "how are Ada and Jide doing", which answers both;
  - "tell am thank you" (pidgin).
- Messages it writes fix common typos (tmrw → tomorrow, redy → ready) and capitalise days of the week.
- Still built-in and free: no outside AI and no API key.

## Assistant learning (Tasks 25–26)

**Where:** Admin → Settings → "Assistant learning". Turn the switch on. That is all.

**Rounds of 20 MB, as often as you like:** every time you switch it on, it reads up to 20 MB of *new* material, then switches itself off ("round finished"). Switch it on again any time for another 20 MB. If you switch it off halfway, switching it on again carries on with the same round. Storage stays at 20 MB: when it is full, the oldest raw reading makes room for the newest. What it learned from older rounds (business notes, posts from similar businesses, practice phrases) is kept. At least 5 MB of every full round is business and service-quality reading.

**What it reads:**
- **Similar businesses:** public YouTube search results and channel feeds (video editing and design studios for coaches, including Nigeria), and the public LinkedIn pages of studios and service leaders (Superside, Frame.io, The Futur, StoryBrand, HoneyBook, Vidyard, Wistia, VaynerMedia, Canva, Envato, Hootsuite, HubSpot, Zendesk, Intercom, Anakle, X3M Ideas, Sorted). Titles, descriptions, post text, views and reactions only. No logins, no videos, no transcripts.
- **Business and service reading:** Wikipedia, Wikibooks, Wikiversity, HubSpot blog (service, marketing, sales), Medium (freelancing, customer service, video editing, agency), Freelancing and Project Management Q&A (Stack Exchange).
- **Phrases:** open Hugging Face training sets (small talk, off-topic questions, customer-support examples).

It learns while the admin app is open and once a day by itself (Vercel cron `/api/cron/learn` at 05:30, only while switched on). YouTube and LinkedIn are read slowly (3–4 seconds between pages).

**Businesses to study:** in the same card, open "Businesses to study" and paste YouTube channel links (`youtube.com/@name`) or LinkedIn company links (`linkedin.com/company/name`), one per line, up to 30. They are studied first in each round.

**Ask the Assistant:** "What are similar businesses doing?" (also "what are my competitors doing", "industry trends") shows the themes that get the most attention, with a real example and what it means for First Digitals. "How can we improve?" reads your studio (slow replies, unhappy clients, late projects, pending requests, change requests, unsigned contracts, quiet clients), backs each idea with a note from its reading, and adds one idea from similar businesses.

**Where the data lives (NOT in your code):** in private (secret) GitHub gists made with the same `GITHUB_TOKEN` you already use. One small index gist ("First Digitals Assistant learning") plus one gist per part. Everything is encrypted, so the gist links on their own show nothing readable. Updating the site works as before: replace the code files, deploy. Nothing to upload; the learning stays where it is. (On Render it uses the data disk: `STORAGE_DIR/learning`.)

**Training data page:** the "Open training data" button opens your private link (`/learning/<private code>`). It needs (1) the admin login and (2) your 6-digit code. You get 4 tries; a 4th wrong code locks it for 15 minutes. There you can read everything it learned (including a "Similar businesses" tab), see the safety test, download a summary for your developer, or erase it all.

**Safety (the sandbox):**
- It can only read `datasets-server.huggingface.co`, `en.wikipedia.org`, `en.wikibooks.org`, `en.wikiversity.org`, `www.youtube.com`, `www.linkedin.com`, `api.stackexchange.com`, `medium.com`, `blog.hubspot.com` (https, read-only, size and time limits, no redirects to other sites).
- Lines that look like instructions to an AI, links, emails, phone numbers and passwords are thrown away. Off-topic videos and posts are skipped.
- What it learns can only teach small talk and give quotes and ideas. It can never send, delete, accept, decline, remind or change anything.
- Every new version must pass a 1,400+ question safety test before use (every studio answer must stay exactly the same, nothing may start an action). If it fails, the old safe version stays in use.
- "Use what it learned" switch turns it all off instantly.
- Note: YouTube and LinkedIn do not offer a free official feed for this. It reads only their public pages, slowly and politely, like a visitor would. If either site changes its pages or blocks it, that source is skipped and the rest keep working.

**Optional settings (Vercel → Environment Variables):**
| Name | What it does |
|---|---|
| `LEARN_CODE` | Change the 6-digit code (digits only). |
| `LEARN_SECRET` | Your own lock key for the data (otherwise `SESSION_SECRET` is used). If the key changes, open the training page and enter the 6-digit code once to unlock it again. |
| `LEARN_GIST_ID` | Use a specific index gist. |
| `LEARN_AUTO=0` | Stop the background learning on always-on hosts (Render). |

New files: `assistant-learn.js`, `assistant-exam.json`, `assistant-exam-world.js`, `learning-page.html`, `public/js/fd-learn.js`.

## Workers app (FD Team), part 1

**Where it is.** In /admin there is a new **Team** tab, between Clients and Leads. Workers use their own app at **yoursite.com/team**. They can install it like the other two apps (the Install button on Android, or Share → Add to Home Screen on iPhone).

**Getting workers in.** You can do this two ways:
- **Team link.** Go to Team → Overview → Team link → Copy. Anyone who signs up with it picks their skills (more than one is fine). They wait in "Waiting for approval" until you tap Approve. You can untick skills before approving. "Make a new link" stops the old one from working.
- **Personal invite.** Type a name and skills, then tap "Create link". If you add an email, "Create and email it" sends the invite for you. They join straight away, and the link works for 14 days.

**Giving out work.** Go to Team → Projects and open a client project. For each skill, tap the people who should do it. One person can be on many projects and skills, and many people can share one skill. Each piece gets a fair time based on how much work it is. A logo gets more time than a flyer, and a long video more than a reel. Open "Pieces, people and time" to change the time, the skill or the people for any single piece.

**Briefs.** A piece only starts counting time once the client has sent everything needed. For video that means the footage and where it will be posted. For design it means what it is for and its size, and the text to put on it. Until then, the worker sees "Waiting for brief" and a ready-made message asking the client for the missing parts. If you know the brief is complete, tap "Mark complete" next to that skill in Team → Projects.

**Client messages.** Every client message is read and split by service. Each part goes to the right worker with a clear "To do" or "Client asks" line, and you don't have to step in. Team → AI routing shows every message, who got it and whether they replied. If it picked the wrong person, use "Also send to…".

**Clients only ever see "First Digitals".** When a worker replies, the client sees the studio, not the worker's name. In your Chats, a small tag on each reply shows which worker wrote it.

**Review before the client sees it.** A worker posts finished work to Reviews. Teammates, HR and you can comment or tap "Looks good". The worker sends it when ready, and you can also send it yourself. The client then gets it on their roadmap.

**Scores.** Speed (against the fair time), quality (how often work is approved without changes), replies to clients, and reliability. 20 designs in 3 days is scored fairly against 2 long videos in 3 days.

**Leave and holidays.** Go to Team → People → Set leave, or HR can do it from their app. Enter the number of days, and the person with the same skill and the lightest load is picked to cover automatically. Covered work keeps its due dates.

**Employee policy.** Workers read it in their app (profile → Employee policy). You can see it under Team → Policy.

**Part 2.** This is now included. See the next section.

**Nothing to set up.** The workers' AI is built in and free. Emails use the Gmail you already connected, and notifications use the same push setup as the other apps.

## Workers app (FD Team), part 2: meetings, HR checks and pay

**Meetings and group calls.** In the worker app, tap **Start a meeting** on the Today screen. Pick the people (or everyone) and choose the kind: check-in, strategy, one-to-one or other. Everyone gets a "Join" banner. Calls have video and live captions. Captions work best in Chrome on Android or a computer; iPhone users can type their lines with the note button. Up to 4 meetings can run at once. When a meeting ends, the AI writes the summary, the actions and the decisions from the captions. You can see all of it under **Team → Meetings**, and you can also start a meeting from there.

**What the AI checks (it only drafts; you decide).**
- **Blockers.** If someone writes in a chat or says in a meeting "my data finished", "HR has not paid", "my laptop is not working", "waiting for the client" and so on, the AI logs it and names who must fix it. Workers can also tap **I'm held up**. Nobody gets a letter for a delay while something is holding them up.
- **Meeting rules.** Strategy meetings can take at most 1 hour a week. "What have you done this week?" meetings are not allowed, because progress is already in the app, and they count as worse on Monday to Wednesday (focus days). The first time brings a warning and the next times a penalty (10%, 20%, then 30% off that month's bonus).
- **Conduct.** It checks for blaming a worker in public (it is worse if HR blames someone HR is holding up), rude words, and HR overruling an expert's work. HR can suggest, but the expert decides, and you have the final say.
- **3-day rule.** If someone sends nothing for 3 working days in a row, with a complete brief waiting and nothing holding them up (no leave, no sickness, no unanswered questions), the AI drafts a termination letter with the evidence.
- **Monthly review (on the 1st).** It suggests a skill to focus on, and drafts a one-month pause for a skill that is far behind. The paused skill comes back the next month if the work improves. If someone stays far behind two months in a row and clients sound unhappy, it drafts a termination letter.

All of this waits in **Team → HR and pay → To approve**. You can edit any letter before you tap **Approve and send**. Nothing is emailed, cut or blocked before you approve. HR can approve warnings only. When a termination is approved, the person's login stops, they are taken off all work, and they see a short goodbye screen with the reason and the letter.

**Pay.** Set each person's monthly salary under Team → People. The monthly bonus is 10% to 60% of salary, depending on the score (below 60 means no bonus). A score of 80 or more gives a raise draft of 3% to 5%. **Team → HR and pay → Pay and Dubai** shows the year's race; the best 2 at the end of the year win a Dubai trip with one guest. Workers see their own pay and rank under **Pay and rewards**. When work reaches the client they get a short celebration showing their position.

**Test lab.** Under **Team → Test lab** you can try everything on a copy of your real data, and nothing is saved or sent. You can read any message sentence by sentence, check a brief, ask as a worker, paste a meeting transcript or chat lines, check the 3-day rule (or pretend someone delivered nothing), run a monthly review or a full check, and preview the animations.

## Second learning space: whole sentences (team AI)

The team AI already reads every chat sentence by sentence with its own rules. This **second, separate 20 MB space** also teaches it the tone of whole sentences (upset, sad, worried, happy or neutral) and whether a sentence is rude. It learns from labelled sentence sets on one allowed site only (the Hugging Face dataset server). It does not touch the Assistant's 20 MB.

- **Switch it on** in **Settings → Team AI: reading full sentences**. It stops by itself at 20 MB per round, and you can switch it off at any time. While the admin app is open it learns in the background, and the daily `/api/cron/learn` job also runs it, so no extra cron is needed.
- **Safety.** Every new version takes a test before it is used. It must do clearly better than guessing on sentences it has never seen, and it must not misread any of 30 polite work sentences. Even then, the written rules decide first. Learning only adds a "sounds upset" when it is very sure, and it never sends, blocks or approves anything.
- **Private page.** "Open team training data" opens a private page that needs your code (080846). After 4 wrong tries it locks for 15 minutes. There you can try a sentence, browse what it read, see the sources and the test, or erase it. The page links to the Assistant learning page and back.
- **Storage.** Like the first space, it uses a private GitHub gist when `GITHUB_TOKEN` is set, otherwise the data disk. Everything is encrypted, and none of it goes into your code.

| Setting | What it does |
|---|---|
| `TEAM_LEARN_GIST_ID` | Use a specific gist for the team learning space. |
| `TEAM_LEARN_CAP_MB` | Size of one round (default 20). |

## The sentence reader: rules, two free models and the learner working as one (Task 30)

The team AI now reads how every chat sentence sounds (**upset, worried, happy or neutral**, and **rude or not**) with one merged reader, `team-sense.js`. Nobody has to correct it, and there are no "Wrong" buttons.

**What is inside the merge:**

1. **Pidgin to plain English.** For example "abeg", "una", "wetin", "no reach standard", "I don tire" and "wan kill me".
2. **Work-chat rules.** These cover rude words and common phrases such as "I'm disappointed" or "I hope we make the deadline". They also know that "no light since morning" is news, not anger.
3. **A meaning model.** This is `bge-small-en-v1.5`, about 34 MB, MIT licence. It turns a sentence into numbers that capture what it means. A small classifier (`team-sense-weights.json`, 13 KB) then reads the tone from those numbers. It was trained on 511 labelled Nigerian work-chat sentences.
4. **A rude-or-not model.** This is `MiniLMv2-toxic-jigsaw`, about 23 MB, Apache licence.
5. **The sentence learning space above.** Its tested version adds a small extra vote.

**When it is unsure, it says neutral.** The models are free and open-source and run on your own server, so there is no API key and no fee.

**Test results.** These are on sentences in the style of your team's chat, which the reader never trained on.

| Test | Feelings right | Rude right | Polite called rude |
|---|---|---|---|
| Blind set (97 sentences), before the merge (rules + an emotion model) | 81.4% | 97.9% | 1 |
| Same set, new merge trained without it | 93.8% to 96.9% | 100% | 0 |
| **Sealed set (65 sentences), scored once at the very end** | **95.4%** | **100%** | **0** |

**Workers are protected.** Tone never changes scores, pay, bonuses or penalties. A "rude" reading only counts toward a conduct note when the reader is at least 92% sure. Even then it is only a draft that you approve, as before.

**Hosting.**

- **Vercel.** The models (about 57 MB) download once from huggingface.co into the server's temporary folder the first time a chat message needs reading after a cold start. This takes about 5 seconds. Until they are ready, the rules answer, so nothing waits or breaks. Vercel's bundler includes only the 4 engine files it needs (about 15 MB).
- **Render or a VPS.** The models are kept on the data disk in `models/`, so they download only once.
- **Status.** You can see the reader's state under **Settings → Team AI: reading full sentences**. You can try any sentence in **Team → Test lab → Read a message**, or on the private training page. Both show the feeling, how sure it is, rude or not, and how the pidgin was read.

| Setting | What it does |
|---|---|
| `SENSE_OFF=1` | Switch the models off (rules only). |
| `SENSE_MODEL_DIR` | Where the downloaded models are kept. |

## Private chats, read by the AI (Task 31)

Everyone on the team can have a one-to-one chat with anyone else: workers, HR and the admin.

- **Workers and HR:** open **Chats** in the team app. **Private chats** are listed above **Clients**.
- **Admin:** open **Team → Chats**. The list shows the Team chat first, then a private chat with every worker.

Each private chat says at the top: *"Only you and Tunde see this chat. The FD AI reads it to help the work along and keep things respectful."* Nobody else can open it: not other workers, and not HR.

**What the AI does with these chats.** It reads them for three kinds of thing: requests ("can you send me the raw footage by 3pm?", "abeg check the caption", "I need the brand fonts"), promises ("I'll send it by 2pm", "I go finish am tonight") and unanswered questions. Then it tells each person what is needed:

- **The person who has to act** sees *"Ada needs you to send the raw footage for Bisi's promo video, by 2pm."* If the request holds up a piece that is on the clock, it says so.
- **The person waiting** sees *"Waiting on Tunde to send you the raw footage (by 2pm). Tunde said ok."*
- **When someone is stuck** ("I can't, I don't have access"), the person waiting is told right away. Workers are pointed to HR or the admin. The admin is told to sort it out or hand it to someone else.
- **When the thing is sent** ("Sent! Check your mail", or a file is attached), the item disappears for both people.

These notes show up in four places: in the **What is needed** box at the top of the chat (folded to one line on phones), on the **Today** page under **From your private chats**, in the admin's **Team → Chats** card, and in the AI chat when someone asks "who is waiting on me?" or "what do I need to do now?".

**Reminders.** Each reminder is sent once, never at night (Lagos time):

- an unanswered request after about 2 hours
- a promised time that has passed
- someone stuck

Reminders are checked whenever someone opens their chats, and in the daily HR run, so they work on Vercel too.

**HR checks.** The usual HR checks also run on private chats. Rude messages become a draft case marked *"In a private chat with …"*, and problems like "my laptop is broken" become blockers. As before, nothing is sent until HR or the admin approves it. Asking a teammate for files is never counted as a blocker, and the "status update" rule does not apply to private chats.

Nothing new to set up: there are no new settings and no API key.
