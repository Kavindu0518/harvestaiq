import type { ReactNode } from "react";

interface PageHeroBannerProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  rightSlot?: ReactNode;
}

export function PageHeroBanner({
  eyebrow,
  title,
  description,
  actions,
  rightSlot,
}: PageHeroBannerProps) {
  return (
    <section className="rounded-2xl border border-white/30 bg-gradient-to-r from-[#064E3B]/95 via-[#065F46]/80 to-[#064E3B]/35 p-5 text-white shadow-xl backdrop-blur-md dark:border-emerald-800/40 dark:from-emerald-950/95 dark:via-emerald-900/85 dark:to-slate-900/70 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
            {eyebrow}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-emerald-50/90">
            {description}
          </p>
          {actions ? (
            <div className="mt-4 flex flex-wrap gap-2.5">{actions}</div>
          ) : null}
        </div>

        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>
    </section>
  );
}

interface HeroSignedInCardProps {
  name?: string | null;
  email?: string | null;
  assignedGreenhouses: string[];
  fallbackName?: string;
}

export function HeroSignedInCard({
  name,
  email,
  assignedGreenhouses,
  fallbackName = "HarvestAIQ User",
}: HeroSignedInCardProps) {
  return (
    <div className="rounded-xl border border-white/20 bg-emerald-950/45 p-4 text-white backdrop-blur-md sm:min-w-[250px]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
        Signed in as
      </p>
      <p className="mt-1 truncate text-sm font-bold text-white">
        {name || fallbackName}
      </p>
      {email ? (
        <p className="truncate text-xs text-white/85">{email}</p>
      ) : null}
      {assignedGreenhouses.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {assignedGreenhouses.map((gh) => (
            <span
              key={gh}
              className="inline-flex rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white"
            >
              {gh === "ALL" ? "ALL Greenhouses" : gh}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
