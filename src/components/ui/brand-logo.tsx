import Image from "next/image";
import Link from "next/link";

export interface BrandLogoProps {
  variant?: "compact" | "full";
  href?: string | null;
  inverted?: boolean;
  compactOnMobile?: boolean;
  iconOnly?: boolean;
  size?: "sm" | "md" | "lg";
  badge?: string;
  subtitle?: string | null;
  ariaLabel?: string;
  className?: string;
}

const FULL_CONTAINER_SIZES = {
  sm: "px-2.5 py-1.5 rounded-xl",
  md: "px-3.5 py-2 rounded-2xl",
  lg: "px-4 py-2.5 rounded-2xl",
} as const;

const FULL_IMG_SIZES = {
  sm: "h-9 w-auto sm:h-10",
  md: "h-12 w-auto sm:h-14",
  lg: "h-14 w-auto sm:h-16",
} as const;

/**
 * Reusable HarvestAIQ brand logo supporting compact mark + 2-line wordmark
 * and full horizontal logo + tagline across light, dark, and print surfaces.
 */
export function BrandLogo({
  variant = "compact",
  href = "/",
  inverted = false,
  compactOnMobile = false,
  iconOnly = false,
  size = "md",
  badge,
  subtitle = "Smart Farming Platform",
  ariaLabel,
  className = "",
}: BrandLogoProps) {
  const fullPillClass = inverted
    ? "bg-white/95 ring-1 ring-white/85 shadow-sm"
    : "bg-white/95 border border-emerald-950/10 shadow-2xs dark:bg-white/95 dark:border-white/30 dark:shadow-sm print:border-0 print:shadow-none";

  const compactIconClass = iconOnly
    ? "w-8 h-8 rounded-xl bg-white dark:bg-white/95 p-0.5 shadow-sm border border-emerald-500/20 flex items-center justify-center shrink-0"
    : size === "sm"
      ? "w-8 h-8 rounded-xl bg-white dark:bg-white/95 p-1 shadow-sm border border-emerald-500/20 flex items-center justify-center shrink-0"
      : "w-9 h-9 rounded-xl bg-white dark:bg-white/95 p-1 shadow-sm border border-emerald-500/20 flex items-center justify-center shrink-0";

  const content =
    variant === "full" ? (
      <span
        className={`inline-flex items-center justify-center backdrop-blur-md transition-shadow ${FULL_CONTAINER_SIZES[size]} ${fullPillClass}`}
      >
        <Image
          src="/images/harvestaiq-logo-full.png"
          alt="HarvestAIQ — Smart Farming. Greater Harvest."
          width={963}
          height={341}
          priority
          unoptimized
          className={`${FULL_IMG_SIZES[size]} select-none object-contain`}
        />
      </span>
    ) : (
      <span className="inline-flex min-w-0 items-center gap-2.5">
        <span
          className={compactIconClass}
          aria-hidden={iconOnly ? undefined : true}
        >
          <Image
            src="/images/harvestaiq-icon.png"
            alt={iconOnly ? "HarvestAIQ" : ""}
            width={668}
            height={382}
            priority
            unoptimized
            className="h-full w-full select-none object-contain"
          />
        </span>

        {!iconOnly ? (
          <span className="flex min-w-0 flex-col justify-center">
            <span
              className={`whitespace-nowrap text-base font-extrabold tracking-tight leading-none ${
                inverted ? "text-white" : "text-slate-900 dark:text-white"
              }`}
            >
              Harvest
              <span
                className={
                  inverted
                    ? "text-emerald-300"
                    : "text-emerald-600 dark:text-emerald-400"
                }
              >
                AIQ
              </span>
            </span>

            {badge || subtitle ? (
              <span
                className={`mt-1 items-center gap-1.5 ${
                  compactOnMobile ? "hidden sm:flex" : "flex"
                }`}
              >
                {badge ? (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider uppercase leading-none ${
                      inverted
                        ? "bg-white/15 text-emerald-100"
                        : "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                    }`}
                  >
                    {badge}
                  </span>
                ) : null}
                {subtitle ? (
                  <span
                    className={`whitespace-nowrap text-[9.5px] font-semibold tracking-wider uppercase leading-none ${
                      inverted
                        ? "text-emerald-200/85"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {subtitle}
                  </span>
                ) : null}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
    );

  if (href === null) {
    return (
      <div className={`inline-flex min-w-0 items-center ${className}`}>
        {content}
      </div>
    );
  }

  return (
    <Link
      href={href}
      aria-label={
        ariaLabel ??
        (variant === "full" || iconOnly
          ? "HarvestAIQ — Smart Farming. Greater Harvest."
          : undefined)
      }
      className={`inline-flex min-h-[44px] min-w-0 items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${className}`}
    >
      {content}
    </Link>
  );
}
