"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, FileText, Send } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CategoryRow } from "@/types/database";

export interface AvailableCatalogOption {
  id: string;
  title: string;
  categoryName: string;
  ownerName: string;
}

export function RequestResourceForm({
  categories,
  availableResources,
}: {
  categories: CategoryRow[];
  availableResources: AvailableCatalogOption[];
}) {
  const router = useRouter();
  const today = React.useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [resourceId, setResourceId] = React.useState(availableResources[0]?.id ?? "");
  const [resourceName, setResourceName] = React.useState(availableResources[0]?.title ?? "");
  const [categoryId, setCategoryId] = React.useState(String(categories[0]?.id ?? 1));
  const [description, setDescription] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [requiredDate, setRequiredDate] = React.useState(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [submitting, setSubmitting] = React.useState(false);

  function handleSelectResource(nextId: string) {
    setResourceId(nextId);
    const found = availableResources.find((r) => r.id === nextId);
    if (found) {
      setResourceName(found.title);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: resourceId || undefined,
          resourceName,
          categoryId: Number(categoryId) || 8,
          description,
          reason,
          requiredDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not submit request.");
        return;
      }

      toast.success(
        data.kind === "borrow_request"
          ? "Borrowing request submitted! Campus alerts & owner notifications sent."
          : "Wanted resource request posted to the campus catalog!"
      );
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      toast.error("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <GlassCard className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Request a Resource</h1>
          <p className="mt-1 text-xs text-[#F2F0E9]/65">
            Select an available campus listing to trigger a BORROWBUD borrowing request &amp; campus alerts, or post a custom request.
          </p>
        </div>
        <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <Select
          label="Campus Catalog Listing (Recommended for Campus Alerts)"
          value={resourceId}
          onChange={(e) => handleSelectResource(e.target.value)}
          options={[
            ...availableResources.map((r) => ({
              value: r.id,
              label: `${r.title} (${r.categoryName} · ${r.ownerName})`,
            })),
            { value: "", label: "Other / Not listed yet (post wanted listing)" },
          ]}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Resource Name"
            required
            value={resourceName}
            onChange={(e) => setResourceName(e.target.value)}
            placeholder="e.g. Casio fx-991EX Calculator"
            leadingIcon={<FileText className="h-4 w-4" />}
          />

          {!resourceId ? (
            <Select
              label="Category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            />
          ) : (
            <Input
              label="Required By Date"
              type="date"
              required
              min={today}
              value={requiredDate}
              onChange={(e) => setRequiredDate(e.target.value)}
              leadingIcon={<Calendar className="h-4 w-4" />}
            />
          )}
        </div>

        {!resourceId && (
          <Input
            label="Required By Date"
            type="date"
            required
            min={today}
            value={requiredDate}
            onChange={(e) => setRequiredDate(e.target.value)}
            leadingIcon={<Calendar className="h-4 w-4" />}
          />
        )}

        <Input
          label="Reason for Request"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Upcoming DBMS internal lab exam / mini project"
        />

        <Textarea
          label="Description"
          required
          rows={3}
          maxLength={400}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Specify edition, accessories, preferred pickup location on campus, or return plan."
        />

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button type="submit" size="lg" loading={submitting}>
            <Send className="h-4 w-4" />
            {submitting ? "Submitting Request..." : "Submit Resource Request"}
          </Button>
          <Link href="/explore" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Browse Catalog
          </Link>
        </div>
      </form>
    </GlassCard>
  );
}
