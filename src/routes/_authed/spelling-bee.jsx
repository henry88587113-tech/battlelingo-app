import { useEffect, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { mountSpellingBee } from "@/lib/spellingBeeEngine";
import { recordUnifiedSession } from "@/lib/unifiedHistory";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/utils";

// 🐝 배틀링고 한·영 스펠링 비 (BattleLingo Spelling Bee) — 2026-12-29 정식 탑재
//  · 한국어 60 + English 60 = 120단어 (easy/medium/hard 각 20) · 정적 MP3 240개 (public/spelling-bee-audio)
//  · 채점 = 100% 타일 탭 · 실제 키보드 (음성 인식은 정답 뒤 "🎤 한 번 따라 말해 보세요!" 선택 보너스만)
//  · 3하트 · 콤보 · 20초 타이머(끄기 가능) · 첫 화면 3단계 안내 카드 (초1·70대 3초 이해)
//  · 한 판을 마치면 통합 학습 이력(student_history · site battlelingo · game spelling-bee)에 자동 저장
//    → 마이페이지 「통합 학습 관리」·관리자 5대 앱 합산표에 바로 반영
export const Route = createFileRoute("/_authed/spelling-bee")({
  head: () => ({
    meta: [
      { title: "🐝 배틀링고 한·영 스펠링 비 · BattleLingo Spelling Bee" },
      {
        name: "description",
        content:
          "듣고 한 글자씩 쓰는 한·영 스펠링 비. 한국어 자모 60단어 + English 60단어, 3하트·콤보·3단계 안내 카드, 무료.",
      },
    ],
  }),
  component: SpellingBeePage,
});

function SpellingBeePage() {
  const hostRef = useRef(null);
  const { user } = useAuth();
  const [lang] = useLang();
  const emailRef = useRef("");
  emailRef.current = (user && user.email) || "";
  const uiLang = String(lang || "ko").toLowerCase().startsWith("en") ? "en" : "ko";

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const inst = mountSpellingBee(el, {
      audioBase: "/spelling-bee-audio/",
      lang: uiLang,
      defaultMode: "ko",
      defaultLevel: "easy",
      onComplete: (p) => {
        try {
          recordUnifiedSession({
            site: "battlelingo",
            game: "spelling-bee",
            minutes: Math.max(1, Math.round((Number(p.durationSec) || 0) / 60)),
            score: Number(p.score) || 0,
            total: Number(p.answered) || 0,
            accuracy: Number(p.accuracy) || 0,
            wrongItems: Array.isArray(p.wrongItems) ? p.wrongItems : [],
            email: emailRef.current || "",
          }).catch(() => {});
        } catch (e) {
          /* 기록 저장 실패는 게임 흐름을 막지 않는다 */
        }
      },
    });
    return () => inst.destroy();
  }, [uiLang]);

  return (
    <div className="mx-auto w-full max-w-3xl" data-testid="spelling-bee-page">
      <div ref={hostRef} data-testid="spelling-bee-host" />
    </div>
  );
}
