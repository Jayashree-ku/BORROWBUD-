"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Mail, Phone, Save, Upload, User } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Avatar } from "@/components/ui/avatar";
import { profileEditSchema, type ProfileEditInput } from "@/lib/validators/profile";
import { createClient } from "@/lib/supabase/client";
import { compressImageToWebP } from "@/lib/image-compression";
import type { BranchRow } from "@/types/database";

export function ProfileEditForm({
  userId,
  branches,
  initial,
}: {
  userId: string;
  branches: BranchRow[];
  initial: ProfileEditInput & { avatarUrl: string | null };
}) {
  const router = useRouter();
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(initial.avatarUrl);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);

  const form = useForm<ProfileEditInput>({
    resolver: zodResolver(profileEditSchema) as never,
    defaultValues: {
      fullName: initial.fullName,
      collegeEmail: initial.collegeEmail,
      branchId: initial.branchId,
      academicYear: initial.academicYear,
      section: initial.section,
      classNumber: initial.classNumber,
      contactNumber: initial.contactNumber,
    },
  });

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const compressed = await compressImageToWebP(file, 512);
      const supabase = createClient();
      const path = `${userId}/avatar-${Date.now()}.webp`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, compressed, { contentType: "image/webp", upsert: true });
      if (upErr) {
        toast.error(upErr.message);
        return;
      }
      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(path);

      const { error: profErr } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", userId);
      if (profErr) {
        toast.error(profErr.message);
        return;
      }
      setAvatarUrl(publicUrl);
      toast.success("Avatar updated!");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function onSubmit(values: ProfileEditInput) {
    const supabase = createClient();
    const { error: pErr } = await supabase
      .from("profiles")
      .update({
        full_name: values.fullName,
        college_email: values.collegeEmail || null,
        branch_id: values.branchId,
        academic_year: values.academicYear,
        section: values.section,
        class_number: values.classNumber,
      })
      .eq("id", userId);

    if (pErr) {
      toast.error(pErr.message);
      return;
    }

    const { error: spErr } = await supabase
      .from("student_private")
      .update({ contact_number: values.contactNumber })
      .eq("student_id", userId);

    if (spErr) {
      toast.error(spErr.message);
      return;
    }

    toast.success("Profile updated!");
    router.push("/profile");
    router.refresh();
  }

  return (
    <GlassCard className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Edit Profile</h1>
          <p className="mt-1 text-xs text-[#F2F0E9]/65">
            Update your permitted academic and contact information. SRN and verification
            roles cannot be modified here.
          </p>
        </div>
        <Link href="/profile" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
      </div>

      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/4 p-4">
        <Avatar name={initial.fullName} src={avatarUrl} size="lg" />
        <div>
          <label className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Upload className="h-3.5 w-3.5" />
            {uploadingAvatar ? "Uploading..." : "Upload Avatar"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleAvatarChange}
              disabled={uploadingAvatar}
            />
          </label>
          <p className="mt-1.5 text-[11px] text-[#F2F0E9]/55">
            JPEG, PNG or WebP (compressed automatically, max 2 MB).
          </p>
        </div>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            required
            leadingIcon={<User className="h-4 w-4" />}
            error={form.formState.errors.fullName?.message}
            {...form.register("fullName")}
          />
          <Input
            label="College Email (Optional)"
            type="email"
            leadingIcon={<Mail className="h-4 w-4" />}
            error={form.formState.errors.collegeEmail?.message}
            {...form.register("collegeEmail")}
          />
          <Select
            label="Branch"
            required
            options={branches.map((b) => ({ value: String(b.id), label: `${b.code} — ${b.name}` }))}
            error={form.formState.errors.branchId?.message}
            {...form.register("branchId")}
          />
          <Select
            label="Academic Year"
            required
            options={[1, 2, 3, 4, 5].map((y) => ({ value: String(y), label: `Year ${y}` }))}
            error={form.formState.errors.academicYear?.message}
            {...form.register("academicYear")}
          />
          <Input
            label="Section"
            required
            error={form.formState.errors.section?.message}
            {...form.register("section")}
          />
          <Input
            label="Class Number"
            required
            error={form.formState.errors.classNumber?.message}
            {...form.register("classNumber")}
          />
          <div className="sm:col-span-2">
            <Input
              label="Contact Number"
              type="tel"
              required
              leadingIcon={<Phone className="h-4 w-4" />}
              error={form.formState.errors.contactNumber?.message}
              {...form.register("contactNumber")}
            />
          </div>
        </div>

        <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
          <Save className="h-4 w-4" />
          Save Changes
        </Button>
      </form>
    </GlassCard>
  );
}
