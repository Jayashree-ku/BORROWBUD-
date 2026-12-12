"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Mail, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function VerifyEmailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = React.useState(searchParams.get("email") ?? "");
  const [digits, setDigits] = React.useState<string[]>(["", "", "", "", "", ""]);
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(() => (searchParams.get("sent") === "1" ? 60 : 0));
  const [errorMsg, setErrorMsg] = React.useState("");
  const [alreadyVerified, setAlreadyVerified] = React.useState(false);
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    // Handle multi-digit paste or fast typing
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      setDigits((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          if (index + offset < 6) next[index + offset] = ch;
        });
        return next;
      });
      const focusIdx = Math.min(5, index + chars.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!text) return;
    e.preventDefault();
    const padded = Array.from({ length: 6 }, (_, i) => text[i] ?? "");
    setDigits(padded);
    const focusIdx = Math.min(5, text.length);
    inputRefs.current[focusIdx]?.focus();
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg("");
    setAlreadyVerified(false);
    const token = digits.join("");
    if (token.length !== 6) {
      setErrorMsg("Please enter all 6 digits of your verification code.");
      return;
    }
    if (!email.trim()) {
      setErrorMsg("Enter your registered personal email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email: email.trim(), token }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.alreadyVerified) setAlreadyVerified(true);
        setErrorMsg(data.error || "Invalid or expired code.");
        toast.error(data.error || "Verification failed");
        return;
      }
      toast.success("Email verified! Welcome to BORROWBUD.");
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Network error while verifying OTP. Please try again.");
      toast.error("Network error while verifying OTP.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0 || !email.trim()) return;
    setResending(true);
    setErrorMsg("");
    setAlreadyVerified(false);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.alreadyVerified) setAlreadyVerified(true);
        setErrorMsg(data.error || "Could not resend OTP.");
        toast.error(data.error || "Resend failed");
        return;
      }
      toast.success(data.message || "Fresh 6-digit OTP sent to your inbox.");
      setCooldown(60);
    } catch {
      setErrorMsg("Network error while resending OTP. Please try again.");
      toast.error("Network error while resending OTP.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#F2F0E9]">Verify Your Email</h2>
        <p className="mt-1.5 text-sm text-[#F2F0E9]/70">
          Enter the 6-digit OTP sent to your personal email address.
        </p>
      </div>

      <form onSubmit={handleVerify} className="space-y-5">
        <Input
          label="Personal Email Address"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          leadingIcon={<Mail className="h-4 w-4" />}
        />

        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#F2F0E9]/85">
            6-Digit Verification Code <span className="text-[#B9F12F]">*</span>
          </label>
          <div className="grid grid-cols-6 gap-2 sm:gap-3">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                aria-label={`OTP digit ${idx + 1}`}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className="bb-focus-ring h-13 w-full rounded-xl border border-white/18 bg-[#04141F]/80 text-center font-mono text-xl font-bold text-[#B9F12F] focus:border-[#B9F12F]"
              />
            ))}
          </div>
        </div>

        {errorMsg && (
          <div role="alert" aria-live="polite" className="space-y-2 text-xs text-red-300">
            <p>{errorMsg}</p>
            {alreadyVerified && (
              <Link
                href="/login"
                className="inline-block font-semibold text-[#B9F12F] underline underline-offset-4"
              >
                Go to Login →
              </Link>
            )}
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {submitting ? "Verifying code..." : "Verify & Continue"}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={cooldown > 0 || submitting || !email.trim()}
          loading={resending}
          onClick={handleResend}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {resending
            ? "Sending code..."
            : cooldown > 0
              ? `Resend OTP in ${cooldown}s`
              : "Resend OTP"}
        </Button>
        <Link href="/login" className="text-[#F2F0E9]/70 hover:text-[#B9F12F]">
          Back to Login
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthShell>
      <React.Suspense fallback={<div className="text-sm text-[#F2F0E9]/70">Loading verification form...</div>}>
        <VerifyEmailInner />
      </React.Suspense>
    </AuthShell>
  );
}
