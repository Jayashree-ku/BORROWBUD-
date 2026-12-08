"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Flag, Send } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog } from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";

export function ResourceDetailActions({
  resourceId,
  ownerId,
  sharingType,
  status,
  maxLoanDays,
  currentUserId,
  hasPendingRequest,
  myAvailableResources,
}: {
  resourceId: string;
  ownerId: string;
  sharingType: "borrow" | "lend" | "exchange" | "donate";
  status: string;
  maxLoanDays: number;
  currentUserId: string | null;
  hasPendingRequest: boolean;
  myAvailableResources: Array<{ id: string; title: string }>;
}) {
  const router = useRouter();
  const [message, setMessage] = React.useState("");
  const [days, setDays] = React.useState(String(Math.min(7, maxLoanDays)));
  const [offeredId, setOfferedId] = React.useState(myAvailableResources[0]?.id ?? "");
  const [submitting, setSubmitting] = React.useState(false);
  const [pending, setPending] = React.useState(hasPendingRequest);

  const [reportOpen, setReportOpen] = React.useState(false);
  const [reportReason, setReportReason] = React.useState("misleading_info");
  const [reportDetails, setReportDetails] = React.useState("");
  const [reporting, setReporting] = React.useState(false);

  const isOwner = currentUserId === ownerId;

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId) return;
    if (sharingType === "exchange" && !offeredId) {
      toast.error("Create an available listing first to offer in exchange.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("borrow_requests").insert({
        resource_id: resourceId,
        requester_id: currentUserId,
        offered_resource_id: sharingType === "exchange" ? offeredId : null,
        message: message.trim() || null,
        requested_days:
          sharingType === "lend" || sharingType === "borrow" ? Number(days) || 7 : null,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      setPending(true);
      toast.success("Request sent! The owner has been notified.");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReport(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUserId) return;
    setReporting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("reports").insert({
        reporter_id: currentUserId,
        target_type: "resource",
        target_resource_id: resourceId,
        reason: reportReason,
        details: reportDetails.trim() || null,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Report submitted to campus moderators.");
      setReportOpen(false);
      setReportDetails("");
    } finally {
      setReporting(false);
    }
  }

  return (
    <>
      <GlassCard className="space-y-4">
        <h2 className="text-base font-bold text-[#F2F0E9]">
          {sharingType === "exchange"
            ? "Propose an Exchange"
            : sharingType === "donate"
              ? "Request Donation"
              : sharingType === "borrow"
                ? "Offer This Item"
                : "Request to Borrow"}
        </h2>

        {!currentUserId ? (
          <div className="space-y-3">
            <p className="text-xs text-[#F2F0E9]/70">
              Sign in with your verified BORROWBUD student account to send requests.
            </p>
            <Link
              href={`/login?next=/resources/${resourceId}`}
              className={buttonVariants({ variant: "primary", size: "lg" }) + " w-full"}
            >
              Sign In to Request
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : isOwner ? (
          <div className="space-y-3">
            <p className="text-xs text-[#F2F0E9]/70">
              This is your listing. Manage incoming requests in My Requests.
            </p>
            <div className="flex gap-2">
              <Link
                href={`/my-listings/${resourceId}/edit`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Edit Listing
              </Link>
              <Link
                href="/my-requests?tab=received"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                View Incoming Requests
              </Link>
            </div>
          </div>
        ) : status !== "available" ? (
          <p className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-xs text-amber-200">
            This resource is currently <span className="font-bold">{status.replace(/_/g, " ")}</span> and cannot accept new requests right now.
          </p>
        ) : pending ? (
          <div className="space-y-3 rounded-xl border border-[#B9F12F]/35 bg-[#B9F12F]/10 p-4 text-xs">
            <p className="font-bold text-[#B9F12F]">Pending Request Sent</p>
            <p className="text-[#F2F0E9]/80">
              You already have an active pending request for this item.
            </p>
            <Link
              href="/my-requests?tab=sent"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Manage in My Requests
            </Link>
          </div>
        ) : (
          <form onSubmit={handleRequest} className="space-y-4">
            {(sharingType === "lend" || sharingType === "borrow") && (
              <Input
                label={`Requested Days (max ${maxLoanDays})`}
                type="number"
                required
                min={1}
                max={maxLoanDays}
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            )}

            {sharingType === "exchange" && (
              myAvailableResources.length > 0 ? (
                <Select
                  label="Select Your Item to Offer"
                  required
                  value={offeredId}
                  onChange={(e) => setOfferedId(e.target.value)}
                  options={myAvailableResources.map((r) => ({ value: r.id, label: r.title }))}
                />
              ) : (
                <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-xs text-amber-200">
                  You need at least one available listing of your own to propose an exchange.{" "}
                  <Link href="/my-listings/new" className="underline font-semibold">
                    List an item
                  </Link>
                </div>
              )
            )}

            <Textarea
              label="Message to Peer (Optional)"
              placeholder="Suggest a campus meetup spot (e.g., Library lobby after 2 PM)..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={submitting}
              disabled={sharingType === "exchange" && myAvailableResources.length === 0}
            >
              <Send className="h-4 w-4" />
              Send Request
            </Button>
          </form>
        )}

        {currentUserId && !isOwner && (
          <div className="border-t border-white/10 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-[#F2F0E9]/65"
              onClick={() => setReportOpen(true)}
            >
              <Flag className="h-3.5 w-3.5" />
              Report Listing
            </Button>
          </div>
        )}
      </GlassCard>

      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report Listing"
        description="Flag misleading, damaged, or inappropriate listings for admin review."
      >
        <form onSubmit={handleReport} className="space-y-4">
          <Select
            label="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            options={[
              { value: "misleading_info", label: "Misleading Information" },
              { value: "inappropriate_listing", label: "Inappropriate Listing" },
              { value: "damaged_resource", label: "Damaged / Unsafe Resource" },
              { value: "suspicious_account", label: "Suspicious Activity" },
            ]}
          />
          <Textarea
            label="Details"
            placeholder="Describe the issue clearly..."
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={reporting}>
              Submit Report
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
