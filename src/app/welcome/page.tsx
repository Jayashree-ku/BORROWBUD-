import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Gift,
  HandHeart,
  Repeat,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GlassCard } from "@/components/ui/glass-card";
import { buttonVariants } from "@/components/ui/button";
import { RatingStars } from "@/components/ui/rating-stars";
import { HeroCampusCarousel } from "@/components/landing/hero-campus-carousel";
import { getLandingData, getNavbarUser } from "@/lib/queries/public";
import { formatShortStudentName } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ACTION_CARDS = [
  {
    title: "Borrow Resources",
    subtitle: "Get what you need",
    description: "Find textbooks, calculators, drawing kits, and lab gear from peers.",
    href: "/explore?sharing_type=borrow",
    icon: BookOpen,
  },
  {
    title: "Lend Resources",
    subtitle: "Share what you have",
    description: "Put unused semester books and instruments to work for fellow students.",
    href: "/explore?sharing_type=lend",
    icon: HandHeart,
  },
  {
    title: "Exchange Items",
    subtitle: "Trade smarter",
    description: "Swap previous-semester books or electronics kits with another student.",
    href: "/explore?sharing_type=exchange",
    icon: Repeat,
  },
  {
    title: "Donate Resources",
    subtitle: "Help your peers",
    description: "Pass along notes, stationery, and equipment permanently to juniors.",
    href: "/explore?sharing_type=donate",
    icon: Gift,
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Sign Up & Verify",
    description:
      "Register with your personal email, SRN, and branch details, then verify with a 6-digit OTP.",
  },
  {
    step: "02",
    title: "List or Request",
    description:
      "Post items to lend, exchange, or donate — or browse and send a borrow request with return dates.",
  },
  {
    step: "03",
    title: "Connect & Share",
    description:
      "Coordinate handover on campus, confirm return from both sides, and build real peer trust.",
  },
];

export default async function HomePage() {
  const [user, { stats, voices }] = await Promise.all([
    getNavbarUser(),
    getLandingData(),
  ]);

  return (
    <div className="relative flex min-h-screen flex-col">
      <Navbar user={user} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden py-14 sm:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B9F12F]/35 bg-[#B9F12F]/10 px-3.5 py-1.5 text-xs font-semibold text-[#B9F12F]">
                <Sparkles className="h-3.5 w-3.5" />
                Campus Resource Sharing Platform
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-[#F2F0E9] sm:text-5xl lg:text-6xl">
                Your Campus.{" "}
                <span className="text-[#B9F12F]">Smarter</span> Together.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#F2F0E9]/75 sm:text-lg">
                Borrow, lend, exchange and discover resources within your college
                community at Sapthagiri NPS University.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  href="/explore"
                  className={buttonVariants({ variant: "primary", size: "lg" })}
                >
                  Explore Resources
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Learn More
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <HeroCampusCarousel />
            </div>
          </div>
        </section>

        {/* Live Stats Strip (Strictly live DB values, never mocked) */}
        <section aria-label="Campus impact statistics" className="py-4">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <GlassCard className="grid grid-cols-2 gap-6 px-6 py-5 sm:grid-cols-4">
              <div>
                <p className="text-2xl font-extrabold text-[#B9F12F] sm:text-3xl">
                  {stats.registeredStudents}
                </p>
                <p className="mt-1 text-xs font-medium text-[#F2F0E9]/70">
                  Email-verified students
                </p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
                  {stats.totalResources}
                </p>
                <p className="mt-1 text-xs font-medium text-[#F2F0E9]/70">
                  Total campus resources
                </p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
                  {stats.completedBorrows + stats.completedExchanges + stats.completedDonations}
                </p>
                <p className="mt-1 text-xs font-medium text-[#F2F0E9]/70">
                  Completed shares
                </p>
              </div>
              <div>
                {stats.reviewCount >= 5 && stats.averageRating !== null ? (
                  <>
                    <p className="text-2xl font-extrabold text-[#B9F12F] sm:text-3xl">
                      {stats.averageRating.toFixed(1)}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#F2F0E9]/70">
                      Community rating ({stats.reviewCount} reviews)
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
                      {stats.activeListings}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#F2F0E9]/70">
                      Available right now
                    </p>
                  </>
                )}
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Four Action Cards */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ACTION_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <Link key={card.title} href={card.href} className="group block">
                    <GlassCard interactive className="flex h-full flex-col justify-between">
                      <div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#B9F12F]/30 bg-[#B9F12F]/12 text-[#B9F12F] transition-transform duration-200 group-hover:scale-105">
                          <Icon className="h-5 w-5" />
                        </div>
                        <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-[#B9F12F]">
                          {card.subtitle}
                        </p>
                        <h2 className="mt-1 text-lg font-bold text-[#F2F0E9]">
                          {card.title}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/70">
                          {card.description}
                        </p>
                      </div>
                      <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B9F12F]">
                        Browse listings
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </div>
                    </GlassCard>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#B9F12F]">
                  Simple 3-Step Flow
                </p>
                <h2 className="mt-2 text-3xl font-extrabold text-[#F2F0E9]">
                  How It Works
                </h2>
              </div>
              <Link
                href="/register"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="relative mt-10 grid gap-6 md:grid-cols-3">
              {/* Dotted lime connector visible on desktop */}
              <div
                className="pointer-events-none absolute left-16 right-16 top-11 hidden border-t-2 border-dashed border-[#B9F12F]/30 md:block"
                aria-hidden="true"
              />
              {HOW_IT_WORKS.map((item) => (
                <GlassCard key={item.step} className="relative z-10">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B9F12F]/40 bg-[#04141F] font-mono text-sm font-bold text-[#B9F12F]">
                    {item.step}
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-[#F2F0E9]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#F2F0E9]/70">
                    {item.description}
                  </p>
                </GlassCard>
              ))}
            </div>
          </div>
        </section>

        {/* Trust & Student Voices */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <GlassCard className="flex flex-col justify-between lg:col-span-5">
              <div>
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#B9F12F]/30 bg-[#B9F12F]/12 text-[#B9F12F]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h2 className="mt-5 text-2xl font-extrabold text-[#F2F0E9]">
                  A Trusted Community
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#F2F0E9]/75">
                  Every account belongs to email-verified students who confirm both
                  handover and return. Private student details like SRN and phone
                  numbers stay protected and are only shared with mutual consent.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  href="/trust-safety"
                  className={buttonVariants({ variant: "outline", size: "md" })}
                >
                  Read Trust & Safety
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </GlassCard>

            <div className="lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold text-[#F2F0E9]">Student Voices</h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-[#F2F0E9]/60">
                  <Users className="h-3.5 w-3.5 text-[#B9F12F]" />
                  Verified completed-transaction reviews
                </span>
              </div>

              {voices.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {voices.map((voice) => (
                    <GlassCard key={voice.id} className="flex flex-col justify-between p-5">
                      <div>
                        <RatingStars rating={voice.rating} />
                        <p className="mt-3 text-sm leading-relaxed text-[#F2F0E9]/85">
                          &ldquo;{voice.comment}&rdquo;
                        </p>
                      </div>
                      <p className="mt-4 text-xs font-semibold text-[#B9F12F]">
                        {formatShortStudentName(voice.reviewerName)} · {voice.branchCode} · Year{" "}
                        {voice.academicYear}
                      </p>
                    </GlassCard>
                  ))}
                </div>
              ) : (
                <GlassCard className="flex min-h-[210px] flex-col items-center justify-center text-center">
                  <p className="text-base font-semibold text-[#F2F0E9]">
                    Be the first to share your experience.
                  </p>
                  <p className="mt-1.5 max-w-md text-xs text-[#F2F0E9]/65">
                    Real student reviews appear here automatically once campus
                    transactions are completed and rated.
                  </p>
                  <Link
                    href="/explore"
                    className={`${buttonVariants({ variant: "secondary", size: "sm" })} mt-4`}
                  >
                    Explore Resources
                  </Link>
                </GlassCard>
              )}
            </div>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="py-12 pb-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <GlassCard className="border-[#B9F12F]/35 bg-gradient-to-r from-[#0B3048]/80 via-[#071F30]/90 to-[#0B3048]/80 p-8 sm:p-10">
              <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div>
                  <h2 className="text-2xl font-extrabold text-[#F2F0E9] sm:text-3xl">
                    Join <span className="text-[#B9F12F]">BORROWBUD</span> Today.
                  </h2>
                  <p className="mt-2 text-sm text-[#F2F0E9]/75 sm:text-base">
                    Be a part of a smarter, kinder campus.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/register"
                    className={buttonVariants({ variant: "primary", size: "lg" })}
                  >
                    Create Student Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/explore"
                    className={buttonVariants({ variant: "outline", size: "lg" })}
                  >
                    Browse Catalog
                  </Link>
                </div>
              </div>
            </GlassCard>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
