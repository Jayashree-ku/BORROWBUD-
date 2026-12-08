"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/client";
import { formatRelativeDate } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationsClient({
  userId,
  initialItems,
}: {
  userId: string;
  initialItems: NotificationItem[];
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const [busy, setBusy] = React.useState(false);

  // Realtime live updates
  React.useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifs-page-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const next = payload.new as NotificationItem;
          setItems((prev) => [next, ...prev]);
          toast.info(next.title);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  async function markOneRead(id: string) {
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", userId);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    router.refresh();
  }

  async function markAllRead() {
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false);
      if (error) {
        toast.error(error.message);
        return;
      }
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast.success("All notifications marked as read.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const unread = items.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Notifications</h1>
          <p className="mt-1 text-sm text-[#F2F0E9]/70">
            Live campus updates for requests, approvals, due dates, and announcements.
          </p>
        </div>
        {unread > 0 && (
          <Button variant="outline" size="sm" loading={busy} onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark all read ({unread})
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="You're all caught up"
          description="Borrow requests, return reminders, and campus announcements appear here in real time."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <GlassCard
              key={n.id}
              className={
                n.is_read
                  ? "p-4 opacity-80"
                  : "border-[#B9F12F]/40 bg-[#B9F12F]/6 p-4"
              }
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[#B9F12F]" aria-label="Unread" />
                    )}
                    <p className="text-sm font-bold text-[#F2F0E9]">{n.title}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-[#F2F0E9]/75">{n.body}</p>
                  <p className="text-[11px] text-[#F2F0E9]/50">
                    {formatRelativeDate(n.created_at)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {n.link && (
                    <Link
                      href={n.link}
                      onClick={() => !n.is_read && markOneRead(n.id)}
                      className="rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-[#B9F12F] hover:border-[#B9F12F]"
                    >
                      Open
                    </Link>
                  )}
                  {!n.is_read && (
                    <Button variant="ghost" size="sm" onClick={() => markOneRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
