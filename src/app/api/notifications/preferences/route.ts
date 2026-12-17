import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createWhatsAppProvider } from "@/lib/alerts/whatsapp-provider";

const preferencesSchema = z.object({
  inAppAlertsEnabled: z.boolean(),
  whatsappOptIn: z.boolean(),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("notification_preferences")
    .select(
      "in_app_alerts_enabled, in_app_alerts_updated_at, whatsapp_opt_in, whatsapp_consent_updated_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    inAppAlertsEnabled: data?.in_app_alerts_enabled ?? true,
    inAppAlertsUpdatedAt: data?.in_app_alerts_updated_at ?? null,
    whatsappOptIn: data?.whatsapp_opt_in ?? false,
    whatsappConsentUpdatedAt: data?.whatsapp_consent_updated_at ?? null,
    whatsappProviderEnabled: createWhatsAppProvider().isBaseConfigured(),
  });
}

export async function PUT(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = preferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid notification preferences payload." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const { inAppAlertsEnabled, whatsappOptIn } = parsed.data;

  const { data: existing, error: fetchErr } = await supabase
    .from("notification_preferences")
    .select(
      "in_app_alerts_enabled, in_app_alerts_updated_at, whatsapp_opt_in, whatsapp_consent_updated_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }

  const inAppChanged = !existing || existing.in_app_alerts_enabled !== inAppAlertsEnabled;
  const whatsappChanged = !existing || existing.whatsapp_opt_in !== whatsappOptIn;

  const { data: saved, error: upsertErr } = await supabase
    .from("notification_preferences")
    .upsert(
      {
        user_id: user.id,
        in_app_alerts_enabled: inAppAlertsEnabled,
        in_app_alerts_updated_at: inAppChanged ? now : existing?.in_app_alerts_updated_at ?? now,
        whatsapp_opt_in: whatsappOptIn,
        whatsapp_consent_updated_at: whatsappChanged
          ? now
          : existing?.whatsapp_consent_updated_at ?? (whatsappOptIn ? now : null),
      },
      { onConflict: "user_id" }
    )
    .select(
      "in_app_alerts_enabled, in_app_alerts_updated_at, whatsapp_opt_in, whatsapp_consent_updated_at"
    )
    .single();

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    inAppAlertsEnabled: saved.in_app_alerts_enabled,
    inAppAlertsUpdatedAt: saved.in_app_alerts_updated_at,
    whatsappOptIn: saved.whatsapp_opt_in,
    whatsappConsentUpdatedAt: saved.whatsapp_consent_updated_at,
    whatsappProviderEnabled: createWhatsAppProvider().isBaseConfigured(),
  });
}

