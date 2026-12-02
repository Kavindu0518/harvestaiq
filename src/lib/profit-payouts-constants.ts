import { roundCurrency } from "./sales-constants";

export interface SerializedProfitPayout {
  id: string;
  greenhouseId: string;
  cropCycleId: string | null;
  cycleCode: string | null;
  cropName: string | null;
  managerId: string;
  managerName: string;
  managerUserCode: string;
  managerRole: string;
  amount: number;
  payoutDate: string;
  notes: string | null;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

export interface ProfitPayoutManagerOption {
  id: string;
  userCode: string;
  name: string;
  role: string;
}

export interface ManagerPayoutShare {
  managerId: string;
  managerName: string;
  managerUserCode: string;
  totalAmount: number;
  sharePct: number;
  payoutCount: number;
}

export interface ProfitDistributionSummary {
  netProfit: number;
  totalDistributed: number;
  remainingProfit: number;
  managerShares: ManagerPayoutShare[];
}

export function formatRs(
  value: number,
  options?: { compact?: boolean }
): string {
  const rounded = roundCurrency(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(rounded);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.001;
  const formatted =
    options?.compact && isWhole
      ? Math.round(abs).toLocaleString("en-US")
      : abs.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return rounded < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

export function computeProfitDistributionSummary(params: {
  netProfit: number;
  payouts: readonly SerializedProfitPayout[];
  managers?: readonly ProfitPayoutManagerOption[];
}): ProfitDistributionSummary {
  const netProfit = roundCurrency(
    Number.isFinite(params.netProfit) ? params.netProfit : 0
  );

  let rawDistributed = 0;
  const byManager = new Map<
    string,
    {
      managerId: string;
      managerName: string;
      managerUserCode: string;
      totalAmount: number;
      payoutCount: number;
    }
  >();

  for (const payout of params.payouts) {
    const amt = roundCurrency(
      Number.isFinite(payout.amount) ? payout.amount : 0
    );
    rawDistributed += amt;

    const existing = byManager.get(payout.managerId);
    if (existing) {
      existing.totalAmount = roundCurrency(existing.totalAmount + amt);
      existing.payoutCount += 1;
    } else {
      byManager.set(payout.managerId, {
        managerId: payout.managerId,
        managerName: payout.managerName,
        managerUserCode: payout.managerUserCode,
        totalAmount: amt,
        payoutCount: 1,
      });
    }
  }

  // Include assigned FARM_MANAGERs with 0 payouts when at least one payout exists
  // so equal/unequal split gaps between partners remain immediately visible.
  if (params.payouts.length > 0 && params.managers) {
    for (const mgr of params.managers) {
      if (mgr.role === "FARM_MANAGER" && !byManager.has(mgr.id)) {
        byManager.set(mgr.id, {
          managerId: mgr.id,
          managerName: mgr.name,
          managerUserCode: mgr.userCode,
          totalAmount: 0,
          payoutCount: 0,
        });
      }
    }
  }

  const totalDistributed = roundCurrency(rawDistributed);
  const remainingProfit = roundCurrency(netProfit - totalDistributed);

  const managerShares: ManagerPayoutShare[] = Array.from(byManager.values())
    .map((entry) => ({
      ...entry,
      sharePct:
        totalDistributed > 0
          ? Math.round(
              ((entry.totalAmount / totalDistributed) * 100 + Number.EPSILON) *
                10
            ) / 10
          : 0,
    }))
    .sort((a, b) => {
      if (b.totalAmount !== a.totalAmount) {
        return b.totalAmount - a.totalAmount;
      }
      return a.managerName.localeCompare(b.managerName);
    });

  return {
    netProfit,
    totalDistributed,
    remainingProfit,
    managerShares,
  };
}

export function sortProfitPayoutsDescending(
  items: readonly SerializedProfitPayout[]
): SerializedProfitPayout[] {
  return [...items].sort((a, b) => {
    const dateDiff =
      new Date(b.payoutDate).getTime() - new Date(a.payoutDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
