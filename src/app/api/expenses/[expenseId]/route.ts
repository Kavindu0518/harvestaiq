import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AuthEventType } from "@prisma/client";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import {
  getUpdateExpenseSchema,
  requireExpenseActor,
  serializeExpense,
  type ExpenseActor,
} from "@/lib/expenses";
import type { ExpenseScope } from "@/lib/expenses-constants";
import { prisma } from "@/lib/prisma";
import { objectIdSchema } from "@/lib/validation";

async function resolveMutableExpense(
  expenseId: string,
  actor: ExpenseActor,
  hasGlobalAccess: boolean,
  actionLabel: "edited" | "deleted"
) {
  if (!objectIdSchema.safeParse(expenseId).success) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid expense record identifier." },
        { status: 400 }
      ),
    };
  }

  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    include: {
      greenhouse: {
        select: {
          greenhouseCode: true,
        },
      },
      cropCycle: {
        select: {
          id: true,
          cycleCode: true,
          status: true,
        },
      },
    },
  });

  if (!expense) {
    return {
      errorResponse: NextResponse.json(
        { error: "Expense record not found." },
        { status: 404 }
      ),
    };
  }

  if (
    !hasGlobalAccess &&
    !actor.assignedGreenhouses.includes(expense.greenhouse.greenhouseCode)
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have access to this greenhouse." },
        { status: 403 }
      ),
    };
  }

  if (expense.cropCycle?.status === "COMPLETED") {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Crop cycle ${expense.cropCycle.cycleCode} is COMPLETED and read-only. Linked expenses cannot be ${actionLabel}.`,
        },
        { status: 409 }
      ),
    };
  }

  return { expense };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ expenseId: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { expenseId } = await context.params;
    const resolved = await resolveMutableExpense(
      expenseId,
      actor,
      hasGlobalAccess,
      "edited"
    );
    if (resolved.errorResponse || !resolved.expense) {
      return resolved.errorResponse!;
    }

    const existing = resolved.expense;
    const scope: ExpenseScope =
      existing.scope === "GREENHOUSE_GENERAL"
        ? "GREENHOUSE_GENERAL"
        : "CROP_CYCLE";

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsed = getUpdateExpenseSchema(scope).safeParse(body);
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
    const updated = await prisma.expense.update({
      where: { id: existing.id },
      data: {
        expenseDate: data.expenseDate ?? existing.expenseDate,
        category: data.category ?? existing.category,
        description: data.description ?? existing.description,
        amount: data.amount ?? existing.amount,
        vendorOrPayee:
          data.vendorOrPayee !== undefined
            ? data.vendorOrPayee
            : existing.vendorOrPayee,
        paymentMethod:
          data.paymentMethod !== undefined
            ? data.paymentMethod
            : existing.paymentMethod,
        notes: data.notes !== undefined ? data.notes : existing.notes,
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.EXPENSE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: existing.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle?.cycleCode ?? null,
        expenseCode: updated.expenseCode,
        scope: updated.scope,
        previousAmount: existing.amount,
        amount: updated.amount,
        category: updated.category,
        description: updated.description,
      },
    });

    return NextResponse.json(
      {
        message: `Expense ${updated.expenseCode} updated.`,
        expense: serializeExpense(updated),
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Update expense error:", error);
    return NextResponse.json(
      { error: "Unable to update expense record." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ expenseId: string }> }
) {
  try {
    const authResult = await requireExpenseActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { actor, hasGlobalAccess } = authResult;
    const { expenseId } = await context.params;
    const resolved = await resolveMutableExpense(
      expenseId,
      actor,
      hasGlobalAccess,
      "deleted"
    );
    if (resolved.errorResponse || !resolved.expense) {
      return resolved.errorResponse!;
    }

    const existing = resolved.expense;
    await prisma.expense.delete({
      where: { id: existing.id },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: actor.id,
      email: actor.email,
      event: AuthEventType.EXPENSE_DELETED,
      ipAddress,
      userAgent,
      metadata: {
        greenhouseCode: existing.greenhouse.greenhouseCode,
        cycleCode: existing.cropCycle?.cycleCode ?? null,
        expenseCode: existing.expenseCode,
        scope: existing.scope,
        category: existing.category,
        amount: existing.amount,
      },
    });

    return NextResponse.json(
      {
        message: `Expense ${existing.expenseCode} deleted.`,
        deletedId: existing.id,
      },
      { status: 200 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Delete expense error:", error);
    return NextResponse.json(
      { error: "Unable to delete expense record." },
      { status: 500 }
    );
  }
}
