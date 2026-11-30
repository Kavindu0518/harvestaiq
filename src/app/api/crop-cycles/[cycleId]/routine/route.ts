import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { requireProgressActor } from "@/lib/crop-progress";
import {
  ensureAndGetRoutineForMonth,
  monthQuerySchema,
  serializeDailyLog,
  serializeWeeklyTemplate,
  updateWeeklyTemplatesSchema,
  upsertDailyLogSchema,
} from "@/lib/crop-routine";
import {
  formatDisplayDateWithDay,
  getColomboCurrentMonth,
  getColomboTodayString,
} from "@/lib/crop-routine-constants";
import { prisma } from "@/lib/prisma";
import { processOverdueRoutineAutoSkip } from "@/lib/routine-auto-skip";
import { objectIdSchema } from "@/lib/validation";

async function resolveAuthorizedCycle(
  cycleId: string,
  actor: NonNullable<Awaited<ReturnType<typeof requireProgressActor>>["actor"]>,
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
      status: true,
      greenhouse: {
        select: { id: true, greenhouseCode: true },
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
  request: NextRequest,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(
      cycleId,
      authResult.actor,
      authResult.hasGlobalAccess
    );
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const rawMonth =
      request.nextUrl.searchParams.get("month")?.trim() ||
      getColomboCurrentMonth();
    const parsedMonth = monthQuerySchema.safeParse(rawMonth);

    if (!parsedMonth.success) {
      return NextResponse.json(
        { error: parsedMonth.error.issues[0]?.message || "Invalid month." },
        { status: 400 }
      );
    }

    // Backfill past unlogged days as SKIPPED immediately while keeping SMTP dispatch non-blocking
    if (resolved.cycle.status === "ACTIVE") {
      await processOverdueRoutineAutoSkip(resolved.cycle.id, {
        awaitEmails: false,
      }).catch((autoSkipError) => {
        console.error(
          "Non-blocking routine auto-skip error on GET:",
          autoSkipError
        );
      });
    }

    const routine = await ensureAndGetRoutineForMonth(
      resolved.cycle.id,
      parsedMonth.data
    );

    return NextResponse.json(
      {
        month: parsedMonth.data,
        weeklyTemplates: routine.weeklyTemplates,
        dailyLogs: routine.dailyLogs,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Get crop routine error:", error);
    return NextResponse.json(
      { error: "Unable to load crop routine calendar." },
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
    const resolved = await resolveAuthorizedCycle(
      cycleId,
      actor,
      hasGlobalAccess
    );
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const { cycle } = resolved;

    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Daily routine logs cannot be changed.",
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

    const parsed = upsertDailyLogSchema.safeParse(body);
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
    const colomboToday = getColomboTodayString();

    if (data.logDate > colomboToday) {
      return NextResponse.json(
        {
          error: `Future dates cannot be logged ahead of schedule. Available on ${formatDisplayDateWithDay(data.logDate)}.`,
        },
        { status: 400 }
      );
    }

    const savedLog = await prisma.cropDailyLog.upsert({
      where: {
        cropCycleId_logDate: {
          cropCycleId: cycle.id,
          logDate: data.logDate,
        },
      },
      create: {
        cropCycleId: cycle.id,
        logDate: data.logDate,
        fertilizerPlanned: data.fertilizerPlanned ?? null,
        fertilizerStatus: data.fertilizerStatus,
        fertilizerActualName:
          data.fertilizerStatus === "SUBSTITUTED"
            ? (data.fertilizerActualName ?? null)
            : null,
        fertilizerQty: data.fertilizerQty ?? null,
        fertilizerUnit: data.fertilizerUnit ?? null,

        nutrientPlanned: data.nutrientPlanned ?? null,
        nutrientStatus: data.nutrientStatus,
        nutrientActualName:
          data.nutrientStatus === "SUBSTITUTED"
            ? (data.nutrientActualName ?? null)
            : null,
        nutrientQty: data.nutrientQty ?? null,
        nutrientUnit: data.nutrientUnit ?? null,

        chemicalCategory: data.chemicalCategory ?? null,
        chemicalProductName: data.chemicalProductName ?? null,
        chemicalQty: data.chemicalQty ?? null,
        chemicalUnit: data.chemicalUnit ?? null,
        chemicalStatus: data.chemicalStatus,

        isHarvestDay: data.isHarvestDay,
        notes: data.notes ?? null,
        loggedById: actor.id,
        loggedByName: actor.name,
      },
      update: {
        fertilizerPlanned: data.fertilizerPlanned ?? null,
        fertilizerStatus: data.fertilizerStatus,
        fertilizerActualName:
          data.fertilizerStatus === "SUBSTITUTED"
            ? (data.fertilizerActualName ?? null)
            : null,
        fertilizerQty: data.fertilizerQty ?? null,
        fertilizerUnit: data.fertilizerUnit ?? null,

        nutrientPlanned: data.nutrientPlanned ?? null,
        nutrientStatus: data.nutrientStatus,
        nutrientActualName:
          data.nutrientStatus === "SUBSTITUTED"
            ? (data.nutrientActualName ?? null)
            : null,
        nutrientQty: data.nutrientQty ?? null,
        nutrientUnit: data.nutrientUnit ?? null,

        chemicalCategory: data.chemicalCategory ?? null,
        chemicalProductName: data.chemicalProductName ?? null,
        chemicalQty: data.chemicalQty ?? null,
        chemicalUnit: data.chemicalUnit ?? null,
        chemicalStatus: data.chemicalStatus,

        isHarvestDay: data.isHarvestDay,
        notes: data.notes ?? null,
        loggedById: actor.id,
        loggedByName: actor.name,
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_DAILY_LOG_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        logDate: savedLog.logDate,
        fertilizerStatus: savedLog.fertilizerStatus,
        nutrientStatus: savedLog.nutrientStatus,
        chemicalStatus: savedLog.chemicalStatus,
        isHarvestDay: savedLog.isHarvestDay,
      },
    });

    return NextResponse.json(
      {
        message: "Daily routine log saved.",
        dailyLog: serializeDailyLog(savedLog),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Upsert crop daily log error:", error);
    return NextResponse.json(
      { error: "Unable to save daily routine log." },
      { status: 500 }
    );
  }
}

export async function PUT(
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
    const resolved = await resolveAuthorizedCycle(
      cycleId,
      actor,
      hasGlobalAccess
    );
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const { cycle } = resolved;

    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Weekly routine templates cannot be updated.",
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

    const parsed = updateWeeklyTemplatesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    await Promise.all(
      parsed.data.templates.map((tpl) =>
        prisma.cropWeeklyTemplate.upsert({
          where: {
            cropCycleId_dayOfWeek: {
              cropCycleId: cycle.id,
              dayOfWeek: tpl.dayOfWeek,
            },
          },
          create: {
            cropCycleId: cycle.id,
            dayOfWeek: tpl.dayOfWeek,
            fertilizerName: tpl.fertilizerName ?? null,
            nutrientName: tpl.nutrientName ?? null,
            fungicideRequired: tpl.fungicideRequired,
            insecticideRequired: tpl.insecticideRequired,
            isHarvestDay: tpl.isHarvestDay,
            notes: tpl.notes ?? null,
          },
          update: {
            fertilizerName: tpl.fertilizerName ?? null,
            nutrientName: tpl.nutrientName ?? null,
            fungicideRequired: tpl.fungicideRequired,
            insecticideRequired: tpl.insecticideRequired,
            isHarvestDay: tpl.isHarvestDay,
            notes: tpl.notes ?? null,
          },
        })
      )
    );

    const updatedTemplates = await prisma.cropWeeklyTemplate.findMany({
      where: { cropCycleId: cycle.id },
      orderBy: { dayOfWeek: "asc" },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_WEEKLY_TEMPLATE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        updatedDays: parsed.data.templates.map((t) => t.dayOfWeek),
      },
    });

    return NextResponse.json(
      {
        message: "Weekly routine defaults updated.",
        weeklyTemplates: updatedTemplates.map(serializeWeeklyTemplate),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update weekly templates error:", error);
    return NextResponse.json(
      { error: "Unable to update weekly routine defaults." },
      { status: 500 }
    );
  }
}
