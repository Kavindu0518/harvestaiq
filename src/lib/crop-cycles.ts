import type { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import {
  FACILITY_TYPE_VALUES,
  GROWING_SYSTEM_VALUES,
  type CycleListFinancialSummary,
  type SerializedCropCycle,
  type SerializedCropCycleWithGreenhouse,
  type SerializedCropFacility,
} from "./crop-cycles-constants";
import { roundHarvestKg } from "./harvests-constants";
import { roundCurrency } from "./sales-constants";
import { serializeGreenhouse, type SerializedGreenhouse } from "./greenhouses";
import { buildMonthlyAuditReport } from "./audit-report";
import type { MonthlyAuditReportData } from "./audit-report-constants";
import { getColomboCurrentMonth } from "./crop-routine-constants";
import { listExpensesForGreenhouse } from "./expenses";
import type { SerializedExpense } from "./expenses-constants";
import { listProfitPayoutsForGreenhouse } from "./profit-payouts";
import type {
  ProfitPayoutManagerOption,
  SerializedProfitPayout,
} from "./profit-payouts-constants";
import { prisma } from "./prisma";
import { objectIdSchema } from "./validation";

export type CropCycleWithFacilities = Prisma.CropCycleGetPayload<{
  include: {
    facilities: true;
  };
}>;

export type CropCycleWithRelations = Prisma.CropCycleGetPayload<{
  include: {
    facilities: true;
    greenhouse: {
      include: {
        _count: {
          select: { cropCycles: true };
        };
      };
    };
  };
}>;

export function serializeCropFacility(facility: {
  id: string;
  cropCycleId: string;
  facilityType: string;
  customName: string | null;
  notes: string | null;
  createdAt: Date;
}): SerializedCropFacility {
  return {
    id: facility.id,
    cropCycleId: facility.cropCycleId,
    facilityType: facility.facilityType,
    customName: facility.customName,
    notes: facility.notes,
    createdAt: facility.createdAt.toISOString(),
  };
}

export function serializeCropCycle(
  cycle: CropCycleWithFacilities
): SerializedCropCycle {
  return {
    id: cycle.id,
    cycleCode: cycle.cycleCode,
    greenhouseId: cycle.greenhouseId,
    cropName: cycle.cropName,
    cropVariety: cycle.cropVariety,
    cropImageUrl: cycle.cropImageUrl,
    plantingDate: cycle.plantingDate.toISOString(),
    expectedHarvestDate: cycle.expectedHarvestDate
      ? cycle.expectedHarvestDate.toISOString()
      : null,
    expectedEndDate: cycle.expectedEndDate
      ? cycle.expectedEndDate.toISOString()
      : null,
    actualEndDate: cycle.actualEndDate
      ? cycle.actualEndDate.toISOString()
      : null,
    description: cycle.description,
    growingSystem: cycle.growingSystem,
    otherGrowingSystem: cycle.otherGrowingSystem,
    status: cycle.status,
    completedAt: cycle.completedAt ? cycle.completedAt.toISOString() : null,
    completionReason: cycle.completionReason,
    closingNotes: cycle.closingNotes,
    completedById: cycle.completedById,
    completedByName: cycle.completedByName,
    finalCropStatus: cycle.finalCropStatus,
    finalNotes: cycle.finalNotes,
    createdById: cycle.createdById,
    createdAt: cycle.createdAt.toISOString(),
    updatedAt: cycle.updatedAt.toISOString(),
    facilities: cycle.facilities.map(serializeCropFacility),
  };
}

export function serializeCropCycleWithGreenhouse(
  cycle: CropCycleWithRelations
): SerializedCropCycleWithGreenhouse {
  return {
    ...serializeCropCycle(cycle),
    greenhouse: serializeGreenhouse(cycle.greenhouse),
  };
}

function optionalNullableText(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null()])
    .transform((val) => {
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLength,
      `${label} must be at most ${maxLength} characters.`
    )
    .optional();
}

function optionalNullableDate(label: string) {
  return z
    .union([z.string(), z.date(), z.null()])
    .transform((val): Date | null => {
      if (val === null) return null;
      if (val instanceof Date) return val;
      const trimmed = val.trim();
      if (trimmed.length === 0) return null;
      return new Date(trimmed);
    })
    .refine(
      (val) => val === null || !Number.isNaN(val.getTime()),
      `${label} must be a valid date.`
    )
    .optional();
}

const optionalNullableImageUrl = z
  .union([z.string(), z.null()])
  .transform((val) => {
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => val === null || val.length <= 500,
    "Crop image URL must be at most 500 characters."
  )
  .refine((val) => {
    if (val === null) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Crop image URL must be a valid http:// or https:// URL.")
  .optional();

const facilityInputSchema = z.object({
  facilityType: z.enum(FACILITY_TYPE_VALUES, {
    message: "Invalid facility type selected.",
  }),
  customName: optionalNullableText(120, "Custom facility name"),
  notes: optionalNullableText(500, "Facility notes"),
});

export const createCropCycleSchema = z
  .object({
    cropName: z
      .string()
      .trim()
      .min(2, "Crop name must be at least 2 characters.")
      .max(120, "Crop name must be at most 120 characters."),
    cropVariety: optionalNullableText(120, "Crop variety"),
    cropImageUrl: optionalNullableImageUrl,
    plantingDate: z
      .union([z.string(), z.date()])
      .transform((val) =>
        val instanceof Date ? val : new Date(val.trim())
      )
      .refine(
        (val) => !Number.isNaN(val.getTime()),
        "Planting date is required and must be a valid date."
      ),
    expectedHarvestDate: optionalNullableDate("Expected harvest date"),
    expectedEndDate: optionalNullableDate("Expected end date"),
    description: optionalNullableText(1500, "Description"),
    growingSystem: z.enum(GROWING_SYSTEM_VALUES, {
      message: "Please select a valid growing system.",
    }),
    otherGrowingSystem: optionalNullableText(120, "Other growing system name"),
    facilities: z.array(facilityInputSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (
      data.growingSystem === "OTHER" &&
      (!data.otherGrowingSystem || data.otherGrowingSystem.trim().length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["otherGrowingSystem"],
        message:
          "Please enter the custom growing system name when Other is selected.",
      });
    }
  });

const CYCLE_PREFIX = "CC-";

export async function getNextCycleCode(): Promise<string> {
  const existing = await prisma.cropCycle.findMany({
    where: {
      cycleCode: {
        startsWith: CYCLE_PREFIX,
      },
    },
    select: {
      cycleCode: true,
    },
  });

  let maxSequence = 0;
  for (const { cycleCode } of existing) {
    const suffix = cycleCode.slice(CYCLE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${CYCLE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function hasGreenhouseScopeAccess(
  user: { id: string; role: Role; assignedGreenhouses: string[] },
  greenhouseCode: string
): Promise<boolean> {
  const liveUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true, assignedGreenhouses: true },
  });

  const effectiveRole = liveUser?.role ?? user.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? user.assignedGreenhouses;

  if (
    effectiveRole === "OWNER_ADMIN" ||
    effectiveAssigned.includes("ALL")
  ) {
    return true;
  }

  return effectiveAssigned.includes(greenhouseCode);
}

export async function getGreenhouseDetailForUser(
  greenhouseId: string,
  user: {
    id: string;
    role: Role;
    assignedGreenhouses: string[];
    name?: string | null;
    userCode?: string | null;
  }
): Promise<{
  greenhouse: SerializedGreenhouse;
  cycles: SerializedCropCycle[];
  generalExpenses: SerializedExpense[];
  initialAuditReport: MonthlyAuditReportData | null;
  profitPayouts: SerializedProfitPayout[];
  payoutManagers: ProfitPayoutManagerOption[];
} | null> {
  if (!objectIdSchema.safeParse(greenhouseId).success) {
    return null;
  }

  const [greenhouse, liveUser] = await Promise.all([
    prisma.greenhouse.findUnique({
      where: { id: greenhouseId },
      include: {
        _count: {
          select: { cropCycles: true },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true, assignedGreenhouses: true },
    }),
  ]);

  if (!greenhouse) {
    return null;
  }

  const effectiveRole = liveUser?.role ?? user.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? user.assignedGreenhouses;
  const allowed =
    effectiveRole === "OWNER_ADMIN" ||
    effectiveAssigned.includes("ALL") ||
    effectiveAssigned.includes(greenhouse.greenhouseCode);

  if (!allowed) {
    return null;
  }

  const currentMonth = getColomboCurrentMonth();
  const [
    cycles,
    generalExpenseData,
    initialAuditReport,
    harvestRows,
    saleRows,
    directExpenseRows,
    payoutData,
  ] = await Promise.all([
    prisma.cropCycle.findMany({
      where: { greenhouseId: greenhouse.id },
      orderBy: [{ plantingDate: "desc" }, { createdAt: "desc" }],
      include: {
        facilities: {
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    listExpensesForGreenhouse(greenhouse.id),
    buildMonthlyAuditReport(greenhouse.id, currentMonth, {
      name: user.name || "Operations",
      userCode: user.userCode || "STAFF",
    }),
    prisma.harvest.findMany({
      where: { cropCycle: { greenhouseId: greenhouse.id } },
      select: { cropCycleId: true, harvestQuantity: true },
    }),
    prisma.sale.findMany({
      where: { cropCycle: { greenhouseId: greenhouse.id } },
      select: { cropCycleId: true, netRevenue: true },
    }),
    prisma.expense.findMany({
      where: {
        greenhouseId: greenhouse.id,
        scope: "CROP_CYCLE",
      },
      select: { cropCycleId: true, amount: true },
    }),
    listProfitPayoutsForGreenhouse(greenhouse.id, greenhouse.greenhouseCode),
  ]);

  const harvestedByCycle = new Map<string, number>();
  for (const h of harvestRows) {
    harvestedByCycle.set(
      h.cropCycleId,
      (harvestedByCycle.get(h.cropCycleId) ?? 0) + h.harvestQuantity
    );
  }

  const revenueByCycle = new Map<string, number>();
  for (const s of saleRows) {
    revenueByCycle.set(
      s.cropCycleId,
      (revenueByCycle.get(s.cropCycleId) ?? 0) + s.netRevenue
    );
  }

  const expenseByCycle = new Map<string, number>();
  for (const e of directExpenseRows) {
    if (!e.cropCycleId) continue;
    expenseByCycle.set(
      e.cropCycleId,
      (expenseByCycle.get(e.cropCycleId) ?? 0) + e.amount
    );
  }

  const serializedCycles = cycles.map((cycle) => {
    const totalHarvestedKg = roundHarvestKg(harvestedByCycle.get(cycle.id) ?? 0);
    const netRevenue = roundCurrency(revenueByCycle.get(cycle.id) ?? 0);
    const totalDirectExpenses = roundCurrency(expenseByCycle.get(cycle.id) ?? 0);
    const financialSummary: CycleListFinancialSummary = {
      totalHarvestedKg,
      netRevenue,
      totalDirectExpenses,
      netProfitLoss: roundCurrency(netRevenue - totalDirectExpenses),
    };
    return {
      ...serializeCropCycle(cycle),
      financialSummary,
    };
  });

  return {
    greenhouse: serializeGreenhouse(greenhouse),
    cycles: serializedCycles,
    generalExpenses: generalExpenseData.expenses,
    initialAuditReport,
    profitPayouts: payoutData.payouts,
    payoutManagers: payoutData.managers,
  };
}

export async function getCropCycleDetailForUser(
  cycleId: string,
  greenhouseId: string,
  user: { id: string; role: Role; assignedGreenhouses: string[] }
): Promise<SerializedCropCycleWithGreenhouse | null> {
  if (
    !objectIdSchema.safeParse(cycleId).success ||
    !objectIdSchema.safeParse(greenhouseId).success
  ) {
    return null;
  }

  const [cycle, liveUser] = await Promise.all([
    prisma.cropCycle.findUnique({
      where: { id: cycleId },
      include: {
        facilities: {
          orderBy: { createdAt: "asc" },
        },
        greenhouse: {
          include: {
            _count: {
              select: { cropCycles: true },
            },
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true, assignedGreenhouses: true },
    }),
  ]);

  if (!cycle || cycle.greenhouseId !== greenhouseId) {
    return null;
  }

  const effectiveRole = liveUser?.role ?? user.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? user.assignedGreenhouses;
  const allowed =
    effectiveRole === "OWNER_ADMIN" ||
    effectiveAssigned.includes("ALL") ||
    effectiveAssigned.includes(cycle.greenhouse.greenhouseCode);
  if (!allowed) {
    return null;
  }

  return serializeCropCycleWithGreenhouse(cycle);
}
