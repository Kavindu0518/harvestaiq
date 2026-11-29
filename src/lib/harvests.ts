import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { getColomboTodayString } from "./crop-routine-constants";
import {
  computeHarvestSummary,
  DISPOSAL_REASONS,
  HARVEST_QUALITY_GRADES,
  roundHarvestKg,
  type HarvestSummary,
  type SerializedHarvest,
  type SerializedHarvestDisposal,
} from "./harvests-constants";
import { prisma } from "./prisma";
import { objectIdSchema } from "./validation";

const HARVEST_CODE_PREFIX = "HRV-";
const DISPOSAL_CODE_PREFIX = "DSP-";

export interface HarvestActor {
  id: string;
  name: string;
  email: string;
  role: Role;
  assignedGreenhouses: string[];
}

export function serializeHarvest(
  record: {
    id: string;
    harvestCode: string;
    cropCycleId: string;
    harvestDate: Date;
    cropName: string;
    harvestQuantity: number;
    qualityGrade: string;
    notes: string | null;
    recordedById: string | null;
    recordedByName: string;
    createdAt: Date;
    updatedAt: Date;
  },
  soldQuantityRaw = 0,
  disposedQuantityRaw = 0
): SerializedHarvest {
  const soldQuantity = roundHarvestKg(soldQuantityRaw);
  const disposedQuantity = roundHarvestKg(disposedQuantityRaw);
  const remainingQuantity = Math.max(
    0,
    roundHarvestKg(record.harvestQuantity - soldQuantity - disposedQuantity)
  );

  return {
    id: record.id,
    harvestCode: record.harvestCode,
    cropCycleId: record.cropCycleId,
    harvestDate: record.harvestDate.toISOString(),
    cropName: record.cropName,
    harvestQuantity: record.harvestQuantity,
    soldQuantity,
    disposedQuantity,
    remainingQuantity,
    qualityGrade: record.qualityGrade,
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function serializeHarvestDisposal(record: {
  id: string;
  disposalCode: string;
  cropCycleId: string;
  harvestId: string;
  harvest: {
    id: string;
    harvestCode: string;
    harvestDate: Date;
    qualityGrade: string;
    cropName: string;
  };
  disposalDate: Date;
  quantity: number;
  reason: string;
  recipientOrNote: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}): SerializedHarvestDisposal {
  return {
    id: record.id,
    disposalCode: record.disposalCode,
    cropCycleId: record.cropCycleId,
    harvestId: record.harvestId,
    harvest: {
      id: record.harvest.id,
      harvestCode: record.harvest.harvestCode,
      harvestDate: record.harvest.harvestDate.toISOString(),
      qualityGrade: record.harvest.qualityGrade,
      cropName: record.harvest.cropName,
    },
    disposalDate: record.disposalDate.toISOString(),
    quantity: record.quantity,
    reason: record.reason,
    recipientOrNote: record.recipientOrNote,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function parseIsoCalendarDate(raw: unknown): Date | null {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const iso = raw.toISOString().slice(0, 10);
    return new Date(`${iso}T00:00:00.000Z`);
  }

  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(trimmed)
    ? trimmed.slice(0, 10)
    : null;
  if (!datePart) return null;

  const [y, m, d] = datePart.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

const harvestDateField = z
  .union([z.string(), z.date()])
  .transform((val) => parseIsoCalendarDate(val))
  .refine(
    (val): val is Date => val !== null,
    "Please enter a valid harvest date."
  )
  .refine(
    (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
    "Harvest date cannot be in the future."
  );

const harvestQuantityField = z
  .union([z.number(), z.string()])
  .transform((val) => {
    if (typeof val === "number") return val;
    const trimmed = val.trim();
    if (!trimmed) return Number.NaN;
    return Number(trimmed);
  })
  .refine(
    (val) => Number.isFinite(val) && val > 0,
    "Harvest quantity must be greater than 0 kg."
  )
  .refine(
    (val) => val <= 1_000_000,
    "Harvest quantity must be 1,000,000 kg or less."
  )
  .transform((val) => roundHarvestKg(val));

const optionalNullableNotes = z
  .union([z.string(), z.null()])
  .transform((val) => {
    if (val === null) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (val) => val === null || val.length <= 1000,
    "Notes must be at most 1000 characters."
  )
  .optional();

export const createHarvestSchema = z.object({
  harvestDate: harvestDateField,
  harvestQuantity: harvestQuantityField,
  qualityGrade: z.enum(HARVEST_QUALITY_GRADES, {
    message: "Please select a valid quality grade.",
  }),
  notes: optionalNullableNotes,
});

export const updateHarvestSchema = z
  .object({
    harvestDate: harvestDateField.optional(),
    harvestQuantity: harvestQuantityField.optional(),
    qualityGrade: z
      .enum(HARVEST_QUALITY_GRADES, {
        message: "Please select a valid quality grade.",
      })
      .optional(),
    notes: optionalNullableNotes,
  })
  .refine(
    (data) =>
      data.harvestDate !== undefined ||
      data.harvestQuantity !== undefined ||
      data.qualityGrade !== undefined ||
      data.notes !== undefined,
    "At least one harvest field must be provided."
  );

export async function requireHarvestActor(): Promise<
  | { actor: HarvestActor; hasGlobalAccess: boolean; errorResponse?: never }
  | { actor?: never; hasGlobalAccess?: never; errorResponse: NextResponse }
> {
  const session = await auth();
  if (!session?.user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      ),
    };
  }

  const userSelect = {
    id: true,
    name: true,
    email: true,
    role: true,
    assignedGreenhouses: true,
  } as const;

  let actor =
    session.user.id && objectIdSchema.safeParse(session.user.id).success
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: userSelect,
        })
      : null;

  if (!actor && session.user.email) {
    actor = await prisma.user.findUnique({
      where: { email: session.user.email.toLowerCase() },
      select: userSelect,
    });
  }

  if (!actor) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      ),
    };
  }

  if (actor.role !== Role.OWNER_ADMIN && actor.role !== Role.FARM_MANAGER) {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin and Farm Manager accounts can manage harvest records.",
        },
        { status: 403 }
      ),
    };
  }

  const hasGlobalAccess =
    actor.role === Role.OWNER_ADMIN ||
    actor.assignedGreenhouses.includes("ALL");

  return { actor, hasGlobalAccess };
}

export async function getNextHarvestCode(): Promise<string> {
  const existing = await prisma.harvest.findMany({
    where: {
      harvestCode: {
        startsWith: HARVEST_CODE_PREFIX,
      },
    },
    select: {
      harvestCode: true,
    },
  });

  let maxSequence = 0;
  for (const { harvestCode } of existing) {
    const suffix = harvestCode.slice(HARVEST_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${HARVEST_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export const createDisposalSchema = z.object({
  disposalDate: z
    .union([z.string(), z.date()])
    .transform((val) => parseIsoCalendarDate(val))
    .refine(
      (val): val is Date => val !== null,
      "Please enter a valid disposal date."
    )
    .refine(
      (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
      "Disposal date cannot be in the future."
    ),
  quantity: harvestQuantityField,
  reason: z.enum(DISPOSAL_REASONS, {
    message: "Please select a valid wastage / usage reason.",
  }),
  recipientOrNote: optionalNullableNotes,
});

export async function getNextDisposalCode(): Promise<string> {
  const existing = await prisma.harvestDisposal.findMany({
    where: {
      disposalCode: {
        startsWith: DISPOSAL_CODE_PREFIX,
      },
    },
    select: {
      disposalCode: true,
    },
  });

  let maxSequence = 0;
  for (const { disposalCode } of existing) {
    const suffix = disposalCode.slice(DISPOSAL_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${DISPOSAL_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function getSoldQuantityForHarvest(
  harvestId: string,
  excludeSaleId?: string
): Promise<number> {
  const sales = await prisma.sale.findMany({
    where: {
      harvestId,
      ...(excludeSaleId ? { id: { not: excludeSaleId } } : {}),
    },
    select: { soldQuantity: true },
  });
  let total = 0;
  for (const s of sales) {
    total += s.soldQuantity;
  }
  return roundHarvestKg(total);
}

export async function getAllocatedStockForHarvest(
  harvestId: string,
  excludeSaleId?: string
): Promise<{
  soldQuantity: number;
  disposedQuantity: number;
  totalAllocated: number;
}> {
  const [soldQuantity, disposals] = await Promise.all([
    getSoldQuantityForHarvest(harvestId, excludeSaleId),
    prisma.harvestDisposal.findMany({
      where: { harvestId },
      select: { quantity: true },
    }),
  ]);

  let disposedTotal = 0;
  for (const d of disposals) {
    disposedTotal += d.quantity;
  }
  const disposedQuantity = roundHarvestKg(disposedTotal);

  return {
    soldQuantity,
    disposedQuantity,
    totalAllocated: roundHarvestKg(soldQuantity + disposedQuantity),
  };
}

export async function listHarvestsForCycle(cropCycleId: string): Promise<{
  harvests: SerializedHarvest[];
  summary: HarvestSummary;
}> {
  const [rows, cycleSales, cycleDisposals] = await Promise.all([
    prisma.harvest.findMany({
      where: { cropCycleId },
      orderBy: [{ harvestDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.sale.findMany({
      where: { cropCycleId },
      select: { harvestId: true, soldQuantity: true },
    }),
    prisma.harvestDisposal.findMany({
      where: { cropCycleId },
      select: { harvestId: true, quantity: true },
    }),
  ]);

  const soldByHarvestId = new Map<string, number>();
  for (const s of cycleSales) {
    soldByHarvestId.set(
      s.harvestId,
      (soldByHarvestId.get(s.harvestId) ?? 0) + s.soldQuantity
    );
  }

  const disposedByHarvestId = new Map<string, number>();
  for (const d of cycleDisposals) {
    disposedByHarvestId.set(
      d.harvestId,
      (disposedByHarvestId.get(d.harvestId) ?? 0) + d.quantity
    );
  }

  const harvests = rows.map((row) =>
    serializeHarvest(
      row,
      soldByHarvestId.get(row.id) ?? 0,
      disposedByHarvestId.get(row.id) ?? 0
    )
  );
  return {
    harvests,
    summary: computeHarvestSummary(harvests),
  };
}

export async function listDisposalsForCycle(
  cropCycleId: string
): Promise<SerializedHarvestDisposal[]> {
  const rows = await prisma.harvestDisposal.findMany({
    where: { cropCycleId },
    orderBy: [{ disposalDate: "desc" }, { createdAt: "desc" }],
    include: {
      harvest: {
        select: {
          id: true,
          harvestCode: true,
          harvestDate: true,
          qualityGrade: true,
          cropName: true,
        },
      },
    },
  });

  return rows.map(serializeHarvestDisposal);
}
