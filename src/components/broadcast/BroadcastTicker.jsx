import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, Globe, Mic, Radio } from "lucide-react";
import { TICKER_LANGS, normalizeTickerLang, tickerLangLabel } from "@/lib/broadcastGold";

// ================================================================
// 하단 다국어 실시간 중계 자막 티커 (Lower Third)
// ----------------------------------------------------------------
//  · 방송국 뉴스/스포츠 하단 바처럼 문장이 천천히 부드럽게 흘러간다.
//  · 왼쪽 언어 선택기로 한국어 · English · 日本語 · 中文 · Español · Tiếng Việt · Français
//    중 하나를 고르면 그 언어로 생성된 실시간 중계 멘트가 흘러간다.
//  · 스크롤은 requestAnimationFrame으로 옮겨 문장이 갱신돼도 끊기지 않는다.
// ================================================================

const SPEED = 58; // px/s (1920 보드 기준)

// 2026-12-17 (테스크 ①-5): 티커에서 □(두부/깨진 글자)로 보이던 장식 문자를 걷어낸다.
//  · 문장 사이 구분자는 어떤 글꼴에도 있는 가운뎃점(•)을 쓴다. (예전 '✦' 는 기기 글꼴에 없으면 □ 가 됐다)
//  · 들어오는 문장에 남아 있을 수 있는 비표준 장식 문자도 같은 문자로 바꿔 준다.
const SAFE_SEPARATOR = "   •   ";
const UNSAFE_DECOR = /[\u2726\u2727\u2605\u2606\u2b50]/g;
const VARIATION_SELECTORS = /[\ufe0e\ufe0f]/g;

function safeTickerText(lines, lang = "ko") {
  const list = (lines || []).filter((line) => typeof line === "string" && line.trim());
  const base = list.length ? list : [lang === "ko" ? "실시간 중계를 준비하고 있습니다." : "Preparing live commentary…"];
  return base
    .join(SAFE_SEPARATOR)
    .replace(UNSAFE_DECOR, "•")
    .replace(VARIATION_SELECTORS, "");
}

function Marquee({ text, resetKey }) {
  const trackRef = useRef(null);
  const copyRef = useRef(null);
  const offset = useRef(0);
  const width = useRef(0);

  const measure = () => {
    const node = copyRef.current;
    if (!node) return;
    const next = node.offsetWidth || 0;
    if (!next) return;
    width.current = next;
    if (offset.current >= next) offset.current %= next;
    if (trackRef.current) trackRef.current.style.transform = `translate3d(${-offset.current}px,0,0)`;
  };

  // 언어를 바꾸면 문장 처음부터 다시 흐르게 한다(중간 단어부터 시작하지 않도록).
  useLayoutEffect(() => {
    offset.current = 0;
  }, [resetKey]);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (copyRef.current) observer.observe(copyRef.current);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const step = (now) => {
      const delta = Math.min(80, now - last);
      last = now;
      if (width.current > 0) {
        offset.current += (SPEED * delta) / 1000;
        if (offset.current >= width.current) offset.current -= width.current;
        if (trackRef.current) trackRef.current.style.transform = `translate3d(${-offset.current}px,0,0)`;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="bt-marquee-mask relative min-w-0 flex-1 overflow-hidden">
      <div ref={trackRef} className="flex w-max items-center will-change-transform">
        <span ref={copyRef} className="whitespace-nowrap pr-[110px] text-[17px] font-medium leading-none text-slate-200/90">
          {text}
        </span>
        <span aria-hidden="true" className="whitespace-nowrap pr-[110px] text-[17px] font-medium leading-none text-slate-200/90">
          {text}
        </span>
      </div>
    </div>
  );
}

function LangPicker({ lang, onLang }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative shrink-0" data-no-i18n>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="중계 자막 언어 선택"
        className="inline-flex h-[38px] items-center gap-2 rounded-lg border border-amber-200/35 bg-gradient-to-b from-amber-100/10 to-transparent px-3 font-display text-[13px] font-semibold text-amber-100 transition hover:border-amber-200/70"
      >
        <Globe className="h-4 w-4 text-amber-200/90" />
        {tickerLangLabel(lang)}
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute bottom-[46px] right-0 z-30 w-[212px] overflow-hidden rounded-xl border border-amber-200/35 bg-[#070c1c]/98 p-1 shadow-[0_24px_60px_-20px_rgba(0,0,0,1)] backdrop-blur">
          <p className="px-2 pb-1 pt-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-amber-200/70">On-air language</p>
          {TICKER_LANGS.map((item) => {
            const active = normalizeTickerLang(lang) === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  onLang?.(item.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition ${
                  active ? "bg-amber-300/15 font-semibold text-amber-100" : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span className={`font-display text-[10px] tracking-[0.12em] ${active ? "text-amber-300" : "text-slate-500"}`}>{item.short}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function BroadcastTicker({ lines = [], lang = "ko", onLang, program = "", next = "", resetKey = "" }) {
  const ko = normalizeTickerLang(lang) === "ko";
  const text = safeTickerText(lines, lang);

  return (
    <div className="bt-gold-dark relative flex h-[62px] shrink-0 items-center gap-3 px-2.5">
      <span className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-rose-600 to-rose-500 px-3 font-display text-[14px] font-bold tracking-[0.1em] text-white shadow-[0_0_28px_-10px_rgba(244,63,94,0.95)]">
        <Radio className="h-4 w-4 animate-pulse" /> LIVE
      </span>

      {program && (
        <div className="flex min-w-0 max-w-[300px] shrink-0 flex-col justify-center border-l border-amber-200/25 pl-3">
          <p data-no-i18n className="truncate font-display text-[12px] font-semibold uppercase tracking-[0.16em] text-amber-100/90">
            {program}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Mic className="h-3 w-3 text-amber-200/80" /> {ko ? "실시간 해설" : "LIVE COMMENTARY"}
          </p>
        </div>
      )}

      <div data-no-i18n className="flex min-w-0 flex-1 items-center">
        <Marquee text={text} resetKey={`${lang}|${resetKey}`} />
      </div>

      {next && (
        <div className="hidden shrink-0 items-center gap-2 rounded-lg border border-amber-200/25 bg-black/40 px-2.5 py-1 xl:flex">
          <span className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-amber-200/80">NEXT</span>
          <span data-no-i18n className="max-w-[170px] truncate text-[12.5px] text-slate-200">
            {next}
          </span>
        </div>
      )}

      <LangPicker lang={lang} onLang={onLang} />
    </div>
  );
}
