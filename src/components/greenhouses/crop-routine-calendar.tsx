"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  ShoppingBasket,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildCycleMonthOptions,
  DAY_NAMES_FULL,
  DAY_NAMES_SHORT,
  formatDisplayDateWithDay,
  formatMonthHeading,
  getColomboCurrentMonth,
  getColomboTodayString,
  getDayOfWeekFromIsoDate,
  getDaysInMonth,
  resolveDayVisualStatus,
  shiftMonth,
  type CalendarDayVisualStatus,
  type SerializedCropDailyLog,
  type SerializedCropWeeklyTemplate,
} from "@/lib/crop-routine-constants";
import {
  ExportPdfPopover,
  triggerPrintAfterRender,
} from "@/components/reports/export-pdf-popover";
import { RoutineCalendarPrintDocument } from "@/components/reports/routine-calendar-print-document";
import { DailyRoutineDrawer } from "./daily-routine-drawer";
import { WeeklyDefaultsDrawer } from "./weekly-defaults-drawer";

interface CropRoutineCalendarProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  plantingDateIso: string;
  greenhouseCode: string;
  greenhouseName: string;
  preparedByText: string;
  initialMonth: string;
  initialTemplates: SerializedCropWeeklyTemplate[];
  initialLogs: SerializedCropDailyLog[];
  onLoggedCountChange?: (count: number) => void;
}

type MobileAgendaFilter = "WEEK_ALL" | CalendarDayVisualStatus;
type SpotlightFilter = Exclude<CalendarDayVisualStatus, "PENDING">;

const CATEGORY_PILL_CLASSES = {
  FERTILIZER:
    "border border-emerald-500/30 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300",
  NUTRIENT:
    "border border-sky-500/30 bg-sky-500/15 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300",
  FUNGICIDE:
    "border border-amber-500/30 bg-amber-500/15 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300",
  INSECTICIDE:
    "border border-purple-500/30 bg-purple-500/15 text-purple-800 dark:border-purple-500/30 dark:bg-purple-500/20 dark:text-purple-300",
} as const;

const SUBSTITUTED_ITEM_PILL_CLASS =
  "border border-amber-500 bg-amber-500/20 font-bold text-amber-950 dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-100";

const SPOTLIGHT_RING_CLASSES: Record<SpotlightFilter, string> = {
  COMPLETED:
    "ring-2 ring-offset-2 ring-emerald-500 shadow-md dark:ring-offset-slate-900",
  SUBSTITUTED:
    "ring-2 ring-offset-2 ring-amber-500 shadow-md dark:ring-offset-slate-900",
  SKIPPED_OR_MISSED:
    "ring-2 ring-offset-2 ring-rose-500 shadow-md dark:ring-offset-slate-900",
};

function getSpotlightStateClasses(
  status: CalendarDayVisualStatus,
  spotlightFilter: SpotlightFilter | null,
  isToday: boolean,
  isFuture: boolean
): { containerClass: string; isMatched: boolean } {
  if (!spotlightFilter) {
    return {
      containerClass: [
        isFuture ? "opacity-80" : "",
        isToday ? "ring-2 ring-emerald-600 dark:ring-emerald-400" : "",
      ]
        .filter(Boolean)
        .join(" "),
      isMatched: false,
    };
  }

  if (status === spotlightFilter) {
    return {
      containerClass: `relative z-10 opacity-100 transition-all duration-300 ${SPOTLIGHT_RING_CLASSES[spotlightFilter]}`,
      isMatched: true,
    };
  }

  return {
    containerClass: "opacity-35 transition-opacity duration-300",
    isMatched: false,
  };
}

const CELL_STATUS_STYLES: Record<
  CalendarDayVisualStatus,
  {
    cellClass: string;
    dotClass: string;
    badgeLabel: string;
    badgeClass: string;
  }
> = {
  COMPLETED: {
    cellClass:
      "border border-emerald-300/90 bg-emerald-50/75 hover:bg-emerald-50 dark:border-emerald-800/80 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/55",
    dotClass: "bg-emerald-500",
    badgeLabel: "Completed",
    badgeClass:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  SUBSTITUTED: {
    cellClass:
      "border-2 border-amber-400 border-l-4 border-l-amber-500 bg-amber-100/95 shadow-sm hover:bg-amber-100 dark:bg-amber-950/60 dark:border-amber-500/80 dark:border-l-4 dark:border-l-amber-400 dark:hover:bg-amber-950/75",
    dotClass: "bg-amber-500",
    badgeLabel: "Substituted",
    badgeClass:
      "bg-amber-200/90 text-amber-950 dark:bg-amber-900/80 dark:text-amber-200",
  },
  SKIPPED_OR_MISSED: {
    cellClass:
      "border-2 border-rose-300 border-l-4 border-l-rose-500 bg-rose-100/90 shadow-sm hover:bg-rose-100 dark:bg-rose-950/55 dark:border-rose-500/70 dark:border-l-4 dark:border-l-rose-400 dark:hover:bg-rose-950/70",
    dotClass: "bg-rose-500",
    badgeLabel: "Skipped / Missed",
    badgeClass:
      "bg-rose-200/90 text-rose-950 dark:bg-rose-900/80 dark:text-rose-200",
  },
  PENDING: {
    cellClass:
      "border border-emerald-950/[0.08] bg-white/90 hover:bg-[#F8FAF9] dark:border-slate-800 dark:bg-slate-900/75 dark:hover:bg-slate-800/80",
    dotClass: "bg-slate-400 dark:bg-slate-500",
    badgeLabel: "Scheduled",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

const DAY_STATUS_MINI_BADGE: Partial<
  Record<CalendarDayVisualStatus, { text: string; className: string }>
> = {
  SUBSTITUTED: {
    text: "⇄ SUB",
    className:
      "border border-amber-500/75 bg-amber-500/20 font-extrabold text-amber-950 dark:border-amber-400/80 dark:bg-amber-500/25 dark:text-amber-100",
  },
  SKIPPED_OR_MISSED: {
    text: "✕ SKIP",
    className:
      "border border-rose-400/60 bg-rose-500/20 font-bold text-rose-800 dark:bg-rose-500/25 dark:text-rose-200",
  },
};

function renderStatusMiniBadge(
  status: CalendarDayVisualStatus,
  isMatched = false
) {
  const badge = DAY_STATUS_MINI_BADGE[status];
  if (!badge) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] leading-none tracking-tight ${badge.className} ${
        isMatched ? "animate-pulse" : ""
      }`}
    >
      {badge.text}
    </span>
  );
}

function getInitialWeekIndex(monthStr: string, todayStr: string): number {
  if (monthStr !== todayStr.slice(0, 7)) {
    return 0;
  }
  const days = getDaysInMonth(monthStr);
  const lead = getDayOfWeekFromIsoDate(days[0]);
  const dayNum = Number(todayStr.slice(8, 10));
  return Math.max(0, Math.floor((lead + dayNum - 1) / 7));
}

function getDayRoutineDisplay(
  dateStr: string,
  templateByDay: Map<number, SerializedCropWeeklyTemplate>,
  logByDate: Map<string, SerializedCropDailyLog>,
  todayStr: string,
  plantingDateStr: string
) {
  const dayOfWeek = getDayOfWeekFromIsoDate(dateStr);
  const tpl = templateByDay.get(dayOfWeek) ?? null;
  const log = logByDate.get(dateStr) ?? null;
  const status = resolveDayVisualStatus({
    logDate: dateStr,
    todayStr,
    plantingDateStr,
    log,
  });
  const style = CELL_STATUS_STYLES[status];

  const fertLabel =
    log?.fertilizerStatus === "SUBSTITUTED" && log.fertilizerActualName
      ? log.fertilizerActualName
      : (log?.fertilizerPlanned ?? tpl?.fertilizerName);
  const nutLabel =
    log?.nutrientStatus === "SUBSTITUTED" && log.nutrientActualName
      ? log.nutrientActualName
      : (log?.nutrientPlanned ?? tpl?.nutrientName);
  const isHarvest = log ? log.isHarvestDay : Boolean(tpl?.isHarvestDay);

  const isInsecticide =
    log?.chemicalCategory === "INSECTICIDE" ||
    (!log?.chemicalCategory && Boolean(tpl?.insecticideRequired));
  const isFungicide =
    log?.chemicalCategory === "FUNGICIDE" ||
    (!log?.chemicalCategory && Boolean(tpl?.fungicideRequired));

  let chemLabel: string | null = null;
  let chemPillClass: string = CATEGORY_PILL_CLASSES.FUNGICIDE;

  if (log?.chemicalStatus === "COMPLETED" && log.chemicalProductName) {
    chemLabel = log.chemicalProductName;
    chemPillClass = isInsecticide
      ? CATEGORY_PILL_CLASSES.INSECTICIDE
      : isFungicide
        ? CATEGORY_PILL_CLASSES.FUNGICIDE
        : CATEGORY_PILL_CLASSES.INSECTICIDE;
  } else if (tpl?.fungicideRequired) {
    chemLabel = "Fungicide";
    chemPillClass = CATEGORY_PILL_CLASSES.FUNGICIDE;
  } else if (tpl?.insecticideRequired) {
    chemLabel = "Insecticide";
    chemPillClass = CATEGORY_PILL_CLASSES.INSECTICIDE;
  } else if (log?.chemicalCategory) {
    chemLabel =
      log.chemicalCategory === "INSECTICIDE"
        ? "Insecticide"
        : log.chemicalCategory === "FUNGICIDE"
          ? "Fungicide"
          : "Treatment";
    chemPillClass = isInsecticide
      ? CATEGORY_PILL_CLASSES.INSECTICIDE
      : CATEGORY_PILL_CLASSES.FUNGICIDE;
  }

  return {
    dayOfWeek,
    tpl,
    log,
    status,
    style,
    fertLabel,
    nutLabel,
    isHarvest,
    chemLabel,
    chemPillClass,
  };
}

export function CropRoutineCalendar({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  plantingDateIso,
  greenhouseCode,
  greenhouseName,
  preparedByText,
  initialMonth,
  initialTemplates,
  initialLogs,
  onLoggedCountChange,
}: CropRoutineCalendarProps) {
  const router = useRouter();
  const isCycleCompleted = cycleStatus === "COMPLETED";
  const todayStr = useMemo(() => getColomboTodayString(), []);
  const currentMonthStr = useMemo(() => getColomboCurrentMonth(), []);
  const plantingDateStr = plantingDateIso.slice(0, 10);

  const [activeMonth, setActiveMonth] = useState(initialMonth);
  const [exportPeriod, setExportPeriod] = useState(initialMonth);
  const [templates, setTemplates] =
    useState<SerializedCropWeeklyTemplate[]>(initialTemplates);
  const [logsByMonth, setLogsByMonth] = useState<
    Record<string, SerializedCropDailyLog[]>
  >(() => ({
    [initialMonth]: initialLogs,
  }));
  const [loadingMonth, setLoadingMonth] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [defaultsDrawerOpen, setDefaultsDrawerOpen] = useState(false);

  const [mobileWeekIndex, setMobileWeekIndex] = useState(() =>
    getInitialWeekIndex(initialMonth, todayStr)
  );
  const [mobileAgendaFilter, setMobileAgendaFilter] =
    useState<MobileAgendaFilter>("WEEK_ALL");
  const [spotlightFilter, setSpotlightFilter] =
    useState<SpotlightFilter | null>(null);
  const [spotlightSecondsLeft, setSpotlightSecondsLeft] = useState(0);

  function handleToggleSpotlight(target: SpotlightFilter) {
    if (spotlightFilter === target) {
      setSpotlightFilter(null);
      setSpotlightSecondsLeft(0);
      return;
    }
    setSpotlightFilter(target);
    setSpotlightSecondsLeft(10);
  }

  useEffect(() => {
    if (!spotlightFilter) {
      return;
    }

    const expiresAt = Date.now() + 10_000;
    const tickInterval = window.setInterval(() => {
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        setSpotlightFilter(null);
        setSpotlightSecondsLeft(0);
      } else {
        setSpotlightSecondsLeft(Math.ceil(remainingMs / 1000));
      }
    }, 250);

    const expireTimeout = window.setTimeout(() => {
      setSpotlightFilter(null);
      setSpotlightSecondsLeft(0);
    }, 10_000);

    return () => {
      window.clearInterval(tickInterval);
      window.clearTimeout(expireTimeout);
    };
  }, [spotlightFilter]);

  const activeMonthLogs = useMemo(
    () => logsByMonth[activeMonth] ?? [],
    [logsByMonth, activeMonth]
  );

  useEffect(() => {
    onLoggedCountChange?.(activeMonthLogs.length);
  }, [activeMonthLogs.length, onLoggedCountChange]);

  useEffect(() => {
    if (isCycleCompleted) {
      return;
    }

    let cancelled = false;
    fetch(
      `/api/crop-cycles/${cycleId}/routine?month=${encodeURIComponent(initialMonth)}`,
      {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      }
    )
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json().catch(() => null)) as {
          weeklyTemplates?: SerializedCropWeeklyTemplate[];
          dailyLogs?: SerializedCropDailyLog[];
        } | null;
      })
      .then((data) => {
        if (cancelled || !data?.dailyLogs) return;
        if (data.weeklyTemplates) {
          setTemplates(data.weeklyTemplates);
        }
        setLogsByMonth((prev) => ({
          ...prev,
          [initialMonth]: data.dailyLogs!,
        }));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cycleId, initialMonth, isCycleCompleted]);

  const templateByDay = useMemo(() => {
    const map = new Map<number, SerializedCropWeeklyTemplate>();
    for (const tpl of templates) {
      map.set(tpl.dayOfWeek, tpl);
    }
    return map;
  }, [templates]);

  const logByDate = useMemo(() => {
    const map = new Map<string, SerializedCropDailyLog>();
    for (const log of activeMonthLogs) {
      map.set(log.logDate, log);
    }
    return map;
  }, [activeMonthLogs]);

  const todayMonthLogMap = useMemo(() => {
    const map = new Map<string, SerializedCropDailyLog>();
    for (const log of logsByMonth[currentMonthStr] ?? []) {
      map.set(log.logDate, log);
    }
    return map;
  }, [logsByMonth, currentMonthStr]);

  const monthDays = useMemo(() => getDaysInMonth(activeMonth), [activeMonth]);
  const leadingBlankCount = useMemo(
    () => getDayOfWeekFromIsoDate(monthDays[0]),
    [monthDays]
  );

  const calendarWeeks = useMemo(() => {
    const cells: (string | null)[] = [
      ...Array.from({ length: leadingBlankCount }, () => null),
      ...monthDays,
    ];
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    const weeks: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [leadingBlankCount, monthDays]);

  const safeMobileWeekIndex = Math.min(
    mobileWeekIndex,
    Math.max(0, calendarWeeks.length - 1)
  );

  const summaryCounts = useMemo(() => {
    let completed = 0;
    let substituted = 0;
    let skippedOrMissed = 0;

    for (const dateStr of monthDays) {
      const log = logByDate.get(dateStr) ?? null;
      const status = resolveDayVisualStatus({
        logDate: dateStr,
        todayStr,
        plantingDateStr,
        log,
      });
      if (status === "COMPLETED") completed += 1;
      else if (status === "SUBSTITUTED") substituted += 1;
      else if (status === "SKIPPED_OR_MISSED") skippedOrMissed += 1;
    }

    return { completed, substituted, skippedOrMissed };
  }, [monthDays, logByDate, todayStr, plantingDateStr]);

  async function navigateMonth(nextMonth: string) {
    setActiveMonth(nextMonth);
    setMobileWeekIndex(getInitialWeekIndex(nextMonth, todayStr));

    if (logsByMonth[nextMonth]) {
      return;
    }

    setLoadingMonth(true);
    try {
      const response = await fetch(
        `/api/crop-cycles/${cycleId}/routine?month=${encodeURIComponent(nextMonth)}`,
        {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        }
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        weeklyTemplates?: SerializedCropWeeklyTemplate[];
        dailyLogs?: SerializedCropDailyLog[];
      };

      if (!response.ok || !data.dailyLogs) {
        toast.error("Could Not Load Month", {
          description: data.error || "Unable to fetch routine logs.",
        });
        return;
      }

      if (data.weeklyTemplates) {
        setTemplates(data.weeklyTemplates);
      }
      setLogsByMonth((prev) => ({
        ...prev,
        [nextMonth]: data.dailyLogs!,
      }));
    } catch {
      toast.error("Network Error", {
        description: "Unable to load routine logs for this month.",
      });
    } finally {
      setLoadingMonth(false);
    }
  }

  function handleDailyLogSaved(savedLog: SerializedCropDailyLog) {
    const monthKey = savedLog.logDate.slice(0, 7);
    setLogsByMonth((prev) => {
      const existing = prev[monthKey] ?? [];
      const filtered = existing.filter((l) => l.logDate !== savedLog.logDate);
      return {
        ...prev,
        [monthKey]: [...filtered, savedLog].sort((a, b) =>
          a.logDate.localeCompare(b.logDate)
        ),
      };
    });
    setSelectedDate(null);
    toast.success("Daily Routine Saved", {
      description: formatDisplayDateWithDay(savedLog.logDate),
    });
    router.refresh();
  }

  function handleTemplatesUpdated(
    updatedTemplates: SerializedCropWeeklyTemplate[]
  ) {
    setTemplates(updatedTemplates);
    setDefaultsDrawerOpen(false);
    toast.success("Weekly Defaults Updated", {
      description: "7-day recurring routine template saved.",
    });
    router.refresh();
  }

  function handleSelectCalendarDate(dateStr: string) {
    if (dateStr > todayStr) {
      toast.info(
        `Future dates cannot be logged ahead of schedule. Available on ${formatDisplayDateWithDay(dateStr)}.`
      );
      return;
    }
    setSelectedDate(dateStr);
  }

  const selectedTemplate = selectedDate
    ? (templateByDay.get(getDayOfWeekFromIsoDate(selectedDate)) ?? null)
    : null;
  const selectedExistingLog = selectedDate
    ? (selectedDate.startsWith(`${activeMonth}-`)
        ? (logByDate.get(selectedDate) ?? null)
        : (todayMonthLogMap.get(selectedDate) ?? null))
    : null;

  const activeMobileWeek = useMemo(
    () => calendarWeeks[safeMobileWeekIndex] ?? [],
    [calendarWeeks, safeMobileWeekIndex]
  );

  const mobileAgendaDates = useMemo(() => {
    if (mobileAgendaFilter === "WEEK_ALL") {
      return activeMobileWeek.filter((d): d is string => Boolean(d));
    }
    return monthDays.filter((dateStr) => {
      const log = logByDate.get(dateStr) ?? null;
      const status = resolveDayVisualStatus({
        logDate: dateStr,
        todayStr,
        plantingDateStr,
        log,
      });
      return status === mobileAgendaFilter;
    });
  }, [
    mobileAgendaFilter,
    activeMobileWeek,
    monthDays,
    logByDate,
    todayStr,
    plantingDateStr,
  ]);

  const todayDisplay = useMemo(
    () =>
      getDayRoutineDisplay(
        todayStr,
        templateByDay,
        todayMonthLogMap,
        todayStr,
        plantingDateStr
      ),
    [todayStr, templateByDay, todayMonthLogMap, plantingDateStr]
  );

  const monthOptions = useMemo(
    () => buildCycleMonthOptions(plantingDateIso, Object.keys(logsByMonth)),
    [plantingDateIso, logsByMonth]
  );

  async function handleExportPdf(period: string) {
    const monthsToLoad =
      period === "ALL"
        ? monthOptions.filter((m) => !logsByMonth[m])
        : !logsByMonth[period]
          ? [period]
          : [];

    if (monthsToLoad.length > 0) {
      try {
        const fetched = await Promise.all(
          monthsToLoad.map(async (monthStr) => {
            const res = await fetch(
              `/api/crop-cycles/${cycleId}/routine?month=${encodeURIComponent(monthStr)}`,
              {
                credentials: "same-origin",
                headers: { Accept: "application/json" },
              }
            );
            const data = (await res.json().catch(() => ({}))) as {
              dailyLogs?: SerializedCropDailyLog[];
            };
            return [monthStr, data.dailyLogs ?? []] as const;
          })
        );
        setLogsByMonth((prev) => {
          const next = { ...prev };
          for (const [m, logs] of fetched) {
            next[m] = logs;
          }
          return next;
        });
      } catch {
        toast.error("Could Not Load Routine Data", {
          description: "Unable to fetch routine logs for the selected period.",
        });
        return;
      }
    }

    setExportPeriod(period);
    triggerPrintAfterRender();
  }

  return (
    <>
      <div className="space-y-4 print:hidden">
      {/* Month Navigation, Counters & Color Legend Toolbar */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Month Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void navigateMonth(shiftMonth(activeMonth, -1))}
              aria-label="Previous month"
              className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-700 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <h2 className="min-w-[155px] text-center text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg">
              {formatMonthHeading(activeMonth)}
            </h2>

            <button
              type="button"
              onClick={() => void navigateMonth(shiftMonth(activeMonth, 1))}
              aria-label="Next month"
              className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-700 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void navigateMonth(currentMonthStr)}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-emerald-950/[0.08] bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700 cursor-pointer"
            >
              Today
            </button>

            {loadingMonth ? (
              <Loader2
                className="h-4 w-4 animate-spin text-emerald-600"
                aria-label="Loading month logs"
              />
            ) : null}
          </div>

          {/* Right Controls & Interactive Spotlight Counters */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {(
              [
                {
                  key: "COMPLETED" as const,
                  label: "Completed",
                  count: summaryCounts.completed,
                  Icon: CheckCircle2,
                  idleClass:
                    "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 dark:hover:bg-emerald-950",
                  activeClass:
                    "border-emerald-500 bg-emerald-100 text-emerald-900 ring-2 ring-emerald-500/75 shadow-sm dark:border-emerald-400 dark:bg-emerald-900/80 dark:text-emerald-100",
                },
                {
                  key: "SUBSTITUTED" as const,
                  label: "Substituted",
                  count: summaryCounts.substituted,
                  Icon: ArrowRightLeft,
                  idleClass:
                    "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100/80 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300 dark:hover:bg-amber-950",
                  activeClass:
                    "border-amber-500 bg-amber-100 text-amber-950 ring-2 ring-amber-500/80 shadow-sm dark:border-amber-400 dark:bg-amber-900/80 dark:text-amber-100",
                },
                {
                  key: "SKIPPED_OR_MISSED" as const,
                  label: "Skipped / Missed",
                  count: summaryCounts.skippedOrMissed,
                  Icon: AlertTriangle,
                  idleClass:
                    "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100/80 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300 dark:hover:bg-rose-950",
                  activeClass:
                    "border-rose-500 bg-rose-100 text-rose-950 ring-2 ring-rose-500/75 shadow-sm dark:border-rose-400 dark:bg-rose-900/80 dark:text-rose-100",
                },
              ] as const
            ).map((pill) => {
              const Icon = pill.Icon;
              const isActive = spotlightFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => handleToggleSpotlight(pill.key)}
                  aria-pressed={isActive}
                  title={
                    isActive
                      ? `Highlighting ${pill.label} dates (${spotlightSecondsLeft}s left). Click to clear.`
                      : `Spotlight ${pill.label} dates for 10 seconds`
                  }
                  className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition hover:scale-[1.02] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isActive ? pill.activeClass : pill.idleClass
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {pill.count} {pill.label}
                    {isActive ? ` • ${spotlightSecondsLeft}s` : ""}
                  </span>
                </button>
              );
            })}

            <div className="flex flex-wrap items-center gap-2">
              <ExportPdfPopover
                moduleLabel="Routine Calendar"
                monthOptions={monthOptions}
                defaultPeriod={activeMonth}
                onExport={handleExportPdf}
              />

              {isCycleCompleted ? (
                <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Read-Only
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setDefaultsDrawerOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <SlidersHorizontal
                    className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Edit Weekly Defaults</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Compact Category Color Legend */}
        <div
          aria-label="Category color legend"
          className="mt-3 flex flex-wrap items-center gap-2 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800"
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Inputs:
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ${CATEGORY_PILL_CLASSES.FERTILIZER}`}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
            />
            Fertilizer
          </span>
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${CATEGORY_PILL_CLASSES.NUTRIENT}`}
          >
            Nutrient
          </span>
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${CATEGORY_PILL_CLASSES.FUNGICIDE}`}
          >
            Fungicide
          </span>
          <span
            className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${CATEGORY_PILL_CLASSES.INSECTICIDE}`}
          >
            Insecticide
          </span>
        </div>
      </section>

      {/* Desktop 7-Column Monthly Calendar Grid (md+, preserved box size) */}
      <section
        aria-label="Monthly crop routine calendar"
        className="hidden md:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 p-3 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        <div className="grid grid-cols-7 gap-2 pb-2">
          {DAY_NAMES_SHORT.map((dayName) => (
            <div
              key={dayName}
              className="py-1.5 text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarWeeks.flat().map((dateStr, idx) => {
            if (!dateStr) {
              return (
                <div
                  key={`blank-${idx}`}
                  className="min-h-[124px] rounded-xl border border-slate-100/80 bg-slate-50/40 dark:border-slate-800/40 dark:bg-slate-950/30"
                />
              );
            }

            const day = getDayRoutineDisplay(
              dateStr,
              templateByDay,
              logByDate,
              todayStr,
              plantingDateStr
            );
            const isToday = dateStr === todayStr;
            const isFuture = dateStr > todayStr;
            const isFertSub = day.log?.fertilizerStatus === "SUBSTITUTED";
            const isNutSub = day.log?.nutrientStatus === "SUBSTITUTED";
            const spotlight = getSpotlightStateClasses(
              day.status,
              spotlightFilter,
              isToday,
              isFuture
            );

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => handleSelectCalendarDate(dateStr)}
                aria-label={`${formatDisplayDateWithDay(dateStr)}${isFuture ? " (Locked future date)" : ""}`}
                className={`group flex min-h-[124px] flex-col justify-between rounded-xl p-2 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${day.style.cellClass} ${spotlight.containerClass}`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm sm:text-base font-bold ${
                        isToday
                          ? "bg-emerald-600 text-white"
                          : "text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {Number(dateStr.slice(8, 10))}
                    </span>

                    {renderStatusMiniBadge(day.status, spotlight.isMatched)}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isFuture ? (
                      <span
                        title="Future date locked"
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200/80 text-slate-500 opacity-60 transition-opacity group-hover:opacity-100 dark:bg-slate-800 dark:text-slate-400"
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      </span>
                    ) : null}
                    {day.isHarvest ? (
                      <span
                        title="Harvest Day"
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      >
                        <ShoppingBasket
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </span>
                    ) : null}
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${day.style.dotClass} ${
                        spotlight.isMatched ? "animate-pulse scale-125" : ""
                      }`}
                      title={isFuture ? "Upcoming / Locked" : day.style.badgeLabel}
                    />
                  </div>
                </div>

                <div className="mt-1.5 flex w-full flex-col gap-1">
                  {day.fertLabel ? (
                    <span
                      title={day.fertLabel}
                      className={`inline-flex items-center gap-1.5 truncate rounded-md px-2 py-0.5 text-xs leading-snug ${
                        isFertSub
                          ? SUBSTITUTED_ITEM_PILL_CLASS
                          : `font-semibold ${CATEGORY_PILL_CLASSES.FERTILIZER}`
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isFertSub
                            ? "bg-amber-600 dark:bg-amber-400"
                            : "bg-emerald-600 dark:bg-emerald-400"
                        }`}
                      />
                      <span className="truncate">
                        {isFertSub ? "↻ " : ""}
                        {day.fertLabel}
                      </span>
                    </span>
                  ) : null}

                  {day.nutLabel ? (
                    <span
                      title={day.nutLabel}
                      className={`truncate rounded-md px-2 py-0.5 text-xs leading-snug ${
                        isNutSub
                          ? SUBSTITUTED_ITEM_PILL_CLASS
                          : `font-semibold ${CATEGORY_PILL_CLASSES.NUTRIENT}`
                      }`}
                    >
                      {isNutSub ? "↻ " : ""}
                      {day.nutLabel}
                    </span>
                  ) : null}

                  {day.chemLabel ? (
                    <span
                      title={day.chemLabel}
                      className={`truncate rounded-md px-2 py-0.5 text-xs font-semibold leading-snug ${day.chemPillClass}`}
                    >
                      {day.chemLabel}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Greenhouse-Ready Mobile View (<768px, 360px+ zero horizontal overflow) */}
      <section
        aria-label="Mobile greenhouse routine view"
        className="space-y-3.5 md:hidden"
      >
        {/* 1. Today Spotlight Card at Top */}
        <div
          className={`rounded-2xl p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.12)] backdrop-blur-xl dark:shadow-none ${
            todayDisplay.status === "SUBSTITUTED"
              ? CELL_STATUS_STYLES.SUBSTITUTED.cellClass
              : todayDisplay.status === "SKIPPED_OR_MISSED"
                ? CELL_STATUS_STYLES.SKIPPED_OR_MISSED.cellClass
                : "border border-emerald-500/35 bg-white/90 dark:border-emerald-700/60 dark:bg-slate-900/90"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                  <CalendarCheck2 className="h-3 w-3" aria-hidden="true" />
                  Today
                </span>
                {renderStatusMiniBadge(todayDisplay.status)}
                {todayDisplay.isHarvest ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <ShoppingBasket className="h-3 w-3" aria-hidden="true" />
                    Harvest Day
                  </span>
                ) : null}
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
                {formatDisplayDateWithDay(todayStr)}
              </h3>
            </div>

            <span
              className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${todayDisplay.style.badgeClass}`}
            >
              {todayDisplay.style.badgeLabel}
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {todayDisplay.fertLabel ? (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${
                  todayDisplay.log?.fertilizerStatus === "SUBSTITUTED"
                    ? SUBSTITUTED_ITEM_PILL_CLASS
                    : CATEGORY_PILL_CLASSES.FERTILIZER
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      todayDisplay.log?.fertilizerStatus === "SUBSTITUTED"
                        ? "bg-amber-600 dark:bg-amber-400"
                        : "bg-emerald-600 dark:bg-emerald-400"
                    }`}
                  />
                  <span className="text-xs font-semibold uppercase tracking-wide opacity-80">
                    Fertilizer:
                  </span>
                  <span className="truncate text-sm font-bold">
                    {todayDisplay.log?.fertilizerStatus === "SUBSTITUTED"
                      ? "↻ "
                      : ""}
                    {todayDisplay.fertLabel}
                  </span>
                </div>
                {todayDisplay.log?.fertilizerQty !== null &&
                todayDisplay.log?.fertilizerQty !== undefined ? (
                  <span className="shrink-0 text-xs font-bold">
                    {todayDisplay.log.fertilizerQty}{" "}
                    {todayDisplay.log.fertilizerUnit ?? ""}
                  </span>
                ) : null}
              </div>
            ) : null}

            {todayDisplay.nutLabel ? (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${
                  todayDisplay.log?.nutrientStatus === "SUBSTITUTED"
                    ? SUBSTITUTED_ITEM_PILL_CLASS
                    : CATEGORY_PILL_CLASSES.NUTRIENT
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wide opacity-80">
                    Nutrient:
                  </span>
                  <span className="truncate text-sm font-bold">
                    {todayDisplay.log?.nutrientStatus === "SUBSTITUTED"
                      ? "↻ "
                      : ""}
                    {todayDisplay.nutLabel}
                  </span>
                </div>
                {todayDisplay.log?.nutrientQty !== null &&
                todayDisplay.log?.nutrientQty !== undefined ? (
                  <span className="shrink-0 text-xs font-bold">
                    {todayDisplay.log.nutrientQty}{" "}
                    {todayDisplay.log.nutrientUnit ?? ""}
                  </span>
                ) : null}
              </div>
            ) : null}

            {todayDisplay.chemLabel ? (
              <div
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 ${todayDisplay.chemPillClass}`}
              >
                <span className="truncate text-sm font-bold">
                  {todayDisplay.chemLabel}
                </span>
                {todayDisplay.log?.chemicalQty !== null &&
                todayDisplay.log?.chemicalQty !== undefined ? (
                  <span className="shrink-0 text-xs font-bold">
                    {todayDisplay.log.chemicalQty}{" "}
                    {todayDisplay.log.chemicalUnit ?? ""}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="mt-3.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
          >
            {todayDisplay.log || isCycleCompleted
              ? "View Saved Summary"
              : "Log Today's Routine"}
          </button>
        </div>

        {/* 2. Horizontal Swipeable 7-Day Week Strip */}
        <div className="rounded-2xl border border-white/70 bg-white/85 p-3 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <button
              type="button"
              disabled={safeMobileWeekIndex === 0}
              onClick={() =>
                setMobileWeekIndex((idx) => Math.max(0, idx - 1))
              }
              aria-label="Previous week"
              className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAF9] text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Week {safeMobileWeekIndex + 1} of {calendarWeeks.length}
            </span>
            <button
              type="button"
              disabled={safeMobileWeekIndex >= calendarWeeks.length - 1}
              onClick={() =>
                setMobileWeekIndex((idx) =>
                  Math.min(calendarWeeks.length - 1, idx + 1)
                )
              }
              aria-label="Next week"
              className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAF9] text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {activeMobileWeek.map((dateStr, idx) => {
              if (!dateStr) {
                return (
                  <div
                    key={`mblank-${idx}`}
                    className="h-[56px] min-w-[48px] flex-1 rounded-xl bg-slate-100/50 dark:bg-slate-800/30"
                  />
                );
              }
              const log = logByDate.get(dateStr) ?? null;
              const status = resolveDayVisualStatus({
                logDate: dateStr,
                todayStr,
                plantingDateStr,
                log,
              });
              const style = CELL_STATUS_STYLES[status];
              const isToday = dateStr === todayStr;
              const isFuture = dateStr > todayStr;
              const spotlight = getSpotlightStateClasses(
                status,
                spotlightFilter,
                isToday,
                isFuture
              );

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => handleSelectCalendarDate(dateStr)}
                  className={`flex h-[56px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl font-bold transition-all cursor-pointer ${style.cellClass} ${spotlight.containerClass}`}
                >
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {DAY_NAMES_SHORT[idx]}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {Number(dateStr.slice(8, 10))}
                  </span>
                  {isFuture ? (
                    <Lock
                      className="h-2.5 w-2.5 text-slate-400 dark:text-slate-500"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className={`h-2 w-2 rounded-full ${style.dotClass} ${
                        spotlight.isMatched ? "animate-pulse scale-125" : ""
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Filterable Mobile Day Agenda List */}
        <div
          role="group"
          aria-label="Filter mobile daily routine agenda"
          className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {(
            [
              { value: "WEEK_ALL", label: "This Week" },
              { value: "PENDING", label: "Scheduled" },
              { value: "COMPLETED", label: "Completed" },
              { value: "SUBSTITUTED", label: "Substituted" },
              { value: "SKIPPED_OR_MISSED", label: "Skipped / Missed" },
            ] as const
          ).map((opt) => {
            const selected = mobileAgendaFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMobileAgendaFilter(opt.value)}
                aria-pressed={selected}
                className={`inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  selected
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                    : "border-emerald-950/[0.08] bg-white/90 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {mobileAgendaDates.length === 0 ? (
          <div className="rounded-2xl border border-white/70 bg-white/85 p-6 text-center text-sm font-medium text-slate-500 shadow-xs backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:text-slate-400">
            No days match this filter in {formatMonthHeading(activeMonth)}.
          </div>
        ) : (
          <div className="space-y-2.5">
            {mobileAgendaDates.map((dateStr) => {
              const day = getDayRoutineDisplay(
                dateStr,
                templateByDay,
                logByDate,
                todayStr,
                plantingDateStr
              );
              const isFuture = dateStr > todayStr;
              const isToday = dateStr === todayStr;
              const isFertSub = day.log?.fertilizerStatus === "SUBSTITUTED";
              const isNutSub = day.log?.nutrientStatus === "SUBSTITUTED";
              const spotlight = getSpotlightStateClasses(
                day.status,
                spotlightFilter,
                isToday,
                isFuture
              );

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => handleSelectCalendarDate(dateStr)}
                  className={`min-h-[44px] w-full rounded-2xl p-4 text-left shadow-xs transition-all cursor-pointer ${day.style.cellClass} ${spotlight.containerClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {DAY_NAMES_FULL[day.dayOfWeek]},{" "}
                        {Number(dateStr.slice(8, 10))}
                      </span>
                      {renderStatusMiniBadge(day.status, spotlight.isMatched)}
                      {isFuture ? (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
                          aria-label="Future date locked"
                        />
                      ) : null}
                      {day.isHarvest ? (
                        <ShoppingBasket
                          className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                          aria-label="Harvest Day"
                        />
                      ) : null}
                    </div>
                    <span
                      className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${day.style.badgeClass} ${
                        spotlight.isMatched ? "animate-pulse" : ""
                      }`}
                    >
                      {isFuture ? "Upcoming (Locked)" : day.style.badgeLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {day.fertLabel ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs leading-snug ${
                          isFertSub
                            ? SUBSTITUTED_ITEM_PILL_CLASS
                            : `font-semibold ${CATEGORY_PILL_CLASSES.FERTILIZER}`
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            isFertSub
                              ? "bg-amber-600 dark:bg-amber-400"
                              : "bg-emerald-600 dark:bg-emerald-400"
                          }`}
                        />
                        {isFertSub ? "↻ " : ""}
                        Fertilizer: {day.fertLabel}
                      </span>
                    ) : null}

                    {day.nutLabel ? (
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs leading-snug ${
                          isNutSub
                            ? SUBSTITUTED_ITEM_PILL_CLASS
                            : `font-semibold ${CATEGORY_PILL_CLASSES.NUTRIENT}`
                        }`}
                      >
                        {isNutSub ? "↻ " : ""}
                        Nutrient: {day.nutLabel}
                      </span>
                    ) : null}

                    {day.chemLabel ? (
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold leading-snug ${day.chemPillClass}`}
                      >
                        {day.chemLabel}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <DailyRoutineDrawer
        open={Boolean(selectedDate)}
        cycleId={cycleId}
        cycleCode={cycleCode}
        isCycleCompleted={isCycleCompleted}
        logDate={selectedDate}
        template={selectedTemplate}
        existingLog={selectedExistingLog}
        onClose={() => setSelectedDate(null)}
        onSaved={handleDailyLogSaved}
      />

      <WeeklyDefaultsDrawer
        open={defaultsDrawerOpen}
        cycleId={cycleId}
        cycleCode={cycleCode}
        initialTemplates={templates}
        onClose={() => setDefaultsDrawerOpen(false)}
        onUpdated={handleTemplatesUpdated}
      />
      </div>

      <RoutineCalendarPrintDocument
        greenhouseCode={greenhouseCode}
        greenhouseName={greenhouseName}
        cycleCode={cycleCode}
        cropName={cropName}
        cycleStatus={cycleStatus}
        plantingDateIso={plantingDateIso}
        preparedByText={preparedByText}
        period={exportPeriod}
        monthOptions={monthOptions}
        templates={templates}
        logsByMonth={logsByMonth}
      />
    </>
  );
}
