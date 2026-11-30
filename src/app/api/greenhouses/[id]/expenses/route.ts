import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType, Prisma } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  getCreateExpenseSchema,
  getNextExpenseCode,
  listExpensesForGreenhouse,
  requireExpenseActor,
  serializeExpense,
  type ExpenseActor,
} from "@/lib/expenses";
import { prisma } from "@/lib/prisma";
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
  _request: Request,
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

    const data = await listExpensesForGreenhouse(resolved.greenhouse.id);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("List greenhouse expenses error:", error);
    return NextResponse.json(
      { error: "Unable to load greenhouse expense records." },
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

    const parsed = getCreateExpenseSchema("GREENHOUSE_GENERAL").safeParse(body);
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
            scope: "GREENHOUSE_GENERAL",
            greenhouseId: greenhouse.id,
            cropCycleId: null,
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
      event: AuthEventType.GREENHOUSE_EXPENSE_RECORDED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: greenhouse.greenhouseCode,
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
        message: `General expense ${created.expenseCode} recorded for ${greenhouse.greenhouseCode}.`,
        expense: serializeExpense(created),
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Create greenhouse expense error:", error);
    return NextResponse.json(
      { error: "Unable to record greenhouse expense." },
      { status: 500 }
    );
  }
}
