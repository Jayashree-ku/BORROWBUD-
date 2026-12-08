"use client";

import * as React from "react";
import { CampusImage } from "@/components/brand/campus-image";
import { cn } from "@/lib/utils";

const SLIDES = [
  {
    caption: "Share textbooks, calculators, and lab equipment across departments.",
    tag: "Peer-to-Peer Campus Sharing",
  },
  {
    caption: "Verified Sapthagiri NPS University students with email OTP onboarding.",
    tag: "Email-Verified Community",
  },
  {
    caption: "Atomic borrowing workflow with due-date tracking and mutual return confirmation.",
    tag: "PostgreSQL-Backed Reliability",
  },
];

export function HeroCampusCarousel() {
  const [active, setActive] = React.useState(0);

  return (
    <div className="relative mx-auto w-full max-w-lg">
      {/* Curved lime outline decoration matching reference */}
      <div
        className="pointer-events-none absolute -inset-3 rounded-[34px] border border-[#B9F12F]/35"
        style={{ clipPath: "inset(0 0 18% 12% round 34px)" }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-4 -right-4 h-36 w-36 rounded-full border border-[#B9F12F]/25"
        aria-hidden="true"
      />

      <div className="relative overflow-hidden rounded-[28px] border border-[#B9F12F]/30 bg-[#071F30] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
        <CampusImage className="h-[310px] sm:h-[360px]" variant="hero" />
        <div className="border-t border-white/10 bg-[#04141F]/90 px-5 py-3.5 backdrop-blur-md">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B9F12F]">
            {SLIDES[active].tag}
          </p>
          <p className="mt-0.5 text-xs text-[#F2F0E9]/85">{SLIDES[active].caption}</p>
        </div>
      </div>

      {/* Carousel dots */}
      <div className="mt-4 flex items-center justify-center gap-2" role="tablist" aria-label="Campus highlights">
        {SLIDES.map((slide, idx) => (
          <button
            key={slide.tag}
            type="button"
            role="tab"
            aria-selected={active === idx}
            aria-label={`Highlight ${idx + 1}: ${slide.tag}`}
            onClick={() => setActive(idx)}
            className={cn(
              "bb-focus-ring h-2 rounded-full transition-all duration-200 cursor-pointer",
              active === idx ? "w-7 bg-[#B9F12F]" : "w-2 bg-white/25 hover:bg-white/45"
            )}
          />
        ))}
      </div>
    </div>
  );
}
