import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { ProfileRow } from "@/types/database";

export interface AuthenticatedStudent {
  userId: string;
  emailConfirmedAt: string | null;
  profile: ProfileRow & { branch_code?: string; branch_name?: string };
}

export async function requireVerifiedStudent(): Promise<AuthenticatedStudent> {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=unconfigured");
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  if (!user.email_confirmed_at) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email ?? "")}`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*, branches(code, name)")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) redirect("/complete-profile");
  if (profile.status === "suspended") {
    await supabase.auth.signOut();
    redirect("/login?error=suspended");
  }

  const branchRel = Array.isArray(profile.branches) ? profile.branches[0] : profile.branches;

  return {
    userId: user.id,
    emailConfirmedAt: user.email_confirmed_at,
    profile: {
      ...profile,
      branch_code: branchRel?.code ?? "",
      branch_name: branchRel?.name ?? "",
    },
  };
}

export async function requireAdmin(): Promise<AuthenticatedStudent> {
  const auth = await requireVerifiedStudent();
  if (auth.profile.role !== "admin") {
    redirect("/dashboard");
  }
  return auth;
}
