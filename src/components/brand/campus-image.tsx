"use client";

import { useState } from "react";
import { Building2, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface CampusImageProps {
  className?: string;
  alt?: string;
  variant?: "hero" | "auth";
}

export function CampusImage({
  className,
  alt = "Sapthagiri NPS University campus",
  variant = "hero",
}: CampusImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[28px] border border-[#B9F12F]/25 bg-gradient-to-br from-[#0B3048] via-[#071F30] to-[#04141F]",
        className
      )}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/images/campus-hero.jpg"
          alt={alt}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="relative flex h-full min-h-[260px] w-full flex-col justify-between p-6 sm:p-8">
          {/* Decorative architectural arcs matching the dark teal aesthetic */}
          <svg
            viewBox="0 0 400 260"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="320" cy="40" r="150" stroke="#B9F12F" strokeOpacity="0.22" strokeWidth="1.2" />
            <circle cx="320" cy="40" r="105" stroke="#F2F0E9" strokeOpacity="0.12" strokeWidth="1" />
            <path
              d="M30 220 C 120 130, 240 160, 380 80"
              stroke="#B9F12F"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9F12F]/30 bg-[#04141F]/70 px-3 py-1 text-xs font-medium text-[#B9F12F]">
              <Building2 className="h-3.5 w-3.5" />
              Sapthagiri NPS University
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-[#F2F0E9]/70">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B9F12F]" />
              Campus Exclusive
            </span>
          </div>

          <div className="relative z-10 my-auto py-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#B9F12F]/30 bg-[#B9F12F]/10 text-[#B9F12F]">
              <Sparkles className="h-7 w-7" />
            </div>
            <p className="mt-4 text-center text-base font-semibold text-[#F2F0E9]">
              {variant === "hero"
                ? "Smarter Campus Resource Sharing"
                : "Verified Peer-to-Peer Academic Network"}
            </p>
            <p className="mt-1.5 text-center text-xs text-[#F2F0E9]/65">
              Drop campus photo at <code className="font-mono text-[#B9F12F]">public/images/campus-hero.jpg</code>
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#F2F0E9]/60">
            <span>Textbooks · Calculators · Lab Gear</span>
            <span className="text-[#B9F12F] font-medium">SNPSU</span>
          </div>
        </div>
      )}
    </div>
  );
}
