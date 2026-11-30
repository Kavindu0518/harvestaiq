import { Suspense } from "react";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { getColomboCurrentMonth } from "@/lib/crop-routine-constants";
import { buildDashboardOverview } from "@/lib/dashboard-overview";
import { requirePortalSession } from "@/lib/require-route-auth";
import { ExecutiveDashboardView } from "./executive-dashboard-view";

async function OwnerExecutiveDashboardContent({
  routePath,
}: {
  routePath: "/owner" | "/owner/dashboard";
}) {
  const user = await requirePortalSession(routePath);
  const currentMonth = getColomboCurrentMonth();
  const initialData = await buildDashboardOverview({
    userId: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
    month: currentMonth,
    basePath: "/owner/greenhouses",
  });

  return (
    <OwnerShell activeNav="overview" user={user}>
      <ExecutiveDashboardView
        portal="owner"
        initialData={initialData}
        user={{
          name: user.name,
          email: user.email,
          userCode: user.userCode,
          role: user.role,
          assignedGreenhouses: user.assignedGreenhouses,
        }}
      />
    </OwnerShell>
  );
}

export function OwnerExecutiveDashboardPage({
  routePath = "/owner",
}: {
  routePath?: "/owner" | "/owner/dashboard";
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerExecutiveDashboardContent routePath={routePath} />
    </Suspense>
  );
}

async function ManagerExecutiveDashboardContent({
  routePath,
}: {
  routePath: "/manager" | "/manager/dashboard";
}) {
  const user = await requirePortalSession(routePath);
  const currentMonth = getColomboCurrentMonth();
  const initialData = await buildDashboardOverview({
    userId: user.id,
    role: user.role,
    assignedGreenhouses: user.assignedGreenhouses,
    month: currentMonth,
    basePath: "/manager/greenhouses",
  });

  return (
    <ExecutiveDashboardView
      portal="manager"
      initialData={initialData}
      user={{
        name: user.name,
        email: user.email,
        userCode: user.userCode,
        role: user.role,
        assignedGreenhouses: user.assignedGreenhouses,
      }}
    />
  );
}

export function ManagerExecutiveDashboardPage({
  routePath = "/manager",
}: {
  routePath?: "/manager" | "/manager/dashboard";
}) {
  return (
    <Suspense fallback={<PortalContentSkeleton showTable />}>
      <ManagerExecutiveDashboardContent routePath={routePath} />
    </Suspense>
  );
}
