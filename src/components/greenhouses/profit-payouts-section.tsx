"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Coins,
  Loader2,
  Percent,
  Plus,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import { getColomboTodayString } from "@/lib/crop-routine-constants";
import { toCalendarDateKey } from "@/lib/date-integrity";
import {
  computeProfitDistributionSummary,
  formatRs,
  sortProfitPayoutsDescending,
  type ProfitPayoutManagerOption,
  type SerializedProfitPayout,
} from "@/lib/profit-payouts-constants";
import { roundCurrency } from "@/lib/sales-constants";

export interface ProfitPayoutCycleOption {
  id: string;
  cycleCode: string;
  cropName: string;
  plantingDate: string;
  status: string;
}

interface ProfitPayoutsSectionProps {
  greenhouseId: string;
  greenhouseCode: string;
  netProfit: number;
  netProfitLabel?: string;
  netProfitDescription?: string;
  scopeBadgeLabel?: string;
  payouts: readonly SerializedProfitPayout[];
  managers: readonly ProfitPayoutManagerOption[];
  currentUserRole?: Role;
  fixedCycle?: ProfitPayoutCycleOption | null;
  cycleOptions?: readonly ProfitPayoutCycleOption[];
  onPayoutCreated?: (payout: SerializedProfitPayout) => void;
  onPayoutDeleted?: (payout: SerializedProfitPayout) => void;
}

function getRoleShortLabel(role: string): string {
  if (role === "OWNER_ADMIN") return "Owner Admin";
  if (role === "FARM_MANAGER") return "Farm Manager";
  return role;
}

export function ProfitPayoutsSection({
  greenhouseId,
  greenhouseCode,
  netProfit,
  netProfitLabel = "Net Profit",
  netProfitDescription = "Total Sales − Total Expenses",
  scopeBadgeLabel,
  payouts,
  managers,
  currentUserRole,
  fixedCycle = null,
  cycleOptions = [],
  onPayoutCreated,
  onPayoutDeleted,
}: ProfitPayoutsSectionProps) {
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const isOwnerAdmin = currentUserRole === "OWNER_ADMIN";

  const sortedPayouts = useMemo(
    () => sortProfitPayoutsDescending(payouts),
    [payouts]
  );

  const summary = useMemo(
    () =>
      computeProfitDistributionSummary({
        netProfit,
        payouts: sortedPayouts,
        managers,
      }),
    [netProfit, sortedPayouts, managers]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedManagerId, setSelectedManagerId] = useState<string>(
    () => managers[0]?.id ?? ""
  );
  const [selectedCycleId, setSelectedCycleId] = useState<string>(
    () => fixedCycle?.id ?? ""
  );
  const [amountInput, setAmountInput] = useState<string>("");
  const [payoutDate, setPayoutDate] = useState<string>(todayStr);
  const [notesInput, setNotesInput] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        setModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, submitting]);

  const activeLinkedCycle = useMemo(() => {
    if (fixedCycle) return fixedCycle;
    if (!selectedCycleId) return null;
    return cycleOptions.find((c) => c.id === selectedCycleId) ?? null;
  }, [fixedCycle, selectedCycleId, cycleOptions]);

  const minDateBound = useMemo(() => {
    if (!activeLinkedCycle) return undefined;
    return toCalendarDateKey(activeLinkedCycle.plantingDate) ?? undefined;
  }, [activeLinkedCycle]);

  const halfRemaining = useMemo(() => {
    if (summary.remainingProfit <= 0) return 0;
    return roundCurrency(summary.remainingProfit / 2);
  }, [summary.remainingProfit]);

  function handleOpenModal() {
    setFormError(null);
    setSelectedManagerId(managers[0]?.id ?? "");
    setSelectedCycleId(fixedCycle?.id ?? "");
    setAmountInput("");
    const clampedDefaultDate =
      minDateBound && todayStr < minDateBound ? minDateBound : todayStr;
    setPayoutDate(clampedDefaultDate);
    setNotesInput("");
    setModalOpen(true);
  }

  function handleCycleSelectionChange(nextCycleId: string) {
    setSelectedCycleId(nextCycleId);
    const matched = cycleOptions.find((c) => c.id === nextCycleId);
    const plantingKey = matched
      ? toCalendarDateKey(matched.plantingDate)
      : null;
    if (plantingKey && payoutDate && payoutDate < plantingKey) {
      setPayoutDate(plantingKey > todayStr ? todayStr : plantingKey);
    }
  }

  function handleFillHalfRemaining() {
    if (halfRemaining <= 0) return;
    setAmountInput(
      Number.isInteger(halfRemaining)
        ? String(halfRemaining)
        : halfRemaining.toFixed(2)
    );
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!selectedManagerId) {
      setFormError("Please select a manager.");
      return;
    }

    const numericAmount = Number(amountInput);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError("Please enter a payout amount greater than 0.");
      return;
    }

    if (!payoutDate) {
      setFormError("Please select a valid payout date.");
      return;
    }

    if (payoutDate > todayStr) {
      setFormError("Payout date cannot be in the future.");
      return;
    }

    if (minDateBound && payoutDate < minDateBound) {
      setFormError(
        `Payout date (${payoutDate}) cannot precede the crop cycle planting date (${minDateBound}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/greenhouses/${greenhouseId}/profit-payouts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            cropCycleId: fixedCycle?.id ?? (selectedCycleId || null),
            managerId: selectedManagerId,
            amount: numericAmount,
            payoutDate,
            notes: notesInput.trim() || null,
          }),
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        payout?: SerializedProfitPayout;
      };

      if (!response.ok || !data.payout) {
        setFormError(data.error || "Unable to record profit share.");
        return;
      }

      onPayoutCreated?.(data.payout);
      setModalOpen(false);
      toast.success("Profit Share Recorded", {
        description: `${data.payout.managerName} · ${formatRs(data.payout.amount, { compact: true })}`,
      });
    } catch {
      setFormError("Network error while recording profit share.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete(payout: SerializedProfitPayout) {
    setDeletingId(payout.id);
    try {
      const response = await fetch(`/api/profit-payouts/${payout.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        deletedId?: string;
      };

      if (!response.ok) {
        toast.error("Could Not Delete Payout", {
          description: data.error || "Unable to delete profit payout entry.",
        });
        return;
      }

      setConfirmDeleteId(null);
      onPayoutDeleted?.(payout);
      toast.success("Profit Share Deleted", {
        description: `Removed ${formatRs(payout.amount, { compact: true })} payout for ${payout.managerName}.`,
      });
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete profit payout right now.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const isProfitPositive = summary.netProfit >= 0;
  const isOverDistributed = summary.remainingProfit < 0;

  return (
    <section
      aria-label="Profit sharing and manager payouts"
      className="rounded-2xl border border-white/70 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-emerald-950/[0.06] pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Profit Sharing &amp; Payouts
            </h2>
            <span className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
              {scopeBadgeLabel ??
                (fixedCycle ? fixedCycle.cycleCode : greenhouseCode)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Track equal or unequal profit splits between managers without
            changing Operating Expenses or Net Profit.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenModal}
          disabled={managers.length === 0}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Record Profit Share</span>
        </button>
      </div>

      {/* 3 Simple Summary Metrics */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* Metric 1: Net Profit */}
        <div className="rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {netProfitLabel}
            </span>
            <Coins
              className={`h-4 w-4 ${
                isProfitPositive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-1.5 text-lg font-extrabold tabular-nums ${
              isProfitPositive
                ? "text-slate-900 dark:text-slate-100"
                : "text-rose-700 dark:text-rose-400"
            }`}
          >
            {formatRs(summary.netProfit)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {netProfitDescription}
          </p>
        </div>

        {/* Metric 2: Total Distributed + Per-Manager % Split Badges */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-800/70 dark:bg-emerald-950/35">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Total Distributed
            </span>
            <Percent
              className="h-4 w-4 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
          </div>
          <p className="mt-1.5 text-lg font-extrabold tabular-nums text-emerald-950 dark:text-emerald-100">
            {formatRs(summary.totalDistributed)}
          </p>
          {summary.managerShares.length === 0 ? (
            <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              No manager payouts recorded yet
            </p>
          ) : (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {summary.managerShares.map((share) => (
                <span
                  key={share.managerId}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-slate-900/90 dark:text-emerald-200"
                >
                  <span>{share.managerName}:</span>
                  <span className="tabular-nums">
                    {formatRs(share.totalAmount, { compact: true })}
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    ({share.sharePct.toFixed(0)}%)
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Metric 3: Remaining Profit */}
        <div
          className={`rounded-xl border p-3.5 ${
            isOverDistributed
              ? "border-rose-200 bg-rose-50/70 dark:border-rose-800/70 dark:bg-rose-950/35"
              : "border-emerald-950/[0.08] bg-[#F8FAF9] dark:border-slate-800 dark:bg-slate-800/60"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-semibold uppercase tracking-wider ${
                isOverDistributed
                  ? "text-rose-700 dark:text-rose-300"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              Remaining Profit
            </span>
            <Wallet
              className={`h-4 w-4 ${
                isOverDistributed
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-teal-600 dark:text-teal-400"
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-1.5 text-lg font-extrabold tabular-nums ${
              isOverDistributed
                ? "text-rose-800 dark:text-rose-200"
                : "text-slate-900 dark:text-slate-100"
            }`}
          >
            {formatRs(summary.remainingProfit)}
          </p>
          <p
            className={`mt-0.5 text-[11px] ${
              isOverDistributed
                ? "text-rose-700 dark:text-rose-300"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {isOverDistributed
              ? "Distributed exceeds current Net Profit"
              : "Net Profit − Total Distributed"}
          </p>
        </div>
      </div>

      {/* Compact History Table */}
      <div className="mt-4">
        {sortedPayouts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-emerald-950/[0.1] bg-[#F8FAF9]/70 px-4 py-5 text-center dark:border-slate-800 dark:bg-slate-800/30">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              No profit payouts logged yet
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Use &ldquo;+ Record Profit Share&rdquo; to log equal (50/50) or
              custom manager profit distributions.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-hidden rounded-xl border border-emerald-950/[0.08] bg-white/80 dark:border-slate-800 dark:bg-slate-900/70">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th scope="col" className="px-3 py-2.5">
                      Date
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Manager Name
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Crop Cycle
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Amount (Rs.)
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Note
                    </th>
                    {isOwnerAdmin ? (
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Action
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {sortedPayouts.map((payout) => {
                    const confirming = confirmDeleteId === payout.id;
                    const isDeleting = deletingId === payout.id;
                    return (
                      <tr
                        key={payout.id}
                        className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/45"
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          {formatCycleDate(payout.payoutDate)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {payout.managerName}
                          </span>
                          <span className="ml-1.5 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                            {payout.managerUserCode}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          {payout.cycleCode ? (
                            <span className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                              {payout.cycleCode}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              General
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatRs(payout.amount)}
                        </td>
                        <td className="max-w-[260px] truncate px-3 py-2.5 text-slate-600 dark:text-slate-300">
                          {payout.notes || "—"}
                        </td>
                        {isOwnerAdmin ? (
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            {confirming ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(payout)}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  <span>Delete</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex min-h-[30px] items-center rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(payout.id)}
                                aria-label={`Delete payout for ${payout.managerName}`}
                                title="Delete payout entry"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-2.5 lg:hidden">
              {sortedPayouts.map((payout) => {
                const confirming = confirmDeleteId === payout.id;
                const isDeleting = deletingId === payout.id;
                return (
                  <div
                    key={payout.id}
                    className="rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-slate-100">
                          {payout.managerName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {formatCycleDate(payout.payoutDate)}
                          {payout.cycleCode ? ` · ${payout.cycleCode}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRs(payout.amount)}
                      </span>
                    </div>

                    {payout.notes ? (
                      <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {payout.notes}
                      </p>
                    ) : null}

                    {isOwnerAdmin ? (
                      <div className="mt-2 flex justify-end border-t border-emerald-950/[0.06] pt-2 dark:border-slate-700/60">
                        {confirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleConfirmDelete(payout)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              {isDeleting ? "Deleting..." : "Confirm Delete"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(payout.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Quick Record Profit Share Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-profit-share-title"
            className="w-full max-w-md rounded-2xl border border-white/80 bg-white/95 p-5 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95"
          >
            <div className="flex items-start justify-between gap-3 border-b border-emerald-950/[0.08] pb-3 dark:border-slate-800">
              <div>
                <h3
                  id="record-profit-share-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Record Profit Share
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Remaining Profit:{" "}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatRs(summary.remainingProfit)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {formError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {formError}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="payout-manager-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Manager <span className="text-rose-500">*</span>
                </label>
                <select
                  id="payout-manager-select"
                  value={selectedManagerId}
                  onChange={(e) => setSelectedManagerId(e.target.value)}
                  required
                  className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Select manager...</option>
                  {managers.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.name} ({getRoleShortLabel(mgr.role)} · {mgr.userCode})
                    </option>
                  ))}
                </select>
              </div>

              {!fixedCycle && cycleOptions.length > 0 ? (
                <div>
                  <label
                    htmlFor="payout-cycle-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Crop Cycle{" "}
                    <span className="font-normal text-slate-400">
                      (Optional)
                    </span>
                  </label>
                  <select
                    id="payout-cycle-select"
                    value={selectedCycleId}
                    onChange={(e) => handleCycleSelectionChange(e.target.value)}
                    className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">None (Greenhouse-level split)</option>
                    {cycleOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.cycleCode} · {c.cropName} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="payout-amount-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Amount (Rs.) <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    disabled={halfRemaining <= 0}
                    onClick={handleFillHalfRemaining}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 dark:hover:bg-emerald-900/60 cursor-pointer"
                  >
                    <span>
                      50% of Remaining (
                      {formatRs(halfRemaining, { compact: true })})
                    </span>
                  </button>
                </div>
                <input
                  id="payout-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="e.g., 50000"
                  className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular-nums text-slate-900 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Use 50% of Remaining for an equal split, or enter any custom
                  amount for an unequal split.
                </p>
              </div>

              <div>
                <label
                  htmlFor="payout-date-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="payout-date-input"
                  type="date"
                  required
                  max={todayStr}
                  min={minDateBound}
                  value={payoutDate}
                  onChange={(e) => setPayoutDate(e.target.value)}
                  className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="payout-note-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Note{" "}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="payout-note-input"
                  type="text"
                  maxLength={500}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="e.g., Oct Harvest Split"
                  className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-emerald-950/[0.08] pt-3.5 dark:border-slate-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Profit Share</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
