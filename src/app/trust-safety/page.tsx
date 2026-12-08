import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function TrustSafetyPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Trust & Safety</h1>
        <p className="mt-2 text-sm text-[#F2F0E9]/75">
          How BORROWBUD keeps Sapthagiri NPS University peer sharing transparent and safe.
        </p>

        <div className="mt-8 space-y-5">
          <GlassCard>
            <h2 className="text-lg font-bold text-[#B9F12F]">Email-Verified Students</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/80">
              Every active student account requires 6-digit email OTP verification before
              creating listings or borrowing items. Email verification proves email ownership;
              physical College ID card verification is tracked separately and currently marked
              &ldquo;Not yet available&rdquo;.
            </p>
          </GlassCard>
          <GlassCard>
            <h2 className="text-lg font-bold text-[#B9F12F]">Mutual Contact Consent</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/80">
              Phone numbers are stored in an isolated database table (`student_private`) and
              are only returned via the `reveal_contact` database function when both the
              borrower and owner explicitly consent for that transaction.
            </p>
          </GlassCard>
          <GlassCard>
            <h2 className="text-lg font-bold text-[#B9F12F]">Safe Campus Handovers</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/80">
              Meet in well-lit, populated campus locations (library foyer, academic block
              common areas, canteen) during college hours. Inspect item condition together
              before handover and confirm return promptly.
            </p>
          </GlassCard>
        </div>
      </main>
      <Footer />
    </div>
  );
}
