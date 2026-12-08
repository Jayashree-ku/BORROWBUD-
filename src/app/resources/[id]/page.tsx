import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, Calendar, Repeat, ShieldCheck, Tag } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { getResourceImageUrl } from "@/components/resources/resource-card";
import { ResourceDetailActions } from "@/components/resources/resource-detail-actions";
import { formatCurrencyINR, formatRelativeDate } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function ResourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, navUser] = await Promise.all([params, getNavbarUser()]);
  if (!isSupabaseConfigured()) notFound();

  const supabase = await createServerSupabaseClient();
  const { data: resource } = await supabase
    .from("resources")
    .select(
      `
      *,
      categories(name, slug),
      owner:public_profiles!resources_owner_id_fkey(id, full_name, branch_code, academic_year, avatar_url, identity_verified, joined_at)
      `
    )
    .eq("id", id)
    .neq("status", "removed")
    .maybeSingle();

  if (!resource) notFound();

  const owner = Array.isArray(resource.owner) ? resource.owner[0] : resource.owner;
  const category = Array.isArray(resource.categories)
    ? resource.categories[0]
    : resource.categories;

  const [{ data: trustRows }, { data: myResources }, { data: existingPending }] =
    await Promise.all([
      supabase.rpc("trust_summary", { p_user_id: resource.owner_id }),
      navUser
        ? supabase
            .from("resources")
            .select("id, title")
            .eq("owner_id", navUser.id)
            .eq("status", "available")
            .neq("id", resource.id)
        : Promise.resolve({ data: [] }),
      navUser
        ? supabase
            .from("borrow_requests")
            .select("id, status")
            .eq("resource_id", resource.id)
            .eq("requester_id", navUser.id)
            .eq("status", "pending")
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const trust = Array.isArray(trustRows) ? trustRows[0] : trustRows;
  const completedCount = Number(trust?.completed_count ?? 0);
  const imageUrl = getResourceImageUrl(resource.image_path);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/explore" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Image & Description */}
          <div className="space-y-6 lg:col-span-7">
            <GlassCard className="overflow-hidden p-0">
              <div className="relative h-72 w-full bg-[#04141F]/90 sm:h-96">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt={resource.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-[#F2F0E9]/45">
                    <BookOpen className="h-12 w-12 text-[#B9F12F]/60" />
                    <span className="text-xs font-medium">{category?.name ?? "Resource"}</span>
                  </div>
                )}
              </div>

              <div className="space-y-4 p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={resource.sharing_type} />
                  <StatusPill status={resource.status} />
                  <StatusPill status={resource.condition} tone="neutral" />
                </div>

                <h1 className="text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
                  {resource.title}
                </h1>

                <div className="flex flex-wrap gap-4 text-xs text-[#F2F0E9]/70">
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#B9F12F]" />
                    {category?.name ?? "General"}
                  </span>
                  {resource.max_loan_days && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#B9F12F]" />
                      Up to {resource.max_loan_days} days
                    </span>
                  )}
                  {resource.estimated_value !== null && (
                    <span>Est. value: {formatCurrencyINR(Number(resource.estimated_value))}</span>
                  )}
                  <span>Listed {formatRelativeDate(resource.created_at)}</span>
                </div>

                {resource.sharing_type === "exchange" && resource.exchange_wanted && (
                  <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-bold text-amber-200">
                      <Repeat className="h-4 w-4" />
                      Looking for in exchange:
                    </p>
                    <p className="mt-1 text-[#F2F0E9]">{resource.exchange_wanted}</p>
                  </div>
                )}

                <div className="border-t border-white/10 pt-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
                    Description
                  </h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#F2F0E9]/85">
                    {resource.description}
                  </p>
                </div>
              </div>
            </GlassCard>
          </div>

          {/* Right: Owner Card + Request Form */}
          <div className="space-y-6 lg:col-span-5">
            <GlassCard className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
                Shared By
              </h2>
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={owner?.full_name ?? "Student"}
                  src={owner?.avatar_url}
                  size="lg"
                />
                <div>
                  <p className="text-base font-bold text-[#F2F0E9]">
                    {owner?.full_name ?? "Verified Student"}
                  </p>
                  <p className="text-xs text-[#F2F0E9]/70">
                    {owner?.branch_code ?? "SNPSU"} · Year {owner?.academic_year ?? 1}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#B9F12F]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Email-verified student
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/4 p-3 text-center text-xs">
                {completedCount === 0 ? (
                  <div className="col-span-3 py-1 font-semibold text-[#B9F12F]">
                    New member · No completed shares yet
                  </div>
                ) : (
                  <>
                    <div>
                      <p className="font-extrabold text-[#F2F0E9]">{completedCount}</p>
                      <p className="text-[11px] text-[#F2F0E9]/60">Shares</p>
                    </div>
                    <div>
                      <p className="font-extrabold text-[#B9F12F]">
                        {trust?.on_time_return_rate !== null
                          ? `${trust.on_time_return_rate}%`
                          : "—"}
                      </p>
                      <p className="text-[11px] text-[#F2F0E9]/60">On-time</p>
                    </div>
                    <div>
                      <p className="font-extrabold text-[#F2F0E9]">
                        {trust?.average_rating !== null
                          ? `${Number(trust.average_rating).toFixed(1)}★`
                          : "—"}
                      </p>
                      <p className="text-[11px] text-[#F2F0E9]/60">Rating</p>
                    </div>
                  </>
                )}
              </div>
            </GlassCard>

            <ResourceDetailActions
              resourceId={resource.id}
              ownerId={resource.owner_id}
              sharingType={resource.sharing_type}
              status={resource.status}
              maxLoanDays={resource.max_loan_days ?? 14}
              currentUserId={navUser?.id ?? null}
              hasPendingRequest={Boolean(existingPending)}
              myAvailableResources={myResources ?? []}
            />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
