"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Building2,
  Loader2,
  MapPin,
  Percent,
  Phone,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  BUYER_TYPES,
  BUYER_TYPE_META,
  type SerializedBuyer,
} from "@/lib/buyers-constants";

interface BuyerDrawerProps {
  open: boolean;
  editingBuyer: SerializedBuyer | null;
  onClose: () => void;
  onSaved: (buyer: SerializedBuyer, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function BuyerDrawerInner({
  editingBuyer,
  onClose,
  onSaved,
}: Omit<BuyerDrawerProps, "open">) {
  const isEditing = Boolean(editingBuyer);

  const [name, setName] = useState(() => editingBuyer?.name ?? "");
  const [contactPerson, setContactPerson] = useState(
    () => editingBuyer?.contactPerson ?? ""
  );
  const [phone, setPhone] = useState(() => editingBuyer?.phone ?? "");
  const [location, setLocation] = useState(() => editingBuyer?.location ?? "");
  const [buyerType, setBuyerType] = useState(
    () => editingBuyer?.buyerType ?? "WHOLESALE"
  );
  const [defaultCommissionRate, setDefaultCommissionRate] = useState(() =>
    editingBuyer?.defaultCommissionRate !== null &&
    editingBuyer?.defaultCommissionRate !== undefined
      ? String(editingBuyer.defaultCommissionRate)
      : ""
  );
  const [notes, setNotes] = useState(() => editingBuyer?.notes ?? "");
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage("Buyer or company name must be at least 2 characters.");
      return;
    }

    const parsedRate = defaultCommissionRate.trim()
      ? Number(defaultCommissionRate.trim())
      : null;
    if (
      parsedRate !== null &&
      (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)
    ) {
      setErrorMessage("Default commission rate must be between 0% and 100%.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingBuyer
        ? `/api/buyers/${editingBuyer.id}`
        : "/api/buyers";
      const method = editingBuyer ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          contactPerson: contactPerson.trim() || null,
          phone: phone.trim() || null,
          location: location.trim() || null,
          buyerType,
          defaultCommissionRate: parsedRate,
          notes: notes.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        buyer?: SerializedBuyer;
      };

      if (!response.ok || !data.buyer) {
        const msg = data.error || "Unable to save buyer record.";
        setErrorMessage(msg);
        toast.error(isEditing ? "Update Failed" : "Registration Failed", {
          description: msg,
        });
        return;
      }

      onSaved(data.buyer, isEditing ? "edit" : "create");
    } catch {
      const msg = "Network error while saving buyer.";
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
      aria-labelledby="buyer-drawer-title"
    >
      <div
        onClick={handleClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-emerald-950/35 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      <aside
        className={`relative z-10 flex h-full w-full max-w-lg flex-col border-l border-white/70 bg-white/95 shadow-2xl backdrop-blur-xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900/95 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {isEditing
                ? `Editing ${editingBuyer?.buyerCode}`
                : "Buyer Directory"}
            </p>
            <h2
              id="buyer-drawer-title"
              className="mt-0.5 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <Building2
                className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{isEditing ? "Edit Buyer" : "Register Buyer"}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close buyer drawer"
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

            <div>
              <label
                htmlFor="buyer-name-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <Building2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>
                  Buyer / Company Name <span className="text-rose-600">*</span>
                </span>
              </label>
              <input
                id="buyer-name-input"
                type="text"
                required
                maxLength={160}
                disabled={submitting}
                placeholder="e.g. Dambulla Dedicated Economic Centre"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="buyer-type-select"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Buyer Type
                </label>
                <select
                  id="buyer-type-select"
                  disabled={submitting}
                  value={buyerType}
                  onChange={(e) => setBuyerType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {BUYER_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {BUYER_TYPE_META[type].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="buyer-comm-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Percent className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>
                    Default Commission %{" "}
                    <span className="font-normal text-slate-400">(opt.)</span>
                  </span>
                </label>
                <div className="relative flex items-center">
                  <input
                    id="buyer-comm-input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.1"
                    disabled={submitting}
                    placeholder="e.g. 5.0"
                    value={defaultCommissionRate}
                    onChange={(e) => setDefaultCommissionRate(e.target.value)}
                    className={`${INPUT_CLASS} pr-12`}
                  />
                  <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="buyer-contact-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    Contact Person{" "}
                    <span className="font-normal text-slate-400">(opt.)</span>
                  </span>
                </label>
                <input
                  id="buyer-contact-input"
                  type="text"
                  maxLength={120}
                  disabled={submitting}
                  placeholder="e.g. Kamal Perera"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="buyer-phone-input"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    Phone{" "}
                    <span className="font-normal text-slate-400">(opt.)</span>
                  </span>
                </label>
                <input
                  id="buyer-phone-input"
                  type="text"
                  maxLength={60}
                  disabled={submitting}
                  placeholder="e.g. 077 234 5678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="buyer-location-input"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  Location / Market{" "}
                  <span className="font-normal text-slate-400">(opt.)</span>
                </span>
              </label>
              <input
                id="buyer-location-input"
                type="text"
                maxLength={160}
                disabled={submitting}
                placeholder="e.g. Peliyagoda Manning Market"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="buyer-notes-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Notes{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="buyer-notes-input"
                rows={3}
                maxLength={1000}
                disabled={submitting}
                placeholder="Commission agreement terms, credit window, preferred crops..."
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
                  <span>{isEditing ? "Saving..." : "Registering..."}</span>
                </>
              ) : (
                <span>{isEditing ? "Save Buyer Changes" : "Register Buyer"}</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function BuyerDrawer(props: BuyerDrawerProps) {
  if (!props.open) {
    return null;
  }

  return (
    <BuyerDrawerInner
      key={props.editingBuyer?.id ?? "new"}
      editingBuyer={props.editingBuyer}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
