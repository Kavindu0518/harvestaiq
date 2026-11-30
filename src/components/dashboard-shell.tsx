import Link from "next/link";
import type { Role } from "@prisma/client";
import { BrandLogo } from "./brand-logo";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { HeroSignedInCard, PageHeroBanner } from "./ui/page-hero-banner";

const ROLE_EYEBROWS: Record<Role, string> = {
  OWNER_ADMIN: "OWNER / ADMINISTRATOR",
  FARM_MANAGER: "FARM OPERATIONS",
  AGRONOMIST: "AGRONOMY & CROP HEALTH",
  GREENHOUSE_TECH: "GREENHOUSE TELEMETRY",
  BUYER: "WHOLESALE MARKETPLACE",
};

interface DashboardNavLink {
  href: string;
  label: string;
}

interface DashboardModule {
  title: string;
  description: string;
  badge: string;
}

interface DashboardShellProps {
  eyebrow?: string;
  portalTitle: string;
  portalSubtitle: string;
  user: {
    name?: string | null;
    email?: string | null;
    userCode: string;
    role: Role;
    assignedGreenhouses: string[];
  };
  navLinks?: DashboardNavLink[];
  modules: DashboardModule[];
}

export function DashboardSkeleton() {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col">
      <header className="relative z-20 border-b border-white/50 bg-white/75 backdrop-blur-md dark:border-slate-800/70 dark:bg-slate-900/75">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <BrandLogo href="/" compactOnMobile />
          <div className="h-11 w-28 animate-pulse rounded-xl bg-white/80 dark:bg-slate-800" />
        </div>
      </header>
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="h-44 animate-pulse rounded-2xl border border-white/30 bg-emerald-950/60 backdrop-blur-md" />
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-white/70 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85"
            />
          ))}
        </div>
      </main>
    </div>
  );
}

export function DashboardShell({
  eyebrow,
  portalTitle,
  portalSubtitle,
  user,
  navLinks = [],
  modules,
}: DashboardShellProps) {
  const greenhouses =
    user.assignedGreenhouses.length > 0 ? user.assignedGreenhouses : [];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col">

      <header className="sticky top-0 z-20 border-b border-white/50 bg-white/75 backdrop-blur-md dark:border-slate-800/70 dark:bg-slate-900/75">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 lg:px-8">
          <BrandLogo href="/" compactOnMobile />

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline-flex min-h-[36px] items-center rounded-full border border-white/80 bg-white/85 px-3 py-1 font-mono text-xs font-semibold text-emerald-800 shadow-xs dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              {user.userCode}
            </span>

            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>

        {navLinks.length > 0 ? (
          <nav
            aria-label="Portal navigation"
            className="border-t border-white/40 bg-white/55 backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/70"
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3 py-1.5 sm:px-6 lg:px-8">
              {navLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-[44px] items-center rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-emerald-500/10 hover:text-emerald-800 transition-colors dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-6 lg:px-8">
        <PageHeroBanner
          eyebrow={eyebrow ?? ROLE_EYEBROWS[user.role]}
          title={portalTitle}
          description={portalSubtitle}
          rightSlot={
            <HeroSignedInCard
              name={user.name}
              email={user.email}
              assignedGreenhouses={user.assignedGreenhouses}
            />
          }
        />

        <section
          aria-label="Account summary"
          className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Account Name
            </p>
            <p className="mt-1.5 truncate text-lg font-bold text-slate-900 dark:text-slate-100">
              {user.name || "—"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              User Code
            </p>
            <p className="mt-1.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {user.userCode}
            </p>
          </div>

          <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Assigned Role
            </p>
            <p className="mt-1.5 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              {user.role}
            </p>
          </div>

          <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Assigned Greenhouses
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {greenhouses.length > 0 ? (
                greenhouses.map((gh) => (
                  <span
                    key={gh}
                    className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                  >
                    {gh === "ALL" ? "ALL Greenhouses" : gh}
                  </span>
                ))
              ) : (
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  None assigned
                </span>
              )}
            </div>
          </div>
        </section>

        <section aria-label="Portal modules" className="mt-5">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Workspace Modules
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => (
              <article
                key={mod.title}
                className="flex flex-col justify-between rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-shadow hover:shadow-[0_12px_28px_-4px_rgba(6,78,59,0.14)] dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
              >
                <div>
                  <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
                    {mod.badge}
                  </span>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
