"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRelativeDate } from "@/lib/utils";

export function AdminReportsClient({
  reports,
}: {
  reports: Array<{
    id: string;
    targetType: string;
    reason: string;
    details: string | null;
    status: string;
    resolutionNote: string | null;
    reporterName: string;
    createdAt: string;
  }>;
}) {
  const router = useRouter();
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function updateReport(
    reportId: string,
    status: "under_review" | "resolved" | "dismissed"
  ) {
    setBusyId(reportId);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_report",
          reportId,
          status,
          resolutionNote: notes[reportId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Update failed");
        return;
      }
      toast.success(`Report marked ${status}.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {reports.length === 0 ? (
        <GlassCard className="text-center text-sm text-[#F2F0E9]/65">
          No reports submitted yet.
        </GlassCard>
      ) : (
        reports.map((r) => (
          <GlassCard key={r.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <StatusPill status={r.status} />
                <span className="font-bold text-[#B9F12F]">
                  {r.targetType.toUpperCase()} · {r.reason.replace(/_/g, " ")}
                </span>
              </div>
              <span className="text-[#F2F0E9]/55">
                Reported by {r.reporterName} · {formatRelativeDate(r.createdAt)}
              </span>
            </div>

            {r.details && <p className="text-sm text-[#F2F0E9]/85">{r.details}</p>}
            {r.resolutionNote && (
              <p className="text-xs text-[#B9F12F]">Resolution note: {r.resolutionNote}</p>
            )}

            {(r.status === "open" || r.status === "under_review") && (
              <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center">
                <Input
                  placeholder="Resolution note (optional)..."
                  value={notes[r.id] ?? ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
                <div className="flex shrink-0 gap-2">
                  {r.status === "open" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === r.id}
                      onClick={() => updateReport(r.id, "under_review")}
                    >
                      Assign / Review
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyId === r.id}
                    onClick={() => updateReport(r.id, "resolved")}
                  >
                    Resolve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busyId === r.id}
                    onClick={() => updateReport(r.id, "dismissed")}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            )}
          </GlassCard>
        ))
      )}
    </div>
  );
}
