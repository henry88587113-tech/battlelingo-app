import { useCallback, useEffect, useRef, useState } from "react";
import { createSpeechController, speechSupported } from "@/lib/speechPlayback";
import { audioSupported, createSpeechChain } from "@/lib/speechChain";

// Browser speech synthesis wrapper for the listening games.
// Defaults to Korean; pass "en-US" for English battle questions.
// 2026-12-26 🎧 음성이 실패(미지원·onerror·onstart 시간 초과)하면 failed=true 를 돌려준다 —
//   듣기 게임은 그때 문장 텍스트 폴백을 띄워 막다른 길이 되지 않게 한다.
// 2026-12-28 🎧 뮤즈 검수 FAIL ② 복구 — speechSynthesis 가 없는 기기·웹뷰에서도 들리게
//   ① 0원 Edge-TTS 서버(younggo-voice-api /api/tts) HTML Audio → ② speechSynthesis → ③ 텍스트 폴백
//   순서의 2단 무료 체인(createSpeechChain)을 쓴다. 유료 API 호출은 0건(₩0).
export function useKoreanSpeech(lang = "ko-KR") {
  const [supported, setSupported] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const chainRef = useRef(null);
  const controllerRef = useRef(null);

  const makeChain = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioSupported(window) && !speechSupported(window)) return null;
    // ② speechSynthesis 폴백 컨트롤러 (지원할 때만)
    let controller = null;
    if (speechSupported(window)) {
      controller = createSpeechController({
        synth: window.speechSynthesis,
        Utterance: window.SpeechSynthesisUtterance,
        lang,
        onState: (patch) => {
          if (patch.speaking !== undefined) setSpeaking(patch.speaking);
          if (patch.failed !== undefined) setFailed(patch.failed);
        },
      });
    }
    controllerRef.current = controller;
    return createSpeechChain({
      lang,
      AudioCtor: typeof window.Audio === "function" ? window.Audio : undefined,
      speechController: controller,
      onState: (patch) => {
        if (patch.speaking !== undefined) setSpeaking(patch.speaking);
        if (patch.failed !== undefined) setFailed(patch.failed);
      },
    });
  }, [lang]);

  useEffect(() => {
    if (typeof window === "undefined" || (!audioSupported(window) && !speechSupported(window))) {
      setSupported(false);
      setFailed(true);
      return undefined;
    }
    setSupported(true);
    const chain = makeChain();
    chainRef.current = chain;
    return () => {
      chain?.dispose?.();
      controllerRef.current?.dispose?.();
      if (chainRef.current === chain) chainRef.current = null;
    };
  }, [makeChain]);

  const ensureChain = useCallback(() => {
    if (chainRef.current) return chainRef.current;
    const chain = makeChain();
    chainRef.current = chain;
    return chain;
  }, [makeChain]);

  const speak = useCallback(
    (text) => {
      if (typeof window === "undefined" || (!audioSupported(window) && !speechSupported(window))) {
        setFailed(true);
        return false;
      }
      const chain = ensureChain();
      if (!chain) {
        setFailed(true);
        return false;
      }
      return chain.speak(text);
    },
    [ensureChain],
  );

  return { supported, speaking, failed, speak };
}
