export const ACTIVITY_TYPE_VALUES = [
  "FERTILIZER",
  "INSECTICIDE",
  "FUNGICIDE",
  "NUTRIENT",
  "PRUNING_TRAINING",
  "IRRIGATION_FLUSH",
  "OTHER",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPE_VALUES)[number];

export const ACTIVITY_TYPE_OPTIONS: readonly {
  value: ActivityType;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: "FERTILIZER",
    label: "Fertilizer",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    value: "INSECTICIDE",
    label: "Insecticide",
    badgeClass:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
  },
  {
    value: "FUNGICIDE",
    label: "Fungicide",
    badgeClass:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800",
  },
  {
    value: "NUTRIENT",
    label: "Nutrient Solution",
    badgeClass:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
  },
  {
    value: "PRUNING_TRAINING",
    label: "Pruning & Training",
    badgeClass:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
  },
  {
    value: "IRRIGATION_FLUSH",
    label: "Irrigation Flush",
    badgeClass:
      "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800",
  },
  {
    value: "OTHER",
    label: "Other",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
];

export const SCHEDULE_STATUS_VALUES = [
  "PENDING",
  "COMPLETED",
  "SKIPPED",
  "RESCHEDULED",
] as const;

export type ScheduleStatus = (typeof SCHEDULE_STATUS_VALUES)[number];

export const SCHEDULE_STATUS_BADGE_CLASSES: Record<string, string> = {
  PENDING:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  COMPLETED:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  SKIPPED:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  RESCHEDULED:
    "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800",
};

export const SCHEDULE_UNIT_OPTIONS = [
  "ml",
  "L",
  "g",
  "kg",
  "units",
] as const;

export type ScheduleUnit = (typeof SCHEDULE_UNIT_OPTIONS)[number];

export interface SerializedCropApplication {
  id: string;
  cropScheduleId: string;
  actualApplicationDate: string;
  actualQuantity: number | null;
  unit: string | null;
  appliedById: string | null;
  appliedByName: string;
  isSubstituted: boolean;
  actualActivityName: string | null;
  actualActivityType: string | null;
  substitutionReason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface SerializedCropSchedule {
  id: string;
  cropCycleId: string;
  activityName: string;
  activityType: string;
  scheduledDate: string;
  quantity: number | null;
  unit: string | null;
  instructions: string | null;
  status: string;
  rescheduledTo: string | null;
  isUnplanned: boolean;
  createdById: string | null;
  createdByName: string;
  applications: SerializedCropApplication[];
  createdAt: string;
  updatedAt: string;
}

const ACTIVITY_TYPE_MAP: Record<
  string,
  (typeof ACTIVITY_TYPE_OPTIONS)[number]
> = Object.fromEntries(ACTIVITY_TYPE_OPTIONS.map((opt) => [opt.value, opt]));

export function getActivityTypeMeta(activityType: string) {
  return (
    ACTIVITY_TYPE_MAP[activityType] ?? {
      value: activityType as ActivityType,
      label: activityType,
      badgeClass:
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    }
  );
}

export function formatQuantityUnit(
  quantity: number | null | undefined,
  unit: string | null | undefined
): string {
  if (quantity === null || quantity === undefined || !Number.isFinite(quantity)) {
    return "—";
  }
  return unit ? `${quantity} ${unit}` : String(quantity);
}

export function isScheduleOverdue(
  schedule: Pick<SerializedCropSchedule, "status" | "scheduledDate">
): boolean {
  if (schedule.status !== "PENDING" && schedule.status !== "RESCHEDULED") {
    return false;
  }
  const scheduledDay = schedule.scheduledDate.slice(0, 10);
  const todayDay = new Date().toISOString().slice(0, 10);
  return scheduledDay < todayDay;
}
