import { useEffect, useRef, useState } from "react";

/**
 * 십자 방향 패드 — 한 번 누르면 한 칸, 누르고 있으면 이어서 걷는다.
 * (2026-12-17 재검수 #37726: 터치 화면에서 "이동" 조작이 보이지 않아 못 움직였다.
 *  손가락으로 확실히 누를 수 있는 십자 버튼을 미로 아래에 둔다. PC에서도 마우스로 눌러 걷는다.)
 */
const DIRECTIONS = [
  { id: "up", label: "위로 이동", dx: 0, dy: -1, glyph: "▲", area: "col-start-2 row-start-1" },
  { id: "left", label: "왼쪽으로 이동", dx: -1, dy: 0, glyph: "◀", area: "col-start-1 row-start-2" },
  { id: "right", label: "오른쪽으로 이동", dx: 1, dy: 0, glyph: "▶", area: "col-start-3 row-start-2" },
  { id: "down", label: "아래로 이동", dx: 0, dy: 1, glyph: "▼", area: "col-start-2 row-start-3" },
];

export default function EscapeDirPad({ onStep, disabled = false, ko = true }) {
  const timerRef = useRef(null);
  const [pressed, setPressed] = useState("");

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setPressed("");
  };

  const step = (dir) => {
    if (disabled) return;
    onStep?.(dir.dx, dir.dy);
  };

  const start = (dir) => (event) => {
    if (disabled) return;
    event.preventDefault();
    setPressed(dir.id);
    step(dir);
    // 누르고 있으면 조금씩 이어서 걷는다(벽·문에 닿으면 게임 쪽에서 알아서 멈춘다).
    if (timerRef.current) clearInterval(timerRef.current);
    let ticks = 0;
    timerRef.current = setInterval(() => {
      ticks += 1;
      if (ticks > 40) {
        stop();
        return;
      }
      step(dir);
    }, 150);
  };

  return (
    <div className="flex flex-col items-center gap-1" data-escape-dpad>
      <div
        className="grid grid-cols-3 grid-rows-3 gap-1"
        role="group"
        aria-label={ko ? "이동 방향 버튼" : "Move buttons"}
      >
        {DIRECTIONS.map((dir) => (
          <button
            key={dir.id}
            type="button"
            data-escape-dir={dir.id}
            aria-label={ko ? dir.label : dir.label}
            disabled={disabled}
            onPointerDown={start(dir)}
            onPointerUp={stop}
            onPointerCancel={stop}
            onPointerLeave={stop}
            onContextMenu={(event) => event.preventDefault()}
            className={`${dir.area} grid h-11 w-11 touch-none select-none place-items-center rounded-xl border text-[13px] font-bold transition active:scale-95 ${
              pausedClass(disabled)
            } ${pressed === dir.id ? "border-cyan-300 bg-cyan-400/30 text-white" : ""}`}
          >
            {dir.glyph}
          </button>
        ))}
        <span
          aria-hidden="true"
          className="col-start-2 row-start-2 grid place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[9px] font-bold text-cyan-200/70"
        >
          {ko ? "이동" : "MOVE"}
        </span>
      </div>
      <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
        {ko ? "누르면 한 칸 · 문에 닿으면 미션" : "Tap to step · touch a door"}
      </p>
    </div>
  );
}

function pausedClass(disabled) {
  return disabled
    ? "border-white/10 bg-white/[0.03] text-slate-600"
    : "border-cyan-400/40 bg-[#061a2b]/85 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.16)] hover:border-cyan-300 hover:bg-cyan-400/20";
}
