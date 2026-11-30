import { ShieldAlert, ShoppingBag, UserCheck, Users } from "lucide-react";
import type { DirectoryKpis } from "@/lib/admin-users";

interface UserKpiCardsProps {
  kpis: DirectoryKpis;
}

export function UserKpiCards({ kpis }: UserKpiCardsProps) {
  const cards = [
    {
      label: "Total Users",
      value: kpis.totalUsers,
      hint: "All staff, owner & buyer accounts",
      valueClass: "text-slate-900 dark:text-slate-100",
      iconWrapClass:
        "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
      icon: Users,
    },
    {
      label: "Active Staff",
      value: kpis.activeStaff,
      hint: "Active managers, agronomists & techs",
      valueClass: "text-emerald-700 dark:text-emerald-400",
      iconWrapClass:
        "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900",
      icon: UserCheck,
    },
    {
      label: "Pending / Suspended",
      value: kpis.pendingOrSuspended,
      hint: "Awaiting verification or suspended",
      valueClass: "text-amber-700 dark:text-amber-400",
      iconWrapClass:
        "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-900",
      icon: ShieldAlert,
    },
    {
      label: "Registered Buyers",
      value: kpis.registeredBuyers,
      hint: "Commercial wholesale accounts",
      valueClass: "text-purple-700 dark:text-purple-400",
      iconWrapClass:
        "bg-purple-50 text-purple-700 ring-1 ring-purple-200/70 dark:bg-purple-950/60 dark:text-purple-400 dark:ring-purple-900",
      icon: ShoppingBag,
    },
  ];

  return (
    <section
      aria-label="User directory metrics"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article
            key={card.label}
            className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl transition-shadow hover:shadow-[0_12px_28px_-4px_rgba(6,78,59,0.14)] dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p
                  className={`mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl ${card.valueClass}`}
                >
                  {card.value}
                </p>
              </div>
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconWrapClass}`}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {card.hint}
            </p>
          </article>
        );
      })}
    </section>
  );
}
