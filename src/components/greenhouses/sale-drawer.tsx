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
  DollarSign,
  Loader2,
  Phone,
  Scale,
  Wheat,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  formatHarvestKg,
  getHarvestQualityMeta,
  roundHarvestKg,
} from "@/lib/harvests-constants";
import {
  formatLkr,
  roundCurrency,
  type HarvestStockItem,
  type SerializedSale,
} from "@/lib/sales-constants";

interface SaleDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  harvestStocks: readonly HarvestStockItem[];
  editingSale: SerializedSale | null;
  onClose: () => void;
  onSaved: (sale: SerializedSale, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

interface SelectableBatch extends HarvestStockItem {
  maxAllowedQuantity: number;
}

function SaleDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  harvestStocks,
  editingSale,
  onClose,
  onSaved,
}: Omit<SaleDrawerProps, "open">) {
  const isEditing = Boolean(editingSale);
  const todayStr = useMemo(() => getColomboTodayString(), []);

  const availableBatches = useMemo<SelectableBatch[]>(() => {
    return harvestStocks
      .map((batch) => {
        const ownSoldCredit =
          editingSale && editingSale.harvestId === batch.harvestId
            ? editingSale.soldQuantity
            : 0;
        const maxAllowedQuantity = Math.max(
          0,
          roundHarvestKg(batch.remainingQuantity + ownSoldCredit)
        );
        return {
          ...batch,
          maxAllowedQuantity,
        };
      })
      .filter((batch) => batch.maxAllowedQuantity > 0.001);
  }, [harvestStocks, editingSale]);

  const [harvestId, setHarvestId] = useState(
    () => editingSale?.harvestId ?? availableBatches[0]?.harvestId ?? ""
  );
  const [saleDate, setSaleDate] = useState(() =>
    editingSale ? editingSale.saleDate.slice(0, 10) : todayStr
  );
  const [soldQuantity, setSoldQuantity] = useState(() =>
    editingSale ? String(editingSale.soldQuantity) : ""
  );
  const [pricePerKg, setPricePerKg] = useState(() =>
    editingSale ? String(editingSale.pricePerKg) : ""
  );
  const [sellerCommission, setSellerCommission] = useState(() =>
    editingSale ? String(editingSale.sellerCommission) : "0"
  );
  const [buyerName, setBuyerName] = useState(
    () => editingSale?.buyerName ?? ""
  );
  const [buyerContact, setBuyerContact] = useState(
    () => editingSale?.buyerContact ?? ""
  );
  const [notes, setNotes] = useState(() => editingSale?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const selectedBatch = useMemo(
    () =>
      availableBatches.find((batch) => batch.harvestId === harvestId) ?? null,
    [availableBatches, harvestId]
  );

  const livePreview = useMemo(() => {
    const qty = Number(soldQuantity);
    const price = Number(pricePerKg);
    const commissionRaw = sellerCommission.trim()
      ? Number(sellerCommission)
      : 0;

    const validQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
    const validPrice = Number.isFinite(price) && price > 0 ? price : 0;
    const validCommission =
      Number.isFinite(commissionRaw) && commissionRaw >= 0
        ? roundCurrency(commissionRaw)
        : 0;

    const grossSales = roundCurrency(validQty * validPrice);
    const netRevenue = roundCurrency(grossSales - validCommission);

    return {
      grossSales,
      sellerCommission: validCommission,
      netRevenue,
    };
  }, [soldQuantity, pricePerKg, sellerCommission]);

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
      if (event.key === "Escape" && !submitting) {
        handleClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose, submitting]);

  function handleSellFullRemaining() {
    if (!selectedBatch) return;
    setSoldQuantity(String(roundHarvestKg(selectedBatch.maxAllowedQuantity)));
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!selectedBatch) {
      setErrorMessage(
        "Please select a harvest batch with available stock."
      );
      return;
    }

    if (!saleDate) {
      setErrorMessage("Sale date is required.");
      return;
    }
    if (saleDate > todayStr) {
      setErrorMessage("Sale date cannot be in the future.");
      return;
    }

    const parsedQty = Number(soldQuantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setErrorMessage("Please enter a positive sold quantity in kg.");
      return;
    }
    if (parsedQty > selectedBatch.maxAllowedQuantity + 0.001) {
      setErrorMessage(
        `Sold quantity (${parsedQty} kg) exceeds available stock (${formatHarvestKg(selectedBatch.maxAllowedQuantity)} kg) for ${selectedBatch.harvestCode}.`
      );
      return;
    }

    const parsedPrice = Number(pricePerKg);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorMessage("Please enter a positive price per kg in LKR.");
      return;
    }

    const parsedCommission = sellerCommission.trim()
      ? Number(sellerCommission)
      : 0;
    if (!Number.isFinite(parsedCommission) || parsedCommission < 0) {
      setErrorMessage("Seller commission must be 0 or greater.");
      return;
    }

    if (buyerName.trim().length < 2) {
      setErrorMessage("Please enter the buyer name or company.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingSale
        ? `/api/sales/${editingSale.id}`
        : `/api/crop-cycles/${cycleId}/sales`;
      const method = editingSale ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          harvestId: selectedBatch.harvestId,
          saleDate,
          soldQuantity: parsedQty,
          pricePerKg: parsedPrice,
          sellerCommission: parsedCommission,
          buyerName: buyerName.trim(),
          buyerContact: buyerContact.trim() ? buyerContact.trim() : null,
          notes: notes.trim() ? notes.trim() : null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        sale?: SerializedSale;
      };

      if (!response.ok || !data.sale) {
        const msg = data.error || "Unable to save sale transaction.";
        setErrorMessage(msg);
        toast.error(isEditing ? "Update Failed" : "Could Not Record Sale", {
          description: msg,
        });
        return;
      }

      onSaved(data.sale, isEditing ? "edit" : "create");
    } catch {
      const msg = "Network error while saving sale transaction.";
      setErrorMessage(msg);
      toast.error("Network Error", { description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-drawer-title"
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
              {cycleCode} ·{" "}
              {isEditing
                ? `Editing ${editingSale?.saleCode}`
                : cropName}
            </p>
            <h2
              id="sale-drawer-title"
              className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <DollarSign
                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{isEditing ? "Edit Sale" : "Record Sale"}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close sale drawer"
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

            {availableBatches.length === 0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                <p className="font-bold">No Harvest Stock Available</p>
                <p className="mt-1 leading-relaxed opacity-90">
                  All harvest batches in {cycleCode} are sold out or no harvest
                  has been recorded yet. Record a new batch in the Harvests tab
                  before logging a sale.
                </p>
              </div>
            ) : null}

            {/* Harvest Reference Selector */}
            <div>
              <label
                htmlFor="sale-harvest-select"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Wheat className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>
                  Harvest Reference <span className="text-rose-600">*</span>
                </span>
              </label>
              <select
                id="sale-harvest-select"
                required
                disabled={submitting || availableBatches.length === 0}
                value={harvestId}
                onChange={(e) => {
                  setHarvestId(e.target.value);
                  setErrorMessage(null);
                }}
                className={INPUT_CLASS}
              >
                {availableBatches.length === 0 ? (
                  <option value="">No available harvest stock</option>
                ) : (
                  availableBatches.map((batch) => {
                    const gradeLabel = getHarvestQualityMeta(
                      batch.qualityGrade
                    ).label;
                    return (
                      <option key={batch.harvestId} value={batch.harvestId}>
                        {batch.harvestCode} • {formatCycleDate(batch.harvestDate)}{" "}
                        • {gradeLabel} (Available:{" "}
                        {formatHarvestKg(batch.maxAllowedQuantity)} kg)
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {/* Sale Date & Sold Quantity */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sale-date-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Calendar
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Sale Date <span className="text-rose-600">*</span>
                  </span>
                </label>
                <input
                  id="sale-date-input"
                  type="date"
                  required
                  max={todayStr}
                  disabled={submitting || availableBatches.length === 0}
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="sale-qty-input"
                    className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Scale
                      className="h-3.5 w-3.5 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>
                      Sold Quantity (kg) <span className="text-rose-600">*</span>
                    </span>
                  </label>
                  {selectedBatch ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSellFullRemaining}
                      className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300 dark:hover:bg-emerald-900 cursor-pointer"
                    >
                      Sell Full Remaining
                    </button>
                  ) : null}
                </div>
                <div className="relative flex items-center">
                  <input
                    id="sale-qty-input"
                    type="number"
                    inputMode="decimal"
                    required
                    min="0.01"
                    max={
                      selectedBatch
                        ? String(selectedBatch.maxAllowedQuantity)
                        : undefined
                    }
                    step="0.01"
                    disabled={submitting || availableBatches.length === 0}
                    placeholder={
                      selectedBatch
                        ? `Max ${formatHarvestKg(selectedBatch.maxAllowedQuantity)}`
                        : "0.00"
                    }
                    value={soldQuantity}
                    onChange={(e) => setSoldQuantity(e.target.value)}
                    className={`${INPUT_CLASS} pr-14 font-semibold`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    kg
                  </span>
                </div>
                {selectedBatch ? (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Max available on {selectedBatch.harvestCode}:{" "}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatHarvestKg(selectedBatch.maxAllowedQuantity)} kg
                    </span>
                  </p>
                ) : null}
              </div>
            </div>

            {/* Price Per Kg & Seller Commission */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sale-price-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Banknote
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Price Per Kg (LKR) <span className="text-rose-600">*</span>
                  </span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="sale-price-input"
                    type="number"
                    inputMode="decimal"
                    required
                    min="0.01"
                    step="0.01"
                    disabled={submitting || availableBatches.length === 0}
                    placeholder="e.g. 450.00"
                    value={pricePerKg}
                    onChange={(e) => setPricePerKg(e.target.value)}
                    className={`${INPUT_CLASS} pr-16 font-semibold`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    LKR
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sale-commission-input"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Seller Commission (LKR)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="sale-commission-input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    disabled={submitting || availableBatches.length === 0}
                    placeholder="0.00"
                    value={sellerCommission}
                    onChange={(e) => setSellerCommission(e.target.value)}
                    className={`${INPUT_CLASS} pr-16`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    LKR
                  </span>
                </div>
              </div>
            </div>

            {/* Live Financial Preview Box */}
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 p-4 dark:border-emerald-800/80 dark:bg-emerald-950/40">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Live Financial Preview
              </p>
              <dl className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
                  <dt>Gross Sales</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatLkr(livePreview.grossSales)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-amber-800 dark:text-amber-300">
                  <dt>− Seller Commission</dt>
                  <dd className="font-semibold tabular-nums">
                    {formatLkr(livePreview.sellerCommission)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-emerald-500/20 pt-2 text-sm font-bold text-emerald-900 dark:border-emerald-700/50 dark:text-emerald-200">
                  <dt>= Net Revenue</dt>
                  <dd
                    className={`tabular-nums ${
                      livePreview.netRevenue < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {formatLkr(livePreview.netRevenue)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Buyer Details */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sale-buyer-name"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Building2
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>
                    Buyer Name / Company <span className="text-rose-600">*</span>
                  </span>
                </label>
                <input
                  id="sale-buyer-name"
                  type="text"
                  required
                  maxLength={160}
                  disabled={submitting || availableBatches.length === 0}
                  placeholder="e.g. Cargills Agri Mart"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="sale-buyer-contact"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Phone
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>
                    Buyer Contact / Phone{" "}
                    <span className="font-normal text-slate-400">(opt.)</span>
                  </span>
                </label>
                <input
                  id="sale-buyer-contact"
                  type="text"
                  maxLength={120}
                  disabled={submitting || availableBatches.length === 0}
                  placeholder="e.g. 077 123 4567"
                  value={buyerContact}
                  onChange={(e) => setBuyerContact(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="sale-notes-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="sale-notes-input"
                rows={3}
                maxLength={1000}
                disabled={submitting || availableBatches.length === 0}
                placeholder="Invoice reference, delivery transport, payment terms..."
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
              disabled={submitting || availableBatches.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{isEditing ? "Saving..." : "Recording..."}</span>
                </>
              ) : (
                <span>{isEditing ? "Save Changes" : "Record Sale"}</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function SaleDrawer(props: SaleDrawerProps) {
  if (!props.open) {
    return null;
  }

  return (
    <SaleDrawerInner
      key={props.editingSale?.id ?? "new"}
      cycleId={props.cycleId}
      cycleCode={props.cycleCode}
      cropName={props.cropName}
      harvestStocks={props.harvestStocks}
      editingSale={props.editingSale}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
