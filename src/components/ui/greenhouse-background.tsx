export function GreenhouseBackgroundCanvas() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden bg-[#F3F6F4] dark:bg-slate-950 print:hidden"
    >
      <div className="absolute inset-0 bg-[url('/images/greenhouse-bg.jpg')] bg-cover bg-center bg-no-repeat blur-[3px] saturate-[0.6] opacity-50 dark:opacity-25 scale-105 [mask-image:linear-gradient(to_left,rgba(0,0,0,1)_0%,rgba(0,0,0,0.65)_40%,rgba(0,0,0,0.15)_75%,rgba(0,0,0,0)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#F3F6F4] via-[#F3F6F4]/70 to-transparent dark:from-slate-950 dark:via-slate-950/75 dark:to-transparent" />
    </div>
  );
}
