"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Banknote,
  Building2,
  Calendar,
  CreditCard,
  Loader2,
  Receipt,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  CROP_CYCLE_EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  getExpenseCategoryMeta,
  getPaymentMethodLabel,
  GREENHOUSE_EXPENSE_CATEGORIES,
  type ExpenseScope,
  type SerializedExpense,
} from "@/lib/expenses-constants";

interface ExpenseDrawerProps {
  open: boolean;
  scope: ExpenseScope;
  targetId: string;
  eyebrowContext: string;
  editingExpense: SerializedExpense | null;
  onClose: () => void;
  onSaved: (expense: SerializedExpense, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function ExpenseDrawerInner({
  scope,
  targetId,
  eyebrowContext,
  editingExpense,
  onClose,
  onSaved,
}: Omit<ExpenseDrawerProps, "open">) {
  const isEditing = Boolean(editingExpense);
  const todayStr = useMemo(() => getColomboTodayString(), []);

  const categories =
    scope === "CROP_CYCLE"
      ? CROP_CYCLE_EXPENSE_CATEGORIES
      : GREENHOUSE_EXPENSE_CATEGORIES;

  const [expenseDate, setExpenseDate] = useState(() =>
    editingExpense ? editingExpense.expenseDate.slice(0, 10) : todayStr
  );
  const [category, setCategory] = useState<string>(
    () => editingExpense?.category ?? categories[0]
  );
  const [description, setDescription] = useState(
    () => editingExpense?.description ?? ""
  );
  const [amount, setAmount] = useState(() =>
    editingExpense ? String(editingExpense.amount) : ""
  );
  const [vendorOrPayee, setVendorOrPayee] = useState(
    () => editingExpense?.vendorOrPayee ?? ""
  );
  const [paymentMethod, setPaymentMethod] = useState(
    () => editingExpense?.paymentMethod ?? ""
  );
  const [notes, setNotes] = useState(() => editingExpense?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const handleClose = useCallback(() => {
    if (submitting) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [handleClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!expenseDate) {
      setErrorMessage("Expense date is required.");
      return;
    }

    if (expenseDate > todayStr) {
      setErrorMessage("Expense date cannot be in the future.");
      return;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length < 2) {
      setErrorMessage("Description must be at least 2 characters.");
      return;
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Amount (LKR) must be greater than 0.");
      return;
    }

    const endpoint = isEditing
      ? `/api/expenses/${editingExpense!.id}`
      : scope === "CROP_CYCLE"
        ? `/api/crop-cycles/${targetId}/expenses`
        : `/api/greenhouses/${targetId}/expenses`;

    setSubmitting(true);
    try {
      const response = await fetch(endpoint, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          expenseDate,
          category,
          description: trimmedDescription,
          amount: parsedAmount,
          vendorOrPayee: vendorOrPayee.trim() ? vendorOrPayee.trim() : null,
          paymentMethod: paymentMethod || null,
          notes: notes.trim() ? notes.trim() : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        expense?: SerializedExpense;
      };

      if (!response.ok || !data.expense) {
        const msg = data.error || "Unable to save expense record.";
        setErrorMessage(msg);
        toast.error(isEditing ? "Update Failed" : "Could Not Record Expense", {
          description: msg,
        });
        return;
      }

      onSaved(data.expense, isEditing ? "edit" : "create");
    } catch {
      const msg = "Network error while saving expense record.";
      setErrorMessage(msg);
      toast.error("Network Error", { description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  const titleLabel = isEditing
    ? "Edit Expense"
    : scope === "GREENHOUSE_GENERAL"
      ? "Record General Expense"
      : "Record Expense";

  const descriptionPlaceholder =
    scope === "CROP_CYCLE"
      ? "e.g. F1 Hybrid Seedlings (1,000 plugs) or YaraTera Fertilizer 25kg"
      : "e.g. Monthly CEB electricity bill or Fan motor repair";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-drawer-title"
    >
      <div
        onClick={handleClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-emerald-950/35 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        className={`relative z-10 flex h-full w-full max-w-xl flex-col border-l border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/95 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {eyebrowContext}
              {isEditing ? ` · Editing ${editingExpense?.expenseCode}` : ""}
            </p>
            <h2
              id="expense-drawer-title"
              className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <Receipt
                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{titleLabel}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close expense drawer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-y-auto px-5 py-5"
        >
          <div className="space-y-4">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="expense-date-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Calendar
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Expense Date <span className="text-rose-600">*</span>
                  </span>
                </label>
                <input
                  id="expense-date-input"
                  type="date"
                  required
                  max={todayStr}
                  disabled={submitting}
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="expense-category-select"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Tag
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Category <span className="text-rose-600">*</span>
                  </span>
                </label>
                <select
                  id="expense-category-select"
                  required
                  disabled={submitting}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {getExpenseCategoryMeta(cat, scope).label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="expense-description-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Description <span className="text-rose-600">*</span>
              </label>
              <input
                id="expense-description-input"
                type="text"
                required
                maxLength={200}
                disabled={submitting}
                placeholder={descriptionPlaceholder}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="expense-amount-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Banknote
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Amount (LKR) <span className="text-rose-600">*</span>
                  </span>
                </label>
                <input
                  id="expense-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000000000"
                  required
                  disabled={submitting}
                  placeholder="e.g. 12500.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="expense-payment-method-select"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <CreditCard
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    Payment Method{" "}
                    <span className="font-normal text-slate-400">(opt.)</span>
                  </span>
                </label>
                <select
                  id="expense-payment-method-select"
                  disabled={submitting}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Not specified</option>
                  {EXPENSE_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {getPaymentMethodLabel(method)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="expense-vendor-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Building2
                  className="h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <span>
                  Vendor / Payee{" "}
                  <span className="font-normal text-slate-400">(optional)</span>
                </span>
              </label>
              <input
                id="expense-vendor-input"
                type="text"
                maxLength={160}
                disabled={submitting}
                placeholder="e.g. Hayleys Agro / Ceylon Electricity Board"
                value={vendorOrPayee}
                onChange={(e) => setVendorOrPayee(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="expense-notes-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="expense-notes-input"
                rows={3}
                maxLength={1000}
                disabled={submitting}
                placeholder="Receipt number, invoice reference, or extra cost notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${INPUT_CLASS} min-h-[84px] resize-y`}
              />
            </div>
          </div>

          <div className="mt-auto flex flex-col-reverse gap-2 border-t border-emerald-950/[0.08] pt-5 dark:border-slate-800 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{isEditing ? "Saving..." : "Recording..."}</span>
                </>
              ) : (
                <span>
                  {isEditing
                    ? "Save Changes"
                    : scope === "GREENHOUSE_GENERAL"
                      ? "Record General Expense"
                      : "Record Expense"}
                </span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function ExpenseDrawer(props: ExpenseDrawerProps) {
  if (!props.open) {
    return null;
  }

  return (
    <ExpenseDrawerInner
      key={`${props.scope}-${props.targetId}-${props.editingExpense?.id ?? "new"}`}
      scope={props.scope}
      targetId={props.targetId}
      eyebrowContext={props.eyebrowContext}
      editingExpense={props.editingExpense}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
