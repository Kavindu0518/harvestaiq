import type { CycleCompletionSnapshot } from "./crop-cycles-constants";
import {
  getColomboTodayString,
  resolveDayVisualStatus,
  type SerializedCropDailyLog,
} from "./crop-routine-constants";
import { roundHarvestKg } from "./harvests-constants";
import { roundCurrency } from "./sales-constants";

const DAY_MS = 86_400_000;

export function calculateInclusiveCycleDays(
  plantingDateIso: string,
  endDateIso: string
): number {
  const startStr = plantingDateIso.slice(0, 10);
  const endStr = endDateIso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr) || !/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
    return 1;
  }

  const [sy, sm, sd] = startStr.split("-").map(Number);
  const [ey, em, ed] = endStr.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (endMs < startMs) return 1;
  return Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1);
}

export function enumerateIsoDateRange(
  startStr: string,
  endStr: string
): string[] {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(startStr) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(endStr) ||
    endStr < startStr
  ) {
    return [];
  }

  const [sy, sm, sd] = startStr.split("-").map(Number);
  const [ey, em, ed] = endStr.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);

  const total = Math.min(2000, Math.floor((endMs - startMs) / DAY_MS) + 1);
  const days: string[] = [];
  for (let i = 0; i < total; i += 1) {
    days.push(new Date(startMs + i * DAY_MS).toISOString().slice(0, 10));
  }
  return days;
}

export function computeCycleCompletionSnapshotFromRecords(input: {
  plantingDateIso: string;
  endDateIso: string;
  harvests: readonly { harvestQuantity: number }[];
  disposals: readonly { quantity: number }[];
  sales: readonly {
    soldQuantity: number;
    grossSales: number;
    sellerCommission: number;
    netRevenue: number;
  }[];
  expenses: readonly { amount: number }[];
  dailyLogs: readonly SerializedCropDailyLog[];
  progressCount: number;
  todayStr?: string;
}): CycleCompletionSnapshot {
  const todayStr = input.todayStr ?? getColomboTodayString();
  const plantingDateStr = input.plantingDateIso.slice(0, 10);
  const targetEndStr = input.endDateIso.slice(0, 10);

  const totalDays = calculateInclusiveCycleDays(plantingDateStr, targetEndStr);

  const totalHarvestedKg = roundHarvestKg(
    input.harvests.reduce((sum, h) => sum + h.harvestQuantity, 0)
  );
  const totalSoldKg = roundHarvestKg(
    input.sales.reduce((sum, s) => sum + s.soldQuantity, 0)
  );
  const totalDisposedKg = roundHarvestKg(
    input.disposals.reduce((sum, d) => sum + d.quantity, 0)
  );
  const unsoldStockKg = Math.max(
    0,
    roundHarvestKg(totalHarvestedKg - totalSoldKg - totalDisposedKg)
  );

  const grossSales = roundCurrency(
    input.sales.reduce((sum, s) => sum + s.grossSales, 0)
  );
  const sellerCommission = roundCurrency(
    input.sales.reduce((sum, s) => sum + s.sellerCommission, 0)
  );
  const netRevenue = roundCurrency(
    input.sales.reduce((sum, s) => sum + s.netRevenue, 0)
  );
  const totalDirectExpenses = roundCurrency(
    input.expenses.reduce((sum, e) => sum + e.amount, 0)
  );
  const netProfitLoss = roundCurrency(netRevenue - totalDirectExpenses);
  const profitMarginPct =
    netRevenue > 0
      ? Math.round(
          ((netProfitLoss / netRevenue) * 100 + Number.EPSILON) * 10
        ) / 10
      : null;

  const logByDate = new Map<string, SerializedCropDailyLog>();
  for (const log of input.dailyLogs) {
    logByDate.set(log.logDate, log);
  }

  const evalEndStr = targetEndStr <= todayStr ? targetEndStr : todayStr;
  const cycleDays = enumerateIsoDateRange(plantingDateStr, evalEndStr);

  let routineCompletedDays = 0;
  let routineSubstitutedDays = 0;
  let routineSkippedDays = 0;

  for (const dayStr of cycleDays) {
    const log = logByDate.get(dayStr) ?? null;
    const visualStatus = resolveDayVisualStatus({
      logDate: dayStr,
      todayStr,
      plantingDateStr,
      log,
    });

    if (visualStatus === "COMPLETED") {
      routineCompletedDays += 1;
    } else if (visualStatus === "SUBSTITUTED") {
      routineSubstitutedDays += 1;
    } else if (visualStatus === "SKIPPED_OR_MISSED") {
      routineSkippedDays += 1;
    }
  }

  const routineTotalEvaluatedDays =
    routineCompletedDays + routineSubstitutedDays + routineSkippedDays;
  const routineCompletionRatePct =
    routineTotalEvaluatedDays > 0
      ? Math.round((routineCompletedDays / routineTotalEvaluatedDays) * 100)
      : 0;

  return {
    totalDays,
    totalHarvestedKg,
    totalSoldKg,
    totalDisposedKg,
    unsoldStockKg,
    harvestCount: input.harvests.length,
    disposalCount: input.disposals.length,
    salesCount: input.sales.length,
    expenseCount: input.expenses.length,
    grossSales,
    sellerCommission,
    netRevenue,
    totalDirectExpenses,
    netProfitLoss,
    profitMarginPct,
    routineCompletedDays,
    routineSubstitutedDays,
    routineSkippedDays,
    routineTotalEvaluatedDays,
    routineCompletionRatePct,
    progressCount: input.progressCount,
  };
}
