import { Suspense } from "react";
import { GreenhouseManagementView } from "@/components/greenhouses/greenhouse-management-view";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { listScopedGreenhousesForUser } from "@/lib/greenhouses";
import { requirePortalSession } from "@/lib/require-route-auth";

async function ManagerGreenhousesContent({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const [user, resolvedParams] = await Promise.all([
    requirePortalSession("/manager/greenhouses"),
    searchParams,
  ]);

  const { greenhouses } = await listScopedGreenhousesForUser({
    id: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
  });

  const openCreateDrawer = resolvedParams.create === "true";

  return (
    <GreenhouseManagementView
      initialGreenhouses={greenhouses}
      basePath="/manager/greenhouses"
      initialOpenCreateDrawer={openCreateDrawer}
    />
  );
}

export default function ManagerGreenhousesPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  return (
    <Suspense fallback={<PortalContentSkeleton showTable />}>
      <ManagerGreenhousesContent searchParams={searchParams} />
    </Suspense>
  );
}
