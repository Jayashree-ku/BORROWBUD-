# BORROWBUD — Your campus-sharing buddy.

College-exclusive peer-to-peer campus resource sharing platform for **Sapthagiri NPS University**, built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **PostgreSQL on Supabase**.

## Features
- **Student Authentication & Privacy:** 6-digit Email OTP verification (`@supabase/ssr`), server-side SRN uniqueness check, optional College Email, strict isolation of SRN and contact numbers in `student_private`.
- **Resource Catalog & Exploration:** Full-text PostgreSQL search (`tsvector` + GIN index), category/condition/sharing-type filters, client-side WebP image compression (`<= 1280px`, `<= 2 MB`) to Supabase Storage.
- **Atomic Borrowing & Lending:** PostgreSQL `SECURITY DEFINER` RPCs (`accept_request`, `reject_request`, `cancel_request`, `confirm_return`, `mark_overdue`, `reveal_contact`) preventing double-booking races and requiring both parties to confirm return.
- **Exchange, Donation & Peer Services:** Item-for-item exchange (`offered_resource_id`), permanent donations, and peer academic services with anti-dishonesty phrase blocking.
- **Realtime Notifications & Trust:** Live Supabase Realtime notifications bell + `/notifications`, completed-transaction reviews, factual `trust_summary` metrics.
- **Role-Gated Admin Console:** Student management, listing moderation, report & dispute resolution, announcements, and `admin_actions` audit logging.

## Quick Start
1. Copy `.env.example` to `.env.local` and configure Supabase keys (see [SETUP_GUIDE.md](./SETUP_GUIDE.md)).
2. Apply SQL migrations in `supabase/migrations/` in order (`0001` through `0004`).
3. Run locally:
   ```bash
   npm install
   npm run dev
   ```
4. **TODO (Campus Photo):** Place the real Sapthagiri NPS University campus photo at `public/images/campus-hero.jpg` (a styled fallback renders until added).

## Scripts
- `npm run dev` — Start Next.js dev server
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit + PostgreSQL schema/RPC/RLS/DBMS tests
- `npm run build` — Production Next.js build
- `npx playwright test` — Run Playwright E2E checks

## Documentation
- [PROJECT_REQUIREMENTS.md](./PROJECT_REQUIREMENTS.md)
- [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [ER_DIAGRAM.md](./ER_DIAGRAM.md)
- [SQL_QUERIES.md](./SQL_QUERIES.md) & [docs/sql_demo.sql](./docs/sql_demo.sql)
- [TESTING_REPORT.md](./TESTING_REPORT.md)
- [BUILD_PROGRESS.md](./BUILD_PROGRESS.md)
