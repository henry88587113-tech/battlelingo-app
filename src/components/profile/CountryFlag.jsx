import { useState } from "react";
import { countryOf, flagEmoji, flagUrl, normalizeCountry } from "@/lib/countries";

// 국기 이미지 우선(Windows PC는 국기 이모지가 보이지 않는다), 이미지가 실패하면 이모지로 대체.
export function CountryFlag({ code, className = "h-3.5 w-5", showCode = false }) {
  const [failed, setFailed] = useState(false);
  const cc = normalizeCountry(code);
  const country = countryOf(cc);

  return (
    <span className="inline-flex items-center gap-1">
      {failed ? (
        <span aria-label={`${country.ko} 국기`} className={`inline-block shrink-0 leading-none ${className}`}>
          {flagEmoji(cc)}
        </span>
      ) : (
        <img
          src={flagUrl(cc)}
          alt={`${country.ko} 국기`}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`inline-block shrink-0 rounded-[2px] object-cover align-[-2px] ring-1 ring-white/25 ${className}`}
        />
      )}
      {showCode && <span className="font-display text-[10px] tracking-[0.12em] text-slate-400">{cc}</span>}
    </span>
  );
}