export const DAY_NAMES_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const DAY_NAMES_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

export const ROUTINE_UNIT_VALUES = ["g", "kg", "ml", "L"] as const;
export type RoutineUnit = (typeof ROUTINE_UNIT_VALUES)[number];

export const ITEM_EXECUTION_STATUSES = [
  "PENDING",
  "COMPLETED",
  "SKIPPED",
  "SUBSTITUTED",
  "NONE",
] as const;
export type ItemExecutionStatus = (typeof ITEM_EXECUTION_STATUSES)[number];

export const CHEMICAL_CATEGORIES = [
  "FUNGICIDE",
  "INSECTICIDE",
  "OTHER",
] as const;
export type ChemicalCategory = (typeof CHEMICAL_CATEGORIES)[number];

export const CHEMICAL_STATUSES = ["NONE", "COMPLETED", "SKIPPED"] as const;
export type ChemicalStatus = (typeof CHEMICAL_STATUSES)[number];

export interface DefaultWeeklyTemplateSeed {
  dayOfWeek: number;
  fertilizerName: string | null;
  nutrientName: string | null;
  fungicideRequired: boolean;
  insecticideRequired: boolean;
  isHarvestDay: boolean;
  notes: string | null;
}

export const DEFAULT_WEEKLY_TEMPLATE_SEED: readonly DefaultWeeklyTemplateSeed[] =
  [
    {
      dayOfWeek: 0,
      fertilizerName: "Calsi net",
      nutrientName: "Zn + Br",
      fungicideRequired: false,
      insecticideRequired: false,
      isHarvestDay: false,
      notes: null,
    },
    {
      dayOfWeek: 1,
      fertilizerName: "K44",
      nutrientName: "Supper max",
      fungicideRequired: false,
      insecticideRequired: false,
      isHarvestDay: false,
      notes: null,
    },
    {
      dayOfWeek: 2,
      fertilizerName: "Albert",
      nutrientName: null,
      fungicideRequired: true,
      insecticideRequired: false,
      isHarvestDay: true,
      notes: null,
    },
    {
      dayOfWeek: 3,
      fertilizerName: "Calsi Booster",
      nutrientName: null,
      fungicideRequired: false,
      insecticideRequired: true,
      isHarvestDay: false,
      notes: null,
    },
    {
      dayOfWeek: 4,
      fertilizerName: "20.20.20 (Balance Fertilizers)",
      nutrientName: null,
      fungicideRequired: false,
      insecticideRequired: false,
      isHarvestDay: false,
      notes: null,
    },
    {
      dayOfWeek: 5,
      fertilizerName: "K44",
      nutrientName: "Cal Max",
      fungicideRequired: false,
      insecticideRequired: false,
      isHarvestDay: false,
      notes: null,
    },
    {
      dayOfWeek: 6,
      fertilizerName: "MgSo4",
      nutrientName: "Jipteong.korean",
      fungicideRequired: false,
      insecticideRequired: false,
      isHarvestDay: false,
      notes: null,
    },
  ];

export interface SerializedCropWeeklyTemplate {
  id: string;
  cropCycleId: string;
  dayOfWeek: number;
  fertilizerName: string | null;
  nutrientName: string | null;
  fungicideRequired: boolean;
  insecticideRequired: boolean;
  isHarvestDay: boolean;
  notes: string | null;
  updatedAt: string;
}

export interface SerializedCropDailyLog {
  id: string;
  cropCycleId: string;
  logDate: string;
  fertilizerPlanned: string | null;
  fertilizerStatus: string;
  fertilizerActualName: string | null;
  fertilizerQty: number | null;
  fertilizerUnit: string | null;
  nutrientPlanned: string | null;
  nutrientStatus: string;
  nutrientActualName: string | null;
  nutrientQty: number | null;
  nutrientUnit: string | null;
  chemicalCategory: string | null;
  chemicalProductName: string | null;
  chemicalQty: number | null;
  chemicalUnit: string | null;
  chemicalStatus: string;
  isHarvestDay: boolean;
  notes: string | null;
  loggedById: string | null;
  loggedByName: string | null;
  autoSkipNotifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CalendarDayVisualStatus =
  | "COMPLETED"
  | "SUBSTITUTED"
  | "SKIPPED_OR_MISSED"
  | "PENDING";

export function getColomboTodayString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function getColomboCurrentMonth(): string {
  return getColomboTodayString().slice(0, 7);
}

export function getDayOfWeekFromIsoDate(logDate: string): number {
  const [y, m, d] = logDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatMonthHeading(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function formatShortMonthHeading(monthStr: string): string {
  const [y, m] = monthStr.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export interface MonthFilterBucket {
  month: string;
  shortLabel: string;
  fullLabel: string;
  count: number;
}

export function buildMonthBuckets(
  primaryDateStrings: readonly string[],
  extraDateStrings: readonly string[] = []
): MonthFilterBucket[] {
  const currentMonth = getColomboCurrentMonth();
  const counts = new Map<string, number>();

  for (const dateStr of primaryDateStrings) {
    if (dateStr && dateStr.length >= 7) {
      const m = dateStr.slice(0, 7);
      counts.set(m, (counts.get(m) ?? 0) + 1);
    }
  }

  const allMonths = new Set<string>(counts.keys());
  allMonths.add(currentMonth);
  for (const dateStr of extraDateStrings) {
    if (dateStr && dateStr.length >= 7) {
      allMonths.add(dateStr.slice(0, 7));
    }
  }

  return Array.from(allMonths)
    .sort((a, b) => b.localeCompare(a))
    .map((month) => ({
      month,
      shortLabel: formatShortMonthHeading(month),
      fullLabel: formatMonthHeading(month),
      count: counts.get(month) ?? 0,
    }));
}

export function resolveDefaultSelectedMonth(options: {
  isCompleted: boolean;
  dateStrings: readonly string[];
  currentMonth?: string;
}): string {
  const currentMonth = options.currentMonth ?? getColomboCurrentMonth();
  if (!options.isCompleted) {
    return currentMonth;
  }

  const hasCurrentMonthRecord = options.dateStrings.some(
    (d) => d && d.slice(0, 7) === currentMonth
  );
  if (hasCurrentMonthRecord) {
    return currentMonth;
  }

  let latestMonth: string | null = null;
  for (const d of options.dateStrings) {
    if (!d || d.length < 7) continue;
    const month = d.slice(0, 7);
    if (!latestMonth || month > latestMonth) {
      latestMonth = month;
    }
  }
  return latestMonth ?? "ALL";
}

export function formatDisplayDateWithDay(logDate: string): string {
  const [y, m, d] = logDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function buildCycleMonthOptions(
  plantingDateIso: string,
  extraDates: readonly string[] = []
): string[] {
  const currentMonth = getColomboCurrentMonth();
  const plantingMonth = plantingDateIso ? plantingDateIso.slice(0, 7) : currentMonth;
  const startMonth = plantingMonth <= currentMonth ? plantingMonth : currentMonth;

  const months = new Set<string>();
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= currentMonth && guard < 120) {
    months.add(cursor);
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  months.add(currentMonth);

  for (const dateOrMonth of extraDates) {
    if (dateOrMonth && dateOrMonth.length >= 7) {
      months.add(dateOrMonth.slice(0, 7));
    }
  }

  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function getDaysInMonth(monthStr: string): string[] {
  const [y, m] = monthStr.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const result: string[] = [];
  for (let day = 1; day <= count; day += 1) {
    result.push(`${monthStr}-${String(day).padStart(2, "0")}`);
  }
  return result;
}

export function resolveDayVisualStatus(options: {
  logDate: string;
  todayStr: string;
  plantingDateStr: string;
  log?: SerializedCropDailyLog | null;
}): CalendarDayVisualStatus {
  const { logDate, todayStr, plantingDateStr, log } = options;

  if (log) {
    const statuses = [
      log.fertilizerStatus,
      log.nutrientStatus,
      log.chemicalStatus,
    ];

    if (statuses.includes("SUBSTITUTED")) {
      return "SUBSTITUTED";
    }
    if (statuses.includes("SKIPPED")) {
      return "SKIPPED_OR_MISSED";
    }
    if (statuses.includes("COMPLETED")) {
      if (statuses.includes("PENDING") && logDate < todayStr && logDate >= plantingDateStr) {
        return "SKIPPED_OR_MISSED";
      }
      return "COMPLETED";
    }
  }

  if (logDate >= plantingDateStr && logDate < todayStr) {
    return "SKIPPED_OR_MISSED";
  }

  return "PENDING";
}
