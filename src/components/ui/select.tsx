import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, options, placeholder, id, required, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-medium tracking-wide text-[#F2F0E9]/85"
          >
            {label}
            {required && <span className="ml-1 text-[#B9F12F]">*</span>}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              "bb-focus-ring h-11 w-full appearance-none rounded-xl border bg-[#04141F]/80 pl-3.5 pr-10 text-sm text-[#F2F0E9] transition-colors duration-150",
              error
                ? "border-red-400/70"
                : "border-white/14 hover:border-[#B9F12F]/40 focus:border-[#B9F12F]",
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" className="bg-[#071F30] text-[#F2F0E9]/60">
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#071F30] text-[#F2F0E9]">
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F2F0E9]/55"
            aria-hidden="true"
          />
        </div>
        {error && (
          <p id={errorId} role="alert" aria-live="polite" className="text-xs text-red-300">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Select.displayName = "Select";
