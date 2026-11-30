import type {
  AreaUnit,
  GreenhouseStatus,
  GreenhouseType,
  SerializedGreenhouse,
} from "./greenhouses";

export const SRI_LANKA_PROVINCES = [
  "Central",
  "Eastern",
  "North Central",
  "Northern",
  "North Western",
  "Sabaragamuwa",
  "Southern",
  "Uva",
  "Western",
] as const;

export type SriLankaProvince = (typeof SRI_LANKA_PROVINCES)[number];

export const SRI_LANKA_DISTRICTS_BY_PROVINCE: Record<
  SriLankaProvince,
  readonly string[]
> = {
  Central: ["Kandy", "Matale", "Nuwara Eliya"],
  Eastern: ["Ampara", "Batticaloa", "Trincomalee"],
  "North Central": ["Anuradhapura", "Polonnaruwa"],
  Northern: ["Jaffna", "Kilinochchi", "Mannar", "Mullaitivu", "Vavuniya"],
  "North Western": ["Kurunegala", "Puttalam"],
  Sabaragamuwa: ["Kegalle", "Ratnapura"],
  Southern: ["Galle", "Hambantota", "Matara"],
  Uva: ["Badulla", "Monaragala"],
  Western: ["Colombo", "Gampaha", "Kalutara"],
};

export const ALL_SRI_LANKA_DISTRICTS: readonly string[] = Object.values(
  SRI_LANKA_DISTRICTS_BY_PROVINCE
).flat();

export const COUNTRY_OPTIONS = [
  "Sri Lanka",
  "India",
  "Maldives",
  "Singapore",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Australia",
  "Other",
] as const;

export const GREENHOUSE_TYPE_OPTIONS: readonly {
  value: GreenhouseType;
  label: string;
}[] = [
  { value: "POLYHOUSE", label: "Polyhouse" },
  { value: "NET_HOUSE", label: "Net House" },
  { value: "GLASSHOUSE", label: "Glasshouse" },
  { value: "TUNNEL_GREENHOUSE", label: "Tunnel Greenhouse" },
  { value: "OTHER", label: "Other" },
];

export const GREENHOUSE_STATUS_OPTIONS: readonly {
  value: GreenhouseStatus;
  label: string;
}[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "INACTIVE", label: "Inactive" },
];

export const GREENHOUSE_STATUS_BADGE_CLASSES: Record<string, string> = {
  ACTIVE:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  MAINTENANCE:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  INACTIVE:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

export const AREA_UNIT_OPTIONS: readonly {
  value: AreaUnit;
  label: string;
  shortLabel: string;
  toSqFeet: number;
}[] = [
  {
    value: "SQ_FT",
    label: "Square Feet (sq. ft.)",
    shortLabel: "sq. ft.",
    toSqFeet: 1,
  },
  {
    value: "SQ_M",
    label: "Square Meters (m²)",
    shortLabel: "m²",
    toSqFeet: 10.7639104167,
  },
  {
    value: "ACRES",
    label: "Acres",
    shortLabel: "ac",
    toSqFeet: 43560,
  },
  {
    value: "HECTARES",
    label: "Hectares",
    shortLabel: "ha",
    toSqFeet: 107639.104167,
  },
];

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  GREENHOUSE_TYPE_OPTIONS.map((item) => [item.value, item.label])
);

const AREA_UNIT_MAP: Record<
  string,
  { label: string; shortLabel: string; toSqFeet: number }
> = Object.fromEntries(
  AREA_UNIT_OPTIONS.map((item) => [item.value, item])
);

export function getGreenhouseTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

export function getAreaUnitShortLabel(unit: string | null | undefined): string {
  if (!unit) return "sq. ft.";
  return AREA_UNIT_MAP[unit]?.shortLabel ?? unit;
}

export function convertAreaToSqFeet(
  value: number | null | undefined,
  unit: string | null | undefined
): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  const factor = unit ? (AREA_UNIT_MAP[unit]?.toSqFeet ?? 1) : 1;
  return value * factor;
}

export function getDistrictsForProvince(province: string): readonly string[] {
  if (province in SRI_LANKA_DISTRICTS_BY_PROVINCE) {
    return SRI_LANKA_DISTRICTS_BY_PROVINCE[province as SriLankaProvince];
  }
  return ALL_SRI_LANKA_DISTRICTS;
}

export const AREA_NUMBER_FORMATTER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

export interface GreenhouseKpis {
  total: number;
  active: number;
  maintenanceOrInactive: number;
  totalGrowingAreaSqFt: number;
  growingAreaDisplay: string;
}

export function computeGreenhouseKpis(
  greenhouses: readonly SerializedGreenhouse[]
): GreenhouseKpis {
  let active = 0;
  let maintenanceOrInactive = 0;
  let totalGrowingAreaSqFt = 0;

  for (const gh of greenhouses) {
    if (gh.status === "ACTIVE") {
      active += 1;
    } else if (gh.status === "MAINTENANCE" || gh.status === "INACTIVE") {
      maintenanceOrInactive += 1;
    }
    const rawFootprint = gh.growingArea ?? gh.totalArea;
    totalGrowingAreaSqFt += convertAreaToSqFeet(rawFootprint, gh.areaUnit);
  }

  return {
    total: greenhouses.length,
    active,
    maintenanceOrInactive,
    totalGrowingAreaSqFt,
    growingAreaDisplay: `${AREA_NUMBER_FORMATTER.format(totalGrowingAreaSqFt)} sq. ft.`,
  };
}

export function formatAreaMetric(
  value: number | null | undefined,
  unit: string | null | undefined
): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return `${AREA_NUMBER_FORMATTER.format(value)} ${getAreaUnitShortLabel(unit)}`;
}

export function formatDimensionsFeet(
  length: number | null | undefined,
  width: number | null | undefined
): string | null {
  if (
    length === null ||
    length === undefined ||
    width === null ||
    width === undefined ||
    !Number.isFinite(length) ||
    !Number.isFinite(width)
  ) {
    return null;
  }
  return `${AREA_NUMBER_FORMATTER.format(length)} ft × ${AREA_NUMBER_FORMATTER.format(width)} ft`;
}

export function formatLocationSummary(gh: {
  city: string | null;
  district: string | null;
  province: string | null;
  country: string;
  address: string | null;
}): {
  primary: string;
  secondary: string;
} {
  const parts = [gh.city, gh.district, gh.province].filter(
    (item): item is string => Boolean(item && item.trim().length > 0)
  );
  if (parts.length > 0) {
    return {
      primary: parts.join(", "),
      secondary: gh.country,
    };
  }
  return {
    primary: gh.country,
    secondary: gh.address || "Region unspecified",
  };
}
