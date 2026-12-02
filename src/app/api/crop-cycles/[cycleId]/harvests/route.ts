import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createHarvestSchema,
  getNextHarvestCode,
  listDisposalsForCycle,
  listHarvestsForCycle,
  requireHarvestActor,
  serializeHarvest,
  type HarvestActor,
} from "@/lib/harvests";
import { prisma } from "@/lib/prisma";
import { validateHarvestDateOrder } from "@/lib/date-integrity";
import { objectIdSchema } from "@/lib/validation";

async function resolveAuthorizedCycle(
  cycleId: string,
  actor: HarvestActor,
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
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(cycleId, actor, hasGlobalAccess);
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const [data, disposals] = await Promise.all([
      listHarvestsForCycle(resolved.cycle.id),
      listDisposalsForCycle(resolved.cycle.id),
    ]);
    return NextResponse.json(
      {
        harvests: data.harvests,
        disposals,
        summary: data.summary,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("List harvests error:", error);
    return NextResponse.json(
      { error: "Unable to load harvest records." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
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
            "This crop cycle is COMPLETED and read-only. Harvest records cannot be added.",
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

    const parsed = createHarvestSchema.safeParse(body);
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
    const dateError = validateHarvestDateOrder({
      harvestDate: data.harvestDate,
      plantingDate: cycle.plantingDate,
    });
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    let created = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextHarvestCode();
      try {
        created = await prisma.harvest.create({
          data: {
            harvestCode: nextCode,
            cropCycleId: cycle.id,
            harvestDate: data.harvestDate,
            cropName: cycle.cropName,
            harvestQuantity: data.harvestQuantity,
            qualityGrade: data.qualityGrade,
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
        { error: "Could not allocate a unique harvest code. Please try again." },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.HARVEST_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        harvestCode: created.harvestCode,
        cropName: created.cropName,
        harvestQuantity: created.harvestQuantity,
        qualityGrade: created.qualityGrade,
        harvestDate: created.harvestDate.toISOString(),
      },
    });

    return NextResponse.json(
      {
        message: `Harvest ${created.harvestCode} recorded.`,
        harvest: serializeHarvest(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create harvest error:", error);
    return NextResponse.json(
      { error: "Unable to record harvest batch." },
      { status: 500 }
    );
  }
}
