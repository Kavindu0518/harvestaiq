import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getColomboCurrentMonth } from "@/lib/crop-routine-constants";
import { buildDashboardOverview } from "@/lib/dashboard-overview";
import { isValidDashboardMonth } from "@/lib/dashboard-overview-constants";
import { requireGreenhouseActor } from "@/lib/greenhouses";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireGreenhouseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor } = authResult;
    const rawMonth =
      request.nextUrl.searchParams.get("month")?.trim() ||
      getColomboCurrentMonth();

    if (!isValidDashboardMonth(rawMonth)) {
      return NextResponse.json(
        { error: "Month must use valid YYYY-MM format." },
        { status: 400 }
      );
    }

    const portal = request.nextUrl.searchParams.get("portal")?.trim();
    const basePath =
      portal === "manager"
        ? "/manager/greenhouses"
        : portal === "owner" && actor.role === "OWNER_ADMIN"
          ? "/owner/greenhouses"
          : actor.role === "OWNER_ADMIN"
            ? "/owner/greenhouses"
            : "/manager/greenhouses";

    const overview = await buildDashboardOverview({
      userId: actor.id,
      role: actor.role,
      assignedGreenhouses: actor.assignedGreenhouses,
      month: rawMonth,
      basePath,
    });

    return NextResponse.json(overview, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Dashboard overview API error:", error);
    return NextResponse.json(
      { error: "Unable to load executive dashboard metrics." },
      { status: 500 }
    );
  }
}
