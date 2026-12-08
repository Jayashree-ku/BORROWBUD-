import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminReportsClient } from "@/components/admin/admin-reports-client";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("reports")
    .select("id, target_type, target_resource_id, target_user_id, transaction_id, reason, details, status, resolution_note, created_at, profiles!reports_reporter_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  const reports = (data ?? []).map((r) => {
    const rep = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    return {
      id: r.id,
      targetType: r.target_type,
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNote: r.resolution_note,
      reporterName: rep?.full_name ?? "Student",
      createdAt: r.created_at,
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Reports Queue</h1>
        <AdminNav />
        <AdminReportsClient reports={reports} />
      </main>
      <Footer />
    </div>
  );
}
