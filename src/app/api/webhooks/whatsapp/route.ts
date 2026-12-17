import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { createWhatsAppProvider } from "@/lib/alerts/whatsapp-provider";
import {
  sendOptedInStudentTemplate,
  WHATSAPP_TEMPLATE_COORDINATION_UPDATE,
  WHATSAPP_TEMPLATE_NOT_INTERESTED,
} from "@/lib/alerts/whatsapp-templates";

interface WhatsAppStatusError {
  code?: number;
  title?: string;
  message?: string;
}

interface WhatsAppStatusEvent {
  id?: string;
  status?: string;
  timestamp?: string;
  errors?: WhatsAppStatusError[];
}

interface WhatsAppIncomingMessage {
  id?: string;
  from?: string;
  type?: string;
  button?: { payload?: string; text?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
  };
}

interface WhatsAppWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        statuses?: WhatsAppStatusEvent[];
        messages?: WhatsAppIncomingMessage[];
      };
    }>;
  }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function timingSafeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyMetaSignature(rawBody: string, signatureHeader: string, appSecret: string): boolean {
  if (!signatureHeader.startsWith("sha256=")) return false;
  const providedHex = signatureHeader.slice(7).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  return crypto.timingSafeEqual(Buffer.from(providedHex, "hex"), Buffer.from(expectedHex, "hex"));
}

function formatSafeStatusError(errors?: WhatsAppStatusError[]): string {
  const first = errors?.[0];
  if (!first) return "WhatsApp delivery failed (Meta status webhook).";
  const parts = [
    first.code !== undefined ? `Meta ${first.code}` : null,
    first.title || first.message || null,
  ].filter(Boolean);
  return (parts.join(": ") || "WhatsApp delivery failed.").slice(0, 300);
}

function parseMetaTimestamp(ts?: string): string {
  const sec = Number(ts);
  if (Number.isFinite(sec) && sec > 0) {
    return new Date(sec * 1000).toISOString();
  }
  return new Date().toISOString();
}

function phoneLookupCandidates(fromRaw: string): string[] {
  const digits = fromRaw.replace(/[^\d]/g, "");
  if (digits.length < 10) return [];
  const candidates = new Set<string>([digits, `+${digits}`]);
  if (digits.length > 10) {
    const last10 = digits.slice(-10);
    candidates.add(last10);
    candidates.add(`+${last10}`);
    candidates.add(`+91${last10}`);
    candidates.add(`91${last10}`);
  }
  return Array.from(candidates);
}

function parseButtonAction(msg: WhatsAppIncomingMessage): {
  action: "INTERESTED" | "NOT_INTERESTED" | "CONSENT_SHARE" | "CONSENT_PRIVATE";
  requestId: string;
} | null {
  const raw =
    (msg.type === "interactive" ? msg.interactive?.button_reply?.id : undefined) ??
    (msg.type === "button" ? msg.button?.payload : undefined) ??
    "";
  const trimmed = raw.trim();
  const match = /^(INTERESTED|NOT_INTERESTED|CONSENT_SHARE|CONSENT_PRIVATE):([0-9a-f-]{36})$/i.exec(
    trimmed
  );
  if (!match || !UUID_RE.test(match[2])) return null;
  return {
    action: match[1].toUpperCase() as
      | "INTERESTED"
      | "NOT_INTERESTED"
      | "CONSENT_SHARE"
      | "CONSENT_PRIVATE",
    requestId: match[2].toLowerCase(),
  };
}

export async function GET(request: Request) {
  const verifyToken = (process.env.VERIFY_TOKEN ?? "").trim();
  if (!verifyToken) {
    return NextResponse.json({ error: "WhatsApp webhook verification not configured." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode") ?? "";
  const token = searchParams.get("hub.verify_token") ?? "";
  const challenge = searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && token && timingSafeEqualUtf8(token, verifyToken)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(request: Request) {
  const appSecret = (process.env.META_APP_SECRET ?? "").trim();
  if (!appSecret) {
    return NextResponse.json({ error: "WhatsApp webhook signature secret not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!verifyMetaSignature(rawBody, signature, appSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (payload?.object !== "whatsapp_business_account" || !Array.isArray(payload.entry)) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const provider = createWhatsAppProvider();
  let processedStatuses = 0;
  let processedResponses = 0;
  let updated = 0;

  for (const entry of payload.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    for (const change of entry.changes) {
      if (change?.field !== "messages") continue;

      // 1. Delivery status events
      const statuses = change.value?.statuses;
      if (Array.isArray(statuses)) {
        for (const st of statuses) {
          const messageId = typeof st?.id === "string" ? st.id.trim() : "";
          const waStatus = typeof st?.status === "string" ? st.status.trim().toLowerCase() : "";
          if (!messageId || !waStatus) continue;

          processedStatuses += 1;

          const { data: existing, error: lookupErr } = await admin
            .from("broadcast_deliveries")
            .select("id, status, attempts, max_attempts, sent_at, last_error")
            .eq("channel", "whatsapp")
            .eq("provider_message_id", messageId)
            .maybeSingle();

          if (lookupErr) {
            console.error("[whatsapp-webhook] Failed to look up delivery", {
              messageId,
              error: lookupErr.message,
            });
            continue;
          }
          if (!existing) continue;

          if (waStatus === "sent" || waStatus === "delivered" || waStatus === "read") {
            if (existing.status === "sent" && existing.sent_at && !existing.last_error) {
              continue;
            }
            const { error: updErr } = await admin
              .from("broadcast_deliveries")
              .update({
                status: "sent",
                locked_at: null,
                last_error: null,
                sent_at: existing.sent_at ?? parseMetaTimestamp(st.timestamp),
              })
              .eq("id", existing.id);

            if (updErr) {
              console.error("[whatsapp-webhook] Failed to mark delivery sent", {
                deliveryId: existing.id,
                error: updErr.message,
              });
            } else {
              updated += 1;
            }
            continue;
          }

          if (waStatus === "failed") {
            if (existing.status === "dead_letter" || existing.status === "failed") {
              continue;
            }
            const errorSummary = formatSafeStatusError(st.errors);
            const nextAttempts = Math.min(existing.max_attempts, existing.attempts + 1);
            const dead = nextAttempts >= existing.max_attempts;
            const { error: updErr } = await admin
              .from("broadcast_deliveries")
              .update({
                status: dead ? "dead_letter" : "failed",
                locked_at: null,
                attempts: nextAttempts,
                last_error: errorSummary,
                next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
              })
              .eq("id", existing.id);

            if (updErr) {
              console.error("[whatsapp-webhook] Failed to record delivery failure", {
                deliveryId: existing.id,
                error: updErr.message,
              });
            } else {
              updated += 1;
            }
          }
        }
      }

      // 2. Incoming interactive button responses
      const messages = change.value?.messages;
      if (Array.isArray(messages)) {
        for (const msg of messages) {
          const wamid = typeof msg?.id === "string" ? msg.id.trim() : "";
          const parsed = parseButtonAction(msg);
          const candidates = typeof msg?.from === "string" ? phoneLookupCandidates(msg.from) : [];
          if (!wamid || !parsed || candidates.length === 0) continue;

          // Atomic idempotency check per Meta wamid
          const { error: dedupeErr } = await admin.from("whatsapp_webhook_events").insert({
            event_id: wamid,
            event_type: parsed.action,
          });
          if (dedupeErr) {
            if (dedupeErr.code === "23505") continue; // duplicate webhook delivery
            console.error("[whatsapp-webhook] Failed idempotency insert", {
              eventId: wamid,
              error: dedupeErr.message,
            });
            continue;
          }

          // Validate sender against active student with explicit WhatsApp opt-in
          const { data: spMatch, error: spErr } = await admin
            .from("student_private")
            .select("student_id, contact_number")
            .in("contact_number", candidates)
            .limit(1)
            .maybeSingle();

          if (spErr || !spMatch) continue;

          const senderId = spMatch.student_id;
          const [{ data: senderProfile }, { data: senderPref }, { data: reqRow }] =
            await Promise.all([
              admin
                .from("profiles")
                .select("id, full_name, status")
                .eq("id", senderId)
                .maybeSingle(),
              admin
                .from("notification_preferences")
                .select("whatsapp_opt_in, whatsapp_consent_updated_at")
                .eq("user_id", senderId)
                .maybeSingle(),
              admin
                .from("borrow_requests")
                .select("id, requester_id, status, resources(title)")
                .eq("id", parsed.requestId)
                .maybeSingle(),
            ]);

          if (
            senderProfile?.status !== "active" ||
            !senderPref?.whatsapp_opt_in ||
            !senderPref.whatsapp_consent_updated_at ||
            !reqRow
          ) {
            continue;
          }

          const resRel = Array.isArray(reqRow.resources) ? reqRow.resources[0] : reqRow.resources;
          const resourceTitle = resRel?.title || "Academic Resource";

          if (parsed.action === "INTERESTED" || parsed.action === "NOT_INTERESTED") {
            if (reqRow.status !== "pending" || reqRow.requester_id === senderId) continue;

            const responseVal = parsed.action === "INTERESTED" ? "interested" : "not_interested";

            let alreadyNotInterested = false;
            if (responseVal === "not_interested") {
              const { data: priorResp } = await admin
                .from("request_lender_responses")
                .select("response")
                .eq("request_id", reqRow.id)
                .eq("responder_id", senderId)
                .maybeSingle();
              alreadyNotInterested = priorResp?.response === "not_interested";
            }

            const { error: respErr } = await admin.from("request_lender_responses").upsert(
              {
                request_id: reqRow.id,
                responder_id: senderId,
                response: responseVal,
                source: "whatsapp",
              },
              { onConflict: "request_id,responder_id" }
            );
            if (respErr) continue;

            processedResponses += 1;
            updated += 1;

            if (responseVal === "interested") {
              await admin.from("notifications").insert({
                user_id: reqRow.requester_id,
                type: "lender_interested",
                title: `Student interested in lending: ${resourceTitle}`,
                body: `${senderProfile.full_name} responded INTERESTED. Open BORROWBUD to review and select your lender.`,
                link: `/requests/${reqRow.id}`,
              });
            } else if (!alreadyNotInterested && provider.isBaseConfigured() && spMatch.contact_number) {
              const ackRes = await provider.sendTemplateMessage({
                toPhone: spMatch.contact_number,
                templateName: WHATSAPP_TEMPLATE_NOT_INTERESTED,
                languageCode: "en",
                bodyParams: [],
              });
              if (!ackRes.ok) {
                console.error("[whatsapp-webhook] Failed to send not-interested acknowledgement", {
                  requestId: reqRow.id,
                  error: ackRes.error ?? "Unknown error",
                });
              }
            }
          } else {
            // CONSENT_SHARE or CONSENT_PRIVATE
            const consentGranted = parsed.action === "CONSENT_SHARE";
            const { data: selectedRow, error: selErr } = await admin
              .from("request_lender_responses")
              .update({
                contact_share_consent: consentGranted,
                contact_consent_at: new Date().toISOString(),
              })
              .eq("request_id", reqRow.id)
              .eq("responder_id", senderId)
              .eq("selection_status", "selected")
              .select("id")
              .maybeSingle();

            if (selErr || !selectedRow) continue;

            processedResponses += 1;
            updated += 1;

            await admin.from("notifications").insert({
              user_id: reqRow.requester_id,
              type: "lender_contact_consent",
              title: consentGranted
                ? `${senderProfile.full_name} shared their contact number`
                : `${senderProfile.full_name} prefers BORROWBUD coordination`,
              body: consentGranted
                ? `Open your request for "${resourceTitle}" on BORROWBUD to view the permitted contact number.`
                : `${senderProfile.full_name} kept their phone number private. Coordinate handover on BORROWBUD.`,
              link: `/requests/${reqRow.id}`,
            });

            if (!consentGranted) {
              await sendOptedInStudentTemplate({
                admin,
                studentId: reqRow.requester_id,
                templateName: WHATSAPP_TEMPLATE_COORDINATION_UPDATE,
                provider,
              });
            }
          }
        }
      }
    }
  }

  return NextResponse.json({ ok: true, processedStatuses, processedResponses, updated });
}
