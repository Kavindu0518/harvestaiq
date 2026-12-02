import { AccountStatus, Role } from "@prisma/client";
import { z } from "zod";
import { getColomboTodayString } from "./crop-routine-constants";
import { parseIsoCalendarDate } from "./harvests";
import { prisma } from "./prisma";
import type {
  ProfitPayoutManagerOption,
  SerializedProfitPayout,
} from "./profit-payouts-constants";
import { roundCurrency } from "./sales-constants";
import { objectIdSchema } from "./validation";

export function serializeProfitPayout(record: {
  id: string;
  greenhouseId: string;
  cropCycleId: string | null;
  cropCycle?: { cycleCode: string; cropName: string } | null;
  managerId: string;
  manager: {
    id: string;
    name: string;
    userCode: string;
    role: Role;
  };
  amount: number;
  payoutDate: Date;
  notes: string | null;
  recordedById: string;
  recordedBy: {
    name: string;
  };
  createdAt: Date;
}): SerializedProfitPayout {
  return {
    id: record.id,
    greenhouseId: record.greenhouseId,
    cropCycleId: record.cropCycleId,
    cycleCode: record.cropCycle?.cycleCode ?? null,
    cropName: record.cropCycle?.cropName ?? null,
    managerId: record.managerId,
    managerName: record.manager.name,
    managerUserCode: record.manager.userCode,
    managerRole: record.manager.role,
    amount: roundCurrency(record.amount),
    payoutDate: record.payoutDate.toISOString(),
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedBy.name,
    createdAt: record.createdAt.toISOString(),
  };
}

export const createProfitPayoutSchema = z.object({
  cropCycleId: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || objectIdSchema.safeParse(val).success,
      "Invalid crop cycle identifier."
    )
    .optional(),
  managerId: z
    .string()
    .trim()
    .refine(
      (val) => objectIdSchema.safeParse(val).success,
      "Please select a valid manager."
    ),
  amount: z
    .union([z.number(), z.string()])
    .transform((val) => {
      if (typeof val === "number") return val;
      const trimmed = val.trim();
      if (!trimmed) return Number.NaN;
      return Number(trimmed);
    })
    .refine(
      (val) => Number.isFinite(val) && val > 0,
      "Amount (Rs.) must be greater than 0."
    )
    .refine(
      (val) => val <= 1_000_000_000,
      "Amount (Rs.) must be 1,000,000,000 or less."
    )
    .transform(roundCurrency),
  payoutDate: z
    .union([z.string(), z.date()])
    .transform((val) => parseIsoCalendarDate(val))
    .refine(
      (val): val is Date => val !== null,
      "Please enter a valid payout date."
    )
    .refine(
      (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
      "Payout date cannot be in the future."
    ),
  notes: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= 500,
      "Note must be at most 500 characters."
    )
    .optional(),
});

export async function listAssignedManagersForGreenhouse(
  greenhouseCode: string
): Promise<ProfitPayoutManagerOption[]> {
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      accountStatus: AccountStatus.ACTIVE,
      role: { in: [Role.FARM_MANAGER, Role.OWNER_ADMIN] },
    },
    select: {
      id: true,
      userCode: true,
      name: true,
      role: true,
      assignedGreenhouses: true,
    },
    orderBy: [{ name: "asc" }],
  });

  const eligible = users.filter((u) => {
    if (u.role === Role.FARM_MANAGER) {
      return (
        u.assignedGreenhouses.includes("ALL") ||
        u.assignedGreenhouses.includes(greenhouseCode)
      );
    }
    return u.role === Role.OWNER_ADMIN;
  });

  eligible.sort((a, b) => {
    if (a.role !== b.role) {
      return a.role === Role.FARM_MANAGER ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return eligible.map((u) => ({
    id: u.id,
    userCode: u.userCode,
    name: u.name,
    role: u.role,
  }));
}

export async function listProfitPayoutsForGreenhouse(
  greenhouseId: string,
  greenhouseCode: string,
  cropCycleId?: string | null
): Promise<{
  payouts: SerializedProfitPayout[];
  managers: ProfitPayoutManagerOption[];
}> {
  const [rows, managers] = await Promise.all([
    prisma.profitPayout.findMany({
      where: {
        greenhouseId,
        ...(cropCycleId ? { cropCycleId } : {}),
      },
      orderBy: [{ payoutDate: "desc" }, { createdAt: "desc" }],
      include: {
        cropCycle: {
          select: {
            cycleCode: true,
            cropName: true,
          },
        },
        manager: {
          select: {
            id: true,
            name: true,
            userCode: true,
            role: true,
          },
        },
        recordedBy: {
          select: {
            name: true,
          },
        },
      },
    }),
    listAssignedManagersForGreenhouse(greenhouseCode),
  ]);

  return {
    payouts: rows.map(serializeProfitPayout),
    managers,
  };
}
