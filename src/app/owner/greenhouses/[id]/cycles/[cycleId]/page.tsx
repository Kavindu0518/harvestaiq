import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CropCycleDetailView } from "@/components/greenhouses/crop-cycle-detail-view";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { getCropCycleDetailForUser } from "@/lib/crop-cycles";
import { computeCycleCompletionSnapshotFromRecords } from "@/lib/crop-cycle-completion-shared";
import { listCropProgressForCycle } from "@/lib/crop-progress";
import { ensureAndGetRoutineForMonth, serializeDailyLog } from "@/lib/crop-routine";
import { getColomboCurrentMonth, getColomboTodayString } from "@/lib/crop-routine-constants";
import { listExpensesForCycle } from "@/lib/expenses";
import { listDailyActivitiesForCycle } from "@/lib/daily-activities";
import { listDisposalsForCycle, listHarvestsForCycle } from "@/lib/harvests";
import { prisma } from "@/lib/prisma";
import { listProfitPayoutsForGreenhouse } from "@/lib/profit-payouts";
import { requirePortalSession } from "@/lib/require-route-auth";
import { listSalesForCycle } from "@/lib/sales";

async function OwnerCropCycleDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; cycleId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [user, { id, cycleId }, resolvedSearchParams] = await Promise.all([
    requirePortalSession("/owner/greenhouses"),
    params,
    searchParams,
  ]);

  const requestedTab = resolvedSearchParams?.tab;
  const initialTab =
    requestedTab === "schedule" || requestedTab === "routine"
      ? "schedule"
      : requestedTab === "activities"
        ? "activities"
        : requestedTab === "gallery"
          ? "gallery"
          : requestedTab === "harvests"
            ? "harvests"
            : requestedTab === "sales"
              ? "sales"
              : requestedTab === "expenses"
                ? "expenses"
                : requestedTab === "profit-sharing" ||
                    requestedTab === "profit_sharing" ||
                    requestedTab === "profits" ||
                    requestedTab === "payouts"
                  ? "profit-sharing"
                  : "overview";

  const cycle = await getCropCycleDetailForUser(cycleId, id, {
    id: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
  });

  if (!cycle) {
    notFound();
  }

  const currentMonth = getColomboCurrentMonth();
  const todayStr = getColomboTodayString();
  const [
    progressRecords,
    routine,
    harvestData,
    disposals,
    salesData,
    expenseData,
    activitiesData,
    allDailyLogRows,
    payoutData,
  ] = await Promise.all([
    listCropProgressForCycle(cycle.id),
    ensureAndGetRoutineForMonth(cycle.id, currentMonth),
    listHarvestsForCycle(cycle.id),
    listDisposalsForCycle(cycle.id),
    listSalesForCycle(cycle.id),
    listExpensesForCycle(cycle.id),
    listDailyActivitiesForCycle(cycle.id),
    prisma.cropDailyLog.findMany({
      where: { cropCycleId: cycle.id },
    }),
    listProfitPayoutsForGreenhouse(
      cycle.greenhouseId,
      cycle.greenhouse.greenhouseCode,
      cycle.id
    ),
  ]);

  const completionSnapshot = computeCycleCompletionSnapshotFromRecords({
    plantingDateIso: cycle.plantingDate,
    endDateIso: cycle.completedAt
      ? cycle.completedAt
      : cycle.actualEndDate
        ? cycle.actualEndDate
        : `${todayStr}T00:00:00.000Z`,
    harvests: harvestData.harvests,
    disposals,
    sales: salesData.sales,
    expenses: expenseData.expenses,
    dailyLogs: allDailyLogRows.map(serializeDailyLog),
    progressCount: progressRecords.length,
    todayStr,
  });

  return (
    <OwnerShell activeNav="greenhouses" user={user}>
      <CropCycleDetailView
        cycle={cycle}
        initialProgressRecords={progressRecords}
        initialRoutineMonth={currentMonth}
        initialWeeklyTemplates={routine.weeklyTemplates}
        initialDailyLogs={routine.dailyLogs}
        initialHarvests={harvestData.harvests}
        initialDisposals={disposals}
        initialSales={salesData.sales}
        initialExpenses={expenseData.expenses}
        initialActivities={activitiesData.activities}
        initialProfitPayouts={payoutData.payouts}
        payoutManagers={payoutData.managers}
        initialCompletionSnapshot={completionSnapshot}
        initialTab={initialTab}
        currentUser={{
          id: user.id,
          userCode: user.userCode,
          name: user.name || user.email || "Owner Admin",
          role: user.role,
        }}
        basePath="/owner/greenhouses"
      />
    </OwnerShell>
  );
}

export default function OwnerCropCycleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; cycleId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerCropCycleDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
