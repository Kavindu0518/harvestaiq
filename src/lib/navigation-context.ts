import { Role } from "@prisma/client";
import { prisma } from "./prisma";

export interface NavigationCycleSummary {
  id: string;
  cycleCode: string;
  cropName: string;
  status: string;
}

export interface NavigationGreenhouseItem {
  id: string;
  code: string;
  name: string;
  status: string;
  activeCycle: NavigationCycleSummary | null;
  latestCycle: NavigationCycleSummary | null;
}

export interface NavigationContextPayload {
  greenhouses: NavigationGreenhouseItem[];
}

export async function getNavigationContextForUser(params: {
  userId: string;
  role: Role;
  assignedGreenhouses: string[];
}): Promise<NavigationContextPayload> {
  const [liveUser, allGreenhouses] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.userId },
      select: { role: true, assignedGreenhouses: true },
    }),
    prisma.greenhouse.findMany({
      orderBy: { greenhouseCode: "asc" },
      select: {
        id: true,
        greenhouseCode: true,
        name: true,
        status: true,
        cropCycles: {
          orderBy: [{ plantingDate: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            cycleCode: true,
            cropName: true,
            status: true,
          },
        },
      },
    }),
  ]);

  const effectiveRole = liveUser?.role ?? params.role;
  const effectiveAssigned =
    liveUser?.assignedGreenhouses ?? params.assignedGreenhouses;

  const hasGlobalAccess =
    effectiveRole === Role.OWNER_ADMIN || effectiveAssigned.includes("ALL");
  const scopedSet = new Set(
    effectiveAssigned
      .map((code) => code.trim())
      .filter((code) => code.length > 0 && code !== "ALL")
  );

  const greenhouses = hasGlobalAccess
    ? allGreenhouses
    : allGreenhouses.filter((gh) => scopedSet.has(gh.greenhouseCode));

  return {
    greenhouses: greenhouses.map((gh) => {
      const active =
        gh.cropCycles.find((cycle) => cycle.status === "ACTIVE") ?? null;
      const latest = gh.cropCycles[0] ?? null;

      return {
        id: gh.id,
        code: gh.greenhouseCode,
        name: gh.name,
        status: gh.status,
        activeCycle: active
          ? {
              id: active.id,
              cycleCode: active.cycleCode,
              cropName: active.cropName,
              status: active.status,
            }
          : null,
        latestCycle: latest
          ? {
              id: latest.id,
              cycleCode: latest.cycleCode,
              cropName: latest.cropName,
              status: latest.status,
            }
          : null,
      };
    }),
  };
}
