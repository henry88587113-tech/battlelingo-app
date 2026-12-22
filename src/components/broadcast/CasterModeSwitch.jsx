import { CASTER_MODES } from "@/lib/casterLines";
import { casterAudioSupported } from "@/lib/casterVoice";
import { translateUi, useLang } from "@/lib/utils";
import { Volume2 } from "lucide-react";

// ================================================================
// 중계화면 상단 AI 캐스터 컨트롤
// ----------------------------------------------------------------
//  · 예전엔 [🔇 캐스터 끄기][한국어][영어] 3단이라, 꺼진 상태에서 첫 버튼(끄기)을
//    누르면 아무 일도 일어나지 않아 "안 켜진다"고 느껴졌다.
//  · 지금은 왼쪽 버튼 하나가 상태에 따라
//        꺼짐 → [🎙️ 캐스터 켜기]   (누르면 바로 한국어 캐스터 ON)
//        켜짐 → [🔇 캐스터 끄기]   (누르면 OFF)
//    로 바뀌고, 옆의 [한국어][EN]은 그대로 언어를 고르거나 꺼진 상태에서 눌러도 켜진다.
//  · 모든 폭에서 한 줄로 고정(nowrap) — 좁은 화면에서는 글자만 줄이고 버튼은 절대 잘리지 않는다.
//  · 켜면 "자, 캐스터 마이크 켰습니다!" 인사가 바로 나가고, 그 멘트가 이 버튼 아래 자막으로 뜬다.
//    소리가 막힌 브라우저에서는 자막 유지 + "다시 켜기" 안내를 보여 준다.
// ================================================================

const LANG_BUTTON = {
  ko: "border-amber-300/70 bg-amber-300 text-[#1a1204] shadow-[0_0_24px_-10px_rgba(252,211,77,1)]",
  en: "border-cyan-300/70 bg-cyan-300 text-[#04121a] shadow-[0_0_24px_-10px_rgba(103,232,249,1)]",
};

export default function CasterModeSwitch({
  mode = "off",
  onChange,
  caption = "",
  speaking = false,
  source = "",
  llm = false,
  needsTap = false,
  onRetry = null,
  disabled = false,
}) {
  const audioOk = casterAudioSupported();
  const [uiLang] = useLang();
  const t = (text) => translateUi(text, uiLang);
  const on = mode !== "off";
  const blocked = on && (source === "error" || needsTap);
  const stateLabel = speaking ? "ON AIR" : on ? (blocked ? t("소리 켜기") : audioOk ? "READY" : t("자막")) : "";

  return (
    <div className="relative shrink-0" data-no-i18n>
      <div className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
        {/* ① 켜기/끄기 — 큰 주 버튼. 꺼진 상태에서 누르면 바로 한국어 캐스터가 켜진다. */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange?.(on ? "off" : mode === "en" ? "en" : "ko")}
          aria-pressed={on}
          title={on ? "누르면 캐스터를 끕니다(목소리·자막 없음)" : "누르면 한국어 AI 캐스터가 켜집니다"}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2 font-display text-[11.5px] font-bold transition ${
            on
              ? "border-rose-400/50 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25"
              : "border-amber-300/70 bg-gradient-to-b from-amber-200/30 to-amber-500/15 text-amber-50 shadow-[0_0_24px_-12px_rgba(252,211,77,0.95)] hover:from-amber-200/45 hover:text-white"
          } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
        >
          <span className="text-[13px] leading-none">{on ? "🔇" : "🎙️"}</span>
          <span>{t(on ? "캐스터 끄기" : "캐스터 켜기")}</span>
        </button>

        {/* ② 언어 — 꺼진 상태에서 눌러도 그 언어로 켜진다. */}
        <div className="flex items-center gap-0.5">
          {CASTER_MODES.filter((item) => item.id !== "off").map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange?.(item.id)}
                aria-pressed={active}
                title={
                  item.id === "ko"
                    ? "한국어 스포츠 캐스터가 핵심 순간을 실시간으로 말합니다"
                    : "영어 스포츠 캐스터가 핵심 순간을 실시간으로 말합니다"
                }
                className={`inline-flex h-8 items-center rounded-md border px-2 font-display text-[11px] font-bold transition ${
                  active ? LANG_BUTTON[item.id] : "border-transparent text-slate-400 hover:border-white/25 hover:text-white"
                } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
              >
                {item.id === "ko" ? t("한국어") : "EN"}
              </button>
            );
          })}
        </div>

        {/* ③ 상태 점 — 켜져 있으면 항상 보인다(폭 좁으면 글자는 숨김) */}
        {on ? (
          <span className="flex items-center gap-1 pl-0.5 pr-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${speaking ? "animate-pulse bg-amber-300" : blocked ? "bg-rose-400" : "bg-emerald-400/80"}`} />
            <span className="hidden font-display text-[9px] tracking-[0.08em] text-slate-400 md:inline">/ {stateLabel}</span>
          </span>
        ) : null}
      </div>

      {/* 자막 — 켠 직후 인사가 여기에 뜬다. 좁은 화면에서도 헤더를 밀지 않게 화면 오른쪽에 고정. */}
      {/* 2026-12-22: 2줄 자막이 "순환 10초" 배지를 덮고 문장 끝이 잘리던 문제 — 아래로 내리고 줄바꿈을 보장한다. */}
      {on && (caption || blocked) ? (
        <div className="absolute right-0 top-full z-40 mt-[46px] w-[300px] max-w-[86vw] rounded-lg border border-amber-200/30 bg-[#0a1022]/97 px-2.5 py-2 text-left text-[11px] leading-snug text-amber-50/95 shadow-[0_12px_34px_-14px_rgba(0,0,0,0.9)] sm:w-[440px]">
          <p data-testid="caster-caption" style={{ whiteSpace: "normal", overflowWrap: "anywhere", wordBreak: "keep-all" }}>
            <span className="mr-1 align-[-1px]">🎙️</span>
            {caption || t("캐스터를 켰습니다. 잠시만 기다려 주세요…")}
          </p>
          {llm && caption ? (
            <span className="mt-1 inline-flex items-center gap-1 rounded border border-violet-300/40 bg-violet-500/20 px-1.5 py-0.5 font-display text-[9.5px] font-bold tracking-[0.06em] text-violet-100">
              🧠 {t("LLM 실시간 해설")}
            </span>
          ) : null}
          {blocked ? (
            <div data-testid="caster-blocked" className="mt-1.5 flex items-center gap-2 rounded border border-rose-300/30 bg-rose-500/10 px-2 py-1">
              <span className="text-rose-100">
                {t("브라우저가 소리를 막았습니다 — [소리 다시 켜기]를 누르거나 화면을 한 번 클릭해 주세요(태블릿·아이패드 자주 발생).")}
              </span>
              <button
                type="button"
                onClick={() => onRetry?.()}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded border border-rose-300/50 bg-rose-500/20 px-1.5 py-0.5 font-display text-[10.5px] font-bold text-rose-50 hover:bg-rose-500/35"
              >
                <Volume2 className="h-3 w-3" /> {t("소리 다시 켜기")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
