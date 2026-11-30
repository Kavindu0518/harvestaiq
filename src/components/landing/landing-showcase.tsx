"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  Receipt,
  ShieldCheck,
  Sparkles,
  Sprout,
  TrendingUp,
  Wheat,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

interface LandingShowcaseProps {
  heroPrimaryCta: ReactNode;
  footerPrimaryCta: ReactNode;
}

const CAPABILITY_CARDS = [
  {
    badge: "Schedule & Alerts",
    title: "Automated Routine Calendar",
    description:
      "Sun–Sat fertilization, nutrient dosing, and crop protection schedules with live execution tracking and automated overdue skip alerts.",
    metric: "Sun–Sat",
    icon: CalendarClock,
    accentClass:
      "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800",
  },
  {
    badge: "Mobile Field Log",
    title: "Day-to-Day Field Activity Log",
    description:
      "Fast greenhouse-floor capture for drip watering, pruning, weeding, trellising, scouting, and sanitation with ACT tracking codes.",
    metric: "ACT-XXX",
    icon: ClipboardList,
    accentClass:
      "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-800",
  },
  {
    badge: "Zero Oversell",
    title: "Harvest & Non-Sale Stock Guard",
    description:
      "Track graded HRV lots alongside DSP spoilage, gifted, and home-use adjustments so available marketable weight stays exact.",
    metric: "HRV + DSP",
    icon: ShieldCheck,
    accentClass:
      "bg-teal-50 text-teal-700 ring-1 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-800",
  },
  {
    badge: "Revenue Engine",
    title: "Sales & Net Revenue Engine",
    description:
      "Record buyer dispatches tied to exact harvest batches with automatic commission deductions, price/kg history, and net revenue.",
    metric: "SAL-XXX",
    icon: DollarSign,
    accentClass:
      "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800",
  },
  {
    badge: "Dual Costing",
    title: "Dual-Scope Expense Analytics",
    description:
      "Cleanly separate direct Crop Cycle inputs (seeds, nutrients, labor) from facility-wide General & Overhead expenses.",
    metric: "EXP-XXX",
    icon: Receipt,
    accentClass:
      "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800",
  },
  {
    badge: "Audit Print",
    title: "2-Page A4 Executive Audit PDF",
    description:
      "One-click Emerald & Slate A4 monthly statements combining P&L summaries, stock reconciliation, compliance %, and sign-off.",
    metric: "A4 PDF",
    icon: FileSpreadsheet,
    accentClass:
      "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-800",
  },
] as const;

const LIFECYCLE_STEPS = [
  {
    step: "01",
    title: "Setup Cycle",
    detail: "Select crop variety, growing system, facilities, and planting date.",
    icon: Sprout,
  },
  {
    step: "02",
    title: "Daily Routines",
    detail: "Execute weekly nutrition schedules & log fast field care tasks.",
    icon: CalendarClock,
  },
  {
    step: "03",
    title: "Harvest & Stock",
    detail: "Grade yield batches (HRV) and reconcile non-sale adjustments (DSP).",
    icon: Wheat,
  },
  {
    step: "04",
    title: "Sales & Expenses",
    detail: "Dispatch sales after commission while tracking direct & overhead spend.",
    icon: TrendingUp,
  },
  {
    step: "05",
    title: "Monthly A4 Audit",
    detail: "Export 2-page PDF statements and close completed cycles read-only.",
    icon: FileCheck2,
  },
] as const;

export function LandingShowcase({
  heroPrimaryCta,
  footerPrimaryCta,
}: LandingShowcaseProps) {
  const [auditPreviewPage, setAuditPreviewPage] = useState<1 | 2>(1);
  const [activeLifecycleIndex, setActiveLifecycleIndex] = useState(0);
  const [bentoVisible, setBentoVisible] = useState(false);
  const bentoRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = bentoRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setBentoVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="flex-1">
      {/* ===================================================================== */}
      {/* HERO SECTION: SUNLIT GREENHOUSE BACKDROP & FLOATING TELEMETRY STACK   */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden border-b border-white/50 dark:border-slate-800/70">
        {/* Sunlit Greenhouse Atmospheric Image Layer + Contrast Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <Image
            src="/images/greenhouse-bg.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-40 saturate-[0.9] dark:opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#F3F6F4]/95 via-[#F3F6F4]/80 to-emerald-950/15 dark:from-slate-950/95 dark:via-slate-950/88 dark:to-emerald-950/60" />
        </div>

        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left Column: Brand Messaging & Actions */}
            <div className="lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <BrandLogo variant="full" href={null} size="sm" />
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-white/80 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-800 shadow-2xs backdrop-blur-md dark:border-emerald-500/40 dark:bg-emerald-950/75 dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Precision Greenhouse Intelligence</span>
                </span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                Run Every Greenhouse Cycle with{" "}
                <span className="bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#0D9488] bg-clip-text text-transparent dark:from-emerald-400 dark:via-emerald-300 dark:to-teal-300">
                  Audit-Ready Precision
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-700 dark:text-slate-300 sm:text-lg">
                Unify daily fertigation routines, field care logs, live
                harvest-to-sale stock reconciliation, dual-scope expense
                tracking, and one-click 2-page A4 financial audits inside a
                single sunlit glassmorphic platform.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                {heroPrimaryCta}
                <a
                  href="#audit-engine"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-950/15 bg-white/85 px-6 py-3 text-sm font-semibold text-slate-800 shadow-xs backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:text-emerald-300 sm:w-auto"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Preview Audit System</span>
                </a>
              </div>

              {/* Quick Trust Indicators */}
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Stock Oversell Guard
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Direct + Overhead P&amp;L
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Automated Skip Alerts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Read-Only Cycle Archiving
                </span>
              </div>
            </div>

            {/* Right Column: Animated Floating Glass Telemetry Stack */}
            <div className="lg:col-span-5">
              <div className="harvestaiq-float-slow relative mx-auto max-w-md lg:max-w-none">
                {/* Ambient Glow */}
                <div
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-emerald-500/20 via-teal-400/15 to-amber-300/10 blur-2xl dark:from-emerald-500/15 dark:via-teal-500/10"
                />

                <div className="relative space-y-3 rounded-3xl border border-white/80 bg-white/80 p-4 shadow-[0_20px_50px_-12px_rgba(6,78,59,0.2)] backdrop-blur-xl transition-transform duration-500 hover:-translate-y-1 dark:border-slate-700/80 dark:bg-slate-900/85 dark:shadow-2xl sm:p-5">
                  {/* Framed Greenhouse Architectural Strip */}
                  <div className="relative h-28 overflow-hidden rounded-2xl border border-emerald-950/10 dark:border-slate-700">
                    <Image
                      src="/images/greenhouse-bg.jpg"
                      alt="HarvestAIQ sunlit polyhouse bay"
                      fill
                      sizes="(max-width: 1024px) 100vw, 420px"
                      className="object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#064E3B]/90 via-[#064E3B]/35 to-transparent" />
                    <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2 text-white">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                          GH-01 • MAIN POLYHOUSE
                        </p>
                        <p className="truncate text-sm font-bold">
                          CC-001 • Banana Pepper
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-100 backdrop-blur-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                        ACTIVE
                      </span>
                    </div>
                  </div>

                  {/* Primary P&L Glass Card */}
                  <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-50/90 to-white/95 p-3.5 shadow-xs transition-transform duration-500 hover:-translate-y-0.5 dark:border-emerald-700/60 dark:from-emerald-950/60 dark:to-slate-900/90">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Monthly Net Profit
                        </p>
                        <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#064E3B] tabular-nums dark:text-emerald-100">
                          LKR 83,250
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        <TrendingUp className="h-3 w-3" aria-hidden="true" />
                        47.4% margin
                      </span>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-950">
                      <div className="h-full w-[66%] rounded-full bg-emerald-600 dark:bg-emerald-400" />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300">
                      <span>Net Rev: LKR 175,750</span>
                      <span>Direct + Ovr: LKR 92,500</span>
                    </div>
                  </div>

                  {/* Bottom 2-Card Telemetry Row */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9]/95 p-3 transition-transform duration-500 hover:-translate-y-0.5 dark:border-slate-700/80 dark:bg-slate-800/80">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stock Guard</span>
                      </div>
                      <p className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                        0% Oversell
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        HRV = Sold + DSP + Bal
                      </p>
                    </div>

                    <div className="rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9]/95 p-3 transition-transform duration-500 hover:-translate-y-0.5 dark:border-slate-700/80 dark:bg-slate-800/80">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Audit Export</span>
                      </div>
                      <p className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                        2-Page A4 PDF
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Monthly Audit Ready
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CORE CAPABILITIES BENTO GRID (6 CARDS)                                */}
      {/* ===================================================================== */}
      <section
        id="capabilities"
        ref={bentoRef}
        className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Platform Modules
          </p>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Every Workflow Built Around Real Greenhouse Accounting
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
            From morning irrigation &amp; pruning logs to reconciling every
            kilogram harvested, sold, or written off across cycles.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CAPABILITY_CARDS.map((card, index) => {
            const Icon = card.icon;
            return (
              <article
                key={card.title}
                style={{
                  transitionDelay: `${index * 65}ms`,
                }}
                className={`group flex flex-col justify-between rounded-2xl border border-white/75 bg-white/85 p-5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-all duration-500 hover:-translate-y-1 hover:border-emerald-400/60 hover:shadow-[0_14px_34px_-6px_rgba(6,78,59,0.16)] motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none dark:hover:border-emerald-700/70 ${
                  bentoVisible
                    ? "translate-y-0 opacity-100"
                    : "translate-y-3 opacity-95"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105 ${card.accentClass}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-lg border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300">
                      {card.metric}
                    </span>
                  </div>

                  <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {card.badge}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
                    {card.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* AUDIT ENGINE INTERACTIVE PREVIEW                                      */}
      {/* ===================================================================== */}
      <section
        id="audit-engine"
        className="border-y border-white/60 bg-white/55 py-14 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/50 sm:py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                Unified A4 Report Engine
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Executive 2-Page Monthly Financial &amp; Operational Audits
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
                Generate print-ready Emerald &amp; Slate A4 statements combining
                sales revenue after commission, side-by-side Crop vs. Overhead
                expenses, physical kg stock balance, and strict routine
                compliance scoring.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAuditPreviewPage(1)}
                  className={`inline-flex min-h-[40px] items-center rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    auditPreviewPage === 1
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "border border-emerald-950/10 bg-white text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  Page 1 · P&amp;L &amp; Expenses
                </button>
                <button
                  type="button"
                  onClick={() => setAuditPreviewPage(2)}
                  className={`inline-flex min-h-[40px] items-center rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    auditPreviewPage === 2
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "border border-emerald-950/10 bg-white text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  Page 2 · Stock &amp; Compliance
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-white/80 bg-white/95 p-4 shadow-[0_14px_40px_-10px_rgba(6,78,59,0.16)] dark:border-slate-700 dark:bg-slate-900/95 sm:p-5">
                {/* Mini A4 Letterhead */}
                <div className="flex items-center justify-between gap-3 rounded-t-xl bg-gradient-to-r from-[#064E3B] to-[#047857] px-4 py-3 text-white">
                  <div>
                    <p className="text-sm font-extrabold tracking-tight">
                      HarvestAIQ
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
                      MONTHLY FINANCIAL &amp; OPERATIONAL AUDIT
                    </p>
                  </div>
                  <span className="rounded border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-bold">
                    PAGE {auditPreviewPage} OF 2
                  </span>
                </div>

                {auditPreviewPage === 1 ? (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Gross Sales
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                          LKR 185,000
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Net Revenue
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                          LKR 175,750
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Total Expenses
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                          LKR 92,500
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 dark:border-emerald-700 dark:bg-emerald-950/60">
                        <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                          Net P&amp;L
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-emerald-900 tabular-nums dark:text-emerald-100">
                          LKR 83,250
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        03 Expense Summary — Direct Crop vs. Greenhouse Overhead
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        Seeds, Nutrients, Crop Protection, Labour, Packaging +
                        Facility Electricity &amp; Maintenance reconciled with %
                        cost shares.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Harvested Weight
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                          330.0 kg (HRV)
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/70">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Non-Sale Adj.
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-amber-700 tabular-nums dark:text-amber-300">
                          15.0 kg (DSP)
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 dark:border-emerald-700 dark:bg-emerald-950/60">
                        <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                          Routine Compliance
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-emerald-900 tabular-nums dark:text-emerald-100">
                          78.3% Strict
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-[#F8FAF9] px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        08 Audit Observations &amp; Dual Signature Sign-Off
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        Auto-generated end-of-month stock warnings, skipped-day
                        verification prompts, and Manager / Owner Admin sign-off
                        blocks.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 5-STAGE CROP CYCLE LIFECYCLE STRIP                                    */}
      {/* ===================================================================== */}
      <section
        id="lifecycle"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-16 lg:px-8"
      >
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            End-to-End Lifecycle
          </p>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Five Connected Stages From Planting to Closed P&amp;L
          </h2>
        </div>

        <div className="relative mt-10">
          {/* Desktop Animated Connector Line */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute top-8 right-[10%] left-[10%] h-0.5 bg-emerald-200/80 dark:bg-slate-800"
          >
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-500"
              style={{
                width: `${(activeLifecycleIndex / (LIFECYCLE_STEPS.length - 1)) * 100}%`,
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {LIFECYCLE_STEPS.map((item, idx) => {
              const Icon = item.icon;
              const isHighlighted = idx <= activeLifecycleIndex;
              return (
                <button
                  key={item.step}
                  type="button"
                  onMouseEnter={() => setActiveLifecycleIndex(idx)}
                  onFocus={() => setActiveLifecycleIndex(idx)}
                  onClick={() => setActiveLifecycleIndex(idx)}
                  className={`relative flex flex-col items-start rounded-2xl border p-4 text-left backdrop-blur-xl transition-all duration-300 cursor-pointer ${
                    idx === activeLifecycleIndex
                      ? "border-emerald-500/60 bg-white/95 shadow-[0_12px_28px_-6px_rgba(6,78,59,0.16)] -translate-y-1 dark:border-emerald-600 dark:bg-slate-900/95"
                      : "border-white/75 bg-white/80 hover:bg-white/95 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:bg-slate-900"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                        isHighlighted
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      {item.step}
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* DEEP-EMERALD GRADIENT GLASS CTA SECTION                               */}
      {/* ===================================================================== */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#0F766E] p-7 text-white shadow-2xl sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl"
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                HarvestAIQ Platform
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Ready to manage your greenhouse operations?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-emerald-50/90 sm:text-base">
                Sign in to access your Owner or Farm Manager command center, or
                register a commercial buyer account for direct harvest
                procurement.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center shrink-0">
              {footerPrimaryCta}
              <Link
                href="/signup"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <span>Buyer Registration</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
