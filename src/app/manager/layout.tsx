import { Suspense, type ReactNode } from "react";
import { ManagerShellClient } from "@/components/manager/manager-shell-client";
import { PortalSidebarSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { requirePortalSession } from "@/lib/require-route-auth";

async function ManagerLayoutShell({ children }: { children: ReactNode }) {
  const user = await requirePortalSession("/manager");
  return <ManagerShellClient user={user}>{children}</ManagerShellClient>;
}

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PortalSidebarSkeleton homeHref="/manager" />}>
      <ManagerLayoutShell>{children}</ManagerLayoutShell>
    </Suspense>
  );
}
