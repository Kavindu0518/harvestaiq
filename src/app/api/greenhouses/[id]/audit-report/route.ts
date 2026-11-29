import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  buildMonthlyAuditReport,
  isValidAuditMonth,
} from "@/lib/audit-report";
import { getColomboCurrentMonth } from "@/lib/crop-routine-constants";
import { requireExpenseActor } from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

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

    if (!objectIdSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "Invalid greenhouse identifier." },
        { status: 400 }
      );
    }

    const rawMonth = request.nextUrl.searchParams.get("month")?.trim();
    const month = rawMonth || getColomboCurrentMonth();

    if (!isValidAuditMonth(month)) {
      return NextResponse.json(
        { error: "Invalid month parameter. Expected YYYY-MM format." },
        { status: 400 }
      );
    }

    const greenhouse = await prisma.greenhouse.findUnique({
      where: { id },
      select: {
        id: true,
        greenhouseCode: true,
      },
    });

    if (!greenhouse) {
      return NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      );
    }

    if (
      !hasGlobalAccess &&
      !actor.assignedGreenhouses.includes(greenhouse.greenhouseCode)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      );
    }

    const report = await buildMonthlyAuditReport(greenhouse.id, month, {
      name: actor.name || actor.email,
      userCode: actor.userCode,
    });
    if (!report) {
      return NextResponse.json(
        { error: "Greenhouse not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ report }, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Build monthly audit report error:", error);
    return NextResponse.json(
      { error: "Unable to generate monthly financial audit report." },
      { status: 500 }
    );
  }
}
