"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, FileDown, Loader2, X } from "lucide-react";
import { formatMonthHeading } from "@/lib/crop-routine-constants";

interface ExportPdfPopoverProps {
  moduleLabel: string;
  monthOptions: readonly string[];
  defaultPeriod: string;
  onExport: (period: string) => void | Promise<void>;
}

export function triggerPrintAfterRender(): void {
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
    });
  });
}

export function ExportPdfPopover({
  moduleLabel,
  monthOptions,
  defaultPeriod,
  onExport,
}: ExportPdfPopoverProps) {
  const [open, setOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState(defaultPeriod);
  const [exporting, setExporting] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null
  );

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      if (exporting) return;
      const target = event.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !exporting) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function handleResize() {
      if (!exporting) setOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, exporting]);

  function togglePopover() {
    if (open) {
      setOpen(false);
      return;
    }

    setSelectedPeriod(defaultPeriod);
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const popoverWidth = 288; // w-72
      const estimatedHeight = 200;
      const openUpward =
        rect.bottom + estimatedHeight > window.innerHeight - 16;
      const top = openUpward
        ? Math.max(12, rect.top - estimatedHeight - 8)
        : Math.min(rect.bottom + 8, window.innerHeight - estimatedHeight - 12);
      const left = Math.max(
        12,
        Math.min(rect.right - popoverWidth, window.innerWidth - popoverWidth - 12)
      );
      setCoords({ top, left });
    }
    setOpen(true);
  }

  async function handleDownloadClick() {
    setExporting(true);
    try {
      await onExport(selectedPeriod);
      setOpen(false);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={togglePopover}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-950/[0.12] bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-sm transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
      >
        <FileDown
          className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
        <span>Export PDF</span>
      </button>

      {open && coords && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              role="dialog"
              aria-label={`Export ${moduleLabel} A4 PDF`}
              style={{ top: coords.top, left: coords.left }}
              className="fixed z-50 w-72 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Export A4 PDF Report
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {moduleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => setOpen(false)}
                  aria-label="Close export menu"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="pdf-export-period-select"
                    className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    <Calendar
                      className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>Period Scope</span>
                  </label>
                  <select
                    id="pdf-export-period-select"
                    disabled={exporting}
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {monthOptions.map((monthStr) => (
                      <option key={monthStr} value={monthStr}>
                        {formatMonthHeading(monthStr)} ({monthStr})
                      </option>
                    ))}
                    <option value="ALL">All Cycle Months (Full Cycle)</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleDownloadClick()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {exporting ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Preparing PDF...</span>
                    </>
                  ) : (
                    <>
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download A4 PDF</span>
                    </>
                  )}
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
