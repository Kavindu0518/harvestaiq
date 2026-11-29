import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  DAY_NAMES_FULL,
  DAY_NAMES_SHORT,
  formatMonthHeading,
  getColomboTodayString,
  getDayOfWeekFromIsoDate,
  getDaysInMonth,
  resolveDayVisualStatus,
  type SerializedCropDailyLog,
  type SerializedCropWeeklyTemplate,
} from "@/lib/crop-routine-constants";
import {
  HarvestAIQPrintReport,
  PrintCalloutNote,
  PrintLetterhead,
  PrintMetadataGrid,
  PrintPageFooter,
  PrintSectionHeading,
  PrintSignatureBlocks,
} from "./harvestaiq-print-report";

interface RoutineCalendarPrintDocumentProps {
  greenhouseCode: string;
  greenhouseName: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  preparedByText: string;
  period: string;
  monthOptions: readonly string[];
  templates: readonly SerializedCropWeeklyTemplate[];
  logsByMonth: Readonly<Record<string, readonly SerializedCropDailyLog[]>>;
}

function formatInputDesc(
  status: string,
  planned: string | null,
  actual: string | null,
  qty: number | null,
  unit: string | null
): string {
  const name =
    status === "SUBSTITUTED" && actual
      ? `${actual} (sub for ${planned || "default"})`
      : actual || planned || "—";
  if (name === "—") return "—";
  if (qty !== null && qty > 0) {
    return `${name} (${qty}${unit ? ` ${unit}` : ""})`;
  }
  return name;
}

export function RoutineCalendarPrintDocument({
  greenhouseCode,
  greenhouseName,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  preparedByText,
  period,
  monthOptions,
  templates,
  logsByMonth,
}: RoutineCalendarPrintDocumentProps) {
  const todayStr = getColomboTodayString();
  const plantingDateStr = plantingDateIso.slice(0, 10);
  const cleanCycle = cycleCode.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanPeriod =
    period === "ALL" ? "ALL" : period.replace(/[^A-Z0-9]/gi, "");
  const refCode = `RTN-${cleanCycle}-${cleanPeriod}`;
  const periodLabel =
    period === "ALL"
      ? "All Cycle Months (Full Cycle)"
      : `${formatMonthHeading(period)} (${period})`;

  const targetMonths =
    period === "ALL" ? [...monthOptions].sort() : [period];

  const templateByDay = new Map(templates.map((t) => [t.dayOfWeek, t]));

  let scheduledCount = 0;
  let completedCount = 0;
  let substitutedCount = 0;
  let skippedCount = 0;

  interface PrintRoutineRow {
    dateStr: string;
    dayShort: string;
    status: string;
    fertilizerText: string;
    nutrientText: string;
    chemicalAndNotes: string;
    loggedBy: string;
  }

  const dailyRows: PrintRoutineRow[] = [];

  for (const monthStr of targetMonths) {
    const monthLogs = logsByMonth[monthStr] ?? [];
    const logMap = new Map(monthLogs.map((l) => [l.logDate, l]));
    const days = getDaysInMonth(monthStr);

    for (const dateStr of days) {
      if (dateStr < plantingDateStr) continue;
      const log = logMap.get(dateStr) ?? null;
      const status = resolveDayVisualStatus({
        logDate: dateStr,
        todayStr,
        plantingDateStr,
        log,
      });

      scheduledCount += 1;
      if (status === "COMPLETED") completedCount += 1;
      else if (status === "SUBSTITUTED") substitutedCount += 1;
      else if (status === "SKIPPED_OR_MISSED") skippedCount += 1;

      const showInDailyTable =
        period !== "ALL"
          ? Boolean(log) || dateStr <= todayStr
          : Boolean(log) || status === "SKIPPED_OR_MISSED";

      if (!showInDailyTable) continue;

      const dow = getDayOfWeekFromIsoDate(dateStr);
      const tpl = templateByDay.get(dow);

      const fertText = log
        ? formatInputDesc(
            log.fertilizerStatus,
            log.fertilizerPlanned,
            log.fertilizerActualName,
            log.fertilizerQty,
            log.fertilizerUnit
          )
        : tpl?.fertilizerName || "—";

      const nutrText = log
        ? formatInputDesc(
            log.nutrientStatus,
            log.nutrientPlanned,
            log.nutrientActualName,
            log.nutrientQty,
            log.nutrientUnit
          )
        : tpl?.nutrientName || "—";

      const chemParts: string[] = [];
      if (log?.chemicalProductName) {
        chemParts.push(
          `${log.chemicalCategory || "CHEM"}: ${log.chemicalProductName}${
            log.chemicalQty ? ` (${log.chemicalQty} ${log.chemicalUnit || ""})` : ""
          }`
        );
      } else {
        if (tpl?.fungicideRequired) chemParts.push("Fungicide due");
        if (tpl?.insecticideRequired) chemParts.push("Insecticide due");
      }
      if (log?.isHarvestDay || tpl?.isHarvestDay) chemParts.push("Harvest day");
      if (log?.notes) chemParts.push(log.notes);

      dailyRows.push({
        dateStr,
        dayShort: DAY_NAMES_SHORT[dow],
        status,
        fertilizerText: fertText,
        nutrientText: nutrText,
        chemicalAndNotes: chemParts.join(" · ") || "—",
        loggedBy: log?.loggedByName || "—",
      });
    }
  }

  const elapsedCount = completedCount + substitutedCount + skippedCount;
  const completionRatePct = Math.round(
    (completedCount / Math.max(1, elapsedCount)) * 100
  );

  const statusBadge = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]";
      case "SUBSTITUTED":
        return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
      case "SKIPPED_OR_MISSED":
        return "border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]";
      default:
        return "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]";
    }
  };

  const statusText = (status: string) => {
    switch (status) {
      case "COMPLETED":
        return "Completed";
      case "SUBSTITUTED":
        return "Substituted";
      case "SKIPPED_OR_MISSED":
        return "Skipped";
      default:
        return "Pending";
    }
  };

  return (
    <HarvestAIQPrintReport>
      <div className="harvestaiq-print-page space-y-2.5">
        <PrintLetterhead
          subtitle="CROP CYCLE OPERATIONS • ROUTINE CALENDAR & COMPLIANCE REPORT"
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

        {/* 01. COMPLIANCE SUMMARY KPIs */}
        <section className="print-avoid-break">
          <PrintSectionHeading number="01" title="Compliance Summary KPIs" />

          <div className="grid grid-cols-5 gap-2">
            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                SCHEDULED
              </p>
              <p className="mt-1 text-[13px] font-extrabold text-[#0F172A] tabular-nums">
                {scheduledCount}
              </p>
              <p className="text-[8px] text-[#64748B]">Eligible days</p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                COMPLETED
              </p>
              <p className="mt-1 text-[13px] font-extrabold text-[#047857] tabular-nums">
                {completedCount}
              </p>
              <p className="text-[8px] text-[#64748B]">Logged on time</p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                SUBSTITUTED
              </p>
              <p className="mt-1 text-[13px] font-extrabold text-[#B45309] tabular-nums">
                {substitutedCount}
              </p>
              <p className="text-[8px] text-[#64748B]">Approved swap</p>
            </div>

            <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                SKIPPED
              </p>
              <p className="mt-1 text-[13px] font-extrabold text-[#BE123C] tabular-nums">
                {skippedCount}
              </p>
              <p className="text-[8px] text-[#64748B]">Missed / skipped</p>
            </div>

            <div className="rounded border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-2">
              <p className="text-[7.5px] font-bold uppercase tracking-[0.06em] text-[#047857]">
                COMPLETION RATE
              </p>
              <p className="mt-1 text-[13px] font-extrabold text-[#064E3B] tabular-nums">
                {completionRatePct}%
              </p>
              <p className="text-[8px] font-semibold text-[#047857]">
                {completedCount} / {elapsedCount} elapsed
              </p>
            </div>
          </div>
        </section>

        {/* 02. WEEKLY ROUTINE BLUEPRINT (SUN-SAT) */}
        <section className="print-avoid-break">
          <PrintSectionHeading
            number="02"
            title="Weekly Routine Blueprint (Sun–Sat)"
          />

          <table className="w-full border-collapse text-left text-[8.5px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">DAY</th>
                <th className="px-2 py-1.5">FERTILIZER</th>
                <th className="px-2 py-1.5">NUTRIENT</th>
                <th className="px-2 py-1.5 text-center">FUNGICIDE</th>
                <th className="px-2 py-1.5 text-center">INSECTICIDE</th>
                <th className="px-2 py-1.5 text-center">HARVEST DAY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
              {DAY_NAMES_FULL.map((dayName, idx) => {
                const tpl = templateByDay.get(idx);
                return (
                  <tr key={dayName}>
                    <td className="whitespace-nowrap px-2 py-1 font-bold text-[#0F172A]">
                      {dayName}
                    </td>
                    <td className="px-2 py-1 text-[#334155]">
                      {tpl?.fertilizerName || "—"}
                    </td>
                    <td className="px-2 py-1 text-[#334155]">
                      {tpl?.nutrientName || "—"}
                    </td>
                    <td className="px-2 py-1 text-center font-semibold text-[#334155]">
                      {tpl?.fungicideRequired ? "Yes" : "—"}
                    </td>
                    <td className="px-2 py-1 text-center font-semibold text-[#334155]">
                      {tpl?.insecticideRequired ? "Yes" : "—"}
                    </td>
                    <td className="px-2 py-1 text-center font-semibold text-[#047857]">
                      {tpl?.isHarvestDay ? "Yes" : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* 03. DAILY ACTIVITY & TREATMENT LOG */}
        <section>
          <PrintSectionHeading
            number="03"
            title="Daily Activity & Treatment Log"
            rightLabel={`${dailyRows.length} DAYS`}
          />

          <table className="w-full border-collapse text-left text-[8px]">
            <thead>
              <tr className="bg-[#064E3B] text-[7.5px] font-bold uppercase tracking-[0.05em] text-white">
                <th className="px-2 py-1.5">DATE</th>
                <th className="px-2 py-1.5">DAY</th>
                <th className="px-2 py-1.5">STATUS</th>
                <th className="px-2 py-1.5">FERTILIZER INPUT</th>
                <th className="px-2 py-1.5">NUTRIENT INPUT</th>
                <th className="px-2 py-1.5">CHEMICAL / NOTES</th>
                <th className="px-2 py-1.5">LOGGED BY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] border border-[#E2E8F0]">
              {dailyRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-3 text-center text-[8.5px] text-[#64748B]"
                  >
                    No logged or elapsed routine entries in {periodLabel}.
                  </td>
                </tr>
              ) : (
                dailyRows.map((row) => (
                  <tr key={row.dateStr} className="print-avoid-break">
                    <td className="whitespace-nowrap px-2 py-1 font-mono font-semibold text-[#0F172A]">
                      {row.dateStr}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[#475569]">
                      {row.dayShort}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.2 text-[7px] font-bold ${statusBadge(row.status)}`}
                      >
                        {statusText(row.status)}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-[#0F172A]">
                      {row.fertilizerText}
                    </td>
                    <td className="px-2 py-1 text-[#334155]">
                      {row.nutrientText}
                    </td>
                    <td className="px-2 py-1 text-[#475569]">
                      {row.chemicalAndNotes}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[#475569]">
                      {row.loggedBy}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <PrintCalloutNote label="Compliance Formula">
            Completion Rate = Completed ÷ (Completed + Substituted + Skipped).
            Past scheduled dates without a daily execution entry are flagged as
            Skipped / Missed.
          </PrintCalloutNote>

          <PrintSignatureBlocks preparedByText={preparedByText} />
        </section>

        <PrintPageFooter
          leftText="HarvestAIQ • Crop Cycle Routine Compliance Report"
          centerText={`${cycleCode} • ${periodLabel}`}
          pageNumber={1}
          totalPages={1}
        />
      </div>
    </HarvestAIQPrintReport>
  );
}
