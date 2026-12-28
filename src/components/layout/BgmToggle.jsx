// 🎵 배경음악 토글 — bgmEngine 상태를 구독해서 🎵(켜짐) / 🔇(꺼짐) 버튼을 그린다.
//   · 누르면 바로 켜짐/꺼짐이 바뀌고 localStorage(bl_bgm_v1)에 저장돼 다음 게임·다음 방문에도 유지된다.
//   · 헤더 오른쪽 묶음 안의 flex 항목이라 모바일 390px 에서도 다른 버튼과 겹치지 않는다.
import { useSyncExternalStore } from "react";
import { subscribe, isOn, toggle } from "@/lib/bgmEngine";

export default function BgmToggle({ className = "" }) {
  const on = useSyncExternalStore(subscribe, isOn, isOn);
  const label = on ? "배경음악 끄기" : "배경음악 켜기";
  return (
    <button
      type="button"
      data-testid="bgm-toggle"
      data-bgm-react="1"
      data-bgm-on={on ? "1" : "0"}
      className={`bgm-toggle grid h-9 w-9 shrink-0 place-items-center rounded-lg border text-[15px] leading-none transition ${
        on
          ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
          : "border-white/10 bg-white/[0.03] text-slate-500 opacity-70"
      } ${className}`}
      aria-label={label}
      aria-pressed={on}
      title={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
    >
      {on ? "🎵" : "🔇"}
    </button>
  );
}
