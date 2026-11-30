import { NextResponse } from "next/server";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import {
  CROP_STAGE_VALUES,
  type SerializedCropProgress,
  type SerializedCropProgressImage,
} from "./crop-progress-constants";
import { prisma } from "./prisma";
import { objectIdSchema } from "./validation";

export type CropProgressWithImages = Prisma.CropProgressGetPayload<{
  include: {
    images: true;
  };
}>;

export function serializeCropProgressImage(image: {
  id: string;
  cropProgressId: string;
  imageUrl: string;
  caption: string | null;
  createdAt: Date;
}): SerializedCropProgressImage {
  return {
    id: image.id,
    cropProgressId: image.cropProgressId,
    imageUrl: image.imageUrl,
    caption: image.caption,
    createdAt: image.createdAt.toISOString(),
  };
}

export function serializeCropProgress(
  record: CropProgressWithImages
): SerializedCropProgress {
  return {
    id: record.id,
    cropCycleId: record.cropCycleId,
    recordDate: record.recordDate.toISOString(),
    cropStage: record.cropStage,
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    images: record.images.map(serializeCropProgressImage),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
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

export const progressImageUrlSchema = z
  .string()
  .trim()
  .min(1, "Image URL is required.")
  .max(1000, "Image URL must be at most 1000 characters.")
  .refine((val) => {
    if (val.startsWith("/uploads/progress/")) {
      return !val.includes("..") && !val.includes("\\");
    }
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Image URL must be an uploaded progress photo path or a valid http(s) URL.");

export const progressImageInputSchema = z.object({
  imageUrl: progressImageUrlSchema,
  caption: optionalNullableText(250, "Image caption"),
});

export const createCropProgressSchema = z.object({
  recordDate: z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val : new Date(val.trim())))
    .refine(
      (val) => !Number.isNaN(val.getTime()),
      "Record date is required and must be a valid date."
    ),
  cropStage: z.enum(CROP_STAGE_VALUES, {
    message:
      "Crop stage must be SEEDLING, VEGETATIVE, FLOWERING, FRUIT_DEVELOPMENT, or HARVESTING.",
  }),
  notes: optionalNullableText(2000, "Notes"),
  images: z.array(progressImageInputSchema).max(20).default([]),
});

export const addProgressImagesSchema = z.object({
  images: z
    .array(progressImageInputSchema)
    .min(1, "At least one image is required.")
    .max(20, "You can attach at most 20 images at once."),
});

export interface ProgressActor {
  id: string;
  name: string;
  email: string;
  role: Role;
  assignedGreenhouses: string[];
}

export async function requireProgressActor(): Promise<
  | { actor: ProgressActor; hasGlobalAccess: boolean; errorResponse?: never }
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

  if (
    actor.role !== Role.OWNER_ADMIN &&
    actor.role !== Role.FARM_MANAGER &&
    actor.role !== Role.AGRONOMIST
  ) {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin, Farm Manager, and Agronomist accounts can access crop progress records.",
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

export async function listCropProgressForCycle(
  cropCycleId: string
): Promise<SerializedCropProgress[]> {
  const records = await prisma.cropProgress.findMany({
    where: { cropCycleId },
    orderBy: [{ recordDate: "desc" }, { createdAt: "desc" }],
    include: {
      images: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return records.map(serializeCropProgress);
}
