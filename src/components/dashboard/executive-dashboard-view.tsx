"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  FileSpreadsheet,
  Flag,
  Loader2,
  Package,
  Receipt,
  Sprout,
  TrendingDown,
  TrendingUp,
  Users,
  Warehouse,
  Wheat,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { shiftMonth } from "@/lib/crop-routine-constants";
import type {
  DashboardActivityType,
  DashboardGreenhouseMatrixItem,
  DashboardOverviewData,
  DashboardTodayRoutineStatus,
} from "@/lib/dashboard-overview-constants";
import {
  formatHarvestKg,
  getHarvestQualityMeta,
} from "@/lib/harvests-constants";
import { formatLkr, roundCurrency } from "@/lib/sales-constants";
import { GREENHOUSE_STATUS_BADGE_CLASSES } from "@/lib/sri-lanka-locations";
import { PageHeroBanner } from "@/components/ui/page-hero-banner";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import {
  DEFAULT_PAGE_SIZE,
  TablePagination,
  paginateRecords,
} from "@/components/ui/table-pagination";

interface ExecutiveDashboardViewProps {
  portal: "owner" | "manager";
  initialData: DashboardOverviewData;
  user: {
    name?: string | null;
    email?: string | null;
    userCode: string;
    role: Role;
    assignedGreenhouses: string[];
  };
}

const ROUTINE_STATUS_BADGES: Record<
  DashboardTodayRoutineStatus,
  { label: string; className: string }
> = {
  COMPLETED: {
    label: "Completed",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  SUBSTITUTED: {
    label: "Substituted",
    className:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  SKIPPED: {
    label: "Skipped",
    className:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
  PENDING: {
    label: "Pending",
    className:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

const ACTIVITY_META: Record<
  DashboardActivityType,
  {
    label: string;
    badgeClass: string;
    iconWrapClass: string;
    icon: typeof DollarSign;
  }
> = {
  SALE: {
    label: "Sale",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    iconWrapClass:
      "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-800",
    icon: DollarSign,
  },
  HARVEST: {
    label: "Harvest",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    iconWrapClass:
      "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-400 dark:ring-sky-800",
    icon: Wheat,
  },
  EXPENSE: {
    label: "Expense",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    iconWrapClass:
      "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-800",
    icon: Receipt,
  },
  DISPOSAL: {
    label: "Adjustment",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    iconWrapClass:
      "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-400 dark:ring-rose-800",
    icon: Package,
  },
  CYCLE_COMPLETED: {
    label: "Cycle Closed",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
    iconWrapClass:
      "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
    icon: Flag,
  },
};

const ACTIVITY_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Colombo",
});

function formatActivityTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return ACTIVITY_TIME_FORMATTER.format(dt);
}

export function ExecutiveDashboardView({
  portal,
  initialData,
  user,
}: ExecutiveDashboardViewProps) {
  const router = useRouter();
  const [data, setData] = useState<DashboardOverviewData>(initialData);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [matrixPageState, setMatrixPageState] = useState({
    page: 1,
    key: initialData.month,
  });

  const isOwnerPortal = portal === "owner";
  const greenhousesPath = isOwnerPortal
    ? "/owner/greenhouses"
    : "/manager/greenhouses";

  const firstName =
    user.name?.trim().split(/\s+/)[0] ||
    (isOwnerPortal ? "Owner" : "Manager");
  const roleLabel =
    user.role === "OWNER_ADMIN" ? "Owner Admin" : "Farm Manager";
  const hasGlobalScope =
    user.role === "OWNER_ADMIN" || user.assignedGreenhouses.includes("ALL");

  const activeMatrixPage =
    matrixPageState.key === data.month ? matrixPageState.page : 1;
  const paginatedMatrix = useMemo(
    () =>
      paginateRecords(
        data.greenhouseMatrix,
        activeMatrixPage,
        DEFAULT_PAGE_SIZE
      ),
    [data.greenhouseMatrix, activeMatrixPage]
  );

  async function handleSelectMonth(targetMonth: string) {
    if (loadingMonth || targetMonth === data.month) return;
    setLoadingMonth(true);
    try {
      const response = await fetch(
        `/api/dashboard/overview?month=${encodeURIComponent(targetMonth)}&portal=${portal}`,
        {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        }
      );

      const payload = (await response.json().catch(() => null)) as
        | (DashboardOverviewData & { error?: string })
        | null;

      if (!response.ok || !payload || !payload.kpis) {
        toast.error(payload?.error || "Unable to load selected month metrics.");
        return;
      }

      setData(payload);
      setMatrixPageState({ page: 1, key: payload.month });
    } catch {
      toast.error("Network error while loading monthly dashboard metrics.");
    } finally {
      setLoadingMonth(false);
    }
  }

  function buildMatrixMenuItems(
    row: DashboardGreenhouseMatrixItem
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "open-gh",
        label: "Open Greenhouse",
        icon: Warehouse,
        onClick: () => router.push(row.greenhouseHref),
      },
    ];

    if (row.activeCycleHref && row.activeCycle) {
      items.push({
        key: "open-cycle",
        label: `Open ${row.activeCycle.cycleCode}`,
        icon: Sprout,
        tone: "emerald",
        onClick: () => router.push(row.activeCycleHref!),
      });
    }

    items.push({
      key: "monthly-audit",
      label: "Monthly Audit Report",
      icon: FileSpreadsheet,
      onClick: () => router.push(row.auditReportHref),
    });

    return items;
  }

  const { kpis } = data;
  const isProfitable = roundCurrency(kpis.netProfitLoss) >= 0;

  const routineCompletedOrSub = data.todaysRoutines.filter(
    (r) => r.status === "COMPLETED" || r.status === "SUBSTITUTED"
  ).length;
  const routineStrictCompleted = data.todaysRoutines.filter(
    (r) => r.status === "COMPLETED"
  ).length;
  const routinePendingCount = data.todaysRoutines.filter(
    (r) => r.status === "PENDING"
  ).length;
  const routineTotal = data.todaysRoutines.length;
  const routineProgressPct =
    routineTotal > 0
      ? Math.round((routineCompletedOrSub / routineTotal) * 100)
      : 0;

  const prevMonth = shiftMonth(data.month, -1);
  const nextMonth = shiftMonth(data.month, 1);
  const isAtCurrentOrFuture = data.month >= data.currentMonth;

  return (
    <div className="space-y-4">
      {/* Executive Hero Header & Month Navigator */}
      <PageHeroBanner
        eyebrow={
          isOwnerPortal
            ? "EXECUTIVE COMMAND DASHBOARD • OWNER SUITE"
            : "EXECUTIVE COMMAND DASHBOARD • FARM OPERATIONS"
        }
        title={`Welcome back, ${firstName}`}
        description={
          isOwnerPortal
            ? "Live estate-wide revenue, direct crop & overhead expenses, daily routine compliance, and harvest inventory readiness."
            : "Live revenue, expenses, today's greenhouse routines, and ready-to-sell harvest batches across your assigned facilities."
        }
        actions={
          <>
            <Link
              href={greenhousesPath}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Warehouse className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Greenhouse Registry</span>
            </Link>

            {isOwnerPortal && user.role === "OWNER_ADMIN" ? (
              <Link
                href="/owner/staff"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-emerald-900/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-emerald-900/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Manage Staff &amp; Users</span>
              </Link>
            ) : null}
          </>
        }
        rightSlot={
          <div className="rounded-xl border border-white/20 bg-emerald-950/45 p-4 text-white backdrop-blur-md sm:min-w-[270px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-full border border-emerald-300/40 bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                {roleLabel}
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-200">
                {user.userCode}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {hasGlobalScope ? (
                <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Scope: All Greenhouses
                </span>
              ) : (
                user.assignedGreenhouses.map((code) => (
                  <span
                    key={code}
                    className="inline-flex rounded-full border border-white/20 bg-white/15 px-2 py-0.5 font-mono text-[11px] font-medium text-white"
                  >
                    {code}
                  </span>
                ))
              )}
            </div>

            {/* Compact Month Navigator */}
            <div className="mt-3 flex items-center justify-between gap-1 rounded-xl border border-white/20 bg-white/10 p-1">
              <button
                type="button"
                disabled={loadingMonth}
                onClick={() => void handleSelectMonth(prevMonth)}
                aria-label="Previous month"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex min-w-0 items-center gap-1.5 px-2 text-xs font-bold text-white">
                {loadingMonth ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-emerald-200"
                    aria-hidden="true"
                  />
                ) : (
                  <Calendar
                    className="h-3.5 w-3.5 text-emerald-200"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{data.monthLabel}</span>
              </div>

              <button
                type="button"
                disabled={loadingMonth || isAtCurrentOrFuture}
                onClick={() => void handleSelectMonth(nextMonth)}
                aria-label="Next month"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        }
      />

      {/* 4-Card Frosted Glass KPI Strip */}
      <section
        aria-label="Executive monthly KPIs"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* KPI 1: Monthly Net Revenue */}
        <article className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Net Revenue
              </p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                {formatLkr(kpis.netRevenue)}
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-800">
              <DollarSign className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Gross {formatLkr(kpis.grossSales)} · {formatHarvestKg(kpis.soldKg)}{" "}
            ({kpis.salesCount} {kpis.salesCount === 1 ? "sale" : "sales"})
          </p>
        </article>

        {/* KPI 2: Monthly Total Expenses */}
        <article className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Total Expenses
              </p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                {formatLkr(kpis.totalExpenses)}
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-800">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Direct {formatLkr(kpis.directCropExpenses)} · Overhead{" "}
            {formatLkr(kpis.generalOverheadExpenses)}
          </p>
        </article>

        {/* KPI 3: Monthly Net Profit / Loss */}
        <article
          className={`min-w-0 rounded-2xl border p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:shadow-none ${
            isProfitable
              ? "border-emerald-300/80 bg-emerald-50/80 dark:border-emerald-800/70 dark:bg-emerald-950/45"
              : "border-rose-300/80 bg-rose-50/80 dark:border-rose-800/70 dark:bg-rose-950/45"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  isProfitable
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-rose-700 dark:text-rose-300"
                }`}
              >
                Monthly Net Profit / Loss
              </p>
              <p
                className={`mt-1.5 text-xl font-extrabold tracking-tight tabular-nums ${
                  isProfitable
                    ? "text-emerald-900 dark:text-emerald-100"
                    : "text-rose-900 dark:text-rose-100"
                }`}
              >
                {formatLkr(kpis.netProfitLoss)}
              </p>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                isProfitable
                  ? "border-emerald-300 bg-white/80 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
                  : "border-rose-300 bg-white/80 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200"
              }`}
            >
              {isProfitable ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              {kpis.profitMarginPct !== null
                ? `${kpis.profitMarginPct.toFixed(1)}%`
                : "0.0%"}
            </span>
          </div>
          <p
            className={`mt-2 truncate text-xs font-medium ${
              isProfitable
                ? "text-emerald-800/85 dark:text-emerald-300/90"
                : "text-rose-800/85 dark:text-rose-300/90"
            }`}
          >
            Net margin after direct &amp; overhead spend
          </p>
        </article>

        {/* KPI 4: Active Cycles & Available Stock */}
        <article className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Cycles &amp; Stock
              </p>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                {formatHarvestKg(kpis.totalAvailableStockKg)}
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70 dark:bg-teal-950/60 dark:text-teal-400 dark:ring-teal-800">
              <Sprout className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <strong className="text-emerald-700 dark:text-emerald-400">
              {kpis.activeCyclesCount}
            </strong>{" "}
            active {kpis.activeCyclesCount === 1 ? "cycle" : "cycles"} across{" "}
            {kpis.totalGreenhousesCount}{" "}
            {kpis.totalGreenhousesCount === 1 ? "greenhouse" : "greenhouses"}
          </p>
        </article>
      </section>

      {/* Action Center Grid (2 Columns on Desktop) */}
      <section
        aria-label="Operational action center"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Left Card: Today's Routine Schedule */}
        <article className="flex min-w-0 flex-col rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Today&apos;s Routine Schedule
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {formatCycleDate(`${data.todayStr}T00:00:00.000Z`)} ·{" "}
                {routinePendingCount} pending check-in
                {routinePendingCount === 1 ? "" : "s"}
              </p>
            </div>

            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              {routineCompletedOrSub} / {routineTotal} Logged
            </span>
          </div>

          {/* Progress Bar */}
          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Daily completion progress</span>
              <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {routineProgressPct}% ({routineStrictCompleted} exact)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                style={{ width: `${routineProgressPct}%` }}
              />
            </div>
          </div>

          {/* Active Cycle Routine List */}
          <div className="mt-3.5 flex-1 space-y-2">
            {data.todaysRoutines.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAF9] px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                No active crop cycles running today. Start a crop cycle inside a
                greenhouse to enable daily routines.
              </div>
            ) : (
              data.todaysRoutines.map((item) => {
                const badge = ROUTINE_STATUS_BADGES[item.status];
                return (
                  <div
                    key={item.cycleId}
                    className="flex flex-col gap-2.5 rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex rounded border border-emerald-950/[0.08] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
                          {item.greenhouseCode}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {item.cycleCode}
                        </span>
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.cropName}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">
                        {item.scheduledInputSummary}
                      </p>
                    </div>

                    <Link
                      href={item.href}
                      className={`inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.status === "PENDING"
                          ? "bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700"
                          : "border border-emerald-950/[0.1] bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span>
                        {item.status === "PENDING" ? "Log Routine" : "Open"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                );
              })
            )}
          </div>

          {/* Skipped Routine Alerts Callout */}
          {data.recentSkippedAlerts.count > 0 ? (
            <div className="mt-3 rounded-xl border border-rose-200/80 bg-rose-50/80 px-3.5 py-2.5 text-xs dark:border-rose-800/70 dark:bg-rose-950/45">
              <div className="flex items-center justify-between gap-2 font-semibold text-rose-800 dark:text-rose-200">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {data.recentSkippedAlerts.count} skipped routine log
                  {data.recentSkippedAlerts.count === 1 ? "" : "s"} in{" "}
                  {data.monthLabel}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {data.recentSkippedAlerts.items.map((alert) => (
                  <Link
                    key={alert.id}
                    href={alert.href}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white/90 px-2 py-1 text-[11px] font-medium text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900/90 dark:text-rose-200 dark:hover:bg-rose-900/60"
                  >
                    <span className="font-mono font-bold">
                      {alert.greenhouseCode}
                    </span>
                    <span>
                      {alert.logDate.slice(5)} ·{" "}
                      {alert.skippedInputs.join(", ")}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </article>

        {/* Right Card: Available Stock Ready for Sale */}
        <article className="flex min-w-0 flex-col rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Wheat
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Available Stock Ready for Sale
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Unsold harvest lots in active crop cycles
              </p>
            </div>

            <span className="inline-flex rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 tabular-nums dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
              {formatHarvestKg(kpis.totalAvailableStockKg)} Total
            </span>
          </div>

          <div className="mt-3.5 flex-1 space-y-2">
            {data.unsoldStockBatches.length === 0 ? (
              <div className="flex h-full min-h-[140px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAF9] px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-800/50">
                <CheckCircle2
                  className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  All harvested lots reconciled
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  No unsold active harvest batches awaiting dispatch.
                </p>
              </div>
            ) : (
              data.unsoldStockBatches.map((batch) => {
                const gradeMeta = getHarvestQualityMeta(batch.qualityGrade);
                return (
                  <div
                    key={batch.harvestId}
                    className="flex flex-col gap-2.5 rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex rounded border border-emerald-950/[0.08] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
                          {batch.harvestCode}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                        >
                          {gradeMeta.label}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {batch.greenhouseCode}
                        </span>
                      </div>

                      <p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {batch.cropName} ·{" "}
                        <span className="font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                          {formatHarvestKg(batch.availableQuantity)} available
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        Harvested {formatCycleDate(batch.harvestDate)} (
                        {formatHarvestKg(batch.harvestQuantity)} total)
                      </p>
                    </div>

                    <Link
                      href={batch.recordSaleHref}
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700"
                    >
                      <span>Record Sale</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </article>
      </section>

      {/* Greenhouse & Active Cycle Performance Matrix */}
      <section
        aria-label="Greenhouse performance comparison"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Greenhouse Performance Matrix ({data.monthLabel})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monthly yield, revenue, combined expenses, net profit/loss, and
              active cycle routine adherence.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {data.greenhouseMatrix.length}{" "}
            {data.greenhouseMatrix.length === 1 ? "greenhouse" : "greenhouses"}
          </span>
        </div>

        {data.greenhouseMatrix.length === 0 ? (
          <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No greenhouses in your scope yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Register or assign a greenhouse to view portfolio financial and
              operational metrics.
            </p>
            <Link
              href={greenhousesPath}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Go to Greenhouse Registry →
            </Link>
          </div>
        ) : (
          <>
            {/* Desktop Table (1024px+) */}
            <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th scope="col" className="px-3.5 py-2.5">
                      Greenhouse
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Active Crop Cycle
                    </th>
                    <th scope="col" className="px-3.5 py-2.5">
                      Routine Adherence
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Harvested
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Net Revenue
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Total Expenses
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Month Net P&amp;L
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {paginatedMatrix.items.map((row) => {
                    const rowPositive = roundCurrency(row.monthNetProfitLoss) >= 0;
                    return (
                      <tr
                        key={row.greenhouseId}
                        className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/50"
                      >
                        <td className="px-3.5 py-3 align-middle">
                          <div className="flex items-center gap-2">
                            <Link
                              href={row.greenhouseHref}
                              className="inline-flex shrink-0 rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300"
                            >
                              {row.code}
                            </Link>
                            <div className="min-w-0">
                              <Link
                                href={row.greenhouseHref}
                                className="block max-w-[170px] truncate font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-300"
                              >
                                {row.name}
                              </Link>
                              <span
                                className={`mt-0.5 inline-flex rounded-full border px-1.5 py-0 text-[10px] font-semibold ${
                                  GREENHOUSE_STATUS_BADGE_CLASSES[row.status] ??
                                  GREENHOUSE_STATUS_BADGE_CLASSES.INACTIVE
                                }`}
                              >
                                {row.status}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="px-3.5 py-3 align-middle">
                          {row.activeCycle && row.activeCycleHref ? (
                            <Link
                              href={row.activeCycleHref}
                              className="group block max-w-[180px]"
                            >
                              <p className="truncate font-semibold text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">
                                {row.activeCycle.cycleCode} ·{" "}
                                {row.activeCycle.cropName}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                Day {row.activeCycle.daysElapsed} · Planted{" "}
                                {formatCycleDate(row.activeCycle.plantingDate)}
                              </p>
                            </Link>
                          ) : (
                            <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              Idle / Ready
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 align-middle">
                          {row.activeCycle ? (
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                <div
                                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                                  style={{
                                    width: `${row.activeCycle.routineCompletionRatePct}%`,
                                  }}
                                />
                              </div>
                              <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                                {row.activeCycle.routineCompletionRatePct}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {formatHarvestKg(row.monthHarvestedKg)}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {formatLkr(row.monthNetRevenue)}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle tabular-nums">
                          <p className="font-semibold text-slate-700 dark:text-slate-200">
                            {formatLkr(row.monthTotalExpenses)}
                          </p>
                          {row.monthOverheadExpenses > 0 ? (
                            <p className="text-[10px] text-slate-400 dark:text-slate-500">
                              Ovr {formatLkr(row.monthOverheadExpenses)}
                            </p>
                          ) : null}
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle tabular-nums">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              rowPositive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                            }`}
                          >
                            {formatLkr(row.monthNetProfitLoss)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-3.5 py-3 text-right align-middle">
                          <TableActionMenu
                            label={`Actions for ${row.code}`}
                            items={buildMatrixMenuItems(row)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <TablePagination
                currentPage={paginatedMatrix.currentPage}
                totalPages={paginatedMatrix.totalPages}
                totalRecords={paginatedMatrix.totalRecords}
                startIndex={paginatedMatrix.startIndex}
                endIndex={paginatedMatrix.endIndex}
                onPageChange={(page) =>
                  setMatrixPageState({ page, key: data.month })
                }
              />
            </div>

            {/* Mobile & Tablet Cards (360px+ to 1023px) */}
            <div className="space-y-3 lg:hidden">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {paginatedMatrix.items.map((row) => {
                  const rowPositive = roundCurrency(row.monthNetProfitLoss) >= 0;
                  return (
                    <article
                      key={row.greenhouseId}
                      className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={row.greenhouseHref}
                              className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300"
                            >
                              {row.code}
                            </Link>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                GREENHOUSE_STATUS_BADGE_CLASSES[row.status] ??
                                GREENHOUSE_STATUS_BADGE_CLASSES.INACTIVE
                              }`}
                            >
                              {row.status}
                            </span>
                          </div>
                          <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {row.name}
                          </h3>
                        </div>

                        <TableActionMenu
                          label={`Actions for ${row.code}`}
                          items={buildMatrixMenuItems(row)}
                        />
                      </div>

                      <div className="mt-2.5 rounded-xl bg-[#F8FAF9] px-3 py-2 text-xs dark:bg-slate-800/60">
                        {row.activeCycle ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                              {row.activeCycle.cycleCode} ·{" "}
                              {row.activeCycle.cropName} (Day{" "}
                              {row.activeCycle.daysElapsed})
                            </span>
                            <span className="shrink-0 font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                              {row.activeCycle.routineCompletionRatePct}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            No active crop cycle (Idle / Ready)
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                            Harvested
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatHarvestKg(row.monthHarvestedKg)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                            Net Revenue
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatLkr(row.monthNetRevenue)}
                          </span>
                        </div>
                        <div className="rounded-xl border border-emerald-950/[0.06] bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                          <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                            Expenses
                          </span>
                          <span className="font-bold text-slate-800 tabular-nums dark:text-slate-200">
                            {formatLkr(row.monthTotalExpenses)}
                          </span>
                        </div>
                        <div
                          className={`rounded-xl border px-2.5 py-2 ${
                            rowPositive
                              ? "border-emerald-200 bg-emerald-50/75 dark:border-emerald-800/70 dark:bg-emerald-950/45"
                              : "border-rose-200 bg-rose-50/75 dark:border-rose-800/70 dark:bg-rose-950/45"
                          }`}
                        >
                          <span
                            className={`block text-[10px] uppercase tracking-wider ${
                              rowPositive
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            Net P&amp;L
                          </span>
                          <span
                            className={`font-extrabold tabular-nums ${
                              rowPositive
                                ? "text-emerald-900 dark:text-emerald-100"
                                : "text-rose-900 dark:text-rose-100"
                            }`}
                          >
                            {formatLkr(row.monthNetProfitLoss)}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
                <TablePagination
                  currentPage={paginatedMatrix.currentPage}
                  totalPages={paginatedMatrix.totalPages}
                  totalRecords={paginatedMatrix.totalRecords}
                  startIndex={paginatedMatrix.startIndex}
                  endIndex={paginatedMatrix.endIndex}
                  onPageChange={(page) =>
                    setMatrixPageState({ page, key: data.month })
                  }
                />
              </div>
            </div>
          </>
        )}
      </section>

      {/* Recent Operations Activity Feed */}
      <section
        aria-label="Recent operations activity feed"
        className="rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Activity
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Recent Operations Feed
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Latest {data.recentActivity.length} transactions &amp; milestones
          </span>
        </div>

        {data.recentActivity.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No harvests, sales, expenses, or cycle closures recorded yet.
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {data.recentActivity.map((item) => {
              const meta = ACTIVITY_META[item.type];
              const Icon = meta.icon;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="group flex flex-col gap-2 py-3 transition-colors hover:bg-[#F8FAF9]/80 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:justify-between sm:rounded-xl sm:px-2.5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconWrapClass}`}
                        aria-hidden="true"
                      >
                        <Icon className="h-4 w-4" />
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex rounded border border-emerald-950/[0.08] bg-[#F8FAF9] px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                            {item.code}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {item.greenhouseCode}
                          </span>
                        </div>

                        <p className="mt-1 truncate text-xs font-bold text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-300">
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.subtitle} ·{" "}
                          {formatCycleDate(item.eventDate)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 pl-12 sm:flex-col sm:items-end sm:pl-0">
                      {item.amountLkr !== null ? (
                        <span
                          className={`text-xs font-extrabold tabular-nums ${
                            item.type === "SALE"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {item.type === "EXPENSE" ? "-" : "+"}
                          {formatLkr(item.amountLkr)}
                        </span>
                      ) : item.quantityKg !== null ? (
                        <span className="text-xs font-bold text-slate-800 tabular-nums dark:text-slate-200">
                          {formatHarvestKg(item.quantityKg)}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Completed
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatActivityTimestamp(item.timestamp)}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
