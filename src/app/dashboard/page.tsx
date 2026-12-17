import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  Megaphone,
  Plus,
  Repeat,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { formatRelativeDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [{ userId, profile }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();

  const [
    { data: summary },
    { data: trustRows },
    { data: announcements },
    { data: activeTxs },
    { data: myRequests },
    { data: notifications },
  ] = await Promise.all([
    supabase
      .from("student_activity_summary")
      .select("*")
      .eq("student_id", userId)
      .maybeSingle(),
    supabase.rpc("trust_summary", { p_user_id: userId }),
    supabase
      .from("announcements")
      .select("id, title, body, created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(2),
    supabase
      .from("transactions")
      .select("id, status, due_date, owner_id, borrower_id, resources(title)")
      .or(`owner_id.eq.${userId},borrower_id.eq.${userId}`)
      .in("status", ["active", "return_pending", "overdue"])
      .order("started_at", { ascending: false })
      .limit(5),
    supabase
      .from("borrow_requests")
      .select("id, status, requested_title, requested_days, created_at, resources:resources!borrow_requests_resource_id_fkey(title)")
      .eq("requester_id", userId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("notifications")
      .select("id, title, body, link, is_read, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(4),
  ]);

  const trust = Array.isArray(trustRows) ? trustRows[0] : trustRows;
  const completedCount = Number(trust?.completed_count ?? 0);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Announcements */}
        {announcements && announcements.length > 0 && (
          <div className="space-y-2">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="flex items-start gap-3 rounded-2xl border border-[#B9F12F]/35 bg-[#B9F12F]/10 px-4 py-3 text-sm"
              >
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#B9F12F]" />
                <div>
                  <p className="font-bold text-[#F2F0E9]">{a.title}</p>
                  <p className="text-xs text-[#F2F0E9]/80">{a.body}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Header & Quick Actions */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
              {profile.branch_code} · Year {profile.academic_year} · Sec {profile.section}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
              Welcome, {profile.full_name}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/requests/new"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Plus className="h-4 w-4" />
              Request a Resource
            </Link>
            <Link
              href="/my-listings/new"
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              <Plus className="h-4 w-4" />
              List Resource
            </Link>
            <Link
              href="/explore"
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              Explore Catalog
            </Link>
            <Link
              href="/my-requests"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              <Repeat className="h-4 w-4" />
              My Requests
            </Link>
          </div>
        </div>

        {/* Verification & Trust Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">My Listings</p>
            <p className="mt-2 text-3xl font-extrabold text-[#F2F0E9]">
              {summary?.listings_count ?? 0}
            </p>
            <Link
              href="/my-listings"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#B9F12F]"
            >
              Manage listings <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GlassCard>

          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Open Loans &amp; Exchanges</p>
            <p className="mt-2 text-3xl font-extrabold text-[#B9F12F]">
              {summary?.open_tx_count ?? 0}
            </p>
            <Link
              href="/my-requests?tab=active"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#B9F12F]"
            >
              View active <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GlassCard>

          <GlassCard className="p-5">
            <p className="text-xs text-[#F2F0E9]/60">Completed Shares</p>
            <p className="mt-2 text-3xl font-extrabold text-[#F2F0E9]">{completedCount}</p>
            <p className="mt-3 text-xs text-[#F2F0E9]/70">
              {completedCount === 0
                ? "New member"
                : trust?.on_time_return_rate !== null
                  ? `${trust.on_time_return_rate}% punctual returns`
                  : "Active peer sharer"}
            </p>
          </GlassCard>

          <GlassCard className="p-5 space-y-2.5">
            <p className="text-xs text-[#F2F0E9]/60">Verification Status</p>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#F2F0E9]/85">
                <CheckCircle2 className="h-4 w-4 text-[#B9F12F]" />
                Email Verified
              </span>
              <StatusPill status="verified" label="Verified" />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[#F2F0E9]/85">
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                College ID
              </span>
              <StatusPill
                status={profile.identity_verified ? "verified" : "pending"}
                label={profile.identity_verified ? "Verified" : "Not yet available"}
              />
            </div>
          </GlassCard>
        </div>

        {/* Active Loans + Recent Notifications */}
        <div className="grid gap-6 lg:grid-cols-12">
          <GlassCard className="lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#F2F0E9]">
                <Clock className="h-5 w-5 text-[#B9F12F]" />
                Active Loans &amp; Handovers
              </h2>
              <Link href="/my-requests" className="text-xs font-semibold text-[#B9F12F]">
                See all
              </Link>
            </div>

            {activeTxs && activeTxs.length > 0 ? (
              <div className="mt-4 space-y-3">
                {activeTxs.map((tx) => {
                  const resRel = Array.isArray(tx.resources) ? tx.resources[0] : tx.resources;
                  const roleLabel = tx.owner_id === userId ? "Lending" : "Borrowing";
                  return (
                    <Link
                      key={tx.id}
                      href="/my-requests?tab=active"
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/4 px-4 py-3 hover:border-[#B9F12F]/40"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F2F0E9]">
                          {resRel?.title ?? "Resource"}
                        </p>
                        <p className="mt-0.5 text-xs text-[#F2F0E9]/65">
                          {roleLabel}
                          {tx.due_date ? ` · Due ${tx.due_date}` : ""}
                        </p>
                      </div>
                      <StatusPill status={tx.status} />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-white/15 p-6 text-center text-xs text-[#F2F0E9]/60">
                No active loans right now.{" "}
                <Link href="/explore" className="font-semibold text-[#B9F12F]">
                  Browse campus resources
                </Link>{" "}
                or{" "}
                <Link href="/my-listings/new" className="font-semibold text-[#B9F12F]">
                  share an item
                </Link>
                .
              </div>
            )}
          </GlassCard>

          <GlassCard className="lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#F2F0E9]">
                <Bell className="h-5 w-5 text-[#B9F12F]" />
                Recent Notifications
              </h2>
              <Link href="/notifications" className="text-xs font-semibold text-[#B9F12F]">
                View all
              </Link>
            </div>

            {notifications && notifications.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.link || "/notifications"}
                    className="block rounded-2xl border border-white/10 bg-white/4 p-3.5 hover:border-[#B9F12F]/35"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#F2F0E9]">{n.title}</p>
                      {!n.is_read && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#B9F12F]" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#F2F0E9]/70 line-clamp-2">{n.body}</p>
                    <p className="mt-1.5 text-[11px] text-[#F2F0E9]/45">
                      {formatRelativeDate(n.created_at)}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-[#F2F0E9]/60">
                No notifications yet.
              </p>
            )}
          </GlassCard>
        </div>

        {/* My Borrowing Requests */}
        <GlassCard>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#F2F0E9]">
              <Repeat className="h-5 w-5 text-[#B9F12F]" />
              My Borrowing Requests
            </h2>
            <div className="flex items-center gap-3">
              <Link href="/requests/new" className="text-xs font-semibold text-[#B9F12F]">
                + Request a Resource
              </Link>
              <Link href="/my-requests?tab=sent" className="text-xs font-semibold text-[#F2F0E9]/70 hover:text-[#B9F12F]">
                See all
              </Link>
            </div>
          </div>

          {myRequests && myRequests.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myRequests.map((req) => {
                const resRel = Array.isArray(req.resources) ? req.resources[0] : req.resources;
                return (
                  <Link
                    key={req.id}
                    href={`/requests/${req.id}`}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/4 p-4 hover:border-[#B9F12F]/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#F2F0E9] line-clamp-1">
                        {req.requested_title || resRel?.title || "Requested Resource"}
                      </p>
                      <StatusPill status={req.status} />
                    </div>
                    <p className="mt-2 text-xs text-[#F2F0E9]/65">
                      {req.requested_days ? `${req.requested_days} day(s)` : "Flexible"} ·{" "}
                      {formatRelativeDate(req.created_at)}
                    </p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-white/15 p-5 text-center text-xs text-[#F2F0E9]/60">
              You haven&apos;t created any borrowing requests yet.{" "}
              <Link href="/requests/new" className="font-semibold text-[#B9F12F]">
                Request a Resource
              </Link>{" "}
              to notify campus peers.
            </div>
          )}
        </GlassCard>

        {/* Shortcut Navigation Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Link href="/borrow-lend" className="block">
            <GlassCard interactive className="flex items-center gap-3.5 p-5">
              <BookOpen className="h-5 w-5 text-[#B9F12F]" />
              <div>
                <p className="text-sm font-bold text-[#F2F0E9]">Borrow &amp; Lend Hub</p>
                <p className="text-xs text-[#F2F0E9]/65">Track requests and active returns</p>
              </div>
            </GlassCard>
          </Link>
          <Link href="/services" className="block">
            <GlassCard interactive className="flex items-center gap-3.5 p-5">
              <Sparkles className="h-5 w-5 text-[#B9F12F]" />
              <div>
                <p className="text-sm font-bold text-[#F2F0E9]">Student Services</p>
                <p className="text-xs text-[#F2F0E9]/65">Formatting, note prep &amp; peer help</p>
              </div>
            </GlassCard>
          </Link>
          <Link href="/profile" className="block">
            <GlassCard interactive className="flex items-center gap-3.5 p-5">
              <UserCheck className="h-5 w-5 text-[#B9F12F]" />
              <div>
                <p className="text-sm font-bold text-[#F2F0E9]">My Profile &amp; Privacy</p>
                <p className="text-xs text-[#F2F0E9]/65">Academic details &amp; review history</p>
              </div>
            </GlassCard>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
