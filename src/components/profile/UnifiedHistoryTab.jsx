import { useEffect, useRef } from "react";
import { mountUnifiedHistory } from "@/lib/unifiedHistory";
import { getLang } from "@/lib/utils";

/**
 * 📊 통합 학습 관리 탭 — 4개 사이트(배틀링고·영고·말문클릭·PLAY ON 3D) 공용 기록.
 * 화면은 @/lib/unifiedHistory.js 의 mountUnifiedHistory 가 그린다(사이트마다 같은 화면).
 */
export default function UnifiedHistoryTab({ email, seed, seedKey }) {
  const hostRef = useRef(null);
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    let inst = null;
    let mountedLang = getLang();
    const mount = () => {
      if (inst) { try { inst.destroy(); } catch (e) { /* 무시 */ } inst = null; }
      mountedLang = getLang();
      inst = mountUnifiedHistory(el, {
        site: "battlelingo",
        email: email || "",
        seed: seed || null,
        lang: mountedLang,
        theme: "dark",
      });
    };
    mount();
    // 배틀링고 언어를 바꾸면(<html data-bl-lang>) 패널도 그 언어로 다시 그린다.
    let observer = null;
    if (typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(() => {
        if (getLang() !== mountedLang) mount();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-bl-lang", "lang"] });
    }
    return () => {
      if (observer) { try { observer.disconnect(); } catch (e) { /* 무시 */ } }
      if (inst) { try { inst.destroy(); } catch (e) { /* 무시 */ } }
    };
  }, [email, seedKey]);
  return <div ref={hostRef} data-unified-history="battlelingo" />;
}
