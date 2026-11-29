import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createCropProgressSchema,
  listCropProgressForCycle,
  requireProgressActor,
  serializeCropProgress,
} from "@/lib/crop-progress";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;

    if (!objectIdSchema.safeParse(cycleId).success) {
      return NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      );
    }

    const cycle = await prisma.cropCycle.findUnique({
      where: { id: cycleId },
      select: {
        id: true,
        greenhouse: {
          select: { greenhouseCode: true },
        },
      },
    });

    if (!cycle) {
      return NextResponse.json(
        { error: "Crop cycle not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(cycle.greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this crop cycle." },
        { status: 403 }
      );
    }

    const records = await listCropProgressForCycle(cycle.id);
    return NextResponse.json({ records }, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List crop progress error:", error);
    return NextResponse.json(
      { error: "Unable to load crop progress records." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;

    if (!objectIdSchema.safeParse(cycleId).success) {
      return NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      );
    }

    const cycle = await prisma.cropCycle.findUnique({
      where: { id: cycleId },
      select: {
        id: true,
        cycleCode: true,
        status: true,
        greenhouse: {
          select: {
            id: true,
            greenhouseCode: true,
          },
        },
      },
    });

    if (!cycle) {
      return NextResponse.json(
        { error: "Crop cycle not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(cycle.greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this crop cycle." },
        { status: 403 }
      );
    }

    // System Rule #4: Completed crop cycles are read-only history.
    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. New progress records cannot be added.",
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

    const parsed = createCropProgressSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const imageCreates = data.images.map((img) => ({
      imageUrl: img.imageUrl,
      caption: img.caption ?? null,
    }));

    const createdRecord = await prisma.cropProgress.create({
      data: {
        cropCycleId: cycle.id,
        recordDate: data.recordDate,
        cropStage: data.cropStage,
        notes: data.notes ?? null,
        recordedById: actor.id,
        recordedByName: actor.name,
        ...(imageCreates.length > 0
          ? {
              images: {
                create: imageCreates,
              },
            }
          : {}),
      },
      include: {
        images: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_PROGRESS_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseId: cycle.greenhouse.id,
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cropCycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        cropProgressId: createdRecord.id,
        cropStage: createdRecord.cropStage,
        imageCount: createdRecord.images.length,
      },
    });

    return NextResponse.json(
      {
        message: "Crop progress record saved.",
        record: serializeCropProgress(createdRecord),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create crop progress error:", error);
    return NextResponse.json(
      { error: "Unable to save crop progress record." },
      { status: 500 }
    );
  }
}
