import { Suspense } from "react";
import Link from "next/link";
import { ShieldCheck, TrendingUp, Users } from "lucide-react";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { UserKpiCards } from "@/components/owner/user-kpi-cards";
import {
  HeroSignedInCard,
  PageHeroBanner,
} from "@/components/ui/page-hero-banner";
import {
  computeUserDirectoryKpis,
  listAllDirectoryUsers,
} from "@/lib/admin-users";
import { requirePortalSession } from "@/lib/require-route-auth";

const OWNER_MODULES = [
  {
    title: "Staff & Access Governance",
    badge: "Administration",
    description:
      "Inspect all staff and buyer accounts, verify greenhouse assignments, and audit user role coverage.",
    href: "/owner/staff",
    cta: "Open Staff & Users",
    icon: Users,
  },
  {
    title: "Account Status Controls",
    badge: "Security",
    description:
      "Track pending email verifications, active operational staff, and suspended or inactive accounts.",
    href: "/owner/staff",
    cta: "Review Account Statuses",
    icon: ShieldCheck,
  },
  {
    title: "Portfolio Yield & Financials",
    badge: "Executive",
    description:
      "Monitor estate-wide greenhouse coverage, buyer growth, and executive operational readiness.",
    href: "/owner/staff",
    cta: "View Directory Summary",
    icon: TrendingUp,
  },
];

async function OwnerOverviewContent() {
  const [user, directoryUsers] = await Promise.all([
    requirePortalSession("/owner"),
    listAllDirectoryUsers(),
  ]);

  const kpis = computeUserDirectoryKpis(directoryUsers);

  return (
    <OwnerShell activeNav="overview" user={user}>
      <div className="space-y-4">
        <PageHeroBanner
          eyebrow="OWNER / ADMINISTRATOR"
          title="Owner & Governance Console"
          description="Oversee greenhouse portfolio performance, staff provisioning, account lifecycle controls, and platform security audit logs."
          actions={
            <>
              <Link
                href="/owner/staff"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Manage Staff &amp; Users →
              </Link>
              <Link
                href="/owner/staff?create=true"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-emerald-900/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-emerald-900/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                + Add Staff Member
              </Link>
            </>
          }
          rightSlot={
            <HeroSignedInCard
              name={user.name}
              email={user.email}
              assignedGreenhouses={user.assignedGreenhouses}
              fallbackName="HarvestAIQ Owner"
            />
          }
        />

        <UserKpiCards kpis={kpis} />

        <section aria-label="Owner governance modules" className="pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Governance Modules
            </h2>
            <Link
              href="/owner/staff"
              className="inline-flex min-h-[36px] items-center rounded-xl border border-white/70 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs backdrop-blur-md transition-colors hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/80 dark:text-emerald-300 dark:hover:bg-slate-900"
            >
              View All Users →
            </Link>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {OWNER_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.title}
                  className="flex flex-col justify-between rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-shadow hover:shadow-[0_12px_28px_-4px_rgba(6,78,59,0.14)] dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
                        {mod.badge}
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900"
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {mod.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-1">
                    <Link
                      href={mod.href}
                      className="inline-flex min-h-[36px] items-center text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      {mod.cta} →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </OwnerShell>
  );
}

export default function OwnerDashboardPage() {
  return (
    <Suspense fallback={<OwnerPageSkeleton />}>
      <OwnerOverviewContent />
    </Suspense>
  );
}
