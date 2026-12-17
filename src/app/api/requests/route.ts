import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

const createRequestSchema = z.object({
  resourceId: z.string().uuid().optional().or(z.literal("")),
  resourceName: z.string().trim().min(3, "Resource name must be at least 3 characters").max(120),
  categoryId: z.coerce.number().int().positive().optional(),
  description: z.string().trim().min(5, "Description is required").max(400),
  reason: z.string().trim().min(3, "Reason is required").max(200),
  requiredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid required date"),
});

function computeRequestedDays(requiredDate: string): number {
  const target = new Date(`${requiredDate}T00:00:00Z`).getTime();
  const now = Date.now();
  const diffDays = Math.ceil((target - now) / 86_400_000);
  return Math.max(1, Math.min(90, Number.isFinite(diffDays) ? diffDays : 7));
}

export async function POST(request: Request) {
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
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const requestedDays = computeRequestedDays(d.requiredDate);
  const formattedMessage = `Reason: ${d.reason}\nNeeded by: ${d.requiredDate}\n${d.description}`.slice(
    0,
    500
  );

  if (d.resourceId) {
    const { data: reqRow, error: reqErr } = await supabase
      .from("borrow_requests")
      .insert({
        resource_id: d.resourceId,
        requester_id: user.id,
        description: d.description,
        reason: d.reason,
        required_date: d.requiredDate,
        message: formattedMessage,
        requested_days: requestedDays,
      })
      .select("id")
      .single();

    if (reqErr) {
      return NextResponse.json({ error: reqErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      kind: "borrow_request",
      requestId: reqRow.id,
      redirectTo: `/requests/${reqRow.id}`,
    });
  }

  // Non-catalog resource request: insert directly into borrow_requests (resource_id = null)
  // so it appears on /campus-requests and triggers Campus Alerts, NEVER as a catalog listing.
  const { data: reqRow, error: reqErr } = await supabase
    .from("borrow_requests")
    .insert({
      resource_id: null,
      requester_id: user.id,
      requested_title: d.resourceName,
      category_id: d.categoryId ?? 8,
      description: d.description,
      reason: d.reason,
      required_date: d.requiredDate,
      message: formattedMessage,
      requested_days: requestedDays,
    })
    .select("id")
    .single();

  if (reqErr) {
    return NextResponse.json({ error: reqErr.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    kind: "campus_request",
    requestId: reqRow.id,
    redirectTo: `/requests/${reqRow.id}`,
  });
}
