import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { PGlite } from "@electric-sql/pglite";
import { createTestPgDatabase, seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";
import { WhatsAppCloudProvider } from "@/lib/alerts/whatsapp-provider";
import { processBroadcastQueue } from "@/lib/alerts/broadcast-engine";

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const CAROL = "33333333-3333-3333-3333-333333333333";

/**
 * Minimal Supabase-compatible adapter backed by real PGlite PostgreSQL
 * so processBroadcastQueue() executes against actual SQL tables, constraints, and RPCs.
 */
function createPgliteAdminAdapter(db: PGlite) {
  return {
    rpc: async (fn: string, params: Record<string, unknown> = {}) => {
      try {
        if (fn === "claim_broadcast_jobs") {
          const res = await db.query(
            `select * from claim_broadcast_jobs($1, $2)`,
            [params.p_limit ?? 5, params.p_stale_seconds ?? 120]
          );
          return { data: res.rows, error: null };
        }
        if (fn === "claim_broadcast_deliveries") {
          const res = await db.query(
            `select * from claim_broadcast_deliveries($1, $2)`,
            [params.p_limit ?? 50, params.p_stale_seconds ?? 120]
          );
          return { data: res.rows, error: null };
        }
        if (fn === "insert_campus_alert_notification") {
          await db.query(
            `select insert_campus_alert_notification($1, $2, $3, $4)`,
            [params.p_user_id, params.p_title, params.p_body, params.p_link]
          );
          return { data: null, error: null };
        }
        return { data: null, error: { message: `Unknown rpc ${fn}` } };
      } catch (err) {
        return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
      }
    },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: (_col: string, statusVal: string) => ({
              order: () => ({
                limit: (lim: number) => {
                  const run = async (cursor?: string) => {
                    const res = cursor
                      ? await db.query(
                          `select id from profiles where status = $1 and id > $2 order by id asc limit $3`,
                          [statusVal, cursor, lim]
                        )
                      : await db.query(
                          `select id from profiles where status = $1 order by id asc limit $2`,
                          [statusVal, lim]
                        );
                    return { data: res.rows, error: null };
                  };
                  return {
                    gt: (_c: string, cursor: string) => run(cursor),
                    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
                      run().then(resolve, reject),
                  };
                },
              }),
            }),
          }),
        };
      }
      if (table === "notification_preferences") {
        return {
          select: () => ({
            in: async (_col: string, ids: string[]) => {
              const res = await db.query(
                `select user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at
                 from notification_preferences where user_id = any($1::uuid[])`,
                [ids]
              );
              return { data: res.rows, error: null };
            },
            eq: (_col: string, uid: string) => ({
              maybeSingle: async () => {
                const res = await db.query(
                  `select whatsapp_opt_in, whatsapp_consent_updated_at
                   from notification_preferences where user_id = $1`,
                  [uid]
                );
                return { data: res.rows[0] ?? null, error: null };
              },
            }),
          }),
        };
      }
      if (table === "student_private") {
        return {
          select: () => ({
            eq: (_col: string, uid: string) => ({
              maybeSingle: async () => {
                const res = await db.query(
                  `select contact_number from student_private where student_id = $1`,
                  [uid]
                );
                return { data: res.rows[0] ?? null, error: null };
              },
            }),
          }),
        };
      }
      if (table === "broadcast_jobs") {
        return {
          update: (patch: Record<string, unknown>) => ({
            eq: async (_col: string, id: string) => {
              const keys = Object.keys(patch);
              const sets = keys.map((k, idx) => `${k} = $${idx + 1}`).join(", ");
              const vals = keys.map((k) => patch[k]);
              await db.query(`update broadcast_jobs set ${sets} where id = $${keys.length + 1}`, [
                ...vals,
                id,
              ]);
              return { error: null };
            },
          }),
        };
      }
      if (table === "broadcast_deliveries") {
        return {
          upsert: async (rows: Array<Record<string, unknown>>) => {
            for (const r of rows) {
              await db.query(
                `insert into broadcast_deliveries (job_id, recipient_id, channel, status)
                 values ($1, $2, $3, $4)
                 on conflict (job_id, recipient_id, channel) do nothing`,
                [r.job_id, r.recipient_id, r.channel, r.status]
              );
            }
            return { error: null };
          },
          update: (patch: Record<string, unknown>) => ({
            eq: async (_col: string, id: string) => {
              const keys = Object.keys(patch);
              const sets = keys.map((k, idx) => `${k} = $${idx + 1}`).join(", ");
              const vals = keys.map((k) => patch[k]);
              await db.query(
                `update broadcast_deliveries set ${sets} where id = $${keys.length + 1}`,
                [...vals, id]
              );
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };
}

async function seedManyStudents(db: PGlite, count: number) {
  // Batch insert into auth.users -> profiles -> student_private directly for fast test setup
  for (let i = 1; i <= count; i++) {
    const hex = i.toString(16).padStart(12, "0");
    const uid = `aaaaaaaa-0000-4000-8000-${hex}`;
    const phone = `+9199${String(i).padStart(8, "0")}`;
    await db.query(
      `insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now()) on conflict (id) do nothing`,
      [uid, `student${i}@example.com`]
    );
    await db.query(
      `insert into profiles (id, full_name, personal_email, branch_id, academic_year, section, class_number)
       values ($1, $2, $3, 1, 2, 'A', '01') on conflict (id) do nothing`,
      [uid, `Student ${i}`, `student${i}@example.com`]
    );
    await db.query(
      `insert into student_private (student_id, srn, contact_number)
       values ($1, $2, $3) on conflict (student_id) do nothing`,
      [uid, `SNPSU24CS${String(i).padStart(4, "0")}`, phone]
    );
    if (i % 5 === 0) {
      await db.query(
        `insert into notification_preferences (user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at)
         values ($1, true, true, now()) on conflict (user_id) do nothing`,
        [uid]
      );
    }
  }
}

describe("Campus Alerts Engine: Scale, Attempt Separation, Stale Recovery, and Continuation", () => {
  it("completes 50 recipients in one execution and 550+ recipients across multiple batches with attempts staying 0", async () => {
    const db = await createTestPgDatabase();
    await seedManyStudents(db, 50);

    // Student 1 lists a resource; Student 2 requests it
    const ownerId = "aaaaaaaa-0000-4000-8000-000000000001";
    const requesterId = "aaaaaaaa-0000-4000-8000-000000000002";

    await setAuthUser(db, ownerId);
    const resRow = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 1, 'Oscilloscope Guide', 'Lab manual', 'good', 'lend') returning id`,
      [ownerId]
    );

    await setAuthUser(db, requesterId);
    await db.query(
      `insert into borrow_requests (resource_id, requester_id, requested_days)
       values ($1, $2, 5)`,
      [resRow.rows[0].id, requesterId]
    );

    await db.exec(`reset role;`);
    const admin = createPgliteAdminAdapter(db);
    const disabledProvider = new WhatsAppCloudProvider({ enabled: false });

    // 50 recipients -> 1 batch (<100) completes in one execution
    const stats50 = await processBroadcastQueue({
      admin: admin as never,
      provider: disabledProvider,
      recipientBatchSize: 100,
      deliveryBatchSize: 100,
    });
    expect(stats50.jobsProcessed).toBe(1);
    expect(stats50.inAppSent).toBe(48); // 50 - requester - owner
    expect(stats50.whatsappSkipped).toBe(10); // every 5th student opted in
    expect(stats50.failed).toBe(0);

    const job50 = await db.query<{ status: string; attempts: number }>(
      `select status, attempts from broadcast_jobs`
    );
    expect(job50.rows[0]).toEqual({ status: "completed", attempts: 0 });

    // Seed 500 more students (total 550) and create a 2nd request
    await seedManyStudents(db, 550);
    await setAuthUser(db, requesterId);
    const res2 = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 2, 'Arduino Kit', 'Uno R3', 'good', 'lend') returning id`,
      [requesterId]
    );
    await setAuthUser(db, ownerId);
    await db.query(
      `insert into borrow_requests (resource_id, requester_id, requested_days)
       values ($1, $2, 7)`,
      [res2.rows[0].id, ownerId]
    );
    await db.exec(`reset role;`);

    // Process across multiple worker executions with time-bounded single-batch runs
    let loops = 0;
    let lastHasMore = true;
    while (lastHasMore && loops < 20) {
      loops += 1;
      const runStats = await processBroadcastQueue({
        admin: admin as never,
        provider: disabledProvider,
        recipientBatchSize: 100,
        deliveryBatchSize: 100,
        maxDurationMs: 1, // force 1 iteration per worker invocation to simulate bounded runs
      });
      lastHasMore = runStats.hasMore;
    }

    // Drain any remaining deliveries
    await processBroadcastQueue({
      admin: admin as never,
      provider: disabledProvider,
      recipientBatchSize: 100,
      deliveryBatchSize: 1000,
      maxDurationMs: 5000,
    });

    const job550 = await db.query<{ status: string; attempts: number; total_enqueued: number }>(
      `select status, attempts, total_enqueued from broadcast_jobs order by created_at desc limit 1`
    );
    // 550 students -> 6 fan-out batches, yet failure attempts stayed 0 and status reached 'completed'!
    expect(job550.rows[0].status).toBe("completed");
    expect(job550.rows[0].attempts).toBe(0);

    // Zero duplicate notifications for the 2nd request
    const notifCount = await db.query<{ cnt: string }>(
      `select count(*)::text as cnt from notifications where type = 'campus_alert' and link like '/requests/%'`
    );
    expect(Number(notifCount.rows[0].cnt)).toBe(48 + 548);

    await db.close();
  });

  it("handles concurrent workers, atomic notification deduplication, stale-lock recovery, and 5-attempt terminal failure", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: ALICE,
      fullName: "Alice Rao",
      email: "alice@example.com",
      srn: "SNPSU23CS001",
      contact: "+919800000011",
    });
    await seedVerifiedStudent(db, {
      id: BOB,
      fullName: "Bob Verma",
      email: "bob@example.com",
      srn: "SNPSU23CS002",
      contact: "+919800000022",
    });
    await seedVerifiedStudent(db, {
      id: CAROL,
      fullName: "Carol Nair",
      email: "carol@example.com",
      srn: "SNPSU23CS003",
      contact: "+919800000033",
    });

    await db.query(
      `insert into notification_preferences (user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at)
       values ($1, true, true, now())`,
      [CAROL]
    );

    await setAuthUser(db, BOB);
    const resRow = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 1, 'DBMS Textbook', 'Korth 7th ed', 'good', 'lend') returning id`,
      [BOB]
    );

    await setAuthUser(db, ALICE);
    const reqRow = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, requested_days)
       values ($1, $2, 7) returning id`,
      [resRow.rows[0].id, ALICE]
    );
    await db.exec(`reset role;`);

    const admin = createPgliteAdminAdapter(db);
    const disabledProvider = new WhatsAppCloudProvider({ enabled: false });

    // Concurrent workers running simultaneously produce zero duplicates
    const [w1, w2] = await Promise.all([
      processBroadcastQueue({ admin: admin as never, provider: disabledProvider }),
      processBroadcastQueue({ admin: admin as never, provider: disabledProvider }),
    ]);
    expect(w1.inAppSent + w2.inAppSent).toBe(1);

    const link = `/requests/${reqRow.rows[0].id}`;
    await Promise.all([
      db.query(`select insert_campus_alert_notification($1, 'T', 'B', $2)`, [CAROL, link]),
      db.query(`select insert_campus_alert_notification($1, 'T', 'B', $2)`, [CAROL, link]),
    ]);
    const notifRows = await db.query(
      `select id from notifications where user_id = $1 and type = 'campus_alert' and link = $2`,
      [CAROL, link]
    );
    expect(notifRows.rows).toHaveLength(1);

    // Simulate 5 crashes -> stale-lock recovery increments attempts until terminal 'failed' at 5
    const jobRes = await db.query<{ id: string }>(`select id from broadcast_jobs limit 1`);
    const jobId = jobRes.rows[0].id;
    await db.query(
      `update broadcast_jobs set status = 'processing', attempts = 4, locked_at = now() - interval '5 minutes' where id = $1`,
      [jobId]
    );
    const fifth = await db.query<{ attempts: number }>(`select attempts from claim_broadcast_jobs(5, 120)`);
    expect(fifth.rows[0].attempts).toBe(5);

    await db.query(
      `update broadcast_jobs set locked_at = now() - interval '5 minutes' where id = $1`,
      [jobId]
    );
    const sixth = await db.query(`select id from claim_broadcast_jobs(5, 120)`);
    expect(sixth.rows).toHaveLength(0);

    const terminal = await db.query<{ status: string }>(`select status from broadcast_jobs where id = $1`, [
      jobId,
    ]);
    expect(terminal.rows[0].status).toBe("failed");

    // Stale delivery retry accounting:
    // Normal pending claim keeps attempts=0; stale 'processing' reclaims increment attempts until dead_letter at max_attempts=3
    const delRow = await db.query<{ id: string }>(
      `insert into broadcast_deliveries (job_id, recipient_id, channel, status, attempts, max_attempts)
       values ($1, $2, 'whatsapp', 'pending', 0, 3) returning id`,
      [jobId, BOB]
    );
    const delId = delRow.rows[0].id;

    // 1st claim from pending -> attempts stays 0
    const d1 = await db.query<{ attempts: number }>(`select attempts from claim_broadcast_deliveries(50, 120)`);
    expect(d1.rows[0].attempts).toBe(0);

    // Crash #1 -> stale reclaim increments attempts to 1
    await db.query(`update broadcast_deliveries set locked_at = now() - interval '5 minutes' where id = $1`, [delId]);
    const d2 = await db.query<{ attempts: number }>(`select attempts from claim_broadcast_deliveries(50, 120)`);
    expect(d2.rows[0].attempts).toBe(1);

    // Crash #2 -> stale reclaim increments attempts to 2
    await db.query(`update broadcast_deliveries set locked_at = now() - interval '5 minutes' where id = $1`, [delId]);
    const d3 = await db.query<{ attempts: number }>(`select attempts from claim_broadcast_deliveries(50, 120)`);
    expect(d3.rows[0].attempts).toBe(2);

    // Crash #3 -> attempts + 1 >= max_attempts (3) -> transitions to dead_letter, not claimed
    await db.query(`update broadcast_deliveries set locked_at = now() - interval '5 minutes' where id = $1`, [delId]);
    const d4 = await db.query(`select id from claim_broadcast_deliveries(50, 120)`);
    expect(d4.rows).toHaveLength(0);

    const deadDel = await db.query<{ status: string; attempts: number; locked_at: string | null }>(
      `select status, attempts, locked_at from broadcast_deliveries where id = $1`,
      [delId]
    );
    expect(deadDel.rows[0]).toEqual({ status: "dead_letter", attempts: 3, locked_at: null });

    await db.close();
  });

  it("schedules continuation via after(), enforces hop/progress/auth guards, and supports GET backup recovery", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-123");
    vi.stubEnv("ALERTS_WEBHOOK_SECRET", "webhook-secret-456");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");

    const scheduledCallbacks: Array<() => Promise<void> | void> = [];
    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    let mockStats = {
      jobsProcessed: 1,
      deliveriesEnqueued: 100,
      inAppSent: 50,
      whatsappSent: 0,
      whatsappSkipped: 0,
      failed: 0,
      hasMore: true,
    };

    vi.doMock("next/server", async () => {
      const actual = await vi.importActual<typeof import("next/server")>("next/server");
      return {
        ...actual,
        after: (cb: () => Promise<void> | void) => {
          scheduledCallbacks.push(cb);
        },
      };
    });

    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        rpc: async () => ({ data: [], error: null }),
      }),
    }));
    vi.doMock("@/lib/alerts/broadcast-engine", () => ({
      processBroadcastQueue: async () => mockStats,
    }));

    vi.resetModules();
    const { GET, POST } = await import("@/app/api/cron/process-alerts/route");

    // 1. Unauthorized fails with 401
    const unauth = await POST(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "POST",
        headers: { "x-webhook-secret": "wrong" },
      })
    );
    expect(unauth.status).toBe(401);

    // 2. Authorized hop 0 returns promptly BEFORE after() callback runs fetch
    const hop0Res = await POST(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "POST",
        headers: { "x-webhook-secret": "webhook-secret-456", "x-alerts-hop": "0" },
      })
    );
    expect(hop0Res.status).toBe(200);
    const hop0Json = await hop0Res.json();
    expect(hop0Json.hasMore).toBe(true);
    expect(hop0Json.continuationScheduled).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled(); // parent returned without waiting for child
    expect(scheduledCallbacks).toHaveLength(1);

    // Executing after() callback dispatches authenticated continuation with hop=1
    await scheduledCallbacks[0]();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("http://localhost:3000/api/cron/process-alerts");
    expect((init as RequestInit).headers).toMatchObject({
      "x-webhook-secret": "webhook-secret-456",
      "x-alerts-hop": "1",
    });

    // 3. Continuation fetch failure inside after() is handled safely without throwing
    scheduledCallbacks.length = 0;
    fetchSpy.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const failContRes = await POST(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "POST",
        headers: { "x-webhook-secret": "webhook-secret-456", "x-alerts-hop": "1" },
      })
    );
    expect(failContRes.status).toBe(200);
    expect(scheduledCallbacks).toHaveLength(1);
    await expect(scheduledCallbacks[0]()).resolves.toBeUndefined();

    // 4. Hop 10 reaches MAX_CONTINUATION_HOPS and does NOT schedule hop 11
    scheduledCallbacks.length = 0;
    const hop10Res = await POST(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "POST",
        headers: { "x-webhook-secret": "webhook-secret-456", "x-alerts-hop": "10" },
      })
    );
    expect(hop10Res.status).toBe(200);
    expect((await hop10Res.json()).continuationScheduled).toBe(false);
    expect(scheduledCallbacks).toHaveLength(0);

    // 5. Zero measurable progress stops continuation even when hasMore=true
    mockStats = {
      jobsProcessed: 0,
      deliveriesEnqueued: 0,
      inAppSent: 0,
      whatsappSent: 0,
      whatsappSkipped: 0,
      failed: 0,
      hasMore: true,
    };
    const noProgressRes = await POST(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "POST",
        headers: { "x-webhook-secret": "webhook-secret-456", "x-alerts-hop": "0" },
      })
    );
    expect(noProgressRes.status).toBe(200);
    expect((await noProgressRes.json()).continuationScheduled).toBe(false);
    expect(scheduledCallbacks).toHaveLength(0);

    // 6. GitHub Actions GET backup recovery works with CRON_SECRET
    mockStats = {
      jobsProcessed: 1,
      deliveriesEnqueued: 0,
      inAppSent: 25,
      whatsappSent: 0,
      whatsappSkipped: 0,
      failed: 0,
      hasMore: false,
    };
    const backupRes = await GET(
      new Request("http://localhost:3000/api/cron/process-alerts", {
        method: "GET",
        headers: { Authorization: "Bearer cron-secret-123" },
      })
    );
    expect(backupRes.status).toBe(200);
    const backupJson = await backupRes.json();
    expect(backupJson.mode).toBe("cron");
    expect(backupJson.inAppSent).toBe(25);

    vi.doUnmock("next/server");
    vi.doUnmock("@/lib/supabase/admin");
    vi.doUnmock("@/lib/alerts/broadcast-engine");
    vi.unstubAllGlobals();
    vi.resetModules();

    const { proxy } = await import("@/proxy");
    const req = new NextRequest("http://localhost:3000/requests/11111111-1111-1111-1111-111111111111");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");

    vi.unstubAllEnvs();
  });
});
