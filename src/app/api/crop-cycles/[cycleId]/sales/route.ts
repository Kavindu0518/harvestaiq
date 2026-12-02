import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  getAllocatedStockForHarvest,
  requireHarvestActor,
  type HarvestActor,
} from "@/lib/harvests";
import { roundHarvestKg } from "@/lib/harvests-constants";
import { prisma } from "@/lib/prisma";
import {
  createSaleSchema,
  getNextSaleCode,
  listSalesForCycle,
  OVERSELL_TOLERANCE_KG,
  serializeSale,
} from "@/lib/sales";
import { roundCurrency } from "@/lib/sales-constants";
import { validateSaleDateOrder } from "@/lib/date-integrity";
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

    const data = await listSalesForCycle(resolved.cycle.id);
    return NextResponse.json(
      {
        sales: data.sales,
        harvestStocks: data.harvestStocks,
        summary: data.summary,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("List sales error:", error);
    return NextResponse.json(
      { error: "Unable to load sales records." },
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
            "This crop cycle is COMPLETED and read-only. Sales records cannot be added.",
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

    const parsed = createSaleSchema.safeParse(body);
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

    const harvest = await prisma.harvest.findFirst({
      where: {
        id: data.harvestId,
        cropCycleId: cycle.id,
      },
      select: {
        id: true,
        harvestCode: true,
        harvestDate: true,
        harvestQuantity: true,
        qualityGrade: true,
        cropName: true,
      },
    });

    if (!harvest) {
      return NextResponse.json(
        {
          error:
            "Selected harvest batch does not belong to this crop cycle or could not be found.",
        },
        { status: 400 }
      );
    }

    const dateError = validateSaleDateOrder({
      saleDate: data.saleDate,
      harvestDate: harvest.harvestDate,
      plantingDate: cycle.plantingDate,
    });
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    const { soldQuantity: alreadySoldKg, disposedQuantity: alreadyDisposedKg } =
      await getAllocatedStockForHarvest(harvest.id);
    const remainingQuantity = Math.max(
      0,
      roundHarvestKg(harvest.harvestQuantity - alreadySoldKg - alreadyDisposedKg)
    );

    if (data.soldQuantity > remainingQuantity + OVERSELL_TOLERANCE_KG) {
      return NextResponse.json(
        {
          error: `Sold quantity (${data.soldQuantity} kg) exceeds remaining stock (${remainingQuantity} kg) for ${harvest.harvestCode}.`,
        },
        { status: 400 }
      );
    }

    const grossSales = roundCurrency(data.soldQuantity * data.pricePerKg);
    const netRevenue = roundCurrency(grossSales - data.sellerCommission);

    let resolvedBuyerId: string | null = data.buyerId ?? null;
    let resolvedBuyerName = data.buyerName;
    let resolvedBuyerContact = data.buyerContact ?? null;

    if (resolvedBuyerId) {
      const buyer = await prisma.buyer.findUnique({
        where: { id: resolvedBuyerId },
        select: { id: true, name: true, phone: true },
      });
      if (!buyer) {
        return NextResponse.json(
          { error: "Selected buyer could not be found." },
          { status: 400 }
        );
      }
      resolvedBuyerId = buyer.id;
      resolvedBuyerName = buyer.name;
      if (!resolvedBuyerContact && buyer.phone) {
        resolvedBuyerContact = buyer.phone;
      }
    }

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextSaleCode();
      try {
        created = await prisma.sale.create({
          data: {
            saleCode: nextCode,
            cropCycleId: cycle.id,
            harvestId: harvest.id,
            buyerId: resolvedBuyerId,
            saleDate: data.saleDate,
            soldQuantity: data.soldQuantity,
            pricePerKg: data.pricePerKg,
            grossSales,
            sellerCommission: data.sellerCommission,
            netRevenue,
            buyerName: resolvedBuyerName,
            buyerContact: resolvedBuyerContact,
            notes: data.notes ?? null,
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
        { error: "Could not allocate a unique sale code. Please try again." },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.SALE_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        saleCode: created.saleCode,
        harvestCode: harvest.harvestCode,
        soldQuantity: created.soldQuantity,
        pricePerKg: created.pricePerKg,
        grossSales: created.grossSales,
        sellerCommission: created.sellerCommission,
        netRevenue: created.netRevenue,
        buyerName: created.buyerName,
        saleDate: created.saleDate.toISOString(),
      },
    });

    return NextResponse.json(
      {
        message: `Sale ${created.saleCode} recorded.`,
        sale: serializeSale(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create sale error:", error);
    return NextResponse.json(
      { error: "Unable to record sale transaction." },
      { status: 500 }
    );
  }
}
