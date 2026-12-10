import { useState } from "react";
import { ListChecks, Play } from "lucide-react";
import PreliminaryPractice from "@/components/games/PreliminaryPractice";
import GamePicker from "@/components/games/GamePicker";
import { GAME_MAP } from "@/lib/games";
import { RELAY_DEFAULT } from "@/lib/relay";

export default function PreliminaryRunner({ questions, onExit, backTo }) {
  const [selected, setSelected] = useState(RELAY_DEFAULT);
  const [started, setStarted] = useState(false);
  const [runKey, setRunKey] = useState(0);

  if (started) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setStarted(false)}
          className="text-[11px] text-slate-400 transition hover:text-white"
        >
          ← 종목 다시 고르기
        </button>
        <PreliminaryPractice
          key={runKey}
          questions={questions}
          lineup={selected}
          onExit={onExit}
          backTo={backTo}
        />
      </div>
    );
  }

  return (
    <div className="panel space-y-4 p-5">
      <div>
        <p className="eyebrow">Preliminary Lineup</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">연속으로 진행할 5종을 고르세요</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
          선택한 순서대로 5라운드가 이어집니다. 종목별 점수와 5종 합산 총점·총 정답률이 결과 화면에 표시됩니다.
        </p>
      </div>

      <GamePicker value={selected} onChange={setSelected} max={5} />

      <div className="flex flex-wrap items-center gap-1.5">
        {selected.map((id, index) => (
          <span
            key={`${id}-${index}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] text-cyan-100"
          >
            <span className="grid h-4 w-4 place-items-center rounded-full bg-cyan-400 font-display text-[9px] font-bold text-[#04101a]">
              {index + 1}
            </span>
            {GAME_MAP[id]?.ko}
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          setRunKey((value) => value + 1);
          setStarted(true);
        }}
        disabled={selected.length !== 5}
        className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
      >
        {selected.length === 5 ? <Play className="h-4 w-4" /> : <ListChecks className="h-4 w-4" />}
        {selected.length === 5 ? "예선 시작" : `${selected.length}/5 선택`}
      </button>
    </div>
  );
}