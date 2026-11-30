import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createDailyActivitySchema,
  getNextActivityCode,
  listDailyActivitiesForCycle,
  requireDailyActivityActor,
  serializeDailyActivity,
  type DailyActivityActor,
} from "@/lib/daily-activities";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

async function resolveAuthorizedCycle(
  cycleId: string,
  actor: DailyActivityActor,
  hasGlobalAccess: boolean
) {
  if (!objectIdSchema.safeParse(cycleId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      ),
    };
  }

  const cycle = await prisma.cropCycle.findUnique({
    where: { id: cycleId },
    select: {
      id: true,
      cycleCode: true,
      cropName: true,
      plantingDate: true,
      status: true,
      greenhouse: {
        select: {
          greenhouseCode: true,
        },
      },
    },
  });

  if (!cycle) {
    return {
      errorResponse: NextResponse.json(
        { error: "Crop cycle not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(cycle.greenhouse.greenhouseCode)
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this crop cycle." },
        { status: 403 }
      ),
    };
  }

  return { cycle };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireDailyActivityActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(cycleId, actor, hasGlobalAccess);
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const data = await listDailyActivitiesForCycle(resolved.cycle.id);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List daily activities error:", error);
    return NextResponse.json(
      { error: "Unable to load daily field activities." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireDailyActivityActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(cycleId, actor, hasGlobalAccess);
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const { cycle } = resolved;

    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Daily activities cannot be added.",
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

    const parsed = createDailyActivitySchema.safeParse(body);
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
    const activityDateStr = data.activityDate.toISOString().slice(0, 10);
    const plantingDateStr = cycle.plantingDate.toISOString().slice(0, 10);
    if (activityDateStr < plantingDateStr) {
      return NextResponse.json(
        {
          error: `Activity date (${activityDateStr}) cannot be before the cycle planting date (${plantingDateStr}).`,
        },
        { status: 400 }
      );
    }

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextActivityCode();
      try {
        created = await prisma.dailyActivity.create({
          data: {
            activityCode: nextCode,
            cropCycleId: cycle.id,
            activityDate: data.activityDate,
            activityType: data.activityType,
            title: data.title,
            notes: data.notes ?? null,
            recordedById: actor.id,
            recordedByName: actor.name,
          },
        });
        break;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002" &&
          attempt < 4
        ) {
          continue;
        }
        throw error;
      }
    }

    if (!created) {
      return NextResponse.json(
        {
          error:
            "Could not allocate a unique activity code. Please try again.",
        },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.DAILY_ACTIVITY_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        activityId: created.id,
        activityCode: created.activityCode,
        activityDate: activityDateStr,
        activityType: created.activityType,
        title: created.title,
      },
    });

    return NextResponse.json(
      {
        message: `${created.activityCode} logged successfully.`,
        activity: serializeDailyActivity(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create daily activity error:", error);
    return NextResponse.json(
      { error: "Unable to record daily field activity." },
      { status: 500 }
    );
  }
}
