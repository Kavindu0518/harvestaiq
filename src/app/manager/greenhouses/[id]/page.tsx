import { Suspense } from "react";
import { notFound } from "next/navigation";
import { GreenhouseDetailView } from "@/components/greenhouses/greenhouse-detail-view";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { getGreenhouseDetailForUser } from "@/lib/crop-cycles";
import { requirePortalSession } from "@/lib/require-route-auth";

async function ManagerGreenhouseDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [user, { id }] = await Promise.all([
    requirePortalSession("/manager/greenhouses"),
    params,
  ]);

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
      basePath="/manager/greenhouses"
    />
  );
}

export default function ManagerGreenhouseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PortalContentSkeleton showTable />}>
      <ManagerGreenhouseDetailContent params={params} />
    </Suspense>
  );
}
