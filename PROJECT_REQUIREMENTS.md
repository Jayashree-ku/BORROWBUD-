# BORROWBUD — Project Requirements Document (PRD)

**Tagline:** Your campus-sharing buddy.  
**Target Institution:** Sapthagiri NPS University (college-exclusive campus resource-sharing platform)  
**Academic Context:** DBMS Academic Project — PostgreSQL + Full-Stack Next.js Application

## 1. Core Priorities
1. Working application functionality connected end-to-end to PostgreSQL.
2. Authentic PostgreSQL & SQL implementation (3NF schema, constraints, indexes, triggers, PL/pgSQL functions, views, RLS, transactions).
3. Secure student authentication (Supabase Auth with Email OTP + `@supabase/ssr` + middleware RBAC).
4. High-quality dark glassmorphism UI/UX (`#0B3048`, `#F2F0E9`, `#B9F12F`).
5. Automated testing (Vitest + PostgreSQL SQL tests + Playwright E2E) and complete documentation.

## 2. Technology Stack
- **Frontend:** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui patterns, Lucide React
- **Backend:** Next.js Server Actions + Route Handlers
- **Database:** PostgreSQL (Supabase), SQL migrations in `supabase/migrations/`
- **Auth:** Supabase Auth with 6-digit Email OTP (`@supabase/ssr`), optional Google OAuth behind `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH`
- **Storage:** Supabase Storage (`resource-images`, `avatars`, `college-ids`)
- **Realtime:** Supabase Realtime for live notifications
- **Validation:** Zod (shared client/server schemas) + React Hook Form
- **Testing:** Vitest (unit + real PostgreSQL DB/RLS/SQL tests via PGlite/Supabase), Playwright (critical E2E flows)

## 3. Core Modules
1. **Landing & Public Pages:** Hero, 4 sharing actions, How It Works, Trust & Safety, live DB stats (`campus_impact_stats`), live student reviews, About, Contact, Help, Terms, Privacy, read-only `/explore`.
2. **Student Auth:** Mandatory personal email + 6-digit OTP verification, optional college email, SRN + branch + year + section + class number + contact number stored securely, forgot/reset password, suspended-account blocking, optional Google OAuth + `/complete-profile`.
3. **Profile & Privacy:** Public vs private profile separation (`profiles` vs `student_private`), separate Email Verified vs ID Verified ("Not yet available") statuses, mutual-consent phone reveal (`reveal_contact`).
4. **Resources & Exploration:** Full CRUD, client-side image compression (`<= 1280px` WebP, `<= 2 MB`), full-text search (`tsvector`), multi-facet filters, sorting, pagination.
5. **Borrowing & Lending:** Atomic `accept_request`, `reject_request`, `cancel_request`, `confirm_return` (both-party confirmation), `mark_overdue`, lifecycle stepper, conflict prevention.
6. **Exchange, Donation & Student Services:** Exchange with `offered_resource_id`, donation handover, peer academic services with anti-academic-dishonesty notice and prohibited-phrase blocking.
7. **Notifications, Reviews & Trust:** Realtime notifications bell + `/notifications`, post-completion reviews, `trust_summary` indicators ("New member" for users with no history), reporting & disputes.
8. **Admin Dashboard & Security:** Role-gated `/admin/*` pages, student suspension/ID-verified toggle, resource moderation, report & dispute resolution, announcements, `admin_actions` audit log, strict RLS & security headers.
9. **DBMS Demonstration & Documentation:** `DATABASE_SCHEMA.md`, `ER_DIAGRAM.md`, `SQL_QUERIES.md`, `docs/sql_demo.sql` with normalization walkthrough, `EXPLAIN ANALYZE`, transactions, and 10+ analytical queries.
