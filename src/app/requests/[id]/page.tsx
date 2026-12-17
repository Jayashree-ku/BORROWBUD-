import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Info, Package, XCircle } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { formatRelativeDate } from "@/lib/utils";
import {
  RequestLenderPanel,
  type HandoverScheduleItem,
  type InterestedLenderItem,
} from "@/components/requests/request-lender-panel";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BorrowRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const [{ userId }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const admin = createAdminClient();
  const { data: reqRow, error: reqError } = await admin
    .from("borrow_requests")
    .select(
      `
      id, status, message, requested_days, created_at, responded_at, resource_id, requester_id,
      requested_title, category_id, description, reason, required_date,
      category:categories(name),
      resources:resources!borrow_requests_resource_id_fkey(id, title, description, condition, sharing_type, status, owner_id, categories(name))
      `
    )
    .eq("id", id)
    .maybeSingle();

  if (reqError) {
    console.error("[request-detail] Failed to load borrow_request", {
      requestId: id,
      error: reqError.message,
    });
  }

  if (!reqRow) {
    return (
      <div className="flex min-h-screen flex-col">
        <Navbar user={navUser} />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
          <GlassCard className="space-y-4 text-center">
            <XCircle className="mx-auto h-10 w-10 text-amber-300" />
            <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Request Unavailable</h1>
            <p className="text-sm text-[#F2F0E9]/70">
              This borrowing request does not exist or has been removed.
            </p>
            <div>
              <Link href="/explore" className={buttonVariants({ variant: "primary", size: "md" })}>
                Explore Campus Resources
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </GlassCard>
        </main>
        <Footer />
      </div>
    );
  }

  const resource = Array.isArray(reqRow.resources) ? reqRow.resources[0] : reqRow.resources;
  const directCategory = Array.isArray(reqRow.category) ? reqRow.category[0] : reqRow.category;
  const resCategory = resource
    ? Array.isArray(resource.categories)
      ? resource.categories[0]
      : resource.categories
    : null;
  const categoryName = directCategory?.name ?? resCategory?.name ?? null;
  const displayTitle = reqRow.requested_title || resource?.title || "Requested Resource";

  // Fetch safe public profile only (never SRN, phone, or email)
  const { data: requester } = await admin
    .from("public_profiles")
    .select("id, full_name, branch_code, academic_year, avatar_url")
    .eq("id", reqRow.requester_id)
    .maybeSingle();

  const isOwner = resource?.owner_id === userId;
  const isRequester = reqRow.requester_id === userId;
  const isPending = reqRow.status === "pending";
  const isResourceAvailable = !reqRow.resource_id || resource?.status === "available";

  // Fetch interested lenders (for borrower) or own response (for peer lender)
  let interestedLenders: InterestedLenderItem[] = [];
  let myResponse: {
    response: "interested" | "not_interested";
    selectionStatus: "pending" | "selected" | "declined";
    contactShareConsent: boolean | null;
  } | null = null;
  let revealedContactNumber: string | null = null;

  if (isRequester) {
    const { data: rawResponses } = await admin
      .from("request_lender_responses")
      .select(
        "responder_id, source, selection_status, contact_share_consent, responder:public_profiles!request_lender_responses_responder_id_fkey(full_name, branch_code, academic_year, avatar_url)"
      )
      .eq("request_id", reqRow.id)
      .eq("response", "interested")
      .order("created_at", { ascending: true });

    interestedLenders = (rawResponses ?? []).map((row) => {
      const p = Array.isArray(row.responder) ? row.responder[0] : row.responder;
      return {
        responderId: row.responder_id,
        fullName: p?.full_name ?? "Verified Student",
        branchCode: p?.branch_code ?? "—",
        academicYear: p?.academic_year ?? 1,
        avatarUrl: p?.avatar_url ?? null,
        source: row.source,
        selectionStatus: row.selection_status as "pending" | "selected" | "declined",
        contactShareConsent: row.contact_share_consent,
      };
    });

    if (interestedLenders.some((l) => l.selectionStatus === "selected" && l.contactShareConsent === true)) {
      const supabase = await createServerSupabaseClient();
      const { data: contactRows } = await supabase.rpc("get_selected_lender_contact", {
        p_request_id: reqRow.id,
      });
      const first = Array.isArray(contactRows) ? contactRows[0] : contactRows;
      revealedContactNumber = first?.contact_number ?? null;
    }
  } else {
    const { data: ownResp } = await admin
      .from("request_lender_responses")
      .select("response, selection_status, contact_share_consent")
      .eq("request_id", reqRow.id)
      .eq("responder_id", userId)
      .maybeSingle();

    if (ownResp) {
      myResponse = {
        response: ownResp.response as "interested" | "not_interested",
        selectionStatus: ownResp.selection_status as "pending" | "selected" | "declined",
        contactShareConsent: ownResp.contact_share_consent,
      };
    }
  }

  let initialSchedule: HandoverScheduleItem | null = null;
  if (isRequester || myResponse?.selectionStatus === "selected") {
    const { data: schedRow } = await admin
      .from("handover_schedules")
      .select("request_id, proposed_date, proposed_time, meeting_location, notes, status")
      .eq("request_id", reqRow.id)
      .maybeSingle();

    if (schedRow) {
      initialSchedule = {
        requestId: schedRow.request_id,
        proposedDate: schedRow.proposed_date,
        proposedTime: schedRow.proposed_time,
        meetingLocation: schedRow.meeting_location,
        notes: schedRow.notes ?? null,
        status: schedRow.status as HandoverScheduleItem["status"],
      };
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <Link href="/campus-requests" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="h-4 w-4" />
            Back to Campus Requests
          </Link>
        </div>

        <GlassCard className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
                Campus Borrowing Request
              </p>
              <h1 className="text-2xl font-extrabold text-[#F2F0E9]">
                {displayTitle}
              </h1>
              {categoryName && (
                <p className="text-xs text-[#F2F0E9]/60">{categoryName}</p>
              )}
            </div>
            <StatusPill status={reqRow.status} />
          </div>

          {!isPending && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs text-amber-100">
              {reqRow.status === "accepted" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B9F12F]" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              )}
              <p>
                {reqRow.status === "cancelled" &&
                  "This borrowing request was cancelled by the requester and is no longer active."}
                {reqRow.status === "accepted" &&
                  "This borrowing request has already been accepted."}
                {reqRow.status === "rejected" &&
                  "This borrowing request was declined or closed."}
              </p>
            </div>
          )}

          {isPending && !isResourceAvailable && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs text-amber-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <p>The associated resource listing is no longer available.</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
              <p className="text-xs font-semibold text-[#F2F0E9]/60">Requested By</p>
              <div className="mt-2 flex items-center gap-3">
                <Avatar
                  name={requester?.full_name ?? "Student"}
                  src={requester?.avatar_url}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-bold text-[#F2F0E9]">
                    {requester?.full_name ?? "Verified Student"}
                  </p>
                  {requester?.branch_code && (
                    <p className="text-xs text-[#F2F0E9]/65">
                      {requester.branch_code} · Year {requester.academic_year}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/4 p-4 space-y-2">
              <p className="text-xs font-semibold text-[#F2F0E9]/60">Request Details</p>
              <div className="flex items-center gap-2 text-xs text-[#F2F0E9]/85">
                <Calendar className="h-3.5 w-3.5 text-[#B9F12F]" />
                <span>
                  {reqRow.required_date
                    ? `Required by ${reqRow.required_date}`
                    : reqRow.requested_days
                      ? `Requested for ${reqRow.requested_days} day(s)`
                      : "Standard handover"}
                </span>
              </div>
              {reqRow.reason && (
                <p className="text-xs text-[#F2F0E9]/80">
                  <span className="font-semibold text-[#F2F0E9]/60">Reason: </span>
                  {reqRow.reason}
                </p>
              )}
              <div className="flex items-center gap-2 text-xs text-[#F2F0E9]/65">
                <Package className="h-3.5 w-3.5 text-[#B9F12F]" />
                <span>Posted {formatRelativeDate(reqRow.created_at)}</span>
              </div>
            </div>
          </div>

          {reqRow.message && (
            <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
              <p className="text-xs font-semibold text-[#F2F0E9]/60">Requester Note</p>
              <p className="mt-1 text-sm text-[#F2F0E9]/85">{reqRow.message}</p>
            </div>
          )}

          {resource?.description && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#F2F0E9]/60">Resource Description</p>
              <p className="text-sm leading-relaxed text-[#F2F0E9]/80">{resource.description}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
            {isOwner && isPending && (
              <Link
                href="/my-requests?tab=received"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Review in My Requests
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {isRequester && (
              <Link
                href="/my-requests?tab=sent"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Manage My Request
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {resource && (
              <Link
                href={`/resources/${resource.id}`}
                className={buttonVariants({ variant: isOwner || isRequester ? "outline" : "primary", size: "md" })}
              >
                View Resource Listing
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {!isOwner && !isRequester && isPending && (
              <Link
                href="/my-listings/new"
                className={buttonVariants({ variant: "outline", size: "md" })}
              >
                List This Resource on BORROWBUD
              </Link>
            )}
          </div>
        </GlassCard>

        <RequestLenderPanel
          requestId={reqRow.id}
          isRequester={isRequester}
          isPending={isPending}
          interestedLenders={interestedLenders}
          myResponse={myResponse}
          revealedContactNumber={revealedContactNumber}
          initialSchedule={initialSchedule}
        />
      </main>

      <Footer />
    </div>
  );
}
