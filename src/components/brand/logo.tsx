import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  href?: string;
}

export function Logo({ className, size = "md", showTagline = false, href = "/" }: LogoProps) {
  const iconSizes = {
    sm: "h-8 w-8",
    md: "h-9 w-9",
    lg: "h-11 w-11",
  }[size];

  const textSizes = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  }[size];

  const content = (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSizes, "shrink-0")}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="12" fill="#B9F12F" />
        <path
          d="M12.5 10.5H22.2C25.9 10.5 28.4 12.6 28.4 15.7C28.4 17.8 27.1 19.4 25.1 20.1C27.6 20.8 29.2 22.8 29.2 25.4C29.2 28.9 26.4 31.2 22.3 31.2H12.5V10.5ZM17.1 18.6H21.4C23.1 18.6 24.1 17.7 24.1 16.3C24.1 14.9 23.1 14.1 21.4 14.1H17.1V18.6ZM17.1 27.5H21.9C23.7 27.5 24.8 26.6 24.8 25C24.8 23.5 23.7 22.5 21.9 22.5H17.1V27.5Z"
          fill="#071F30"
        />
        <circle cx="31" cy="9" r="2.2" fill="#071F30" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className={cn("font-extrabold tracking-tight", textSizes)}>
          <span className="text-[#F2F0E9]">BORROW</span>
          <span className="text-[#B9F12F]">BUD</span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium tracking-wide text-[#F2F0E9]/65">
            Your campus-sharing buddy.
          </span>
        )}
      </span>
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} className="bb-focus-ring rounded-xl inline-flex items-center">
      {content}
    </Link>
  );
}
