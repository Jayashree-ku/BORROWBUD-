"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CONDITION_OPTIONS,
  SHARING_TYPE_OPTIONS,
  resourceSchema,
  type ResourceFormInput,
} from "@/lib/validators/resource";
import { compressImageToWebP } from "@/lib/image-compression";
import { createClient } from "@/lib/supabase/client";
import { getResourceImageUrl } from "@/components/resources/resource-card";
import type { CategoryRow } from "@/types/database";

export function ResourceForm({
  userId,
  categories,
  mode,
  resourceId,
  initial,
}: {
  userId: string;
  categories: CategoryRow[];
  mode: "create" | "edit";
  resourceId?: string;
  initial?: Partial<ResourceFormInput>;
}) {
  const router = useRouter();
  const [imagePath, setImagePath] = React.useState<string | null>(initial?.imagePath ?? null);
  const [uploading, setUploading] = React.useState(false);

  const form = useForm<ResourceFormInput>({
    resolver: zodResolver(resourceSchema) as never,
    defaultValues: {
      title: initial?.title ?? "",
      description: initial?.description ?? "",
      categoryId: initial?.categoryId ?? categories[0]?.id ?? 1,
      condition: initial?.condition ?? "good",
      sharingType: initial?.sharingType ?? "lend",
      maxLoanDays: initial?.maxLoanDays ?? 7,
      exchangeWanted: initial?.exchangeWanted ?? "",
      estimatedValue: initial?.estimatedValue ?? undefined,
      imagePath: initial?.imagePath ?? null,
    },
  });

  const sharingType = form.watch("sharingType");

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const webpBlob = await compressImageToWebP(file, 1280);
      const supabase = createClient();
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error } = await supabase.storage
        .from("resource-images")
        .upload(path, webpBlob, { contentType: "image/webp", upsert: false });

      if (error) {
        toast.error(error.message);
        return;
      }
      setImagePath(path);
      form.setValue("imagePath", path);
      toast.success("Image compressed & uploaded!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(values: ResourceFormInput) {
    const supabase = createClient();
    const payload = {
      owner_id: userId,
      category_id: values.categoryId,
      title: values.title,
      description: values.description,
      condition: values.condition,
      sharing_type: values.sharingType,
      max_loan_days:
        values.sharingType === "lend" || values.sharingType === "borrow"
          ? values.maxLoanDays ?? 7
          : null,
      exchange_wanted:
        values.sharingType === "exchange" ? values.exchangeWanted || null : null,
      estimated_value: values.estimatedValue ?? null,
      image_path: imagePath,
    };

    if (mode === "create") {
      const { error } = await supabase.from("resources").insert(payload);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Resource listed on BORROWBUD!");
      router.push("/my-listings");
      router.refresh();
    } else if (resourceId) {
      const { error } = await supabase
        .from("resources")
        .update(payload)
        .eq("id", resourceId)
        .eq("owner_id", userId);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Listing updated!");
      router.push("/my-listings");
      router.refresh();
    }
  }

  const previewUrl = getResourceImageUrl(imagePath);

  return (
    <GlassCard className="space-y-6">
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <Input
          label="Resource Title"
          required
          placeholder="e.g. Casio fx-991EX ClassWiz or DBMS Textbook"
          error={form.formState.errors.title?.message}
          {...form.register("title")}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Category"
            required
            options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
            error={form.formState.errors.categoryId?.message}
            {...form.register("categoryId")}
          />
          <Select
            label="Condition"
            required
            options={CONDITION_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
            error={form.formState.errors.condition?.message}
            {...form.register("condition")}
          />
          <Select
            label="Sharing Type"
            required
            options={SHARING_TYPE_OPTIONS.map((s) => ({ value: s.value, label: s.label }))}
            error={form.formState.errors.sharingType?.message}
            {...form.register("sharingType")}
          />
        </div>

        <Textarea
          label="Description"
          required
          placeholder="Edition, included accessories, pickup spot on campus, or notes..."
          error={form.formState.errors.description?.message}
          {...form.register("description")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {(sharingType === "lend" || sharingType === "borrow") && (
            <Input
              label="Max Loan Duration (Days)"
              type="number"
              min={1}
              max={90}
              placeholder="14"
              error={form.formState.errors.maxLoanDays?.message}
              {...form.register("maxLoanDays")}
            />
          )}

          {sharingType === "exchange" && (
            <Input
              label="What do you want in exchange?"
              required
              placeholder="e.g. Computer Networks Textbook or Arduino Kit"
              error={form.formState.errors.exchangeWanted?.message}
              {...form.register("exchangeWanted")}
            />
          )}

          <Input
            label="Estimated Value (INR, Optional)"
            type="number"
            min={0}
            step="10"
            placeholder="e.g. 650"
            hint="Used only for real campus impact savings calculations."
            error={form.formState.errors.estimatedValue?.message}
            {...form.register("estimatedValue")}
          />
        </div>

        {/* Image Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#F2F0E9]/85">
            Resource Photo (Optional · Auto-compressed to WebP &le; 2 MB)
          </label>
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-white/20 bg-white/3 p-4">
            {previewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Resource preview"
                className="h-20 w-28 rounded-xl border border-white/15 object-cover"
              />
            )}
            <div className="flex flex-wrap gap-2">
              <label className="bb-focus-ring inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#B9F12F]/45 px-4 text-xs font-semibold text-[#F2F0E9] hover:bg-[#B9F12F]/10">
                <ImagePlus className="h-4 w-4 text-[#B9F12F]" />
                {uploading ? "Compressing & Uploading..." : previewUrl ? "Replace Photo" : "Upload Photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={handleImageUpload}
                />
              </label>
              {imagePath && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setImagePath(null);
                    form.setValue("imagePath", null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>

        <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" />
          {mode === "create" ? "Publish Listing" : "Save Changes"}
        </Button>
      </form>
    </GlassCard>
  );
}
