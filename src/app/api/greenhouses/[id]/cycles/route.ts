import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createCropCycleSchema,
  getNextCycleCode,
  serializeCropCycle,
} from "@/lib/crop-cycles";
import { requireGreenhouseActor } from "@/lib/greenhouses";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireGreenhouseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { id } = await context.params;

    if (!objectIdSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "Invalid greenhouse identifier." },
        { status: 400 }
      );
    }

    const greenhouse = await prisma.greenhouse.findUnique({
      where: { id },
      select: { id: true, greenhouseCode: true },
    });

    if (!greenhouse) {
      return NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    const cycles = await prisma.cropCycle.findMany({
      where: { greenhouseId: greenhouse.id },
      orderBy: [{ plantingDate: "desc" }, { createdAt: "desc" }],
      include: {
        facilities: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json(
      { cycles: cycles.map(serializeCropCycle) },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("List greenhouse cycles error:", error);
    return NextResponse.json(
      { error: "Unable to load crop cycles." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireGreenhouseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { id } = await context.params;

    if (!objectIdSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "Invalid greenhouse identifier." },
        { status: 400 }
      );
    }

    const greenhouse = await prisma.greenhouse.findUnique({
      where: { id },
      select: { id: true, greenhouseCode: true, name: true },
    });

    if (!greenhouse) {
      return NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    // System Rule #3: A greenhouse can only have one ACTIVE CropCycle at a time.
    const existingActiveCycle = await prisma.cropCycle.findFirst({
      where: {
        greenhouseId: greenhouse.id,
        status: "ACTIVE",
      },
      select: { id: true, cycleCode: true },
    });

    if (existingActiveCycle) {
      return NextResponse.json(
        {
          error:
            "This greenhouse already has an active crop cycle. Complete the current cycle before starting a new one.",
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

    const parsed = createCropCycleSchema.safeParse(body);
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
    const cycleCode = await getNextCycleCode();

    const uniqueFacilitiesMap = new Map<
      string,
      { facilityType: string; customName: string | null; notes: string | null }
    >();
    for (const item of data.facilities) {
      if (!uniqueFacilitiesMap.has(item.facilityType)) {
        uniqueFacilitiesMap.set(item.facilityType, {
          facilityType: item.facilityType,
          customName: item.customName ?? null,
          notes: item.notes ?? null,
        });
      }
    }
    const facilityCreates = Array.from(uniqueFacilitiesMap.values());

    const createdCycle = await prisma.cropCycle.create({
      data: {
        cycleCode,
        greenhouseId: greenhouse.id,
        cropName: data.cropName,
        cropVariety: data.cropVariety ?? null,
        cropImageUrl: data.cropImageUrl ?? null,
        plantingDate: data.plantingDate,
        expectedHarvestDate: data.expectedHarvestDate ?? null,
        expectedEndDate: data.expectedEndDate ?? null,
        description: data.description ?? null,
        growingSystem: data.growingSystem,
        otherGrowingSystem:
          data.growingSystem === "OTHER"
            ? (data.otherGrowingSystem ?? null)
            : null,
        status: "ACTIVE",
        createdById: actor.id,
        ...(facilityCreates.length > 0
          ? {
              facilities: {
                create: facilityCreates,
              },
            }
          : {}),
      },
      include: {
        facilities: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_CYCLE_STARTED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseId: greenhouse.id,
        greenhouseCode: greenhouse.greenhouseCode,
        cropCycleId: createdCycle.id,
        cycleCode: createdCycle.cycleCode,
        cropName: createdCycle.cropName,
        growingSystem: createdCycle.growingSystem,
        facilityCount: createdCycle.facilities.length,
      },
    });

    return NextResponse.json(
      {
        message: "Crop cycle started successfully.",
        cycle: serializeCropCycle(createdCycle),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A crop cycle with this cycle code already exists. Please retry." },
        { status: 409 }
      );
    }

    console.error("Create crop cycle error:", error);
    return NextResponse.json(
      { error: "Unable to start crop cycle." },
      { status: 500 }
    );
  }
}
