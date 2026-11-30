import { Role } from "@prisma/client";
import { calculateInclusiveCycleDays } from "./crop-cycle-completion-shared";
import { getCompletionReasonMeta } from "./crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  getDayOfWeekFromIsoDate,
  getDaysInMonth,
  resolveDayVisualStatus,
  type SerializedCropDailyLog,
} from "./crop-routine-constants";
import type {
  DashboardActivityType,
  DashboardGreenhouseMatrixItem,
  DashboardOverviewData,
  DashboardRecentActivityItem,
  DashboardSkippedAlertItem,
  DashboardTodayRoutineItem,
  DashboardTodayRoutineStatus,
  DashboardUnsoldBatchItem,
} from "./dashboard-overview-constants";
import { getExpenseCategoryMeta } from "./expenses-constants";
import { getDisposalReasonMeta, roundHarvestKg } from "./harvests-constants";
import { prisma } from "./prisma";
import { roundCurrency } from "./sales-constants";
import { formatLocationSummary } from "./sri-lanka-locations";

function getMonthBounds(month: string) {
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

function serializeLogForRoutine(row: {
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
  createdAt: Date;
  updatedAt: Date;
}): SerializedCropDailyLog {
  return {
    id: row.id,
    cropCycleId: row.cropCycleId,
    logDate: row.logDate,
    fertilizerPlanned: row.fertilizerPlanned,
    fertilizerStatus: row.fertilizerStatus,
    fertilizerActualName: row.fertilizerActualName,
    fertilizerQty: row.fertilizerQty,
    fertilizerUnit: row.fertilizerUnit,
    nutrientPlanned: row.nutrientPlanned,
    nutrientStatus: row.nutrientStatus,
    nutrientActualName: row.nutrientActualName,
    nutrientQty: row.nutrientQty,
    nutrientUnit: row.nutrientUnit,
    chemicalCategory: row.chemicalCategory,
    chemicalProductName: row.chemicalProductName,
    chemicalQty: row.chemicalQty,
    chemicalUnit: row.chemicalUnit,
    chemicalStatus: row.chemicalStatus,
    isHarvestDay: row.isHarvestDay,
    notes: row.notes,
    loggedById: row.loggedById,
    loggedByName: row.loggedByName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function resolveTodayRoutineStatus(
  log: SerializedCropDailyLog | null
): DashboardTodayRoutineStatus {
  if (!log) return "PENDING";
  const statuses = [
    log.fertilizerStatus,
    log.nutrientStatus,
    log.chemicalStatus,
  ];
  if (statuses.includes("SUBSTITUTED")) return "SUBSTITUTED";
  if (statuses.includes("SKIPPED")) return "SKIPPED";
  if (statuses.includes("COMPLETED")) {
    if (statuses.includes("PENDING")) return "PENDING";
    return "COMPLETED";
  }
  return "PENDING";
}

function buildTodayInputSummary(
  template: {
    fertilizerName: string | null;
    nutrientName: string | null;
    fungicideRequired: boolean;
    insecticideRequired: boolean;
    isHarvestDay: boolean;
  } | null,
  log: SerializedCropDailyLog | null
): { summary: string; isHarvestDay: boolean } {
  const parts: string[] = [];

  const fert =
    log?.fertilizerStatus === "SUBSTITUTED" && log.fertilizerActualName
      ? log.fertilizerActualName
      : (log?.fertilizerPlanned ?? template?.fertilizerName);
  if (fert && log?.fertilizerStatus !== "NONE") {
    parts.push(fert);
  }

  const nut =
    log?.nutrientStatus === "SUBSTITUTED" && log.nutrientActualName
      ? log.nutrientActualName
      : (log?.nutrientPlanned ?? template?.nutrientName);
  if (nut && log?.nutrientStatus !== "NONE") {
    parts.push(nut);
  }

  if (log?.chemicalStatus === "COMPLETED" && log.chemicalProductName) {
    parts.push(log.chemicalProductName);
  } else if (template?.fungicideRequired) {
    parts.push("Fungicide");
  } else if (template?.insecticideRequired) {
    parts.push("Insecticide");
  } else if (log?.chemicalCategory) {
    parts.push(
      log.chemicalCategory === "INSECTICIDE"
        ? "Insecticide"
        : log.chemicalCategory === "FUNGICIDE"
          ? "Fungicide"
          : "Treatment"
    );
  }

  const isHarvestDay = log ? log.isHarvestDay : Boolean(template?.isHarvestDay);
  if (parts.length === 0) {
    return {
      summary: isHarvestDay ? "Scheduled Harvest Day" : "Daily Inspection",
      isHarvestDay,
    };
  }

  return {
    summary: parts.join(" · "),
    isHarvestDay,
  };
}

export async function buildDashboardOverview(params: {
  userId: string;
  role: Role;
  assignedGreenhouses: string[];
  month?: string;
  basePath?: "/owner/greenhouses" | "/manager/greenhouses";
}): Promise<DashboardOverviewData> {
  const currentMonth = getColomboCurrentMonth();
  const todayStr = getColomboTodayString();
  const month = params.month ?? currentMonth;
  const basePath =
    params.basePath ??
    (params.role === Role.OWNER_ADMIN
      ? "/owner/greenhouses"
      : "/manager/greenhouses");

  const { monthStart, nextMonthStart, monthStartIso, monthEndIso } =
    getMonthBounds(month);

  // Resolve latest role/assignments and accessible greenhouses concurrently
  const [liveUser, allGreenhouses] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.userId },
      select: { role: true, assignedGreenhouses: true },
    }),
    prisma.greenhouse.findMany({
      orderBy: { greenhouseCode: "asc" },
      select: {
        id: true,
        greenhouseCode: true,
        name: true,
        status: true,
        greenhouseType: true,
        country: true,
        province: true,
        district: true,
        city: true,
        address: true,
      },
    }),
  ]);

  const effectiveRole = liveUser?.role ?? params.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? params.assignedGreenhouses;

  const hasGlobalAccess =
    effectiveRole === Role.OWNER_ADMIN || effectiveAssigned.includes("ALL");
  const scopedSet = new Set(
    effectiveAssigned
      .map((code) => code.trim())
      .filter((code) => code.length > 0 && code !== "ALL")
  );

  const greenhouses = hasGlobalAccess
    ? allGreenhouses
    : allGreenhouses.filter((g) => scopedSet.has(g.greenhouseCode));

  const greenhouseIds = greenhouses.map((g) => g.id);
  const greenhouseMap = new Map(greenhouses.map((g) => [g.id, g]));

  if (greenhouseIds.length === 0) {
    return {
      month,
      monthLabel: formatMonthHeading(month),
      currentMonth,
      todayStr,
      kpis: {
        grossSales: 0,
        sellerCommission: 0,
        netRevenue: 0,
        soldKg: 0,
        salesCount: 0,
        directCropExpenses: 0,
        generalOverheadExpenses: 0,
        totalExpenses: 0,
        netProfitLoss: 0,
        profitMarginPct: null,
        activeCyclesCount: 0,
        totalGreenhousesCount: 0,
        totalAvailableStockKg: 0,
      },
      todaysRoutines: [],
      unsoldStockBatches: [],
      recentSkippedAlerts: { count: 0, items: [] },
      greenhouseMatrix: [],
      recentActivity: [],
    };
  }

  const cycles = await prisma.cropCycle.findMany({
    where: { greenhouseId: { in: greenhouseIds } },
    orderBy: [{ plantingDate: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      cycleCode: true,
      greenhouseId: true,
      cropName: true,
      plantingDate: true,
      actualEndDate: true,
      completedAt: true,
      completionReason: true,
      status: true,
      updatedAt: true,
    },
  });

  const cycleIds = cycles.map((c) => c.id);
  const activeCycles = cycles.filter((c) => c.status === "ACTIVE");
  const activeCycleIds = activeCycles.map((c) => c.id);
  const cycleMap = new Map(cycles.map((c) => [c.id, c]));
  const todayDayOfWeek = getDayOfWeekFromIsoDate(todayStr);

  const [
    monthSales,
    monthExpenses,
    monthHarvests,
    monthDailyLogs,
    todayLogs,
    todayTemplates,
    activeHarvests,
    activeSalesAlloc,
    activeDisposalAlloc,
    recentSalesFeed,
    recentHarvestFeed,
    recentExpenseFeed,
    recentDisposalFeed,
    recentCompletedCycles,
  ] = await Promise.all([
    cycleIds.length > 0
      ? prisma.sale.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            saleDate: { gte: monthStart, lt: nextMonthStart },
          },
          select: {
            cropCycleId: true,
            soldQuantity: true,
            grossSales: true,
            sellerCommission: true,
            netRevenue: true,
          },
        })
      : Promise.resolve([]),
    prisma.expense.findMany({
      where: {
        greenhouseId: { in: greenhouseIds },
        expenseDate: { gte: monthStart, lt: nextMonthStart },
      },
      select: {
        greenhouseId: true,
        scope: true,
        amount: true,
      },
    }),
    cycleIds.length > 0
      ? prisma.harvest.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            harvestDate: { gte: monthStart, lt: nextMonthStart },
          },
          select: {
            cropCycleId: true,
            harvestQuantity: true,
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.cropDailyLog.findMany({
          where: {
            cropCycleId: { in: cycleIds },
            logDate: { gte: monthStartIso, lte: monthEndIso },
          },
          select: {
            id: true,
            cropCycleId: true,
            logDate: true,
            fertilizerPlanned: true,
            fertilizerStatus: true,
            fertilizerActualName: true,
            nutrientPlanned: true,
            nutrientStatus: true,
            nutrientActualName: true,
            chemicalCategory: true,
            chemicalProductName: true,
            chemicalStatus: true,
            isHarvestDay: true,
          },
        })
      : Promise.resolve([]),
    activeCycleIds.length > 0
      ? prisma.cropDailyLog.findMany({
          where: {
            cropCycleId: { in: activeCycleIds },
            logDate: todayStr,
          },
        })
      : Promise.resolve([]),
    activeCycleIds.length > 0
      ? prisma.cropWeeklyTemplate.findMany({
          where: {
            cropCycleId: { in: activeCycleIds },
            dayOfWeek: todayDayOfWeek,
          },
        })
      : Promise.resolve([]),
    activeCycleIds.length > 0
      ? prisma.harvest.findMany({
          where: { cropCycleId: { in: activeCycleIds } },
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
    activeCycleIds.length > 0
      ? prisma.sale.findMany({
          where: { cropCycleId: { in: activeCycleIds } },
          select: { harvestId: true, soldQuantity: true },
        })
      : Promise.resolve([]),
    activeCycleIds.length > 0
      ? prisma.harvestDisposal.findMany({
          where: { cropCycleId: { in: activeCycleIds } },
          select: { harvestId: true, quantity: true },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.sale.findMany({
          where: { cropCycleId: { in: cycleIds } },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            saleCode: true,
            saleDate: true,
            cropCycleId: true,
            soldQuantity: true,
            netRevenue: true,
            buyerName: true,
            createdAt: true,
            harvest: { select: { harvestCode: true } },
          },
        })
      : Promise.resolve([]),
    cycleIds.length > 0
      ? prisma.harvest.findMany({
          where: { cropCycleId: { in: cycleIds } },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            harvestCode: true,
            harvestDate: true,
            cropCycleId: true,
            cropName: true,
            harvestQuantity: true,
            qualityGrade: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    prisma.expense.findMany({
      where: { greenhouseId: { in: greenhouseIds } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        expenseCode: true,
        scope: true,
        greenhouseId: true,
        cropCycleId: true,
        expenseDate: true,
        category: true,
        description: true,
        amount: true,
        createdAt: true,
      },
    }),
    cycleIds.length > 0
      ? prisma.harvestDisposal.findMany({
          where: { cropCycleId: { in: cycleIds } },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            disposalCode: true,
            disposalDate: true,
            cropCycleId: true,
            reason: true,
            quantity: true,
            createdAt: true,
            harvest: { select: { harvestCode: true } },
          },
        })
      : Promise.resolve([]),
    prisma.cropCycle.findMany({
      where: {
        greenhouseId: { in: greenhouseIds },
        status: "COMPLETED",
      },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: {
        id: true,
        cycleCode: true,
        greenhouseId: true,
        cropName: true,
        completedAt: true,
        actualEndDate: true,
        completionReason: true,
        updatedAt: true,
      },
    }),
  ]);

  // 1. Monthly Executive KPIs & Per-Greenhouse Financial Accumulation
  let grossSales = 0;
  let sellerCommission = 0;
  let netRevenue = 0;
  let soldKg = 0;

  const revenueByGreenhouse = new Map<string, number>();
  for (const sale of monthSales) {
    const gSales = roundCurrency(sale.grossSales);
    const comm = roundCurrency(sale.sellerCommission);
    const net = roundCurrency(sale.netRevenue);
    grossSales += gSales;
    sellerCommission += comm;
    netRevenue += net;
    soldKg += sale.soldQuantity;

    const cycle = cycleMap.get(sale.cropCycleId);
    if (cycle) {
      revenueByGreenhouse.set(
        cycle.greenhouseId,
        (revenueByGreenhouse.get(cycle.greenhouseId) ?? 0) + net
      );
    }
  }

  let directCropExpenses = 0;
  let generalOverheadExpenses = 0;
  const directExpByGreenhouse = new Map<string, number>();
  const overheadExpByGreenhouse = new Map<string, number>();

  for (const exp of monthExpenses) {
    const amt = roundCurrency(exp.amount);
    if (exp.scope === "CROP_CYCLE") {
      directCropExpenses += amt;
      directExpByGreenhouse.set(
        exp.greenhouseId,
        (directExpByGreenhouse.get(exp.greenhouseId) ?? 0) + amt
      );
    } else {
      generalOverheadExpenses += amt;
      overheadExpByGreenhouse.set(
        exp.greenhouseId,
        (overheadExpByGreenhouse.get(exp.greenhouseId) ?? 0) + amt
      );
    }
  }

  const harvestedByGreenhouse = new Map<string, number>();
  for (const h of monthHarvests) {
    const cycle = cycleMap.get(h.cropCycleId);
    if (cycle) {
      harvestedByGreenhouse.set(
        cycle.greenhouseId,
        (harvestedByGreenhouse.get(cycle.greenhouseId) ?? 0) + h.harvestQuantity
      );
    }
  }

  grossSales = roundCurrency(grossSales);
  sellerCommission = roundCurrency(sellerCommission);
  netRevenue = roundCurrency(netRevenue);
  soldKg = roundHarvestKg(soldKg);
  directCropExpenses = roundCurrency(directCropExpenses);
  generalOverheadExpenses = roundCurrency(generalOverheadExpenses);
  const totalExpenses = roundCurrency(
    directCropExpenses + generalOverheadExpenses
  );
  const netProfitLoss = roundCurrency(netRevenue - totalExpenses);
  const profitMarginPct =
    netRevenue > 0
      ? Math.round(
          ((netProfitLoss / netRevenue) * 100 + Number.EPSILON) * 10
        ) / 10
      : null;

  // 2. Unsold Active Stock Batches & Total Available Stock
  const soldByHarvest = new Map<string, number>();
  for (const s of activeSalesAlloc) {
    soldByHarvest.set(
      s.harvestId,
      (soldByHarvest.get(s.harvestId) ?? 0) + s.soldQuantity
    );
  }
  const disposedByHarvest = new Map<string, number>();
  for (const d of activeDisposalAlloc) {
    disposedByHarvest.set(
      d.harvestId,
      (disposedByHarvest.get(d.harvestId) ?? 0) + d.quantity
    );
  }

  const unsoldStockAll: DashboardUnsoldBatchItem[] = [];
  let totalAvailableStockKg = 0;

  for (const h of activeHarvests) {
    const sold = roundHarvestKg(soldByHarvest.get(h.id) ?? 0);
    const disposed = roundHarvestKg(disposedByHarvest.get(h.id) ?? 0);
    const available = roundHarvestKg(h.harvestQuantity - sold - disposed);
    if (available <= 0.001) continue;

    totalAvailableStockKg += available;
    const cycle = cycleMap.get(h.cropCycleId);
    const gh = cycle ? greenhouseMap.get(cycle.greenhouseId) : undefined;
    if (!cycle || !gh) continue;

    unsoldStockAll.push({
      harvestId: h.id,
      harvestCode: h.harvestCode,
      harvestDate: h.harvestDate.toISOString(),
      cropName: h.cropName,
      qualityGrade: h.qualityGrade,
      harvestQuantity: roundHarvestKg(h.harvestQuantity),
      soldQuantity: sold,
      disposedQuantity: disposed,
      availableQuantity: available,
      cycleId: cycle.id,
      cycleCode: cycle.cycleCode,
      greenhouseId: gh.id,
      greenhouseCode: gh.greenhouseCode,
      greenhouseName: gh.name,
      recordSaleHref: `${basePath}/${gh.id}/cycles/${cycle.id}?tab=sales`,
    });
  }

  totalAvailableStockKg = roundHarvestKg(totalAvailableStockKg);
  const unsoldStockBatches = unsoldStockAll.slice(0, 6);

  // 3. Today's Routine Schedule across Active Cycles
  const todayLogByCycle = new Map<string, SerializedCropDailyLog>();
  for (const log of todayLogs) {
    todayLogByCycle.set(log.cropCycleId, serializeLogForRoutine(log));
  }
  const todayTemplateByCycle = new Map(
    todayTemplates.map((tpl) => [tpl.cropCycleId, tpl])
  );

  const todaysRoutines: DashboardTodayRoutineItem[] = activeCycles.map(
    (cycle) => {
      const gh = greenhouseMap.get(cycle.greenhouseId);
      const log = todayLogByCycle.get(cycle.id) ?? null;
      const tpl = todayTemplateByCycle.get(cycle.id) ?? null;
      const { summary, isHarvestDay } = buildTodayInputSummary(tpl, log);

      return {
        cycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        cropName: cycle.cropName,
        greenhouseId: cycle.greenhouseId,
        greenhouseCode: gh?.greenhouseCode ?? "GH",
        greenhouseName: gh?.name ?? "Greenhouse",
        scheduledInputSummary: summary,
        isHarvestDay,
        status: resolveTodayRoutineStatus(log),
        href: `${basePath}/${cycle.greenhouseId}/cycles/${cycle.id}?tab=schedule`,
      };
    }
  );

  // 4. Recent SKIPPED Routine Alerts & Monthly Routine Compliance per Cycle
  const monthLogByCycleDate = new Map<string, SerializedCropDailyLog>();
  const allSkippedAlerts: DashboardSkippedAlertItem[] = [];

  for (const rawLog of monthDailyLogs) {
    const log = serializeLogForRoutine({
      ...rawLog,
      fertilizerQty: null,
      fertilizerUnit: null,
      nutrientQty: null,
      nutrientUnit: null,
      chemicalQty: null,
      chemicalUnit: null,
      notes: null,
      loggedById: null,
      loggedByName: null,
      createdAt: monthStart,
      updatedAt: monthStart,
    });
    monthLogByCycleDate.set(`${log.cropCycleId}:${log.logDate}`, log);

    const skippedInputs: string[] = [];
    if (log.fertilizerStatus === "SKIPPED") {
      skippedInputs.push(log.fertilizerPlanned || "Fertilizer");
    }
    if (log.nutrientStatus === "SKIPPED") {
      skippedInputs.push(log.nutrientPlanned || "Nutrient");
    }
    if (log.chemicalStatus === "SKIPPED") {
      skippedInputs.push(
        log.chemicalCategory === "INSECTICIDE"
          ? "Insecticide"
          : log.chemicalCategory === "FUNGICIDE"
            ? "Fungicide"
            : "Treatment"
      );
    }

    if (skippedInputs.length > 0) {
      const cycle = cycleMap.get(log.cropCycleId);
      const gh = cycle ? greenhouseMap.get(cycle.greenhouseId) : undefined;
      if (cycle && gh) {
        allSkippedAlerts.push({
          id: log.id,
          logDate: log.logDate,
          cycleId: cycle.id,
          cycleCode: cycle.cycleCode,
          cropName: cycle.cropName,
          greenhouseId: gh.id,
          greenhouseCode: gh.greenhouseCode,
          skippedInputs,
          href: `${basePath}/${gh.id}/cycles/${cycle.id}?tab=schedule`,
        });
      }
    }
  }

  allSkippedAlerts.sort((a, b) => b.logDate.localeCompare(a.logDate));

  // 5. Greenhouse & Active Cycle Performance Matrix
  const monthDays = getDaysInMonth(month);
  const activeCycleByGreenhouse = new Map<
    string,
    (typeof activeCycles)[number]
  >();
  for (const ac of activeCycles) {
    if (!activeCycleByGreenhouse.has(ac.greenhouseId)) {
      activeCycleByGreenhouse.set(ac.greenhouseId, ac);
    }
  }

  const greenhouseMatrix: DashboardGreenhouseMatrixItem[] = greenhouses.map(
    (gh) => {
      const ac = activeCycleByGreenhouse.get(gh.id) ?? null;
      const ghRevenue = roundCurrency(revenueByGreenhouse.get(gh.id) ?? 0);
      const ghDirectExp = roundCurrency(
        directExpByGreenhouse.get(gh.id) ?? 0
      );
      const ghOverheadExp = roundCurrency(
        overheadExpByGreenhouse.get(gh.id) ?? 0
      );
      const ghTotalExp = roundCurrency(ghDirectExp + ghOverheadExp);
      const ghHarvested = roundHarvestKg(harvestedByGreenhouse.get(gh.id) ?? 0);
      const loc = formatLocationSummary(gh);

      let activeCycleSummary: DashboardGreenhouseMatrixItem["activeCycle"] =
        null;

      if (ac) {
        const plantingStr = ac.plantingDate.toISOString().slice(0, 10);
        let completed = 0;
        let substituted = 0;
        let skipped = 0;

        for (const dayStr of monthDays) {
          if (dayStr < plantingStr) continue;
          const log = monthLogByCycleDate.get(`${ac.id}:${dayStr}`) ?? null;
          const status = resolveDayVisualStatus({
            logDate: dayStr,
            todayStr,
            plantingDateStr: plantingStr,
            log,
          });
          if (status === "COMPLETED") completed += 1;
          else if (status === "SUBSTITUTED") substituted += 1;
          else if (status === "SKIPPED_OR_MISSED") skipped += 1;
        }

        const evaluated = completed + substituted + skipped;
        const routineCompletionRatePct =
          evaluated > 0 ? Math.round((completed / evaluated) * 100) : 0;

        activeCycleSummary = {
          cycleId: ac.id,
          cycleCode: ac.cycleCode,
          cropName: ac.cropName,
          plantingDate: ac.plantingDate.toISOString(),
          daysElapsed: calculateInclusiveCycleDays(plantingStr, todayStr),
          routineCompletionRatePct,
        };
      }

      return {
        greenhouseId: gh.id,
        code: gh.greenhouseCode,
        name: gh.name,
        status: gh.status,
        greenhouseType: gh.greenhouseType,
        locationPrimary: loc.primary,
        activeCycle: activeCycleSummary,
        monthHarvestedKg: ghHarvested,
        monthNetRevenue: ghRevenue,
        monthDirectExpenses: ghDirectExp,
        monthOverheadExpenses: ghOverheadExp,
        monthTotalExpenses: ghTotalExp,
        monthNetProfitLoss: roundCurrency(ghRevenue - ghTotalExp),
        greenhouseHref: `${basePath}/${gh.id}`,
        activeCycleHref: ac ? `${basePath}/${gh.id}/cycles/${ac.id}` : null,
        auditReportHref: `${basePath}/${gh.id}?tab=audit`,
      };
    }
  );

  // 6. Recent Operations Feed (Latest 8 Combined Events)
  const combinedFeed: DashboardRecentActivityItem[] = [];

  for (const s of recentSalesFeed) {
    const cycle = cycleMap.get(s.cropCycleId);
    const gh = cycle ? greenhouseMap.get(cycle.greenhouseId) : undefined;
    if (!cycle || !gh) continue;
    combinedFeed.push({
      id: `sale-${s.id}`,
      type: "SALE" as DashboardActivityType,
      code: s.saleCode,
      title: `Sold to ${s.buyerName}`,
      subtitle: `${cycle.cycleCode} · ${s.harvest.harvestCode}`,
      greenhouseCode: gh.greenhouseCode,
      amountLkr: roundCurrency(s.netRevenue),
      quantityKg: roundHarvestKg(s.soldQuantity),
      eventDate: s.saleDate.toISOString(),
      timestamp: s.createdAt.toISOString(),
      href: `${basePath}/${gh.id}/cycles/${cycle.id}?tab=sales`,
    });
  }

  for (const h of recentHarvestFeed) {
    const cycle = cycleMap.get(h.cropCycleId);
    const gh = cycle ? greenhouseMap.get(cycle.greenhouseId) : undefined;
    if (!cycle || !gh) continue;
    combinedFeed.push({
      id: `harvest-${h.id}`,
      type: "HARVEST" as DashboardActivityType,
      code: h.harvestCode,
      title: `Harvested ${h.cropName}`,
      subtitle: `${cycle.cycleCode} · ${h.qualityGrade.replace("_", " ")}`,
      greenhouseCode: gh.greenhouseCode,
      amountLkr: null,
      quantityKg: roundHarvestKg(h.harvestQuantity),
      eventDate: h.harvestDate.toISOString(),
      timestamp: h.createdAt.toISOString(),
      href: `${basePath}/${gh.id}/cycles/${cycle.id}?tab=harvests`,
    });
  }

  for (const e of recentExpenseFeed) {
    const gh = greenhouseMap.get(e.greenhouseId);
    if (!gh) continue;
    const cycle = e.cropCycleId ? cycleMap.get(e.cropCycleId) : undefined;
    const catMeta = getExpenseCategoryMeta(
      e.category,
      e.scope === "CROP_CYCLE" ? "CROP_CYCLE" : "GREENHOUSE_GENERAL"
    );
    combinedFeed.push({
      id: `expense-${e.id}`,
      type: "EXPENSE" as DashboardActivityType,
      code: e.expenseCode,
      title: e.description,
      subtitle: cycle
        ? `${cycle.cycleCode} · ${catMeta.label}`
        : `Overhead · ${catMeta.label}`,
      greenhouseCode: gh.greenhouseCode,
      amountLkr: roundCurrency(e.amount),
      quantityKg: null,
      eventDate: e.expenseDate.toISOString(),
      timestamp: e.createdAt.toISOString(),
      href: cycle
        ? `${basePath}/${gh.id}/cycles/${cycle.id}?tab=expenses`
        : `${basePath}/${gh.id}?tab=expenses`,
    });
  }

  for (const d of recentDisposalFeed) {
    const cycle = cycleMap.get(d.cropCycleId);
    const gh = cycle ? greenhouseMap.get(cycle.greenhouseId) : undefined;
    if (!cycle || !gh) continue;
    combinedFeed.push({
      id: `disposal-${d.id}`,
      type: "DISPOSAL" as DashboardActivityType,
      code: d.disposalCode,
      title: `${getDisposalReasonMeta(d.reason).label} Adjustment`,
      subtitle: `${cycle.cycleCode} · ${d.harvest.harvestCode}`,
      greenhouseCode: gh.greenhouseCode,
      amountLkr: null,
      quantityKg: roundHarvestKg(d.quantity),
      eventDate: d.disposalDate.toISOString(),
      timestamp: d.createdAt.toISOString(),
      href: `${basePath}/${gh.id}/cycles/${cycle.id}?tab=harvests`,
    });
  }

  for (const cc of recentCompletedCycles) {
    const gh = greenhouseMap.get(cc.greenhouseId);
    if (!gh) continue;
    const reasonMeta = getCompletionReasonMeta(cc.completionReason);
    combinedFeed.push({
      id: `cycle-${cc.id}`,
      type: "CYCLE_COMPLETED" as DashboardActivityType,
      code: cc.cycleCode,
      title: `Completed ${cc.cropName}`,
      subtitle: reasonMeta.label,
      greenhouseCode: gh.greenhouseCode,
      amountLkr: null,
      quantityKg: null,
      eventDate: (cc.completedAt ?? cc.actualEndDate ?? cc.updatedAt).toISOString(),
      timestamp: (cc.completedAt ?? cc.updatedAt).toISOString(),
      href: `${basePath}/${gh.id}/cycles/${cc.id}`,
    });
  }

  combinedFeed.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return {
    month,
    monthLabel: formatMonthHeading(month),
    currentMonth,
    todayStr,
    kpis: {
      grossSales,
      sellerCommission,
      netRevenue,
      soldKg,
      salesCount: monthSales.length,
      directCropExpenses,
      generalOverheadExpenses,
      totalExpenses,
      netProfitLoss,
      profitMarginPct,
      activeCyclesCount: activeCycles.length,
      totalGreenhousesCount: greenhouses.length,
      totalAvailableStockKg,
    },
    todaysRoutines,
    unsoldStockBatches,
    recentSkippedAlerts: {
      count: allSkippedAlerts.length,
      items: allSkippedAlerts.slice(0, 5),
    },
    greenhouseMatrix,
    recentActivity: combinedFeed.slice(0, 8),
  };
}
