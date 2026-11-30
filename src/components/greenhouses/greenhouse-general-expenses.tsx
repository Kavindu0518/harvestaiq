"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  ListChecks,
  PieChart,
  Printer,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";
import {
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  shiftMonth,
} from "@/lib/crop-routine-constants";
import { triggerCsvDownload, type CsvCellValue } from "@/lib/csv-export";
import {
  computeExpenseSummary,
  getExpenseCategoryMeta,
  getPaymentMethodLabel,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import { formatLkr } from "@/lib/sales-constants";
import { ExpenseStatementPrintDocument } from "@/components/reports/expense-statement-print-document";
import { ExpenseDrawer } from "./expense-drawer";
import { ExpenseLedger } from "./expense-ledger";

interface GreenhouseGeneralExpensesProps {
  greenhouseId: string;
  greenhouseCode: string;
  greenhouseName: string;
  initialExpenses: readonly SerializedExpense[];
  onExpensesChanged?: () => void;
}

type TimeframeMode = "MONTH" | "ALL_TIME";

function sortExpensesDescending(
  items: readonly SerializedExpense[]
): SerializedExpense[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function GreenhouseGeneralExpenses({
  greenhouseId,
  greenhouseCode,
  greenhouseName,
  initialExpenses,
  onExpensesChanged,
}: GreenhouseGeneralExpensesProps) {
  const router = useRouter();
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const currentMonth = useMemo(() => getColomboCurrentMonth(), []);

  const [expenses, setExpenses] = useState<SerializedExpense[]>(() =>
    sortExpensesDescending(initialExpenses)
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [timeframeMode, setTimeframeMode] = useState<TimeframeMode>("MONTH");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<SerializedExpense | null>(null);

  const selectedMonthExpenses = useMemo(
    () =>
      expenses.filter((item) => item.expenseDate.slice(0, 7) === selectedMonth),
    [expenses, selectedMonth]
  );

  const activeExpenses =
    timeframeMode === "MONTH" ? selectedMonthExpenses : expenses;

  const selectedMonthSummary = useMemo(
    () => computeExpenseSummary(selectedMonthExpenses, todayStr),
    [selectedMonthExpenses, todayStr]
  );

  const allTimeSummary = useMemo(
    () => computeExpenseSummary(expenses, todayStr),
    [expenses, todayStr]
  );

  const activeSummary =
    timeframeMode === "MONTH" ? selectedMonthSummary : allTimeSummary;

  const topCategoryMeta = activeSummary.topCategory
    ? getExpenseCategoryMeta(
        activeSummary.topCategory.category,
        "GREENHOUSE_GENERAL"
      )
    : null;

  const selectedMonthHeading = useMemo(
    () => formatMonthHeading(selectedMonth),
    [selectedMonth]
  );

  function handleOpenCreate() {
    setEditingExpense(null);
    setDrawerOpen(true);
  }

  function handleOpenEdit(record: SerializedExpense) {
    setEditingExpense(record);
    setDrawerOpen(true);
  }

  function handleSaved(expense: SerializedExpense, mode: "create" | "edit") {
    setExpenses((prev) =>
      sortExpensesDescending([
        expense,
        ...prev.filter((item) => item.id !== expense.id),
      ])
    );
    setDrawerOpen(false);
    setEditingExpense(null);
    toast.success(
      mode === "edit" ? "General Expense Updated" : "General Expense Recorded",
      {
        description: `${expense.expenseCode} · ${getExpenseCategoryMeta(expense.category, "GREENHOUSE_GENERAL").label} (${formatLkr(expense.amount)})`,
      }
    );
    onExpensesChanged?.();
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

      setExpenses((prev) => prev.filter((item) => item.id !== record.id));
      toast.success("General Expense Deleted", {
        description: `${record.expenseCode} (${formatLkr(record.amount)}) removed from ${greenhouseCode}.`,
      });
      onExpensesChanged?.();
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete general expense record.",
      });
    }
  }

  function handleExportCsv() {
    const scopeLabel =
      timeframeMode === "MONTH"
        ? selectedMonthHeading
        : "All-Time Greenhouse Total";
    const fileTag = timeframeMode === "MONTH" ? selectedMonth : "All-Time";

    const rows: CsvCellValue[][] = [
      ["HarvestAIQ — General & Overhead Expenses Report"],
      ["Greenhouse Code", greenhouseCode, "Greenhouse Name", greenhouseName],
      ["Timeframe", scopeLabel, "Export Date", todayStr],
      ["Total Overhead (LKR)", activeSummary.totalAmount.toFixed(2)],
      ["Recorded Entries", activeSummary.expenseCount],
      [],
      [
        "Expense ID",
        "Date",
        "Category",
        "Description",
        "Vendor / Payee",
        "Payment Method",
        "Amount (LKR)",
        "Recorded By",
        "Notes",
      ],
      ...activeExpenses.map((item) => [
        item.expenseCode,
        item.expenseDate.slice(0, 10),
        getExpenseCategoryMeta(item.category, "GREENHOUSE_GENERAL").label,
        item.description,
        item.vendorOrPayee ?? "",
        getPaymentMethodLabel(item.paymentMethod),
        item.amount.toFixed(2),
        item.recordedByName,
        item.notes ?? "",
      ]),
    ];

    triggerCsvDownload(
      `HarvestAIQ_${greenhouseCode}_General_Expenses_${fileTag}.csv`,
      rows
    );
    toast.success("CSV Export Ready", {
      description: `Downloaded ${activeExpenses.length} general expense ${activeExpenses.length === 1 ? "entry" : "entries"} (${scopeLabel}).`,
    });
  }

  function handlePrintReport() {
    window.print();
  }

  return (
    <section
      aria-label="Greenhouse general and overhead expenses"
      className="space-y-4"
    >
      <div className="space-y-4 print:hidden">
      {/* Timeframe Control & Export Bar */}
      <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Month Stepper + Selected Month vs All-Time Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setTimeframeMode("MONTH");
                  setSelectedMonth((prev) => shiftMonth(prev, -1));
                }}
                aria-label="Previous month"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[138px] px-2 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                {selectedMonthHeading}
              </span>
              <button
                type="button"
                disabled={selectedMonth >= currentMonth}
                onClick={() => {
                  setTimeframeMode("MONTH");
                  setSelectedMonth((prev) => shiftMonth(prev, 1));
                }}
                aria-label="Next month"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div
              role="group"
              aria-label="Expense timeframe scope"
              className="inline-flex rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-1 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                onClick={() => setTimeframeMode("MONTH")}
                className={`inline-flex min-h-[36px] items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  timeframeMode === "MONTH"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                Selected Month
              </button>
              <button
                type="button"
                onClick={() => setTimeframeMode("ALL_TIME")}
                className={`inline-flex min-h-[36px] items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  timeframeMode === "ALL_TIME"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                All-Time Greenhouse Total
              </button>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Crisp KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 print-avoid-break">
        <div
          className={`rounded-2xl border p-4 backdrop-blur-xl dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white ${
            timeframeMode === "MONTH"
              ? "border-emerald-300/80 bg-emerald-50/80 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.1)] dark:border-emerald-700/70 dark:bg-emerald-950/45"
              : "border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] dark:border-slate-800/80 dark:bg-slate-900/85"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 print:text-slate-600">
              Selected Month Overhead
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs print:hidden">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl tabular-nums print:text-base">
            {formatLkr(selectedMonthSummary.totalAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {selectedMonthHeading} ({selectedMonthSummary.expenseCount}{" "}
            {selectedMonthSummary.expenseCount === 1 ? "entry" : "entries"})
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 backdrop-blur-xl dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white ${
            timeframeMode === "ALL_TIME"
              ? "border-emerald-300/80 bg-emerald-50/80 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.1)] dark:border-emerald-700/70 dark:bg-emerald-950/45"
              : "border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] dark:border-slate-800/80 dark:bg-slate-900/85"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              All-Time Greenhouse Overhead
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 print:hidden">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl tabular-nums print:text-base">
            {formatLkr(allTimeSummary.totalAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cumulative utilities &amp; facility upkeep ({greenhouseCode})
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Highest Expense Category
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 print:hidden">
              <PieChart className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          {activeSummary.topCategory && topCategoryMeta ? (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${topCategoryMeta.badgeClass}`}
                >
                  {topCategoryMeta.label}
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                  {activeSummary.topCategory.sharePercent}%
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatLkr(activeSummary.topCategory.totalAmount)} in{" "}
                {timeframeMode === "MONTH"
                  ? selectedMonthHeading
                  : "all-time view"}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-lg font-bold text-slate-400 dark:text-slate-500">
                No entries
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                No general expenses in{" "}
                {timeframeMode === "MONTH" ? selectedMonthHeading : "record"}
              </p>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none print:rounded-lg print:border-slate-300 print:bg-white">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recorded Entries
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300 print:hidden">
              <ListChecks className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums print:text-base">
            {activeSummary.expenseCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {timeframeMode === "MONTH"
              ? `${selectedMonthHeading} (${expenses.length} total all-time)`
              : "Total general overhead entries"}
          </p>
        </div>
      </div>

      <ExpenseLedger
        scope="GREENHOUSE_GENERAL"
        filterResetKey={`${timeframeMode}:${selectedMonth}`}
        expenses={activeExpenses}
        headerTitle={
          timeframeMode === "MONTH"
            ? `Facility Overhead Ledger · ${selectedMonthHeading}`
            : `Facility Overhead Ledger · All-Time (${greenhouseCode})`
        }
        headerSubtitle={`Shared greenhouse utilities, repairs, equipment, and site maintenance for ${greenhouseName}`}
        addButtonLabel="+ Record General Expense"
        emptyTitle={
          timeframeMode === "MONTH"
            ? `No general expenses recorded for ${selectedMonthHeading}`
            : `No general expenses logged for ${greenhouseCode} yet`
        }
        emptyDescription={
          timeframeMode === "MONTH"
            ? "Switch to All-Time Greenhouse Total, select another month, or record a new overhead expense for this period."
            : "Track shared greenhouse costs such as electricity bills, water supply, structural maintenance, equipment purchases, and general site labor."
        }
        emptyCtaLabel="Record General Expense"
        onAdd={handleOpenCreate}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      <ExpenseDrawer
        open={drawerOpen}
        scope="GREENHOUSE_GENERAL"
        targetId={greenhouseId}
        eyebrowContext={`${greenhouseCode} · ${greenhouseName}`}
        editingExpense={editingExpense}
        onClose={() => {
          setDrawerOpen(false);
          setEditingExpense(null);
        }}
        onSaved={handleSaved}
      />
      </div>

      <ExpenseStatementPrintDocument
        scope="GREENHOUSE_GENERAL"
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        periodLabel={
          timeframeMode === "MONTH"
            ? selectedMonthHeading
            : "All-Time Greenhouse Total"
        }
        refTag={timeframeMode === "MONTH" ? selectedMonth : "ALLTIME"}
        expenses={activeExpenses}
      />
    </section>
  );
}
