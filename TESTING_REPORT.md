# BORROWBUD — Testing Report

All results below were directly executed and observed in this workspace after the final source code edits.

## 1. Static Checks & Production Build

| Check | Command | Outcome | Notes |
|---|---|---|---|
| TypeScript Strict Check | `npm run typecheck` (`tsc --noEmit`) | **PASSED** (exit 0) | 0 type errors across all routes, components, and API handlers |
| ESLint | `npm run lint` (`eslint`) | **PASSED** (exit 0) | 0 errors; 2 React Compiler `watch()` memoization warnings in React Hook Form forms |
| Next.js Production Build | `npm run build` (`next build`) | **PASSED** (exit 0) | All 37 App Router pages, API routes, and middleware compiled cleanly |

## 2. Automated Unit, PostgreSQL Schema, RLS, and DBMS Tests (`npm test`)

Command: `npx vitest run` (using real PostgreSQL via `@electric-sql/pglite` for DB suites)  
Result: **3 test files passed, 7 tests passed (0 failed, 0 skipped)** in `8.23s`.

| Test File | Tests | Observed Result | Verified Behavior |
|---|---|---|---|
| `tests/validators.test.ts` | 3 | **3 passed** | Mandatory personal email & SRN regex validation; `exchange_wanted` requirement; Student Services academic dishonesty phrase blocking (`write my assignment`, `take my exam`) |
| `tests/db-schema.test.ts` | 3 | **3 passed** | All 4 SQL migrations applied cleanly; `on_auth_email_confirmed` trigger provisioned `profiles` + `student_private`; `guard_request()` blocked own-resource request; `accept_request()` prevented double-accept race; `reveal_contact()` withheld phone number until mutual consent; `confirm_return()` completed only after both parties confirmed; RLS prevented User A from reading User B's `student_private` or `profiles`, or updating B's resource; direct `UPDATE transactions` denied |
| `tests/dbms-queries.test.ts` | 1 | **1 passed** | Explicit `BEGIN/ROLLBACK`; `mark_overdue()` RPC; `EXPLAIN ANALYZE` Seq Scan without index vs Index/Bitmap Scan with `resources_cat_status_idx` and `resources_search_idx` (GIN); all 12 analytical SQL queries (`INNER JOIN`, `LEFT JOIN`, `GROUP BY`, `HAVING`, `EXISTS` subqueries, views) |

## 3. End-to-End Browser Verification (`npx playwright test`)

Command: `npx playwright test` (against production `npm run start` server on `127.0.0.1:3000`, headless Chrome)  
Result: **4 passed, 1 skipped (9.1s)**.

| Test | Outcome | Scope / Notes |
|---|---|---|
| Landing page render & 4 sharing cards | **PASSED** | Verified hero headline, live DB stats strip, 4 action cards, and footer |
| Auth split layout (`/register`) | **PASSED** | Verified mandatory Personal Email field, collapsible College Email row, SRN field |
| Read-only `/explore` & `/services` policy | **PASSED** | Verified `/explore` heading and persistent academic integrity notice on `/services` |
| Responsive layout (`360px`, `768px`, `1440px`) | **PASSED** | Verified zero horizontal overflow (`scrollWidth <= innerWidth`) across mobile, tablet, desktop |
| Full authenticated OTP + borrowing E2E | **SKIPPED** | Guarded on `E2E_SUPABASE_READY=1` because live Supabase project credentials/inbox are external user setup |

## 4. Not Run / Pending External Credentials
- Live hosted Supabase Auth OTP email delivery, Supabase Storage upload, and Supabase Realtime websocket delivery require connecting a live Supabase project (documented in [SETUP_GUIDE.md](./SETUP_GUIDE.md)).
- Lighthouse audit against a live deployed URL was not executed locally in this environment.
