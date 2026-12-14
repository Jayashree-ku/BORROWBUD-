import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockFrom = vi.fn();

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => true,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}));

function signPayload(rawBody: string, secret: string): string {
  return "sha256=" + crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

describe("WhatsApp Cloud API Webhook (/api/webhooks/whatsapp)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VERIFY_TOKEN", "verify-token-xyz");
    vi.stubEnv("META_APP_SECRET", "meta-app-secret-123");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("verifies GET hub.challenge when VERIFY_TOKEN matches and rejects invalid token", async () => {
    const { GET } = await import("@/app/api/webhooks/whatsapp/route");

    const okRes = await GET(
      new Request(
        "http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-token-xyz&hub.challenge=123456"
      )
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.text()).toBe("123456");

    const badRes = await GET(
      new Request(
        "http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123456"
      )
    );
    expect(badRes.status).toBe(403);
  });

  it("rejects POST requests with missing or invalid X-Hub-Signature-256", async () => {
    const { POST } = await import("@/app/api/webhooks/whatsapp/route");

    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const res = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=deadbeef" },
        body,
      })
    );
    expect(res.status).toBe(401);
  });

  it("ignores unrelated objects and idempotently processes delivered and failed status events", async () => {
    const { POST } = await import("@/app/api/webhooks/whatsapp/route");

    // Unrelated object ignored safely
    const unrelatedBody = JSON.stringify({ object: "page", entry: [] });
    const unrelatedRes = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(unrelatedBody, "meta-app-secret-123") },
        body: unrelatedBody,
      })
    );
    expect(unrelatedRes.status).toBe(200);
    expect(await unrelatedRes.json()).toEqual({ ok: true, ignored: true });

    // Delivered event -> already sent with sent_at -> idempotent no-op (updated=0)
    const updateSpy = vi.fn().mockReturnValue({ eq: async () => ({ error: null }) });
    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "del-1",
                status: "sent",
                attempts: 1,
                max_attempts: 3,
                sent_at: "2026-12-13T00:00:00.000Z",
                last_error: null,
              },
              error: null,
            }),
          }),
        }),
      }),
      update: updateSpy,
    }));

    const deliveredBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                statuses: [{ id: "wamid.1", status: "delivered", timestamp: "1765600000" }],
              },
            },
          ],
        },
      ],
    });
    const deliveredRes = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(deliveredBody, "meta-app-secret-123") },
        body: deliveredBody,
      })
    );
    expect(deliveredRes.status).toBe(200);
    expect(await deliveredRes.json()).toEqual({
      ok: true,
      processedStatuses: 1,
      processedResponses: 0,
      updated: 0,
    });
    expect(updateSpy).not.toHaveBeenCalled();

    // Failed event on a 'sent' delivery -> updates to 'failed' with safe error summary
    const failedBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                statuses: [
                  {
                    id: "wamid.1",
                    status: "failed",
                    errors: [{ code: 131026, title: "Message undeliverable" }],
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const failedRes = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(failedBody, "meta-app-secret-123") },
        body: failedBody,
      })
    );
    expect(failedRes.status).toBe(200);
    expect(await failedRes.json()).toEqual({
      ok: true,
      processedStatuses: 1,
      processedResponses: 0,
      updated: 1,
    });
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        attempts: 2,
        last_error: "Meta 131026: Message undeliverable",
      })
    );
  });
});
