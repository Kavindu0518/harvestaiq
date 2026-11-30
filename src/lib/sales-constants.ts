import { roundHarvestKg } from "./harvests-constants";

export interface SerializedSaleHarvestRef {
  id: string;
  harvestCode: string;
  harvestDate: string;
  qualityGrade: string;
  cropName: string;
}

export interface SerializedSale {
  id: string;
  saleCode: string;
  cropCycleId: string;
  harvestId: string;
  harvest: SerializedSaleHarvestRef;
  saleDate: string;
  soldQuantity: number;
  pricePerKg: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  buyerId: string | null;
  buyerName: string;
  buyerContact: string | null;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface HarvestStockItem {
  harvestId: string;
  harvestCode: string;
  harvestDate: string;
  cropName: string;
  qualityGrade: string;
  harvestQuantity: number;
  soldQuantity: number;
  remainingQuantity: number;
}

export interface SalesSummary {
  totalSoldKg: number;
  totalGrossSales: number;
  totalCommission: number;
  totalNetRevenue: number;
  salesCount: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatLkr(value: number): string {
  return `LKR ${roundCurrency(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function computeSalesSummary(
  sales: readonly SerializedSale[]
): SalesSummary {
  let totalSold = 0;
  let totalGross = 0;
  let totalCommission = 0;
  let totalNet = 0;

  for (const item of sales) {
    totalSold += Number.isFinite(item.soldQuantity) ? item.soldQuantity : 0;
    totalGross += Number.isFinite(item.grossSales) ? item.grossSales : 0;
    totalCommission += Number.isFinite(item.sellerCommission)
      ? item.sellerCommission
      : 0;
    totalNet += Number.isFinite(item.netRevenue) ? item.netRevenue : 0;
  }

  return {
    totalSoldKg: roundHarvestKg(totalSold),
    totalGrossSales: roundCurrency(totalGross),
    totalCommission: roundCurrency(totalCommission),
    totalNetRevenue: roundCurrency(totalNet),
    salesCount: sales.length,
  };
}
