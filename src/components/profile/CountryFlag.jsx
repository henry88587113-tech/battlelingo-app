import { useState } from "react";
import { countryOf, flagEmoji, flagUrl, normalizeCountry } from "@/lib/countries";
import { translateUi } from "@/lib/utils";

// 국기 이미지 우선(Windows PC는 국기 이모지가 보이지 않는다), 이미지가 실패하면 이모지로 대체.
export function CountryFlag({ code, className = "h-3.5 w-5", showCode = false }) {
  const [failed, setFailed] = useState(false);
  const cc = normalizeCountry(code);
  // 2026-12-30 (R16-1 P1③): 국가 코드가 비어 있으면 국기를 그리지 않는다(KR 억지 기본값 금지).
  if (!cc) return null;
  const country = countryOf(cc);
  const flagAlt = `${translateUi(country.ko)} ${translateUi("국기")}`;

  return (
    <span className="inline-flex items-center gap-1">
      {failed ? (
        <span aria-label={flagAlt} className={`inline-block shrink-0 leading-none ${className}`}>
          {flagEmoji(cc)}
        </span>
      ) : (
        <img
          src={flagUrl(cc)}
          alt={flagAlt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`inline-block shrink-0 rounded-[2px] object-cover align-[-2px] ring-1 ring-white/25 ${className}`}
        />
      )}
      {showCode && <span className="font-display text-[10px] tracking-[0.12em] text-slate-400">{cc}</span>}
    </span>
  );
}