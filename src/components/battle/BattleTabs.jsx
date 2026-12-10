import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export default function BattleTabs({ tabs }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.to
          : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 transition",
              active
                ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200",
            )}
          >
            <span className="text-xs font-medium">{tab.label}</span>
            {tab.en && (
              <span className="font-display text-[9px] uppercase tracking-[0.16em] opacity-60">{tab.en}</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}