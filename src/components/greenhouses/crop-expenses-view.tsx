"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  PieChart,
  Receipt,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildCycleMonthOptions,
  buildMonthBuckets,
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  resolveDefaultSelectedMonth,
} from "@/lib/crop-routine-constants";
import {
  computeExpenseSummary,
  getExpenseCategoryMeta,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import {
  computeSalesSummary,
  formatLkr,
  roundCurrency,
  type SerializedSale,
} from "@/lib/sales-constants";
import { ExpenseStatementPrintDocument } from "@/components/reports/expense-statement-print-document";
import {
  ExportPdfPopover,
  triggerPrintAfterRender,
} from "@/components/reports/export-pdf-popover";
import { ExpenseDrawer } from "./expense-drawer";
import { ExpenseLedger } from "./expense-ledger";
import { MonthFilterStrip } from "./month-filter-strip";

interface CropExpensesViewProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDate: string;
  greenhouseCode: string;
  greenhouseName: string;
  preparedByText: string;
  expenses: readonly SerializedExpense[];
  sales: readonly SerializedSale[];
  controlledMonth?: string;
  onControlledMonthChange?: (month: string) => void;
  onExpenseCreated: (expense: SerializedExpense) => void;
  onExpenseUpdated: (expense: SerializedExpense) => void;
  onExpenseDeleted: (expense: SerializedExpense) => void;
}

export function CropExpensesView({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDate,
  greenhouseCode,
  greenhouseName,
  preparedByText,
  expenses,
  sales,
  controlledMonth,
  onControlledMonthChange,
  onExpenseCreated,
  onExpenseUpdated,
  onExpenseDeleted,
}: CropExpensesViewProps) {
  const router = useRouter();
  const isCompleted = cycleStatus === "COMPLETED";
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);
  const defaultSelectedMonth = useMemo(
    () =>
      resolveDefaultSelectedMonth({
        isCompleted,
        currentMonth,
        dateStrings: [
          ...expenses.map((e) => e.expenseDate),
          ...sales.map((s) => s.saleDate),
        ],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [uncontrolledMonth, setUncontrolledMonth] =
    useState<string>(defaultSelectedMonth);
  const selectedMonth = controlledMonth ?? uncontrolledMonth;
  const setSelectedMonth = onControlledMonthChange ?? setUncontrolledMonth;
  const [exportPeriod, setExportPeriod] =
    useState<string>(controlledMonth ?? defaultSelectedMonth);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<SerializedExpense | null>(null);

  const availableMonths = useMemo(
    () =>
      buildCycleMonthOptions(plantingDate, [
        ...expenses.map((e) => e.expenseDate),
        ...sales.map((s) => s.saleDate),
      ]),
    [plantingDate, expenses, sales]
  );

  const monthBuckets = useMemo(
    () =>
      buildMonthBuckets(
        expenses.map((e) => e.expenseDate),
        sales.map((s) => s.saleDate)
      ),
    [expenses, sales]
  );

  const filteredExpenses = useMemo(() => {
    if (selectedMonth === "ALL") return expenses;
    return expenses.filter(
      (item) => item.expenseDate.slice(0, 7) === selectedMonth
    );
  }, [expenses, selectedMonth]);

  const filteredSales = useMemo(() => {
    if (selectedMonth === "ALL") return sales;
    return sales.filter((item) => item.saleDate.slice(0, 7) === selectedMonth);
  }, [sales, selectedMonth]);

  const summary = useMemo(
    () => computeExpenseSummary(filteredExpenses, todayStr),
    [filteredExpenses, todayStr]
  );

  const totalNetRevenue = useMemo(
    () => computeSalesSummary(filteredSales).totalNetRevenue,
    [filteredSales]
  );

  const topCategoryMeta = summary.topCategory
    ? getExpenseCategoryMeta(summary.topCategory.category, "CROP_CYCLE")
    : null;

  const netProfitLoss = useMemo(
    () => roundCurrency(totalNetRevenue - summary.totalAmount),
    [totalNetRevenue, summary.totalAmount]
  );

  const isProfitable = netProfitLoss >= 0;
  const activeScopeLabel =
    selectedMonth === "ALL"
      ? "All Cycle Months"
      : formatMonthHeading(selectedMonth);

  const printExpenses = useMemo(() => {
    if (exportPeriod === "ALL") return expenses;
    return expenses.filter(
      (item) => item.expenseDate.slice(0, 7) === exportPeriod
    );
  }, [expenses, exportPeriod]);

  const printNetRevenue = useMemo(() => {
    const matchingSales =
      exportPeriod === "ALL"
        ? sales
        : sales.filter((item) => item.saleDate.slice(0, 7) === exportPeriod);
    return computeSalesSummary(matchingSales).totalNetRevenue;
  }, [sales, exportPeriod]);

  const printPeriodLabel =
    exportPeriod === "ALL"
      ? "All Cycle Months (Full Cycle)"
      : `${formatMonthHeading(exportPeriod)} (${exportPeriod})`;

  function handleOpenCreate() {
    setEditingExpense(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(record: SerializedExpense) {
    setEditingExpense(record);
    setDrawerOpen(true);
  }

  function handleSaved(expense: SerializedExpense, mode: "create" | "edit") {
    if (mode === "edit") {
      onExpenseUpdated(expense);
    } else {
      onExpenseCreated(expense);
    }
    setDrawerOpen(false);
    setEditingExpense(null);
    toast.success(mode === "edit" ? "Expense Updated" : "Expense Recorded", {
      description: `${expense.expenseCode} · ${getExpenseCategoryMeta(expense.category, "CROP_CYCLE").label} (${formatLkr(expense.amount)})`,
    });
    router.refresh();
  }

  async function handleDelete(record: SerializedExpense) {
    try {
      const response = await fetch(`/api/expenses/${record.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        deletedId?: string;
      };

      if (!response.ok) {
        toast.error("Could Not Delete Expense", {
          description: data.error || "Unable to remove expense record.",
        });
        return;
      }

      onExpenseDeleted(record);
      toast.success("Expense Deleted", {
        description: `${record.expenseCode} (${formatLkr(record.amount)}) removed from ${cycleCode}.`,
      });
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete expense record.",
      });
    }
  }

  return (
    <>
      <div className="space-y-4 print:hidden">
      {/* Cycle Month Filter Switcher (All Months vs YYYY-MM) */}
      <section
        aria-label="Crop cycle expense timeframe filter"
        className="rounded-2xl border border-white/70 bg-white/85 p-3.5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <MonthFilterStrip
              selectedMonth={selectedMonth}
              totalCount={expenses.length}
              months={monthBuckets}
              onSelectMonth={setSelectedMonth}
              ariaLabel="Filter crop cycle expenses and margin by month"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Calendar
              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              {activeScopeLabel}
            </span>
          </div>
        </div>
      </section>

      {/* 4-Card Frosted Glass KPI Strip */}
      <section
        aria-label="Crop cycle expense and margin KPIs"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {selectedMonth === "ALL"
                ? "Total Cycle Expenses"
                : "Monthly Cycle Expenses"}
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl tabular-nums">
            {formatLkr(summary.totalAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.expenseCount}{" "}
            {summary.expenseCount === 1 ? "entry" : "entries"} ·{" "}
            {activeScopeLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top Spend Category
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <PieChart className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          {summary.topCategory && topCategoryMeta ? (
            <>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${topCategoryMeta.badgeClass}`}
                >
                  {topCategoryMeta.label}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                  {summary.topCategory.sharePercent}%
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatLkr(summary.topCategory.totalAmount)} ·{" "}
                {summary.topCategory.count}{" "}
                {summary.topCategory.count === 1 ? "item" : "items"}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-lg font-bold text-slate-400 dark:text-slate-500">
                No expenses yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                No costs recorded in {activeScopeLabel}
              </p>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {selectedMonth === "ALL"
                ? "Cycle Net Revenue"
                : "Monthly Net Revenue"}
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl tabular-nums">
            {formatLkr(totalNetRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {filteredSales.length}{" "}
            {filteredSales.length === 1 ? "sale" : "sales"} · {activeScopeLabel}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 backdrop-blur-xl dark:shadow-none ${
            isProfitable
              ? "border-emerald-300/80 bg-emerald-50/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.12)] dark:border-emerald-700/70 dark:bg-emerald-950/45"
              : "border-rose-300/80 bg-rose-50/90 shadow-[0_8px_24px_-4px_rgba(190,18,60,0.12)] dark:border-rose-700/70 dark:bg-rose-950/45"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${
                isProfitable
                  ? "text-emerald-800 dark:text-emerald-300"
                  : "text-rose-800 dark:text-rose-300"
              }`}
            >
              Net Profit / Loss
            </span>
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-2xs ${
                isProfitable ? "bg-emerald-600" : "bg-rose-600"
              }`}
            >
              {isProfitable ? (
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </div>
          <p
            className={`mt-2 text-xl font-extrabold tracking-tight sm:text-2xl tabular-nums ${
              isProfitable
                ? "text-emerald-800 dark:text-emerald-300"
                : "text-rose-800 dark:text-rose-300"
            }`}
          >
            {netProfitLoss < 0
              ? `-${formatLkr(Math.abs(netProfitLoss))}`
              : formatLkr(netProfitLoss)}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              isProfitable
                ? "text-emerald-800/80 dark:text-emerald-300/80"
                : "text-rose-800/80 dark:text-rose-300/80"
            }`}
          >
            {isProfitable
              ? `Operating surplus (${activeScopeLabel})`
              : `Expenses exceed sales (${activeScopeLabel})`}
          </p>
        </div>
      </section>

      <ExpenseLedger
        scope="CROP_CYCLE"
        cycleCode={cycleCode}
        filterResetKey={selectedMonth}
        expenses={filteredExpenses}
        readOnly={isCompleted}
        headerTitle={
          selectedMonth === "ALL"
            ? "Crop Cycle Expense Ledger"
            : `Crop Cycle Expense Ledger · ${activeScopeLabel}`
        }
        headerSubtitle={`Direct input, labor, and logistics costs for ${cropName} (${cycleCode})`}
        addButtonLabel="+ Record Expense"
        emptyTitle={
          selectedMonth === "ALL"
            ? "No crop cycle expenses recorded yet"
            : `No crop cycle expenses in ${activeScopeLabel}`
        }
        emptyDescription={
          selectedMonth === "ALL"
            ? `Log seeds, fertilizers, plant protection, nutrients, labor, and transport costs for ${cropName} (${cycleCode}) to monitor live cycle profit margins.`
            : "Switch back to All Cycle Months, select a different month, or record a new expense."
        }
        emptyCtaLabel="Record First Expense"
        extraHeaderActions={
          <ExportPdfPopover
            moduleLabel="Crop Cycle Expenses"
            monthOptions={availableMonths}
            defaultPeriod={selectedMonth}
            onExport={(period) => {
              setExportPeriod(period);
              triggerPrintAfterRender();
            }}
          />
        }
        onAdd={handleOpenCreate}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      <ExpenseDrawer
        open={drawerOpen}
        scope="CROP_CYCLE"
        targetId={cycleId}
        eyebrowContext={`${cycleCode} · ${cropName}`}
        editingExpense={editingExpense}
        onClose={() => {
          setDrawerOpen(false);
          setEditingExpense(null);
        }}
        onSaved={handleSaved}
      />
      </div>

      <ExpenseStatementPrintDocument
        scope="CROP_CYCLE"
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        cycleCode={cycleCode}
        cropName={cropName}
        plantingDateIso={plantingDate}
        preparedByText={preparedByText}
        periodLabel={printPeriodLabel}
        refTag={exportPeriod === "ALL" ? "ALL" : exportPeriod}
        expenses={printExpenses}
        periodNetRevenue={printNetRevenue}
      />
    </>
  );
}
