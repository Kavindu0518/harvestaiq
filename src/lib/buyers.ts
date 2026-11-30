import { Role } from "@prisma/client";
import { z } from "zod";
import {
  BUYER_STATUSES,
  BUYER_TYPES,
  computeCommissionOverviewSummary,
  type BuyerCommissionOverviewPayload,
  type BuyerPeriodMetrics,
  type CommissionLedgerItem,
  type SerializedBuyer,
} from "./buyers-constants";
import { getColomboCurrentMonth } from "./crop-routine-constants";
import { listScopedGreenhouses } from "./greenhouses";
import { roundHarvestKg } from "./harvests-constants";
import { prisma } from "./prisma";
import { roundCurrency } from "./sales-constants";

const BUYER_CODE_PREFIX = "BYR-";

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

const optionalCommissionRateSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    if (typeof val === "number") return roundCurrency(val);
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? roundCurrency(parsed) : Number.NaN;
  })
  .refine(
    (val) =>
      val === null ||
      (Number.isFinite(val) && val >= 0 && val <= 100),
    "Default commission rate must be between 0% and 100%."
  )
  .optional();

export const createBuyerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Buyer or company name must be at least 2 characters.")
    .max(160, "Buyer or company name must be at most 160 characters."),
  contactPerson: optionalTrimmedText(120, "Contact person"),
  phone: optionalTrimmedText(60, "Phone number"),
  location: optionalTrimmedText(160, "Location"),
  buyerType: z.enum(BUYER_TYPES).default("WHOLESALE"),
  defaultCommissionRate: optionalCommissionRateSchema,
  notes: optionalTrimmedText(1000, "Notes"),
});

export const updateBuyerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Buyer or company name must be at least 2 characters.")
      .max(160, "Buyer or company name must be at most 160 characters.")
      .optional(),
    contactPerson: optionalTrimmedText(120, "Contact person"),
    phone: optionalTrimmedText(60, "Phone number"),
    location: optionalTrimmedText(160, "Location"),
    buyerType: z.enum(BUYER_TYPES).optional(),
    defaultCommissionRate: optionalCommissionRateSchema,
    status: z.enum(BUYER_STATUSES).optional(),
    notes: optionalTrimmedText(1000, "Notes"),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.contactPerson !== undefined ||
      data.phone !== undefined ||
      data.location !== undefined ||
      data.buyerType !== undefined ||
      data.defaultCommissionRate !== undefined ||
      data.status !== undefined ||
      data.notes !== undefined,
    "At least one buyer field must be provided."
  );

export function serializeBuyer(
  record: {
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
    createdAt: Date;
    updatedAt: Date;
  },
  metrics?: BuyerPeriodMetrics
): SerializedBuyer {
  return {
    id: record.id,
    buyerCode: record.buyerCode,
    name: record.name,
    contactPerson: record.contactPerson,
    phone: record.phone,
    location: record.location,
    buyerType: record.buyerType,
    defaultCommissionRate: record.defaultCommissionRate,
    status: record.status,
    notes: record.notes,
    createdById: record.createdById,
    createdByName: record.createdByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    metrics,
  };
}

export async function getNextBuyerCode(): Promise<string> {
  const existing = await prisma.buyer.findMany({
    where: {
      buyerCode: {
        startsWith: BUYER_CODE_PREFIX,
      },
    },
    select: {
      buyerCode: true,
    },
  });

  let maxSequence = 0;
  for (const { buyerCode } of existing) {
    const suffix = buyerCode.slice(BUYER_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${BUYER_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function findDuplicateActiveBuyer(
  name: string,
  excludeBuyerId?: string
) {
  const normalizedTarget = name.trim().toLowerCase();
  const activeBuyers = await prisma.buyer.findMany({
    where: {
      status: "ACTIVE",
      ...(excludeBuyerId ? { id: { not: excludeBuyerId } } : {}),
    },
    select: {
      id: true,
      buyerCode: true,
      name: true,
    },
  });

  return (
    activeBuyers.find(
      (b) => b.name.trim().toLowerCase() === normalizedTarget
    ) ?? null
  );
}

export function isValidBuyerMonthFilter(month: string): boolean {
  return month === "ALL" || /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export async function listBuyersWithCommissionData(params: {
  role: Role;
  assignedGreenhouses: string[];
  month?: string;
}): Promise<BuyerCommissionOverviewPayload> {
  const monthFilter =
    params.month && isValidBuyerMonthFilter(params.month)
      ? params.month
      : getColomboCurrentMonth();

  const [buyerRows, scopedGreenhouses] = await Promise.all([
    prisma.buyer.findMany({
      orderBy: [{ name: "asc" }],
    }),
    listScopedGreenhouses({
      role: params.role,
      assignedGreenhouses: params.assignedGreenhouses,
    }),
  ]);

  const greenhouseIds = scopedGreenhouses.map((g) => g.id);

  const saleRows =
    greenhouseIds.length > 0
      ? await prisma.sale.findMany({
          where: {
            cropCycle: {
              greenhouseId: { in: greenhouseIds },
            },
          },
          orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }],
          include: {
            harvest: {
              select: {
                harvestCode: true,
              },
            },
            buyer: {
              select: {
                id: true,
                buyerCode: true,
                name: true,
              },
            },
            cropCycle: {
              select: {
                id: true,
                cycleCode: true,
                cropName: true,
                greenhouse: {
                  select: {
                    id: true,
                    greenhouseCode: true,
                    name: true,
                  },
                },
              },
            },
          },
        })
      : [];

  const monthSet = new Set<string>();
  monthSet.add(getColomboCurrentMonth());
  for (const sale of saleRows) {
    monthSet.add(sale.saleDate.toISOString().slice(0, 7));
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  const filteredSaleRows =
    monthFilter === "ALL"
      ? saleRows
      : saleRows.filter(
          (sale) => sale.saleDate.toISOString().slice(0, 7) === monthFilter
        );

  const buyerById = new Map(buyerRows.map((b) => [b.id, b]));
  const buyerByLowerName = new Map(
    buyerRows.map((b) => [b.name.trim().toLowerCase(), b])
  );

  const metricsMap = new Map<string, BuyerPeriodMetrics>();
  for (const b of buyerRows) {
    metricsMap.set(b.id, {
      salesCount: 0,
      totalSoldKg: 0,
      grossSales: 0,
      totalCommission: 0,
      netRevenue: 0,
    });
  }

  const sales: CommissionLedgerItem[] = filteredSaleRows.map((sale) => {
    const matchedBuyer =
      (sale.buyerId ? buyerById.get(sale.buyerId) : undefined) ??
      buyerByLowerName.get(sale.buyerName.trim().toLowerCase());

    if (matchedBuyer) {
      const m = metricsMap.get(matchedBuyer.id)!;
      m.salesCount += 1;
      m.totalSoldKg = roundHarvestKg(m.totalSoldKg + sale.soldQuantity);
      m.grossSales = roundCurrency(m.grossSales + sale.grossSales);
      m.totalCommission = roundCurrency(
        m.totalCommission + sale.sellerCommission
      );
      m.netRevenue = roundCurrency(m.netRevenue + sale.netRevenue);
    }

    const commissionRatePct =
      sale.grossSales > 0
        ? roundCurrency((sale.sellerCommission / sale.grossSales) * 100)
        : 0;

    return {
      id: sale.id,
      saleCode: sale.saleCode,
      saleDate: sale.saleDate.toISOString(),
      soldQuantity: sale.soldQuantity,
      pricePerKg: sale.pricePerKg,
      grossSales: sale.grossSales,
      sellerCommission: sale.sellerCommission,
      netRevenue: sale.netRevenue,
      commissionRatePct,
      buyerId: matchedBuyer?.id ?? sale.buyerId ?? null,
      buyerCode: matchedBuyer?.buyerCode ?? sale.buyer?.buyerCode ?? null,
      buyerName: matchedBuyer?.name ?? sale.buyerName,
      buyerContact: sale.buyerContact,
      greenhouseId: sale.cropCycle.greenhouse.id,
      greenhouseCode: sale.cropCycle.greenhouse.greenhouseCode,
      greenhouseName: sale.cropCycle.greenhouse.name,
      cropCycleId: sale.cropCycle.id,
      cycleCode: sale.cropCycle.cycleCode,
      cropName: sale.cropCycle.cropName,
      harvestCode: sale.harvest.harvestCode,
      notes: sale.notes,
      recordedByName: sale.recordedByName,
    };
  });

  const buyers = buyerRows.map((b) => serializeBuyer(b, metricsMap.get(b.id)));
  const summary = computeCommissionOverviewSummary(sales, buyers);

  return {
    month: monthFilter,
    buyers,
    sales,
    availableMonths,
    summary,
  };
}
