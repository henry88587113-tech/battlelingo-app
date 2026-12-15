import { useEffect, useRef, useState } from "react";

// 모바일 터치 조이스틱. 손가락을 떼면 0으로 돌아가고, 상하좌우 우세 축만 쓴다.
// resetSignal 이 바뀌면(문제 창 열림·닫힘) 썸과 포인터 상태를 강제로 가운데로 돌린다.
// 모달이 포인터를 가로채 pointerup 을 놓치면 입력이 0으로 안 돌아가 캐릭터가 계속 달리게 되기 때문이다.
export default function EscapeJoystick({ onChange, disabled = false, resetSignal = 0 }) {
  const padRef = useRef(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const activeRef = useRef(false);

  useEffect(() => () => onChange?.({ x: 0, y: 0 }), [onChange]);

  useEffect(() => {
    activeRef.current = false;
    setThumb({ x: 0, y: 0 });
    onChange?.({ x: 0, y: 0 });
    // resetSignal 만 신호로 받는다(onChange 는 매 렌더 새 함수일 수 있어 넣지 않는다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  const update = (event) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = event.clientX - cx;
    const dy = event.clientY - cy;
    const radius = rect.width / 2;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(radius - 8, len);
    const nx = (dx / len) * (clamped / (radius - 8));
    const ny = (dy / len) * (clamped / (radius - 8));
    setThumb({ x: nx, y: ny });
    const dead = 0.28;
    if (Math.hypot(nx, ny) < dead) {
      onChange?.({ x: 0, y: 0 });
      return;
    }
    onChange?.(Math.abs(nx) >= Math.abs(ny) ? { x: Math.sign(nx), y: 0 } : { x: 0, y: Math.sign(ny) });
  };

  const end = () => {
    activeRef.current = false;
    setThumb({ x: 0, y: 0 });
    onChange?.({ x: 0, y: 0 });
  };

  return (
    <div
      ref={padRef}
      role="presentation"
      onPointerDown={(event) => {
        if (disabled) return;
        activeRef.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        update(event);
      }}
      onPointerMove={(event) => {
        if (!activeRef.current || disabled) return;
        update(event);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      className={`relative h-[104px] w-[104px] touch-none select-none rounded-full border backdrop-blur-sm transition ${
        disabled
          ? "border-white/10 bg-white/[0.03] opacity-40"
          : "border-cyan-300/35 bg-cyan-400/10 shadow-[0_0_24px_rgba(34,211,238,0.18)]"
      }`}
      aria-label="이동 조이스틱"
    >
      <span className="absolute left-1/2 top-1.5 -translate-x-1/2 text-[10px] text-cyan-200/60">▲</span>
      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] text-cyan-200/60">▼</span>
      <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] text-cyan-200/60">◀</span>
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-cyan-200/60">▶</span>
      <span
        className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 rounded-full border border-white/40 bg-gradient-to-br from-cyan-200 to-cyan-500/80 shadow-lg"
        style={{ transform: `translate(calc(-50% + ${thumb.x * 30}px), calc(-50% + ${thumb.y * 30}px))` }}
      />
    </div>
  );
}
