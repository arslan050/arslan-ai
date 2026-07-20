# Setup steps — do these in order

Do steps 1–4 first. Those give you a fully working, securely logged-in
Assistant that manages customers, invoices (with real PDFs), and tasks —
no WhatsApp/Gmail needed yet. Steps 5–7 add WhatsApp and Google, entirely
through the app's Settings screen — no more code changes needed for those.

## 1. Create a Supabase project (database + auth) — 5 min

1. Go to **supabase.com** → sign up → **New project**.
2. Once it's created, go to **Project Settings → API**. Copy three values:
   - `Project URL` → this is `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → this is `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key (click "reveal") → this is `SUPABASE_SERVICE_ROLE_KEY`
3. Go to **SQL Editor → New query**, paste the entire contents of `schema.sql`
   from this project, and click **Run**. This creates all your tables.
4. Go to **Storage → Create a new bucket**, name it `invoices`, make it
   **public** (so PDF links work), click Create.
5. Go to **Authentication → Providers** and confirm **Email** is enabled
   (it is by default). You do NOT need to manually create a user — the
   app has a real sign-up/sign-in screen (Step 4 below).

## 2. Get a Claude API key — 2 min

1. Go to **console.anthropic.com** → sign up / log in.
2. Go to **Settings → API Keys → Create key**. Copy it — this is `ANTHROPIC_API_KEY`.
3. Add a small amount of credit under **Billing** (invoice creation + chat
   replies cost fractions of a cent each; a few dollars covers weeks of use).

## 3. Put the project on GitHub, then deploy it — 10 min

1. Create a free GitHub account if you don't have one, create a new empty
   repository, and upload this whole project folder to it (GitHub's web
   "Add file → Upload files" works fine — no command line needed).
2. Go to **vercel.com** → sign up with GitHub → **Add New Project** → pick
   your repository → **Deploy**.
3. Before it finishes, click **Environment Variables** and paste in every
   value from `.env.example` that you have so far:
   - `ANTHROPIC_API_KEY` (step 2)
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (step 1)
   - `ENCRYPTION_KEY` — generate one yourself, see the comment in `.env.example`
   - `APP_URL` — set this to the URL Vercel is about to give you (you can
     find/update it after the first deploy under **Settings → Domains**)
   - Leave the Google/WhatsApp ones blank for now — added in steps 6–7.
4. Click **Deploy**. You'll get a live URL like `arslan-ai.vercel.app`.

## 4. Sign up and open it on your phone

1. Open your Vercel URL in **Chrome** on your Android phone.
2. You'll land on a **sign-in screen** — tap "New here? Create an account",
   enter an email and password. This is your real login (Supabase Auth) —
   nothing to hardcode or copy-paste.
3. Tap **⋮ → Add to Home screen** (or tap the install banner if Chrome
   shows one) so it behaves like an installed app.
4. Try it: type "Add a new customer called Ahmed Trading" in the Assistant
   tab, or tap **+ Add** on the Customers tab to add one by hand. Check the
   **Customers** tab — it should appear.
5. Try: "Create an invoice for Ahmed Trading, 100 units at $5 each." Check
   the **Invoices** tab — tap the PDF link once generated.
6. In **Settings**, fill in your company details (name, address, bank
   details) — these appear on every invoice PDF — and optionally set a PIN,
   which will lock the app on future opens until entered.

That's the working core. Everything below adds WhatsApp and Google — both
are now just filling in a form in the app, no more code or redeploys needed.

## 5. Connect Google (Gmail + Sheets + Drive) — needs Google Cloud Console

1. Go to **console.cloud.google.com** → create a new project.
2. **APIs & Services → Library** → enable: Gmail API, Google Sheets API,
   Google Drive API.
3. **APIs & Services → OAuth consent screen** → External → fill in app
   name/email → add scopes: `gmail.readonly`, `gmail.send`, `gmail.modify`,
   `spreadsheets`, `drive.readonly`.
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**
   → type **Web application** → Authorized redirect URI:
   `https://YOUR_DOMAIN/api/google/callback`.
5. Copy the **Client ID** and **Client secret** into Vercel's environment
   variables as `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, and set
   `GOOGLE_REDIRECT_URI` to the exact URL from step 4. Redeploy.
6. In the app, go to **Settings → Integrations → Google → Connect**, sign
   in with your Google account, approve the permissions. Done — Gmail
   search/send and Sheets read/append/update now work for real.

## 6. Connect WhatsApp — needs a Meta Business account

This is the step with the most manual setup on Meta's side; it can take a
day or two if Meta asks for business verification.

1. Go to **business.facebook.com** → create a Business Account if you
   don't have one.
2. Go to **developers.facebook.com → My Apps → Create App** → type
   "Business" → add the **WhatsApp** product.
3. Under WhatsApp → API Setup, you'll get a **temporary access token** and
   a **phone number ID**. For permanent access (not a 24-hour token), go
   to **System Users** under Business Settings, create one, and generate a
   permanent token with `whatsapp_business_messaging` permission.
4. In the app, go to **Settings → Integrations → WhatsApp Business**,
   paste in the **Phone Number ID** and the **permanent access token**, and
   save. It's encrypted before it's stored.
5. Back in Vercel env vars, set `WHATSAPP_VERIFY_TOKEN` to any random
   string you make up, and `WHATSAPP_APP_SECRET` from the Meta app
   dashboard (**Settings → Basic**). Redeploy.
6. In the Meta app dashboard → WhatsApp → Configuration → Webhook, set the
   callback URL to `https://YOUR_DOMAIN/api/whatsapp/webhook` and the
   verify token to the same string from step 5. Click **Verify and save**
   — the webhook route in this project handles that handshake automatically.
7. Send a WhatsApp message to your business number from your own phone —
   it should appear in the **WhatsApp** tab of the app. Ask the Assistant
   to reply to it, approve the draft, and confirm it actually sends.

## What's real vs. what's a smaller next step

**Fully working today**: sign-up/login, PIN lock, customer CRM, invoice
creation + automatic numbering + PDF generation + Storage upload, task/
reminder creation, daily summary & sales report, the Claude tool-use agent
loop with server-enforced (not just UI-suggested) Level 2/3 approval
gating, full audit logging, WhatsApp send/receive, Gmail search/send/
reply, Google Sheets read/append/update — all through real API calls, not
mocks, once you've completed the matching setup step above.

**Smaller things worth adding next, once the above is running smoothly**:
a nicer approval card (currently shows the raw action JSON rather than a
formatted "send this exact message to this exact person" preview), the
daily-briefing push notification (the query for it exists in
`get_daily_summary`, but nothing triggers it automatically yet — needs a
Vercel Cron job hitting an endpoint each morning), a memory/business-rules
editor screen (the tables exist), CSV import/export, dark mode, and
bilingual Chinese support. Ask me for any of these whenever you're ready
— the groundwork (schema, tools, approval flow) is already in place for
all of them.

## What to tell me when something doesn't work

Screenshot the error (Vercel's deployment logs under **Deployments →
[latest] → Runtime Logs** are the most useful place to look) and send it
over — that's usually enough to diagnose from.
