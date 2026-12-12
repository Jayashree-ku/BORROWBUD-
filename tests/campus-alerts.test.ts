import { describe, expect, it, vi } from "vitest";
import { createTestPgDatabase, seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";
import { WhatsAppCloudProvider } from "@/lib/alerts/whatsapp-provider";
import { processBroadcastQueue } from "@/lib/alerts/broadcast-engine";

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";
const CAROL = "33333333-3333-3333-3333-333333333333";

describe("Campus Alerts Engine: DB Trigger, RLS, Preferences, and Broadcast Queue", () => {
  it("enqueues one broadcast job on borrow_request insert and enforces consent/RLS isolation", async () => {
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

    // Cannot set whatsapp_opt_in = true without whatsapp_consent_updated_at
    await expect(
      db.query(
        `insert into notification_preferences (user_id, whatsapp_opt_in, whatsapp_consent_updated_at)
         values ($1, true, null)`,
        [CAROL]
      )
    ).rejects.toThrow();

    // Carol opts in properly with timestamp
    await db.query(
      `insert into notification_preferences (user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at)
       values ($1, true, true, now())`,
      [CAROL]
    );

    // Bob lists a resource; Alice requests it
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

    // RLS: Alice cannot read broadcast_jobs, broadcast_deliveries, or Carol's preferences
    const aliceJobs = await db.query(`select * from broadcast_jobs`);
    expect(aliceJobs.rows).toHaveLength(0);

    const aliceCarolPrefs = await db.query(
      `select * from notification_preferences where user_id = $1`,
      [CAROL]
    );
    expect(aliceCarolPrefs.rows).toHaveLength(0);

    // Anon has zero access
    await db.exec(`reset role; set role anon;`);
    await expect(db.query(`select * from notification_preferences`)).rejects.toThrow(/permission denied/i);
    await expect(db.query(`select * from broadcast_jobs`)).rejects.toThrow(/permission denied/i);

    // Superuser verifies 1 broadcast_job was enqueued with link to BORROWBUD resource page
    await db.exec(`reset role;`);
    const jobs = await db.query<{ dedupe_key: string; link: string; event_type: string }>(
      `select dedupe_key, link, event_type from broadcast_jobs`
    );
    expect(jobs.rows).toHaveLength(1);
    expect(jobs.rows[0]).toEqual({
      dedupe_key: `borrow_request:${reqRow.rows[0].id}`,
      link: `/resources/${resRow.rows[0].id}`,
      event_type: "new_borrow_request",
    });

    await db.close();
  });

  it("keeps WhatsAppCloudProvider disabled without credentials and never sends external requests", async () => {
    const provider = new WhatsAppCloudProvider({
      enabled: false,
      phoneNumberId: "",
      accessToken: "",
      templateName: "",
    });
    expect(provider.isConfigured()).toBe(false);
    const res = await provider.sendTemplateMessage({
      toPhone: "+919800000011",
      templateName: "campus_alert",
      languageCode: "en",
      bodyParams: ["Title", "Body"],
    });
    expect(res.ok).toBe(false);
    expect(res.retryable).toBe(false);
  });

  it("fans out broadcast jobs to all opted-in students, skips disabled WhatsApp, and logs failures", async () => {
    const upsertedDeliveries: Array<Record<string, unknown>> = [];
    const insertedNotifs: Array<Record<string, unknown>> = [];
    const updatedDeliveries: Array<{ id: string; patch: Record<string, unknown> }> = [];

    const fakeAdmin = {
      from: (table: string) => {
        if (table === "broadcast_jobs") {
          return {
            select: () => ({
              in: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: "job-1",
                        event_type: "new_borrow_request",
                        actor_id: ALICE,
                        title: "Campus Request: DBMS Book",
                        body: "Alice is looking for DBMS Book on BORROWBUD.",
                        link: "/resources/res-1",
                        payload: { owner_id: BOB },
                        status: "pending",
                        recipient_cursor: null,
                        total_enqueued: 0,
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [{ id: ALICE }, { id: BOB }, { id: CAROL }],
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "notification_preferences") {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  {
                    user_id: CAROL,
                    in_app_alerts_enabled: true,
                    whatsapp_opt_in: true,
                    whatsapp_consent_updated_at: "2026-12-12T00:00:00Z",
                  },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === "broadcast_deliveries") {
          return {
            upsert: async (rows: Array<Record<string, unknown>>) => {
              upsertedDeliveries.push(...rows);
              return { error: null };
            },
            select: () => ({
              in: () => ({
                lte: () => ({
                  order: () => ({
                    limit: async () => ({
                      data: [
                        {
                          id: "del-inapp",
                          job_id: "job-1",
                          recipient_id: CAROL,
                          channel: "in_app",
                          attempts: 0,
                          max_attempts: 3,
                          broadcast_jobs: {
                            title: "Campus Request: DBMS Book",
                            body: "Alice is looking for DBMS Book on BORROWBUD.",
                            link: "/resources/res-1",
                          },
                        },
                        {
                          id: "del-wa",
                          job_id: "job-1",
                          recipient_id: CAROL,
                          channel: "whatsapp",
                          attempts: 0,
                          max_attempts: 3,
                          broadcast_jobs: {
                            title: "Campus Request: DBMS Book",
                            body: "Alice is looking for DBMS Book on BORROWBUD.",
                            link: "/resources/res-1",
                          },
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            update: (patch: Record<string, unknown>) => ({
              eq: async (_col: string, id: string) => {
                updatedDeliveries.push({ id, patch });
                return { error: null };
              },
            }),
          };
        }
        if (table === "notifications") {
          return {
            insert: async (row: Record<string, unknown>) => {
              insertedNotifs.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const disabledProvider = new WhatsAppCloudProvider({ enabled: false });
    const sendSpy = vi.spyOn(disabledProvider, "sendTemplateMessage");

    const stats = await processBroadcastQueue({
      admin: fakeAdmin as never,
      provider: disabledProvider,
    });

    expect(stats.jobsProcessed).toBe(1);
    // Carol gets both in_app and whatsapp enqueued (even though Carol did not list the resource);
    // Bob (owner) is excluded from duplicate in_app (already gets trigger notification) and not opted into WhatsApp;
    // Alice (requester/actor) is excluded.
    expect(upsertedDeliveries).toHaveLength(2);
    expect(stats.inAppSent).toBe(1);
    expect(stats.whatsappSkipped).toBe(1);
    expect(stats.whatsappSent).toBe(0);
    expect(sendSpy).not.toHaveBeenCalled();
    expect(insertedNotifs[0].link).toBe("/resources/res-1");
    expect(updatedDeliveries.find((d) => d.id === "del-wa")?.patch.status).toBe("skipped");
  });
});
