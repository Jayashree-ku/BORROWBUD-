import Link from "next/link";
import { BookOpen, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CampusImage } from "@/components/brand/campus-image";

const PILLS = [
  { icon: BookOpen, label: "Borrow & Lend Resources" },
  { icon: Users, label: "Join a Trusted Community" },
  { icon: ShieldCheck, label: "Safe & Verified Platform" },
];

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-6xl items-stretch gap-8 lg:grid-cols-12">
        {/* Left Brand Panel */}
        <aside className="flex flex-col justify-between rounded-[28px] border border-[#B9F12F]/20 bg-[#071F30]/80 p-6 sm:p-8 lg:col-span-5">
          <div className="space-y-6">
            <Logo size="lg" />

            {/* Mobile compact headline, full on desktop */}
            <div className="space-y-3">
              <h1 className="text-2xl font-extrabold tracking-tight text-[#F2F0E9] sm:text-3xl">
                Join <span className="text-[#B9F12F]">BORROWBUD</span> Today!
              </h1>
              <p className="text-sm leading-relaxed text-[#F2F0E9]/75">
                Be part of a trusted campus community where you can share, borrow and grow.
              </p>
            </div>

            <div className="hidden flex-wrap gap-2 lg:flex">
              {PILLS.map((pill) => {
                const Icon = pill.icon;
                return (
                  <span
                    key={pill.label}
                    className="inline-flex items-center gap-2 rounded-full border border-[#B9F12F]/30 bg-[#04141F]/70 px-3.5 py-1.5 text-xs font-medium text-[#F2F0E9]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#B9F12F]" />
                    {pill.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="mt-6 hidden space-y-4 lg:block">
            <CampusImage className="h-56" variant="auth" />
            <div className="flex items-center justify-between text-xs text-[#F2F0E9]/70">
              <span className="font-semibold text-[#B9F12F]">
                Smarter Campus. Stronger Community.
              </span>
              <Link href="/" className="hover:text-[#B9F12F] underline-offset-4 hover:underline">
                Back to Home
              </Link>
            </div>
          </div>
        </aside>

        {/* Right Glass Form Card */}
        <main className="bb-glass flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
          {children}
        </main>
      </div>
    </div>
  );
}
