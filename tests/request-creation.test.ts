import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestPgDatabase, seedVerifiedStudent, setAuthUser } from "./helpers/pg-test-db";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const LENDER_ID = "44444444-4444-4444-8444-444444444444";
const RESOURCE_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";

describe("Borrower Request Creation & /campus-requests Workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.doUnmock("@/lib/env");
    vi.doUnmock("@/lib/supabase/server");
    vi.resetModules();
  });

  it("rejects unauthenticated requests with 401", async () => {
    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: null } }) },
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/requests/route");
    const res = await POST(
      new Request("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(401);
  });

  it("submits borrow_requests for an existing catalog resource and redirects to /requests/[id]", async () => {
    const insertedPayloads: Array<Record<string, unknown>> = [];

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: USER_ID } } }) },
        from: (table: string) => {
          if (table === "borrow_requests") {
            return {
              insert: (row: Record<string, unknown>) => {
                insertedPayloads.push(row);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: REQUEST_ID }, error: null }),
                  }),
                };
              },
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/requests/route");
    const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);

    const res = await POST(
      new Request("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: RESOURCE_ID,
          resourceName: "Casio fx-991EX",
          description: "Need scientific calculator for exam",
          reason: "DBMS Mid-term",
          requiredDate: futureDate,
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      kind: "borrow_request",
      requestId: REQUEST_ID,
      redirectTo: `/requests/${REQUEST_ID}`,
    });
    expect(insertedPayloads[0]).toMatchObject({
      resource_id: RESOURCE_ID,
      requester_id: USER_ID,
    });
  });

  it("inserts non-catalog requests into borrow_requests (not resources) and redirects to /requests/[id]", async () => {
    const insertedRequests: Array<Record<string, unknown>> = [];

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: USER_ID } } }) },
        from: (table: string) => {
          if (table === "borrow_requests") {
            return {
              insert: (row: Record<string, unknown>) => {
                insertedRequests.push(row);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: REQUEST_ID }, error: null }),
                  }),
                };
              },
            };
          }
          throw new Error(`Should not insert into ${table}`);
        },
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/requests/route");
    const futureDate = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

    const res = await POST(
      new Request("http://localhost:3000/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceName: "Logic Analyzer",
          categoryId: 7,
          description: "8-channel USB logic analyzer",
          reason: "Embedded Lab",
          requiredDate: futureDate,
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      kind: "campus_request",
      requestId: REQUEST_ID,
      redirectTo: `/requests/${REQUEST_ID}`,
    });
    expect(insertedRequests[0]).toMatchObject({
      resource_id: null,
      requester_id: USER_ID,
      requested_title: "Logic Analyzer",
      category_id: 7,
      reason: "Embedded Lab",
      required_date: futureDate,
    });
  });

  it("supports non-catalog borrow_requests in PostgreSQL, open feed RLS, and in-app lender interest notification", async () => {
    const db = await createTestPgDatabase();
    await seedVerifiedStudent(db, {
      id: USER_ID,
      fullName: "Borrower One",
      email: "borrower1@example.com",
      srn: "SNPSU23CS901",
      contact: "+919800000901",
    });
    await seedVerifiedStudent(db, {
      id: LENDER_ID,
      fullName: "Lender Two",
      email: "lender2@example.com",
      srn: "SNPSU23CS902",
      contact: "+919800000902",
    });

    // Borrower creates a non-catalog borrow_request
    await setAuthUser(db, USER_ID);
    const reqRow = await db.query<{ id: string }>(
      `insert into borrow_requests (resource_id, requester_id, requested_title, category_id, description, reason, required_date, requested_days)
       values (null, $1, 'Logic Analyzer', 7, '8-channel USB analyzer', 'Embedded Lab', current_date + 3, 3)
       returning id`,
      [USER_ID]
    );
    const requestId = reqRow.rows[0].id;

    // Verify 0 rows were added to resources, and 1 broadcast_job was enqueued
    await db.exec(`reset role;`);
    const resCount = await db.query<{ cnt: string }>(`select count(*)::text as cnt from resources`);
    expect(Number(resCount.rows[0].cnt)).toBe(0);
    const jobRow = await db.query<{ title: string; link: string }>(
      `select title, link from broadcast_jobs where request_id = $1`,
      [requestId]
    );
    expect(jobRow.rows[0]).toEqual({
      title: "Campus Request: Logic Analyzer",
      link: `/requests/${requestId}`,
    });

    // Another student sees the open request on /campus-requests and expresses interest
    await setAuthUser(db, LENDER_ID);
    const visibleOpen = await db.query<{ id: string; requested_title: string }>(
      `select id, requested_title from borrow_requests where status = 'pending' and requester_id <> $1`,
      [LENDER_ID]
    );
    expect(visibleOpen.rows).toHaveLength(1);
    expect(visibleOpen.rows[0].requested_title).toBe("Logic Analyzer");

    await db.query(`select submit_lender_interest($1, 'interested')`, [requestId]);

    // Borrower receives an in-app notification
    await setAuthUser(db, USER_ID);
    const notifs = await db.query<{ type: string; link: string }>(
      `select type, link from notifications where user_id = $1`,
      [USER_ID]
    );
    expect(notifs.rows).toEqual([{ type: "lender_interested", link: `/requests/${requestId}` }]);

    await db.close();
  });

  it("renders /requests/[id] for a pending non-catalog request (resource_id = NULL) using explicit FK disambiguation", async () => {
    const selectedColumns: string[] = [];

    vi.doMock("next/navigation", () => ({
      notFound: () => {
        throw new Error("NEXT_NOT_FOUND");
      },
      redirect: (url: string) => {
        throw new Error(`NEXT_REDIRECT:${url}`);
      },
    }));
    vi.doMock("@/lib/auth", () => ({
      requireVerifiedStudent: async () => ({
        userId: USER_ID,
        emailConfirmedAt: "2026-12-01T00:00:00Z",
        profile: { full_name: "Borrower One", branch_code: "CSE", academic_year: 2 },
      }),
    }));
    vi.doMock("@/lib/queries/public", () => ({
      getNavbarUser: async () => null,
    }));
    vi.doMock("@/components/layout/navbar", () => ({
      Navbar: () => null,
    }));
    vi.doMock("@/components/layout/footer", () => ({
      Footer: () => null,
    }));
    vi.doMock("@/components/requests/request-lender-panel", () => ({
      RequestLenderPanel: () => null,
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "borrow_requests") {
            return {
              select: (cols: string) => {
                selectedColumns.push(cols);
                return {
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: REQUEST_ID,
                        status: "pending",
                        message: "Reason: COMPLETING NOTES",
                        requested_days: 7,
                        created_at: "2026-12-17T19:14:38.470428+00:00",
                        responded_at: null,
                        resource_id: null,
                        requester_id: USER_ID,
                        requested_title: "CN TEXTBOOK",
                        category_id: 1,
                        description: "COMPLETING NOTES",
                        reason: "COMPLETING NOTES",
                        required_date: "2026-12-24",
                        category: { name: "Textbooks" },
                        resources: null,
                      },
                      error: null,
                    }),
                  }),
                };
              },
            };
          }
          if (table === "public_profiles") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: USER_ID,
                      full_name: "Borrower One",
                      branch_code: "CSE",
                      academic_year: 2,
                      avatar_url: null,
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
                    order: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            };
          }
          if (table === "handover_schedules") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      }),
    }));

    vi.resetModules();
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: BorrowRequestDetailPage } = await import("@/app/requests/[id]/page");

    const element = await BorrowRequestDetailPage({
      params: Promise.resolve({ id: REQUEST_ID }),
    });
    const html = renderToStaticMarkup(element);

    expect(selectedColumns[0]).toContain("resources!borrow_requests_resource_id_fkey");
    expect(html).toContain("CN TEXTBOOK");
    expect(html).toContain("Textbooks");
    expect(html).not.toContain("Request Unavailable");

    vi.doUnmock("next/navigation");
    vi.doUnmock("@/lib/auth");
    vi.doUnmock("@/lib/queries/public");
    vi.doUnmock("@/components/layout/navbar");
    vi.doUnmock("@/components/layout/footer");
    vi.doUnmock("@/components/requests/request-lender-panel");
    vi.doUnmock("@/lib/supabase/admin");
  });
});
