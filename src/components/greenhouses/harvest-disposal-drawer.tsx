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
  Calendar,
  Check,
  Loader2,
  PackageMinus,
  Scale,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  toCalendarDateKey,
  validateDisposalDateOrder,
} from "@/lib/date-integrity";
import {
  DISPOSAL_REASON_OPTIONS,
  formatHarvestKg,
  getHarvestQualityMeta,
  roundHarvestKg,
  type DisposalReason,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";

interface HarvestDisposalDrawerProps {
  open: boolean;
  cycleCode: string;
  plantingDateIso?: string;
  harvest: SerializedHarvest | null;
  onClose: () => void;
  onCreated: (disposal: SerializedHarvestDisposal) => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function HarvestDisposalDrawerInner({
  cycleCode,
  plantingDateIso,
  harvest,
  onClose,
  onCreated,
}: {
  cycleCode: string;
  plantingDateIso?: string;
  harvest: SerializedHarvest;
  onClose: () => void;
  onCreated: (disposal: SerializedHarvestDisposal) => void;
}) {
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const gradeMeta = getHarvestQualityMeta(harvest.qualityGrade);
  const harvestDateKey = useMemo(
    () => toCalendarDateKey(harvest.harvestDate),
    [harvest.harvestDate]
  );
  const plantingDateKey = useMemo(
    () => (plantingDateIso ? toCalendarDateKey(plantingDateIso) : null),
    [plantingDateIso]
  );
  const minDisposalDate = useMemo(() => {
    if (plantingDateKey && plantingDateKey > harvestDateKey) {
      return plantingDateKey;
    }
    return harvestDateKey;
  }, [harvestDateKey, plantingDateKey]);

  const [disposalDate, setDisposalDate] = useState(() =>
    todayStr < minDisposalDate ? minDisposalDate : todayStr
  );
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState<DisposalReason>("GIFTED");
  const [recipientOrNote, setRecipientOrNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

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
      window.cancelAnimationFrame(rafId);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose, submitting]);

  function handleUseFullRemaining() {
    setQuantity(String(roundHarvestKg(harvest.remainingQuantity)));
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!disposalDate) {
      setErrorMessage("Date is required.");
      return;
    }
    if (disposalDate > todayStr) {
      setErrorMessage("Disposal date cannot be in the future.");
      return;
    }
    const chronologicalError = validateDisposalDateOrder({
      disposalDate,
      harvestDate: harvest.harvestDate,
      plantingDate: plantingDateIso,
    });
    if (chronologicalError) {
      setErrorMessage(chronologicalError);
      return;
    }

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setErrorMessage("Please enter a positive quantity in kg.");
      return;
    }
    if (parsedQty > harvest.remainingQuantity + 0.001) {
      setErrorMessage(
        `Quantity (${parsedQty} kg) exceeds remaining stock (${formatHarvestKg(harvest.remainingQuantity)} kg) on ${harvest.harvestCode}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/harvests/${harvest.id}/disposals`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disposalDate,
          quantity: parsedQty,
          reason,
          recipientOrNote: recipientOrNote.trim()
            ? recipientOrNote.trim()
            : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        disposal?: SerializedHarvestDisposal;
      };

      if (!response.ok || !data.disposal) {
        const msg =
          data.error || "Unable to record wastage or non-sale usage.";
        setErrorMessage(msg);
        toast.error("Could Not Record Usage", { description: msg });
        return;
      }

      onCreated(data.disposal);
    } catch {
      const msg = "Network error while recording stock adjustment.";
      setErrorMessage(msg);
      toast.error("Network Error", { description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="disposal-drawer-title"
    >
      <div
        onClick={handleClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-emerald-950/35 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        className={`relative z-10 flex h-full w-full max-w-xl flex-col border-l border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/95 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              {cycleCode} · {harvest.harvestCode}
            </p>
            <h2
              id="disposal-drawer-title"
              className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <PackageMinus
                className="h-5 w-5 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span>Record Wastage / Non-Sale Usage</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close wastage and non-sale usage drawer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-y-auto px-5 py-5"
        >
          <div className="space-y-5">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Selected Harvest Stock Summary Card */}
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/75 p-4 dark:border-amber-800/70 dark:bg-amber-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex rounded-lg border border-emerald-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
                    {harvest.harvestCode}
                  </span>
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                  >
                    {gradeMeta.label}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {formatCycleDate(harvest.harvestDate)}
                </span>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-white/80 p-2 dark:bg-slate-900/70">
                  <dt className="text-[10px] text-slate-500">Harvested</dt>
                  <dd className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                    {formatHarvestKg(harvest.harvestQuantity)} kg
                  </dd>
                </div>
                <div className="rounded-xl bg-white/80 p-2 dark:bg-slate-900/70">
                  <dt className="text-[10px] text-slate-500">Already Sold</dt>
                  <dd className="mt-0.5 font-bold text-sky-700 dark:text-sky-300">
                    {formatHarvestKg(harvest.soldQuantity)} kg
                  </dd>
                </div>
                <div className="rounded-xl bg-white/80 p-2 dark:bg-slate-900/70">
                  <dt className="text-[10px] text-slate-500">
                    Already Disposed
                  </dt>
                  <dd className="mt-0.5 font-bold text-amber-700 dark:text-amber-300">
                    {formatHarvestKg(harvest.disposedQuantity)} kg
                  </dd>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 p-2 dark:border-emerald-800 dark:bg-emerald-950/60">
                  <dt className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Remaining Stock
                  </dt>
                  <dd className="mt-0.5 font-extrabold text-emerald-900 dark:text-emerald-200">
                    {formatHarvestKg(harvest.remainingQuantity)} kg
                  </dd>
                </div>
              </dl>
            </div>

            {/* Date & Quantity */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="disposal-date-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Calendar
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Date <span className="text-rose-600">*</span>
                  </span>
                </label>
                <input
                  id="disposal-date-input"
                  type="date"
                  required
                  min={minDisposalDate}
                  max={todayStr}
                  disabled={submitting}
                  value={disposalDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal && nextVal < minDisposalDate) {
                      setDisposalDate(minDisposalDate);
                      setErrorMessage(
                        `Disposal date (${nextVal}) cannot be earlier than the harvest date (${minDisposalDate}).`
                      );
                      return;
                    }
                    setDisposalDate(nextVal);
                    setErrorMessage(null);
                  }}
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Earliest allowed date:{" "}
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    {minDisposalDate}
                  </span>{" "}
                  (Harvest date)
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="disposal-qty-input"
                    className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Scale
                      className="h-3.5 w-3.5 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>
                      Quantity (kg) <span className="text-rose-600">*</span>
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={submitting || harvest.remainingQuantity <= 0.001}
                    onClick={handleUseFullRemaining}
                    className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-200 disabled:opacity-50 dark:bg-amber-950/70 dark:text-amber-300 dark:hover:bg-amber-900 cursor-pointer"
                  >
                    Use Full Remaining
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="disposal-qty-input"
                    type="number"
                    inputMode="decimal"
                    required
                    min="0.01"
                    max={String(harvest.remainingQuantity)}
                    step="0.01"
                    disabled={submitting}
                    placeholder={`Max ${formatHarvestKg(harvest.remainingQuantity)}`}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className={`${INPUT_CLASS} pr-14 font-semibold`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                    kg
                  </span>
                </div>
              </div>
            </div>

            {/* Reason Selector */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Reason <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-1 gap-2">
                {DISPOSAL_REASON_OPTIONS.map((option) => {
                  const selected = reason === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setReason(option.value)}
                      aria-pressed={selected}
                      className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer disabled:opacity-60 ${
                        selected
                          ? option.selectorActiveClass
                          : "border-slate-200 bg-[#F8FAF9] text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold">{option.label}</p>
                        <p className="mt-0.5 text-[11px] opacity-80">
                          {option.description}
                        </p>
                      </div>
                      {selected ? (
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recipient / Notes */}
            <div>
              <label
                htmlFor="disposal-note-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Recipient / Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="disposal-note-input"
                rows={3}
                maxLength={1000}
                disabled={submitting}
                placeholder="e.g. Neighbor Sunil, farm kitchen use, or damaged during transport..."
                value={recipientOrNote}
                onChange={(e) => setRecipientOrNote(e.target.value)}
                className={`${INPUT_CLASS} min-h-[84px] resize-y`}
              />
            </div>
          </div>

          <div className="mt-auto flex flex-col-reverse gap-2 border-t border-emerald-950/[0.08] pt-5 dark:border-slate-800 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || harvest.remainingQuantity <= 0.001}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Recording...</span>
                </>
              ) : (
                <span>Record Stock Adjustment</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function HarvestDisposalDrawer(props: HarvestDisposalDrawerProps) {
  if (!props.open || !props.harvest) {
    return null;
  }

  return (
    <HarvestDisposalDrawerInner
      key={props.harvest.id}
      cycleCode={props.cycleCode}
      plantingDateIso={props.plantingDateIso}
      harvest={props.harvest}
      onClose={props.onClose}
      onCreated={props.onCreated}
    />
  );
}
