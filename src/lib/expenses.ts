import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { getColomboTodayString } from "./crop-routine-constants";
import {
  computeExpenseSummary,
  CROP_CYCLE_EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  GREENHOUSE_EXPENSE_CATEGORIES,
  type CategoryBreakdownItem,
  type ExpenseScope,
  type ExpenseSummary,
  type SerializedExpense,
} from "./expenses-constants";
import { parseIsoCalendarDate } from "./harvests";
import { prisma } from "./prisma";
import { roundCurrency } from "./sales-constants";
import { objectIdSchema } from "./validation";

const EXPENSE_CODE_PREFIX = "EXP-";

export interface ExpenseActor {
  id: string;
  userCode: string;
  name: string;
  email: string;
  role: Role;
  assignedGreenhouses: string[];
}

export function serializeExpense(record: {
  id: string;
  expenseCode: string;
  scope: string;
  greenhouseId: string;
  cropCycleId: string | null;
  expenseDate: Date;
  category: string;
  description: string;
  amount: number;
  vendorOrPayee: string | null;
  paymentMethod: string | null;
  notes: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: Date;
  updatedAt: Date;
}): SerializedExpense {
  return {
    id: record.id,
    expenseCode: record.expenseCode,
    scope:
      record.scope === "GREENHOUSE_GENERAL"
        ? "GREENHOUSE_GENERAL"
        : "CROP_CYCLE",
    greenhouseId: record.greenhouseId,
    cropCycleId: record.cropCycleId,
    expenseDate: record.expenseDate.toISOString(),
    category: record.category,
    description: record.description,
    amount: roundCurrency(record.amount),
    vendorOrPayee: record.vendorOrPayee,
    paymentMethod: record.paymentMethod,
    notes: record.notes,
    recordedById: record.recordedById,
    recordedByName: record.recordedByName,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

const expenseDateField = z
  .union([z.string(), z.date()])
  .transform((val) => parseIsoCalendarDate(val))
  .refine(
    (val): val is Date => val !== null,
    "Please enter a valid expense date."
  )
  .refine(
    (val) => val.toISOString().slice(0, 10) <= getColomboTodayString(),
    "Expense date cannot be in the future."
  );

const expenseAmountField = z
  .union([z.number(), z.string()])
  .transform((val) => {
    if (typeof val === "number") return val;
    const trimmed = val.trim();
    if (!trimmed) return Number.NaN;
    return Number(trimmed);
  })
  .refine(
    (val) => Number.isFinite(val) && val > 0,
    "Amount (LKR) must be greater than 0."
  )
  .refine(
    (val) => val <= 1_000_000_000,
    "Amount (LKR) must be 1,000,000,000 or less."
  )
  .transform(roundCurrency);

const expenseDescriptionField = z
  .string()
  .trim()
  .min(2, "Description must be at least 2 characters.")
  .max(200, "Description must be at most 200 characters.");

function optionalNullableText(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLength,
      `${label} must be at most ${maxLength} characters.`
    )
    .optional();
}

const optionalNullablePaymentMethod = z
  .union([
    z.enum(EXPENSE_PAYMENT_METHODS, {
      message: "Please select a valid payment method.",
    }),
    z.literal(""),
    z.null(),
    z.undefined(),
  ])
  .transform((val) => {
    if (!val) return null;
    return val;
  })
  .optional();

function categorySchemaForScope(scope: ExpenseScope) {
  return scope === "CROP_CYCLE"
    ? z.enum(CROP_CYCLE_EXPENSE_CATEGORIES, {
        message: "Please select a valid crop cycle expense category.",
      })
    : z.enum(GREENHOUSE_EXPENSE_CATEGORIES, {
        message: "Please select a valid greenhouse general expense category.",
      });
}

export function getCreateExpenseSchema(scope: ExpenseScope) {
  return z.object({
    expenseDate: expenseDateField,
    category: categorySchemaForScope(scope),
    description: expenseDescriptionField,
    amount: expenseAmountField,
    vendorOrPayee: optionalNullableText(160, "Vendor or payee"),
    paymentMethod: optionalNullablePaymentMethod,
    notes: optionalNullableText(1000, "Notes"),
  });
}

export function getUpdateExpenseSchema(scope: ExpenseScope) {
  return z
    .object({
      expenseDate: expenseDateField.optional(),
      category: categorySchemaForScope(scope).optional(),
      description: expenseDescriptionField.optional(),
      amount: expenseAmountField.optional(),
      vendorOrPayee: optionalNullableText(160, "Vendor or payee"),
      paymentMethod: optionalNullablePaymentMethod,
      notes: optionalNullableText(1000, "Notes"),
    })
    .refine(
      (data) =>
        data.expenseDate !== undefined ||
        data.category !== undefined ||
        data.description !== undefined ||
        data.amount !== undefined ||
        data.vendorOrPayee !== undefined ||
        data.paymentMethod !== undefined ||
        data.notes !== undefined,
      "At least one expense field must be provided."
    );
}

export async function requireExpenseActor(): Promise<
  | { actor: ExpenseActor; hasGlobalAccess: boolean; errorResponse?: never }
  | { actor?: never; hasGlobalAccess?: never; errorResponse: NextResponse }
> {
  const session = await auth();
  if (!session?.user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      ),
    };
  }

  const userSelect = {
    id: true,
    userCode: true,
    name: true,
    email: true,
    role: true,
    assignedGreenhouses: true,
  } as const;

  let actor =
    session.user.id && objectIdSchema.safeParse(session.user.id).success
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: userSelect,
        })
      : null;

  if (!actor && session.user.email) {
    actor = await prisma.user.findUnique({
      where: { email: session.user.email.toLowerCase() },
      select: userSelect,
    });
  }

  if (!actor) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      ),
    };
  }

  if (actor.role !== Role.OWNER_ADMIN && actor.role !== Role.FARM_MANAGER) {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Forbidden. Only Owner Admin and Farm Manager accounts can manage expense records.",
        },
        { status: 403 }
      ),
    };
  }

  const hasGlobalAccess =
    actor.role === Role.OWNER_ADMIN ||
    actor.assignedGreenhouses.includes("ALL");

  return { actor, hasGlobalAccess };
}

export async function getNextExpenseCode(): Promise<string> {
  const existing = await prisma.expense.findMany({
    where: {
      expenseCode: {
        startsWith: EXPENSE_CODE_PREFIX,
      },
    },
    select: {
      expenseCode: true,
    },
  });

  let maxSequence = 0;
  for (const { expenseCode } of existing) {
    const suffix = expenseCode.slice(EXPENSE_CODE_PREFIX.length);
    if (/^\d+$/.test(suffix)) {
      const parsed = Number.parseInt(suffix, 10);
      if (parsed > maxSequence) {
        maxSequence = parsed;
      }
    }
  }

  const nextSequence = maxSequence + 1;
  return `${EXPENSE_CODE_PREFIX}${nextSequence.toString().padStart(3, "0")}`;
}

export async function listExpensesForCycle(cropCycleId: string): Promise<{
  expenses: SerializedExpense[];
  summary: ExpenseSummary;
  categoryBreakdown: CategoryBreakdownItem[];
  totalNetRevenue: number;
}> {
  const [rows, saleTotals] = await Promise.all([
    prisma.expense.findMany({
      where: {
        scope: "CROP_CYCLE",
        cropCycleId,
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.sale.aggregate({
      where: { cropCycleId },
      _sum: { netRevenue: true },
    }),
  ]);

  const expenses = rows.map(serializeExpense);
  const summary = computeExpenseSummary(expenses, getColomboTodayString());
  const totalNetRevenue = roundCurrency(saleTotals._sum.netRevenue ?? 0);

  return {
    expenses,
    summary,
    categoryBreakdown: summary.categoryBreakdown,
    totalNetRevenue,
  };
}

export async function listExpensesForGreenhouse(greenhouseId: string): Promise<{
  expenses: SerializedExpense[];
  summary: ExpenseSummary;
  categoryBreakdown: CategoryBreakdownItem[];
}> {
  const rows = await prisma.expense.findMany({
    where: {
      scope: "GREENHOUSE_GENERAL",
      greenhouseId,
    },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
  });

  const expenses = rows.map(serializeExpense);
  const summary = computeExpenseSummary(expenses, getColomboTodayString());

  return {
    expenses,
    summary,
    categoryBreakdown: summary.categoryBreakdown,
  };
}
