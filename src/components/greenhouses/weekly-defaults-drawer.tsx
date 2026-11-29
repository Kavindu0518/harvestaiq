"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Loader2, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import {
  DAY_NAMES_FULL,
  type SerializedCropWeeklyTemplate,
} from "@/lib/crop-routine-constants";

interface WeeklyDefaultsDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  initialTemplates: SerializedCropWeeklyTemplate[];
  onClose: () => void;
  onUpdated: (templates: SerializedCropWeeklyTemplate[]) => void;
}

interface EditableDayTemplate {
  dayOfWeek: number;
  fertilizerName: string;
  nutrientName: string;
  fungicideRequired: boolean;
  insecticideRequired: boolean;
  isHarvestDay: boolean;
  notes: string;
}

const INPUT_CLASS =
  "w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 sm:text-xs";

function WeeklyDefaultsDrawerInner({
  cycleId,
  cycleCode,
  initialTemplates,
  onClose,
  onUpdated,
}: Omit<WeeklyDefaultsDrawerProps, "open">) {
  const [days, setDays] = useState<EditableDayTemplate[]>(() =>
    [...initialTemplates]
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
      .map((tpl) => ({
        dayOfWeek: tpl.dayOfWeek,
        fertilizerName: tpl.fertilizerName ?? "",
        nutrientName: tpl.nutrientName ?? "",
        fungicideRequired: tpl.fungicideRequired,
        insecticideRequired: tpl.insecticideRequired,
        isHarvestDay: tpl.isHarvestDay,
        notes: tpl.notes ?? "",
      }))
  );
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

  function updateDay<K extends keyof EditableDayTemplate>(
    dayOfWeek: number,
    field: K,
    value: EditableDayTemplate[K]
  ) {
    setDays((prev) =>
      prev.map((d) =>
        d.dayOfWeek === dayOfWeek ? { ...d, [field]: value } : d
      )
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch(`/api/crop-cycles/${cycleId}/routine`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templates: days.map((d) => ({
            dayOfWeek: d.dayOfWeek,
            fertilizerName: d.fertilizerName.trim() || null,
            nutrientName: d.nutrientName.trim() || null,
            fungicideRequired: d.fungicideRequired,
            insecticideRequired: d.insecticideRequired,
            isHarvestDay: d.isHarvestDay,
            notes: d.notes.trim() || null,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        weeklyTemplates?: SerializedCropWeeklyTemplate[];
      };

      if (!response.ok || !data.weeklyTemplates) {
        const message =
          data.error || "Unable to update weekly routine defaults.";
        setErrorMessage(message);
        toast.error("Update Failed", { description: message });
        return;
      }

      onUpdated(data.weeklyTemplates);
    } catch {
      const message =
        "Network error occurred while updating weekly routine defaults.";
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
      aria-labelledby="weekly-defaults-drawer-title"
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
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800"
                aria-hidden="true"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {cycleCode} • Master Weekly Routine
                </p>
                <h2
                  id="weekly-defaults-drawer-title"
                  className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg"
                >
                  Edit Weekly Defaults (Sun–Sat)
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close weekly defaults drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            {days.map((day) => (
              <div
                key={day.dayOfWeek}
                className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    {DAY_NAMES_FULL[day.dayOfWeek]}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        disabled={submitting}
                        checked={day.fungicideRequired}
                        onChange={(e) =>
                          updateDay(
                            day.dayOfWeek,
                            "fungicideRequired",
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-purple-600"
                      />
                      Fungicide
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        disabled={submitting}
                        checked={day.insecticideRequired}
                        onChange={(e) =>
                          updateDay(
                            day.dayOfWeek,
                            "insecticideRequired",
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-rose-600"
                      />
                      Insecticide
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        disabled={submitting}
                        checked={day.isHarvestDay}
                        onChange={(e) =>
                          updateDay(
                            day.dayOfWeek,
                            "isHarvestDay",
                            e.target.checked
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      Harvest
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Fertilizer
                    </label>
                    <input
                      type="text"
                      disabled={submitting}
                      value={day.fertilizerName}
                      onChange={(e) =>
                        updateDay(
                          day.dayOfWeek,
                          "fertilizerName",
                          e.target.value
                        )
                      }
                      placeholder="None"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Nutrient
                    </label>
                    <input
                      type="text"
                      disabled={submitting}
                      value={day.nutrientName}
                      onChange={(e) =>
                        updateDay(
                          day.dayOfWeek,
                          "nutrientName",
                          e.target.value
                        )
                      }
                      placeholder="None"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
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
                <span>Save Weekly Defaults</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function WeeklyDefaultsDrawer({
  open,
  cycleId,
  cycleCode,
  initialTemplates,
  onClose,
  onUpdated,
}: WeeklyDefaultsDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <WeeklyDefaultsDrawerInner
      key={`${cycleId}-${initialTemplates.map((t) => t.updatedAt).join(",")}`}
      cycleId={cycleId}
      cycleCode={cycleCode}
      initialTemplates={initialTemplates}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}
