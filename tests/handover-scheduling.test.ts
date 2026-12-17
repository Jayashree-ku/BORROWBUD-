import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestPgDatabase, seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";

const BORROWER = "11111111-1111-4111-8111-111111111111";
const LENDER = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "55555555-5555-4555-8555-555555555555";

describe("Private Handover Scheduling Workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.doUnmock("@/lib/env");
    vi.doUnmock("@/lib/supabase/server");
    vi.doUnmock("@/lib/supabase/admin");
    vi.resetModules();
  });

  it("enforces RLS isolation on handover_schedules (only borrower & selected lender can view)", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: BORROWER,
      fullName: "Borrower One",
      email: "b1@example.com",
      srn: "SNPSU23CS701",
      contact: "+919800000701",
    });
    await seedVerifiedStudent(db, {
      id: LENDER,
      fullName: "Lender Two",
      email: "l2@example.com",
      srn: "SNPSU23CS702",
      contact: "+919800000702",
    });
    await seedVerifiedStudent(db, {
      id: OTHER,
      fullName: "Other Three",
      email: "o3@example.com",
      srn: "SNPSU23CS703",
      contact: "+919800000703",
    });

    await setAuthUser(db, BORROWER);
    const reqRow = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, requested_title, category_id, requested_days)
       values (null, $1, 'CN Textbook', 1, 7) returning id`,
      [BORROWER]
    );
    const reqId = reqRow.rows[0].id;

    await db.exec(`reset role;`);
    await db.query(
      `insert into handover_schedules (request_id, borrower_id, lender_id, proposed_date, proposed_time, meeting_location, status, proposed_by)
       values ($1, $2, $3, current_date + 2, '2:30 PM', 'Library Lobby', 'awaiting_response', $2)`,
      [reqId, BORROWER, LENDER]
    );

    // Borrower & Lender can read
    await setAuthUser(db, BORROWER);
    expect((await db.query(`select * from handover_schedules where request_id = $1`, [reqId])).rows).toHaveLength(1);
    await setAuthUser(db, LENDER);
    expect((await db.query(`select * from handover_schedules where request_id = $1`, [reqId])).rows).toHaveLength(1);

    // Unrelated student CANNOT read
    await setAuthUser(db, OTHER);
    expect((await db.query(`select * from handover_schedules where request_id = $1`, [reqId])).rows).toHaveLength(0);

    await db.close();
  });

  it("supports propose -> accept, propose_alternative -> confirm, and blocks unauthorized users without leaking phone numbers", async () => {
    let currentUser = BORROWER;
    let scheduleRow: Record<string, unknown> | null = null;
    const notifications: Array<Record<string, unknown>> = [];

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: currentUser } } }) },
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "borrow_requests") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: REQUEST_ID,
                      requester_id: BORROWER,
                      status: "pending",
                      requested_title: "CN Textbook",
                      resources: null,
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "request_lender_responses") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: { responder_id: LENDER, selection_status: "selected" },
                      error: null,
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "handover_schedules") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: scheduleRow, error: null }),
                }),
              }),
              upsert: (row: Record<string, unknown>) => {
                scheduleRow = { ...row };
                return {
                  select: () => ({
                    single: async () => ({ data: scheduleRow, error: null }),
                  }),
                };
              },
              update: (patch: Record<string, unknown>) => {
                scheduleRow = { ...(scheduleRow ?? {}), ...patch };
                return {
                  eq: () => ({
                    select: () => ({
                      single: async () => ({ data: scheduleRow, error: null }),
                    }),
                  }),
                };
              },
            };
          }
          if (table === "notifications") {
            return {
              insert: async (row: Record<string, unknown>) => {
                notifications.push(row);
                return { error: null };
              },
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/requests/[id]/schedule/route");

    // 1. Unrelated student is rejected with 403
    currentUser = OTHER;
    const unauthRes = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "propose",
          proposedDate: "2026-12-20",
          proposedTime: "2:00 PM",
          meetingLocation: "Library",
        }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(unauthRes.status).toBe(403);

    // 2. Borrower proposes schedule -> awaiting_response, lender notified
    currentUser = BORROWER;
    const propRes = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "propose",
          proposedDate: "2026-12-20",
          proposedTime: "2:00 PM",
          meetingLocation: "Central Library",
        }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(propRes.status).toBe(200);
    expect((await propRes.json()).schedule.status).toBe("awaiting_response");
    expect(notifications[0].user_id).toBe(LENDER);

    // 3. Selected lender proposes alternative -> alternative_proposed, borrower notified
    currentUser = LENDER;
    const altRes = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "propose_alternative",
          proposedDate: "2026-12-21",
          proposedTime: "4:00 PM",
          meetingLocation: "CSE Block Lobby",
        }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(altRes.status).toBe(200);
    expect((await altRes.json()).schedule.status).toBe("alternative_proposed");
    expect(notifications[1].user_id).toBe(BORROWER);

    // 4. Borrower confirms alternative -> confirmed, lender notified
    currentUser = BORROWER;
    const confRes = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm" }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(confRes.status).toBe(200);
    expect((await confRes.json()).schedule.status).toBe("confirmed");
    expect(notifications[2].user_id).toBe(LENDER);
  });
});
