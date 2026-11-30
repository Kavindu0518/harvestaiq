import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  getCreateExpenseSchema,
  getNextExpenseCode,
  listExpensesForCycle,
  requireExpenseActor,
  serializeExpense,
  type ExpenseActor,
} from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

async function resolveAuthorizedCycle(
  cycleId: string,
  actor: ExpenseActor,
  hasGlobalAccess: boolean
) {
  if (!objectIdSchema.safeParse(cycleId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid crop cycle identifier." },
        { status: 400 }
      ),
    };
  }

  const cycle = await prisma.cropCycle.findUnique({
    where: { id: cycleId },
    select: {
      id: true,
      cycleCode: true,
      cropName: true,
      status: true,
      greenhouseId: true,
      greenhouse: {
        select: {
          id: true,
          greenhouseCode: true,
        },
      },
    },
  });

  if (!cycle) {
    return {
      errorResponse: NextResponse.json(
        { error: "Crop cycle not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(cycle.greenhouse.greenhouseCode)
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this crop cycle." },
        { status: 403 }
      ),
    };
  }

  return { cycle };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(cycleId, actor, hasGlobalAccess);
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const data = await listExpensesForCycle(resolved.cycle.id);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List crop cycle expenses error:", error);
    return NextResponse.json(
      { error: "Unable to load crop cycle expense records." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ cycleId: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { cycleId } = await context.params;
    const resolved = await resolveAuthorizedCycle(cycleId, actor, hasGlobalAccess);
    if (resolved.errorResponse || !resolved.cycle) {
      return resolved.errorResponse!;
    }

    const { cycle } = resolved;

    if (cycle.status === "COMPLETED") {
      return NextResponse.json(
        {
          error:
            "This crop cycle is COMPLETED and read-only. Expenses cannot be added.",
        },
        { status: 409 }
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

    const parsed = getCreateExpenseSchema("CROP_CYCLE").safeParse(body);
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

    let created = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nextCode = await getNextExpenseCode();
      try {
        created = await prisma.expense.create({
          data: {
            expenseCode: nextCode,
            scope: "CROP_CYCLE",
            greenhouseId: cycle.greenhouseId,
            cropCycleId: cycle.id,
            expenseDate: data.expenseDate,
            category: data.category,
            description: data.description,
            amount: data.amount,
            vendorOrPayee: data.vendorOrPayee ?? null,
            paymentMethod: data.paymentMethod ?? null,
            notes: data.notes ?? null,
            recordedById: actor.id,
            recordedByName: actor.name || actor.email,
          },
        });
        break;
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          attempt < 4
        ) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Unable to allocate a unique expense code. Please retry." },
        { status: 409 }
      );
    }

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.CROP_CYCLE_EXPENSE_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        cycleCode: cycle.cycleCode,
        expenseCode: created.expenseCode,
        scope: created.scope,
        category: created.category,
        description: created.description,
        amount: created.amount,
        vendorOrPayee: created.vendorOrPayee,
        paymentMethod: created.paymentMethod,
      },
    });

    return NextResponse.json(
      {
        message: `Expense ${created.expenseCode} recorded for ${cycle.cycleCode}.`,
        expense: serializeExpense(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create crop cycle expense error:", error);
    return NextResponse.json(
      { error: "Unable to record crop cycle expense." },
      { status: 500 }
    );
  }
}
