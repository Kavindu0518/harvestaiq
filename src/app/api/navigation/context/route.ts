import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { requireGreenhouseActor } from "@/lib/greenhouses";
import { getNavigationContextForUser } from "@/lib/navigation-context";

export async function GET() {
  try {
    const authResult = await requireGreenhouseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor } = authResult;
    const context = await getNavigationContextForUser({
      userId: actor.id,
      role: actor.role,
      assignedGreenhouses: actor.assignedGreenhouses,
    });

    return NextResponse.json(context, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Navigation context API error:", error);
    return NextResponse.json(
      { error: "Unable to load workspace navigation context." },
      { status: 500 }
    );
  }
}
