import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getBranches } from "@/lib/queries/lookups";
import { AuthShell } from "@/components/auth/auth-shell";
import { CompleteProfileForm } from "@/components/auth/complete-profile-form";

export const dynamic = "force-dynamic";

export default async function CompleteProfilePage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) redirect("/dashboard");

  const branches = await getBranches();

  return (
    <AuthShell>
      <CompleteProfileForm
        defaultName={String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "")}
        email={user.email ?? ""}
        branches={branches}
      />
    </AuthShell>
  );
}
