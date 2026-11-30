import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { requireHarvestActor } from "@/lib/harvests";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ disposalId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { disposalId } = await context.params;

    if (!objectIdSchema.safeParse(disposalId).success) {
      return NextResponse.json(
        { error: "Invalid stock adjustment identifier." },
        { status: 400 }
      );
    }

    const disposal = await prisma.harvestDisposal.findUnique({
      where: { id: disposalId },
      select: {
        id: true,
        disposalCode: true,
        harvestId: true,
        quantity: true,
        reason: true,
        harvest: {
          select: {
            harvestCode: true,
          },
        },
        cropCycle: {
          select: {
            id: true,
            cycleCode: true,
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

    if (!disposal) {
      return NextResponse.json(
        { error: "Stock adjustment record not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(
        disposal.cropCycle.greenhouse.greenhouseCode
      )
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    if (disposal.cropCycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Stock adjustments cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.harvestDisposal.delete({
      where: { id: disposal.id },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.HARVEST_DISPOSAL_DELETED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: disposal.cropCycle.greenhouse.greenhouseCode,
        cycleCode: disposal.cropCycle.cycleCode,
        harvestCode: disposal.harvest.harvestCode,
        disposalCode: disposal.disposalCode,
        quantity: disposal.quantity,
        reason: disposal.reason,
      },
    });

    return NextResponse.json(
      {
        message: `Adjustment ${disposal.disposalCode} deleted and stock restored.`,
        deletedId: disposal.id,
        harvestId: disposal.harvestId,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete harvest disposal error:", error);
    return NextResponse.json(
      { error: "Unable to delete stock adjustment." },
      { status: 500 }
    );
  }
}
