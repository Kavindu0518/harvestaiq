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
  Check,
  Loader2,
  Sprout,
  Wheat,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  getEarliestDateKey,
  toCalendarDateKey,
  validateHarvestDateOrder,
} from "@/lib/date-integrity";
import {
  formatHarvestKg,
  HARVEST_QUALITY_OPTIONS,
  roundHarvestKg,
  type HarvestQualityGrade,
  type SerializedHarvest,
} from "@/lib/harvests-constants";

export interface LinkedSalePreview {
  saleCode: string;
  soldQuantity: number;
  saleDate?: string;
}

export interface LinkedDisposalPreview {
  disposalCode: string;
  quantity: number;
  disposalDate?: string;
}

export interface PendingHarvestEdit {
  harvestId: string;
  harvestCode: string;
  desiredQuantity: number;
  harvestDate: string;
  qualityGrade: string;
  notes: string;
}

interface HarvestDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  plantingDateIso?: string;
  editingHarvest: SerializedHarvest | null;
  pendingDraft?: PendingHarvestEdit | null;
  linkedSales?: readonly LinkedSalePreview[];
  linkedDisposals?: readonly LinkedDisposalPreview[];
  onStartAdjustSales?: (draft: PendingHarvestEdit) => void;
  onClose: () => void;
  onSaved: (harvest: SerializedHarvest, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function HarvestDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  plantingDateIso,
  editingHarvest,
  pendingDraft,
  linkedSales = [],
  linkedDisposals = [],
  onStartAdjustSales,
  onClose,
  onSaved,
}: Omit<HarvestDrawerProps, "open">) {
  const isEditing = Boolean(editingHarvest);
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const plantingDateKey = useMemo(
    () => (plantingDateIso ? toCalendarDateKey(plantingDateIso) : undefined),
    [plantingDateIso]
  );
  const earliestLinkedEventDate = useMemo(
    () =>
      getEarliestDateKey([
        ...linkedSales.map((s) => s.saleDate),
        ...linkedDisposals.map((d) => d.disposalDate),
      ]),
    [linkedSales, linkedDisposals]
  );
  const maxHarvestDate =
    earliestLinkedEventDate && earliestLinkedEventDate < todayStr
      ? earliestLinkedEventDate
      : todayStr;
  const matchingDraft =
    pendingDraft &&
    editingHarvest &&
    pendingDraft.harvestId === editingHarvest.id
      ? pendingDraft
      : null;

  const [harvestDate, setHarvestDate] = useState(() => {
    if (matchingDraft) return matchingDraft.harvestDate;
    if (editingHarvest) return editingHarvest.harvestDate.slice(0, 10);
    return plantingDateKey && todayStr < plantingDateKey
      ? plantingDateKey
      : todayStr;
  });
  const [harvestQuantity, setHarvestQuantity] = useState(() =>
    matchingDraft
      ? String(matchingDraft.desiredQuantity)
      : editingHarvest
        ? String(editingHarvest.harvestQuantity)
        : ""
  );
  const [qualityGrade, setQualityGrade] = useState<HarvestQualityGrade>(() => {
    const candidate = matchingDraft
      ? matchingDraft.qualityGrade
      : editingHarvest?.qualityGrade;
    return candidate &&
      HARVEST_QUALITY_OPTIONS.some((o) => o.value === candidate)
      ? (candidate as HarvestQualityGrade)
      : "GRADE_A";
  });
  const [notes, setNotes] = useState(() =>
    matchingDraft ? matchingDraft.notes : (editingHarvest?.notes ?? "")
  );
  const [stockUpdateConfirmed, setStockUpdateConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const alreadySoldKg = useMemo(() => {
    if (!editingHarvest) return 0;
    if (linkedSales.length > 0) {
      return roundHarvestKg(
        linkedSales.reduce((sum, s) => sum + s.soldQuantity, 0)
      );
    }
    return roundHarvestKg(editingHarvest.soldQuantity);
  }, [editingHarvest, linkedSales]);

  const alreadyDisposedKg = useMemo(
    () => (editingHarvest ? roundHarvestKg(editingHarvest.disposedQuantity) : 0),
    [editingHarvest]
  );
  const totalAllocatedKg = roundHarvestKg(alreadySoldKg + alreadyDisposedKg);

  const hasExistingAllocations = isEditing && totalAllocatedKg > 0.001;
  const parsedQuantity = Number(harvestQuantity);
  const isQuantityValidNumber =
    Number.isFinite(parsedQuantity) && parsedQuantity > 0;
  const isBelowAllocated =
    hasExistingAllocations &&
    isQuantityValidNumber &&
    parsedQuantity + 0.001 < totalAllocatedKg;
  const isBelowSoldOnly =
    alreadySoldKg > 0.001 &&
    isQuantityValidNumber &&
    parsedQuantity + 0.001 < alreadySoldKg;
  const isQuantityChangedWithAllocations =
    hasExistingAllocations &&
    editingHarvest !== null &&
    isQuantityValidNumber &&
    !isBelowAllocated &&
    Math.abs(parsedQuantity - editingHarvest.harvestQuantity) > 0.001;
  const projectedRemainingKg = isQuantityValidNumber
    ? roundHarvestKg(parsedQuantity - totalAllocatedKg)
    : 0;

  const isSaveDisabled =
    submitting ||
    isBelowAllocated ||
    (isQuantityChangedWithAllocations && !stockUpdateConfirmed);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!harvestDate) {
      setErrorMessage("Harvest date is required.");
      return;
    }
    if (harvestDate > todayStr) {
      setErrorMessage("Harvest date cannot be in the future.");
      return;
    }
    const chronologicalError = validateHarvestDateOrder({
      harvestDate,
      plantingDate: plantingDateIso,
      linkedEventDates: [
        ...linkedSales.map((s) => s.saleDate),
        ...linkedDisposals.map((d) => d.disposalDate),
      ],
    });
    if (chronologicalError) {
      setErrorMessage(chronologicalError);
      return;
    }

    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setErrorMessage("Please enter a positive harvest quantity in kg.");
      return;
    }

    if (isBelowAllocated) {
      setErrorMessage(
        `Cannot reduce below ${formatHarvestKg(totalAllocatedKg)} kg already allocated to sales and wastage/disposals.`
      );
      return;
    }

    if (isQuantityChangedWithAllocations && !stockUpdateConfirmed) {
      setErrorMessage(
        "Please confirm that updating this harvest quantity will adjust remaining stock in Sales."
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingHarvest
        ? `/api/harvests/${editingHarvest.id}`
        : `/api/crop-cycles/${cycleId}/harvests`;
      const method = editingHarvest ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          harvestDate,
          harvestQuantity: parsedQuantity,
          qualityGrade,
          notes: notes.trim() ? notes.trim() : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        harvest?: SerializedHarvest;
      };

      if (!response.ok || !data.harvest) {
        const msg = data.error || "Unable to save harvest record.";
        setErrorMessage(msg);
        toast.error(isEditing ? "Update Failed" : "Could Not Record Harvest", {
          description: msg,
        });
        return;
      }

      onSaved(data.harvest, isEditing ? "edit" : "create");
    } catch {
      const msg = "Network error while saving harvest record.";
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
      aria-labelledby="harvest-drawer-title"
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
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {cycleCode} ·{" "}
              {isEditing
                ? `Editing ${editingHarvest?.harvestCode}`
                : "New Harvest Batch"}
            </p>
            <h2
              id="harvest-drawer-title"
              className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <Wheat
                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{isEditing ? "Edit Harvest" : "Record Harvest"}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close harvest drawer"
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

            {matchingDraft ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
                Restored your pending changes for{" "}
                <strong>{matchingDraft.harvestCode}</strong> (
                {formatHarvestKg(matchingDraft.desiredQuantity)} kg). Review and
                save below.
              </div>
            ) : null}

            {/* Stock Allocation Impact Warning Banner when sales or disposals exist */}
            {hasExistingAllocations ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 dark:border-amber-700/80 dark:bg-amber-950/50 dark:text-amber-100">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-bold">
                      Stock Impact Warning — {formatHarvestKg(totalAllocatedKg)}{" "}
                      kg Already Allocated
                    </p>
                    <p className="leading-relaxed opacity-90">
                      {alreadySoldKg > 0.001 ? (
                        <>
                          <strong>{formatHarvestKg(alreadySoldKg)} kg</strong>{" "}
                          sold across{" "}
                          <strong>
                            {linkedSales.length > 0
                              ? `${linkedSales.length} sale(s) (${linkedSales.map((s) => s.saleCode).join(", ")})`
                              : "recorded sales"}
                          </strong>
                        </>
                      ) : null}
                      {alreadySoldKg > 0.001 && alreadyDisposedKg > 0.001
                        ? " • "
                        : null}
                      {alreadyDisposedKg > 0.001 ? (
                        <>
                          <strong>
                            {formatHarvestKg(alreadyDisposedKg)} kg
                          </strong>{" "}
                          logged as wastage / non-sale usage
                        </>
                      ) : null}
                      . Current remaining:{" "}
                      <strong>
                        {formatHarvestKg(editingHarvest?.remainingQuantity ?? 0)}{" "}
                        kg
                      </strong>
                      {isQuantityValidNumber && !isBelowAllocated ? (
                        <>
                          {" "}
                          → Projected remaining:{" "}
                          <strong className="text-emerald-800 dark:text-emerald-300">
                            {formatHarvestKg(projectedRemainingKg)} kg
                          </strong>
                        </>
                      ) : null}
                      .
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Auto-filled Crop Name Read-Only Badge */}
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/75 p-3.5 dark:border-emerald-800/80 dark:bg-emerald-950/40">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Crop Name (From Active Cycle)
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-white px-3 py-1 text-sm font-bold text-emerald-950 shadow-2xs dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-100">
                  <Sprout
                    className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  {cropName}
                </span>
                <span className="font-mono text-xs font-semibold text-emerald-800/80 dark:text-emerald-300/80">
                  {cycleCode}
                </span>
              </div>
            </div>

            {/* Harvest Date */}
            <div>
              <label
                htmlFor="harvest-date-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Calendar
                  className="h-3.5 w-3.5 text-emerald-600"
                  aria-hidden="true"
                />
                <span>
                  Harvest Date <span className="text-rose-600">*</span>
                </span>
              </label>
              <input
                id="harvest-date-input"
                type="date"
                required
                min={plantingDateKey}
                max={maxHarvestDate}
                disabled={submitting}
                value={harvestDate}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  if (nextVal && plantingDateKey && nextVal < plantingDateKey) {
                    setHarvestDate(plantingDateKey);
                    setErrorMessage(
                      `Harvest date (${nextVal}) cannot be earlier than the crop cycle planting date (${plantingDateKey}).`
                    );
                    return;
                  }
                  if (
                    nextVal &&
                    earliestLinkedEventDate &&
                    nextVal > earliestLinkedEventDate
                  ) {
                    setHarvestDate(earliestLinkedEventDate);
                    setErrorMessage(
                      `Harvest date cannot be moved after an existing sale or disposal date (${earliestLinkedEventDate}).`
                    );
                    return;
                  }
                  setHarvestDate(nextVal);
                  setErrorMessage(null);
                }}
                className={INPUT_CLASS}
              />
              {plantingDateKey || earliestLinkedEventDate ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {plantingDateKey
                    ? `Earliest allowed: ${plantingDateKey} (Cycle planting date)`
                    : ""}
                  {plantingDateKey && earliestLinkedEventDate ? " · " : ""}
                  {earliestLinkedEventDate
                    ? `Latest allowed: ${earliestLinkedEventDate} (Earliest sale/disposal)`
                    : ""}
                </p>
              ) : null}
            </div>

            {/* Harvest Quantity (kg) */}
            <div>
              <label
                htmlFor="harvest-qty-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Harvest Quantity (kg) <span className="text-rose-600">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="harvest-qty-input"
                  type="number"
                  inputMode="decimal"
                  required
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  disabled={submitting}
                  placeholder="e.g. 42.5"
                  value={harvestQuantity}
                  onChange={(e) => {
                    setHarvestQuantity(e.target.value);
                    setStockUpdateConfirmed(false);
                    setErrorMessage(null);
                  }}
                  className={`${INPUT_CLASS} pr-14 font-semibold ${
                    isBelowAllocated
                      ? "border-rose-500 focus:border-rose-600 focus:ring-rose-500/25 dark:border-rose-500"
                      : ""
                  }`}
                />
                <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  kg
                </span>
              </div>

              {/* High-visibility alert if entered qty < alreadySoldKg + alreadyDisposedKg */}
              {isBelowAllocated && editingHarvest ? (
                <div
                  role="alert"
                  className="mt-2.5 rounded-xl border-2 border-rose-400 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-600 dark:bg-rose-950/70 dark:text-rose-100"
                >
                  <p className="font-bold">
                    Quantity Too Low ({formatHarvestKg(parsedQuantity)} kg &lt;{" "}
                    {formatHarvestKg(totalAllocatedKg)} kg allocated)
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {alreadySoldKg > 0.001
                      ? `${formatHarvestKg(alreadySoldKg)} kg sold`
                      : ""}
                    {alreadySoldKg > 0.001 && alreadyDisposedKg > 0.001
                      ? " and "
                      : ""}
                    {alreadyDisposedKg > 0.001
                      ? `${formatHarvestKg(alreadyDisposedKg)} kg logged as wastage/non-sale usage`
                      : ""}{" "}
                    on <strong>{editingHarvest.harvestCode}</strong>. Adjust those
                    records first before reducing harvest weight.
                  </p>
                  {isBelowSoldOnly && onStartAdjustSales ? (
                    <button
                      type="button"
                      onClick={() => {
                        onStartAdjustSales({
                          harvestId: editingHarvest.id,
                          harvestCode: editingHarvest.harvestCode,
                          desiredQuantity: roundHarvestKg(parsedQuantity),
                          harvestDate,
                          qualityGrade,
                          notes,
                        });
                      }}
                      className="mt-2.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-800 shadow-2xs transition-colors hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200 dark:hover:bg-rose-900/50 cursor-pointer"
                    >
                      <span>Adjust Linked Sales &amp; Return</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Confirmation checkbox when >= totalAllocatedKg and changed */}
              {isQuantityChangedWithAllocations ? (
                <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3 text-xs font-medium text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
                  <input
                    type="checkbox"
                    checked={stockUpdateConfirmed}
                    onChange={(e) => setStockUpdateConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>
                    I understand this will update the remaining available stock
                    in the Sales module (new remaining:{" "}
                    <strong>{formatHarvestKg(projectedRemainingKg)} kg</strong>)
                  </span>
                </label>
              ) : null}
            </div>

            {/* Quality / Grade Interactive 4-option Selector */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Quality / Grade <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {HARVEST_QUALITY_OPTIONS.map((option) => {
                  const selected = qualityGrade === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setQualityGrade(option.value)}
                      aria-pressed={selected}
                      className={`flex min-h-[58px] items-start justify-between gap-2 rounded-xl border p-3 text-left transition-all cursor-pointer disabled:opacity-60 ${
                        selected
                          ? option.selectorActiveClass
                          : "border-slate-200 bg-[#F8FAF9] text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold">{option.optionLabel}</p>
                        <p className="mt-0.5 text-[11px] opacity-80">
                          {option.description}
                        </p>
                      </div>
                      {selected ? (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="harvest-notes-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="harvest-notes-input"
                rows={3}
                maxLength={1000}
                disabled={submitting}
                placeholder="Sorting details, fruit uniformity, cold storage crate count..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${INPUT_CLASS} min-h-[88px] resize-y`}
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
              disabled={isSaveDisabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{isEditing ? "Saving..." : "Recording..."}</span>
                </>
              ) : (
                <span>{isEditing ? "Save Changes" : "Record Harvest"}</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function HarvestDrawer(props: HarvestDrawerProps) {
  if (!props.open) {
    return null;
  }

  return (
    <HarvestDrawerInner
      key={`${props.editingHarvest?.id ?? "new"}-${props.pendingDraft?.desiredQuantity ?? "none"}`}
      cycleId={props.cycleId}
      cycleCode={props.cycleCode}
      cropName={props.cropName}
      plantingDateIso={props.plantingDateIso}
      editingHarvest={props.editingHarvest}
      pendingDraft={props.pendingDraft}
      linkedSales={props.linkedSales}
      linkedDisposals={props.linkedDisposals}
      onStartAdjustSales={props.onStartAdjustSales}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
