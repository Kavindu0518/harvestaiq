"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  FileSpreadsheet,
  FolderKanban,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  PowerOff,
  Ruler,
  Search,
  Warehouse,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type {
  GreenhouseStatus,
  GreenhouseType,
  SerializedGreenhouse,
} from "@/lib/greenhouses";
import {
  computeGreenhouseKpis,
  formatAreaMetric,
  formatDimensionsFeet,
  formatLocationSummary,
  getGreenhouseTypeLabel,
  GREENHOUSE_STATUS_BADGE_CLASSES,
  GREENHOUSE_TYPE_OPTIONS,
} from "@/lib/sri-lanka-locations";
import { dispatchNavContextRefresh } from "@/components/layout/greenhouse-left-sidebar";
import { PageHeroBanner } from "@/components/ui/page-hero-banner";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import { GreenhouseDrawer } from "./greenhouse-drawer";

type StatusFilter = "ALL" | GreenhouseStatus;
type TypeFilter = "ALL" | GreenhouseType;

const STATUS_FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] =
  [
    { value: "ALL", label: "ALL" },
    { value: "ACTIVE", label: "ACTIVE" },
    { value: "MAINTENANCE", label: "MAINTENANCE" },
    { value: "INACTIVE", label: "INACTIVE" },
  ];

const TYPE_BADGE_STYLES: Record<string, string> = {
  POLYHOUSE:
    "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
  NET_HOUSE:
    "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
  GLASSHOUSE:
    "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800",
  TUNNEL_GREENHOUSE:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  OTHER:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

interface GreenhouseManagementViewProps {
  initialGreenhouses: SerializedGreenhouse[];
  basePath?: "/owner/greenhouses" | "/manager/greenhouses";
  initialOpenCreateDrawer?: boolean;
}

export function GreenhouseManagementView({
  initialGreenhouses,
  basePath = "/owner/greenhouses",
  initialOpenCreateDrawer = false,
}: GreenhouseManagementViewProps) {
  const router = useRouter();

  const [greenhouses, setGreenhouses] =
    useState<SerializedGreenhouse[]>(initialGreenhouses);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");

  const [drawerOpen, setDrawerOpen] = useState(initialOpenCreateDrawer);
  const [editingGreenhouse, setEditingGreenhouse] =
    useState<SerializedGreenhouse | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const kpis = useMemo(
    () => computeGreenhouseKpis(greenhouses),
    [greenhouses]
  );

  const filteredGreenhouses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return greenhouses.filter((gh) => {
      if (statusFilter !== "ALL" && gh.status !== statusFilter) {
        return false;
      }

      if (typeFilter !== "ALL" && gh.greenhouseType !== typeFilter) {
        return false;
      }

      if (query.length > 0) {
        const matchesCode = gh.greenhouseCode.toLowerCase().includes(query);
        const matchesName = gh.name.toLowerCase().includes(query);
        const matchesCity = (gh.city ?? "").toLowerCase().includes(query);
        const matchesDistrict = (gh.district ?? "")
          .toLowerCase()
          .includes(query);
        if (!matchesCode && !matchesName && !matchesCity && !matchesDistrict) {
          return false;
        }
      }

      return true;
    });
  }, [greenhouses, searchQuery, statusFilter, typeFilter]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "ALL" ||
    typeFilter !== "ALL";

  function clearFilters() {
    setSearchQuery("");
    setStatusFilter("ALL");
    setTypeFilter("ALL");
  }

  function openCreateDrawer() {
    setEditingGreenhouse(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(greenhouse: SerializedGreenhouse) {
    setEditingGreenhouse(greenhouse);
    setDrawerOpen(true);
  }

  function handleSaved(
    saved: SerializedGreenhouse,
    mode: "create" | "edit"
  ) {
    setGreenhouses((prev) => {
      const next =
        mode === "create"
          ? [...prev, saved]
          : prev.map((item) => (item.id === saved.id ? saved : item));
      return next.sort((a, b) =>
        a.greenhouseCode.localeCompare(b.greenhouseCode)
      );
    });
    setDrawerOpen(false);
    setEditingGreenhouse(null);

    toast.success(
      mode === "create" ? "Greenhouse Registered" : "Greenhouse Updated",
      {
        description: `${saved.name} (${saved.greenhouseCode}) saved successfully.`,
      }
    );
    dispatchNavContextRefresh();
    router.refresh();
  }

  async function handleQuickStatusChange(
    greenhouse: SerializedGreenhouse,
    nextStatus: GreenhouseStatus
  ) {
    setUpdatingId(greenhouse.id);
    try {
      const response = await fetch(`/api/greenhouses/${greenhouse.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        greenhouse?: SerializedGreenhouse;
      };

      if (!response.ok || !data.greenhouse) {
        toast.error("Status Update Failed", {
          description: data.error || "Unable to update greenhouse status.",
        });
        return;
      }

      setGreenhouses((prev) =>
        prev.map((item) =>
          item.id === data.greenhouse!.id ? data.greenhouse! : item
        )
      );

      toast.success("Greenhouse Status Updated", {
        description: `${greenhouse.name} (${greenhouse.greenhouseCode}) is now ${data.greenhouse.status}.`,
      });
      dispatchNavContextRefresh();
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description:
          "Unable to update greenhouse status right now. Please try again.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  function buildGreenhouseMenuItems(
    gh: SerializedGreenhouse
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "cycles",
        label: "Manage Cycles",
        icon: FolderKanban,
        tone: "emerald",
        onClick: () => router.push(`${basePath}/${gh.id}`),
      },
      {
        key: "audit",
        label: "Monthly Audit Report",
        icon: FileSpreadsheet,
        onClick: () => router.push(`${basePath}/${gh.id}?tab=audit`),
      },
      {
        key: "edit",
        label: "Edit Greenhouse",
        icon: Pencil,
        onClick: () => openEditDrawer(gh),
      },
    ];

    if (gh.status !== "ACTIVE") {
      items.push({
        key: "status-active",
        label: "Set Active",
        icon: CheckCircle2,
        tone: "emerald",
        dividerBefore: true,
        onClick: () => void handleQuickStatusChange(gh, "ACTIVE"),
      });
    }
    if (gh.status !== "MAINTENANCE") {
      items.push({
        key: "status-maintenance",
        label: "Set Maintenance",
        icon: Wrench,
        tone: "amber",
        dividerBefore: gh.status === "ACTIVE",
        onClick: () => void handleQuickStatusChange(gh, "MAINTENANCE"),
      });
    }
    if (gh.status !== "INACTIVE") {
      items.push({
        key: "status-inactive",
        label: "Set Inactive",
        icon: PowerOff,
        dividerBefore: false,
        onClick: () => void handleQuickStatusChange(gh, "INACTIVE"),
      });
    }

    return items;
  }

  const kpiCards = [
    {
      label: "Total Greenhouses",
      value: kpis.total,
      hint: "Registered farm structures",
      valueClass: "text-slate-900 dark:text-slate-100",
      iconWrapClass:
        "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
      icon: Warehouse,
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
        eyebrow="INFRASTRUCTURE REGISTRY"
        title="Greenhouse & Structure Registry"
        description="Register physical greenhouses, configure dimensions, and monitor operational status."
        rightSlot={
          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer sm:w-auto"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add New Greenhouse</span>
          </button>
        }
      />

      {/* KPI Strip */}
      <section
        aria-label="Greenhouse registry metrics"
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

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filter greenhouses"
        className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-8">
            <label
              htmlFor="greenhouse-search"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Search Registry
            </label>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <input
                id="greenhouse-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by code, name, city, or district..."
                className="w-full min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] py-2 pr-3.5 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800 sm:text-sm"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="greenhouse-type-filter"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Greenhouse Type
            </label>
            <select
              id="greenhouse-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="w-full min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800 sm:text-sm"
            >
              <option value="ALL">All Types</option>
              {GREENHOUSE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2.5 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Greenhouse status filter pills"
          >
            {STATUS_FILTER_OPTIONS.map((option) => {
              const selected = statusFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  aria-pressed={selected}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    selected
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                      : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Showing{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {filteredGreenhouses.length}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {greenhouses.length}
              </span>{" "}
              structures
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center rounded-lg border border-emerald-950/[0.08] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-emerald-50/70 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Clear Filters
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Empty State or Responsive Registry */}
      {filteredGreenhouses.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {greenhouses.length === 0
              ? "No greenhouses registered yet"
              : "No matching greenhouses found"}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {greenhouses.length === 0
              ? "Register your first greenhouse structure to start managing bays, dimensions, and crop cycles."
              : "Try adjusting your search query, greenhouse type, or status filter."}
          </p>
          {greenhouses.length === 0 ? (
            <button
              type="button"
              onClick={openCreateDrawer}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add New Greenhouse</span>
            </button>
          ) : hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Reset All Filters
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table View (1024px+, zero horizontal overflow) */}
          <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th scope="col" className="px-3 py-2.5">
                    Code
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Name &amp; Type
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Location
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Dimensions
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {filteredGreenhouses.map((gh) => {
                  const location = formatLocationSummary(gh);
                  const totalAreaLabel = formatAreaMetric(
                    gh.totalArea,
                    gh.areaUnit
                  );
                  const growingAreaLabel = formatAreaMetric(
                    gh.growingArea,
                    gh.areaUnit
                  );
                  const dimensionsLabel = formatDimensionsFeet(
                    gh.length,
                    gh.width
                  );
                  const typeLabel = getGreenhouseTypeLabel(gh.greenhouseType);

                  return (
                    <tr
                      key={gh.id}
                      className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/50"
                    >
                      <td className="whitespace-nowrap px-3 py-3 align-middle">
                        <Link
                          href={`${basePath}/${gh.id}`}
                          className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/60"
                        >
                          {gh.greenhouseCode}
                        </Link>
                      </td>

                      <td className="max-w-[230px] px-3 py-3 align-middle">
                        <div className="min-w-0 space-y-1">
                          <Link
                            href={`${basePath}/${gh.id}`}
                            className="block truncate text-xs font-semibold text-slate-900 transition-colors hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-300"
                          >
                            {gh.name}
                          </Link>
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                TYPE_BADGE_STYLES[gh.greenhouseType] ??
                                TYPE_BADGE_STYLES.OTHER
                              }`}
                            >
                              {typeLabel}
                            </span>
                            <Link
                              href={`${basePath}/${gh.id}`}
                              className="text-[10px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              {gh._count.cropCycles}{" "}
                              {gh._count.cropCycles === 1 ? "cycle" : "cycles"}
                            </Link>
                          </div>
                        </div>
                      </td>

                      <td className="max-w-[210px] px-3 py-3 align-middle">
                        <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                          {location.primary}
                        </p>
                        <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                          {location.secondary}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 align-middle text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="space-y-0.5">
                          <p>
                            <span className="text-slate-400 dark:text-slate-500">
                              Total:{" "}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {totalAreaLabel ?? "—"}
                            </span>
                            {growingAreaLabel ? (
                              <>
                                <span className="mx-1.5 text-slate-300 dark:text-slate-700">
                                  ·
                                </span>
                                <span className="text-slate-400 dark:text-slate-500">
                                  Growing:{" "}
                                </span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  {growingAreaLabel}
                                </span>
                              </>
                            ) : null}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">
                            {dimensionsLabel ? `${dimensionsLabel} · ` : ""}
                            {gh.sectionCount !== null
                              ? `${gh.sectionCount} ${gh.sectionCount === 1 ? "section" : "sections"}`
                              : "Sections not set"}
                          </p>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 align-middle">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            GREENHOUSE_STATUS_BADGE_CLASSES[gh.status] ??
                            GREENHOUSE_STATUS_BADGE_CLASSES.INACTIVE
                          }`}
                        >
                          {gh.status}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 text-right align-middle">
                        <TableActionMenu
                          label={`Manage actions for ${gh.name}`}
                          disabled={updatingId === gh.id}
                          items={buildGreenhouseMenuItems(gh)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Card View (360px+ to 1023px) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
            {filteredGreenhouses.map((gh) => {
              const location = formatLocationSummary(gh);
              const totalAreaLabel = formatAreaMetric(
                gh.totalArea,
                gh.areaUnit
              );
              const growingAreaLabel = formatAreaMetric(
                gh.growingArea,
                gh.areaUnit
              );
              const dimensionsLabel = formatDimensionsFeet(
                gh.length,
                gh.width
              );
              const typeLabel = getGreenhouseTypeLabel(gh.greenhouseType);

              return (
                <article
                  key={gh.id}
                  className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`${basePath}/${gh.id}`}
                          className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300"
                        >
                          {gh.greenhouseCode}
                        </Link>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            TYPE_BADGE_STYLES[gh.greenhouseType] ??
                            TYPE_BADGE_STYLES.OTHER
                          }`}
                        >
                          {typeLabel}
                        </span>
                      </div>
                      <Link
                        href={`${basePath}/${gh.id}`}
                        className="mt-1.5 block truncate text-sm font-bold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-300"
                      >
                        {gh.name}
                      </Link>
                    </div>

                    <TableActionMenu
                      label={`Manage actions for ${gh.name}`}
                      disabled={updatingId === gh.id}
                      items={buildGreenhouseMenuItems(gh)}
                    />
                  </div>

                  <div className="mt-3 space-y-1.5 rounded-xl bg-[#F8FAF9] px-3 py-2.5 dark:bg-slate-800/60">
                    <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <MapPin
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">
                        {location.primary} · {location.secondary}
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <Ruler
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">
                        {dimensionsLabel ? `${dimensionsLabel} · ` : ""}
                        Total: {totalAreaLabel ?? "—"} · Growing:{" "}
                        {growingAreaLabel ?? "—"} ·{" "}
                        {gh.sectionCount !== null
                          ? `${gh.sectionCount} ${gh.sectionCount === 1 ? "section" : "sections"}`
                          : "Sections unset"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-950/[0.06] pt-2.5 dark:border-slate-800">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        GREENHOUSE_STATUS_BADGE_CLASSES[gh.status] ??
                        GREENHOUSE_STATUS_BADGE_CLASSES.INACTIVE
                      }`}
                    >
                      {gh.status}
                    </span>
                    <Link
                      href={`${basePath}/${gh.id}`}
                      className="inline-flex min-h-[36px] items-center text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      {gh._count.cropCycles} crop cycles · Open →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <GreenhouseDrawer
        open={drawerOpen}
        greenhouse={editingGreenhouse}
        onClose={() => {
          setDrawerOpen(false);
          setEditingGreenhouse(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}
