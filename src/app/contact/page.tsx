import { Mail, MapPin, ShieldAlert } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { getNavbarUser } from "@/lib/queries/public";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Contact & Campus Support</h1>
        <p className="mt-2 text-sm text-[#F2F0E9]/70">
          Need help with a borrowing dispute, account suspension review, or campus rollout?
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          <GlassCard>
            <Mail className="h-5 w-5 text-[#B9F12F]" />
            <h2 className="mt-3 text-base font-bold text-[#F2F0E9]">Student Helpdesk</h2>
            <p className="mt-1.5 text-xs text-[#F2F0E9]/70">
              Use your registered account to file reports directly on any listing or transaction.
            </p>
          </GlassCard>
          <GlassCard>
            <MapPin className="h-5 w-5 text-[#B9F12F]" />
            <h2 className="mt-3 text-base font-bold text-[#F2F0E9]">Campus Hub</h2>
            <p className="mt-1.5 text-xs text-[#F2F0E9]/70">
              Sapthagiri NPS University, Bengaluru. Handovers happen in public campus zones.
            </p>
          </GlassCard>
          <GlassCard>
            <ShieldAlert className="h-5 w-5 text-[#B9F12F]" />
            <h2 className="mt-3 text-base font-bold text-[#F2F0E9]">Report Misconduct</h2>
            <p className="mt-1.5 text-xs text-[#F2F0E9]/70">
              All reports are audited by campus moderators in the admin dispute queue.
            </p>
          </GlassCard>
        </div>

        <GlassCard className="mt-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#F2F0E9]">Check the FAQ first</h2>
            <p className="mt-1 text-xs text-[#F2F0E9]/70">
              Answers on OTP verification, return confirmation, and contact consent.
            </p>
          </div>
          <Link href="/help" className={buttonVariants({ variant: "primary", size: "sm" })}>
            Open Help Center
          </Link>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
}
