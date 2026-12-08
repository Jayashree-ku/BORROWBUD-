import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries/lookups";
import { getNavbarUser } from "@/lib/queries/public";
import { ResourceForm } from "@/components/resources/resource-form";

export const dynamic = "force-dynamic";

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, { userId }, categories, navUser] = await Promise.all([
    params,
    requireVerifiedStudent(),
    getCategories(),
    getNavbarUser(),
  ]);

  const supabase = await createServerSupabaseClient();
  const { data: resource } = await supabase
    .from("resources")
    .select("*")
    .eq("id", id)
    .eq("owner_id", userId)
    .maybeSingle();

  if (!resource) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Edit Listing</h1>
          <Link href="/my-listings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </div>

        <ResourceForm
          userId={userId}
          categories={categories}
          mode="edit"
          resourceId={resource.id}
          initial={{
            title: resource.title,
            description: resource.description,
            categoryId: resource.category_id,
            condition: resource.condition,
            sharingType: resource.sharing_type,
            maxLoanDays: resource.max_loan_days ?? undefined,
            exchangeWanted: resource.exchange_wanted ?? "",
            estimatedValue: resource.estimated_value ?? undefined,
            imagePath: resource.image_path,
          }}
        />
      </main>
      <Footer />
    </div>
  );
}
