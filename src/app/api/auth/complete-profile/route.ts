import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env, isSupabaseConfigured } from "@/lib/env";
import { completeProfileSchema, validateSrnFormat } from "@/lib/validators/auth";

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
  const parsed = completeProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const srnRegex = process.env.SRN_REGEX || env.srnRegex;
  if (!validateSrnFormat(d.srn, srnRegex)) {
    return NextResponse.json(
      { error: "Invalid SRN format.", fieldErrors: { srn: ["Invalid SRN format"] } },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existingSrn, error: srnError } = await admin
    .from("student_private")
    .select("student_id")
    .eq("srn", d.srn)
    .neq("student_id", user.id)
    .maybeSingle();

  if (srnError) {
    return NextResponse.json(
      { error: srnError.message || "Failed to verify SRN uniqueness." },
      { status: 500 }
    );
  }

  if (existingSrn) {
    return NextResponse.json(
      { error: "SRN is already registered to another student.", fieldErrors: { srn: ["Already registered"] } },
      { status: 409 }
    );
  }

  const { error: pErr } = await supabase.from("profiles").insert({
    id: user.id,
    full_name: d.fullName,
    personal_email: (user.email ?? "").toLowerCase(),
    college_email: d.collegeEmail || null,
    branch_id: d.branchId,
    academic_year: d.academicYear,
    section: d.section,
    class_number: d.classNumber,
  });

  if (pErr) {
    return NextResponse.json({ error: pErr.message }, { status: 400 });
  }

  const { error: spErr } = await supabase.from("student_private").insert({
    student_id: user.id,
    srn: d.srn,
    contact_number: d.contactNumber,
  });

  if (spErr) {
    return NextResponse.json({ error: spErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
}
