import { NextResponse } from "next/server";
import { AuthEventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  requireGreenhouseActor,
  serializeGreenhouse,
  updateGreenhouseSchema,
} from "@/lib/greenhouses";
import { objectIdSchema } from "@/lib/validation";

export async function PATCH(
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = updateGreenhouseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const existing = await prisma.greenhouse.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(existing.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    const data = parsed.data;
    const updatePayload: Prisma.GreenhouseUpdateInput = {};

    if (data.greenhouseCode !== undefined) {
      if (data.greenhouseCode !== existing.greenhouseCode) {
        const duplicate = await prisma.greenhouse.findUnique({
          where: { greenhouseCode: data.greenhouseCode },
          select: { id: true },
        });
        if (duplicate) {
          return NextResponse.json(
            {
              error: `A greenhouse with code "${data.greenhouseCode}" already exists.`,
            },
            { status: 409 }
          );
        }
      }
      updatePayload.greenhouseCode = data.greenhouseCode;
    }

    if (data.name !== undefined) updatePayload.name = data.name;
    if (data.description !== undefined)
      updatePayload.description = data.description;
    if (data.greenhouseType !== undefined)
      updatePayload.greenhouseType = data.greenhouseType;
    if (data.status !== undefined) updatePayload.status = data.status;
    if (data.country !== undefined) updatePayload.country = data.country;
    if (data.province !== undefined) updatePayload.province = data.province;
    if (data.district !== undefined) updatePayload.district = data.district;
    if (data.city !== undefined) updatePayload.city = data.city;
    if (data.address !== undefined) updatePayload.address = data.address;
    if (data.latitude !== undefined) updatePayload.latitude = data.latitude;
    if (data.longitude !== undefined) updatePayload.longitude = data.longitude;
    if (data.totalArea !== undefined) updatePayload.totalArea = data.totalArea;
    if (data.areaUnit !== undefined) updatePayload.areaUnit = data.areaUnit;
    if (data.length !== undefined) updatePayload.length = data.length;
    if (data.width !== undefined) updatePayload.width = data.width;
    if (data.growingArea !== undefined)
      updatePayload.growingArea = data.growingArea;
    if (data.sectionCount !== undefined)
      updatePayload.sectionCount = data.sectionCount;

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { error: "No greenhouse fields provided to update." },
        { status: 400 }
      );
    }

    const updatedGreenhouse = await prisma.greenhouse.update({
      where: { id },
      data: updatePayload,
      include: {
        _count: {
          select: { cropCycles: true },
        },
      },
    });

    if (updatedGreenhouse.greenhouseCode !== existing.greenhouseCode) {
      const affectedUsers = await prisma.user.findMany({
        where: { assignedGreenhouses: { has: existing.greenhouseCode } },
        select: { id: true, assignedGreenhouses: true },
      });

      await Promise.all(
        affectedUsers.map((affectedUser) => {
          const nextAssigned = Array.from(
            new Set(
              affectedUser.assignedGreenhouses.map((code) =>
                code === existing.greenhouseCode
                  ? updatedGreenhouse.greenhouseCode
                  : code
              )
            )
          );
          return prisma.user.update({
            where: { id: affectedUser.id },
            data: { assignedGreenhouses: nextAssigned },
          });
        })
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.GREENHOUSE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseId: updatedGreenhouse.id,
        greenhouseCode: updatedGreenhouse.greenhouseCode,
        updatedFields: Object.keys(updatePayload),
        previousStatus: existing.status,
        nextStatus: updatedGreenhouse.status,
        previousCode: existing.greenhouseCode,
        nextCode: updatedGreenhouse.greenhouseCode,
      },
    });

    return NextResponse.json(
      {
        message: "Greenhouse updated successfully.",
        greenhouse: serializeGreenhouse(updatedGreenhouse),
      },
      { status: 200 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A greenhouse with this greenhouse code already exists." },
        { status: 409 }
      );
    }

    console.error("Update greenhouse error:", error);
    return NextResponse.json(
      { error: "Unable to update greenhouse." },
      { status: 500 }
    );
  }
}
