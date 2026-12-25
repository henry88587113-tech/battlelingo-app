import { useCallback, useEffect, useRef, useState } from "react";
import { createSpeechController, speechSupported } from "@/lib/speechPlayback";

// Browser speech synthesis wrapper for the listening games.
// Defaults to Korean; pass "en-US" for English battle questions.
// 2026-12-26 🎧 음성이 실패(미지원·onerror·onstart 시간 초과)하면 failed=true 를 돌려준다 —
//   듣기 게임은 그때 문장 텍스트 폴백을 띄워 막다른 길이 되지 않게 한다.
export function useKoreanSpeech(lang = "ko-KR") {
  const [supported, setSupported] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined" || !speechSupported(window)) {
      setSupported(false);
      setFailed(true);
      return undefined;
    }
    setSupported(true);
    const controller = createSpeechController({
      synth: window.speechSynthesis,
      Utterance: window.SpeechSynthesisUtterance,
      lang,
      onState: (patch) => {
        if (patch.speaking !== undefined) setSpeaking(patch.speaking);
        if (patch.failed !== undefined) setFailed(patch.failed);
      },
    });
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [lang]);

  const ensureController = useCallback(() => {
    if (controllerRef.current) return controllerRef.current;
    if (typeof window === "undefined" || !speechSupported(window)) return null;
    const controller = createSpeechController({
      synth: window.speechSynthesis,
      Utterance: window.SpeechSynthesisUtterance,
      lang,
      onState: (patch) => {
        if (patch.speaking !== undefined) setSpeaking(patch.speaking);
        if (patch.failed !== undefined) setFailed(patch.failed);
      },
    });
    controllerRef.current = controller;
    return controller;
  }, [lang]);

  const speak = useCallback(
    (text) => {
      if (typeof window === "undefined" || !speechSupported(window)) {
        setFailed(true);
        return false;
      }
      const controller = ensureController();
      if (!controller) {
        setFailed(true);
        return false;
      }
      return controller.speak(text);
    },
    [ensureController],
  );

  return { supported, speaking, failed, speak };
}
