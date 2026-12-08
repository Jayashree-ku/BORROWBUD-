import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { requireVerifiedStudent } from "@/lib/auth";
import { getNavbarUser } from "@/lib/queries/public";
import { NewServiceForm } from "@/components/services/new-service-form";

export const dynamic = "force-dynamic";

export default async function NewServicePage() {
  const [, navUser] = await Promise.all([requireVerifiedStudent(), getNavbarUser()]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={navUser} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <NewServiceForm />
      </main>
      <Footer />
    </div>
  );
}
