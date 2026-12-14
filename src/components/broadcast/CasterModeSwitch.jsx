import { CASTER_MODES } from "@/lib/casterLines";
import { casterAudioSupported } from "@/lib/casterVoice";

// ================================================================
// 중계화면 상단 캐스터 3단 선택 — 캐스터 끄기 / 한국어 / 영어
// ----------------------------------------------------------------
//  · 운영진이 방송 중에 한 번의 클릭으로 캐스터를 켜고 끈다.
//  · 켜면 그 클릭 안에서 오디오 잠금이 풀리고, 방금 한 멘트가 자막으로도 보인다.
//  · 자막은 보드 위에 겹치지 않도록 이 버튼 아래에 잠깐 떠 있다가 사라진다.
// ================================================================

const ACTIVE_STYLE = {
  off: "border-slate-300/40 bg-slate-200/15 text-white",
  ko: "border-amber-300/60 bg-amber-300/20 text-amber-50 shadow-[0_0_22px_-12px_rgba(252,211,77,0.9)]",
  en: "border-cyan-300/60 bg-cyan-300/20 text-cyan-50 shadow-[0_0_22px_-12px_rgba(103,232,249,0.9)]",
};

export default function CasterModeSwitch({ mode = "off", onChange, caption = "", speaking = false, disabled = false }) {
  const audioOk = casterAudioSupported();
  return (
    <div className="relative shrink-0" data-no-i18n>
      <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
        {CASTER_MODES.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange?.(item.id)}
              aria-pressed={active}
              title={
                item.id === "off"
                  ? "캐스터 없이 중계합니다 (목소리·자막 없음)"
                  : item.id === "ko"
                    ? "한국어 스포츠 캐스터가 핵심 순간을 실시간으로 말합니다"
                    : "영어 스포츠 캐스터가 핵심 순간을 실시간으로 말합니다"
              }
              className={`inline-flex h-8 items-center gap-1 rounded-md px-2 font-display text-[11px] transition ${
                active
                  ? ACTIVE_STYLE[item.id]
                  : "border border-transparent text-slate-400 hover:border-white/25 hover:text-white"
              } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <span className="text-[12px] leading-none">{item.icon}</span>
              <span className={item.id === "off" ? "hidden lg:inline" : ""}>{item.id === "off" ? item.label : item.short}</span>
            </button>
          );
        })}
        {mode !== "off" && (
          <span className="ml-0.5 flex items-center gap-1 pr-1.5 pl-1">
            <span
              className={`h-1.5 w-1.5 rounded-full ${speaking ? "animate-pulse bg-amber-300" : "bg-emerald-400/70"}`}
            />
            <span className="hidden font-display text-[9px] tracking-[0.08em] text-slate-400 sm:inline">
              {speaking ? "ON AIR" : audioOk ? "READY" : "CAPTION"}
            </span>
          </span>
        )}
      </div>

      {mode !== "off" && caption ? (
        <div className="pointer-events-none absolute right-0 top-full z-30 mt-1.5 w-[300px] max-w-[78vw] rounded-lg border border-amber-200/30 bg-[#0a1022]/95 px-2.5 py-2 text-left text-[11px] leading-snug text-amber-50/95 shadow-[0_12px_34px_-14px_rgba(0,0,0,0.9)] sm:w-[380px]">
          <span className="mr-1 align-[-1px]">🎙️</span>
          {caption}
        </div>
      ) : null}
    </div>
  );
}
