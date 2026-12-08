import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepItem {
  label: string;
  done: boolean;
  current?: boolean;
}

export function Stepper({ steps }: { steps: StepItem[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Transaction progress">
      {steps.map((step, index) => (
        <li key={step.label} className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold border",
              step.done
                ? "border-[#B9F12F] bg-[#B9F12F] text-[#04141F]"
                : step.current
                  ? "border-[#B9F12F] bg-[#B9F12F]/15 text-[#B9F12F]"
                  : "border-white/20 bg-white/5 text-[#F2F0E9]/50"
            )}
          >
            {step.done ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : index + 1}
          </span>
          <span
            className={cn(
              "text-xs font-medium",
              step.done || step.current ? "text-[#F2F0E9]" : "text-[#F2F0E9]/45"
            )}
          >
            {step.label}
          </span>
          {index < steps.length - 1 && (
            <span className="hidden h-px w-5 bg-white/15 sm:inline-block" aria-hidden="true" />
          )}
        </li>
      ))}
    </ol>
  );
}
