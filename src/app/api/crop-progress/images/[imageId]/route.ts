import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Role } from "@prisma/client";
import { requireProgressActor } from "@/lib/crop-progress";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

async function removeLocalUploadIfUnused(imageUrl: string) {
  if (!imageUrl.startsWith("/uploads/progress/")) return;
  const remaining = await prisma.cropProgressImage.count({
    where: { imageUrl },
  });
  if (remaining > 0) return;

  const filename = path.basename(imageUrl);
  const fullPath = path.join(
    process.cwd(),
    "public",
    "uploads",
    "progress",
    filename
  );
  await unlink(fullPath).catch(() => undefined);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ imageId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { imageId } = await context.params;

    if (!objectIdSchema.safeParse(imageId).success) {
      return NextResponse.json(
        { error: "Invalid image identifier." },
        { status: 400 }
      );
    }

    const image = await prisma.cropProgressImage.findUnique({
      where: { id: imageId },
      select: {
        id: true,
        imageUrl: true,
        cropProgress: {
          select: {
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
        },
      },
    });

    if (!image) {
      return NextResponse.json(
        { error: "Progress image not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        image.cropProgress.cropCycle.greenhouse.greenhouseCode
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
      image.cropProgress.recordedById === actor.id;

    if (!canDelete) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin, Farm Manager, or the original author can delete this photo.",
        },
        { status: 403 }
      );
    }

    if (image.cropProgress.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Photos cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.cropProgressImage.delete({
      where: { id: image.id },
    });

    await removeLocalUploadIfUnused(image.imageUrl);

    return NextResponse.json(
      { message: "Progress image deleted.", deletedImageId: image.id },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete progress image error:", error);
    return NextResponse.json(
      { error: "Unable to delete progress image." },
      { status: 500 }
    );
  }
}
