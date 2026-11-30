import type { ReactNode } from "react";
import { PortalSidebarSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { OwnerShellClient, type OwnerNavKey } from "./owner-shell-client";

interface OwnerShellProps {
  activeNav: OwnerNavKey;
  user: {
    name?: string | null;
    email?: string | null;
    userCode: string;
    role?: string;
  };
  children: ReactNode;
}

export function OwnerPageSkeleton({ showTable = false }: { showTable?: boolean }) {
  return <PortalSidebarSkeleton homeHref="/owner" showTable={showTable} />;
}

export function OwnerShell({ activeNav, user, children }: OwnerShellProps) {
  return (
    <OwnerShellClient activeNav={activeNav} user={user}>
      {children}
    </OwnerShellClient>
  );
}
