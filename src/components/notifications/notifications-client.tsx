"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, MessageSquare, Save } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export interface AlertPreferencesState {
  inAppAlertsEnabled: boolean;
  inAppAlertsUpdatedAt: string | null;
  whatsappOptIn: boolean;
  whatsappConsentUpdatedAt: string | null;
  whatsappProviderEnabled: boolean;
}

export function NotificationsClient({
  userId,
  initialItems,
  initialPreferences,
}: {
  userId: string;
  initialItems: NotificationItem[];
  initialPreferences: AlertPreferencesState;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(initialItems);
  const [busy, setBusy] = React.useState(false);
  const [prefs, setPrefs] = React.useState(initialPreferences);
  const [savingPrefs, setSavingPrefs] = React.useState(false);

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

  async function savePreferences() {
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inAppAlertsEnabled: prefs.inAppAlertsEnabled,
          whatsappOptIn: prefs.whatsappOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save alert preferences.");
        return;
      }
      setPrefs({
        inAppAlertsEnabled: data.inAppAlertsEnabled,
        inAppAlertsUpdatedAt: data.inAppAlertsUpdatedAt,
        whatsappOptIn: data.whatsappOptIn,
        whatsappConsentUpdatedAt: data.whatsappConsentUpdatedAt,
        whatsappProviderEnabled: data.whatsappProviderEnabled,
      });
      toast.success("Campus alert preferences updated.");
      router.refresh();
    } catch {
      toast.error("Network error while saving preferences.");
    } finally {
      setSavingPrefs(false);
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

      <GlassCard className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
              <MessageSquare className="h-4 w-4 text-[#B9F12F]" />
              Campus Alert Preferences
            </h2>
            <p className="mt-0.5 text-xs text-[#F2F0E9]/65">
              BORROWBUD is always the primary platform. WhatsApp is used only for one-way alerts linking back to BORROWBUD.
            </p>
          </div>
          <Button variant="primary" size="sm" loading={savingPrefs} onClick={savePreferences}>
            <Save className="h-3.5 w-3.5" />
            Save Preferences
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/4 p-3.5">
            <Checkbox
              label="In-app campus alerts"
              checked={prefs.inAppAlertsEnabled}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, inAppAlertsEnabled: e.target.checked }))
              }
            />
            <p className="mt-1.5 pl-7 text-[11px] text-[#F2F0E9]/60">
              Receive in-app notifications when peers post new borrowing requests or request statuses change.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/4 p-3.5">
            <Checkbox
              label="WhatsApp campus alerts (Opt-in)"
              checked={prefs.whatsappOptIn}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, whatsappOptIn: e.target.checked }))
              }
            />
            <p className="mt-1.5 pl-7 text-[11px] text-[#F2F0E9]/60">
              Receive one-way WhatsApp alerts with links to BORROWBUD when students post borrowing requests. Phone numbers are never shared publicly.
            </p>
            <p className="mt-1 pl-7 text-[11px] text-[#B9F12F]/80">
              {prefs.whatsappOptIn
                ? prefs.whatsappConsentUpdatedAt
                  ? `Opted in (${formatRelativeDate(prefs.whatsappConsentUpdatedAt)})`
                  : "Opt-in pending save"
                : prefs.whatsappConsentUpdatedAt
                  ? `Opted out (${formatRelativeDate(prefs.whatsappConsentUpdatedAt)})`
                  : "Not opted in"}
              {!prefs.whatsappProviderEnabled && " · WhatsApp delivery inactive until templates are enabled"}
            </p>
          </div>
        </div>
      </GlassCard>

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
