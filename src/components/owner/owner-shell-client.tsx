"use client";

import type { ReactNode } from "react";
import {
  Activity,
  FileText,
  LayoutDashboard,
  Sprout,
  Store,
  Users,
} from "lucide-react";
import {
  PortalSidebarShell,
  type PortalSidebarUserSummary,
  type SidebarNavSection,
} from "@/components/ui/portal-sidebar-shell";

export type OwnerNavKey = "overview" | "staff" | "greenhouses";

interface OwnerShellClientProps {
  activeNav: OwnerNavKey;
  user: PortalSidebarUserSummary;
  children: ReactNode;
}

const OWNER_SECTIONS: readonly SidebarNavSection[] = [
  {
    heading: "Governance",
    links: [
      {
        key: "overview",
        href: "/owner",
        label: "Overview",
        icon: LayoutDashboard,
      },
      {
        key: "staff",
        href: "/owner/staff",
        label: "Staff & Users",
        icon: Users,
      },
    ],
  },
  {
    heading: "Operations Suite",
    links: [
      {
        key: "greenhouses",
        href: "/owner/greenhouses",
        label: "Greenhouses",
        icon: Sprout,
      },
    ],
    upcoming: [
      { label: "Crop Telemetry", icon: Activity },
      { label: "Marketplace", icon: Store },
      { label: "Audit Logs", icon: FileText },
    ],
  },
];

const PAGE_HEADINGS: Record<OwnerNavKey, string> = {
  overview: "Owner Overview",
  staff: "Staff & User Directory",
  greenhouses: "Greenhouse Registry",
};

export function OwnerShellClient({
  activeNav,
  user,
  children,
}: OwnerShellClientProps) {
  return (
    <PortalSidebarShell
      brandBadge="OWNER"
      homeHref="/owner"
      homeAriaLabel="HarvestAIQ Owner Home"
      consoleLabel="Owner Console"
      pageHeading={PAGE_HEADINGS[activeNav]}
      sidebarAriaLabel="Owner sidebar navigation"
      activeNav={activeNav}
      sections={OWNER_SECTIONS}
      user={user}
    >
      {children}
    </PortalSidebarShell>
  );
}
