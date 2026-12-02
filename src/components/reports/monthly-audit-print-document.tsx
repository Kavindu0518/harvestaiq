import type { MonthlyAuditReportData } from "@/lib/audit-report-constants";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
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
import {
  formatPrintLkrWhole,
  formatPrintNumber,
  formatPrintSignedLkr,
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintContinuationHeader,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintProfitDistributionBlock,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface MonthlyAuditPrintDocumentProps {
  report: MonthlyAuditReportData;
}

function pctShare(part: number, total: number): string {
  if (total <= 0) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

export function MonthlyAuditPrintDocument({
  report,
}: MonthlyAuditPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const fin = report.financialSummary;
  const rc = report.routineCompliance;
  const isProfitable = fin.netProfitLoss >= 0;

  const refCode = `AUD-${report.greenhouse.code.replace(/[^A-Z0-9]/gi, "").toUpperCase()}-${report.month.replace("-", "")}`;
  const effectiveCommPct =
    fin.grossSales > 0
      ? ((fin.sellerCommission / fin.grossSales) * 100).toFixed(1)
      : "0.0";

  const activeCyclesLabel =
    report.activeCropCycles.length > 0
      ? report.activeCropCycles
          .map((c) => `${c.cycleCode} • ${c.cropName}`)
          .join(", ")
      : "No active cycle in period";

  const primaryPlantingDate =
    report.activeCropCycles.length > 0
      ? formatCycleDate(report.activeCropCycles[0].plantingDate)
      : "—";

  const ghDimensionsLabel = formatDimensionsFeet(
    report.greenhouse.length,
    report.greenhouse.width
  );
  const ghAreaLabel = formatAreaMetric(
    report.greenhouse.growingArea ?? report.greenhouse.totalArea,
    report.greenhouse.areaUnit
  );
  const ghSpecSuffix = [ghDimensionsLabel, ghAreaLabel]
    .filter(Boolean)
    .join(" · ");

  const elapsedRoutineDays =
    rc.completedCount + rc.substitutedCount + rc.skippedCount;

  const gradeBadgeStyle = (grade: string): string => {
    switch (grade) {
      case "GRADE_A":
        return "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]";
      case "GRADE_B":
        return "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]";
      case "GRADE_C":
        return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
      default:
        return "border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]";
    }
  };

  const reasonBadgeStyle = (reason: string): string => {
    switch (reason) {
      case "SPOILAGE":
      case "QUALITY_REJECT":
        return "border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]";
      case "GIFTED":
        return "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]";
      case "HOME_CONSUMPTION":
        return "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]";
      default:
        return "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]";
    }
  };

  return (
    <HarvestAIQPrintReport>
      {/* ===================================================================== */}
      {/* PAGE 1: BRAND HEADER, METADATA & FINANCIAL STATEMENT (SECTIONS 01-03) */}
      {/* ===================================================================== */}
      <div className="harvestaiq-print-page harvestaiq-print-page-break space-y-2.5">
        <PrintLetterhead
          subtitle="GREENHOUSE MANAGEMENT • MONTHLY FINANCIAL & OPERATIONAL AUDIT"
          refCode={refCode}
        />

        <PrintMetadataGrid
          fields={[
            {
              label: "GREENHOUSE FACILITY",
              value: `${report.greenhouse.code} — ${report.greenhouse.name}${ghSpecSuffix ? ` (${ghSpecSuffix})` : ""}`,
            },
            {
              label: "REPORTING PERIOD",
              value: `${report.monthLabel} (${report.month})`,
            },
            {
              label: "REPORT GENERATED",
              value: formatCycleDate(todayStr),
            },
            {
              label: "ACTIVE CROP CYCLE(S)",
              value: activeCyclesLabel,
            },
            {
              label: "CYCLE PLANTING DATE",
              value: primaryPlantingDate,
            },
            {
              label: "PREPARED BY",
              value: `${report.preparedBy.name} (${report.preparedBy.userCode})`,
            },
          ]}
        />

        {/* 01. EXECUTIVE FINANCIAL SUMMARY */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="01"
            title="Executive Financial Summary"
          />

          <div className="grid grid-cols-5 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                GROSS SALES
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(fin.grossSales)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                {fin.salesCount} sale {fin.salesCount === 1 ? "entry" : "entries"}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                COMMISSION
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(fin.sellerCommission)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                {effectiveCommPct}% effective rate
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                NET REVENUE
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(fin.netRevenue)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                After commission
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOTAL EXPENSES
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(fin.totalExpenses)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                Direct + Overhead
              </p>
            </div>

            <div
              className={`rounded border px-2.5 py-2 ${
                isProfitable
                  ? "border-[#6EE7B7] bg-[#ECFDF5]"
                  : "border-[#FDA4AF] bg-[#FFF1F2]"
              }`}
            >
              <p
                className={`text-[7.5px] font-bold uppercase tracking-[0.06em] ${
                  isProfitable ? "text-[#047857]" : "text-[#BE123C]"
                }`}
              >
                NET PROFIT / LOSS
              </p>
              <p
                className={`mt-1 text-[12px] font-extrabold tabular-nums ${
                  isProfitable ? "text-[#064E3B]" : "text-[#9F1239]"
                }`}
              >
                {formatPrintLkrWhole(fin.netProfitLoss)}
              </p>
              <p
                className={`mt-0.5 text-[8px] font-semibold ${
                  isProfitable ? "text-[#047857]" : "text-[#BE123C]"
                }`}
              >
                {fin.profitMarginPct !== null
                  ? `${fin.profitMarginPct.toFixed(1)}% net margin`
                  : "0.0% net margin"}
              </p>
            </div>
          </div>

          <PrintProfitDistributionBlock
            summary={report.profitDistribution}
            payoutCount={report.profitDistribution.payoutCount}
            periodLabel={report.monthLabel}
          />
        </section>

        {/* 02. INCOME LEDGER — SALES (SAL) */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="02"
            title="Income Ledger — Sales (SAL)"
            rightLabel={`${report.incomeLedger.items.length} TRANSACTIONS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">SALE ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">CROP / HARVEST REF</th>
                <th className="px-2 py-1.5">BUYER</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">PRICE / KG</th>
                <th className="px-2 py-1.5 text-right">GROSS (LKR)</th>
                <th className="px-2 py-1.5 text-right">COMMISSION</th>
                <th className="px-2 py-1.5 text-right">NET (LKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {report.incomeLedger.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No sales recorded for {report.monthLabel}.
                  </td>
                </tr>
              ) : (
                report.incomeLedger.items.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                      {s.saleCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                      {formatCycleDate(s.saleDate)}
                    </td>
                    <td className="px-2 py-1.5 text-[#0F172A]">
                      {s.cropName} / {s.harvestCode}
                    </td>
                    <td className="px-2 py-1.5 font-medium text-[#0F172A]">
                      {s.buyerName}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                      {formatHarvestKg(s.soldQuantity)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                      {formatPrintNumber(s.pricePerKg)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                      {formatPrintNumber(s.grossSales)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#475569]">
                      {formatPrintNumber(s.sellerCommission)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#0F172A]">
                      {formatPrintNumber(s.netRevenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={4} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL MONTHLY SALES
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(report.incomeLedger.totals.soldQuantity)}
                </td>
                <td className="px-2 py-1.5 text-right">—</td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(report.incomeLedger.totals.grossSales)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(
                    report.incomeLedger.totals.sellerCommission
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(report.incomeLedger.totals.netRevenue)}
                </td>
              </tr>
            </tfoot>
          </table>

          <PrintCalloutNote label="Accounting Policy Note">
            Seller commission is deducted directly from Gross Sales to determine
            Net Revenue and is excluded from Section 03 expenses to prevent
            double counting.
          </PrintCalloutNote>
        </section>

        {/* 03. EXPENSE SUMMARY — DIRECT CROP VS. GREENHOUSE OVERHEAD */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="03"
            title="Expense Summary — Direct Crop vs. Greenhouse Overhead"
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2.5 py-1.5">EXPENSE CATEGORY</th>
                <th className="px-2.5 py-1.5 text-right">
                  DIRECT CROP EXPENSES (LKR)
                </th>
                <th className="px-2.5 py-1.5 text-right">
                  GREENHOUSE OVERHEAD (LKR)
                </th>
                <th className="px-2.5 py-1.5 text-right">
                  COMBINED TOTAL (LKR)
                </th>
                <th className="px-2.5 py-1.5 text-right">SHARE (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {report.expenseMatrix.rows.map((row) => (
                <tr key={row.key}>
                  <td className="px-2.5 py-1.5 font-medium text-[#0F172A]">
                    {row.label}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums text-[#334155]">
                    {row.directCropExpenses > 0
                      ? formatPrintNumber(row.directCropExpenses)
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums text-[#334155]">
                    {row.greenhouseOverhead > 0
                      ? formatPrintNumber(row.greenhouseOverhead)
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-semibold tabular-nums text-[#0F172A]">
                    {row.rowTotal > 0 ? formatPrintNumber(row.rowTotal) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums text-[#475569]">
                    {row.sharePct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td className="px-2.5 py-1.5 uppercase tracking-wide">
                  TOTAL MONTHLY EXPENSES
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(report.expenseMatrix.totalDirectExpenses)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(
                    report.expenseMatrix.totalOverheadExpenses
                  )}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(report.expenseMatrix.totalExpenses)}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {report.expenseMatrix.totalExpenses > 0 ? "100.0%" : "0.0%"}
                </td>
              </tr>
            </tfoot>
          </table>

          <div
            className={`mt-2 flex items-center justify-between gap-3 rounded border px-3 py-1.5 text-[9px] font-bold ${
              isProfitable
                ? "border-[#6EE7B7] bg-[#ECFDF5] text-[#064E3B]"
                : "border-[#FDA4AF] bg-[#FFF1F2] text-[#9F1239]"
            }`}
          >
            <span>
              Monthly Net Profit / Loss = Net Revenue (
              {formatPrintNumber(fin.netRevenue)}) − (Direct (
              {formatPrintNumber(fin.totalDirectExpenses)}) + Overhead (
              {formatPrintNumber(fin.totalOverheadExpenses)}))
            </span>
            <span className="shrink-0 text-[10px] font-extrabold tabular-nums">
              {formatPrintSignedLkr(fin.netProfitLoss)}
            </span>
          </div>
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Greenhouse Management Audit System"
          centerText={`${report.greenhouse.code} • ${report.monthLabel}`}
          pageNumber={1}
          totalPages={2}
        />
      </div>

      {/* ===================================================================== */}
      {/* PAGE 2: OPERATIONAL AUDIT, STOCK RECONCILIATION & SIGN-OFF (04-08)    */}
      {/* ===================================================================== */}
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintContinuationHeader
          leftTitle="HarvestAIQ • Monthly Financial & Operational Report"
          rightContext={`Operational Audit, Stock Reconciliation & Sign-Off • ${report.greenhouse.code} (${report.monthLabel})`}
        />

        {/* 04. HARVEST, SALES & NON-SALE STOCK RECONCILIATION */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="04"
            title="Harvest, Sales & Non-Sale Stock Reconciliation"
            rightLabel={`${report.stockReconciliation.items.length} BATCHES`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">HARVEST ID</th>
                <th className="px-2 py-1.5">HARVEST DATE</th>
                <th className="px-2 py-1.5">GRADE</th>
                <th className="px-2 py-1.5 text-right">HARVESTED (KG)</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">
                  DISPOSED / GIFTED (KG)
                </th>
                <th className="px-2 py-1.5 text-right">
                  AVAILABLE STOCK (KG)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {report.stockReconciliation.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No harvest batches active or recorded for{" "}
                    {report.monthLabel}.
                  </td>
                </tr>
              ) : (
                report.stockReconciliation.items.map((h) => {
                  const gradeMeta = getHarvestQualityMeta(h.qualityGrade);
                  return (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {h.harvestCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(h.harvestDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.2 text-[7.5px] font-bold ${gradeBadgeStyle(h.qualityGrade)}`}
                        >
                          {gradeMeta.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.harvestQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                        {formatHarvestKg(h.soldQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                        {formatHarvestKg(h.disposedQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.availableQuantity)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={3} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL STOCK RECONCILIATION
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(
                    report.stockReconciliation.totals.harvestQuantity
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(
                    report.stockReconciliation.totals.soldQuantity
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(
                    report.stockReconciliation.totals.disposedQuantity
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(
                    report.stockReconciliation.totals.availableQuantity
                  )}
                </td>
              </tr>
            </tfoot>
          </table>

          <PrintCalloutNote label="Stock Integrity Rule">
            Available Stock = Harvested − Sold − Disposed / Gifted. System
            validation blocks oversale or disposal exceeding available stock.
          </PrintCalloutNote>
        </section>

        {/* 05. NON-SALE STOCK ADJUSTMENTS (DSP) */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="05"
            title="Non-Sale Stock Adjustments (DSP)"
            rightLabel={`${report.disposalAdjustments.items.length} RECORDS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">DISPOSAL ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">HARVEST REF</th>
                <th className="px-2 py-1.5">REASON</th>
                <th className="px-2 py-1.5 text-right">QUANTITY (KG)</th>
                <th className="px-2 py-1.5">RECIPIENT / AUDIT NOTES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {report.disposalAdjustments.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No spoilage, gifted, or non-sale write-offs recorded in{" "}
                    {report.monthLabel}.
                  </td>
                </tr>
              ) : (
                report.disposalAdjustments.items.map((d) => {
                  const reasonMeta = getDisposalReasonMeta(d.reason);
                  return (
                    <tr key={d.id}>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {d.disposalCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(d.disposalDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-semibold text-[#0F172A]">
                        {d.harvestCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.2 text-[7.5px] font-bold ${reasonBadgeStyle(d.reason)}`}
                        >
                          {reasonMeta.shortLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                        {formatHarvestKg(d.quantity)}
                      </td>
                      <td className="px-2 py-1.5 text-[#334155]">
                        {d.recipientOrNote || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={4} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL NON-SALE ADJUSTMENTS
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(report.disposalAdjustments.totalQuantity)}
                </td>
                <td className="px-2 py-1.5">—</td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 06. ROUTINE CALENDAR COMPLIANCE AUDIT */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="06"
            title="Routine Calendar Compliance Audit"
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2.5 py-1.5">COMPLIANCE METRIC</th>
                <th className="px-2.5 py-1.5 text-right">DAY COUNT</th>
                <th className="px-2.5 py-1.5 text-right">SHARE (%)</th>
                <th className="px-2.5 py-1.5">OPERATIONAL DEFINITION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              <tr>
                <td className="px-2.5 py-1 font-medium text-[#0F172A]">
                  Scheduled Activities
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#0F172A]">
                  {rc.scheduledCount}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#334155]">
                  {rc.scheduledCount > 0 ? "100.0%" : "0.0%"}
                </td>
                <td className="px-2.5 py-1 text-[#475569]">
                  Total routine treatment instances planned during{" "}
                  {report.monthLabel}
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-1 font-medium text-[#0F172A]">
                  Completed on Schedule
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#0F172A]">
                  {rc.completedCount}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#334155]">
                  {pctShare(rc.completedCount, rc.scheduledCount)}
                </td>
                <td className="px-2.5 py-1 text-[#475569]">
                  Logged as completed with actual fertilizer/nutrient
                  application
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-1 font-medium text-[#0F172A]">
                  Substituted
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#0F172A]">
                  {rc.substitutedCount}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#334155]">
                  {pctShare(rc.substitutedCount, rc.scheduledCount)}
                </td>
                <td className="px-2.5 py-1 text-[#475569]">
                  Original routine replaced by an approved alternative input
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-1 font-medium text-[#0F172A]">
                  Skipped / Missed
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#0F172A]">
                  {rc.skippedCount}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#334155]">
                  {pctShare(rc.skippedCount, rc.scheduledCount)}
                </td>
                <td className="px-2.5 py-1 text-[#475569]">
                  Not completed — recorded skipped or auto-skipped at end of day
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-1 font-medium text-[#0F172A]">
                  Pending / Future
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#0F172A]">
                  {rc.pendingCount}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums text-[#334155]">
                  {pctShare(rc.pendingCount, rc.scheduledCount)}
                </td>
                <td className="px-2.5 py-1 text-[#475569]">
                  Remaining scheduled days not yet due
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td className="px-2.5 py-1.5 uppercase tracking-wide">
                  STRICT ROUTINE COMPLETION RATE
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {rc.completedCount} / {elapsedRoutineDays} Days
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums">
                  {rc.completionRatePct.toFixed(1)}%
                </td>
                <td className="px-2.5 py-1.5 font-semibold text-[#334155]">
                  Formula: Completed ÷ (Completed + Substituted + Skipped)
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 07. CROP CYCLE SNAPSHOT */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="07" title="Crop Cycle Snapshot" />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">CYCLE ID</th>
                <th className="px-2 py-1.5">CROP &amp; VARIETY</th>
                <th className="px-2 py-1.5">PLANTING DATE</th>
                <th className="px-2 py-1.5">STATUS</th>
                <th className="px-2 py-1.5 text-right">HARVESTED (KG)</th>
                <th className="px-2 py-1.5 text-right">NET REVENUE (LKR)</th>
                <th className="px-2 py-1.5 text-right">
                  DIRECT EXPENSES (LKR)
                </th>
                <th className="px-2 py-1.5 text-right">
                  CYCLE CONTRIBUTION (LKR)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
              {report.cropCycleSnapshots.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No crop cycles active or transacting during{" "}
                    {report.monthLabel}.
                  </td>
                </tr>
              ) : (
                report.cropCycleSnapshots.map((c) => {
                  const contribPositive = roundCurrency(c.cycleContribution) >= 0;
                  return (
                    <tr key={c.cycleId}>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {c.cycleCode}
                      </td>
                      <td className="px-2 py-1.5 font-medium text-[#0F172A]">
                        {c.cropName}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(c.plantingDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.2 text-[7.5px] font-bold ${
                            c.status === "ACTIVE"
                              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                              : "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                        {formatHarvestKg(c.harvestedKg)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                        {formatPrintNumber(c.netRevenue)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                        {formatPrintNumber(c.directExpenses)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums ${
                          contribPositive ? "text-[#064E3B]" : "text-[#BE123C]"
                        }`}
                      >
                        {formatPrintNumber(c.cycleContribution)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>

        {/* 08. AUDIT OBSERVATIONS & MANAGEMENT SIGN-OFF */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="08"
            title="Audit Observations & Management Sign-Off"
          />

          <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[8.5px] leading-relaxed text-[#334155]">
            <ol className="space-y-1">
              {report.observations.map((obs, index) => (
                <li key={index}>
                  <span className="font-bold text-[#0F172A]">
                    {index + 1}.{" "}
                  </span>
                  {obs.text}
                </li>
              ))}
            </ol>
          </div>

          <PrintSignatureBlocks
            preparedByText={`${report.preparedBy.name} (${report.preparedBy.userCode})`}
          />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Confidential Management Audit Report"
          centerText={`${report.greenhouse.code} • ${report.monthLabel}`}
          pageNumber={2}
          totalPages={2}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
