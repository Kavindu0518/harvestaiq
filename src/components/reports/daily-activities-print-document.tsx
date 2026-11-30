import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  formatMonthHeading,
  getColomboTodayString,
} from "@/lib/crop-routine-constants";
import {
  computeDailyActivitySummary,
  getDailyActivityTypeMeta,
  type SerializedDailyActivity,
} from "@/lib/daily-activities-constants";
import {
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface DailyActivitiesPrintDocumentProps {
  greenhouseCode: string;
  greenhouseName: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  preparedByText: string;
  period: string;
  activities: readonly SerializedDailyActivity[];
}

export function DailyActivitiesPrintDocument({
  greenhouseCode,
  greenhouseName,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  preparedByText,
  period,
  activities,
}: DailyActivitiesPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const cleanCycle = cycleCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanPeriod =
    period === "ALL" ? "ALL" : period.replace(/[^A-Z0-9]/gi, "");
  const refCode = `ACT-${cleanCycle}-${cleanPeriod}`;
  const periodLabel =
    period === "ALL"
      ? "All Cycle Months (Full Cycle)"
      : `${formatMonthHeading(period)} (${period})`;

  const filteredActivities =
    period === "ALL"
      ? activities
      : activities.filter((a) => a.activityDate.slice(0, 7) === period);

  const summary = computeDailyActivitySummary(filteredActivities);
  const topTypeMeta = summary.topActivityType
    ? getDailyActivityTypeMeta(summary.topActivityType.type)
    : null;

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle="CROP CYCLE OPERATIONS • DAILY FIELD ACTIVITY LOG"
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

        {/* 01. ACTIVITY SUMMARY KPIs */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="01" title="Field Activity Summary" />

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                TOTAL LOGGED ACTIVITIES
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#064E3B] tabular-nums">
                {summary.totalCount} Entries
              </p>
              <p className="text-[8px] text-[#047857]">{periodLabel}</p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                ACTIVE FIELD DAYS
              </p>
              <p className="mt-1 text-[12px] font-extrabold text-[#0F172A] tabular-nums">
                {summary.activeDaysCount}{" "}
                {summary.activeDaysCount === 1 ? "Day" : "Days"}
              </p>
              <p className="text-[8px] text-[#64748B]">
                Unique days with field activity
              </p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-3 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                TOP ACTIVITY CATEGORY
              </p>
              <p className="mt-1 truncate text-[12px] font-extrabold text-[#0F172A]">
                {topTypeMeta ? topTypeMeta.label : "—"}
              </p>
              <p className="text-[8px] text-[#64748B]">
                {summary.topActivityType
                  ? `${summary.topActivityType.count} logged tasks`
                  : "No activities recorded"}
              </p>
            </div>
          </div>
        </section>

        {/* 02. ACTIVITY LEDGER */}
        <section>
          <PrintSectionHeading
            number="02"
            title="Daily Field Activity Ledger (ACT)"
            rightLabel={`${filteredActivities.length} RECORDS`}
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">ACTIVITY ID</th>
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">ACTIVITY TYPE</th>
                <th className="px-2 py-1.5">TASK SUMMARY</th>
                <th className="px-2 py-1.5">LOGGED BY</th>
                <th className="px-2 py-1.5">NOTES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border-x border-b border-[#E2E8F0]">
              {filteredActivities.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No daily field activities recorded in {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredActivities.map((item) => {
                  const typeMeta = getDailyActivityTypeMeta(item.activityType);
                  return (
                    <tr key={item.id} className="print-avoid-break">
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono font-bold text-[#047857]">
                        {item.activityCode}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {formatCycleDate(item.activityDate)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-[#0F172A]">
                        {typeMeta.shortLabel}
                      </td>
                      <td className="px-2 py-1.5 font-medium text-[#0F172A]">
                        {item.title}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-[#334155]">
                        {item.recordedByName}
                      </td>
                      <td className="px-2 py-1.5 text-[#475569]">
                        {item.notes || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <PrintCalloutNote label="Field Operations Audit Note">
            Captures day-to-day greenhouse husbandry actions (watering, pruning,
            weeding, trellising, scouting, and sanitation) alongside the scheduled
            fertilizer &amp; nutrient routine calendar (generated{" "}
            {formatCycleDate(todayStr)}).
          </PrintCalloutNote>

          <PrintSignatureBlocks preparedByText={preparedByText} />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Crop Cycle Daily Field Activity Log"
          centerText={`${cycleCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
