import type { LucideIcon } from "lucide-react";

import { cn } from "@/utils/cn";

import { Amount } from "./Figures";

interface StatCardProps {
  label: string;
  value: string;
  /** Kept for callers; figures speak for themselves, so it is not drawn. */
  icon?: LucideIcon;
  /** Percent against the period before. */
  trend?: number;
  tone?: "brand" | "success" | "warning" | "danger";
}

/** One figure. Only a problem gets a colour. */
export function StatCard({ label, value, trend, tone }: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-4 shadow-card sm:px-5">
      <p className="text-[13px] text-slate-500">{label}</p>
      <p className={cn("wide mt-1 text-2xl leading-tight font-semibold", tone === "danger" ? "text-danger-600" : tone === "warning" ? "text-warning-700" : "text-slate-900")}>
        <Amount>{value}</Amount>
      </p>
      {trend !== undefined && (
        <p className={cn("mt-1 text-[13px]", trend >= 0 ? "text-success-600" : "text-danger-600")}>
          {trend >= 0 ? "+" : "−"}
          {Math.abs(trend).toFixed(1)}% on last month
        </p>
      )}
    </div>
  );
}
