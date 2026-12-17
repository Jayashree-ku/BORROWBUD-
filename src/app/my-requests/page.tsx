import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import {
  MyRequestsClient,
  type RequestItem,
  type TransactionItem,
} from "@/components/requests/my-requests-client";

export const dynamic = "force-dynamic";

export default async function MyRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ userId }, params, navUser] = await Promise.all([
    requireVerifiedStudent(),
    searchParams,
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();

  const [{ data: rawRequests }, { data: rawTxs }, { data: myReviews }] = await Promise.all([
    supabase
      .from("borrow_requests")
      .select(
        `
        id, resource_id, requester_id, offered_resource_id, requested_title, message, requested_days, status, created_at,
        resource:resources!borrow_requests_resource_id_fkey(id, title, owner_id, sharing_type),
        offered:resources!borrow_requests_offered_resource_id_fkey(title),
        requester:public_profiles!borrow_requests_requester_id_fkey(id, full_name, branch_code)
        `
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select(
        `
        id, resource_id, owner_id, borrower_id, status, started_at, due_date,
        borrower_confirmed_return_at, owner_confirmed_return_at, completed_at,
        resources(title, sharing_type),
        owner:public_profiles!transactions_owner_id_fkey(id, full_name),
        borrower:public_profiles!transactions_borrower_id_fkey(id, full_name)
        `
      )
      .or(`owner_id.eq.${userId},borrower_id.eq.${userId}`)
      .order("started_at", { ascending: false }),
    supabase.from("reviews").select("transaction_id").eq("reviewer_id", userId),
  ]);

  const reviewedTxIds = new Set((myReviews ?? []).map((r) => r.transaction_id));

  // Fetch owner names for sent requests
  const ownerIds = Array.from(
    new Set(
      (rawRequests ?? [])
        .map((r) => {
          const res = Array.isArray(r.resource) ? r.resource[0] : r.resource;
          return res?.owner_id;
        })
        .filter((x): x is string => Boolean(x))
    )
  );
  const { data: ownerProfiles } = ownerIds.length
    ? await supabase
        .from("public_profiles")
        .select("id, full_name, branch_code")
        .in("id", ownerIds)
    : { data: [] };
  const ownerMap = new Map((ownerProfiles ?? []).map((p) => [p.id, p]));

  const sent: RequestItem[] = [];
  const received: RequestItem[] = [];

  for (const r of rawRequests ?? []) {
    const res = Array.isArray(r.resource) ? r.resource[0] : r.resource;
    const offered = Array.isArray(r.offered) ? r.offered[0] : r.offered;
    const reqProfile = Array.isArray(r.requester) ? r.requester[0] : r.requester;

    if (r.requester_id === userId) {
      const own = res ? ownerMap.get(res.owner_id) : undefined;
      sent.push({
        id: r.id,
        resourceId: res?.id ?? "",
        resourceTitle: r.requested_title || res?.title || "Campus Resource Request",
        sharingType: res?.sharing_type ?? "borrow",
        offeredTitle: offered?.title ?? null,
        peerId: res?.owner_id ?? "",
        peerName: res ? own?.full_name ?? "Owner" : "Campus Peers",
        peerBranch: res ? own?.branch_code ?? "SNPSU" : "All Branches",
        message: r.message,
        requestedDays: r.requested_days,
        status: r.status,
        createdAt: r.created_at,
      });
    } else if (res && res.owner_id === userId) {
      received.push({
        id: r.id,
        resourceId: res.id,
        resourceTitle: res.title,
        sharingType: res.sharing_type,
        offeredTitle: offered?.title ?? null,
        peerId: r.requester_id,
        peerName: reqProfile?.full_name ?? "Student",
        peerBranch: reqProfile?.branch_code ?? "SNPSU",
        message: r.message,
        requestedDays: r.requested_days,
        status: r.status,
        createdAt: r.created_at,
      });
    }
  }

  // Enrich open transactions with mutual consent status via reveal_contact RPC
  const activeTxs: TransactionItem[] = [];
  const historyTxs: TransactionItem[] = [];

  for (const t of rawTxs ?? []) {
    const res = Array.isArray(t.resources) ? t.resources[0] : t.resources;
    const owner = Array.isArray(t.owner) ? t.owner[0] : t.owner;
    const borrower = Array.isArray(t.borrower) ? t.borrower[0] : t.borrower;
    const isOwner = t.owner_id === userId;
    const peerId = isOwner ? t.borrower_id : t.owner_id;
    const peerName = isOwner
      ? borrower?.full_name ?? "Borrower"
      : owner?.full_name ?? "Owner";

    const isOpen = ["active", "return_pending", "overdue", "disputed"].includes(t.status);
    let callerConsented = false;
    let otherConsented = false;
    let revealedPhone: string | null = null;

    if (isOpen) {
      const { data: contactRows } = await supabase.rpc("reveal_contact", { p_tx_id: t.id });
      const row = Array.isArray(contactRows) ? contactRows[0] : contactRows;
      if (row) {
        callerConsented = Boolean(row.caller_consented);
        otherConsented = Boolean(row.other_consented);
        revealedPhone = row.other_contact_number ?? null;
      }
    }

    const item: TransactionItem = {
      id: t.id,
      resourceId: t.resource_id,
      resourceTitle: res?.title ?? "Resource",
      sharingType: res?.sharing_type ?? "lend",
      ownerId: t.owner_id,
      borrowerId: t.borrower_id,
      peerId,
      peerName,
      status: t.status,
      startedAt: t.started_at,
      dueDate: t.due_date,
      borrowerConfirmedAt: t.borrower_confirmed_return_at,
      ownerConfirmedAt: t.owner_confirmed_return_at,
      completedAt: t.completed_at,
      callerConsented,
      otherConsented,
      revealedPhone,
      hasReviewed: reviewedTxIds.has(t.id),
    };

    if (isOpen) activeTxs.push(item);
    else historyTxs.push(item);
  }

  const validTabs = new Set(["received", "sent", "active", "history"]);
  const initialTab = params.tab && validTabs.has(params.tab) ? params.tab : "received";

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-3xl font-extrabold text-[#F2F0E9]">
            Borrowing, Requests &amp; Active Loans
          </h1>
          <p className="mt-1 text-sm text-[#F2F0E9]/70">
            Accept incoming requests, coordinate campus handovers with mutual contact
            consent, and confirm returns from both sides.
          </p>
        </div>

        <MyRequestsClient
          userId={userId}
          initialTab={initialTab}
          sent={sent}
          received={received}
          activeTxs={activeTxs}
          historyTxs={historyTxs}
        />
      </main>
      <Footer />
    </div>
  );
}
