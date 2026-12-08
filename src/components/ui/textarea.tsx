import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, id, required, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id ?? generatedId;
    const errorId = `${textareaId}-error`;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-xs font-medium tracking-wide text-[#F2F0E9]/85"
          >
            {label}
            {required && <span className="ml-1 text-[#B9F12F]">*</span>}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "bb-focus-ring min-h-[100px] w-full rounded-xl border bg-[#04141F]/65 px-3.5 py-2.5 text-sm text-[#F2F0E9] placeholder:text-[#F2F0E9]/38 transition-colors duration-150",
            error
              ? "border-red-400/70"
              : "border-white/14 hover:border-[#B9F12F]/40 focus:border-[#B9F12F]",
            className
          )}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" aria-live="polite" className="text-xs text-red-300">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[#F2F0E9]/55">{hint}</p>
        ) : null}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";
