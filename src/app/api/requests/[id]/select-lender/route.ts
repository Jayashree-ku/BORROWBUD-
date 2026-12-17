import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import {
  sendOptedInStudentTemplate,
  WHATSAPP_TEMPLATE_CONTACT_CONSENT,
} from "@/lib/alerts/whatsapp-templates";

const selectLenderSchema = z.object({
  lenderId: z.string().uuid(),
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
  const parsed = selectLenderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid lenderId is required." }, { status: 400 });
  }

  const { lenderId } = parsed.data;
  if (lenderId === user.id) {
    return NextResponse.json({ error: "You cannot select yourself." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: reqRow, error: reqErr } = await admin
    .from("borrow_requests")
    .select("id, requester_id, status, resources(title)")
    .eq("id", requestId)
    .maybeSingle();

  if (reqErr || !reqRow) {
    return NextResponse.json({ error: "Borrowing request not found." }, { status: 404 });
  }

  if (reqRow.requester_id !== user.id) {
    return NextResponse.json({ error: "Only the borrower can select a lender." }, { status: 403 });
  }

  if (reqRow.status !== "pending") {
    return NextResponse.json(
      { error: "Lender selection is only allowed for pending requests." },
      { status: 409 }
    );
  }

  const { data: targetResp } = await admin
    .from("request_lender_responses")
    .select("id, response")
    .eq("request_id", requestId)
    .eq("responder_id", lenderId)
    .eq("response", "interested")
    .maybeSingle();

  if (!targetResp) {
    return NextResponse.json(
      { error: "Selected student has not expressed interest in this request." },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();
  const { error: selErr } = await admin
    .from("request_lender_responses")
    .update({ selection_status: "selected", selected_at: now })
    .eq("id", targetResp.id);

  if (selErr) {
    return NextResponse.json({ error: selErr.message }, { status: 500 });
  }

  await admin
    .from("request_lender_responses")
    .update({ selection_status: "declined" })
    .eq("request_id", requestId)
    .neq("responder_id", lenderId)
    .eq("selection_status", "pending");

  const resRel = Array.isArray(reqRow.resources) ? reqRow.resources[0] : reqRow.resources;
  const resourceTitle = resRel?.title || "Academic Resource";

  await admin.from("notifications").insert({
    user_id: lenderId,
    type: "lender_selected",
    title: `You were selected to lend: ${resourceTitle}`,
    body: `The borrower selected you on BORROWBUD. Confirm whether you consent to share your WhatsApp number.`,
    link: `/requests/${requestId}`,
  });

  // Prompt selected lender via approved borrowbud_contact_consent template if configured & opted in
  const whatsappPromptSent = await sendOptedInStudentTemplate({
    admin,
    studentId: lenderId,
    templateName: WHATSAPP_TEMPLATE_CONTACT_CONSENT,
    quickReplyPayloads: [
      `CONSENT_SHARE:${requestId}`,
      `CONSENT_PRIVATE:${requestId}`,
    ],
  });

  return NextResponse.json({ ok: true, lenderId, whatsappPromptSent });
}
