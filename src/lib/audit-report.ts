import {
  AUDIT_MONTH_REGEX,
  type AuditActiveCycleMeta,
  type AuditCropCycleSnapshotItem,
  type AuditDisposalAdjustmentItem,
  type AuditExpenseMatrixRow,
  type AuditIncomeItem,
  type AuditObservationItem,
  type AuditStockReconciliationItem,
  type MonthlyAuditReportData,
} from "./audit-report-constants";
import {
  formatMonthHeading,
  getColomboTodayString,
  getDaysInMonth,
  resolveDayVisualStatus,
  type SerializedCropDailyLog,
} from "./crop-routine-constants";
import { formatHarvestKg, roundHarvestKg } from "./harvests-constants";
import { prisma } from "./prisma";
import {
  listAssignedManagersForGreenhouse,
  serializeProfitPayout,
} from "./profit-payouts";
import { computeProfitDistributionSummary } from "./profit-payouts-constants";
import { formatLkr, roundCurrency } from "./sales-constants";
import { formatLocationSummary } from "./sri-lanka-locations";

interface ExpenseMatrixBucket {
  key: string;
  label: string;
  cropCategories: readonly string[];
  overheadCategories: readonly string[];
}

const EXPENSE_MATRIX_BUCKETS: readonly ExpenseMatrixBucket[] = [
  {
    key: "seeds_seedlings",
    label: "Seeds / Seedlings",
    cropCategories: ["SEEDS_PLANTS"],
    overheadCategories: [],
  },
  {
    key: "fertilizer_nutrients",
    label: "Fertilizer & Nutrients",
    cropCategories: ["FERTILIZER", "NUTRIENTS"],
    overheadCategories: [],
  },
  {
    key: "crop_protection",
    label: "Crop Protection",
    cropCategories: ["INSECTICIDE", "FUNGICIDE"],
    overheadCategories: [],
  },
  {
    key: "labour",
    label: "Labour",
    cropCategories: ["LABOR"],
    overheadCategories: ["GENERAL_LABOR"],
  },
  {
    key: "packaging_transport",
    label: "Packaging & Transport",
    cropCategories: ["PACKAGING_TRANSPORT"],
    overheadCategories: [],
  },
  {
    key: "electricity_water",
    label: "Electricity & Water",
    cropCategories: [],
    overheadCategories: ["ELECTRICITY", "WATER"],
  },
  {
    key: "maintenance_equipment",
    label: "Maintenance & Equipment",
    cropCategories: [],
    overheadCategories: ["MAINTENANCE", "EQUIPMENT"],
  },
  {
    key: "other",
    label: "Other",
    cropCategories: ["OTHER"],
    overheadCategories: ["OTHER"],
  },
];

function getMonthUtcBounds(month: string): {
  monthStart: Date;
  nextMonthStart: Date;
  monthStartIso: string;
  monthEndIso: string;
} {
  const [y, m] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
  const nextMonthStart = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    monthStart,
    nextMonthStart,
    monthStartIso: `${month}-01`,
    monthEndIso: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function isValidAuditMonth(month: string): boolean {
  return AUDIT_MONTH_REGEX.test(month);
}

export async function buildMonthlyAuditReport(
  greenhouseId: string,
  month: string,
  preparedBy: { name: string; userCode: string } = {
    name: "Operations",
    userCode: "SYSTEM",
  }
): Promise<MonthlyAuditReportData | null> {
  const greenhouse = await prisma.greenhouse.findUnique({
    where: { id: greenhouseId },
    select: {
      id: true,
      greenhouseCode: true,
      name: true,
      greenhouseType: true,
      status: true,
      country: true,
      province: true,
      district: true,
      city: true,
      address: true,
      totalArea: true,
      growingArea: true,
      length: true,
      width: true,
      areaUnit: true,
    },
  });

  if (!greenhouse) {
    return null;
  }

  const { monthStart, nextMonthStart, monthStartIso, monthEndIso } =
    getMonthUtcBounds(month);
  const todayStr = getColomboTodayString();

  const cycles = await prisma.cropCycle.findMany({
    where: { greenhouseId: greenhouse.id },
    select: {
      id: true,
      cycleCode: true,
      cropName: true,
      plantingDate: true,
      actualEndDate: true,
      status: true,
    },
    orderBy: { plantingDate: "desc" },
  });

  const cycleIds = cycles.map((c) => c.id);
  const cycleMap = new Map(cycles.map((c) => [c.id, c]));

  const [
    monthlySalesRows,
    monthlyExpenseRows,
    monthlyDisposalRows,
    harvestsThroughMonthEnd,
    salesThroughMonthEnd,
    disposalsThroughMonthEnd,
    dailyLogRows,
    monthlyPayoutRows,
    payoutManagers,
  ] = await Promise.all([
    cycleIds.length > 0
      ? prisma.sale.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            saleDate: { gte: monthStart, lt: nextMonthStart },
          },
          orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }],
          include: {
            harvest: {
              select: {
                harvestCode: true,
                qualityGrade: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.expense.findMany({
      where: {
        greenhouseId: greenhouse.id,
        expenseDate: { gte: monthStart, lt: nextMonthStart },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
    cycleIds.length > 0
      ? prisma.harvestDisposal.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            disposalDate: { gte: monthStart, lt: nextMonthStart },
          },
          orderBy: [{ disposalDate: "desc" }, { createdAt: "desc" }],
          include: {
            harvest: {
              select: {
                harvestCode: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.harvest.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            harvestDate: { lt: nextMonthStart },
          },
          orderBy: [{ harvestDate: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            harvestCode: true,
            harvestDate: true,
            cropCycleId: true,
            cropName: true,
            qualityGrade: true,
            harvestQuantity: true,
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.sale.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            saleDate: { lt: nextMonthStart },
          },
          select: {
            harvestId: true,
            soldQuantity: true,
            saleDate: true,
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.harvestDisposal.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            disposalDate: { lt: nextMonthStart },
          },
          select: {
            harvestId: true,
            quantity: true,
            disposalDate: true,
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.cropDailyLog.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            logDate: {
              gte: monthStartIso,
              lte: monthEndIso,
            },
          },
        })
      : Promise.resolve([]),
    prisma.profitPayout.findMany({
      where: {
        greenhouseId: greenhouse.id,
        payoutDate: { gte: monthStart, lt: nextMonthStart },
      },
      orderBy: [{ payoutDate: "desc" }, { createdAt: "desc" }],
      include: {
        cropCycle: {
          select: {
            cycleCode: true,
            cropName: true,
          },
        },
        manager: {
          select: {
            id: true,
            name: true,
            userCode: true,
            role: true,
          },
        },
        recordedBy: {
          select: {
            name: true,
          },
        },
      },
    }),
    listAssignedManagersForGreenhouse(greenhouse.greenhouseCode),
  ]);

  // 02. Income Ledger
  let grossSalesTotal = 0;
  let sellerCommissionTotal = 0;
  let netRevenueTotal = 0;
  let monthlySoldKg = 0;
  const revenueByCycle = new Map<string, number>();

  const incomeItems: AuditIncomeItem[] = monthlySalesRows.map((row) => {
    const cycle = cycleMap.get(row.cropCycleId);
    const gross = roundCurrency(row.grossSales);
    const comm = roundCurrency(row.sellerCommission);
    const net = roundCurrency(row.netRevenue);

    grossSalesTotal += gross;
    sellerCommissionTotal += comm;
    netRevenueTotal += net;
    monthlySoldKg += row.soldQuantity;
    revenueByCycle.set(
      row.cropCycleId,
      (revenueByCycle.get(row.cropCycleId) ?? 0) + net
    );

    return {
      id: row.id,
      saleCode: row.saleCode,
      saleDate: row.saleDate.toISOString(),
      cropCycleId: row.cropCycleId,
      cycleCode: cycle?.cycleCode ?? "N/A",
      cropName: cycle?.cropName ?? "Unknown Crop",
      harvestCode: row.harvest.harvestCode,
      qualityGrade: row.harvest.qualityGrade,
      buyerName: row.buyerName,
      soldQuantity: roundHarvestKg(row.soldQuantity),
      pricePerKg: roundCurrency(row.pricePerKg),
      grossSales: gross,
      sellerCommission: comm,
      netRevenue: net,
    };
  });

  // 01 & 03. Financial Summary + Side-by-Side Expense Summary Matrix
  let totalDirectExpenses = 0;
  let directExpenseCount = 0;
  let totalOverheadExpenses = 0;
  let overheadExpenseCount = 0;
  const directExpensesByCycle = new Map<string, number>();

  const directByCategory = new Map<string, number>();
  const overheadByCategory = new Map<string, number>();

  for (const exp of monthlyExpenseRows) {
    const amt = roundCurrency(exp.amount);
    if (exp.scope === "CROP_CYCLE") {
      totalDirectExpenses += amt;
      directExpenseCount += 1;
      directByCategory.set(
        exp.category,
        (directByCategory.get(exp.category) ?? 0) + amt
      );
      if (exp.cropCycleId) {
        directExpensesByCycle.set(
          exp.cropCycleId,
          (directExpensesByCycle.get(exp.cropCycleId) ?? 0) + amt
        );
      }
    } else {
      totalOverheadExpenses += amt;
      overheadExpenseCount += 1;
      overheadByCategory.set(
        exp.category,
        (overheadByCategory.get(exp.category) ?? 0) + amt
      );
    }
  }

  const roundedGross = roundCurrency(grossSalesTotal);
  const roundedCommission = roundCurrency(sellerCommissionTotal);
  const roundedNetRevenue = roundCurrency(netRevenueTotal);
  const roundedDirect = roundCurrency(totalDirectExpenses);
  const roundedOverhead = roundCurrency(totalOverheadExpenses);
  const totalExpenses = roundCurrency(roundedDirect + roundedOverhead);
  const netProfitLoss = roundCurrency(roundedNetRevenue - totalExpenses);
  const profitMarginPct =
    roundedNetRevenue > 0
      ? Math.round(
          ((netProfitLoss / roundedNetRevenue) * 100 + Number.EPSILON) * 10
        ) / 10
      : null;

  const matchedCropCategories = new Set<string>();
  const matchedOverheadCategories = new Set<string>();

  const matrixRows: AuditExpenseMatrixRow[] = EXPENSE_MATRIX_BUCKETS.map(
    (bucket) => {
      let directAmt = 0;
      for (const cat of bucket.cropCategories) {
        matchedCropCategories.add(cat);
        directAmt += directByCategory.get(cat) ?? 0;
      }

      let overheadAmt = 0;
      for (const cat of bucket.overheadCategories) {
        matchedOverheadCategories.add(cat);
        overheadAmt += overheadByCategory.get(cat) ?? 0;
      }

      if (bucket.key === "other") {
        for (const [cat, amt] of directByCategory.entries()) {
          if (!matchedCropCategories.has(cat)) {
            directAmt += amt;
          }
        }
        for (const [cat, amt] of overheadByCategory.entries()) {
          if (!matchedOverheadCategories.has(cat)) {
            overheadAmt += amt;
          }
        }
      }

      const directRounded = roundCurrency(directAmt);
      const overheadRounded = roundCurrency(overheadAmt);
      const rowTotal = roundCurrency(directRounded + overheadRounded);
      const sharePct =
        totalExpenses > 0
          ? Math.round(
              ((rowTotal / totalExpenses) * 100 + Number.EPSILON) * 10
            ) / 10
          : 0;

      return {
        key: bucket.key,
        label: bucket.label,
        directCropExpenses: directRounded,
        greenhouseOverhead: overheadRounded,
        rowTotal,
        sharePct,
      };
    }
  );

  // 04. Stock Reconciliation (HRV-...)
  const soldThroughMonthByHarvest = new Map<string, number>();
  const soldBeforeMonthByHarvest = new Map<string, number>();
  const soldInMonthByHarvest = new Map<string, number>();

  for (const s of salesThroughMonthEnd) {
    soldThroughMonthByHarvest.set(
      s.harvestId,
      (soldThroughMonthByHarvest.get(s.harvestId) ?? 0) + s.soldQuantity
    );
    if (s.saleDate < monthStart) {
      soldBeforeMonthByHarvest.set(
        s.harvestId,
        (soldBeforeMonthByHarvest.get(s.harvestId) ?? 0) + s.soldQuantity
      );
    } else {
      soldInMonthByHarvest.set(
        s.harvestId,
        (soldInMonthByHarvest.get(s.harvestId) ?? 0) + s.soldQuantity
      );
    }
  }

  const disposedThroughMonthByHarvest = new Map<string, number>();
  const disposedBeforeMonthByHarvest = new Map<string, number>();
  const disposedInMonthByHarvest = new Map<string, number>();

  for (const d of disposalsThroughMonthEnd) {
    disposedThroughMonthByHarvest.set(
      d.harvestId,
      (disposedThroughMonthByHarvest.get(d.harvestId) ?? 0) + d.quantity
    );
    if (d.disposalDate < monthStart) {
      disposedBeforeMonthByHarvest.set(
        d.harvestId,
        (disposedBeforeMonthByHarvest.get(d.harvestId) ?? 0) + d.quantity
      );
    } else {
      disposedInMonthByHarvest.set(
        d.harvestId,
        (disposedInMonthByHarvest.get(d.harvestId) ?? 0) + d.quantity
      );
    }
  }

  const harvestedInMonthByCycle = new Map<string, number>();
  let monthlyHarvestedKg = 0;

  const stockItems: AuditStockReconciliationItem[] = [];
  let totalStockHarvestQty = 0;
  let totalStockSoldQty = 0;
  let totalStockDisposedQty = 0;
  let totalStockAvailableQty = 0;

  for (const h of harvestsThroughMonthEnd) {
    const isHarvestedInMonth = h.harvestDate >= monthStart;
    if (isHarvestedInMonth) {
      monthlyHarvestedKg += h.harvestQuantity;
      harvestedInMonthByCycle.set(
        h.cropCycleId,
        (harvestedInMonthByCycle.get(h.cropCycleId) ?? 0) + h.harvestQuantity
      );
    }

    const soldBefore = soldBeforeMonthByHarvest.get(h.id) ?? 0;
    const disposedBefore = disposedBeforeMonthByHarvest.get(h.id) ?? 0;
    const openingStock = roundHarvestKg(
      h.harvestQuantity - soldBefore - disposedBefore
    );

    const hadActivityInMonth =
      isHarvestedInMonth ||
      (soldInMonthByHarvest.get(h.id) ?? 0) > 0.001 ||
      (disposedInMonthByHarvest.get(h.id) ?? 0) > 0.001 ||
      openingStock > 0.001;

    if (!hadActivityInMonth) continue;

    const soldCumulative = roundHarvestKg(
      soldThroughMonthByHarvest.get(h.id) ?? 0
    );
    const disposedCumulative = roundHarvestKg(
      disposedThroughMonthByHarvest.get(h.id) ?? 0
    );
    const available = Math.max(
      0,
      roundHarvestKg(h.harvestQuantity - soldCumulative - disposedCumulative)
    );
    const cycle = cycleMap.get(h.cropCycleId);

    totalStockHarvestQty += h.harvestQuantity;
    totalStockSoldQty += soldCumulative;
    totalStockDisposedQty += disposedCumulative;
    totalStockAvailableQty += available;

    stockItems.push({
      id: h.id,
      harvestCode: h.harvestCode,
      harvestDate: h.harvestDate.toISOString(),
      cropCycleId: h.cropCycleId,
      cycleCode: cycle?.cycleCode ?? "N/A",
      cropName: h.cropName,
      qualityGrade: h.qualityGrade,
      harvestQuantity: roundHarvestKg(h.harvestQuantity),
      soldQuantity: soldCumulative,
      disposedQuantity: disposedCumulative,
      availableQuantity: available,
    });
  }

  // 05. Non-Sale Adjustments (DSP-...)
  let monthlyDisposedKg = 0;
  const disposalItems: AuditDisposalAdjustmentItem[] = monthlyDisposalRows.map(
    (d) => {
      const cycle = cycleMap.get(d.cropCycleId);
      const qty = roundHarvestKg(d.quantity);
      monthlyDisposedKg += qty;
      return {
        id: d.id,
        disposalCode: d.disposalCode,
        disposalDate: d.disposalDate.toISOString(),
        harvestId: d.harvestId,
        harvestCode: d.harvest.harvestCode,
        cycleCode: cycle?.cycleCode ?? "N/A",
        reason: d.reason,
        quantity: qty,
        recipientOrNote: d.recipientOrNote,
      };
    }
  );

  // 06 & 07. Routine Calendar Compliance & Crop Cycle Snapshots
  const logsByCycleDate = new Map<string, SerializedCropDailyLog>();
  for (const log of dailyLogRows) {
    logsByCycleDate.set(`${log.cropCycleId}:${log.logDate}`, {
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
      createdAt: log.createdAt.toISOString(),
      updatedAt: log.updatedAt.toISOString(),
    });
  }

  const monthDays = getDaysInMonth(month);
  const activeCropCycles: AuditActiveCycleMeta[] = [];
  const cropCycleSnapshots: AuditCropCycleSnapshotItem[] = [];

  let completedCount = 0;
  let substitutedCount = 0;
  let skippedCount = 0;
  let pendingCount = 0;

  for (const cycle of cycles) {
    const plantingDateStr = cycle.plantingDate.toISOString().slice(0, 10);
    const actualEndStr = cycle.actualEndDate
      ? cycle.actualEndDate.toISOString().slice(0, 10)
      : null;

    const overlapsMonth =
      plantingDateStr <= monthEndIso &&
      (!actualEndStr || actualEndStr >= monthStartIso);

    const cycleHarvested = roundHarvestKg(
      harvestedInMonthByCycle.get(cycle.id) ?? 0
    );
    const cycleRevenue = roundCurrency(revenueByCycle.get(cycle.id) ?? 0);
    const cycleDirectExp = roundCurrency(
      directExpensesByCycle.get(cycle.id) ?? 0
    );

    if (overlapsMonth) {
      activeCropCycles.push({
        id: cycle.id,
        cycleCode: cycle.cycleCode,
        cropName: cycle.cropName,
        plantingDate: cycle.plantingDate.toISOString(),
        status: cycle.status,
      });

      for (const dayStr of monthDays) {
        if (dayStr < plantingDateStr) continue;
        if (actualEndStr && dayStr > actualEndStr) continue;

        const log = logsByCycleDate.get(`${cycle.id}:${dayStr}`) ?? null;
        const visualStatus = resolveDayVisualStatus({
          logDate: dayStr,
          todayStr,
          plantingDateStr,
          log,
        });

        if (visualStatus === "COMPLETED") {
          completedCount += 1;
        } else if (visualStatus === "SUBSTITUTED") {
          substitutedCount += 1;
        } else if (visualStatus === "SKIPPED_OR_MISSED") {
          skippedCount += 1;
        } else {
          pendingCount += 1;
        }
      }
    }

    if (
      overlapsMonth ||
      cycleHarvested > 0 ||
      cycleRevenue > 0 ||
      cycleDirectExp > 0
    ) {
      cropCycleSnapshots.push({
        cycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        cropName: cycle.cropName,
        plantingDate: cycle.plantingDate.toISOString(),
        status: cycle.status,
        harvestedKg: cycleHarvested,
        netRevenue: cycleRevenue,
        directExpenses: cycleDirectExp,
        cycleContribution: roundCurrency(cycleRevenue - cycleDirectExp),
      });
    }
  }

  const scheduledCount =
    completedCount + substitutedCount + skippedCount + pendingCount;
  const completionRatePct = Math.round(
    (completedCount /
      Math.max(1, completedCount + substitutedCount + skippedCount)) *
      100
  );

  const monthLabel = formatMonthHeading(month);
  const remainingAvailableKg = roundHarvestKg(totalStockAvailableQty);
  const batchesWithUnsold = stockItems.filter(
    (item) => item.availableQuantity > 0.001
  ).length;

  // 08. Auto-Generated Audit Observations
  const observations: AuditObservationItem[] = [];

  if (remainingAvailableKg > 0.001) {
    observations.push({
      tone: "warning",
      text: `Month-End Unsold Stock: ${formatHarvestKg(remainingAvailableKg)} kg across ${batchesWithUnsold} harvest ${batchesWithUnsold === 1 ? "batch" : "batches"} remained available at month close. Verify storage condition and prioritize commercial dispatch or disposal reconciliation.`,
    });
  } else if (stockItems.length > 0) {
    observations.push({
      tone: "success",
      text: `Full Stock Clearance: All ${formatHarvestKg(roundHarvestKg(totalStockHarvestQty))} kg across ${stockItems.length} tracked harvest ${stockItems.length === 1 ? "batch" : "batches"} were reconciled through documented sales or non-sale adjustments.`,
    });
  } else {
    observations.push({
      tone: "info",
      text: `Stock Inventory: No active or open harvest stock batches carried into ${monthLabel}.`,
    });
  }

  if (skippedCount > 0) {
    observations.push({
      tone: "warning",
      text: `Routine Compliance Alert: ${skippedCount} routine calendar ${skippedCount === 1 ? "day was" : "days were"} marked Skipped/Missed during ${monthLabel} (${completionRatePct}% strict completion rate across ${completedCount + substitutedCount + skippedCount} elapsed scheduled days). Review agronomy logs for missed applications.`,
    });
  } else if (scheduledCount > 0) {
    observations.push({
      tone: "success",
      text: `Routine Compliance: Zero routine days were skipped during ${monthLabel} (${completionRatePct}% completion across ${scheduledCount} scheduled cycle days).`,
    });
  } else {
    observations.push({
      tone: "info",
      text: `Routine Compliance: No active crop cycle schedules fell within ${monthLabel}.`,
    });
  }

  observations.push({
    tone: "info",
    text: `Expense Verification Reminder: Confirm original supplier invoices, utility bills, and payment vouchers match the ${directExpenseCount + overheadExpenseCount} expense entries totaling ${formatLkr(totalExpenses)} (${directExpenseCount} direct crop + ${overheadExpenseCount} facility overhead) before formal sign-off.`,
  });

  const loc = formatLocationSummary(greenhouse);
  const serializedPayouts = monthlyPayoutRows.map(serializeProfitPayout);
  const profitDistributionSummary = computeProfitDistributionSummary({
    netProfit: netProfitLoss,
    payouts: serializedPayouts,
    managers: payoutManagers,
  });

  return {
    month,
    monthLabel,
    generatedAt: new Date().toISOString(),
    preparedBy,
    greenhouse: {
      id: greenhouse.id,
      code: greenhouse.greenhouseCode,
      name: greenhouse.name,
      greenhouseType: greenhouse.greenhouseType,
      status: greenhouse.status,
      locationLabel: `${loc.primary} (${loc.secondary})`,
      totalArea: greenhouse.totalArea,
      growingArea: greenhouse.growingArea,
      length: greenhouse.length,
      width: greenhouse.width,
      areaUnit: greenhouse.areaUnit,
    },
    activeCropCycles,
    financialSummary: {
      grossSales: roundedGross,
      sellerCommission: roundedCommission,
      netRevenue: roundedNetRevenue,
      salesCount: incomeItems.length,
      totalDirectExpenses: roundedDirect,
      directExpenseCount,
      totalOverheadExpenses: roundedOverhead,
      overheadExpenseCount,
      totalExpenses,
      netProfitLoss,
      profitMarginPct,
    },
    profitDistribution: {
      ...profitDistributionSummary,
      payoutCount: serializedPayouts.length,
      payouts: serializedPayouts,
    },
    incomeLedger: {
      items: incomeItems,
      totals: {
        soldQuantity: roundHarvestKg(monthlySoldKg),
        grossSales: roundedGross,
        sellerCommission: roundedCommission,
        netRevenue: roundedNetRevenue,
      },
    },
    expenseMatrix: {
      rows: matrixRows,
      totalDirectExpenses: roundedDirect,
      totalOverheadExpenses: roundedOverhead,
      totalExpenses,
    },
    stockReconciliation: {
      items: stockItems,
      totals: {
        harvestQuantity: roundHarvestKg(totalStockHarvestQty),
        soldQuantity: roundHarvestKg(totalStockSoldQty),
        disposedQuantity: roundHarvestKg(totalStockDisposedQty),
        availableQuantity: remainingAvailableKg,
        monthlyHarvestedKg: roundHarvestKg(monthlyHarvestedKg),
        monthlySoldKg: roundHarvestKg(monthlySoldKg),
        monthlyDisposedKg: roundHarvestKg(monthlyDisposedKg),
      },
    },
    disposalAdjustments: {
      items: disposalItems,
      totalQuantity: roundHarvestKg(monthlyDisposedKg),
    },
    routineCompliance: {
      scheduledCount,
      completedCount,
      substitutedCount,
      skippedCount,
      pendingCount,
      completionRatePct,
    },
    cropCycleSnapshots,
    observations,
  };
}
