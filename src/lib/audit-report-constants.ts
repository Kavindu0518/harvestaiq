import type {
  ManagerPayoutShare,
  SerializedProfitPayout,
} from "./profit-payouts-constants";

export interface AuditActiveCycleMeta {
  id: string;
  cycleCode: string;
  cropName: string;
  plantingDate: string;
  status: string;
}

export interface AuditFinancialSummary {
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  salesCount: number;
  totalDirectExpenses: number;
  directExpenseCount: number;
  totalOverheadExpenses: number;
  overheadExpenseCount: number;
  totalExpenses: number;
  netProfitLoss: number;
  profitMarginPct: number | null;
}

export interface AuditIncomeItem {
  id: string;
  saleCode: string;
  saleDate: string;
  cropCycleId: string;
  cycleCode: string;
  cropName: string;
  harvestCode: string;
  qualityGrade: string;
  buyerName: string;
  soldQuantity: number;
  pricePerKg: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
}

export interface AuditIncomeTotals {
  soldQuantity: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
}

export interface AuditExpenseMatrixRow {
  key: string;
  label: string;
  directCropExpenses: number;
  greenhouseOverhead: number;
  rowTotal: number;
  sharePct: number;
}

export interface AuditExpenseMatrix {
  rows: AuditExpenseMatrixRow[];
  totalDirectExpenses: number;
  totalOverheadExpenses: number;
  totalExpenses: number;
}

export interface AuditStockReconciliationItem {
  id: string;
  harvestCode: string;
  harvestDate: string;
  cropCycleId: string;
  cycleCode: string;
  cropName: string;
  qualityGrade: string;
  harvestQuantity: number;
  soldQuantity: number;
  disposedQuantity: number;
  availableQuantity: number;
}

export interface AuditStockTotals {
  harvestQuantity: number;
  soldQuantity: number;
  disposedQuantity: number;
  availableQuantity: number;
  monthlyHarvestedKg: number;
  monthlySoldKg: number;
  monthlyDisposedKg: number;
}

export interface AuditDisposalAdjustmentItem {
  id: string;
  disposalCode: string;
  disposalDate: string;
  harvestId: string;
  harvestCode: string;
  cycleCode: string;
  reason: string;
  quantity: number;
  recipientOrNote: string | null;
}

export interface AuditRoutineCompliance {
  scheduledCount: number;
  completedCount: number;
  substitutedCount: number;
  skippedCount: number;
  pendingCount: number;
  completionRatePct: number;
}

export interface AuditCropCycleSnapshotItem {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  plantingDate: string;
  status: string;
  harvestedKg: number;
  netRevenue: number;
  directExpenses: number;
  cycleContribution: number;
}

export interface AuditObservationItem {
  tone: "warning" | "info" | "success";
  text: string;
}

export interface AuditProfitDistribution {
  netProfit: number;
  totalDistributed: number;
  remainingProfit: number;
  payoutCount: number;
  managerShares: ManagerPayoutShare[];
  payouts: SerializedProfitPayout[];
}

export interface MonthlyAuditReportData {
  month: string;
  monthLabel: string;
  generatedAt: string;
  preparedBy: {
    name: string;
    userCode: string;
  };
  greenhouse: {
    id: string;
    code: string;
    name: string;
    greenhouseType: string;
    status: string;
    locationLabel: string;
    totalArea: number | null;
    growingArea: number | null;
    length: number | null;
    width: number | null;
    areaUnit: string | null;
  };
  activeCropCycles: AuditActiveCycleMeta[];
  financialSummary: AuditFinancialSummary;
  profitDistribution: AuditProfitDistribution;
  incomeLedger: {
    items: AuditIncomeItem[];
    totals: AuditIncomeTotals;
  };
  expenseMatrix: AuditExpenseMatrix;
  stockReconciliation: {
    items: AuditStockReconciliationItem[];
    totals: AuditStockTotals;
  };
  disposalAdjustments: {
    items: AuditDisposalAdjustmentItem[];
    totalQuantity: number;
  };
  routineCompliance: AuditRoutineCompliance;
  cropCycleSnapshots: AuditCropCycleSnapshotItem[];
  observations: AuditObservationItem[];
}

export const AUDIT_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
