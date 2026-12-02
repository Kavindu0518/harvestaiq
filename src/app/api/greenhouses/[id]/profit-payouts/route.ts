import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AccountStatus, AuthEventType, Role } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { toCalendarDateKey } from "@/lib/date-integrity";
import { requireExpenseActor, type ExpenseActor } from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
import {
  createProfitPayoutSchema,
  listProfitPayoutsForGreenhouse,
  serializeProfitPayout,
} from "@/lib/profit-payouts";
import { objectIdSchema } from "@/lib/validation";

async function resolveAuthorizedGreenhouse(
  greenhouseId: string,
  actor: ExpenseActor,
  hasGlobalAccess: boolean
) {
  if (!objectIdSchema.safeParse(greenhouseId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid greenhouse identifier." },
        { status: 400 }
      ),
    };
  }

  const greenhouse = await prisma.greenhouse.findUnique({
    where: { id: greenhouseId },
    select: {
      id: true,
      greenhouseCode: true,
      name: true,
    },
  });

  if (!greenhouse) {
    return {
      errorResponse: NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(greenhouse.greenhouseCode)
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      ),
    };
  }

  return { greenhouse };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { id } = await context.params;
    const resolved = await resolveAuthorizedGreenhouse(
      id,
      actor,
      hasGlobalAccess
    );
    if (resolved.errorResponse || !resolved.greenhouse) {
      return resolved.errorResponse!;
    }

    const rawCycleId = request.nextUrl.searchParams.get("cropCycleId")?.trim();
    if (rawCycleId && !objectIdSchema.safeParse(rawCycleId).success) {
      return NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      );
    }

    const data = await listProfitPayoutsForGreenhouse(
      resolved.greenhouse.id,
      resolved.greenhouse.greenhouseCode,
      rawCycleId || null
    );
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List profit payouts error:", error);
    return NextResponse.json(
      { error: "Unable to load profit payout records." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { id } = await context.params;
    const resolved = await resolveAuthorizedGreenhouse(
      id,
      actor,
      hasGlobalAccess
    );
    if (resolved.errorResponse || !resolved.greenhouse) {
      return resolved.errorResponse!;
    }

    const { greenhouse } = resolved;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = createProfitPayoutSchema.safeParse(body);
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
    const targetCycleId = data.cropCycleId ?? null;

    const [manager, linkedCycle] = await Promise.all([
      prisma.user.findUnique({
        where: { id: data.managerId },
        select: {
          id: true,
          userCode: true,
          name: true,
          role: true,
          isActive: true,
          accountStatus: true,
          assignedGreenhouses: true,
        },
      }),
      targetCycleId
        ? prisma.cropCycle.findUnique({
            where: { id: targetCycleId },
            select: {
              id: true,
              cycleCode: true,
              greenhouseId: true,
              plantingDate: true,
            },
          })
        : Promise.resolve(null),
    ]);

    if (!manager || !manager.isActive || manager.accountStatus !== AccountStatus.ACTIVE) {
      return NextResponse.json(
        { error: "Selected manager account is not active." },
        { status: 400 }
      );
    }

    const isEligibleRole =
      manager.role === Role.OWNER_ADMIN ||
      (manager.role === Role.FARM_MANAGER &&
        (manager.assignedGreenhouses.includes("ALL") ||
          manager.assignedGreenhouses.includes(greenhouse.greenhouseCode)));

    if (!isEligibleRole) {
      return NextResponse.json(
        {
          error: `Selected user is not an assigned manager for ${greenhouse.greenhouseCode}.`,
        },
        { status: 400 }
      );
    }

    if (targetCycleId) {
      if (!linkedCycle || linkedCycle.greenhouseId !== greenhouse.id) {
        return NextResponse.json(
          { error: "Selected crop cycle does not belong to this greenhouse." },
          { status: 400 }
        );
      }

      const payoutDateKey = toCalendarDateKey(data.payoutDate);
      const plantingDateKey = toCalendarDateKey(linkedCycle.plantingDate);
      if (payoutDateKey && plantingDateKey && payoutDateKey < plantingDateKey) {
        return NextResponse.json(
          {
            error: `Payout date (${payoutDateKey}) cannot be earlier than the crop cycle planting date (${plantingDateKey}).`,
          },
          { status: 400 }
        );
      }
    }

    const created = await prisma.profitPayout.create({
      data: {
        greenhouseId: greenhouse.id,
        cropCycleId: targetCycleId,
        managerId: manager.id,
        amount: data.amount,
        payoutDate: data.payoutDate,
        notes: data.notes ?? null,
        recordedById: actor.id,
      },
      include: {
        cropCycle: {
          select: {
            cycleCode: true,
            cropName: true,
          },
        },
        manager: {
          select: {
            id: true,
            name: true,
            userCode: true,
            role: true,
          },
        },
        recordedBy: {
          select: {
            name: true,
          },
        },
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.PROFIT_PAYOUT_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        payoutId: created.id,
        greenhouseCode: greenhouse.greenhouseCode,
        cycleCode: created.cropCycle?.cycleCode ?? null,
        managerId: manager.id,
        managerName: manager.name,
        managerUserCode: manager.userCode,
        amount: created.amount,
        payoutDate: created.payoutDate.toISOString(),
      },
    });

    return NextResponse.json(
      {
        message: `Profit payout recorded for ${manager.name}.`,
        payout: serializeProfitPayout(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create profit payout error:", error);
    return NextResponse.json(
      { error: "Unable to record profit payout." },
      { status: 500 }
    );
  }
}
