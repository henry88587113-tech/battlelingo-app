import { useCallback, useEffect, useRef, useState } from "react";

// Browser speech synthesis wrapper for the listening games.
// Defaults to Korean; pass "en-US" for English battle questions.
export function useKoreanSpeech(lang = "ko-KR") {
  const [supported, setSupported] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const voiceRef = useRef(null);
  const prefix = String(lang).slice(0, 2);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSupported(false);
      return undefined;
    }
    setSupported(true);
    const pick = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      voiceRef.current =
        voices.find((voice) => voice.lang === lang) ||
        voices.find((voice) => voice.lang?.replace("_", "-").startsWith(prefix)) ||
        null;
    };
    pick();
    window.speechSynthesis.addEventListener("voiceschanged", pick);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", pick);
  }, [lang, prefix]);

  const speak = useCallback(
    (text) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.9;
      if (voiceRef.current) utterance.voice = voiceRef.current;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [lang],
  );

  return { supported, speaking, speak };
}