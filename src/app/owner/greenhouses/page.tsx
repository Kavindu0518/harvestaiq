import { Suspense } from "react";
import { GreenhouseManagementView } from "@/components/greenhouses/greenhouse-management-view";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { listScopedGreenhousesForUser } from "@/lib/greenhouses";
import { requirePortalSession } from "@/lib/require-route-auth";

async function OwnerGreenhousesContent({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const [user, resolvedParams] = await Promise.all([
    requirePortalSession("/owner/greenhouses"),
    searchParams,
  ]);

  const { greenhouses } = await listScopedGreenhousesForUser({
    id: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
  });

  const openCreateDrawer = resolvedParams.create === "true";

  return (
    <OwnerShell activeNav="greenhouses" user={user}>
      <GreenhouseManagementView
        initialGreenhouses={greenhouses}
        basePath="/owner/greenhouses"
        initialOpenCreateDrawer={openCreateDrawer}
      />
    </OwnerShell>
  );
}

export default function OwnerGreenhousesPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerGreenhousesContent searchParams={searchParams} />
    </Suspense>
  );
}
