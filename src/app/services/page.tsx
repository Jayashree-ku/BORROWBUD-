import Link from "next/link";
import { Plus, ShieldAlert } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";
import { getNavbarUser } from "@/lib/queries/public";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ServicesClient, type ServiceCardItem } from "@/components/services/services-client";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const navUser = await getNavbarUser();
  let items: ServiceCardItem[] = [];

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("services")
      .select(
        `
        id, creator_id, mode, title, description, subject, pages, amount, deadline, status, accepted_by, created_at,
        creator:public_profiles!services_creator_id_fkey(full_name, branch_code)
        `
      )
      .neq("status", "suspended")
      .order("created_at", { ascending: false })
      .limit(50);

    items = (data ?? []).map((row) => {
      const creator = Array.isArray(row.creator) ? row.creator[0] : row.creator;
      return {
        id: row.id,
        creatorId: row.creator_id,
        creatorName: creator?.full_name ?? "Student",
        creatorBranch: creator?.branch_code ?? "SNPSU",
        mode: row.mode,
        title: row.title,
        description: row.description,
        subject: row.subject,
        pages: row.pages,
        amount: row.amount !== null ? Number(row.amount) : null,
        deadline: row.deadline,
        status: row.status,
        acceptedBy: row.accepted_by,
        createdAt: row.created_at,
      };
    });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Student Services</h1>
            <p className="mt-1 text-sm text-[#F2F0E9]/70">
              Peer support for handwriting assistance, transcription, document formatting,
              and academic note organisation.
            </p>
          </div>
          <Link
            href={navUser ? "/services/new" : "/login?next=/services/new"}
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <Plus className="h-4 w-4" />
            Post Service
          </Link>
        </div>

        {/* Persistent Academic Integrity Notice */}
        <div
          role="note"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs text-amber-100"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p className="leading-relaxed">
            <strong className="font-bold">Academic Integrity Policy:</strong> BORROWBUD does
            not support academic dishonesty. Services must not involve submitting another
            person&apos;s work as your own.
          </p>
        </div>

        <ServicesClient currentUserId={navUser?.id ?? null} initialItems={items} />
      </main>
      <Footer />
    </div>
  );
}
