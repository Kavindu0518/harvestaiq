import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Role } from "@prisma/client";
import {
  addProgressImagesSchema,
  progressImageInputSchema,
  requireProgressActor,
  serializeCropProgressImage,
} from "@/lib/crop-progress";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ progressId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { progressId } = await context.params;

    if (!objectIdSchema.safeParse(progressId).success) {
      return NextResponse.json(
        { error: "Invalid progress record identifier." },
        { status: 400 }
      );
    }

    const progress = await prisma.cropProgress.findUnique({
      where: { id: progressId },
      select: {
        id: true,
        recordedById: true,
        cropCycle: {
          select: {
            status: true,
            greenhouse: {
              select: { greenhouseCode: true },
            },
          },
        },
      },
    });

    if (!progress) {
      return NextResponse.json(
        { error: "Crop progress record not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        progress.cropCycle.greenhouse.greenhouseCode
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    const canModify =
      actor.role === Role.OWNER_ADMIN ||
      actor.role === Role.FARM_MANAGER ||
      progress.recordedById === actor.id;

    if (!canModify) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin, Farm Manager, or the original author can add photos to this record.",
        },
        { status: 403 }
      );
    }

    if (progress.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Photos cannot be added.",
        },
        { status: 409 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    // Support both { images: [...] } and single { imageUrl, caption }
    let validatedImages: { imageUrl: string; caption?: string | null }[];
    if (
      body &&
      typeof body === "object" &&
      "images" in body
    ) {
      const parsedMany = addProgressImagesSchema.safeParse(body);
      if (!parsedMany.success) {
        return NextResponse.json(
          { error: parsedMany.error.issues[0]?.message || "Validation failed." },
          { status: 400 }
        );
      }
      validatedImages = parsedMany.data.images;
    } else {
      const parsedSingle = progressImageInputSchema.safeParse(body);
      if (!parsedSingle.success) {
        return NextResponse.json(
          {
            error:
              parsedSingle.error.issues[0]?.message || "Validation failed.",
          },
          { status: 400 }
        );
      }
      validatedImages = [parsedSingle.data];
    }

    const createdImages = await Promise.all(
      validatedImages.map((img) =>
        prisma.cropProgressImage.create({
          data: {
            cropProgressId: progress.id,
            imageUrl: img.imageUrl,
            caption: img.caption ?? null,
          },
        })
      )
    );

    return NextResponse.json(
      {
        message: "Progress photo(s) added.",
        images: createdImages.map(serializeCropProgressImage),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Add progress images error:", error);
    return NextResponse.json(
      { error: "Unable to attach images to progress record." },
      { status: 500 }
    );
  }
}
