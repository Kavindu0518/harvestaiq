"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  PackageX,
  Printer,
  RefreshCw,
  Sprout,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Wheat,
} from "lucide-react";
import { toast } from "sonner";
import type { MonthlyAuditReportData } from "@/lib/audit-report-constants";
import {
  CROP_CYCLE_STATUS_BADGE_CLASSES,
  formatCycleDate,
} from "@/lib/crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  shiftMonth,
} from "@/lib/crop-routine-constants";
import { triggerCsvDownload, type CsvCellValue } from "@/lib/csv-export";
import {
  formatHarvestKg,
  getDisposalReasonMeta,
  getHarvestQualityMeta,
} from "@/lib/harvests-constants";
import { roundCurrency } from "@/lib/sales-constants";
import {
  formatAreaMetric,
  formatDimensionsFeet,
} from "@/lib/sri-lanka-locations";
import { MonthlyAuditPrintDocument } from "@/components/reports/monthly-audit-print-document";

interface MonthlyAuditReportViewProps {
  greenhouseId: string;
  greenhouseCode: string;
  greenhouseName: string;
  initialReport: MonthlyAuditReportData | null;
  refreshSignal: number;
}

function formatLkrNumeric(value: number): string {
  return roundCurrency(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatSignedLkr(value: number): string {
  const rounded = roundCurrency(value);
  if (rounded < 0) {
    return `-LKR ${formatLkrNumeric(Math.abs(rounded))}`;
  }
  return `LKR ${formatLkrNumeric(rounded)}`;
}

function SectionBadge({ number, title }: { number: string; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex h-6 min-w-[26px] items-center justify-center rounded-md bg-[#064E3B] px-1.5 font-mono text-[11px] font-bold text-white print:bg-[#064E3B] print:text-white">
        {number}
      </span>
      <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 print:text-[13px] print:text-slate-900">
        {title}
      </h3>
    </div>
  );
}

export function MonthlyAuditReportView({
  greenhouseId,
  greenhouseCode,
  greenhouseName,
  initialReport,
  refreshSignal,
}: MonthlyAuditReportViewProps) {
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const todayStr = useMemo(() => getColomboTodayString(), []);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => initialReport?.month ?? currentMonth
  );
  const [report, setReport] = useState<MonthlyAuditReportData | null>(
    initialReport
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastRefreshSignalRef = useRef(refreshSignal);

  const loadReport = useCallback(
    async (month: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetch(
          `/api/greenhouses/${greenhouseId}/audit-report?month=${encodeURIComponent(month)}`,
          {
            method: "GET",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );

        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          report?: MonthlyAuditReportData;
        };

        if (!res.ok || !data.report) {
          throw new Error(data.error || "Unable to load audit report.");
        }

        setReport(data.report);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to load monthly financial audit report.";
        setErrorMessage(msg);
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [greenhouseId]
  );

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (lastRefreshSignalRef.current !== refreshSignal) {
      lastRefreshSignalRef.current = refreshSignal;
      void loadReport(selectedMonth);
    }
  }, [refreshSignal, selectedMonth, loadReport]);

  function handleSelectMonth(nextMonth: string) {
    setSelectedMonth(nextMonth);
    void loadReport(nextMonth);
  }

  function handleDownloadCsv() {
    if (!report) return;
    const fin = report.financialSummary;
    const rc = report.routineCompliance;

    const rows: CsvCellValue[][] = [
      ["HARVESTAIQ MONTHLY FINANCIAL & OPERATIONAL AUDIT REPORT"],
      [
        "Greenhouse",
        `${report.greenhouse.code} - ${report.greenhouse.name}`,
        "Reporting Period",
        `${report.monthLabel} (${report.month})`,
      ],
      [
        "Location",
        report.greenhouse.locationLabel,
        "Generated Date",
        formatCycleDate(todayStr),
      ],
      [
        "Prepared By",
        `${report.preparedBy.name} (${report.preparedBy.userCode})`,
        "Active Crop Cycles",
        report.activeCropCycles.length > 0
          ? report.activeCropCycles
              .map((c) => `${c.cycleCode} (${c.cropName})`)
              .join("; ")
          : "None",
      ],
      [],
      ["01. FINANCIAL SUMMARY"],
      ["Metric", "Amount (LKR) / Value"],
      ["Gross Sales (LKR)", fin.grossSales.toFixed(2)],
      ["Seller Commission (LKR)", fin.sellerCommission.toFixed(2)],
      ["Net Revenue (LKR)", fin.netRevenue.toFixed(2)],
      ["Total Direct Crop Expenses (LKR)", fin.totalDirectExpenses.toFixed(2)],
      ["Total Greenhouse Overhead (LKR)", fin.totalOverheadExpenses.toFixed(2)],
      ["Combined Total Expenses (LKR)", fin.totalExpenses.toFixed(2)],
      ["Net Monthly Profit / Loss (LKR)", fin.netProfitLoss.toFixed(2)],
      [
        "Profit Margin (%)",
        fin.profitMarginPct !== null ? `${fin.profitMarginPct}%` : "N/A",
      ],
      [],
      ["02. INCOME LEDGER (SAL)"],
      [
        "Sale ID",
        "Sale Date",
        "Crop",
        "Batch",
        "Buyer",
        "Sold Qty (kg)",
        "Price / kg (LKR)",
        "Gross Sales (LKR)",
        "Commission (LKR)",
        "Net Revenue (LKR)",
      ],
      ...report.incomeLedger.items.map((s) => [
        s.saleCode,
        s.saleDate.slice(0, 10),
        s.cropName,
        s.harvestCode,
        s.buyerName,
        s.soldQuantity.toFixed(2),
        s.pricePerKg.toFixed(2),
        s.grossSales.toFixed(2),
        s.sellerCommission.toFixed(2),
        s.netRevenue.toFixed(2),
      ]),
      [
        "TOTALS",
        "",
        "",
        "",
        `${report.incomeLedger.items.length} sales`,
        report.incomeLedger.totals.soldQuantity.toFixed(2),
        "",
        report.incomeLedger.totals.grossSales.toFixed(2),
        report.incomeLedger.totals.sellerCommission.toFixed(2),
        report.incomeLedger.totals.netRevenue.toFixed(2),
      ],
      [],
      ["03. EXPENSE SUMMARY MATRIX (DIRECT CROP VS GREENHOUSE OVERHEAD)"],
      [
        "Category",
        "Direct Crop Expenses (LKR)",
        "Greenhouse Overhead (LKR)",
        "Row Total (LKR)",
        "Share (%)",
      ],
      ...report.expenseMatrix.rows.map((r) => [
        r.label,
        r.directCropExpenses.toFixed(2),
        r.greenhouseOverhead.toFixed(2),
        r.rowTotal.toFixed(2),
        `${r.sharePct.toFixed(1)}%`,
      ]),
      [
        "TOTALS",
        report.expenseMatrix.totalDirectExpenses.toFixed(2),
        report.expenseMatrix.totalOverheadExpenses.toFixed(2),
        report.expenseMatrix.totalExpenses.toFixed(2),
        report.expenseMatrix.totalExpenses > 0 ? "100.0%" : "0.0%",
      ],
      [],
      ["04. STOCK RECONCILIATION (HRV)"],
      [
        "Batch Code",
        "Harvest Date",
        "Crop",
        "Quality Grade",
        "Harvested (kg)",
        "Sold (kg)",
        "Disposed (kg)",
        "Available Stock (kg)",
      ],
      ...report.stockReconciliation.items.map((h) => [
        h.harvestCode,
        h.harvestDate.slice(0, 10),
        h.cropName,
        getHarvestQualityMeta(h.qualityGrade).label,
        h.harvestQuantity.toFixed(2),
        h.soldQuantity.toFixed(2),
        h.disposedQuantity.toFixed(2),
        h.availableQuantity.toFixed(2),
      ]),
      [
        "TOTALS",
        "",
        "",
        `${report.stockReconciliation.items.length} batches`,
        report.stockReconciliation.totals.harvestQuantity.toFixed(2),
        report.stockReconciliation.totals.soldQuantity.toFixed(2),
        report.stockReconciliation.totals.disposedQuantity.toFixed(2),
        report.stockReconciliation.totals.availableQuantity.toFixed(2),
      ],
      [],
      ["05. NON-SALE ADJUSTMENTS (DSP)"],
      [
        "Disposal ID",
        "Date",
        "Harvest Ref",
        "Reason",
        "Quantity (kg)",
        "Recipient / Note",
      ],
      ...report.disposalAdjustments.items.map((d) => [
        d.disposalCode,
        d.disposalDate.slice(0, 10),
        d.harvestCode,
        getDisposalReasonMeta(d.reason).label,
        d.quantity.toFixed(2),
        d.recipientOrNote ?? "",
      ]),
      [
        "TOTAL",
        "",
        "",
        `${report.disposalAdjustments.items.length} records`,
        report.disposalAdjustments.totalQuantity.toFixed(2),
        "",
      ],
      [],
      ["06. ROUTINE CALENDAR COMPLIANCE"],
      ["Metric", "Count / Rate"],
      ["Scheduled Days", rc.scheduledCount],
      ["Completed Days", rc.completedCount],
      ["Substituted Days", rc.substitutedCount],
      ["Skipped / Missed Days", rc.skippedCount],
      ["Pending Days", rc.pendingCount],
      ["Completion Rate (%)", `${rc.completionRatePct}%`],
      [],
      ["07. CROP CYCLE SNAPSHOT"],
      [
        "Cycle Code",
        "Crop Name",
        "Planting Date",
        "Status",
        "Harvested in Month (kg)",
        "Net Revenue (LKR)",
        "Direct Expenses (LKR)",
        "Cycle Contribution (LKR)",
      ],
      ...report.cropCycleSnapshots.map((c) => [
        c.cycleCode,
        c.cropName,
        c.plantingDate.slice(0, 10),
        c.status,
        c.harvestedKg.toFixed(2),
        c.netRevenue.toFixed(2),
        c.directExpenses.toFixed(2),
        c.cycleContribution.toFixed(2),
      ]),
      [],
      ["08. AUTO-GENERATED AUDIT OBSERVATIONS"],
      ...report.observations.map((obs, idx) => [`Observation ${idx + 1}`, obs.text]),
    ];

    triggerCsvDownload(
      `HarvestAIQ_${report.greenhouse.code}_Audit_${report.month}.csv`,
      rows
    );
    toast.success("Monthly Audit CSV Downloaded", {
      description: `Saved HarvestAIQ_${report.greenhouse.code}_Audit_${report.month}.csv`,
    });
  }

  function handlePrintAuditPdf() {
    window.print();
  }

  const monthHeading = formatMonthHeading(selectedMonth);
  const fin = report?.financialSummary;
  const rc = report?.routineCompliance;
  const isProfitable = (fin?.netProfitLoss ?? 0) >= 0;

  return (
    <>
      <div className="space-y-4 print:hidden">
      {/* Month Controls & Download Actions (Hidden on Print) */}
      <section
        aria-label="Monthly audit report controls"
        className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none print:hidden"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleSelectMonth(shiftMonth(selectedMonth, -1))}
                aria-label="Previous audit month"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[144px] px-2 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                {monthHeading}
              </span>
              <button
                type="button"
                disabled={loading || selectedMonth >= currentMonth}
                onClick={() => handleSelectMonth(shiftMonth(selectedMonth, 1))}
                aria-label="Next audit month"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadReport(selectedMonth)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!report || loading}
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50/90 px-4 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/70 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Audit CSV (Excel)</span>
            </button>

            <button
              type="button"
              disabled={!report || loading}
              onClick={handlePrintAuditPdf}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Download Audit PDF (Print Report)</span>
            </button>
          </div>
        </div>
      </section>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 print:hidden"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {loading && !report ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border border-white/70 bg-white/85 p-8 text-xs text-slate-500 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/85">
          <Loader2
            className="h-6 w-6 animate-spin text-emerald-600"
            aria-hidden="true"
          />
          <span>
            Compiling {monthHeading} audit statement for {greenhouseCode} (
            {greenhouseName})...
          </span>
        </div>
      ) : report && fin && rc ? (
        <div className="space-y-4 print:space-y-3">
          {/* ================================================================= */}
          {/* PAGE 1 — FINANCIAL STATEMENT (Sections 01–03)                     */}
          {/* ================================================================= */}
          <div className="space-y-4 print:space-y-3">
            {/* Executive Letterhead & Metadata */}
            <header className="overflow-hidden rounded-2xl border border-white/70 bg-white/95 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/95 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break">
              <div className="bg-[#064E3B] px-5 py-3.5 text-white print:px-4 print:py-2.5">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet
                      className="h-4 w-4 text-emerald-300"
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-200">
                      HarvestAIQ Agritech Cloud · Formal Audit Statement
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-emerald-100">
                    Page 1 of 2 · Financial Statement
                  </span>
                </div>
                <h2 className="mt-1 text-base font-extrabold tracking-tight sm:text-lg print:text-base">
                  Monthly Financial &amp; Operational Audit —{" "}
                  {report.greenhouse.code} ({report.greenhouse.name})
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-emerald-950/[0.06] px-5 py-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 print:grid-cols-4 print:gap-2 print:px-4 print:py-2.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Greenhouse Facility
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {report.greenhouse.code} · {report.greenhouse.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {report.greenhouse.locationLabel}
                  </p>
                  {(() => {
                    const dims = formatDimensionsFeet(
                      report.greenhouse.length,
                      report.greenhouse.width
                    );
                    const area = formatAreaMetric(
                      report.greenhouse.growingArea ??
                        report.greenhouse.totalArea,
                      report.greenhouse.areaUnit
                    );
                    const specs = [dims, area].filter(Boolean).join(" · ");
                    return specs ? (
                      <p className="mt-0.5 font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {specs}
                      </p>
                    ) : null;
                  })()}
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Reporting Period
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {report.monthLabel}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Generated {formatCycleDate(todayStr)}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Prepared By
                  </p>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {report.preparedBy.name}
                  </p>
                  <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 print:text-slate-600">
                    ID: {report.preparedBy.userCode}
                  </p>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Crop Cycle(s) in Period
                  </p>
                  {report.activeCropCycles.length > 0 ? (
                    <div className="mt-0.5 space-y-0.5">
                      {report.activeCropCycles.slice(0, 2).map((c) => (
                        <p
                          key={c.id}
                          className="truncate font-semibold text-slate-800 dark:text-slate-200 print:text-slate-900"
                        >
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 print:text-slate-800">
                            {c.cycleCode}
                          </span>{" "}
                          · {c.cropName}
                        </p>
                      ))}
                      {report.activeCropCycles.length > 2 ? (
                        <p className="text-[10px] text-slate-500">
                          +{report.activeCropCycles.length - 2} more cycles
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-slate-500">
                      No active cycles overlapping period
                    </p>
                  )}
                </div>
              </div>
            </header>

            {/* 01. Financial Summary */}
            <section
              aria-label="01 Financial Summary"
              className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:p-3 print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-2.5 dark:border-slate-800 print:border-slate-300">
                <SectionBadge number="01" title="Financial Summary (P&L Statement)" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Currency: Sri Lankan Rupees (LKR)
                </span>
              </div>

              {/* Executive Highlights Strip */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60 print:border-slate-200 print:bg-slate-50 print:p-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Net Sales Revenue
                  </p>
                  <p className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums print:text-sm print:text-slate-900">
                    LKR {formatLkrNumeric(fin.netRevenue)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {fin.salesCount} {fin.salesCount === 1 ? "sale" : "sales"}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60 print:border-slate-200 print:bg-slate-50 print:p-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Total Expenses
                  </p>
                  <p className="mt-1 text-base font-extrabold text-rose-700 dark:text-rose-400 tabular-nums print:text-sm print:text-rose-800">
                    LKR {formatLkrNumeric(fin.totalExpenses)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {fin.directExpenseCount + fin.overheadExpenseCount} entries
                  </p>
                </div>

                <div
                  className={`rounded-xl border p-3 print:p-2 ${
                    isProfitable
                      ? "border-emerald-300 bg-emerald-50/90 dark:border-emerald-800 dark:bg-emerald-950/50 print:border-emerald-700 print:bg-emerald-50"
                      : "border-rose-300 bg-rose-50/90 dark:border-rose-800 dark:bg-rose-950/50 print:border-rose-700 print:bg-rose-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isProfitable
                          ? "text-emerald-800 dark:text-emerald-300 print:text-emerald-900"
                          : "text-rose-800 dark:text-rose-300 print:text-rose-900"
                      }`}
                    >
                      Net Profit / Loss
                    </p>
                    {isProfitable ? (
                      <TrendingUp
                        className="h-3.5 w-3.5 text-emerald-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <TrendingDown
                        className="h-3.5 w-3.5 text-rose-700"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p
                    className={`mt-1 text-base font-extrabold tabular-nums print:text-sm ${
                      isProfitable
                        ? "text-emerald-900 dark:text-emerald-200 print:text-emerald-900"
                        : "text-rose-900 dark:text-rose-200 print:text-rose-900"
                    }`}
                  >
                    {formatSignedLkr(fin.netProfitLoss)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {isProfitable ? "Monthly Operating Surplus" : "Monthly Deficit"}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-950/[0.06] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60 print:border-slate-200 print:bg-slate-50 print:p-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Net Profit Margin
                  </p>
                  <p className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums print:text-sm print:text-slate-900">
                    {fin.profitMarginPct !== null
                      ? `${fin.profitMarginPct.toFixed(1)}%`
                      : "N/A"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Net P&amp;L ÷ Net Revenue
                  </p>
                </div>
              </div>

              {/* Compact Reconciliation Table */}
              <div className="mt-3 overflow-hidden rounded-xl border border-emerald-950/[0.08] dark:border-slate-800 print:border-slate-300">
                <table className="w-full border-collapse text-xs">
                  <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                    <tr>
                      <td className="px-3.5 py-2 font-medium text-slate-700 dark:text-slate-300">
                        Gross Sales Revenue (All Wholesale Dispatches)
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatLkrNumeric(fin.grossSales)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 text-slate-600 dark:text-slate-400">
                        Less: Seller Commission &amp; Brokerage Deductions
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        ({formatLkrNumeric(fin.sellerCommission)})
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/50 dark:bg-emerald-950/20 print:bg-slate-50">
                      <td className="px-3.5 py-2 font-bold text-slate-900 dark:text-slate-100">
                        Net Sales Revenue
                      </td>
                      <td className="px-3.5 py-2 text-right font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums print:text-slate-900">
                        {formatLkrNumeric(fin.netRevenue)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 text-slate-600 dark:text-slate-400">
                        Less: Direct Crop Cycle Expenses ({fin.directExpenseCount}{" "}
                        entries)
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                        ({formatLkrNumeric(fin.totalDirectExpenses)})
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 text-slate-600 dark:text-slate-400">
                        Less: Greenhouse General Overhead (
                        {fin.overheadExpenseCount} entries)
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                        ({formatLkrNumeric(fin.totalOverheadExpenses)})
                      </td>
                    </tr>
                    <tr className="bg-[#064E3B] text-white print:bg-[#064E3B] print:text-white">
                      <td className="px-3.5 py-2.5 font-bold">
                        Net Monthly Profit / Loss (After All Direct &amp;
                        Overhead Costs)
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-extrabold tabular-nums">
                        {formatSignedLkr(fin.netProfitLoss)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Accounting Note: Figures reflect verified date-scoped entries
                logged on cash/accrual posting dates within {report.monthLabel}{" "}
                (Asia/Colombo calendar).
              </p>
            </section>

            {/* 02. Income Ledger (SAL-...) */}
            <section
              aria-label="02 Income Ledger"
              className="rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 print:border-slate-300 print:py-2">
                <SectionBadge
                  number="02"
                  title={`Income Ledger (${report.incomeLedger.items.length} Sales)`}
                />
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums print:text-slate-900">
                  Net Total: LKR{" "}
                  {formatLkrNumeric(report.incomeLedger.totals.netRevenue)}
                </span>
              </div>

              {report.incomeLedger.items.length === 0 ? (
                <p className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No wholesale or farm-gate sales recorded in {report.monthLabel}.
                </p>
              ) : (
                <>
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs print:text-[10.5px]">
                      <thead>
                        <tr className="bg-[#064E3B] text-[10px] font-bold uppercase tracking-wider text-white">
                          <th className="px-3 py-2">Sale ID</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Crop / Batch</th>
                          <th className="px-3 py-2">Buyer</th>
                          <th className="px-3 py-2 text-right">Qty (kg)</th>
                          <th className="px-3 py-2 text-right">Price/kg</th>
                          <th className="px-3 py-2 text-right">Gross (LKR)</th>
                          <th className="px-3 py-2 text-right">Comm.</th>
                          <th className="px-3 py-2 text-right">Net (LKR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                        {report.incomeLedger.items.map((s) => (
                          <tr key={s.id}>
                            <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-emerald-800 dark:text-emerald-300 print:text-slate-900">
                              {s.saleCode}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-300">
                              {formatCycleDate(s.saleDate)}
                            </td>
                            <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                              {s.cropName}{" "}
                              <span className="font-mono text-[10px] text-slate-500">
                                ({s.harvestCode})
                              </span>
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                              {s.buyerName}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                              {formatHarvestKg(s.soldQuantity)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                              {formatLkrNumeric(s.pricePerKg)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                              {formatLkrNumeric(s.grossSales)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700 dark:text-amber-300 tabular-nums">
                              {formatLkrNumeric(s.sellerCommission)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums print:text-slate-900">
                              {formatLkrNumeric(s.netRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 print:bg-slate-100 print:text-slate-900">
                          <td colSpan={4} className="px-3 py-2">
                            Income Ledger Totals
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.incomeLedger.totals.soldQuantity
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">—</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatLkrNumeric(
                              report.incomeLedger.totals.grossSales
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatLkrNumeric(
                              report.incomeLedger.totals.sellerCommission
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            LKR{" "}
                            {formatLkrNumeric(
                              report.incomeLedger.totals.netRevenue
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Mobile Cards (<768px screen only) */}
                  <div className="divide-y divide-emerald-950/[0.06] md:hidden print:hidden dark:divide-slate-800">
                    {report.incomeLedger.items.map((s) => (
                      <div key={s.id} className="space-y-1 p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">
                            {s.saleCode} · {s.harvestCode}
                          </span>
                          <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            LKR {formatLkrNumeric(s.netRevenue)}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {s.buyerName} · {s.cropName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatCycleDate(s.saleDate)} ·{" "}
                          {formatHarvestKg(s.soldQuantity)} kg @ LKR{" "}
                          {formatLkrNumeric(s.pricePerKg)} (Comm.{" "}
                          {formatLkrNumeric(s.sellerCommission)})
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* 03. Expense Summary Matrix */}
            <section
              aria-label="03 Expense Summary Matrix"
              className="rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 print:border-slate-300 print:py-2">
                <SectionBadge
                  number="03"
                  title="Expense Summary Matrix (Direct Crop vs. Greenhouse Overhead)"
                />
                <span className="text-xs font-bold text-rose-700 dark:text-rose-400 tabular-nums print:text-slate-900">
                  Total: LKR {formatLkrNumeric(report.expenseMatrix.totalExpenses)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs print:text-[10.5px]">
                  <thead>
                    <tr className="bg-[#064E3B] text-[10px] font-bold uppercase tracking-wider text-white">
                      <th className="px-3.5 py-2">Cost Category</th>
                      <th className="px-3.5 py-2 text-right">
                        Direct Crop (LKR)
                      </th>
                      <th className="px-3.5 py-2 text-right">
                        Greenhouse Overhead (LKR)
                      </th>
                      <th className="px-3.5 py-2 text-right">Row Total (LKR)</th>
                      <th className="px-3.5 py-2 text-right">% Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                    {report.expenseMatrix.rows.map((row) => (
                      <tr key={row.key}>
                        <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-slate-100">
                          {row.label}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatLkrNumeric(row.directCropExpenses)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatLkrNumeric(row.greenhouseOverhead)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatLkrNumeric(row.rowTotal)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-right text-slate-600 dark:text-slate-400 tabular-nums">
                          {row.sharePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 print:bg-slate-100 print:text-slate-900">
                      <td className="px-3.5 py-2">Column Totals</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right tabular-nums">
                        {formatLkrNumeric(
                          report.expenseMatrix.totalDirectExpenses
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right tabular-nums">
                        {formatLkrNumeric(
                          report.expenseMatrix.totalOverheadExpenses
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right tabular-nums">
                        LKR {formatLkrNumeric(report.expenseMatrix.totalExpenses)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right tabular-nums">
                        {report.expenseMatrix.totalExpenses > 0
                          ? "100.0%"
                          : "0.0%"}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>

          {/* ================================================================= */}
          {/* PAGE 2 — OPERATIONAL AUDIT & SIGN-OFF (Sections 04–08)            */}
          {/* ================================================================= */}
          <div className="print-page-break space-y-4 pt-2 print:space-y-3 print:pt-0">
            {/* Running Page 2 Header for Print */}
            <div className="hidden print:flex items-center justify-between border-b-2 border-[#064E3B] pb-1.5 text-[10px] font-semibold text-slate-700">
              <span>
                HARVESTAIQ AUDIT STATEMENT · {report.greenhouse.code} (
                {report.greenhouse.name}) · {report.monthLabel}
              </span>
              <span className="font-mono">
                Page 2 of 2 · Operational Audit &amp; Sign-Off
              </span>
            </div>

            {/* 04. Stock Reconciliation (HRV-...) */}
            <section
              aria-label="04 Stock Reconciliation"
              className="rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 print:border-slate-300 print:py-2">
                <SectionBadge
                  number="04"
                  title={`Stock Reconciliation (${report.stockReconciliation.items.length} Batches)`}
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums print:text-slate-900">
                  <Wheat className="h-3.5 w-3.5 print:hidden" aria-hidden="true" />
                  Available:{" "}
                  {formatHarvestKg(
                    report.stockReconciliation.totals.availableQuantity
                  )}{" "}
                  kg
                </span>
              </div>

              {report.stockReconciliation.items.length === 0 ? (
                <p className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No harvest batches open or recorded during {report.monthLabel}.
                </p>
              ) : (
                <>
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs print:text-[10.5px]">
                      <thead>
                        <tr className="bg-[#064E3B] text-[10px] font-bold uppercase tracking-wider text-white">
                          <th className="px-3 py-2">Batch Code</th>
                          <th className="px-3 py-2">Harvest Date</th>
                          <th className="px-3 py-2">Grade</th>
                          <th className="px-3 py-2 text-right">
                            Harvested (kg)
                          </th>
                          <th className="px-3 py-2 text-right">Sold (kg)</th>
                          <th className="px-3 py-2 text-right">Disposed (kg)</th>
                          <th className="px-3 py-2 text-right">
                            Available (kg)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                        {report.stockReconciliation.items.map((h) => {
                          const gradeMeta = getHarvestQualityMeta(h.qualityGrade);
                          return (
                            <tr key={h.id}>
                              <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-emerald-800 dark:text-emerald-300 print:text-slate-900">
                                {h.harvestCode}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-300">
                                {formatCycleDate(h.harvestDate)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                                >
                                  {gradeMeta.label}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">
                                {formatHarvestKg(h.harvestQuantity)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-700 dark:text-emerald-400 tabular-nums print:text-slate-800">
                                {formatHarvestKg(h.soldQuantity)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700 dark:text-amber-300 tabular-nums print:text-slate-800">
                                {formatHarvestKg(h.disposedQuantity)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-sky-700 dark:text-sky-300 tabular-nums print:text-slate-900">
                                {formatHarvestKg(h.availableQuantity)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 print:bg-slate-100 print:text-slate-900">
                          <td colSpan={3} className="px-3 py-2">
                            Stock Totals ({report.stockReconciliation.items.length}{" "}
                            batches)
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.stockReconciliation.totals.harvestQuantity
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.stockReconciliation.totals.soldQuantity
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.stockReconciliation.totals.disposedQuantity
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.stockReconciliation.totals.availableQuantity
                            )}{" "}
                            kg
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Mobile Cards (<768px) */}
                  <div className="divide-y divide-emerald-950/[0.06] md:hidden print:hidden dark:divide-slate-800">
                    {report.stockReconciliation.items.map((h) => {
                      const gradeMeta = getHarvestQualityMeta(h.qualityGrade);
                      return (
                        <div key={h.id} className="space-y-1 p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">
                              {h.harvestCode}
                            </span>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gradeMeta.badgeClass}`}
                            >
                              {gradeMeta.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Harvested {formatCycleDate(h.harvestDate)} ·{" "}
                            {h.cropName}
                          </p>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            Harv: {formatHarvestKg(h.harvestQuantity)} kg · Sold:{" "}
                            {formatHarvestKg(h.soldQuantity)} kg · Disp:{" "}
                            {formatHarvestKg(h.disposedQuantity)} kg · Avail:{" "}
                            <span className="text-sky-700 dark:text-sky-300">
                              {formatHarvestKg(h.availableQuantity)} kg
                            </span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* 05. Non-Sale Adjustments (DSP-...) */}
            <section
              aria-label="05 Non-Sale Adjustments"
              className="rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 print:border-slate-300 print:py-2">
                <SectionBadge
                  number="05"
                  title={`Non-Sale Adjustments (${report.disposalAdjustments.items.length})`}
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums print:text-slate-900">
                  <PackageX
                    className="h-3.5 w-3.5 print:hidden"
                    aria-hidden="true"
                  />
                  Total Write-Off / Gifted:{" "}
                  {formatHarvestKg(report.disposalAdjustments.totalQuantity)} kg
                </span>
              </div>

              {report.disposalAdjustments.items.length === 0 ? (
                <p className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No spoilage, gifted, or non-sale stock write-offs recorded in{" "}
                  {report.monthLabel}.
                </p>
              ) : (
                <>
                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs print:text-[10.5px]">
                      <thead>
                        <tr className="bg-[#064E3B] text-[10px] font-bold uppercase tracking-wider text-white">
                          <th className="px-3 py-2">Disposal ID</th>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Harvest Ref</th>
                          <th className="px-3 py-2">Reason</th>
                          <th className="px-3 py-2 text-right">Qty (kg)</th>
                          <th className="px-3 py-2">Recipient / Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                        {report.disposalAdjustments.items.map((d) => {
                          const reasonMeta = getDisposalReasonMeta(d.reason);
                          return (
                            <tr key={d.id}>
                              <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-amber-800 dark:text-amber-300 print:text-slate-900">
                                {d.disposalCode}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-300">
                                {formatCycleDate(d.disposalDate)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {d.harvestCode}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reasonMeta.badgeClass}`}
                                >
                                  {reasonMeta.label}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-amber-700 dark:text-amber-300 tabular-nums print:text-slate-900">
                                {formatHarvestKg(d.quantity)}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                {d.recipientOrNote || "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-slate-100/90 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 print:bg-slate-100 print:text-slate-900">
                          <td colSpan={4} className="px-3 py-2">
                            Total Non-Sale Adjustments
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                            {formatHarvestKg(
                              report.disposalAdjustments.totalQuantity
                            )}{" "}
                            kg
                          </td>
                          <td className="px-3 py-2">—</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Mobile Cards (<768px) */}
                  <div className="divide-y divide-emerald-950/[0.06] md:hidden print:hidden dark:divide-slate-800">
                    {report.disposalAdjustments.items.map((d) => {
                      const reasonMeta = getDisposalReasonMeta(d.reason);
                      return (
                        <div key={d.id} className="space-y-1 p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                              {d.disposalCode} · {d.harvestCode}
                            </span>
                            <span className="font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                              {formatHarvestKg(d.quantity)} kg
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reasonMeta.badgeClass}`}
                            >
                              {reasonMeta.label}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {formatCycleDate(d.disposalDate)}
                            </span>
                          </div>
                          {d.recipientOrNote ? (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {d.recipientOrNote}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* 06 & 07 Side-by-Side on wide print/desktop or stacked cleanly */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 print:grid-cols-12 print:gap-3">
              {/* 06. Routine Calendar Compliance */}
              <section
                aria-label="06 Routine Calendar Compliance"
                className="lg:col-span-5 print:col-span-5 rounded-2xl border border-white/70 bg-white/90 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:p-3 print:shadow-none print-avoid-break"
              >
                <div className="flex items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-2.5 dark:border-slate-800 print:border-slate-300">
                  <SectionBadge
                    number="06"
                    title="Routine Calendar Compliance"
                  />
                  <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-400 print:text-slate-900">
                    {rc.completionRatePct}%
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 print:grid-cols-3">
                  <div className="rounded-lg border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-700 dark:bg-slate-800/60 print:border-slate-200 print:bg-slate-50">
                    <span className="text-[10px] font-semibold uppercase text-slate-500">
                      Scheduled
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums print:text-sm">
                      {rc.scheduledCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-2.5 dark:border-emerald-800 dark:bg-emerald-950/50 print:border-emerald-300 print:bg-emerald-50">
                    <span className="text-[10px] font-semibold uppercase text-emerald-800 dark:text-emerald-300">
                      Completed
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-emerald-900 dark:text-emerald-200 tabular-nums print:text-sm">
                      {rc.completedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 dark:border-amber-800 dark:bg-amber-950/50 print:border-amber-300 print:bg-amber-50">
                    <span className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                      Substituted
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-amber-900 dark:text-amber-200 tabular-nums print:text-sm">
                      {rc.substitutedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-rose-200 bg-rose-50/80 p-2.5 dark:border-rose-800 dark:bg-rose-950/50 print:border-rose-300 print:bg-rose-50">
                    <span className="text-[10px] font-semibold uppercase text-rose-800 dark:text-rose-300">
                      Skipped
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-rose-900 dark:text-rose-200 tabular-nums print:text-sm">
                      {rc.skippedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-700 dark:bg-slate-800/60 print:border-slate-200 print:bg-slate-50">
                    <span className="text-[10px] font-semibold uppercase text-slate-500">
                      Pending
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-slate-700 dark:text-slate-200 tabular-nums print:text-sm">
                      {rc.pendingCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 dark:border-emerald-700 dark:bg-emerald-950/60 print:border-emerald-600 print:bg-white">
                    <span className="text-[10px] font-semibold uppercase text-emerald-800 dark:text-emerald-300">
                      Completion
                    </span>
                    <p className="mt-0.5 text-base font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums print:text-sm">
                      {rc.completionRatePct}%
                    </p>
                  </div>
                </div>
              </section>

              {/* 07. Crop Cycle Snapshot */}
              <section
                aria-label="07 Crop Cycle Snapshot"
                className="lg:col-span-7 print:col-span-7 rounded-2xl border border-white/70 bg-white/90 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none print-avoid-break"
              >
                <div className="flex items-center justify-between gap-2 border-b border-emerald-950/[0.06] px-4 py-3 dark:border-slate-800 print:border-slate-300 print:py-2">
                  <SectionBadge
                    number="07"
                    title={`Crop Cycle Snapshot (${report.cropCycleSnapshots.length})`}
                  />
                  <Sprout
                    className="h-4 w-4 text-emerald-600 print:hidden"
                    aria-hidden="true"
                  />
                </div>

                {report.cropCycleSnapshots.length === 0 ? (
                  <p className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    No crop cycles active or transacting in {report.monthLabel}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs print:text-[10px]">
                      <thead>
                        <tr className="bg-[#064E3B] text-[10px] font-bold uppercase tracking-wider text-white">
                          <th className="px-3 py-2">Cycle</th>
                          <th className="px-3 py-2">Planted</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Harv (kg)</th>
                          <th className="px-3 py-2 text-right">Net Rev</th>
                          <th className="px-3 py-2 text-right">Direct Exp</th>
                          <th className="px-3 py-2 text-right">Contrib.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800 print:divide-slate-200">
                        {report.cropCycleSnapshots.map((c) => (
                          <tr key={c.cycleId}>
                            <td className="px-3 py-2">
                              <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300 print:text-slate-900">
                                {c.cycleCode}
                              </span>
                              <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                {c.cropName}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                              {formatCycleDate(c.plantingDate)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                  CROP_CYCLE_STATUS_BADGE_CLASSES[c.status] ??
                                  CROP_CYCLE_STATUS_BADGE_CLASSES.COMPLETED
                                }`}
                              >
                                {c.status}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                              {formatHarvestKg(c.harvestedKg)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-700 dark:text-emerald-400 tabular-nums print:text-slate-900">
                              {formatLkrNumeric(c.netRevenue)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-rose-700 dark:text-rose-400 tabular-nums print:text-slate-900">
                              {formatLkrNumeric(c.directExpenses)}
                            </td>
                            <td
                              className={`whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums ${
                                c.cycleContribution >= 0
                                  ? "text-emerald-800 dark:text-emerald-300 print:text-slate-900"
                                  : "text-rose-700 dark:text-rose-400 print:text-rose-800"
                              }`}
                            >
                              {formatLkrNumeric(c.cycleContribution)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            {/* 08. Auto-Generated Audit Observations & Sign-Off */}
            <section
              aria-label="08 Audit Observations and Sign-Off"
              className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white print:p-3.5 print:shadow-none print-avoid-break"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-950/[0.06] pb-2.5 dark:border-slate-800 print:border-slate-300">
                <SectionBadge
                  number="08"
                  title="Audit Observations & Formal Sign-Off"
                />
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Automated Internal Controls Check</span>
                </span>
              </div>

              <ul className="mt-3 space-y-2">
                {report.observations.map((obs, index) => {
                  const Icon =
                    obs.tone === "warning"
                      ? AlertTriangle
                      : obs.tone === "success"
                        ? CheckCircle2
                        : Info;
                  const boxClass =
                    obs.tone === "warning"
                      ? "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100 print:border-amber-300 print:bg-amber-50/40"
                      : obs.tone === "success"
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100 print:border-emerald-300 print:bg-emerald-50/40"
                        : "border-slate-200 bg-[#F8FAF9] text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 print:border-slate-200 print:bg-slate-50";

                  return (
                    <li
                      key={index}
                      className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed print:py-1.5 ${boxClass}`}
                    >
                      <Icon
                        className="mt-0.5 h-4 w-4 shrink-0 opacity-85"
                        aria-hidden="true"
                      />
                      <span>{obs.text}</span>
                    </li>
                  );
                })}
              </ul>

              {/* Signature Boxes (Rendered on Both Screen & Print for Formal Audit Look) */}
              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-emerald-950/[0.08] pt-4 sm:grid-cols-2 dark:border-slate-800 print:grid-cols-2 print:gap-8 print:border-slate-300 print:pt-4">
                <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAF9]/80 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/40 print:border-slate-400 print:bg-white">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <span>Prepared By</span>
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="mt-6 border-b border-slate-400/80 print:mt-8" />
                  <p className="mt-2 font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {report.preparedBy.name}{" "}
                    <span className="font-mono text-[11px] font-normal text-slate-500">
                      ({report.preparedBy.userCode})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Farm Manager / Report Preparer · Date:{" "}
                    {formatCycleDate(todayStr)}
                  </p>
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAF9]/80 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/40 print:border-slate-400 print:bg-white">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <span>Reviewed &amp; Approved By</span>
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="mt-6 border-b border-slate-400/80 print:mt-8" />
                  <p className="mt-2 font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    Owner / Administrator Sign-Off
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Signature &amp; Stamp · Date: ______________________
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : null}
      </div>

      {report ? <MonthlyAuditPrintDocument report={report} /> : null}
    </>
  );
}
