"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { CalendarClock, CheckCircle2, Loader2, Sprout, X } from "lucide-react";
import { toast } from "sonner";
import {
  ACTIVITY_TYPE_OPTIONS,
  SCHEDULE_UNIT_OPTIONS,
  type ActivityType,
  type ScheduleUnit,
  type SerializedCropSchedule,
} from "@/lib/crop-schedules-constants";

interface PlanScheduleDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  onClose: () => void;
  onCreated: (schedule: SerializedCropSchedule) => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function PlanScheduleDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  onClose,
  onCreated,
}: Omit<PlanScheduleDrawerProps, "open">) {
  const [logImmediately, setLogImmediately] = useState(false);
  const [activityName, setActivityName] = useState("");
  const [activityType, setActivityType] = useState<ActivityType>("FERTILIZER");
  const [scheduledDate, setScheduledDate] = useState(getTodayDateString);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<ScheduleUnit | "">("ml");
  const [instructions, setInstructions] = useState("");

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (activityName.trim().length < 2) {
      setErrorMessage("Activity name is required (at least 2 characters).");
      return;
    }

    if (!scheduledDate.trim()) {
      setErrorMessage("Date is required.");
      return;
    }

    let parsedQty: number | null = null;
    if (quantity.trim().length > 0) {
      const num = Number(quantity.trim());
      if (!Number.isFinite(num) || num < 0) {
        setErrorMessage("Quantity must be a valid non-negative number.");
        return;
      }
      parsedQty = num;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/crop-cycles/${cycleId}/schedules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityName: activityName.trim(),
          activityType,
          scheduledDate: scheduledDate.trim(),
          quantity: parsedQty,
          unit: unit || null,
          instructions: instructions.trim() || null,
          logImmediately,
          ...(logImmediately
            ? {
                actualQuantity: parsedQty,
                notes: instructions.trim() || null,
              }
            : {}),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        schedule?: SerializedCropSchedule;
      };

      if (!response.ok || !data.schedule) {
        const message = data.error || "Unable to save activity.";
        setErrorMessage(message);
        toast.error("Save Failed", { description: message });
        return;
      }

      onCreated(data.schedule);
    } catch {
      const message = "Network error occurred while saving activity.";
      setErrorMessage(message);
      toast.error("Network Error", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-schedule-drawer-title"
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
        {/* Header */}
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Weekly Schedule &amp; Applications
              </p>
              <h2
                id="plan-schedule-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {logImmediately
                  ? "Log Unplanned Activity"
                  : "Plan Weekly Activity"}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close activity drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800"
                aria-hidden="true"
              >
                <Sprout className="h-4 w-4" />
              </span>
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {cropName}
              </p>
            </div>
            <span className="inline-flex shrink-0 rounded-md border border-emerald-950/[0.08] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
              {cycleCode}
            </span>
          </div>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Mode Switch */}
            <div
              role="radiogroup"
              aria-label="Activity logging mode"
              className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-[#F8FAF9] p-1.5 dark:border-slate-800 dark:bg-slate-800/70 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!logImmediately}
                disabled={submitting}
                onClick={() => setLogImmediately(false)}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  !logImmediately
                    ? "bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200 dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-800"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Plan Upcoming Schedule</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={logImmediately}
                disabled={submitting}
                onClick={() => setLogImmediately(true)}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  logImmediately
                    ? "bg-white text-sky-800 shadow-xs ring-1 ring-sky-200 dark:bg-slate-900 dark:text-sky-300 dark:ring-sky-800"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Log Unplanned (Done)</span>
              </button>
            </div>

            <div>
              <label
                htmlFor="sched-activity-name"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Activity / Input Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="sched-activity-name"
                type="text"
                required
                disabled={submitting}
                value={activityName}
                onChange={(e) => setActivityName(e.target.value)}
                placeholder="e.g., Albert Solution Foliar Spray"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sched-activity-type"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Activity Type <span className="text-rose-600">*</span>
                </label>
                <select
                  id="sched-activity-type"
                  disabled={submitting}
                  value={activityType}
                  onChange={(e) =>
                    setActivityType(e.target.value as ActivityType)
                  }
                  className={INPUT_CLASS}
                >
                  {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sched-date"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {logImmediately ? "Application Date" : "Scheduled Date"}{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sched-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sched-quantity"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {logImmediately ? "Applied Quantity" : "Planned Quantity"}
                </label>
                <input
                  id="sched-quantity"
                  type="number"
                  step="any"
                  min="0"
                  disabled={submitting}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g., 500"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="sched-unit"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Unit
                </label>
                <select
                  id="sched-unit"
                  disabled={submitting}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as ScheduleUnit | "")}
                  className={INPUT_CLASS}
                >
                  <option value="">No unit</option>
                  {SCHEDULE_UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="sched-instructions"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {logImmediately
                  ? "Application Notes"
                  : "Instructions / Dilution Notes"}{" "}
                <span className="text-xs font-normal text-slate-400">
                  (optional)
                </span>
              </label>
              <textarea
                id="sched-instructions"
                rows={3}
                disabled={submitting}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={
                  logImmediately
                    ? "Describe what was applied, bays treated, and observed conditions..."
                    : "Dosage rate, target EC/pH, bay rows, or safety precautions..."
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
              />
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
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
                  <span>Saving...</span>
                </>
              ) : (
                <span>
                  {logImmediately ? "Log Completed Activity" : "Save Schedule"}
                </span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function PlanScheduleDrawer({
  open,
  cycleId,
  cycleCode,
  cropName,
  onClose,
  onCreated,
}: PlanScheduleDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <PlanScheduleDrawerInner
      key={cycleId}
      cycleId={cycleId}
      cycleCode={cycleCode}
      cropName={cropName}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}
