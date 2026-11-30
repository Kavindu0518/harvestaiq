"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarDays,
  ClipboardList,
  Eye,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  buildCycleMonthOptions,
  buildMonthBuckets,
  getColomboCurrentMonth,
  resolveDefaultSelectedMonth,
} from "@/lib/crop-routine-constants";
import {
  computeDailyActivitySummary,
  DAILY_ACTIVITY_OPTIONS,
  getDailyActivityTypeMeta,
  type DailyActivityType,
  type SerializedDailyActivity,
} from "@/lib/daily-activities-constants";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import {
  DEFAULT_PAGE_SIZE,
  paginateRecords,
  TablePagination,
} from "@/components/ui/table-pagination";
import { DailyActivitiesPrintDocument } from "@/components/reports/daily-activities-print-document";
import {
  ExportPdfPopover,
  triggerPrintAfterRender,
} from "@/components/reports/export-pdf-popover";
import { DailyActivityDrawer } from "./daily-activity-drawer";
import { MonthFilterStrip } from "./month-filter-strip";
import {
  RecordDetailDrawer,
  type RecordDetailTarget,
} from "./record-detail-drawer";

interface CropDailyActivitiesViewProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  greenhouseCode: string;
  greenhouseName: string;
  preparedByText: string;
  activities: readonly SerializedDailyActivity[];
  onActivityCreated: (activity: SerializedDailyActivity) => void;
  onActivityUpdated: (activity: SerializedDailyActivity) => void;
  onActivityDeleted: (activity: SerializedDailyActivity) => void;
}

type TypeFilter = "ALL" | DailyActivityType;

export function CropDailyActivitiesView({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  greenhouseCode,
  greenhouseName,
  preparedByText,
  activities,
  onActivityCreated,
  onActivityUpdated,
  onActivityDeleted,
}: CropDailyActivitiesViewProps) {
  const router = useRouter();
  const isCompleted = cycleStatus === "COMPLETED";
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const defaultSelectedMonth = useMemo(
    () =>
      resolveDefaultSelectedMonth({
        isCompleted,
        currentMonth,
        dateStrings: activities.map((a) => a.activityDate),
      }),
    // Only used for initial state; reactive changes happen via user selection
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [selectedMonth, setSelectedMonth] =
    useState<string>(defaultSelectedMonth);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [exportPeriod, setExportPeriod] =
    useState<string>(defaultSelectedMonth);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingActivity, setEditingActivity] =
    useState<SerializedDailyActivity | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(
    null
  );

  const filterKey = `${selectedMonth}:${typeFilter}`;
  const [pageState, setPageState] = useState({ page: 1, key: filterKey });
  const currentPage = pageState.key === filterKey ? pageState.page : 1;

  function setPage(page: number) {
    setPageState({ page, key: filterKey });
  }

  const monthOptions = useMemo(
    () =>
      buildCycleMonthOptions(
        plantingDateIso,
        activities.map((a) => a.activityDate)
      ),
    [plantingDateIso, activities]
  );

  const monthBuckets = useMemo(
    () => buildMonthBuckets(activities.map((a) => a.activityDate)),
    [activities]
  );

  const monthScopedActivities = useMemo(() => {
    if (selectedMonth === "ALL") return activities;
    return activities.filter(
      (item) => item.activityDate.slice(0, 7) === selectedMonth
    );
  }, [activities, selectedMonth]);

  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of monthScopedActivities) {
      counts.set(item.activityType, (counts.get(item.activityType) ?? 0) + 1);
    }
    return counts;
  }, [monthScopedActivities]);

  const filteredActivities = useMemo(() => {
    if (typeFilter === "ALL") return monthScopedActivities;
    return monthScopedActivities.filter(
      (item) => item.activityType === typeFilter
    );
  }, [monthScopedActivities, typeFilter]);

  const paginated = useMemo(
    () => paginateRecords(filteredActivities, currentPage, DEFAULT_PAGE_SIZE),
    [filteredActivities, currentPage]
  );

  const summary = useMemo(
    () => computeDailyActivitySummary(monthScopedActivities),
    [monthScopedActivities]
  );

  const topTypeMeta = summary.topActivityType
    ? getDailyActivityTypeMeta(summary.topActivityType.type)
    : null;

  function handleOpenCreate() {
    setEditingActivity(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(record: SerializedDailyActivity) {
    setEditingActivity(record);
    setDrawerOpen(true);
  }

  function handleSaved(
    saved: SerializedDailyActivity,
    mode: "create" | "edit"
  ) {
    setDrawerOpen(false);
    setEditingActivity(null);
    if (mode === "create") {
      onActivityCreated(saved);
    } else {
      onActivityUpdated(saved);
    }
    router.refresh();
  }

  async function handleConfirmDelete(record: SerializedDailyActivity) {
    setDeletingId(record.id);
    try {
      const response = await fetch(`/api/activities/${record.id}`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        toast.error(payload.error || "Unable to delete daily activity.");
        return;
      }

      toast.success(`${record.activityCode} deleted`);
      setConfirmDeleteId(null);
      onActivityDeleted(record);
      router.refresh();
    } catch {
      toast.error("Network error while deleting activity.");
    } finally {
      setDeletingId(null);
    }
  }

  function buildActivityMenuItems(
    record: SerializedDailyActivity
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "view",
        label: "View Details",
        icon: Eye,
        onClick: () =>
          setDetailTarget({ kind: "ACTIVITY", record, cycleCode }),
      },
    ];

    if (!isCompleted) {
      items.push(
        {
          key: "edit",
          label: "Edit Details",
          icon: Pencil,
          onClick: () => handleOpenEdit(record),
        },
        {
          key: "delete",
          label: "Delete",
          icon: Trash2,
          tone: "danger",
          dividerBefore: true,
          onClick: () => setConfirmDeleteId(record.id),
        }
      );
    }

    return items;
  }

  function handleExportPdf(period: string) {
    setExportPeriod(period);
    triggerPrintAfterRender();
  }

  return (
    <>
      <div className="print:hidden space-y-4">
        {/* KPI Summary Strip */}
        <section
          aria-label="Daily activity metrics"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <article className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Logged Activities
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {summary.totalCount}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900">
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {selectedMonth === "ALL"
                ? `Total tasks logged in ${cycleCode}`
                : `Tasks logged in ${selectedMonth}`}
            </p>
          </article>

          <article className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Active Field Days
                </p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                  {summary.activeDaysCount}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 dark:bg-sky-950/60 dark:text-sky-400 dark:ring-sky-900">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Unique calendar dates with field work
            </p>
          </article>

          <article className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Top Activity Focus
                </p>
                <p className="mt-1.5 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {topTypeMeta ? topTypeMeta.shortLabel : "—"}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-900">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {summary.topActivityType
                ? `${summary.topActivityType.count} logged task${summary.topActivityType.count === 1 ? "" : "s"}`
                : "No activities logged yet"}
            </p>
          </article>

          <article className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Latest Entry Date
                </p>
                <p className="mt-1.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {formatCycleDate(summary.latestActivityDate)}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70 dark:bg-teal-950/60 dark:text-teal-400 dark:ring-teal-900">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Most recent greenhouse task logged
            </p>
          </article>
        </section>

        {/* Header & Filter Bar */}
        <section
          aria-label="Filter and log daily activities"
          className="space-y-3 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <MonthFilterStrip
              selectedMonth={selectedMonth}
              totalCount={activities.length}
              months={monthBuckets}
              onSelectMonth={setSelectedMonth}
              ariaLabel="Filter daily activities by month"
            />

            <div className="flex flex-wrap items-center gap-2">
              <ExportPdfPopover
                moduleLabel="Daily Activities"
                monthOptions={monthOptions}
                defaultPeriod={selectedMonth}
                onExport={handleExportPdf}
              />

              {isCompleted ? (
                <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Completed Cycle (Read-Only)</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Log Activity</span>
                </button>
              )}
            </div>
          </div>

          {/* Activity Type Filter Pills */}
          <div
            role="group"
            aria-label="Filter by activity type"
            className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-emerald-950/[0.06] pt-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800 sm:flex-wrap"
          >
            <button
              type="button"
              onClick={() => setTypeFilter("ALL")}
              aria-pressed={typeFilter === "ALL"}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                typeFilter === "ALL"
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                  : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              <span>All ({monthScopedActivities.length})</span>
            </button>

            {DAILY_ACTIVITY_OPTIONS.map((opt) => {
              const selected = typeFilter === opt.value;
              const count = typeCounts.get(opt.value) ?? 0;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTypeFilter(opt.value)}
                  aria-pressed={selected}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? opt.activeButtonClass
                      : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  <span>
                    {opt.shortLabel} ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Table / Mobile Cards */}
        {filteredActivities.length === 0 ? (
          <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
              <ClipboardList className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
              {activities.length === 0
                ? "No field activities logged yet"
                : "No activities match the selected filters"}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {activities.length === 0
                ? `Log quick day-to-day watering, pruning, weeding, trellising, pest checks, and sanitation tasks for ${cycleCode}.`
                : "Switch back to All Months or All activity types to inspect all entries."}
            </p>
            {!isCompleted && activities.length === 0 ? (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Log First Activity</span>
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Desktop Table (1024px+) */}
            <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th scope="col" className="px-3.5 py-2.5">
                      Activity ID
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Date
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Activity Type
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Task Summary
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Logged By
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {paginated.items.map((record) => {
                    const typeMeta = getDailyActivityTypeMeta(
                      record.activityType
                    );
                    const confirming = confirmDeleteId === record.id;
                    const deleting = deletingId === record.id;

                    return (
                      <tr
                        key={record.id}
                        className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/50"
                      >
                        <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailTarget({
                                kind: "ACTIVITY",
                                record,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:underline dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 cursor-pointer"
                          >
                            {record.activityCode}
                          </button>
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 align-middle font-medium text-slate-700 dark:text-slate-200">
                          {formatCycleDate(record.activityDate)}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 align-middle">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.shortLabel}
                          </span>
                        </td>

                        <td className="max-w-[340px] px-3.5 py-3 align-middle">
                          <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {record.title}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 align-middle text-slate-600 dark:text-slate-300">
                          {record.recordedByName}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle">
                          {!isCompleted && confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void handleConfirmDelete(record)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                              >
                                {deleting ? (
                                  <Loader2
                                    className="h-3 w-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : null}
                                <span>Confirm</span>
                              </button>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <TableActionMenu
                              label={`Actions for ${record.activityCode}`}
                              items={buildActivityMenuItems(record)}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <TablePagination
                currentPage={paginated.currentPage}
                totalPages={paginated.totalPages}
                totalRecords={paginated.totalRecords}
                startIndex={paginated.startIndex}
                endIndex={paginated.endIndex}
                onPageChange={setPage}
              />
            </div>

            {/* Mobile & Tablet Cards (360px+ to 1023px) */}
            <div className="space-y-3 lg:hidden">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {paginated.items.map((record) => {
                  const typeMeta = getDailyActivityTypeMeta(
                    record.activityType
                  );
                  const confirming = confirmDeleteId === record.id;
                  const deleting = deletingId === record.id;

                  return (
                    <article
                      key={record.id}
                      className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailTarget({
                                kind: "ACTIVITY",
                                record,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:underline dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 cursor-pointer"
                          >
                            {record.activityCode}
                          </button>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.shortLabel}
                          </span>
                        </div>

                        <TableActionMenu
                          label={`Actions for ${record.activityCode}`}
                          items={buildActivityMenuItems(record)}
                        />
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {record.title}
                      </h3>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAF9] px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          {formatCycleDate(record.activityDate)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          {record.recordedByName}
                        </span>
                      </div>

                      {!isCompleted && confirming ? (
                        <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => void handleConfirmDelete(record)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                          >
                            {deleting ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>Confirm Delete</span>
                          </button>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
                <TablePagination
                  currentPage={paginated.currentPage}
                  totalPages={paginated.totalPages}
                  totalRecords={paginated.totalRecords}
                  startIndex={paginated.startIndex}
                  endIndex={paginated.endIndex}
                  onPageChange={setPage}
                />
              </div>
            </div>
          </>
        )}

        <DailyActivityDrawer
          open={drawerOpen}
          cycleId={cycleId}
          cycleCode={cycleCode}
          cropName={cropName}
          plantingDateIso={plantingDateIso}
          editingActivity={editingActivity}
          onClose={() => {
            setDrawerOpen(false);
            setEditingActivity(null);
          }}
          onSaved={handleSaved}
        />

        <RecordDetailDrawer
          target={detailTarget}
          onClose={() => setDetailTarget(null)}
          onEdit={
            detailTarget?.kind === "ACTIVITY" && !isCompleted
              ? () => {
                  const targetRecord = detailTarget.record;
                  setDetailTarget(null);
                  handleOpenEdit(targetRecord);
                }
              : undefined
          }
        />
      </div>

      <DailyActivitiesPrintDocument
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        cycleCode={cycleCode}
        cropName={cropName}
        cycleStatus={cycleStatus}
        plantingDateIso={plantingDateIso}
        preparedByText={preparedByText}
        period={exportPeriod}
        activities={activities}
      />
    </>
  );
}
