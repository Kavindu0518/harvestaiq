import type { SerializedGreenhouse } from "./greenhouses";

export const GROWING_SYSTEM_VALUES = [
  "SOIL_BASED",
  "HYDROPONICS",
  "NFT_SYSTEM",
  "DUTCH_BUCKET",
  "COCOPEAT_BASED",
  "VERTICAL_FARMING",
  "OTHER",
] as const;

export type GrowingSystem = (typeof GROWING_SYSTEM_VALUES)[number];

export const GROWING_SYSTEM_OPTIONS: readonly {
  value: GrowingSystem;
  label: string;
  description: string;
}[] = [
  {
    value: "SOIL_BASED",
    label: "Soil-Based",
    description: "Raised beds or direct-soil cultivation with drip/fertigation.",
  },
  {
    value: "HYDROPONICS",
    label: "Hydroponics",
    description: "Soilless recirculating or deep-water nutrient cultivation.",
  },
  {
    value: "NFT_SYSTEM",
    label: "NFT System",
    description: "Nutrient Film Technique channels for leafy greens & herbs.",
  },
  {
    value: "DUTCH_BUCKET",
    label: "Dutch Bucket System",
    description: "Individual drip-fed buckets ideal for vine crops & tomatoes.",
  },
  {
    value: "COCOPEAT_BASED",
    label: "Cocopeat-Based",
    description: "Coco coir grow bags or slabs with precision drip feeding.",
  },
  {
    value: "VERTICAL_FARMING",
    label: "Vertical Farming",
    description: "Multi-tier stacked towers or racks maximizing canopy area.",
  },
  {
    value: "OTHER",
    label: "Other",
    description: "Specify a custom or hybrid growing configuration.",
  },
];

export const FACILITY_TYPE_VALUES = [
  "DRIP_IRRIGATION",
  "SPRINKLER",
  "FERTIGATION",
  "WATER_TANK",
  "WATER_PUMP",
  "VENTILATION_FANS",
  "COOLING_SYSTEM",
  "TEMP_SENSORS",
  "HUMIDITY_SENSORS",
  "LIGHTING_SYSTEM",
  "SHADE_NET",
  "OTHER",
] as const;

export type FacilityType = (typeof FACILITY_TYPE_VALUES)[number];

export const FACILITY_OPTIONS: readonly {
  value: FacilityType;
  label: string;
  category: "Irrigation & Water" | "Climate & Sensors" | "Structure";
}[] = [
  {
    value: "DRIP_IRRIGATION",
    label: "Drip Irrigation System",
    category: "Irrigation & Water",
  },
  {
    value: "SPRINKLER",
    label: "Sprinkler System",
    category: "Irrigation & Water",
  },
  {
    value: "FERTIGATION",
    label: "Fertigation System",
    category: "Irrigation & Water",
  },
  {
    value: "WATER_TANK",
    label: "Water Storage Tank",
    category: "Irrigation & Water",
  },
  {
    value: "WATER_PUMP",
    label: "Water Pump",
    category: "Irrigation & Water",
  },
  {
    value: "VENTILATION_FANS",
    label: "Ventilation Fans",
    category: "Climate & Sensors",
  },
  {
    value: "COOLING_SYSTEM",
    label: "Cooling System",
    category: "Climate & Sensors",
  },
  {
    value: "TEMP_SENSORS",
    label: "Temperature Sensors",
    category: "Climate & Sensors",
  },
  {
    value: "HUMIDITY_SENSORS",
    label: "Humidity Sensors",
    category: "Climate & Sensors",
  },
  {
    value: "LIGHTING_SYSTEM",
    label: "Lighting System",
    category: "Structure",
  },
  {
    value: "SHADE_NET",
    label: "Shade Net",
    category: "Structure",
  },
  {
    value: "OTHER",
    label: "Other",
    category: "Structure",
  },
];

export const CROP_CYCLE_STATUSES = ["ACTIVE", "COMPLETED"] as const;
export type CropCycleStatus = (typeof CROP_CYCLE_STATUSES)[number];

export const COMPLETION_REASON_VALUES = [
  "HARVEST_COMPLETED",
  "EARLY_TERMINATION",
  "DISEASE_WEATHER_LOSS",
  "OTHER",
] as const;

export type CompletionReason = (typeof COMPLETION_REASON_VALUES)[number];

export const COMPLETION_REASON_OPTIONS: readonly {
  value: CompletionReason;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    value: "HARVEST_COMPLETED",
    label: "Harvest Cycle Completed",
    description:
      "Normal crop lifecycle completed through final harvest & stock settlement.",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  {
    value: "EARLY_TERMINATION",
    label: "Early Termination",
    description:
      "Cycle closed ahead of planned end date due to crop rotation or commercial decision.",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  {
    value: "DISEASE_WEATHER_LOSS",
    label: "Disease / Weather Loss",
    description:
      "Cultivation ended early following pest pressure, blight, or climate damage.",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
  {
    value: "OTHER",
    label: "Other",
    description: "Closed for another documented agronomic or operational reason.",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
];

export function getCompletionReasonMeta(reason?: string | null) {
  return (
    COMPLETION_REASON_OPTIONS.find((opt) => opt.value === reason) ?? {
      value: "OTHER" as CompletionReason,
      label: reason || "Completed",
      description: "Cycle closed and archived.",
      badgeClass:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    }
  );
}

export interface CycleCompletionSnapshot {
  totalDays: number;
  totalHarvestedKg: number;
  totalSoldKg: number;
  totalDisposedKg: number;
  unsoldStockKg: number;
  harvestCount: number;
  disposalCount: number;
  salesCount: number;
  expenseCount: number;
  grossSales: number;
  sellerCommission: number;
  netRevenue: number;
  totalDirectExpenses: number;
  netProfitLoss: number;
  profitMarginPct: number | null;
  routineCompletedDays: number;
  routineSubstitutedDays: number;
  routineSkippedDays: number;
  routineTotalEvaluatedDays: number;
  routineCompletionRatePct: number;
  progressCount: number;
}

export interface CycleListFinancialSummary {
  totalHarvestedKg: number;
  netRevenue: number;
  totalDirectExpenses: number;
  netProfitLoss: number;
}

export const CROP_CYCLE_STATUS_BADGE_CLASSES: Record<string, string> = {
  ACTIVE:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  COMPLETED:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

export interface SerializedCropFacility {
  id: string;
  cropCycleId: string;
  facilityType: string;
  customName: string | null;
  notes: string | null;
  createdAt: string;
}

export interface SerializedCropCycle {
  id: string;
  cycleCode: string;
  greenhouseId: string;
  cropName: string;
  cropVariety: string | null;
  cropImageUrl: string | null;
  plantingDate: string;
  expectedHarvestDate: string | null;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  description: string | null;
  growingSystem: string;
  otherGrowingSystem: string | null;
  status: string;
  completedAt: string | null;
  completionReason: string | null;
  closingNotes: string | null;
  completedById: string | null;
  completedByName: string | null;
  finalCropStatus: string | null;
  finalNotes: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  facilities: SerializedCropFacility[];
  financialSummary?: CycleListFinancialSummary;
}

export interface SerializedCropCycleWithGreenhouse extends SerializedCropCycle {
  greenhouse: SerializedGreenhouse;
}

const GROWING_SYSTEM_LABEL_MAP: Record<string, string> = Object.fromEntries(
  GROWING_SYSTEM_OPTIONS.map((opt) => [opt.value, opt.label])
);

const FACILITY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  FACILITY_OPTIONS.map((opt) => [opt.value, opt.label])
);

export function getGrowingSystemLabel(
  system: string,
  otherName?: string | null
): string {
  if (system === "OTHER" && otherName && otherName.trim().length > 0) {
    return otherName.trim();
  }
  return GROWING_SYSTEM_LABEL_MAP[system] ?? system;
}

export function getFacilityLabel(
  facilityType: string,
  customName?: string | null
): string {
  if (
    facilityType === "OTHER" &&
    customName &&
    customName.trim().length > 0
  ) {
    return customName.trim();
  }
  return FACILITY_LABEL_MAP[facilityType] ?? facilityType;
}

const CYCLE_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatCycleDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return CYCLE_DATE_FORMATTER.format(date);
}
