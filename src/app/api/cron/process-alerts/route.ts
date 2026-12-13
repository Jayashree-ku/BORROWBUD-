export const maxDuration = 10;
import crypto from "crypto";
import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { createWhatsAppProvider } from "@/lib/alerts/whatsapp-provider";
import { processBroadcastQueue } from "@/lib/alerts/broadcast-engine";

const MAX_CONTINUATION_HOPS = 10;
const VERCEL_HOBBY_SAFE_WINDOW_MS = 9500;

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isAuthorizedRequest(request: Request, mode: "cron" | "webhook"): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim() || "";
  const webhookSecret = process.env.ALERTS_WEBHOOK_SECRET?.trim() || "";

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const webhookHeader = (request.headers.get("x-webhook-secret") ?? "").trim();

  if (mode === "webhook") {
    if (webhookSecret && (timingSafeMatch(webhookHeader, webhookSecret) || timingSafeMatch(bearerToken, webhookSecret))) {
      return true;
    }
    if (cronSecret && (timingSafeMatch(bearerToken, cronSecret) || timingSafeMatch(webhookHeader, cronSecret))) {
      return true;
    }
    return false;
  }

  return Boolean(cronSecret && bearerToken && timingSafeMatch(bearerToken, cronSecret));
}

function getContinuationSecret(): string | null {
  const webhookSecret = process.env.ALERTS_WEBHOOK_SECRET?.trim();
  if (webhookSecret) return webhookSecret;
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) return cronSecret;
  return null;
}

async function handleProcess(mode: "cron" | "webhook", request: Request) {
  if (!isAuthorizedRequest(request, mode)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const requestStartedAt = Date.now();
  const rawHop = Number(request.headers.get("x-alerts-hop") ?? "0");
  const hop = Number.isFinite(rawHop) && rawHop >= 0 ? Math.floor(rawHop) : 0;

  try {
    const admin = createAdminClient();
    const provider = createWhatsAppProvider();
    const stats = await processBroadcastQueue({
      admin,
      provider,
      maxDurationMs: mode === "webhook" ? 3500 : 4500,
    });

    const madeProgress =
      stats.jobsProcessed > 0 ||
      stats.deliveriesEnqueued > 0 ||
      stats.inAppSent > 0 ||
      stats.whatsappSent > 0 ||
      stats.whatsappSkipped > 0;

    const elapsedMs = Date.now() - requestStartedAt;
    const remainingBudgetMs = VERCEL_HOBBY_SAFE_WINDOW_MS - elapsedMs;
    const continuationSecret = getContinuationSecret();

    let continuationScheduled = false;
    if (
      stats.hasMore &&
      madeProgress &&
      hop < MAX_CONTINUATION_HOPS &&
      remainingBudgetMs >= 1500 &&
      continuationSecret
    ) {
      const targetUrl = request.url;
      const nextHop = hop + 1;
      const timeoutMs = remainingBudgetMs;

      after(async () => {
        try {
          await fetch(targetUrl, {
            method: "POST",
            headers: {
              "x-webhook-secret": continuationSecret,
              "x-alerts-hop": String(nextHop),
            },
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch {
          // Unfinished jobs/deliveries remain recoverable by GitHub Actions backup
        }
      });
      continuationScheduled = true;
    }

    return NextResponse.json({
      ok: true,
      mode,
      hop,
      continuationScheduled,
      whatsappEnabled: provider.isConfigured(),
      ...stats,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process campus alerts queue" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleProcess("cron", request);
}

export async function POST(request: Request) {
  return handleProcess("webhook", request);
}
