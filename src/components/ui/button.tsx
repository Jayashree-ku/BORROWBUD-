import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "bb-focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-[#B9F12F] text-[#04141F] hover:bg-[#C8F752] shadow-[0_0_24px_rgba(185,241,47,0.22)] hover:shadow-[0_0_30px_rgba(185,241,47,0.38)] active:scale-[0.99]",
        outline:
          "border border-[#B9F12F]/45 bg-transparent text-[#F2F0E9] hover:border-[#B9F12F] hover:bg-[#B9F12F]/10",
        ghost:
          "bg-transparent text-[#F2F0E9]/85 hover:bg-white/8 hover:text-[#F2F0E9]",
        secondary:
          "border border-white/15 bg-white/6 text-[#F2F0E9] hover:bg-white/10 hover:border-[#B9F12F]/35",
        danger:
          "border border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 hover:border-red-400",
      },
      size: {
        sm: "h-9 px-4 text-xs",
        md: "h-11 px-5 text-sm",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
