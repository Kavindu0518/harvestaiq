import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { getColomboTodayString } from "./crop-routine-constants";
import {
  computeDailyActivitySummary,
  DAILY_ACTIVITY_TYPES,
  type DailyActivitySummary,
  type SerializedDailyActivity,
} from "./daily-activities-constants";
import { parseIsoCalendarDate } from "./harvests";
import { prisma } from "./prisma";
import { objectIdSchema } from "./validation";

const ACTIVITY_CODE_PREFIX = "ACT-";

export interface DailyActivityActor {
  id: string;
  name: string;
  email: string;
  role: Role;
  assignedGreenhouses: string[];
}

export function serializeDailyActivity(record: {
  id: string;
  activityCode: string;
  cropCycleId: string;
  activityDate: Date;
  activityType: string;
  title: string;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}): SerializedDailyActivity {
  return {
    id: record.id,
    activityCode: record.activityCode,
    cropCycleId: record.cropCycleId,
    activityDate: record.activityDate.toISOString(),
    activityType: record.activityType,
    title: record.title,
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

const activityDateField = z
  .union([z.string(), z.date()])
  .transform((val) => parseIsoCalendarDate(val))
  .refine(
    (val): val is Date => val !== null,
    "Please enter a valid activity date."
  )
  .refine(
    (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
    "Activity date cannot be in the future."
  );

const titleField = z
  .string()
  .trim()
  .min(2, "Task summary must be at least 2 characters.")
  .max(160, "Task summary must be at most 160 characters.");

const optionalNullableNotesField = z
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

export const createDailyActivitySchema = z.object({
  activityDate: activityDateField,
  activityType: z.enum(DAILY_ACTIVITY_TYPES, {
    message: "Please select a valid activity type.",
  }),
  title: titleField,
  notes: optionalNullableNotesField,
});

export const updateDailyActivitySchema = z.object({
  activityDate: activityDateField.optional(),
  activityType: z
    .enum(DAILY_ACTIVITY_TYPES, {
      message: "Please select a valid activity type.",
    })
    .optional(),
  title: titleField.optional(),
  notes: optionalNullableNotesField,
});

export async function requireDailyActivityActor(): Promise<
  | { actor: DailyActivityActor; hasGlobalAccess: boolean; errorResponse?: never }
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
            "Forbidden. Only Owner Admin and Farm Manager accounts can manage daily field activities.",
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

export async function getNextActivityCode(): Promise<string> {
  const existing = await prisma.dailyActivity.findMany({
    where: {
      activityCode: {
        startsWith: ACTIVITY_CODE_PREFIX,
      },
    },
    select: {
      activityCode: true,
    },
  });

  let maxSequence = 0;
  for (const { activityCode } of existing) {
    const suffix = activityCode.slice(ACTIVITY_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${ACTIVITY_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function listDailyActivitiesForCycle(
  cropCycleId: string
): Promise<{
  activities: SerializedDailyActivity[];
  summary: DailyActivitySummary;
}> {
  const rows = await prisma.dailyActivity.findMany({
    where: { cropCycleId },
    orderBy: [{ activityDate: "desc" }, { createdAt: "desc" }],
  });

  const activities = rows.map(serializeDailyActivity);
  return {
    activities,
    summary: computeDailyActivitySummary(activities),
  };
}
