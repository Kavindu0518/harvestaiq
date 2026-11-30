import { Suspense } from "react";
import { BuyersCommissionView } from "@/components/buyers/buyers-commission-view";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { listBuyersWithCommissionData } from "@/lib/buyers";
import { requirePortalSession } from "@/lib/require-route-auth";

async function ManagerBuyersContent() {
  const user = await requirePortalSession("/manager/buyers");
  const initialData = await listBuyersWithCommissionData({
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
  });

  return (
    <BuyersCommissionView
      initialData={initialData}
      baseGreenhousesPath="/manager/greenhouses"
      preparedByText={`${user.name || user.email} (${user.userCode})`}
    />
  );
}

export default function ManagerBuyersPage() {
  return (
    <Suspense fallback={<PortalContentSkeleton showTable />}>
      <ManagerBuyersContent />
    </Suspense>
  );
}
