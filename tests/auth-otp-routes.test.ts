import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSignUp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockResend = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockServerFrom = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/env", () => ({
  env: {
    supabaseUrl: "https://jxfljvttfszaxucnqktv.supabase.co",
    supabaseAnonKey: "test-anon-key",
    siteUrl: "http://localhost:3000",
    enableGoogleAuth: false,
    srnRegex: "^[A-Za-z0-9]{6,20}$",
    allowedCollegeDomain: "",
  },
  isSupabaseConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      signUp: mockSignUp,
      verifyOtp: mockVerifyOtp,
      resend: mockResend,
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
    },
    from: mockServerFrom,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

function makeAdminLookup(responses: Record<string, { data: unknown; error: { message: string } | null }>) {
  mockAdminFrom.mockImplementation((table: string) => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => responses[table] ?? { data: null, error: null },
      }),
    }),
  }));
}

function makeServerProfileLookup(result: { data: unknown; error: { message: string } | null }) {
  mockServerFrom.mockImplementation(() => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => result,
      }),
    }),
  }));
}

describe("Auth Registration, OTP Verification, Resend, and Login Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 500 on database error during register uniqueness check instead of silently ignoring it", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    makeAdminLookup({
      student_private: { data: null, error: { message: "relation public.student_private does not exist" } },
      profiles: { data: null, error: null },
    });

    const req = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify({
        fullName: "Test Student",
        personalEmail: "test1@example.com",
        collegeEmail: "",
        password: "Password1",
        confirmPassword: "Password1",
        srn: "SNPSU23CS101",
        branchId: 1,
        academicYear: 1,
        section: "A",
        classNumber: "10",
        contactNumber: "+919876543210",
        acceptTerms: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("registers via signUp without emailRedirectTo and blocks obfuscated duplicate accounts", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    makeAdminLookup({
      student_private: { data: null, error: null },
      profiles: { data: null, error: null },
    });

    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: "u1", identities: [{ id: "i1" }] }, session: null },
      error: null,
    });

    const payload = {
      fullName: "Test Student",
      personalEmail: "newuser@example.com",
      collegeEmail: "",
      password: "Password1",
      confirmPassword: "Password1",
      srn: "SNPSU23CS102",
      branchId: 1,
      academicYear: 1,
      section: "A",
      classNumber: "11",
      contactNumber: "+919876543210",
      acceptTerms: true,
    };

    const res = await POST(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify(payload),
      })
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.needsOtp).toBe(true);
    expect(mockSignUp.mock.calls[0][0].options.emailRedirectTo).toBeUndefined();

    // Obfuscated duplicate (identities: []) returns 409
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: "u1", identities: [] }, session: null },
      error: null,
    });
    const dupRes = await POST(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.3" },
        body: JSON.stringify(payload),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("rejects resend with 409 when email is already verified instead of returning misleading success", async () => {
    const { POST } = await import("@/app/api/auth/otp/route");
    makeAdminLookup({
      profiles: { data: { id: "u1", status: "active" }, error: null },
    });

    const res = await POST(
      new Request("http://localhost:3000/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email: "verified@example.com" }),
      })
    );
    const json = await res.json();
    expect(res.status).toBe(409);
    expect(json.alreadyVerified).toBe(true);
    expect(mockResend).not.toHaveBeenCalled();
  });

  it("verifies 6-digit signup OTP and handles already-verified otp_expired cleanly", async () => {
    const { POST } = await import("@/app/api/auth/otp/route");

    // Success case -> /dashboard
    mockVerifyOtp.mockResolvedValueOnce({
      data: { user: { id: "u1" }, session: { access_token: "tok" } },
      error: null,
    });
    makeServerProfileLookup({ data: { id: "u1", status: "active" }, error: null });

    const okRes = await POST(
      new Request("http://localhost:3000/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email: "pending@example.com", token: "123456" }),
      })
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).redirectTo).toBe("/dashboard");
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: "pending@example.com",
      token: "123456",
      type: "signup",
    });

    // Already confirmed user gets clear 409 alreadyVerified instead of raw otp_expired
    mockVerifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Token has expired or is invalid", code: "otp_expired", status: 403 },
    });
    makeAdminLookup({
      profiles: { data: { id: "u1", status: "active" }, error: null },
    });

    const alreadyRes = await POST(
      new Request("http://localhost:3000/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email: "verified@example.com", token: "123456" }),
      })
    );
    const alreadyJson = await alreadyRes.json();
    expect(alreadyRes.status).toBe(409);
    expect(alreadyJson.alreadyVerified).toBe(true);
  });

  it("surfaces database error on login profile lookup and redirects unconfirmed emails to /verify-email", async () => {
    const { POST } = await import("@/app/api/auth/login/route");

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Email not confirmed", status: 400 },
    });

    const unconfRes = await POST(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.4" },
        body: JSON.stringify({ email: "pending@example.com", password: "Password1" }),
      })
    );
    expect(unconfRes.status).toBe(403);
    expect((await unconfRes.json()).needsVerification).toBe(true);

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "u1" }, session: { access_token: "tok" } },
      error: null,
    });
    makeServerProfileLookup({ data: null, error: { message: "permission denied" } });

    const dbErrRes = await POST(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.5" },
        body: JSON.stringify({ email: "user@example.com", password: "Password1" }),
      })
    );
    expect(dbErrRes.status).toBe(500);
  });

  it("rate-limits rapid resend requests before hitting Supabase DB or Auth SMTP", async () => {
    const { POST } = await import("@/app/api/auth/otp/route");
    makeAdminLookup({
      profiles: { data: null, error: null },
    });
    mockResend.mockResolvedValueOnce({ error: null });

    const first = await POST(
      new Request("http://localhost:3000/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email: "ratelimit-test@example.com" }),
      })
    );
    expect(first.status).toBe(200);
    expect(mockResend).toHaveBeenCalledTimes(1);

    mockAdminFrom.mockClear();
    const second = await POST(
      new Request("http://localhost:3000/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email: "ratelimit-test@example.com" }),
      })
    );
    expect(second.status).toBe(429);
    expect(mockAdminFrom).not.toHaveBeenCalled();
    expect(mockResend).toHaveBeenCalledTimes(1);
  });
});
