"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Edit3, Eye, Package, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";

export interface MyListingItem {
  id: string;
  title: string;
  description: string;
  condition: string;
  sharing_type: string;
  status: string;
  max_loan_days: number | null;
  category_name: string;
  hasOpenTx: boolean;
}

export function MyListingsClient({
  userId,
  initialListings,
}: {
  userId: string;
  initialListings: MyListingItem[];
}) {
  const router = useRouter();
  const [listings, setListings] = React.useState(initialListings);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function toggleAvailability(item: MyListingItem) {
    if (item.hasOpenTx) {
      toast.error("Cannot change availability while a transaction is open.");
      return;
    }
    const nextStatus = item.status === "available" ? "reserved" : "available";
    setBusyId(item.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("resources")
        .update({ status: nextStatus })
        .eq("id", item.id)
        .eq("owner_id", userId);
      if (error) {
        toast.error(error.message);
        return;
      }
      setListings((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x))
      );
      toast.success(`Listing marked as ${nextStatus}.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function softDelete(item: MyListingItem) {
    if (item.hasOpenTx) {
      toast.error("Cannot remove a listing with an active or disputed transaction.");
      return;
    }
    setBusyId(item.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("resources")
        .update({ status: "removed" })
        .eq("id", item.id)
        .eq("owner_id", userId);
      if (error) {
        toast.error(error.message);
        return;
      }
      setListings((prev) => prev.filter((x) => x.id !== item.id));
      toast.success("Listing removed.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  if (listings.length === 0) {
    return (
      <EmptyState
        icon={<Package className="h-6 w-6" />}
        title="You have no listings yet"
        description="List a textbook, scientific calculator, or lab kit to help fellow students."
        action={
          <Link href="/my-listings/new" className={buttonVariants({ variant: "primary" })}>
            Create First Listing
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {listings.map((item) => (
        <GlassCard key={item.id} className="flex flex-col justify-between gap-4 p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
                {item.category_name}
              </span>
              <div className="flex gap-1.5">
                <StatusPill status={item.sharing_type} />
                <StatusPill status={item.status} />
              </div>
            </div>
            <h2 className="mt-2 text-lg font-bold text-[#F2F0E9]">{item.title}</h2>
            <p className="mt-1 line-clamp-2 text-xs text-[#F2F0E9]/70">{item.description}</p>
            {item.hasOpenTx && (
              <p className="mt-2 text-[11px] font-medium text-amber-300">
                Locked: an active transaction is currently open on this item.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <Link
              href={`/resources/${item.id}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <Eye className="h-3.5 w-3.5" />
              View
            </Link>
            <Link
              href={`/my-listings/${item.id}/edit`}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </Link>
            {(item.status === "available" || item.status === "reserved") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={item.hasOpenTx}
                loading={busyId === item.id}
                onClick={() => toggleAvailability(item)}
              >
                <Power className="h-3.5 w-3.5" />
                {item.status === "available" ? "Pause" : "Make Available"}
              </Button>
            )}
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={item.hasOpenTx}
              loading={busyId === item.id}
              onClick={() => softDelete(item)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
