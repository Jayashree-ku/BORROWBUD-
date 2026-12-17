"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Calendar, CheckCircle2, Plus, Repeat, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeDate } from "@/lib/utils";

export interface CampusRequestCardItem {
  id: string;
  resourceName: string;
  categoryName: string;
  description: string;
  reason: string | null;
  requiredDate: string | null;
  requestedDays: number | null;
  createdAt: string;
  isCatalogRequest: boolean;
  requester: {
    fullName: string;
    branchCode: string;
    academicYear: number;
    avatarUrl: string | null;
  };
  myResponse: "interested" | "not_interested" | null;
}

export function CampusRequestsClient({
  items,
}: {
  items: CampusRequestCardItem[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [respondedIds, setRespondedIds] = React.useState<Record<string, "interested">>({});

  async function expressInterest(requestId: string) {
    if (busyId) return;
    setBusyId(requestId);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("submit_lender_interest", {
        p_request_id: requestId,
        p_response: "interested",
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setRespondedIds((prev) => ({ ...prev, [requestId]: "interested" }));
      toast.success("Interest recorded! The borrower has been notified on BORROWBUD.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
            Campus Borrowing Feed
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
            Campus Requests
          </h1>
          <p className="mt-1 text-sm text-[#F2F0E9]/70">
            Open borrowing requests from fellow students. Express interest if you can lend an item — the borrower selects their preferred lender on BORROWBUD.
          </p>
        </div>

        <Link
          href="/requests/new"
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <Plus className="h-4 w-4" />
          Request a Resource
        </Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="No open campus requests right now"
          description="Requests created by other students appear here. Need an academic item yourself? Post a request to notify peers."
          action={
            <Link href="/requests/new" className={buttonVariants({ variant: "primary" })}>
              Request a Resource
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const isInterested =
              respondedIds[item.id] === "interested" || item.myResponse === "interested";

            return (
              <GlassCard key={item.id} className="flex flex-col justify-between gap-4 p-5">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        status={item.isCatalogRequest ? "borrow" : "pending"}
                        label={item.isCatalogRequest ? "Catalog Request" : "New Resource Request"}
                      />
                      <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-[#F2F0E9]/80">
                        {item.categoryName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#F2F0E9]/55">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>

                  <div>
                    <Link
                      href={`/requests/${item.id}`}
                      className="text-lg font-bold text-[#F2F0E9] hover:text-[#B9F12F]"
                    >
                      {item.resourceName}
                    </Link>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#F2F0E9]/75 line-clamp-3">
                      {item.description}
                    </p>
                  </div>

                  <div className="space-y-1.5 rounded-2xl border border-white/10 bg-white/4 p-3 text-xs">
                    {item.reason && (
                      <p className="text-[#F2F0E9]/85">
                        <span className="font-semibold text-[#F2F0E9]/60">Reason: </span>
                        {item.reason}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5 text-[#F2F0E9]/85">
                      <Calendar className="h-3.5 w-3.5 text-[#B9F12F]" />
                      <span>
                        {item.requiredDate
                          ? `Required by ${item.requiredDate}`
                          : item.requestedDays
                            ? `Requested for ${item.requestedDays} day(s)`
                            : "Flexible timeline"}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 pt-1">
                    <Avatar
                      name={item.requester.fullName}
                      src={item.requester.avatarUrl}
                      size="sm"
                    />
                    <div className="text-xs">
                      <p className="font-semibold text-[#F2F0E9]">{item.requester.fullName}</p>
                      <p className="text-[#F2F0E9]/60">
                        {item.requester.branchCode} · Year {item.requester.academicYear}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  {isInterested ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B9F12F]">
                      <CheckCircle2 className="h-4 w-4" />
                      Interest Recorded
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={busyId === item.id}
                      onClick={() => expressInterest(item.id)}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      I&apos;M INTERESTED — I CAN LEND
                    </Button>
                  )}

                  <Link
                    href={`/requests/${item.id}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Details
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
