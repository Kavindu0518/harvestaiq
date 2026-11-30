import {
  BUYER_TYPE_META,
  computeCommissionOverviewSummary,
  type CommissionLedgerItem,
  type SerializedBuyer,
} from "@/lib/buyers-constants";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboTodayString,
} from "@/lib/crop-routine-constants";
import { formatHarvestKg } from "@/lib/harvests-constants";
import { roundCurrency } from "@/lib/sales-constants";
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

interface BuyersCommissionPrintDocumentProps {
  month: string;
  selectedBuyerLabel: string;
  preparedByText: string;
  buyers: readonly SerializedBuyer[];
  sales: readonly CommissionLedgerItem[];
}

export function BuyersCommissionPrintDocument({
  month,
  selectedBuyerLabel,
  preparedByText,
  buyers,
  sales,
}: BuyersCommissionPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const cleanPeriod =
    month === "ALL" ? "ALL" : month.replace(/[^0-9]/g, "");
  const refCode = `COM-${cleanPeriod || "ALL"}`;
  const periodLabel =
    month === "ALL"
      ? "All Recorded Months"
      : `${formatMonthHeading(month)} (${month})`;

  const summary = computeCommissionOverviewSummary(sales, buyers);

  // Build buyer-by-buyer breakdown directly from filtered sales so totals reconcile 100%
  const breakdownMap = new Map<
    string,
    {
      key: string;
      buyerCode: string;
      buyerName: string;
      buyerTypeLabel: string;
      salesCount: number;
      soldKg: number;
      grossSales: number;
      commission: number;
      netRevenue: number;
    }
  >();

  const buyerLookup = new Map(buyers.map((b) => [b.id, b]));

  for (const sale of sales) {
    const registered = sale.buyerId ? buyerLookup.get(sale.buyerId) : undefined;
    const key = registered?.id ?? `NAME:${sale.buyerName.trim().toLowerCase()}`;
    const existing = breakdownMap.get(key) ?? {
      key,
      buyerCode: registered?.buyerCode ?? sale.buyerCode ?? "LEGACY",
      buyerName: registered?.name ?? sale.buyerName,
      buyerTypeLabel: registered
        ? (BUYER_TYPE_META[registered.buyerType]?.label ?? registered.buyerType)
        : "Unregistered",
      salesCount: 0,
      soldKg: 0,
      grossSales: 0,
      commission: 0,
      netRevenue: 0,
    };

    existing.salesCount += 1;
    existing.soldKg = existing.soldKg + sale.soldQuantity;
    existing.grossSales = roundCurrency(existing.grossSales + sale.grossSales);
    existing.commission = roundCurrency(
      existing.commission + sale.sellerCommission
    );
    existing.netRevenue = roundCurrency(existing.netRevenue + sale.netRevenue);
    breakdownMap.set(key, existing);
  }

  const buyerBreakdown = Array.from(breakdownMap.values()).sort(
    (a, b) => b.commission - a.commission || b.grossSales - a.grossSales
  );

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle="COMMERCIAL DISPATCH • BUYER COMMISSION & SALES RECONCILIATION REPORT"
          refCode={refCode}
        />

        <PrintMetadataGrid
          fields={[
            { label: "REPORTING PERIOD", value: periodLabel },
            { label: "BUYER SCOPE", value: selectedBuyerLabel },
            { label: "ACTIVE BUYERS", value: `${summary.activeBuyersCount} Registered` },
            { label: "TOTAL TRANSACTIONS", value: `${summary.salesCount} Sales` },
            { label: "GENERATED ON", value: formatCycleDate(todayStr) },
            { label: "PREPARED BY", value: preparedByText },
          ]}
        />

        {/* 01 • Summary KPIs */}
        <section>
          <PrintSectionHeading
            number="01"
            title="Executive Commission & Revenue Summary"
            rightLabel={`${summary.salesCount} Sales • ${formatHarvestKg(summary.totalSoldKg)} kg Dispatched`}
          />
          <div className="grid grid-cols-4 gap-2.5">
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOTAL GROSS SALES
              </p>
              <p className="mt-1 font-mono text-[13px] font-extrabold text-[#0F172A] tabular-nums">
                {formatPrintLkrWhole(summary.grossSales)}
              </p>
            </div>
            <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#B45309]">
                TOTAL BUYER COMMISSION
              </p>
              <p className="mt-1 font-mono text-[13px] font-extrabold text-[#B45309] tabular-nums">
                {formatPrintLkrWhole(summary.totalCommission)}
              </p>
            </div>
            <div className="rounded-md border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#475569]">
                EFFECTIVE COMM. RATE
              </p>
              <p className="mt-1 font-mono text-[13px] font-extrabold text-[#0F172A] tabular-nums">
                {summary.effectiveCommissionRate.toFixed(2)}%
              </p>
            </div>
            <div className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                NET REVENUE AFTER COMM.
              </p>
              <p className="mt-1 font-mono text-[13px] font-extrabold text-[#065F46] tabular-nums">
                {formatPrintLkrWhole(summary.netRevenue)}
              </p>
            </div>
          </div>
        </section>

        {/* 02 • Buyer-by-Buyer Commission Breakdown */}
        <section>
          <PrintSectionHeading
            number="02"
            title="Buyer-by-Buyer Commission Breakdown"
            rightLabel={`${buyerBreakdown.length} Buyers`}
          />
          <div className="overflow-hidden rounded-md border border-[#CBD5E1]">
            <table className="w-full border-collapse text-[8.5px]">
              <thead>
                <tr className="bg-[#0F172A] text-white">
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Buyer Code
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Buyer / Company
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Sales
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Sold (kg)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Gross Sales (LKR)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Commission (LKR)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Eff. %
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Net Revenue (LKR)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {buyerBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-3 py-3 text-center text-[#64748B]"
                    >
                      No buyer sales transactions recorded in this period.
                    </td>
                  </tr>
                ) : (
                  buyerBreakdown.map((row) => {
                    const pct =
                      row.grossSales > 0
                        ? ((row.commission / row.grossSales) * 100).toFixed(2)
                        : "0.00";
                    return (
                      <tr key={row.key}>
                        <td className="px-2 py-1 font-mono font-bold text-[#0F172A]">
                          {row.buyerCode}
                        </td>
                        <td className="px-2 py-1 font-semibold text-[#0F172A]">
                          {row.buyerName}
                        </td>
                        <td className="px-2 py-1 text-[#475569]">
                          {row.buyerTypeLabel}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums text-[#334155]">
                          {row.salesCount}
                        </td>
                        <td className="px-2 py-1 text-right font-mono tabular-nums text-[#0F172A]">
                          {formatHarvestKg(row.soldKg)}
                        </td>
                        <td className="px-2 py-1 text-right font-mono tabular-nums text-[#0F172A]">
                          {formatPrintNumber(row.grossSales)}
                        </td>
                        <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums text-[#B45309]">
                          {formatPrintNumber(row.commission)}
                        </td>
                        <td className="px-2 py-1 text-right font-mono tabular-nums text-[#475569]">
                          {pct}%
                        </td>
                        <td className="px-2 py-1 text-right font-mono font-bold tabular-nums text-[#065F46]">
                          {formatPrintNumber(row.netRevenue)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {buyerBreakdown.length > 0 ? (
                <tfoot>
                  <tr className="border-t-2 border-[#064E3B] bg-[#ECFDF5] font-bold text-[#0F172A]">
                    <td colSpan={3} className="px-2 py-1.5 uppercase tracking-wide">
                      TOTAL RECONCILED
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {summary.salesCount}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                      {formatHarvestKg(summary.totalSoldKg)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                      {formatPrintNumber(summary.grossSales)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-[#B45309] tabular-nums">
                      {formatPrintNumber(summary.totalCommission)}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                      {summary.effectiveCommissionRate.toFixed(2)}%
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-[#065F46] tabular-nums">
                      {formatPrintNumber(summary.netRevenue)}
                    </td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </section>

        {/* 03 • Itemized Commission Ledger */}
        <section>
          <PrintSectionHeading
            number="03"
            title="Itemized Commission Ledger"
            rightLabel={`${sales.length} Entries`}
          />
          <div className="overflow-hidden rounded-md border border-[#CBD5E1]">
            <table className="w-full border-collapse text-[8px]">
              <thead>
                <tr className="bg-[#064E3B] text-white">
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Sale ID
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Greenhouse / Cycle
                  </th>
                  <th className="px-2 py-1.5 text-left font-bold uppercase tracking-wider">
                    Buyer
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Qty (kg)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Gross (LKR)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Comm. (LKR)
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Comm %
                  </th>
                  <th className="px-2 py-1.5 text-right font-bold uppercase tracking-wider">
                    Net (LKR)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {sales.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-3 py-3 text-center text-[#64748B]"
                    >
                      No itemized sales records found for {periodLabel}.
                    </td>
                  </tr>
                ) : (
                  sales.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2 py-1 font-mono font-bold text-[#0F172A]">
                        {item.saleCode}
                      </td>
                      <td className="px-2 py-1 whitespace-nowrap text-[#334155]">
                        {formatCycleDate(item.saleDate)}
                      </td>
                      <td className="px-2 py-1 text-[#0F172A]">
                        <span className="font-semibold">{item.greenhouseCode}</span>{" "}
                        <span className="text-[#64748B]">
                          · {item.cycleCode} ({item.cropName})
                        </span>
                      </td>
                      <td className="px-2 py-1 font-semibold text-[#0F172A]">
                        {item.buyerName}
                      </td>
                      <td className="px-2 py-1 text-right font-mono tabular-nums text-[#0F172A]">
                        {formatHarvestKg(item.soldQuantity)}
                      </td>
                      <td className="px-2 py-1 text-right font-mono tabular-nums text-[#0F172A]">
                        {formatPrintNumber(item.grossSales)}
                      </td>
                      <td className="px-2 py-1 text-right font-mono font-semibold tabular-nums text-[#B45309]">
                        {formatPrintNumber(item.sellerCommission)}
                      </td>
                      <td className="px-2 py-1 text-right font-mono tabular-nums text-[#475569]">
                        {item.commissionRatePct.toFixed(2)}%
                      </td>
                      <td className="px-2 py-1 text-right font-mono font-bold tabular-nums text-[#065F46]">
                        {formatPrintNumber(item.netRevenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <PrintCalloutNote label="Reconciliation Basis">
            All figures reflect live sales transactions tied to verified harvest
            lots (`HRV`) within your authorized greenhouse scope. Net Revenue equals
            Gross Sales minus Seller / Broker Commission.
          </PrintCalloutNote>
        </section>

        <PrintSignatureBlocks preparedByText={preparedByText} />

        <PrintPageFooter
          leftText="HarvestAIQ Buyer Commission Ledger"
          centerText={`REF: ${refCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
