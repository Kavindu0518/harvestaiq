export const CROP_STAGE_VALUES = [
  "SEEDLING",
  "VEGETATIVE",
  "FLOWERING",
  "FRUIT_DEVELOPMENT",
  "HARVESTING",
] as const;

export type CropStage = (typeof CROP_STAGE_VALUES)[number];

export const CROP_STAGE_OPTIONS: readonly {
  value: CropStage;
  stepLabel: string;
  label: string;
  sinhalaLabel: string;
  badgeClass: string;
}[] = [
  {
    value: "SEEDLING",
    stepLabel: "1. Seedling",
    label: "Seedling Stage",
    sinhalaLabel: "බීජ පැළ අවධිය",
    badgeClass:
      "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
  },
  {
    value: "VEGETATIVE",
    stepLabel: "2. Vegetative",
    label: "Vegetative Stage",
    sinhalaLabel: "වර්ධක අවධිය",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    value: "FLOWERING",
    stepLabel: "3. Flowering",
    label: "Flowering Stage",
    sinhalaLabel: "මල් පිපෙන අවධිය",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  },
  {
    value: "FRUIT_DEVELOPMENT",
    stepLabel: "4. Fruit Development",
    label: "Fruit Development Stage",
    sinhalaLabel: "ඵල හටගන්නා අවධිය",
    badgeClass:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800",
  },
  {
    value: "HARVESTING",
    stepLabel: "5. Harvesting",
    label: "Harvesting Stage",
    sinhalaLabel: "අස්වනු නෙළන අවධිය",
    badgeClass:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
  },
];

const CROP_STAGE_META_MAP: Record<
  string,
  (typeof CROP_STAGE_OPTIONS)[number]
> = Object.fromEntries(CROP_STAGE_OPTIONS.map((opt) => [opt.value, opt]));

export function getCropStageMeta(stage: string) {
  return (
    CROP_STAGE_META_MAP[stage] ?? {
      value: stage as CropStage,
      stepLabel: stage,
      label: stage,
      sinhalaLabel: "",
      badgeClass:
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    }
  );
}

export interface SerializedCropProgressImage {
  id: string;
  cropProgressId: string;
  imageUrl: string;
  caption: string | null;
  createdAt: string;
}

export interface SerializedCropProgress {
  id: string;
  cropCycleId: string;
  recordDate: string;
  cropStage: string;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  images: SerializedCropProgressImage[];
  createdAt: string;
  updatedAt: string;
}
