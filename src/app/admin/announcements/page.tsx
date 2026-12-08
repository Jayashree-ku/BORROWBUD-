import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminAnnouncementsClient } from "@/components/admin/admin-announcements-client";
import { requireAdmin } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const [, navUser] = await Promise.all([requireAdmin(), getNavbarUser()]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Campus Announcements</h1>
        <AdminNav />
        <AdminAnnouncementsClient items={data ?? []} />
      </main>
      <Footer />
    </div>
  );
}
