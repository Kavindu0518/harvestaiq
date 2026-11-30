"use client";

import type { ReactNode } from "react";
import {
  GreenhouseLeftSidebar,
  type SidebarUserSummary,
} from "@/components/layout/greenhouse-left-sidebar";

interface ManagerShellClientProps {
  user: SidebarUserSummary;
  children: ReactNode;
}

export function ManagerShellClient({
  user,
  children,
}: ManagerShellClientProps) {
  return (
    <GreenhouseLeftSidebar portal="manager" user={user}>
      {children}
    </GreenhouseLeftSidebar>
  );
}
