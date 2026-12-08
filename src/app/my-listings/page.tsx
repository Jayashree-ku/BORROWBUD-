import Link from "next/link";
import { Plus } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import { MyListingsClient } from "@/components/resources/my-listings-client";

export const dynamic = "force-dynamic";

export default async function MyListingsPage() {
  const [{ userId }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();
  const [{ data: rows }, { data: openTxs }] = await Promise.all([
    supabase
      .from("resources")
      .select("id, title, description, condition, sharing_type, status, max_loan_days, created_at, categories(name)")
      .eq("owner_id", userId)
      .neq("status", "removed")
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select("resource_id")
      .eq("owner_id", userId)
      .in("status", ["active", "return_pending", "overdue", "disputed"]),
  ]);

  const lockedIds = new Set((openTxs ?? []).map((t) => t.resource_id));

  const listings = (rows ?? []).map((r) => {
    const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      condition: r.condition,
      sharing_type: r.sharing_type,
      status: r.status,
      max_loan_days: r.max_loan_days,
      category_name: cat?.name ?? "General",
      hasOpenTx: lockedIds.has(r.id),
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-extrabold text-[#F2F0E9]">My Listings</h1>
            <p className="mt-1 text-sm text-[#F2F0E9]/70">
              Manage resources you are lending, exchanging, donating, or requesting.
            </p>
          </div>
          <Link href="/my-listings/new" className={buttonVariants({ variant: "primary" })}>
            <Plus className="h-4 w-4" />
            New Listing
          </Link>
        </div>

        <MyListingsClient userId={userId} initialListings={listings} />
      </main>
      <Footer />
    </div>
  );
}
