import { roundHarvestKg } from "./harvests-constants";
import { roundCurrency } from "./sales-constants";

export const BUYER_TYPES = [
  "WHOLESALE",
  "RETAIL",
  "SUPERMARKET",
  "DIRECT",
  "BROKER",
] as const;

export type BuyerType = (typeof BUYER_TYPES)[number];

export const BUYER_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type BuyerStatus = (typeof BUYER_STATUSES)[number];

export const BUYER_TYPE_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  WHOLESALE: {
    label: "Wholesale",
    badgeClass:
      "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800",
  },
  RETAIL: {
    label: "Retail",
    badgeClass:
      "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-800",
  },
  SUPERMARKET: {
    label: "Supermarket",
    badgeClass:
      "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-800",
  },
  DIRECT: {
    label: "Direct Buyer",
    badgeClass:
      "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-800",
  },
  BROKER: {
    label: "Broker / Agent",
    badgeClass:
      "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800",
  },
};

export function getBuyerTypeMeta(type?: string | null): {
  label: string;
  badgeClass: string;
} {
  if (type && BUYER_TYPE_META[type]) {
    return BUYER_TYPE_META[type];
  }
  return {
    label: type || "Wholesale",
    badgeClass:
      "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  };
}

export interface BuyerPeriodMetrics {
  salesCount: number;
  totalSoldKg: number;
  grossSales: number;
  totalCommission: number;
  netRevenue: number;
}

export interface SerializedBuyer {
  id: string;
  buyerCode: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  location: string | null;
  buyerType: string;
  defaultCommissionRate: number | null;
  status: string;
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  metrics?: BuyerPeriodMetrics;
}

export interface CommissionLedgerItem {
  id: string;
  saleCode: string;
  saleDate: string;
  soldQuantity: number;
  pricePerKg: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  commissionRatePct: number;
  buyerId: string | null;
  buyerCode: string | null;
  buyerName: string;
  buyerContact: string | null;
  greenhouseId: string;
  greenhouseCode: string;
  greenhouseName: string;
  cropCycleId: string;
  cycleCode: string;
  cropName: string;
  harvestCode: string;
  notes: string | null;
  recordedByName: string;
}

export interface CommissionOverviewSummary {
  grossSales: number;
  totalCommission: number;
  effectiveCommissionRate: number;
  netRevenue: number;
  totalSoldKg: number;
  salesCount: number;
  activeBuyersCount: number;
}

export interface BuyerCommissionOverviewPayload {
  month: string;
  buyers: SerializedBuyer[];
  sales: CommissionLedgerItem[];
  availableMonths: string[];
  summary: CommissionOverviewSummary;
}

export function computeCommissionOverviewSummary(
  sales: readonly CommissionLedgerItem[],
  buyers: readonly SerializedBuyer[]
): CommissionOverviewSummary {
  let grossSales = 0;
  let totalCommission = 0;
  let netRevenue = 0;
  let totalSoldKg = 0;

  for (const s of sales) {
    grossSales += Number.isFinite(s.grossSales) ? s.grossSales : 0;
    totalCommission += Number.isFinite(s.sellerCommission)
      ? s.sellerCommission
      : 0;
    netRevenue += Number.isFinite(s.netRevenue) ? s.netRevenue : 0;
    totalSoldKg += Number.isFinite(s.soldQuantity) ? s.soldQuantity : 0;
  }

  const roundedGross = roundCurrency(grossSales);
  const roundedCommission = roundCurrency(totalCommission);
  const roundedNet = roundCurrency(netRevenue);
  const effectiveCommissionRate =
    roundedGross > 0
      ? roundCurrency((roundedCommission / roundedGross) * 100)
      : 0;

  return {
    grossSales: roundedGross,
    totalCommission: roundedCommission,
    effectiveCommissionRate,
    netRevenue: roundedNet,
    totalSoldKg: roundHarvestKg(totalSoldKg),
    salesCount: sales.length,
    activeBuyersCount: buyers.filter((b) => b.status === "ACTIVE").length,
  };
}
