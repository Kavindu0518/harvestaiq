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
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  Lock,
  Pencil,
  Plus,
  ShoppingBasket,
  Sprout,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  CHEMICAL_CATEGORIES,
  formatDisplayDateWithDay,
  getColomboTodayString,
  ROUTINE_UNIT_VALUES,
  type ChemicalCategory,
  type ChemicalStatus,
  type ItemExecutionStatus,
  type RoutineUnit,
  type SerializedCropDailyLog,
  type SerializedCropWeeklyTemplate,
} from "@/lib/crop-routine-constants";

interface DailyRoutineDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  isCycleCompleted: boolean;
  logDate: string | null;
  template: SerializedCropWeeklyTemplate | null;
  existingLog: SerializedCropDailyLog | null;
  onClose: () => void;
  onSaved: (savedLog: SerializedCropDailyLog) => void;
}

type DrawerMode = "SUMMARY" | "PAST_CONFIRM" | "EDIT";

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

const STATUS_PILL_CLASSES: Record<string, string> = {
  COMPLETED:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  SUBSTITUTED:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  SKIPPED:
    "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  PENDING:
    "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  NONE:
    "border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
};

const UPDATED_AT_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Colombo",
});

function formatUpdatedAt(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return UPDATED_AT_FORMATTER.format(dt);
}

function hasSavedDetails(log: SerializedCropDailyLog | null): boolean {
  if (!log) return false;
  const savedStatuses = new Set(["COMPLETED", "SUBSTITUTED", "SKIPPED"]);
  return (
    savedStatuses.has(log.fertilizerStatus) ||
    savedStatuses.has(log.nutrientStatus) ||
    savedStatuses.has(log.chemicalStatus)
  );
}

function getOverallSummaryStatus(log: SerializedCropDailyLog): {
  label: string;
  badgeClass: string;
} {
  const statuses = [
    log.fertilizerStatus,
    log.nutrientStatus,
    log.chemicalStatus,
  ];
  if (statuses.includes("SUBSTITUTED")) {
    return {
      label: "SUBSTITUTED",
      badgeClass: STATUS_PILL_CLASSES.SUBSTITUTED,
    };
  }
  if (statuses.includes("SKIPPED")) {
    return {
      label: "SKIPPED",
      badgeClass: STATUS_PILL_CLASSES.SKIPPED,
    };
  }
  if (statuses.includes("COMPLETED")) {
    return {
      label: "COMPLETED",
      badgeClass: STATUS_PILL_CLASSES.COMPLETED,
    };
  }
  return {
    label: "PENDING",
    badgeClass: STATUS_PILL_CLASSES.PENDING,
  };
}

function StatusPills({
  value,
  onChange,
  disabled,
  allowNone = false,
}: {
  value: ItemExecutionStatus;
  onChange: (next: ItemExecutionStatus) => void;
  disabled: boolean;
  allowNone?: boolean;
}) {
  const options: {
    value: ItemExecutionStatus;
    label: string;
    activeClass: string;
  }[] = [
    {
      value: "COMPLETED",
      label: "Completed",
      activeClass: "border-emerald-600 bg-emerald-600 text-white shadow-2xs",
    },
    {
      value: "SUBSTITUTED",
      label: "Substituted",
      activeClass: "border-amber-600 bg-amber-600 text-white shadow-2xs",
    },
    {
      value: "SKIPPED",
      label: "Skipped",
      activeClass: "border-rose-600 bg-rose-600 text-white shadow-2xs",
    },
    ...(allowNone
      ? [
          {
            value: "NONE" as const,
            label: "None",
            activeClass: "border-slate-600 bg-slate-600 text-white shadow-2xs",
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            aria-pressed={selected}
            className={`inline-flex min-h-[40px] items-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              selected
                ? opt.activeClass
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function DailyRoutineDrawerInner({
  cycleId,
  cycleCode,
  isCycleCompleted,
  logDate,
  template,
  existingLog,
  onClose,
  onSaved,
}: {
  cycleId: string;
  cycleCode: string;
  isCycleCompleted: boolean;
  logDate: string;
  template: SerializedCropWeeklyTemplate | null;
  existingLog: SerializedCropDailyLog | null;
  onClose: () => void;
  onSaved: (savedLog: SerializedCropDailyLog) => void;
}) {
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const isPastDate = logDate < todayStr;
  const savedRecordExists = useMemo(
    () => hasSavedDetails(existingLog),
    [existingLog]
  );

  // Mode state: Read-only Saved Summary first when saved details exist; Past Date Confirm when unlogged past date
  const [mode, setMode] = useState<DrawerMode>(() => {
    if (savedRecordExists) return "SUMMARY";
    if (isPastDate && !isCycleCompleted) return "PAST_CONFIRM";
    return "EDIT";
  });

  const initialFertilizerPlanned =
    existingLog?.fertilizerPlanned ?? template?.fertilizerName ?? null;
  const initialNutrientPlanned =
    existingLog?.nutrientPlanned ?? template?.nutrientName ?? null;

  // Fertilizer state
  const [fertilizerStatus, setFertilizerStatus] = useState<ItemExecutionStatus>(
    () => {
      if (existingLog) {
        return existingLog.fertilizerStatus as ItemExecutionStatus;
      }
      return initialFertilizerPlanned ? "COMPLETED" : "NONE";
    }
  );
  const [fertilizerActualName, setFertilizerActualName] = useState(
    existingLog?.fertilizerActualName ?? ""
  );
  const [fertilizerQty, setFertilizerQty] = useState(
    existingLog?.fertilizerQty !== null &&
      existingLog?.fertilizerQty !== undefined
      ? String(existingLog.fertilizerQty)
      : ""
  );
  const [fertilizerUnit, setFertilizerUnit] = useState<RoutineUnit | "">(
    (existingLog?.fertilizerUnit as RoutineUnit | null) ?? "g"
  );

  // Nutrient state
  const [showNutrient, setShowNutrient] = useState(
    Boolean(
      initialNutrientPlanned ||
        (existingLog && existingLog.nutrientStatus !== "NONE")
    )
  );
  const [nutrientStatus, setNutrientStatus] = useState<ItemExecutionStatus>(
    () => {
      if (existingLog) {
        return existingLog.nutrientStatus as ItemExecutionStatus;
      }
      return initialNutrientPlanned ? "COMPLETED" : "NONE";
    }
  );
  const [nutrientActualName, setNutrientActualName] = useState(
    existingLog?.nutrientActualName ?? ""
  );
  const [nutrientQty, setNutrientQty] = useState(
    existingLog?.nutrientQty !== null && existingLog?.nutrientQty !== undefined
      ? String(existingLog.nutrientQty)
      : ""
  );
  const [nutrientUnit, setNutrientUnit] = useState<RoutineUnit | "">(
    (existingLog?.nutrientUnit as RoutineUnit | null) ?? "ml"
  );

  // Chemical / Fungicide / Insecticide state
  const defaultChemRequired = Boolean(
    template?.fungicideRequired || template?.insecticideRequired
  );
  const [showChemical, setShowChemical] = useState(
    Boolean(
      defaultChemRequired ||
        (existingLog && existingLog.chemicalStatus !== "NONE")
    )
  );
  const [chemicalCategory, setChemicalCategory] = useState<ChemicalCategory>(
    () => {
      if (
        existingLog?.chemicalCategory &&
        CHEMICAL_CATEGORIES.includes(
          existingLog.chemicalCategory as ChemicalCategory
        )
      ) {
        return existingLog.chemicalCategory as ChemicalCategory;
      }
      if (template?.insecticideRequired) return "INSECTICIDE";
      if (template?.fungicideRequired) return "FUNGICIDE";
      return "OTHER";
    }
  );
  const [chemicalStatus, setChemicalStatus] = useState<ChemicalStatus>(() => {
    if (existingLog) return existingLog.chemicalStatus as ChemicalStatus;
    return defaultChemRequired ? "COMPLETED" : "NONE";
  });
  const [chemicalProductName, setChemicalProductName] = useState(
    existingLog?.chemicalProductName ?? ""
  );
  const [chemicalQty, setChemicalQty] = useState(
    existingLog?.chemicalQty !== null && existingLog?.chemicalQty !== undefined
      ? String(existingLog.chemicalQty)
      : ""
  );
  const [chemicalUnit, setChemicalUnit] = useState<RoutineUnit | "">(
    (existingLog?.chemicalUnit as RoutineUnit | null) ?? "ml"
  );

  // Harvest & notes
  const [isHarvestDay, setIsHarvestDay] = useState(
    existingLog ? existingLog.isHarvestDay : Boolean(template?.isHarvestDay)
  );
  const [notes, setNotes] = useState(existingLog?.notes ?? "");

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

  function handleRequestEdit() {
    if (isCycleCompleted) return;
    setErrorMessage(null);
    if (isPastDate) {
      setMode("PAST_CONFIRM");
    } else {
      setMode("EDIT");
    }
  }

  function handlePastWarningCancel() {
    if (savedRecordExists) {
      setMode("SUMMARY");
    } else {
      handleClose();
    }
  }

  function parseQty(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 0 ? num : Number.NaN;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCycleCompleted || mode !== "EDIT") return;
    setErrorMessage(null);

    if (
      fertilizerStatus === "SUBSTITUTED" &&
      fertilizerActualName.trim().length < 2
    ) {
      setErrorMessage(
        "Please enter the actual fertilizer used when Substituted is selected."
      );
      return;
    }

    if (
      showNutrient &&
      nutrientStatus === "SUBSTITUTED" &&
      nutrientActualName.trim().length < 2
    ) {
      setErrorMessage(
        "Please enter the actual nutrient used when Substituted is selected."
      );
      return;
    }

    if (
      showChemical &&
      chemicalStatus === "COMPLETED" &&
      chemicalProductName.trim().length < 2
    ) {
      setErrorMessage(
        "Please enter the fungicide or insecticide brand/product name applied."
      );
      return;
    }

    const fertQtyParsed = parseQty(fertilizerQty);
    if (fertQtyParsed !== null && Number.isNaN(fertQtyParsed)) {
      setErrorMessage(
        "Fertilizer quantity must be a valid non-negative number."
      );
      return;
    }

    const nutQtyParsed = parseQty(nutrientQty);
    if (nutQtyParsed !== null && Number.isNaN(nutQtyParsed)) {
      setErrorMessage("Nutrient quantity must be a valid non-negative number.");
      return;
    }

    const chemQtyParsed = parseQty(chemicalQty);
    if (chemQtyParsed !== null && Number.isNaN(chemQtyParsed)) {
      setErrorMessage("Treatment quantity must be a valid non-negative number.");
      return;
    }

    const effectiveNutrientStatus: ItemExecutionStatus = showNutrient
      ? nutrientStatus
      : "NONE";
    const effectiveChemicalStatus: ChemicalStatus = showChemical
      ? chemicalStatus
      : "NONE";

    setSubmitting(true);
    try {
      const response = await fetch(`/api/crop-cycles/${cycleId}/routine`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logDate,
          fertilizerPlanned: initialFertilizerPlanned,
          fertilizerStatus,
          fertilizerActualName:
            fertilizerStatus === "SUBSTITUTED"
              ? fertilizerActualName.trim()
              : null,
          fertilizerQty: fertQtyParsed,
          fertilizerUnit: fertQtyParsed !== null ? fertilizerUnit || null : null,

          nutrientPlanned: initialNutrientPlanned,
          nutrientStatus: effectiveNutrientStatus,
          nutrientActualName:
            effectiveNutrientStatus === "SUBSTITUTED"
              ? nutrientActualName.trim()
              : null,
          nutrientQty: showNutrient ? nutQtyParsed : null,
          nutrientUnit:
            showNutrient && nutQtyParsed !== null
              ? nutrientUnit || null
              : null,

          chemicalCategory: showChemical ? chemicalCategory : null,
          chemicalProductName: showChemical
            ? chemicalProductName.trim() || null
            : null,
          chemicalQty: showChemical ? chemQtyParsed : null,
          chemicalUnit:
            showChemical && chemQtyParsed !== null
              ? chemicalUnit || null
              : null,
          chemicalStatus: effectiveChemicalStatus,

          isHarvestDay,
          notes: notes.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        dailyLog?: SerializedCropDailyLog;
      };

      if (!response.ok || !data.dailyLog) {
        const message = data.error || "Unable to save daily routine log.";
        setErrorMessage(message);
        toast.error("Save Failed", { description: message });
        return;
      }

      onSaved(data.dailyLog);
    } catch {
      const message = "Network error occurred while saving daily log.";
      setErrorMessage(message);
      toast.error("Network Error", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  const overallSummary = existingLog
    ? getOverallSummaryStatus(existingLog)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-routine-drawer-title"
    >
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        className={`fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {cycleCode} •{" "}
                {mode === "SUMMARY"
                  ? "Saved Routine Summary"
                  : mode === "PAST_CONFIRM"
                    ? "Historical Date Warning"
                    : "Log Daily Routine"}
              </p>
              <h2
                id="daily-routine-drawer-title"
                className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg"
              >
                {formatDisplayDateWithDay(logDate)}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close daily routine drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* MODE 1: Read-Only Saved Summary View */}
        {mode === "SUMMARY" && existingLog ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              {isCycleCompleted ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>This crop cycle is COMPLETED and read-only.</span>
                </div>
              ) : null}

              {/* Overview Strip + Top Edit Record Button */}
              <div className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {overallSummary ? (
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${overallSummary.badgeClass}`}
                        >
                          {overallSummary.label}
                        </span>
                      ) : null}
                      <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {existingLog.logDate}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        Logged by{" "}
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {existingLog.loggedByName || "Staff"}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Updated {formatUpdatedAt(existingLog.updatedAt)}
                      </span>
                    </div>
                  </div>

                  {!isCycleCompleted ? (
                    <button
                      type="button"
                      onClick={handleRequestEdit}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-600/30 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-2xs transition-colors hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit Record</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Fertilizer Summary Card */}
              <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 dark:border-emerald-800/60 dark:bg-emerald-950/25">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sprout
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Fertilizer Summary
                    </h3>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      STATUS_PILL_CLASSES[existingLog.fertilizerStatus] ??
                      STATUS_PILL_CLASSES.NONE
                    }`}
                  >
                    {existingLog.fertilizerStatus}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Planned
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.fertilizerPlanned || "None"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Actual Applied
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.fertilizerStatus === "SUBSTITUTED"
                        ? existingLog.fertilizerActualName || "—"
                        : existingLog.fertilizerStatus === "COMPLETED"
                          ? existingLog.fertilizerPlanned || "Applied"
                          : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Quantity &amp; Unit
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.fertilizerQty !== null
                        ? `${existingLog.fertilizerQty} ${existingLog.fertilizerUnit ?? ""}`.trim()
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Nutrient Summary Card */}
              <section className="rounded-2xl border border-sky-500/25 bg-sky-500/[0.06] p-4 dark:border-sky-800/60 dark:bg-sky-950/25">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className="h-4 w-4 text-sky-600 dark:text-sky-400"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Nutrient Summary
                    </h3>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      STATUS_PILL_CLASSES[existingLog.nutrientStatus] ??
                      STATUS_PILL_CLASSES.NONE
                    }`}
                  >
                    {existingLog.nutrientStatus}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Planned
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.nutrientPlanned || "None"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Actual Applied
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.nutrientStatus === "SUBSTITUTED"
                        ? existingLog.nutrientActualName || "—"
                        : existingLog.nutrientStatus === "COMPLETED"
                          ? existingLog.nutrientPlanned || "Applied"
                          : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Quantity &amp; Unit
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {existingLog.nutrientQty !== null
                        ? `${existingLog.nutrientQty} ${existingLog.nutrientUnit ?? ""}`.trim()
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Fungicide / Insecticide Summary Card */}
              {existingLog.chemicalStatus !== "NONE" ||
              existingLog.chemicalProductName ||
              template?.fungicideRequired ||
              template?.insecticideRequired ? (
                <section className="rounded-2xl border border-purple-500/25 bg-purple-500/[0.06] p-4 dark:border-purple-800/60 dark:bg-purple-950/25">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FlaskConical
                        className="h-4 w-4 text-purple-600 dark:text-purple-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                        Fungicide / Insecticide Summary
                      </h3>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_PILL_CLASSES[existingLog.chemicalStatus] ??
                        STATUS_PILL_CLASSES.NONE
                      }`}
                    >
                      {existingLog.chemicalStatus}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-400 dark:text-slate-500">
                        Category
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {existingLog.chemicalCategory ||
                          (template?.fungicideRequired
                            ? "FUNGICIDE"
                            : template?.insecticideRequired
                              ? "INSECTICIDE"
                              : "—")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400 dark:text-slate-500">
                        Product / Brand Name
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {existingLog.chemicalProductName || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400 dark:text-slate-500">
                        Quantity &amp; Unit
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {existingLog.chemicalQty !== null
                          ? `${existingLog.chemicalQty} ${existingLog.chemicalUnit ?? ""}`.trim()
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                </section>
              ) : null}

              {/* Harvest Day & Notes */}
              <section className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShoppingBasket
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Harvest Day
                    </span>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      existingLog.isHarvestDay
                        ? STATUS_PILL_CLASSES.COMPLETED
                        : STATUS_PILL_CLASSES.NONE
                    }`}
                  >
                    {existingLog.isHarvestDay
                      ? "Harvested on this day"
                      : "No harvest logged"}
                  </span>
                </div>

                <div className="border-t border-emerald-950/[0.06] pt-3 dark:border-slate-700/70">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Daily Notes
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {existingLog.notes || "No daily notes recorded."}
                  </p>
                </div>
              </section>
            </div>

            <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Close
              </button>
              {!isCycleCompleted ? (
                <button
                  type="button"
                  onClick={handleRequestEdit}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Edit Record</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : mode === "PAST_CONFIRM" ? (
          /* MODE 2: Past Date Confirmation Warning Banner / Dialog */
          <div className="flex min-h-0 flex-1 flex-col justify-between">
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
              <div
                role="alertdialog"
                aria-labelledby="past-date-warning-title"
                aria-describedby="past-date-warning-desc"
                className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 shadow-sm dark:border-amber-700/80 dark:bg-amber-950/40"
              >
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-300 dark:bg-amber-900/70 dark:text-amber-300 dark:ring-amber-700"
                    aria-hidden="true"
                  >
                    <AlertTriangle className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-2">
                    <h3
                      id="past-date-warning-title"
                      className="text-base font-bold text-amber-950 dark:text-amber-100"
                    >
                      Editing Past Date Record ({logDate})
                    </h3>
                    <p
                      id="past-date-warning-desc"
                      className="text-sm leading-relaxed text-amber-900/90 dark:text-amber-200/90"
                    >
                      This date has already passed. Are you sure you want to log
                      or modify historical application records for this date?
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={handlePastWarningCancel}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("EDIT")}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
                  >
                    Yes, Continue
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* MODE 3: Editable Form */
          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              {isCycleCompleted ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>This crop cycle is COMPLETED and read-only.</span>
                </div>
              ) : null}

              {isPastDate && !isCycleCompleted ? (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>Historical entry confirmed for {logDate}.</span>
                </div>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {errorMessage}
                </div>
              ) : null}

              {/* 1. Fertilizer Section */}
              <section className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sprout
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Fertilizer
                    </h3>
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    Planned: {initialFertilizerPlanned || "None"}
                  </span>
                </div>

                <StatusPills
                  value={fertilizerStatus}
                  onChange={setFertilizerStatus}
                  disabled={submitting || isCycleCompleted}
                  allowNone={!initialFertilizerPlanned}
                />

                {fertilizerStatus === "SUBSTITUTED" ? (
                  <div>
                    <label
                      htmlFor="daily-fert-actual"
                      className="mb-1 block text-xs font-semibold text-amber-800 dark:text-amber-300"
                    >
                      Actual Fertilizer Used{" "}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="daily-fert-actual"
                      type="text"
                      disabled={submitting || isCycleCompleted}
                      value={fertilizerActualName}
                      onChange={(e) => setFertilizerActualName(e.target.value)}
                      placeholder="Enter substituted fertilizer name"
                      className={INPUT_CLASS}
                    />
                  </div>
                ) : null}

                {fertilizerStatus === "COMPLETED" ||
                fertilizerStatus === "SUBSTITUTED" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="daily-fert-qty"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Quantity
                      </label>
                      <input
                        id="daily-fert-qty"
                        type="number"
                        step="any"
                        min="0"
                        disabled={submitting || isCycleCompleted}
                        value={fertilizerQty}
                        onChange={(e) => setFertilizerQty(e.target.value)}
                        placeholder="e.g., 500"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="daily-fert-unit"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Unit
                      </label>
                      <select
                        id="daily-fert-unit"
                        disabled={submitting || isCycleCompleted}
                        value={fertilizerUnit}
                        onChange={(e) =>
                          setFertilizerUnit(e.target.value as RoutineUnit | "")
                        }
                        className={INPUT_CLASS}
                      >
                        {ROUTINE_UNIT_VALUES.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : null}
              </section>

              {/* 2. Nutrient Section */}
              {showNutrient ? (
                <section className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className="h-4 w-4 text-sky-600 dark:text-sky-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                        Nutrient
                      </h3>
                    </div>
                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                      Planned: {initialNutrientPlanned || "Ad-hoc"}
                    </span>
                  </div>

                  <StatusPills
                    value={nutrientStatus}
                    onChange={setNutrientStatus}
                    disabled={submitting || isCycleCompleted}
                    allowNone={!initialNutrientPlanned}
                  />

                  {nutrientStatus === "SUBSTITUTED" ? (
                    <div>
                      <label
                        htmlFor="daily-nut-actual"
                        className="mb-1 block text-xs font-semibold text-amber-800 dark:text-amber-300"
                      >
                        Actual Nutrient Used{" "}
                        <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="daily-nut-actual"
                        type="text"
                        disabled={submitting || isCycleCompleted}
                        value={nutrientActualName}
                        onChange={(e) => setNutrientActualName(e.target.value)}
                        placeholder="Enter substituted nutrient name"
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : null}

                  {nutrientStatus === "COMPLETED" ||
                  nutrientStatus === "SUBSTITUTED" ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="daily-nut-qty"
                          className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          Quantity
                        </label>
                        <input
                          id="daily-nut-qty"
                          type="number"
                          step="any"
                          min="0"
                          disabled={submitting || isCycleCompleted}
                          value={nutrientQty}
                          onChange={(e) => setNutrientQty(e.target.value)}
                          placeholder="e.g., 250"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="daily-nut-unit"
                          className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          Unit
                        </label>
                        <select
                          id="daily-nut-unit"
                          disabled={submitting || isCycleCompleted}
                          value={nutrientUnit}
                          onChange={(e) =>
                            setNutrientUnit(
                              e.target.value as RoutineUnit | ""
                            )
                          }
                          className={INPUT_CLASS}
                        >
                          {ROUTINE_UNIT_VALUES.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : !isCycleCompleted ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowNutrient(true);
                    setNutrientStatus("COMPLETED");
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Log Extra Nutrient Application</span>
                </button>
              ) : null}

              {/* 3. Fungicide / Insecticide / Extra Treatment */}
              {showChemical ? (
                <section className="space-y-3 rounded-2xl border border-purple-200/80 bg-purple-50/40 p-4 dark:border-purple-900/50 dark:bg-purple-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FlaskConical
                        className="h-4 w-4 text-purple-600 dark:text-purple-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                        Fungicide / Insecticide / Spray
                      </h3>
                    </div>
                    {template?.fungicideRequired ||
                    template?.insecticideRequired ? (
                      <span className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-semibold text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300">
                        {template.fungicideRequired
                          ? "Tue Fungicide"
                          : "Wed Insecticide"}
                      </span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="daily-chem-category"
                        className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Category
                      </label>
                      <select
                        id="daily-chem-category"
                        disabled={submitting || isCycleCompleted}
                        value={chemicalCategory}
                        onChange={(e) =>
                          setChemicalCategory(
                            e.target.value as ChemicalCategory
                          )
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="FUNGICIDE">Fungicide</option>
                        <option value="INSECTICIDE">Insecticide</option>
                        <option value="OTHER">Other Treatment</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Status
                      </label>
                      <div className="flex gap-1.5">
                        {(["COMPLETED", "SKIPPED", "NONE"] as const).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={submitting || isCycleCompleted}
                              onClick={() => setChemicalStatus(st)}
                              className={`flex-1 min-h-[44px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                                chemicalStatus === st
                                  ? st === "COMPLETED"
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : st === "SKIPPED"
                                      ? "border-rose-600 bg-rose-600 text-white"
                                      : "border-slate-600 bg-slate-600 text-white"
                                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {st === "COMPLETED"
                                ? "Done"
                                : st === "SKIPPED"
                                  ? "Skip"
                                  : "None"}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {chemicalStatus === "COMPLETED" ? (
                    <>
                      <div>
                        <label
                          htmlFor="daily-chem-product"
                          className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Exact Fungicide / Insecticide Name{" "}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="daily-chem-product"
                          type="text"
                          disabled={submitting || isCycleCompleted}
                          value={chemicalProductName}
                          onChange={(e) =>
                            setChemicalProductName(e.target.value)
                          }
                          placeholder="e.g., Mancozeb 80% WP or Abamectin"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="daily-chem-qty"
                            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                          >
                            Quantity
                          </label>
                          <input
                            id="daily-chem-qty"
                            type="number"
                            step="any"
                            min="0"
                            disabled={submitting || isCycleCompleted}
                            value={chemicalQty}
                            onChange={(e) => setChemicalQty(e.target.value)}
                            placeholder="e.g., 100"
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="daily-chem-unit"
                            className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
                          >
                            Unit
                          </label>
                          <select
                            id="daily-chem-unit"
                            disabled={submitting || isCycleCompleted}
                            value={chemicalUnit}
                            onChange={(e) =>
                              setChemicalUnit(
                                e.target.value as RoutineUnit | ""
                              )
                            }
                            className={INPUT_CLASS}
                          >
                            {ROUTINE_UNIT_VALUES.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </>
                  ) : null}
                </section>
              ) : !isCycleCompleted ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowChemical(true);
                    setChemicalStatus("COMPLETED");
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-purple-400 hover:text-purple-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Log Fungicide / Insecticide / Extra Spray</span>
                </button>
              ) : null}

              {/* 4. Harvest Day Toggle & Notes */}
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-center gap-2.5">
                  <ShoppingBasket
                    className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Harvested on this day
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={submitting || isCycleCompleted}
                  checked={isHarvestDay}
                  onChange={(e) => setIsHarvestDay(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-800"
                />
              </label>

              <div>
                <label
                  htmlFor="daily-notes"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Daily Notes{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (reason skipped/substituted or field remarks)
                  </span>
                </label>
                <textarea
                  id="daily-notes"
                  rows={3}
                  disabled={submitting || isCycleCompleted}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Skipped due to heavy rain / Replaced Albert with K44 due to stock..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
                />
              </div>
            </div>

            <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
              <button
                type="button"
                onClick={savedRecordExists ? () => setMode("SUMMARY") : handleClose}
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                {savedRecordExists ? "Back to Summary" : "Cancel"}
              </button>
              {!isCycleCompleted ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Saving Log...</span>
                    </>
                  ) : (
                    <span>Save Daily Log</span>
                  )}
                </button>
              ) : null}
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}

export function DailyRoutineDrawer({
  open,
  cycleId,
  cycleCode,
  isCycleCompleted,
  logDate,
  template,
  existingLog,
  onClose,
  onSaved,
}: DailyRoutineDrawerProps) {
  if (!open || !logDate) {
    return null;
  }

  return (
    <DailyRoutineDrawerInner
      key={`${cycleId}-${logDate}-${existingLog?.updatedAt ?? "new"}`}
      cycleId={cycleId}
      cycleCode={cycleCode}
      isCycleCompleted={isCycleCompleted}
      logDate={logDate}
      template={template}
      existingLog={existingLog}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
