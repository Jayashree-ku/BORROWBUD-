import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: React.ReactNode;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="space-y-1">
        <label
          htmlFor={inputId}
          className={cn("inline-flex items-start gap-2.5 cursor-pointer select-none", className)}
        >
          <span className="relative mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center">
            <input
              ref={ref}
              id={inputId}
              type="checkbox"
              className="peer bb-focus-ring h-4.5 w-4.5 appearance-none rounded-md border border-white/25 bg-[#04141F]/80 checked:border-[#B9F12F] checked:bg-[#B9F12F] transition-colors cursor-pointer"
              {...props}
            />
            <Check
              className="pointer-events-none absolute h-3 w-3 text-[#04141F] opacity-0 peer-checked:opacity-100 stroke-[3]"
              aria-hidden="true"
            />
          </span>
          {label && <span className="text-xs leading-relaxed text-[#F2F0E9]/80">{label}</span>}
        </label>
        {error && (
          <p role="alert" aria-live="polite" className="text-xs text-red-300">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Checkbox.displayName = "Checkbox";
