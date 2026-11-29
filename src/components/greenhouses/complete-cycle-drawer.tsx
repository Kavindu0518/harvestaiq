"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { calculateInclusiveCycleDays } from "@/lib/crop-cycle-completion-shared";
import {
  COMPLETION_REASON_OPTIONS,
  formatCycleDate,
  type CompletionReason,
  type CycleCompletionSnapshot,
  type SerializedCropCycleWithGreenhouse,
} from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import { formatLkr } from "@/lib/sales-constants";

interface CompleteCycleDrawerProps {
  open: boolean;
  cycle: SerializedCropCycleWithGreenhouse;
  snapshot: CycleCompletionSnapshot;
  onNavigateToTab: (tab: "sales" | "harvests") => void;
  onClose: () => void;
  onCompleted: (
    updatedCycle: SerializedCropCycleWithGreenhouse,
    finalSnapshot: CycleCompletionSnapshot
  ) => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function CompleteCycleDrawerInner({
  cycle,
  snapshot,
  onNavigateToTab,
  onClose,
  onCompleted,
}: Omit<CompleteCycleDrawerProps, "open">) {
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const plantingDateStr = cycle.plantingDate.slice(0, 10);
  const minCompletionDate = plantingDateStr <= todayStr ? plantingDateStr : todayStr;

  const [completionDate, setCompletionDate] = useState(todayStr);
  const [completionReason, setCompletionReason] =
    useState<CompletionReason>("HARVEST_COMPLETED");
  const [closingNotes, setClosingNotes] = useState("");
  const [acknowledgeUnsold, setAcknowledgeUnsold] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const hasUnsoldStock = snapshot.unsoldStockKg > 0.001;
  const liveTotalDays = useMemo(
    () => calculateInclusiveCycleDays(plantingDateStr, completionDate || todayStr),
    [plantingDateStr, completionDate, todayStr]
  );

  const isProfitable = snapshot.netProfitLoss >= 0;

  const handleClose = useCallback(() => {
    if (submitting) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        handleClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [handleClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setErrorMessage(null);

    if (!completionDate) {
      setErrorMessage("Please select a completion date.");
      return;
    }

    if (completionDate < plantingDateStr) {
      setErrorMessage(
        `Completion date cannot be earlier than the cycle planting date (${formatCycleDate(cycle.plantingDate)}).`
      );
      return;
    }

    if (completionDate > todayStr) {
      setErrorMessage("Completion date cannot be in the future.");
      return;
    }

    if (hasUnsoldStock && !acknowledgeUnsold) {
      setErrorMessage(
        "Please acknowledge the remaining unsold harvest stock or record a sale/disposal before closing."
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/crop-cycles/${cycle.id}/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          completionDate,
          completionReason,
          closingNotes: closingNotes.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        cycle?: SerializedCropCycleWithGreenhouse;
        snapshot?: CycleCompletionSnapshot;
      };

      if (!response.ok || !data.cycle || !data.snapshot) {
        setErrorMessage(data.error || "Unable to complete crop cycle.");
        return;
      }

      toast.success("Crop Cycle Completed & Archived", {
        description: `${data.cycle.cycleCode} is now COMPLETED with all records locked for audit.`,
      });
      onCompleted(data.cycle, data.snapshot);
    } catch {
      setErrorMessage("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-cycle-drawer-title"
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        className={`fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
        aria-hidden="true"
      />

      {/* Right Slide-Over Panel */}
      <aside
        className={`relative z-10 flex h-full w-full max-w-xl flex-col border-l border-white/60 bg-white/95 shadow-2xl backdrop-blur-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900/95 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-emerald-950/[0.08] bg-gradient-to-r from-[#064E3B] to-[#047857] px-5 py-4 text-white dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-md border border-white/25 bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {cycle.cycleCode}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100">
                Close &amp; Audit Cycle
              </span>
            </div>
            <h2
              id="complete-cycle-drawer-title"
              className="mt-1 truncate text-lg font-bold tracking-tight text-white"
            >
              Complete {cycle.cropName}
            </h2>
            <p className="mt-0.5 text-xs text-emerald-100/90">
              {cycle.greenhouse.greenhouseCode} · {cycle.greenhouse.name} ·
              Planted {formatCycleDate(cycle.plantingDate)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close complete cycle drawer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Content */}
        <form
          id="complete-cycle-form"
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {/* Pre-Close Financial & Operational Snapshot */}
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-2.5 dark:border-slate-700/80">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Pre-Close Financial &amp; Operational Snapshot
                </h3>
                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  Routine Compliance: {snapshot.routineCompletionRatePct}%
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Duration
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {liveTotalDays} {liveTotalDays === 1 ? "day" : "days"}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Harvested
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatHarvestKg(snapshot.totalHarvestedKg)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Sold Weight
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatHarvestKg(snapshot.totalSoldKg)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Disposed / Gifted
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-700 tabular-nums dark:text-slate-200">
                    {formatHarvestKg(snapshot.totalDisposedKg)}
                  </p>
                </div>

                <div
                  className={`rounded-xl border px-3 py-2 ${
                    hasUnsoldStock
                      ? "border-amber-300 bg-amber-50/90 dark:border-amber-700/80 dark:bg-amber-950/40"
                      : "border-emerald-950/[0.06] bg-white dark:border-slate-700/70 dark:bg-slate-900/70"
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Unsold Stock
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      hasUnsoldStock
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {formatHarvestKg(snapshot.unsoldStockKg)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Net Revenue
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatLkr(snapshot.netRevenue)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-3 py-2 dark:border-slate-700/70 dark:bg-slate-900/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Direct Expenses
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatLkr(snapshot.totalDirectExpenses)}
                  </p>
                </div>

                <div
                  className={`col-span-2 rounded-xl border px-3.5 py-2.5 sm:col-span-2 ${
                    isProfitable
                      ? "border-emerald-300 bg-emerald-50/90 dark:border-emerald-700/70 dark:bg-emerald-950/50"
                      : "border-rose-300 bg-rose-50/90 dark:border-rose-700/70 dark:bg-rose-950/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isProfitable
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      Projected Final Profit / Loss
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        isProfitable
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {isProfitable ? (
                        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {snapshot.profitMarginPct !== null
                        ? `${snapshot.profitMarginPct.toFixed(1)}% margin`
                        : "0.0% margin"}
                    </span>
                  </div>
                  <p
                    className={`mt-0.5 text-base font-extrabold tabular-nums ${
                      isProfitable
                        ? "text-emerald-900 dark:text-emerald-100"
                        : "text-rose-900 dark:text-rose-100"
                    }`}
                  >
                    {formatLkr(snapshot.netProfitLoss)}
                  </p>
                </div>
              </div>
            </section>

            {/* Unsold Stock Warning Callout */}
            {hasUnsoldStock ? (
              <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-100">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div>
                      <p className="font-bold">
                        {formatHarvestKg(snapshot.unsoldStockKg)} remains unsold
                        in {cycle.cycleCode}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                        You can record a final sale or log a wastage/gifted
                        adjustment before locking this cycle, or acknowledge the
                        unallocated balance below.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToTab("sales");
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-600/70 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/40 cursor-pointer"
                      >
                        <span>Record Final Sale</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToTab("harvests");
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-600/70 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/40 cursor-pointer"
                      >
                        <span>Dispose / Write-Off Stock</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300/90 bg-white/80 px-3 py-2.5 dark:border-amber-700/70 dark:bg-slate-900/70">
                      <input
                        type="checkbox"
                        checked={acknowledgeUnsold}
                        onChange={(e) => setAcknowledgeUnsold(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-600 focus:ring-emerald-600"
                      />
                      <span className="text-[11px] font-semibold leading-snug text-amber-950 dark:text-amber-100">
                        Acknowledge remaining unsold stock and close cycle
                      </span>
                    </label>
                  </div>
                </div>
              </section>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  100% of harvested yield has been reconciled across sales and
                  disposals.
                </span>
              </div>
            )}

            {/* Completion Date */}
            <div>
              <label
                htmlFor="cycle-completion-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Calendar
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  Completion Date <span className="text-rose-600">*</span>
                </span>
              </label>
              <input
                id="cycle-completion-date"
                type="date"
                required
                min={minCompletionDate}
                max={todayStr}
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
                disabled={submitting}
                className={INPUT_CLASS}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Must be between {formatCycleDate(cycle.plantingDate)} and today.
              </p>
            </div>

            {/* Completion Reason */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Completion Reason <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COMPLETION_REASON_OPTIONS.map((opt) => {
                  const selected = completionReason === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setCompletionReason(opt.value)}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? "border-emerald-600 bg-emerald-50/90 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/60 dark:ring-emerald-500"
                          : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:bg-slate-800"
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Final Closing Notes */}
            <div>
              <label
                htmlFor="cycle-closing-notes"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Final Closing Notes / Lessons Learned
              </label>
              <textarea
                id="cycle-closing-notes"
                rows={3}
                maxLength={1500}
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                disabled={submitting}
                placeholder="Summarize final yield quality, buyer demand notes, pest/weather lessons, or rotation recommendations..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 sm:text-sm"
              />
            </div>

            {/* Explicit Lock Confirmation */}
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400"
                aria-hidden="true"
              />
              <p>
                <strong>Audit Lock Confirmation:</strong> Once completed, all
                Progress, Routine, Harvest, Sales, and Expense records in this
                cycle become read-only historical audit records.
              </p>
            </div>
          </div>

          {/* Sticky Footer */}
          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-emerald-950/[0.08] bg-white/95 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (hasUnsoldStock && !acknowledgeUnsold)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Completing Cycle...</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Confirm &amp; Close Cycle</span>
                </>
              )}
            </button>
          </footer>
        </form>
      </aside>
    </div>
  );
}

export function CompleteCycleDrawer({
  open,
  ...props
}: CompleteCycleDrawerProps) {
  if (!open) return null;
  return <CompleteCycleDrawerInner {...props} />;
}
