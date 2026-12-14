import type { SupabaseClient } from "@supabase/supabase-js";
import type { WhatsAppProvider } from "./whatsapp-provider";

export interface BroadcastProcessStats {
  jobsProcessed: number;
  deliveriesEnqueued: number;
  inAppSent: number;
  whatsappSent: number;
  whatsappSkipped: number;
  failed: number;
  hasMore: boolean;
}

interface ClaimedJobRow {
  id: string;
  event_type: string;
  actor_id: string | null;
  title: string;
  body: string;
  link: string;
  payload: Record<string, unknown> | null;
  status: string;
  recipient_cursor: string | null;
  total_enqueued: number;
  attempts: number;
}

interface ClaimedDeliveryRow {
  id: string;
  job_id: string;
  recipient_id: string;
  channel: "in_app" | "whatsapp";
  attempts: number;
  max_attempts: number;
  title: string;
  body: string;
  link: string;
}

const MAX_JOB_ATTEMPTS = 5;

async function updateJobOrThrow(
  admin: SupabaseClient,
  jobId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const { error } = await admin.from("broadcast_jobs").update(patch).eq("id", jobId);
  if (error) {
    throw new Error(`Failed to update broadcast_jobs (${jobId}): ${error.message}`);
  }
}

async function updateDeliverySafe(
  admin: SupabaseClient,
  deliveryId: string,
  patch: Record<string, unknown>,
  context?: { whatsappAccepted?: boolean; messageId?: string | null }
): Promise<boolean> {
  const { error } = await admin.from("broadcast_deliveries").update(patch).eq("id", deliveryId);
  if (error) {
    if (context?.whatsappAccepted) {
      // Meta WhatsApp Cloud API does not guarantee idempotency across retries;
      // if this DB update fails, stale-lock recovery may re-attempt delivery (at-least-once).
      console.error("[alerts] WhatsApp message accepted but delivery status update failed", {
        deliveryId,
        messageId: context.messageId ?? null,
        error: error.message,
      });
    } else {
      console.error("[alerts] Failed to update broadcast_deliveries", {
        deliveryId,
        error: error.message,
      });
    }
    return false;
  }
  return true;
}

export async function processBroadcastQueue(options: {
  admin: SupabaseClient;
  provider: WhatsAppProvider;
  jobBatchSize?: number;
  recipientBatchSize?: number;
  deliveryBatchSize?: number;
  staleLockSeconds?: number;
  maxDurationMs?: number;
}): Promise<BroadcastProcessStats> {
  const {
    admin,
    provider,
    jobBatchSize = 3,
    recipientBatchSize = 100,
    deliveryBatchSize = 50,
    staleLockSeconds = 120,
    maxDurationMs = 5500,
  } = options;

  const startedAt = Date.now();
  const stats: BroadcastProcessStats = {
    jobsProcessed: 0,
    deliveriesEnqueued: 0,
    inAppSent: 0,
    whatsappSent: 0,
    whatsappSkipped: 0,
    failed: 0,
    hasMore: false,
  };

  while (Date.now() - startedAt < maxDurationMs) {
    let didWork = false;
    let mayHaveMore = false;

    // Phase 1: Atomically claim pending/stale broadcast jobs (FOR UPDATE SKIP LOCKED)
    const { data: jobs, error: jobsErr } = await admin.rpc("claim_broadcast_jobs", {
      p_limit: jobBatchSize,
      p_stale_seconds: staleLockSeconds,
    });

    if (jobsErr) {
      throw new Error(`Failed to claim broadcast_jobs: ${jobsErr.message}`);
    }

    const claimedJobs = (jobs ?? []) as ClaimedJobRow[];
    if (claimedJobs.length > 0) {
      didWork = true;
    }
    if (claimedJobs.length >= jobBatchSize) {
      mayHaveMore = true;
    }

    for (const job of claimedJobs) {
      stats.jobsProcessed += 1;

      let profileQuery = admin
        .from("profiles")
        .select("id")
        .eq("status", "active")
        .order("id", { ascending: true })
        .limit(recipientBatchSize);

      if (job.recipient_cursor) {
        profileQuery = profileQuery.gt("id", job.recipient_cursor);
      }

      const { data: recipients, error: recErr } = await profileQuery;
      if (recErr) {
        const nextAttempts = job.attempts + 1;
        await updateJobOrThrow(admin, job.id, {
          status: nextAttempts >= MAX_JOB_ATTEMPTS ? "failed" : "pending",
          attempts: nextAttempts,
          locked_at: null,
          last_error: recErr.message,
        });
        stats.failed += 1;
        continue;
      }

      const batch = (recipients ?? []) as Array<{ id: string }>;
      if (batch.length === 0) {
        await updateJobOrThrow(admin, job.id, {
          status: "completed",
          locked_at: null,
          processed_at: new Date().toISOString(),
          last_error: null,
        });
        continue;
      }

      const batchIds = batch.map((r) => r.id);
      const { data: prefs, error: prefsErr } = await admin
        .from("notification_preferences")
        .select("user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at")
        .in("user_id", batchIds);

      if (prefsErr) {
        const nextAttempts = job.attempts + 1;
        await updateJobOrThrow(admin, job.id, {
          status: nextAttempts >= MAX_JOB_ATTEMPTS ? "failed" : "pending",
          attempts: nextAttempts,
          locked_at: null,
          last_error: prefsErr.message,
        });
        stats.failed += 1;
        continue;
      }

      const prefMap = new Map<
        string,
        {
          in_app_alerts_enabled: boolean;
          whatsapp_opt_in: boolean;
          whatsapp_consent_updated_at: string | null;
        }
      >();
      for (const p of (prefs ?? []) as Array<{
        user_id: string;
        in_app_alerts_enabled: boolean;
        whatsapp_opt_in: boolean;
        whatsapp_consent_updated_at: string | null;
      }>) {
        prefMap.set(p.user_id, p);
      }

      const ownerId =
        job.payload && typeof job.payload.owner_id === "string" ? job.payload.owner_id : null;

      const deliveryRows: Array<{
        job_id: string;
        recipient_id: string;
        channel: "in_app" | "whatsapp";
        status: "pending";
      }> = [];

      for (const r of batch) {
        // Exclude the requester from receiving their own broadcast
        if (job.actor_id && r.id === job.actor_id) continue;
        const pref = prefMap.get(r.id);

        // In-app campus alert (owner already receives direct request_received notification via trigger)
        const inAppEnabled = pref ? pref.in_app_alerts_enabled : true;
        if (inAppEnabled && r.id !== ownerId) {
          deliveryRows.push({
            job_id: job.id,
            recipient_id: r.id,
            channel: "in_app",
            status: "pending",
          });
        }

        // WhatsApp alert: strictly requires explicit opt-in + consent timestamp;
        // broadcasts to ALL opted-in students regardless of listed resources.
        if (pref?.whatsapp_opt_in === true && pref.whatsapp_consent_updated_at) {
          deliveryRows.push({
            job_id: job.id,
            recipient_id: r.id,
            channel: "whatsapp",
            status: "pending",
          });
        }
      }

      if (deliveryRows.length > 0) {
        const { error: insErr } = await admin
          .from("broadcast_deliveries")
          .upsert(deliveryRows, { onConflict: "job_id,recipient_id,channel", ignoreDuplicates: true });

        if (insErr) {
          const nextAttempts = job.attempts + 1;
          await updateJobOrThrow(admin, job.id, {
            status: nextAttempts >= MAX_JOB_ATTEMPTS ? "failed" : "pending",
            attempts: nextAttempts,
            locked_at: null,
            last_error: insErr.message,
          });
          stats.failed += 1;
          continue;
        }
        stats.deliveriesEnqueued += deliveryRows.length;
      }

      const nextCursor = batch[batch.length - 1].id;
      const isLastBatch = batch.length < recipientBatchSize;
      if (!isLastBatch) mayHaveMore = true;

      // Release lock when partial batch remains so the next batch can be claimed immediately
      await updateJobOrThrow(admin, job.id, {
        status: isLastBatch ? "completed" : "pending",
        locked_at: null,
        recipient_cursor: nextCursor,
        total_enqueued: job.total_enqueued + deliveryRows.length,
        processed_at: isLastBatch ? new Date().toISOString() : null,
        last_error: null,
      });
    }

    // Phase 2: Atomically claim due deliveries (FOR UPDATE SKIP LOCKED)
    const { data: deliveries, error: delErr } = await admin.rpc("claim_broadcast_deliveries", {
      p_limit: deliveryBatchSize,
      p_stale_seconds: staleLockSeconds,
    });

    if (delErr) {
      throw new Error(`Failed to claim broadcast_deliveries: ${delErr.message}`);
    }

    const claimedDeliveries = (deliveries ?? []) as ClaimedDeliveryRow[];
    if (claimedDeliveries.length > 0) {
      didWork = true;
    }
    if (claimedDeliveries.length >= deliveryBatchSize) {
      mayHaveMore = true;
    }

    for (const d of claimedDeliveries) {
      if (d.channel === "in_app") {
        // Atomic idempotent insert via partial unique index + ON CONFLICT DO NOTHING
        const { error: notifErr } = await admin.rpc("insert_campus_alert_notification", {
          p_user_id: d.recipient_id,
          p_title: d.title,
          p_body: d.body,
          p_link: d.link,
        });

        if (notifErr) {
          const nextAttempts = d.attempts + 1;
          const dead = nextAttempts >= d.max_attempts;
          await updateDeliverySafe(admin, d.id, {
            status: dead ? "dead_letter" : "failed",
            locked_at: null,
            attempts: nextAttempts,
            last_error: notifErr.message,
            next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
          });
          stats.failed += 1;
        } else {
          const updated = await updateDeliverySafe(admin, d.id, {
            status: "sent",
            locked_at: null,
            attempts: d.attempts + 1,
            sent_at: new Date().toISOString(),
            last_error: null,
          });
          if (updated) {
            stats.inAppSent += 1;
          } else {
            stats.failed += 1;
          }
        }
        continue;
      }

      // WhatsApp channel
      if (!provider.isConfigured()) {
        const updated = await updateDeliverySafe(admin, d.id, {
          status: "skipped",
          locked_at: null,
          last_error: "WhatsApp delivery disabled: credentials or approved template not configured.",
        });
        if (updated) {
          stats.whatsappSkipped += 1;
        } else {
          stats.failed += 1;
        }
        continue;
      }

      // Re-verify explicit WhatsApp consent & read contact_number server-side only
      const [{ data: pref, error: prefErr }, { data: priv, error: privErr }] = await Promise.all([
        admin
          .from("notification_preferences")
          .select("whatsapp_opt_in, whatsapp_consent_updated_at")
          .eq("user_id", d.recipient_id)
          .maybeSingle(),
        admin
          .from("student_private")
          .select("contact_number")
          .eq("student_id", d.recipient_id)
          .maybeSingle(),
      ]);

      // Separate temporary DB read errors from genuinely missing consent/contact
      if (prefErr || privErr) {
        const nextAttempts = d.attempts + 1;
        const dead = nextAttempts >= d.max_attempts;
        await updateDeliverySafe(admin, d.id, {
          status: dead ? "dead_letter" : "failed",
          locked_at: null,
          attempts: nextAttempts,
          last_error:
            prefErr?.message || privErr?.message || "Temporary database lookup failure.",
          next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
        });
        stats.failed += 1;
        continue;
      }

      if (!pref?.whatsapp_opt_in || !pref.whatsapp_consent_updated_at || !priv?.contact_number) {
        const updated = await updateDeliverySafe(admin, d.id, {
          status: "skipped",
          locked_at: null,
          last_error: "Recipient not opted in or missing contact number.",
        });
        if (updated) {
          stats.whatsappSkipped += 1;
        } else {
          stats.failed += 1;
        }
        continue;
      }

      const tpl = provider.getTemplateConfig();
      const requestIdMatch = /^\/requests\/([0-9a-f-]{36})$/i.exec(d.link);
      const quickReplyPayloads =
        requestIdMatch && process.env.WHATSAPP_TEMPLATE_HAS_QUICK_REPLIES === "true"
          ? [`INTERESTED:${requestIdMatch[1]}`, `NOT_INTERESTED:${requestIdMatch[1]}`]
          : undefined;

      const res = await provider.sendTemplateMessage({
        toPhone: priv.contact_number,
        templateName: tpl.name,
        languageCode: tpl.languageCode,
        bodyParams: [d.title, d.body],
        buttonUrlSuffix: d.link,
        quickReplyPayloads,
      });

      if (res.ok) {
        const updated = await updateDeliverySafe(
          admin,
          d.id,
          {
            status: "sent",
            locked_at: null,
            attempts: d.attempts + 1,
            provider_message_id: res.messageId ?? null,
            sent_at: new Date().toISOString(),
            last_error: null,
          },
          { whatsappAccepted: true, messageId: res.messageId ?? null }
        );
        if (updated) {
          stats.whatsappSent += 1;
        } else {
          stats.failed += 1;
        }
      } else {
        const nextAttempts = d.attempts + 1;
        const dead = !res.retryable || nextAttempts >= d.max_attempts;
        await updateDeliverySafe(admin, d.id, {
          status: dead ? "dead_letter" : "failed",
          locked_at: null,
          attempts: nextAttempts,
          last_error: res.error ?? "WhatsApp delivery failed",
          next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
        });
        stats.failed += 1;
      }
    }

    stats.hasMore = mayHaveMore;
    if (!didWork || !mayHaveMore) {
      break;
    }
  }

  return stats;
}
