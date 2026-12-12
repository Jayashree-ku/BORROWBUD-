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
  bannerMessage,
}: {
  defaultTab: "login" | "register";
  branches: BranchRow[];
  bannerError?: string;
  bannerMessage?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"login" | "register">(defaultTab);
  const [showCollegeEmail, setShowCollegeEmail] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [oauthError, setOauthError] = React.useState("");
  const loginInFlightRef = React.useRef(false);
  const registerInFlightRef = React.useRef(false);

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
    if (loginInFlightRef.current) return;
    loginInFlightRef.current = true;
    try {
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
    } catch {
      toast.error("Network error while signing in. Please try again.");
    } finally {
      loginInFlightRef.current = false;
    }
  }

  async function onRegisterSubmit(values: RegisterInput) {
    if (registerInFlightRef.current) return;
    registerInFlightRef.current = true;
    try {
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
        router.push(`/verify-email?email=${encodeURIComponent(values.personalEmail)}&sent=1`);
      } else {
        router.push("/dashboard");
      }
    } catch {
      toast.error("Network error while creating account. Please try again.");
    } finally {
      registerInFlightRef.current = false;
    }
  }

  async function handleGoogleSignIn() {
    setOauthError("");
    if (!isSupabaseConfigured()) {
      const msg = "Supabase is not configured yet. Follow SETUP_GUIDE.md.";
      setOauthError(msg);
      toast.error(msg);
      return;
    }
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const redirectOrigin =
        typeof window !== "undefined" ? window.location.origin : env.siteUrl;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${redirectOrigin}/auth/callback`,
        },
      });
      if (error) {
        setOauthError(error.message);
        toast.error(error.message);
        setGoogleLoading(false);
      }
    } catch {
      const msg = "Unable to connect to Google Sign-In. Please try again.";
      setOauthError(msg);
      toast.error(msg);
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

      {(bannerError || oauthError) && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs text-amber-200"
        >
          {oauthError
            ? oauthError
            : bannerError === "suspended"
              ? "Your account is currently suspended. Contact campus moderation."
              : bannerError === "unconfigured"
                ? "Supabase environment variables are not configured yet. See SETUP_GUIDE.md to connect your project."
                : bannerError === "profile_lookup_failed"
                  ? "Signed in, but failed to load your student profile. Please try again."
                  : bannerError === "oauth_error" && bannerMessage
                    ? bannerMessage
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
            {loginForm.formState.isSubmitting ? "Signing in..." : "Sign In"}
            {!loginForm.formState.isSubmitting && <ArrowRight className="h-4 w-4" />}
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
            {registerForm.formState.isSubmitting ? "Sending verification code..." : "Create Account"}
            {!registerForm.formState.isSubmitting && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>
      )}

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
        {!googleLoading && (
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
        )}
        {googleLoading ? "Redirecting to Google..." : "Continue with Google"}
      </Button>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#F2F0E9]/55">
        <ShieldCheck className="h-3.5 w-3.5 text-[#B9F12F]" />
        Your SRN and phone number are encrypted &amp; isolated from public listings.
      </p>
    </div>
  );
}
