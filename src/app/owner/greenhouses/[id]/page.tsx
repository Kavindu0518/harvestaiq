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
}: {
  params: Promise<{ id: string }>;
}) {
  const [user, { id }] = await Promise.all([
    requirePortalSession("/owner/greenhouses"),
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
    <OwnerShell activeNav="greenhouses" user={user}>
      <GreenhouseDetailView
        initialGreenhouse={detail.greenhouse}
        initialCycles={detail.cycles}
        initialGeneralExpenses={detail.generalExpenses}
        initialAuditReport={detail.initialAuditReport}
        basePath="/owner/greenhouses"
      />
    </OwnerShell>
  );
}

export default function OwnerGreenhouseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerGreenhouseDetailContent params={params} />
    </Suspense>
  );
}
