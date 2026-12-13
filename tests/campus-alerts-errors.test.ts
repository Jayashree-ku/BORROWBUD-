import fs from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { WhatsAppCloudProvider } from "@/lib/alerts/whatsapp-provider";
import { processBroadcastQueue } from "@/lib/alerts/broadcast-engine";
import { seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";

async function createTestPgDatabaseWithServiceRole(): Promise<PGlite> {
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
      create role service_role nologin;
    exception when duplicate_object then null; end $$;

    grant usage on schema public to anon, authenticated, service_role;
    grant usage on schema auth to anon, authenticated, service_role;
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

const ALICE = "11111111-1111-1111-1111-111111111111";
const CAROL = "33333333-3333-3333-3333-333333333333";

function makeEnabledProvider() {
  const p = new WhatsAppCloudProvider({
    enabled: true,
    phoneNumberId: "123",
    accessToken: "test-token",
    templateName: "campus_alert",
  });
  vi.spyOn(p, "sendTemplateMessage").mockResolvedValue({ ok: true, messageId: "wamid.123" });
  return p;
}

describe("Campus Alerts Engine: DB Update & Lookup Failure Handling", () => {
  it("retries temporary preference/contact lookup errors instead of marking skipped", async () => {
    const updatedDeliveries: Array<{ id: string; patch: Record<string, unknown> }> = [];
    let claimStep = 0;

    const fakeAdmin = {
      rpc: async (fn: string) => {
        if (fn === "claim_broadcast_jobs") return { data: [], error: null };
        if (fn === "claim_broadcast_deliveries") {
          claimStep += 1;
          if (claimStep === 1) {
            return {
              data: [
                {
                  id: "del-lookup-err",
                  job_id: "job-1",
                  recipient_id: CAROL,
                  channel: "whatsapp",
                  attempts: 0,
                  max_attempts: 3,
                  title: "Title",
                  body: "Body",
                  link: "/requests/r1",
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        }
        return { data: null, error: null };
      },
      from: (table: string) => {
        if (table === "notification_preferences") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { whatsapp_opt_in: true, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "student_private") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: null,
                  error: { message: "connection timeout" },
                }),
              }),
            }),
          };
        }
        if (table === "broadcast_deliveries") {
          return {
            update: (patch: Record<string, unknown>) => ({
              eq: async (_col: string, id: string) => {
                updatedDeliveries.push({ id, patch });
                return { error: null };
              },
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const stats = await processBroadcastQueue({
      admin: fakeAdmin as never,
      provider: makeEnabledProvider(),
    });
    expect(stats.whatsappSkipped).toBe(0);
    expect(stats.failed).toBe(1);
    expect(updatedDeliveries[0].patch.status).toBe("failed");
    expect(updatedDeliveries[0].patch.attempts).toBe(1);
  });

  it("does not count WhatsApp delivery as sent when subsequent broadcast_deliveries update fails", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let claimStep = 0;

    const fakeAdmin = {
      rpc: async (fn: string) => {
        if (fn === "claim_broadcast_jobs") return { data: [], error: null };
        if (fn === "claim_broadcast_deliveries") {
          claimStep += 1;
          if (claimStep === 1) {
            return {
              data: [
                {
                  id: "del-upd-err",
                  job_id: "job-1",
                  recipient_id: CAROL,
                  channel: "whatsapp",
                  attempts: 0,
                  max_attempts: 3,
                  title: "Title",
                  body: "Body",
                  link: "/requests/r1",
                },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        }
        return { data: null, error: null };
      },
      from: (table: string) => {
        if (table === "notification_preferences") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { whatsapp_opt_in: true, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "student_private") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { contact_number: "+919800000033" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "broadcast_deliveries") {
          return {
            update: () => ({
              eq: async () => ({ error: { message: "deadlock detected" } }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const stats = await processBroadcastQueue({
      admin: fakeAdmin as never,
      provider: makeEnabledProvider(),
    });
    expect(stats.whatsappSent).toBe(0);
    expect(stats.failed).toBe(1);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("throws explicit error when broadcast_jobs update fails", async () => {
    const fakeAdmin = {
      rpc: async (fn: string) => {
        if (fn === "claim_broadcast_jobs") {
          return {
            data: [
              {
                id: "job-upd-fail",
                event_type: "new_borrow_request",
                actor_id: ALICE,
                title: "T",
                body: "B",
                link: "/requests/r1",
                payload: {},
                status: "processing",
                recipient_cursor: null,
                total_enqueued: 0,
                attempts: 0,
              },
            ],
            error: null,
          };
        }
        return { data: [], error: null };
      },
      from: (table: string) => {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "broadcast_jobs") {
          return {
            update: () => ({
              eq: async () => ({ error: { message: "write failed" } }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    await expect(
      processBroadcastQueue({ admin: fakeAdmin as never, provider: makeEnabledProvider() })
    ).rejects.toThrow(/Failed to update broadcast_jobs/);
  });

  it("continues to next job batch when full job batch is claimed even if delivery batch is not full, and exits safely on empty claim", async () => {
    let jobClaimCalls = 0;
    let deliveryClaimCalls = 0;

    const fakeAdmin = {
      rpc: async (fn: string) => {
        if (fn === "claim_broadcast_jobs") {
          jobClaimCalls += 1;
          if (jobClaimCalls === 1) {
            return {
              data: [
                {
                  id: "job-1",
                  event_type: "new_borrow_request",
                  actor_id: ALICE,
                  title: "T1",
                  body: "B1",
                  link: "/requests/r1",
                  payload: {},
                  status: "processing",
                  recipient_cursor: null,
                  total_enqueued: 0,
                  attempts: 0,
                },
                {
                  id: "job-2",
                  event_type: "new_borrow_request",
                  actor_id: ALICE,
                  title: "T2",
                  body: "B2",
                  link: "/requests/r2",
                  payload: {},
                  status: "processing",
                  recipient_cursor: null,
                  total_enqueued: 0,
                  attempts: 0,
                },
              ],
              error: null,
            };
          }
          if (jobClaimCalls === 2) {
            return {
              data: [
                {
                  id: "job-3",
                  event_type: "new_borrow_request",
                  actor_id: ALICE,
                  title: "T3",
                  body: "B3",
                  link: "/requests/r3",
                  payload: {},
                  status: "processing",
                  recipient_cursor: null,
                  total_enqueued: 0,
                  attempts: 0,
                },
              ],
              error: null,
            };
          }
          // Extra empty claim
          return { data: [], error: null };
        }
        if (fn === "claim_broadcast_deliveries") {
          deliveryClaimCalls += 1;
          // Delivery batch is NOT full (0 < deliveryBatchSize)
          return { data: [], error: null };
        }
        return { data: null, error: null };
      },
      from: (table: string) => {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "broadcast_jobs") {
          return {
            update: () => ({
              eq: async () => ({ error: null }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const stats = await processBroadcastQueue({
      admin: fakeAdmin as never,
      provider: makeEnabledProvider(),
      jobBatchSize: 2,
      deliveryBatchSize: 50,
      maxDurationMs: 5000,
    });

    // Iteration 1 claimed 2 (= jobBatchSize), so it continued to iteration 2 (claimed 1 < jobBatchSize) and exited safely
    expect(jobClaimCalls).toBe(2);
    expect(deliveryClaimCalls).toBe(2);
    expect(stats.jobsProcessed).toBe(3);
    expect(stats.hasMore).toBe(false);

    // Calling again when queue is empty exits safely on 1 empty claim
    const emptyStats = await processBroadcastQueue({
      admin: fakeAdmin as never,
      provider: makeEnabledProvider(),
      jobBatchSize: 2,
      deliveryBatchSize: 50,
      maxDurationMs: 5000,
    });
    expect(jobClaimCalls).toBe(3);
    expect(emptyStats.jobsProcessed).toBe(0);
    expect(emptyStats.hasMore).toBe(false);
  });

  it("hardens all Campus Alerts SECURITY DEFINER functions, revokes direct EXECUTE on trigger function, and enforces service_role-only RPC ACLs", async () => {
    const db = await createTestPgDatabaseWithServiceRole();

    const res = await db.query<{ proname: string; prosecdef: boolean; proconfig: string[] | null }>(
      `select p.proname, p.prosecdef, p.proconfig
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in (
           'enqueue_campus_broadcast_on_request',
           'claim_broadcast_jobs',
           'claim_broadcast_deliveries',
           'insert_campus_alert_notification'
         )
       order by p.proname`
    );
    expect(res.rows).toHaveLength(4);
    for (const row of res.rows) {
      expect(row.prosecdef).toBe(true);
      expect(row.proconfig).toContain('search_path=""');
    }

    // Verify trigger is still attached to public.borrow_requests
    const trg = await db.query<{ tgname: string; relname: string }>(
      `select t.tgname, c.relname
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname = 'borrow_requests'
         and t.tgname = 'trg_enqueue_campus_broadcast'
         and not t.tgisinternal`
    );
    expect(trg.rows).toHaveLength(1);

    // Verify PUBLIC, anon, and authenticated do NOT have EXECUTE on enqueue_campus_broadcast_on_request()
    const triggerPrivs = await db.query<{
      pub_exec: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
    }>(
      `select
         has_function_privilege('public', 'public.enqueue_campus_broadcast_on_request()', 'EXECUTE') as pub_exec,
         has_function_privilege('anon', 'public.enqueue_campus_broadcast_on_request()', 'EXECUTE') as anon_exec,
         has_function_privilege('authenticated', 'public.enqueue_campus_broadcast_on_request()', 'EXECUTE') as auth_exec`
    );
    expect(triggerPrivs.rows[0]).toEqual({ pub_exec: false, anon_exec: false, auth_exec: false });

    // Verify ACLs + has_function_privilege for the three internal RPCs:
    // PUBLIC, anon, and authenticated cannot execute; service_role can execute.
    const rpcSignatures = [
      "public.claim_broadcast_jobs(integer, integer)",
      "public.claim_broadcast_deliveries(integer, integer)",
      "public.insert_campus_alert_notification(uuid, text, text, text)",
    ];

    for (const sig of rpcSignatures) {
      const privCheck = await db.query<{
        pub_exec: boolean;
        anon_exec: boolean;
        auth_exec: boolean;
        sr_exec: boolean;
      }>(
        `select
           has_function_privilege('public', $1::regprocedure, 'EXECUTE') as pub_exec,
           has_function_privilege('anon', $1::regprocedure, 'EXECUTE') as anon_exec,
           has_function_privilege('authenticated', $1::regprocedure, 'EXECUTE') as auth_exec,
           has_function_privilege('service_role', $1::regprocedure, 'EXECUTE') as sr_exec`,
        [sig]
      );
      expect(privCheck.rows[0]).toEqual({
        pub_exec: false,
        anon_exec: false,
        auth_exec: false,
        sr_exec: true,
      });

      // Also inspect raw PostgreSQL ACL entries (grantee=0 is PUBLIC)
      const aclRows = await db.query<{ grantee_name: string; privilege_type: string }>(
        `select
           case when a.grantee = 0 then 'PUBLIC' else r.rolname end as grantee_name,
           a.privilege_type
         from pg_proc p,
              lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
         left join pg_roles r on r.oid = a.grantee
         where p.oid = $1::regprocedure`,
        [sig]
      );
      const executeGrantees = aclRows.rows
        .filter((row) => row.privilege_type === "EXECUTE")
        .map((row) => row.grantee_name);

      expect(executeGrantees).not.toContain("PUBLIC");
      expect(executeGrantees).not.toContain("anon");
      expect(executeGrantees).not.toContain("authenticated");
      expect(executeGrantees).toContain("service_role");
    }

    // Confirm trigger execution still works when an authenticated student inserts a borrow_request
    const ownerId = "11111111-1111-1111-1111-111111111111";
    const reqId = "22222222-2222-2222-2222-222222222222";
    await seedVerifiedStudent(db, {
      id: ownerId,
      fullName: "Owner One",
      email: "owner1@example.com",
      srn: "SNPSU23CS111",
      contact: "+919800000111",
    });
    await seedVerifiedStudent(db, {
      id: reqId,
      fullName: "Requester Two",
      email: "req2@example.com",
      srn: "SNPSU23CS222",
      contact: "+919800000222",
    });

    await setAuthUser(db, ownerId);
    const listing = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 1, 'Physics Notes', 'Unit 1-4', 'good', 'lend') returning id`,
      [ownerId]
    );

    await setAuthUser(db, reqId);
    const br = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, requested_days)
       values ($1, $2, 5) returning id`,
      [listing.rows[0].id, reqId]
    );

    await db.exec(`reset role;`);
    const job = await db.query<{ link: string }>(
      `select link from broadcast_jobs where request_id = $1`,
      [br.rows[0].id]
    );
    expect(job.rows).toHaveLength(1);
    expect(job.rows[0].link).toBe(`/requests/${br.rows[0].id}`);

    await db.close();
  });
});
