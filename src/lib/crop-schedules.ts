import type { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  ACTIVITY_TYPE_VALUES,
  SCHEDULE_UNIT_OPTIONS,
  type SerializedCropApplication,
  type SerializedCropSchedule,
} from "./crop-schedules-constants";
import { prisma } from "./prisma";

export type CropScheduleWithApplications = Prisma.CropScheduleGetPayload<{
  include: {
    applications: true;
  };
}>;

export function serializeCropApplication(app: {
  id: string;
  cropScheduleId: string;
  actualApplicationDate: Date;
  actualQuantity: number | null;
  unit: string | null;
  appliedById: string | null;
  appliedByName: string;
  isSubstituted: boolean;
  actualActivityName: string | null;
  actualActivityType: string | null;
  substitutionReason: string | null;
  notes: string | null;
  createdAt: Date;
}): SerializedCropApplication {
  return {
    id: app.id,
    cropScheduleId: app.cropScheduleId,
    actualApplicationDate: app.actualApplicationDate.toISOString(),
    actualQuantity: app.actualQuantity,
    unit: app.unit,
    appliedById: app.appliedById,
    appliedByName: app.appliedByName,
    isSubstituted: app.isSubstituted,
    actualActivityName: app.actualActivityName,
    actualActivityType: app.actualActivityType,
    substitutionReason: app.substitutionReason,
    notes: app.notes,
    createdAt: app.createdAt.toISOString(),
  };
}

export function serializeCropSchedule(
  schedule: CropScheduleWithApplications
): SerializedCropSchedule {
  return {
    id: schedule.id,
    cropCycleId: schedule.cropCycleId,
    activityName: schedule.activityName,
    activityType: schedule.activityType,
    scheduledDate: schedule.scheduledDate.toISOString(),
    quantity: schedule.quantity,
    unit: schedule.unit,
    instructions: schedule.instructions,
    status: schedule.status,
    rescheduledTo: schedule.rescheduledTo
      ? schedule.rescheduledTo.toISOString()
      : null,
    isUnplanned: schedule.isUnplanned,
    createdById: schedule.createdById,
    createdByName: schedule.createdByName,
    applications: schedule.applications.map(serializeCropApplication),
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
  };
}

function optionalNullableText(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null()])
    .transform((val) => {
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLength,
      `${label} must be at most ${maxLength} characters.`
    )
    .optional();
}

function optionalNullableQuantity(label: string) {
  return z
    .union([z.number(), z.string(), z.null()])
    .transform((val): number | null => {
      if (val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.length === 0) return null;
        return Number(trimmed);
      }
      return val;
    })
    .refine(
      (val) => val === null || Number.isFinite(val),
      `${label} must be a valid number.`
    )
    .refine(
      (val) => val === null || val >= 0,
      `${label} must be 0 or greater.`
    )
    .optional();
}

const optionalNullableUnit = z
  .union([z.enum(SCHEDULE_UNIT_OPTIONS), z.literal(""), z.null()])
  .transform((val) => (val === "" ? null : val))
  .optional();

function requiredDateSchema(label: string) {
  return z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val : new Date(val.trim())))
    .refine(
      (val) => !Number.isNaN(val.getTime()),
      `${label} is required and must be a valid date.`
    );
}

export const createCropScheduleSchema = z.object({
  activityName: z
    .string()
    .trim()
    .min(2, "Activity name must be at least 2 characters.")
    .max(150, "Activity name must be at most 150 characters."),
  activityType: z.enum(ACTIVITY_TYPE_VALUES, {
    message: "Please select a valid activity type.",
  }),
  scheduledDate: requiredDateSchema("Scheduled date"),
  quantity: optionalNullableQuantity("Quantity"),
  unit: optionalNullableUnit,
  instructions: optionalNullableText(1500, "Instructions"),
  logImmediately: z.boolean().default(false),
  actualQuantity: optionalNullableQuantity("Actual quantity"),
  appliedByName: optionalNullableText(120, "Applied by name"),
  notes: optionalNullableText(1500, "Application notes"),
});

export const completeCropScheduleSchema = z
  .object({
    action: z.literal("COMPLETE"),
    actualApplicationDate: requiredDateSchema("Actual application date"),
    actualQuantity: optionalNullableQuantity("Actual quantity"),
    unit: optionalNullableUnit,
    appliedByName: optionalNullableText(120, "Applied by"),
    isSubstituted: z.boolean().default(false),
    actualActivityName: optionalNullableText(150, "Actual activity name"),
    actualActivityType: z
      .union([z.enum(ACTIVITY_TYPE_VALUES), z.literal(""), z.null()])
      .transform((val) => (val === "" ? null : val))
      .optional(),
    substitutionReason: optionalNullableText(500, "Substitution reason"),
    notes: optionalNullableText(1500, "Application notes"),
  })
  .superRefine((data, ctx) => {
    if (
      data.isSubstituted &&
      (!data.actualActivityName || data.actualActivityName.trim().length < 2)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["actualActivityName"],
        message:
          "Actual activity or input name is required when substitution is enabled.",
      });
    }
  });

export const updateScheduleStatusSchema = z
  .object({
    action: z.literal("STATUS"),
    status: z.enum(["SKIPPED", "RESCHEDULED"], {
      message: "Status must be SKIPPED or RESCHEDULED.",
    }),
    rescheduledTo: z
      .union([z.string(), z.date(), z.null()])
      .transform((val): Date | null => {
        if (val === null) return null;
        if (val instanceof Date) return val;
        const trimmed = val.trim();
        if (trimmed.length === 0) return null;
        return new Date(trimmed);
      })
      .refine(
        (val) => val === null || !Number.isNaN(val.getTime()),
        "Rescheduled date must be a valid date."
      )
      .optional(),
    instructions: optionalNullableText(1500, "Instructions"),
  })
  .superRefine((data, ctx) => {
    if (data.status === "RESCHEDULED" && !data.rescheduledTo) {
      ctx.addIssue({
        code: "custom",
        path: ["rescheduledTo"],
        message: "Please choose a new date when rescheduling.",
      });
    }
  });

export const patchCropScheduleSchema = z.discriminatedUnion("action", [
  completeCropScheduleSchema,
  updateScheduleStatusSchema,
]);

export async function listCropSchedulesForCycle(
  cropCycleId: string
): Promise<SerializedCropSchedule[]> {
  const schedules = await prisma.cropSchedule.findMany({
    where: { cropCycleId },
    orderBy: [{ scheduledDate: "asc" }, { createdAt: "asc" }],
    include: {
      applications: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return schedules.map(serializeCropSchedule);
}
