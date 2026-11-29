import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { serializeCropCycleWithGreenhouse } from "@/lib/crop-cycles";
import { requireGreenhouseActor } from "@/lib/greenhouses";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireGreenhouseActor();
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

    return NextResponse.json(
      { cycle: serializeCropCycleWithGreenhouse(cycle) },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Get crop cycle error:", error);
    return NextResponse.json(
      { error: "Unable to load crop cycle details." },
      { status: 500 }
    );
  }
}
