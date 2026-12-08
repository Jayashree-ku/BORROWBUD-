import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { getNavbarUser } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

const FAQS = [
  {
    q: "Why is my Personal Email required instead of College Email?",
    a: "Personal email ensures every student reliably receives the 6-digit OTP verification code even if campus mail accounts are inactive. Adding a College Email is optional.",
  },
  {
    q: "Who can see my SRN and phone number?",
    a: "Your SRN is never shown publicly — only you and campus admins can view it. Your phone number is hidden by default and only revealed to a borrowing partner when BOTH of you toggle contact consent on that active transaction.",
  },
  {
    q: "How does return confirmation work?",
    a: "Both the borrower and the owner must click Confirm Return on the active loan. Only after both confirm does the transaction mark as Completed and the resource return to Available.",
  },
  {
    q: "What does ID Verification: Not yet available mean?",
    a: "Email OTP verification confirms email ownership only. Automated college ID card verification is scoped for a future release and is displayed separately from email verification.",
  },
];

export default async function HelpPage() {
  const user = await getNavbarUser();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Help Center & FAQ</h1>
        <p className="mt-2 text-sm text-[#F2F0E9]/70">
          Everything you need to borrow, lend, exchange, and share safely on campus.
        </p>
        <div className="mt-8 space-y-4">
          {FAQS.map((item) => (
            <GlassCard key={item.q}>
              <h2 className="text-base font-bold text-[#B9F12F]">{item.q}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/80">{item.a}</p>
            </GlassCard>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
