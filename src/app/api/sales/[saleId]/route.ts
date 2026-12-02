import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  getAllocatedStockForHarvest,
  requireHarvestActor,
  type HarvestActor,
} from "@/lib/harvests";
import { roundHarvestKg } from "@/lib/harvests-constants";
import { prisma } from "@/lib/prisma";
import {
  OVERSELL_TOLERANCE_KG,
  serializeSale,
  updateSaleSchema,
} from "@/lib/sales";
import { roundCurrency } from "@/lib/sales-constants";
import { validateSaleDateOrder } from "@/lib/date-integrity";
import { objectIdSchema } from "@/lib/validation";

async function resolveMutableSale(
  saleId: string,
  actor: HarvestActor,
  hasGlobalAccess: boolean,
  actionLabel: "edited" | "deleted"
) {
  if (!objectIdSchema.safeParse(saleId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid sale record identifier." },
        { status: 400 }
      ),
    };
  }

  const sale = await prisma.sale.findUnique({
    where: { id: saleId },
    select: {
      id: true,
      saleCode: true,
      cropCycleId: true,
      harvestId: true,
      saleDate: true,
      soldQuantity: true,
      pricePerKg: true,
      sellerCommission: true,
      buyerId: true,
      buyerName: true,
      buyerContact: true,
      notes: true,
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

  if (!sale) {
    return {
      errorResponse: NextResponse.json(
        { error: "Sale record not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(
      sale.cropCycle.greenhouse.greenhouseCode
    )
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      ),
    };
  }

  if (sale.cropCycle.status === "COMPLETED") {
    return {
      errorResponse: NextResponse.json(
        {
          error: `This crop cycle is COMPLETED and read-only. Sale records cannot be ${actionLabel}.`,
        },
        { status: 409 }
      ),
    };
  }

  return { sale };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ saleId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { saleId } = await context.params;
    const resolved = await resolveMutableSale(
      saleId,
      actor,
      hasGlobalAccess,
      "edited"
    );
    if (resolved.errorResponse || !resolved.sale) {
      return resolved.errorResponse!;
    }

    const existingSale = resolved.sale;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = updateSaleSchema.safeParse(body);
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
    const targetHarvestId = data.harvestId ?? existingSale.harvestId;
    const nextSaleDate = data.saleDate ?? existingSale.saleDate;
    const nextSoldQuantity = data.soldQuantity ?? existingSale.soldQuantity;
    const nextPricePerKg = data.pricePerKg ?? existingSale.pricePerKg;
    const nextSellerCommission =
      data.sellerCommission ?? existingSale.sellerCommission;
    let nextBuyerId =
      data.buyerId !== undefined ? data.buyerId : existingSale.buyerId;
    let nextBuyerName = data.buyerName ?? existingSale.buyerName;
    let nextBuyerContact =
      data.buyerContact !== undefined
        ? data.buyerContact
        : existingSale.buyerContact;
    const nextNotes =
      data.notes !== undefined ? data.notes : existingSale.notes;

    if (data.buyerId !== undefined && data.buyerId !== null) {
      const buyer = await prisma.buyer.findUnique({
        where: { id: data.buyerId },
        select: { id: true, name: true, phone: true },
      });
      if (!buyer) {
        return NextResponse.json(
          { error: "Selected buyer could not be found." },
          { status: 400 }
        );
      }
      nextBuyerId = buyer.id;
      nextBuyerName = buyer.name;
      if (!nextBuyerContact && buyer.phone) {
        nextBuyerContact = buyer.phone;
      }
    }

    const targetHarvest = await prisma.harvest.findFirst({
      where: {
        id: targetHarvestId,
        cropCycleId: existingSale.cropCycleId,
      },
      select: {
        id: true,
        harvestCode: true,
        harvestDate: true,
        harvestQuantity: true,
      },
    });

    if (!targetHarvest) {
      return NextResponse.json(
        {
          error:
            "Selected harvest batch does not belong to this crop cycle or could not be found.",
        },
        { status: 400 }
      );
    }

    const dateError = validateSaleDateOrder({
      saleDate: nextSaleDate,
      harvestDate: targetHarvest.harvestDate,
      plantingDate: existingSale.cropCycle.plantingDate,
    });
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    const { soldQuantity: otherSalesTotal, disposedQuantity } =
      await getAllocatedStockForHarvest(targetHarvest.id, existingSale.id);
    const maxAllowed = Math.max(
      0,
      roundHarvestKg(
        targetHarvest.harvestQuantity - otherSalesTotal - disposedQuantity
      )
    );

    if (nextSoldQuantity > maxAllowed + OVERSELL_TOLERANCE_KG) {
      return NextResponse.json(
        {
          error: `Sold quantity (${nextSoldQuantity} kg) exceeds available stock (${maxAllowed} kg) on ${targetHarvest.harvestCode}.`,
        },
        { status: 400 }
      );
    }

    const grossSales = roundCurrency(nextSoldQuantity * nextPricePerKg);
    const netRevenue = roundCurrency(grossSales - nextSellerCommission);

    const updated = await prisma.sale.update({
      where: { id: existingSale.id },
      data: {
        harvestId: targetHarvest.id,
        saleDate: nextSaleDate,
        soldQuantity: nextSoldQuantity,
        pricePerKg: nextPricePerKg,
        grossSales,
        sellerCommission: nextSellerCommission,
        netRevenue,
        buyerId: nextBuyerId,
        buyerName: nextBuyerName,
        buyerContact: nextBuyerContact,
        notes: nextNotes,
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

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.SALE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: existingSale.cropCycle.greenhouse.greenhouseCode,
        cycleCode: existingSale.cropCycle.cycleCode,
        saleCode: updated.saleCode,
        harvestCode: targetHarvest.harvestCode,
        previousHarvestId: existingSale.harvestId,
        harvestId: targetHarvest.id,
        previousSoldQuantity: existingSale.soldQuantity,
        soldQuantity: updated.soldQuantity,
        pricePerKg: updated.pricePerKg,
        grossSales: updated.grossSales,
        sellerCommission: updated.sellerCommission,
        netRevenue: updated.netRevenue,
        buyerName: updated.buyerName,
      },
    });

    return NextResponse.json(
      {
        message: `Sale ${updated.saleCode} updated.`,
        sale: serializeSale(updated),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update sale error:", error);
    return NextResponse.json(
      { error: "Unable to update sale record." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ saleId: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { saleId } = await context.params;
    const resolved = await resolveMutableSale(
      saleId,
      actor,
      hasGlobalAccess,
      "deleted"
    );
    if (resolved.errorResponse || !resolved.sale) {
      return resolved.errorResponse!;
    }

    const sale = resolved.sale;
    await prisma.sale.delete({
      where: { id: sale.id },
    });

    return NextResponse.json(
      {
        message: `Sale ${sale.saleCode} deleted and harvest stock restored.`,
        deletedId: sale.id,
        harvestId: sale.harvestId,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete sale error:", error);
    return NextResponse.json(
      { error: "Unable to delete sale record." },
      { status: 500 }
    );
  }
}
