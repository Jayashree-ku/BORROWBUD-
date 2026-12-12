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
    const [
      { data: existingSrn, error: srnError },
      { data: existingEmail, error: emailError },
    ] = await Promise.all([
      admin.from("student_private").select("student_id").eq("srn", data.srn).maybeSingle(),
      admin
        .from("profiles")
        .select("id")
        .eq("personal_email", data.personalEmail)
        .maybeSingle(),
    ]);

    if (srnError || emailError) {
      return NextResponse.json(
        { error: srnError?.message || emailError?.message || "Database check failed." },
        { status: 500 }
      );
    }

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
      if (signUpError.status === 429) {
        return NextResponse.json(
          { error: "Too many signup or verification email requests. Please wait a minute and try again." },
          { status: 429 }
        );
      }
      if (signUpError.status && signUpError.status >= 500) {
        return NextResponse.json(
          {
            error:
              "Verification email delivery is taking longer than expected. Please wait a moment and check your inbox, or try Resend OTP.",
          },
          { status: 504 }
        );
      }
      return NextResponse.json({ error: signUpError.message }, { status: signUpError.status || 400 });
    }

    // Supabase returns an empty identities array instead of an error when email is already registered & confirmed
    if (authData.user && Array.isArray(authData.user.identities) && authData.user.identities.length === 0) {
      return NextResponse.json(
        {
          error: "An account with this personal email already exists. Please sign in instead.",
          fieldErrors: { personalEmail: ["Email already registered"] },
        },
        { status: 409 }
      );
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
