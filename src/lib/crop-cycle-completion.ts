import { z } from "zod";
import { computeCycleCompletionSnapshotFromRecords } from "./crop-cycle-completion-shared";
import {
  COMPLETION_REASON_VALUES,
  type CycleCompletionSnapshot,
} from "./crop-cycles-constants";
import { serializeDailyLog } from "./crop-routine";
import { getColomboTodayString } from "./crop-routine-constants";
import { parseIsoCalendarDate } from "./harvests";
import { prisma } from "./prisma";

export const completeCropCycleSchema = z.object({
  completionDate: z
    .union([z.string(), z.date()])
    .transform((val) => parseIsoCalendarDate(val))
    .refine(
      (val): val is Date => val !== null,
      "Please enter a valid completion date."
    )
    .refine(
      (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
      "Completion date cannot be in the future."
    ),
  completionReason: z.enum(COMPLETION_REASON_VALUES, {
    message: "Please select a valid completion reason.",
  }),
  closingNotes: z
    .union([z.string(), z.null()])
    .transform((val) => {
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= 1500,
      "Closing notes must be at most 1500 characters."
    )
    .optional(),
});

export async function getCycleCompletionSnapshotFromDb(params: {
  cropCycleId: string;
  plantingDate: Date;
  endDate?: Date | null;
}): Promise<CycleCompletionSnapshot> {
  const todayStr = getColomboTodayString();
  const effectiveEndIso = params.endDate
    ? params.endDate.toISOString()
    : `${todayStr}T00:00:00.000Z`;

  const [harvests, disposals, sales, expenses, dailyLogs, progressCount] =
    await Promise.all([
      prisma.harvest.findMany({
        where: { cropCycleId: params.cropCycleId },
        select: { harvestQuantity: true },
      }),
      prisma.harvestDisposal.findMany({
        where: { cropCycleId: params.cropCycleId },
        select: { quantity: true },
      }),
      prisma.sale.findMany({
        where: { cropCycleId: params.cropCycleId },
        select: {
          soldQuantity: true,
          grossSales: true,
          sellerCommission: true,
          netRevenue: true,
        },
      }),
      prisma.expense.findMany({
        where: {
          cropCycleId: params.cropCycleId,
          scope: "CROP_CYCLE",
        },
        select: { amount: true },
      }),
      prisma.cropDailyLog.findMany({
        where: { cropCycleId: params.cropCycleId },
      }),
      prisma.cropProgress.count({
        where: { cropCycleId: params.cropCycleId },
      }),
    ]);

  return computeCycleCompletionSnapshotFromRecords({
    plantingDateIso: params.plantingDate.toISOString(),
    endDateIso: effectiveEndIso,
    harvests,
    disposals,
    sales,
    expenses,
    dailyLogs: dailyLogs.map(serializeDailyLog),
    progressCount,
    todayStr,
  });
}
