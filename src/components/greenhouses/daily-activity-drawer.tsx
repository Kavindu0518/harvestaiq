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
  Calendar,
  Check,
  ClipboardList,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  DAILY_ACTIVITY_OPTIONS,
  getDailyActivityTypeMeta,
  type DailyActivityType,
  type SerializedDailyActivity,
} from "@/lib/daily-activities-constants";

interface DailyActivityDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  plantingDateIso: string;
  editingActivity: SerializedDailyActivity | null;
  onClose: () => void;
  onSaved: (
    activity: SerializedDailyActivity,
    mode: "create" | "edit"
  ) => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function DailyActivityDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  plantingDateIso,
  editingActivity,
  onClose,
  onSaved,
}: Omit<DailyActivityDrawerProps, "open">) {
  const isEditing = Boolean(editingActivity);
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const plantingDateStr = plantingDateIso.slice(0, 10);
  const minActivityDate =
    plantingDateStr <= todayStr ? plantingDateStr : todayStr;

  const [activityDate, setActivityDate] = useState(() =>
    editingActivity ? editingActivity.activityDate.slice(0, 10) : todayStr
  );
  const [activityType, setActivityType] = useState<DailyActivityType>(() => {
    const candidate = editingActivity?.activityType;
    return candidate &&
      DAILY_ACTIVITY_OPTIONS.some((opt) => opt.value === candidate)
      ? (candidate as DailyActivityType)
      : "WATERING";
  });
  const [title, setTitle] = useState(() => editingActivity?.title ?? "");
  const [notes, setNotes] = useState(() => editingActivity?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);
  const selectedTypeMeta = useMemo(
    () => getDailyActivityTypeMeta(activityType),
    [activityType]
  );

  const handleClose = useCallback(() => {
    if (submitting) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 200);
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

    if (!activityDate) {
      setErrorMessage("Please select an activity date.");
      return;
    }

    if (activityDate > todayStr) {
      setErrorMessage("Activity date cannot be in the future.");
      return;
    }

    if (activityDate < plantingDateStr) {
      setErrorMessage(
        `Activity date cannot be earlier than planting date (${formatCycleDate(plantingDateIso)}).`
      );
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setErrorMessage("Please enter a short task summary (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEditing
        ? `/api/activities/${editingActivity!.id}`
        : `/api/crop-cycles/${cycleId}/activities`;
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          activityDate,
          activityType,
          title: trimmedTitle,
          notes: notes.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        activity?: SerializedDailyActivity;
      };

      if (!response.ok || !data.activity) {
        setErrorMessage(data.error || "Unable to save daily activity.");
        return;
      }

      toast.success(
        isEditing
          ? `${data.activity.activityCode} updated`
          : `${data.activity.activityCode} logged`,
        {
          description: `${selectedTypeMeta.label}: ${data.activity.title}`,
        }
      );
      onSaved(data.activity, isEditing ? "edit" : "create");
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
      aria-labelledby="daily-activity-drawer-title"
    >
      {/* Backdrop */}
      <div
        onClick={handleClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-emerald-950/35 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Right Slide-Over Drawer */}
      <aside
        className={`relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/95 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {cycleCode} · {cropName}
            </p>
            <h2
              id="daily-activity-drawer-title"
              className="mt-1 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <ClipboardList
                className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>
                {isEditing
                  ? `Edit ${editingActivity!.activityCode}`
                  : "Log Daily Activity"}
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close activity drawer"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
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

            {/* 1. Date */}
            <div>
              <label
                htmlFor="activity-date-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Calendar
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  Date <span className="text-rose-600">*</span>
                </span>
              </label>
              <input
                id="activity-date-input"
                type="date"
                required
                min={minActivityDate}
                max={todayStr}
                value={activityDate}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  if (nextVal && nextVal < minActivityDate) {
                    setActivityDate(minActivityDate);
                    setErrorMessage(
                      `Activity date cannot be earlier than planting date (${minActivityDate}).`
                    );
                    return;
                  }
                  setActivityDate(nextVal);
                  setErrorMessage(null);
                }}
                disabled={submitting}
                className={INPUT_CLASS}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Earliest allowed date:{" "}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {minActivityDate}
                </span>{" "}
                (Cycle planting date)
              </p>
            </div>

            {/* 2. Activity Type Quick-Tap Visual Pills */}
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Activity Type <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {DAILY_ACTIVITY_OPTIONS.map((opt) => {
                  const selected = activityType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={submitting}
                      onClick={() => setActivityType(opt.value)}
                      aria-pressed={selected}
                      className={`inline-flex min-h-[44px] items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? opt.activeButtonClass
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {selected ? (
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Task Summary */}
            <div>
              <label
                htmlFor="activity-title-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Task Summary <span className="text-rose-600">*</span>
              </label>
              <input
                id="activity-title-input"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={submitting}
                placeholder={selectedTypeMeta.placeholder}
                className={INPUT_CLASS}
              />
            </div>

            {/* 4. Optional Notes */}
            <div>
              <label
                htmlFor="activity-notes-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="activity-notes-input"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={submitting}
                placeholder="Any row numbers, timer durations, issues noticed, or follow-up needed..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 sm:text-sm"
              />
            </div>
          </div>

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
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{isEditing ? "Save Changes" : "Log Activity"}</span>
              )}
            </button>
          </footer>
        </form>
      </aside>
    </div>
  );
}

export function DailyActivityDrawer({
  open,
  ...props
}: DailyActivityDrawerProps) {
  if (!open) return null;
  return (
    <DailyActivityDrawerInner
      key={props.editingActivity?.id ?? "new-activity"}
      {...props}
    />
  );
}
