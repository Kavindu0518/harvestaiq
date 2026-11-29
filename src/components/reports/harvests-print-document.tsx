import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboTodayString,
} from "@/lib/crop-routine-constants";
import {
  computeHarvestSummary,
  formatHarvestKg,
  getDisposalReasonMeta,
  getHarvestQualityMeta,
  roundHarvestKg,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";
import {
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface HarvestsPrintDocumentProps {
  greenhouseCode: string;
  greenhouseName: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  preparedByText: string;
  period: string;
  harvests: readonly SerializedHarvest[];
  disposals: readonly SerializedHarvestDisposal[];
}

export function HarvestsPrintDocument({
  greenhouseCode,
  greenhouseName,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  preparedByText,
  period,
  harvests,
  disposals,
}: HarvestsPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const cleanCycle = cycleCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanPeriod =
    period === "ALL" ? "ALL" : period.replace(/[^A-Z0-9]/gi, "");
  const refCode = `HRV-${cleanCycle}-${cleanPeriod}`;
  const periodLabel =
    period === "ALL"
      ? "All Cycle Months (Full Cycle)"
      : `${formatMonthHeading(period)} (${period})`;

  const filteredHarvests =
    period === "ALL"
      ? harvests
      : harvests.filter((h) => h.harvestDate.slice(0, 7) === period);

  const filteredDisposals =
    period === "ALL"
      ? disposals
      : disposals.filter((d) => d.disposalDate.slice(0, 7) === period);

  const summary = computeHarvestSummary(filteredHarvests);
  const totalSoldKg = roundHarvestKg(
    filteredHarvests.reduce((acc, h) => acc + h.soldQuantity, 0)
  );
  const totalDisposedInBatchesKg = roundHarvestKg(
    filteredHarvests.reduce((acc, h) => acc + h.disposedQuantity, 0)
  );
  const totalDisposalRecordsKg = roundHarvestKg(
    filteredDisposals.reduce((acc, d) => acc + d.quantity, 0)
  );

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle="CROP CYCLE OPERATIONS • HARVEST YIELD & STOCK RECONCILIATION"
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

        {/* 01. YIELD & STOCK KPIs */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="01" title="Yield & Stock KPIs" />

          <div className="grid grid-cols-5 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOTAL HARVESTED
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatHarvestKg(summary.totalQuantityKg)} kg
              </p>
              <p className="text-[8px] text-[#64748B]">
                {filteredHarvests.length} batches
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                GRADE A YIELD
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#047857] tabular-nums">
                {formatHarvestKg(summary.gradeAKg)} kg
              </p>
              <p className="text-[8px] text-[#647857]">
                {summary.gradeAPercent}% share
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                SOLD QUANTITY
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {formatHarvestKg(totalSoldKg)} kg
              </p>
              <p className="text-[8px] text-[#647857]">Invoiced sales</p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                DISPOSED / GIFTED
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#B45309] tabular-nums">
                {formatHarvestKg(totalDisposedInBatchesKg)} kg
              </p>
              <p className="text-[8px] text-[#64748B]">
                Non-sale write-offs
              </p>
            </div>

            <div className="rounded border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                AVAILABLE STOCK
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#064E3B] tabular-nums">
                {formatHarvestKg(summary.availableForSaleKg)} kg
              </p>
              <p className="text-[8px] font-semibold text-[#047857]">
                Ready for sale
              </p>
            </div>
          </div>
        </section>

        {/* 02. HARVEST BATCHES LEDGER */}
        <section>
          <PrintSectionHeading
            number="02"
            title="Harvest Batches Ledger (HRV)"
            rightLabel={`${filteredHarvests.length} BATCHES`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">HARVEST ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">GRADE</th>
                <th className="px-2 py-1.5 text-right">HARVESTED (KG)</th>
                <th className="px-2 py-1.5 text-right">SOLD (KG)</th>
                <th className="px-2 py-1.5 text-right">DISPOSED (KG)</th>
                <th className="px-2 py-1.5 text-right">AVAILABLE (KG)</th>
                <th className="px-2 py-1.5">RECORDED BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-[#E2E8F0]">
              {filteredHarvests.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No harvest batches recorded in {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredHarvests.map((h) => {
                  const gradeMeta = getHarvestQualityMeta(h.qualityGrade);
                  return (
                    <tr key={h.id} className="print-avoid-break">
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {h.harvestCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(h.harvestDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-[#0F172A]">
                        {gradeMeta.label}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.harvestQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                        {formatHarvestKg(h.soldQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-[#334155]">
                        {formatHarvestKg(h.disposedQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {formatHarvestKg(h.remainingQuantity)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#475569]">
                        {h.recordedByName}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={3} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL HARVEST RECONCILIATION
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(summary.totalQuantityKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(totalSoldKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(totalDisposedInBatchesKg)}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(summary.availableForSaleKg)}
                </td>
                <td className="px-2 py-1.5">—</td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* 03. NON-SALE STOCK ADJUSTMENTS (DSP) */}
        <section>
          <PrintSectionHeading
            number="03"
            title="Non-Sale Stock Adjustments (DSP)"
            rightLabel={`${filteredDisposals.length} RECORDS`}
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
              {filteredDisposals.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-2.5 text-center text-[8.5px] text-[#64748B]"
                  >
                    No non-sale adjustments recorded in {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredDisposals.map((d) => (
                  <tr key={d.id} className="print-avoid-break">
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                      {d.disposalCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                      {formatCycleDate(d.disposalDate)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono font-semibold text-[#0F172A]">
                      {d.harvest.harvestCode}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 font-medium text-[#0F172A]">
                      {getDisposalReasonMeta(d.reason).label}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums text-[#0F172A]">
                      {formatHarvestKg(d.quantity)}
                    </td>
                    <td className="px-2 py-1.5 text-[#334155]">
                      {d.recipientOrNote || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border border-[#CBD5E1] bg-[#F1F5F9] font-bold text-[#0F172A]">
                <td colSpan={4} className="px-2 py-1.5 uppercase tracking-wide">
                  TOTAL NON-SALE ADJUSTMENTS
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                  {formatHarvestKg(totalDisposalRecordsKg)} kg
                </td>
                <td className="px-2 py-1.5">—</td>
              </tr>
            </tfoot>
          </table>

          <PrintCalloutNote label="Stock Integrity Rule">
            Available Stock = Harvested − Sold − Disposed / Gifted. System
            validation blocks oversale or non-sale write-offs exceeding batch
            stock (report generated {formatCycleDate(todayStr)}).
          </PrintCalloutNote>

          <PrintSignatureBlocks preparedByText={preparedByText} />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Crop Cycle Harvest & Stock Report"
          centerText={`${cycleCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
