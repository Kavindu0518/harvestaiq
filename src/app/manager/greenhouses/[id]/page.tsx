import { Suspense } from "react";
import { notFound } from "next/navigation";
import { GreenhouseDetailView } from "@/components/greenhouses/greenhouse-detail-view";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { getGreenhouseDetailForUser } from "@/lib/crop-cycles";
import { requirePortalSession } from "@/lib/require-route-auth";

async function ManagerGreenhouseDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [user, { id }, resolvedSearchParams] = await Promise.all([
    requirePortalSession("/manager/greenhouses"),
    params,
    searchParams,
  ]);

  const requestedTab = resolvedSearchParams?.tab;
  const initialTab =
    requestedTab === "overhead" || requestedTab === "expenses"
      ? "expenses"
      : requestedTab === "audit"
        ? "audit"
        : "cycles";

  const detail = await getGreenhouseDetailForUser(id, {
    id: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
    name: user.name,
    userCode: user.userCode,
  });

  if (!detail) {
    notFound();
  }

  return (
    <GreenhouseDetailView
      initialGreenhouse={detail.greenhouse}
      initialCycles={detail.cycles}
      initialGeneralExpenses={detail.generalExpenses}
      initialAuditReport={detail.initialAuditReport}
      initialProfitPayouts={detail.profitPayouts}
      payoutManagers={detail.payoutManagers}
      currentUserRole={user.role}
      initialTab={initialTab}
      basePath="/manager/greenhouses"
    />
  );
}

export default function ManagerGreenhouseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<PortalContentSkeleton showTable />}>
      <ManagerGreenhouseDetailContent
        params={params}
        searchParams={searchParams}
      />
    </Suspense>
  );
}
