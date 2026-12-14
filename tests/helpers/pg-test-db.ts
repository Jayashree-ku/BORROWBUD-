import fs from "fs";
import path from "path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Creates a fresh in-memory real PostgreSQL instance (via PGlite),
 * installs minimal Supabase `auth` schema stubs (`auth.users`, `auth.uid()`),
 * and runs all SQL migrations from supabase/migrations/ in order.
 */
export async function createTestPgDatabase(): Promise<PGlite> {
  const db = new PGlite();

  await db.exec(`
    create schema if not exists auth;

    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text not null unique,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb default '{}'::jsonb,
      created_at timestamptz not null default now()
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    do $$ begin
      create role anon nologin;
    exception when duplicate_object then null; end $$;

    do $$ begin
      create role authenticated nologin;
    exception when duplicate_object then null; end $$;

    do $$ begin
      create role service_role nologin bypassrls;
    exception when duplicate_object then null; end $$;

    do $$ begin
      create role service_role nologin bypassrls;
    exception when duplicate_object then null; end $$;

    do $$ begin
      create role service_role nologin bypassrls;
    exception when duplicate_object then null; end $$;

    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to anon, authenticated;
  `);

  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
    await db.exec(sql);
  }

  // Ensure authenticated role can access sequences and functions in test harness
  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select on public_profiles, available_resources, campus_impact_stats, student_activity_summary, service_requests to anon, authenticated;
    grant usage, select on all sequences in schema public to authenticated;
    revoke update, delete on borrow_requests from anon, authenticated;
    revoke insert, update, delete on transactions from anon, authenticated;
  `);

  return db;
}

export async function setAuthUser(db: PGlite, userId: string | null) {
  if (!userId) {
    await db.exec(`reset role; set request.jwt.claim.sub = '';`);
  } else {
    await db.exec(`set request.jwt.claim.sub = '${userId}'; set role authenticated;`);
  }
}

export async function seedVerifiedStudent(
  db: PGlite,
  opts: {
    id: string;
    fullName: string;
    email: string;
    srn: string;
    branchCode?: string;
    year?: number;
    contact?: string;
    role?: "student" | "admin";
  }
) {
  await db.exec(`reset role;`);
  const branchRes = await db.query<{ id: number }>(
    `select id from branches where code = $1`,
    [opts.branchCode ?? "CSE"]
  );
  const branchId = branchRes.rows[0].id;

  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
     values ($1, $2, null, $3::jsonb)`,
    [
      opts.id,
      opts.email,
      JSON.stringify({
        full_name: opts.fullName,
        personal_email: opts.email,
        branch_id: String(branchId),
        academic_year: String(opts.year ?? 3),
        section: "A",
        class_number: "15",
        srn: opts.srn,
        contact_number: opts.contact ?? "+919876543210",
      }),
    ]
  );

  // Simulate email OTP confirmation firing on_auth_email_confirmed trigger
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [opts.id]);

  if (opts.role === "admin") {
    await db.query(`update profiles set role = 'admin' where id = $1`, [opts.id]);
  }
}
