"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Check, FileText, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";
import { formatCurrencyINR, formatRelativeDate } from "@/lib/utils";

export interface ServiceCardItem {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorBranch: string;
  mode: "request" | "offer";
  title: string;
  description: string;
  subject: string;
  pages: number | null;
  amount: number | null;
  deadline: string | null;
  status: string;
  acceptedBy: string | null;
  createdAt: string;
}

export function ServicesClient({
  currentUserId,
  initialItems,
}: {
  currentUserId: string | null;
  initialItems: ServiceCardItem[];
}) {
  const router = useRouter();
  const [filterMode, setFilterMode] = React.useState<"all" | "request" | "offer">("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const visible = initialItems.filter((item) =>
    filterMode === "all" ? true : item.mode === filterMode
  );

  async function updateService(
    id: string,
    patch: { status: string; accepted_by?: string | null },
    msg: string
  ) {
    setBusyId(id);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("services").update(patch).eq("id", id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(msg);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        {(["all", "request", "offer"] as const).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={filterMode === m ? "primary" : "secondary"}
            onClick={() => setFilterMode(m)}
          >
            {m === "all" ? "All Services" : m === "request" ? "Help Requested" : "Help Offered"}
          </Button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No student services posted yet"
          description="Need help formatting a project report or organizing lecture notes? Post the first service."
          action={
            <Link
              href={currentUserId ? "/services/new" : "/login"}
              className={buttonVariants({ variant: "primary" })}
            >
              Post a Service
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((item) => {
            const isCreator = currentUserId === item.creatorId;
            const isAcceptor = currentUserId === item.acceptedBy;

            return (
              <GlassCard key={item.id} className="flex flex-col justify-between gap-4 p-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      <StatusPill
                        status={item.mode === "offer" ? "available" : "pending"}
                        label={item.mode === "offer" ? "Service Offer" : "Help Request"}
                      />
                      <StatusPill status={item.status} />
                    </div>
                    <span className="text-[11px] text-[#F2F0E9]/55">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-[#F2F0E9]">{item.title}</h2>
                  <p className="text-xs font-semibold text-[#B9F12F]">{item.subject}</p>
                  <p className="text-xs leading-relaxed text-[#F2F0E9]/75">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#F2F0E9]/65">
                    <span>
                      By {item.creatorName} ({item.creatorBranch})
                    </span>
                    {item.pages && (
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 text-[#B9F12F]" />
                        {item.pages} pages
                      </span>
                    )}
                    {item.amount !== null && (
                      <span>Budget: {formatCurrencyINR(item.amount)}</span>
                    )}
                    {item.deadline && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#B9F12F]" />
                        Due {item.deadline}
                      </span>
                    )}
                  </div>
                </div>

                {currentUserId && (
                  <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                    {item.status === "open" && !isCreator && (
                      <Button
                        size="sm"
                        loading={busyId === item.id}
                        onClick={() =>
                          updateService(
                            item.id,
                            { status: "accepted", accepted_by: currentUserId },
                            "Service accepted!"
                          )
                        }
                      >
                        <Check className="h-4 w-4" />
                        Accept Service
                      </Button>
                    )}

                    {item.status === "accepted" && (isCreator || isAcceptor) && (
                      <Button
                        size="sm"
                        loading={busyId === item.id}
                        onClick={() =>
                          updateService(item.id, { status: "completed" }, "Marked as completed!")
                        }
                      >
                        Mark Completed
                      </Button>
                    )}

                    {item.status === "open" && isCreator && (
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busyId === item.id}
                        onClick={() =>
                          updateService(item.id, { status: "cancelled" }, "Service cancelled.")
                        }
                      >
                        <X className="h-4 w-4" />
                        Cancel
                      </Button>
                    )}
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
