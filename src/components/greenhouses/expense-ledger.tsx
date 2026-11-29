"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Building2,
  Calendar,
  CreditCard,
  Eye,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  User,
} from "lucide-react";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  CROP_CYCLE_EXPENSE_CATEGORIES,
  getExpenseCategoryMeta,
  getPaymentMethodLabel,
  GREENHOUSE_EXPENSE_CATEGORIES,
  type ExpenseScope,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import { formatLkr } from "@/lib/sales-constants";
import {
  TableActionMenu,
  type TableActionMenuItem,
} from "@/components/ui/table-action-menu";
import {
  DEFAULT_PAGE_SIZE,
  paginateRecords,
  TablePagination,
} from "@/components/ui/table-pagination";
import {
  RecordDetailDrawer,
  type RecordDetailTarget,
} from "./record-detail-drawer";

interface ExpenseLedgerProps {
  scope: ExpenseScope;
  cycleCode?: string;
  filterResetKey?: string;
  expenses: readonly SerializedExpense[];
  readOnly?: boolean;
  headerTitle: string;
  headerSubtitle: string;
  addButtonLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyCtaLabel: string;
  extraHeaderActions?: ReactNode;
  onAdd: () => void;
  onEdit: (expense: SerializedExpense) => void;
  onDelete: (expense: SerializedExpense) => Promise<void>;
}

export function ExpenseLedger({
  scope,
  cycleCode,
  filterResetKey = "",
  expenses,
  readOnly = false,
  headerTitle,
  headerSubtitle,
  addButtonLabel,
  emptyTitle,
  emptyDescription,
  emptyCtaLabel,
  extraHeaderActions,
  onAdd,
  onEdit,
  onDelete,
}: ExpenseLedgerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<RecordDetailTarget | null>(
    null
  );

  const combinedResetKey = `${filterResetKey}:${selectedCategory}`;
  const [pageState, setPageState] = useState<{ page: number; key: string }>({
    page: 1,
    key: combinedResetKey,
  });
  const effectivePage =
    pageState.key === combinedResetKey ? pageState.page : 1;

  function setCurrentPage(page: number) {
    setPageState({ page, key: combinedResetKey });
  }

  function buildExpenseMenuItems(
    record: SerializedExpense
  ): TableActionMenuItem[] {
    const items: TableActionMenuItem[] = [
      {
        key: "view",
        label: "View Details",
        icon: Eye,
        onClick: () =>
          setDetailTarget({ kind: "EXPENSE", record, cycleCode }),
      },
    ];

    if (!readOnly) {
      items.push(
        {
          key: "edit",
          label: "Edit Details",
          icon: Pencil,
          onClick: () => {
            setConfirmDeleteId(null);
            onEdit(record);
          },
        },
        {
          key: "delete",
          label: "Delete",
          icon: Trash2,
          tone: "danger",
          dividerBefore: true,
          onClick: () => setConfirmDeleteId(record.id),
        }
      );
    }

    return items;
  }

  const scopeCategories =
    scope === "CROP_CYCLE"
      ? CROP_CYCLE_EXPENSE_CATEGORIES
      : GREENHOUSE_EXPENSE_CATEGORIES;

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of expenses) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [expenses]);

  const displayedExpenses = useMemo(() => {
    if (selectedCategory === "ALL") return expenses;
    return expenses.filter((item) => item.category === selectedCategory);
  }, [expenses, selectedCategory]);

  const pagedExpenses = useMemo(
    () => paginateRecords(displayedExpenses, effectivePage, DEFAULT_PAGE_SIZE),
    [displayedExpenses, effectivePage]
  );

  async function handleConfirmDelete(expense: SerializedExpense) {
    setDeletingId(expense.id);
    try {
      await onDelete(expense);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header & Category Filter Strip */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <Receipt
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{headerTitle}</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {headerSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {extraHeaderActions}
            {readOnly ? (
              <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Cycle Completed · Read-Only
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  onAdd();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{addButtonLabel}</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div
          role="group"
          aria-label="Filter expenses by category"
          className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800 print:hidden"
        >
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              selectedCategory === "ALL"
                ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <span>All</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                selectedCategory === "ALL"
                  ? "bg-white/20 text-white"
                  : "bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {expenses.length}
            </span>
          </button>

          {scopeCategories.map((cat) => {
            const meta = getExpenseCategoryMeta(cat, scope);
            const count = categoryCounts.get(cat) ?? 0;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                    : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                <span>{meta.shortLabel}</span>
                {count > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Empty State */}
      {displayedExpenses.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
            <Receipt className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {selectedCategory !== "ALL"
              ? `No ${getExpenseCategoryMeta(selectedCategory, scope).label} expenses recorded`
              : emptyTitle}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {selectedCategory !== "ALL"
              ? "Switch back to All categories or record a new expense under this category."
              : emptyDescription}
          </p>
          {selectedCategory !== "ALL" ? (
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Show All Expenses
            </button>
          ) : !readOnly ? (
            <button
              type="button"
              onClick={onAdd}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{emptyCtaLabel}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Expense Table (md+ and print) */}
          <div className="hidden md:block print:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none print:overflow-visible print:rounded-lg print:border-slate-300 print:bg-white print:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-950/[0.06] bg-[#F8FAF9] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-4 py-3">Expense ID</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Vendor / Payee</th>
                    <th className="px-4 py-3">Payment Method</th>
                    <th className="px-4 py-3 text-right">Amount (LKR)</th>
                    <th className="px-4 py-3">Recorded By</th>
                    <th className="px-4 py-3 text-right print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/[0.06] dark:divide-slate-800">
                  {pagedExpenses.items.map((record) => {
                    const catMeta = getExpenseCategoryMeta(
                      record.category,
                      scope
                    );
                    const confirming = confirmDeleteId === record.id;
                    const busyDeleting = deletingId === record.id;

                    return (
                      <tr
                        key={record.id}
                        className="transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailTarget({
                                kind: "EXPENSE",
                                record,
                                cycleCode,
                              })
                            }
                            className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                          >
                            {record.expenseCode}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                          {formatCycleDate(record.expenseDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
                          >
                            {catMeta.label}
                          </span>
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {record.description}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                          {record.vendorOrPayee || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {getPaymentMethodLabel(record.paymentMethod)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                          {formatLkr(record.amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-600 dark:text-slate-300">
                          {record.recordedByName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right print:hidden">
                          {!readOnly && confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyDeleting}
                                onClick={() =>
                                  void handleConfirmDelete(record)
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                              >
                                {busyDeleting ? (
                                  <Loader2
                                    className="h-3 w-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : null}
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={busyDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <TableActionMenu
                              label={record.expenseCode}
                              items={buildExpenseMenuItems(record)}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Expense Cards (360px+ <768px) */}
          <div className="space-y-3 md:hidden print:hidden">
            {pagedExpenses.items.map((record) => {
              const catMeta = getExpenseCategoryMeta(record.category, scope);
              const confirming = confirmDeleteId === record.id;
              const busyDeleting = deletingId === record.id;

              return (
                <article
                  key={record.id}
                  className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailTarget({
                              kind: "EXPENSE",
                              record,
                              cycleCode,
                            })
                          }
                          className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 hover:underline dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                        >
                          {record.expenseCode}
                        </button>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${catMeta.badgeClass}`}
                        >
                          {catMeta.label}
                        </span>
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {record.description}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-start gap-1.5">
                      <div className="text-right">
                        <p className="text-base font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                          {formatLkr(record.amount)}
                        </p>
                      </div>
                      {!confirming ? (
                        <TableActionMenu
                          label={record.expenseCode}
                          items={buildExpenseMenuItems(record)}
                        />
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAF9] p-2.5 text-xs dark:bg-slate-800/60">
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Building2 className="h-3 w-3" aria-hidden="true" />
                        Vendor / Payee
                      </span>
                      <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                        {record.vendorOrPayee || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <CreditCard className="h-3 w-3" aria-hidden="true" />
                        Payment Method
                      </span>
                      <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                        {getPaymentMethodLabel(record.paymentMethod)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCycleDate(record.expenseDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      {record.recordedByName}
                    </span>
                  </div>

                  {!readOnly && confirming ? (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={busyDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyDeleting}
                        onClick={() => void handleConfirmDelete(record)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        {busyDeleting ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        Confirm Delete
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>

          <TablePagination
            currentPage={pagedExpenses.currentPage}
            totalPages={pagedExpenses.totalPages}
            totalRecords={pagedExpenses.totalRecords}
            startIndex={pagedExpenses.startIndex}
            endIndex={pagedExpenses.endIndex}
            onPageChange={setCurrentPage}
          />
        </>
      )}

      <RecordDetailDrawer
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={
          detailTarget?.kind === "EXPENSE" && !readOnly
            ? () => onEdit(detailTarget.record)
            : undefined
        }
      />
    </div>
  );
}
