import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leadingIcon?: React.ReactNode;
  trailingSlot?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { className, label, error, hint, leadingIcon, trailingSlot, id, required, ...props },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium tracking-wide text-[#F2F0E9]/85"
          >
            {label}
            {required && <span className="ml-1 text-[#B9F12F]">*</span>}
          </label>
        )}
        <div className="relative flex items-center">
          {leadingIcon && (
            <span
              className="pointer-events-none absolute left-3.5 flex items-center text-[#F2F0E9]/50"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : hint ? hintId : undefined}
            className={cn(
              "bb-focus-ring h-11 w-full rounded-xl border bg-[#04141F]/65 text-sm text-[#F2F0E9] placeholder:text-[#F2F0E9]/38 transition-colors duration-150",
              leadingIcon ? "pl-10" : "pl-3.5",
              trailingSlot ? "pr-11" : "pr-3.5",
              error
                ? "border-red-400/70 focus-visible:outline-red-400"
                : "border-white/14 hover:border-[#B9F12F]/40 focus:border-[#B9F12F]",
              className
            )}
            {...props}
          />
          {trailingSlot && (
            <div className="absolute right-2.5 flex items-center">{trailingSlot}</div>
          )}
        </div>
        {error ? (
          <p id={errorId} role="alert" aria-live="polite" className="text-xs text-red-300">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-[#F2F0E9]/55">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = "Input";
