// 2026-12-28 🎧 듣기 음성 복구 — 2단 무료 체인 (유료 API ₩0)
//
//  뮤즈 검수 FAIL ②: 브라우저 speechSynthesis 가 없는 기기·웹뷰(또는 음성 목록이 비어
//  onstart 가 오지 않는 기기)에서 "음성을 불러오지 못했어요"만 뜨고 Replay 가 잠겼다.
//  → ① 먼저 0원 Edge-TTS 서버(younggo-voice-api /api/tts · Vercel 무료 · CORS *)를
//       HTML Audio 로 재생하고,
//    ② 실패하면 브라우저 speechSynthesis(createSpeechController)로,
//    ③ 둘 다 실패할 때만 failed=true → 문장 텍스트 폴백.
//
//  · 모든 단계는 취소(cancel) 가능하고, 늦게 도착한 콜백은 토큰으로 무시한다.
//  · 네트워크·오디오는 의존성 주입(AudioCtor/speechController)으로 바꿔 끼울 수 있어 단위 테스트 가능.

export const FREE_TTS_BASE = "https://younggo-voice-api.vercel.app/api/tts";
export const TTS_START_TIMEOUT_MS = 9000;

export function ttsVoiceFor(lang = "ko-KR") {
  return /^en/i.test(String(lang || "")) ? "en-US-AvaMultilingualNeural" : "ko-KR-SunHiNeural";
}

export function ttsUrlFor(text, lang = "ko-KR") {
  const clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 500);
  const params = new URLSearchParams({ text: clean, voice: ttsVoiceFor(lang), rate: "+0%" });
  return `${FREE_TTS_BASE}?${params.toString()}`;
}

export function audioSupported(win = typeof window !== "undefined" ? window : undefined) {
  if (!win) return false;
  return typeof win.Audio === "function" || typeof win.HTMLAudioElement === "function";
}

/**
 * 듣기 음성 2단 체인.
 * @param {object} p
 * @param {string} p.lang  "ko-KR" | "en-US"
 * @param {Function} p.onState  ({ speaking?, failed? }) => void
 * @param {Function} [p.AudioCtor]  new AudioCtor() 로 오디오 객체를 만든다 (기본: window.Audio)
 * @param {Function} [p.ttsUrl]  (text, lang) => url
 * @param {object} [p.speechController]  { speak(text), cancel() } — speechSynthesis 폴백
 * @param {number} [p.startTimeoutMs]
 */
export function createSpeechChain({
  lang = "ko-KR",
  onState = () => {},
  AudioCtor = typeof window !== "undefined" ? window.Audio : undefined,
  ttsUrl = ttsUrlFor,
  speechController = null,
  startTimeoutMs = TTS_START_TIMEOUT_MS,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const audioRoute = typeof AudioCtor === "function";
  const supported = audioRoute || Boolean(speechController);
  let token = 0;
  let audio = null;
  let timer = null;
  let disposed = false;

  const emit = (patch) => {
    if (!disposed) onState(patch);
  };
  const clearStartTimer = () => {
    if (timer != null) {
      clearTimer(timer);
      timer = null;
    }
  };
  const stopAudio = () => {
    if (!audio) return;
    try {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause?.();
    } catch {
      /* noop */
    }
    audio = null;
  };

  function cancel() {
    token += 1;
    clearStartTimer();
    stopAudio();
    try {
      speechController?.cancel?.();
    } catch {
      /* noop */
    }
  }

  function speakWithSpeech(text, myToken, markFailed) {
    if (!speechController) {
      if (markFailed && myToken === token) emit({ speaking: false, failed: true });
      return false;
    }
    let ok = false;
    try {
      ok = speechController.speak(text) !== false;
    } catch {
      ok = false;
    }
    if (!ok && markFailed && myToken === token) emit({ speaking: false, failed: true });
    return ok;
  }

  function speak(text) {
    const clean = String(text || "").trim();
    if (!supported || !clean) {
      emit({ speaking: false, failed: true });
      return false;
    }
    cancel();
    const myToken = ++token;

    if (!audioRoute) {
      // 오디오를 못 만드는 환경이면 speechSynthesis 한 길뿐이다.
      return speakWithSpeech(clean, myToken, true);
    }

    let fellBack = false;
    const fallback = () => {
      if (fellBack || myToken !== token) return;
      fellBack = true;
      clearStartTimer();
      stopAudio();
      // ② speechSynthesis 폴백 — 실패하면 그때 failed=true
      speakWithSpeech(clean, myToken, true);
    };

    try {
      const el = new AudioCtor();
      audio = el;
      el.preload = "auto";
      el.src = ttsUrl(clean, lang);
      el.onplaying = () => {
        if (myToken !== token) return;
        clearStartTimer();
        emit({ speaking: true, failed: false });
      };
      el.onended = () => {
        if (myToken !== token) return;
        emit({ speaking: false });
      };
      el.onerror = () => {
        if (myToken !== token) return;
        fallback();
      };
      emit({ speaking: false });
      let playResult = null;
      try {
        playResult = el.play?.();
      } catch {
        playResult = null;
      }
      if (playResult && typeof playResult.then === "function") {
        playResult.then(
          () => {
            // play() 가 풀렸다 = 실제 재생 시작(일부 브라우저는 onplaying 전에 풀린다)
            if (myToken !== token) return;
            clearStartTimer();
            emit({ speaking: true, failed: false });
          },
          () => {
            if (myToken !== token) return;
            fallback();
          },
        );
      }
      clearStartTimer();
      timer = setTimer(() => {
        timer = null;
        if (myToken !== token) return;
        // 아직 playing 신호가 없다 — 늦은 재생이 겹치지 않게 멈추고 폴백
        fallback();
      }, startTimeoutMs);
      return true;
    } catch {
      fallback();
      return false;
    }
  }

  function dispose() {
    disposed = true;
    cancel();
  }

  return { supported, audioRoute, speak, cancel, dispose };
}
