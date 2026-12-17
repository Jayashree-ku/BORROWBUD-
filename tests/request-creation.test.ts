import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const RESOURCE_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";

describe("POST /api/requests (Borrower Request Creation)", () => {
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

  it("submits borrow_requests for an existing resource and redirects to /requests/[id]", async () => {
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
    expect(String(insertedPayloads[0].message)).toContain("DBMS Mid-term");
  });

  it("creates a wanted listing in resources when no catalog item is selected", async () => {
    const insertedResources: Array<Record<string, unknown>> = [];

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: USER_ID } } }) },
        from: (table: string) => {
          if (table === "resources") {
            return {
              insert: (row: Record<string, unknown>) => {
                insertedResources.push(row);
                return {
                  select: () => ({
                    single: async () => ({ data: { id: RESOURCE_ID }, error: null }),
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
      kind: "wanted_listing",
      resourceId: RESOURCE_ID,
      redirectTo: `/resources/${RESOURCE_ID}`,
    });
    expect(insertedResources[0]).toMatchObject({
      owner_id: USER_ID,
      sharing_type: "borrow",
      title: "Logic Analyzer",
    });
  });
});
