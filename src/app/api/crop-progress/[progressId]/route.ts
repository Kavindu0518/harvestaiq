import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Role } from "@prisma/client";
import { requireProgressActor } from "@/lib/crop-progress";
import { removeProgressImageAssetIfUnused } from "@/lib/crop-progress-assets";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function DELETE(
  _request: Request,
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
        images: {
          select: { imageUrl: true },
        },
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

    const canDelete =
      actor.role === Role.OWNER_ADMIN ||
      actor.role === Role.FARM_MANAGER ||
      progress.recordedById === actor.id;

    if (!canDelete) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin, Farm Manager, or the original author can delete this progress record.",
        },
        { status: 403 }
      );
    }

    if (progress.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Progress records cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.cropProgress.delete({
      where: { id: progress.id },
    });

    const uniqueImageUrls = Array.from(
      new Set(progress.images.map((img) => img.imageUrl))
    );
    await Promise.all(
      uniqueImageUrls.map((url) => removeProgressImageAssetIfUnused(url))
    );

    return NextResponse.json(
      { message: "Crop progress record deleted.", deletedId: progress.id },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete crop progress error:", error);
    return NextResponse.json(
      { error: "Unable to delete crop progress record." },
      { status: 500 }
    );
  }
}
