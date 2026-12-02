import {
  formatCycleDate,
  getCompletionReasonMeta,
  getGrowingSystemLabel,
  type CycleCompletionSnapshot,
  type SerializedCropCycleWithGreenhouse,
} from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  computeExpenseSummary,
  getExpenseCategoryMeta,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import {
  formatHarvestKg,
  getDisposalReasonMeta,
  getHarvestQualityMeta,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";
import type {
  ProfitPayoutManagerOption,
  SerializedProfitPayout,
} from "@/lib/profit-payouts-constants";
import { computeProfitDistributionSummary } from "@/lib/profit-payouts-constants";
import { roundCurrency, type SerializedSale } from "@/lib/sales-constants";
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

interface FinalCycleReportPrintDocumentProps {
  cycle: SerializedCropCycleWithGreenhouse;
  snapshot: CycleCompletionSnapshot;
  harvests: readonly SerializedHarvest[];
  disposals: readonly SerializedHarvestDisposal[];
  sales: readonly SerializedSale[];
  expenses: readonly SerializedExpense[];
  profitPayouts?: readonly SerializedProfitPayout[];
  payoutManagers?: readonly ProfitPayoutManagerOption[];
  preparedByText: string;
}

export function FinalCycleReportPrintDocument({
  cycle,
  snapshot,
  harvests,
  disposals,
  sales,
  expenses,
  profitPayouts = [],
  payoutManagers = [],
  preparedByText,
}: FinalCycleReportPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const reasonMeta = getCompletionReasonMeta(cycle.completionReason);
  const growingSystemLabel = getGrowingSystemLabel(
    cycle.growingSystem,
    cycle.otherGrowingSystem
  );
  const completedDateIso = cycle.completedAt ?? cycle.actualEndDate ?? todayStr;
  const isProfitable = snapshot.netProfitLoss >= 0;

  const cleanGh = cycle.greenhouse.greenhouseCode
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();
  const cleanCycle = cycle.cycleCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const refCode = `FINAL-${cleanGh}-${cleanCycle}`;

  const expenseSummary = computeExpenseSummary(expenses, todayStr);
  const profitDistribution = computeProfitDistributionSummary({
    netProfit: snapshot.netProfitLoss,
    payouts: profitPayouts,
    managers: payoutManagers,
  });
  const effectiveCommPct =
    snapshot.grossSales > 0
      ? ((snapshot.sellerCommission / snapshot.grossSales) * 100).toFixed(1)
      : "0.0";

  return (
    <HarvestAIQPrintReport>
      {/* PAGE 1: CYCLE SUMMARY, FINAL P&L, HARVEST RECONCILIATION & DIRECT EXPENSE MATRIX */}
      <div className="harvestaiq-print-page harvestaiq-print-page-break space-y-2.5">
        <PrintLetterhead
          subtitle="CROP CYCLE AUDIT • FINAL COMPLETION & P&L REPORT"
          refCode={refCode}
          confidentialLabel="CLOSED CYCLE • FINAL HISTORICAL AUDIT"
        />

        <PrintMetadataGrid
          fields={[
            {
              label: "GREENHOUSE FACILITY",
              value: `${cycle.greenhouse.greenhouseCode} — ${cycle.greenhouse.name}`,
            },
            {
              label: "CROP CYCLE & VARIETY",
              value: `${cycle.cycleCode} • ${cycle.cropName}${
                cycle.cropVariety ? ` (${cycle.cropVariety})` : ""
              }`,
            },
            {
              label: "LIFECYCLE PERIOD",
              value: `${formatCycleDate(cycle.plantingDate)} – ${formatCycleDate(
                completedDateIso
              )} (${snapshot.totalDays}d)`,
            },
            {
              label: "GROWING SYSTEM",
              value: growingSystemLabel,
            },
            {
              label: "COMPLETION REASON",
              value: reasonMeta.label,
            },
            {
              label: "CLOSED & AUDITED BY",
              value: cycle.completedByName || preparedByText,
            },
          ]}
        />

        {/* 01. FINAL EXECUTIVE FINANCIAL & YIELD SUMMARY */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="01"
            title="Final Financial & Yield Summary"
            rightLabel={`ROUTINE COMPLIANCE: ${snapshot.routineCompletionRatePct}%`}
          />

          <div className="grid grid-cols-5 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOTAL HARVESTED
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatHarvestKg(snapshot.totalHarvestedKg)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                {snapshot.harvestCount} lots • Unsold{" "}
                {formatHarvestKg(snapshot.unsoldStockKg)}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                GROSS SALES
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(snapshot.grossSales)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                {formatHarvestKg(snapshot.totalSoldKg)} ({snapshot.salesCount}{" "}
                sales)
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                NET REVENUE
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(snapshot.netRevenue)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                Comm. {effectiveCommPct}% ({formatPrintLkrWhole(snapshot.sellerCommission)})
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                DIRECT EXPENSES
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(snapshot.totalDirectExpenses)}
              </p>
              <p className="mt-0.5 text-[8px] text-[#64748B]">
                {snapshot.expenseCount} direct vouchers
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
                FINAL NET P / L
              </p>
              <p
                className={`mt-1 text-[12px] font-extrabold tabular-nums ${
                  isProfitable ? "text-[#064E3B]" : "text-[#9F1239]"
                }`}
              >
                {formatPrintLkrWhole(snapshot.netProfitLoss)}
              </p>
              <p
                className={`mt-0.5 text-[8px] font-semibold ${
                  isProfitable ? "text-[#047857]" : "text-[#BE123C]"
                }`}
              >
                {snapshot.profitMarginPct !== null
                  ? `${snapshot.profitMarginPct.toFixed(1)}% net margin`
                  : "0.0% net margin"}
              </p>
            </div>
          </div>

          <PrintProfitDistributionBlock
            summary={profitDistribution}
            payoutCount={profitPayouts.length}
            periodLabel={cycle.cycleCode}
          />
        </section>

        {/* 02. HARVEST BATCH SETTLEMENT & STOCK RECONCILIATION */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="02"
            title="Harvest Batch Settlement Reconciliation (HRV)"
            rightLabel={`${harvests.length} BATCHES`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">HARVEST ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">GRADE</th>
                <th className="px-2 py-1.5 text-right">HARVESTED (KG)</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">DISPOSED / GIFTED (KG)</th>
                <th className="px-2 py-1.5 text-right">UNSOLD BAL (KG)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {harvests.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No harvest lots were recorded in {cycle.cycleCode}.
                  </td>
                </tr>
              ) : (
                harvests.map((h) => {
                  const gradeMeta = getHarvestQualityMeta(h.qualityGrade);
                  return (
                    <tr key={h.id}>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {h.harvestCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(h.harvestDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#0F172A]">
                        {gradeMeta.label}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.harvestQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#047857]">
                        {formatHarvestKg(h.soldQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#475569]">
                        {formatHarvestKg(h.disposedQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.remainingQuantity)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={3} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL CYCLE STOCK BALANCE
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(snapshot.totalHarvestedKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(snapshot.totalSoldKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(snapshot.totalDisposedKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(snapshot.unsoldStockKg)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 03. DIRECT EXPENSE SUMMARY BY CATEGORY */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="03"
            title="Direct Crop Expenses by Category"
            rightLabel={`${expenses.length} VOUCHERS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2.5 py-1.5">EXPENSE CATEGORY</th>
                <th className="px-2.5 py-1.5 text-right">ENTRIES</th>
                <th className="px-2.5 py-1.5 text-right">TOTAL AMOUNT (LKR)</th>
                <th className="px-2.5 py-1.5 text-right">SHARE (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {expenseSummary.categoryBreakdown.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No direct crop cycle expenses recorded.
                  </td>
                </tr>
              ) : (
                expenseSummary.categoryBreakdown.map((row) => {
                  const meta = getExpenseCategoryMeta(
                    row.category,
                    "CROP_CYCLE"
                  );
                  return (
                    <tr key={row.category}>
                      <td className="px-2.5 py-1.5 font-medium text-[#0F172A]">
                        {meta.label}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-[#334155]">
                        {row.count}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-[#0F172A]">
                        {formatPrintNumber(row.totalAmount)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-[#334155]">
                        {row.sharePercent.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td className="px-2.5 py-1.5 uppercase tracking-wide">
                  TOTAL DIRECT CROP EXPENSES
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  {snapshot.expenseCount}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(snapshot.totalDirectExpenses)}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  100.0%
                </td>
              </tr>
            </tfoot>
          </table>

          <div
            className={`mt-2 flex items-center justify-between rounded border px-3 py-1.5 text-[9px] font-bold ${
              isProfitable
                ? "border-[#6EE7B7] bg-[#ECFDF5] text-[#064E3B]"
                : "border-[#FDA4AF] bg-[#FFF1F2] text-[#9F1239]"
            }`}
          >
            <span>
              Cycle Net Profit / Loss = Net Revenue (
              {formatPrintNumber(snapshot.netRevenue)}) − Direct Expenses (
              {formatPrintNumber(snapshot.totalDirectExpenses)})
            </span>
            <span className="font-mono text-[10px] font-extrabold tabular-nums">
              {formatPrintSignedLkr(snapshot.netProfitLoss)}
            </span>
          </div>
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Final Crop Cycle P&L Report"
          centerText={`${cycle.greenhouse.greenhouseCode} • ${cycle.cycleCode}`}
          pageNumber={1}
          totalPages={2}
        />
      </div>

      {/* PAGE 2: SALES LEDGER, NON-SALE ADJUSTMENTS, COMPLIANCE & SIGN-OFF */}
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintContinuationHeader
          leftTitle="HarvestAIQ • Final Crop Cycle Audit Ledger & Sign-Off"
          rightContext={`${cycle.greenhouse.greenhouseCode} • ${cycle.cycleCode} (${cycle.cropName})`}
        />

        {/* 04. SALES REVENUE LEDGER */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="04"
            title="Cycle Sales Ledger (SAL)"
            rightLabel={`${sales.length} TRANSACTIONS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">SALE ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">HARVEST REF</th>
                <th className="px-2 py-1.5">BUYER</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">GROSS (LKR)</th>
                <th className="px-2 py-1.5 text-right">COMMISSION</th>
                <th className="px-2 py-1.5 text-right">NET (LKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {sales.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No sales recorded during {cycle.cycleCode}.
                  </td>
                </tr>
              ) : (
                sales.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                      {s.saleCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                      {formatCycleDate(s.saleDate)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[#0F172A]">
                      {s.harvest.harvestCode}
                    </td>
                    <td className="px-2 py-1.5 font-medium text-[#0F172A]">
                      {s.buyerName}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                      {formatHarvestKg(s.soldQuantity)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                      {formatPrintNumber(s.grossSales)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#64748B]">
                      {formatPrintNumber(s.sellerCommission)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#064E3B]">
                      {formatPrintNumber(roundCurrency(s.netRevenue))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={4} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL CYCLE REVENUE
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(snapshot.totalSoldKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(snapshot.grossSales)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(snapshot.sellerCommission)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(snapshot.netRevenue)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 05. NON-SALE ADJUSTMENTS & OPERATIONAL COMPLIANCE */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="05"
            title="Non-Sale Adjustments (DSP) & Operational Compliance"
            rightLabel={`${disposals.length} ADJUSTMENTS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">DISPOSAL ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">HARVEST REF</th>
                <th className="px-2 py-1.5">REASON</th>
                <th className="px-2 py-1.5 text-right">QTY (KG)</th>
                <th className="px-2 py-1.5">RECIPIENT / NOTES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
              {disposals.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-2 text-center text-[8.5px] text-[#64748B]"
                  >
                    No non-sale disposals, spoilage, or gifted adjustments
                    recorded.
                  </td>
                </tr>
              ) : (
                disposals.map((d) => (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                      {d.disposalCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                      {formatCycleDate(d.disposalDate)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[#0F172A]">
                      {d.harvest.harvestCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#0F172A]">
                      {getDisposalReasonMeta(d.reason).label}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#0F172A]">
                      {formatHarvestKg(d.quantity)}
                    </td>
                    <td className="px-2 py-1.5 text-[#334155]">
                      {d.recipientOrNote || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="mt-2 grid grid-cols-4 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold uppercase tracking-wider text-[#64748B]">
                CYCLE DURATION
              </p>
              <p className="mt-0.5 text-[10.5px] font-bold text-[#0F172A]">
                {snapshot.totalDays} Days
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold uppercase tracking-wider text-[#64748B]">
                PROGRESS CHECKPOINTS
              </p>
              <p className="mt-0.5 text-[10.5px] font-bold text-[#0F172A]">
                {snapshot.progressCount} Logged
              </p>
            </div>
            <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold uppercase tracking-wider text-[#64748B]">
                ROUTINES COMPLETED
              </p>
              <p className="mt-0.5 text-[10.5px] font-bold text-[#0F172A]">
                {snapshot.routineCompletedDays} /{" "}
                {snapshot.routineTotalEvaluatedDays} Days
              </p>
            </div>
            <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold uppercase tracking-wider text-[#047857]">
                STRICT COMPLIANCE RATE
              </p>
              <p className="mt-0.5 text-[10.5px] font-extrabold text-[#064E3B]">
                {snapshot.routineCompletionRatePct}%
              </p>
            </div>
          </div>
        </section>

        {/* 06. CLOSING NOTES & MANAGEMENT SIGN-OFF */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="06"
            title="Closing Notes & Audit Sign-Off"
          />

          <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[8.5px] leading-relaxed text-[#334155]">
            <p className="font-bold text-[#0F172A]">
              Closure Reason: {reasonMeta.label} • Completed{" "}
              {formatCycleDate(completedDateIso)}
            </p>
            <p className="mt-1">
              <strong>Closing Notes / Lessons Learned: </strong>
              {cycle.closingNotes || "No additional closing remarks recorded."}
            </p>
          </div>

          <PrintCalloutNote label="Read-Only Archive Status">
            All Progress, Routine Calendar, Harvest, Sales, and Expense records
            linked to {cycle.cycleCode} are permanently locked as historical
            audit records.
          </PrintCalloutNote>

          <PrintSignatureBlocks
            preparedByText={cycle.completedByName || preparedByText}
          />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Confidential Final Cycle Audit Report"
          centerText={`${cycle.greenhouse.greenhouseCode} • ${cycle.cycleCode}`}
          pageNumber={2}
          totalPages={2}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
