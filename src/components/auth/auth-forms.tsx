"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Hash,
  IdCard,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput, PasswordStrengthMeter } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs } from "@/components/ui/tabs";
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@/lib/validators/auth";
import { createClient } from "@/lib/supabase/client";
import { env, isSupabaseConfigured } from "@/lib/env";
import type { BranchRow } from "@/types/database";

export function AuthForms({
  defaultTab,
  branches,
  bannerError,
}: {
  defaultTab: "login" | "register";
  branches: BranchRow[];
  bannerError?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"login" | "register">(defaultTab);
  const [showCollegeEmail, setShowCollegeEmail] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: {
      fullName: "",
      personalEmail: "",
      collegeEmail: "",
      password: "",
      confirmPassword: "",
      srn: "",
      branchId: branches[0]?.id ?? 1,
      academicYear: 1,
      section: "",
      classNumber: "",
      contactNumber: "",
      acceptTerms: undefined as unknown as true,
    },
  });

  const watchedPassword = registerForm.watch("password");

  function handleTabChange(next: string) {
    const target = next === "register" ? "register" : "login";
    setTab(target);
    router.replace(target === "register" ? "/register" : "/login");
  }

  async function onLoginSubmit(values: LoginInput) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.needsVerification) {
        toast.info(data.error);
        router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
        return;
      }
      toast.error(data.error || "Sign in failed.");
      return;
    }
    toast.success("Welcome back to BORROWBUD!");
    router.push(data.redirectTo || "/dashboard");
    router.refresh();
  }

  async function onRegisterSubmit(values: RegisterInput) {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.fieldErrors) {
        for (const [field, errs] of Object.entries(data.fieldErrors)) {
          const msg = Array.isArray(errs) ? errs[0] : String(errs);
          if (msg) {
            registerForm.setError(field as keyof RegisterInput, { message: msg });
          }
        }
      }
      toast.error(data.error || "Registration failed.");
      return;
    }

    toast.success("Verification code sent to your personal email!");
    if (data.needsOtp) {
      router.push(`/verify-email?email=${encodeURIComponent(values.personalEmail)}`);
    } else {
      router.push("/dashboard");
    }
  }

  async function handleGoogleSignIn() {
    if (!isSupabaseConfigured()) {
      toast.error("Supabase is not configured yet. Follow SETUP_GUIDE.md.");
      return;
    }
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${env.siteUrl}/auth/callback`,
        },
      });
      if (error) toast.error(error.message);
    } finally {
      setGoogleLoading(false);
    }
  }

  const branchOptions = branches.map((b) => ({
    value: String(b.id),
    label: `${b.code} — ${b.name}`,
  }));

  const yearOptions = [
    { value: "1", label: "1st Year" },
    { value: "2", label: "2nd Year" },
    { value: "3", label: "3rd Year" },
    { value: "4", label: "4th Year" },
    { value: "5", label: "5th Year" },
  ];

  return (
    <div className="space-y-6">
      <Tabs
        tabs={[
          { id: "login", label: "Login" },
          { id: "register", label: "Sign Up" },
        ]}
        activeTab={tab}
        onChange={handleTabChange}
      />

      {bannerError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-amber-200"
        >
          {bannerError === "suspended"
            ? "Your account is currently suspended. Contact campus moderation."
            : bannerError === "unconfigured"
              ? "Supabase environment variables are not configured yet. See SETUP_GUIDE.md to connect your project."
              : "Authentication could not be completed. Please try again."}
        </div>
      )}

      {tab === "login" ? (
        <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
          <Input
            label="Personal Email Address"
            type="email"
            required
            placeholder="you@example.com"
            leadingIcon={<Mail className="h-4 w-4" />}
            error={loginForm.formState.errors.email?.message}
            {...loginForm.register("email")}
          />

          <PasswordInput
            label="Password"
            required
            placeholder="Enter your password"
            error={loginForm.formState.errors.password?.message}
            {...loginForm.register("password")}
          />

          <div className="flex items-center justify-between text-xs">
            <Link
              href="/verify-email"
              className="text-[#F2F0E9]/70 hover:text-[#B9F12F] underline-offset-4 hover:underline"
            >
              Verify OTP code
            </Link>
            <Link
              href="/forgot-password"
              className="font-medium text-[#B9F12F] hover:underline underline-offset-4"
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={loginForm.formState.isSubmitting}
          >
            Sign In
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              required
              placeholder="Aarav Sharma"
              leadingIcon={<User className="h-4 w-4" />}
              error={registerForm.formState.errors.fullName?.message}
              {...registerForm.register("fullName")}
            />
            <Input
              label="Personal Email Address"
              type="email"
              required
              placeholder="aarav@gmail.com"
              hint="6-digit OTP is sent to this email"
              leadingIcon={<Mail className="h-4 w-4" />}
              error={registerForm.formState.errors.personalEmail?.message}
              {...registerForm.register("personalEmail")}
            />

            <PasswordInput
              label="Password"
              required
              placeholder="Min 8 chars, A-Z, a-z, 0-9"
              error={registerForm.formState.errors.password?.message}
              {...registerForm.register("password")}
            />
            <PasswordInput
              label="Confirm Password"
              required
              placeholder="Re-enter password"
              error={registerForm.formState.errors.confirmPassword?.message}
              {...registerForm.register("confirmPassword")}
            />

            <Input
              label="SRN (Student Registration Number)"
              required
              placeholder="e.g. SNPSU23CS012"
              leadingIcon={<IdCard className="h-4 w-4" />}
              error={registerForm.formState.errors.srn?.message}
              {...registerForm.register("srn")}
            />
            <Select
              label="Branch"
              required
              options={branchOptions}
              error={registerForm.formState.errors.branchId?.message}
              {...registerForm.register("branchId")}
            />

            <Select
              label="Academic Year"
              required
              options={yearOptions}
              error={registerForm.formState.errors.academicYear?.message}
              {...registerForm.register("academicYear")}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Section"
                required
                placeholder="A"
                error={registerForm.formState.errors.section?.message}
                {...registerForm.register("section")}
              />
              <Input
                label="Class Number"
                required
                placeholder="15"
                leadingIcon={<Hash className="h-3.5 w-3.5" />}
                error={registerForm.formState.errors.classNumber?.message}
                {...registerForm.register("classNumber")}
              />
            </div>

            <div className="sm:col-span-2">
              <Input
                label="Contact Number"
                type="tel"
                required
                placeholder="+919876543210"
                hint="Hidden by default; shared only with mutual consent on active loans."
                leadingIcon={<Phone className="h-4 w-4" />}
                error={registerForm.formState.errors.contactNumber?.message}
                {...registerForm.register("contactNumber")}
              />
            </div>
          </div>

          {/* Collapsible Optional College Email */}
          <div className="rounded-xl border border-white/10 bg-white/3 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setShowCollegeEmail((v) => !v)}
              className="bb-focus-ring flex w-full items-center justify-between text-xs font-medium text-[#F2F0E9]/80 cursor-pointer"
            >
              <span>College Email (optional)</span>
              {showCollegeEmail ? (
                <ChevronUp className="h-4 w-4 text-[#B9F12F]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#B9F12F]" />
              )}
            </button>
            {showCollegeEmail && (
              <div className="mt-3">
                <Input
                  label="College Email Address (Optional)"
                  type="email"
                  placeholder="student@snpsu.edu.in"
                  leadingIcon={<Mail className="h-4 w-4" />}
                  error={registerForm.formState.errors.collegeEmail?.message}
                  {...registerForm.register("collegeEmail")}
                />
              </div>
            )}
          </div>

          <PasswordStrengthMeter password={watchedPassword || ""} />

          <Checkbox
            label={
              <span>
                I agree to the{" "}
                <Link href="/terms" className="text-[#B9F12F] underline">
                  Terms of Use
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="text-[#B9F12F] underline">
                  Privacy Policy
                </Link>
                .
              </span>
            }
            error={registerForm.formState.errors.acceptTerms?.message}
            {...registerForm.register("acceptTerms")}
          />

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={registerForm.formState.isSubmitting}
          >
            Create Account
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      )}

      {env.enableGoogleAuth && (
        <>
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/12" />
            <span className="mx-3 text-xs text-[#F2F0E9]/50">or continue with</span>
            <div className="flex-grow border-t border-white/12" />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            loading={googleLoading}
            onClick={handleGoogleSignIn}
          >
            Continue with Google
          </Button>
        </>
      )}

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#F2F0E9]/55">
        <ShieldCheck className="h-3.5 w-3.5 text-[#B9F12F]" />
        Your SRN and phone number are encrypted &amp; isolated from public listings.
      </p>
    </div>
  );
}
