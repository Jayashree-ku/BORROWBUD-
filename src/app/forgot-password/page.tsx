"use client";

import * as React from "react";
import Link from "next/link";
import { Mail, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { env, isSupabaseConfigured } from "@/lib/env";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      toast.error("Supabase is not configured yet.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${env.siteUrl}/reset-password`,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setSent(true);
      toast.success("Password reset link sent to your email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F2F0E9]">Reset Password</h2>
          <p className="mt-1.5 text-sm text-[#F2F0E9]/70">
            Enter your personal email address to receive a secure password reset link.
          </p>
        </div>

        {sent ? (
          <div className="rounded-2xl border border-[#B9F12F]/35 bg-[#B9F12F]/10 p-5 text-sm text-[#F2F0E9]">
            Check <span className="font-semibold text-[#B9F12F]">{email}</span> for the
            password reset link.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Personal Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              leadingIcon={<Mail className="h-4 w-4" />}
            />
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Send Reset Link
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        )}

        <Link href="/login" className="inline-block text-xs text-[#B9F12F] hover:underline">
          Back to Login
        </Link>
      </div>
    </AuthShell>
  );
}
