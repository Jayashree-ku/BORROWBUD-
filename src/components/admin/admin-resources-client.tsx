"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Button } from "@/components/ui/button";

export function AdminResourcesClient({
  items,
}: {
  items: Array<{
    id: string;
    title: string;
    sharingType: string;
    status: string;
    categoryName: string;
    ownerName: string;
  }>;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function moderate(resourceId: string, status: "available" | "suspended") {
    setBusyId(resourceId);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "moderate_resource", resourceId, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Moderation failed");
        return;
      }
      toast.success(`Resource set to ${status}.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <GlassCard
          key={item.id}
          className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
        >
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#F2F0E9]">{item.title}</span>
              <StatusPill status={item.sharingType} />
              <StatusPill status={item.status} />
            </div>
            <p className="text-[#F2F0E9]/65">
              {item.categoryName} · Owner: {item.ownerName}
            </p>
          </div>

          <div className="flex gap-2">
            {item.status !== "suspended" ? (
              <Button
                size="sm"
                variant="danger"
                loading={busyId === item.id}
                onClick={() => moderate(item.id, "suspended")}
              >
                Suspend
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                loading={busyId === item.id}
                onClick={() => moderate(item.id, "available")}
              >
                Restore
              </Button>
            )}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
