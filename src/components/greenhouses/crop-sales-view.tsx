"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  DollarSign,
  Eye,
  Filter,
  Loader2,
  Lock,
  Pencil,
  Percent,
  Phone,
  Plus,
  Scale,
  Trash2,
  TrendingUp,
  User,
  X,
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
  formatHarvestKg,
  getHarvestQualityMeta,
  roundHarvestKg,
} from "@/lib/harvests-constants";
import {
  computeSalesSummary,
  formatLkr,
  type HarvestStockItem,
  type SerializedSale,
} from "@/lib/sales-constants";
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
import { SalesPrintDocument } from "@/components/reports/sales-print-document";
import type { PendingHarvestEdit } from "./harvest-drawer";
import { MonthFilterStrip } from "./month-filter-strip";
import {
  RecordDetailDrawer,
  type RecordDetailTarget,
} from "./record-detail-drawer";
import { SaleDrawer } from "./sale-drawer";

interface CropSalesViewProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  greenhouseCode: string;
  greenhouseName: string;
  preparedByText: string;
  sales: readonly SerializedSale[];
  harvestStocks: readonly HarvestStockItem[];
  harvestFilterId: string | null;
  pendingHarvestEdit: PendingHarvestEdit | null;
  onClearHarvestFilter: () => void;
  onReturnToHarvestEdit: () => void;
  onCancelReturnFlow: () => void;
  onSaleCreated: (sale: SerializedSale) => void;
  onSaleUpdated: (sale: SerializedSale) => void;
  onSaleDeleted: (sale: SerializedSale) => void;
}

export function CropSalesView({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  greenhouseCode,
  greenhouseName,
  preparedByText,
  sales,
  harvestStocks,
  harvestFilterId,
  pendingHarvestEdit,
  onClearHarvestFilter,
  onReturnToHarvestEdit,
  onCancelReturnFlow,
  onSaleCreated,
  onSaleUpdated,
  onSaleDeleted,
}: CropSalesViewProps) {
  const router = useRouter();
  const isCompleted = cycleStatus === "COMPLETED";
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const defaultSelectedMonth = useMemo(
    () =>
      resolveDefaultSelectedMonth({
        isCompleted,
        currentMonth,
        dateStrings: sales.map((s) => s.saleDate),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [exportPeriod, setExportPeriod] =
    useState<string>(defaultSelectedMonth);
  const [selectedMonth, setSelectedMonth] =
    useState<string>(defaultSelectedMonth);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const monthOptions = useMemo(
    () =>
      buildCycleMonthOptions(
        plantingDateIso,
        sales.map((s) => s.saleDate)
      ),
    [plantingDateIso, sales]
  );

  const monthBuckets = useMemo(
    () => buildMonthBuckets(sales.map((s) => s.saleDate)),
    [sales]
  );
  const [editingSale, setEditingSale] = useState<SerializedSale | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(
    null
  );

  const salesFilterKey = `${selectedMonth}:${harvestFilterId ?? ""}`;
  const [pageState, setPageState] = useState<{
    page: number;
    key: string;
  }>({ page: 1, key: salesFilterKey });
  const effectiveSalesPage =
    pageState.key === salesFilterKey ? pageState.page : 1;

  function setSalesPage(page: number) {
    setPageState({ page, key: salesFilterKey });
  }

  function buildSaleMenuItems(record: SerializedSale): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "view",
        label: "View Details",
        icon: Eye,
        onClick: () =>
          setDetailTarget({ kind: "SALE", record, cycleCode }),
      },
    ];

    if (!isCompleted) {
      items.push(
        {
          key: "edit",
          label: "Edit Details",
          icon: Pencil,
          onClick: () => handleOpenEdit(record),
        },
        {
          key: "delete",
          label: "Delete",
          icon: Trash2,
          tone: "danger",
          dividerBefore: true,
          onClick: () => setConfirmDeleteId(record.id),
        }
      );
    }

    return items;
  }

  const monthSales = useMemo(() => {
    if (selectedMonth === "ALL") return sales;
    return sales.filter((s) => s.saleDate.slice(0, 7) === selectedMonth);
  }, [sales, selectedMonth]);

  const summary = useMemo(() => computeSalesSummary(monthSales), [monthSales]);

  const displayedSales = useMemo(() => {
    if (!harvestFilterId) return monthSales;
    return sales.filter((s) => s.harvestId === harvestFilterId);
  }, [monthSales, sales, harvestFilterId]);

  const pagedSales = useMemo(
    () => paginateRecords(displayedSales, effectiveSalesPage, DEFAULT_PAGE_SIZE),
    [displayedSales, effectiveSalesPage]
  );

  const filteredBatchCode = useMemo(() => {
    if (!harvestFilterId) return null;
    return (
      harvestStocks.find((b) => b.harvestId === harvestFilterId)?.harvestCode ??
      pendingHarvestEdit?.harvestCode ??
      null
    );
  }, [harvestFilterId, harvestStocks, pendingHarvestEdit]);

  const pendingSoldKg = useMemo(() => {
    if (!pendingHarvestEdit) return 0;
    return roundHarvestKg(
      sales
        .filter((s) => s.harvestId === pendingHarvestEdit.harvestId)
        .reduce((sum, s) => sum + s.soldQuantity, 0)
    );
  }, [sales, pendingHarvestEdit]);

  const pendingReductionNeededKg = pendingHarvestEdit
    ? Math.max(
        0,
        roundHarvestKg(pendingSoldKg - pendingHarvestEdit.desiredQuantity)
      )
    : 0;

  const totalAvailableStockKg = useMemo(
    () =>
      harvestStocks.reduce(
        (acc, item) => acc + Math.max(0, item.remainingQuantity),
        0
      ),
    [harvestStocks]
  );

  function handleOpenCreate() {
    setConfirmDeleteId(null);
    setEditingSale(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(record: SerializedSale) {
    setConfirmDeleteId(null);
    setEditingSale(record);
    setDrawerOpen(true);
  }

  function handleSaleSaved(sale: SerializedSale, mode: "create" | "edit") {
    if (mode === "edit") {
      onSaleUpdated(sale);
    } else {
      onSaleCreated(sale);
    }
    setDrawerOpen(false);
    setEditingSale(null);
    toast.success(mode === "edit" ? "Sale Updated" : "Sale Recorded", {
      description: `${sale.saleCode} · ${formatHarvestKg(sale.soldQuantity)} kg to ${sale.buyerName} (${formatLkr(sale.netRevenue)})`,
    });
    router.refresh();
  }

  async function handleDeleteSale(record: SerializedSale) {
    setDeletingId(record.id);
    try {
      const response = await fetch(`/api/sales/${record.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        deletedId?: string;
      };

      if (!response.ok) {
        toast.error("Could Not Delete Sale", {
          description: data.error || "Unable to remove sale record.",
        });
        return;
      }

      onSaleDeleted(record);
      setConfirmDeleteId(null);
      toast.success("Sale Deleted", {
        description: `${record.saleCode} removed and ${formatHarvestKg(record.soldQuantity)} kg restored to ${record.harvest.harvestCode}.`,
      });
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete sale record.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="space-y-4 print:hidden">
      {/* Return-Flow Banner when pendingHarvestEdit is active */}
      {pendingHarvestEdit ? (
        <section
          role="status"
          aria-label="Harvest return flow guidance"
          className={`rounded-2xl border-2 p-4 shadow-sm backdrop-blur-xl ${
            pendingReductionNeededKg <= 0.001
              ? "border-emerald-400 bg-emerald-50/95 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-100"
              : "border-amber-400 bg-amber-50/95 text-amber-950 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-100"
          }`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              {pendingReductionNeededKg <= 0.001 ? (
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1 text-xs">
                <p className="text-sm font-bold">
                  Adjusting Sales for {pendingHarvestEdit.harvestCode}
                </p>
                {pendingReductionNeededKg > 0.001 ? (
                  <p className="leading-relaxed">
                    Reduce linked sales by at least{" "}
                    <strong>
                      {formatHarvestKg(pendingReductionNeededKg)} kg
                    </strong>{" "}
                    (currently {formatHarvestKg(pendingSoldKg)} kg sold) so you
                    can update harvest quantity to{" "}
                    <strong>
                      {formatHarvestKg(pendingHarvestEdit.desiredQuantity)} kg
                    </strong>
                    .
                  </p>
                ) : (
                  <p className="leading-relaxed">
                    Linked sales ({formatHarvestKg(pendingSoldKg)} kg) now fit
                    within your target{" "}
                    <strong>
                      {formatHarvestKg(pendingHarvestEdit.desiredQuantity)} kg
                    </strong>{" "}
                    harvest quantity.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onReturnToHarvestEdit}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Return to Edit {pendingHarvestEdit.harvestCode}</span>
              </button>
              <button
                type="button"
                onClick={onCancelReturnFlow}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-300 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel Return Flow</span>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* KPI Summary Strip (4 frosted-glass cards) */}
      <section
        aria-label="Sales KPI summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Sold
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Scale className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatHarvestKg(summary.totalSoldKg)}{" "}
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              kg
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {summary.salesCount}{" "}
            {summary.salesCount === 1 ? "sale transaction" : "sale transactions"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Gross Sales
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Banknote className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
            {formatLkr(summary.totalGrossSales)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Total invoiced wholesale value
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Seller Commission
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Percent className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-amber-800 dark:text-amber-300 sm:text-2xl">
            {formatLkr(summary.totalCommission)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Brokerage &amp; selling deductions
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-300/80 bg-emerald-50/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.12)] backdrop-blur-xl dark:border-emerald-700/70 dark:bg-emerald-950/45 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Net Revenue
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-emerald-800 dark:text-emerald-300 sm:text-2xl">
            {formatLkr(summary.totalNetRevenue)}
          </p>
          <p className="mt-1 text-xs font-medium text-emerald-800/80 dark:text-emerald-300/80">
            Realized earnings after commission
          </p>
        </div>
      </section>

      {/* Header Action Bar */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <DollarSign
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Sales Ledger &amp; Stock Reconciliation</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Linked to {cycleCode} harvest batches ·{" "}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatHarvestKg(totalAvailableStockKg)} kg
              </span>{" "}
              remaining across harvested stock.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {harvestFilterId ? (
              <button
                type="button"
                onClick={onClearHarvestFilter}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filtered: {filteredBatchCode ?? "Selected Batch"}</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}

            <ExportPdfPopover
              moduleLabel="Sales Ledger"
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
                <span>+ Record Sale</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
          <MonthFilterStrip
            selectedMonth={selectedMonth}
            totalCount={sales.length}
            months={monthBuckets}
            onSelectMonth={setSelectedMonth}
            ariaLabel="Filter sales transactions by month"
          />
        </div>
      </section>

      {/* Empty State */}
      {displayedSales.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
            <DollarSign className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {harvestFilterId
              ? `No sales remaining for ${filteredBatchCode ?? "this batch"}`
              : selectedMonth !== "ALL"
                ? `No sales recorded in ${formatShortMonthHeading(selectedMonth)}`
                : "No sales recorded yet"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {harvestFilterId
              ? "All linked sales for this harvest batch have been removed or reassigned."
              : selectedMonth !== "ALL"
                ? "Switch back to All Months or record a new sale transaction for this period."
                : `Record buyer dispatches against available ${cropName} (${cycleCode}) harvest batches to track gross sales, commissions, net revenue, and remaining harvest stock.`}
          </p>
          {harvestFilterId ? (
            <button
              type="button"
              onClick={onClearHarvestFilter}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Show All Sales
            </button>
          ) : selectedMonth !== "ALL" ? (
            <button
              type="button"
              onClick={() => setSelectedMonth("ALL")}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Show All Months
            </button>
          ) : !isCompleted ? (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Record First Sale</span>
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Sales Ledger Table (md+) */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-950/[0.06] bg-[#F8FAF9] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-4 py-3">Sale ID</th>
                    <th className="px-4 py-3">Sale Date</th>
                    <th className="px-4 py-3">Harvest Ref</th>
                    <th className="px-4 py-3">Buyer Details</th>
                    <th className="px-4 py-3 text-right">Sold Qty</th>
                    <th className="px-4 py-3 text-right">Price / kg</th>
                    <th className="px-4 py-3 text-right">Gross Sales</th>
                    <th className="px-4 py-3 text-right">Commission</th>
                    <th className="px-4 py-3 text-right">Net Revenue</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800">
                  {pagedSales.items.map((record) => {
                    const gradeMeta = getHarvestQualityMeta(
                      record.harvest.qualityGrade
                    );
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
                                kind: "SALE",
                                record,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                          >
                            {record.saleCode}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                          {formatCycleDate(record.saleDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex w-fit rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {record.harvest.harvestCode}
                            </span>
                            <span
                              className={`inline-flex w-fit rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                            >
                              {gradeMeta.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {record.buyerName}
                          </p>
                          {record.buyerContact ? (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {record.buyerContact}
                            </p>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatHarvestKg(record.soldQuantity)} kg
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right text-slate-700 dark:text-slate-200 tabular-nums">
                          {formatLkr(record.pricePerKg)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatLkr(record.grossSales)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right text-amber-700 dark:text-amber-300 tabular-nums">
                          {formatLkr(record.sellerCommission)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatLkr(record.netRevenue)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          {!isCompleted && confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyDeleting}
                                onClick={() => void handleDeleteSale(record)}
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
                              label={record.saleCode}
                              items={buildSaleMenuItems(record)}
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

          {/* Mobile Sales Cards (360px+ <768px) */}
          <div className="space-y-3 md:hidden">
            {pagedSales.items.map((record) => {
              const gradeMeta = getHarvestQualityMeta(
                record.harvest.qualityGrade
              );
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
                              kind: "SALE",
                              record,
                              cycleCode,
                            })
                          }
                          className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 hover:underline dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                        >
                          {record.saleCode}
                        </button>
                        <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {record.harvest.harvestCode}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                        >
                          {gradeMeta.label}
                        </span>
                      </div>

                      <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                        <Building2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span className="truncate">{record.buyerName}</span>
                      </p>
                      {record.buyerContact ? (
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{record.buyerContact}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-start gap-1.5">
                      <div className="text-right">
                        <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatLkr(record.netRevenue)}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {formatHarvestKg(record.soldQuantity)} kg @{" "}
                          {formatLkr(record.pricePerKg)}
                        </p>
                      </div>
                      {!confirming ? (
                        <TableActionMenu
                          label={record.saleCode}
                          items={buildSaleMenuItems(record)}
                        />
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAF9] p-2.5 text-xs dark:bg-slate-800/60">
                    <div>
                      <span className="text-[11px] text-slate-400">
                        Gross Sales
                      </span>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatLkr(record.grossSales)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400">
                        Commission
                      </span>
                      <p className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        {formatLkr(record.sellerCommission)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCycleDate(record.saleDate)}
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
                        onClick={() => void handleDeleteSale(record)}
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
            currentPage={pagedSales.currentPage}
            totalPages={pagedSales.totalPages}
            totalRecords={pagedSales.totalRecords}
            startIndex={pagedSales.startIndex}
            endIndex={pagedSales.endIndex}
            onPageChange={setSalesPage}
          />
        </>
      )}

      <SaleDrawer
        open={drawerOpen}
        cycleId={cycleId}
        cycleCode={cycleCode}
        cropName={cropName}
        plantingDateIso={plantingDateIso}
        harvestStocks={harvestStocks}
        editingSale={editingSale}
        onClose={() => {
          setDrawerOpen(false);
          setEditingSale(null);
        }}
        onSaved={handleSaleSaved}
      />

      <RecordDetailDrawer
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={
          detailTarget?.kind === "SALE" && !isCompleted
            ? () => handleOpenEdit(detailTarget.record)
            : undefined
        }
      />
      </div>

      <SalesPrintDocument
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        cycleCode={cycleCode}
        cropName={cropName}
        cycleStatus={cycleStatus}
        plantingDateIso={plantingDateIso}
        preparedByText={preparedByText}
        period={exportPeriod}
        sales={sales}
      />
    </>
  );
}
