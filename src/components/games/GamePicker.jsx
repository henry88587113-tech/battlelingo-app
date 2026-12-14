import { GAMES, gameTitleOf } from "@/lib/games";

export default function GamePicker({ value = [], onChange, max = 5, language = "ko" }) {
  const toggle = (id) => {
    if (value.includes(id)) onChange(value.filter((item) => item !== id));
    else if (value.length < max) onChange([...value, id]);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {GAMES.map((game) => {
          const index = value.indexOf(game.id);
          const active = index >= 0;
          const full = !active && value.length >= max;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => toggle(game.id)}
              disabled={full}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                active
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
              } disabled:opacity-40`}
            >
              {active && (
                <span className="grid h-4 w-4 place-items-center rounded-full bg-cyan-400 font-display text-[9px] font-bold text-[#04101a]">
                  {index + 1}
                </span>
              )}
              {gameTitleOf(game.id, language)}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        {value.length}/{max}{" "}
        {language === "en"
          ? "selected · rounds run in the order you pick."
          : "선택 · 선택한 순서대로 라운드가 진행됩니다."}
      </p>
    </div>
  );
}