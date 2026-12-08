import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { otpVerifySchema } from "@/lib/validators/auth";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured yet." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action as "verify" | "resend" | undefined;
  const supabase = await createServerSupabaseClient();

  if (action === "resend") {
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Email address is required." }, { status: 400 });
    }
    const rl = checkRateLimit(`otp-resend:${email}`, 1, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rl.retryAfterSeconds}s before requesting another code.` },
        { status: 429 }
      );
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "A fresh 6-digit OTP has been sent." });
  }

  const parsed = otpVerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and 6-digit numeric OTP." }, { status: 400 });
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
    return NextResponse.json(
      { error: error.message || "Invalid or expired OTP code. Please check or resend." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    userId: data.user?.id ?? null,
    redirectTo: "/dashboard",
  });
}
