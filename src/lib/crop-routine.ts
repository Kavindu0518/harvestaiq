import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  CHEMICAL_CATEGORIES,
  CHEMICAL_STATUSES,
  DEFAULT_WEEKLY_TEMPLATE_SEED,
  ITEM_EXECUTION_STATUSES,
  ROUTINE_UNIT_VALUES,
  type SerializedCropDailyLog,
  type SerializedCropWeeklyTemplate,
} from "./crop-routine-constants";
import { prisma } from "./prisma";

export function serializeWeeklyTemplate(template: {
  id: string;
  cropCycleId: string;
  dayOfWeek: number;
  fertilizerName: string | null;
  nutrientName: string | null;
  fungicideRequired: boolean;
  insecticideRequired: boolean;
  isHarvestDay: boolean;
  notes: string | null;
  updatedAt: Date;
}): SerializedCropWeeklyTemplate {
  return {
    id: template.id,
    cropCycleId: template.cropCycleId,
    dayOfWeek: template.dayOfWeek,
    fertilizerName: template.fertilizerName,
    nutrientName: template.nutrientName,
    fungicideRequired: template.fungicideRequired,
    insecticideRequired: template.insecticideRequired,
    isHarvestDay: template.isHarvestDay,
    notes: template.notes,
    updatedAt: template.updatedAt.toISOString(),
  };
}

export function serializeDailyLog(log: {
  id: string;
  cropCycleId: string;
  logDate: string;
  fertilizerPlanned: string | null;
  fertilizerStatus: string;
  fertilizerActualName: string | null;
  fertilizerQty: number | null;
  fertilizerUnit: string | null;
  nutrientPlanned: string | null;
  nutrientStatus: string;
  nutrientActualName: string | null;
  nutrientQty: number | null;
  nutrientUnit: string | null;
  chemicalCategory: string | null;
  chemicalProductName: string | null;
  chemicalQty: number | null;
  chemicalUnit: string | null;
  chemicalStatus: string;
  isHarvestDay: boolean;
  notes: string | null;
  loggedById: string | null;
  loggedByName: string | null;
  autoSkipNotifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): SerializedCropDailyLog {
  return {
    id: log.id,
    cropCycleId: log.cropCycleId,
    logDate: log.logDate,
    fertilizerPlanned: log.fertilizerPlanned,
    fertilizerStatus: log.fertilizerStatus,
    fertilizerActualName: log.fertilizerActualName,
    fertilizerQty: log.fertilizerQty,
    fertilizerUnit: log.fertilizerUnit,
    nutrientPlanned: log.nutrientPlanned,
    nutrientStatus: log.nutrientStatus,
    nutrientActualName: log.nutrientActualName,
    nutrientQty: log.nutrientQty,
    nutrientUnit: log.nutrientUnit,
    chemicalCategory: log.chemicalCategory,
    chemicalProductName: log.chemicalProductName,
    chemicalQty: log.chemicalQty,
    chemicalUnit: log.chemicalUnit,
    chemicalStatus: log.chemicalStatus,
    isHarvestDay: log.isHarvestDay,
    notes: log.notes,
    loggedById: log.loggedById,
    loggedByName: log.loggedByName,
    autoSkipNotifiedAt: log.autoSkipNotifiedAt
      ? log.autoSkipNotifiedAt.toISOString()
      : null,
    createdAt: log.createdAt.toISOString(),
    updatedAt: log.updatedAt.toISOString(),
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

function optionalNullableQuantity(label: string) {
  return z
    .union([z.number(), z.string(), z.null()])
    .transform((val): number | null => {
      if (val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.length === 0) return null;
        return Number(trimmed);
      }
      return val;
    })
    .refine(
      (val) => val === null || Number.isFinite(val),
      `${label} must be a valid number.`
    )
    .refine(
      (val) => val === null || val >= 0,
      `${label} must be 0 or greater.`
    )
    .optional();
}

const optionalNullableUnit = z
  .union([z.enum(ROUTINE_UNIT_VALUES), z.literal(""), z.null()])
  .transform((val) => (val === "" ? null : val))
  .optional();

export const monthQuerySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be formatted as YYYY-MM.");

export const logDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Date must be formatted as YYYY-MM-DD.")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() + 1 === m &&
      dt.getUTCDate() === d
    );
  }, "Please enter a valid calendar date.");

export const upsertDailyLogSchema = z
  .object({
    logDate: logDateSchema,
    fertilizerPlanned: optionalNullableText(150, "Planned fertilizer"),
    fertilizerStatus: z.enum(ITEM_EXECUTION_STATUSES).default("PENDING"),
    fertilizerActualName: optionalNullableText(150, "Actual fertilizer name"),
    fertilizerQty: optionalNullableQuantity("Fertilizer quantity"),
    fertilizerUnit: optionalNullableUnit,

    nutrientPlanned: optionalNullableText(150, "Planned nutrient"),
    nutrientStatus: z.enum(ITEM_EXECUTION_STATUSES).default("NONE"),
    nutrientActualName: optionalNullableText(150, "Actual nutrient name"),
    nutrientQty: optionalNullableQuantity("Nutrient quantity"),
    nutrientUnit: optionalNullableUnit,

    chemicalCategory: z
      .union([z.enum(CHEMICAL_CATEGORIES), z.literal(""), z.null()])
      .transform((val) => (val === "" ? null : val))
      .optional(),
    chemicalProductName: optionalNullableText(150, "Product / brand name"),
    chemicalQty: optionalNullableQuantity("Treatment quantity"),
    chemicalUnit: optionalNullableUnit,
    chemicalStatus: z.enum(CHEMICAL_STATUSES).default("NONE"),

    isHarvestDay: z.boolean().default(false),
    notes: optionalNullableText(1500, "Daily notes"),
  })
  .superRefine((data, ctx) => {
    if (
      data.fertilizerStatus === "SUBSTITUTED" &&
      (!data.fertilizerActualName ||
        data.fertilizerActualName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fertilizerActualName"],
        message: "Please enter the actual fertilizer used when substituted.",
      });
    }

    if (
      data.nutrientStatus === "SUBSTITUTED" &&
      (!data.nutrientActualName || data.nutrientActualName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["nutrientActualName"],
        message: "Please enter the actual nutrient used when substituted.",
      });
    }

    if (
      data.chemicalStatus === "COMPLETED" &&
      (!data.chemicalProductName || data.chemicalProductName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["chemicalProductName"],
        message:
          "Please enter the fungicide/insecticide brand or product name used.",
      });
    }
  });

export const updateWeeklyTemplatesSchema = z.object({
  templates: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        fertilizerName: optionalNullableText(150, "Fertilizer name"),
        nutrientName: optionalNullableText(150, "Nutrient name"),
        fungicideRequired: z.boolean().default(false),
        insecticideRequired: z.boolean().default(false),
        isHarvestDay: z.boolean().default(false),
        notes: optionalNullableText(500, "Day notes"),
      })
    )
    .min(1, "At least one weekday template must be provided.")
    .max(7),
});

export async function ensureWeeklyTemplatesForCycle(
  cropCycleId: string
): Promise<SerializedCropWeeklyTemplate[]> {
  const existing = await prisma.cropWeeklyTemplate.findMany({
    where: { cropCycleId },
    orderBy: { dayOfWeek: "asc" },
  });

  if (existing.length < 7) {
    const existingDays = new Set(existing.map((row) => row.dayOfWeek));
    const missingSeeds = DEFAULT_WEEKLY_TEMPLATE_SEED.filter(
      (seed) => !existingDays.has(seed.dayOfWeek)
    );

    for (const seed of missingSeeds) {
      try {
        await prisma.cropWeeklyTemplate.create({
          data: {
            cropCycleId,
            dayOfWeek: seed.dayOfWeek,
            fertilizerName: seed.fertilizerName,
            nutrientName: seed.nutrientName,
            fungicideRequired: seed.fungicideRequired,
            insecticideRequired: seed.insecticideRequired,
            isHarvestDay: seed.isHarvestDay,
            notes: seed.notes,
          },
        });
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        ) {
          throw error;
        }
      }
    }

    const refreshed = await prisma.cropWeeklyTemplate.findMany({
      where: { cropCycleId },
      orderBy: { dayOfWeek: "asc" },
    });
    return refreshed.map(serializeWeeklyTemplate);
  }

  return existing.map(serializeWeeklyTemplate);
}

export async function ensureAndGetRoutineForMonth(
  cropCycleId: string,
  month: string
): Promise<{
  weeklyTemplates: SerializedCropWeeklyTemplate[];
  dailyLogs: SerializedCropDailyLog[];
}> {
  const [weeklyTemplates, dailyLogs] = await Promise.all([
    ensureWeeklyTemplatesForCycle(cropCycleId),
    prisma.cropDailyLog.findMany({
      where: {
        cropCycleId,
        logDate: { startsWith: `${month}-` },
      },
      orderBy: { logDate: "asc" },
    }),
  ]);

  return {
    weeklyTemplates,
    dailyLogs: dailyLogs.map(serializeDailyLog),
  };
}
