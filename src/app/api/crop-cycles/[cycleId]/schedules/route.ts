import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { requireProgressActor } from "@/lib/crop-progress";
import {
  createCropScheduleSchema,
  listCropSchedulesForCycle,
  serializeCropSchedule,
} from "@/lib/crop-schedules";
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

    const schedules = await listCropSchedulesForCycle(cycle.id);
    return NextResponse.json({ schedules }, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List crop schedules error:", error);
    return NextResponse.json(
      { error: "Unable to load crop schedules." },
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
          select: { id: true, greenhouseCode: true },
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
            "This crop cycle is COMPLETED and read-only. New schedule activities cannot be added.",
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

    const parsed = createCropScheduleSchema.safeParse(body);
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
    const isUnplanned = Boolean(data.logImmediately);

    const createdSchedule = await prisma.cropSchedule.create({
      data: {
        cropCycleId: cycle.id,
        activityName: data.activityName,
        activityType: data.activityType,
        scheduledDate: data.scheduledDate,
        quantity: data.quantity ?? null,
        unit: data.unit ?? null,
        instructions: data.instructions ?? null,
        status: isUnplanned ? "COMPLETED" : "PENDING",
        isUnplanned,
        createdById: actor.id,
        createdByName: actor.name,
        ...(isUnplanned
          ? {
              applications: {
                create: {
                  actualApplicationDate: data.scheduledDate,
                  actualQuantity: data.actualQuantity ?? data.quantity ?? null,
                  unit: data.unit ?? null,
                  appliedById: actor.id,
                  appliedByName: data.appliedByName || actor.name,
                  isSubstituted: false,
                  notes: data.notes ?? data.instructions ?? null,
                },
              },
            }
          : {}),
      },
      include: {
        applications: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_SCHEDULE_CREATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseId: cycle.greenhouse.id,
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cropCycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        cropScheduleId: createdSchedule.id,
        activityName: createdSchedule.activityName,
        activityType: createdSchedule.activityType,
        isUnplanned,
        status: createdSchedule.status,
      },
    });

    return NextResponse.json(
      {
        message: isUnplanned
          ? "Unplanned activity logged as completed."
          : "Weekly activity scheduled.",
        schedule: serializeCropSchedule(createdSchedule),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create crop schedule error:", error);
    return NextResponse.json(
      { error: "Unable to create crop schedule activity." },
      { status: 500 }
    );
  }
}
