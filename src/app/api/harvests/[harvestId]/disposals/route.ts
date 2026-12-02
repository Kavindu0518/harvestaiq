import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createDisposalSchema,
  getAllocatedStockForHarvest,
  getNextDisposalCode,
  requireHarvestActor,
  serializeHarvestDisposal,
} from "@/lib/harvests";
import { roundHarvestKg } from "@/lib/harvests-constants";
import { prisma } from "@/lib/prisma";
import { OVERSELL_TOLERANCE_KG } from "@/lib/sales";
import { validateDisposalDateOrder } from "@/lib/date-integrity";
import { objectIdSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ harvestId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { harvestId } = await context.params;

    if (!objectIdSchema.safeParse(harvestId).success) {
      return NextResponse.json(
        { error: "Invalid harvest record identifier." },
        { status: 400 }
      );
    }

    const harvest = await prisma.harvest.findUnique({
      where: { id: harvestId },
      select: {
        id: true,
        harvestCode: true,
        harvestDate: true,
        harvestQuantity: true,
        qualityGrade: true,
        cropName: true,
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

    if (!harvest) {
      return NextResponse.json(
        { error: "Harvest record not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        harvest.cropCycle.greenhouse.greenhouseCode
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    if (harvest.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Stock disposals cannot be recorded.",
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

    const parsed = createDisposalSchema.safeParse(body);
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
    const dateError = validateDisposalDateOrder({
      disposalDate: data.disposalDate,
      harvestDate: harvest.harvestDate,
      plantingDate: harvest.cropCycle.plantingDate,
    });
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    const { soldQuantity, disposedQuantity } =
      await getAllocatedStockForHarvest(harvest.id);
    const remainingQuantity = Math.max(
      0,
      roundHarvestKg(harvest.harvestQuantity - soldQuantity - disposedQuantity)
    );

    if (data.quantity > remainingQuantity + OVERSELL_TOLERANCE_KG) {
      return NextResponse.json(
        {
          error: `Quantity (${data.quantity} kg) exceeds remaining available stock (${remainingQuantity} kg) on ${harvest.harvestCode}.`,
        },
        { status: 400 }
      );
    }

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextDisposalCode();
      try {
        created = await prisma.harvestDisposal.create({
          data: {
            disposalCode: nextCode,
            cropCycleId: harvest.cropCycle.id,
            harvestId: harvest.id,
            disposalDate: data.disposalDate,
            quantity: data.quantity,
            reason: data.reason,
            recipientOrNote: data.recipientOrNote ?? null,
            recordedById: actor.id,
            recordedByName: actor.name,
          },
          include: {
            harvest: {
              select: {
                id: true,
                harvestCode: true,
                harvestDate: true,
                qualityGrade: true,
                cropName: true,
              },
            },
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
            "Could not allocate a unique disposal code. Please try again.",
        },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.HARVEST_DISPOSAL_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: harvest.cropCycle.greenhouse.greenhouseCode,
        cycleCode: harvest.cropCycle.cycleCode,
        harvestCode: harvest.harvestCode,
        disposalCode: created.disposalCode,
        quantity: created.quantity,
        reason: created.reason,
        recipientOrNote: created.recipientOrNote,
        disposalDate: created.disposalDate.toISOString(),
      },
    });

    return NextResponse.json(
      {
        message: `Adjustment ${created.disposalCode} recorded.`,
        disposal: serializeHarvestDisposal(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create harvest disposal error:", error);
    return NextResponse.json(
      { error: "Unable to record wastage or non-sale usage." },
      { status: 500 }
    );
  }
}
