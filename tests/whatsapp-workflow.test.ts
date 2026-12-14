import crypto from "crypto";
import { describe, expect, it, vi } from "vitest";
import { createTestPgDatabase, seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";

const BORROWER = "11111111-1111-1111-1111-111111111111";
const OWNER = "22222222-2222-2222-2222-222222222222";
const LENDER = "33333333-3333-3333-3333-333333333333";
const OTHER = "44444444-4444-4444-4444-444444444444";

describe("WhatsApp Lender Workflow: DB Consent, RLS, Webhook Buttons, and Selection", () => {
  it("enforces RLS on request_lender_responses and reveals contact only with explicit consent", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: BORROWER,
      fullName: "Borrower One",
      email: "borrower@example.com",
      srn: "SNPSU23CS101",
      contact: "+919800000101",
    });
    await seedVerifiedStudent(db, {
      id: OWNER,
      fullName: "Owner Two",
      email: "owner@example.com",
      srn: "SNPSU23CS102",
      contact: "+919800000102",
    });
    await seedVerifiedStudent(db, {
      id: LENDER,
      fullName: "Lender Three",
      email: "lender@example.com",
      srn: "SNPSU23CS103",
      contact: "+919800000103",
    });
    await seedVerifiedStudent(db, {
      id: OTHER,
      fullName: "Other Four",
      email: "other@example.com",
      srn: "SNPSU23CS104",
      contact: "+919800000104",
    });

    await setAuthUser(db, OWNER);
    const resRow = await db.query<{ id: string }>(
      `insert into resources (owner_id, category_id, title, description, condition, sharing_type)
       values ($1, 1, 'Data Structures', 'Text', 'good', 'lend') returning id`,
      [OWNER]
    );

    await setAuthUser(db, BORROWER);
    const reqRow = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, requested_days)
       values ($1, $2, 7) returning id`,
      [resRow.rows[0].id, BORROWER]
    );
    const requestId = reqRow.rows[0].id;

    // Lender cannot self-select on INSERT
    await setAuthUser(db, LENDER);
    await expect(
      db.query(
        `insert into request_lender_responses (request_id, responder_id, response, source, selection_status)
         values ($1, $2, 'interested', 'web', 'selected')`,
        [requestId, LENDER]
      )
    ).rejects.toThrow(/row-level security/i);

    // Lender expresses interest via validated RPC
    await db.query(`select submit_lender_interest($1, 'interested')`, [requestId]);

    // Direct UPDATE on request_lender_responses is blocked (0 rows updated because UPDATE policy was removed + revoked in 0008)
    const updAttempt = await db.query(
      `update request_lender_responses set selection_status = 'selected' where request_id = $1`,
      [requestId]
    );
    expect(updAttempt.affectedRows).toBe(0);

    // Unrelated student cannot read lender response
    await setAuthUser(db, OTHER);
    const otherSee = await db.query(`select * from request_lender_responses where request_id = $1`, [
      requestId,
    ]);
    expect(otherSee.rows).toHaveLength(0);
    await expect(
      db.query(`select * from get_selected_lender_contact($1)`, [requestId])
    ).rejects.toThrow(/only the borrower/i);

    // Borrower selects lender (server-side)
    await db.exec(`reset role;`);
    await db.query(
      `update request_lender_responses set selection_status = 'selected', selected_at = now()
       where request_id = $1 and responder_id = $2`,
      [requestId, LENDER]
    );

    // Before consent: borrower gets 0 rows from get_selected_lender_contact
    await setAuthUser(db, BORROWER);
    const beforeConsent = await db.query(`select * from get_selected_lender_contact($1)`, [requestId]);
    expect(beforeConsent.rows).toHaveLength(0);

    // Lender explicitly declines consent via validated RPC -> still 0 rows
    await setAuthUser(db, LENDER);
    await db.query(`select record_lender_consent($1, false)`, [requestId]);
    await setAuthUser(db, BORROWER);
    const declinedConsent = await db.query(`select * from get_selected_lender_contact($1)`, [requestId]);
    expect(declinedConsent.rows).toHaveLength(0);

    // Lender explicitly grants consent via validated RPC -> contact_number revealed only to borrower
    await setAuthUser(db, LENDER);
    await db.query(`select record_lender_consent($1, true)`, [requestId]);
    await setAuthUser(db, BORROWER);
    const grantedConsent = await db.query<{ lender_id: string; contact_number: string }>(
      `select * from get_selected_lender_contact($1)`,
      [requestId]
    );
    expect(grantedConsent.rows).toEqual([{ lender_id: LENDER, contact_number: "+919800000103" }]);

    await db.close();
  });

  it("handles incoming WhatsApp button payloads idempotently and authorizes lender selection", async () => {
    vi.stubEnv("META_APP_SECRET", "meta-app-secret-123");

    const upsertedResponses: Array<Record<string, unknown>> = [];
    const insertedNotifs: Array<Record<string, unknown>> = [];
    let eventInserted = false;

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "whatsapp_webhook_events") {
            return {
              insert: async () => {
                if (eventInserted) return { error: { code: "23505", message: "duplicate" } };
                eventInserted = true;
                return { error: null };
              },
            };
          }
          if (table === "student_private") {
            return {
              select: () => ({
                in: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({ data: { student_id: LENDER }, error: null }),
                  }),
                }),
              }),
            };
          }
          if (table === "profiles") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { id: LENDER, full_name: "Lender Three", status: "active" },
                    error: null,
                  }),
                }),
              }),
            };
          }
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
          if (table === "borrow_requests") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: BORROWER,
                      requester_id: BORROWER,
                      status: "pending",
                      resources: { title: "DBMS Book" },
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "request_lender_responses") {
            return {
              upsert: async (row: Record<string, unknown>) => {
                upsertedResponses.push(row);
                return { error: null };
              },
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
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/webhooks/whatsapp/route");

    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                messages: [
                  {
                    id: "wamid.btn.1",
                    from: "919800000103",
                    type: "interactive",
                    interactive: {
                      type: "button_reply",
                      button_reply: { id: `INTERESTED:${BORROWER}`, title: "INTERESTED" },
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const sig =
      "sha256=" +
      crypto.createHmac("sha256", "meta-app-secret-123").update(body, "utf8").digest("hex");

    const res1 = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": sig },
        body,
      })
    );
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      ok: true,
      processedStatuses: 0,
      processedResponses: 1,
      updated: 1,
    });
    expect(upsertedResponses).toHaveLength(1);
    expect(insertedNotifs[0].user_id).toBe(BORROWER);

    // Duplicate delivery with same wamid is ignored idempotently
    const res2 = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": sig },
        body,
      })
    );
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      ok: true,
      processedStatuses: 0,
      processedResponses: 0,
      updated: 0,
    });

    vi.doUnmock("@/lib/env");
    vi.doUnmock("@/lib/supabase/admin");
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});
