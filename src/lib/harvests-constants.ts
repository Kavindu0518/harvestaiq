export const HARVEST_QUALITY_GRADES = [
  "GRADE_A",
  "GRADE_B",
  "GRADE_C",
  "REJECTED",
] as const;

export type HarvestQualityGrade = (typeof HARVEST_QUALITY_GRADES)[number];

export interface HarvestQualityMeta {
  value: HarvestQualityGrade;
  label: string;
  optionLabel: string;
  description: string;
  badgeClass: string;
  selectorActiveClass: string;
}

export const HARVEST_QUALITY_OPTIONS: readonly HarvestQualityMeta[] = [
  {
    value: "GRADE_A",
    label: "Grade A",
    optionLabel: "Grade A (Premium)",
    description: "Top export & retail quality",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    selectorActiveClass:
      "border-emerald-500 bg-emerald-50/95 text-emerald-950 ring-2 ring-emerald-500/25 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100",
  },
  {
    value: "GRADE_B",
    label: "Grade B",
    optionLabel: "Grade B (Standard)",
    description: "Standard wholesale market grade",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    selectorActiveClass:
      "border-sky-500 bg-sky-50/95 text-sky-950 ring-2 ring-sky-500/25 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-100",
  },
  {
    value: "GRADE_C",
    label: "Grade C",
    optionLabel: "Grade C (Economy)",
    description: "Secondary or processing grade",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    selectorActiveClass:
      "border-amber-500 bg-amber-50/95 text-amber-950 ring-2 ring-amber-500/25 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100",
  },
  {
    value: "REJECTED",
    label: "Rejected",
    optionLabel: "Rejected / Cull",
    description: "Spoiled, damaged, or unmarketable",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    selectorActiveClass:
      "border-rose-500 bg-rose-50/95 text-rose-950 ring-2 ring-rose-500/25 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-100",
  },
];

const QUALITY_META_MAP: Record<string, HarvestQualityMeta> = Object.fromEntries(
  HARVEST_QUALITY_OPTIONS.map((opt) => [opt.value, opt])
);

export function getHarvestQualityMeta(grade: string): HarvestQualityMeta {
  return QUALITY_META_MAP[grade] ?? HARVEST_QUALITY_OPTIONS[0];
}

export const DISPOSAL_REASONS = [
  "SPOILAGE",
  "GIFTED",
  "HOME_CONSUMPTION",
  "QUALITY_REJECT",
  "OTHER",
] as const;

export type DisposalReason = (typeof DISPOSAL_REASONS)[number];

export interface DisposalReasonMeta {
  value: DisposalReason;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  selectorActiveClass: string;
}

export const DISPOSAL_REASON_OPTIONS: readonly DisposalReasonMeta[] = [
  {
    value: "SPOILAGE",
    label: "Spoilage / Damaged",
    shortLabel: "Spoilage",
    description: "Post-harvest rot, bruising, or moisture damage",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    selectorActiveClass:
      "border-rose-500 bg-rose-50/95 text-rose-950 ring-2 ring-rose-500/25 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-100",
  },
  {
    value: "GIFTED",
    label: "Gifted to Friends / Neighbors",
    shortLabel: "Gifted",
    description: "Complimentary distribution or community samples",
    badgeClass:
      "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300",
    selectorActiveClass:
      "border-purple-500 bg-purple-50/95 text-purple-950 ring-2 ring-purple-500/25 dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-100",
  },
  {
    value: "HOME_CONSUMPTION",
    label: "Home / Staff Consumption",
    shortLabel: "Home / Staff",
    description: "Internal household or farm team use",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    selectorActiveClass:
      "border-sky-500 bg-sky-50/95 text-sky-950 ring-2 ring-sky-500/25 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-100",
  },
  {
    value: "QUALITY_REJECT",
    label: "Quality Rejection",
    shortLabel: "Quality Reject",
    description: "Did not pass buyer sorting or grading inspection",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    selectorActiveClass:
      "border-amber-500 bg-amber-50/95 text-amber-950 ring-2 ring-amber-500/25 dark:border-amber-500 dark:bg-amber-950/60 dark:text-amber-100",
  },
  {
    value: "OTHER",
    label: "Other",
    shortLabel: "Other",
    description: "Any other non-sale stock reduction",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    selectorActiveClass:
      "border-slate-500 bg-slate-100 text-slate-900 ring-2 ring-slate-500/25 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100",
  },
];

const DISPOSAL_REASON_MAP: Record<string, DisposalReasonMeta> =
  Object.fromEntries(DISPOSAL_REASON_OPTIONS.map((opt) => [opt.value, opt]));

export function getDisposalReasonMeta(reason: string): DisposalReasonMeta {
  return DISPOSAL_REASON_MAP[reason] ?? DISPOSAL_REASON_OPTIONS[4];
}

export interface SerializedHarvestDisposal {
  id: string;
  disposalCode: string;
  cropCycleId: string;
  harvestId: string;
  harvest: {
    id: string;
    harvestCode: string;
    harvestDate: string;
    qualityGrade: string;
    cropName: string;
  };
  disposalDate: string;
  quantity: number;
  reason: string;
  recipientOrNote: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedHarvest {
  id: string;
  harvestCode: string;
  cropCycleId: string;
  harvestDate: string;
  cropName: string;
  harvestQuantity: number;
  soldQuantity: number;
  disposedQuantity: number;
  remainingQuantity: number;
  qualityGrade: string;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface HarvestSummary {
  totalQuantityKg: number;
  gradeAKg: number;
  gradeAPercent: number;
  harvestCount: number;
  totalDisposedKg: number;
  availableForSaleKg: number;
}

export function roundHarvestKg(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatHarvestKg(value: number): string {
  return roundHarvestKg(value).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function computeHarvestSummary(
  records: readonly SerializedHarvest[]
): HarvestSummary {
  let total = 0;
  let gradeA = 0;
  let disposed = 0;
  let available = 0;

  for (const item of records) {
    const qty = Number.isFinite(item.harvestQuantity)
      ? item.harvestQuantity
      : 0;
    const disp = Number.isFinite(item.disposedQuantity)
      ? Math.max(0, item.disposedQuantity)
      : 0;
    const rem = Number.isFinite(item.remainingQuantity)
      ? Math.max(0, item.remainingQuantity)
      : qty;
    total += qty;
    disposed += disp;
    if (item.qualityGrade === "GRADE_A") {
      gradeA += qty;
    }
    if (item.qualityGrade !== "REJECTED") {
      available += rem;
    }
  }

  const totalQuantityKg = roundHarvestKg(total);
  const gradeAKg = roundHarvestKg(gradeA);
  const totalDisposedKg = roundHarvestKg(disposed);
  const availableForSaleKg = roundHarvestKg(available);
  const gradeAPercent =
    totalQuantityKg > 0
      ? Math.round((gradeAKg / totalQuantityKg) * 1000) / 10
      : 0;

  return {
    totalQuantityKg,
    gradeAKg,
    gradeAPercent,
    harvestCount: records.length,
    totalDisposedKg,
    availableForSaleKg,
  };
}
