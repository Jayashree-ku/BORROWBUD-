import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import {
  sendOptedInStudentTemplate,
  WHATSAPP_TEMPLATE_COORDINATION_UPDATE,
} from "@/lib/alerts/whatsapp-templates";

const consentSchema = z.object({
  consent: z.boolean(),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { id: requestId } = await params;
  if (!UUID_RE.test(requestId)) {
    return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = consentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Boolean consent field is required." }, { status: 400 });
  }

  const { error: rpcErr } = await supabase.rpc("record_lender_consent", {
    p_request_id: requestId,
    p_consent: parsed.data.consent,
  });

  if (rpcErr) {
    const status = rpcErr.message.toLowerCase().includes("selected lender") ? 403 : 400;
    return NextResponse.json({ error: rpcErr.message }, { status });
  }

  const admin = createAdminClient();
  const [{ data: reqRow }, { data: lenderProfile }] = await Promise.all([
    admin
      .from("borrow_requests")
      .select("requester_id, resources(title)")
      .eq("id", requestId)
      .maybeSingle(),
    admin.from("public_profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  if (reqRow) {
    const resRel = Array.isArray(reqRow.resources) ? reqRow.resources[0] : reqRow.resources;
    const resourceTitle = resRel?.title || "Academic Resource";
    const lenderName = lenderProfile?.full_name || "Selected lender";

    await admin.from("notifications").insert({
      user_id: reqRow.requester_id,
      type: "lender_contact_consent",
      title: parsed.data.consent
        ? `${lenderName} shared their contact number`
        : `${lenderName} prefers BORROWBUD coordination`,
      body: parsed.data.consent
        ? `Open your request for "${resourceTitle}" on BORROWBUD to view the permitted contact number.`
        : `${lenderName} kept their phone number private. Coordinate handover on BORROWBUD.`,
      link: `/requests/${requestId}`,
    });

    if (!parsed.data.consent) {
      await sendOptedInStudentTemplate({
        admin,
        studentId: reqRow.requester_id,
        templateName: WHATSAPP_TEMPLATE_COORDINATION_UPDATE,
      });
    }
  }

  return NextResponse.json({ ok: true, consent: parsed.data.consent });
}
