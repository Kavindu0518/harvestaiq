import { roundCurrency } from "./sales-constants";

export const EXPENSE_SCOPES = ["CROP_CYCLE", "GREENHOUSE_GENERAL"] as const;
export type ExpenseScope = (typeof EXPENSE_SCOPES)[number];

export const CROP_CYCLE_EXPENSE_CATEGORIES = [
  "SEEDS_PLANTS",
  "FERTILIZER",
  "INSECTICIDE",
  "FUNGICIDE",
  "NUTRIENTS",
  "LABOR",
  "PACKAGING_TRANSPORT",
  "OTHER",
] as const;
export type CropCycleExpenseCategory =
  (typeof CROP_CYCLE_EXPENSE_CATEGORIES)[number];

export const GREENHOUSE_EXPENSE_CATEGORIES = [
  "ELECTRICITY",
  "WATER",
  "MAINTENANCE",
  "EQUIPMENT",
  "GENERAL_LABOR",
  "OTHER",
] as const;
export type GreenhouseExpenseCategory =
  (typeof GREENHOUSE_EXPENSE_CATEGORIES)[number];

export const EXPENSE_PAYMENT_METHODS = [
  "CASH",
  "BANK_TRANSFER",
  "CARD",
  "CREDIT",
  "OTHER",
] as const;
export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export interface ExpenseCategoryMeta {
  value: string;
  label: string;
  shortLabel: string;
  badgeClass: string;
  barClass: string;
}

export const CROP_CYCLE_CATEGORY_META: Record<
  CropCycleExpenseCategory,
  ExpenseCategoryMeta
> = {
  SEEDS_PLANTS: {
    value: "SEEDS_PLANTS",
    label: "Seeds / Plants",
    shortLabel: "Seeds/Plants",
    badgeClass:
      "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
    barClass: "bg-teal-500",
  },
  FERTILIZER: {
    value: "FERTILIZER",
    label: "Fertilizer",
    shortLabel: "Fertilizer",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    barClass: "bg-emerald-500",
  },
  INSECTICIDE: {
    value: "INSECTICIDE",
    label: "Insecticide",
    shortLabel: "Insecticide",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    barClass: "bg-rose-500",
  },
  FUNGICIDE: {
    value: "FUNGICIDE",
    label: "Fungicide",
    shortLabel: "Fungicide",
    badgeClass:
      "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-800 dark:bg-purple-950/70 dark:text-purple-300",
    barClass: "bg-purple-500",
  },
  NUTRIENTS: {
    value: "NUTRIENTS",
    label: "Nutrients",
    shortLabel: "Nutrients",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    barClass: "bg-sky-500",
  },
  LABOR: {
    value: "LABOR",
    label: "Labor",
    shortLabel: "Labor",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300",
    barClass: "bg-indigo-500",
  },
  PACKAGING_TRANSPORT: {
    value: "PACKAGING_TRANSPORT",
    label: "Packaging / Transport",
    shortLabel: "Packaging/Transport",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    barClass: "bg-amber-500",
  },
  OTHER: {
    value: "OTHER",
    label: "Other",
    shortLabel: "Other",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    barClass: "bg-slate-500",
  },
};

export const GREENHOUSE_CATEGORY_META: Record<
  GreenhouseExpenseCategory,
  ExpenseCategoryMeta
> = {
  ELECTRICITY: {
    value: "ELECTRICITY",
    label: "Electricity",
    shortLabel: "Electricity",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    barClass: "bg-amber-500",
  },
  WATER: {
    value: "WATER",
    label: "Water",
    shortLabel: "Water",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    barClass: "bg-sky-500",
  },
  MAINTENANCE: {
    value: "MAINTENANCE",
    label: "Maintenance",
    shortLabel: "Maintenance",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    barClass: "bg-rose-500",
  },
  EQUIPMENT: {
    value: "EQUIPMENT",
    label: "Equipment",
    shortLabel: "Equipment",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300",
    barClass: "bg-indigo-500",
  },
  GENERAL_LABOR: {
    value: "GENERAL_LABOR",
    label: "General Labor",
    shortLabel: "General Labor",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    barClass: "bg-emerald-500",
  },
  OTHER: {
    value: "OTHER",
    label: "Other",
    shortLabel: "Other",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    barClass: "bg-slate-500",
  },
};

export const PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  CREDIT: "Credit",
  OTHER: "Other",
};

export function getExpenseCategoryMeta(
  category: string,
  scope: ExpenseScope
): ExpenseCategoryMeta {
  const map: Record<string, ExpenseCategoryMeta> =
    scope === "CROP_CYCLE"
      ? CROP_CYCLE_CATEGORY_META
      : GREENHOUSE_CATEGORY_META;

  return (
    map[category] ?? {
      value: category,
      label: category,
      shortLabel: category,
      badgeClass:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
      barClass: "bg-slate-500",
    }
  );
}

export function getPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "—";
  return PAYMENT_METHOD_LABELS[method as ExpensePaymentMethod] ?? method;
}

export interface SerializedExpense {
  id: string;
  expenseCode: string;
  scope: ExpenseScope;
  greenhouseId: string;
  cropCycleId: string | null;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  vendorOrPayee: string | null;
  paymentMethod: string | null;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryBreakdownItem {
  category: string;
  totalAmount: number;
  count: number;
  sharePercent: number;
}

export interface ExpenseSummary {
  totalAmount: number;
  expenseCount: number;
  thisMonthAmount: number;
  topCategory: CategoryBreakdownItem | null;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function computeExpenseSummary(
  expenses: readonly SerializedExpense[],
  colomboToday?: string
): ExpenseSummary {
  const activeMonth = colomboToday ? colomboToday.slice(0, 7) : null;
  const byCategory = new Map<string, { totalAmount: number; count: number }>();

  let totalAmount = 0;
  let thisMonthAmount = 0;

  for (const item of expenses) {
    const amt = Number.isFinite(item.amount) ? item.amount : 0;
    totalAmount += amt;

    if (activeMonth && item.expenseDate.slice(0, 7) === activeMonth) {
      thisMonthAmount += amt;
    }

    const current = byCategory.get(item.category) ?? {
      totalAmount: 0,
      count: 0,
    };
    current.totalAmount += amt;
    current.count += 1;
    byCategory.set(item.category, current);
  }

  const roundedTotal = roundCurrency(totalAmount);
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
    byCategory.entries()
  )
    .map(([category, stats]) => {
      const catTotal = roundCurrency(stats.totalAmount);
      const sharePercent =
        roundedTotal > 0
          ? Math.round(((catTotal / roundedTotal) * 100 + Number.EPSILON) * 10) /
            10
          : 0;
      return {
        category,
        totalAmount: catTotal,
        count: stats.count,
        sharePercent,
      };
    })
    .sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    totalAmount: roundedTotal,
    expenseCount: expenses.length,
    thisMonthAmount: roundCurrency(thisMonthAmount),
    topCategory: categoryBreakdown[0] ?? null,
    categoryBreakdown,
  };
}
