import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { env } from "@/lib/env";

const FOOTER_LINKS = [
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
  { href: "/trust-safety", label: "Trust & Safety" },
];

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[#B9F12F]/15 bg-[#04141F]/90">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="space-y-2">
            <Logo size="md" showTagline />
            <p className="text-xs text-[#F2F0E9]/55">
              Sapthagiri NPS University · Exclusive Campus Resource Sharing
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="bb-focus-ring rounded text-sm text-[#F2F0E9]/70 transition-colors hover:text-[#B9F12F]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={env.socialGithub}
              aria-label="BORROWBUD GitHub"
              className="bb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#F2F0E9]/75 hover:border-[#B9F12F]/50 hover:text-[#B9F12F]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
            </a>
            <a
              href={env.socialInstagram}
              aria-label="BORROWBUD Instagram"
              className="bb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#F2F0E9]/75 hover:border-[#B9F12F]/50 hover:text-[#B9F12F]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
              </svg>
            </a>
            <a
              href={env.socialLinkedin}
              aria-label="BORROWBUD LinkedIn"
              className="bb-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#F2F0E9]/75 hover:border-[#B9F12F]/50 hover:text-[#B9F12F]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
              </svg>
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-xs text-[#F2F0E9]/55 sm:flex-row">
          <p className="font-semibold text-[#F2F0E9]/80">Made for Students. By Students.</p>
          <p>© {new Date().getFullYear()} BORROWBUD · Sapthagiri NPS University</p>
        </div>
      </div>
    </footer>
  );
}
