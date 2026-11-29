import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Role } from "@prisma/client";
import { auth } from "@/auth";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  completeCropCycleSchema,
  getCycleCompletionSnapshotFromDb,
} from "@/lib/crop-cycle-completion";
import { serializeCropCycleWithGreenhouse } from "@/lib/crop-cycles";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const actor = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        userCode: true,
        role: true,
        assignedGreenhouses: true,
      },
    });

    if (!actor) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (actor.role !== Role.OWNER_ADMIN && actor.role !== Role.FARM_MANAGER) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin and assigned Farm Manager accounts can complete crop cycles.",
        },
        { status: 403 }
      );
    }

    const { cycleId } = await context.params;
    if (!objectIdSchema.safeParse(cycleId).success) {
      return NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      );
    }

    const cycle = await prisma.cropCycle.findUnique({
      where: { id: cycleId },
      include: {
        greenhouse: {
          select: {
            id: true,
            greenhouseCode: true,
            name: true,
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

    const hasGlobalAccess =
      actor.role === Role.OWNER_ADMIN ||
      actor.assignedGreenhouses.includes("ALL");

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(cycle.greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this crop cycle." },
        { status: 403 }
      );
    }

    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error: `Crop cycle ${cycle.cycleCode} is already COMPLETED and locked.`,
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

    const parsed = completeCropCycleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { completionDate, completionReason, closingNotes } = parsed.data;
    const completionDateStr = completionDate.toISOString().slice(0, 10);
    const plantingDateStr = cycle.plantingDate.toISOString().slice(0, 10);

    if (completionDateStr < plantingDateStr) {
      return NextResponse.json(
        {
          error: `Completion date (${completionDateStr}) cannot be before the cycle planting date (${plantingDateStr}).`,
        },
        { status: 400 }
      );
    }

    const snapshot = await getCycleCompletionSnapshotFromDb({
      cropCycleId: cycle.id,
      plantingDate: cycle.plantingDate,
      endDate: completionDate,
    });

    const actorDisplayName = actor.userCode
      ? `${actor.name} (${actor.userCode})`
      : actor.name;

    const updatedCycle = await prisma.cropCycle.update({
      where: { id: cycle.id },
      data: {
        status: "COMPLETED",
        completedAt: completionDate,
        actualEndDate: completionDate,
        completionReason,
        closingNotes: closingNotes ?? null,
        completedById: actor.id,
        completedByName: actorDisplayName,
        finalCropStatus: completionReason,
        finalNotes: closingNotes ?? null,
      },
      include: {
        facilities: {
          orderBy: { createdAt: "asc" },
        },
        greenhouse: {
          include: {
            _count: {
              select: { cropCycles: true },
            },
          },
        },
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_CYCLE_COMPLETED,
      ipAddress,
      userAgent,
      metadata: {
        cropCycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        cropName: cycle.cropName,
        greenhouseId: cycle.greenhouse.id,
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        completionDate: completionDateStr,
        completionReason,
        closingNotes: closingNotes ?? null,
        snapshot: {
          totalDays: snapshot.totalDays,
          totalHarvestedKg: snapshot.totalHarvestedKg,
          totalSoldKg: snapshot.totalSoldKg,
          totalDisposedKg: snapshot.totalDisposedKg,
          unsoldStockKg: snapshot.unsoldStockKg,
          grossSales: snapshot.grossSales,
          sellerCommission: snapshot.sellerCommission,
          netRevenue: snapshot.netRevenue,
          totalDirectExpenses: snapshot.totalDirectExpenses,
          netProfitLoss: snapshot.netProfitLoss,
          profitMarginPct: snapshot.profitMarginPct,
          routineCompletionRatePct: snapshot.routineCompletionRatePct,
        },
      },
    });

    return NextResponse.json(
      {
        cycle: serializeCropCycleWithGreenhouse(updatedCycle),
        snapshot,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Complete crop cycle error:", error);
    return NextResponse.json(
      { error: "Unable to complete crop cycle." },
      { status: 500 }
    );
  }
}
