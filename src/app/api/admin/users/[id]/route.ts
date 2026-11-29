import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthEventType, Role } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { extractRequestMeta, recordAuthAuditLog } from "@/lib/audit";
import { normalizeSriLankanPhone } from "@/lib/tokens";
import { objectIdSchema } from "@/lib/validation";

const editUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(100, "Name must be at most 100 characters."),
  phone: z.string().trim().optional().nullable(),
  businessName: z
    .string()
    .trim()
    .max(150, "Business name must be at most 150 characters.")
    .optional()
    .nullable(),
  role: z
    .enum([
      Role.OWNER_ADMIN,
      Role.FARM_MANAGER,
      Role.AGRONOMIST,
      Role.GREENHOUSE_TECH,
      Role.BUYER,
    ])
    .optional(),
  assignedGreenhouses: z.array(z.string().trim().min(1)).default([]),
});

function normalizeGreenhouses(greenhouses: readonly string[]): string[] {
  const unique = Array.from(
    new Set(greenhouses.map((item) => item.trim()).filter(Boolean))
  );
  if (unique.includes("ALL")) {
    return ["ALL"];
  }
  return unique;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (session.user.role !== Role.OWNER_ADMIN) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { id } = await context.params;
    if (!objectIdSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "Invalid user identifier." },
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

    const parsed = editUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        userCode: true,
        name: true,
        email: true,
        phone: true,
        businessName: true,
        role: true,
        assignedGreenhouses: true,
      },
    });

    if (!existingUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const { name, phone, businessName, role, assignedGreenhouses } =
      parsed.data;

    if (role !== undefined) {
      if (
        existingUser.role === Role.OWNER_ADMIN &&
        role !== Role.OWNER_ADMIN
      ) {
        return NextResponse.json(
          { error: "Cannot change the role of an OWNER_ADMIN account." },
          { status: 400 }
        );
      }

      if (id === session.user.id && role !== existingUser.role) {
        return NextResponse.json(
          { error: "You cannot demote your own owner account." },
          { status: 400 }
        );
      }

      if (
        existingUser.role !== Role.OWNER_ADMIN &&
        role === Role.OWNER_ADMIN
      ) {
        return NextResponse.json(
          {
            error:
              "Cannot assign OWNER_ADMIN role. Allowed roles: FARM_MANAGER, AGRONOMIST, GREENHOUSE_TECH, BUYER.",
          },
          { status: 400 }
        );
      }
    }

    let nextPhone: string | null = existingUser.phone;
    if (phone !== undefined) {
      if (phone === null || phone.length === 0) {
        nextPhone = null;
      } else {
        const normalized = normalizeSriLankanPhone(phone);
        if (!normalized) {
          return NextResponse.json(
            {
              error:
                "Invalid Sri Lankan phone number. Use 07XXXXXXXX or +947XXXXXXXX.",
            },
            { status: 400 }
          );
        }
        nextPhone = normalized;
      }
    }

    const nextBusinessName =
      businessName !== undefined
        ? businessName && businessName.length > 0
          ? businessName
          : null
        : existingUser.businessName;

    const nextRole = role ?? existingUser.role;
    const nextGreenhouses = normalizeGreenhouses(assignedGreenhouses);

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        name,
        phone: nextPhone,
        businessName: nextBusinessName,
        role: nextRole,
        assignedGreenhouses: nextGreenhouses,
      },
      select: {
        id: true,
        userCode: true,
        name: true,
        email: true,
        phone: true,
        businessName: true,
        role: true,
        accountStatus: true,
        isActive: true,
        emailVerified: true,
        assignedGreenhouses: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    const { ipAddress, userAgent } = extractRequestMeta(request);
    await recordAuthAuditLog({
      userId: updatedUser.id,
      email: updatedUser.email,
      event: AuthEventType.USER_PROFILE_UPDATED,
      ipAddress,
      userAgent,
      metadata: {
        updatedByUserId: session.user.id,
        updatedByEmail: session.user.email ?? null,
        previous: {
          name: existingUser.name,
          phone: existingUser.phone,
          businessName: existingUser.businessName,
          role: existingUser.role,
          assignedGreenhouses: existingUser.assignedGreenhouses,
        },
        updated: {
          name: updatedUser.name,
          phone: updatedUser.phone,
          businessName: updatedUser.businessName,
          role: updatedUser.role,
          assignedGreenhouses: updatedUser.assignedGreenhouses,
        },
      },
    });

    return NextResponse.json(
      {
        message: "User profile and access details updated.",
        user: {
          ...updatedUser,
          lastLoginAt: updatedUser.lastLoginAt
            ? updatedUser.lastLoginAt.toISOString()
            : null,
          createdAt: updatedUser.createdAt.toISOString(),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update user profile error:", error);
    return NextResponse.json(
      { error: "Unable to update user details." },
      { status: 500 }
    );
  }
}
