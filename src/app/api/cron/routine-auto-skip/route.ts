import { NextRequest, NextResponse } from "next/server";
import { processOverdueRoutineAutoSkip } from "@/lib/routine-auto-skip";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization")?.trim();
  const customHeader = request.headers.get("x-cron-secret")?.trim();
  const cronSecret = process.env.CRON_SECRET?.trim();

  if (cronSecret) {
    const isAuthorized =
      authHeader === `Bearer ${cronSecret}` || customHeader === cronSecret;

    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }

  try {
    const result = await processOverdueRoutineAutoSkip(undefined, {
      awaitEmails: true,
    });

    return NextResponse.json(
      {
        ok: true,
        processedAt: new Date().toISOString(),
        ...result,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Cron routine auto-skip error:", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Unable to process overdue routine auto-skip.",
      },
      { status: 500 }
    );
  }
}
