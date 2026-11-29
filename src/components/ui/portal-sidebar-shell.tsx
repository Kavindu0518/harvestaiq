"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sprout,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/app/actions/signout";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

export type SidebarIconComponent = LucideIcon;

export interface SidebarNavSection {
  heading: string;
  links?: readonly {
    key: string;
    href: string;
    label: string;
    icon: SidebarIconComponent;
  }[];
  upcoming?: readonly {
    label: string;
    href?: string;
    icon: SidebarIconComponent;
  }[];
}

export interface PortalSidebarUserSummary {
  name?: string | null;
  email?: string | null;
  userCode: string;
}

interface PortalSidebarShellProps {
  brandBadge: string;
  homeHref: string;
  homeAriaLabel: string;
  consoleLabel: string;
  pageHeading: string;
  sidebarAriaLabel: string;
  activeNav: string;
  sections: readonly SidebarNavSection[];
  user: PortalSidebarUserSummary;
  children: ReactNode;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "HQ").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function SidebarNavContent({
  sections,
  activeNav,
  user,
  collapsed,
  onNavigate,
}: {
  sections: readonly SidebarNavSection[];
  activeNav: string;
  user: PortalSidebarUserSummary;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const initials = getInitials(user.name, user.email);

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-6">
        {sections.map((section) => (
          <div key={section.heading}>
            {!collapsed ? (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {section.heading}
              </p>
            ) : null}

            <ul className="space-y-1">
              {section.links?.map((item) => {
                const Icon = item.icon;
                const isActive = item.key === activeNav;

                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        collapsed ? "justify-center px-2" : ""
                      } ${
                        isActive
                          ? "bg-emerald-500/15 font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "font-medium text-slate-600 hover:bg-emerald-500/[0.08] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"
                      }`}
                    >
                      {isActive && !collapsed ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-emerald-600 dark:bg-emerald-400"
                        />
                      ) : null}
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          isActive
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                        aria-hidden="true"
                      />
                      {!collapsed ? <span>{item.label}</span> : null}
                    </Link>
                  </li>
                );
              })}

              {section.upcoming?.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <div
                      aria-disabled="true"
                      title={
                        collapsed ? `${item.label} (Coming soon)` : undefined
                      }
                      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-400 dark:text-slate-500 select-none ${
                        collapsed ? "justify-center px-2" : ""
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className="h-5 w-5 shrink-0 text-slate-400/80 dark:text-slate-500/80"
                          aria-hidden="true"
                        />
                        {!collapsed ? (
                          <span className="truncate">{item.label}</span>
                        ) : null}
                      </span>
                      {!collapsed ? (
                        <span className="shrink-0 rounded-full border border-slate-200/80 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-500">
                          Soon
                        </span>
                      ) : null}
                    </div>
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

export function PortalSidebarShell({
  brandBadge,
  homeHref,
  homeAriaLabel,
  consoleLabel,
  pageHeading,
  sidebarAriaLabel,
  activeNav,
  sections,
  user,
  children,
}: PortalSidebarShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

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

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden text-slate-900 dark:text-slate-100 flex">

      {/* Desktop Fixed Collapsible Left Sidebar (1024px+) */}
      <aside
        aria-label={sidebarAriaLabel}
        className={`hidden print:hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 border-r border-white/60 bg-white/90 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 transition-[width] duration-200 ${
          sidebarCollapsed ? "lg:w-[76px]" : "lg:w-[256px]"
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-emerald-950/[0.06] dark:border-slate-800/80 ${
            sidebarCollapsed
              ? "justify-center gap-1 px-1.5"
              : "justify-between gap-2 px-3"
          }`}
        >
          {!sidebarCollapsed ? (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href={homeHref}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs"
                    aria-hidden="true"
                  >
                    <Sprout className="h-5 w-5" />
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="flex items-center gap-1.5">
                      <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                        Harvest
                        <span className="text-emerald-600 dark:text-emerald-400">
                          AIQ
                        </span>
                      </span>
                      <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-700 uppercase dark:bg-emerald-500/15 dark:text-emerald-300">
                        {brandBadge}
                      </span>
                    </span>
                    <span className="text-[10px] font-medium tracking-wide text-slate-400 uppercase dark:text-slate-500">
                      Agritech Cloud
                    </span>
                  </span>
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <Link
                href={homeHref}
                aria-label={homeAriaLabel}
                title={`HarvestAIQ (${brandBadge})`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs"
              >
                <Sprout className="h-4 w-4" aria-hidden="true" />
              </Link>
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

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNavContent
            sections={sections}
            activeNav={activeNav}
            user={user}
            collapsed={sidebarCollapsed}
          />
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={`relative z-10 flex min-w-0 flex-1 flex-col transition-[padding] duration-200 print:pl-0 ${
          sidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-[256px]"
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
                <BrandLogo href={homeHref} compactOnMobile />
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

      {/* Mobile / Tablet Slide-over Navigation Drawer (<1024px) */}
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
          <div className="relative z-10 flex h-full w-[290px] max-w-[85vw] flex-col border-r border-white/60 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex h-14 items-center justify-between gap-2 border-b border-emerald-950/[0.08] px-4 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <BrandLogo href={homeHref} compactOnMobile />
                <span className="shrink-0 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-700 uppercase dark:bg-emerald-500/15 dark:text-emerald-300">
                  {brandBadge}
                </span>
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
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <SidebarNavContent
                sections={sections}
                activeNav={activeNav}
                user={user}
                collapsed={false}
                onNavigate={() => setMobileDrawerOpen(false)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
