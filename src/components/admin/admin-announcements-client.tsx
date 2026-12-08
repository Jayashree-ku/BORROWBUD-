"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusPill } from "@/components/ui/status-pill";
import { formatRelativeDate } from "@/lib/utils";

export function AdminAnnouncementsClient({
  items,
}: {
  items: Array<{
    id: string;
    title: string;
    body: string;
    is_active: boolean;
    created_at: string;
  }>;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function createAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_announcement", title, body }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to post announcement");
        return;
      }
      toast.success("Announcement published!");
      setTitle("");
      setBody("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function toggle(id: string, isActive: boolean) {
    const res = await fetch("/api/admin/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_announcement",
        announcementId: id,
        isActive,
      }),
    });
    if (res.ok) {
      toast.success(isActive ? "Announcement enabled" : "Announcement archived");
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <GlassCard>
        <form onSubmit={createAnnouncement} className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
            <Megaphone className="h-4 w-4 text-[#B9F12F]" />
            New Campus Announcement
          </h2>
          <Input
            label="Title"
            required
            placeholder="e.g. Semester Exam Resource Return Drive"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            label="Message"
            required
            placeholder="Share campus library desk timings or reminder notes..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button type="submit" loading={submitting}>
            Publish Announcement
          </Button>
        </form>
      </GlassCard>

      <div className="space-y-3">
        {items.map((a) => (
          <GlassCard
            key={a.id}
            className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
          >
            <div>
              <div className="flex items-center gap-2">
                <StatusPill
                  status={a.is_active ? "active" : "cancelled"}
                  label={a.is_active ? "Active" : "Archived"}
                />
                <span className="text-xs text-[#F2F0E9]/55">
                  {formatRelativeDate(a.created_at)}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[#F2F0E9]">{a.title}</p>
              <p className="mt-1 text-xs text-[#F2F0E9]/75">{a.body}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => toggle(a.id, !a.is_active)}
            >
              {a.is_active ? "Archive" : "Activate"}
            </Button>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
