import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Privacy Policy</h1>
        <GlassCard className="mt-6 space-y-4 text-sm leading-relaxed text-[#F2F0E9]/80">
          <p>
            BORROWBUD collects only the academic and contact details needed to operate
            campus resource sharing: Full Name, Personal Email, optional College Email,
            SRN, Branch, Academic Year, Section, Class Number, and Contact Number.
          </p>
          <p>
            Your SRN and Contact Number are stored in a separate Row-Level-Security
            protected table (`student_private`) accessible only to you and authorized
            campus administrators.
          </p>
          <p>
            Public resource listings only display your display name, branch, academic year,
            avatar, and factual transaction summary — never your SRN, email addresses, or
            phone number.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
}
