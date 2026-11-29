"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  BellRing,
  Boxes,
  CalendarClock,
  LayoutDashboard,
  Sprout,
  Wheat,
} from "lucide-react";
import {
  PortalSidebarShell,
  type PortalSidebarUserSummary,
  type SidebarNavSection,
} from "@/components/ui/portal-sidebar-shell";

interface ManagerShellClientProps {
  user: PortalSidebarUserSummary;
  children: ReactNode;
}

const MANAGER_SECTIONS: readonly SidebarNavSection[] = [
  {
    heading: "Operations",
    links: [
      {
        key: "overview",
        href: "/manager",
        label: "Overview",
        icon: LayoutDashboard,
      },
      {
        key: "greenhouses",
        href: "/manager/greenhouses",
        label: "Greenhouses",
        icon: Sprout,
      },
    ],
  },
  {
    heading: "Farm Workflows",
    upcoming: [
      { label: "Crop Cycles", href: "/manager/crops", icon: CalendarClock },
      { label: "Inputs & Stock", href: "/manager/inputs", icon: Boxes },
      { label: "Tasks & Alerts", href: "/manager/tasks", icon: BellRing },
      { label: "Harvest", href: "/manager/harvest", icon: Wheat },
    ],
  },
];

export function ManagerShellClient({
  user,
  children,
}: ManagerShellClientProps) {
  const pathname = usePathname();
  const activeNav = pathname.startsWith("/manager/greenhouses")
    ? "greenhouses"
    : "overview";
  const pageHeading =
    activeNav === "greenhouses"
      ? "Greenhouse Registry"
      : "Farm Operations Overview";

  return (
    <PortalSidebarShell
      brandBadge="MANAGER"
      homeHref="/manager"
      homeAriaLabel="HarvestAIQ Farm Manager Home"
      consoleLabel="Farm Operations"
      pageHeading={pageHeading}
      sidebarAriaLabel="Farm Manager sidebar navigation"
      activeNav={activeNav}
      sections={MANAGER_SECTIONS}
      user={user}
    >
      {children}
    </PortalSidebarShell>
  );
}
