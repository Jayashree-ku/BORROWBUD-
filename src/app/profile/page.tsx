import Link from "next/link";
import { CheckCircle2, Edit3, Lock, ShieldAlert, Star } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { Avatar } from "@/components/ui/avatar";
import { StatusPill } from "@/components/ui/status-pill";
import { RatingStars } from "@/components/ui/rating-stars";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { formatRelativeDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const [{ userId, profile }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();

  const [{ data: priv }, { data: trustRows }, { data: history }, { data: reviews }] =
    await Promise.all([
      supabase
        .from("student_private")
        .select("srn, contact_number")
        .eq("student_id", userId)
        .maybeSingle(),
      supabase.rpc("trust_summary", { p_user_id: userId }),
      supabase
        .from("transactions")
        .select("id, status, started_at, completed_at, owner_id, resources(title, sharing_type)")
        .or(`owner_id.eq.${userId},borrower_id.eq.${userId}`)
        .order("started_at", { ascending: false })
        .limit(10),
      supabase
        .from("reviews")
        .select("id, rating, comment, created_at, reviewer:public_profiles!reviews_reviewer_id_fkey(full_name)")
        .eq("reviewee_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const trust = Array.isArray(trustRows) ? trustRows[0] : trustRows;
  const completedCount = Number(trust?.completed_count ?? 0);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <GlassCard className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Avatar name={profile.full_name} src={profile.avatar_url} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold text-[#F2F0E9]">{profile.full_name}</h1>
                <StatusPill status={profile.role} />
              </div>
              <p className="mt-1 text-sm text-[#F2F0E9]/75">
                {profile.branch_name} ({profile.branch_code}) · Year {profile.academic_year} · Section{" "}
                {profile.section} · Class #{profile.class_number}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9F12F]/40 bg-[#B9F12F]/10 px-3 py-1 text-xs font-semibold text-[#B9F12F]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Email Verified
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#F2F0E9]/80">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                  ID Verification:{" "}
                  {profile.identity_verified ? "Verified" : "Not yet available"}
                </span>
              </div>
            </div>
          </div>

          <Link
            href="/profile/edit"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <Edit3 className="h-4 w-4" />
            Edit Profile
          </Link>
        </GlassCard>

        {/* Private Details (Only Owner Sees This) + Trust Summary */}
        <div className="grid gap-6 md:grid-cols-2">
          <GlassCard>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
              <Lock className="h-4 w-4 text-[#B9F12F]" />
              Private Account Details (Visible Only to You)
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-white/8 pb-2">
                <dt className="text-[#F2F0E9]/60">SRN</dt>
                <dd className="font-mono font-semibold text-[#B9F12F]">
                  {priv?.srn ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-white/8 pb-2">
                <dt className="text-[#F2F0E9]/60">Personal Email</dt>
                <dd className="text-[#F2F0E9]">{profile.personal_email}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-white/8 pb-2">
                <dt className="text-[#F2F0E9]/60">College Email</dt>
                <dd className="text-[#F2F0E9]">{profile.college_email || "Not provided"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#F2F0E9]/60">Contact Number</dt>
                <dd className="font-mono text-[#F2F0E9]">{priv?.contact_number ?? "—"}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-[#F2F0E9]/55">
              SRN is never shown publicly. Phone numbers only unlock when both parties
              consent on an active transaction.
            </p>
          </GlassCard>

          <GlassCard>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
              <Star className="h-4 w-4 text-[#B9F12F]" />
              Peer Trust Summary
            </h2>
            {completedCount === 0 && Number(trust?.review_count ?? 0) === 0 ? (
              <div className="mt-6 rounded-2xl border border-white/10 bg-white/4 p-5 text-center">
                <p className="text-sm font-bold text-[#B9F12F]">New member</p>
                <p className="mt-1 text-xs text-[#F2F0E9]/70">
                  Your factual completion count, punctual return rate, and peer reviews
                  appear here after your first completed transaction.
                </p>
              </div>
            ) : (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <dt className="text-[#F2F0E9]/60">Completed Transactions</dt>
                  <dd className="font-bold text-[#F2F0E9]">{completedCount}</dd>
                </div>
                <div className="flex justify-between border-b border-white/8 pb-2">
                  <dt className="text-[#F2F0E9]/60">Punctual Return Rate</dt>
                  <dd className="font-bold text-[#B9F12F]">
                    {trust?.on_time_return_rate !== null
                      ? `${trust.on_time_return_rate}%`
                      : "No due-dated loans yet"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#F2F0E9]/60">Average Rating</dt>
                  <dd className="flex items-center gap-2 font-bold text-[#F2F0E9]">
                    {trust?.average_rating !== null ? (
                      <>
                        <span>{Number(trust.average_rating).toFixed(1)}</span>
                        <span className="text-xs font-normal text-[#F2F0E9]/60">
                          ({trust.review_count} reviews)
                        </span>
                      </>
                    ) : (
                      "No reviews yet"
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </GlassCard>
        </div>

        {/* Transaction History & Reviews */}
        <div className="grid gap-6 md:grid-cols-2">
          <GlassCard>
            <h2 className="text-base font-bold text-[#F2F0E9]">Recent Transactions</h2>
            {history && history.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {history.map((tx) => {
                  const res = Array.isArray(tx.resources) ? tx.resources[0] : tx.resources;
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/4 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#F2F0E9]">{res?.title ?? "Item"}</p>
                        <p className="text-[#F2F0E9]/55">
                          {tx.owner_id === userId ? "Owner" : "Borrower"} ·{" "}
                          {formatRelativeDate(tx.started_at)}
                        </p>
                      </div>
                      <StatusPill status={tx.status} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-xs text-[#F2F0E9]/60">No transactions yet.</p>
            )}
          </GlassCard>

          <GlassCard>
            <h2 className="text-base font-bold text-[#F2F0E9]">Reviews Received</h2>
            {reviews && reviews.length > 0 ? (
              <div className="mt-4 space-y-3">
                {reviews.map((rev) => {
                  const reviewer = Array.isArray(rev.reviewer) ? rev.reviewer[0] : rev.reviewer;
                  return (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-white/10 bg-white/4 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <RatingStars rating={rev.rating} />
                        <span className="text-[#F2F0E9]/50">
                          {formatRelativeDate(rev.created_at)}
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="mt-2 text-[#F2F0E9]/85">&ldquo;{rev.comment}&rdquo;</p>
                      )}
                      <p className="mt-1.5 font-semibold text-[#B9F12F]">
                        — {reviewer?.full_name ?? "Student"}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-4 text-xs text-[#F2F0E9]/60">No peer reviews yet.</p>
            )}
          </GlassCard>
        </div>
      </main>

      <Footer />
    </div>
  );
}
