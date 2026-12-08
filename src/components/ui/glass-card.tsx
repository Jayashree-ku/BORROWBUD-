import * as React from "react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function GlassCard({ className, interactive = false, children, ...props }: GlassCardProps) {
  return (
    <div
      className={cn(
        "bb-glass p-6",
        interactive && "bb-glass-hover",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
