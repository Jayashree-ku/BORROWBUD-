import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { otpVerifySchema } from "@/lib/validators/auth";

const resendEmailSchema = z.string().trim().toLowerCase().email("Enter a valid personal email address.");

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured yet." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action as "verify" | "resend" | undefined;
  const supabase = await createServerSupabaseClient();
  const admin = createAdminClient();

  if (action === "resend") {
    const emailParsed = resendEmailSchema.safeParse(body?.email);
    if (!emailParsed.success) {
      return NextResponse.json(
        { error: emailParsed.error.issues[0]?.message || "Valid email address is required." },
        { status: 400 }
      );
    }
    const email = emailParsed.data;

    const rl = checkRateLimit(`otp-resend:${email}`, 1, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rl.retryAfterSeconds}s before requesting another code.` },
        { status: 429 }
      );
    }

    // Check if account is already verified before calling GoTrue resend (which returns 200 silently)
    const { data: existingProfile, error: profileErr } = await admin
      .from("profiles")
      .select("id, status")
      .eq("personal_email", email)
      .maybeSingle();

    if (profileErr) {
      return NextResponse.json(
        { error: profileErr.message || "Database lookup failed." },
        { status: 500 }
      );
    }

    if (existingProfile) {
      if (existingProfile.status === "suspended") {
        return NextResponse.json(
          { error: "Your account has been suspended by a campus administrator." },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          error: "This email is already verified. Please sign in with your password.",
          alreadyVerified: true,
        },
        { status: 409 }
      );
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    if (error) {
      if (error.status === 429) {
        return NextResponse.json(
          { error: "Too many verification emails sent. Please wait a minute before trying again." },
          { status: 429 }
        );
      }
      if (error.status && error.status >= 500) {
        return NextResponse.json(
          {
            error:
              "Email delivery is taking longer than expected. Please wait a moment before requesting another code.",
          },
          { status: 504 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: "If your signup is pending confirmation, a fresh 6-digit OTP has been sent.",
    });
  }

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email and 6-digit numeric OTP." },
      { status: 400 }
    );
  }

  const rl = checkRateLimit(`otp-verify:${parsed.data.email}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many OTP attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: "signup",
  });

  if (error) {
    // Check if the user already confirmed via an earlier code or link
    const { data: existingProfile, error: profileErr } = await admin
      .from("profiles")
      .select("id, status")
      .eq("personal_email", parsed.data.email)
      .maybeSingle();

    if (profileErr) {
      return NextResponse.json(
        { error: profileErr.message || "Database check failed during verification." },
        { status: 500 }
      );
    }

    if (existingProfile) {
      return NextResponse.json(
        {
          error: "This email is already verified. Please sign in on the Login page.",
          alreadyVerified: true,
        },
        { status: 409 }
      );
    }

    const msg = error.message?.toLowerCase() ?? "";
    const isExpired = msg.includes("expired") || error.code === "otp_expired";
    return NextResponse.json(
      {
        error: isExpired
          ? "This 6-digit code has expired or is invalid. Click Resend OTP to receive a new code."
          : error.message || "Invalid verification code. Please check and try again.",
      },
      { status: error.status === 429 ? 429 : 400 }
    );
  }

  let redirectTo = "/dashboard";
  if (data.user) {
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("id, status")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileErr) {
      return NextResponse.json(
        { error: profileErr.message || "Verified email, but failed to load student profile." },
        { status: 500 }
      );
    }

    if (profile?.status === "suspended") {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Your account has been suspended by a campus administrator." },
        { status: 403 }
      );
    }

    if (!profile) {
      redirectTo = "/complete-profile";
    }
  }

  return NextResponse.json({
    ok: true,
    userId: data.user?.id ?? null,
    redirectTo,
  });
}
