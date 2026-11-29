import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  computeExpenseSummary,
  getExpenseCategoryMeta,
  getPaymentMethodLabel,
  type ExpenseScope,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import { roundCurrency } from "@/lib/sales-constants";
import {
  formatPrintLkrWhole,
  formatPrintNumber,
  formatPrintSignedLkr,
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface ExpenseStatementPrintDocumentProps {
  scope: ExpenseScope;
  greenhouseCode: string;
  greenhouseName: string;
  cycleCode?: string;
  cropName?: string;
  plantingDateIso?: string;
  preparedByText?: string;
  periodLabel: string;
  refTag: string;
  expenses: readonly SerializedExpense[];
  periodNetRevenue?: number;
}

export function ExpenseStatementPrintDocument({
  scope,
  greenhouseCode,
  greenhouseName,
  cycleCode,
  cropName,
  plantingDateIso,
  preparedByText = "Greenhouse Operations / Manager",
  periodLabel,
  refTag,
  expenses,
  periodNetRevenue = 0,
}: ExpenseStatementPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const summary = computeExpenseSummary(expenses, todayStr);
  const topMeta = summary.topCategory
    ? getExpenseCategoryMeta(summary.topCategory.category, scope)
    : null;

  const isCropCycle = scope === "CROP_CYCLE";
  const cleanCode = greenhouseCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanCycle = (cycleCode ?? cleanCode)
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();
  const cleanTag = refTag.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const refCode = isCropCycle
    ? `EXP-${cleanCycle}-${cleanTag}`
    : `OVR-${cleanCode}-${cleanTag}`;

  const netProfitLoss = roundCurrency(periodNetRevenue - summary.totalAmount);
  const isProfitable = netProfitLoss >= 0;

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle={
            isCropCycle
              ? "CROP CYCLE OPERATIONS • DIRECT EXPENSE & MARGIN STATEMENT"
              : "GREENHOUSE MANAGEMENT • GENERAL & OVERHEAD EXPENSE REPORT"
          }
          refCode={refCode}
        />

        <PrintMetadataGrid
          fields={[
            {
              label: "GREENHOUSE FACILITY",
              value: `${greenhouseCode} — ${greenhouseName}`,
            },
            {
              label: isCropCycle ? "CROP CYCLE" : "EXPENSE SCOPE",
              value: isCropCycle
                ? `${cycleCode ?? "—"} • ${cropName ?? ""}`
                : "Facility Overhead & Utilities",
            },
            {
              label: "REPORTING PERIOD",
              value: periodLabel,
            },
            {
              label: isCropCycle ? "PLANTING DATE" : "REPORT GENERATED",
              value:
                isCropCycle && plantingDateIso
                  ? formatCycleDate(plantingDateIso)
                  : formatCycleDate(todayStr),
            },
            {
              label: "RECORDED ENTRIES",
              value: `${summary.expenseCount} ${summary.expenseCount === 1 ? "entry" : "entries"}`,
            },
            {
              label: "PREPARED BY",
              value: preparedByText,
            },
          ]}
        />

        {/* 01. EXPENSE SUMMARY */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="01"
            title={
              isCropCycle
                ? "Cycle Expense & Margin KPIs"
                : "Expense Statement Summary"
            }
          />

          {isCropCycle ? (
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  TOTAL CYCLE EXPENSES
                </p>
                <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                  {formatPrintLkrWhole(summary.totalAmount)}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B]">
                  LKR {formatPrintNumber(summary.totalAmount)} ({summary.expenseCount} entries)
                </p>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  TOP SPEND CATEGORY
                </p>
                <p className="mt-1 truncate text-[11px] font-extrabold text-[#0F172A]">
                  {topMeta ? topMeta.label : "—"}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B] tabular-nums">
                  {summary.topCategory
                    ? `${summary.topCategory.sharePercent}% (LKR ${formatPrintNumber(summary.topCategory.totalAmount)})`
                    : "No entries"}
                </p>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  PERIOD NET REVENUE
                </p>
                <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                  {formatPrintLkrWhole(periodNetRevenue)}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B]">
                  LKR {formatPrintNumber(periodNetRevenue)}
                </p>
              </div>

              <div
                className={`rounded border px-3 py-2 ${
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
                  PERIOD NET PROFIT / LOSS
                </p>
                <p
                  className={`mt-1 text-[12px] font-extrabold tabular-nums ${
                    isProfitable ? "text-[#064E3B]" : "text-[#9F1239]"
                  }`}
                >
                  {formatPrintLkrWhole(netProfitLoss)}
                </p>
                <p
                  className={`mt-0.5 text-[8px] font-semibold ${
                    isProfitable ? "text-[#047857]" : "text-[#BE123C]"
                  }`}
                >
                  {formatPrintSignedLkr(netProfitLoss)}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                  TOTAL STATEMENT SPEND
                </p>
                <p className="mt-1 text-[12px] font-extrabold text-[#064E3B] tabular-nums">
                  {formatPrintLkrWhole(summary.totalAmount)}
                </p>
                <p className="mt-0.5 text-[8px] text-[#047857]">
                  LKR {formatPrintNumber(summary.totalAmount)}
                </p>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  RECORDED ENTRIES
                </p>
                <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                  {summary.expenseCount}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B]">
                  {periodLabel}
                </p>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  TOP CATEGORY
                </p>
                <p className="mt-1 truncate text-[11px] font-extrabold text-[#0F172A]">
                  {topMeta ? topMeta.label : "—"}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B] tabular-nums">
                  {summary.topCategory
                    ? `${summary.topCategory.sharePercent}% of total`
                    : "No entries"}
                </p>
              </div>

              <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
                <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                  AVERAGE PER ENTRY
                </p>
                <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                  {summary.expenseCount > 0
                    ? formatPrintLkrWhole(
                        summary.totalAmount / summary.expenseCount
                      )
                    : "LKR 0"}
                </p>
                <p className="mt-0.5 text-[8px] text-[#64748B]">
                  Verified vouchers
                </p>
              </div>
            </div>
          )}
        </section>

        {/* 02. CATEGORY BREAKDOWN */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="02" title="Category Breakdown" />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2.5 py-1.5">EXPENSE CATEGORY</th>
                <th className="px-2.5 py-1.5 text-right">ENTRIES</th>
                <th className="px-2.5 py-1.5 text-right">TOTAL (LKR)</th>
                <th className="px-2.5 py-1.5 text-right">SHARE (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {summary.categoryBreakdown.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No expenses recorded for {periodLabel}.
                  </td>
                </tr>
              ) : (
                summary.categoryBreakdown.map((item) => {
                  const meta = getExpenseCategoryMeta(item.category, scope);
                  return (
                    <tr key={item.category}>
                      <td className="px-2.5 py-1.5 font-medium text-[#0F172A]">
                        {meta.label}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-[#334155]">
                        {item.count}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-[#0F172A]">
                        {formatPrintNumber(item.totalAmount)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-[#475569]">
                        {item.sharePercent.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td className="px-2.5 py-1.5 uppercase tracking-wide">
                  TOTAL EXPENSES
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  {summary.expenseCount}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  LKR {formatPrintNumber(summary.totalAmount)}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums">
                  {summary.totalAmount > 0 ? "100.0%" : "0.0%"}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 03. ITEMIZED EXPENSE LEDGER */}
        <section>
          <PrintSectionHeading
            number="03"
            title="Itemized Expense Ledger (EXP)"
            rightLabel={`${expenses.length} ITEMS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">EXPENSE ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">CATEGORY</th>
                <th className="px-2 py-1.5">DESCRIPTION</th>
                <th className="px-2 py-1.5">VENDOR / PAYEE</th>
                <th className="px-2 py-1.5">PAYMENT</th>
                <th className="px-2 py-1.5 text-right">AMOUNT (LKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {expenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No itemized expense records in {periodLabel}.
                  </td>
                </tr>
              ) : (
                expenses.map((item) => {
                  const catMeta = getExpenseCategoryMeta(item.category, scope);
                  return (
                    <tr key={item.id} className="print-avoid-break">
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {item.expenseCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(item.expenseDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#0F172A]">
                        {catMeta.label}
                      </td>
                      <td className="px-2 py-1.5 font-medium text-[#0F172A]">
                        {item.description}
                      </td>
                      <td className="px-2 py-1.5 text-[#334155]">
                        {item.vendorOrPayee || "—"}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#475569]">
                        {getPaymentMethodLabel(item.paymentMethod)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {formatPrintNumber(item.amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={6} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL STATEMENT EXPENDITURE
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  LKR {formatPrintNumber(summary.totalAmount)}
                </td>
              </tr>
            </tfoot>
          </table>

          <PrintCalloutNote label="Voucher Verification Note">
            Verify physical or digital supplier receipts and utility bills
            against each recorded EXP reference prior to management sign-off.
          </PrintCalloutNote>

          <PrintSignatureBlocks preparedByText={preparedByText} />
        </section>

        <PrintPageFooter
          leftText={
            isCropCycle
              ? "HarvestAIQ • Crop Cycle Expense Statement"
              : "HarvestAIQ • Greenhouse Expense Statement"
          }
          centerText={`${isCropCycle && cycleCode ? cycleCode : greenhouseCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
