import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createBuyerSchema,
  findDuplicateActiveBuyer,
  getNextBuyerCode,
  isValidBuyerMonthFilter,
  listBuyersWithCommissionData,
  serializeBuyer,
} from "@/lib/buyers";
import { requireHarvestActor } from "@/lib/harvests";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor } = authResult;
    const rawMonth = request.nextUrl.searchParams.get("month")?.trim();

    if (rawMonth && !isValidBuyerMonthFilter(rawMonth)) {
      return NextResponse.json(
        { error: "Month must be 'ALL' or use YYYY-MM format." },
        { status: 400 }
      );
    }

    const payload = await listBuyersWithCommissionData({
      role: actor.role,
      assignedGreenhouses: actor.assignedGreenhouses,
      month: rawMonth,
    });

    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List buyers error:", error);
    return NextResponse.json(
      { error: "Unable to load registered buyers and commission ledger." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor } = authResult;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = createBuyerSchema.safeParse(body);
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
    const duplicate = await findDuplicateActiveBuyer(data.name);
    if (duplicate) {
      return NextResponse.json(
        {
          error: `An active buyer named "${duplicate.name}" (${duplicate.buyerCode}) already exists.`,
        },
        { status: 409 }
      );
    }

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextBuyerCode();
      try {
        created = await prisma.buyer.create({
          data: {
            buyerCode: nextCode,
            name: data.name,
            contactPerson: data.contactPerson ?? null,
            phone: data.phone ?? null,
            location: data.location ?? null,
            buyerType: data.buyerType,
            defaultCommissionRate: data.defaultCommissionRate ?? null,
            status: "ACTIVE",
            notes: data.notes ?? null,
            createdById: actor.id,
            createdByName: actor.name,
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
        { error: "Could not allocate a unique buyer code. Please try again." },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.BUYER_REGISTERED,
      ipAddress,
      userAgent,
      metadata: {
        buyerCode: created.buyerCode,
        buyerName: created.name,
        buyerType: created.buyerType,
        defaultCommissionRate: created.defaultCommissionRate,
      },
    });

    return NextResponse.json(
      {
        message: `Buyer ${created.buyerCode} (${created.name}) registered.`,
        buyer: serializeBuyer(created, {
          salesCount: 0,
          totalSoldKg: 0,
          grossSales: 0,
          totalCommission: 0,
          netRevenue: 0,
        }),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create buyer error:", error);
    return NextResponse.json(
      { error: "Unable to register buyer." },
      { status: 500 }
    );
  }
}
