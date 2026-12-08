"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
  badge?: number | string;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  className,
}: {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex items-center gap-1 overflow-x-auto border-b border-white/10 pb-px",
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              "bb-focus-ring relative inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer",
              isActive ? "text-[#B9F12F]" : "text-[#F2F0E9]/65 hover:text-[#F2F0E9]"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && Number(tab.badge) > 0 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold",
                  isActive
                    ? "bg-[#B9F12F] text-[#04141F]"
                    : "bg-white/10 text-[#F2F0E9]/80"
                )}
              >
                {tab.badge}
              </span>
            )}
            {isActive && (
              <span
                className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[#B9F12F]"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
