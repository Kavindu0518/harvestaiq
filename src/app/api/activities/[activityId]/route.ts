import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  requireDailyActivityActor,
  serializeDailyActivity,
  updateDailyActivitySchema,
  type DailyActivityActor,
} from "@/lib/daily-activities";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

async function resolveMutableActivity(
  activityId: string,
  actor: DailyActivityActor,
  hasGlobalAccess: boolean,
  actionLabel: "edited" | "deleted"
) {
  if (!objectIdSchema.safeParse(activityId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid activity record identifier." },
        { status: 400 }
      ),
    };
  }

  const activity = await prisma.dailyActivity.findUnique({
    where: { id: activityId },
    include: {
      cropCycle: {
        select: {
          id: true,
          cycleCode: true,
          plantingDate: true,
          status: true,
          greenhouse: {
            select: {
              greenhouseCode: true,
            },
          },
        },
      },
    },
  });

  if (!activity) {
    return {
      errorResponse: NextResponse.json(
        { error: "Daily activity record not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(
      activity.cropCycle.greenhouse.greenhouseCode
    )
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      ),
    };
  }

  if (activity.cropCycle.status === "COMPLETED") {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Crop cycle ${activity.cropCycle.cycleCode} is COMPLETED and read-only. Daily activities cannot be ${actionLabel}.`,
        },
        { status: 409 }
      ),
    };
  }

  return { activity };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ activityId: string }> }
) {
  try {
    const authResult = await requireDailyActivityActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { activityId } = await context.params;
    const resolved = await resolveMutableActivity(
      activityId,
      actor,
      hasGlobalAccess,
      "edited"
    );
    if (resolved.errorResponse || !resolved.activity) {
      return resolved.errorResponse!;
    }

    const existing = resolved.activity;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = updateDailyActivitySchema.safeParse(body);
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
    const nextDate = data.activityDate ?? existing.activityDate;
    const nextDateStr = nextDate.toISOString().slice(0, 10);
    const plantingDateStr = existing.cropCycle.plantingDate
      .toISOString()
      .slice(0, 10);

    if (nextDateStr < plantingDateStr) {
      return NextResponse.json(
        {
          error: `Activity date (${nextDateStr}) cannot be before the cycle planting date (${plantingDateStr}).`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.dailyActivity.update({
      where: { id: existing.id },
      data: {
        activityDate: nextDate,
        activityType: data.activityType ?? existing.activityType,
        title: data.title ?? existing.title,
        notes: data.notes !== undefined ? data.notes : existing.notes,
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.DAILY_ACTIVITY_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: existing.cropCycle.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle.cycleCode,
        activityId: updated.id,
        activityCode: updated.activityCode,
        activityDate: nextDateStr,
        activityType: updated.activityType,
        title: updated.title,
      },
    });

    return NextResponse.json(
      {
        message: `${updated.activityCode} updated successfully.`,
        activity: serializeDailyActivity(updated),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update daily activity error:", error);
    return NextResponse.json(
      { error: "Unable to update daily field activity." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ activityId: string }> }
) {
  try {
    const authResult = await requireDailyActivityActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { activityId } = await context.params;
    const resolved = await resolveMutableActivity(
      activityId,
      actor,
      hasGlobalAccess,
      "deleted"
    );
    if (resolved.errorResponse || !resolved.activity) {
      return resolved.errorResponse!;
    }

    const existing = resolved.activity;

    await prisma.dailyActivity.delete({
      where: { id: existing.id },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.DAILY_ACTIVITY_DELETED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: existing.cropCycle.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle.cycleCode,
        activityId: existing.id,
        activityCode: existing.activityCode,
        activityType: existing.activityType,
        title: existing.title,
      },
    });

    return NextResponse.json(
      {
        message: `${existing.activityCode} deleted.`,
        deletedId: existing.id,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete daily activity error:", error);
    return NextResponse.json(
      { error: "Unable to delete daily field activity." },
      { status: 500 }
    );
  }
}
