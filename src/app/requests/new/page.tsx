import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries/lookups";
import { getNavbarUser } from "@/lib/queries/public";
import {
  RequestResourceForm,
  type AvailableCatalogOption,
} from "@/components/requests/request-resource-form";

export const dynamic = "force-dynamic";

export default async function NewBorrowRequestPage() {
  const [{ userId }, categories, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getCategories(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();
  const { data: rawAvailable } = await supabase
    .from("available_resources")
    .select("id, title, category_name, owner_name, owner_id")
    .neq("owner_id", userId)
    .in("sharing_type", ["lend", "donate"])
    .order("created_at", { ascending: false })
    .limit(50);

  const availableResources: AvailableCatalogOption[] = (rawAvailable ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    categoryName: r.category_name,
    ownerName: r.owner_name,
  }));

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <RequestResourceForm
          categories={categories}
          availableResources={availableResources}
        />
      </main>
      <Footer />
    </div>
  );
}
