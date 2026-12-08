# BORROWBUD — External Setup & Deployment Guide

Follow these steps to connect your live Supabase project, configure Email OTP, and deploy to Vercel.

---

## 1. Create Supabase Project & Apply SQL Migrations
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in Supabase and run the four migration files in exact order:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_triggers_functions.sql`
   3. `supabase/migrations/0003_rls_and_storage.sql`
   4. `supabase/migrations/0004_seed_reference.sql`
3. *(Optional for local/viva demo only)*: After creating at least 2 student accounts via signup/OTP, you may run `supabase/seed_demo.sql`. **Do NOT run `seed_demo.sql` in production.**
4. *(Optional)*: Run `docs/sql_demo.sql` in the SQL Editor to demonstrate the 12 analytical queries and `EXPLAIN ANALYZE`.

## 2. Configure Supabase Auth (6-Digit Email OTP)
1. Go to **Authentication → Providers → Email**:
   - Enable **Confirm email**.
   - Set **OTP Length** to `6` digits.
2. Go to **Authentication → Email Templates → Confirm signup** and ensure the template outputs the 6-digit token:
   ```html
   <h2>Confirm your BORROWBUD signup</h2>
   <p>Your 6-digit verification code is: <strong>{{ .Token }}</strong></p>
   ```
3. Go to **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (or your Vercel production URL).
   - **Additional Redirect URLs:**
     - `http://localhost:3000/auth/callback`
     - `http://localhost:3000/reset-password`
     - `https://<your-vercel-domain>/auth/callback`
     - `https://<your-vercel-domain>/reset-password`
4. *(Optional Google Sign-In)*: Enable Google provider in Supabase Auth, add Google Client ID/Secret, and set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

## 3. Configure Environment Variables (`.env.local`)
Copy `.env.example` to `.env.local` and fill in your Supabase keys from **Project Settings → API**:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=false
SRN_REGEX=^[A-Za-z0-9]{6,20}$
ALLOWED_COLLEGE_EMAIL_DOMAIN=
CRON_SECRET=generate-a-long-random-hex-string
```
> **Security Note:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in any `NEXT_PUBLIC_` variable or client component.

## 4. Promote First Admin User
After registering and verifying your admin account via OTP, run this once in Supabase SQL Editor:
```sql
UPDATE profiles SET role = 'admin' WHERE personal_email = 'your-admin-email@example.com';
```

## 5. Add Campus Hero Photo
Save your Sapthagiri NPS University campus photo to:
`public/images/campus-hero.jpg`

## 6. Deploy to Vercel
1. Push this repository to GitHub (`.github/workflows/ci.yml` will automatically run lint, typecheck, Vitest, and Next.js build).
2. Import the GitHub repository in **Vercel**.
3. Add all environment variables from `.env.local` (updating `NEXT_PUBLIC_SITE_URL` to your `https://...vercel.app` URL).
4. `vercel.json` automatically configures a daily Cron job calling `/api/cron/mark-overdue` with `Authorization: Bearer <CRON_SECRET>`.
