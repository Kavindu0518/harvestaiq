"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  SkipForward,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  ACTIVITY_TYPE_OPTIONS,
  formatQuantityUnit,
  getActivityTypeMeta,
  isScheduleOverdue,
  SCHEDULE_STATUS_BADGE_CLASSES,
  type ActivityType,
  type ScheduleStatus,
  type SerializedCropSchedule,
} from "@/lib/crop-schedules-constants";
import { CompleteScheduleDrawer } from "./complete-schedule-drawer";
import { PlanScheduleDrawer } from "./plan-schedule-drawer";

type StatusFilter = "ALL" | ScheduleStatus;
type TypeFilter = "ALL" | ActivityType;

const STATUS_FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] =
  [
    { value: "ALL", label: "ALL" },
    { value: "PENDING", label: "PENDING" },
    { value: "COMPLETED", label: "COMPLETED" },
    { value: "SKIPPED", label: "SKIPPED" },
    { value: "RESCHEDULED", label: "RESCHEDULED" },
  ];

interface CropScheduleTrackerProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  initialSchedules: SerializedCropSchedule[];
  currentUserName: string;
  currentUserRole: Role;
  onSchedulesCountChange?: (count: number) => void;
}

export function CropScheduleTracker({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  initialSchedules,
  currentUserName,
  currentUserRole,
  onSchedulesCountChange,
}: CropScheduleTrackerProps) {
  const router = useRouter();
  const isCycleCompleted = cycleStatus === "COMPLETED";
  const canDelete =
    currentUserRole === "OWNER_ADMIN" || currentUserRole === "FARM_MANAGER";

  const [schedules, setSchedules] =
    useState<SerializedCropSchedule[]>(initialSchedules);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");

  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [completingSchedule, setCompletingSchedule] =
    useState<SerializedCropSchedule | null>(null);

  // Reschedule & delete inline state
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    onSchedulesCountChange?.(schedules.length);
  }, [schedules.length, onSchedulesCountChange]);

  const kpis = useMemo(() => {
    let pending = 0;
    let completed = 0;
    let overdue = 0;

    for (const item of schedules) {
      if (item.status === "PENDING" || item.status === "RESCHEDULED") {
        pending += 1;
      } else if (item.status === "COMPLETED") {
        completed += 1;
      }
      if (isScheduleOverdue(item)) {
        overdue += 1;
      }
    }

    return {
      total: schedules.length,
      pending,
      completed,
      overdue,
    };
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (typeFilter !== "ALL" && item.activityType !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [schedules, statusFilter, typeFilter]);

  function handleCreated(created: SerializedCropSchedule) {
    setSchedules((prev) =>
      [...prev, created].sort(
        (a, b) =>
          new Date(a.scheduledDate).getTime() -
          new Date(b.scheduledDate).getTime()
      )
    );
    setPlanDrawerOpen(false);
    toast.success(
      created.isUnplanned
        ? "Unplanned Activity Logged"
        : "Weekly Activity Scheduled",
      {
        description: `${created.activityName} (${formatCycleDate(created.scheduledDate)})`,
      }
    );
    router.refresh();
  }

  function handleCompleted(updated: SerializedCropSchedule) {
    setSchedules((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setCompletingSchedule(null);
    const latestApp = updated.applications[0];
    toast.success(
      latestApp?.isSubstituted
        ? "Completed with Substitution"
        : "Activity Marked Completed",
      {
        description: latestApp?.isSubstituted
          ? `Applied ${latestApp.actualActivityName} instead of ${updated.activityName}.`
          : `${updated.activityName} logged on ${formatCycleDate(latestApp?.actualApplicationDate)}.`,
      }
    );
    router.refresh();
  }

  async function handleStatusUpdate(
    schedule: SerializedCropSchedule,
    nextStatus: "SKIPPED" | "RESCHEDULED",
    nextDate?: string
  ) {
    setBusyId(schedule.id);
    try {
      const response = await fetch(`/api/crop-schedules/${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "STATUS",
          status: nextStatus,
          ...(nextStatus === "RESCHEDULED" ? { rescheduledTo: nextDate } : {}),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        schedule?: SerializedCropSchedule;
      };

      if (!response.ok || !data.schedule) {
        toast.error("Update Failed", {
          description: data.error || "Unable to update schedule status.",
        });
        return;
      }

      const updated = data.schedule;
      setSchedules((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort(
            (a, b) =>
              new Date(a.scheduledDate).getTime() -
              new Date(b.scheduledDate).getTime()
          )
      );
      setReschedulingId(null);
      setRescheduleDate("");

      toast.success(
        nextStatus === "RESCHEDULED"
          ? "Activity Rescheduled"
          : "Activity Skipped",
        {
          description: `${updated.activityName}${
            nextStatus === "RESCHEDULED"
              ? ` moved to ${formatCycleDate(updated.scheduledDate)}`
              : ""
          }.`,
        }
      );
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to update schedule status right now.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(scheduleId: string) {
    setBusyId(scheduleId);
    try {
      const response = await fetch(`/api/crop-schedules/${scheduleId}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        toast.error("Delete Failed", {
          description: data.error || "Unable to delete schedule activity.",
        });
        return;
      }

      setSchedules((prev) => prev.filter((item) => item.id !== scheduleId));
      setConfirmDeleteId(null);
      toast.success("Schedule Activity Deleted");
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete schedule activity.",
      });
    } finally {
      setBusyId(null);
    }
  }

  const kpiCards = [
    {
      label: "Total Scheduled",
      value: kpis.total,
      hint: "Planned & logged activities",
      valueClass: "text-slate-900 dark:text-slate-100",
      iconWrapClass:
        "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
      icon: CalendarClock,
    },
    {
      label: "Pending / Upcoming",
      value: kpis.pending,
      hint: "Awaiting completion sign-off",
      valueClass: "text-amber-700 dark:text-amber-400",
      iconWrapClass:
        "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-900",
      icon: Clock,
    },
    {
      label: "Completed",
      value: kpis.completed,
      hint: "Executed & recorded",
      valueClass: "text-emerald-700 dark:text-emerald-400",
      iconWrapClass:
        "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900",
      icon: CheckCircle2,
    },
    {
      label: "Overdue",
      value: kpis.overdue,
      hint: "Past scheduled date & pending",
      valueClass:
        kpis.overdue > 0
          ? "text-rose-700 dark:text-rose-400"
          : "text-slate-900 dark:text-slate-100",
      iconWrapClass:
        kpis.overdue > 0
          ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200/70 dark:bg-rose-950/60 dark:text-rose-400 dark:ring-rose-900"
          : "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <section
        aria-label="Weekly schedule summary"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold tracking-tight ${card.valueClass}`}
                  >
                    {card.value}
                  </p>
                </div>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconWrapClass}`}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {card.hint}
              </p>
            </article>
          );
        })}
      </section>

      {/* Filter Strip */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-3.5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Schedule status filters"
            className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
          >
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const selected = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                      : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              aria-label="Filter by activity type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-xs"
            >
              <option value="ALL">All Activity Types</option>
              {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {isCycleCompleted ? (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Completed Cycle</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setPlanDrawerOpen(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add / Log Activity</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Schedule List */}
      {filteredSchedules.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
            <CalendarClock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {schedules.length === 0
              ? "No scheduled or logged activities yet"
              : "No activities match the selected filters"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {schedules.length === 0
              ? `Plan upcoming fertilizer, spray, or pruning tasks for ${cycleCode}, or log an unplanned activity already completed.`
              : "Adjust the status or activity type filters to inspect other entries."}
          </p>
          {!isCycleCompleted && schedules.length === 0 ? (
            <button
              type="button"
              onClick={() => setPlanDrawerOpen(true)}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Plan or Log First Activity</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSchedules.map((item) => {
            const typeMeta = getActivityTypeMeta(item.activityType);
            const overdue = isScheduleOverdue(item);
            const latestApp = item.applications[0] ?? null;
            const isActionable =
              !isCycleCompleted &&
              (item.status === "PENDING" || item.status === "RESCHEDULED");
            const isBusy = busyId === item.id;
            const isReschedulingHere = reschedulingId === item.id;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:bg-slate-900/85 dark:shadow-none sm:p-5 ${
                  overdue
                    ? "border-rose-300/90 dark:border-rose-800/70"
                    : "border-white/70 dark:border-slate-800/80"
                }`}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    {/* Title + Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                        {item.activityName}
                      </h3>

                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>

                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          SCHEDULE_STATUS_BADGE_CLASSES[item.status] ??
                          SCHEDULE_STATUS_BADGE_CLASSES.PENDING
                        }`}
                      >
                        {item.status}
                      </span>

                      {item.isUnplanned ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>Unplanned / Ad-hoc</span>
                        </span>
                      ) : null}

                      {item.status === "COMPLETED" &&
                      latestApp?.isSubstituted ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                          <ArrowRightLeft
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>Substituted</span>
                        </span>
                      ) : null}

                      {overdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                          <AlertTriangle
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>Overdue</span>
                        </span>
                      ) : null}
                    </div>

                    {/* Meta Strip */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          overdue
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {item.isUnplanned ? "Applied:" : "Scheduled:"}{" "}
                          {formatCycleDate(item.scheduledDate)}
                        </span>
                      </span>

                      {item.quantity !== null ? (
                        <span>
                          Planned Qty:{" "}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatQuantityUnit(item.quantity, item.unit)}
                          </span>
                        </span>
                      ) : null}

                      <span className="text-slate-400 dark:text-slate-500">
                        Logged by {item.createdByName}
                      </span>
                    </div>

                    {item.instructions ? (
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.instructions}
                      </p>
                    ) : null}
                  </div>

                  {/* Card Actions */}
                  {!isCycleCompleted ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isActionable ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setCompletingSchedule(item)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Mark as Completed</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setReschedulingId(
                                isReschedulingHere ? null : item.id
                              );
                              setRescheduleDate(
                                item.scheduledDate.slice(0, 10)
                              );
                            }}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                          >
                            <CalendarClock
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Reschedule</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleStatusUpdate(item, "SKIPPED")
                            }
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                          >
                            <SkipForward
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Skip</span>
                          </button>
                        </>
                      ) : null}

                      {canDelete ? (
                        confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(item.id)}
                              className="inline-flex min-h-[44px] items-center rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                            >
                              {isBusy ? "Deleting..." : "Confirm Delete"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Delete ${item.activityName}`}
                            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-transparent text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Inline Reschedule Bar */}
                {isReschedulingHere && isActionable ? (
                  <div className="mt-3 flex flex-col gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3 dark:border-indigo-800/60 dark:bg-indigo-950/30 sm:flex-row sm:items-center">
                    <label
                      htmlFor={`resched-${item.id}`}
                      className="text-xs font-semibold text-indigo-900 dark:text-indigo-200"
                    >
                      New Target Date:
                    </label>
                    <input
                      id={`resched-${item.id}`}
                      type="date"
                      disabled={isBusy}
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-indigo-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !rescheduleDate}
                        onClick={() =>
                          void handleStatusUpdate(
                            item,
                            "RESCHEDULED",
                            rescheduleDate
                          )
                        }
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
                      >
                        Save New Date
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setReschedulingId(null)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Completion / Application Comparison Strip */}
                {item.status === "COMPLETED" && latestApp ? (
                  latestApp.isSubstituted ? (
                    <div className="mt-3 rounded-xl border border-amber-200/90 bg-amber-50/70 p-3 text-xs dark:border-amber-800/70 dark:bg-amber-950/30">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-bold text-amber-900 dark:text-amber-200">
                          Planned: {item.activityName} (
                          {formatQuantityUnit(item.quantity, item.unit)})
                        </span>
                        <span className="text-amber-500" aria-hidden="true">
                          →
                        </span>
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">
                          Actual: {latestApp.actualActivityName}
                          {latestApp.actualActivityType
                            ? ` (${getActivityTypeMeta(latestApp.actualActivityType).label})`
                            : ""}{" "}
                          •{" "}
                          {formatQuantityUnit(
                            latestApp.actualQuantity,
                            latestApp.unit
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        Applied on{" "}
                        {formatCycleDate(latestApp.actualApplicationDate)} by{" "}
                        <span className="font-semibold">
                          {latestApp.appliedByName}
                        </span>
                        {latestApp.substitutionReason
                          ? ` • Reason: ${latestApp.substitutionReason}`
                          : ""}
                      </p>
                      {latestApp.notes ? (
                        <p className="mt-1 text-[11px] italic text-slate-500 dark:text-slate-400">
                          {latestApp.notes}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/30">
                      <p className="font-medium text-emerald-950 dark:text-emerald-100">
                        {item.isUnplanned ? (
                          <>
                            Actual:{" "}
                            <span className="font-semibold">
                              {formatQuantityUnit(
                                latestApp.actualQuantity,
                                latestApp.unit
                              )}
                            </span>{" "}
                            on{" "}
                            {formatCycleDate(latestApp.actualApplicationDate)}{" "}
                            by{" "}
                            <span className="font-semibold">
                              {latestApp.appliedByName}
                            </span>
                          </>
                        ) : (
                          <>
                            Planned:{" "}
                            <span className="font-semibold">
                              {formatQuantityUnit(item.quantity, item.unit)}
                            </span>{" "}
                            • Actual:{" "}
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                              {formatQuantityUnit(
                                latestApp.actualQuantity,
                                latestApp.unit
                              )}
                            </span>{" "}
                            on{" "}
                            {formatCycleDate(latestApp.actualApplicationDate)}{" "}
                            by{" "}
                            <span className="font-semibold">
                              {latestApp.appliedByName}
                            </span>
                          </>
                        )}
                      </p>
                      {latestApp.notes ? (
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                          {latestApp.notes}
                        </p>
                      ) : null}
                    </div>
                  )
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <PlanScheduleDrawer
        open={planDrawerOpen}
        cycleId={cycleId}
        cycleCode={cycleCode}
        cropName={cropName}
        onClose={() => setPlanDrawerOpen(false)}
        onCreated={handleCreated}
      />

      <CompleteScheduleDrawer
        schedule={completingSchedule}
        currentUserName={currentUserName}
        onClose={() => setCompletingSchedule(null)}
        onCompleted={handleCompleted}
      />
    </div>
  );
}
