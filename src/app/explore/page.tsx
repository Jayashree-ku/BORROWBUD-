import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getNavbarUser } from "@/lib/queries/public";
import { getCategories } from "@/lib/queries/lookups";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { ExploreClient } from "@/components/resources/explore-client";
import type { ResourceCardItem } from "@/components/resources/resource-card";

export const dynamic = "force-dynamic";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    sharing_type?: string;
    condition?: string;
    availability?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const [navUser, categories, params] = await Promise.all([
    getNavbarUser(),
    getCategories(),
    searchParams,
  ]);

  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = 12;
  const q = (params.q ?? "").trim();
  const category = params.category ?? "";
  const sharingType = params.sharing_type ?? "";
  const condition = params.condition ?? "";
  const availability = params.availability ?? "available";
  const sort = params.sort ?? "newest";

  let items: ResourceCardItem[] = [];
  let totalCount = 0;

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("resources")
      .select(
        `
        id, title, description, image_path, condition, sharing_type, status, max_loan_days, estimated_value, created_at,
        categories!inner(name, slug),
        owner:public_profiles!resources_owner_id_fkey!inner(full_name, branch_code, academic_year, status)
        `,
        { count: "exact" }
      )
      .neq("status", "removed")
      .neq("status", "suspended")
      .neq("sharing_type", "borrow")
      .eq("owner.status", "active");

    if (availability === "available") {
      query = query.eq("status", "available");
    }
    if (q) {
      query = query.textSearch("search", q, { type: "websearch", config: "english" });
    }
    if (category) {
      query = query.eq("categories.slug", category);
    }
    if (sharingType) {
      query = query.eq("sharing_type", sharingType);
    }
    if (condition) {
      query = query.eq("condition", condition);
    }

    if (sort === "title_asc") {
      query = query.order("title", { ascending: true });
    } else if (sort === "value_desc") {
      query = query.order("estimated_value", { ascending: false, nullsFirst: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    const from = (page - 1) * pageSize;
    const { data, count } = await query.range(from, from + pageSize - 1);

    totalCount = count ?? 0;
    items = (data ?? []).map((row) => {
      const cat = Array.isArray(row.categories) ? row.categories[0] : row.categories;
      const own = Array.isArray(row.owner) ? row.owner[0] : row.owner;
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        image_path: row.image_path,
        condition: row.condition,
        sharing_type: row.sharing_type,
        status: row.status,
        max_loan_days: row.max_loan_days,
        category_name: cat?.name ?? "General",
        owner_name: own?.full_name ?? "Student",
        owner_branch: own?.branch_code ?? "SNPSU",
        owner_year: Number(own?.academic_year ?? 1),
      };
    });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <ExploreClient
          items={items}
          totalCount={totalCount}
          page={page}
          pageSize={pageSize}
          categories={categories}
          isAuthenticated={Boolean(navUser)}
          initialFilters={{
            q,
            category,
            sharing_type: sharingType,
            condition,
            availability,
            sort,
          }}
        />
      </main>
      <Footer />
    </div>
  );
}
