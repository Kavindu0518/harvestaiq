import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  findDuplicateActiveBuyer,
  serializeBuyer,
  updateBuyerSchema,
} from "@/lib/buyers";
import { requireHarvestActor } from "@/lib/harvests";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireHarvestActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor } = authResult;
    const { id } = await context.params;
    if (!objectIdSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "Invalid buyer identifier." },
        { status: 400 }
      );
    }

    const existing = await prisma.buyer.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Buyer not found." }, { status: 404 });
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

    const parsed = updateBuyerSchema.safeParse(body);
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
    const nextName = data.name ?? existing.name;
    const nextStatus = data.status ?? existing.status;

    if (nextStatus === "ACTIVE") {
      const duplicate = await findDuplicateActiveBuyer(nextName, existing.id);
      if (duplicate) {
        return NextResponse.json(
          {
            error: `Another active buyer named "${duplicate.name}" (${duplicate.buyerCode}) already exists.`,
          },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.buyer.update({
      where: { id: existing.id },
      data: {
        name: nextName,
        contactPerson:
          data.contactPerson !== undefined
            ? data.contactPerson
            : existing.contactPerson,
        phone: data.phone !== undefined ? data.phone : existing.phone,
        location:
          data.location !== undefined ? data.location : existing.location,
        buyerType: data.buyerType ?? existing.buyerType,
        defaultCommissionRate:
          data.defaultCommissionRate !== undefined
            ? data.defaultCommissionRate
            : existing.defaultCommissionRate,
        status: nextStatus,
        notes: data.notes !== undefined ? data.notes : existing.notes,
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.BUYER_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        buyerCode: updated.buyerCode,
        buyerName: updated.name,
        status: updated.status,
        defaultCommissionRate: updated.defaultCommissionRate,
      },
    });

    return NextResponse.json(
      {
        message: `Buyer ${updated.buyerCode} updated.`,
        buyer: serializeBuyer(updated),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update buyer error:", error);
    return NextResponse.json(
      { error: "Unable to update buyer." },
      { status: 500 }
    );
  }
}
