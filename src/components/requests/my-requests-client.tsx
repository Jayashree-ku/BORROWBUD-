"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Flag,
  Phone,
  Repeat,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs } from "@/components/ui/tabs";
import { StatusPill } from "@/components/ui/status-pill";
import { Stepper } from "@/components/ui/stepper";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RatingStars } from "@/components/ui/rating-stars";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeDate } from "@/lib/utils";

export interface RequestItem {
  id: string;
  resourceId: string;
  resourceTitle: string;
  sharingType: string;
  offeredTitle: string | null;
  peerId: string;
  peerName: string;
  peerBranch: string;
  message: string | null;
  requestedDays: number | null;
  status: string;
  createdAt: string;
}

export interface TransactionItem {
  id: string;
  resourceId: string;
  resourceTitle: string;
  sharingType: string;
  ownerId: string;
  borrowerId: string;
  peerId: string;
  peerName: string;
  status: string;
  startedAt: string;
  dueDate: string | null;
  borrowerConfirmedAt: string | null;
  ownerConfirmedAt: string | null;
  completedAt: string | null;
  callerConsented: boolean;
  otherConsented: boolean;
  revealedPhone: string | null;
  hasReviewed: boolean;
}

export function MyRequestsClient({
  userId,
  initialTab,
  sent,
  received,
  activeTxs,
  historyTxs,
}: {
  userId: string;
  initialTab: string;
  sent: RequestItem[];
  received: RequestItem[];
  activeTxs: TransactionItem[];
  historyTxs: TransactionItem[];
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState(initialTab);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [reviewTx, setReviewTx] = React.useState<TransactionItem | null>(null);
  const [rating, setRating] = React.useState(5);
  const [reviewComment, setReviewComment] = React.useState("");

  const [disputeTx, setDisputeTx] = React.useState<TransactionItem | null>(null);
  const [disputeReason, setDisputeReason] = React.useState("unreturned_resource");
  const [disputeDetails, setDisputeDetails] = React.useState("");

  async function runRpc(fn: string, params: Record<string, string>, successMsg: string, key: string) {
    setBusyId(key);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc(fn, params);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(successMsg);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function toggleConsent(tx: TransactionItem) {
    setBusyId(`consent-${tx.id}`);
    try {
      const supabase = createClient();
      if (tx.callerConsented) {
        const { error } = await supabase
          .from("contact_consents")
          .delete()
          .eq("transaction_id", tx.id)
          .eq("user_id", userId);
        if (error) toast.error(error.message);
        else toast.success("Contact sharing turned off.");
      } else {
        const { error } = await supabase
          .from("contact_consents")
          .insert({ transaction_id: tx.id, user_id: userId });
        if (error) toast.error(error.message);
        else toast.success("Consent saved! Phone unlocks once your peer also consents.");
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTx) return;
    setBusyId(`review-${reviewTx.id}`);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("reviews").insert({
        transaction_id: reviewTx.id,
        reviewer_id: userId,
        reviewee_id: reviewTx.peerId,
        rating,
        comment: reviewComment.trim() || null,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Review submitted! Thank you.");
      setReviewTx(null);
      setReviewComment("");
      setRating(5);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function submitDispute(e: React.FormEvent) {
    e.preventDefault();
    if (!disputeTx) return;
    setBusyId(`dispute-${disputeTx.id}`);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("reports").insert({
        reporter_id: userId,
        target_type: "transaction",
        transaction_id: disputeTx.id,
        reason: disputeReason,
        details: disputeDetails.trim() || null,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Dispute report logged for admin review.");
      setDisputeTx(null);
      setDisputeDetails("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const pendingReceivedCount = received.filter((r) => r.status === "pending").length;

  return (
    <div className="space-y-6">
      <Tabs
        activeTab={tab}
        onChange={(next) => {
          setTab(next);
          router.replace(`/my-requests?tab=${next}`);
        }}
        tabs={[
          { id: "received", label: "Received", badge: pendingReceivedCount },
          { id: "sent", label: "Sent", badge: sent.filter((s) => s.status === "pending").length },
          { id: "active", label: "Active Loans", badge: activeTxs.length },
          { id: "history", label: "History" },
        ]}
      />

      {tab === "received" && (
        received.length === 0 ? (
          <EmptyState
            icon={<Repeat className="h-6 w-6" />}
            title="No incoming requests"
            description="When fellow students request to borrow, exchange, or claim your listings, they appear here."
          />
        ) : (
          <div className="space-y-3">
            {received.map((req) => (
              <GlassCard key={req.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={req.sharingType} />
                    <StatusPill status={req.status} />
                    <span className="text-xs text-[#F2F0E9]/55">
                      {formatRelativeDate(req.createdAt)}
                    </span>
                  </div>
                  <Link
                    href={`/resources/${req.resourceId}`}
                    className="block text-base font-bold text-[#F2F0E9] hover:text-[#B9F12F]"
                  >
                    {req.resourceTitle}
                  </Link>
                  <p className="text-xs text-[#F2F0E9]/75">
                    Requested by <span className="font-semibold text-[#F2F0E9]">{req.peerName}</span> ({req.peerBranch})
                    {req.requestedDays ? ` · For ${req.requestedDays} days` : ""}
                  </p>
                  {req.offeredTitle && (
                    <p className="text-xs text-amber-200">
                      Offered in exchange: <span className="font-semibold">{req.offeredTitle}</span>
                    </p>
                  )}
                  {req.message && (
                    <p className="rounded-xl bg-white/5 px-3 py-2 text-xs text-[#F2F0E9]/80">
                      &ldquo;{req.message}&rdquo;
                    </p>
                  )}
                </div>

                {req.status === "pending" && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      loading={busyId === `accept-${req.id}`}
                      onClick={() =>
                        runRpc(
                          "accept_request",
                          { p_request_id: req.id },
                          "Request accepted! Active transaction created.",
                          `accept-${req.id}`
                        )
                      }
                    >
                      <Check className="h-4 w-4" />
                      Accept
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={busyId === `reject-${req.id}`}
                      onClick={() =>
                        runRpc(
                          "reject_request",
                          { p_request_id: req.id },
                          "Request rejected.",
                          `reject-${req.id}`
                        )
                      }
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                )}
              </GlassCard>
            ))}
          </div>
        )
      )}

      {tab === "sent" && (
        sent.length === 0 ? (
          <EmptyState
            icon={<Repeat className="h-6 w-6" />}
            title="No sent requests"
            description="Explore campus listings and send a borrow, exchange, or donation request."
            action={
              <Link href="/explore" className={buttonVariants({ variant: "primary" })}>
                Explore Resources
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {sent.map((req) => (
              <GlassCard key={req.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={req.sharingType} />
                    <StatusPill status={req.status} />
                    <span className="text-xs text-[#F2F0E9]/55">
                      {formatRelativeDate(req.createdAt)}
                    </span>
                  </div>
                  <Link
                    href={`/requests/${req.id}`}
                    className="block text-base font-bold text-[#F2F0E9] hover:text-[#B9F12F]"
                  >
                    {req.resourceTitle}
                  </Link>
                  <p className="text-xs text-[#F2F0E9]/75">
                    Owner: <span className="font-semibold text-[#F2F0E9]">{req.peerName}</span> ({req.peerBranch})
                    {req.requestedDays ? ` · Requested ${req.requestedDays} days` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/requests/${req.id}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    View &amp; Select Lender
                  </Link>
                  {req.status === "pending" && (
                    <Button
                      variant="secondary"
                    size="sm"
                    loading={busyId === `cancel-${req.id}`}
                    onClick={() =>
                      runRpc(
                        "cancel_request",
                        { p_request_id: req.id },
                        "Request cancelled.",
                        `cancel-${req.id}`
                      )
                    }
                  >
                    Cancel Request
                  </Button>
                )}
                </div>
              </GlassCard>
            ))}
          </div>
        )
      )}

      {tab === "active" && (
        activeTxs.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            title="No active loans or handovers"
            description="Accepted requests appear here with return confirmation and mutual contact consent."
          />
        ) : (
          <div className="space-y-4">
            {activeTxs.map((tx) => {
              const isOwner = tx.ownerId === userId;
              const callerConfirmed = isOwner ? Boolean(tx.ownerConfirmedAt) : Boolean(tx.borrowerConfirmedAt);
              const isOverdue =
                tx.status === "overdue" ||
                (tx.dueDate !== null && new Date(tx.dueDate) < new Date(new Date().toDateString()));

              return (
                <GlassCard
                  key={tx.id}
                  className={isOverdue ? "border-red-400/50 space-y-4" : "space-y-4"}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={tx.sharingType} />
                        <StatusPill status={tx.status} />
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-bold text-red-200">
                            <AlertTriangle className="h-3 w-3" />
                            Overdue
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-lg font-bold text-[#F2F0E9]">{tx.resourceTitle}</h3>
                      <p className="text-xs text-[#F2F0E9]/70">
                        {isOwner ? "Borrower" : "Owner"}:{" "}
                        <span className="font-semibold text-[#F2F0E9]">{tx.peerName}</span>
                        {tx.dueDate ? ` · Due date: ${tx.dueDate}` : " · Handover transaction"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={callerConfirmed}
                        loading={busyId === `return-${tx.id}`}
                        onClick={() =>
                          runRpc(
                            "confirm_return",
                            { p_tx_id: tx.id },
                            tx.sharingType === "lend" || tx.sharingType === "borrow"
                              ? "Return confirmation recorded!"
                              : "Handover confirmation recorded!",
                            `return-${tx.id}`
                          )
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {callerConfirmed
                          ? "Confirmed (Waiting on Peer)"
                          : tx.sharingType === "lend" || tx.sharingType === "borrow"
                            ? "Confirm Return"
                            : "Confirm Handover"}
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDisputeTx(tx)}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        Dispute
                      </Button>
                    </div>
                  </div>

                  <Stepper
                    steps={[
                      { label: "Accepted", done: true },
                      {
                        label: "Borrower Confirmed",
                        done: Boolean(tx.borrowerConfirmedAt),
                        current: !tx.borrowerConfirmedAt && !isOwner,
                      },
                      {
                        label: "Owner Confirmed",
                        done: Boolean(tx.ownerConfirmedAt),
                        current: !tx.ownerConfirmedAt && isOwner,
                      },
                      { label: "Completed", done: tx.status === "completed" },
                    ]}
                  />

                  {/* Mutual Contact Consent Box */}
                  <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#04141F]/70 p-4 sm:flex-row sm:items-center">
                    <div className="space-y-1 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold text-[#F2F0E9]">
                        <Phone className="h-3.5 w-3.5 text-[#B9F12F]" />
                        Handover Contact Coordination
                      </p>
                      {tx.revealedPhone ? (
                        <p className="font-mono text-sm font-bold text-[#B9F12F]">
                          {tx.peerName}: {tx.revealedPhone}
                        </p>
                      ) : (
                        <p className="text-[#F2F0E9]/65">
                          {tx.callerConsented
                            ? "You consented. Waiting for your peer to also consent to reveal numbers."
                            : "Enable consent to share your phone number once your peer also consents."}
                        </p>
                      )}
                    </div>
                    <Button
                      variant={tx.callerConsented ? "outline" : "secondary"}
                      size="sm"
                      loading={busyId === `consent-${tx.id}`}
                      onClick={() => toggleConsent(tx)}
                    >
                      {tx.callerConsented ? "Revoke Contact Consent" : "Share Phone (Mutual)"}
                    </Button>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        )
      )}

      {tab === "history" && (
        historyTxs.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-6 w-6" />}
            title="No completed history yet"
            description="Completed borrows, exchanges, and donations appear here."
          />
        ) : (
          <div className="space-y-3">
            {historyTxs.map((tx) => (
              <GlassCard key={tx.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={tx.sharingType} />
                    <StatusPill status={tx.status} />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#F2F0E9]">{tx.resourceTitle}</h3>
                  <p className="text-xs text-[#F2F0E9]/65">
                    {tx.ownerId === userId ? "Lent / Shared to" : "Borrowed / Received from"}{" "}
                    <span className="font-semibold text-[#F2F0E9]">{tx.peerName}</span> ·{" "}
                    {tx.completedAt ? `Completed ${formatRelativeDate(tx.completedAt)}` : formatRelativeDate(tx.startedAt)}
                  </p>
                </div>

                {tx.status === "completed" && !tx.hasReviewed && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReviewTx(tx)}
                  >
                    <Star className="h-3.5 w-3.5 text-[#B9F12F]" />
                    Leave Review
                  </Button>
                )}
                {tx.hasReviewed && (
                  <span className="text-xs font-semibold text-[#B9F12F]">Reviewed</span>
                )}
              </GlassCard>
            ))}
          </div>
        )
      )}

      {/* Review Dialog */}
      <Dialog
        open={Boolean(reviewTx)}
        onClose={() => setReviewTx(null)}
        title={`Review ${reviewTx?.peerName ?? "Peer"}`}
        description="Rate your completed campus sharing experience."
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#F2F0E9]/85">Rating</label>
            <RatingStars rating={rating} size="md" onChange={setRating} />
          </div>
          <Textarea
            label="Comment (Optional)"
            placeholder="Item was in great condition, punctual handover..."
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReviewTx(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={Boolean(reviewTx && busyId === `review-${reviewTx.id}`)}>
              Submit Review
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Dispute Dialog */}
      <Dialog
        open={Boolean(disputeTx)}
        onClose={() => setDisputeTx(null)}
        title="Report Transaction Dispute"
        description="Escalate unreturned or damaged items to campus moderators."
      >
        <form onSubmit={submitDispute} className="space-y-4">
          <Select
            label="Issue Type"
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            options={[
              { value: "unreturned_resource", label: "Unreturned Resource" },
              { value: "damaged_resource", label: "Damaged Resource" },
              { value: "misconduct", label: "Peer Misconduct" },
            ]}
          />
          <Textarea
            label="Details"
            required
            placeholder="Explain what happened and any dates..."
            value={disputeDetails}
            onChange={(e) => setDisputeDetails(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDisputeTx(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={Boolean(disputeTx && busyId === `dispute-${disputeTx.id}`)}
            >
              Submit Dispute
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
