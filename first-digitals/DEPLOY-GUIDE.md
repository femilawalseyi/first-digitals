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
