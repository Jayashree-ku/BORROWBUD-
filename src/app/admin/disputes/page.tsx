import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminDisputesClient } from "@/components/admin/admin-disputes-client";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AdminDisputesPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("transactions")
    .select(
      `
      id, status, due_date, started_at,
      resources(title),
      owner:public_profiles!transactions_owner_id_fkey(full_name),
      borrower:public_profiles!transactions_borrower_id_fkey(full_name)
      `
    )
    .in("status", ["overdue", "disputed", "active", "return_pending"])
    .order("started_at", { ascending: false })
    .limit(50);

  const items = (data ?? []).map((tx) => {
    const res = Array.isArray(tx.resources) ? tx.resources[0] : tx.resources;
    const owner = Array.isArray(tx.owner) ? tx.owner[0] : tx.owner;
    const borrower = Array.isArray(tx.borrower) ? tx.borrower[0] : tx.borrower;
    return {
      id: tx.id,
      title: res?.title ?? "Resource",
      status: tx.status,
      dueDate: tx.due_date,
      ownerName: owner?.full_name ?? "Owner",
      borrowerName: borrower?.full_name ?? "Borrower",
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Loan Disputes &amp; Overdue</h1>
        <AdminNav />
        <AdminDisputesClient items={items} />
      </main>
      <Footer />
    </div>
  );
}
