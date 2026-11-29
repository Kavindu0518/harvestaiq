import { Suspense } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  MapPin,
  Maximize2,
  Plus,
  Sprout,
  Warehouse,
  Wrench,
} from "lucide-react";
import {
  HeroSignedInCard,
  PageHeroBanner,
} from "@/components/ui/page-hero-banner";
import { PortalContentSkeleton } from "@/components/ui/portal-sidebar-skeleton";
import { listScopedGreenhousesForUser } from "@/lib/greenhouses";
import { requirePortalSession } from "@/lib/require-route-auth";
import { computeGreenhouseKpis } from "@/lib/sri-lanka-locations";

const QUICK_NAVIGATION_CARDS = [
  {
    title: "Greenhouse & Structure Registry",
    badge: "Infrastructure",
    description:
      "Inspect your assigned greenhouses, review bay dimensions and locations, and toggle structure operational status.",
    href: "/manager/greenhouses",
    cta: "Open Greenhouse Registry →",
    icon: Warehouse,
  },
  {
    title: "Register New Structure",
    badge: "Onboarding",
    description:
      "Add a new polyhouse, net house, or glasshouse with Sri Lankan province/district mapping and dimensions.",
    href: "/manager/greenhouses?create=true",
    cta: "Add New Greenhouse →",
    icon: Plus,
  },
  {
    title: "Location & Readiness Coverage",
    badge: "Operations",
    description:
      "Verify regional estate coverage, section counts, and maintenance schedules across active cultivation bays.",
    href: "/manager/greenhouses",
    cta: "Review Site Coverage →",
    icon: MapPin,
  },
];

async function ManagerDashboardContent() {
  const sessionUser = await requirePortalSession("/manager");
  const { greenhouses, assignedGreenhouses } =
    await listScopedGreenhousesForUser({
      id: sessionUser.id,
      role: sessionUser.role,
      assignedGreenhouses: sessionUser.assignedGreenhouses,
    });

  const kpis = computeGreenhouseKpis(greenhouses);
  const hasAllAccess =
    sessionUser.role === "OWNER_ADMIN" || assignedGreenhouses.includes("ALL");

  const kpiCards = [
    {
      label: hasAllAccess ? "Total Greenhouses" : "Assigned Greenhouses",
      value: kpis.total,
      hint: hasAllAccess
        ? "All estate structures in scope"
        : "Structures assigned to your account",
      valueClass: "text-slate-900 dark:text-slate-100",
      iconWrapClass:
        "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
      icon: Sprout,
    },
    {
      label: "Active Structures",
      value: kpis.active,
      hint: "Operational production bays",
      valueClass: "text-emerald-700 dark:text-emerald-400",
      iconWrapClass:
        "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900",
      icon: CheckCircle2,
    },
    {
      label: "Maintenance / Inactive",
      value: kpis.maintenanceOrInactive,
      hint: "Under maintenance or offline",
      valueClass: "text-amber-700 dark:text-amber-400",
      iconWrapClass:
        "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-900",
      icon: Wrench,
    },
    {
      label: "Total Growing Area",
      value: kpis.growingAreaDisplay,
      hint: "Combined net cultivation footprint",
      valueClass: "text-teal-700 dark:text-teal-400",
      iconWrapClass:
        "bg-teal-50 text-teal-700 ring-1 ring-teal-200/70 dark:bg-teal-950/60 dark:text-teal-400 dark:ring-teal-900",
      icon: Maximize2,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeroBanner
        eyebrow="FARM OPERATIONS CONSOLE"
        title="Farm Operations & Greenhouse Management"
        description="Coordinate greenhouse infrastructure, physical bay specifications, and site operational status across your assigned estates."
        actions={
          <>
            <Link
              href="/manager/greenhouses"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Manage Greenhouses →
            </Link>
            <Link
              href="/manager/greenhouses?create=true"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-emerald-900/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-emerald-900/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              + Add New Greenhouse
            </Link>
          </>
        }
        rightSlot={
          <HeroSignedInCard
            name={sessionUser.name}
            email={sessionUser.email}
            assignedGreenhouses={assignedGreenhouses}
            fallbackName="Farm Manager"
          />
        }
      />

      {/* Scoped Live KPI Cards */}
      <section
        aria-label="Scoped greenhouse metrics"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-shadow hover:shadow-[0_12px_28px_-4px_rgba(6,78,59,0.14)] dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p
                    className={`mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl ${card.valueClass}`}
                  >
                    {card.value}
                  </p>
                </div>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconWrapClass}`}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {card.hint}
              </p>
            </article>
          );
        })}
      </section>

      {/* Quick Navigation Cards */}
      <section aria-label="Farm operations quick navigation" className="pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Operations Modules
          </h2>
          <Link
            href="/manager/greenhouses"
            className="inline-flex min-h-[36px] items-center rounded-xl border border-white/70 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs backdrop-blur-md transition-colors hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/80 dark:text-emerald-300 dark:hover:bg-slate-900"
          >
            View All Greenhouses →
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {QUICK_NAVIGATION_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.title}
                className="flex flex-col justify-between rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-shadow hover:shadow-[0_12px_28px_-4px_rgba(6,78,59,0.14)] dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
                      {card.badge}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {card.description}
                  </p>
                </div>

                <Link
                  href={card.href}
                  className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-emerald-700 transition-colors hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  {card.cta}
                </Link>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function ManagerDashboardPage() {
  return (
    <Suspense fallback={<PortalContentSkeleton />}>
      <ManagerDashboardContent />
    </Suspense>
  );
}
