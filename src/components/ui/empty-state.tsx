import * as React from "react";
import { GlassCard } from "@/components/ui/glass-card";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <GlassCard className="flex flex-col items-center justify-center py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#B9F12F]/25 bg-[#B9F12F]/10 text-[#B9F12F]">
        {icon}
      </div>
      <h3 className="mt-4 text-lg font-bold text-[#F2F0E9]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#F2F0E9]/65">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </GlassCard>
  );
}
