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
  Plus,
  Scale,
  UserPlus,
  Wheat,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  BUYER_TYPES,
  BUYER_TYPE_META,
  type SerializedBuyer,
} from "@/lib/buyers-constants";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import {
  toCalendarDateKey,
  validateSaleDateOrder,
} from "@/lib/date-integrity";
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
  plantingDateIso?: string;
  harvestStocks: readonly HarvestStockItem[];
  editingSale: SerializedSale | null;
  onClose: () => void;
  onSaved: (sale: SerializedSale, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

const LEGACY_BUYER_OPTION = "__LEGACY__";

interface SelectableBatch extends HarvestStockItem {
  maxAllowedQuantity: number;
}

function computeAutoCommission(
  qtyStr: string,
  priceStr: string,
  ratePct: number | null | undefined
): string {
  if (ratePct === null || ratePct === undefined || !Number.isFinite(ratePct)) {
    return "0";
  }
  const qty = Number(qtyStr);
  const price = Number(priceStr);
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
    return "";
  }
  return String(roundCurrency((qty * price * ratePct) / 100));
}

function SaleDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  plantingDateIso,
  harvestStocks,
  editingSale,
  onClose,
  onSaved,
}: Omit<SaleDrawerProps, "open">) {
  const isEditing = Boolean(editingSale);
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const plantingDateKey = useMemo(
    () => (plantingDateIso ? toCalendarDateKey(plantingDateIso) : null),
    [plantingDateIso]
  );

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

  const initialHarvestId =
    editingSale?.harvestId ?? availableBatches[0]?.harvestId ?? "";
  const [harvestId, setHarvestId] = useState(initialHarvestId);
  const [saleDate, setSaleDate] = useState(() => {
    if (editingSale) return editingSale.saleDate.slice(0, 10);
    const firstBatch = availableBatches.find(
      (b) => b.harvestId === initialHarvestId
    );
    const batchDate = firstBatch
      ? toCalendarDateKey(firstBatch.harvestDate)
      : null;
    const minInit =
      batchDate && plantingDateKey
        ? batchDate >= plantingDateKey
          ? batchDate
          : plantingDateKey
        : batchDate ?? plantingDateKey;
    return minInit && todayStr < minInit ? minInit : todayStr;
  });
  const [soldQuantity, setSoldQuantity] = useState(() =>
    editingSale ? String(editingSale.soldQuantity) : ""
  );
  const [pricePerKg, setPricePerKg] = useState(() =>
    editingSale ? String(editingSale.pricePerKg) : ""
  );
  const [sellerCommission, setSellerCommission] = useState(() =>
    editingSale ? String(editingSale.sellerCommission) : ""
  );
  const [commissionManuallyEdited, setCommissionManuallyEdited] = useState(() =>
    Boolean(editingSale)
  );

  // Registered Buyers Directory state
  const [buyers, setBuyers] = useState<SerializedBuyer[]>([]);
  const [loadingBuyers, setLoadingBuyers] = useState(true);
  const [selectedBuyerId, setSelectedBuyerId] = useState<string>(() => {
    if (editingSale?.buyerId) return editingSale.buyerId;
    if (editingSale?.buyerName) return LEGACY_BUYER_OPTION;
    return "";
  });
  const [buyerName, setBuyerName] = useState(
    () => editingSale?.buyerName ?? ""
  );
  const [buyerContact, setBuyerContact] = useState(
    () => editingSale?.buyerContact ?? ""
  );

  // Inline Quick-Register Buyer sub-card state
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickLocation, setQuickLocation] = useState("");
  const [quickType, setQuickType] = useState("WHOLESALE");
  const [quickCommRate, setQuickCommRate] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const [notes, setNotes] = useState(() => editingSale?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeTimerRef = useRef<number | null>(null);

  const selectableBuyers = useMemo(
    () =>
      buyers.filter(
        (b) => b.status === "ACTIVE" || b.id === editingSale?.buyerId
      ),
    [buyers, editingSale?.buyerId]
  );

  const selectedBuyer = useMemo(
    () =>
      selectedBuyerId && selectedBuyerId !== LEGACY_BUYER_OPTION
        ? buyers.find((b) => b.id === selectedBuyerId) ?? null
        : null,
    [buyers, selectedBuyerId]
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/buyers?month=ALL", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json().catch(() => null)) as {
          buyers?: SerializedBuyer[];
        } | null;
      })
      .then((payload) => {
        if (cancelled || !payload?.buyers) return;
        setBuyers(payload.buyers);
        // If editing a legacy sale without buyerId, auto-match by exact name if registered
        if (editingSale && !editingSale.buyerId && editingSale.buyerName) {
          const match = payload.buyers.find(
            (b) =>
              b.name.trim().toLowerCase() ===
              editingSale.buyerName.trim().toLowerCase()
          );
          if (match) {
            setSelectedBuyerId(match.id);
          }
        }
      })
      .catch(() => {
        // Soft fail; user can still retry or quick register
      })
      .finally(() => {
        if (!cancelled) setLoadingBuyers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [editingSale]);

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
    if (submitting || quickSaving) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting, quickSaving]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting && !quickSaving) {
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
  }, [handleClose, submitting, quickSaving]);

  function applyBuyerSelection(nextId: string, buyerList: SerializedBuyer[] = buyers) {
    setSelectedBuyerId(nextId);
    setErrorMessage(null);

    if (nextId === LEGACY_BUYER_OPTION) {
      setBuyerName(editingSale?.buyerName ?? "");
      return;
    }

    if (!nextId) {
      setBuyerName("");
      return;
    }

    const found = buyerList.find((b) => b.id === nextId);
    if (!found) return;

    setBuyerName(found.name);
    if (found.phone) {
      setBuyerContact(found.phone);
    }

    const commissionIsEmptyOrZero =
      sellerCommission.trim() === "" || Number(sellerCommission) === 0;
    if (
      found.defaultCommissionRate !== null &&
      found.defaultCommissionRate !== undefined &&
      (!commissionManuallyEdited || commissionIsEmptyOrZero)
    ) {
      const computed = computeAutoCommission(
        soldQuantity,
        pricePerKg,
        found.defaultCommissionRate
      );
      setSellerCommission(computed);
      setCommissionManuallyEdited(false);
    }
  }

  function handleQtyOrPriceChange(nextQty: string, nextPrice: string) {
    setSoldQuantity(nextQty);
    setPricePerKg(nextPrice);
    if (
      !commissionManuallyEdited &&
      selectedBuyer?.defaultCommissionRate !== null &&
      selectedBuyer?.defaultCommissionRate !== undefined
    ) {
      setSellerCommission(
        computeAutoCommission(
          nextQty,
          nextPrice,
          selectedBuyer.defaultCommissionRate
        )
      );
    }
  }

  function handleSellFullRemaining() {
    if (!selectedBatch) return;
    const fullQty = String(roundHarvestKg(selectedBatch.maxAllowedQuantity));
    handleQtyOrPriceChange(fullQty, pricePerKg);
    setErrorMessage(null);
  }

  async function handleQuickRegisterBuyer() {
    setQuickError(null);
    if (quickName.trim().length < 2) {
      setQuickError("Buyer or company name must be at least 2 characters.");
      return;
    }

    const parsedRate = quickCommRate.trim()
      ? Number(quickCommRate.trim())
      : null;
    if (
      parsedRate !== null &&
      (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)
    ) {
      setQuickError("Default commission % must be between 0 and 100.");
      return;
    }

    setQuickSaving(true);
    try {
      const response = await fetch("/api/buyers", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickName.trim(),
          phone: quickPhone.trim() || null,
          location: quickLocation.trim() || null,
          buyerType: quickType,
          defaultCommissionRate: parsedRate,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        buyer?: SerializedBuyer;
      };

      if (!response.ok || !data.buyer) {
        setQuickError(data.error || "Unable to register buyer.");
        return;
      }

      const nextList = [...buyers, data.buyer].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setBuyers(nextList);
      applyBuyerSelection(data.buyer.id, nextList);

      // Reset inline quick form
      setQuickName("");
      setQuickPhone("");
      setQuickLocation("");
      setQuickType("WHOLESALE");
      setQuickCommRate("");
      setQuickOpen(false);

      toast.success("Buyer Registered & Selected", {
        description: `${data.buyer.buyerCode} · ${data.buyer.name}`,
      });
    } catch {
      setQuickError("Network error while registering buyer.");
    } finally {
      setQuickSaving(false);
    }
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
    const chronologicalError = validateSaleDateOrder({
      saleDate,
      harvestDate: selectedBatch.harvestDate,
      plantingDate: plantingDateIso,
    });
    if (chronologicalError) {
      setErrorMessage(chronologicalError);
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

    const effectiveBuyerId =
      selectedBuyerId && selectedBuyerId !== LEGACY_BUYER_OPTION
        ? selectedBuyerId
        : null;
    const effectiveBuyerName = buyerName.trim();

    if (effectiveBuyerName.length < 2) {
      setErrorMessage("Please select a registered buyer or quick-register one.");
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
          buyerId: effectiveBuyerId,
          buyerName: effectiveBuyerName,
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
            disabled={submitting || quickSaving}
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
                  const nextId = e.target.value;
                  setHarvestId(nextId);
                  setErrorMessage(null);
                  const nextBatch = availableBatches.find(
                    (b) => b.harvestId === nextId
                  );
                  if (nextBatch) {
                    const nextHarvestKey = toCalendarDateKey(
                      nextBatch.harvestDate
                    );
                    const nextMin =
                      plantingDateKey && plantingDateKey > nextHarvestKey
                        ? plantingDateKey
                        : nextHarvestKey;
                    if (nextMin && (!saleDate || saleDate < nextMin)) {
                      setSaleDate(nextMin);
                    }
                  }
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
                  min={(() => {
                    const bKey = selectedBatch
                      ? toCalendarDateKey(selectedBatch.harvestDate)
                      : null;
                    if (bKey && plantingDateKey) {
                      return bKey >= plantingDateKey ? bKey : plantingDateKey;
                    }
                    return bKey ?? plantingDateKey ?? undefined;
                  })()}
                  max={todayStr}
                  disabled={submitting || availableBatches.length === 0}
                  value={saleDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const bKey = selectedBatch
                      ? toCalendarDateKey(selectedBatch.harvestDate)
                      : null;
                    const minAllowed =
                      bKey && plantingDateKey
                        ? bKey >= plantingDateKey
                          ? bKey
                          : plantingDateKey
                        : bKey ?? plantingDateKey;
                    if (nextVal && minAllowed && nextVal < minAllowed) {
                      setSaleDate(minAllowed);
                      setErrorMessage(
                        `Sale date (${nextVal}) cannot be earlier than the selected harvest batch date (${minAllowed}).`
                      );
                      return;
                    }
                    setSaleDate(nextVal);
                    setErrorMessage(null);
                  }}
                  className={INPUT_CLASS}
                />
                {selectedBatch ? (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Earliest allowed sale date:{" "}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {toCalendarDateKey(selectedBatch.harvestDate)}
                    </span>{" "}
                    (Harvest batch date)
                  </p>
                ) : null}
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
                    onChange={(e) =>
                      handleQtyOrPriceChange(e.target.value, pricePerKg)
                    }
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

            {/* Registered Buyer Selector + Inline Quick Register */}
            <div className="space-y-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sale-buyer-select"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Building2
                      className="h-3.5 w-3.5 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>
                      Registered Buyer <span className="text-rose-600">*</span>
                    </span>
                  </label>
                  <select
                    id="sale-buyer-select"
                    required
                    disabled={submitting || availableBatches.length === 0}
                    value={selectedBuyerId}
                    onChange={(e) => applyBuyerSelection(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">
                      {loadingBuyers
                        ? "Loading buyers..."
                        : "-- Select Registered Buyer --"}
                    </option>
                    {editingSale &&
                    !editingSale.buyerId &&
                    editingSale.buyerName ? (
                      <option value={LEGACY_BUYER_OPTION}>
                        Legacy: {editingSale.buyerName}
                      </option>
                    ) : null}
                    {selectableBuyers.map((buyer) => (
                      <option key={buyer.id} value={buyer.id}>
                        {buyer.buyerCode} • {buyer.name}
                        {buyer.status === "INACTIVE" ? " [Inactive]" : ""}
                        {buyer.defaultCommissionRate !== null
                          ? ` (${buyer.defaultCommissionRate}% comm.)`
                          : ""}
                      </option>
                    ))}
                  </select>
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setQuickOpen((prev) => !prev);
                    setQuickError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {quickOpen
                      ? "Close quick buyer form"
                      : "+ Quick register new buyer"}
                  </span>
                </button>

                {selectedBuyer?.location ? (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedBuyer.location} ·{" "}
                    {BUYER_TYPE_META[selectedBuyer.buyerType]?.label ??
                      selectedBuyer.buyerType}
                  </span>
                ) : null}
              </div>

              {/* Inline Quick Register Buyer Card */}
              {quickOpen ? (
                <div className="rounded-xl border border-emerald-500/30 bg-white/95 p-3.5 shadow-sm dark:border-emerald-700/60 dark:bg-slate-900/95">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Quick Register New Buyer
                  </p>

                  {quickError ? (
                    <p
                      role="alert"
                      className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
                    >
                      {quickError}
                    </p>
                  ) : null}

                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="quick-buyer-name"
                        className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Buyer / Company Name{" "}
                        <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="quick-buyer-name"
                        type="text"
                        maxLength={160}
                        placeholder="e.g. Dambulla Fresh Wholesale"
                        value={quickName}
                        onChange={(e) => setQuickName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-buyer-phone"
                        className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Phone <span className="font-normal text-slate-400">(opt.)</span>
                      </label>
                      <input
                        id="quick-buyer-phone"
                        type="text"
                        maxLength={60}
                        placeholder="077 123 4567"
                        value={quickPhone}
                        onChange={(e) => setQuickPhone(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-buyer-location"
                        className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Location <span className="font-normal text-slate-400">(opt.)</span>
                      </label>
                      <input
                        id="quick-buyer-location"
                        type="text"
                        maxLength={160}
                        placeholder="Dambulla / Colombo"
                        value={quickLocation}
                        onChange={(e) => setQuickLocation(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-buyer-type"
                        className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Buyer Type
                      </label>
                      <select
                        id="quick-buyer-type"
                        value={quickType}
                        onChange={(e) => setQuickType(e.target.value)}
                        className={INPUT_CLASS}
                      >
                        {BUYER_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {BUYER_TYPE_META[t].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="quick-buyer-comm"
                        className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Default Comm %{" "}
                        <span className="font-normal text-slate-400">(opt.)</span>
                      </label>
                      <input
                        id="quick-buyer-comm"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder="e.g. 5.0"
                        value={quickCommRate}
                        onChange={(e) => setQuickCommRate(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={quickSaving}
                      onClick={() => setQuickOpen(false)}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={quickSaving}
                      onClick={handleQuickRegisterBuyer}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {quickSaving ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>Save &amp; Select Buyer</span>
                      )}
                    </button>
                  </div>
                </div>
              ) : null}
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
                    onChange={(e) =>
                      handleQtyOrPriceChange(soldQuantity, e.target.value)
                    }
                    className={`${INPUT_CLASS} pr-16 font-semibold`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    LKR
                  </span>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="sale-commission-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Seller Commission (LKR)
                  </label>
                  {selectedBuyer?.defaultCommissionRate !== null &&
                  selectedBuyer?.defaultCommissionRate !== undefined ? (
                    <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      Default: {selectedBuyer.defaultCommissionRate}%
                    </span>
                  ) : null}
                </div>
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
                    onChange={(e) => {
                      setCommissionManuallyEdited(true);
                      setSellerCommission(e.target.value);
                    }}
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
              disabled={submitting || quickSaving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || quickSaving || availableBatches.length === 0}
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
      plantingDateIso={props.plantingDateIso}
      harvestStocks={props.harvestStocks}
      editingSale={props.editingSale}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
