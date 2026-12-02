"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileSpreadsheet,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Receipt,
  Ruler,
  Sprout,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import type { MonthlyAuditReportData } from "@/lib/audit-report-constants";
import {
  CROP_CYCLE_STATUS_BADGE_CLASSES,
  formatCycleDate,
  getCompletionReasonMeta,
  getFacilityLabel,
  getGrowingSystemLabel,
  type SerializedCropCycle,
} from "@/lib/crop-cycles-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import {
  sortProfitPayoutsDescending,
  type ProfitPayoutManagerOption,
  type SerializedProfitPayout,
} from "@/lib/profit-payouts-constants";
import { formatLkr, roundCurrency } from "@/lib/sales-constants";
import type { SerializedGreenhouse } from "@/lib/greenhouses";
import type { SerializedExpense } from "@/lib/expenses-constants";
import {
  formatAreaMetric,
  formatDimensionsFeet,
  formatLocationSummary,
  getGreenhouseTypeLabel,
  GREENHOUSE_STATUS_BADGE_CLASSES,
} from "@/lib/sri-lanka-locations";
import { dispatchNavContextRefresh } from "@/components/layout/greenhouse-left-sidebar";
import { PageHeroBanner } from "@/components/ui/page-hero-banner";
import { GreenhouseDrawer } from "./greenhouse-drawer";
import { GreenhouseGeneralExpenses } from "./greenhouse-general-expenses";
import { MonthlyAuditReportView } from "./monthly-audit-report-view";
import { ProfitPayoutsSection } from "./profit-payouts-section";
import { StartCropCycleDrawer } from "./start-crop-cycle-drawer";

type GreenhouseTabKey = "cycles" | "expenses" | "audit";

interface GreenhouseDetailViewProps {
  initialGreenhouse: SerializedGreenhouse;
  initialCycles: SerializedCropCycle[];
  initialGeneralExpenses: SerializedExpense[];
  initialAuditReport: MonthlyAuditReportData | null;
  initialProfitPayouts?: SerializedProfitPayout[];
  payoutManagers?: ProfitPayoutManagerOption[];
  currentUserRole?: Role;
  initialTab?: GreenhouseTabKey;
  basePath: "/owner/greenhouses" | "/manager/greenhouses";
}

function normalizeGreenhouseTab(raw: string | null): GreenhouseTabKey | null {
  if (!raw) return null;
  const val = raw.trim().toLowerCase();
  if (val === "overhead" || val === "expenses") return "expenses";
  if (val === "audit") return "audit";
  if (val === "cycles") return "cycles";
  return null;
}

function toCanonicalGreenhouseTabParam(
  tab: GreenhouseTabKey
): "cycles" | "overhead" | "audit" {
  if (tab === "expenses") return "overhead";
  return tab;
}

export function GreenhouseDetailView({
  initialGreenhouse,
  initialCycles,
  initialGeneralExpenses,
  initialAuditReport,
  initialProfitPayouts = [],
  payoutManagers = [],
  currentUserRole,
  initialTab = "cycles",
  basePath,
}: GreenhouseDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [greenhouse, setGreenhouse] =
    useState<SerializedGreenhouse>(initialGreenhouse);
  const [cycles, setCycles] = useState<SerializedCropCycle[]>(initialCycles);
  const urlTabRaw = searchParams.get("tab");
  const normalizedUrlTab = normalizeGreenhouseTab(urlTabRaw);
  const [tabOverride, setTabOverride] = useState<{
    tab: GreenhouseTabKey;
    urlKey: string;
  }>({ tab: normalizedUrlTab ?? initialTab, urlKey: urlTabRaw ?? "" });
  const activeTab: GreenhouseTabKey =
    (urlTabRaw ?? "") !== tabOverride.urlKey
      ? (normalizedUrlTab ?? initialTab)
      : tabOverride.tab;

  function handleSelectTab(nextTab: GreenhouseTabKey) {
    const param = toCanonicalGreenhouseTabParam(nextTab);
    setTabOverride({ tab: nextTab, urlKey: param });
    router.replace(`${pathname}?tab=${param}`, { scroll: false });
  }
  const [auditRefreshSignal, setAuditRefreshSignal] = useState(0);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [startCycleOpen, setStartCycleOpen] = useState(false);
  const [profitPayouts, setProfitPayouts] = useState<SerializedProfitPayout[]>(
    () => sortProfitPayoutsDescending(initialProfitPayouts)
  );

  const greenhouseNetProfit = useMemo(() => {
    const cycleNetTotal = cycles.reduce(
      (sum, cycle) => sum + (cycle.financialSummary?.netProfitLoss ?? 0),
      0
    );
    const generalExpenseTotal = initialGeneralExpenses.reduce(
      (sum, exp) => sum + exp.amount,
      0
    );
    return roundCurrency(cycleNetTotal - generalExpenseTotal);
  }, [cycles, initialGeneralExpenses]);

  const payoutCycleOptions = useMemo(
    () =>
      cycles.map((c) => ({
        id: c.id,
        cycleCode: c.cycleCode,
        cropName: c.cropName,
        plantingDate: c.plantingDate,
        status: c.status,
      })),
    [cycles]
  );

  function handleProfitPayoutCreated(created: SerializedProfitPayout) {
    setProfitPayouts((prev) =>
      sortProfitPayoutsDescending([
        created,
        ...prev.filter((item) => item.id !== created.id),
      ])
    );
    setAuditRefreshSignal((n) => n + 1);
    router.refresh();
  }

  function handleProfitPayoutDeleted(deleted: SerializedProfitPayout) {
    setProfitPayouts((prev) => prev.filter((item) => item.id !== deleted.id));
    setAuditRefreshSignal((n) => n + 1);
    router.refresh();
  }

  const activeCycle = useMemo(
    () => cycles.find((cycle) => cycle.status === "ACTIVE") ?? null,
    [cycles]
  );

  const location = useMemo(
    () => formatLocationSummary(greenhouse),
    [greenhouse]
  );

  const totalAreaLabel = formatAreaMetric(
    greenhouse.totalArea,
    greenhouse.areaUnit
  );
  const growingAreaLabel = formatAreaMetric(
    greenhouse.growingArea,
    greenhouse.areaUnit
  );
  const dimensionsLabel = formatDimensionsFeet(
    greenhouse.length,
    greenhouse.width
  );
  const typeLabel = getGreenhouseTypeLabel(greenhouse.greenhouseType);

  function handleGreenhouseUpdated(updated: SerializedGreenhouse) {
    setGreenhouse(updated);
    setEditDrawerOpen(false);
    toast.success("Greenhouse Updated", {
      description: `${updated.name} (${updated.greenhouseCode}) saved successfully.`,
    });
    dispatchNavContextRefresh();
    router.refresh();
  }

  function handleCycleCreated(createdCycle: SerializedCropCycle) {
    setCycles((prev) => [createdCycle, ...prev]);
    setGreenhouse((prev) => ({
      ...prev,
      _count: { cropCycles: prev._count.cropCycles + 1 },
    }));
    setStartCycleOpen(false);
    toast.success("Crop Cycle Started", {
      description: `${createdCycle.cycleCode} (${createdCycle.cropName}) is now ACTIVE in ${greenhouse.greenhouseCode}.`,
    });
    dispatchNavContextRefresh();
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={basePath}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/70 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-md transition-colors hover:bg-white hover:text-emerald-800 dark:border-slate-800/80 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-emerald-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Greenhouse Registry</span>
          </Link>
        </div>

        <PageHeroBanner
        eyebrow={`${greenhouse.greenhouseCode} • ${typeLabel.toUpperCase()}`}
        title={greenhouse.name}
        description={
          greenhouse.description ||
          `${location.primary} (${location.secondary})${totalAreaLabel ? ` · Total Area: ${totalAreaLabel}` : ""}`
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => setEditDrawerOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-emerald-900/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-emerald-900/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Edit Greenhouse</span>
            </button>

            {activeCycle ? (
              <Link
                href={`${basePath}/${greenhouse.id}/cycles/${activeCycle.id}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Open {activeCycle.cycleCode} Workspace</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setStartCycleOpen(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Start New Crop Cycle</span>
              </button>
            )}
          </>
        }
        rightSlot={
          <div className="rounded-xl border border-white/20 bg-emerald-950/45 p-4 text-white backdrop-blur-md sm:min-w-[260px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                Structure Status
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  GREENHOUSE_STATUS_BADGE_CLASSES[greenhouse.status] ??
                  GREENHOUSE_STATUS_BADGE_CLASSES.INACTIVE
                }`}
              >
                {greenhouse.status}
              </span>
            </div>
            <p className="mt-2.5 text-xs text-white/90">
              {location.primary} · {location.secondary}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {dimensionsLabel ? (
                <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {dimensionsLabel}
                </span>
              ) : null}
              {totalAreaLabel ? (
                <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Total: {totalAreaLabel}
                </span>
              ) : null}
              {growingAreaLabel ? (
                <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  Growing: {growingAreaLabel}
                </span>
              ) : null}
              {greenhouse.sectionCount !== null ? (
                <span className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white">
                  {greenhouse.sectionCount}{" "}
                  {greenhouse.sectionCount === 1 ? "Section" : "Sections"}
                </span>
              ) : null}
            </div>
          </div>
        }
      />

        {/* Sticky Zero-Scroll View Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Greenhouse sections"
          className="sticky top-[62px] z-10 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/70 bg-white/90 p-2 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none sm:flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "cycles"}
            onClick={() => handleSelectTab("cycles")}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              activeTab === "cycles"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            <Sprout className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Crop Cycles ({cycles.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "expenses"}
            onClick={() => handleSelectTab("expenses")}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              activeTab === "expenses"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>General &amp; Overhead Expenses</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audit"}
            onClick={() => handleSelectTab("audit")}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              activeTab === "audit"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Monthly Audit &amp; Reports</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Crop Cycles */}
      <div
        role="tabpanel"
        className={activeTab === "cycles" ? "space-y-4" : "hidden"}
      >
        {/* Active Crop Cycle Spotlight Card */}
      <section aria-label="Active crop cycle spotlight">
        {activeCycle ? (
          <div className="rounded-2xl border border-emerald-500/35 bg-white/90 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.12)] backdrop-blur-xl dark:border-emerald-700/60 dark:bg-slate-900/90 dark:shadow-none">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                {activeCycle.cropImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeCycle.cropImageUrl}
                    alt={activeCycle.cropName}
                    className="h-16 w-16 shrink-0 rounded-xl border border-emerald-950/[0.08] object-cover dark:border-slate-700"
                  />
                ) : (
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800"
                    aria-hidden="true"
                  >
                    <Sprout className="h-6 w-6" />
                  </span>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Active Crop Cycle
                    </span>
                    <span className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                      {activeCycle.cycleCode}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        CROP_CYCLE_STATUS_BADGE_CLASSES[activeCycle.status] ??
                        CROP_CYCLE_STATUS_BADGE_CLASSES.ACTIVE
                      }`}
                    >
                      {activeCycle.status}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
                    {activeCycle.cropName}
                    {activeCycle.cropVariety ? (
                      <span className="ml-2 text-sm font-medium text-slate-500 dark:text-slate-400">
                        ({activeCycle.cropVariety})
                      </span>
                    ) : null}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      Planted: {formatCycleDate(activeCycle.plantingDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Layers
                        className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                        aria-hidden="true"
                      />
                      {getGrowingSystemLabel(
                        activeCycle.growingSystem,
                        activeCycle.otherGrowingSystem
                      )}
                    </span>
                    <span>
                      {activeCycle.facilities.length}{" "}
                      {activeCycle.facilities.length === 1
                        ? "facility"
                        : "facilities"}{" "}
                      active
                    </span>
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href={`${basePath}/${greenhouse.id}/cycles/${activeCycle.id}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:w-auto"
                >
                  <span>Open Crop Cycle Workspace →</span>
                </Link>
              </div>
            </div>

            {activeCycle.facilities.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
                {activeCycle.facilities.map((fac) => (
                  <span
                    key={fac.id}
                    className="inline-flex items-center rounded-full border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {getFacilityLabel(fac.facilityType, fac.customName)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-emerald-600/35 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-emerald-700/60 dark:bg-slate-900/85 dark:shadow-none">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800"
                  aria-hidden="true"
                >
                  <Sprout className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    No Active Crop Cycle
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                    {greenhouse.greenhouseCode} is ready for planting. Start a
                    new crop cycle to select the crop, growing system, and
                    active facilities.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStartCycleOpen(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Start New Crop Cycle</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Location & Physical Specs Summary */}
      <section
        aria-label="Greenhouse specifications"
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <MapPin
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>Location Details</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <dt className="text-slate-400 dark:text-slate-500">Country</dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {greenhouse.country}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">
                Province / District
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {[greenhouse.province, greenhouse.district]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">
                City / Area
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {greenhouse.city || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">
                GPS Coordinates
              </dt>
              <dd className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                {greenhouse.latitude !== null && greenhouse.longitude !== null
                  ? `${greenhouse.latitude}, ${greenhouse.longitude}`
                  : "—"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Ruler
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>Physical Specifications</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <dt className="text-slate-400 dark:text-slate-500">Total Area</dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {totalAreaLabel ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">
                Growing Area
              </dt>
              <dd className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                {growingAreaLabel ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">
                Dimensions (L × W)
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {dimensionsLabel ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 dark:text-slate-500">Sections</dt>
              <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                {greenhouse.sectionCount !== null
                  ? greenhouse.sectionCount
                  : "—"}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Crop Cycle History */}
      <section aria-label="Greenhouse crop cycle history" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Crop Cycle History
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {cycles.length} {cycles.length === 1 ? "cycle" : "cycles"} recorded
          </span>
        </div>

        {cycles.length === 0 ? (
          <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No crop cycles recorded in {greenhouse.greenhouseCode} yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Start the first crop cycle to track growing systems, active
              facilities, and harvest schedules.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table (1024px+) */}
            <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th scope="col" className="px-3 py-2.5">
                      Crop Cycle ID
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Crop Name
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Growing System
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Planting Date
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      End Date
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Harvested
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Cycle Net P&amp;L
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Workspace
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {cycles.map((cycle) => {
                    const endDateIso =
                      cycle.completedAt ??
                      cycle.actualEndDate ??
                      cycle.expectedEndDate;
                    const summary = cycle.financialSummary;
                    const hasSummary = Boolean(summary);
                    const netPnl = summary ? roundCurrency(summary.netProfitLoss) : 0;
                    const isPositivePnl = netPnl >= 0;
                    const reasonMeta =
                      cycle.status === "COMPLETED" && cycle.completionReason
                        ? getCompletionReasonMeta(cycle.completionReason)
                        : null;
                    return (
                      <tr
                        key={cycle.id}
                        className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/50"
                      >
                        <td className="whitespace-nowrap px-3 py-3 align-middle">
                          <Link
                            href={`${basePath}/${greenhouse.id}/cycles/${cycle.id}`}
                            className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300"
                          >
                            {cycle.cycleCode}
                          </Link>
                        </td>
                        <td className="max-w-[200px] px-3 py-3 align-middle">
                          <Link
                            href={`${basePath}/${greenhouse.id}/cycles/${cycle.id}`}
                            className="block truncate font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-300"
                          >
                            {cycle.cropName}
                          </Link>
                          {cycle.cropVariety ? (
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {cycle.cropVariety}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-middle text-slate-700 dark:text-slate-300">
                          {getGrowingSystemLabel(
                            cycle.growingSystem,
                            cycle.otherGrowingSystem
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-middle text-slate-600 dark:text-slate-300">
                          {formatCycleDate(cycle.plantingDate)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-middle text-slate-600 dark:text-slate-300">
                          <span>{formatCycleDate(endDateIso)}</span>
                          {cycle.status === "COMPLETED" && cycle.completedAt ? (
                            <p className="text-[10px] text-slate-400 dark:text-slate-500">
                              Closed
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right align-middle font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                          {hasSummary
                            ? formatHarvestKg(summary!.totalHarvestedKg)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right align-middle tabular-nums">
                          {hasSummary ? (
                            <div>
                              <span
                                className={`font-bold ${
                                  isPositivePnl
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-rose-700 dark:text-rose-400"
                                }`}
                              >
                                {formatLkr(netPnl)}
                              </span>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                Rev {formatLkr(summary!.netRevenue)}
                              </p>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 align-middle">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              CROP_CYCLE_STATUS_BADGE_CLASSES[cycle.status] ??
                              CROP_CYCLE_STATUS_BADGE_CLASSES.COMPLETED
                            }`}
                          >
                            {cycle.status}
                          </span>
                          {reasonMeta ? (
                            <p className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              {reasonMeta.label}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right align-middle">
                          <Link
                            href={`${basePath}/${greenhouse.id}/cycles/${cycle.id}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-950/[0.08] bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
                          >
                            <span>Open</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards (360px+ to 1023px) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
              {cycles.map((cycle) => {
                const endDateIso =
                  cycle.completedAt ??
                  cycle.actualEndDate ??
                  cycle.expectedEndDate;
                const summary = cycle.financialSummary;
                const netPnl = summary ? roundCurrency(summary.netProfitLoss) : 0;
                const isPositivePnl = netPnl >= 0;
                const reasonMeta =
                  cycle.status === "COMPLETED" && cycle.completionReason
                    ? getCompletionReasonMeta(cycle.completionReason)
                    : null;
                return (
                  <article
                    key={cycle.id}
                    className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                          {cycle.cycleCode}
                        </span>
                        <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {cycle.cropName}
                        </h3>
                        {cycle.cropVariety ? (
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {cycle.cropVariety}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            CROP_CYCLE_STATUS_BADGE_CLASSES[cycle.status] ??
                            CROP_CYCLE_STATUS_BADGE_CLASSES.COMPLETED
                          }`}
                        >
                          {cycle.status}
                        </span>
                        {reasonMeta ? (
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reasonMeta.badgeClass}`}
                          >
                            {reasonMeta.label}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 rounded-xl bg-[#F8FAF9] px-3 py-2.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                      <p>
                        <span className="text-slate-400 dark:text-slate-500">
                          System:{" "}
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {getGrowingSystemLabel(
                            cycle.growingSystem,
                            cycle.otherGrowingSystem
                          )}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400 dark:text-slate-500">
                          Planted:{" "}
                        </span>
                        {formatCycleDate(cycle.plantingDate)} ·{" "}
                        {cycle.status === "COMPLETED" ? "Closed" : "End"}:{" "}
                        {formatCycleDate(endDateIso)}
                      </p>
                      {summary ? (
                        <div className="grid grid-cols-2 gap-2 border-t border-emerald-950/[0.06] pt-2 dark:border-slate-700/70">
                          <div>
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Harvested
                            </span>
                            <span className="font-bold text-slate-800 tabular-nums dark:text-slate-200">
                              {formatHarvestKg(summary.totalHarvestedKg)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                              Net P&amp;L
                            </span>
                            <span
                              className={`font-bold tabular-nums ${
                                isPositivePnl
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-rose-700 dark:text-rose-400"
                              }`}
                            >
                              {formatLkr(netPnl)}
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <Link
                      href={`${basePath}/${greenhouse.id}/cycles/${cycle.id}`}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <span>Open Crop Cycle Workspace</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </>
        )}
        </section>

        {/* Profit Sharing & Manager Payouts */}
        <ProfitPayoutsSection
          greenhouseId={greenhouse.id}
          greenhouseCode={greenhouse.greenhouseCode}
          netProfit={greenhouseNetProfit}
          payouts={profitPayouts}
          managers={payoutManagers}
          currentUserRole={currentUserRole}
          cycleOptions={payoutCycleOptions}
          onPayoutCreated={handleProfitPayoutCreated}
          onPayoutDeleted={handleProfitPayoutDeleted}
        />
      </div>

      {/* Tab 2: General & Overhead Expenses */}
      <div
        role="tabpanel"
        className={activeTab === "expenses" ? "block" : "hidden"}
      >
        <GreenhouseGeneralExpenses
          greenhouseId={greenhouse.id}
          greenhouseCode={greenhouse.greenhouseCode}
          greenhouseName={greenhouse.name}
          initialExpenses={initialGeneralExpenses}
          onExpensesChanged={() => setAuditRefreshSignal((n) => n + 1)}
        />
      </div>

      {/* Tab 3: Monthly Audit & Reports */}
      <div
        role="tabpanel"
        className={activeTab === "audit" ? "block" : "hidden"}
      >
        <MonthlyAuditReportView
          greenhouseId={greenhouse.id}
          greenhouseCode={greenhouse.greenhouseCode}
          greenhouseName={greenhouse.name}
          initialReport={initialAuditReport}
          refreshSignal={auditRefreshSignal}
        />
      </div>

      <GreenhouseDrawer
        open={editDrawerOpen}
        greenhouse={greenhouse}
        onClose={() => setEditDrawerOpen(false)}
        onSaved={handleGreenhouseUpdated}
      />

      <StartCropCycleDrawer
        open={startCycleOpen}
        greenhouse={greenhouse}
        onClose={() => setStartCycleOpen(false)}
        onCreated={handleCycleCreated}
      />
    </div>
  );
}
