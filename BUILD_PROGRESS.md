# BORROWBUD — Build Progress Log

**Last Updated:** 2026-12-01  
**Project Root:** `C:\Users\jayashree\.gemini\antigravity\scratch\borrowbud`

## Master Execution Plan
- [x] Milestone 1: Project Foundation & UI/UX
- [x] Milestone 2: PostgreSQL Database & SQL (`supabase/migrations/`)
- [x] Milestone 3: Student Authentication (`@supabase/ssr`, Email OTP, middleware)
- [x] Milestone 4: Student Profile Management & Privacy
- [x] Milestone 5: Resource Listing & Exploration (CRUD, Storage, FTS)
- [x] Milestone 6: Borrowing & Lending System (Atomic RPCs, Lifecycle)
- [x] Milestone 7: Exchange, Donation & Student Services
- [x] Milestone 8: Notifications (Realtime), Reviews & Trust System
- [x] Milestone 9: Admin Dashboard & Security (RBAC, Audit Log, RLS tests)
- [x] Milestone 10: DBMS Implementation & Documentation (`SQL_QUERIES.md`, `docs/sql_demo.sql`)
- [x] Milestone 11: Testing, CI & Deployment Prep

## Completed Work
- **Milestone 1:** Tailwind CSS v4 design tokens (`#0B3048`, `#F2F0E9`, `#B9F12F`, `#071F30`, `#04141F`), Plus Jakarta Sans + JetBrains Mono fonts, inline SVG `<Logo />`, `<CampusImage />` with fallback, complete UI component library, Navbar, Footer, Landing Page, and public info routes (`/about`, `/contact`, `/help`, `/terms`, `/privacy`, `/trust-safety`).
- **Milestone 2:** Normalized 3NF PostgreSQL migrations (`0001_schema.sql` through `0004_seed_reference.sql`), `seed_demo.sql`, `config.toml`, `src/types/database.ts`, `DATABASE_SCHEMA.md`, and `ER_DIAGRAM.md`.
- **Milestone 3:** Shared Zod schemas, sliding-window rate limiter, `/api/auth/register`, `/api/auth/login`, `/api/auth/otp`, `/api/auth/complete-profile`, `/auth/callback`, split-layout `/login` & `/register`, 6-digit OTP `/verify-email`, `/forgot-password`, `/reset-password`, `/complete-profile`, and `src/middleware.ts`.
- **Milestone 4:** Authenticated `/dashboard`, `/profile`, and `/profile/edit` with separate Email Verified vs College ID ("Not yet available") badges, private `student_private` isolation, and avatar WebP upload.
- **Milestone 5:** Client-side WebP compression (`<= 1280px`, `<= 2 MB`), `/my-listings` CRUD with open-transaction guards, `/explore` with debounced FTS + multi-facet filters + pagination, and `/resources/[id]` with `public_profiles`, `trust_summary`, and report dialog.
- **Milestone 6:** `/my-requests` (Received / Sent / Active Loans / History tabs), lifecycle `<Stepper />`, mutual contact consent (`reveal_contact`), atomic `accept_request`, `reject_request`, `cancel_request`, `confirm_return`, and Vercel Cron `/api/cron/mark-overdue` (`mark_overdue()`).
- **Milestone 7:** Exchange (`offered_resource_id`) & Donation handover completion; `/services` & `/services/new` with persistent academic integrity banner and prohibited-phrase blocker.
- **Milestone 8:** Live Supabase Realtime notifications bell + `/notifications` page, completed-transaction peer reviews, factual `trust_summary` ("New member" for zero history), and dispute reporting.
- **Milestone 9:** Role-gated `/admin`, `/admin/students`, `/admin/resources`, `/admin/reports`, `/admin/disputes`, `/admin/announcements`, `/api/admin/actions` with `admin_actions` audit logging, security headers in `next.config.ts`, and verified RLS isolation tests.
- **Milestone 10:** `docs/sql_demo.sql`, `SQL_QUERIES.md`, and automated PostgreSQL verification (`tests/dbms-queries.test.ts`) covering transactions, `EXPLAIN ANALYZE` before/after index, and 12 analytical queries.
- **Milestone 11:** Vitest suites (`tests/validators.test.ts`, `tests/db-schema.test.ts`, `tests/dbms-queries.test.ts`), Playwright E2E (`e2e/borrowbud.spec.ts`), `vercel.json`, `.github/workflows/ci.yml`, `README.md`, `SETUP_GUIDE.md`, and `TESTING_REPORT.md`.

## Incomplete / External User Setup Work
- Live Supabase credentials (`.env.local`), Email OTP template setup (`{{ .Token }}`), optional Google OAuth keys, `public/images/campus-hero.jpg` photo placement, and Vercel deployment connection (all documented in `SETUP_GUIDE.md`).

## Tests Passed / Failed
- `npm run typecheck`: **PASSED**
- `npm run lint`: **PASSED** (0 errors, 2 React Compiler warnings on RHF `watch()`)
- `npm test` (`vitest run`): **3 files, 7/7 tests PASSED**
- `npm run build`: **PASSED** (37 routes compiled)
- `npx playwright test`: **4 PASSED, 1 SKIPPED** (`E2E_SUPABASE_READY=1` required for live OTP E2E)

## Assumptions & Deviations from Reference Images
1. **Personal Email Mandatory, College Email Optional:** Personal Email is required for OTP delivery; College Email is an optional collapsible field.
2. **Live Data Only:** Mock stats ("10K+", "25K+", "4.8") and sample testimonials from reference mockups are never hardcoded; landing page queries `campus_impact_stats` and `reviews` directly (hiding rating until >= 5 reviews exist).
3. **Google OAuth Flagged:** Hidden unless `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`; routes new Google users to `/complete-profile`.
4. **Sharing Type Semantics:** `lend` = owner lends item; `borrow` = student posts wanted request; `exchange` = item swap; `donate` = permanent giveaway.
5. **SRN Regex:** Configurable via `SRN_REGEX`, defaulting to `^[A-Za-z0-9]{6,20}$`.
6. **Local PostgreSQL Verification Harness:** `@electric-sql/pglite` (real PostgreSQL WASM) is used in `devDependencies` for Vitest SQL/trigger/RLS/`EXPLAIN ANALYZE` execution since Docker/Supabase CLI are not installed on this Windows machine.
