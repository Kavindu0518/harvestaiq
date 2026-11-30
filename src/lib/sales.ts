import { z } from "zod";
import { getColomboTodayString } from "./crop-routine-constants";
import {
  listHarvestsForCycle,
  parseIsoCalendarDate,
} from "./harvests";
import { roundHarvestKg } from "./harvests-constants";
import { prisma } from "./prisma";
import {
  computeSalesSummary,
  roundCurrency,
  type HarvestStockItem,
  type SalesSummary,
  type SerializedSale,
} from "./sales-constants";
import { objectIdSchema } from "./validation";

const SALE_CODE_PREFIX = "SAL-";
export const OVERSELL_TOLERANCE_KG = 0.001;

export function serializeSale(record: {
  id: string;
  saleCode: string;
  cropCycleId: string;
  harvestId: string;
  harvest: {
    id: string;
    harvestCode: string;
    harvestDate: Date;
    qualityGrade: string;
    cropName: string;
  };
  saleDate: Date;
  soldQuantity: number;
  pricePerKg: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  buyerId?: string | null;
  buyerName: string;
  buyerContact: string | null;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}): SerializedSale {
  return {
    id: record.id,
    saleCode: record.saleCode,
    cropCycleId: record.cropCycleId,
    harvestId: record.harvestId,
    harvest: {
      id: record.harvest.id,
      harvestCode: record.harvest.harvestCode,
      harvestDate: record.harvest.harvestDate.toISOString(),
      qualityGrade: record.harvest.qualityGrade,
      cropName: record.harvest.cropName,
    },
    saleDate: record.saleDate.toISOString(),
    soldQuantity: record.soldQuantity,
    pricePerKg: record.pricePerKg,
    grossSales: record.grossSales,
    sellerCommission: record.sellerCommission,
    netRevenue: record.netRevenue,
    buyerId: record.buyerId ?? null,
    buyerName: record.buyerName,
    buyerContact: record.buyerContact,
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function positiveFiniteNumber(
  label: string,
  max: number,
  rounder: (v: number) => number
) {
  return z
    .union([z.number(), z.string()])
    .transform((val) => {
      if (typeof val === "number") return val;
      const trimmed = val.trim();
      if (!trimmed) return Number.NaN;
      return Number(trimmed);
    })
    .refine((val) => Number.isFinite(val) && val > 0, `${label} must be greater than 0.`)
    .refine((val) => val <= max, `${label} is too large.`)
    .transform(rounder);
}

function nonNegativeCurrency(label: string) {
  return z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return 0;
      if (typeof val === "number") return val;
      const trimmed = val.trim();
      if (!trimmed) return 0;
      return Number(trimmed);
    })
    .refine(
      (val) => Number.isFinite(val) && val >= 0,
      `${label} must be 0 or greater.`
    )
    .refine((val) => val <= 1_000_000_000, `${label} is too large.`)
    .transform(roundCurrency);
}

function optionalTrimmedText(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLength,
      `${label} must be at most ${maxLength} characters.`
    )
    .optional();
}

export const createSaleSchema = z.object({
  harvestId: objectIdSchema,
  saleDate: z
    .union([z.string(), z.date()])
    .transform((val) => parseIsoCalendarDate(val))
    .refine((val): val is Date => val !== null, "Please enter a valid sale date.")
    .refine(
      (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
      "Sale date cannot be in the future."
    ),
  soldQuantity: positiveFiniteNumber("Sold quantity (kg)", 1_000_000, roundHarvestKg),
  pricePerKg: positiveFiniteNumber("Price per kg (LKR)", 1_000_000_000, roundCurrency),
  sellerCommission: nonNegativeCurrency("Seller commission (LKR)"),
  buyerId: z
    .union([objectIdSchema, z.null(), z.undefined()])
    .transform((val) => val ?? null)
    .optional(),
  buyerName: z
    .string()
    .trim()
    .min(2, "Buyer name or company must be at least 2 characters.")
    .max(160, "Buyer name must be at most 160 characters."),
  buyerContact: optionalTrimmedText(120, "Buyer contact"),
  notes: optionalTrimmedText(1000, "Notes"),
});

export const updateSaleSchema = z
  .object({
    harvestId: objectIdSchema.optional(),
    saleDate: z
      .union([z.string(), z.date()])
      .transform((val) => parseIsoCalendarDate(val))
      .refine(
        (val): val is Date => val !== null,
        "Please enter a valid sale date."
      )
      .refine(
        (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
        "Sale date cannot be in the future."
      )
      .optional(),
    soldQuantity: positiveFiniteNumber(
      "Sold quantity (kg)",
      1_000_000,
      roundHarvestKg
    ).optional(),
    pricePerKg: positiveFiniteNumber(
      "Price per kg (LKR)",
      1_000_000_000,
      roundCurrency
    ).optional(),
    sellerCommission: nonNegativeCurrency("Seller commission (LKR)").optional(),
    buyerId: z
      .union([objectIdSchema, z.null(), z.undefined()])
      .transform((val) => (val === undefined ? undefined : val))
      .optional(),
    buyerName: z
      .string()
      .trim()
      .min(2, "Buyer name or company must be at least 2 characters.")
      .max(160, "Buyer name must be at most 160 characters.")
      .optional(),
    buyerContact: optionalTrimmedText(120, "Buyer contact"),
    notes: optionalTrimmedText(1000, "Notes"),
  })
  .refine(
    (data) =>
      data.harvestId !== undefined ||
      data.saleDate !== undefined ||
      data.soldQuantity !== undefined ||
      data.pricePerKg !== undefined ||
      data.sellerCommission !== undefined ||
      data.buyerId !== undefined ||
      data.buyerName !== undefined ||
      data.buyerContact !== undefined ||
      data.notes !== undefined,
    "At least one sale field must be provided."
  );

export async function getNextSaleCode(): Promise<string> {
  const existing = await prisma.sale.findMany({
    where: {
      saleCode: {
        startsWith: SALE_CODE_PREFIX,
      },
    },
    select: {
      saleCode: true,
    },
  });

  let maxSequence = 0;
  for (const { saleCode } of existing) {
    const suffix = saleCode.slice(SALE_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${SALE_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function listSalesForCycle(cropCycleId: string): Promise<{
  sales: SerializedSale[];
  harvestStocks: HarvestStockItem[];
  summary: SalesSummary;
}> {
  const [saleRows, harvestResult] = await Promise.all([
    prisma.sale.findMany({
      where: { cropCycleId },
      orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }],
      include: {
        harvest: {
          select: {
            id: true,
            harvestCode: true,
            harvestDate: true,
            qualityGrade: true,
            cropName: true,
          },
        },
      },
    }),
    listHarvestsForCycle(cropCycleId),
  ]);

  const sales = saleRows.map(serializeSale);
  const harvestStocks: HarvestStockItem[] = harvestResult.harvests.map((h) => ({
    harvestId: h.id,
    harvestCode: h.harvestCode,
    harvestDate: h.harvestDate,
    cropName: h.cropName,
    qualityGrade: h.qualityGrade,
    harvestQuantity: h.harvestQuantity,
    soldQuantity: h.soldQuantity,
    remainingQuantity: h.remainingQuantity,
  }));

  return {
    sales,
    harvestStocks,
    summary: computeSalesSummary(sales),
  };
}
