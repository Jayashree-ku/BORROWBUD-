import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockSignOut = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/env", () => ({
  env: {
    supabaseUrl: "https://jxfljvttfszaxucnqktv.supabase.co",
    supabaseAnonKey: "test-anon-key",
    siteUrl: "http://localhost:3000",
    enableGoogleAuth: true,
    srnRegex: "^[A-Za-z0-9]{6,20}$",
    allowedCollegeDomain: "",
  },
  isSupabaseConfigured: () => true,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
    from: mockFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: mockGetUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
      signOut: mockSignOut,
    },
    from: mockFrom,
  }),
}));

function mockProfile(result: { data: unknown; error: { message: string } | null }) {
  mockFrom.mockImplementation(() => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => result,
      }),
    }),
  }));
}

describe("Next.js 16 proxy, OAuth callback, and logout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated visitors on / to /login and protected routes to /login?next=...", async () => {
    const { proxy } = await import("@/proxy");
    mockGetUser.mockResolvedValue({ data: { user: null } });

    const rootRes = await proxy(new NextRequest("http://localhost:3000/"));
    expect(rootRes.headers.get("location")).toBe("http://localhost:3000/login");

    const dashRes = await proxy(new NextRequest("http://localhost:3000/dashboard"));
    expect(dashRes.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fdashboard"
    );
  });

  it("redirects already-authenticated users from /, /login, /register straight to /dashboard", async () => {
    const { proxy } = await import("@/proxy");
    mockGetUser.mockResolvedValue({
      data: { user: { id: "u1", email: "a@example.com", email_confirmed_at: "2026-12-01T00:00:00Z" } },
    });
    mockProfile({ data: { id: "u1", role: "student", status: "active" }, error: null });

    for (const path of ["/", "/login", "/register"]) {
      const res = await proxy(new NextRequest(`http://localhost:3000${path}`));
      expect(res.headers.get("location")).toBe("http://localhost:3000/dashboard");
    }
  });

  it("routes unconfirmed users to /verify-email and non-admins away from /admin", async () => {
    const { proxy } = await import("@/proxy");

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "u1", email: "pending@example.com", email_confirmed_at: null } },
    });
    const unconfirmed = await proxy(new NextRequest("http://localhost:3000/dashboard"));
    expect(unconfirmed.headers.get("location")).toBe(
      "http://localhost:3000/verify-email?email=pending%40example.com"
    );

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "u1", email: "a@example.com", email_confirmed_at: "2026-12-01T00:00:00Z" } },
    });
    mockProfile({ data: { id: "u1", role: "student", status: "active" }, error: null });
    const adminRes = await proxy(new NextRequest("http://localhost:3000/admin"));
    expect(adminRes.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("handles Google OAuth callback session exchange, incomplete profile, and OAuth errors", async () => {
    const { GET } = await import("@/app/auth/callback/route");

    // 1. OAuth error query param
    const errRes = await GET(
      new Request("http://localhost:3000/auth/callback?error=access_denied&error_description=User+cancelled")
    );
    expect(errRes.headers.get("location")).toContain("/login?error=oauth_error");

    // 2. New Google user without profile -> /complete-profile
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "g1" } } });
    mockProfile({ data: null, error: null });
    const newGoogleRes = await GET(new Request("http://localhost:3000/auth/callback?code=abc"));
    expect(newGoogleRes.headers.get("location")).toBe("http://localhost:3000/complete-profile");

    // 3. Existing Google user with profile -> /dashboard
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "g2" } } });
    mockProfile({ data: { id: "g2", status: "active" }, error: null });
    const okRes = await GET(new Request("http://localhost:3000/auth/callback?code=xyz"));
    expect(okRes.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("clears session on POST /api/auth/logout and returns /login redirect", async () => {
    const { POST } = await import("@/app/api/auth/logout/route");
    mockSignOut.mockResolvedValueOnce({ error: null });

    const res = await POST();
    const json = await res.json();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(json).toEqual({ ok: true, redirectTo: "/login" });
  });
});
