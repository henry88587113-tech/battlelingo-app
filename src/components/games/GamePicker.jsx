import { GAMES, gameTitleOf } from "@/lib/games";

export default function GamePicker({ value = [], onChange, max = 5, language = "ko" }) {
  const toggle = (id) => {
    if (value.includes(id)) onChange(value.filter((item) => item !== id));
    else if (value.length < max) onChange([...value, id]);
  };

  // 선택한 종목은 고른 순서(1→5)대로 앞에 모아 보여 준다 — 예전에는 종목 고정 순서라
  // 칩 번호가 1, 2, 4, 3, 5 처럼 뒤죽박죽으로 보였다(2026-12-17 수정).
  const orderedGames = [
    ...value.map((id) => GAMES.find((game) => game.id === id)).filter(Boolean),
    ...GAMES.filter((game) => !value.includes(game.id)),
  ];

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {orderedGames.map((game) => {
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