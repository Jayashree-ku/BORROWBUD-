import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminResourcesClient } from "@/components/admin/admin-resources-client";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AdminResourcesPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("resources")
    .select("id, title, sharing_type, status, created_at, categories(name), profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  const items = (data ?? []).map((r) => {
    const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
    const owner = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    return {
      id: r.id,
      title: r.title,
      sharingType: r.sharing_type,
      status: r.status,
      categoryName: cat?.name ?? "General",
      ownerName: owner?.full_name ?? "Student",
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Resource Moderation</h1>
        <AdminNav />
        <AdminResourcesClient items={items} />
      </main>
      <Footer />
    </div>
  );
}
