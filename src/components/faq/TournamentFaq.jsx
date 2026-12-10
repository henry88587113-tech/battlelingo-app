import { useEffect, useLayoutEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import FaqList from "@/components/faq/FaqList";
import { FAQ_CSS } from "@/components/faq/faqStyles";
import { tournamentFaqData } from "@/lib/faq";
import { useLang } from "@/lib/utils";

// SSR 페이지에서는 서버가 항상 한국어로 그리므로, 첫 화면(하이드레이션)도 한국어로 맞춘 뒤
// 저장된 언어가 다르면 페인트 전에(layout effect) 그 언어로 바꾼다 → 화면 깜빡임 없이 안전.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// 대회 데이터(문제 수·팀 정원·사진 필수·형식·난이도·일정)를 그대로 읽어 만드는 맞춤 FAQ.
// tone="light" 는 /1219 처럼 밝은 배경 페이지에서 쓴다.
export default function TournamentFaq({
  tournament,
  tone = "dark",
  includePrize = true,
  className = "",
  eyebrow = "TOURNAMENT FAQ",
}) {
  const [lang] = useLang();
  const [mounted, setMounted] = useState(false);
  useIsomorphicLayoutEffect(() => {
    setMounted(true);
  }, []);

  const data = tournamentFaqData(tournament, mounted ? lang : "ko", { includePrize });
  const toneClass = tone === "light" ? "blfaq blfaq-light" : "blfaq";

  return (
    <section className={(toneClass + " " + className).trim()} dir={data.lang === "ar" ? "rtl" : "ltr"} aria-label={data.title}>
      <style>{FAQ_CSS}</style>
      <div className="blfaq-head">
        <p className="blfaq-eyebrow">{eyebrow}</p>
        <h2 className="blfaq-title">{data.title}</h2>
        <p className="blfaq-sub">{data.subtitle}</p>
        {data.badge && <span className="blfaq-badge">{data.badge}</span>}
      </div>

      <div className="blfaq-facts">
        <p className="blfaq-facts-title">{data.factsTitle}</p>
        <dl>
          {data.facts.map((fact) => (
            <div key={fact.label} className="blfaq-fact">
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <FaqList items={data.items} expandLabel={data.expand} collapseLabel={data.collapse} />

      <p className="blfaq-foot">
        <span>{data.moreHelp}</span>
        <Link to="/faq">{data.faqLink}</Link>
      </p>
    </section>
  );
}
