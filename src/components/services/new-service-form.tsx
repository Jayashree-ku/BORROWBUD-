"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Save, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { serviceSchema, type ServiceInput } from "@/lib/validators/service";

export function NewServiceForm() {
  const router = useRouter();
  const form = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema) as never,
    defaultValues: {
      mode: "request",
      title: "",
      description: "",
      subject: "",
      pages: undefined,
      amount: undefined,
      deadline: "",
    },
  });

  async function onSubmit(values: ServiceInput) {
    const res = await fetch("/api/services", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not post service.");
      return;
    }
    toast.success("Service posted!");
    router.push("/services");
    router.refresh();
  }

  return (
    <GlassCard className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Post a Student Service</h1>
          <p className="mt-1 text-xs text-[#F2F0E9]/65">
            Permitted examples: handwriting assistance, transcription, document formatting,
            academic note organisation.
          </p>
        </div>
        <Link href="/services" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3.5 text-xs text-amber-100">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p>
          BORROWBUD does not support academic dishonesty. Services must not involve
          submitting another person&apos;s work as your own.
        </p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Service Type"
            required
            options={[
              { value: "request", label: "Request Help" },
              { value: "offer", label: "Offer Help" },
            ]}
            error={form.formState.errors.mode?.message}
            {...form.register("mode")}
          />
          <Input
            label="Subject"
            required
            placeholder="e.g. DBMS / Engineering Drawing"
            error={form.formState.errors.subject?.message}
            {...form.register("subject")}
          />
        </div>

        <Input
          label="Title"
          required
          placeholder="e.g. Document formatting & LaTeX diagram cleanup for seminar notes"
          error={form.formState.errors.title?.message}
          {...form.register("title")}
        />

        <Textarea
          label="Description"
          required
          placeholder="Describe formatting, transcription, or note organization help clearly..."
          error={form.formState.errors.description?.message}
          {...form.register("description")}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Pages (Optional)"
            type="number"
            min={1}
            error={form.formState.errors.pages?.message}
            {...form.register("pages")}
          />
          <Input
            label="Amount INR (Optional)"
            type="number"
            min={0}
            error={form.formState.errors.amount?.message}
            {...form.register("amount")}
          />
          <Input
            label="Target Date (Optional)"
            type="date"
            error={form.formState.errors.deadline?.message}
            {...form.register("deadline")}
          />
        </div>

        <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" />
          Publish Service
        </Button>
      </form>
    </GlassCard>
  );
}
