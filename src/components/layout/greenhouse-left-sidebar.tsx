"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BadgePercent,
  Building2,
  CalendarClock,
  Camera,
  ClipboardList,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Users,
  Warehouse,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/app/actions/signout";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type {
  NavigationContextPayload,
  NavigationGreenhouseItem,
} from "@/lib/navigation-context";

export const NAV_CONTEXT_REFRESH_EVENT = "harvestaiq:nav-refresh";

export function dispatchNavContextRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_CONTEXT_REFRESH_EVENT));
  }
}

let cachedNavContext: NavigationContextPayload | null = null;
let cachedNavContextAt = 0;
const NAV_CONTEXT_TTL_MS = 30_000;

function getNavContextSessionKey(
  portal: "owner" | "manager",
  userCode: string
): string {
  return `harvestaiq:nav-context:${portal}:${userCode}`;
}

function readStoredNavContext(
  key: string
): { data: NavigationContextPayload; fetchedAt: number } | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      data?: NavigationContextPayload;
      fetchedAt?: number;
    } | null;
    if (
      parsed?.data &&
      Array.isArray(parsed.data.greenhouses) &&
      typeof parsed.fetchedAt === "number"
    ) {
      return { data: parsed.data, fetchedAt: parsed.fetchedAt };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredNavContext(key: string, data: NavigationContextPayload) {
  try {
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ data, fetchedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota or SSR errors
  }
}

export interface SidebarUserSummary {
  name?: string | null;
  email?: string | null;
  userCode: string;
  role?: string;
}

interface GreenhouseLeftSidebarProps {
  portal: "owner" | "manager";
  user: SidebarUserSummary;
  children: ReactNode;
}

interface NavLinkItem {
  key: string;
  label: string;
  href: string | null;
  icon: LucideIcon;
  isActive: boolean;
  disabled?: boolean;
  disabledTooltip?: string;
  badgeText?: string;
}

interface NavSectionGroup {
  heading: string;
  items: NavLinkItem[];
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "HQ").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getStorageKey(portal: "owner" | "manager"): string {
  return `harvestaiq:selected-gh:${portal}`;
}

const SELECTED_GH_EVENT = "harvestaiq:selected-gh-change";

function subscribeSelectedGreenhouse(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SELECTED_GH_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SELECTED_GH_EVENT, callback);
  };
}

function GreenhouseLeftSidebarInner({
  portal,
  user,
  children,
}: GreenhouseLeftSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const rolePrefix = portal === "owner" ? "/owner" : "/manager";
  const isOwner = portal === "owner" || user.role === "OWNER_ADMIN";
  const brandBadge = portal === "owner" ? "OWNER" : "MANAGER";
  const consoleLabel = portal === "owner" ? "Owner Console" : "Farm Operations";
  const homeHref = `${rolePrefix}/dashboard`;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [navContext, setNavContext] = useState<NavigationContextPayload | null>(
    () => cachedNavContext
  );
  const storedGreenhouseId = useSyncExternalStore(
    subscribeSelectedGreenhouse,
    () => {
      try {
        return window.localStorage.getItem(getStorageKey(portal));
      } catch {
        return null;
      }
    },
    () => null
  );

  // Extract greenhouseId & cycleId directly from URL if user is inside a greenhouse/cycle route
  const urlMatch = useMemo(() => {
    const cycleMatch = pathname.match(
      /^\/(?:owner|manager)\/greenhouses\/([^/]+)\/cycles\/([^/]+)/
    );
    if (cycleMatch) {
      return { ghId: cycleMatch[1], cycleId: cycleMatch[2] };
    }
    const ghMatch = pathname.match(
      /^\/(?:owner|manager)\/greenhouses\/([^/]+)/
    );
    if (ghMatch && ghMatch[1] !== "new") {
      return { ghId: ghMatch[1], cycleId: null };
    }
    return { ghId: null, cycleId: null };
  }, [pathname]);

  const rawTabParam = searchParams.get("tab")?.trim().toLowerCase() ?? "";

  useEffect(() => {
    let cancelled = false;
    const sessionKey = getNavContextSessionKey(portal, user.userCode);

    const stored = !cachedNavContext ? readStoredNavContext(sessionKey) : null;
    if (stored) {
      cachedNavContext = stored.data;
      cachedNavContextAt = stored.fetchedAt;
    }

    function fetchNavContext(force = false) {
      const age = Date.now() - cachedNavContextAt;
      if (!force && cachedNavContext && age < NAV_CONTEXT_TTL_MS) {
        if (stored) {
          setNavContext(stored.data);
        }
        return;
      }

      fetch("/api/navigation/context", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      })
        .then(async (response) => {
          if (!response.ok) return null;
          return (await response
            .json()
            .catch(() => null)) as NavigationContextPayload | null;
        })
        .then((payload) => {
          if (cancelled || !payload || !Array.isArray(payload.greenhouses)) {
            return;
          }
          cachedNavContext = payload;
          cachedNavContextAt = Date.now();
          writeStoredNavContext(sessionKey, payload);
          setNavContext(payload);
        })
        .catch(() => {
          // Fail softly; keep cached nav if available
        });
    }

    // Hydrate from sessionStorage on cold mount if available, then revalidate softly
    if (stored) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setNavContext(stored.data);
        }
      });
    }
    fetchNavContext(false);

    function handleRefreshEvent() {
      fetchNavContext(true);
    }

    window.addEventListener(NAV_CONTEXT_REFRESH_EVENT, handleRefreshEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(NAV_CONTEXT_REFRESH_EVENT, handleRefreshEvent);
    };
  }, [portal, user.userCode]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileDrawerOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileDrawerOpen]);

  const greenhouses = useMemo(
    () => navContext?.greenhouses ?? [],
    [navContext]
  );

  const selectedGreenhouse: NavigationGreenhouseItem | null = useMemo(() => {
    if (greenhouses.length === 0) return null;

    if (urlMatch.ghId) {
      const fromUrl = greenhouses.find((g) => g.id === urlMatch.ghId);
      if (fromUrl) return fromUrl;
    }

    if (storedGreenhouseId) {
      const fromStore = greenhouses.find((g) => g.id === storedGreenhouseId);
      if (fromStore) return fromStore;
    }

    return (
      greenhouses.find((g) => g.activeCycle !== null) ?? greenhouses[0] ?? null
    );
  }, [greenhouses, urlMatch.ghId, storedGreenhouseId]);

  const activeCycle = selectedGreenhouse?.activeCycle ?? null;

  function handleSelectGreenhouse(nextId: string) {
    try {
      window.localStorage.setItem(getStorageKey(portal), nextId);
      window.dispatchEvent(new CustomEvent(SELECTED_GH_EVENT));
    } catch {
      // Ignore storage access issues
    }

    const nextGh = greenhouses.find((g) => g.id === nextId);
    if (!nextGh) return;

    // If user is currently viewing a specific greenhouse or cycle page, switch smoothly to the newly picked greenhouse
    if (urlMatch.ghId && urlMatch.ghId !== nextId) {
      if (urlMatch.cycleId && nextGh.activeCycle) {
        const suffix = rawTabParam ? `?tab=${encodeURIComponent(rawTabParam)}` : "";
        router.push(
          `${rolePrefix}/greenhouses/${nextGh.id}/cycles/${nextGh.activeCycle.id}${suffix}`
        );
      } else {
        const suffix =
          !urlMatch.cycleId && rawTabParam
            ? `?tab=${encodeURIComponent(rawTabParam)}`
            : "";
        router.push(`${rolePrefix}/greenhouses/${nextGh.id}${suffix}`);
      }
      setMobileDrawerOpen(false);
    }
  }

  const normalizedCycleTab = useMemo(() => {
    if (!urlMatch.cycleId) return "";
    if (rawTabParam === "gallery" || rawTabParam === "progress") {
      return "progress";
    }
    if (rawTabParam === "schedule" || rawTabParam === "routine") {
      return "routine";
    }
    if (
      rawTabParam === "profit-sharing" ||
      rawTabParam === "profit_sharing" ||
      rawTabParam === "profits" ||
      rawTabParam === "payouts"
    ) {
      return "profit-sharing";
    }
    return rawTabParam || "overview";
  }, [urlMatch.cycleId, rawTabParam]);

  const normalizedGhTab = useMemo(() => {
    if (!urlMatch.ghId || urlMatch.cycleId) return "";
    if (rawTabParam === "expenses" || rawTabParam === "overhead") {
      return "overhead";
    }
    if (rawTabParam === "audit") {
      return "audit";
    }
    return "cycles";
  }, [urlMatch.ghId, urlMatch.cycleId, rawTabParam]);

  const selectedGhId = selectedGreenhouse?.id ?? null;
  const activeCycleId = activeCycle?.id ?? null;
  const isSelectedCycleRoute =
    Boolean(urlMatch.cycleId) && urlMatch.cycleId === activeCycleId;
  const isSelectedGhRoute =
    Boolean(urlMatch.ghId) &&
    urlMatch.ghId === selectedGhId &&
    !urlMatch.cycleId;

  const sections: NavSectionGroup[] = useMemo(() => {
    const cyclePrefix =
      selectedGhId && activeCycleId
        ? `${rolePrefix}/greenhouses/${selectedGhId}/cycles/${activeCycleId}`
        : null;
    const ghPrefix = selectedGhId
      ? `${rolePrefix}/greenhouses/${selectedGhId}`
      : null;

    const overviewItems: NavLinkItem[] = [
      {
        key: "dashboard",
        label: "Executive Dashboard",
        href: `${rolePrefix}/dashboard`,
        icon: LayoutDashboard,
        isActive:
          pathname === rolePrefix || pathname === `${rolePrefix}/dashboard`,
      },
      {
        key: "greenhouses",
        label: "Greenhouses",
        href: `${rolePrefix}/greenhouses`,
        icon: Warehouse,
        isActive: pathname === `${rolePrefix}/greenhouses`,
      },
      {
        key: "buyers",
        label: "Buyers & Commissions",
        href: `${rolePrefix}/buyers`,
        icon: Building2,
        isActive: pathname.startsWith(`${rolePrefix}/buyers`),
      },
    ];

    const cycleHeading = activeCycle
      ? `Active Crop Cycle (${activeCycle.cycleCode})`
      : "Active Crop Cycle";

    const noCycleTooltip = selectedGreenhouse
      ? "No active cycle"
      : "Select or create a greenhouse first";

    const cycleItems: NavLinkItem[] = [
      {
        key: "progress",
        label: "Progress Gallery",
        href: cyclePrefix ? `${cyclePrefix}?tab=progress` : null,
        icon: Camera,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "progress",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "routine",
        label: "Routine Calendar",
        href: cyclePrefix ? `${cyclePrefix}?tab=routine` : null,
        icon: CalendarClock,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "routine",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "activities",
        label: "Daily Activities",
        href: cyclePrefix ? `${cyclePrefix}?tab=activities` : null,
        icon: ClipboardList,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "activities",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "harvests",
        label: "Harvests & Stock",
        href: cyclePrefix ? `${cyclePrefix}?tab=harvests` : null,
        icon: Wheat,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "harvests",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "sales",
        label: "Sales Ledger",
        href: cyclePrefix ? `${cyclePrefix}?tab=sales` : null,
        icon: DollarSign,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "sales",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "expenses",
        label: "Cycle Expenses",
        href: cyclePrefix ? `${cyclePrefix}?tab=expenses` : null,
        icon: Receipt,
        isActive: isSelectedCycleRoute && normalizedCycleTab === "expenses",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
      {
        key: "profit-sharing",
        label: "Profit Sharing",
        href: cyclePrefix ? `${cyclePrefix}?tab=profit-sharing` : null,
        icon: BadgePercent,
        isActive:
          isSelectedCycleRoute && normalizedCycleTab === "profit-sharing",
        disabled: !cyclePrefix,
        disabledTooltip: noCycleTooltip,
      },
    ];

    const ghHeading = selectedGreenhouse
      ? `Greenhouse Finance & Audit (${selectedGreenhouse.code})`
      : "Greenhouse Finance & Audit";

    const ghItems: NavLinkItem[] = [
      {
        key: "gh-cycles",
        label: "Crop Cycles",
        href: ghPrefix ? `${ghPrefix}?tab=cycles` : null,
        icon: Layers,
        isActive: isSelectedGhRoute && normalizedGhTab === "cycles",
        disabled: !ghPrefix,
        disabledTooltip: "No greenhouse selected",
      },
      {
        key: "gh-overhead",
        label: "General Overhead",
        href: ghPrefix ? `${ghPrefix}?tab=overhead` : null,
        icon: Receipt,
        isActive: isSelectedGhRoute && normalizedGhTab === "overhead",
        disabled: !ghPrefix,
        disabledTooltip: "No greenhouse selected",
      },
      {
        key: "gh-audit",
        label: "Monthly Audit & Reports",
        href: ghPrefix ? `${ghPrefix}?tab=audit` : null,
        icon: FileSpreadsheet,
        isActive: isSelectedGhRoute && normalizedGhTab === "audit",
        disabled: !ghPrefix,
        disabledTooltip: "No greenhouse selected",
      },
    ];

    const groups: NavSectionGroup[] = [
      { heading: "Overview", items: overviewItems },
      { heading: cycleHeading, items: cycleItems },
      { heading: ghHeading, items: ghItems },
    ];

    if (isOwner) {
      groups.push({
        heading: "Administration",
        items: [
          {
            key: "staff",
            label: "Users & Staff",
            href: "/owner/staff",
            icon: Users,
            isActive: pathname.startsWith("/owner/staff"),
          },
          {
            key: "audit-logs",
            label: "Audit Logs",
            href: null,
            icon: FileText,
            isActive: false,
            disabled: true,
            disabledTooltip: "Audit log viewer coming soon",
            badgeText: "Soon",
          },
        ],
      });
    }

    return groups;
  }, [
    rolePrefix,
    pathname,
    selectedGhId,
    activeCycleId,
    activeCycle,
    selectedGreenhouse,
    isSelectedCycleRoute,
    normalizedCycleTab,
    isSelectedGhRoute,
    normalizedGhTab,
    isOwner,
  ]);

  const pageHeading = useMemo(() => {
    if (pathname === rolePrefix || pathname === `${rolePrefix}/dashboard`) {
      return "Executive Dashboard";
    }
    if (pathname === `${rolePrefix}/greenhouses`) {
      return "Greenhouse Registry";
    }
    if (pathname.startsWith(`${rolePrefix}/buyers`)) {
      return "Buyers & Commission Ledger";
    }
    if (pathname.startsWith("/owner/staff")) {
      return "Users & Staff Directory";
    }
    if (urlMatch.cycleId) {
      switch (normalizedCycleTab) {
        case "progress":
          return "Crop Progress Gallery";
        case "routine":
          return "Routine Calendar";
        case "activities":
          return "Daily Activities";
        case "harvests":
          return "Harvests & Stock";
        case "sales":
          return "Sales Ledger";
        case "expenses":
          return "Cycle Expenses";
        default:
          return "Crop Cycle Workspace";
      }
    }
    if (urlMatch.ghId) {
      switch (normalizedGhTab) {
        case "overhead":
          return "General Overhead";
        case "audit":
          return "Monthly Audit & Reports";
        default:
          return selectedGreenhouse
            ? `${selectedGreenhouse.code} · Crop Cycles`
            : "Greenhouse Detail";
      }
    }
    return portal === "owner" ? "Owner Overview" : "Farm Operations";
  }, [
    pathname,
    rolePrefix,
    urlMatch.cycleId,
    urlMatch.ghId,
    normalizedCycleTab,
    normalizedGhTab,
    selectedGreenhouse,
    portal,
  ]);

  const initials = getInitials(user.name, user.email);

  function renderSidebarBody(
    collapsed: boolean,
    onNavigate?: () => void
  ) {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="space-y-4">
          {/* Top Active Greenhouse Switcher */}
          {!collapsed ? (
            <div className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9]/90 p-2.5 shadow-2xs backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-800/70">
              <div className="flex items-center justify-between gap-1.5 px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Active Facility
                </span>
                {activeCycle ? (
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    {activeCycle.cycleCode}
                  </span>
                ) : selectedGreenhouse ? (
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    Idle
                  </span>
                ) : null}
              </div>

              {greenhouses.length > 0 && selectedGreenhouse ? (
                <div className="mt-1.5">
                  <label htmlFor={`gh-switcher-${portal}-${onNavigate ? "m" : "d"}`} className="sr-only">
                    Switch active greenhouse
                  </label>
                  <select
                    id={`gh-switcher-${portal}-${onNavigate ? "m" : "d"}`}
                    value={selectedGreenhouse.id}
                    onChange={(e) => handleSelectGreenhouse(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-emerald-950/[0.08] bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {greenhouses.map((gh) => (
                      <option key={gh.id} value={gh.id}>
                        {gh.code} • {gh.name}
                      </option>
                    ))}
                  </select>
                  {activeCycle ? (
                    <p className="mt-1 truncate px-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {activeCycle.cropName}
                    </p>
                  ) : (
                    <p className="mt-1 truncate px-1 text-[11px] text-slate-500 dark:text-slate-400">
                      No active crop cycle
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 px-1 text-xs text-slate-500 dark:text-slate-400">
                  {navContext === null
                    ? "Loading facilities..."
                    : "No greenhouses yet"}
                </p>
              )}
            </div>
          ) : selectedGreenhouse ? (
            <div
              title={`${selectedGreenhouse.code} • ${selectedGreenhouse.name}${
                activeCycle ? ` (${activeCycle.cycleCode})` : " (No active cycle)"
              }`}
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 font-mono text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300"
            >
              {selectedGreenhouse.code}
            </div>
          ) : null}

          {/* Grouped Navigation Sections */}
          {sections.map((section) => (
            <div key={section.heading}>
              {!collapsed ? (
                <p className="mb-1.5 truncate px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {section.heading}
                </p>
              ) : (
                <div className="my-1.5 border-t border-slate-200/70 dark:border-slate-800" />
              )}

              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;

                  if (item.disabled || !item.href) {
                    return (
                      <li key={item.key}>
                        <div
                          aria-disabled="true"
                          title={
                            item.disabledTooltip ||
                            (collapsed ? item.label : undefined)
                          }
                          className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-400/90 dark:text-slate-500 select-none cursor-not-allowed ${
                            collapsed ? "justify-center px-2" : ""
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className="h-4 w-4 shrink-0 text-slate-400/75 dark:text-slate-600"
                              aria-hidden="true"
                            />
                            {!collapsed ? (
                              <span className="truncate">{item.label}</span>
                            ) : null}
                          </span>
                          {!collapsed && item.badgeText ? (
                            <span className="shrink-0 rounded-full border border-slate-200/80 bg-slate-100/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-500">
                              {item.badgeText}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={item.isActive ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        className={`relative flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                          collapsed ? "justify-center px-2" : ""
                        } ${
                          item.isActive
                            ? "border border-emerald-500/30 bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300"
                            : "border border-transparent font-medium text-slate-600 hover:bg-emerald-500/[0.08] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"
                        }`}
                      >
                        {item.isActive && !collapsed ? (
                          <span
                            aria-hidden="true"
                            className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-emerald-600 dark:bg-emerald-400"
                          />
                        ) : null}
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            item.isActive
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        {!collapsed ? (
                          <span className="truncate">{item.label}</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Profile Card */}
        <div className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${user.name || "Portal User"} (${user.userCode})`}
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-emerald-900 text-xs font-bold text-emerald-50 shadow-xs dark:bg-emerald-700"
              >
                <span>{initials}</span>
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                />
              </div>
              <ThemeToggle />
              <form action={signOutAction}>
                <button
                  type="submit"
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/75 bg-white/75 p-3 shadow-xs backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-800/70 dark:shadow-none">
              <div className="flex items-center gap-3">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-xs font-bold text-emerald-50 dark:bg-emerald-700">
                  <span>{initials}</span>
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {user.name || "HarvestAIQ User"}
                  </p>
                  {user.email ? (
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  ) : null}
                  <p className="mt-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {user.userCode}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-emerald-950/[0.06] pt-2.5 dark:border-slate-700/70">
                <ThemeToggle />
                <form action={signOutAction} className="flex-1">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-950/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Fixed Collapsible Left Sidebar (1024px+) */}
      <aside
        aria-label={`${consoleLabel} navigation`}
        className={`hidden print:hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 border-r border-white/60 bg-white/90 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 transition-[width] duration-200 ${
          sidebarCollapsed ? "lg:w-[76px]" : "lg:w-[264px]"
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-emerald-950/[0.06] dark:border-slate-800/80 ${
            sidebarCollapsed
              ? "justify-center gap-1 px-1"
              : "justify-between gap-2 px-3"
          }`}
        >
          {!sidebarCollapsed ? (
            <>
              <div className="min-w-0 flex-1">
                <BrandLogo
                  variant="compact"
                  href={homeHref}
                  badge={brandBadge}
                  subtitle="Agritech Cloud"
                  size="md"
                />
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <BrandLogo
                variant="compact"
                href={homeHref}
                ariaLabel={`HarvestAIQ ${consoleLabel}`}
                iconOnly
                size="sm"
              />
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {renderSidebarBody(sidebarCollapsed)}
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={`relative z-10 flex min-w-0 flex-1 flex-col transition-[padding] duration-200 print:pl-0 ${
          sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[264px]"
        }`}
      >
        <header className="sticky top-0 z-20 border-b border-white/50 bg-white/75 backdrop-blur-md dark:border-slate-800/70 dark:bg-slate-900/75 print:hidden">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileDrawerOpen}
                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/70 bg-white/80 text-slate-700 shadow-2xs hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <div className="min-w-0 lg:hidden">
                <BrandLogo
                  variant="compact"
                  href={homeHref}
                  compactOnMobile
                  size="md"
                />
              </div>

              <div className="hidden lg:flex lg:items-center lg:gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                  {consoleLabel}
                </span>
                <span
                  className="text-slate-400 dark:text-slate-600"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {pageHeading}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden lg:inline-flex items-center rounded-full border border-white/80 bg-white/85 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-800 shadow-xs backdrop-blur-sm dark:border-emerald-800/80 dark:bg-emerald-950/70 dark:text-emerald-300">
                {user.userCode}
              </span>
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Mobile / Tablet Slide-Over Navigation Drawer (<1024px) */}
      {mobileDrawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs dark:bg-slate-950/75"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[296px] max-w-[85vw] flex-col border-r border-white/60 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-emerald-950/[0.08] px-3.5 dark:border-slate-800">
              <div className="min-w-0 flex-1">
                <BrandLogo
                  variant="compact"
                  href={homeHref}
                  badge={brandBadge}
                  subtitle="Agritech Cloud"
                  size="md"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3">
              {renderSidebarBody(false, () => setMobileDrawerOpen(false))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function GreenhouseLeftSidebar(props: GreenhouseLeftSidebarProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full p-4 lg:pl-[264px]">
          {props.children}
        </div>
      }
    >
      <GreenhouseLeftSidebarInner {...props} />
    </Suspense>
  );
}
