import { Prisma } from "@prisma/client";
import {
  getColomboTodayString,
  getDayOfWeekFromIsoDate,
} from "./crop-routine-constants";
import { ensureWeeklyTemplatesForCycle } from "./crop-routine";
import {
  sendRoutineAutoSkipEmail,
  type AutoSkippedDateAlertItem,
} from "./mail";
import { prisma } from "./prisma";
import { objectIdSchema } from "./validation";

export const SYSTEM_AUTO_SKIP_NAME = "System Auto-Skip";
export const SYSTEM_AUTO_SKIP_NOTE =
  "Automatically marked as skipped — no manual update recorded before end of day.";

export interface AutoSkipCycleSummary {
  cropCycleId: string;
  cycleCode: string;
  greenhouseCode: string;
  autoSkippedDates: string[];
  notifiedRecipients: number;
}

export interface ProcessOverdueRoutineAutoSkipResult {
  colomboToday: string;
  cyclesChecked: number;
  autoSkippedCount: number;
  notificationsSent: number;
  cycles: AutoSkipCycleSummary[];
}

function addUtcDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function listIsoDateRangeInclusive(startIso: string, endIso: string): string[] {
  if (startIso > endIso) return [];
  const dates: string[] = [];
  let cursor = startIso;
  while (cursor <= endIso) {
    dates.push(cursor);
    cursor = addUtcDaysToIsoDate(cursor, 1);
  }
  return dates;
}

async function resolveAlertRecipients(greenhouseCode: string) {
  const staff = await prisma.user.findMany({
    where: {
      isActive: true,
      accountStatus: "ACTIVE",
      role: { in: ["OWNER_ADMIN", "FARM_MANAGER"] },
    },
    select: {
      email: true,
      name: true,
      role: true,
      assignedGreenhouses: true,
    },
  });

  const seenEmails = new Set<string>();
  const recipients: { email: string; name: string | null; role: string }[] = [];

  for (const user of staff) {
    const normalizedEmail = user.email.trim().toLowerCase();
    if (!normalizedEmail || seenEmails.has(normalizedEmail)) {
      continue;
    }

    const isOwner = user.role === "OWNER_ADMIN";
    const isAssignedManager =
      user.role === "FARM_MANAGER" &&
      (user.assignedGreenhouses.includes("ALL") ||
        user.assignedGreenhouses.includes(greenhouseCode));

    if (!isOwner && !isAssignedManager) {
      continue;
    }

    seenEmails.add(normalizedEmail);
    recipients.push({
      email: user.email.trim(),
      name: user.name,
      role: user.role,
    });
  }

  return recipients;
}

/**
 * Marks any unlogged or pending past routine dates (from plantingDate up to yesterday
 * in Asia/Colombo local time) as SKIPPED for ACTIVE crop cycles and sends a deduplicated
 * email alert to assigned Farm Managers and Owner Admins.
 */
export async function processOverdueRoutineAutoSkip(
  cropCycleId?: string,
  options?: { awaitEmails?: boolean }
): Promise<ProcessOverdueRoutineAutoSkipResult> {
  const colomboToday = getColomboTodayString();
  const yesterdayStr = addUtcDaysToIsoDate(colomboToday, -1);

  if (cropCycleId && !objectIdSchema.safeParse(cropCycleId).success) {
    return {
      colomboToday,
      cyclesChecked: 0,
      autoSkippedCount: 0,
      notificationsSent: 0,
      cycles: [],
    };
  }

  const cycles = await prisma.cropCycle.findMany({
    where: {
      status: "ACTIVE",
      ...(cropCycleId ? { id: cropCycleId } : {}),
    },
    select: {
      id: true,
      cycleCode: true,
      cropName: true,
      cropVariety: true,
      plantingDate: true,
      greenhouse: {
        select: {
          id: true,
          greenhouseCode: true,
          name: true,
        },
      },
    },
  });

  let autoSkippedCount = 0;
  let notificationsSent = 0;
  const summaries: AutoSkipCycleSummary[] = [];

  for (const cycle of cycles) {
    const plantingDateStr = cycle.plantingDate.toISOString().slice(0, 10);
    if (plantingDateStr > yesterdayStr) {
      continue;
    }

    const [weeklyTemplates, existingLogs] = await Promise.all([
      ensureWeeklyTemplatesForCycle(cycle.id),
      prisma.cropDailyLog.findMany({
        where: {
          cropCycleId: cycle.id,
          logDate: {
            gte: plantingDateStr,
            lt: colomboToday,
          },
        },
        orderBy: { logDate: "asc" },
      }),
    ]);

    const templateByDay = new Map(
      weeklyTemplates.map((tpl) => [tpl.dayOfWeek, tpl])
    );
    const logByDate = new Map(existingLogs.map((log) => [log.logDate, log]));

    const pastDates = listIsoDateRangeInclusive(plantingDateStr, yesterdayStr);
    const candidateLogsById = new Map<
      string,
      { logDate: string; alertItem: AutoSkippedDateAlertItem }
    >();
    const newlySkippedDatesForSummary: string[] = [];

    for (const logDate of pastDates) {
      const tpl = templateByDay.get(getDayOfWeekFromIsoDate(logDate));
      const fertName = tpl?.fertilizerName?.trim() || null;
      const nutName = tpl?.nutrientName?.trim() || null;
      const hasScheduledFert = Boolean(fertName);
      const hasScheduledNut = Boolean(nutName);
      const hasScheduledChem = Boolean(
        tpl?.fungicideRequired || tpl?.insecticideRequired
      );
      const scheduledChemCategory = tpl?.fungicideRequired
        ? "FUNGICIDE"
        : tpl?.insecticideRequired
          ? "INSECTICIDE"
          : null;
      const scheduledChemLabel =
        tpl?.fungicideRequired && tpl?.insecticideRequired
          ? "Fungicide / Insecticide"
          : tpl?.fungicideRequired
            ? "Fungicide"
            : tpl?.insecticideRequired
              ? "Insecticide"
              : null;

      const existing = logByDate.get(logDate);

      if (!existing) {
        if (!hasScheduledFert && !hasScheduledNut && !hasScheduledChem) {
          continue;
        }

        const fertStatus = hasScheduledFert ? "SKIPPED" : "NONE";
        const nutStatus = hasScheduledNut ? "SKIPPED" : "NONE";
        const chemStatus = hasScheduledChem ? "SKIPPED" : "NONE";

        let createdLog;
        try {
          createdLog = await prisma.cropDailyLog.create({
            data: {
              cropCycleId: cycle.id,
              logDate,
              fertilizerPlanned: fertName,
              fertilizerStatus: fertStatus,
              fertilizerActualName: null,
              fertilizerQty: null,
              fertilizerUnit: null,
              nutrientPlanned: nutName,
              nutrientStatus: nutStatus,
              nutrientActualName: null,
              nutrientQty: null,
              nutrientUnit: null,
              chemicalCategory: scheduledChemCategory,
              chemicalProductName: null,
              chemicalQty: null,
              chemicalUnit: null,
              chemicalStatus: chemStatus,
              isHarvestDay: Boolean(tpl?.isHarvestDay),
              notes: SYSTEM_AUTO_SKIP_NOTE,
              loggedById: null,
              loggedByName: SYSTEM_AUTO_SKIP_NAME,
            },
          });
          newlySkippedDatesForSummary.push(logDate);
          autoSkippedCount += 1;
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
          ) {
            createdLog = await prisma.cropDailyLog.findUnique({
              where: {
                cropCycleId_logDate: {
                  cropCycleId: cycle.id,
                  logDate,
                },
              },
            });
          } else {
            throw error;
          }
        }

        if (createdLog && !createdLog.autoSkipNotifiedAt) {
          const isAnySkipped =
            createdLog.fertilizerStatus === "SKIPPED" ||
            createdLog.nutrientStatus === "SKIPPED" ||
            createdLog.chemicalStatus === "SKIPPED";
          if (isAnySkipped && createdLog.loggedByName === SYSTEM_AUTO_SKIP_NAME) {
            candidateLogsById.set(createdLog.id, {
              logDate,
              alertItem: {
                logDate,
                fertilizerName: createdLog.fertilizerPlanned ?? fertName,
                fertilizerSkipped: createdLog.fertilizerStatus === "SKIPPED",
                nutrientName: createdLog.nutrientPlanned ?? nutName,
                nutrientSkipped: createdLog.nutrientStatus === "SKIPPED",
                chemicalLabel: scheduledChemLabel,
                chemicalSkipped: createdLog.chemicalStatus === "SKIPPED",
                isHarvestDay: createdLog.isHarvestDay,
              },
            });
          }
        }
        continue;
      }

      const hasPending =
        existing.fertilizerStatus === "PENDING" ||
        existing.nutrientStatus === "PENDING";

      if (hasPending) {
        const nextFertStatus =
          existing.fertilizerStatus === "PENDING"
            ? hasScheduledFert
              ? "SKIPPED"
              : "NONE"
            : existing.fertilizerStatus;
        const nextNutStatus =
          existing.nutrientStatus === "PENDING"
            ? hasScheduledNut
              ? "SKIPPED"
              : "NONE"
            : existing.nutrientStatus;
        const bothWerePending =
          existing.fertilizerStatus === "PENDING" &&
          existing.nutrientStatus === "PENDING";
        const nextChemStatus =
          existing.chemicalStatus === "NONE" &&
          hasScheduledChem &&
          bothWerePending
            ? "SKIPPED"
            : existing.chemicalStatus;

        const transitionedToSkipped =
          (existing.fertilizerStatus !== "SKIPPED" &&
            nextFertStatus === "SKIPPED") ||
          (existing.nutrientStatus !== "SKIPPED" &&
            nextNutStatus === "SKIPPED") ||
          (existing.chemicalStatus !== "SKIPPED" &&
            nextChemStatus === "SKIPPED");

        const updatedLog = await prisma.cropDailyLog.update({
          where: { id: existing.id },
          data: {
            fertilizerPlanned: existing.fertilizerPlanned ?? fertName,
            fertilizerStatus: nextFertStatus,
            nutrientPlanned: existing.nutrientPlanned ?? nutName,
            nutrientStatus: nextNutStatus,
            chemicalCategory:
              nextChemStatus === "SKIPPED"
                ? (existing.chemicalCategory ?? scheduledChemCategory)
                : existing.chemicalCategory,
            chemicalStatus: nextChemStatus,
            loggedByName: existing.loggedByName || SYSTEM_AUTO_SKIP_NAME,
            notes: existing.notes || SYSTEM_AUTO_SKIP_NOTE,
          },
        });

        if (transitionedToSkipped) {
          newlySkippedDatesForSummary.push(logDate);
          autoSkippedCount += 1;
        }

        if (
          !updatedLog.autoSkipNotifiedAt &&
          (updatedLog.fertilizerStatus === "SKIPPED" ||
            updatedLog.nutrientStatus === "SKIPPED" ||
            updatedLog.chemicalStatus === "SKIPPED")
        ) {
          candidateLogsById.set(updatedLog.id, {
            logDate,
            alertItem: {
              logDate,
              fertilizerName: updatedLog.fertilizerPlanned ?? fertName,
              fertilizerSkipped: updatedLog.fertilizerStatus === "SKIPPED",
              nutrientName: updatedLog.nutrientPlanned ?? nutName,
              nutrientSkipped: updatedLog.nutrientStatus === "SKIPPED",
              chemicalLabel: scheduledChemLabel,
              chemicalSkipped: updatedLog.chemicalStatus === "SKIPPED",
              isHarvestDay: updatedLog.isHarvestDay,
            },
          });
        }
        continue;
      }

      if (
        !existing.autoSkipNotifiedAt &&
        existing.loggedByName === SYSTEM_AUTO_SKIP_NAME &&
        (existing.fertilizerStatus === "SKIPPED" ||
          existing.nutrientStatus === "SKIPPED" ||
          existing.chemicalStatus === "SKIPPED")
      ) {
        candidateLogsById.set(existing.id, {
          logDate,
          alertItem: {
            logDate,
            fertilizerName: existing.fertilizerPlanned ?? fertName,
            fertilizerSkipped: existing.fertilizerStatus === "SKIPPED",
            nutrientName: existing.nutrientPlanned ?? nutName,
            nutrientSkipped: existing.nutrientStatus === "SKIPPED",
            chemicalLabel: scheduledChemLabel,
            chemicalSkipped: existing.chemicalStatus === "SKIPPED",
            isHarvestDay: existing.isHarvestDay,
          },
        });
      }
    }

    let cycleRecipientCount = 0;
    const candidateIds = Array.from(candidateLogsById.keys());

    if (candidateIds.length > 0) {
      const claimTimestamp = new Date();
      const claimed = await prisma.cropDailyLog.updateMany({
        where: {
          id: { in: candidateIds },
          autoSkipNotifiedAt: null,
        },
        data: {
          autoSkipNotifiedAt: claimTimestamp,
        },
      });

      if (claimed.count > 0) {
        const claimedRows = await prisma.cropDailyLog.findMany({
          where: {
            id: { in: candidateIds },
            autoSkipNotifiedAt: claimTimestamp,
          },
          select: { id: true, logDate: true },
          orderBy: { logDate: "asc" },
        });

        const claimedIds = claimedRows.map((row) => row.id);
        const claimedItems = claimedRows
          .map((row) => candidateLogsById.get(row.id)?.alertItem)
          .filter((item): item is AutoSkippedDateAlertItem => Boolean(item));

        if (claimedItems.length > 0) {
          const recipients = await resolveAlertRecipients(
            cycle.greenhouse.greenhouseCode
          );
          cycleRecipientCount = recipients.length;

          if (recipients.length > 0) {
            const dispatchTask = async () => {
              try {
                await sendRoutineAutoSkipEmail({
                  greenhouseId: cycle.greenhouse.id,
                  greenhouseCode: cycle.greenhouse.greenhouseCode,
                  greenhouseName: cycle.greenhouse.name,
                  cropCycleId: cycle.id,
                  cycleCode: cycle.cycleCode,
                  cropName: cycle.cropName,
                  cropVariety: cycle.cropVariety,
                  skippedDates: claimedItems,
                  recipients,
                });
              } catch (error) {
                console.error(
                  `[Auto-Skip] Failed to deliver alert email for cycle ${cycle.cycleCode}:`,
                  error
                );
                await prisma.cropDailyLog
                  .updateMany({
                    where: {
                      id: { in: claimedIds },
                      autoSkipNotifiedAt: claimTimestamp,
                    },
                    data: {
                      autoSkipNotifiedAt: null,
                    },
                  })
                  .catch(() => {});
              }
            };

            if (options?.awaitEmails) {
              await dispatchTask();
            } else {
              void dispatchTask();
            }
            notificationsSent += recipients.length;
          }
        }
      }
    }

    if (newlySkippedDatesForSummary.length > 0 || cycleRecipientCount > 0) {
      summaries.push({
        cropCycleId: cycle.id,
        cycleCode: cycle.cycleCode,
        greenhouseCode: cycle.greenhouse.greenhouseCode,
        autoSkippedDates: newlySkippedDatesForSummary,
        notifiedRecipients: cycleRecipientCount,
      });
    }
  }

  return {
    colomboToday,
    cyclesChecked: cycles.length,
    autoSkippedCount,
    notificationsSent,
    cycles: summaries,
  };
}
