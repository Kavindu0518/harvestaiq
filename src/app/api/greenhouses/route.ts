import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  createGreenhouseSchema,
  GREENHOUSE_STATUSES,
  GREENHOUSE_TYPES,
  requireGreenhouseActor,
  serializeGreenhouse,
} from "@/lib/greenhouses";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireGreenhouseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get("q")?.trim() ?? "";
    const statusParam = searchParams.get("status")?.trim().toUpperCase() ?? "";
    const typeParam =
      searchParams.get("greenhouseType")?.trim().toUpperCase() ?? "";

    const filters: Prisma.GreenhouseWhereInput[] = [];

    if (!hasGlobalAccess) {
      const scopedCodes = actor.assignedGreenhouses.filter(
        (code) => code.trim().length > 0 && code !== "ALL"
      );
      filters.push({
        greenhouseCode: { in: scopedCodes },
      });
    }

    if (query.length > 0) {
      filters.push({
        OR: [
          { greenhouseCode: { contains: query, mode: "insensitive" } },
          { name: { contains: query, mode: "insensitive" } },
          { city: { contains: query, mode: "insensitive" } },
          { district: { contains: query, mode: "insensitive" } },
        ],
      });
    }

    if (statusParam.length > 0 && statusParam !== "ALL") {
      if (
        !GREENHOUSE_STATUSES.includes(
          statusParam as (typeof GREENHOUSE_STATUSES)[number]
        )
      ) {
        return NextResponse.json(
          { error: "Invalid status filter value." },
          { status: 400 }
        );
      }
      filters.push({ status: statusParam });
    }

    if (typeParam.length > 0 && typeParam !== "ALL") {
      if (
        !GREENHOUSE_TYPES.includes(
          typeParam as (typeof GREENHOUSE_TYPES)[number]
        )
      ) {
        return NextResponse.json(
          { error: "Invalid greenhouseType filter value." },
          { status: 400 }
        );
      }
      filters.push({ greenhouseType: typeParam });
    }

    const where: Prisma.GreenhouseWhereInput =
      filters.length > 0 ? { AND: filters } : {};

    const greenhouses = await prisma.greenhouse.findMany({
      where,
      orderBy: { greenhouseCode: "asc" },
      include: {
        _count: {
          select: { cropCycles: true },
        },
      },
    });

    return NextResponse.json(
      {
        greenhouses: greenhouses.map(serializeGreenhouse),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("List greenhouses error:", error);
    return NextResponse.json(
      { error: "Unable to load greenhouse registry." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireGreenhouseActor();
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

    const parsed = createGreenhouseSchema.safeParse(body);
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

    const existing = await prisma.greenhouse.findUnique({
      where: { greenhouseCode: data.greenhouseCode },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: `A greenhouse with code "${data.greenhouseCode}" already exists.`,
        },
        { status: 409 }
      );
    }

    const createdGreenhouse = await prisma.greenhouse.create({
      data: {
        greenhouseCode: data.greenhouseCode,
        name: data.name,
        description: data.description ?? null,
        greenhouseType: data.greenhouseType,
        status: data.status,
        country: data.country,
        province: data.province ?? null,
        district: data.district ?? null,
        city: data.city ?? null,
        address: data.address ?? null,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        totalArea: data.totalArea ?? null,
        areaUnit: data.areaUnit ?? null,
        length: data.length ?? null,
        width: data.width ?? null,
        growingArea: data.growingArea ?? null,
        sectionCount: data.sectionCount ?? null,
      },
      include: {
        _count: {
          select: { cropCycles: true },
        },
      },
    });

    let appendedToManager = false;
    if (
      actor.role === Role.FARM_MANAGER &&
      !actor.assignedGreenhouses.includes("ALL") &&
      !actor.assignedGreenhouses.includes(createdGreenhouse.greenhouseCode)
    ) {
      const nextAssigned = Array.from(
        new Set([
          ...actor.assignedGreenhouses,
          createdGreenhouse.greenhouseCode,
        ])
      );
      await prisma.user.update({
        where: { id: actor.id },
        data: { assignedGreenhouses: nextAssigned },
      });
      appendedToManager = true;
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.GREENHOUSE_CREATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseId: createdGreenhouse.id,
        greenhouseCode: createdGreenhouse.greenhouseCode,
        name: createdGreenhouse.name,
        greenhouseType: createdGreenhouse.greenhouseType,
        status: createdGreenhouse.status,
        country: createdGreenhouse.country,
        appendedToManager,
      },
    });

    return NextResponse.json(
      {
        message: "Greenhouse registered successfully.",
        greenhouse: serializeGreenhouse(createdGreenhouse),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A greenhouse with this greenhouse code already exists." },
        { status: 409 }
      );
    }

    console.error("Create greenhouse error:", error);
    return NextResponse.json(
      { error: "Unable to create greenhouse." },
      { status: 500 }
    );
  }
}
