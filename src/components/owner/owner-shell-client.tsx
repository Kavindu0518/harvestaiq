"use client";

import type { ReactNode } from "react";
import {
  GreenhouseLeftSidebar,
  type SidebarUserSummary,
} from "@/components/layout/greenhouse-left-sidebar";

export type OwnerNavKey = "overview" | "staff" | "greenhouses" | "buyers";

interface OwnerShellClientProps {
  activeNav: OwnerNavKey;
  user: SidebarUserSummary;
  children: ReactNode;
}

export function OwnerShellClient({
  user,
  children,
}: OwnerShellClientProps) {
  return (
    <GreenhouseLeftSidebar portal="owner" user={user}>
      {children}
    </GreenhouseLeftSidebar>
  );
}
