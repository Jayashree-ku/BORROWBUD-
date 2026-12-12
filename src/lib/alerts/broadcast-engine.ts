import type { SupabaseClient } from "@supabase/supabase-js";
import type { WhatsAppProvider } from "./whatsapp-provider";

export interface BroadcastProcessStats {
  jobsProcessed: number;
  deliveriesEnqueued: number;
  inAppSent: number;
  whatsappSent: number;
  whatsappSkipped: number;
  failed: number;
}

interface BroadcastJobRow {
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
}

interface DeliveryWithJobRow {
  id: string;
  job_id: string;
  recipient_id: string;
  channel: "in_app" | "whatsapp";
  attempts: number;
  max_attempts: number;
  broadcast_jobs: {
    title: string;
    body: string;
    link: string;
  } | null;
}

export async function processBroadcastQueue(options: {
  admin: SupabaseClient;
  provider: WhatsAppProvider;
  jobBatchSize?: number;
  recipientBatchSize?: number;
  deliveryBatchSize?: number;
}): Promise<BroadcastProcessStats> {
  const {
    admin,
    provider,
    jobBatchSize = 5,
    recipientBatchSize = 100,
    deliveryBatchSize = 50,
  } = options;

  const stats: BroadcastProcessStats = {
    jobsProcessed: 0,
    deliveriesEnqueued: 0,
    inAppSent: 0,
    whatsappSent: 0,
    whatsappSkipped: 0,
    failed: 0,
  };

  // Phase 1: Batched keyset fan-out of pending/processing broadcast jobs
  const { data: jobs, error: jobsErr } = await admin
    .from("broadcast_jobs")
    .select("id, event_type, actor_id, title, body, link, payload, status, recipient_cursor, total_enqueued")
    .in("status", ["pending", "processing"])
    .order("created_at", { ascending: true })
    .limit(jobBatchSize);

  if (jobsErr) {
    throw new Error(`Failed to fetch broadcast_jobs: ${jobsErr.message}`);
  }

  for (const job of (jobs ?? []) as BroadcastJobRow[]) {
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
      await admin
        .from("broadcast_jobs")
        .update({ status: "failed", last_error: recErr.message })
        .eq("id", job.id);
      continue;
    }

    const batch = (recipients ?? []) as Array<{ id: string }>;
    if (batch.length === 0) {
      await admin
        .from("broadcast_jobs")
        .update({ status: "completed", processed_at: new Date().toISOString() })
        .eq("id", job.id);
      continue;
    }

    const batchIds = batch.map((r) => r.id);
    const { data: prefs } = await admin
      .from("notification_preferences")
      .select("user_id, in_app_alerts_enabled, whatsapp_opt_in, whatsapp_consent_updated_at")
      .in("user_id", batchIds);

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

      // WhatsApp alert: strictly requires explicit opt-in + consent timestamp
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
        await admin
          .from("broadcast_jobs")
          .update({ status: "failed", last_error: insErr.message })
          .eq("id", job.id);
        continue;
      }
      stats.deliveriesEnqueued += deliveryRows.length;
    }

    const nextCursor = batch[batch.length - 1].id;
    const isLastBatch = batch.length < recipientBatchSize;
    await admin
      .from("broadcast_jobs")
      .update({
        status: isLastBatch ? "completed" : "processing",
        recipient_cursor: nextCursor,
        total_enqueued: job.total_enqueued + deliveryRows.length,
        processed_at: isLastBatch ? new Date().toISOString() : null,
      })
      .eq("id", job.id);
  }

  // Phase 2: Deliver due channel items with retry & failure logging
  const nowIso = new Date().toISOString();
  const { data: deliveries, error: delErr } = await admin
    .from("broadcast_deliveries")
    .select("id, job_id, recipient_id, channel, attempts, max_attempts, broadcast_jobs(title, body, link)")
    .in("status", ["pending", "failed"])
    .lte("next_retry_at", nowIso)
    .order("next_retry_at", { ascending: true })
    .limit(deliveryBatchSize);

  if (delErr) {
    throw new Error(`Failed to fetch broadcast_deliveries: ${delErr.message}`);
  }

  const dueRows = ((deliveries ?? []) as unknown as DeliveryWithJobRow[]).filter(
    (d) => d.attempts < d.max_attempts
  );

  for (const d of dueRows) {
    const jobInfo = Array.isArray(d.broadcast_jobs) ? d.broadcast_jobs[0] : d.broadcast_jobs;
    if (!jobInfo) continue;

    if (d.channel === "in_app") {
      const { error: notifErr } = await admin.from("notifications").insert({
        user_id: d.recipient_id,
        type: "campus_alert",
        title: jobInfo.title,
        body: jobInfo.body,
        link: jobInfo.link,
      });

      if (notifErr) {
        const nextAttempts = d.attempts + 1;
        const dead = nextAttempts >= d.max_attempts;
        await admin
          .from("broadcast_deliveries")
          .update({
            status: dead ? "dead_letter" : "failed",
            attempts: nextAttempts,
            last_error: notifErr.message,
            next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
          })
          .eq("id", d.id);
        stats.failed += 1;
      } else {
        await admin
          .from("broadcast_deliveries")
          .update({
            status: "sent",
            attempts: d.attempts + 1,
            sent_at: new Date().toISOString(),
            last_error: null,
          })
          .eq("id", d.id);
        stats.inAppSent += 1;
      }
      continue;
    }

    // WhatsApp channel
    if (!provider.isConfigured()) {
      await admin
        .from("broadcast_deliveries")
        .update({
          status: "skipped",
          last_error: "WhatsApp delivery disabled: credentials or approved template not configured.",
        })
        .eq("id", d.id);
      stats.whatsappSkipped += 1;
      continue;
    }

    // Re-verify explicit WhatsApp consent & read contact_number server-side only
    const [{ data: pref }, { data: priv }] = await Promise.all([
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

    if (!pref?.whatsapp_opt_in || !pref.whatsapp_consent_updated_at || !priv?.contact_number) {
      await admin
        .from("broadcast_deliveries")
        .update({
          status: "skipped",
          last_error: "Recipient not opted in or missing contact number.",
        })
        .eq("id", d.id);
      stats.whatsappSkipped += 1;
      continue;
    }

    const tpl = provider.getTemplateConfig();
    const res = await provider.sendTemplateMessage({
      toPhone: priv.contact_number,
      templateName: tpl.name,
      languageCode: tpl.languageCode,
      bodyParams: [jobInfo.title, jobInfo.body],
      buttonUrlSuffix: jobInfo.link,
    });

    if (res.ok) {
      await admin
        .from("broadcast_deliveries")
        .update({
          status: "sent",
          attempts: d.attempts + 1,
          provider_message_id: res.messageId ?? null,
          sent_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("id", d.id);
      stats.whatsappSent += 1;
    } else {
      const nextAttempts = d.attempts + 1;
      const dead = !res.retryable || nextAttempts >= d.max_attempts;
      await admin
        .from("broadcast_deliveries")
        .update({
          status: dead ? "dead_letter" : "failed",
          attempts: nextAttempts,
          last_error: res.error ?? "WhatsApp delivery failed",
          next_retry_at: new Date(Date.now() + 2 ** nextAttempts * 60_000).toISOString(),
        })
        .eq("id", d.id);
      stats.failed += 1;
    }
  }

  return stats;
}
