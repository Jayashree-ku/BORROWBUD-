import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { createWhatsAppProvider } from "@/lib/alerts/whatsapp-provider";
import { processBroadcastQueue } from "@/lib/alerts/broadcast-engine";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const admin = createAdminClient();
    const provider = createWhatsAppProvider();
    const stats = await processBroadcastQueue({ admin, provider });
    return NextResponse.json({ ok: true, whatsappEnabled: provider.isConfigured(), ...stats });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process campus alerts queue" },
      { status: 500 }
    );
  }
}
