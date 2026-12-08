"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Hash, IdCard, Mail, Phone, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { completeProfileSchema, type CompleteProfileInput } from "@/lib/validators/auth";
import type { BranchRow } from "@/types/database";

export function CompleteProfileForm({
  defaultName,
  email,
  branches,
}: {
  defaultName: string;
  email: string;
  branches: BranchRow[];
}) {
  const router = useRouter();
  const form = useForm<CompleteProfileInput>({
    resolver: zodResolver(completeProfileSchema) as never,
    defaultValues: {
      fullName: defaultName,
      collegeEmail: "",
      srn: "",
      branchId: branches[0]?.id ?? 1,
      academicYear: 1,
      section: "",
      classNumber: "",
      contactNumber: "",
    },
  });

  async function onSubmit(values: CompleteProfileInput) {
    const res = await fetch("/api/auth/complete-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Could not complete profile.");
      return;
    }
    toast.success("Campus profile saved!");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#F2F0E9]">Complete Your Campus Profile</h2>
        <p className="mt-1.5 text-sm text-[#F2F0E9]/70">
          Signed in as <span className="text-[#B9F12F]">{email}</span>. Add your SRN and
          academic details to access BORROWBUD.
        </p>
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
            label="SRN"
            required
            placeholder="SNPSU23CS012"
            leadingIcon={<IdCard className="h-4 w-4" />}
            error={form.formState.errors.srn?.message}
            {...form.register("srn")}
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
            placeholder="A"
            error={form.formState.errors.section?.message}
            {...form.register("section")}
          />
          <Input
            label="Class Number"
            required
            placeholder="15"
            leadingIcon={<Hash className="h-3.5 w-3.5" />}
            error={form.formState.errors.classNumber?.message}
            {...form.register("classNumber")}
          />
          <Input
            label="Contact Number"
            type="tel"
            required
            placeholder="+919876543210"
            leadingIcon={<Phone className="h-4 w-4" />}
            error={form.formState.errors.contactNumber?.message}
            {...form.register("contactNumber")}
          />
          <Input
            label="College Email (Optional)"
            type="email"
            placeholder="student@snpsu.edu.in"
            leadingIcon={<Mail className="h-4 w-4" />}
            error={form.formState.errors.collegeEmail?.message}
            {...form.register("collegeEmail")}
          />
        </div>

        <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Save Campus Profile
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
