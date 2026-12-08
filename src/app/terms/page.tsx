import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Terms of Use</h1>
        <GlassCard className="mt-6 space-y-4 text-sm leading-relaxed text-[#F2F0E9]/80">
          <p>
            1. BORROWBUD is intended exclusively for students of Sapthagiri NPS University
            for sharing legitimate academic resources and peer support services.
          </p>
          <p>
            2. Borrowers must return loaned items in the agreed condition by the due date.
            Unreturned or damaged items may be reported and escalated to campus moderators.
          </p>
          <p>
            3. BORROWBUD does not support academic dishonesty. Student Services must not
            involve writing assignments, taking exams, or submitting another person&apos;s
            work as your own.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
}
