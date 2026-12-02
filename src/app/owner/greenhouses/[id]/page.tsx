import { Suspense } from "react";
import { notFound } from "next/navigation";
import { GreenhouseDetailView } from "@/components/greenhouses/greenhouse-detail-view";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { getGreenhouseDetailForUser } from "@/lib/crop-cycles";
import { requirePortalSession } from "@/lib/require-route-auth";

async function OwnerGreenhouseDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [user, { id }, resolvedSearchParams] = await Promise.all([
    requirePortalSession("/owner/greenhouses"),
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
    <OwnerShell activeNav="greenhouses" user={user}>
      <GreenhouseDetailView
        initialGreenhouse={detail.greenhouse}
        initialCycles={detail.cycles}
        initialGeneralExpenses={detail.generalExpenses}
        initialAuditReport={detail.initialAuditReport}
        initialProfitPayouts={detail.profitPayouts}
        payoutManagers={detail.payoutManagers}
        currentUserRole={user.role}
        initialTab={initialTab}
        basePath="/owner/greenhouses"
      />
    </OwnerShell>
  );
}

export default function OwnerGreenhouseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerGreenhouseDetailContent
        params={params}
        searchParams={searchParams}
      />
    </Suspense>
  );
}
