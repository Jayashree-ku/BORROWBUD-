import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_student_status"),
    studentId: z.string().uuid(),
    status: z.enum(["active", "suspended"]),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("toggle_identity_verified"),
    studentId: z.string().uuid(),
    identityVerified: z.boolean(),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("moderate_resource"),
    resourceId: z.string().uuid(),
    status: z.enum(["available", "suspended", "removed"]),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("update_report"),
    reportId: z.string().uuid(),
    status: z.enum(["under_review", "resolved", "dismissed"]),
    resolutionNote: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("update_dispute_tx"),
    txId: z.string().uuid(),
    status: z.enum(["disputed", "completed", "cancelled"]),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("create_announcement"),
    title: z.string().trim().min(3).max(140),
    body: z.string().trim().min(3).max(2000),
  }),
  z.object({
    action: z.literal("toggle_announcement"),
    announcementId: z.string().uuid(),
    isActive: z.boolean(),
  }),
]);

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (!callerProfile || callerProfile.role !== "admin" || callerProfile.status !== "active") {
    return NextResponse.json({ error: "Forbidden: Admin role required" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const payload = parsed.data;

  switch (payload.action) {
    case "toggle_student_status": {
      const { error } = await supabase
        .from("profiles")
        .update({ status: payload.status })
        .eq("id", payload.studentId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: `student_${payload.status}`,
        target_type: "profile",
        target_id: payload.studentId,
        note: payload.note || null,
      });
      return NextResponse.json({ ok: true });
    }

    case "toggle_identity_verified": {
      const { error } = await supabase
        .from("profiles")
        .update({ identity_verified: payload.identityVerified })
        .eq("id", payload.studentId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: payload.identityVerified ? "id_verified_grant" : "id_verified_revoke",
        target_type: "profile",
        target_id: payload.studentId,
        note: payload.note || null,
      });
      return NextResponse.json({ ok: true });
    }

    case "moderate_resource": {
      const { error } = await supabase
        .from("resources")
        .update({ status: payload.status })
        .eq("id", payload.resourceId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: `resource_${payload.status}`,
        target_type: "resource",
        target_id: payload.resourceId,
        note: payload.note || null,
      });
      return NextResponse.json({ ok: true });
    }

    case "update_report": {
      const updateFields: Record<string, unknown> = {
        status: payload.status,
        assigned_admin_id: user.id,
      };
      if (payload.status === "resolved" || payload.status === "dismissed") {
        updateFields.resolved_by = user.id;
        updateFields.resolved_at = new Date().toISOString();
        updateFields.resolution_note = payload.resolutionNote || null;
      }
      const { error } = await supabase
        .from("reports")
        .update(updateFields)
        .eq("id", payload.reportId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: `report_${payload.status}`,
        target_type: "report",
        target_id: payload.reportId,
        note: payload.resolutionNote || null,
      });
      return NextResponse.json({ ok: true });
    }

    case "update_dispute_tx": {
      const updateFields: Record<string, unknown> = { status: payload.status };
      if (payload.status === "completed") {
        updateFields.completed_at = new Date().toISOString();
      }
      const { error } = await supabase
        .from("transactions")
        .update(updateFields)
        .eq("id", payload.txId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: `tx_${payload.status}`,
        target_type: "transaction",
        target_id: payload.txId,
        note: payload.note || null,
      });
      return NextResponse.json({ ok: true });
    }

    case "create_announcement": {
      const { data: ann, error } = await supabase
        .from("announcements")
        .insert({
          author_id: user.id,
          title: payload.title,
          body: payload.body,
          is_active: true,
        })
        .select("id")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: "announcement_created",
        target_type: "announcement",
        target_id: ann.id,
        note: payload.title,
      });
      return NextResponse.json({ ok: true, id: ann.id });
    }

    case "toggle_announcement": {
      const { error } = await supabase
        .from("announcements")
        .update({ is_active: payload.isActive })
        .eq("id", payload.announcementId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await supabase.from("admin_actions").insert({
        admin_id: user.id,
        action_type: payload.isActive ? "announcement_enabled" : "announcement_disabled",
        target_type: "announcement",
        target_id: payload.announcementId,
      });
      return NextResponse.json({ ok: true });
    }
  }
}
