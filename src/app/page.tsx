import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { auth } from "@/auth";
import { LandingShowcase } from "@/components/landing/landing-showcase";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandLogo } from "@/components/ui/brand-logo";

function resolveUserDashboardHref(user: {
  role?: string;
  defaultPath?: string | null;
}): string {
  if (user.role === "OWNER_ADMIN") return "/owner/dashboard";
  if (user.role === "FARM_MANAGER") return "/manager/dashboard";
  return user.defaultPath || "/signin";
}

function GuestHeaderCta() {
  return (
    <Link
      href="/signin"
      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:text-sm"
    >
      <span>Sign In</span>
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

async function SessionHeaderCta() {
  const session = await auth();

  if (session?.user) {
    return (
      <Link
        href={resolveUserDashboardHref(session.user)}
        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:text-sm"
      >
        <span>Go to Dashboard</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    );
  }

  return <GuestHeaderCta />;
}

function GuestHeroButton() {
  return (
    <Link
      href="/signin"
      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:w-auto"
    >
      <span>Open Workspace</span>
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

async function SessionHeroButton() {
  const session = await auth();
  const targetHref = session?.user
    ? resolveUserDashboardHref(session.user)
    : "/signin";

  return (
    <Link
      href={targetHref}
      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:w-auto"
    >
      <span>Open Workspace</span>
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

function GuestFooterCtaButton() {
  return (
    <Link
      href="/signin"
      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#064E3B] shadow-md transition-colors hover:bg-emerald-50"
    >
      <span>Sign In to Workspace</span>
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

async function SessionFooterCtaButton() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const targetHref = session?.user
    ? resolveUserDashboardHref(session.user)
    : "/signin";

  return (
    <Link
      href={targetHref}
      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#064E3B] shadow-md transition-colors hover:bg-emerald-50"
    >
      <span>{isLoggedIn ? "Go to Dashboard" : "Sign In to Workspace"}</span>
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col">
      {/* Smart Session-Aware Sticky Frosted-Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-6 lg:px-8">
          <BrandLogo variant="compact" compactOnMobile />

          <nav
            aria-label="Landing sections"
            className="hidden md:flex md:items-center md:gap-1"
          >
            <a
              href="#capabilities"
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-slate-300 dark:hover:text-emerald-300"
            >
              Capabilities
            </a>
            <a
              href="#audit-engine"
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-slate-300 dark:hover:text-emerald-300"
            >
              Audit Engine
            </a>
            <a
              href="#lifecycle"
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-slate-300 dark:hover:text-emerald-300"
            >
              Lifecycle
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <ThemeToggle />
            <Suspense fallback={<GuestHeaderCta />}>
              <SessionHeaderCta />
            </Suspense>
          </div>
        </div>
      </header>

      <LandingShowcase
        heroPrimaryCta={
          <Suspense fallback={<GuestHeroButton />}>
            <SessionHeroButton />
          </Suspense>
        }
        footerPrimaryCta={
          <Suspense fallback={<GuestFooterCtaButton />}>
            <SessionFooterCtaButton />
          </Suspense>
        }
      />

      {/* Minimal Executive Footer */}
      <footer className="border-t border-white/60 bg-white/80 py-6 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-center text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <BrandLogo variant="full" size="sm" href="/" />
            <p className="font-medium text-slate-500 dark:text-slate-400">
              Greenhouse Management &amp; Financial Audit Platform
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="#capabilities"
              className="inline-flex min-h-[36px] items-center font-medium text-slate-600 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300"
            >
              Capabilities
            </a>
            <Link
              href="/signin"
              className="inline-flex min-h-[36px] items-center font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-[36px] items-center font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Buyer Registration
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
