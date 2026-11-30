import { BrandLogo } from "@/components/brand-logo";

export function PortalContentSkeleton({
  showTable = false,
}: {
  showTable?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="h-36 animate-pulse rounded-2xl border border-white/30 bg-emerald-950/60 backdrop-blur-md" />
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-2xl border border-white/70 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85"
          />
        ))}
      </div>
      {showTable ? (
        <div className="h-72 animate-pulse rounded-2xl border border-white/70 bg-white/85 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85" />
      ) : null}
    </div>
  );
}

export function PortalSidebarSkeleton({
  homeHref = "/",
  showTable = false,
}: {
  homeHref?: string;
  showTable?: boolean;
}) {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex">
      <aside className="relative z-10 hidden lg:flex lg:w-[264px] lg:flex-col border-r border-white/60 bg-white/90 p-4 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/90">
        <BrandLogo variant="compact" href={homeHref} />
        <div className="mt-8 space-y-2">
          <div className="h-11 animate-pulse rounded-xl bg-white/80 dark:bg-slate-800" />
          <div className="h-11 animate-pulse rounded-xl bg-white/80 dark:bg-slate-800" />
          <div className="h-11 animate-pulse rounded-xl bg-white/80 dark:bg-slate-800" />
        </div>
      </aside>
      <div className="relative z-10 flex flex-1 flex-col min-w-0">
        <header className="border-b border-white/50 bg-white/75 backdrop-blur-md dark:border-slate-800/70 dark:bg-slate-900/75">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-3 sm:px-6">
            <div className="h-5 w-40 animate-pulse rounded-lg bg-white/80 dark:bg-slate-800" />
            <div className="h-7 w-28 animate-pulse rounded-full bg-white/80 dark:bg-slate-800" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-5">
          <PortalContentSkeleton showTable={showTable} />
        </main>
      </div>
    </div>
  );
}
