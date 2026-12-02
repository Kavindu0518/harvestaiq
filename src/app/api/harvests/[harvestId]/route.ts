import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  requireHarvestActor,
  serializeHarvest,
  updateHarvestSchema,
  type HarvestActor,
} from "@/lib/harvests";
import { roundHarvestKg } from "@/lib/harvests-constants";
import { prisma } from "@/lib/prisma";
import { validateHarvestDateOrder } from "@/lib/date-integrity";
import { objectIdSchema } from "@/lib/validation";

async function resolveMutableHarvest(
  harvestId: string,
  actor: HarvestActor,
  hasGlobalAccess: boolean,
  actionLabel: "edited" | "deleted"
) {
  if (!objectIdSchema.safeParse(harvestId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid harvest record identifier." },
        { status: 400 }
      ),
    };
  }

  const harvest = await prisma.harvest.findUnique({
    where: { id: harvestId },
    select: {
      id: true,
      harvestCode: true,
      harvestDate: true,
      harvestQuantity: true,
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
    return {
      errorResponse: NextResponse.json(
        { error: "Harvest record not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(
      harvest.cropCycle.greenhouse.greenhouseCode
    )
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      ),
    };
  }

  if (harvest.cropCycle.status === "COMPLETED") {
    return {
      errorResponse: NextResponse.json(
        {
          error: `This crop cycle is COMPLETED and read-only. Harvest records cannot be ${actionLabel}.`,
        },
        { status: 409 }
      ),
    };
  }

  return { harvest };
}

export async function PATCH(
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
    const resolved = await resolveMutableHarvest(
      harvestId,
      actor,
      hasGlobalAccess,
      "edited"
    );
    if (resolved.errorResponse || !resolved.harvest) {
      return resolved.errorResponse!;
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

    const parsed = updateHarvestSchema.safeParse(body);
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
    const [linkedSales, linkedDisposals] = await Promise.all([
      prisma.sale.findMany({
        where: { harvestId: resolved.harvest.id },
        select: { saleCode: true, soldQuantity: true, saleDate: true },
        orderBy: { saleCode: "asc" },
      }),
      prisma.harvestDisposal.findMany({
        where: { harvestId: resolved.harvest.id },
        select: { disposalCode: true, quantity: true, disposalDate: true },
        orderBy: { disposalCode: "asc" },
      }),
    ]);

    if (data.harvestDate !== undefined) {
      const dateError = validateHarvestDateOrder({
        harvestDate: data.harvestDate,
        plantingDate: resolved.harvest.cropCycle.plantingDate,
        linkedEventDates: [
          ...linkedSales.map((s) => s.saleDate),
          ...linkedDisposals.map((d) => d.disposalDate),
        ],
      });
      if (dateError) {
        return NextResponse.json({ error: dateError }, { status: 400 });
      }
    }

    const alreadySoldKg = roundHarvestKg(
      linkedSales.reduce((sum, s) => sum + s.soldQuantity, 0)
    );
    const alreadyDisposedKg = roundHarvestKg(
      linkedDisposals.reduce((sum, d) => sum + d.quantity, 0)
    );
    const totalAllocatedKg = roundHarvestKg(alreadySoldKg + alreadyDisposedKg);

    if (
      data.harvestQuantity !== undefined &&
      data.harvestQuantity + 0.001 < totalAllocatedKg
    ) {
      const codeParts: string[] = [];
      if (linkedSales.length > 0) {
        codeParts.push(
          `${alreadySoldKg} kg sold (${linkedSales.map((s) => s.saleCode).join(", ")})`
        );
      }
      if (linkedDisposals.length > 0) {
        codeParts.push(
          `${alreadyDisposedKg} kg non-sale usage/wastage (${linkedDisposals.map((d) => d.disposalCode).join(", ")})`
        );
      }
      return NextResponse.json(
        {
          error: `Cannot reduce harvest quantity to ${data.harvestQuantity} kg because ${totalAllocatedKg} kg is already allocated: ${codeParts.join(" and ")}. Adjust those records first.`,
        },
        { status: 400 }
      );
    }

    const updated = await prisma.harvest.update({
      where: { id: resolved.harvest.id },
      data: {
        ...(data.harvestDate !== undefined
          ? { harvestDate: data.harvestDate }
          : {}),
        ...(data.harvestQuantity !== undefined
          ? { harvestQuantity: data.harvestQuantity }
          : {}),
        ...(data.qualityGrade !== undefined
          ? { qualityGrade: data.qualityGrade }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.HARVEST_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: resolved.harvest.cropCycle.greenhouse.greenhouseCode,
        cycleCode: resolved.harvest.cropCycle.cycleCode,
        harvestCode: updated.harvestCode,
        previousQuantity: resolved.harvest.harvestQuantity,
        harvestQuantity: updated.harvestQuantity,
        qualityGrade: updated.qualityGrade,
        alreadySoldKg,
        alreadyDisposedKg,
      },
    });

    return NextResponse.json(
      {
        message: `Harvest ${updated.harvestCode} updated.`,
        harvest: serializeHarvest(updated, alreadySoldKg, alreadyDisposedKg),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update harvest error:", error);
    return NextResponse.json(
      { error: "Unable to update harvest record." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ harvestId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { harvestId } = await context.params;
    const resolved = await resolveMutableHarvest(
      harvestId,
      actor,
      hasGlobalAccess,
      "deleted"
    );
    if (resolved.errorResponse || !resolved.harvest) {
      return resolved.errorResponse!;
    }

    const linkedSales = await prisma.sale.findMany({
      where: { harvestId: resolved.harvest.id },
      select: { saleCode: true },
      orderBy: { saleCode: "asc" },
    });

    if (linkedSales.length > 0) {
      const saleCodes = linkedSales.map((s) => s.saleCode).join(", ");
      return NextResponse.json(
        {
          error: `Cannot delete ${resolved.harvest.harvestCode} because ${linkedSales.length} sale record(s) (${saleCodes}) are linked to it. Delete or reassign those sales records in the Sales tab first.`,
        },
        { status: 400 }
      );
    }

    await prisma.harvest.delete({
      where: { id: resolved.harvest.id },
    });

    return NextResponse.json(
      {
        message: `Harvest ${resolved.harvest.harvestCode} deleted.`,
        deletedId: resolved.harvest.id,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete harvest error:", error);
    return NextResponse.json(
      { error: "Unable to delete harvest record." },
      { status: 500 }
    );
  }
}
