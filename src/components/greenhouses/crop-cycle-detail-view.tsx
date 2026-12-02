"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BadgePercent,
  Calendar,
  Camera,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileDown,
  Flag,
  Layers,
  Lock,
  Receipt,
  Sprout,
  Wheat,
  Wrench,
} from "lucide-react";
import {
  CROP_CYCLE_STATUS_BADGE_CLASSES,
  FACILITY_OPTIONS,
  formatCycleDate,
  getCompletionReasonMeta,
  getFacilityLabel,
  getGrowingSystemLabel,
  type CycleCompletionSnapshot,
  type SerializedCropCycleWithGreenhouse,
} from "@/lib/crop-cycles-constants";
import { computeCycleCompletionSnapshotFromRecords } from "@/lib/crop-cycle-completion-shared";
import {
  formatAreaMetric,
  formatLocationSummary,
  getGreenhouseTypeLabel,
} from "@/lib/sri-lanka-locations";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import type { SerializedCropProgress } from "@/lib/crop-progress-constants";
import type {
  SerializedCropDailyLog,
  SerializedCropWeeklyTemplate,
} from "@/lib/crop-routine-constants";
import type { SerializedExpense } from "@/lib/expenses-constants";
import type { SerializedDailyActivity } from "@/lib/daily-activities-constants";
import {
  roundHarvestKg,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";
import {
  sortProfitPayoutsDescending,
  type ProfitPayoutManagerOption,
  type SerializedProfitPayout,
} from "@/lib/profit-payouts-constants";
import {
  computeSalesSummary,
  formatLkr,
  roundCurrency,
  type HarvestStockItem,
  type SerializedSale,
} from "@/lib/sales-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import {
  buildCycleMonthOptions,
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  resolveDefaultSelectedMonth,
} from "@/lib/crop-routine-constants";
import { computeExpenseSummary } from "@/lib/expenses-constants";
import { triggerPrintAfterRender } from "@/components/reports/export-pdf-popover";
import { dispatchNavContextRefresh } from "@/components/layout/greenhouse-left-sidebar";
import { FinalCycleReportPrintDocument } from "@/components/reports/final-cycle-print-document";
import { PageHeroBanner } from "@/components/ui/page-hero-banner";
import { CompleteCycleDrawer } from "./complete-cycle-drawer";
import { CropDailyActivitiesView } from "./crop-daily-activities-view";
import { CropExpensesView } from "./crop-expenses-view";
import { CropHarvestsView } from "./crop-harvests-view";
import { CropProgressGallery } from "./crop-progress-gallery";
import { CropRoutineCalendar } from "./crop-routine-calendar";
import { CropSalesView } from "./crop-sales-view";
import { ProfitPayoutsSection } from "./profit-payouts-section";
import type { PendingHarvestEdit } from "./harvest-drawer";

type WorkspaceTabKey =
  | "overview"
  | "gallery"
  | "schedule"
  | "activities"
  | "harvests"
  | "sales"
  | "expenses"
  | "profit-sharing";

const WORKSPACE_TABS: readonly {
  key: WorkspaceTabKey;
  label: string;
  description: string;
  icon: typeof Sprout;
}[] = [
  {
    key: "overview",
    label: "Overview",
    description:
      "Crop details, growing system configuration, and active greenhouse equipment.",
    icon: Sprout,
  },
  {
    key: "gallery",
    label: "Progress Gallery",
    description:
      "Upload dated crop growth photos, canopy checks, and visual inspection logs.",
    icon: Camera,
  },
  {
    key: "schedule",
    label: "Routine Calendar",
    description:
      "Track daily fertilizer, nutrient, fungicide, and insecticide routines across the month.",
    icon: CalendarClock,
  },
  {
    key: "activities",
    label: "Daily Activities",
    description:
      "Log day-to-day watering, pruning, weeding, trellising, scouting, and sanitation work.",
    icon: ClipboardList,
  },
  {
    key: "harvests",
    label: "Harvests",
    description:
      "Record graded harvest lots, yield weights, and quality classifications.",
    icon: Wheat,
  },
  {
    key: "sales",
    label: "Sales",
    description:
      "Track buyer dispatches, wholesale invoices, and realized crop revenue.",
    icon: DollarSign,
  },
  {
    key: "expenses",
    label: "Expenses",
    description:
      "Log seed/nursery costs, nutrients, labor, and utility allocations for margin tracking.",
    icon: Receipt,
  },
  {
    key: "profit-sharing",
    label: "Profit Sharing",
    description:
      "Record equal or custom profit split payouts between assigned managers.",
    icon: BadgePercent,
  },
];

const FACILITY_CATEGORY_MAP: Record<string, string> = Object.fromEntries(
  FACILITY_OPTIONS.map((opt) => [opt.value, opt.category])
);

interface CropCycleDetailViewProps {
  cycle: SerializedCropCycleWithGreenhouse;
  initialProgressRecords: SerializedCropProgress[];
  initialRoutineMonth: string;
  initialWeeklyTemplates: SerializedCropWeeklyTemplate[];
  initialDailyLogs: SerializedCropDailyLog[];
  initialHarvests: SerializedHarvest[];
  initialDisposals: SerializedHarvestDisposal[];
  initialSales: SerializedSale[];
  initialExpenses: SerializedExpense[];
  initialActivities?: SerializedDailyActivity[];
  initialProfitPayouts?: SerializedProfitPayout[];
  payoutManagers?: ProfitPayoutManagerOption[];
  initialCompletionSnapshot: CycleCompletionSnapshot;
  initialTab?: WorkspaceTabKey;
  currentUser: {
    id: string;
    userCode?: string;
    name: string;
    role: Role;
  };
  basePath: "/owner/greenhouses" | "/manager/greenhouses";
}

function sortHarvestsDescending(
  items: readonly SerializedHarvest[]
): SerializedHarvest[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.harvestDate).getTime() - new Date(a.harvestDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function sortSalesDescending(
  items: readonly SerializedSale[]
): SerializedSale[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.saleDate).getTime() - new Date(a.saleDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function sortDisposalsDescending(
  items: readonly SerializedHarvestDisposal[]
): SerializedHarvestDisposal[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.disposalDate).getTime() - new Date(a.disposalDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function sortExpensesDescending(
  items: readonly SerializedExpense[]
): SerializedExpense[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function sortActivitiesDescending(
  items: readonly SerializedDailyActivity[]
): SerializedDailyActivity[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.activityDate).getTime() - new Date(a.activityDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function reconcileHarvestsWithAllocations(
  harvestList: readonly SerializedHarvest[],
  salesList: readonly SerializedSale[],
  disposalsList: readonly SerializedHarvestDisposal[]
): SerializedHarvest[] {
  const soldByHarvest = new Map<string, number>();
  for (const s of salesList) {
    soldByHarvest.set(
      s.harvestId,
      (soldByHarvest.get(s.harvestId) ?? 0) + s.soldQuantity
    );
  }

  const disposedByHarvest = new Map<string, number>();
  for (const d of disposalsList) {
    disposedByHarvest.set(
      d.harvestId,
      (disposedByHarvest.get(d.harvestId) ?? 0) + d.quantity
    );
  }

  return sortHarvestsDescending(
    harvestList.map((h) => {
      const sold = roundHarvestKg(soldByHarvest.get(h.id) ?? 0);
      const disposed = roundHarvestKg(disposedByHarvest.get(h.id) ?? 0);
      return {
        ...h,
        soldQuantity: sold,
        disposedQuantity: disposed,
        remainingQuantity: Math.max(
          0,
          roundHarvestKg(h.harvestQuantity - sold - disposed)
        ),
      };
    })
  );
}

function normalizeCycleTab(raw: string | null): WorkspaceTabKey | null {
  if (!raw) return null;
  const val = raw.trim().toLowerCase();
  if (val === "progress" || val === "gallery") return "gallery";
  if (val === "routine" || val === "schedule") return "schedule";
  if (val === "activities") return "activities";
  if (val === "harvests") return "harvests";
  if (val === "sales") return "sales";
  if (val === "expenses") return "expenses";
  if (
    val === "profit-sharing" ||
    val === "profit_sharing" ||
    val === "profits" ||
    val === "payouts"
  ) {
    return "profit-sharing";
  }
  if (val === "overview") return "overview";
  return null;
}

function toCanonicalCycleTabParam(
  tab: WorkspaceTabKey
):
  | "overview"
  | "progress"
  | "routine"
  | "activities"
  | "harvests"
  | "sales"
  | "expenses"
  | "profit-sharing" {
  if (tab === "gallery") return "progress";
  if (tab === "schedule") return "routine";
  return tab;
}

export function CropCycleDetailView({
  cycle: initialCycle,
  initialProgressRecords,
  initialRoutineMonth,
  initialWeeklyTemplates,
  initialDailyLogs,
  initialHarvests,
  initialDisposals,
  initialSales,
  initialExpenses,
  initialActivities = [],
  initialProfitPayouts = [],
  payoutManagers = [],
  initialCompletionSnapshot,
  initialTab = "overview",
  currentUser,
  basePath,
}: CropCycleDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [cycle, setCycle] =
    useState<SerializedCropCycleWithGreenhouse>(initialCycle);
  const [finalSnapshotOverride, setFinalSnapshotOverride] =
    useState<CycleCompletionSnapshot | null>(null);
  const [completeDrawerOpen, setCompleteDrawerOpen] = useState(false);
  const [printFinalReportActive, setPrintFinalReportActive] = useState(false);

  const urlTabRaw = searchParams.get("tab");
  const normalizedUrlTab = normalizeCycleTab(urlTabRaw);
  const [tabOverride, setTabOverride] = useState<{
    tab: WorkspaceTabKey;
    urlKey: string;
  }>({ tab: normalizedUrlTab ?? initialTab, urlKey: urlTabRaw ?? "" });
  const activeTab: WorkspaceTabKey =
    (urlTabRaw ?? "") !== tabOverride.urlKey
      ? (normalizedUrlTab ?? initialTab)
      : tabOverride.tab;

  function handleSelectTab(nextTab: WorkspaceTabKey) {
    const param = toCanonicalCycleTabParam(nextTab);
    setTabOverride({ tab: nextTab, urlKey: param });
    router.replace(`${pathname}?tab=${param}`, { scroll: false });
  }
  const [progressCount, setProgressCount] = useState(
    initialProgressRecords.length
  );
  const [routineLoggedCount, setRoutineLoggedCount] = useState(
    initialDailyLogs.length
  );
  const [activities, setActivities] = useState<SerializedDailyActivity[]>(() =>
    sortActivitiesDescending(initialActivities)
  );
  const [harvests, setHarvests] =
    useState<SerializedHarvest[]>(initialHarvests);
  const [disposals, setDisposals] =
    useState<SerializedHarvestDisposal[]>(initialDisposals);
  const [sales, setSales] = useState<SerializedSale[]>(initialSales);
  const [expenses, setExpenses] = useState<SerializedExpense[]>(() =>
    sortExpensesDescending(initialExpenses)
  );
  const [profitPayouts, setProfitPayouts] = useState<SerializedProfitPayout[]>(
    () => sortProfitPayoutsDescending(initialProfitPayouts)
  );
  const [pendingHarvestEdit, setPendingHarvestEdit] =
    useState<PendingHarvestEdit | null>(null);
  const [salesHarvestFilterId, setSalesHarvestFilterId] = useState<
    string | null
  >(null);
  const [autoOpenHarvestId, setAutoOpenHarvestId] = useState<string | null>(
    null
  );

  const harvestStocks = useMemo<HarvestStockItem[]>(
    () =>
      harvests.map((h) => ({
        harvestId: h.id,
        harvestCode: h.harvestCode,
        harvestDate: h.harvestDate,
        cropName: h.cropName,
        qualityGrade: h.qualityGrade,
        harvestQuantity: h.harvestQuantity,
        soldQuantity: h.soldQuantity,
        remainingQuantity: h.remainingQuantity,
      })),
    [harvests]
  );

  function handleHarvestSaved(saved: SerializedHarvest) {
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(
        [saved, ...prev.filter((item) => item.id !== saved.id)],
        sales,
        disposals
      )
    );
    const updatedHarvestRef = {
      id: saved.id,
      harvestCode: saved.harvestCode,
      harvestDate: saved.harvestDate,
      qualityGrade: saved.qualityGrade,
      cropName: saved.cropName,
    };
    setSales((prev) =>
      prev.map((sale) =>
        sale.harvestId === saved.id
          ? { ...sale, harvest: updatedHarvestRef }
          : sale
      )
    );
    setDisposals((prev) =>
      prev.map((disposal) =>
        disposal.harvestId === saved.id
          ? { ...disposal, harvest: updatedHarvestRef }
          : disposal
      )
    );
  }

  function handleHarvestDeleted(deletedId: string) {
    setHarvests((prev) => prev.filter((item) => item.id !== deletedId));
    setDisposals((prev) => prev.filter((item) => item.harvestId !== deletedId));
  }

  function handleDisposalCreated(savedDisposal: SerializedHarvestDisposal) {
    const nextDisposals = sortDisposalsDescending([
      savedDisposal,
      ...disposals.filter((item) => item.id !== savedDisposal.id),
    ]);
    setDisposals(nextDisposals);
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(prev, sales, nextDisposals)
    );
  }

  function handleDisposalDeleted(deletedDisposal: SerializedHarvestDisposal) {
    const nextDisposals = disposals.filter(
      (item) => item.id !== deletedDisposal.id
    );
    setDisposals(nextDisposals);
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(prev, sales, nextDisposals)
    );
  }

  function handleStartAdjustSales(draft: PendingHarvestEdit) {
    setPendingHarvestEdit(draft);
    setSalesHarvestFilterId(draft.harvestId);
    handleSelectTab("sales");
  }

  function handleReturnToHarvestEdit() {
    if (!pendingHarvestEdit) return;
    setSalesHarvestFilterId(null);
    handleSelectTab("harvests");
    setAutoOpenHarvestId(pendingHarvestEdit.harvestId);
  }

  function handleCancelReturnFlow() {
    setPendingHarvestEdit(null);
    setSalesHarvestFilterId(null);
    setAutoOpenHarvestId(null);
  }

  function maybeAutoReturnAfterSaleAdjustment(
    nextSales: readonly SerializedSale[]
  ) {
    if (!pendingHarvestEdit) return;
    const updatedSoldTotal = roundHarvestKg(
      nextSales
        .filter((s) => s.harvestId === pendingHarvestEdit.harvestId)
        .reduce((sum, s) => sum + s.soldQuantity, 0)
    );
    const existingDisposedTotal = roundHarvestKg(
      disposals
        .filter((d) => d.harvestId === pendingHarvestEdit.harvestId)
        .reduce((sum, d) => sum + d.quantity, 0)
    );
    if (
      updatedSoldTotal + existingDisposedTotal <=
      pendingHarvestEdit.desiredQuantity + 0.001
    ) {
      toast.success(
        `Sales adjusted! Returning to ${pendingHarvestEdit.harvestCode}...`
      );
      setSalesHarvestFilterId(null);
      handleSelectTab("harvests");
      setAutoOpenHarvestId(pendingHarvestEdit.harvestId);
    }
  }

  function handleSaleCreated(savedSale: SerializedSale) {
    const nextSales = sortSalesDescending([
      savedSale,
      ...sales.filter((item) => item.id !== savedSale.id),
    ]);
    setSales(nextSales);
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(prev, nextSales, disposals)
    );
  }

  function handleSaleUpdated(updatedSale: SerializedSale) {
    const nextSales = sortSalesDescending(
      sales.map((item) => (item.id === updatedSale.id ? updatedSale : item))
    );
    setSales(nextSales);
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(prev, nextSales, disposals)
    );
    maybeAutoReturnAfterSaleAdjustment(nextSales);
  }

  function handleSaleDeleted(deletedSale: SerializedSale) {
    const nextSales = sales.filter((item) => item.id !== deletedSale.id);
    setSales(nextSales);
    setHarvests((prev) =>
      reconcileHarvestsWithAllocations(prev, nextSales, disposals)
    );
    maybeAutoReturnAfterSaleAdjustment(nextSales);
  }

  function handleExpenseCreated(savedExpense: SerializedExpense) {
    setExpenses((prev) =>
      sortExpensesDescending([
        savedExpense,
        ...prev.filter((item) => item.id !== savedExpense.id),
      ])
    );
  }

  function handleExpenseUpdated(updatedExpense: SerializedExpense) {
    setExpenses((prev) =>
      sortExpensesDescending(
        prev.map((item) =>
          item.id === updatedExpense.id ? updatedExpense : item
        )
      )
    );
  }

  function handleExpenseDeleted(deletedExpense: SerializedExpense) {
    setExpenses((prev) =>
      prev.filter((item) => item.id !== deletedExpense.id)
    );
  }

  function handleActivityCreated(savedActivity: SerializedDailyActivity) {
    setActivities((prev) =>
      sortActivitiesDescending([
        savedActivity,
        ...prev.filter((item) => item.id !== savedActivity.id),
      ])
    );
  }

  function handleActivityUpdated(updatedActivity: SerializedDailyActivity) {
    setActivities((prev) =>
      sortActivitiesDescending(
        prev.map((item) =>
          item.id === updatedActivity.id ? updatedActivity : item
        )
      )
    );
  }

  function handleActivityDeleted(deletedActivity: SerializedDailyActivity) {
    setActivities((prev) =>
      prev.filter((item) => item.id !== deletedActivity.id)
    );
  }

  function handleProfitPayoutCreated(created: SerializedProfitPayout) {
    setProfitPayouts((prev) =>
      sortProfitPayoutsDescending([
        created,
        ...prev.filter((item) => item.id !== created.id),
      ])
    );
    router.refresh();
  }

  function handleProfitPayoutDeleted(deleted: SerializedProfitPayout) {
    setProfitPayouts((prev) => prev.filter((item) => item.id !== deleted.id));
    router.refresh();
  }

  const growingSystemLabel = getGrowingSystemLabel(
    cycle.growingSystem,
    cycle.otherGrowingSystem
  );
  const location = formatLocationSummary(cycle.greenhouse);
  const growingAreaLabel = formatAreaMetric(
    cycle.greenhouse.growingArea,
    cycle.greenhouse.areaUnit
  );
  const preparedByText = currentUser.userCode
    ? `${currentUser.name} (${currentUser.userCode})`
    : currentUser.name;
  const isCompleted = cycle.status === "COMPLETED";
  const canCompleteCycle =
    !isCompleted &&
    (currentUser.role === "OWNER_ADMIN" || currentUser.role === "FARM_MANAGER");

  const todayStr = useMemo(() => getColomboTodayString(), []);
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const availableFinancialMonths = useMemo(
    () =>
      buildCycleMonthOptions(cycle.plantingDate, [
        ...expenses.map((e) => e.expenseDate),
        ...sales.map((s) => s.saleDate),
        ...profitPayouts.map((p) => p.payoutDate),
      ]),
    [cycle.plantingDate, expenses, sales, profitPayouts]
  );

  const initialFinancialMonth = useMemo(
    () =>
      resolveDefaultSelectedMonth({
        isCompleted: cycle.status === "COMPLETED",
        currentMonth,
        dateStrings: [
          ...expenses.map((e) => e.expenseDate),
          ...sales.map((s) => s.saleDate),
          ...profitPayouts.map((p) => p.payoutDate),
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [selectedFinancialMonth, setSelectedFinancialMonth] = useState<string>(
    initialFinancialMonth
  );
  const [lastPickedMonth, setLastPickedMonth] = useState<string>(() =>
    initialFinancialMonth !== "ALL"
      ? initialFinancialMonth
      : (availableFinancialMonths[0] ?? currentMonth)
  );

  function handleFinancialMonthChange(nextMonth: string) {
    setSelectedFinancialMonth(nextMonth);
    if (nextMonth !== "ALL") {
      setLastPickedMonth(nextMonth);
    }
  }

  const activeSpecificMonth =
    selectedFinancialMonth !== "ALL"
      ? selectedFinancialMonth
      : (lastPickedMonth || availableFinancialMonths[0] || currentMonth);

  const scopedProfitMetrics = useMemo(() => {
    const isAllTime = selectedFinancialMonth === "ALL";
    const scopedSales = isAllTime
      ? sales
      : sales.filter((s) => s.saleDate.slice(0, 7) === selectedFinancialMonth);
    const scopedExpenses = isAllTime
      ? expenses
      : expenses.filter(
          (e) => e.expenseDate.slice(0, 7) === selectedFinancialMonth
        );
    const scopedPayouts = isAllTime
      ? profitPayouts
      : profitPayouts.filter(
          (p) => p.payoutDate.slice(0, 7) === selectedFinancialMonth
        );

    const netRevenue = computeSalesSummary(scopedSales).totalNetRevenue;
    const totalExpenses = computeExpenseSummary(
      scopedExpenses,
      todayStr
    ).totalAmount;
    const netProfit = roundCurrency(netRevenue - totalExpenses);

    return {
      isAllTime,
      netProfit,
      payouts: scopedPayouts,
      monthLabel: isAllTime
        ? "Full Cycle (All Time)"
        : formatMonthHeading(selectedFinancialMonth),
    };
  }, [selectedFinancialMonth, sales, expenses, profitPayouts, todayStr]);

  const liveSnapshot = useMemo<CycleCompletionSnapshot>(() => {
    if (finalSnapshotOverride) {
      return finalSnapshotOverride;
    }

    const baseEndIso =
      cycle.completedAt ?? cycle.actualEndDate ?? `${todayStr}T00:00:00.000Z`;
    const computed = computeCycleCompletionSnapshotFromRecords({
      plantingDateIso: cycle.plantingDate,
      endDateIso: baseEndIso,
      harvests,
      disposals,
      sales,
      expenses,
      dailyLogs: initialDailyLogs,
      progressCount,
      todayStr,
    });

    return {
      ...computed,
      routineCompletedDays: initialCompletionSnapshot.routineCompletedDays,
      routineSubstitutedDays: initialCompletionSnapshot.routineSubstitutedDays,
      routineSkippedDays: initialCompletionSnapshot.routineSkippedDays,
      routineTotalEvaluatedDays:
        initialCompletionSnapshot.routineTotalEvaluatedDays,
      routineCompletionRatePct:
        initialCompletionSnapshot.routineCompletionRatePct,
    };
  }, [
    finalSnapshotOverride,
    cycle.completedAt,
    cycle.actualEndDate,
    cycle.plantingDate,
    todayStr,
    harvests,
    disposals,
    sales,
    expenses,
    initialDailyLogs,
    progressCount,
    initialCompletionSnapshot,
  ]);

  useEffect(() => {
    if (!printFinalReportActive) return;

    function handleAfterPrint() {
      setPrintFinalReportActive(false);
    }

    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, [printFinalReportActive]);

  function handleCycleCompleted(
    updatedCycle: SerializedCropCycleWithGreenhouse,
    finalSnapshot: CycleCompletionSnapshot
  ) {
    setCycle(updatedCycle);
    setFinalSnapshotOverride(finalSnapshot);
    setCompleteDrawerOpen(false);
    dispatchNavContextRefresh();
    router.refresh();
  }

  function handleDownloadFinalCyclePdf() {
    setPrintFinalReportActive(true);
    triggerPrintAfterRender();
  }

  const completionReasonMeta = getCompletionReasonMeta(cycle.completionReason);
  const isFinalProfitable = roundCurrency(liveSnapshot.netProfitLoss) >= 0;

  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-4">
      {/* Breadcrumb Back Navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`${basePath}/${cycle.greenhouse.id}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/70 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-colors hover:bg-white hover:text-emerald-800 dark:border-slate-800/80 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-emerald-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Back to {cycle.greenhouse.greenhouseCode} · {cycle.greenhouse.name}
          </span>
        </Link>

        <Link
          href={basePath}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-white/70 bg-white/65 px-3 py-2 text-xs font-medium text-slate-500 backdrop-blur-md transition-colors hover:bg-white hover:text-slate-800 dark:border-slate-800/80 dark:bg-slate-900/65 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200"
        >
          All Greenhouses
        </Link>
      </div>

      <PageHeroBanner
        eyebrow={`CROP CYCLE WORKSPACE • ${cycle.greenhouse.greenhouseCode}`}
        title={`${cycle.cycleCode} • ${cycle.cropName}`}
        description={`${
          cycle.cropVariety ? `${cycle.cropVariety} · ` : ""
        }${growingSystemLabel} in ${cycle.greenhouse.name} · Planted ${formatCycleDate(cycle.plantingDate)}`}
        actions={
          canCompleteCycle ? (
            <button
              type="button"
              onClick={() => setCompleteDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer sm:text-sm"
            >
              <Flag className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>Complete Crop Cycle</span>
            </button>
          ) : isCompleted ? (
            <button
              type="button"
              onClick={handleDownloadFinalCyclePdf}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer sm:text-sm"
            >
              <FileDown className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>Download Final Cycle Report (PDF)</span>
            </button>
          ) : undefined
        }
        rightSlot={
          <div className="rounded-xl border border-white/20 bg-emerald-950/45 p-4 text-white backdrop-blur-md sm:min-w-[260px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                Cycle Status
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  CROP_CYCLE_STATUS_BADGE_CLASSES[cycle.status] ??
                  CROP_CYCLE_STATUS_BADGE_CLASSES.ACTIVE
                }`}
              >
                {cycle.status}
              </span>
            </div>
            <p className="mt-2 text-xs text-white/90">
              {cycle.greenhouse.greenhouseCode} ·{" "}
              {getGreenhouseTypeLabel(cycle.greenhouse.greenhouseType)}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                {growingSystemLabel}
              </span>
              <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                {cycle.facilities.length}{" "}
                {cycle.facilities.length === 1 ? "Facility" : "Facilities"}
              </span>
            </div>
          </div>
        }
      />

      {/* Cycle Closed & Audited Banner (Shown when COMPLETED) */}
      {isCompleted ? (
        <section
          aria-label="Cycle closed and audited summary"
          className="rounded-2xl border border-emerald-500/35 bg-white/90 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.12)] backdrop-blur-xl dark:border-emerald-700/60 dark:bg-slate-900/90 dark:shadow-none"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Cycle Closed &amp; Audited
                </span>
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${completionReasonMeta.badgeClass}`}
                >
                  {completionReasonMeta.label}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Completed{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatCycleDate(cycle.completedAt ?? cycle.actualEndDate)}
                  </strong>{" "}
                  ({liveSnapshot.totalDays} days)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Closed By
                  </p>
                  <p className="mt-0.5 truncate font-semibold text-slate-800 dark:text-slate-200">
                    {cycle.completedByName || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Total Harvested
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatHarvestKg(liveSnapshot.totalHarvestedKg)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Net Rev / Direct Exp
                  </p>
                  <p className="mt-0.5 truncate font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                    {formatLkr(liveSnapshot.netRevenue)} /{" "}
                    {formatLkr(liveSnapshot.totalDirectExpenses)}
                  </p>
                </div>

                <div
                  className={`rounded-xl border px-3 py-2 ${
                    isFinalProfitable
                      ? "border-emerald-300 bg-emerald-50/90 dark:border-emerald-700/70 dark:bg-emerald-950/50"
                      : "border-rose-300 bg-rose-50/90 dark:border-rose-700/70 dark:bg-rose-950/50"
                  }`}
                >
                  <p
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isFinalProfitable
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    Final Net Profit / Loss
                  </p>
                  <p
                    className={`mt-0.5 font-extrabold tabular-nums ${
                      isFinalProfitable
                        ? "text-emerald-900 dark:text-emerald-100"
                        : "text-rose-900 dark:text-rose-100"
                    }`}
                  >
                    {formatLkr(liveSnapshot.netProfitLoss)}
                  </p>
                </div>
              </div>

              {cycle.closingNotes ? (
                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    Closing Notes:{" "}
                  </span>
                  {cycle.closingNotes}
                </div>
              ) : null}
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleDownloadFinalCyclePdf}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer lg:w-auto"
              >
                <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download Final Cycle Report (PDF)</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Crop cycle workspace sections"
        className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/70 bg-white/85 p-1.5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        {WORKSPACE_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleSelectTab(tab.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 xl:px-3 ${
                selected
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.key === "gallery" ||
              tab.key === "schedule" ||
              tab.key === "activities" ||
              tab.key === "harvests" ||
              tab.key === "sales" ||
              tab.key === "expenses" ||
              tab.key === "profit-sharing" ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    selected
                      ? "bg-white/20 text-white"
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                  }`}
                >
                  {tab.key === "gallery"
                    ? progressCount
                    : tab.key === "schedule"
                      ? routineLoggedCount
                      : tab.key === "activities"
                        ? activities.length
                        : tab.key === "harvests"
                          ? harvests.length
                          : tab.key === "sales"
                            ? sales.length
                            : tab.key === "expenses"
                              ? expenses.length
                              : profitPayouts.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      </div>

      {/* Tab Panels (suppressed from print output when printing Final Cycle Report PDF) */}
      <div className={printFinalReportActive ? "print:hidden" : undefined}>
      {activeTab === "overview" ? (
        <div role="tabpanel" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Crop Information Card */}
            <section className="lg:col-span-7 rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <div className="flex items-center gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
                <Calendar
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1.1 Crop Information
                </h2>
              </div>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row">
                {cycle.cropImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cycle.cropImageUrl}
                    alt={cycle.cropName}
                    className="h-28 w-28 shrink-0 rounded-2xl border border-emerald-950/[0.08] object-cover dark:border-slate-700"
                  />
                ) : null}

                <dl className="grid flex-1 grid-cols-1 gap-x-4 gap-y-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Crop Name
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {cycle.cropName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Crop Variety
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {cycle.cropVariety || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Planting Date
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {formatCycleDate(cycle.plantingDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Expected Harvest Date
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {formatCycleDate(cycle.expectedHarvestDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Expected End Date
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {formatCycleDate(cycle.expectedEndDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      {isCompleted ? "Completed Date" : "Actual End Date"}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {formatCycleDate(cycle.completedAt ?? cycle.actualEndDate)}
                    </dd>
                  </div>
                  {isCompleted ? (
                    <div className="sm:col-span-2">
                      <dt className="text-slate-400 dark:text-slate-500">
                        Completion Summary
                      </dt>
                      <dd className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${completionReasonMeta.badgeClass}`}
                        >
                          {completionReasonMeta.label}
                        </span>
                        {cycle.completedByName ? (
                          <span className="text-xs text-slate-600 dark:text-slate-300">
                            Closed by {cycle.completedByName}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>

              {cycle.description ? (
                <div className="mt-4 rounded-xl bg-[#F8FAF9] p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  {cycle.description}
                </div>
              ) : null}
            </section>

            {/* Growing System & Structure Context Card */}
            <section className="lg:col-span-5 rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <div className="flex items-center gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
                <Layers
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1.2 Growing System &amp; Site
                </h2>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-800/80 dark:bg-emerald-950/40">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Active Growing System
                  </p>
                  <p className="mt-1 text-base font-bold text-emerald-950 dark:text-emerald-100">
                    {growingSystemLabel}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Greenhouse
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {cycle.greenhouse.greenhouseCode} · {cycle.greenhouse.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Structure Type
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {getGreenhouseTypeLabel(cycle.greenhouse.greenhouseType)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Location
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                      {location.primary}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 dark:text-slate-500">
                      Growing Area
                    </dt>
                    <dd className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      {growingAreaLabel ?? "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </div>

          {/* Infrastructure & Facilities Card */}
          <section className="rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Wrench
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1.3 Infrastructure &amp; Facilities
                </h2>
              </div>
              <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                {cycle.facilities.length} configured
              </span>
            </div>

            {cycle.facilities.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                No specific infrastructure or sensor facilities were selected
                when this crop cycle was created.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cycle.facilities.map((facility) => {
                  const category =
                    FACILITY_CATEGORY_MAP[facility.facilityType] ?? "Facility";
                  return (
                    <div
                      key={facility.id}
                      className="rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3.5 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {getFacilityLabel(
                              facility.facilityType,
                              facility.customName
                            )}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                          {category}
                        </span>
                      </div>

                      {facility.notes ? (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {facility.notes}
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                          Active for {cycle.cycleCode}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === "gallery" ? (
        <div role="tabpanel">
          <CropProgressGallery
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            initialRecords={initialProgressRecords}
            currentUserId={currentUser.id}
            currentUserRole={currentUser.role}
            onRecordsCountChange={setProgressCount}
          />
        </div>
      ) : activeTab === "schedule" ? (
        <div role="tabpanel">
          <CropRoutineCalendar
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            plantingDateIso={cycle.plantingDate}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            greenhouseName={cycle.greenhouse.name}
            preparedByText={preparedByText}
            initialMonth={initialRoutineMonth}
            initialTemplates={initialWeeklyTemplates}
            initialLogs={initialDailyLogs}
            onLoggedCountChange={setRoutineLoggedCount}
          />
        </div>
      ) : activeTab === "activities" ? (
        <div role="tabpanel">
          <CropDailyActivitiesView
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            plantingDateIso={cycle.plantingDate}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            greenhouseName={cycle.greenhouse.name}
            preparedByText={preparedByText}
            activities={activities}
            onActivityCreated={handleActivityCreated}
            onActivityUpdated={handleActivityUpdated}
            onActivityDeleted={handleActivityDeleted}
          />
        </div>
      ) : activeTab === "harvests" ? (
        <div role="tabpanel">
          <CropHarvestsView
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            plantingDateIso={cycle.plantingDate}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            greenhouseName={cycle.greenhouse.name}
            preparedByText={preparedByText}
            harvests={harvests}
            sales={sales}
            disposals={disposals}
            pendingHarvestEdit={pendingHarvestEdit}
            autoOpenHarvestId={autoOpenHarvestId}
            onConsumeAutoOpenHarvest={() => setAutoOpenHarvestId(null)}
            onStartAdjustSales={handleStartAdjustSales}
            onClearPendingHarvestEdit={() => setPendingHarvestEdit(null)}
            onHarvestSaved={handleHarvestSaved}
            onHarvestDeleted={handleHarvestDeleted}
            onDisposalCreated={handleDisposalCreated}
            onDisposalDeleted={handleDisposalDeleted}
          />
        </div>
      ) : activeTab === "sales" ? (
        <div role="tabpanel">
          <CropSalesView
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            plantingDateIso={cycle.plantingDate}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            greenhouseName={cycle.greenhouse.name}
            preparedByText={preparedByText}
            sales={sales}
            harvestStocks={harvestStocks}
            harvestFilterId={salesHarvestFilterId}
            pendingHarvestEdit={pendingHarvestEdit}
            onClearHarvestFilter={() => setSalesHarvestFilterId(null)}
            onReturnToHarvestEdit={handleReturnToHarvestEdit}
            onCancelReturnFlow={handleCancelReturnFlow}
            onSaleCreated={handleSaleCreated}
            onSaleUpdated={handleSaleUpdated}
            onSaleDeleted={handleSaleDeleted}
          />
        </div>
      ) : activeTab === "expenses" ? (
        <div role="tabpanel">
          <CropExpensesView
            cycleId={cycle.id}
            cycleCode={cycle.cycleCode}
            cropName={cycle.cropName}
            cycleStatus={cycle.status}
            plantingDate={cycle.plantingDate}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            greenhouseName={cycle.greenhouse.name}
            preparedByText={preparedByText}
            expenses={expenses}
            sales={sales}
            controlledMonth={selectedFinancialMonth}
            onControlledMonthChange={handleFinancialMonthChange}
            onExpenseCreated={handleExpenseCreated}
            onExpenseUpdated={handleExpenseUpdated}
            onExpenseDeleted={handleExpenseDeleted}
          />
        </div>
      ) : activeTab === "profit-sharing" ? (
        <div role="tabpanel" className="space-y-4">
          <section
            aria-label="Profit sharing scope selector"
            className="rounded-2xl border border-white/70 bg-white/85 p-3.5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Profit scope mode"
                  className="inline-flex rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-1 dark:border-slate-700 dark:bg-slate-800"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleFinancialMonthChange(activeSpecificMonth)
                    }
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      !scopedProfitMetrics.isAllTime
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    Selected Month ({formatMonthHeading(activeSpecificMonth)})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFinancialMonthChange("ALL")}
                    className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      scopedProfitMetrics.isAllTime
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    Full Cycle Cumulative (All Time)
                  </button>
                </div>

                {!scopedProfitMetrics.isAllTime ? (
                  <label className="inline-flex items-center gap-1.5">
                    <span className="sr-only">Choose month</span>
                    <select
                      aria-label="Select month for profit sharing"
                      value={activeSpecificMonth}
                      onChange={(e) =>
                        handleFinancialMonthChange(e.target.value)
                      }
                      className="min-h-[38px] rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                    >
                      {availableFinancialMonths.map((monthStr) => (
                        <option key={monthStr} value={monthStr}>
                          {formatMonthHeading(monthStr)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Calendar
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  {scopedProfitMetrics.monthLabel}
                </span>
              </div>
            </div>
          </section>

          <ProfitPayoutsSection
            greenhouseId={cycle.greenhouse.id}
            greenhouseCode={cycle.greenhouse.greenhouseCode}
            netProfit={scopedProfitMetrics.netProfit}
            netProfitLabel={
              scopedProfitMetrics.isAllTime
                ? "Cumulative Cycle Net Profit"
                : "Monthly Net Profit"
            }
            netProfitDescription={
              scopedProfitMetrics.isAllTime
                ? "All Cycle Sales − Direct Expenses"
                : `${scopedProfitMetrics.monthLabel}: Sales − Direct Expenses`
            }
            scopeBadgeLabel={`${cycle.cycleCode} · ${scopedProfitMetrics.monthLabel}`}
            payouts={scopedProfitMetrics.payouts}
            managers={payoutManagers}
            currentUserRole={currentUser.role}
            fixedCycle={{
              id: cycle.id,
              cycleCode: cycle.cycleCode,
              cropName: cycle.cropName,
              plantingDate: cycle.plantingDate,
              status: cycle.status,
            }}
            onPayoutCreated={handleProfitPayoutCreated}
            onPayoutDeleted={handleProfitPayoutDeleted}
          />
        </div>
      ) : null}
      </div>

      <CompleteCycleDrawer
        open={completeDrawerOpen}
        cycle={cycle}
        snapshot={liveSnapshot}
        onNavigateToTab={(targetTab) => handleSelectTab(targetTab)}
        onClose={() => setCompleteDrawerOpen(false)}
        onCompleted={handleCycleCompleted}
      />

      {printFinalReportActive ? (
        <FinalCycleReportPrintDocument
          cycle={cycle}
          snapshot={liveSnapshot}
          harvests={harvests}
          disposals={disposals}
          sales={sales}
          expenses={expenses}
          profitPayouts={profitPayouts}
          payoutManagers={payoutManagers}
          preparedByText={preparedByText}
        />
      ) : null}
    </div>
  );
}
