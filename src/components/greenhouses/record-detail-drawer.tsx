"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Calendar,
  ClipboardList,
  Clock,
  DollarSign,
  FileText,
  PackageMinus,
  Pencil,
  Receipt,
  User,
  Wheat,
  X,
} from "lucide-react";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  getDailyActivityTypeMeta,
  type SerializedDailyActivity,
} from "@/lib/daily-activities-constants";
import {
  getExpenseCategoryMeta,
  getPaymentMethodLabel,
  type SerializedExpense,
} from "@/lib/expenses-constants";
import {
  formatHarvestKg,
  getDisposalReasonMeta,
  getHarvestQualityMeta,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "@/lib/harvests-constants";
import { formatLkr, type SerializedSale } from "@/lib/sales-constants";

export type RecordDetailTarget =
  | {
      kind: "HARVEST";
      record: SerializedHarvest;
      cycleCode: string;
    }
  | {
      kind: "DISPOSAL";
      record: SerializedHarvestDisposal;
      cycleCode: string;
    }
  | {
      kind: "SALE";
      record: SerializedSale;
      cycleCode: string;
    }
  | {
      kind: "EXPENSE";
      record: SerializedExpense;
      cycleCode?: string;
    }
  | {
      kind: "ACTIVITY";
      record: SerializedDailyActivity;
      cycleCode: string;
    };

interface RecordDetailDrawerProps {
  target: RecordDetailTarget | null;
  onClose: () => void;
  onEdit?: () => void;
}

function formatAuditTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  }).format(dt);
}

function DetailField({
  label,
  value,
  valueClassName = "text-slate-900 dark:text-slate-100",
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div>
      <dt className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
        {label}
      </dt>
      <dd className={`mt-0.5 text-xs font-semibold ${valueClassName}`}>
        {value}
      </dd>
    </div>
  );
}

function RecordDetailDrawerInner({
  target,
  onClose,
  onEdit,
}: {
  target: RecordDetailTarget;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const handleClose = useCallback(() => {
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 200);
  }, [onClose]);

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

  const meta = (() => {
    switch (target.kind) {
      case "HARVEST": {
        const grade = getHarvestQualityMeta(target.record.qualityGrade);
        return {
          eyebrow: `${target.cycleCode} · HARVEST BATCH RECORD`,
          code: target.record.harvestCode,
          title: `${target.record.cropName} Harvest`,
          Icon: Wheat,
          badgeLabel: grade.label,
          badgeClass: grade.badgeClass,
          notes: target.record.notes,
          recordedBy: target.record.recordedByName,
          createdAt: target.record.createdAt,
          updatedAt: target.record.updatedAt,
        };
      }
      case "DISPOSAL": {
        const reason = getDisposalReasonMeta(target.record.reason);
        return {
          eyebrow: `${target.cycleCode} · NON-SALE STOCK ADJUSTMENT`,
          code: target.record.disposalCode,
          title: `${reason.label}`,
          Icon: PackageMinus,
          badgeLabel: reason.shortLabel,
          badgeClass: reason.badgeClass,
          notes: target.record.recipientOrNote,
          recordedBy: target.record.recordedByName,
          createdAt: target.record.createdAt,
          updatedAt: target.record.updatedAt,
        };
      }
      case "SALE": {
        const grade = getHarvestQualityMeta(target.record.harvest.qualityGrade);
        return {
          eyebrow: `${target.cycleCode} · COMMERCIAL SALE RECORD`,
          code: target.record.saleCode,
          title: target.record.buyerName,
          Icon: DollarSign,
          badgeLabel: `${target.record.harvest.harvestCode} · ${grade.label}`,
          badgeClass: grade.badgeClass,
          notes: target.record.notes,
          recordedBy: target.record.recordedByName,
          createdAt: target.record.createdAt,
          updatedAt: target.record.updatedAt,
        };
      }
      case "EXPENSE": {
        const cat = getExpenseCategoryMeta(
          target.record.category,
          target.record.scope
        );
        return {
          eyebrow:
            target.record.scope === "CROP_CYCLE"
              ? `${target.cycleCode ?? "CROP CYCLE"} · DIRECT EXPENSE RECORD`
              : "GREENHOUSE GENERAL & OVERHEAD EXPENSE",
          code: target.record.expenseCode,
          title: target.record.description,
          Icon: Receipt,
          badgeLabel: cat.label,
          badgeClass: cat.badgeClass,
          notes: target.record.notes,
          recordedBy: target.record.recordedByName,
          createdAt: target.record.createdAt,
          updatedAt: target.record.updatedAt,
        };
      }
      case "ACTIVITY": {
        const typeMeta = getDailyActivityTypeMeta(target.record.activityType);
        return {
          eyebrow: `${target.cycleCode} · DAILY FIELD ACTIVITY`,
          code: target.record.activityCode,
          title: target.record.title,
          Icon: ClipboardList,
          badgeLabel: typeMeta.label,
          badgeClass: typeMeta.badgeClass,
          notes: target.record.notes,
          recordedBy: target.record.recordedByName,
          createdAt: target.record.createdAt,
          updatedAt: target.record.updatedAt,
        };
      }
    }
  })();

  const HeaderIcon = meta.Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-detail-drawer-title"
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
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {meta.eyebrow}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-lg border border-emerald-200/80 bg-emerald-50/80 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {meta.code}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
              >
                {meta.badgeLabel}
              </span>
            </div>
            <h2
              id="record-detail-drawer-title"
              className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              <HeaderIcon
                className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="truncate">{meta.title}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close record details"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {target.kind === "HARVEST" ? (
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Yield &amp; Stock Breakdown
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <DetailField
                  label="Harvest Date"
                  value={formatCycleDate(target.record.harvestDate)}
                />
                <DetailField
                  label="Crop Cycle"
                  value={target.cycleCode}
                />
                <DetailField
                  label="Crop Name"
                  value={target.record.cropName}
                />
                <DetailField
                  label="Quality Grade"
                  value={getHarvestQualityMeta(target.record.qualityGrade).optionLabel}
                />
                <DetailField
                  label="Total Harvested"
                  value={`${formatHarvestKg(target.record.harvestQuantity)} kg`}
                  valueClassName="text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <DetailField
                  label="Sold Quantity"
                  value={`${formatHarvestKg(target.record.soldQuantity)} kg`}
                  valueClassName="text-emerald-700 dark:text-emerald-400 tabular-nums"
                />
                <DetailField
                  label="Disposed / Gifted"
                  value={`${formatHarvestKg(target.record.disposedQuantity)} kg`}
                  valueClassName="text-amber-700 dark:text-amber-300 tabular-nums"
                />
                <DetailField
                  label="Remaining Available"
                  value={`${formatHarvestKg(target.record.remainingQuantity)} kg`}
                  valueClassName="text-sky-700 dark:text-sky-300 tabular-nums"
                />
              </dl>
            </section>
          ) : null}

          {target.kind === "DISPOSAL" ? (
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Adjustment Details
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <DetailField
                  label="Adjustment Date"
                  value={formatCycleDate(target.record.disposalDate)}
                />
                <DetailField
                  label="Quantity Adjusted"
                  value={`${formatHarvestKg(target.record.quantity)} kg`}
                  valueClassName="text-amber-700 dark:text-amber-300 tabular-nums"
                />
                <DetailField
                  label="Linked Harvest Batch"
                  value={`${target.record.harvest.harvestCode} · ${target.record.harvest.cropName}`}
                />
                <DetailField
                  label="Batch Grade"
                  value={
                    getHarvestQualityMeta(target.record.harvest.qualityGrade)
                      .label
                  }
                />
                <DetailField
                  label="Adjustment Reason"
                  value={getDisposalReasonMeta(target.record.reason).label}
                />
                <DetailField label="Crop Cycle" value={target.cycleCode} />
              </dl>
            </section>
          ) : null}

          {target.kind === "SALE" ? (
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Financial &amp; Buyer Breakdown
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <DetailField
                  label="Sale Date"
                  value={formatCycleDate(target.record.saleDate)}
                />
                <DetailField
                  label="Linked Harvest Batch"
                  value={`${target.record.harvest.harvestCode} · ${target.record.harvest.cropName}`}
                />
                <DetailField
                  label="Buyer Name / Company"
                  value={target.record.buyerName}
                />
                <DetailField
                  label="Buyer Contact"
                  value={target.record.buyerContact || "—"}
                />
                <DetailField
                  label="Sold Quantity"
                  value={`${formatHarvestKg(target.record.soldQuantity)} kg`}
                  valueClassName="text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <DetailField
                  label="Unit Price / kg"
                  value={formatLkr(target.record.pricePerKg)}
                  valueClassName="text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <DetailField
                  label="Gross Sales"
                  value={formatLkr(target.record.grossSales)}
                  valueClassName="text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <DetailField
                  label="Seller Commission"
                  value={formatLkr(target.record.sellerCommission)}
                  valueClassName="text-amber-700 dark:text-amber-300 tabular-nums"
                />
                <div className="col-span-2 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5 dark:border-emerald-800 dark:bg-emerald-950/50">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Net Realized Revenue
                  </dt>
                  <dd className="mt-0.5 text-base font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {formatLkr(target.record.netRevenue)}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          {target.kind === "EXPENSE" ? (
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Expense &amp; Payment Breakdown
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <DetailField
                  label="Expense Date"
                  value={formatCycleDate(target.record.expenseDate)}
                />
                <DetailField
                  label="Scope"
                  value={
                    target.record.scope === "CROP_CYCLE"
                      ? `Crop Cycle (${target.cycleCode ?? "Direct"})`
                      : "Greenhouse General Overhead"
                  }
                />
                <div className="col-span-2">
                  <DetailField
                    label="Description"
                    value={target.record.description}
                  />
                </div>
                <DetailField
                  label="Vendor / Payee"
                  value={target.record.vendorOrPayee || "—"}
                />
                <DetailField
                  label="Payment Method"
                  value={getPaymentMethodLabel(target.record.paymentMethod)}
                />
                <div className="col-span-2 rounded-xl border border-rose-200/80 bg-rose-50/80 px-3.5 py-2.5 dark:border-rose-800/70 dark:bg-rose-950/40">
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                    Total Expenditure
                  </dt>
                  <dd className="mt-0.5 text-base font-extrabold text-rose-800 dark:text-rose-200 tabular-nums">
                    {formatLkr(target.record.amount)}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          {target.kind === "ACTIVITY" ? (
            <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Field Activity Details
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <DetailField
                  label="Activity Date"
                  value={formatCycleDate(target.record.activityDate)}
                />
                <DetailField
                  label="Activity Type"
                  value={getDailyActivityTypeMeta(target.record.activityType).label}
                />
                <DetailField label="Crop Cycle" value={target.cycleCode} />
                <DetailField
                  label="Logged By"
                  value={target.record.recordedByName}
                />
                <div className="col-span-2">
                  <DetailField
                    label="Task Summary"
                    value={target.record.title}
                  />
                </div>
              </dl>
            </section>
          ) : null}

          {/* Full Notes / Remarks */}
          <section className="rounded-2xl border border-emerald-950/[0.08] bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {target.kind === "DISPOSAL"
                  ? "Recipient & Audit Notes"
                  : "Full Notes / Remarks"}
              </span>
            </h3>
            <p
              className={`mt-2 whitespace-pre-wrap text-xs leading-relaxed ${
                meta.notes
                  ? "text-slate-700 dark:text-slate-200"
                  : "italic text-slate-400 dark:text-slate-500"
              }`}
            >
              {meta.notes || "No notes recorded"}
            </p>
          </section>

          {/* Audit Metadata */}
          <section className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audit Metadata
            </h3>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Recorded By</span>
                </dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {meta.recordedBy}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Created At</span>
                </dt>
                <dd className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                  {formatAuditTimestamp(meta.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Last Updated</span>
                </dt>
                <dd className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                  {formatAuditTimestamp(meta.updatedAt)}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse gap-2 border-t border-emerald-950/[0.08] px-5 py-4 dark:border-slate-800 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Close
          </button>

          {onEdit ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Record</span>
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}

export function RecordDetailDrawer({
  target,
  onClose,
  onEdit,
}: RecordDetailDrawerProps) {
  if (!target) {
    return null;
  }

  return (
    <RecordDetailDrawerInner
      key={`${target.kind}-${target.record.id}`}
      target={target}
      onClose={onClose}
      onEdit={onEdit}
    />
  );
}
