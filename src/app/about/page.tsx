import Link from "next/link";
import { ShieldCheck, BookOpen, Database, Users } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { buttonVariants } from "@/components/ui/button";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="space-y-4">
          <span className="inline-flex rounded-full border border-[#B9F12F]/35 bg-[#B9F12F]/10 px-3 py-1 text-xs font-semibold text-[#B9F12F]">
            About BORROWBUD
          </span>
          <h1 className="text-3xl font-extrabold text-[#F2F0E9] sm:text-4xl">
            Built for Sapthagiri NPS University Students
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-[#F2F0E9]/75">
            BORROWBUD helps students borrow, lend, exchange, and donate textbooks,
            calculators, drawing instruments, and lab equipment without buying
            expensive supplies for a single semester.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          <GlassCard>
            <BookOpen className="h-6 w-6 text-[#B9F12F]" />
            <h2 className="mt-4 text-lg font-bold text-[#F2F0E9]">Circular Campus Economy</h2>
            <p className="mt-2 text-sm text-[#F2F0E9]/70">
              Resources pass smoothly from seniors to juniors, cutting wasted expense and
              helping students find materials before exams and labs.
            </p>
          </GlassCard>
          <GlassCard>
            <ShieldCheck className="h-6 w-6 text-[#B9F12F]" />
            <h2 className="mt-4 text-lg font-bold text-[#F2F0E9]">Privacy-First Architecture</h2>
            <p className="mt-2 text-sm text-[#F2F0E9]/70">
              SRN and phone numbers are isolated in a restricted table (`student_private`)
              and never displayed publicly. Phone numbers unlock only after mutual consent.
            </p>
          </GlassCard>
          <GlassCard>
            <Database className="h-6 w-6 text-[#B9F12F]" />
            <h2 className="mt-4 text-lg font-bold text-[#F2F0E9]">Transactional PostgreSQL Core</h2>
            <p className="mt-2 text-sm text-[#F2F0E9]/70">
              Backed by normalized 3NF PostgreSQL tables, Row Level Security, and atomic
              stored procedures so two students can never double-book the same item.
            </p>
          </GlassCard>
          <GlassCard>
            <Users className="h-6 w-6 text-[#B9F12F]" />
            <h2 className="mt-4 text-lg font-bold text-[#F2F0E9]">Academic Integrity</h2>
            <p className="mt-2 text-sm text-[#F2F0E9]/70">
              Student services strictly support legitimate academic help like formatting
              and note organization, blocking assignment outsourcing or exam misconduct.
            </p>
          </GlassCard>
        </div>

        <div className="mt-10 flex gap-3">
          <Link href="/explore" className={buttonVariants({ variant: "primary" })}>
            Explore Resources
          </Link>
          <Link href="/trust-safety" className={buttonVariants({ variant: "outline" })}>
            Trust & Safety
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
