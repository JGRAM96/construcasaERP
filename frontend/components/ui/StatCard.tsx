"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: LucideIcon;
  className?: string;
  tooltip?: string;
}

export function StatCard({ title, value, icon: Icon, className, tooltip }: StatCardProps) {
  const titleEl = (
    <p className="text-xs sm:text-sm font-medium text-tuvia-dark/60 truncate">{title}</p>
  );
  return (
    <div
      className={cn("rounded-lg bg-white p-4 sm:p-5 md:p-6 shadow-sm w-full min-w-0 overflow-hidden cursor-help", className)}
      title={tooltip}
    >
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          {tooltip ? (
            <span title={tooltip} className="border-b border-dashed border-slate-400">
              {titleEl}
            </span>
          ) : (
            titleEl
          )}
          <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl font-semibold text-tuvia-dark truncate">{value}</p>
        </div>
        {Icon && (
          <div className="p-2.5 rounded-lg bg-tuvia-primary/10">
            <Icon className="w-5 h-5 text-tuvia-primary" />
          </div>
        )}
      </div>
    </div>
  );
}
