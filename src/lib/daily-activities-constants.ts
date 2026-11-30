export const DAILY_ACTIVITY_TYPES = [
  "WATERING",
  "PRUNING",
  "WEEDING",
  "TRELLISING",
  "PEST_CHECK",
  "SANITATION",
  "OTHER",
] as const;

export type DailyActivityType = (typeof DAILY_ACTIVITY_TYPES)[number];

export interface DailyActivityTypeMeta {
  value: DailyActivityType;
  label: string;
  shortLabel: string;
  placeholder: string;
  badgeClass: string;
  activeButtonClass: string;
}

export const DAILY_ACTIVITY_OPTIONS: readonly DailyActivityTypeMeta[] = [
  {
    value: "WATERING",
    label: "Watering / Irrigation",
    shortLabel: "Watering",
    placeholder: "e.g. Morning drip irrigation & line check",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    activeButtonClass:
      "border-sky-600 bg-sky-600 text-white shadow-2xs",
  },
  {
    value: "PRUNING",
    label: "Pruning / Trimming",
    shortLabel: "Pruning",
    placeholder: "e.g. Removed lower leaves & side suckers",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    activeButtonClass:
      "border-emerald-600 bg-emerald-600 text-white shadow-2xs",
  },
  {
    value: "WEEDING",
    label: "Weeding",
    shortLabel: "Weeding",
    placeholder: "e.g. Hand weeding around grow bags & walkways",
    badgeClass:
      "border-lime-200 bg-lime-50 text-lime-800 dark:border-lime-800 dark:bg-lime-950/70 dark:text-lime-300",
    activeButtonClass:
      "border-lime-600 bg-lime-600 text-white shadow-2xs",
  },
  {
    value: "TRELLISING",
    label: "Trellising / Tying",
    shortLabel: "Trellising",
    placeholder: "e.g. Tied vine shoots & tensioned trellis clips",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
    activeButtonClass:
      "border-violet-600 bg-violet-600 text-white shadow-2xs",
  },
  {
    value: "PEST_CHECK",
    label: "Pest / Disease Check",
    shortLabel: "Pest Check",
    placeholder: "e.g. Inspected yellow sticky traps & leaf undersides",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    activeButtonClass:
      "border-amber-600 bg-amber-600 text-white shadow-2xs",
  },
  {
    value: "SANITATION",
    label: "Cleaning / Sanitation",
    shortLabel: "Sanitation",
    placeholder: "e.g. Cleaned center aisle & sanitized pruning shears",
    badgeClass:
      "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
    activeButtonClass:
      "border-teal-600 bg-teal-600 text-white shadow-2xs",
  },
  {
    value: "OTHER",
    label: "Other",
    shortLabel: "Other",
    placeholder: "e.g. Checked shade net clips & gutter drainage",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    activeButtonClass:
      "border-slate-700 bg-slate-700 text-white shadow-2xs",
  },
];

const ACTIVITY_META_MAP: Record<string, DailyActivityTypeMeta> =
  Object.fromEntries(DAILY_ACTIVITY_OPTIONS.map((opt) => [opt.value, opt]));

export function getDailyActivityTypeMeta(type: string): DailyActivityTypeMeta {
  return (
    ACTIVITY_META_MAP[type] ?? {
      value: "OTHER",
      label: type,
      shortLabel: type,
      placeholder: "e.g. Short summary of the field task completed",
      badgeClass:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
      activeButtonClass:
        "border-slate-700 bg-slate-700 text-white shadow-2xs",
    }
  );
}

export interface SerializedDailyActivity {
  id: string;
  activityCode: string;
  cropCycleId: string;
  activityDate: string;
  activityType: string;
  title: string;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyActivitySummary {
  totalCount: number;
  activeDaysCount: number;
  topActivityType: {
    type: string;
    count: number;
  } | null;
  latestActivityDate: string | null;
}

export function computeDailyActivitySummary(
  activities: readonly SerializedDailyActivity[]
): DailyActivitySummary {
  if (activities.length === 0) {
    return {
      totalCount: 0,
      activeDaysCount: 0,
      topActivityType: null,
      latestActivityDate: null,
    };
  }

  const daySet = new Set<string>();
  const countByType = new Map<string, number>();
  let latestActivityDate: string | null = null;

  for (const item of activities) {
    const dayStr = item.activityDate.slice(0, 10);
    if (dayStr) daySet.add(dayStr);

    countByType.set(
      item.activityType,
      (countByType.get(item.activityType) ?? 0) + 1
    );

    if (!latestActivityDate || item.activityDate > latestActivityDate) {
      latestActivityDate = item.activityDate;
    }
  }

  let topActivityType: DailyActivitySummary["topActivityType"] = null;
  for (const [type, count] of countByType.entries()) {
    if (!topActivityType || count > topActivityType.count) {
      topActivityType = { type, count };
    }
  }

  return {
    totalCount: activities.length,
    activeDaysCount: daySet.size,
    topActivityType,
    latestActivityDate,
  };
}
