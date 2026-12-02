import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Role } from "@prisma/client";
import { auth } from "@/auth";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ payoutId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const actor = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        role: true,
      },
    });

    if (!actor) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (actor.role !== Role.OWNER_ADMIN) {
      return NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin accounts can delete profit payout entries.",
        },
        { status: 403 }
      );
    }

    const { payoutId } = await context.params;
    if (!objectIdSchema.safeParse(payoutId).success) {
      return NextResponse.json(
        { error: "Invalid profit payout identifier." },
        { status: 400 }
      );
    }

    const existing = await prisma.profitPayout.findUnique({
      where: { id: payoutId },
      include: {
        greenhouse: {
          select: {
            greenhouseCode: true,
          },
        },
        cropCycle: {
          select: {
            cycleCode: true,
          },
        },
        manager: {
          select: {
            id: true,
            name: true,
            userCode: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Profit payout record not found." },
        { status: 404 }
      );
    }

    await prisma.profitPayout.delete({
      where: { id: existing.id },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.PROFIT_PAYOUT_DELETED,
      ipAddress,
      userAgent,
      metadata: {
        payoutId: existing.id,
        greenhouseCode: existing.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle?.cycleCode ?? null,
        managerId: existing.manager.id,
        managerName: existing.manager.name,
        managerUserCode: existing.manager.userCode,
        amount: existing.amount,
        payoutDate: existing.payoutDate.toISOString(),
      },
    });

    return NextResponse.json(
      {
        message: `Profit payout entry for ${existing.manager.name} deleted.`,
        deletedId: existing.id,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete profit payout error:", error);
    return NextResponse.json(
      { error: "Unable to delete profit payout entry." },
      { status: 500 }
    );
  }
}
