import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Role } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { requireProgressActor } from "@/lib/crop-progress";
import {
  patchCropScheduleSchema,
  serializeCropSchedule,
} from "@/lib/crop-schedules";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ scheduleId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { scheduleId } = await context.params;

    if (!objectIdSchema.safeParse(scheduleId).success) {
      return NextResponse.json(
        { error: "Invalid schedule identifier." },
        { status: 400 }
      );
    }

    const existing = await prisma.cropSchedule.findUnique({
      where: { id: scheduleId },
      include: {
        cropCycle: {
          select: {
            id: true,
            cycleCode: true,
            status: true,
            greenhouse: {
              select: { id: true, greenhouseCode: true },
            },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Schedule activity not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        existing.cropCycle.greenhouse.greenhouseCode
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    if (existing.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Schedule activities cannot be modified.",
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

    const parsed = patchCropScheduleSchema.safeParse(body);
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
    const { ipAddress, userAgent } = extractRequestMeta(request);

    if (data.action === "COMPLETE") {
      const updatedSchedule = await prisma.cropSchedule.update({
        where: { id: existing.id },
        data: {
          status: "COMPLETED",
          applications: {
            create: {
              actualApplicationDate: data.actualApplicationDate,
              actualQuantity:
                data.actualQuantity !== undefined
                  ? data.actualQuantity
                  : existing.quantity,
              unit: data.unit !== undefined ? data.unit : existing.unit,
              appliedById: actor.id,
              appliedByName: data.appliedByName || actor.name,
              isSubstituted: data.isSubstituted,
              actualActivityName: data.isSubstituted
                ? (data.actualActivityName ?? null)
                : null,
              actualActivityType: data.isSubstituted
                ? (data.actualActivityType ?? null)
                : null,
              substitutionReason: data.isSubstituted
                ? (data.substitutionReason ?? null)
                : null,
              notes: data.notes ?? null,
            },
          },
        },
        include: {
          applications: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      await recordAuthAuditLog({
        userId: actor.id,
        email: actor.email,
        event: AuthEventType.CROP_SCHEDULE_UPDATED,
        ipAddress,
        userAgent,
        metadata: {
          action: "COMPLETED",
          greenhouseCode: existing.cropCycle.greenhouse.greenhouseCode,
          cycleCode: existing.cropCycle.cycleCode,
          cropScheduleId: existing.id,
          activityName: existing.activityName,
          isSubstituted: data.isSubstituted,
          actualActivityName: data.isSubstituted
            ? (data.actualActivityName ?? null)
            : null,
        },
      });

      return NextResponse.json(
        {
          message: data.isSubstituted
            ? "Activity completed with input substitution logged."
            : "Activity marked as completed.",
          schedule: serializeCropSchedule(updatedSchedule),
        },
        { status: 200 }
      );
    }

    // action === "STATUS" (SKIPPED or RESCHEDULED)
    const nextDate =
      data.status === "RESCHEDULED" && data.rescheduledTo
        ? data.rescheduledTo
        : existing.scheduledDate;

    const updatedSchedule = await prisma.cropSchedule.update({
      where: { id: existing.id },
      data: {
        status: data.status,
        scheduledDate: nextDate,
        rescheduledTo:
          data.status === "RESCHEDULED" ? (data.rescheduledTo ?? null) : null,
        ...(data.instructions !== undefined
          ? { instructions: data.instructions }
          : {}),
      },
      include: {
        applications: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_SCHEDULE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        action: data.status,
        greenhouseCode: existing.cropCycle.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle.cycleCode,
        cropScheduleId: existing.id,
        activityName: existing.activityName,
        rescheduledTo:
          data.status === "RESCHEDULED" && data.rescheduledTo
            ? data.rescheduledTo.toISOString()
            : null,
      },
    });

    return NextResponse.json(
      {
        message:
          data.status === "RESCHEDULED"
            ? "Activity rescheduled."
            : "Activity marked as skipped.",
        schedule: serializeCropSchedule(updatedSchedule),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update crop schedule error:", error);
    return NextResponse.json(
      { error: "Unable to update crop schedule activity." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ scheduleId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;

    if (
      actor.role !== Role.OWNER_ADMIN &&
      actor.role !== Role.FARM_MANAGER
    ) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin and Farm Manager accounts can delete schedule activities.",
        },
        { status: 403 }
      );
    }

    const { scheduleId } = await context.params;
    if (!objectIdSchema.safeParse(scheduleId).success) {
      return NextResponse.json(
        { error: "Invalid schedule identifier." },
        { status: 400 }
      );
    }

    const existing = await prisma.cropSchedule.findUnique({
      where: { id: scheduleId },
      select: {
        id: true,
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

    if (!existing) {
      return NextResponse.json(
        { error: "Schedule activity not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        existing.cropCycle.greenhouse.greenhouseCode
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    if (existing.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Schedule activities cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.cropSchedule.delete({
      where: { id: existing.id },
    });

    return NextResponse.json(
      { message: "Schedule activity deleted.", deletedId: existing.id },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete crop schedule error:", error);
    return NextResponse.json(
      { error: "Unable to delete schedule activity." },
      { status: 500 }
    );
  }
}
