import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getNavbarUser } from "@/lib/queries/public";
import {
  CampusRequestsClient,
  type CampusRequestCardItem,
} from "@/components/requests/campus-requests-client";

export const dynamic = "force-dynamic";

export default async function CampusRequestsPage() {
  const [{ userId }, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();

  const { data: rawRequests } = await supabase
    .from("borrow_requests")
    .select(
      `
      id, resource_id, requester_id, requested_title, category_id, description, reason, required_date,
      message, requested_days, status, created_at,
      category:categories(name),
      resources:resources!borrow_requests_resource_id_fkey(id, title, description, categories(name)),
      requester:public_profiles!borrow_requests_requester_id_fkey(full_name, branch_code, academic_year, avatar_url)
      `
    )
    .eq("status", "pending")
    .neq("requester_id", userId)
    .order("created_at", { ascending: false })
    .limit(60);

  const reqIds = (rawRequests ?? []).map((r) => r.id);
  const { data: myResponses } = reqIds.length
    ? await supabase
        .from("request_lender_responses")
        .select("request_id, response")
        .eq("responder_id", userId)
        .in("request_id", reqIds)
    : { data: [] };

  const respMap = new Map(
    (myResponses ?? []).map((r) => [
      r.request_id,
      r.response as "interested" | "not_interested",
    ])
  );

  const items: CampusRequestCardItem[] = (rawRequests ?? []).map((r) => {
    const resRel = Array.isArray(r.resources) ? r.resources[0] : r.resources;
    const directCat = Array.isArray(r.category) ? r.category[0] : r.category;
    const resCat = resRel
      ? Array.isArray(resRel.categories)
        ? resRel.categories[0]
        : resRel.categories
      : null;
    const reqProfile = Array.isArray(r.requester) ? r.requester[0] : r.requester;

    return {
      id: r.id,
      resourceName: r.requested_title || resRel?.title || "Requested Resource",
      categoryName: directCat?.name || resCat?.name || "Academic Resource",
      description: r.description || r.message || resRel?.description || "No description provided.",
      reason: r.reason ?? null,
      requiredDate: r.required_date ?? null,
      requestedDays: r.requested_days ?? null,
      createdAt: r.created_at,
      isCatalogRequest: Boolean(r.resource_id),
      requester: {
        fullName: reqProfile?.full_name ?? "Verified Student",
        branchCode: reqProfile?.branch_code ?? "SNPSU",
        academicYear: reqProfile?.academic_year ?? 1,
        avatarUrl: reqProfile?.avatar_url ?? null,
      },
      myResponse: respMap.get(r.id) ?? null,
    };
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <CampusRequestsClient items={items} />
      </main>
      <Footer />
    </div>
  );
}
