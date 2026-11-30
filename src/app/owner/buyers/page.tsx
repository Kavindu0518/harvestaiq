import { Suspense } from "react";
import { BuyersCommissionView } from "@/components/buyers/buyers-commission-view";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { listBuyersWithCommissionData } from "@/lib/buyers";
import { requirePortalSession } from "@/lib/require-route-auth";

async function OwnerBuyersContent() {
  const user = await requirePortalSession("/owner/buyers");
  const initialData = await listBuyersWithCommissionData({
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
  });

  return (
    <OwnerShell activeNav="buyers" user={user}>
      <BuyersCommissionView
        initialData={initialData}
        baseGreenhousesPath="/owner/greenhouses"
        preparedByText={`${user.name || user.email} (${user.userCode})`}
      />
    </OwnerShell>
  );
}

export default function OwnerBuyersPage() {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerBuyersContent />
    </Suspense>
  );
}
