import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env, isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { registerSchema, validateSrnFormat } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured yet. Follow SETUP_GUIDE.md to add environment variables." },
      { status: 503 }
    );
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many registration attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const srnRegex = process.env.SRN_REGEX || env.srnRegex;
  if (!validateSrnFormat(data.srn, srnRegex)) {
    return NextResponse.json(
      {
        error: "Validation failed",
        fieldErrors: { srn: ["SRN does not match the configured university format."] },
      },
      { status: 400 }
    );
  }

  const allowedDomain = (process.env.ALLOWED_COLLEGE_EMAIL_DOMAIN || "").trim().toLowerCase();
  if (allowedDomain && data.collegeEmail) {
    const emailDomain = data.collegeEmail.split("@")[1]?.toLowerCase() ?? "";
    if (emailDomain !== allowedDomain) {
      return NextResponse.json(
        {
          error: "Validation failed",
          fieldErrors: {
            collegeEmail: [`College email must belong to @${allowedDomain}`],
          },
        },
        { status: 400 }
      );
    }
  }

  try {
    const admin = createAdminClient();
    const [{ data: existingSrn }, { data: existingEmail }] = await Promise.all([
      admin.from("student_private").select("student_id").eq("srn", data.srn).maybeSingle(),
      admin
        .from("profiles")
        .select("id")
        .eq("personal_email", data.personalEmail)
        .maybeSingle(),
    ]);

    if (existingSrn) {
      return NextResponse.json(
        { error: "This SRN is already registered.", fieldErrors: { srn: ["SRN already in use"] } },
        { status: 409 }
      );
    }
    if (existingEmail) {
      return NextResponse.json(
        {
          error: "An account with this personal email already exists.",
          fieldErrors: { personalEmail: ["Email already registered"] },
        },
        { status: 409 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data: authData, error: signUpError } = await supabase.auth.signUp({
      email: data.personalEmail,
      password: data.password,
      options: {
        emailRedirectTo: `${env.siteUrl}/auth/callback`,
        data: {
          full_name: data.fullName,
          personal_email: data.personalEmail,
          college_email: data.collegeEmail || null,
          branch_id: String(data.branchId),
          academic_year: String(data.academicYear),
          section: data.section,
          class_number: data.classNumber,
          srn: data.srn,
          contact_number: data.contactNumber,
        },
      },
    });

    if (signUpError) {
      return NextResponse.json({ error: signUpError.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      email: data.personalEmail,
      needsOtp: !authData.session,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
