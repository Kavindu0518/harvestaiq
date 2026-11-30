import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboTodayString,
} from "@/lib/crop-routine-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import {
  computeSalesSummary,
  type SerializedSale,
} from "@/lib/sales-constants";
import {
  formatPrintLkrWhole,
  formatPrintNumber,
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface SalesPrintDocumentProps {
  greenhouseCode: string;
  greenhouseName: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  preparedByText: string;
  period: string;
  sales: readonly SerializedSale[];
}

export function SalesPrintDocument({
  greenhouseCode,
  greenhouseName,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  preparedByText,
  period,
  sales,
}: SalesPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const cleanCycle = cycleCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanPeriod =
    period === "ALL" ? "ALL" : period.replace(/[^A-Z0-9]/gi, "");
  const refCode = `SAL-${cleanCycle}-${cleanPeriod}`;
  const periodLabel =
    period === "ALL"
      ? "All Cycle Months (Full Cycle)"
      : `${formatMonthHeading(period)} (${period})`;

  const filteredSales =
    period === "ALL"
      ? sales
      : sales.filter((s) => s.saleDate.slice(0, 7) === period);

  const summary = computeSalesSummary(filteredSales);
  const effectiveCommPct =
    summary.totalGrossSales > 0
      ? ((summary.totalCommission / summary.totalGrossSales) * 100).toFixed(1)
      : "0.0";

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle="CROP CYCLE OPERATIONS • COMMERCIAL SALES & REVENUE LEDGER"
          refCode={refCode}
        />

        <PrintMetadataGrid
          fields={[
            {
              label: "GREENHOUSE FACILITY",
              value: `${greenhouseCode} — ${greenhouseName}`,
            },
            {
              label: "CROP CYCLE",
              value: `${cycleCode} • ${cropName}`,
            },
            {
              label: "REPORTING PERIOD",
              value: periodLabel,
            },
            {
              label: "PLANTING DATE",
              value: formatCycleDate(plantingDateIso),
            },
            {
              label: "CYCLE STATUS",
              value: cycleStatus,
            },
            {
              label: "PREPARED BY",
              value: preparedByText,
            },
          ]}
        />

        {/* 01. REVENUE KPIs */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="01" title="Revenue & Dispatch KPIs" />

          <div className="grid grid-cols-4 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOTAL SOLD
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatHarvestKg(summary.totalSoldKg)} kg
              </p>
              <p className="text-[8px] text-[#64748B]">
                {summary.salesCount}{" "}
                {summary.salesCount === 1 ? "transaction" : "transactions"}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                GROSS SALES (LKR)
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(summary.totalGrossSales)}
              </p>
              <p className="text-[8px] text-[#64748B]">
                LKR {formatPrintNumber(summary.totalGrossSales)}
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                SELLER COMMISSION
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#B45309] tabular-nums">
                {formatPrintLkrWhole(summary.totalCommission)}
              </p>
              <p className="text-[8px] text-[#64748B]">
                {effectiveCommPct}% effective rate
              </p>
            </div>

            <div className="rounded border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                NET REVENUE (LKR)
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#064E3B] tabular-nums">
                {formatPrintLkrWhole(summary.totalNetRevenue)}
              </p>
              <p className="text-[8px] font-semibold text-[#047857]">
                LKR {formatPrintNumber(summary.totalNetRevenue)}
              </p>
            </div>
          </div>
        </section>

        {/* 02. SALES TRANSACTIONS LEDGER */}
        <section>
          <PrintSectionHeading
            number="02"
            title="Sales Transactions Ledger (SAL)"
            rightLabel={`${filteredSales.length} TRANSACTIONS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">SALE ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">HARVEST REF</th>
                <th className="px-2 py-1.5">BUYER</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">PRICE / KG</th>
                <th className="px-2 py-1.5 text-right">GROSS (LKR)</th>
                <th className="px-2 py-1.5 text-right">COMM. (LKR)</th>
                <th className="px-2 py-1.5 text-right">NET (LKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {filteredSales.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No sales transactions recorded in {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredSales.map((s) => (
                  <tr key={s.id} className="print-avoid-break">
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                      {s.saleCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                      {formatCycleDate(s.saleDate)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-semibold text-[#0F172A]">
                      {s.harvest.harvestCode}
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
                  TOTAL PERIOD SALES
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(summary.totalSoldKg)}
                </td>
                <td className="px-2 py-1.5 text-right">—</td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(summary.totalGrossSales)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatPrintNumber(summary.totalCommission)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  LKR {formatPrintNumber(summary.totalNetRevenue)}
                </td>
              </tr>
            </tfoot>
          </table>

          <PrintCalloutNote label="Accounting Policy Note">
            Seller commission is deducted directly from Gross Sales to arrive at
            realized Net Revenue and is excluded from expense ledgers to avoid
            double counting (generated {formatCycleDate(todayStr)}).
          </PrintCalloutNote>

          <PrintSignatureBlocks preparedByText={preparedByText} />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Crop Cycle Sales & Revenue Ledger"
          centerText={`${cycleCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
