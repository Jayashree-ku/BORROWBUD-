import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WhatsAppCloudProvider } from "@/lib/alerts/whatsapp-provider";

const BORROWER = "11111111-1111-4111-8111-111111111111";
const LENDER = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "55555555-5555-4555-8555-555555555555";

function signPayload(rawBody: string, secret: string): string {
  return "sha256=" + crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

describe("Approved WhatsApp Templates Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.doUnmock("@/lib/env");
    vi.doUnmock("@/lib/supabase/server");
    vi.doUnmock("@/lib/supabase/admin");
    vi.doUnmock("@/lib/alerts/whatsapp-provider");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("builds valid Meta Cloud API payloads for zero-placeholder and quick-reply templates", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messages: [{ id: "wamid.out.1" }] }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchSpy);

    const provider = new WhatsAppCloudProvider({
      enabled: true,
      phoneNumberId: "123456",
      accessToken: "test-token",
      templateName: "borrow_request_alert",
      languageCode: "en",
    });

    // 1. Contact consent template with 2 Quick Reply buttons (index 0 & 1) and no body params
    const consentRes = await provider.sendTemplateMessage({
      toPhone: "+919800000103",
      templateName: "borrowbud_contact_consent",
      languageCode: "en",
      bodyParams: [],
      quickReplyPayloads: [`CONSENT_SHARE:${REQUEST_ID}`, `CONSENT_PRIVATE:${REQUEST_ID}`],
    });
    expect(consentRes.ok).toBe(true);

    const consentBody = JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string);
    expect(consentBody).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "919800000103",
      type: "template",
      template: {
        name: "borrowbud_contact_consent",
        language: { code: "en" },
        components: [
          {
            type: "button",
            sub_type: "quick_reply",
            index: "0",
            parameters: [{ type: "payload", payload: `CONSENT_SHARE:${REQUEST_ID}` }],
          },
          {
            type: "button",
            sub_type: "quick_reply",
            index: "1",
            parameters: [{ type: "payload", payload: `CONSENT_PRIVATE:${REQUEST_ID}` }],
          },
        ],
      },
    });

    // 2. Zero-placeholder, zero-button template omits components completely
    await provider.sendTemplateMessage({
      toPhone: "+919800000101",
      templateName: "borrowbud_not_interested",
      languageCode: "en",
      bodyParams: [],
    });
    const ackBody = JSON.parse((fetchSpy.mock.calls[1][1] as RequestInit).body as string);
    expect(ackBody.template).toEqual({
      name: "borrowbud_not_interested",
      language: { code: "en" },
    });
  });

  it("unblocks the three ACTIVE templates when borrow_request_alert is pending/unset, while skipping borrow_request_alert", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messages: [{ id: "wamid.ok.1" }] }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchSpy);

    // Case A: WHATSAPP_ALERT_TEMPLATE_NAME is unset
    const providerNoBroadcast = new WhatsAppCloudProvider({
      enabled: true,
      phoneNumberId: "123456",
      accessToken: "test-token",
      templateName: "",
      languageCode: "en",
    });
    expect(providerNoBroadcast.isBaseConfigured()).toBe(true);
    expect(providerNoBroadcast.isConfigured()).toBe(false);

    const activeRes = await providerNoBroadcast.sendTemplateMessage({
      toPhone: "+919800000103",
      templateName: "borrowbud_coordination_update",
      languageCode: "en",
      bodyParams: [],
    });
    expect(activeRes.ok).toBe(true);

    // Case B: WHATSAPP_ALERT_TEMPLATE_NAME is 'borrow_request_alert' (IN REVIEW)
    const providerPendingBroadcast = new WhatsAppCloudProvider({
      enabled: true,
      phoneNumberId: "123456",
      accessToken: "test-token",
      templateName: "borrow_request_alert",
      languageCode: "en",
    });
    expect(providerPendingBroadcast.isBaseConfigured()).toBe(true);
    expect(providerPendingBroadcast.isConfigured()).toBe(false);

    const pendingRes = await providerPendingBroadcast.sendTemplateMessage({
      toPhone: "+919800000103",
      templateName: "borrow_request_alert",
      languageCode: "en",
      bodyParams: ["Title", "Body"],
    });
    expect(pendingRes.ok).toBe(false);
    expect(pendingRes.retryable).toBe(false);

    // All three ACTIVE templates still succeed
    for (const tpl of [
      "borrowbud_not_interested",
      "borrowbud_contact_consent",
      "borrowbud_coordination_update",
    ]) {
      const res = await providerPendingBroadcast.sendTemplateMessage({
        toPhone: "+919800000103",
        templateName: tpl,
        languageCode: "en",
        bodyParams: [],
      });
      expect(res.ok).toBe(true);
    }
  });

  it("sends borrowbud_not_interested once on NOT_INTERESTED and prevents duplicate acknowledgements", async () => {
    vi.stubEnv("META_APP_SECRET", "meta-app-secret-123");

    const sentTemplates: Array<{ templateName: string; toPhone: string }> = [];
    const seenEvents = new Set<string>();
    let priorResponse: string | null = null;

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/alerts/whatsapp-provider", () => ({
      createWhatsAppProvider: () => ({
        isBaseConfigured: () => true,
        isConfigured: () => true,
        getTemplateConfig: () => ({ name: "borrow_request_alert", languageCode: "en" }),
        sendTemplateMessage: async (p: { templateName: string; toPhone: string }) => {
          sentTemplates.push({ templateName: p.templateName, toPhone: p.toPhone });
          return { ok: true, messageId: "wamid.ack.1" };
        },
        sendInteractiveButtons: async () => ({ ok: true }),
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "whatsapp_webhook_events") {
            return {
              insert: async (row: { event_id: string }) => {
                if (seenEvents.has(row.event_id)) {
                  return { error: { code: "23505", message: "duplicate" } };
                }
                seenEvents.add(row.event_id);
                return { error: null };
              },
            };
          }
          if (table === "student_private") {
            return {
              select: () => ({
                in: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: { student_id: LENDER, contact_number: "+919800000103" },
                      error: null,
                    }),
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
                      id: REQUEST_ID,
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
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({
                      data: priorResponse ? { response: priorResponse } : null,
                      error: null,
                    }),
                  }),
                }),
              }),
              upsert: async (row: { response: string }) => {
                priorResponse = row.response;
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

    const makeBody = (wamid: string) =>
      JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                field: "messages",
                value: {
                  messages: [
                    {
                      id: wamid,
                      from: "919800000103",
                      type: "button",
                      button: { payload: `NOT_INTERESTED:${REQUEST_ID}`, text: "NOT INTERESTED" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

    const body1 = makeBody("wamid.ni.1");
    const res1 = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(body1, "meta-app-secret-123") },
        body: body1,
      })
    );
    expect(res1.status).toBe(200);
    expect(sentTemplates).toEqual([{ templateName: "borrowbud_not_interested", toPhone: "+919800000103" }]);

    // Second tap with a new wamid must NOT send duplicate borrowbud_not_interested
    const body2 = makeBody("wamid.ni.2");
    const res2 = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(body2, "meta-app-secret-123") },
        body: body2,
      })
    );
    expect(res2.status).toBe(200);
    expect(sentTemplates).toHaveLength(1);
  });

  it("sends borrowbud_contact_consent on lender selection and handles opt-out / API failure gracefully", async () => {
    const sendCalls: Array<Record<string, unknown>> = [];
    let optIn = true;
    let apiShouldFail = false;

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({
        auth: { getUser: async () => ({ data: { user: { id: BORROWER } } }) },
      }),
    }));
    vi.doMock("@/lib/alerts/whatsapp-provider", () => ({
      createWhatsAppProvider: () => ({
        isBaseConfigured: () => true,
        isConfigured: () => true,
        getTemplateConfig: () => ({ name: "borrow_request_alert", languageCode: "en" }),
        sendTemplateMessage: async (p: Record<string, unknown>) => {
          sendCalls.push(p);
          return apiShouldFail ? { ok: false, error: "Meta 500" } : { ok: true, messageId: "wamid.c.1" };
        },
        sendInteractiveButtons: async () => ({ ok: true }),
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
                    data: { id: REQUEST_ID, requester_id: BORROWER, status: "pending", resources: { title: "DBMS" } },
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
                    eq: () => ({
                      maybeSingle: async () => ({ data: { id: "resp-1", response: "interested" }, error: null }),
                    }),
                  }),
                }),
              }),
              update: () => ({
                eq: () => ({
                  neq: () => ({ eq: async () => ({ error: null }) }),
                }),
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                then: undefined as any,
              }),
            };
          }
          if (table === "notifications") {
            return { insert: async () => ({ error: null }) };
          }
          if (table === "notification_preferences") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: optIn
                      ? { whatsapp_opt_in: true, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" }
                      : { whatsapp_opt_in: false, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" },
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
                  maybeSingle: async () => ({ data: { contact_number: "+919800000103" }, error: null }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      }),
    }));

    // Fix update().eq() chain for targetResp
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "borrow_requests") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { id: REQUEST_ID, requester_id: BORROWER, status: "pending", resources: { title: "DBMS" } },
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
                    eq: () => ({
                      maybeSingle: async () => ({ data: { id: "resp-1", response: "interested" }, error: null }),
                    }),
                  }),
                }),
              }),
              update: () => ({
                eq: () => ({
                  neq: () => ({ eq: async () => ({ error: null }) }),
                  error: null,
                }),
              }),
            };
          }
          if (table === "notifications") {
            return { insert: async () => ({ error: null }) };
          }
          if (table === "notification_preferences") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: optIn
                      ? { whatsapp_opt_in: true, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" }
                      : { whatsapp_opt_in: false, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" },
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
                  maybeSingle: async () => ({ data: { contact_number: "+919800000103" }, error: null }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table ${table}`);
        },
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/requests/[id]/select-lender/route");

    // 1. Opted-in lender receives borrowbud_contact_consent with dynamic payloads
    const res1 = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/select-lender`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lenderId: LENDER }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ ok: true, lenderId: LENDER, whatsappPromptSent: true });
    expect(sendCalls[0]).toMatchObject({
      templateName: "borrowbud_contact_consent",
      languageCode: "en",
      bodyParams: [],
      quickReplyPayloads: [`CONSENT_SHARE:${REQUEST_ID}`, `CONSENT_PRIVATE:${REQUEST_ID}`],
    });

    // 2. Opted-out lender does NOT receive WhatsApp message
    sendCalls.length = 0;
    optIn = false;
    const res2 = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/select-lender`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lenderId: LENDER }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ ok: true, lenderId: LENDER, whatsappPromptSent: false });
    expect(sendCalls).toHaveLength(0);

    // 3. API failure still succeeds lender selection gracefully
    optIn = true;
    apiShouldFail = true;
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res3 = await POST(
      new Request(`http://localhost:3000/api/requests/${REQUEST_ID}/select-lender`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lenderId: LENDER }),
      }),
      { params: Promise.resolve({ id: REQUEST_ID }) }
    );
    expect(res3.status).toBe(200);
    expect(await res3.json()).toEqual({ ok: true, lenderId: LENDER, whatsappPromptSent: false });
    consoleSpy.mockRestore();
  });

  it("handles YES/NO consent via webhook and sends borrowbud_coordination_update when borrower opted in", async () => {
    vi.stubEnv("META_APP_SECRET", "meta-app-secret-123");

    const sentTemplates: Array<{ templateName: string; toPhone: string }> = [];
    const insertedNotifs: Array<Record<string, unknown>> = [];
    const seenEvents = new Set<string>();
    let borrowerOptIn = true;

    vi.doMock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
    vi.doMock("@/lib/alerts/whatsapp-provider", () => ({
      createWhatsAppProvider: () => ({
        isBaseConfigured: () => true,
        isConfigured: () => true,
        getTemplateConfig: () => ({ name: "borrow_request_alert", languageCode: "en" }),
        sendTemplateMessage: async (p: { templateName: string; toPhone: string }) => {
          sentTemplates.push({ templateName: p.templateName, toPhone: p.toPhone });
          return { ok: true, messageId: "wamid.coord.1" };
        },
        sendInteractiveButtons: async () => ({ ok: true }),
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({
        from: (table: string) => {
          if (table === "whatsapp_webhook_events") {
            return {
              insert: async (row: { event_id: string }) => {
                if (seenEvents.has(row.event_id)) return { error: { code: "23505" } };
                seenEvents.add(row.event_id);
                return { error: null };
              },
            };
          }
          if (table === "student_private") {
            return {
              select: () => ({
                in: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: { student_id: LENDER, contact_number: "+919800000103" },
                      error: null,
                    }),
                  }),
                }),
                eq: (_c: string, id: string) => ({
                  maybeSingle: async () => ({
                    data: { contact_number: id === BORROWER ? "+919800000101" : "+919800000103" },
                    error: null,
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
                eq: (_c: string, id: string) => ({
                  maybeSingle: async () => ({
                    data:
                      id === BORROWER && !borrowerOptIn
                        ? { whatsapp_opt_in: false, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" }
                        : { whatsapp_opt_in: true, whatsapp_consent_updated_at: "2026-12-12T00:00:00Z" },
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
                      id: REQUEST_ID,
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
              update: () => ({
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      select: () => ({
                        maybeSingle: async () => ({ data: { id: "resp-1" }, error: null }),
                      }),
                    }),
                  }),
                }),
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
      }),
    }));

    vi.resetModules();
    const { POST } = await import("@/app/api/webhooks/whatsapp/route");

    const makeConsentBody = (wamid: string, payload: string) =>
      JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            changes: [
              {
                field: "messages",
                value: {
                  messages: [
                    {
                      id: wamid,
                      from: "919800000103",
                      type: "button",
                      button: { payload, text: "Reply" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

    // 1. YES consent -> notifies borrower in-app, does NOT send coordination_update
    const yesBody = makeConsentBody("wamid.yes.1", `CONSENT_SHARE:${REQUEST_ID}`);
    const yesRes = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(yesBody, "meta-app-secret-123") },
        body: yesBody,
      })
    );
    expect(yesRes.status).toBe(200);
    expect(sentTemplates).toHaveLength(0);
    expect(insertedNotifs[0].type).toBe("lender_contact_consent");

    // 2. NO consent (borrower opted in) -> preserves in-app notification + sends borrowbud_coordination_update
    const noBody = makeConsentBody("wamid.no.1", `CONSENT_PRIVATE:${REQUEST_ID}`);
    const noRes = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(noBody, "meta-app-secret-123") },
        body: noBody,
      })
    );
    expect(noRes.status).toBe(200);
    expect(sentTemplates).toEqual([
      { templateName: "borrowbud_coordination_update", toPhone: "+919800000101" },
    ]);
    expect(insertedNotifs).toHaveLength(2);

    // 3. NO consent (borrower opted OUT) -> still creates in-app notification, skips WhatsApp
    sentTemplates.length = 0;
    borrowerOptIn = false;
    const noBody2 = makeConsentBody("wamid.no.2", `CONSENT_PRIVATE:${REQUEST_ID}`);
    const noRes2 = await POST(
      new Request("http://localhost:3000/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "x-hub-signature-256": signPayload(noBody2, "meta-app-secret-123") },
        body: noBody2,
      })
    );
    expect(noRes2.status).toBe(200);
    expect(sentTemplates).toHaveLength(0);
    expect(insertedNotifs).toHaveLength(3);
  });
});
