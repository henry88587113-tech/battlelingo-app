import { DIFFICULTIES } from "@/lib/categories";

export default function DifficultyPicker({ value, onChange, counts, language = "ko" }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {DIFFICULTIES.map((item) => {
        const active = value === item.id;
        const count = counts?.[item.id];
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
              active
                ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                : "border-white/12 bg-white/[0.03] text-slate-400 hover:border-white/30 hover:text-slate-200"
            }`}
          >
            {language === "en" ? item.en : item.ko}
            {language !== "en" && (
              <span className="font-display text-[9px] uppercase tracking-[0.14em] opacity-70">{item.topik === "topik1" ? "TOPIK I" : "TOPIK II"}</span>
            )}
            {typeof count === "number" && <span className="font-display tabular-nums opacity-60">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}