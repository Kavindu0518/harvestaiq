"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Calendar,
  Eye,
  Loader2,
  Lock,
  PackageCheck,
  PackageMinus,
  Pencil,
  Plus,
  Scale,
  ShoppingBag,
  Trash2,
  User,
  Wheat,
} from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  buildCycleMonthOptions,
  buildMonthBuckets,
  formatShortMonthHeading,
  getColomboCurrentMonth,
  resolveDefaultSelectedMonth,
} from "@/lib/crop-routine-constants";
import {
  computeHarvestSummary,
  formatHarvestKg,
  getDisposalReasonMeta,
  getHarvestQualityMeta,
  HARVEST_QUALITY_OPTIONS,
  type HarvestQualityGrade,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";
import type { SerializedSale } from "@/lib/sales-constants";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import {
  DEFAULT_PAGE_SIZE,
  paginateRecords,
  TablePagination,
} from "@/components/ui/table-pagination";
import {
  ExportPdfPopover,
  triggerPrintAfterRender,
} from "@/components/reports/export-pdf-popover";
import { HarvestsPrintDocument } from "@/components/reports/harvests-print-document";
import { HarvestDisposalDrawer } from "./harvest-disposal-drawer";
import {
  HarvestDrawer,
  type PendingHarvestEdit,
} from "./harvest-drawer";
import { MonthFilterStrip } from "./month-filter-strip";
import {
  RecordDetailDrawer,
  type RecordDetailTarget,
} from "./record-detail-drawer";

type GradeFilter = "ALL" | HarvestQualityGrade | "DISPOSALS";

interface CropHarvestsViewProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  greenhouseCode: string;
  greenhouseName: string;
  preparedByText: string;
  harvests: readonly SerializedHarvest[];
  sales: readonly SerializedSale[];
  disposals: readonly SerializedHarvestDisposal[];
  pendingHarvestEdit: PendingHarvestEdit | null;
  autoOpenHarvestId: string | null;
  onConsumeAutoOpenHarvest: () => void;
  onStartAdjustSales: (draft: PendingHarvestEdit) => void;
  onClearPendingHarvestEdit: () => void;
  onHarvestSaved: (saved: SerializedHarvest, mode: "create" | "edit") => void;
  onHarvestDeleted: (deletedId: string) => void;
  onDisposalCreated: (disposal: SerializedHarvestDisposal) => void;
  onDisposalDeleted: (disposal: SerializedHarvestDisposal) => void;
}

function getStockBadgeMeta(record: SerializedHarvest): {
  label: string;
  subLabel: string | null;
  className: string;
} {
  const breakdownParts: string[] = [];
  if (record.soldQuantity > 0.001) {
    breakdownParts.push(`${formatHarvestKg(record.soldQuantity)} kg sold`);
  }
  if (record.disposedQuantity > 0.001) {
    breakdownParts.push(
      `${formatHarvestKg(record.disposedQuantity)} kg gifted/waste`
    );
  }
  const subLabel =
    breakdownParts.length > 0 ? breakdownParts.join(" • ") : null;

  if (record.qualityGrade === "REJECTED") {
    return {
      label: "Cull / Non-Sale",
      subLabel,
      className:
        "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
    };
  }
  if (record.remainingQuantity <= 0.001) {
    return {
      label: "0 kg left (Allocated)",
      subLabel,
      className:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    };
  }
  if (record.soldQuantity > 0.001 || record.disposedQuantity > 0.001) {
    return {
      label: `${formatHarvestKg(record.remainingQuantity)} kg available`,
      subLabel,
      className:
        "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    };
  }
  return {
    label: `${formatHarvestKg(record.remainingQuantity)} kg available`,
    subLabel: null,
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  };
}

export function CropHarvestsView({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  greenhouseCode,
  greenhouseName,
  preparedByText,
  harvests,
  sales,
  disposals,
  pendingHarvestEdit,
  autoOpenHarvestId,
  onConsumeAutoOpenHarvest,
  onStartAdjustSales,
  onClearPendingHarvestEdit,
  onHarvestSaved,
  onHarvestDeleted,
  onDisposalCreated,
  onDisposalDeleted,
}: CropHarvestsViewProps) {
  const router = useRouter();
  const isCompleted = cycleStatus === "COMPLETED";
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const defaultSelectedMonth = useMemo(
    () =>
      resolveDefaultSelectedMonth({
        isCompleted,
        currentMonth,
        dateStrings: [
          ...harvests.map((h) => h.harvestDate),
          ...disposals.map((d) => d.disposalDate),
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [exportPeriod, setExportPeriod] =
    useState<string>(defaultSelectedMonth);
  const [selectedMonth, setSelectedMonth] =
    useState<string>(defaultSelectedMonth);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("ALL");
  const [harvestPage, setHarvestPage] = useState(1);
  const [disposalPage, setDisposalPage] = useState(1);
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(
    null
  );

  const monthOptions = useMemo(
    () =>
      buildCycleMonthOptions(plantingDateIso, [
        ...harvests.map((h) => h.harvestDate),
        ...disposals.map((d) => d.disposalDate),
      ]),
    [plantingDateIso, harvests, disposals]
  );

  const monthBuckets = useMemo(
    () =>
      buildMonthBuckets(
        harvests.map((h) => h.harvestDate),
        disposals.map((d) => d.disposalDate)
      ),
    [harvests, disposals]
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingHarvest, setEditingHarvest] =
    useState<SerializedHarvest | null>(null);
  const [disposalTargetHarvest, setDisposalTargetHarvest] =
    useState<SerializedHarvest | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteDisposalId, setConfirmDeleteDisposalId] = useState<
    string | null
  >(null);
  const [deletingDisposalId, setDeletingDisposalId] = useState<string | null>(
    null
  );

  const autoOpenTarget = useMemo(
    () =>
      autoOpenHarvestId
        ? (harvests.find((h) => h.id === autoOpenHarvestId) ?? null)
        : null,
    [autoOpenHarvestId, harvests]
  );

  const effectiveDrawerOpen = drawerOpen || Boolean(autoOpenTarget);
  const effectiveEditingHarvest = editingHarvest ?? autoOpenTarget;

  const monthHarvests = useMemo(() => {
    if (selectedMonth === "ALL") return harvests;
    return harvests.filter((h) => h.harvestDate.slice(0, 7) === selectedMonth);
  }, [harvests, selectedMonth]);

  const monthDisposals = useMemo(() => {
    if (selectedMonth === "ALL") return disposals;
    return disposals.filter(
      (d) => d.disposalDate.slice(0, 7) === selectedMonth
    );
  }, [disposals, selectedMonth]);

  const summary = useMemo(
    () => computeHarvestSummary(monthHarvests),
    [monthHarvests]
  );
  const overallSummary = useMemo(
    () => computeHarvestSummary(harvests),
    [harvests]
  );

  const linkedSalesByHarvestId = useMemo(() => {
    const map = new Map<
      string,
      { saleCode: string; soldQuantity: number; saleDate: string }[]
    >();
    for (const s of sales) {
      const list = map.get(s.harvestId) ?? [];
      list.push({
        saleCode: s.saleCode,
        soldQuantity: s.soldQuantity,
        saleDate: s.saleDate,
      });
      map.set(s.harvestId, list);
    }
    return map;
  }, [sales]);

  const linkedDisposalsByHarvestId = useMemo(() => {
    const map = new Map<
      string,
      { disposalCode: string; quantity: number; disposalDate: string }[]
    >();
    for (const d of disposals) {
      const list = map.get(d.harvestId) ?? [];
      list.push({
        disposalCode: d.disposalCode,
        quantity: d.quantity,
        disposalDate: d.disposalDate,
      });
      map.set(d.harvestId, list);
    }
    return map;
  }, [disposals]);

  const gradeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const h of monthHarvests) {
      counts[h.qualityGrade] = (counts[h.qualityGrade] ?? 0) + 1;
    }
    return counts;
  }, [monthHarvests]);

  const filteredHarvests = useMemo(() => {
    if (gradeFilter === "ALL" || gradeFilter === "DISPOSALS") {
      return monthHarvests;
    }
    return monthHarvests.filter((item) => item.qualityGrade === gradeFilter);
  }, [monthHarvests, gradeFilter]);

  const pagedHarvests = useMemo(
    () => paginateRecords(filteredHarvests, harvestPage, DEFAULT_PAGE_SIZE),
    [filteredHarvests, harvestPage]
  );

  const pagedDisposals = useMemo(
    () => paginateRecords(monthDisposals, disposalPage, DEFAULT_PAGE_SIZE),
    [monthDisposals, disposalPage]
  );

  function handleSelectMonth(month: string) {
    setSelectedMonth(month);
    setHarvestPage(1);
    setDisposalPage(1);
  }

  function handleSelectGradeFilter(next: GradeFilter) {
    setGradeFilter(next);
    setHarvestPage(1);
    setDisposalPage(1);
  }

  const activePeriodShortLabel =
    selectedMonth === "ALL"
      ? `Cumulative recorded output for ${cycleCode}`
      : `Output in ${formatShortMonthHeading(selectedMonth)}`;

  function buildHarvestMenuItems(
    record: SerializedHarvest,
    hasLinkedSales: boolean
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "view",
        label: "View Details",
        icon: Eye,
        onClick: () =>
          setDetailTarget({ kind: "HARVEST", record, cycleCode }),
      },
    ];

    if (isCompleted) {
      return items;
    }

    if (record.remainingQuantity > 0.001) {
      items.push({
        key: "dispose",
        label: "Record Wastage / Usage",
        icon: PackageMinus,
        tone: "amber",
        onClick: () => {
          setConfirmDeleteId(null);
          setDisposalTargetHarvest(record);
        },
      });
    }

    items.push({
      key: "edit",
      label: "Edit Details",
      icon: Pencil,
      onClick: () => handleOpenEdit(record),
    });

    items.push({
      key: "delete",
      label: "Delete",
      icon: Trash2,
      tone: "danger",
      dividerBefore: true,
      disabled: hasLinkedSales,
      disabledHint: hasLinkedSales ? "Remove linked sales first" : undefined,
      onClick: () => setConfirmDeleteId(record.id),
    });

    return items;
  }

  function buildDisposalMenuItems(
    item: SerializedHarvestDisposal
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "view",
        label: "View Details",
        icon: Eye,
        onClick: () =>
          setDetailTarget({ kind: "DISPOSAL", record: item, cycleCode }),
      },
    ];

    if (!isCompleted) {
      items.push({
        key: "delete",
        label: "Delete & Restore Stock",
        icon: Trash2,
        tone: "danger",
        dividerBefore: true,
        onClick: () => setConfirmDeleteDisposalId(item.id),
      });
    }

    return items;
  }

  function handleOpenCreate() {
    setEditingHarvest(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(record: SerializedHarvest) {
    setConfirmDeleteId(null);
    setEditingHarvest(record);
    setDrawerOpen(true);
  }

  function handleHarvestSaved(
    saved: SerializedHarvest,
    mode: "create" | "edit"
  ) {
    onHarvestSaved(saved, mode);
    setDrawerOpen(false);
    setEditingHarvest(null);
    onConsumeAutoOpenHarvest();
    onClearPendingHarvestEdit();
    toast.success(
      mode === "create" ? "Harvest Recorded" : "Harvest Updated",
      {
        description: `${saved.harvestCode} · ${formatHarvestKg(saved.harvestQuantity)} kg (${getHarvestQualityMeta(saved.qualityGrade).label})`,
      }
    );
    router.refresh();
  }

  function handleDisposalSaved(disposal: SerializedHarvestDisposal) {
    onDisposalCreated(disposal);
    setDisposalTargetHarvest(null);
    toast.success("Stock Adjustment Recorded", {
      description: `${disposal.disposalCode} · ${formatHarvestKg(disposal.quantity)} kg (${getDisposalReasonMeta(disposal.reason).shortLabel}) deducted from ${disposal.harvest.harvestCode}`,
      action: {
        label: "View Log",
        onClick: () => setGradeFilter("DISPOSALS"),
      },
    });
    router.refresh();
  }

  async function handleDeleteHarvest(record: SerializedHarvest) {
    setDeletingId(record.id);
    try {
      const response = await fetch(`/api/harvests/${record.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        deletedId?: string;
      };

      if (!response.ok) {
        toast.error("Could Not Delete Harvest", {
          description: data.error || "Unable to remove harvest record.",
        });
        return;
      }

      onHarvestDeleted(record.id);
      setConfirmDeleteId(null);
      toast.success("Harvest Deleted", {
        description: `${record.harvestCode} was removed.`,
      });
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete harvest record.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteDisposal(record: SerializedHarvestDisposal) {
    setDeletingDisposalId(record.id);
    try {
      const response = await fetch(`/api/harvest-disposals/${record.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        toast.error("Could Not Reverse Adjustment", {
          description: data.error || "Unable to remove stock adjustment.",
        });
        return;
      }

      onDisposalDeleted(record);
      setConfirmDeleteDisposalId(null);
      toast.success("Stock Restored", {
        description: `${record.disposalCode} removed and ${formatHarvestKg(record.quantity)} kg restored to ${record.harvest.harvestCode}.`,
      });
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete stock adjustment.",
      });
    } finally {
      setDeletingDisposalId(null);
    }
  }

  return (
    <>
      <div className="space-y-4 print:hidden">
      {/* KPI Summary Strip (4 frosted-glass cards) */}
      <section
        aria-label="Harvest KPI summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Harvested
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatHarvestKg(summary.totalQuantityKg)}{" "}
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              kg
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activePeriodShortLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Harvest Sessions
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {summary.harvestCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.harvestCount === 1
              ? "Recorded harvest batch"
              : "Recorded harvest batches"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Grade A Yield
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Award className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
            {formatHarvestKg(summary.gradeAKg)}{" "}
            <span className="text-sm font-semibold text-emerald-700/75 dark:text-emerald-400/75">
              kg
            </span>
          </p>
          <p className="mt-1 text-xs font-medium text-emerald-800/80 dark:text-emerald-300/80">
            {summary.gradeAPercent}% premium share
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Available for Sale
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatHarvestKg(overallSummary.availableForSaleKg)}{" "}
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              kg
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {overallSummary.totalDisposedKg > 0.001
              ? `Cycle stock after sales & ${formatHarvestKg(overallSummary.totalDisposedKg)} kg non-sale usage`
              : "Overall marketable stock (Grades A–C) ready for sales"}
          </p>
        </div>
      </section>

      {/* Header Action & Grade Filter Bar */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <Wheat
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Harvest Batches &amp; Grading</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Log graded yield batches for {cropName} ({cycleCode}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <ExportPdfPopover
              moduleLabel="Harvest Batches & Grading"
              monthOptions={monthOptions}
              defaultPeriod={selectedMonth}
              onExport={(period) => {
                setExportPeriod(period);
                triggerPrintAfterRender();
              }}
            />

            {isCompleted ? (
              <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Cycle Completed · Read-Only
              </span>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>+ Record Harvest</span>
              </button>
            )}
          </div>
        </div>

        {/* Month Filter Switcher */}
        <div className="mt-3 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
          <MonthFilterStrip
            selectedMonth={selectedMonth}
            totalCount={harvests.length}
            months={monthBuckets}
            onSelectMonth={handleSelectMonth}
            ariaLabel="Filter harvest batches and adjustments by month"
          />
        </div>

        {/* Grade Filter Chips */}
        <div
          role="group"
          aria-label="Filter harvests by quality grade"
          className="mt-2.5 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-emerald-950/[0.06] pt-2.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800 sm:flex-wrap"
        >
          <button
            type="button"
            onClick={() => handleSelectGradeFilter("ALL")}
            aria-pressed={gradeFilter === "ALL"}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              gradeFilter === "ALL"
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            All ({monthHarvests.length})
          </button>

          {HARVEST_QUALITY_OPTIONS.map((opt) => {
            const count = gradeCounts[opt.value] ?? 0;
            const selected = gradeFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectGradeFilter(opt.value)}
                aria-pressed={selected}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  selected
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {opt.label} ({count})
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className="mx-1 hidden h-5 w-px shrink-0 bg-emerald-950/10 dark:bg-slate-700 sm:inline-block"
          />

          <button
            type="button"
            onClick={() => handleSelectGradeFilter("DISPOSALS")}
            aria-pressed={gradeFilter === "DISPOSALS"}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              gradeFilter === "DISPOSALS"
                ? "border-amber-600 bg-amber-600 text-white shadow-2xs"
                : "border-amber-300/80 bg-amber-50/75 text-amber-900 hover:bg-amber-100/80 dark:border-amber-700/70 dark:bg-amber-950/45 dark:text-amber-200 dark:hover:bg-amber-950"
            }`}
          >
            <PackageMinus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Non-Sale Adjustments ({monthDisposals.length})</span>
          </button>
        </div>
      </section>

      {/* Main Content Area: Non-Sale Stock Adjustments View OR Harvest Batches View */}
      {gradeFilter === "DISPOSALS" ? (
        monthDisposals.length === 0 ? (
          <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800">
              <PackageMinus className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
              No non-sale adjustments recorded
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              To record spoilage, gifting, or internal staff consumption, open
              the <strong className="font-semibold">•••</strong> menu on any
              active harvest batch and choose{" "}
              <strong className="font-semibold">Record Wastage / Usage</strong>.
            </p>
            <button
              type="button"
              onClick={() => setGradeFilter("ALL")}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Back to All Harvests
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Non-Sale Stock Adjustments Table (md+) */}
            <div className="hidden md:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-emerald-950/[0.06] bg-[#F8FAF9] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                      <th className="px-4 py-3">Disposal ID</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Harvest Ref</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3 text-right">Quantity (kg)</th>
                      <th className="px-4 py-3">Recorded By</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800">
                    {pagedDisposals.items.map((item) => {
                      const reasonMeta = getDisposalReasonMeta(item.reason);
                      const confirming = confirmDeleteDisposalId === item.id;
                      const busyDeleting = deletingDisposalId === item.id;

                      return (
                        <tr
                          key={item.id}
                          className="transition-colors hover:bg-amber-50/35 dark:hover:bg-slate-800/40"
                        >
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailTarget({
                                  kind: "DISPOSAL",
                                  record: item,
                                  cycleCode,
                                })
                              }
                              className="inline-flex rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                            >
                              {item.disposalCode}
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                            {formatCycleDate(item.disposalDate)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {item.harvest.harvestCode}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${reasonMeta.badgeClass}`}
                            >
                              {reasonMeta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatHarvestKg(item.quantity)} kg
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                            {item.recordedByName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            {!isCompleted && confirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyDeleting}
                                  onClick={() =>
                                    void handleDeleteDisposal(item)
                                  }
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                                >
                                  {busyDeleting ? (
                                    <Loader2
                                      className="h-3 w-3 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  Restore
                                </button>
                                <button
                                  type="button"
                                  disabled={busyDeleting}
                                  onClick={() =>
                                    setConfirmDeleteDisposalId(null)
                                  }
                                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <TableActionMenu
                                label={item.disposalCode}
                                items={buildDisposalMenuItems(item)}
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Non-Sale Stock Adjustments Cards (360px+ <768px) */}
            <div className="space-y-3 md:hidden">
              {pagedDisposals.items.map((item) => {
                const reasonMeta = getDisposalReasonMeta(item.reason);
                const confirming = confirmDeleteDisposalId === item.id;
                const busyDeleting = deletingDisposalId === item.id;

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailTarget({
                                kind: "DISPOSAL",
                                record: item,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 hover:underline dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                          >
                            {item.disposalCode}
                          </button>
                          <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {item.harvest.harvestCode}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reasonMeta.badgeClass}`}
                          >
                            {reasonMeta.shortLabel}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {formatCycleDate(item.disposalDate)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3.5 w-3.5" aria-hidden="true" />
                            {item.recordedByName}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatHarvestKg(item.quantity)} kg
                        </span>
                        {!confirming ? (
                          <TableActionMenu
                            label={item.disposalCode}
                            items={buildDisposalMenuItems(item)}
                          />
                        ) : null}
                      </div>
                    </div>

                    {!isCompleted && confirming ? (
                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={busyDeleting}
                          onClick={() => setConfirmDeleteDisposalId(null)}
                          className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busyDeleting}
                          onClick={() => void handleDeleteDisposal(item)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          {busyDeleting ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : null}
                          Confirm Restore
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>

            <TablePagination
              currentPage={pagedDisposals.currentPage}
              totalPages={pagedDisposals.totalPages}
              totalRecords={pagedDisposals.totalRecords}
              startIndex={pagedDisposals.startIndex}
              endIndex={pagedDisposals.endIndex}
              onPageChange={setDisposalPage}
            />
          </>
        )
      ) : filteredHarvests.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
            <Wheat className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {harvests.length === 0
              ? "No harvests recorded yet"
              : selectedMonth !== "ALL" && monthHarvests.length === 0
                ? `No harvests recorded in ${formatShortMonthHeading(selectedMonth)}`
                : "No harvests match this quality grade"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {harvests.length === 0
              ? `Record graded harvest batches for ${cropName} (${cycleCode}) to track yield performance and prepare stock for sales.`
              : selectedMonth !== "ALL" && monthHarvests.length === 0
                ? "Switch back to All Months or record a new harvest batch for this period."
                : "Switch back to All grades or record a new harvest batch."}
          </p>
          {harvests.length === 0 && !isCompleted ? (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Record First Harvest</span>
            </button>
          ) : selectedMonth !== "ALL" && monthHarvests.length === 0 ? (
            <button
              type="button"
              onClick={() => setSelectedMonth("ALL")}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Show All Months
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-950/[0.06] bg-[#F8FAF9] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-4 py-3">Harvest ID</th>
                    <th className="px-4 py-3">Harvest Date</th>
                    <th className="px-4 py-3">Crop Name</th>
                    <th className="px-4 py-3 text-right">Quantity (kg)</th>
                    <th className="px-4 py-3">Stock Status</th>
                    <th className="px-4 py-3">Quality / Grade</th>
                    <th className="px-4 py-3">Recorded By</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800">
                  {pagedHarvests.items.map((record) => {
                    const gradeMeta = getHarvestQualityMeta(record.qualityGrade);
                    const stockMeta = getStockBadgeMeta(record);
                    const linked = linkedSalesByHarvestId.get(record.id) ?? [];
                    const hasLinkedSales =
                      linked.length > 0 || record.soldQuantity > 0.001;
                    const confirming = confirmDeleteId === record.id;
                    const busyDeleting = deletingId === record.id;

                    return (
                      <tr
                        key={record.id}
                        className="transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailTarget({
                                kind: "HARVEST",
                                record,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                          >
                            {record.harvestCode}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                          {formatCycleDate(record.harvestDate)}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-700 dark:text-slate-200">
                          {record.cropName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatHarvestKg(record.harvestQuantity)} kg
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stockMeta.className}`}
                            >
                              {stockMeta.label}
                            </span>
                            {stockMeta.subLabel ? (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {stockMeta.subLabel}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${gradeMeta.badgeClass}`}
                          >
                            {gradeMeta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {record.recordedByName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          {!isCompleted && confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyDeleting}
                                onClick={() =>
                                  void handleDeleteHarvest(record)
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                              >
                                {busyDeleting ? (
                                  <Loader2
                                    className="h-3 w-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : null}
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={busyDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <TableActionMenu
                              label={record.harvestCode}
                              items={buildHarvestMenuItems(
                                record,
                                hasLinkedSales
                              )}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards (360px+ <768px) */}
          <div className="space-y-3 md:hidden">
            {pagedHarvests.items.map((record) => {
              const gradeMeta = getHarvestQualityMeta(record.qualityGrade);
              const stockMeta = getStockBadgeMeta(record);
              const linked = linkedSalesByHarvestId.get(record.id) ?? [];
              const hasLinkedSales =
                linked.length > 0 || record.soldQuantity > 0.001;
              const confirming = confirmDeleteId === record.id;
              const busyDeleting = deletingId === record.id;

              return (
                <article
                  key={record.id}
                  className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailTarget({
                              kind: "HARVEST",
                              record,
                              cycleCode,
                            })
                          }
                          className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 hover:underline dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                        >
                          {record.harvestCode}
                        </button>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${gradeMeta.badgeClass}`}
                        >
                          {gradeMeta.label}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stockMeta.className}`}
                        >
                          {stockMeta.label}
                        </span>
                      </div>
                      {stockMeta.subLabel ? (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {stockMeta.subLabel}
                        </p>
                      ) : null}
                      <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {record.cropName}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatHarvestKg(record.harvestQuantity)} kg
                      </p>
                      {!confirming ? (
                        <TableActionMenu
                          label={record.harvestCode}
                          items={buildHarvestMenuItems(record, hasLinkedSales)}
                        />
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCycleDate(record.harvestDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      {record.recordedByName}
                    </span>
                  </div>

                  {!isCompleted && confirming ? (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={busyDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyDeleting}
                        onClick={() => void handleDeleteHarvest(record)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        {busyDeleting ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        Confirm Delete
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>

          <TablePagination
            currentPage={pagedHarvests.currentPage}
            totalPages={pagedHarvests.totalPages}
            totalRecords={pagedHarvests.totalRecords}
            startIndex={pagedHarvests.startIndex}
            endIndex={pagedHarvests.endIndex}
            onPageChange={setHarvestPage}
          />
        </>
      )}

      <HarvestDrawer
        open={effectiveDrawerOpen}
        cycleId={cycleId}
        cycleCode={cycleCode}
        cropName={cropName}
        plantingDateIso={plantingDateIso}
        editingHarvest={effectiveEditingHarvest}
        pendingDraft={pendingHarvestEdit}
        linkedSales={
          effectiveEditingHarvest
            ? (linkedSalesByHarvestId.get(effectiveEditingHarvest.id) ?? [])
            : []
        }
        linkedDisposals={
          effectiveEditingHarvest
            ? (linkedDisposalsByHarvestId.get(effectiveEditingHarvest.id) ?? [])
            : []
        }
        onStartAdjustSales={(draft) => {
          setDrawerOpen(false);
          setEditingHarvest(null);
          onConsumeAutoOpenHarvest();
          onStartAdjustSales(draft);
        }}
        onClose={() => {
          setDrawerOpen(false);
          setEditingHarvest(null);
          onConsumeAutoOpenHarvest();
          onClearPendingHarvestEdit();
        }}
        onSaved={handleHarvestSaved}
      />

      <HarvestDisposalDrawer
        open={Boolean(disposalTargetHarvest)}
        cycleCode={cycleCode}
        plantingDateIso={plantingDateIso}
        harvest={disposalTargetHarvest}
        onClose={() => setDisposalTargetHarvest(null)}
        onCreated={handleDisposalSaved}
      />

      <RecordDetailDrawer
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={
          detailTarget?.kind === "HARVEST" && !isCompleted
            ? () => handleOpenEdit(detailTarget.record)
            : undefined
        }
      />
      </div>

      <HarvestsPrintDocument
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        cycleCode={cycleCode}
        cropName={cropName}
        cycleStatus={cycleStatus}
        plantingDateIso={plantingDateIso}
        preparedByText={preparedByText}
        period={exportPeriod}
        harvests={harvests}
        disposals={disposals}
      />
    </>
  );
}
