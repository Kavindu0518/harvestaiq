import { AUDIT_MONTH_REGEX } from "./audit-report-constants";

export type DashboardTodayRoutineStatus =
  | "COMPLETED"
  | "SUBSTITUTED"
  | "SKIPPED"
  | "PENDING";

export interface DashboardExecutiveKpis {
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  soldKg: number;
  salesCount: number;
  directCropExpenses: number;
  generalOverheadExpenses: number;
  totalExpenses: number;
  netProfitLoss: number;
  profitMarginPct: number | null;
  activeCyclesCount: number;
  totalGreenhousesCount: number;
  totalAvailableStockKg: number;
}

export interface DashboardTodayRoutineItem {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  greenhouseId: string;
  greenhouseCode: string;
  greenhouseName: string;
  scheduledInputSummary: string;
  isHarvestDay: boolean;
  status: DashboardTodayRoutineStatus;
  href: string;
}

export interface DashboardUnsoldBatchItem {
  harvestId: string;
  harvestCode: string;
  harvestDate: string;
  cropName: string;
  qualityGrade: string;
  harvestQuantity: number;
  soldQuantity: number;
  disposedQuantity: number;
  availableQuantity: number;
  cycleId: string;
  cycleCode: string;
  greenhouseId: string;
  greenhouseCode: string;
  greenhouseName: string;
  recordSaleHref: string;
}

export interface DashboardSkippedAlertItem {
  id: string;
  logDate: string;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  greenhouseId: string;
  greenhouseCode: string;
  skippedInputs: string[];
  href: string;
}

export interface DashboardGreenhouseMatrixItem {
  greenhouseId: string;
  code: string;
  name: string;
  status: string;
  greenhouseType: string;
  locationPrimary: string;
  activeCycle: {
    cycleId: string;
    cycleCode: string;
    cropName: string;
    plantingDate: string;
    daysElapsed: number;
    routineCompletionRatePct: number;
  } | null;
  monthHarvestedKg: number;
  monthNetRevenue: number;
  monthDirectExpenses: number;
  monthOverheadExpenses: number;
  monthTotalExpenses: number;
  monthNetProfitLoss: number;
  greenhouseHref: string;
  activeCycleHref: string | null;
  auditReportHref: string;
}

export type DashboardActivityType =
  | "SALE"
  | "HARVEST"
  | "EXPENSE"
  | "DISPOSAL"
  | "CYCLE_COMPLETED";

export interface DashboardRecentActivityItem {
  id: string;
  type: DashboardActivityType;
  code: string;
  title: string;
  subtitle: string;
  greenhouseCode: string;
  amountLkr: number | null;
  quantityKg: number | null;
  eventDate: string;
  timestamp: string;
  href: string;
}

export interface DashboardOverviewData {
  month: string;
  monthLabel: string;
  currentMonth: string;
  todayStr: string;
  kpis: DashboardExecutiveKpis;
  todaysRoutines: DashboardTodayRoutineItem[];
  unsoldStockBatches: DashboardUnsoldBatchItem[];
  recentSkippedAlerts: {
    count: number;
    items: DashboardSkippedAlertItem[];
  };
  greenhouseMatrix: DashboardGreenhouseMatrixItem[];
  recentActivity: DashboardRecentActivityItem[];
}

export function isValidDashboardMonth(month: string): boolean {
  return AUDIT_MONTH_REGEX.test(month);
}
