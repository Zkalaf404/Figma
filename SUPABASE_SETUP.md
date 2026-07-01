# Auth & database setup (Supabase)

The homepage, sign-in/sign-up pages, and the gated `/dashboard.html` extractor
UI all use [Supabase](https://supabase.com) for authentication (email/password

- Google + Facebook) and for storing accounts and extraction history. None of
  this can be created on your behalf — it requires your own Supabase, Google
  Cloud, and Facebook Developer accounts. This is a one-time, ~15 minute setup.

## 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project** (free tier is enough).
2. Once it's provisioned, open **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **anon / public** key → `SUPABASE_ANON_KEY`
3. Copy `.env.example` to `.env` in the repo root and paste those two values in:
   ```bash
   cp .env.example .env
   ```
4. Restart `npm run ui` (or redeploy on Vercel with the same two variables set
   under **Project Settings → Environment Variables**) so `/env.js` picks them up.

## 2. Create the database tables

Open **SQL Editor** in the Supabase dashboard, paste the contents of
[`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), and run it.
This creates:

- `profiles` — one row per signed-up user (auto-populated via trigger)
- `extractions` — one row per URL extracted from `/dashboard.html` while signed in

Both tables have row-level security enabled so users can only read/write their own rows.

## 3. Set your Site URL and redirect URLs

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:4757` for local dev (use your production
  domain, e.g. `https://your-project.vercel.app`, once deployed).
- **Redirect URLs**: add `http://localhost:4757/dashboard.html` and, once
  deployed, `https://your-project.vercel.app/dashboard.html`.

OAuth sign-in (`auth.js`'s `signInWithOAuth`) redirects back to `/dashboard.html`
after a successful login — Supabase rejects redirects to URLs not in this list.

## 4. Enable Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/), create (or reuse)
   a project → **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. **Authorized redirect URI**: copy the callback URL shown in Supabase's
   **Authentication → Providers → Google** panel — it looks like
   `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
4. Copy the generated **Client ID** and **Client Secret** into Supabase's
   Google provider panel and toggle it **on**.

## 5. Enable Facebook sign-in

1. In [Facebook Developers](https://developers.facebook.com/), create an app
   → add the **Facebook Login** product.
2. Under **Facebook Login → Settings**, set **Valid OAuth Redirect URIs** to
   the callback URL shown in Supabase's **Authentication → Providers → Facebook**
   panel (same `.../auth/v1/callback` pattern as Google).
3. Copy the app's **App ID** and **App Secret** into Supabase's Facebook
   provider panel and toggle it **on**.

## 6. (Optional) Require email confirmation

By default new Supabase projects require confirming sign-up emails before a
session is issued — `signup.html` already handles both cases (immediate
session vs. "check your email"). Toggle this under **Authentication → Providers
→ Email → Confirm email** if you want to change the behavior.

## Verifying it works

1. `npm run ui`, open `http://localhost:4757`.
2. Click **Sign in to start** → **Create an account**, sign up with email/password.
3. You should land on `/dashboard.html` with your email shown top-right.
4. Run an extraction — check **Table Editor → extractions** in Supabase for
   the logged row.
5. Sign out, go back to `/signin.html`, and confirm **Continue with Google** /
   **Continue with Facebook** redirect through the provider and land back on
   `/dashboard.html` signed in.
