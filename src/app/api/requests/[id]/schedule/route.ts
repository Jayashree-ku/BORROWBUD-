import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const scheduleInputSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("propose"),
    proposedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
    proposedTime: z.string().trim().min(1, "Enter a meeting time").max(40),
    meetingLocation: z.string().trim().min(2, "Enter a campus location").max(200),
    notes: z.string().trim().max(400).optional().or(z.literal("")),
  }),
  z.object({
    action: z.literal("propose_alternative"),
    proposedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
    proposedTime: z.string().trim().min(1, "Enter a meeting time").max(40),
    meetingLocation: z.string().trim().min(2, "Enter a campus location").max(200),
    notes: z.string().trim().max(400).optional().or(z.literal("")),
  }),
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("decline") }),
  z.object({ action: z.literal("confirm") }),
]);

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
  const parsed = scheduleInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const [{ data: reqRow }, { data: selectedResp }] = await Promise.all([
    admin
      .from("borrow_requests")
      .select("id, requester_id, status, requested_title, resources:resources!borrow_requests_resource_id_fkey(title)")
      .eq("id", requestId)
      .maybeSingle(),
    admin
      .from("request_lender_responses")
      .select("responder_id, selection_status")
      .eq("request_id", requestId)
      .eq("selection_status", "selected")
      .maybeSingle(),
  ]);

  if (!reqRow || !selectedResp) {
    return NextResponse.json(
      { error: "A selected lender is required before scheduling handover." },
      { status: 404 }
    );
  }

  const isBorrower = reqRow.requester_id === user.id;
  const isSelectedLender = selectedResp.responder_id === user.id;
  if (!isBorrower && !isSelectedLender) {
    return NextResponse.json(
      { error: "Only the borrower and selected lender can coordinate this handover." },
      { status: 403 }
    );
  }

  const { data: existingSchedule } = await admin
    .from("handover_schedules")
    .select("*")
    .eq("request_id", requestId)
    .maybeSingle();

  const resRel = Array.isArray(reqRow.resources) ? reqRow.resources[0] : reqRow.resources;
  const resourceTitle = reqRow.requested_title || resRel?.title || "Academic Resource";
  const payload = parsed.data;

  let nextScheduleRow: Record<string, unknown> | null = null;
  let notifyUserId = isBorrower ? selectedResp.responder_id : reqRow.requester_id;
  let notifyType = "handover_schedule_proposed";
  let notifyTitle = "";
  let notifyBody = "";

  if (payload.action === "propose") {
    if (!isBorrower) {
      return NextResponse.json({ error: "Only the borrower can propose the initial schedule." }, { status: 403 });
    }
    nextScheduleRow = {
      request_id: requestId,
      borrower_id: reqRow.requester_id,
      lender_id: selectedResp.responder_id,
      proposed_date: payload.proposedDate,
      proposed_time: payload.proposedTime,
      meeting_location: payload.meetingLocation,
      notes: payload.notes || null,
      status: "awaiting_response",
      proposed_by: user.id,
      updated_by: user.id,
    };
    notifyUserId = selectedResp.responder_id;
    notifyType = "handover_schedule_proposed";
    notifyTitle = `Handover proposed for ${resourceTitle}`;
    notifyBody = `Proposed: ${payload.proposedDate} at ${payload.proposedTime} (${payload.meetingLocation}). Review on BORROWBUD.`;
  } else if (payload.action === "propose_alternative") {
    if (!isSelectedLender) {
      return NextResponse.json(
        { error: "Only the selected lender can propose an alternative schedule." },
        { status: 403 }
      );
    }
    nextScheduleRow = {
      request_id: requestId,
      borrower_id: reqRow.requester_id,
      lender_id: selectedResp.responder_id,
      proposed_date: payload.proposedDate,
      proposed_time: payload.proposedTime,
      meeting_location: payload.meetingLocation,
      notes: payload.notes || null,
      status: "alternative_proposed",
      proposed_by: user.id,
      updated_by: user.id,
    };
    notifyUserId = reqRow.requester_id;
    notifyType = "handover_schedule_alternative";
    notifyTitle = `Alternative handover proposed for ${resourceTitle}`;
    notifyBody = `Selected lender proposed ${payload.proposedDate} at ${payload.proposedTime} (${payload.meetingLocation}). Confirm on BORROWBUD.`;
  } else if (payload.action === "accept") {
    if (!isSelectedLender || !existingSchedule || existingSchedule.status !== "awaiting_response") {
      return NextResponse.json(
        { error: "No pending schedule proposal to accept." },
        { status: 409 }
      );
    }
    nextScheduleRow = {
      status: "accepted",
      updated_by: user.id,
    };
    notifyUserId = reqRow.requester_id;
    notifyType = "handover_schedule_accepted";
    notifyTitle = `Handover schedule accepted: ${resourceTitle}`;
    notifyBody = `Lender accepted ${existingSchedule.proposed_date} at ${existingSchedule.proposed_time} (${existingSchedule.meeting_location}).`;
  } else if (payload.action === "decline") {
    if (!isSelectedLender || !existingSchedule) {
      return NextResponse.json({ error: "No schedule proposal to decline." }, { status: 409 });
    }
    nextScheduleRow = {
      status: "declined",
      updated_by: user.id,
    };
    notifyUserId = reqRow.requester_id;
    notifyType = "handover_schedule_declined";
    notifyTitle = `Handover schedule declined: ${resourceTitle}`;
    notifyBody = `The selected lender declined the proposed time. Propose a new time on BORROWBUD.`;
  } else if (payload.action === "confirm") {
    if (!isBorrower || !existingSchedule || existingSchedule.status !== "alternative_proposed") {
      return NextResponse.json(
        { error: "No alternative schedule awaiting borrower confirmation." },
        { status: 409 }
      );
    }
    nextScheduleRow = {
      status: "confirmed",
      updated_by: user.id,
    };
    notifyUserId = selectedResp.responder_id;
    notifyType = "handover_schedule_confirmed";
    notifyTitle = `Final handover confirmed: ${resourceTitle}`;
    notifyBody = `Borrower confirmed ${existingSchedule.proposed_date} at ${existingSchedule.proposed_time} (${existingSchedule.meeting_location}).`;
  }

  if (!nextScheduleRow) {
    return NextResponse.json({ error: "Unsupported schedule action." }, { status: 400 });
  }

  let savedSchedule: Record<string, unknown> | null = null;
  if (payload.action === "propose" || payload.action === "propose_alternative") {
    const { data, error: upsErr } = await admin
      .from("handover_schedules")
      .upsert(nextScheduleRow, { onConflict: "request_id" })
      .select("*")
      .single();
    if (upsErr) {
      return NextResponse.json({ error: upsErr.message }, { status: 500 });
    }
    savedSchedule = data;
  } else {
    const { data, error: updErr } = await admin
      .from("handover_schedules")
      .update(nextScheduleRow)
      .eq("request_id", requestId)
      .select("*")
      .single();
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }
    savedSchedule = data;
  }

  await admin.from("notifications").insert({
    user_id: notifyUserId,
    type: notifyType,
    title: notifyTitle,
    body: notifyBody,
    link: `/requests/${requestId}`,
  });

  return NextResponse.json({ ok: true, schedule: savedSchedule });
}
