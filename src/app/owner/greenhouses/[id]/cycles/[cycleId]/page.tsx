import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CropCycleDetailView } from "@/components/greenhouses/crop-cycle-detail-view";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { getCropCycleDetailForUser } from "@/lib/crop-cycles";
import { getCycleCompletionSnapshotFromDb } from "@/lib/crop-cycle-completion";
import { listCropProgressForCycle } from "@/lib/crop-progress";
import { ensureAndGetRoutineForMonth } from "@/lib/crop-routine";
import { getColomboCurrentMonth } from "@/lib/crop-routine-constants";
import { listExpensesForCycle } from "@/lib/expenses";
import { listDisposalsForCycle, listHarvestsForCycle } from "@/lib/harvests";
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
      : requestedTab === "gallery"
        ? "gallery"
        : requestedTab === "harvests"
          ? "harvests"
          : requestedTab === "sales"
            ? "sales"
            : requestedTab === "expenses"
              ? "expenses"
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
  const [
    progressRecords,
    routine,
    harvestData,
    disposals,
    salesData,
    expenseData,
    completionSnapshot,
  ] = await Promise.all([
    listCropProgressForCycle(cycle.id),
    ensureAndGetRoutineForMonth(cycle.id, currentMonth),
    listHarvestsForCycle(cycle.id),
    listDisposalsForCycle(cycle.id),
    listSalesForCycle(cycle.id),
    listExpensesForCycle(cycle.id),
    getCycleCompletionSnapshotFromDb({
      cropCycleId: cycle.id,
      plantingDate: new Date(cycle.plantingDate),
      endDate: cycle.completedAt
        ? new Date(cycle.completedAt)
        : cycle.actualEndDate
          ? new Date(cycle.actualEndDate)
          : null,
    }),
  ]);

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
