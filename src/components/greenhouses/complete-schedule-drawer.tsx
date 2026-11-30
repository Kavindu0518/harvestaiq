"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ArrowRightLeft, CheckCircle2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  ACTIVITY_TYPE_OPTIONS,
  formatQuantityUnit,
  getActivityTypeMeta,
  SCHEDULE_UNIT_OPTIONS,
  type ActivityType,
  type ScheduleUnit,
  type SerializedCropSchedule,
} from "@/lib/crop-schedules-constants";

interface CompleteScheduleDrawerProps {
  schedule: SerializedCropSchedule | null;
  currentUserName: string;
  onClose: () => void;
  onCompleted: (updated: SerializedCropSchedule) => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function CompleteScheduleDrawerInner({
  schedule,
  currentUserName,
  onClose,
  onCompleted,
}: {
  schedule: SerializedCropSchedule;
  currentUserName: string;
  onClose: () => void;
  onCompleted: (updated: SerializedCropSchedule) => void;
}) {
  const [actualApplicationDate, setActualApplicationDate] =
    useState(getTodayDateString);
  const [actualQuantity, setActualQuantity] = useState(
    schedule.quantity !== null && schedule.quantity !== undefined
      ? String(schedule.quantity)
      : ""
  );
  const [unit, setUnit] = useState<ScheduleUnit | "">(
    (schedule.unit as ScheduleUnit | null) ?? ""
  );
  const [appliedByName, setAppliedByName] = useState(currentUserName);
  const [isSubstituted, setIsSubstituted] = useState(false);
  const [actualActivityName, setActualActivityName] = useState("");
  const [actualActivityType, setActualActivityType] = useState<ActivityType>(
    (schedule.activityType as ActivityType) ?? "FERTILIZER"
  );
  const [substitutionReason, setSubstitutionReason] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const plannedTypeMeta = getActivityTypeMeta(schedule.activityType);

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

    if (!actualApplicationDate.trim()) {
      setErrorMessage("Actual application date is required.");
      return;
    }

    if (isSubstituted && actualActivityName.trim().length < 2) {
      setErrorMessage(
        "Please enter the substituted activity or input name (at least 2 characters)."
      );
      return;
    }

    let parsedQty: number | null = null;
    if (actualQuantity.trim().length > 0) {
      const num = Number(actualQuantity.trim());
      if (!Number.isFinite(num) || num < 0) {
        setErrorMessage("Actual quantity must be a valid non-negative number.");
        return;
      }
      parsedQty = num;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/crop-schedules/${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "COMPLETE",
          actualApplicationDate: actualApplicationDate.trim(),
          actualQuantity: parsedQty,
          unit: unit || null,
          appliedByName: appliedByName.trim() || currentUserName,
          isSubstituted,
          ...(isSubstituted
            ? {
                actualActivityName: actualActivityName.trim(),
                actualActivityType,
                substitutionReason: substitutionReason.trim() || null,
              }
            : {}),
          notes: notes.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        schedule?: SerializedCropSchedule;
      };

      if (!response.ok || !data.schedule) {
        const message =
          data.error || "Unable to complete and log this activity.";
        setErrorMessage(message);
        toast.error("Completion Failed", { description: message });
        return;
      }

      onCompleted(data.schedule);
    } catch {
      const message =
        "Network error occurred while completing the schedule activity.";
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
      aria-labelledby="complete-schedule-drawer-title"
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
        {/* Header + Planned Reference Box */}
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Application Sign-Off
              </p>
              <h2
                id="complete-schedule-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Complete &amp; Log Application
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close completion drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Original Planned Activity
              </p>
              <span
                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${plannedTypeMeta.badgeClass}`}
              >
                {plannedTypeMeta.label}
              </span>
            </div>
            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
              {schedule.activityName}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Scheduled: {formatCycleDate(schedule.scheduledDate)} · Planned Qty:{" "}
              <span className="font-semibold">
                {formatQuantityUnit(schedule.quantity, schedule.unit)}
              </span>
            </p>
          </div>
        </div>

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

            {/* Substitution Toggle Switch */}
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/25">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ArrowRightLeft
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Substituted with a different input/activity?
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      Keeps the original plan intact while recording the actual
                      input applied.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isSubstituted}
                  disabled={submitting}
                  onClick={() => setIsSubstituted((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                    isSubstituted
                      ? "bg-amber-600"
                      : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span className="sr-only">
                    Toggle input or activity substitution
                  </span>
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      isSubstituted ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              {isSubstituted ? (
                <div className="mt-4 space-y-3 border-t border-amber-200/80 pt-3.5 dark:border-amber-800/50">
                  <div>
                    <label
                      htmlFor="comp-actual-activity"
                      className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Actual Activity / Input Name{" "}
                      <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="comp-actual-activity"
                      type="text"
                      required
                      disabled={submitting}
                      value={actualActivityName}
                      onChange={(e) => setActualActivityName(e.target.value)}
                      placeholder="e.g., Neem Oil Bio-Spray"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="comp-actual-type"
                      className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Actual Activity Type
                    </label>
                    <select
                      id="comp-actual-type"
                      disabled={submitting}
                      value={actualActivityType}
                      onChange={(e) =>
                        setActualActivityType(e.target.value as ActivityType)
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
                      htmlFor="comp-sub-reason"
                      className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Reason for Substitution
                    </label>
                    <input
                      id="comp-sub-reason"
                      type="text"
                      disabled={submitting}
                      value={substitutionReason}
                      onChange={(e) => setSubstitutionReason(e.target.value)}
                      placeholder="e.g., Scheduled stock unavailable; switched to organic bio-control"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="comp-actual-date"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Actual Application Date{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="comp-actual-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={actualApplicationDate}
                  onChange={(e) => setActualApplicationDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="comp-applied-by"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Applied By
                </label>
                <input
                  id="comp-applied-by"
                  type="text"
                  disabled={submitting}
                  value={appliedByName}
                  onChange={(e) => setAppliedByName(e.target.value)}
                  placeholder="Staff member name"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="comp-actual-qty"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Actual Quantity
                </label>
                <input
                  id="comp-actual-qty"
                  type="number"
                  step="any"
                  min="0"
                  disabled={submitting}
                  value={actualQuantity}
                  onChange={(e) => setActualQuantity(e.target.value)}
                  placeholder="e.g., 480"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="comp-unit"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Unit
                </label>
                <select
                  id="comp-unit"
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
                htmlFor="comp-notes"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Application Notes{" "}
                <span className="text-xs font-normal text-slate-400">
                  (optional)
                </span>
              </label>
              <textarea
                id="comp-notes"
                rows={3}
                disabled={submitting}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="EC/pH reading after application, weather, or bay coverage notes..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
              />
            </div>
          </div>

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
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Confirm Completion</span>
                </>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function CompleteScheduleDrawer({
  schedule,
  currentUserName,
  onClose,
  onCompleted,
}: CompleteScheduleDrawerProps) {
  if (!schedule) {
    return null;
  }

  return (
    <CompleteScheduleDrawerInner
      key={schedule.id}
      schedule={schedule}
      currentUserName={currentUserName}
      onClose={onClose}
      onCompleted={onCompleted}
    />
  );
}
