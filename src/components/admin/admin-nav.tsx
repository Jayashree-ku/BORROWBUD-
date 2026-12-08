"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/resources", label: "Resources" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/disputes", label: "Disputes" },
  { href: "/admin/announcements", label: "Announcements" },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 pb-3"
    >
      {ADMIN_LINKS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "bb-focus-ring whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              active
                ? "bg-[#B9F12F] text-[#04141F]"
                : "border border-white/12 bg-white/4 text-[#F2F0E9]/80 hover:border-[#B9F12F]/45"
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
