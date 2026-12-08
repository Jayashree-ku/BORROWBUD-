import { Shield } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { formatRelativeDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const [
    { data: stats },
    { count: openReports },
    { count: disputedTxs },
    { data: auditRows },
  ] = await Promise.all([
    supabase.from("campus_impact_stats").select("*").maybeSingle(),
    supabase
      .from("reports")
      .select("*", { count: "exact", head: true })
      .in("status", ["open", "under_review"]),
    supabase
      .from("transactions")
      .select("*", { count: "exact", head: true })
      .in("status", ["disputed", "overdue"]),
    supabase
      .from("admin_actions")
      .select("id, action_type, target_type, target_id, note, created_at, profiles(full_name)")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#B9F12F]/15 text-[#B9F12F]">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Admin Moderation Console</h1>
            <p className="text-xs text-[#F2F0E9]/65">
              Role-gated campus oversight. Every action is logged in `admin_actions`.
            </p>
          </div>
        </div>

        <AdminNav />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Active Students</p>
            <p className="mt-2 text-3xl font-extrabold text-[#F2F0E9]">
              {stats?.registered_students ?? 0}
            </p>
          </GlassCard>
          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Total Resources</p>
            <p className="mt-2 text-3xl font-extrabold text-[#F2F0E9]">
              {stats?.total_resources ?? 0}
            </p>
          </GlassCard>
          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Open Reports</p>
            <p className="mt-2 text-3xl font-extrabold text-amber-300">{openReports ?? 0}</p>
          </GlassCard>
          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Disputed / Overdue Loans</p>
            <p className="mt-2 text-3xl font-extrabold text-red-300">{disputedTxs ?? 0}</p>
          </GlassCard>
        </div>

        <GlassCard>
          <h2 className="text-lg font-bold text-[#F2F0E9]">Recent Admin Audit Log</h2>
          {auditRows && auditRows.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {auditRows.map((row) => {
                const admin = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
                return (
                  <div
                    key={row.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-white/4 px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <span className="font-bold text-[#B9F12F]">{row.action_type}</span>{" "}
                      <span className="text-[#F2F0E9]/70">
                        on {row.target_type} ({row.target_id.slice(0, 8)}...)
                      </span>
                      {row.note && (
                        <p className="mt-1 text-[#F2F0E9]/85">Note: {row.note}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[#F2F0E9]/60">
                      <StatusPill status="verified" label={admin?.full_name ?? "Admin"} />
                      <span>{formatRelativeDate(row.created_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#F2F0E9]/60">No admin actions recorded yet.</p>
          )}
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
}
