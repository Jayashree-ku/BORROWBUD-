"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Button } from "@/components/ui/button";

export function AdminDisputesClient({
  items,
}: {
  items: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
    ownerName: string;
    borrowerName: string;
  }>;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function setTxStatus(txId: string, status: "disputed" | "completed" | "cancelled") {
    setBusyId(txId);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_dispute_tx", txId, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Update failed");
        return;
      }
      toast.success(`Transaction marked ${status}.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <GlassCard className="text-center text-sm text-[#F2F0E9]/65">
          No open or disputed transactions.
        </GlassCard>
      ) : (
        items.map((tx) => (
          <GlassCard
            key={tx.id}
            className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
          >
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#F2F0E9]">{tx.title}</span>
                <StatusPill status={tx.status} />
              </div>
              <p className="text-[#F2F0E9]/70">
                Owner: {tx.ownerName} · Borrower: {tx.borrowerName}
                {tx.dueDate ? ` · Due ${tx.dueDate}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {tx.status !== "disputed" && (
                <Button
                  size="sm"
                  variant="danger"
                  loading={busyId === tx.id}
                  onClick={() => setTxStatus(tx.id, "disputed")}
                >
                  Mark Disputed
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                loading={busyId === tx.id}
                onClick={() => setTxStatus(tx.id, "completed")}
              >
                Force Complete
              </Button>
              <Button
                size="sm"
                variant="secondary"
                loading={busyId === tx.id}
                onClick={() => setTxStatus(tx.id, "cancelled")}
              >
                Cancel
              </Button>
            </div>
          </GlassCard>
        ))
      )}
    </div>
  );
}
