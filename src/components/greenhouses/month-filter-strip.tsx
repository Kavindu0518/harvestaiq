"use client";

import { useId } from "react";
import { Calendar } from "lucide-react";
import type { MonthFilterBucket } from "@/lib/crop-routine-constants";

interface MonthFilterStripProps {
  selectedMonth: string;
  totalCount: number;
  months: readonly MonthFilterBucket[];
  onSelectMonth: (month: string) => void;
  ariaLabel?: string;
}

export function MonthFilterStrip({
  selectedMonth,
  totalCount,
  months,
  onSelectMonth,
  ariaLabel = "Filter records by month",
}: MonthFilterStripProps) {
  const selectId = useId();

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <label
        htmlFor={selectId}
        className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
      >
        <Calendar
          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
        <span>Month</span>
      </label>

      <select
        id={selectId}
        aria-label={ariaLabel}
        value={selectedMonth}
        onChange={(e) => onSelectMonth(e.target.value)}
        className="min-h-[38px] max-w-full rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-1.5 text-sm font-medium text-slate-700 backdrop-blur-md transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-200 dark:focus:border-emerald-500 cursor-pointer"
      >
        <option value="ALL">All Months ({totalCount})</option>
        {months.map((bucket) => (
          <option key={bucket.month} value={bucket.month}>
            {bucket.fullLabel} ({bucket.count})
          </option>
        ))}
      </select>
    </div>
  );
}
