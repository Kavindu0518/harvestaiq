import { NextResponse } from "next/server";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "./prisma";

export const GREENHOUSE_TYPES = [
  "POLYHOUSE",
  "NET_HOUSE",
  "GLASSHOUSE",
  "TUNNEL_GREENHOUSE",
  "OTHER",
] as const;

export const GREENHOUSE_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "MAINTENANCE",
] as const;

export const AREA_UNITS = [
  "SQ_FT",
  "SQ_M",
  "ACRES",
  "HECTARES",
] as const;

export type GreenhouseType = (typeof GREENHOUSE_TYPES)[number];
export type GreenhouseStatus = (typeof GREENHOUSE_STATUSES)[number];
export type AreaUnit = (typeof AREA_UNITS)[number];

export interface SerializedGreenhouse {
  id: string;
  greenhouseCode: string;
  name: string;
  description: string | null;
  greenhouseType: string;
  status: string;
  country: string;
  province: string | null;
  district: string | null;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  totalArea: number | null;
  areaUnit: string | null;
  length: number | null;
  width: number | null;
  growingArea: number | null;
  sectionCount: number | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    cropCycles: number;
  };
}

export type GreenhouseWithCount = Prisma.GreenhouseGetPayload<{
  include: {
    _count: {
      select: { cropCycles: true };
    };
  };
}>;

export function serializeGreenhouse(
  greenhouse: GreenhouseWithCount
): SerializedGreenhouse {
  return {
    id: greenhouse.id,
    greenhouseCode: greenhouse.greenhouseCode,
    name: greenhouse.name,
    description: greenhouse.description,
    greenhouseType: greenhouse.greenhouseType,
    status: greenhouse.status,
    country: greenhouse.country,
    province: greenhouse.province,
    district: greenhouse.district,
    city: greenhouse.city,
    address: greenhouse.address,
    latitude: greenhouse.latitude,
    longitude: greenhouse.longitude,
    totalArea: greenhouse.totalArea,
    areaUnit: greenhouse.areaUnit,
    length: greenhouse.length,
    width: greenhouse.width,
    growingArea: greenhouse.growingArea,
    sectionCount: greenhouse.sectionCount,
    createdAt: greenhouse.createdAt.toISOString(),
    updatedAt: greenhouse.updatedAt.toISOString(),
    _count: {
      cropCycles: greenhouse._count.cropCycles,
    },
  };
}

function optionalNullableText(maxLength: number, label: string) {
  return z
    .union([z.string(), z.null()])
    .transform((val) => {
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (val) => val === null || val.length <= maxLength,
      `${label} must be at most ${maxLength} characters.`
    )
    .optional();
}

function optionalNullableNumber(options: {
  label: string;
  min?: number;
  max?: number;
  integer?: boolean;
}) {
  return z
    .union([z.number(), z.string(), z.null()])
    .transform((val): number | null => {
      if (val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.length === 0) return null;
        return Number(trimmed);
      }
      return val;
    })
    .refine(
      (val) => val === null || Number.isFinite(val),
      `${options.label} must be a valid number.`
    )
    .refine(
      (val) => val === null || !options.integer || Number.isInteger(val),
      `${options.label} must be a whole number.`
    )
    .refine(
      (val) =>
        val === null || options.min === undefined || val >= options.min,
      `${options.label} must be at least ${options.min}.`
    )
    .refine(
      (val) =>
        val === null || options.max === undefined || val <= options.max,
      `${options.label} must be at most ${options.max}.`
    )
    .optional();
}

const greenhouseCodeSchema = z
  .string()
  .trim()
  .min(2, "Greenhouse code must be at least 2 characters.")
  .max(32, "Greenhouse code must be at most 32 characters.")
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => /^[A-Z0-9][A-Z0-9_-]*$/.test(val),
    "Greenhouse code must start with a letter or number and contain only A-Z, 0-9, hyphens, or underscores."
  );

const greenhouseNameSchema = z
  .string()
  .trim()
  .min(2, "Greenhouse name must be at least 2 characters.")
  .max(120, "Greenhouse name must be at most 120 characters.");

const countrySchema = z
  .string()
  .trim()
  .min(2, "Country must be at least 2 characters.")
  .max(100, "Country must be at most 100 characters.");

export const createGreenhouseSchema = z.object({
  greenhouseCode: greenhouseCodeSchema,
  name: greenhouseNameSchema,
  description: optionalNullableText(1000, "Description"),
  greenhouseType: z.enum(GREENHOUSE_TYPES, {
    message:
      "Greenhouse type must be POLYHOUSE, NET_HOUSE, GLASSHOUSE, TUNNEL_GREENHOUSE, or OTHER.",
  }),
  status: z
    .enum(GREENHOUSE_STATUSES, {
      message: "Status must be ACTIVE, INACTIVE, or MAINTENANCE.",
    })
    .default("ACTIVE"),
  country: countrySchema.default("Sri Lanka"),
  province: optionalNullableText(100, "Province"),
  district: optionalNullableText(100, "District"),
  city: optionalNullableText(100, "City"),
  address: optionalNullableText(250, "Address"),
  latitude: optionalNullableNumber({ label: "Latitude", min: -90, max: 90 }),
  longitude: optionalNullableNumber({
    label: "Longitude",
    min: -180,
    max: 180,
  }),
  totalArea: optionalNullableNumber({ label: "Total area (sq. ft.)", min: 0 }),
  areaUnit: z
    .enum(AREA_UNITS, {
      message: "Area unit must be SQ_FT, SQ_M, ACRES, or HECTARES.",
    })
    .nullable()
    .optional()
    .transform((val) => (val === undefined ? "SQ_FT" : val)),
  length: optionalNullableNumber({ label: "Length (ft)", min: 0 }),
  width: optionalNullableNumber({ label: "Width (ft)", min: 0 }),
  growingArea: optionalNullableNumber({ label: "Growing area (sq. ft.)", min: 0 }),
  sectionCount: optionalNullableNumber({
    label: "Section count",
    min: 0,
    integer: true,
  }),
});

export const updateGreenhouseSchema = z.object({
  greenhouseCode: greenhouseCodeSchema.optional(),
  name: greenhouseNameSchema.optional(),
  description: optionalNullableText(1000, "Description"),
  greenhouseType: z
    .enum(GREENHOUSE_TYPES, {
      message:
        "Greenhouse type must be POLYHOUSE, NET_HOUSE, GLASSHOUSE, TUNNEL_GREENHOUSE, or OTHER.",
    })
    .optional(),
  status: z
    .enum(GREENHOUSE_STATUSES, {
      message: "Status must be ACTIVE, INACTIVE, or MAINTENANCE.",
    })
    .optional(),
  country: countrySchema.optional(),
  province: optionalNullableText(100, "Province"),
  district: optionalNullableText(100, "District"),
  city: optionalNullableText(100, "City"),
  address: optionalNullableText(250, "Address"),
  latitude: optionalNullableNumber({ label: "Latitude", min: -90, max: 90 }),
  longitude: optionalNullableNumber({
    label: "Longitude",
    min: -180,
    max: 180,
  }),
  totalArea: optionalNullableNumber({ label: "Total area (sq. ft.)", min: 0 }),
  areaUnit: z
    .enum(AREA_UNITS, {
      message: "Area unit must be SQ_FT, SQ_M, ACRES, or HECTARES.",
    })
    .nullable()
    .optional(),
  length: optionalNullableNumber({ label: "Length (ft)", min: 0 }),
  width: optionalNullableNumber({ label: "Width (ft)", min: 0 }),
  growingArea: optionalNullableNumber({ label: "Growing area (sq. ft.)", min: 0 }),
  sectionCount: optionalNullableNumber({
    label: "Section count",
    min: 0,
    integer: true,
  }),
});

export interface GreenhouseActor {
  id: string;
  email: string;
  role: Role;
  assignedGreenhouses: string[];
}

export async function requireGreenhouseActor(): Promise<
  | { actor: GreenhouseActor; hasGlobalAccess: boolean; errorResponse?: never }
  | { actor?: never; hasGlobalAccess?: never; errorResponse: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      errorResponse: NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      ),
    };
  }

  const actor = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      role: true,
      assignedGreenhouses: true,
    },
  });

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
            "Forbidden. Only Owner Admin and Farm Manager accounts can manage greenhouses.",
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

export async function listScopedGreenhouses(user: {
  role: Role;
  assignedGreenhouses: string[];
}): Promise<SerializedGreenhouse[]> {
  const hasGlobalAccess =
    user.role === Role.OWNER_ADMIN ||
    user.assignedGreenhouses.includes("ALL");

  const scopedCodes = user.assignedGreenhouses.filter(
    (code) => code.trim().length > 0 && code !== "ALL"
  );

  const greenhouses = await prisma.greenhouse.findMany({
    where: hasGlobalAccess ? {} : { greenhouseCode: { in: scopedCodes } },
    orderBy: { greenhouseCode: "asc" },
    include: {
      _count: {
        select: { cropCycles: true },
      },
    },
  });

  return greenhouses.map(serializeGreenhouse);
}

export async function listScopedGreenhousesForUser(user: {
  id: string;
  role: Role;
  assignedGreenhouses: string[];
}): Promise<{
  greenhouses: SerializedGreenhouse[];
  assignedGreenhouses: string[];
}> {
  const liveUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true, assignedGreenhouses: true },
  });

  const effectiveRole = liveUser?.role ?? user.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? user.assignedGreenhouses;

  const greenhouses = await listScopedGreenhouses({
    role: effectiveRole,
    assignedGreenhouses: effectiveAssigned,
  });

  return {
    greenhouses,
    assignedGreenhouses: effectiveAssigned,
  };
}
