"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export const DEFAULT_PAGE_SIZE = 10;

export interface PaginatedSlice<T> {
  items: T[];
  currentPage: number;
  totalPages: number;
  totalRecords: number;
  startIndex: number;
  endIndex: number;
}

export function paginateRecords<T>(
  records: readonly T[],
  requestedPage: number,
  pageSize: number = DEFAULT_PAGE_SIZE
): PaginatedSlice<T> {
  const totalRecords = records.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  const startOffset = (currentPage - 1) * pageSize;
  const items = records.slice(startOffset, startOffset + pageSize);

  return {
    items,
    currentPage,
    totalPages,
    totalRecords,
    startIndex: totalRecords === 0 ? 0 : startOffset + 1,
    endIndex: Math.min(totalRecords, startOffset + items.length),
  };
}

interface TablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalRecords: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
}

export function TablePagination({
  currentPage,
  totalPages,
  totalRecords,
  startIndex,
  endIndex,
  onPageChange,
  pageSize = DEFAULT_PAGE_SIZE,
}: TablePaginationProps) {
  if (totalRecords <= pageSize) {
    return null;
  }

  return (
    <nav
      aria-label="Table pagination"
      className="flex flex-col gap-2.5 rounded-2xl border border-white/70 bg-white/85 px-4 py-3 text-xs shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none sm:flex-row sm:items-center sm:justify-between print:hidden"
    >
      <p className="font-medium text-slate-600 dark:text-slate-300 tabular-nums">
        Showing{" "}
        <span className="font-bold text-slate-900 dark:text-slate-100">
          {startIndex}–{endIndex}
        </span>{" "}
        of{" "}
        <span className="font-bold text-slate-900 dark:text-slate-100">
          {totalRecords}
        </span>{" "}
        records
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Previous</span>
        </button>

        <span className="px-2 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
