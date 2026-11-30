"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  DollarSign,
  Eye,
  FileDown,
  Filter,
  Loader2,
  MapPin,
  Pencil,
  Percent,
  Phone,
  Plus,
  Power,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  computeCommissionOverviewSummary,
  getBuyerTypeMeta,
  type BuyerCommissionOverviewPayload,
  type CommissionLedgerItem,
  type SerializedBuyer,
} from "@/lib/buyers-constants";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { formatMonthHeading } from "@/lib/crop-routine-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import { formatLkr } from "@/lib/sales-constants";
import { triggerPrintAfterRender } from "@/components/reports/export-pdf-popover";
import { BuyersCommissionPrintDocument } from "@/components/reports/buyers-commission-print-document";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import {
  DEFAULT_PAGE_SIZE,
  paginateRecords,
  TablePagination,
} from "@/components/ui/table-pagination";
import { BuyerDrawer } from "./buyer-drawer";

interface BuyersCommissionViewProps {
  initialData: BuyerCommissionOverviewPayload;
  baseGreenhousesPath: "/owner/greenhouses" | "/manager/greenhouses";
  preparedByText: string;
}

type ActiveTabKey = "ledger" | "directory";

type DetailModalTarget =
  | { kind: "SALE"; item: CommissionLedgerItem }
  | { kind: "BUYER"; item: SerializedBuyer }
  | null;

export function BuyersCommissionView({
  initialData,
  baseGreenhousesPath,
  preparedByText,
}: BuyersCommissionViewProps) {
  const router = useRouter();
  const [data, setData] = useState<BuyerCommissionOverviewPayload>(initialData);
  const [selectedMonth, setSelectedMonth] = useState<string>(initialData.month);
  const [selectedBuyerFilter, setSelectedBuyerFilter] = useState<string>("ALL");
  const [activeTab, setActiveTab] = useState<ActiveTabKey>("ledger");
  const [loadingMonth, setLoadingMonth] = useState(false);

  const [ledgerPage, setLedgerPage] = useState(1);
  const [directoryPage, setDirectoryPage] = useState(1);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBuyer, setEditingBuyer] = useState<SerializedBuyer | null>(null);
  const [detailTarget, setDetailTarget] = useState<DetailModalTarget>(null);
  const [togglingBuyerId, setTogglingBuyerId] = useState<string | null>(null);

  async function handleMonthChange(nextMonth: string) {
    setSelectedMonth(nextMonth);
    setLedgerPage(1);
    setDirectoryPage(1);
    setLoadingMonth(true);
    try {
      const response = await fetch(
        `/api/buyers?month=${encodeURIComponent(nextMonth)}`,
        {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        }
      );
      const payload = (await response.json().catch(() => null)) as
        | (BuyerCommissionOverviewPayload & { error?: string })
        | null;
      if (!response.ok || !payload) {
        toast.error("Unable to Load Period", {
          description: payload?.error || "Could not refresh buyer commissions.",
        });
        return;
      }
      setData(payload);
    } catch {
      toast.error("Network Error", {
        description: "Unable to load selected month commission ledger.",
      });
    } finally {
      setLoadingMonth(false);
    }
  }

  const filteredSales = useMemo(() => {
    if (selectedBuyerFilter === "ALL") {
      return data.sales;
    }
    const targetBuyer = data.buyers.find((b) => b.id === selectedBuyerFilter);
    return data.sales.filter((sale) => {
      if (sale.buyerId === selectedBuyerFilter) return true;
      if (
        targetBuyer &&
        !sale.buyerId &&
        sale.buyerName.trim().toLowerCase() ===
          targetBuyer.name.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    });
  }, [data.sales, data.buyers, selectedBuyerFilter]);

  const kpiSummary = useMemo(
    () => computeCommissionOverviewSummary(filteredSales, data.buyers),
    [filteredSales, data.buyers]
  );

  const paginatedSales = useMemo(
    () => paginateRecords(filteredSales, ledgerPage, DEFAULT_PAGE_SIZE),
    [filteredSales, ledgerPage]
  );

  const filteredBuyers = useMemo(() => {
    if (selectedBuyerFilter === "ALL") {
      return data.buyers;
    }
    return data.buyers.filter((b) => b.id === selectedBuyerFilter);
  }, [data.buyers, selectedBuyerFilter]);

  const paginatedBuyers = useMemo(
    () => paginateRecords(filteredBuyers, directoryPage, DEFAULT_PAGE_SIZE),
    [filteredBuyers, directoryPage]
  );

  const selectedBuyerLabel = useMemo(() => {
    if (selectedBuyerFilter === "ALL") return "All Registered Buyers";
    const found = data.buyers.find((b) => b.id === selectedBuyerFilter);
    return found ? `${found.buyerCode} • ${found.name}` : "All Buyers";
  }, [data.buyers, selectedBuyerFilter]);

  function openCreateBuyer() {
    setEditingBuyer(null);
    setDrawerOpen(true);
  }

  function openEditBuyer(buyer: SerializedBuyer) {
    setEditingBuyer(buyer);
    setDrawerOpen(true);
  }

  function handleBuyerSaved(saved: SerializedBuyer, mode: "create" | "edit") {
    setDrawerOpen(false);
    setEditingBuyer(null);

    setData((prev) => {
      const existingMetrics =
        prev.buyers.find((b) => b.id === saved.id)?.metrics ??
        saved.metrics ?? {
          salesCount: 0,
          totalSoldKg: 0,
          grossSales: 0,
          totalCommission: 0,
          netRevenue: 0,
        };
      const mergedBuyer: SerializedBuyer = {
        ...saved,
        metrics: existingMetrics,
      };
      const nextBuyers =
        mode === "create"
          ? [...prev.buyers, mergedBuyer].sort((a, b) =>
              a.name.localeCompare(b.name)
            )
          : prev.buyers
              .map((b) => (b.id === saved.id ? mergedBuyer : b))
              .sort((a, b) => a.name.localeCompare(b.name));
      return {
        ...prev,
        buyers: nextBuyers,
      };
    });

    toast.success(
      mode === "create" ? "Buyer Registered" : "Buyer Profile Updated",
      {
        description: `${saved.buyerCode} · ${saved.name}`,
      }
    );
  }

  async function handleToggleBuyerStatus(buyer: SerializedBuyer) {
    const nextStatus = buyer.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setTogglingBuyerId(buyer.id);
    try {
      const response = await fetch(`/api/buyers/${buyer.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        buyer?: SerializedBuyer;
      };
      if (!response.ok || !payload.buyer) {
        toast.error("Status Update Failed", {
          description: payload.error || "Unable to update buyer status.",
        });
        return;
      }

      setData((prev) => ({
        ...prev,
        buyers: prev.buyers.map((b) =>
          b.id === buyer.id ? { ...b, status: payload.buyer!.status } : b
        ),
      }));

      toast.success(
        nextStatus === "ACTIVE" ? "Buyer Activated" : "Buyer Deactivated",
        {
          description: `${buyer.buyerCode} · ${buyer.name}`,
        }
      );
    } catch {
      toast.error("Network Error", {
        description: "Unable to update buyer status right now.",
      });
    } finally {
      setTogglingBuyerId(null);
    }
  }

  function handleExportPdf() {
    triggerPrintAfterRender();
  }

  return (
    <>
      <div className="space-y-4 print:hidden">
        {/* Top Glassmorphic Control Header */}
        <section className="rounded-2xl border border-white/75 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Commercial Dispatch &amp; Commissions
              </p>
              <h1 className="mt-0.5 flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                <Building2
                  className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Buyers &amp; Commission Ledger</span>
              </h1>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
                Manage registered commercial buyers, default commission benchmarks,
                and period-by-period sales deductions.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Month Filter Dropdown */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="buyers-month-filter" className="sr-only">
                  Filter by month
                </label>
                <select
                  id="buyers-month-filter"
                  value={selectedMonth}
                  disabled={loadingMonth}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200 sm:text-sm cursor-pointer"
                >
                  <option value="ALL">All Months</option>
                  {data.availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthHeading(m)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Buyer Filter Dropdown */}
              <div className="flex items-center gap-1.5">
                <Filter
                  className="h-3.5 w-3.5 text-slate-400 hidden sm:block"
                  aria-hidden="true"
                />
                <label htmlFor="buyers-entity-filter" className="sr-only">
                  Filter by buyer
                </label>
                <select
                  id="buyers-entity-filter"
                  value={selectedBuyerFilter}
                  onChange={(e) => {
                    setSelectedBuyerFilter(e.target.value);
                    setLedgerPage(1);
                    setDirectoryPage(1);
                  }}
                  className="min-h-[40px] max-w-[210px] rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700/80 dark:bg-slate-800/90 dark:text-slate-200 sm:text-sm cursor-pointer"
                >
                  <option value="ALL">All Buyers ({data.buyers.length})</option>
                  {data.buyers.map((buyer) => (
                    <option key={buyer.id} value={buyer.id}>
                      {buyer.buyerCode} • {buyer.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <FileDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Export Commission PDF</span>
              </button>

              <button
                type="button"
                onClick={openCreateBuyer}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Register Buyer</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4 KPI Summary Cards */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-white/75 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Gross Sales
              </p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <DollarSign className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatLkr(kpiSummary.grossSales)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {kpiSummary.salesCount} transactions ·{" "}
              {formatHarvestKg(kpiSummary.totalSoldKg)} kg dispatched
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-amber-900/60 dark:bg-slate-900/85">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Total Buyer Commission
              </p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
              {formatLkr(kpiSummary.totalCommission)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Deducted seller/broker commission
            </p>
          </div>

          <div className="rounded-2xl border border-white/75 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Effective Commission Rate
              </p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                <Percent className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpiSummary.effectiveCommissionRate.toFixed(2)}%
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Weighted share across selected sales
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-xl dark:border-emerald-900/60 dark:bg-slate-900/85">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Net Revenue After Comm.
              </p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {formatLkr(kpiSummary.netRevenue)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {kpiSummary.activeBuyersCount} active registered buyers
            </p>
          </div>
        </section>

        {/* Main Tabbed Panel */}
        <section className="rounded-2xl border border-white/75 bg-white/85 shadow-sm backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85">
          {/* Pill Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 sm:px-5">
            <div
              role="tablist"
              aria-label="Buyers and commission sections"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-700/80 dark:bg-slate-800/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "ledger"}
                onClick={() => setActiveTab("ledger")}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "ledger"
                    ? "bg-white text-emerald-800 shadow-xs dark:bg-slate-900 dark:text-emerald-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <span>Commission Ledger (SAL)</span>
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {filteredSales.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "directory"}
                onClick={() => setActiveTab("directory")}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "directory"
                    ? "bg-white text-emerald-800 shadow-xs dark:bg-slate-900 dark:text-emerald-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <span>Registered Buyers Directory</span>
                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {filteredBuyers.length}
                </span>
              </button>
            </div>

            {loadingMonth ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Updating period...
              </span>
            ) : null}
          </div>

          {/* TAB 1: COMMISSION LEDGER (SAL) */}
          {activeTab === "ledger" ? (
            <div>
              {filteredSales.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <DollarSign className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
                  <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                    No Commission Entries Found
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Try selecting &ldquo;All Months&rdquo; or another buyer filter, or
                    record a sale inside any active crop cycle.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-emerald-950/[0.06] bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                          <th className="px-4 py-3">Sale ID</th>
                          <th className="px-3 py-3">Date</th>
                          <th className="px-3 py-3">Greenhouse / Crop</th>
                          <th className="px-3 py-3">Buyer Name</th>
                          <th className="px-3 py-3 text-right">Sold kg</th>
                          <th className="px-3 py-3 text-right">Gross Sales</th>
                          <th className="px-3 py-3 text-right">Commission</th>
                          <th className="px-3 py-3 text-right">Comm %</th>
                          <th className="px-3 py-3 text-right">Net Revenue</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.05] dark:divide-slate-800/80">
                        {paginatedSales.items.map((item) => {
                          const menuItems: TableActionMenuItem[] = [
                            {
                              key: "view",
                              label: "View Details",
                              icon: Eye,
                              onClick: () =>
                                setDetailTarget({ kind: "SALE", item }),
                            },
                            {
                              key: "cycle",
                              label: "Open Crop Cycle Sales",
                              icon: TrendingUp,
                              onClick: () => {
                                router.push(
                                  `${baseGreenhousesPath}/${item.greenhouseId}/cycles/${item.cropCycleId}?tab=sales`
                                );
                              },
                            },
                          ];

                          return (
                            <tr
                              key={item.id}
                              className="transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailTarget({ kind: "SALE", item })
                                  }
                                  className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:underline dark:bg-emerald-950/70 dark:text-emerald-300 cursor-pointer"
                                >
                                  {item.saleCode}
                                </button>
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                {formatCycleDate(item.saleDate)}
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.greenhouseCode} · {item.cycleCode}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.cropName}
                                </p>
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.buyerName}
                                </p>
                                {item.buyerCode ? (
                                  <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                    {item.buyerCode}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {formatHarvestKg(item.soldQuantity)} kg
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100">
                                {formatLkr(item.grossSales)}
                              </td>
                              <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                                {formatLkr(item.sellerCommission)}
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {item.commissionRatePct.toFixed(2)}%
                              </td>
                              <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                                {formatLkr(item.netRevenue)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <TableActionMenu
                                  label={`Actions for ${item.saleCode}`}
                                  items={menuItems}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards (<md) */}
                  <div className="divide-y divide-emerald-950/[0.06] md:hidden dark:divide-slate-800">
                    {paginatedSales.items.map((item) => (
                      <div key={item.id} className="space-y-2.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setDetailTarget({ kind: "SALE", item })
                              }
                              className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:underline dark:bg-emerald-950/70 dark:text-emerald-300 cursor-pointer"
                            >
                              {item.saleCode}
                            </button>
                            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                              {item.buyerName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.greenhouseCode} · {item.cropName} ·{" "}
                              {formatCycleDate(item.saleDate)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                              {item.commissionRatePct.toFixed(1)}%
                            </span>
                            <TableActionMenu
                              label={`Actions for ${item.saleCode}`}
                              items={[
                                {
                                  key: "view-mobile",
                                  label: "View Details",
                                  icon: Eye,
                                  onClick: () =>
                                    setDetailTarget({ kind: "SALE", item }),
                                },
                                {
                                  key: "cycle-mobile",
                                  label: "Open Crop Cycle Sales",
                                  icon: TrendingUp,
                                  onClick: () => {
                                    router.push(
                                      `${baseGreenhousesPath}/${item.greenhouseId}/cycles/${item.cropCycleId}?tab=sales`
                                    );
                                  },
                                },
                              ]}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/90 p-2.5 text-[11px] dark:bg-slate-800/50">
                          <div>
                            <p className="text-slate-500 dark:text-slate-400">
                              Gross
                            </p>
                            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {formatLkr(item.grossSales)}
                            </p>
                          </div>
                          <div>
                            <p className="text-amber-700 dark:text-amber-300">
                              Commission
                            </p>
                            <p className="font-mono font-semibold text-amber-700 dark:text-amber-300">
                              {formatLkr(item.sellerCommission)}
                            </p>
                          </div>
                          <div>
                            <p className="text-emerald-700 dark:text-emerald-300">
                              Net
                            </p>
                            <p className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                              {formatLkr(item.netRevenue)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800">
                    <TablePagination
                      currentPage={paginatedSales.currentPage}
                      totalPages={paginatedSales.totalPages}
                      totalRecords={paginatedSales.totalRecords}
                      startIndex={paginatedSales.startIndex}
                      endIndex={paginatedSales.endIndex}
                      onPageChange={setLedgerPage}
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            /* TAB 2: REGISTERED BUYERS DIRECTORY */
            <div>
              {filteredBuyers.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <Building2 className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
                  <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                    No Registered Buyers Yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Click &ldquo;+ Register Buyer&rdquo; above to add wholesale,
                    retail, or direct buyers.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-emerald-950/[0.06] bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                          <th className="px-4 py-3">Buyer ID</th>
                          <th className="px-3 py-3">Buyer / Company</th>
                          <th className="px-3 py-3">Type</th>
                          <th className="px-3 py-3">Phone &amp; Location</th>
                          <th className="px-3 py-3 text-right">Default Comm %</th>
                          <th className="px-3 py-3 text-right">
                            Period Commission
                          </th>
                          <th className="px-3 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.05] dark:divide-slate-800/80">
                        {paginatedBuyers.items.map((buyer) => {
                          const typeMeta = getBuyerTypeMeta(buyer.buyerType);
                          const isToggling = togglingBuyerId === buyer.id;
                          const menuItems: TableActionMenuItem[] = [
                            {
                              key: "view",
                              label: "View Details",
                              icon: Eye,
                              onClick: () =>
                                setDetailTarget({ kind: "BUYER", item: buyer }),
                            },
                            {
                              key: "edit",
                              label: "Edit Buyer",
                              icon: Pencil,
                              onClick: () => openEditBuyer(buyer),
                            },
                            {
                              key: "toggle",
                              label:
                                buyer.status === "ACTIVE"
                                  ? "Deactivate"
                                  : "Activate",
                              icon: Power,
                              disabled: isToggling,
                              onClick: () => handleToggleBuyerStatus(buyer),
                            },
                          ];

                          return (
                            <tr
                              key={buyer.id}
                              className="transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailTarget({
                                      kind: "BUYER",
                                      item: buyer,
                                    })
                                  }
                                  className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:underline dark:bg-emerald-950/70 dark:text-emerald-300 cursor-pointer"
                                >
                                  {buyer.buyerCode}
                                </button>
                              </td>
                              <td className="px-3 py-3">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {buyer.name}
                                </p>
                                {buyer.contactPerson ? (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Contact: {buyer.contactPerson}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.label}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                                <p>{buyer.phone || "—"}</p>
                                {buyer.location ? (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {buyer.location}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {buyer.defaultCommissionRate !== null
                                  ? `${buyer.defaultCommissionRate}%`
                                  : "—"}
                              </td>
                              <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                                {formatLkr(buyer.metrics?.totalCommission ?? 0)}
                              </td>
                              <td className="px-3 py-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                    buyer.status === "ACTIVE"
                                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800"
                                      : "bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700"
                                  }`}
                                >
                                  {buyer.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <TableActionMenu
                                  label={`Actions for ${buyer.buyerCode}`}
                                  items={menuItems}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards (<md) */}
                  <div className="divide-y divide-emerald-950/[0.06] md:hidden dark:divide-slate-800">
                    {paginatedBuyers.items.map((buyer) => {
                      const typeMeta = getBuyerTypeMeta(buyer.buyerType);
                      return (
                        <div key={buyer.id} className="space-y-2.5 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailTarget({
                                      kind: "BUYER",
                                      item: buyer,
                                    })
                                  }
                                  className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 hover:underline dark:bg-emerald-950/70 dark:text-emerald-300 cursor-pointer"
                                >
                                  {buyer.buyerCode}
                                </button>
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.label}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                                {buyer.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {buyer.phone || "No phone"}
                                {buyer.location ? ` · ${buyer.location}` : ""}
                              </p>
                            </div>
                            <TableActionMenu
                              label={`Actions for ${buyer.buyerCode}`}
                              items={[
                                {
                                  key: "view-mobile",
                                  label: "View Details",
                                  icon: Eye,
                                  onClick: () =>
                                    setDetailTarget({
                                      kind: "BUYER",
                                      item: buyer,
                                    }),
                                },
                                {
                                  key: "edit-mobile",
                                  label: "Edit Buyer",
                                  icon: Pencil,
                                  onClick: () => openEditBuyer(buyer),
                                },
                                {
                                  key: "toggle-mobile",
                                  label:
                                    buyer.status === "ACTIVE"
                                      ? "Deactivate"
                                      : "Activate",
                                  icon: Power,
                                  onClick: () => handleToggleBuyerStatus(buyer),
                                },
                              ]}
                            />
                          </div>

                          <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-3 py-2 text-[11px] dark:bg-slate-800/50">
                            <span className="text-slate-500 dark:text-slate-400">
                              Period Comm:{" "}
                              <strong className="font-mono text-amber-700 dark:text-amber-300">
                                {formatLkr(
                                  buyer.metrics?.totalCommission ?? 0
                                )}
                              </strong>
                            </span>
                            <span
                              className={`font-bold ${
                                buyer.status === "ACTIVE"
                                  ? "text-emerald-700 dark:text-emerald-300"
                                  : "text-slate-500"
                              }`}
                            >
                              {buyer.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800">
                    <TablePagination
                      currentPage={paginatedBuyers.currentPage}
                      totalPages={paginatedBuyers.totalPages}
                      totalRecords={paginatedBuyers.totalRecords}
                      startIndex={paginatedBuyers.startIndex}
                      endIndex={paginatedBuyers.endIndex}
                      onPageChange={setDirectoryPage}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Buyer Create / Edit Slide-Over Drawer */}
      <BuyerDrawer
        open={drawerOpen}
        editingBuyer={editingBuyer}
        onClose={() => {
          setDrawerOpen(false);
          setEditingBuyer(null);
        }}
        onSaved={handleBuyerSaved}
      />

      {/* Detail Slide-Over Drawer for SALE or BUYER */}
      {detailTarget ? (
        <div
          className="fixed inset-0 z-50 flex justify-end print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setDetailTarget(null)}
            aria-hidden="true"
            className="fixed inset-0 bg-emerald-950/35 backdrop-blur-xs"
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
              <div>
                <p className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {detailTarget.kind === "SALE"
                    ? detailTarget.item.saleCode
                    : detailTarget.item.buyerCode}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                  {detailTarget.kind === "SALE"
                    ? "Sale Commission Details"
                    : detailTarget.item.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close detail view"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {detailTarget.kind === "SALE" ? (
                <>
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Sale Date
                      </p>
                      <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {formatCycleDate(detailTarget.item.saleDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Greenhouse &amp; Cycle
                      </p>
                      <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {detailTarget.item.greenhouseCode} ·{" "}
                        {detailTarget.item.cycleCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Buyer Name
                      </p>
                      <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {detailTarget.item.buyerName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Sold Quantity
                      </p>
                      <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {formatHarvestKg(detailTarget.item.soldQuantity)} kg @{" "}
                        {formatLkr(detailTarget.item.pricePerKg)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Gross Sales
                      </p>
                      <p className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatLkr(detailTarget.item.grossSales)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                        Seller Commission (
                        {detailTarget.item.commissionRatePct.toFixed(2)}%)
                      </p>
                      <p className="mt-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                        {formatLkr(detailTarget.item.sellerCommission)}
                      </p>
                    </div>
                    <div className="col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-800 dark:bg-emerald-950/50">
                      <p className="text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                        Net Realized Revenue
                      </p>
                      <p className="mt-0.5 font-mono text-base font-extrabold text-emerald-700 dark:text-emerald-200">
                        {formatLkr(detailTarget.item.netRevenue)}
                      </p>
                    </div>
                  </div>

                  {detailTarget.item.notes ? (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Notes
                      </p>
                      <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                        {detailTarget.item.notes}
                      </p>
                    </div>
                  ) : null}

                  <Link
                    href={`${baseGreenhousesPath}/${detailTarget.item.greenhouseId}/cycles/${detailTarget.item.cropCycleId}?tab=sales`}
                    className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Open Crop Cycle Sales Ledger
                  </Link>
                </>
              ) : (
                <>
                  <div className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          getBuyerTypeMeta(detailTarget.item.buyerType)
                            .badgeClass
                        }`}
                      >
                        {getBuyerTypeMeta(detailTarget.item.buyerType).label}
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        {detailTarget.item.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="flex items-start gap-2">
                        <User className="mt-0.5 h-3.5 w-3.5 text-slate-400" />
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-500">
                            Contact Person
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {detailTarget.item.contactPerson || "—"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Phone className="mt-0.5 h-3.5 w-3.5 text-slate-400" />
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-500">
                            Phone
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {detailTarget.item.phone || "—"}
                          </p>
                        </div>
                      </div>
                      <div className="col-span-2 flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 text-slate-400" />
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-500">
                            Location / Market
                          </p>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {detailTarget.item.location || "—"}
                          </p>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          Default Commission
                        </p>
                        <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {detailTarget.item.defaultCommissionRate !== null
                            ? `${detailTarget.item.defaultCommissionRate}%`
                            : "Not configured"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                          Period Commission
                        </p>
                        <p className="font-mono font-bold text-amber-700 dark:text-amber-300">
                          {formatLkr(
                            detailTarget.item.metrics?.totalCommission ?? 0
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {detailTarget.item.notes ? (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-[10px] font-bold uppercase text-slate-500">
                        Agreement Notes
                      </p>
                      <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                        {detailTarget.item.notes}
                      </p>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      const buyer = detailTarget.item;
                      setDetailTarget(null);
                      openEditBuyer(buyer);
                    }}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Buyer Profile</span>
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Hidden A4 Print Report Container */}
      <BuyersCommissionPrintDocument
        month={selectedMonth}
        selectedBuyerLabel={selectedBuyerLabel}
        preparedByText={preparedByText}
        buyers={data.buyers}
        sales={filteredSales}
      />
    </>
  );
}
