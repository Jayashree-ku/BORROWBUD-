"use client";

import * as React from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Weak" | "Fair" | "Good" | "Strong";
} {
  if (!password) return { score: 0, label: "Weak" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) && password.length >= 10) score += 1;

  const clamped = Math.min(4, Math.max(password.length > 0 ? 1 : 0, score)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, "Weak" | "Fair" | "Good" | "Strong"> = {
    0: "Weak",
    1: "Weak",
    2: "Fair",
    3: "Good",
    4: "Strong",
  };
  return { score: clamped, label: labels[clamped] };
}

export const PasswordInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ leadingIcon, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    return (
      <Input
        ref={ref}
        type={visible ? "text" : "password"}
        leadingIcon={leadingIcon ?? <Lock className="h-4 w-4" />}
        trailingSlot={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="bb-focus-ring rounded-lg p-1.5 text-[#F2F0E9]/60 hover:text-[#B9F12F] cursor-pointer"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
        {...props}
      />
    );
  }
);
PasswordInput.displayName = "PasswordInput";

export function PasswordStrengthMeter({ password }: { password: string }) {
  const { score, label } = evaluatePasswordStrength(password);
  const colors: Record<number, string> = {
    1: "bg-red-400",
    2: "bg-amber-400",
    3: "bg-sky-400",
    4: "bg-[#B9F12F]",
  };

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-200",
              score >= seg ? colors[score] : "bg-white/10"
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] text-[#F2F0E9]/65">
        <span>Password strength</span>
        <span
          className={cn(
            "font-semibold",
            score === 4
              ? "text-[#B9F12F]"
              : score === 3
                ? "text-sky-300"
                : score === 2
                  ? "text-amber-300"
                  : "text-red-300"
          )}
        >
          {password ? label : "Enter password"}
        </span>
      </div>
    </div>
  );
}
