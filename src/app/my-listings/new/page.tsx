import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { buttonVariants } from "@/components/ui/button";
import { requireVerifiedStudent } from "@/lib/auth";
import { getCategories } from "@/lib/queries/lookups";
import { getNavbarUser } from "@/lib/queries/public";
import { ResourceForm } from "@/components/resources/resource-form";

export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const [{ userId }, categories, navUser] = await Promise.all([
    requireVerifiedStudent(),
    getCategories(),
    getNavbarUser(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold text-[#F2F0E9]">Create Resource Listing</h1>
            <p className="mt-1 text-xs text-[#F2F0E9]/65">
              Share an academic item for lending, exchange, donation, or post a wanted request.
            </p>
          </div>
          <Link href="/my-listings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="h-4 w-4" />
            My Listings
          </Link>
        </div>

        <ResourceForm userId={userId} categories={categories} mode="create" />
      </main>
      <Footer />
    </div>
  );
}
